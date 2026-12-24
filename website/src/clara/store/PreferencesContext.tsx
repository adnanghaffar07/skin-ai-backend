import React, { createContext, ReactNode, useCallback, useContext, useMemo } from 'react';
import { chipsFromAnswers } from '../profile/skinProfile';
import { useAnswers } from './AnswersContext';
import { STORAGE_KEYS, useStoredState } from './storage';

type Saved = { goals: string[]; sensitivities: string[] };

type PreferencesValue = {
  /** The chosen skin goals: what the person saved, or else what their questionnaire answers point to. */
  goals: string[];
  /** Ingredients to avoid, as saved on Skin preferences (none until they choose some). */
  sensitivities: string[];
  /** The saved choices only, or undefined while nothing has been saved (the profile then uses the questionnaire). */
  saved?: Saved;
  save: (goals: string[], sensitivities: string[]) => void;
  clear: () => void;
};

const PreferencesContext = createContext<PreferencesValue | null>(null);

/** Skin goals and sensitivities from the Skin preferences screen, kept on the device. */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const { answers } = useAnswers();
  const [saved, setSaved] = useStoredState<Saved | null>(STORAGE_KEYS.preferences, null);

  const save = useCallback((goals: string[], sensitivities: string[]) => setSaved({ goals, sensitivities }), [setSaved]);
  const clear = useCallback(() => setSaved(null), [setSaved]);

  const value = useMemo<PreferencesValue>(
    () => ({ goals: saved ? saved.goals : chipsFromAnswers(answers), sensitivities: saved ? saved.sensitivities : [], saved: saved ?? undefined, save, clear }),
    [saved, answers, save, clear],
  );
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferences must be used inside PreferencesProvider');
  }
  return ctx;
}
