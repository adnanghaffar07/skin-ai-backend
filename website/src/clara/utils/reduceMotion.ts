import { AccessibilityInfo } from 'react-native';

/**
 * The phone's "reduce motion" setting, read once when the app starts and kept up to date. Asking for it inside each
 * animation waited on a busy JS thread (the face analysis), so loading animations started late or looked frozen.
 */
let reduceMotion: boolean | undefined;
const firstRead = AccessibilityInfo.isReduceMotionEnabled()
  .then(value => {
    reduceMotion = value;
  })
  .catch(() => {
    reduceMotion = false;
  });
AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
  reduceMotion = value;
});

/** Calls `use` with the setting: straight away once it is known, otherwise as soon as it has been read. */
export function withReduceMotion(apply: (reduce: boolean) => void): void {
  if (reduceMotion !== undefined) {
    apply(reduceMotion);
    return;
  }
  firstRead.then(() => apply(reduceMotion ?? false));
}
