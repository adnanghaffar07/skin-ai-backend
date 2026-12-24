import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FaceAnalysis } from '../analysis/types';
import type { StoredScan } from '../store/ScansContext';
import { STORAGE_KEYS } from '../store/storage';
import { ApiError } from './errors';
import { api } from './http';
import { apiLog } from './log';
import { getSession } from './session';

/**
 * Keeps the scan history on the account (the readings only; photos stay on the phone), so a new phone gets it.
 * New scans are sent as they are made; deletions wait on the phone when offline. On sign-in the two sides are merged.
 */

type ServerResult = { client_id: string; analysed_at: string; source: 'device' | 'server'; metrics: FaceAnalysis['metrics']; issues: FaceAnalysis['issues'] };

const body = (analysis: FaceAnalysis) => ({ analysed_at: analysis.at, source: analysis.source, metrics: analysis.metrics, issues: analysis.issues });

const readDeletes = async (): Promise<string[]> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.pendingScanResultDeletes);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
};
const writeDeletes = (ids: string[]) => AsyncStorage.setItem(STORAGE_KEYS.pendingScanResultDeletes, JSON.stringify(ids)).catch(() => {});

/** Saves one scan on the account. Signed out or offline: it goes up with the next sign-in sync. Never throws. */
export async function sendScan(scan: StoredScan) {
  if (!getSession()) {
    return;
  }
  try {
    await api(`/scan-results/${encodeURIComponent(scan.id)}`, { method: 'PUT', body: body(scan.analysis) });
  } catch (error) {
    apiLog('scan not saved to the account yet', String(error));
  }
}

/** Deletes one scan from the account (now, or once online and signed in). Never throws. */
export async function deleteScanResult(id: string) {
  await writeDeletes([...(await readDeletes()).filter(item => item !== id), id]);
  await sendDeletes();
}

async function sendDeletes() {
  if (!getSession()) {
    return;
  }
  const left: string[] = [];
  for (const id of await readDeletes()) {
    try {
      await api(`/scan-results/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch (error) {
      if (error instanceof ApiError && error.isNetwork) {
        left.push(id);
      }
    }
  }
  await writeDeletes(left);
}

/**
 * After sign-in: sends deletions and the scans this phone has that the account lacks, and returns the account's scans
 * this phone lacks (made on another phone), to add to the history. Never throws.
 */
export async function syncScans(local: StoredScan[]): Promise<StoredScan[]> {
  if (!getSession()) {
    return [];
  }
  try {
    await sendDeletes();
    const deleted = new Set(await readDeletes());
    const { items } = await api<{ items: ServerResult[] }>('/scan-results');
    const onServer = new Set(items.map(item => item.client_id));
    for (const scan of local) {
      if (!onServer.has(scan.id)) {
        await sendScan(scan);
      }
    }
    const here = new Set(local.map(scan => scan.id));
    return items
      // A scan the server holds without readings is skipped: the screens read them straight away.
      .filter(item => item && typeof item.client_id === 'string' && typeof item.analysed_at === 'string' && Array.isArray(item.metrics))
      .filter(item => !here.has(item.client_id) && !deleted.has(item.client_id))
      .map(item => ({ id: item.client_id, analysis: { source: item.source, at: item.analysed_at, metrics: item.metrics, issues: Array.isArray(item.issues) ? item.issues : [] } }));
  } catch (error) {
    apiLog('scan history could not be synced', String(error));
    return [];
  }
}

/** Sign-out: deletions for the previous person must not be sent as the next one. */
export const clearScanSync = () => AsyncStorage.removeItem(STORAGE_KEYS.pendingScanResultDeletes).catch(() => {});

/**
 * The account's newest scan, for building a plan on a phone that has no scan of its own yet (a new phone, just signed
 * in: its history downloads a moment later). Without it the plan was built from the answers alone. Null when the
 * account has none, or it cannot be read.
 */
export async function latestAccountScan(): Promise<{ id: string; analysis: FaceAnalysis } | null> {
  if (!getSession()) {
    return null;
  }
  try {
    const { items } = await api<{ items: ServerResult[] }>('/scan-results');
    const newest = (Array.isArray(items) ? items : [])
      .filter(item => item && typeof item.client_id === 'string' && typeof item.analysed_at === 'string' && Array.isArray(item.metrics) && item.metrics.length > 0)
      .sort((a, b) => b.analysed_at.localeCompare(a.analysed_at))[0];
    return newest
      ? { id: newest.client_id, analysis: { source: newest.source, at: newest.analysed_at, metrics: newest.metrics, issues: Array.isArray(newest.issues) ? newest.issues : [] } }
      : null;
  } catch (error) {
    apiLog('account scans could not be read for the plan', String(error));
    return null;
  }
}
