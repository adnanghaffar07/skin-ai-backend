import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '../store/storage';
import { getRoutine, ServerRoutine, ServerRoutineStep, setRoutineStepDone } from './endpoints';
import { ApiError } from './errors';
import { apiLog } from './log';
import { getSession } from './session';

/**
 * Keeps the server's copy of the routine ticks in step with the phone, for a signed-in person. The phone stays the
 * source of truth for what the Routine tab shows (it works offline and for guests); the server's copy lets ticks follow
 * the person to another phone and counts toward progress and retention.
 *
 * The phone builds its own steps (fitted to the budget, see useRoutinePlan) and the server keeps the routine saved with
 * the plan, so steps are matched by morning/evening and step type. A phone step with no match on the server is not sent.
 */

type Period = 'morning' | 'evening';
/** The phone's routine step ids and the server step each one stands for. */
export const STEP_MATCH: Record<string, { period: Period; type: string }> = {
  'm-cleanse': { period: 'morning', type: 'cleanse' },
  'm-treat': { period: 'morning', type: 'treat' },
  'm-nourish': { period: 'morning', type: 'nourish' },
  'e-cleanse': { period: 'evening', type: 'cleanse' },
  'e-treat': { period: 'evening', type: 'treat' },
  'e-moisturise': { period: 'evening', type: 'moisturise' },
};

/** The server step a phone step stands for: the first of its type in that part of the day. */
export function serverStepFor(routine: ServerRoutine, appStepId: string): ServerRoutineStep | undefined {
  const match = STEP_MATCH[appStepId];
  return match ? routine[match.period].find(step => step.step_type === match.type) : undefined;
}

/** Phone step ids the server has ticked in this routine. */
export function tickedOnServer(routine: ServerRoutine): string[] {
  return Object.keys(STEP_MATCH).filter(id => serverStepFor(routine, id)?.completed);
}

type Tick = { stepId: string; date: string; done: boolean };

const readTicks = async (): Promise<Tick[]> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.pendingRoutineTicks);
    return raw ? (JSON.parse(raw) as Tick[]) : [];
  } catch {
    return [];
  }
};
const writeTicks = (items: Tick[]) => AsyncStorage.setItem(STORAGE_KEYS.pendingRoutineTicks, JSON.stringify(items)).catch(() => {});

/** At most this many changes wait on the phone; older ones are dropped. */
const MAX_WAITING = 200;

let queue: Promise<unknown> = Promise.resolve();
const serial = <T>(task: () => Promise<T>): Promise<T> => {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
};

/** Notes a tick or untick for the server and sends it now when possible. Signed out: nothing to send. Never throws. */
export function recordRoutineTick(stepId: string, date: string, done: boolean) {
  if (!getSession() || !STEP_MATCH[stepId]) {
    return Promise.resolve();
  }
  return serial(async () => {
    // Only the newest change to a step on a day matters.
    const others = (await readTicks()).filter(tick => !(tick.stepId === stepId && tick.date === date));
    await writeTicks([...others, { stepId, date, done }].slice(-MAX_WAITING));
    await sendTicks();
  }).catch(error => apiLog('routine tick could not be sent', String(error)));
}

/** Sends waiting ticks (after sign-in, or when the network is back). */
export const flushRoutineTicks = () => serial(sendTicks).catch(() => {});

async function sendTicks() {
  const waiting = await readTicks();
  if (!waiting.length || !getSession()) {
    return;
  }
  let routine: ServerRoutine;
  try {
    routine = await getRoutine(waiting[0].date);
  } catch (error) {
    apiLog('routine not reachable; ticks wait', String(error));
    return;
  }
  const left: Tick[] = [];
  for (const [index, tick] of waiting.entries()) {
    const step = serverStepFor(routine, tick.stepId);
    if (!step) {
      // No plan on the server yet, or this kind of step is not in it: nothing to record there.
      continue;
    }
    try {
      await setRoutineStepDone(step.step_id, tick.date, tick.done);
    } catch (error) {
      if (error instanceof ApiError && error.isNetwork) {
        left.push(...waiting.slice(index));
        break;
      }
      // 404 (the plan was rebuilt and the step replaced) or 400 (a day out of range): it cannot be sent, so it is dropped.
      apiLog('routine tick dropped', String(error));
    }
  }
  await writeTicks(left);
}

/**
 * After sign-in: sends the ticks of `date` the server has not got (made as a guest or offline), and returns the phone
 * step ids ticked on the server that day (from another phone), to add to the phone's own. Never throws.
 */
export async function syncRoutineDay(date: string, ticked: string[]): Promise<string[]> {
  if (!getSession()) {
    return [];
  }
  try {
    await flushRoutineTicks();
    const routine = await getRoutine(date);
    const onServer = new Set(tickedOnServer(routine));
    for (const id of ticked) {
      const step = serverStepFor(routine, id);
      if (step && !onServer.has(id)) {
        await setRoutineStepDone(step.step_id, date, true).catch(() => {});
      }
    }
    return [...onServer];
  } catch (error) {
    apiLog('routine day could not be synced', String(error));
    return [];
  }
}

/** Sign-out: changes for the previous person must not be sent as the next one. */
export const clearRoutineTicks = () => AsyncStorage.removeItem(STORAGE_KEYS.pendingRoutineTicks).catch(() => {});
