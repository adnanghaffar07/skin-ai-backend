'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { showAlert } from '@/clara/components/common/AppAlert';
import { useConsultationNotes } from '@/clara/hooks/useConsultationNotes';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { VisitDetailCard } from '@/web/ui/account/visit';
import { PageHead } from '@/web/ui/kit';

/** The app's ConsultationDetailScreen: one consultation note in full. */
export default function ConsultationDetailPage() {
  return (
    <AppShell>
      <ConsultationDetail />
    </AppShell>
  );
}

function ConsultationDetail() {
  const router = useRouter();
  const id = useSearchParams().get('id') ?? '';
  const { find, loaded, remove } = useConsultationNotes();
  const visit = find(id);

  const confirmDelete = () =>
    showAlert('Delete this note?', 'Its photos are deleted too. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          remove(id)
            .then(() => router.replace(routes.consultations))
            .catch(() => showAlert('Note not deleted', 'Please try again.')),
      },
    ]);

  return (
    <div className="c-page c-narrow c-accp">
      <PageHead eyebrow="Consultation history" title="View detail" back fallback={routes.consultations} />
      <div className="c-accp-visits">{visit ? <VisitDetailCard visit={visit} onDelete={confirmDelete} /> : <p className="c-accp-message">{loaded ? 'This note was deleted.' : 'Loading…'}</p>}</div>
    </div>
  );
}
