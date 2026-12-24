import { useCallback, useEffect, useState } from 'react';

import { Consent, ConsentPurpose, listConsents } from '../api/endpoints';
import { apiLog } from '../api/log';
import { pendingConsentDecisions, recordConsent } from '../api/pending';
import { getSession } from '../api/session';
import { showAlert } from '../components/common/AppAlert';

export type ConsentState = Partial<Record<ConsentPurpose, boolean>>;

/** The newest decision for each purpose: on if it was granted and not taken back since. */
function latestDecisions(items: Consent[]): ConsentState {
  const time = (item: Consent) => Date.parse(item.revoked_at ?? item.granted_at ?? '') || 0;
  const state: ConsentState = {};
  [...items]
    .sort((a, b) => time(a) - time(b))
    .forEach(item => {
      state[item.purpose] = item.granted && !item.revoked_at;
    });
  return state;
}

/**
 * The privacy choices on the Privacy & permissions screen: the server's record, with any choice still waiting on the
 * phone on top (a guest's choices only live there until sign-up). Every switch is saved the same way.
 */
export function useConsents() {
  const [state, setState] = useState<ConsentState>({});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let server: ConsentState = {};
      if (getSession()) {
        try {
          server = latestDecisions((await listConsents()).items);
        } catch (error) {
          apiLog('consents could not be read', String(error));
        }
      }
      const waiting = await pendingConsentDecisions();
      if (!cancelled) {
        setState({ ...server, ...waiting });
        setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const set = useCallback(async (purpose: ConsentPurpose, granted: boolean) => {
    setState(current => ({ ...current, [purpose]: granted }));
    try {
      await recordConsent(purpose, granted, 'privacy_screen');
    } catch (error) {
      setState(current => ({ ...current, [purpose]: !granted }));
      showAlert('Couldn’t save your choice', error instanceof Error ? error.message : 'Please try again.');
    }
  }, []);

  return { state, loaded, set };
}
