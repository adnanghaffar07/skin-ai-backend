import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { dayMonth, initialReminders, nextScanDate, Reminder, reminders } from '../data/skinPreferences';
import { cancelAlarm, currentTimeZone, requestAlarmPermission, scheduleAlarm, takeTurnedOffAlarms } from '../native/alarm';
import { setPhoneZone, todayKey } from '../utils/dates';
import { useScans } from './ScansContext';
import { STORAGE_KEYS } from './storage';
import { useAccountStoredState } from './accountStorage';
import { useUser } from './UserContext';

type RemindersValue = {
  /** Ids of the reminders that are switched on. */
  enabled: string[];
  isOn: (id: string) => boolean;
  setOn: (id: string, on: boolean) => void;
  /** Keeps a daily reminder quiet today only; it rings again from tomorrow. */
  skipToday: (id: string) => void;
  /** True when this reminder is on but skipped today. */
  isSkippedToday: (id: string) => boolean;
  /** The reminders as shown, with the follow-up scan date filled in from the latest scan. */
  shown: Reminder[];
};

const RemindersContext = createContext<RemindersValue | null>(null);

const ringFor = (reminder: Reminder, skipToday = false) => {
  // The follow-up scan has no date until there is a scan to follow up.
  if (reminder.id === 'scan' && !reminder.on) {
    return cancelAlarm(reminder.alarmId);
  }
  return scheduleAlarm({
    id: reminder.alarmId,
    title: reminder.alarmTitle,
    body: reminder.alarmBody,
    hour: reminder.hour,
    minute: reminder.minute,
    daily: !reminder.on,
    month: reminder.on?.month,
    day: reminder.on?.day,
    skipToday,
  });
};

/**
 * Which reminders are on, kept on the device, and the phone alarms that go with them: an alarm rings for every switched-on
 * reminder while someone is signed in or using the app as a guest, and all of them are cancelled on sign-out.
 */
export function RemindersProvider({ children }: { children: ReactNode }) {
  const { user, guest, ready: userReady } = useUser();
  const [enabled, setEnabled, ready] = useAccountStoredState<string[]>(STORAGE_KEYS.reminders, initialReminders);
  const [skipped, setSkipped] = useAccountStoredState<Record<string, string>>(STORAGE_KEYS.remindersSkipped, {});
  // Changes when the app comes back to the front, so a skip from yesterday is cleared and the alarms are set again.
  const [today, setToday] = useState(todayKey);
  // The phone's time zone. After travel the alarms are booked again, so 8:00 AM rings at 8:00 AM where the person is now.
  const [zone, setZone] = useState('');
  useEffect(() => {
    // Reminders turned off from the ringing alarm screen are switched off here too, so the settings agree.
    const syncTurnedOff = () =>
      takeTurnedOffAlarms().then(ids => {
        const off = reminders.filter(item => ids.includes(item.alarmId)).map(item => item.id);
        if (off.length) {
          setEnabled(list => list.filter(id => !off.includes(id)));
        }
      });
    const checkZone = () =>
      currentTimeZone().then(found => {
        setPhoneZone(found);
        setToday(todayKey());
        setZone(found);
      });
    checkZone();
    if (ready) {
      syncTurnedOff();
    }
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        checkZone();
        setToday(todayKey());
        if (ready) {
          syncTurnedOff();
        }
      }
    });
    return () => subscription.remove();
  }, [ready, setEnabled]);
  // Reminders live on the phone, so a guest gets them too.
  const signedIn = !!user || guest;
  const { scans } = useScans();
  const lastScanAt = scans[0]?.analysis.at;
  const shown = useMemo(() => {
    const next = nextScanDate(lastScanAt);
    return reminders.map(item => (item.id === 'scan' && next ? { ...item, time: dayMonth(next), on: { month: next.getMonth() + 1, day: next.getDate() } } : item));
  }, [lastScanAt]);

  useEffect(() => {
    if (!ready || !userReady) {
      return;
    }
    if (!signedIn) {
      reminders.forEach(item => cancelAlarm(item.alarmId));
      return;
    }
    // A newer change (another toggle) stops this run before its next step, so two runs never fight over the alarms.
    let cancelled = false;
    (async () => {
      await requestAlarmPermission();
      for (const item of shown) {
        if (cancelled) {
          return;
        }
        if (enabled.includes(item.id)) {
          await ringFor(item, skipped[item.id] === today);
        } else {
          await cancelAlarm(item.alarmId);
        }
      }
    })().catch(error => console.warn('[reminders] could not update the alarms', error));
    return () => {
      cancelled = true;
    };
  }, [ready, userReady, signedIn, enabled, shown, skipped, today, zone]);

  const setOn = useCallback(
    (id: string, on: boolean) => {
      setEnabled(list => (on ? (list.includes(id) ? list : [...list, id]) : list.filter(item => item !== id)));
      // Switching a reminder on, or off for good, ends any one-day skip.
      setSkipped(current => Object.fromEntries(Object.entries(current).filter(([key]) => key !== id)));
    },
    [setEnabled, setSkipped],
  );
  const skipToday = useCallback(
    (id: string) => {
      setEnabled(list => (list.includes(id) ? list : [...list, id]));
      setSkipped(current => ({ ...current, [id]: todayKey() }));
    },
    [setEnabled, setSkipped],
  );
  const isSkippedToday = useCallback((id: string) => skipped[id] === today, [skipped, today]);

  const value = useMemo(
    () => ({ enabled, isOn: (id: string) => enabled.includes(id), setOn, skipToday, isSkippedToday, shown }),
    [enabled, setOn, skipToday, isSkippedToday, shown],
  );
  return <RemindersContext.Provider value={value}>{children}</RemindersContext.Provider>;
}

export function useReminders() {
  const ctx = useContext(RemindersContext);
  if (!ctx) {
    throw new Error('useReminders must be used inside RemindersProvider');
  }
  return ctx;
}
