'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { track } from '@/clara/analytics/track';
import { SEVERE_REACTION_ADVICE } from '@/clara/analysis/present';
import { REACTION_DETAILS_ID, REACTION_DETAILS_MAX } from '@/clara/api/onboardingMap';
import { images } from '@/clara/assets/images';
import { useAnswers } from '@/clara/store/AnswersContext';
import { useQuestionnaire } from '@/clara/store/QuestionnaireContext';
import { routes } from '@/web/routes';
import { Button, Img, OptionCard } from '@/web/ui/kit';
import { FlowAside } from '@/web/ui/FlowAside';
import QuestionHeader from '@/web/ui/QuestionHeader';

/** One onboarding question (the app's QuestionScreen). `step` is 1-based, like the counter. */
export default function QuestionPage() {
  const router = useRouter();
  const params = useSearchParams();
  const { questions } = useQuestionnaire();
  const step = Math.min(Math.max(Number(params.get('step')) || 1, 1), questions.length);
  const index = step - 1;
  const question = questions[index];
  const { answers, select } = useAnswers();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  if (!question) return null;
  const saved = answers[question.id] ?? [];
  const chosen = question.multiple ? saved : saved.slice(0, 1);
  const isLast = index === questions.length - 1;
  const askDetails = question.id === 'reactions' && !!chosen[0]?.startsWith('Yes');

  const goNext = () => {
    track('question_answered', { question_key: question.id.replace(/[^a-z_]/gi, '_').toLowerCase().slice(0, 40), question_index: step });
    if (isLast) {
      track('questionnaire_completed');
      router.push(routes.scanIntro);
    } else {
      router.push(routes.question(step + 1));
    }
  };

  return (
    <div className="c-flow c-flow--split" style={{ background: 'var(--c-bg-warm)' }}>
      <div className="c-flow__col">
        <QuestionHeader step={step} onBack={() => (step > 1 ? router.push(routes.question(step - 1)) : router.push(routes.welcome))} />
        <div className="c-qhero">
          <Img source={images.questionHeroes[index]} alt="" />
          <span className="c-qhero__caption">{question.caption}</span>
        </div>
        <h1 className="c-h3" style={{ marginTop: 25 }}>
          {question.title}
        </h1>
        <p className="c-body" style={{ marginTop: 4 }}>
          {question.subtitle}
          {question.multiple ? <span className="c-sr"> You can choose more than one.</span> : null}
        </p>
        <div className="c-options" role={question.multiple ? 'group' : 'radiogroup'} aria-label={question.title}>
          {question.options.map(option => (
            <OptionCard key={option} label={option} multiple={!!question.multiple} selected={chosen.includes(option)} onSelect={() => select(question.id, option, question.multiple, question.exclusiveOption)} />
          ))}
        </div>
        {askDetails ? (
          <div style={{ marginTop: 16 }}>
            <label className="c-field__label" htmlFor="reaction-details">
              Which product or ingredient caused the reaction? (optional)
            </label>
            <textarea
              id="reaction-details"
              className="c-textarea"
              style={{ marginTop: 8 }}
              placeholder="For example, a retinol serum"
              maxLength={REACTION_DETAILS_MAX}
              value={answers[REACTION_DETAILS_ID]?.[0] ?? ''}
              onChange={e => select(REACTION_DETAILS_ID, e.target.value)}
            />
            <p className="c-body" style={{ marginTop: 10 }}>
              {SEVERE_REACTION_ADVICE}
            </p>
          </div>
        ) : null}
        <div className="c-flow__spacer" />
        <div className="c-flow__footer">
          <Button block onClick={goNext} disabled={chosen.length === 0}>
            Continue
          </Button>
          {!question.required ? (
            <div style={{ height: 36, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
              {chosen.length === 0 ? (
                <button type="button" className="c-link" style={{ fontWeight: 400 }} onClick={goNext}>
                  Skip for now
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
      {/* Question 1's photo has a white frame baked into a small file (379x199); the right panel uses it without the frame. */}
      <FlowAside image={index === 0 ? '/images/question-1-hero-crop.png' : images.questionHeroes[index]} caption={question.caption} swapKey={step} />
    </div>
  );
}
