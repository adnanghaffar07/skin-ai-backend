'use client';
import { useRouter } from 'next/navigation';
import { getSession } from '@/clara/api/session';
import { images } from '@/clara/assets/images';
import { TOTAL_STEPS } from '@/clara/data/questions';
import { isScanAgeRestricted } from '@/clara/profile/scanEligibility';
import { useSkinProfile } from '@/clara/profile/useSkinProfile';
import { useUser } from '@/clara/store/UserContext';
import { useLeaveScanFlow } from '@/web/hooks';
import { routes } from '@/web/routes';
import { Button, Icon, ICONS, Img } from '@/web/ui/kit';
import { FlowAside } from '@/web/ui/FlowAside';
import QuestionHeader from '@/web/ui/QuestionHeader';

const FEATURES = [
  { label: 'Detects concerns', icon: ICONS.search },
  { label: 'AI-powered analysis', icon: ICONS.sparkle },
  { label: 'Personalized recommendations', icon: ICONS.heart },
  { label: 'Track your progress', icon: ['M4 19h16', 'M7 16V10', 'M12 16V6', 'M17 16v-4'] },
];

/** Question 10 of onboarding, and the start of a scan from inside the app (the app's ScanIntroScreen). */
export default function ScanIntroPage() {
  const router = useRouter();
  const leave = useLeaveScanFlow();
  const { ageBand } = useSkinProfile();
  const { user, guest } = useUser();
  const inApp = !!getSession() || guest;
  const restricted = isScanAgeRestricted(ageBand, user?.birthday);
  const notNow = () => (inApp ? router.back() : leave());

  return (
    <div className="c-flow c-flow--split c-flow--scan" style={{ background: 'var(--c-bg-scan)' }}>
      <div className="c-flow__col" style={{ ['--c-flow-bg' as string]: 'var(--c-bg-scan)' }}>
        <QuestionHeader step={TOTAL_STEPS} progress={!inApp} logo />
        <h1 className="c-h1">{restricted ? 'Face scans are for adults only' : 'Would you like an AI‑assisted face scan?'}</h1>
        <p className="c-body" style={{ marginTop: 8 }}>
          {restricted ? 'You can still get skincare guidance from your answers.' : 'Our AI will analyze your skin in seconds to give you personalized insights.'}
        </p>
        <div className="c-scanintro__photo c-flow__inline-visual">
          <Img source={images.scanFace} alt="" />
          <span className="c-brackets" aria-hidden="true" />
        </div>
        <div className="c-flow__spacer" />
        <div className="c-card c-scancta" style={{ background: 'rgba(255,253,252,0.92)' }}>
          <ul className="c-features">
            {FEATURES.map(f => (
              <li key={f.label}>
                <span>
                  <Icon paths={f.icon} size={22} />
                </span>
                {f.label}
              </li>
            ))}
          </ul>
          {restricted ? (
            <Button block onClick={leave}>
              Continue without a photo
            </Button>
          ) : (
            <>
              <Button block href={routes.scanConsent}>
                Yes, scan my skin
              </Button>
              <p style={{ textAlign: 'center', marginTop: 16 }}>
                <button type="button" className="c-link" style={{ fontWeight: 400 }} onClick={notNow}>
                  Not now — continue without a photo
                </button>
              </p>
            </>
          )}
        </div>
      </div>
      <FlowAside>
        <Img source={images.scanFace} alt="" />
        <span className="c-brackets" aria-hidden="true" />
      </FlowAside>
    </div>
  );
}
