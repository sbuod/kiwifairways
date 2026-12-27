// Collect club member numbers from golf.co.nz and prepare them for course_stats.
//
// Reads only: course list + latest totals from Supabase (public anon key) and
// one small public request per club from golf.co.nz. Never writes to Supabase.
// Produces a review spreadsheet (CSV) and an SQL file for the user to paste
// into the Supabase SQL Editor. See docs/database.md.
//
// Usage:
//   node scripts/collect-members.mjs              all linked courses
//   node scripts/collect-members.mjs --limit 3    first 3 clubs (test run)
//   node scripts/collect-members.mjs --out <dir>  where to save (default: Desktop)

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DELAY_MS = 3000;          // pause between golf.co.nz requests
const MAX_FAILS_IN_A_ROW = 3;   // stop if golf.co.nz keeps failing (blocked, down, changed)
const BIG_CHANGE = 0.2;         // flag totals that move more than 20%
const GOLFNZ = 'https://www.golf.co.nz/api/clubs/GetClubMembersCount?clubId=';

const args = process.argv.slice(2);
const argValue = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const limit = argValue('--limit') ? Number(argValue('--limit')) : Infinity;
const outDir = argValue('--out') || path.join(os.homedir(), 'Desktop');

// --- Supabase (read-only, public key from .env.local) ---
const env = Object.fromEntries(
  fs.readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])
);
const SB_URL = env.NEXT_PUBLIC_SUPABASE_URL;
const SB_KEY = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

async function supabase(query) {
  const res = await fetch(`${SB_URL}/rest/v1/${query}`, {
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` },
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
  return res.json();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Pacific/Auckland' }).format(new Date());

async function fetchClub(clubId) {
  const res = await fetch(GOLFNZ + clubId, {
    headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; member-count check)' },
  });
  if (res.status === 403 || res.status === 429) {
    const err = new Error(`golf.co.nz refused the request (HTTP ${res.status})`);
    err.stop = true;
    throw err;
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const n = (v) => (Number.isFinite(Number(v)) && v !== null ? Number(v) : 0); // blank or 0 -> 0

async function main() {
  const courses = await supabase('course_info?select=id,name,golfnz_club_id&order=name');
  const stats = await supabase('course_stats?select=course_id,date,num_members&num_members=not.is.null&order=date.desc');
  const lastTotal = {};
  for (const s of stats) if (!(s.course_id in lastTotal)) lastTotal[s.course_id] = s;

  const linked = courses.filter((c) => c.golfnz_club_id);
  const clubIds = [...new Set(linked.map((c) => c.golfnz_club_id))].slice(0, limit);
  console.log(`${linked.length} linked courses, ${clubIds.length} clubs to fetch, about ${Math.ceil((clubIds.length * DELAY_MS) / 60000)} min.`);

  const results = {};
  let failsInARow = 0;
  let stopped = null;
  for (const [i, clubId] of clubIds.entries()) {
    if (i > 0) await sleep(DELAY_MS);
    try {
      let data;
      try {
        data = await fetchClub(clubId);
      } catch (e) {
        if (e.stop) throw e;
        await sleep(10000); // one gentle retry
        data = await fetchClub(clubId);
      }
      const four = [data.AdultMen, data.AdultWomen, data.JuniorMen, data.JuniorWomen].map(n);
      const sum = four.reduce((a, b) => a + b, 0);
      const total = n(data.TotalMembers);
      results[clubId] = sum === total
        ? { ok: true, men: four[0], women: four[1], junior_men: four[2], junior_women: four[3], total: sum, name: data.ClubName }
        : { ok: false, reason: `Sum of the four (${sum}) doesn't match golf.co.nz total (${total})`, name: data.ClubName };
      failsInARow = 0;
      console.log(`${i + 1}/${clubIds.length} ${data.ClubName}: ${results[clubId].ok ? sum : results[clubId].reason}`);
    } catch (e) {
      results[clubId] = { ok: false, reason: `Couldn't read: ${e.message}` };
      console.log(`${i + 1}/${clubIds.length} club ${clubId}: ${e.message}`);
      failsInARow += 1;
      if (e.stop || failsInARow >= MAX_FAILS_IN_A_ROW) {
        stopped = e.stop ? e.message : `${MAX_FAILS_IN_A_ROW} failures in a row`;
        break;
      }
    }
  }

  // --- Review spreadsheet ---
  const rows = [];
  for (const c of courses) {
    const r = results[c.golfnz_club_id];
    const prev = lastTotal[c.id];
    let status;
    let note = '';
    if (!c.golfnz_club_id) { status = 'skipped'; note = 'No golf.co.nz club number'; }
    else if (!r) { if (!clubIds.includes(c.golfnz_club_id)) continue; status = 'not fetched'; note = stopped ? `Run stopped: ${stopped}` : ''; }
    else if (!r.ok) { status = 'left out'; note = r.reason; }
    else {
      status = 'ready';
      if (r.total === 0) { status = 'check'; note = 'golf.co.nz shows 0 members'; }
      else if (prev?.num_members) {
        const change = (r.total - prev.num_members) / prev.num_members;
        if (Math.abs(change) > BIG_CHANGE) { status = 'check'; note = `Changed by ${Math.round(change * 100)}%`; }
      }
    }
    rows.push({
      status, course_id: c.id, course_name: c.name, golfnz_club_id: c.golfnz_club_id ?? '',
      previous_total: prev?.num_members ?? '', previous_date: prev?.date ?? '',
      new_total: r?.ok ? r.total : '', change: r?.ok && prev?.num_members ? r.total - prev.num_members : '',
      men: r?.ok ? r.men : '', women: r?.ok ? r.women : '', junior_men: r?.ok ? r.junior_men : '', junior_women: r?.ok ? r.junior_women : '',
      note,
    });
  }
  const order = { 'left out': 0, check: 1, 'not fetched': 2, skipped: 3, ready: 4 };
  rows.sort((a, b) => order[a.status] - order[b.status] || a.course_name.localeCompare(b.course_name));

  const csvCell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const headers = Object.keys(rows[0]);
  const csv = '﻿' + [headers, ...rows.map((r) => headers.map((h) => r[h]))].map((l) => l.map(csvCell).join(',')).join('\r\n');
  const csvPath = path.join(outDir, `member_numbers_${today}.csv`);
  fs.writeFileSync(csvPath, csv);

  // --- SQL (courses marked ready or check; the user reviews before running) ---
  const toSave = rows.filter((r) => r.status === 'ready' || r.status === 'check');
  const values = toSave
    .map((r) => `  ('${r.course_id.replace(/'/g, "''")}', ${r.men}, ${r.women}, ${r.junior_men}, ${r.junior_women}, ${r.new_total})`)
    .join(',\n');
  const sql = `-- Member numbers from golf.co.nz, collected ${today}. Adds one course_stats row per course.
-- Safe to run twice: skips a course that already has a row for this date.
insert into public.course_stats (course_id, date, men, women, junior_men, junior_women, num_members)
select v.course_id, date '${today}', v.men, v.women, v.junior_men, v.junior_women, v.num_members
from (values
${values}
) as v(course_id, men, women, junior_men, junior_women, num_members)
where not exists (
  select 1 from public.course_stats s where s.course_id = v.course_id and s.date = date '${today}'
);

-- Check: should show ${toSave.length}
select count(*) as rows_added_today from public.course_stats where date = date '${today}';
`;
  const sqlPath = path.join(outDir, `member_numbers_${today}.sql`);
  if (toSave.length) fs.writeFileSync(sqlPath, sql);

  const count = (s) => rows.filter((r) => r.status === s).length;
  console.log(`\nReady ${count('ready')}, check ${count('check')}, left out ${count('left out')}, not fetched ${count('not fetched')}, skipped ${count('skipped')}`);
  if (stopped) console.log(`STOPPED EARLY: ${stopped}`);
  console.log(`Spreadsheet: ${csvPath}`);
  if (toSave.length) console.log(`SQL: ${sqlPath}`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
