import React, { createContext, ReactNode, useCallback, useContext, useMemo } from 'react';
import { STORAGE_KEYS, useStoredState } from './storage';

type Answers = Record<string, string[]>;

type AnswersValue = {
  answers: Answers;
  select: (questionId: string, option: string, multiple?: boolean, exclusiveOption?: string) => void;
  /** Forgets every answer, so the questionnaire starts empty again (used when someone signs out). */
  reset: () => void;
  /** Puts a whole set of answers in place (answers read back from the server on a new phone). */
  replace: (next: Answers) => void;
  /** The saved answers have been read from storage. */
  ready: boolean;
};

const AnswersContext = createContext<AnswersValue | null>(null);

export function AnswersProvider({ children }: { children: ReactNode }) {
  const [answers, setAnswers, ready] = useStoredState<Answers>(STORAGE_KEYS.answers, {});

  const select = useCallback((questionId: string, option: string, multiple = false, exclusiveOption?: string) => {
    setAnswers(prev => {
      const current = prev[questionId] ?? [];
      if (!multiple) {
        return { ...prev, [questionId]: [option] };
      }
      if (current.includes(option)) {
        return { ...prev, [questionId]: current.filter(o => o !== option) };
      }
      const next = option === exclusiveOption ? [option] : [...current.filter(o => o !== exclusiveOption), option];
      return { ...prev, [questionId]: next };
    });
  }, [setAnswers]);

  const reset = useCallback(() => setAnswers({}), [setAnswers]);
  const replace = useCallback((next: Answers) => setAnswers(next), [setAnswers]);

  const value = useMemo(() => ({ answers, select, reset, replace, ready }), [answers, select, reset, replace, ready]);
  return <AnswersContext.Provider value={value}>{children}</AnswersContext.Provider>;
}

export function useAnswers() {
  const ctx = useContext(AnswersContext);
  if (!ctx) {
    throw new Error('useAnswers must be used inside AnswersProvider');
  }
  return ctx;
}
