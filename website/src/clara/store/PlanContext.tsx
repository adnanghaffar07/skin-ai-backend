import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { onPlanSaved } from '../api/account';
import { getLatestRecommendation, Recommendation } from '../api/endpoints';
import { ApiError } from '../api/errors';
import { apiLog } from '../api/log';
import { getSession, loadSession, onSessionChange } from '../api/session';
import { STORAGE_KEYS, useStoredState } from './storage';

type PlanValue = {
  /** The plan the server saved for the signed-in person, or null (a guest, signed out, or no plan built yet). */
  plan: Recommendation | null;
  refresh: () => void;
};

const PlanContext = createContext<PlanValue | null>(null);

/**
 * The signed-in person's plan from the Clara API (GET /recommendations/latest). The last copy stays on the phone so the
 * routine shows it offline; it is read again on start, after sign-in, and whenever a plan is built.
 */
export function PlanProvider({ children }: { children: ReactNode }) {
  const [plan, setPlan, ready] = useStoredState<Recommendation | null>(STORAGE_KEYS.plan, null);
  const latest = useRef(0);

  const refresh = useCallback(() => {
    const run = ++latest.current;
    loadSession()
      .then(() => {
        if (!getSession()) {
          return null;
        }
        return getLatestRecommendation().catch(error => {
          // No plan yet is an answer, not a failure: the routine uses the app's own picks.
          if (error instanceof ApiError && error.status === 404) {
            return null;
          }
          throw error;
        });
      })
      .then(found => {
        if (run === latest.current) {
          setPlan(found);
        }
      })
      .catch(error => apiLog('plan could not be read; keeping the saved copy', String(error)));
  }, [setPlan]);

  useEffect(() => {
    if (!ready) {
      return;
    }
    refresh();
    const stopPlan = onPlanSaved(refresh);
    const stopSession = onSessionChange(session => {
      if (session) {
        refresh();
      } else {
        // Someone else may sign in on this phone next: never show them this person's plan.
        latest.current += 1;
        setPlan(null);
      }
    });
    return () => {
      stopPlan();
      stopSession();
    };
  }, [ready, refresh, setPlan]);

  const value = useMemo<PlanValue>(() => ({ plan, refresh }), [plan, refresh]);
  return <PlanContext.Provider value={value}>{children}</PlanContext.Provider>;
}

export function usePlan() {
  const ctx = useContext(PlanContext);
  if (!ctx) {
    throw new Error('usePlan must be used inside PlanProvider');
  }
  return ctx;
}
