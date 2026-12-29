import Head from 'next/head'
import { useState, useEffect, useMemo } from "react";
import { Alert, Container, Group } from '@mantine/core';
import { useDataTableColumns } from 'mantine-datatable';
import Filters, { ActiveFilterPills } from "../components/Filters";
import ColumnPicker from "../components/ColumnPicker";
import LocationSearch from "../components/LocationSearch";
import CourseInfoTable, { COLUMN_GROUPS, RANKING_SOURCES, SHOW_RANKINGS, getColumns } from "../components/CourseTable";
import { Header } from '../components/Header';
import { useAuth } from '../components/auth/AuthProvider';
import { supabase } from "../lib/supabase";
import { usePlayedCourses } from "../lib/usePlayedCourses";

// Bump the version whenever column defaults change, so returning visitors
// pick up the new defaults instead of their saved choice
const COLUMNS_STORAGE_KEY = 'kf-columns-v5';

export default function Home() {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [region, setRegion] = useState("");
  const [holes, setHoles] = useState("");
  const [userLocation, setUserLocation] = useState(null);
  const [rankings, setRankings] = useState({});
  // Which toolbar popover is open: 'filters' | 'columns' | null
  const [openPanel, setOpenPanel] = useState(null);

  const clearFilters = () => {
    setSearch("");
    setRegion("");
    setHoles("");
  };

  // Opening one popover closes the other
  const panelHandler = (name) => (open) =>
    setOpenPanel((current) => (open ? name : current === name ? null : current));

  // Column visibility (persisted to localStorage by mantine-datatable)
  const showDistance = !!(userLocation?.lat && userLocation?.lng);
  const { user } = useAuth();
  const { playedByCourse, savingPlayed, playedError, togglePlayed } = usePlayedCourses(user?.id);
  const showPlayed = !!user;
  const columns = useMemo(
    () => getColumns({ showDistance, showPlayed, onTogglePlayed: togglePlayed }),
    [showDistance, showPlayed, togglePlayed]
  );
  const { effectiveColumns, columnsToggle, setColumnsToggle, resetColumnsToggle } = useDataTableColumns({
    key: COLUMNS_STORAGE_KEY,
    columns,
  });

  // Fetch rankings separately and merge by course_id, so they show for both
  // the plain query and the courses_with_distance RPC. Only the latest
  // edition of each source is used.
  useEffect(() => {
    if (!SHOW_RANKINGS) return;

    async function fetchRankings() {
      const { data, error } = await supabase
        .from('course_rankings')
        .select('course_id, source, rank, edition_year');

      if (error || !data) {
        console.log('Rankings unavailable:', error?.message);
        return;
      }

      const latestEdition = {};
      data.forEach(({ source, edition_year }) => {
        latestEdition[source] = Math.max(latestEdition[source] ?? -Infinity, edition_year);
      });

      const accessorFor = Object.fromEntries(RANKING_SOURCES.map((r) => [r.source, r.accessor]));
      const byCourse = {};
      data.forEach(({ course_id, source, rank, edition_year }) => {
        if (!accessorFor[source] || edition_year !== latestEdition[source]) return;
        byCourse[course_id] = { ...byCourse[course_id], [accessorFor[source]]: rank };
      });

      setRankings(byCourse);
    }

    fetchRankings();
  }, []);

  // Fetch from Supabase course_info table
  useEffect(() => {
    async function fetchCourses() {
      try {
        let data, error;
        
        // If user location is available, use RPC function with distance calculation
        if (userLocation && userLocation.lat && userLocation.lng) {
          console.log('Fetching courses with distance from:', userLocation);
          const result = await supabase.rpc('courses_with_distance', { 
            user_lat: userLocation.lat, 
            user_lng: userLocation.lng 
          });
          data = result.data;
          error = result.error;
        } else {
          // Otherwise, use regular query without distance
          console.log('Fetching courses without distance');
          const result = await supabase
            .from('course_info')
            .select(`
              id, 
              name, 
              region, 
              website,
              course_layouts(holes, par, rating, slope, length),
              course_stats(num_members, full_membership, unaffiliated_gf, affiliated_gf, date)
            `);
          data = result.data;
          error = result.error;
        }
        
        if (!error && data && data.length > 0) {
          // If using regular query, take each stat from the most recent row where it is filled in
          // (matches the courses_with_distance RPC). The date is the newest row's date.
          let coursesWithLatestStats;
          if (!userLocation) {
            const statFields = ['num_members', 'full_membership', 'unaffiliated_gf', 'affiliated_gf'];
            coursesWithLatestStats = data.map(course => {
              const sortedStats = [...(course.course_stats || [])].sort((a, b) => new Date(b.date) - new Date(a.date));
              if (sortedStats.length === 0) {
                return { ...course, course_stats: [] };
              }
              const latest = { date: sortedStats[0].date };
              for (const field of statFields) {
                const row = sortedStats.find(s => s[field] !== null && s[field] !== undefined);
                latest[field] = row ? row[field] : null;
              }
              return { ...course, course_stats: [latest] };
            });
          } else {
            // RPC function should already return properly formatted data
            coursesWithLatestStats = data;
          }
          
          setCourses(coursesWithLatestStats);
          console.log('Loaded courses from Supabase:', coursesWithLatestStats.length);
        } else {
          console.log('No data from Supabase');
          console.log('Error:', error);
        }
      } catch (err) {
        console.log('Supabase error:', err);
      } finally {
        setLoading(false);
      }
    }
    
    fetchCourses();
  }, [userLocation]);

  return (
    <>
      <Head>
        <title>Kiwi Fairways | Your guide to golf in beautiful Aotearoa / New Zealand</title>
        <meta name="description" content="Discover golf courses across New Zealand. Compare green fees, membership costs, course info and more with Kiwi Fairways." />
        <meta name="robots" content="index, follow" />
        <meta name="google-site-verification" content="G0XKtNBfO_ZBQuZAXhG8_DZmOJbRo0H-MUHhtEES1fo" />
        <link rel="canonical" href="https://kiwifairways.co.nz" />

        {/* Favicons */}
        <link rel="icon" type="image/png" href="/favicon-96x96.png" sizes="96x96" />
        <link rel="shortcut icon" href="/favicon.ico" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <meta name="apple-mobile-web-app-title" content="Kiwi Fairways" />
        <link rel="manifest" href="/site.webmanifest" />

        {/* Open Graph */}
        <meta property="og:title" content="Kiwi Fairways | Your guide to golf in New Zealand" />
        <meta property="og:description" content="Discover and compare golf courses, green fees and membership options across Aotearoa." />
        <meta property="og:url" content="https://kiwifairways.co.nz" />
        <meta property="og:type" content="website" />
        <meta property="og:image" content="https://kiwifairways.co.nz/images/share-image.jpg" />

        {/* Twitter Card */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Kiwi Fairways" />
        <meta name="twitter:description" content="Your ultimate golf course guide for New Zealand." />
        <meta name="twitter:image" content="https://kiwifairways.co.nz/images/share-image.jpg" />
        
      </Head>
      <Container size={1500} px={20} py={20}>
        <Header />
        <Group gap="sm" wrap="wrap" mt={24} mb={20}>
          <Filters
            search={search}
            region={region}
            holes={holes}
            onSearch={setSearch}
            onRegionChange={setRegion}
            onHolesChange={setHoles}
            onClear={clearFilters}
            courses={courses}
            opened={openPanel === 'filters'}
            onOpenedChange={panelHandler('filters')}
          />
          <ColumnPicker
            groups={COLUMN_GROUPS}
            columnsToggle={columnsToggle}
            setColumnsToggle={setColumnsToggle}
            resetColumnsToggle={resetColumnsToggle}
            opened={openPanel === 'columns'}
            onOpenedChange={panelHandler('columns')}
          />
          <LocationSearch onLocationSelect={setUserLocation} />
        </Group>
        <ActiveFilterPills
          search={search}
          region={region}
          holes={holes}
          onSearch={setSearch}
          onRegionChange={setRegion}
          onHolesChange={setHoles}
          onClear={clearFilters}
        />
        {user && playedError && (
          <Alert color="red" radius="md" mb={20}>
            {playedError}
          </Alert>
        )}
        {loading ? (
          <div className="loading-container">
            <div className="loading-spinner"></div>
            <p className="loading-text">Loading courses...</p>
          </div>
        ) : (
          <CourseInfoTable
            courses={courses}
            rankings={rankings}
            playedByCourse={playedByCourse}
            savingPlayed={savingPlayed}
            columns={effectiveColumns}
            search={search}
            region={region}
            holes={holes}
            userLocation={userLocation}
          />
        )}
      </Container>
    </>
  );
}