/**
 * Phone alarms (skin reminders) on the web. Same API as the app's native/alarm.ts. A browser cannot ring while every Clara
 * tab is closed, so an alarm is a timer in the open page: at its time it shows a browser notification when the person
 * allowed them, and always raises a `clara:alarm` event, which the app shows on the page (AppShell).
 */
export type AlarmRequest = { id: number; title: string; body: string; hour: number; minute: number; daily: boolean; month?: number; day?: number; skipToday?: boolean };

export const ALARM_EVENT = 'clara:alarm';
export type AlarmEventDetail = { title: string; body: string };

const timers = new Map<number, ReturnType<typeof setTimeout>>();
const supported = () => typeof window !== 'undefined' && 'Notification' in window;

/** The next time the alarm should ring, or null when it never will again (a one-off date in the past). */
export function nextRing(alarm: AlarmRequest, from = new Date()): Date | null {
  if (!alarm.daily && alarm.month !== undefined && alarm.day !== undefined) {
    const at = new Date(from.getFullYear(), alarm.month - 1, alarm.day, alarm.hour, alarm.minute);
    return at > from ? at : null;
  }
  const at = new Date(from.getFullYear(), from.getMonth(), from.getDate(), alarm.hour, alarm.minute);
  if (at <= from || alarm.skipToday) at.setDate(at.getDate() + 1);
  return at;
}

function ring(alarm: AlarmRequest) {
  if (supported() && Notification.permission === 'granted') {
    try {
      new Notification(alarm.title, { body: alarm.body, icon: '/icon.png', tag: `clara-${alarm.id}` });
    } catch {
      // Some browsers only allow notifications from a service worker; the page message below still shows.
    }
  }
  window.dispatchEvent(new CustomEvent<AlarmEventDetail>(ALARM_EVENT, { detail: { title: alarm.title, body: alarm.body } }));
}

/**
 * The app asks for alarm permission when reminders are set up. A browser only shows its prompt after a click (and
 * may never answer one asked on page load), so this just reports it; the reminders' "Turn on notifications" asks.
 */
export async function requestAlarmPermission(): Promise<boolean> {
  return supported() && Notification.permission === 'granted';
}

/** Asks the browser to allow notifications, from a click; true when they are allowed. */
export async function askNotificationPermission(): Promise<boolean> {
  if (!supported()) return false;
  if (Notification.permission === 'default') {
    try {
      await Notification.requestPermission();
    } catch {
      return false;
    }
  }
  return Notification.permission === 'granted';
}

export async function scheduleAlarm(alarm: AlarmRequest): Promise<void> {
  if (typeof window === 'undefined') return;
  await cancelAlarm(alarm.id);
  const at = nextRing(alarm);
  if (!at) return;
  // Timers longer than about 24 days overflow; a far-off date is checked again a day later instead.
  const wait = Math.min(at.getTime() - Date.now(), 86_400_000);
  timers.set(
    alarm.id,
    setTimeout(() => {
      timers.delete(alarm.id);
      if (Date.now() + 1000 >= at.getTime()) {
        ring(alarm);
        if (!alarm.daily) return;
      }
      scheduleAlarm({ ...alarm, skipToday: false });
    }, Math.max(wait, 0)),
  );
}

export async function cancelAlarm(id: number): Promise<void> {
  const timer = timers.get(id);
  if (timer) clearTimeout(timer);
  timers.delete(id);
}
export async function canShowFullScreenAlarm(): Promise<boolean> {
  return false;
}
export function openFullScreenAlarmSettings(): void {}
export function playConfirmation(): void {}
export async function takeTurnedOffAlarms(): Promise<number[]> {
  return [];
}
/** A browser has no exact-alarm setting; a timer in the page rings on the minute. */
export async function canRingExactly(): Promise<boolean> {
  return true;
}
export function openExactAlarmSettings(): void {}
/** True when the browser shows Clara's notifications; 'unsupported' browsers count as off. */
export async function notificationsAllowed(): Promise<boolean> {
  return supported() && Notification.permission === 'granted';
}
/** 'default' (not asked yet), 'granted', 'denied', or 'unsupported'. */
export function notificationPermission(): NotificationPermission | 'unsupported' {
  return supported() ? Notification.permission : 'unsupported';
}
export async function currentTimeZone(): Promise<string> {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}
