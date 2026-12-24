/**
 * How far a routine is today, in the same words everywhere it shows (QA #20: the routine cards kept saying "3 steps"
 * after every step was ticked): "Completed" once every step is ticked, "1 of 3 done" part way, otherwise the step count.
 */
export function routineStatus(total: number, done: number): string {
  if (total > 0 && done >= total) {
    return 'Completed';
  }
  return done > 0 ? `${done} of ${total} done` : `${total} ${total === 1 ? 'step' : 'steps'}`;
}

/** True once a routine with at least one step has every step ticked. */
export const routineComplete = (total: number, done: number) => total > 0 && done >= total;
