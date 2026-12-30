import { useState, useEffect } from 'react';
import { Alert, Button } from '@mantine/core';
import { supabase } from '../lib/supabase';
import classes from '../styles/activity.module.css';
import toolbar from '../styles/toolbar.module.css';

const YES_NO = [
  { value: true, label: 'Yes' },
  { value: false, label: 'No' }
];
const numbers = (max) => Array.from({ length: max + 1 }, (_, n) => ({ value: n, label: n }));

// A question with a grid of same-sized buttons
function Choices({ question, options, columns, onSelect }) {
  return (
    <>
      <p className={classes.question}>{question}</p>
      <div className={classes.choices} style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}>
        {options.map(option => (
          <Button
            key={String(option.value)}
            variant="default"
            radius="md"
            className={classes.choice}
            onClick={() => onSelect(option.value)}
          >
            {option.label}
          </Button>
        ))}
      </div>
    </>
  );
}

function RoundHeader({ hole, par, courseName, teeName, children }) {
  return (
    <div className={classes.cardHeader}>
      <div>
        <h2 className={classes.cardTitle}>
          Hole {hole} {par && `(Par ${par})`}
        </h2>
        <div className={classes.cardSub}>{courseName}, {teeName}</div>
      </div>
      {children && <div className={classes.cardStats}>{children}</div>}
    </div>
  );
}

function RoundActions({ onCancel, onSave, saving, saveLabel }) {
  return (
    <div className={classes.cardFooter}>
      <Button variant="subtle" color="gray" size="compact-sm" className={toolbar.quietAction} onClick={onCancel} disabled={saving}>
        Cancel Round
      </Button>
      {onSave && (
        <Button size="sm" radius="xl" onClick={onSave} loading={saving}>
          {saveLabel}
        </Button>
      )}
    </div>
  );
}

// Quick Stats Mode Component
function QuickStatsMode({
  holeData,
  currentHole,
  setCurrentHole,
  quickStats,
  setQuickStats,
  teeInfo,
  courseName,
  onCancel,
  onSuccess,
  userId,
  courseId,
  teeId,
  roundDate
}) {
  const [hitFairway, setHitFairway] = useState(null);
  const [hitGreen, setHitGreen] = useState(null);
  const [putts, setPutts] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const currentHolePar = holeData.find(h => h.hole_number === currentHole)?.par;
  const isPar3 = currentHolePar === 3;

  const roundComplete = quickStats.length >= teeInfo.num_holes;

  // Penalties is the last question, so it arrives here with the tap
  const handleNextHole = (penalties) => {
    // Save hole data
    const holeStats = {
      hole: currentHole,
      hitFairway: isPar3 ? null : hitFairway,
      hitGreen,
      penalties,
      putts: putts
    };

    setQuickStats([...quickStats, holeStats]);

    // Move to the next hole and clear the answers
    if (currentHole < teeInfo.num_holes) setCurrentHole(currentHole + 1);
    setHitFairway(null);
    setHitGreen(null);
    setPutts(null);
  };

  const handleSaveRound = async () => {
    setSubmitting(true);
    try {
      // TODO: Save to database
      console.log('Saving quick stats round:', {
        userId,
        courseId,
        teeId,
        roundDate,
        quickStats
      });
      alert('Round saved successfully! (Database integration pending)');
      onSuccess();
    } catch (err) {
      console.error('Error saving round:', err);
      alert('Failed to save round');
    } finally {
      setSubmitting(false);
    }
  };

  // Calculate summary stats
  const fairwaysHit = quickStats.filter(h => h.hitFairway === true).length;
  const fairwayOpportunities = quickStats.filter(h => h.hitFairway !== null).length;
  const greensHit = quickStats.filter(h => h.hitGreen === true).length;
  const totalPenalties = quickStats.reduce((sum, h) => sum + h.penalties, 0);
  const totalPutts = quickStats.reduce((sum, h) => sum + h.putts, 0);

  return (
    <>
      <div className={classes.card}>
        <RoundHeader hole={currentHole} par={currentHolePar} courseName={courseName} teeName={teeInfo.tee_name}>
          {currentHole > 1 && (
            <>
              <div>{fairwaysHit}/{fairwayOpportunities} FIR, {greensHit}/{quickStats.length} GIR</div>
              <div>{totalPutts} putts, {totalPenalties} penalties</div>
            </>
          )}
        </RoundHeader>

        {/* One question at a time, always in the same place */}
        <div className={classes.cardBody}>
          {roundComplete && <p className={classes.muted}>Round complete. Save it below.</p>}

          {/* Step 1: Fairway (skip on Par 3s) */}
          {!roundComplete && !isPar3 && hitFairway === null && (
            <Choices question="Hit fairway?" options={YES_NO} columns={2} onSelect={setHitFairway} />
          )}

          {/* Step 2: Green in Regulation */}
          {!roundComplete && (isPar3 || hitFairway !== null) && hitGreen === null && (
            <Choices question="Hit green in regulation?" options={YES_NO} columns={2} onSelect={setHitGreen} />
          )}

          {/* Step 3: Putts */}
          {hitGreen !== null && putts === null && (
            <Choices question="Number of putts" options={numbers(4)} columns={5} onSelect={setPutts} />
          )}

          {/* Step 4: Penalties (auto-advance to next hole) */}
          {putts !== null && (
            <Choices question="Penalty strokes" options={numbers(3)} columns={4} onSelect={handleNextHole} />
          )}
        </div>

        <RoundActions
          onCancel={onCancel}
          onSave={quickStats.length > 0 ? handleSaveRound : null}
          saving={submitting}
          saveLabel="Save Round"
        />
      </div>

      {/* Previous Holes Summary */}
      {quickStats.length > 0 && (
        <div className={classes.card}>
          <h3 className={classes.listTitle}>Completed holes</h3>
          <ul className={classes.list}>
            {quickStats.map((hole, idx) => (
              <li key={idx}>
                <span>Hole {hole.hole}</span>
                <span className={classes.tags}>
                  {hole.hitFairway !== null && (
                    <span className={`${classes.tag} ${hole.hitFairway ? classes.tagGood : ''}`}>
                      {hole.hitFairway ? 'Fairway' : 'Missed fairway'}
                    </span>
                  )}
                  <span className={`${classes.tag} ${hole.hitGreen ? classes.tagGood : ''}`}>
                    {hole.hitGreen ? 'GIR' : 'Missed green'}
                  </span>
                  {hole.penalties > 0 && (
                    <span className={`${classes.tag} ${classes.tagWarn}`}>
                      {hole.penalties} {hole.penalties === 1 ? 'penalty' : 'penalties'}
                    </span>
                  )}
                  <span className={classes.tag}>{hole.putts} {hole.putts === 1 ? 'putt' : 'putts'}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

export default function AddRoundForm({
  courseId,
  courseName,
  teeId,
  teeInfo,
  roundDate,
  userId,
  onSuccess,
  onCancel
}) {
  // Tracking mode: null = not chosen, 'quick' = Quick Stats, 'full' = Full Analysis
  const [trackingMode, setTrackingMode] = useState(null);

  const [currentHole, setCurrentHole] = useState(1);
  const [currentShot, setCurrentShot] = useState(1);
  const [shots, setShots] = useState([]); // All shots in the round (Full Analysis mode)
  const [quickStats, setQuickStats] = useState([]); // Quick stats per hole (Quick Stats mode)
  const [currentShotType, setCurrentShotType] = useState('tee-shot');
  const [currentResult, setCurrentResult] = useState(null);
  const [holeData, setHoleData] = useState([]); // Par for each hole
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Fetch hole data (pars) for the selected tee
  useEffect(() => {
    async function fetchHoleData() {
      try {
        const { data, error } = await supabase
          .from('course_holes')
          .select('hole_number, par')
          .eq('tee_id', teeId)
          .order('hole_number');

        if (error) throw error;
        setHoleData(data || []);
      } catch (err) {
        console.error('Error fetching hole data:', err);
        setError('Failed to load hole information');
      }
    }

    fetchHoleData();
  }, [teeId]);

  const allShotTypes = [
    { value: 'tee-shot', label: 'Tee Shot' },
    { value: 'approach', label: 'Approach' },
    { value: 'recovery', label: 'Recovery' },
    { value: 'lay-up', label: 'Lay Up' },
    { value: 'pitch', label: 'Pitch' },
    { value: 'chip', label: 'Chip' },
    { value: 'bunker', label: 'Bunker' },
    { value: 'putt', label: 'Putt' },
    { value: 'penalty', label: 'Penalty' }
  ];

  const allShotResults = [
    { value: 'fairway', label: 'Fairway' },
    { value: 'left', label: 'Left' },
    { value: 'big-left', label: 'Big Left' },
    { value: 'right', label: 'Right' },
    { value: 'big-right', label: 'Big Right' },
    { value: 'short', label: 'Short' },
    { value: 'long', label: 'Long' },
    { value: 'green', label: 'Green' },
    { value: 'same-bunker', label: 'Same Bunker 😤' },
    { value: 'in-hole', label: 'In Hole 🎉' },
    // Chip-specific results
    { value: 'gimme', label: 'Gimme' },
    { value: 'makeable', label: 'Makeable' },
    { value: 'lag', label: 'Lag' },
    { value: 'missed-green', label: 'Missed Green' },
    // Approach-specific results
    { value: 'under-6-feet', label: '<6 Feet' },
    { value: '6-20-feet', label: '6-20 Feet' },
    { value: '20-plus-feet', label: '20+ Feet' },
    { value: 'missed-short', label: 'Missed Short' },
    { value: 'missed-long', label: 'Missed Long' },
    { value: 'missed-left', label: 'Missed Left' },
    { value: 'missed-right', label: 'Missed Right' }
  ];

  // Get current hole's par
  const getCurrentHolePar = () => {
    const hole = holeData.find(h => h.hole_number === currentHole);
    return hole ? hole.par : null;
  };

  // Filter results based on shot type
  const getAvailableResults = () => {
    const currentHolePar = getCurrentHolePar();
    const isPar3 = currentHolePar === 3;

    // Putts - limited directional options with in-hole first
    if (currentShotType === 'putt') {
      const order = ['in-hole', 'short', 'long', 'left', 'right'];
      return order.map(value => allShotResults.find(r => r.value === value)).filter(Boolean);
    }

    // Penalty shots - just mark where you're dropping (no fairway on par 3)
    if (currentShotType === 'penalty') {
      const options = isPar3
        ? ['left', 'right']
        : ['fairway', 'left', 'right'];
      return allShotResults.filter(r => options.includes(r.value));
    }

    // Bunker shots
    if (currentShotType === 'bunker') {
      return allShotResults.filter(r =>
        ['green', 'short', 'long', 'left', 'right', 'same-bunker', 'in-hole'].includes(r.value)
      );
    }

    // Chip - proximity-based results
    if (currentShotType === 'chip') {
      const order = ['in-hole', 'gimme', 'makeable', 'lag', 'missed-green'];
      return order.map(value => allShotResults.find(r => r.value === value)).filter(Boolean);
    }

    // Pitch - same proximity tracking as approach shots
    if (currentShotType === 'pitch') {
      const order = ['in-hole', 'under-6-feet', '6-20-feet', '20-plus-feet', 'missed-short', 'missed-long', 'missed-left', 'missed-right'];
      return order.map(value => allShotResults.find(r => r.value === value)).filter(Boolean);
    }

    // Tee shot
    if (currentShotType === 'tee-shot') {
      if (isPar3) {
        // Par 3 tee shots use same proximity tracking as approach shots
        const order = ['in-hole', 'under-6-feet', '6-20-feet', '20-plus-feet', 'missed-short', 'missed-long', 'missed-left', 'missed-right'];
        return order.map(value => allShotResults.find(r => r.value === value)).filter(Boolean);
      }

      const isPar5 = currentHolePar === 5;

      if (isPar5) {
        // Par 5: can't reach green from tee
        const order = ['fairway', 'short', 'long', 'left', 'right', 'big-left', 'big-right'];
        return order.map(value => allShotResults.find(r => r.value === value)).filter(Boolean);
      }

      // Par 4: standard tee shot results
      const order = ['fairway', 'green', 'short', 'long', 'left', 'right', 'big-left', 'big-right'];
      return order.map(value => allShotResults.find(r => r.value === value)).filter(Boolean);
    }

    // Approach shots - proximity + miss pattern tracking
    if (currentShotType === 'approach') {
      const order = ['in-hole', 'under-6-feet', '6-20-feet', '20-plus-feet', 'missed-short', 'missed-long', 'missed-left', 'missed-right'];
      return order.map(value => allShotResults.find(r => r.value === value)).filter(Boolean);
    }

    // Recovery / Lay-up - standard directional results
    if (['recovery', 'lay-up'].includes(currentShotType)) {
      const order = ['fairway', 'green', 'short', 'long', 'left', 'right', 'big-left', 'big-right'];
      return order.map(value => allShotResults.find(r => r.value === value)).filter(Boolean);
    }

    // Default - standard directional results (shouldn't hit this often)
    const order = ['fairway', 'green', 'short', 'long', 'left', 'right', 'big-left', 'big-right'];
    return order.map(value => allShotResults.find(r => r.value === value)).filter(Boolean);
  };

  const shotResults = getAvailableResults();

  const flawOptions = [
    { value: 'execution', label: 'Execution' },
    { value: 'mental', label: 'Mental' }
  ];

  // Only misses need flaw analysis
  const needsFlawAnalysis = (result) => {
    // Success results don't need flaw
    const successResults = ['fairway', 'green', 'in-hole', 'gimme', 'makeable', 'lag',
                           'under-6-feet', '6-20-feet', '20-plus-feet'];
    if (successResults.includes(result)) return false;

    // Everything else is a miss that needs flaw analysis
    return true;
  };

  // Get previous shot result to determine available shot types
  const getPreviousShot = () => {
    const holeShots = getCurrentHoleShots();
    return holeShots.length > 0 ? holeShots[holeShots.length - 1] : null;
  };

  // Filter shot types based on previous shot result
  const getAvailableShotTypes = () => {
    const previousShot = getPreviousShot();

    // First shot is always tee shot (already set)
    if (!previousShot) {
      return allShotTypes.filter(t => t.value === 'tee-shot');
    }

    // After green, must be putt (already auto-set)
    if (previousShot.result === 'green') {
      return allShotTypes.filter(t => t.value === 'putt');
    }

    // After chip on green (gimme/makeable/lag), must be putt
    if (['gimme', 'makeable', 'lag'].includes(previousShot.result)) {
      return allShotTypes.filter(t => t.value === 'putt');
    }

    // After approach on green (any proximity), must be putt
    if (['under-6-feet', '6-20-feet', '20-plus-feet'].includes(previousShot.result)) {
      return allShotTypes.filter(t => t.value === 'putt');
    }

    // After missed putt, must be putt again
    if (previousShot.type === 'putt' && previousShot.result !== 'in-hole') {
      return allShotTypes.filter(t => t.value === 'putt');
    }

    // After same bunker, must be bunker again
    if (previousShot.result === 'same-bunker') {
      return allShotTypes.filter(t => t.value === 'bunker');
    }

    // After penalty following a tee shot, allow re-teeing
    if (previousShot.type === 'penalty') {
      const holeShots = getCurrentHoleShots();
      const shotBeforePenalty = holeShots.length >= 2 ? holeShots[holeShots.length - 2] : null;
      if (shotBeforePenalty && shotBeforePenalty.type === 'tee-shot') {
        return allShotTypes.filter(t => ['tee-shot', 'recovery', 'approach', 'pitch', 'chip', 'penalty'].includes(t.value));
      }
    }

    // After fairway - good position (no penalty needed)
    if (previousShot.result === 'fairway') {
      const currentHolePar = getCurrentHolePar();
      const isPar5 = currentHolePar === 5;
      const isSecondShot = previousShot.type === 'tee-shot';

      // Lay-up only available on second shot of par 5s
      if (isPar5 && isSecondShot) {
        return allShotTypes.filter(t =>
          ['approach', 'lay-up'].includes(t.value)
        );
      }
      // Otherwise just approach
      return allShotTypes.filter(t => t.value === 'approach');
    }

    // After miss (left, right, big-left, big-right) - need recovery options
    if (['left', 'right', 'big-left', 'big-right'].includes(previousShot.result)) {
      return allShotTypes.filter(t =>
        ['recovery', 'approach', 'pitch', 'chip', 'bunker', 'penalty'].includes(t.value)
      );
    }

    // After short/long - various options
    if (['short', 'long'].includes(previousShot.result)) {
      return allShotTypes.filter(t =>
        ['approach', 'recovery', 'pitch', 'chip', 'bunker', 'penalty'].includes(t.value)
      );
    }

    // Default - exclude tee-shot
    return allShotTypes.filter(t => t.value !== 'tee-shot');
  };

  // Get shots for current hole
  const getCurrentHoleShots = () => {
    return shots.filter(shot => shot.hole === currentHole);
  };

  const shotTypes = getAvailableShotTypes();

  // Record a shot and move on to the next shot or hole.
  // flaw is 'execution' or 'mental' for a miss, null for a good shot or penalty
  const recordShot = (type, result, flaw = null) => {
    setShots([...shots, { hole: currentHole, shotNumber: currentShot, type, result, flaw }]);
    setCurrentResult(null);
    setError('');

    if (result === 'in-hole') {
      if (currentHole < teeInfo.num_holes) {
        setCurrentHole(currentHole + 1);
        setCurrentShot(1);
        setCurrentShotType('tee-shot');
      }
      return;
    }

    setCurrentShot(currentShot + 1);

    // Choose the next shot type when there's only one it could be
    if (['green', 'gimme', 'makeable', 'lag', 'under-6-feet', '6-20-feet', '20-plus-feet'].includes(result) || type === 'putt') {
      setCurrentShotType('putt');
    } else if (result === 'same-bunker') {
      setCurrentShotType('bunker');
    } else if (result === 'fairway') {
      // On a par 5 the second shot could also be a lay-up
      const canLayUp = getCurrentHolePar() === 5 && type === 'tee-shot';
      setCurrentShotType(canLayUp ? null : 'approach');
    } else {
      setCurrentShotType(null);
    }
  };

  // A penalty has no result to choose, so it's recorded straight away
  const handleTypeSelect = (type) => {
    if (type === 'penalty') recordShot(type, null);
    else setCurrentShotType(type);
  };

  // Good shots are recorded straight away; misses ask what went wrong first
  const handleResultSelect = (result) => {
    if (needsFlawAnalysis(result)) setCurrentResult(result);
    else recordShot(currentShotType, result);
  };

  // Handle saving the round
  const handleSaveRound = async () => {
    if (shots.length === 0) {
      setError('No shots recorded. Please add at least one shot.');
      return;
    }

    setSubmitting(true);

    try {
      // TODO: Save to database
      // 1. Create round record
      // 2. Create shot records for each shot
      // For now, just log the data
      console.log('Saving round:', {
        userId,
        courseId,
        teeId,
        roundDate,
        shots
      });

      alert('Round saved successfully! (Database integration pending)');
      onSuccess();
    } catch (err) {
      console.error('Error saving round:', err);
      setError('Failed to save round. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // Calculate total score for completed holes
  const calculateScore = () => {
    let totalShots = 0;
    let totalPar = 0;

    for (let hole = 1; hole <= currentHole; hole++) {
      const holeShots = shots.filter(s => s.hole === hole);
      if (!holeShots.some(s => s.result === 'in-hole')) continue;
      totalShots += holeShots.length;

      const holePar = holeData.find(h => h.hole_number === hole)?.par || 0;
      totalPar += holePar;
    }

    return { totalShots, score: totalShots - totalPar };
  };

  const { totalShots, score } = calculateScore();
  const currentHolePar = getCurrentHolePar();
  const currentHoleShots = getCurrentHoleShots();
  // The last hole stays on screen once it's finished
  const roundComplete = currentHoleShots.some(s => s.result === 'in-hole');

  if (holeData.length === 0) {
    return (
      <div className={classes.card}>
        <div className={classes.empty}>
          <p className={classes.muted}>{error || 'Loading hole information...'}</p>
          <Button variant="default" radius="xl" className={toolbar.trigger} onClick={onCancel}>Cancel</Button>
        </div>
      </div>
    );
  }

  // Tracking mode selection screen
  if (!trackingMode) {
    return (
      <div className={classes.card}>
        <div className={classes.cardHeader}>
          <div>
            <h2 className={classes.cardTitle}>How do you want to track this round?</h2>
            <div className={classes.cardSub}>{courseName}, {teeInfo.tee_name}</div>
          </div>
        </div>
        <div className={classes.cardBody}>
          <button type="button" className={classes.mode} onClick={() => setTrackingMode('quick')}>
            <span className={classes.modeTitle}>
              Quick Stats <span className={classes.tag}>2-3 min</span>
            </span>
            <span className={classes.muted}>
              Fairways, greens, penalties and putts for each hole. Good for casual rounds.
            </span>
          </button>
          <button type="button" className={classes.mode} onClick={() => setTrackingMode('full')}>
            <span className={classes.modeTitle}>
              Full Analysis <span className={classes.tag}>25-35 min</span>
            </span>
            <span className={classes.muted}>
              Every shot, and whether a miss was execution or mental. For rounds you want to learn from.
            </span>
          </button>
        </div>
        <div className={classes.cardFooter}>
          <Button variant="subtle" color="gray" size="compact-sm" className={toolbar.quietAction} onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  // Quick Stats Mode
  if (trackingMode === 'quick') {
    return <QuickStatsMode
      holeData={holeData}
      currentHole={currentHole}
      setCurrentHole={setCurrentHole}
      quickStats={quickStats}
      setQuickStats={setQuickStats}
      teeInfo={teeInfo}
      courseName={courseName}
      onCancel={onCancel}
      onSuccess={onSuccess}
      userId={userId}
      courseId={courseId}
      teeId={teeId}
      roundDate={roundDate}
    />;
  }

  // Full Analysis Mode (rest of component)
  return (
    <>
      {error && (
        <Alert color="red" radius="md" mb={20} onClose={() => setError('')} withCloseButton>
          {error}
        </Alert>
      )}

      <div className={classes.card}>
        <RoundHeader hole={currentHole} par={currentHolePar} courseName={courseName} teeName={teeInfo.tee_name}>
          {currentHole > 1 && (
            <>
              <div>Total shots: {totalShots}</div>
              <div>{score > 0 ? `+${score}` : score === 0 ? 'Even par' : score}</div>
            </>
          )}
        </RoundHeader>

        {/* Shot Entry Form: one grid that changes between shot type, result and flaw */}
        <div className={classes.cardBody}>
          {roundComplete && <p className={classes.muted}>Round complete. Save it below.</p>}

          {/* Shot Type */}
          {!roundComplete && !currentShotType && (
            <Choices
              question={`Shot ${currentShot}: what type of shot?`}
              options={shotTypes}
              columns={3}
              onSelect={handleTypeSelect}
            />
          )}

          {/* Result */}
          {!roundComplete && currentShotType && !currentResult && (
            <Choices
              question={`Shot ${currentShot}, ${allShotTypes.find(t => t.value === currentShotType)?.label.toLowerCase()}: where did it go?`}
              options={shotResults}
              columns={3}
              onSelect={handleResultSelect}
            />
          )}

          {/* Flaw Analysis (only on misses) */}
          {!roundComplete && currentShotType && currentResult && (
            <Choices
              question="What went wrong?"
              options={flawOptions}
              columns={2}
              onSelect={(flaw) => recordShot(currentShotType, currentResult, flaw)}
            />
          )}
        </div>

        <RoundActions
          onCancel={onCancel}
          onSave={shots.length > 0 ? handleSaveRound : null}
          saving={submitting}
          saveLabel={`Save Round (${shots.length} ${shots.length === 1 ? 'shot' : 'shots'})`}
        />
      </div>

      {/* Current Hole Shots - Below entry form to keep form position stable */}
      {currentHoleShots.length > 0 && (
        <div className={classes.card}>
          <h3 className={classes.listTitle}>Hole {currentHole} shots</h3>
          <ul className={classes.list}>
            {currentHoleShots.map((shot, idx) => (
              <li key={idx}>
                <span className={classes.shotText}>
                  <span className={classes.shotNumber}>{shot.shotNumber}</span>
                  {allShotTypes.find(t => t.value === shot.type)?.label}
                  {shot.result && ` → ${allShotResults.find(r => r.value === shot.result)?.label}`}
                </span>
                {shot.flaw && (
                  <span className={`${classes.tag} ${classes.tagWarn}`}>
                    {shot.flaw === 'execution' ? 'Execution' : 'Mental'}
                  </span>
                )}
                <Button
                  size="compact-sm"
                  variant="subtle"
                  className={toolbar.primaryAction}
                  onClick={() => {
                    // Remove this shot and all subsequent shots on this hole
                    const updatedShots = shots.filter(s =>
                      s.hole !== currentHole || s.shotNumber < shot.shotNumber
                    );
                    setShots(updatedShots);

                    // Reset to this shot number
                    setCurrentShot(shot.shotNumber);
                    setCurrentShotType(shot.shotNumber === 1 ? 'tee-shot' : null);
                    setCurrentResult(null);
                  }}
                >
                  Edit
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
