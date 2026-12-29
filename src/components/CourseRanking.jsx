import React, { useRef, useState } from 'react';
import { ActionIcon } from '@mantine/core';
import { IconGripVertical } from '@tabler/icons-react';
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CourseName, Missing } from './tableStyle';
import classes from '../styles/ranking.module.css';

// Ranked and unranked courses are one draggable list with this heading in
// between: anything above it is ranked, anything below it isn't.
const DIVIDER = '__not-ranked-yet__';

const verticalOnly = ({ transform }) => ({ ...transform, x: 0 });

const moveStyle = (transform, transition) => ({
  transform: transform ? `translate3d(0, ${Math.round(transform.y)}px, 0)` : undefined,
  transition,
});

// The position number, which can be typed over to move the course
function PositionInput({ name, position, onMove }) {
  const [draft, setDraft] = useState(null);
  const cancelled = useRef(false);

  const finish = () => {
    const typed = parseInt(draft, 10);
    if (!cancelled.current && typed > 0 && typed !== position) onMove(typed);
    cancelled.current = false;
    setDraft(null);
  };

  return (
    <input
      className={classes.position}
      inputMode="numeric"
      maxLength={3}
      placeholder="–"
      aria-label={`Position of ${name}`}
      title="Type a position"
      value={draft ?? position ?? ''}
      onFocus={(event) => event.target.select()}
      onChange={(event) => setDraft(event.target.value.replace(/\D/g, ''))}
      onBlur={finish}
      onKeyDown={(event) => {
        if (event.key === 'Escape') cancelled.current = true;
        if (event.key === 'Enter' || event.key === 'Escape') event.target.blur();
      }}
    />
  );
}

function CourseRow({ course, position, onMove, onEdit }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: course.id });

  return (
    <li
      ref={setNodeRef}
      className={classes.row}
      data-dragging={isDragging || undefined}
      style={moveStyle(transform, transition)}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        className={classes.handle}
        {...attributes}
        {...listeners}
        aria-label={`Drag ${course.name}`}
      >
        <IconGripVertical size={18} />
      </button>
      <PositionInput name={course.name} position={position} onMove={onMove} />
      <div className={classes.name}><CourseName name={course.name} website={course.website} /></div>
      <div className={classes.region}>{course.region || <Missing>–</Missing>}</div>
      <div className={classes.hole}>{course.favouriteHole ?? <Missing>–</Missing>}</div>
      <div className={classes.notes}>{course.notes || <Missing>–</Missing>}</div>
      <ActionIcon variant="subtle" color="var(--header-green)" onClick={onEdit} aria-label={`Edit ${course.name}`} title="Edit">
        ✏️
      </ActionIcon>
    </li>
  );
}

function Divider({ children }) {
  const { setNodeRef, transform, transition } = useSortable({ id: DIVIDER, disabled: { draggable: true } });
  return (
    <li ref={setNodeRef} className={classes.divider} style={moveStyle(transform, transition)}>
      {children}
    </li>
  );
}

export function CourseRanking({ courses, rankedIds, onRankingChange, onEdit }) {
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const byId = new Map(courses.map((course) => [course.id, course]));
  const ranked = rankedIds.filter((id) => byId.has(id));
  const unranked = courses
    .filter((course) => !rankedIds.includes(course.id))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((course) => course.id);
  const items = [...ranked, DIVIDER, ...unranked];

  const handleDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    const moved = arrayMove(items, items.indexOf(active.id), items.indexOf(over.id));
    const next = moved.slice(0, moved.indexOf(DIVIDER));
    if (next.join() !== ranked.join()) onRankingChange(next);
  };

  const moveTo = (id, position) => {
    const next = ranked.filter((other) => other !== id);
    next.splice(position - 1, 0, id);
    if (next.join() !== ranked.join()) onRankingChange(next);
  };

  const row = (id, index) => (
    <CourseRow
      key={id}
      course={byId.get(id)}
      position={index}
      onMove={(position) => moveTo(id, position)}
      onEdit={() => onEdit(byId.get(id))}
    />
  );

  return (
    <div className={classes.box}>
      <div className={classes.header}>
        <span />
        <span className={classes.rankTitle}>Rank</span>
        <span>Course</span>
        <span className={classes.region}>Region</span>
        <span className={classes.hole}>Favourite Hole</span>
        <span className={classes.notes}>Why It&apos;s My Favourite</span>
        <span />
      </div>
      {courses.length === 0 ? (
        <p className={classes.hint}>You haven&apos;t added any courses yet</p>
      ) : (
        <DndContext
          id="course-ranking"
          sensors={sensors}
          collisionDetection={closestCenter}
          modifiers={[verticalOnly]}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={items} strategy={verticalListSortingStrategy}>
            <ul className={classes.list}>
              {ranked.map((id, index) => row(id, index + 1))}
              <Divider key={DIVIDER}>
                <strong>Not ranked yet</strong>
                <span>
                  {unranked.length === 0
                    ? "You've ranked every course you've played"
                    : 'Drag a course above this line, or type its position'}
                </span>
              </Divider>
              {unranked.map((id) => row(id))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}
