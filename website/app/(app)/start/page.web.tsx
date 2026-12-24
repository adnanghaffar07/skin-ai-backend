'use client';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { track } from '@/clara/analytics/track';
import { images } from '@/clara/assets/images';
import { showAlert } from '@/clara/components/common/AppAlert';
import { useAnswers } from '@/clara/store/AnswersContext';
import { useQuestionnaire } from '@/clara/store/QuestionnaireContext';
import { useScans } from '@/clara/store/ScansContext';
import { routes } from '@/web/routes';
import { Blobs, Button, Img } from '@/web/ui/kit';
import { FlowAside } from '@/web/ui/FlowAside';

/** The app's BeforeAfterImage: drag the handle to reveal the glowing photo over the dull one. */
function BeforeAfter({ hover = false }: { hover?: boolean }) {
  const [share, setShare] = useState(0.5);
  const box = useRef<HTMLDivElement>(null);
  const move = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (rect) setShare(Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)));
  };
  return (
    <div
      ref={box}
      className="c-ba"
      onPointerDown={e => {
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        move(e.clientX);
      }}
      onPointerMove={e => (hover || e.buttons) && move(e.clientX)}
    >
      <Img source={images.welcomeBefore} alt="Skin before a Clara routine" />
      <div className="c-ba__after" style={{ clipPath: `inset(0 0 0 ${share * 100}%)` }}>
        <Img source={images.welcomeAfter} alt="" />
      </div>
      <input
        className="c-ba__range"
        type="range"
        min={0}
        max={100}
        value={Math.round(share * 100)}
        aria-label="Compare before and after"
        onChange={e => setShare(Number(e.target.value) / 100)}
      />
      <span className="c-ba__handle" style={{ left: `${share * 100}%` }} aria-hidden="true">
        <span />
      </span>
    </div>
  );
}

export default function WelcomePage() {
  const router = useRouter();
  const { answers, reset } = useAnswers();
  const { questions } = useQuestionnaire();
  const { scans, clear: clearScans } = useScans();

  // Answers from an unfinished questionnaire are kept; the person chooses to carry on or start again (as in the app).
  const discover = () => {
    track('onboarding_started');
    const answered = questions.filter(q => (answers[q.id] ?? []).length > 0).length;
    if (answered === 0 && scans.length === 0) {
      router.push(routes.question(1));
      return;
    }
    const next = questions.findIndex(q => !(answers[q.id] ?? []).length);
    showAlert(
      'Continue where you left off?',
      'You started the skin questions before. Carry on with your answers, or start again.',
      [
        {
          text: 'Start over',
          style: 'destructive',
          onPress: () => {
            reset();
            clearScans();
            router.push(routes.question(1));
          },
        },
        { text: 'Continue', onPress: () => router.push(next === -1 ? routes.scanIntro : routes.question(next + 1)) },
      ],
      { cancelable: true },
    );
  };

  return (
    <div className="c-flow c-flow--split" style={{ background: 'var(--c-bg)' }}>
      <Blobs />
      <div className="c-flow__col c-flow__col--center">
        <div className="c-welcome-logo">
          <Img source={images.logo} alt="Clara Skin AI" />
        </div>
        <div className="c-flow__inline-visual" style={{ marginTop: 13 }}>
          <BeforeAfter />
        </div>
        <div style={{ marginTop: 24 }}>
          <h1 className="c-h1">
            See your skin.
            <br />
            Understand your glow.
          </h1>
          <p className="c-sub" style={{ marginTop: -2 }}>
            Your skin journey, personalized.
          </p>
          <p className="c-body" style={{ marginTop: 4 }}>
            Discover what your skin needs and build a routine that feels right for you.
          </p>
        </div>
        <div className="c-flow__spacer" />
        <Button block onClick={discover}>
          Discover My Skin
        </Button>
        <p className="c-body" style={{ textAlign: 'center', marginTop: 24 }}>
          Already have an account?{' '}
          <a className="c-link" href={routes.signIn}>
            Sign in
          </a>
        </p>
      </div>
      <FlowAside>
        <BeforeAfter hover />
      </FlowAside>
    </div>
  );
}
