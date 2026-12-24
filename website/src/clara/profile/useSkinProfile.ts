import { useMemo } from 'react';
import { useAnswers } from '../store/AnswersContext';
import { usePreferences } from '../store/PreferencesContext';
import { buildProfile, SkinProfile } from './skinProfile';

/** The person's skin profile, from their questionnaire answers and their saved Skin preferences. */
export function useSkinProfile(): SkinProfile {
  const { answers } = useAnswers();
  const { saved } = usePreferences();
  return useMemo(() => buildProfile(answers, saved), [answers, saved]);
}
