/** Push notifications are phone-only. On the web these do nothing, so the shared stores can call them safely. */
export type PushOpened = { type: 'cart' | 'stock'; product_id?: string };
export async function registerForPush(_prompt: boolean): Promise<boolean> {
  return false;
}
export async function unregisterFromPush(): Promise<void> {}
export async function takeOpenedPush(): Promise<PushOpened | null> {
  return null;
}
export function askForPushOnce(): void {}
