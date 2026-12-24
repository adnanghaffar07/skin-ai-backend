'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo } from 'react';
import { track } from '@/clara/analytics/track';
import { answerNotesFor, NOTHING_STANDS_OUT, photoFindings } from '@/clara/analysis/present';
import { useFindings } from '@/clara/hooks/useFindings';
import { useRoutinePlan } from '@/clara/profile/useRoutinePlan';
import { useSkinProfile } from '@/clara/profile/useSkinProfile';
import { useAnswers } from '@/clara/store/AnswersContext';
import { useScans } from '@/clara/store/ScansContext';
import { useUser } from '@/clara/store/UserContext';
import { routes } from '@/web/routes';
import { Blobs, Button } from '@/web/ui/kit';

const ANSWER_ROWS: { id: string; label: string; all?: boolean }[] = [
  { id: 'skinType', label: 'Skin type' },
  { id: 'concerns', label: 'Concerns', all: true },
  { id: 'sensitivity', label: 'Sensitivity' },
  { id: 'goal', label: 'Main goal' },
  { id: 'routine', label: 'Current routine' },
  { id: 'budget', label: 'Monthly budget' },
  { id: 'products', label: 'Interested in', all: true },
];

const ACCOUNT_BENEFITS = ['Save your skin profile and scans', 'Keep your full morning and evening routine', 'Save products and your cart', 'Pick up where you left off on any device'];

/** Onboarding screen 04: the first skin profile, before any account is asked for (the app's ProfilePreviewScreen). */
export default function ProfilePreviewPage() {
  const router = useRouter();
  const { answers } = useAnswers();
  const profile = useSkinProfile();
  const { scans } = useScans();
  const { latest, ai } = useFindings();
  const { continueAsGuest } = useUser();
  const { steps, budget } = useRoutinePlan();

  const answered = ANSWER_ROWS.map(row => {
    const values = answers[row.id] ?? [];
    return { ...row, value: row.all ? values.join(', ') : values[0] };
  }).filter((row): row is typeof row & { value: string } => !!row.value);
  const fromAnswers = useMemo(() => answerNotesFor(profile, ai), [profile, ai]);
  const fromPhoto = useMemo(() => {
    if (!latest) return [];
    const noticed = photoFindings(latest.analysis.metrics, ai);
    return noticed.length ? noticed : [NOTHING_STANDS_OUT];
  }, [latest, ai]);
  const morning = steps.filter(s => s.period === 'morning');
  const evening = steps.filter(s => s.period === 'evening');

  useEffect(() => {
    track('preview_viewed', { source: scans.length > 0 ? 'scan' : 'answers' });
  }, [scans.length]);

  const asGuest = () => {
    track('guest_continued');
    continueAsGuest();
    router.replace(routes.progress);
  };

  // On a computer the results fill the right half and the account actions stay on the left.
  const results = (
    <>
      <div className="c-preview-grid">
        <section className="c-card">
          <h2 className="c-kicker">From your answers</h2>
          {answered.length ? (
            answered.map(row => (
              <div key={row.id} className="c-row">
                <span className="c-row__label">{row.label}</span>
                <span className="c-row__value">{row.value}</span>
              </div>
            ))
          ) : (
            <p className="c-body">You skipped the questions about your skin, so this profile is general. Go back to answer them, or set your goals later in Skin preferences.</p>
          )}
          {fromAnswers.map(note => (
            <div key={note.id} style={{ marginTop: 14 }}>
              <h3 className="c-note-title">{note.title}</h3>
              <p className="c-body">{note.description}</p>
            </div>
          ))}
        </section>

        <div>
          <section className="c-card">
            <h2 className="c-kicker">From your photo</h2>
            {latest ? (
              fromPhoto.map(item => (
                <div key={item.id} style={{ marginTop: 10 }}>
                  <h3 className="c-note-title">{item.title}</h3>
                  <p className="c-body">{item.description}</p>
                </div>
              ))
            ) : (
              <p className="c-body">No photo was used. Everything here comes from your answers, and you can add a face scan at any time.</p>
            )}
          </section>

          <section className="c-card">
            <h2 className="c-kicker">Your first routine</h2>
            {[
              { title: 'Morning', items: morning },
              { title: 'Evening', items: evening },
            ].map(part => (
              <div key={part.title} style={{ marginBottom: 12 }}>
                <h3 className="c-note-title">{part.title}</h3>
                {part.items.map((step, i) => (
                  <p key={step.id} className="c-body">{`${i + 1}. ${step.kicker}: ${step.name}`}</p>
                ))}
              </div>
            ))}
            {budget.ceiling !== undefined && budget.total > 0 ? (
              <p className="c-body">
                {budget.over
                  ? `About $${budget.total.toFixed(2)} a month: above your $${budget.ceiling} budget even with the most affordable picks.`
                  : `About $${budget.total.toFixed(2)} a month, within your $${budget.ceiling} budget.`}
                {budget.best ? ` A routine with the best match for every step is $${budget.best.total.toFixed(2)} a month.` : ''}
              </p>
            ) : null}
            <p className="c-small" style={{ marginTop: 8 }}>
              A starting point. Your account keeps the full routine, with how-to steps for each product.
            </p>
          </section>
        </div>
      </div>

      <section className="c-card c-card--soft" style={{ marginTop: 12 }}>
        <h3 className="c-note-title">What this is, and what it is not</h3>
        <p className="c-body">
          Clara shares wellness observations, not a medical diagnosis. A photo cannot measure hydration or tell your skin type, so those come from your answers. See a doctor about anything painful, spreading or changing.
        </p>
      </section>
    </>
  );

  return (
    <div className="c-flow c-flow--split c-preview" style={{ background: 'var(--c-bg-warm)' }}>
      <Blobs />
      <div className="c-flow__col c-flow__col--center">
        <p className="c-eyebrow">Your skin profile</p>
        <h1 className="c-h1" style={{ marginTop: 8 }}>
          Your skincare profile is ready.
        </h1>
        <p className="c-body" style={{ marginTop: 8, marginBottom: 20 }}>
          Create your free account to save your routine and track your progress.
        </p>

        <div className="c-flow__inline-visual">{results}</div>
        <section style={{ margin: '16px 4px 8px' }}>
          <h3 className="c-note-title">With a free account you can</h3>
          <ul className="c-body" style={{ margin: '6px 0 0', paddingLeft: 18 }}>
            {ACCOUNT_BENEFITS.map(item => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <div className="c-flow__spacer" />
        <div className="c-flow__footer" style={{ maxWidth: 420, width: '100%', margin: '0 auto' }}>
          <Button block href={routes.signUp}>
            Create free account
          </Button>
          <p style={{ textAlign: 'center', marginTop: 14, display: 'flex', gap: 10, justifyContent: 'center' }}>
            <a className="c-link" href={routes.signIn}>
              Sign in
            </a>
            <span aria-hidden="true">·</span>
            <button type="button" className="c-link" onClick={asGuest}>
              Continue as guest
            </button>
          </p>
        </div>
      </div>
      <aside className="c-flow__aside c-know c-know--scroll">{results}</aside>
    </div>
  );
}
