// Read every tee and hole from golf.co.nz and save them to one file on this PC.
//
// Reads only: the course list from Supabase (public anon key) and about three
// small public requests per club from golf.co.nz. Changes nothing anywhere.
// Keeps every tee, including temporary ones; the regular tees are picked out
// afterwards, so the rules can change without reading golf.co.nz again.
// See docs/tees.md.
//
// Usage:
//   node scripts/collect-tees.mjs              all linked clubs
//   node scripts/collect-tees.mjs --limit 3    first 3 clubs (test run)
//   node scripts/collect-tees.mjs --out <file> where to save
// Run it again with the same file to carry on after a stop.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DELAY_MS = 3000;          // pause before every golf.co.nz request
const MAX_FAILS_IN_A_ROW = 3;   // stop if golf.co.nz keeps failing (blocked, down, changed)
const GOLFNZ = 'https://www.golf.co.nz/api/clubs/';

const args = process.argv.slice(2);
const argValue = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Pacific/Auckland' }).format(new Date());
const limit = argValue('--limit') ? Number(argValue('--limit')) : Infinity;
// Next to the project folder, not in it: the repo is public
const repoDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outFile = argValue('--out') || path.join(repoDir, '..', 'golfnz-tees', `tees_${today}.json`);

const env = Object.fromEntries(
  fs.readFileSync(path.join(repoDir, '.env.local'), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function request(query) {
  await sleep(DELAY_MS);
  const res = await fetch(GOLFNZ + query, {
    headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; tee check)' },
    signal: AbortSignal.timeout(30000),
  });
  if (res.status === 403 || res.status === 429) {
    const err = new Error(`golf.co.nz refused the request (HTTP ${res.status})`);
    err.stop = true;
    throw err;
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error('Unexpected reply (not a list)');
  return data;
}

async function golfnz(query) {
  try {
    return await request(query);
  } catch (e) {
    if (e.stop) throw e;
    await sleep(10000); // one gentle retry
    return request(query);
  }
}

const tidyTee = (m) => ({
  markerId: m.MarkerId,
  name: m.DisplayMarkerName,
  rating: m.UsgaNzcr,
  slope: m.SlopeRating,
  holes: (m.Holes || []).map((h) => ({ alias: h.Alias, par: h.Par, metres: h.DistanceMetres, stroke: h.Stroke })),
});

async function readClub(clubId) {
  const courses = [];
  for (const c of await golfnz(`getCourses?clubId=${clubId}`)) {
    const course = { courseId: c.CourseId, name: c.Name };
    for (const [key, gender] of [['men', 'M'], ['women', 'W']]) {
      const tees = await golfnz(`getMarkers?courseId=${c.CourseId}&gender=${gender}&isNineHoles=false&memberUid=`);
      course[key] = tees.map(tidyTee);
    }
    courses.push(course);
  }
  return courses;
}

async function main() {
  const res = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/course_info?select=id,name,golfnz_club_id&order=name`, {
    headers: { apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY },
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
  const linked = (await res.json()).filter((c) => c.golfnz_club_id);
  const clubIds = [...new Set(linked.map((c) => c.golfnz_club_id))].slice(0, limit);

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const saved = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : { clubs: {} };
  const todo = clubIds.filter((id) => !saved.clubs[id]);
  console.log(`${clubIds.length} clubs, ${todo.length} still to read. Saving to ${outFile}`);

  const failed = [];
  let failsInARow = 0;
  for (const [i, clubId] of todo.entries()) {
    const ours = linked.filter((c) => c.golfnz_club_id === clubId).map((c) => c.id);
    try {
      const courses = await readClub(clubId);
      saved.clubs[clubId] = { readOn: today, ourCourses: ours, courses };
      // Save after every club, so a stop loses nothing
      fs.writeFileSync(`${outFile}.tmp`, JSON.stringify(saved));
      fs.renameSync(`${outFile}.tmp`, outFile);
      failsInARow = 0;
      console.log(`${i + 1}/${todo.length} ${ours.join(', ')}: ${courses.map((c) => `${c.name} ${c.men.length}m/${c.women.length}w`).join('; ') || 'no courses'}`);
    } catch (e) {
      failed.push(ours.join(', '));
      failsInARow += 1;
      console.log(`${i + 1}/${todo.length} ${ours.join(', ')}: FAILED ${e.message}`);
      if (e.stop || failsInARow >= MAX_FAILS_IN_A_ROW) {
        console.log('STOPPED EARLY. Run again later with the same file to carry on.');
        break;
      }
    }
  }
  console.log(`\nDone: ${Object.keys(saved.clubs).length} clubs saved. Failed: ${failed.join('; ') || 'none'}`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
