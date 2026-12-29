import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';

// The signed-in user's played courses, for the tick boxes in the main table.
// Same list as the Played Courses page (user_played_courses).
export function usePlayedCourses(userId) {
  // { userId, byCourse }, where byCourse maps course_id -> { hasNotes, isRanked }
  const [played, setPlayed] = useState(null);
  const [saving, setSaving] = useState([]); // course_ids being saved
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!userId) return;
    let active = true;

    async function fetchPlayed() {
      const { data, error } = await supabase
        .from('user_played_courses')
        .select('*')
        .eq('user_id', userId);
      if (!active) return;

      if (error) {
        console.error('Error fetching played courses:', error);
        setError("Couldn't load the courses you've played. Please refresh the page.");
        return;
      }

      const byCourse = {};
      data.forEach((row) => {
        byCourse[row.course_id] = {
          hasNotes: !!(row.favorite_hole || row.hole_description),
          isRanked: !!row.rank_position,
        };
      });
      setError(null);
      setPlayed({ userId, byCourse });
    }

    fetchPlayed();
    return () => {
      active = false;
    };
  }, [userId]);

  // Ignore a list that belongs to someone who has since signed out
  const byCourse = userId && played?.userId === userId ? played.byCourse : null;

  const togglePlayed = useCallback(async (courseId, courseName) => {
    const existing = byCourse?.[courseId];
    if (!byCourse) return;

    // Unticking deletes the entry, so check before losing anything saved with it
    const alsoLost = [
      existing?.isRanked && 'its place in your ranking',
      existing?.hasNotes && 'your favourite hole and notes for it',
    ].filter(Boolean).join(', and ');
    if (alsoLost && !window.confirm(
      `Remove ${courseName} from your played courses? This also deletes ${alsoLost}.`
    )) return;

    const setEntry = (entry) => setPlayed((current) => {
      if (current?.userId !== userId) return current;
      const next = { ...current.byCourse };
      if (entry) next[courseId] = entry;
      else delete next[courseId];
      return { userId, byCourse: next };
    });

    // Show the change straight away, and put it back if saving fails
    setError(null);
    setSaving((ids) => [...ids, courseId]);
    setEntry(existing ? null : { hasNotes: false, isRanked: false });

    const table = supabase.from('user_played_courses');
    const { error } = existing
      ? await table.delete().eq('user_id', userId).eq('course_id', courseId)
      : await table.insert({ user_id: userId, course_id: courseId });

    if (error) {
      console.error('Error saving played course:', error);
      setEntry(existing);
      setError(`Couldn't save the change for ${courseName}. Please try again.`);
    }
    setSaving((ids) => ids.filter((id) => id !== courseId));
  }, [byCourse, userId]);

  return { playedByCourse: byCourse, savingPlayed: saving, playedError: error, togglePlayed };
}
