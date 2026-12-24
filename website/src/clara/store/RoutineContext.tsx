import React, { createContext, ReactNode, useCallback, useContext, useMemo } from 'react';
import { recordRoutineTick } from '../api/routineSync';
import { routine } from '../data/routine';
import { dateKey, todayKey } from '../utils/dates';
import { STORAGE_KEYS } from './storage';
import { useAccountStoredState } from './accountStorage';

/** "yyyy-mm-dd" -> ids of the steps ticked off that day. */
type Log = Record<string, string[]>;

type RoutineValue = {
  /** Whether a step is ticked on the given day (today when omitted). */
  isDone: (id: string, date?: string) => boolean;
  /** Ticks or unticks a step. Days that have not happened yet cannot be changed. */
  toggle: (id: string, date?: string) => void;
  complete: (id: string, date?: string) => void;
  /** Adds ticks made elsewhere (another phone, via the server) to a day. */
  merge: (ids: string[], date?: string) => void;
  /** The steps ticked on a day (today when omitted). */
  doneOn: (date?: string) => string[];
  /** Today and earlier days can be edited, so a forgotten tick can be added later. */
  canEdit: (date: string) => boolean;
};

const RoutineContext = createContext<RoutineValue | null>(null);

const canEdit = (date: string) => date <= todayKey();

/** Ticks older than this are dropped (Progress, the calendar and the diary look back far less). */
const KEEP_DAYS = 90;

/** Which routine steps were ticked off on which day; shared by Home, the Routine list and the product detail. */
export function RoutineProvider({ children }: { children: ReactNode }) {
  // First run starts today at the sample progress from the design (3 of 5 steps).
  const [log, setLog] = useAccountStoredState<Log>(STORAGE_KEYS.routine, { [todayKey()]: routine.initiallyDone });

  const update = useCallback(
    (date: string, change: (ids: string[]) => string[]) => {
      if (!canEdit(date)) {
        return;
      }
      setLog(prev => {
        // Only recent days are kept: the log is saved whole on every tick, so it must not grow forever.
        const oldest = dateKey(new Date(Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000));
        const kept = Object.fromEntries(Object.entries(prev).filter(([day]) => day >= oldest));
        return { ...kept, [date]: change(prev[date] ?? []) };
      });
    },
    [setLog],
  );
  // Each change is also sent to the server for a signed-in person (see api/routineSync).
  const toggle = useCallback(
    (id: string, date = todayKey()) => {
      if (!canEdit(date)) {
        return;
      }
      const done = !(log[date] ?? []).includes(id);
      update(date, ids => (done ? [...ids.filter(item => item !== id), id] : ids.filter(item => item !== id)));
      recordRoutineTick(id, date, done);
    },
    [log, update],
  );
  const complete = useCallback(
    (id: string, date = todayKey()) => {
      if (!canEdit(date)) {
        return;
      }
      update(date, ids => (ids.includes(id) ? ids : [...ids, id]));
      recordRoutineTick(id, date, true);
    },
    [update],
  );
  const merge = useCallback((more: string[], date = todayKey()) => {
    if (more.length) {
      update(date, ids => [...ids, ...more.filter(id => !ids.includes(id))]);
    }
  }, [update]);
  const doneOn = useCallback((date = todayKey()) => log[date] ?? [], [log]);

  const value = useMemo<RoutineValue>(
    () => ({ isDone: (id, date = todayKey()) => (log[date] ?? []).includes(id), toggle, complete, merge, doneOn, canEdit }),
    [log, toggle, complete, merge, doneOn],
  );
  return <RoutineContext.Provider value={value}>{children}</RoutineContext.Provider>;
}

export function useRoutine() {
  const ctx = useContext(RoutineContext);
  if (!ctx) {
    throw new Error('useRoutine must be used inside RoutineProvider');
  }
  return ctx;
}
