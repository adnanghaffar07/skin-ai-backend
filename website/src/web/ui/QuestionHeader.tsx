'use client';
import { useEffect, useState } from 'react';
import { TOTAL_STEPS } from '@/clara/data/questions';
import { Logo } from '@/components/layout/Logo';
import { BackButton } from './kit';

/** Back arrow, brand title, step counter, section label and progress bar (the app's QuestionHeader). */
export default function QuestionHeader({ step, onBack, progress = true, fallback, logo = false }: { step: number; onBack?: () => void; progress?: boolean; fallback?: string; logo?: boolean }) {
  const [share, setShare] = useState(Math.max(step - 1, 0) / TOTAL_STEPS);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShare(step / TOTAL_STEPS));
    return () => cancelAnimationFrame(id);
  }, [step]);
  return (
    <div className="c-qhead">
      {logo ? (
        <p className="c-qhead__brand c-qhead__brand--logo">
          <Logo tone="ink" width={104} />
        </p>
      ) : (
        <p className="c-qhead__brand">Clara</p>
      )}
      {progress ? (
        <>
          <span className="c-qhead__counter">{`${String(step).padStart(2, '0')} / ${TOTAL_STEPS}`}</span>
          <span className="c-qhead__label">Your Skin Profile</span>
          <div className="c-qhead__track" role="progressbar" aria-valuemin={0} aria-valuemax={TOTAL_STEPS} aria-valuenow={step} aria-label="Your skin profile">
            <div className="c-qhead__fill" style={{ transform: `scaleX(${share})` }} />
          </div>
        </>
      ) : null}
      <div className="c-qhead__back">
        <BackButton onClick={onBack} fallback={fallback} />
      </div>
    </div>
  );
}
