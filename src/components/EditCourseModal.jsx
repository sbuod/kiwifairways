import React, { useState } from 'react';
import { Alert, Button, Group, Modal, NumberInput, Stack, Textarea } from '@mantine/core';

// Edit the favourite hole and notes for one course. Give it a `key` of the
// course id so it starts fresh each time.
export function EditCourseModal({ course, isRanked, onSave, onUnrank, onClose }) {
  const [hole, setHole] = useState(course.favouriteHole ?? '');
  const [notes, setNotes] = useState(course.notes ?? '');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setFailed(false);
    const saved = await onSave(course.id, hole === '' ? null : Number(hole), notes.trim() || null);
    setSaving(false);
    if (saved) onClose();
    else setFailed(true);
  };

  return (
    <Modal opened onClose={onClose} title={course.name} centered>
      <form onSubmit={handleSubmit}>
        <Stack gap="md">
          {failed && <Alert color="red">Couldn&apos;t save your changes. Please try again.</Alert>}
          <NumberInput
            label="Favourite hole"
            placeholder="1 to 18"
            min={1}
            max={18}
            clampBehavior="strict"
            allowDecimal={false}
            allowNegative={false}
            value={hole}
            onChange={setHole}
          />
          <Textarea
            label="Why it's my favourite"
            autosize
            minRows={3}
            maxRows={10}
            value={notes}
            onChange={(event) => setNotes(event.currentTarget.value)}
          />
          <Group justify="space-between">
            {isRanked ? (
              <Button variant="subtle" color="gray" onClick={() => { onUnrank(course.id); onClose(); }}>
                Remove from ranking
              </Button>
            ) : <span />}
            <Button type="submit" color="var(--header-green)" loading={saving}>Save</Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
