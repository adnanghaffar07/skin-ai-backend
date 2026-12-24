'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { track } from '@/clara/analytics/track';
import { USING_LOCAL_BACKEND } from '@/clara/api/config';
import { recordConsent } from '@/clara/api/pending';
import { isOptedIn, setTrainingOptIn } from '@/clara/api/scanPhotos';
import { getSession } from '@/clara/api/session';
import { useConsents } from '@/clara/hooks/useConsents';
import { useLeaveScanFlow } from '@/web/hooks';
import { routes } from '@/web/routes';
import { useScanAgeGuard } from '@/web/scanSession';
import { BackButton, Button } from '@/web/ui/kit';

/**
 * The app's ScanConsentScreen. The lines describe what happens to the photo, so they must stay true: with no server
 * connected (this preview) nothing leaves the browser, and the text says so instead of naming the AI service.
 */
const POINTS = [
  { title: 'What Clara looks at', body: 'Visible features in your photo, such as redness, shine, blemishes, blackheads, pores, fine lines, dark spots and patches.' },
  {
    title: 'Where it happens',
    body: USING_LOCAL_BACKEND
      ? 'Your browser checks the photo on this device. In this preview it is not sent anywhere.'
      : 'Your browser checks the photo first. If you are signed in, the photo is then sent to Clara’s AI service, which uses Google’s Gemini AI to read it once and pick your products. Clara deletes it straight after. It is only kept if you choose to help improve Clara below.',
  },
  { title: 'What it is not', body: 'Results are cosmetic observations, not a medical diagnosis.' },
  { title: 'Your choice', body: 'The scan is optional. You can withdraw this consent at any time in Privacy & permissions.' },
];

const AGREE = USING_LOCAL_BACKEND
  ? 'I am 18 or older and I agree to Clara analysing my face photo for this skin analysis.'
  : 'I am 18 or older and I agree to Clara sending my face photo to its AI service, which uses Google Gemini, for this skin analysis.';

/** Asks for separate, explicit consent before the camera opens. Nothing is ticked for the person. */
export default function ScanConsentPage() {
  useScanAgeGuard();
  const router = useRouter();
  const leaveScanFlow = useLeaveScanFlow();
  const [agreed, setAgreed] = useState(false);
  // Separate and optional: the scan works the same without it.
  const [training, setTraining] = useState(false);
  const consents = useConsents();
  const savedTraining = !!consents.state.ai_model_training;
  // Once the person ticks the box, their choice wins over a saved one that arrives later.
  const touched = useRef(false);
  useEffect(() => {
    isOptedIn().then(local => {
      if (!touched.current) setTraining(local || savedTraining);
    });
  }, [savedTraining]);

  const accept = () => {
    recordConsent('facial_image_processing', true, 'scan_consent_screen');
    recordConsent('ai_model_training', training, 'scan_consent_screen');
    setTrainingOptIn(training);
    track('scan_consent', { granted: true, training });
    router.push(routes.faceScan);
  };

  // On a computer the four points move to the right half; the person reads there and acts on the left.
  const points = POINTS.map(point => (
    <div key={point.title} className="c-consent__point">
      <h2>{point.title}</h2>
      <p>{point.body}</p>
    </div>
  ));

  return (
    <div className="c-flow c-flow--split c-scanflow c-consent">
      <div className="c-flow__col c-flow__col--center c-scanflow__col">
        <div className="c-scanflow__back">
          <BackButton fallback={routes.scanIntro} />
        </div>
        <p className="c-scanflow__eyebrow">Before you scan</p>
        <h1 className="c-scanflow__title">
          Your photo,
          <br />
          your choice.
        </h1>
        <div className="c-consent__points c-flow__inline-visual">{points}</div>
        <CheckRow checked={agreed} onToggle={() => setAgreed(value => !value)} label={AGREE} />
        <CheckRow
          checked={training}
          onToggle={() => {
            touched.current = true;
            setTraining(value => !value);
          }}
          label={`Optional: let Clara keep my clear scan photos, stored privately, to improve its skin analysis. They are never sold or shared for advertising. I can turn this off in Privacy & permissions, and ${getSession() ? 'deleting my account deletes them' : 'deleting my data deletes them'}.`}
        />
        <div style={{ marginTop: 20 }}>
          <Button block onClick={accept} disabled={!agreed}>
            Agree and continue
          </Button>
        </div>
        <p style={{ textAlign: 'center', marginTop: 18 }}>
          <button type="button" className="c-link" style={{ fontWeight: 400 }} onClick={() => leaveScanFlow()}>
            Continue without scan
          </button>
        </p>
      </div>
      <aside className="c-flow__aside c-know">
        <ul className="c-know__list">
          {POINTS.map((point, index) => (
            <li key={point.title}>
              <span className="c-know__icon" aria-hidden="true">
                {POINT_ICONS[index]}
              </span>
              <div>
                <h2>{point.title}</h2>
                <p>{point.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}

/** Line icons for the four points on a computer, in the order of POINTS. */
const POINT_ICONS = [
  <path key="a" d="M12 3.5l1.6 4.9 4.9 1.6-4.9 1.6L12 16.5l-1.6-4.9L5.5 10l4.9-1.6zM18.5 3v3M17 4.5h3" />,
  <path key="b" d="M12 3l7 2.6v5.6c0 4.4-3 7.9-7 9.3-4-1.4-7-4.9-7-9.3V5.6zM12 3v18" />,
  <path key="c" d="M3 12s3.3-6 9-6c1.6 0 3 .5 4.2 1.1M21 12s-3.3 6-9 6c-1.6 0-3-.5-4.2-1.1M9.9 9.9a3 3 0 004.2 4.2M4 4l16 16" />,
  <path key="d" d="M4 8h16M4 16h16M9 5.5v5M15 13.5v5" />,
].map(path => (
  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
    {path}
  </svg>
));

function CheckRow({ checked, onToggle, label }: { checked: boolean; onToggle: () => void; label: string }) {
  return (
    <label className="c-consent__check">
      <input type="checkbox" checked={checked} onChange={onToggle} />
      <span className="c-consent__box" aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 14 14">
          <path d="M2.5 7.5L5.5 10.5L11.5 3.5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      </span>
      <span>{label}</span>
    </label>
  );
}
