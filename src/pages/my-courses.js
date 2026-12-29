import Head from 'next/head';
import Link from 'next/link';
import { useState, useEffect } from 'react';
import { Alert, Anchor, Container, Switch, Text } from '@mantine/core';
import { useAuth } from '../components/auth/AuthProvider';
import { useRouter } from 'next/router';
import { supabase } from '../lib/supabase';
import { useMyCourses } from '../lib/useMyCourses';
import { Header } from '../components/Header';
import { CourseRanking } from '../components/CourseRanking';
import { EditCourseModal } from '../components/EditCourseModal';
import classes from '../styles/coursetable.module.css';

export default function MyCoursesPage() {
  const { user, isAuthenticated, loading } = useAuth();
  const router = useRouter();
  const { courses, rankedIds, loadFailed, saveStatus, saveRanking, saveNotes } = useMyCourses(user?.id);
  const [userProfile, setUserProfile] = useState(null);
  const [totalCourses, setTotalCourses] = useState(0);
  const [editing, setEditing] = useState(null); // the course being edited

  // Redirect if not authenticated
  useEffect(() => {
    if (!loading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isAuthenticated, loading, router]);

  // Fetch the profile, and count all courses for the line under the list
  useEffect(() => {
    if (!user) return;

    async function fetchData() {
      const [profile, allCourses] = await Promise.all([
        supabase.from('user_profiles').select('*').eq('id', user.id).single(),
        supabase.from('course_info').select('id'),
      ]);
      if (profile.error) console.error('Error fetching profile:', profile.error);
      if (allCourses.error) console.error('Error counting courses:', allCourses.error);
      setUserProfile(profile.data);
      setTotalCourses(allCourses.data?.length || 0);
    }

    fetchData();
  }, [user]);

  // Handle public/private toggle
  const handlePublicToggle = async (checked) => {
    try {
      const { error } = await supabase
        .from('user_profiles')
        .update({ is_public: checked })
        .eq('id', user.id);

      if (error) throw error;

      // Update local state
      setUserProfile({ ...userProfile, is_public: checked });
    } catch (error) {
      console.error('Error updating profile visibility:', error);
    }
  };

  // Show loading state
  if (loading || (isAuthenticated && !courses && !loadFailed)) {
    return (
      <div className="container">
        <Header />
        <div className="loading-container">
          <div className="loading-spinner"></div>
          <p className="loading-text">Loading your courses...</p>
        </div>
      </div>
    );
  }

  // Not authenticated
  if (!isAuthenticated) {
    return null;
  }

  return (
    <>
      <Head>
        <title>My Courses - Kiwi Fairways</title>
        <meta name="description" content="Track the golf courses you've played in New Zealand" />
        <link rel="icon" href="/favicon.ico" />
      </Head>

      <div className="container">
        <Header />

        <Container size="lg" py="xl">
          {!courses ? (
            <Alert color="red">Couldn&apos;t load your courses. Please refresh the page.</Alert>
          ) : (
            <div className={classes.tableWrapper}>
              {saveStatus === 'failed' && (
                <Alert color="red" mb="md">
                  Couldn&apos;t save your ranking, so it&apos;s back to how it was last saved. Please try again.
                </Alert>
              )}
              <CourseRanking
                courses={courses}
                rankedIds={rankedIds}
                onRankingChange={saveRanking}
                onEdit={setEditing}
              />
              <div className={classes.playedFooter}>
                <div>
                  {totalCourses > 0 && (
                    <Text size="xs" c="dimmed">
                      You have played {courses.length} of {totalCourses} courses. Navigate to the{' '}
                      <Anchor component={Link} href="/" inherit className={classes.footerLink}>homepage</Anchor>
                      {' '}to update your courses.
                    </Text>
                  )}
                  <Text size="xs" c="dimmed" mt={4} role="status">
                    {saveStatus === 'saving' && 'Saving your ranking...'}
                    {saveStatus === 'saved' && 'Ranking saved'}
                  </Text>
                </div>
                <div className={classes.footerRight}>
                <Switch
                  withThumbIndicator={false}
                  size="sm"
                  radius="xl"
                  color="var(--header-green)"
                  label={userProfile?.is_public ? 'Profile is Public' : 'Profile is Private'}
                  description={userProfile?.is_public ? `kiwifairways.co.nz/${userProfile?.username || 'username'}` : 'Set a username to make profile public'}
                  checked={userProfile?.is_public || false}
                  onChange={(event) => handlePublicToggle(event.currentTarget.checked)}
                  labelPosition="left"
                />
                </div>
              </div>
            </div>
          )}
        </Container>
      </div>

      {editing && (
        <EditCourseModal
          key={editing.id}
          course={editing}
          isRanked={rankedIds.includes(editing.id)}
          onSave={saveNotes}
          onUnrank={(id) => saveRanking(rankedIds.filter((other) => other !== id))}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
