import { useMemo } from 'react';
import { routine } from '../data/routine';
import { useRoutine } from '../store/RoutineContext';
import { todayKey } from '../utils/dates';

type Tone = 'missed' | 'mid' | 'active' | 'light';

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const keyOf = (date: Date) => {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

/** This week, Monday to Sunday, from the routine steps the person really ticked off. */
export function useRoutineWeek() {
  const { isDone } = useRoutine();
  return useMemo(() => {
    const today = todayKey();
    const now = new Date();
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
    let activeDays = 0;
    const days = DAY_NAMES.map((day, index) => {
      const key = keyOf(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index));
      const active = routine.steps.some(step => isDone(step.id, key));
      activeDays += active ? 1 : 0;
      // Today is dark only once a step is done (QA: a full dark bar showed with "0 of 7 days active"); its day name is
      // highlighted either way, so today is still easy to find.
      const isToday = key === today;
      const tone: Tone = isToday ? (active ? 'active' : 'missed') : key > today ? 'light' : active ? 'mid' : 'missed';
      return { day, tone, today: isToday };
    });
    return { days, activeDays };
  }, [isDone]);
}
