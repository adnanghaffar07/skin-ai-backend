'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { showAlert } from '@/clara/components/common/AppAlert';
import { useConsultationNotes } from '@/clara/hooks/useConsultationNotes';
import { useAccountGate } from '@/web/hooks';
import { consultationRoutes } from '@/web/ui/account/consultationRoutes';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { AddNotesButton, ConsultationCard } from '@/web/ui/account/visit';
import { EmptyState, ICONS, PageHead } from '@/web/ui/kit';

/** The app's ConsultationHistoryScreen: the person's own notes about dermatologist visits, kept on their account. */
export default function ConsultationHistoryPage() {
  return (
    <AppShell>
      <ConsultationHistory />
    </AppShell>
  );
}

function ConsultationHistory() {
  const router = useRouter();
  const { notes, loaded, failed, signedIn: signedInNow, refresh, remove } = useConsultationNotes();
  const { signIn, createAccount } = useAccountGate();
  // The session lives in this browser; read it after mount so the first render matches the static page.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const signedIn = mounted && signedInNow;

  const add = () => {
    if (signedIn) {
      router.push(consultationRoutes.add);
      return;
    }
    showAlert('Sign in to keep notes', 'Consultation notes are saved to your account, so they are safe and on all your devices.', [
      { text: 'Not now', style: 'cancel' },
      { text: 'Sign in', onPress: signIn },
      { text: 'Create account', onPress: createAccount },
    ]);
  };
  const confirmDelete = (id: string) =>
    showAlert('Delete this note?', 'Its photos are deleted too. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove(id).catch(() => showAlert('Note not deleted', 'Please try again.')) },
    ]);

  const message = !mounted
    ? null
    : !signedIn
      ? 'Keep notes from your dermatologist visits: advice, questions and photos. Sign in to start.'
      : failed
        ? 'Your notes could not be loaded. Tap to try again.'
        : !loaded
          ? 'Loading your notes…'
          : null;
  const empty = mounted && signedIn && loaded && !failed && notes.length === 0;

  return (
    <div className="c-page c-narrow c-accp">
      <PageHead eyebrow="Profile" title="Consultation history" back fallback={routes.profile} />
      <div className="c-accp-visits">
        {message ? (
          failed ? (
            <button type="button" className="c-accp-message" onClick={refresh}>
              {message}
            </button>
          ) : (
            <p className="c-accp-message">{message}</p>
          )
        ) : null}
        {notes.map(visit => (
          <ConsultationCard key={visit.id} visit={visit} onView={() => router.push(consultationRoutes.detail(visit.id))} onDelete={() => confirmDelete(visit.id)} />
        ))}
        {empty ? (
          <EmptyState icon={ICONS.note} title="No notes yet" body="Add one after your next visit." action="Add notes" onAction={add} />
        ) : (
          <AddNotesButton label="Add notes" onClick={add} />
        )}
      </div>
    </div>
  );
}
