/** console.log in development only: release builds skip it, so busy screens (the camera) don't pay for logging. */
export function devLog(...args: unknown[]) {
  if (__DEV__) {
    console.log(...args);
  }
}
