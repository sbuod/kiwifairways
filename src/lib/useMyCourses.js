import { useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';

// The signed-in user's played courses and their ranking, for the Played
// Courses page. Ranking changes save automatically.
export function useMyCourses(userId) {
  // { userId, courses, rankedIds }; rankedIds is course_ids, favourite first
  const [data, setData] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saveStatus, setSaveStatus] = useState(null); // null, 'saving', 'saved' or 'failed'

  const lastSaved = useRef([]); // the order the database has
  const waiting = useRef(null); // newest order not sent yet
  const saving = useRef(false);

  useEffect(() => {
    if (!userId) return;
    let active = true;

    async function fetchCourses() {
      const { data: rows, error } = await supabase
        .from('user_played_courses')
        .select('*, course_info (id, name, region, website)')
        .eq('user_id', userId);
      if (!active) return;

      if (error) {
        console.error('Error fetching played courses:', error);
        setLoadFailed(true);
        return;
      }

      const rankedIds = rows
        .filter((row) => row.rank_position)
        .sort((a, b) => a.rank_position - b.rank_position)
        .map((row) => row.course_id);
      lastSaved.current = rankedIds;
      setLoadFailed(false);
      setData({
        userId,
        rankedIds,
        courses: rows.map((row) => ({
          id: row.course_id,
          name: row.course_info?.name || row.course_id,
          region: row.course_info?.region,
          website: row.course_info?.website,
          favouriteHole: row.favorite_hole,
          notes: row.hole_description,
        })),
      });
    }

    fetchCourses();
    return () => {
      active = false;
    };
  }, [userId]);

  // Warn before closing the page while a change is still being saved
  useEffect(() => {
    if (saveStatus !== 'saving') return;
    const warn = (event) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saveStatus]);

  const setRankedIds = (rankedIds) => setData((current) => ({ ...current, rankedIds }));

  // Show the new order straight away. Saves go one at a time, so quick changes
  // can't arrive out of order; if one fails, go back to the last saved order.
  const saveRanking = async (rankedIds) => {
    setRankedIds(rankedIds);
    setSaveStatus('saving');
    waiting.current = rankedIds;
    if (saving.current) return;

    saving.current = true;
    let failed = false;
    while (waiting.current) {
      const next = waiting.current;
      waiting.current = null;
      const { error } = await supabase.rpc('save_course_ranking', { ranked_course_ids: next });
      failed = !!error;
      if (error) console.error('Error saving ranking:', error);
      else lastSaved.current = next;
    }
    saving.current = false;
    if (failed) setRankedIds(lastSaved.current);
    setSaveStatus(failed ? 'failed' : 'saved');
  };

  // Returns true if it saved
  const saveNotes = async (courseId, favouriteHole, notes) => {
    const { data: rows, error } = await supabase
      .from('user_played_courses')
      .update({ favorite_hole: favouriteHole, hole_description: notes })
      .eq('user_id', userId)
      .eq('course_id', courseId)
      .select('course_id');

    if (error || !rows?.length) {
      console.error('Error saving favourite hole:', error);
      return false;
    }
    setData((current) => ({
      ...current,
      courses: current.courses.map((course) =>
        course.id === courseId ? { ...course, favouriteHole, notes } : course),
    }));
    return true;
  };

  // Ignore a list that belongs to someone who has since signed out
  const mine = userId && data?.userId === userId ? data : null;
  return {
    courses: mine?.courses,
    rankedIds: mine?.rankedIds,
    loadFailed,
    saveStatus,
    saveRanking,
    saveNotes,
  };
}
