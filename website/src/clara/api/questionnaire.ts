import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '../store/storage';
import { getActiveQuestionnaire, Questionnaire } from './endpoints';
import { apiLog } from './log';

/**
 * The onboarding questions as the server has them. The last copy that was received is kept on the phone, so the
 * questions still show with no connection (and the app has its own built-in copy as a last resort).
 */
let latest: Questionnaire | null = null;

/** The newest questionnaire this run of the app knows about (or null before one has been read). */
export const getLatestQuestionnaire = () => latest;

export async function readCachedQuestionnaire(): Promise<Questionnaire | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.questionnaire);
    const cached = raw ? (JSON.parse(raw) as Questionnaire) : null;
    if (cached && !latest) {
      latest = cached;
    }
    return cached;
  } catch {
    return null;
  }
}

/** Asks the server for the active questionnaire and remembers it. Returns null if it could not be reached. */
export async function refreshQuestionnaire(): Promise<Questionnaire | null> {
  try {
    const fresh = await getActiveQuestionnaire();
    if (!fresh.questions?.length) {
      return null;
    }
    latest = fresh;
    AsyncStorage.setItem(STORAGE_KEYS.questionnaire, JSON.stringify(fresh)).catch(() => {});
    apiLog('questionnaire loaded', { version: fresh.version, questions: fresh.questions.length });
    return fresh;
  } catch (error) {
    apiLog('questionnaire could not be loaded, using the saved or built-in one', String(error));
    return null;
  }
}
