export type PreferenceIcon = 'drop' | 'leaf' | 'sparkles' | 'circles';

export type Preference = { id: string; label: string; icon: PreferenceIcon };

/**
 * `time` is the text shown on the row. The alarm rings at `hour:minute` every day, or, with `on`, on that day (1-based month) every year.
 * `alarmId` is the number the phone's alarm manager knows it by.
 */
export type Reminder = {
  id: string;
  title: string;
  time: string;
  icon: 'sun' | 'moon' | 'calendar';
  alarmId: number;
  alarmTitle: string;
  alarmBody: string;
  hour: number;
  minute: number;
  on?: { month: number; day: number };
};

export const skinGoals: Preference[] = [
  { id: 'hydration', label: 'Hydration', icon: 'drop' },
  { id: 'calm-redness', label: 'Calm redness', icon: 'leaf' },
  { id: 'even-tone', label: 'Even tone', icon: 'sparkles' },
  { id: 'clearer-skin', label: 'Clearer skin', icon: 'circles' },
];

export const sensitivities: Preference[] = [
  { id: 'fragrance', label: 'Fragrance', icon: 'drop' },
  { id: 'retinol', label: 'Retinol', icon: 'leaf' },
  { id: 'essential-oils', label: 'Essential oils', icon: 'leaf' },
];

export const reminders: Reminder[] = [
  { id: 'morning', title: 'Morning routine', time: '8:00 AM', icon: 'sun', alarmId: 1, alarmTitle: 'Time for your morning routine', alarmBody: 'Cleanse, treat and protect your skin.', hour: 8, minute: 0 },
  { id: 'evening', title: 'Evening routine', time: '9:00 PM', icon: 'moon', alarmId: 2, alarmTitle: 'Time for your evening routine', alarmBody: 'Cleanse and nourish your skin before bed.', hour: 21, minute: 0 },
  // The date is set from the latest scan (see nextScanDate); with no scan yet there is nothing to follow up.
  { id: 'scan', title: 'Weekly check-in', time: 'After your first scan', icon: 'calendar', alarmId: 3, alarmTitle: 'Time for your weekly skin check-in', alarmBody: 'A quick progress photo shows how your skin is changing.', hour: 9, minute: 0 },
];

/** Starting choice for the reminders; goals and sensitivities start from the questionnaire answers and what the person saves. */
export const initialReminders = ['morning', 'evening', 'scan'];

/** Days between a scan and the next check-in (onboarding spec, screen 09: weekly progress photos). */
export const SCAN_FOLLOW_UP_DAYS = 7;

/** The next weekly check-in: a week after the latest scan, or undefined when there is no scan yet. */
export function nextScanDate(lastScanAt: string | undefined): Date | undefined {
  const last = lastScanAt ? new Date(lastScanAt) : undefined;
  if (!last || Number.isNaN(last.getTime())) {
    return undefined;
  }
  return new Date(last.getTime() + SCAN_FOLLOW_UP_DAYS * 24 * 60 * 60 * 1000);
}

/** "28 October". */
export const dayMonth = (date: Date) => date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
