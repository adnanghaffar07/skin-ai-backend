import React, { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { Questionnaire } from '../api/endpoints';
import { serverKeyFor } from '../api/onboardingMap';
import { readCachedQuestionnaire, refreshQuestionnaire } from '../api/questionnaire';
import { mergeQuestion } from '../api/questionnaireMerge';
import { Question, questions as builtIn } from '../data/questions';

type QuestionnaireValue = {
  /** The questions to show: the server's wording where the server has it, the app's own layout and photos always. */
  questions: Question[];
  /** The server's questionnaire, once it has been read. */
  server: Questionnaire | null;
};

const QuestionnaireContext = createContext<QuestionnaireValue | null>(null);

/** Shows the saved copy of the server's questions straight away, then asks the server for the current ones. */
export function QuestionnaireProvider({ children }: { children: ReactNode }) {
  const [server, setServer] = useState<Questionnaire | null>(null);

  useEffect(() => {
    let cancelled = false;
    readCachedQuestionnaire().then(cached => {
      if (!cancelled && cached) {
        setServer(current => current ?? cached);
      }
    });
    refreshQuestionnaire().then(fresh => {
      if (!cancelled && fresh) {
        setServer(fresh);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo<QuestionnaireValue>(
    () => ({ questions: builtIn.map(local => mergeQuestion(local, server?.questions.find(item => item.key === serverKeyFor(local.id)))), server }),
    [server],
  );
  return <QuestionnaireContext.Provider value={value}>{children}</QuestionnaireContext.Provider>;
}

export function useQuestionnaire() {
  const ctx = useContext(QuestionnaireContext);
  if (!ctx) {
    throw new Error('useQuestionnaire must be used inside QuestionnaireProvider');
  }
  return ctx;
}
