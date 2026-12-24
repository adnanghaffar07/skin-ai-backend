const pad = (value: number) => String(value).padStart(2, '0');

/** Local calendar day as "yyyy-mm-dd". Zero-padded, so keys compare correctly as plain strings. */
export const dateKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/**
 * The phone's time zone as the phone reports it now (native/alarm currentTimeZone), set when the app comes to the front.
 * The JavaScript engine keeps the zone the app started in, so after travel its local day can be the old zone's.
 */
let phoneZone = '';
export const setPhoneZone = (zone: string) => {
  phoneZone = zone;
};

/** The calendar day of `date` in `zone` as "yyyy-mm-dd", or null when the engine cannot tell. */
export function dateKeyIn(date: Date, zone: string): string | null {
  try {
    const key = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
    return /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : null;
  } catch {
    return null;
  }
}

/** Today on the phone's calendar, in the zone the phone is in now (also after travel without restarting the app). */
export const todayKey = () => (phoneZone && dateKeyIn(new Date(), phoneZone)) || dateKey(new Date());

export const parseKey = (key: string) => {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
};

/** "Friday, 16 October" */
export const longDate = (date: Date) =>
  `${date.toLocaleDateString('en-US', { weekday: 'long' })}, ${date.getDate()} ${date.toLocaleDateString('en-US', { month: 'long' })}`;

/** "October 2026" */
export const monthTitle = (year: number, month: number) => new Date(year, month, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

/** Morning from 5am; before that it is still the evening before (QA: "Good morning" at 2:30am). */
export const greetingFor = (hour: number) => (hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 17 ? 'Good afternoon' : 'Good evening');

/** The weeks of a month as rows of seven cells, Sunday first; days outside the month are null. */
export function monthGrid(year: number, month: number): (Date | null)[][] {
  const first = new Date(year, month, 1);
  const count = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: count }, (_, index) => new Date(year, month, index + 1))];
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return Array.from({ length: cells.length / 7 }, (_, row) => cells.slice(row * 7, row * 7 + 7));
}

/** "14 May 1996" */
export const dayMonthYear = (date: Date) => `${date.getDate()} ${date.toLocaleDateString('en-US', { month: 'long' })} ${date.getFullYear()}`;

/** "Just now", "12 min ago", "3 h ago", "Yesterday", or "16 Oct" for anything older. */
export function relativeTime(iso: string, now = new Date()): string {
  const then = new Date(iso);
  const minutes = Math.round((now.getTime() - then.getTime()) / 60000);
  if (minutes < 1) {
    return 'Just now';
  }
  if (minutes < 60) {
    return `${minutes} min ago`;
  }
  if (minutes < 60 * 24 && then.getDate() === now.getDate()) {
    return `${Math.floor(minutes / 60)} h ago`;
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (dateKey(then) === dateKey(yesterday)) {
    return 'Yesterday';
  }
  return `${then.getDate()} ${then.toLocaleDateString('en-US', { month: 'short' })}`;
}
