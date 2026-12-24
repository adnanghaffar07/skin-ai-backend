import { useCallback, useEffect, useState } from 'react';
import { deleteNote, listNotes, ServerNote } from '../api/consultations';
import { getSession } from '../api/session';
import type { Consultation } from '../data/consultations';

const initialsOf = (name: string) =>
  name
    .replace(/^Dr\.?\s+/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0].toUpperCase())
    .join('');

/** "2026-10-16" -> "16 Oct 2026", without moving the day for the phone's time zone. */
const shortDate = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

export const toConsultation = (note: ServerNote): Consultation => ({
  id: note.id,
  doctor: note.doctor_name,
  initials: initialsOf(note.doctor_name),
  role: 'Dermatologist',
  date: shortDate(note.visited_on),
  visitedOn: note.visited_on,
  title: note.title ?? undefined,
  hasAttachment: !!note.photo_url,
  attachment: note.photo_url ?? undefined,
  note: note.notes,
  photo: note.doctor_photo_url ? { uri: note.doctor_photo_url } : undefined,
});

// Shared by the history, detail and edit screens, so moving between them shows the same list straight away.
let cache: Consultation[] | null = null;

/** The signed-in person's consultation notes (kept on their account). Guests have none: notes need an account. */
export function useConsultationNotes() {
  const [notes, setNotes] = useState<Consultation[] | null>(cache);
  const [failed, setFailed] = useState(false);
  const signedIn = !!getSession();

  const refresh = useCallback(() => {
    if (!getSession()) {
      setNotes([]);
      return;
    }
    setFailed(false);
    listNotes()
      .then(list => {
        cache = list.map(toConsultation);
        setNotes(cache);
      })
      .catch(() => setFailed(true));
  }, []);

  useEffect(refresh, [refresh]);

  const remove = useCallback(
    async (id: string) => {
      await deleteNote(id);
      cache = (cache ?? []).filter(note => note.id !== id);
      setNotes(cache);
    },
    [],
  );

  return { notes: notes ?? [], loaded: notes !== null, failed, signedIn, refresh, remove, find: (id: string) => notes?.find(note => note.id === id) };
}
