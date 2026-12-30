import Head from 'next/head';
import { useState, useEffect } from 'react';
import { Button, Select, Stack } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { useAuth } from '../components/auth/AuthProvider';
import { useRouter } from 'next/router';
import { Header } from '../components/Header';
import { supabase } from '../lib/supabase';
import AddRoundForm from '../components/AddRoundForm';
import classes from '../styles/activity.module.css';
import toolbar from '../styles/toolbar.module.css';

// Same look as the fields in the Filters popout
const fieldProps = {
  radius: 'xl',
  classNames: { label: toolbar.fieldLabel, input: toolbar.input },
};

export default function ActivityPage() {
  const { user, isAuthenticated, loading } = useAuth();
  const router = useRouter();
  const [loadingData, setLoadingData] = useState(true);
  const [showAddRound, setShowAddRound] = useState(false);

  // Round entry state
  const [courses, setCourses] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [roundDate, setRoundDate] = useState(new Date());
  const [availableTees, setAvailableTees] = useState([]);
  const [selectedTee, setSelectedTee] = useState(null);
  const [loadingTees, setLoadingTees] = useState(false);
  const [startedRound, setStartedRound] = useState(false);

  // Redirect if not authenticated
  useEffect(() => {
    if (!loading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isAuthenticated, loading, router]);

  // Fetch courses and user's rounds
  useEffect(() => {
    if (!user) return;

    async function fetchData() {
      try {
        // Fetch all courses
        const { data: coursesData, error: coursesError } = await supabase
          .from('course_info')
          .select('id, name, region')
          .order('name');

        if (coursesError) throw coursesError;
        setCourses(coursesData || []);

        // TODO: Fetch rounds from database
        // const { data: rounds } = await supabase
        //   .from('rounds')
        //   .select('*')
        //   .eq('user_id', user.id)
        //   .order('round_date', { ascending: false });

        setLoadingData(false);
      } catch (error) {
        console.error('Error fetching data:', error);
        setLoadingData(false);
      }
    }

    fetchData();
  }, [user]);

  // Fetch tees when course is selected
  useEffect(() => {
    if (!selectedCourse) return;

    async function fetchTees() {
      setLoadingTees(true);
      try {
        const { data: tees, error } = await supabase
          .from('course_tees')
          .select('id, tee_name, gender, num_holes')
          .eq('course_id', selectedCourse)
          .eq('status', 'active')
          .order('gender', { ascending: true })
          .order('course_rating', { ascending: false });

        if (error) throw error;
        setAvailableTees(tees || []);
      } catch (error) {
        console.error('Error fetching tees:', error);
        setAvailableTees([]);
      } finally {
        setLoadingTees(false);
      }
    }

    fetchTees();
  }, [selectedCourse]);

  // Handle course selection; with no course there are no tees to offer
  const handleCourseChange = (value) => {
    setSelectedCourse(value);
    setSelectedTee(null);
    if (!value) setAvailableTees([]);
  };

  // Get selected course details
  const getSelectedCourse = () => {
    if (!selectedCourse) return null;
    return courses.find(c => c.id.toString() === selectedCourse);
  };

  // Show loading state
  if (loading || loadingData) {
    return (
      <div className="container">
        <Header />
        <div className="loading-container">
          <div className="loading-spinner"></div>
          <p className="loading-text">Loading your activities...</p>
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
        <title>Activity - Kiwi Fairways</title>
        <meta name="description" content="Track your golf rounds and activities" />
        <link rel="icon" href="/favicon.ico" />
      </Head>

      <div className="container">
        <Header />
        <main className={classes.page}>
          {/* Choose the course, date and tee */}
          {showAddRound && !startedRound && (
            <div className={classes.card}>
              <div className={classes.cardHeader}>
                <h1 className={classes.cardTitle}>Add a round</h1>
              </div>
              <Stack gap="sm" className={classes.cardBody}>
                <Select
                  label="Course"
                  placeholder="Search for a course"
                  searchable
                  nothingFoundMessage="No courses found"
                  data={courses.map(course => ({
                    value: course.id.toString(),
                    label: `${course.name} - ${course.region}`
                  }))}
                  value={selectedCourse}
                  onChange={handleCourseChange}
                  {...fieldProps}
                />

                {selectedCourse && (
                  <DateInput
                    label="Date"
                    placeholder="Select date"
                    value={roundDate}
                    onChange={setRoundDate}
                    maxDate={new Date()}
                    valueFormat="D MMMM YYYY"
                    popoverProps={{ radius: 'md', classNames: { dropdown: classes.calendar } }}
                    {...fieldProps}
                  />
                )}

                {selectedCourse && roundDate && (
                  <Select
                    label="Tee"
                    placeholder={loadingTees ? 'Loading tees...' : 'Choose your tee'}
                    data={availableTees.map(tee => ({
                      value: tee.id.toString(),
                      label: `${tee.tee_name} - ${tee.gender} - ${tee.num_holes} holes`
                    }))}
                    value={selectedTee}
                    onChange={setSelectedTee}
                    disabled={loadingTees || availableTees.length === 0}
                    description={availableTees.length === 0 && !loadingTees ? 'No tees available for this course yet.' : undefined}
                    {...fieldProps}
                  />
                )}
              </Stack>
              <div className={classes.cardFooter}>
                <Button variant="subtle" color="gray" size="compact-sm" className={toolbar.quietAction} onClick={() => setShowAddRound(false)}>
                  Cancel
                </Button>
                <Button size="sm" radius="xl" disabled={!selectedTee || !roundDate} onClick={() => setStartedRound(true)}>
                  Start Round
                </Button>
              </div>
            </div>
          )}

          {/* Enter the round, hole by hole */}
          {showAddRound && startedRound && selectedTee && (
            <AddRoundForm
              courseId={selectedCourse}
              courseName={getSelectedCourse()?.name || ''}
              teeId={selectedTee}
              teeInfo={availableTees.find(t => t.id.toString() === selectedTee)}
              roundDate={roundDate}
              userId={user.id}
              onSuccess={() => {
                setStartedRound(false);
                setShowAddRound(false);
                setSelectedCourse(null);
                setSelectedTee(null);
                // TODO: Refresh rounds list
              }}
              onCancel={() => {
                if (confirm('Are you sure you want to cancel this round? All progress will be lost.')) {
                  setStartedRound(false);
                }
              }}
            />
          )}

          {/* Rounds List - Placeholder */}
          {!showAddRound && (
            <div className={classes.card}>
              <div className={classes.cardHeader}>
                <h1 className={classes.cardTitle}>My rounds</h1>
              </div>
              <div className={classes.empty}>
                <p className={classes.muted}>You haven&apos;t added any rounds yet.</p>
                <Button radius="xl" onClick={() => setShowAddRound(true)}>
                  Add a Round
                </Button>
              </div>
            </div>
          )}
        </main>
      </div>
    </>
  );
}
