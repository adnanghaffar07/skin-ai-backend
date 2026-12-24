import { AppState } from 'react-native';
import { sendNow, track } from './track';

/** Coming back after this long counts as opening the app again; a quick look at a message does not. */
const AWAY_MS = 30 * 60 * 1000;
/** Longer than this in one go is a phone left on a table (or a clock that was changed), not someone using Clara. */
const MAX_SECONDS = 4 * 60 * 60;

/**
 * Records the app being opened, now and each time someone comes back after a while, and how long it was on screen each
 * time it is left. Returns a function that stops it.
 */
export function watchAppOpens() {
  let leftAt: number | null = null;
  let shownAt: number | null = Date.now();
  track('app_opened');
  const subscription = AppState.addEventListener('change', state => {
    if (state === 'background') {
      if (shownAt !== null) {
        const seconds = Math.round((Date.now() - shownAt) / 1000);
        if (seconds > 0 && seconds <= MAX_SECONDS) {
          track('app_left', { seconds });
        }
      }
      shownAt = null;
      leftAt = Date.now();
      sendNow();
    } else if (state === 'active') {
      if (leftAt !== null && Date.now() - leftAt >= AWAY_MS) {
        track('app_opened');
      }
      leftAt = null;
      shownAt = shownAt ?? Date.now();
    }
  });
  return () => subscription.remove();
}

let lastScreen: string | undefined;

/** Records a screen by its name only (never what is on it). The same screen changing its own details is not a new view. */
export function trackScreen(name: string | undefined) {
  if (name && name !== lastScreen) {
    lastScreen = name;
    track('screen_viewed', { screen: name });
  }
}
