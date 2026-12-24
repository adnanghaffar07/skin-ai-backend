import { useEffect, useState } from 'react';

const STEP_DURATION_MS = 2500;

/** Number of finished steps (0…total), advancing on a timer until every step is done. */
export function useAnalysisProgress(total: number) {
  const [done, setDone] = useState(0);

  useEffect(() => {
    if (done >= total) {
      return undefined;
    }
    const timer = setTimeout(() => setDone(count => count + 1), STEP_DURATION_MS);
    return () => clearTimeout(timer);
  }, [done, total]);

  return done;
}
