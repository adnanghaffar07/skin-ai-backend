import AsyncStorage from '@react-native-async-storage/async-storage';
import type { StoredScan } from '../store/ScansContext';
import { STORAGE_KEYS } from '../store/storage';
import { isStoredPhoto, removePhotoFile } from './scanPhotoFiles';

/**
 * Scan photos never leave the phone (unless the person opts in to help improve Clara), so the account only holds the
 * readings. To show the person's own photos again when they sign back in on the same phone, signing out "parks" them:
 * the files stay in the app's private storage, remembered with the account they belong to. Each account's photos are
 * kept apart, so someone else signing in on the phone (a second account) neither gets them nor deletes them (QA #18:
 * signing up a new account removed the first account's scan photo). The photos of the MAX_ACCOUNTS accounts that signed
 * out most recently are kept; older ones are deleted. Deleting the account deletes them at once.
 */
type Parked = { owner: string; files: Record<string, string> };

/** How many accounts' photos one phone keeps while they are signed out. */
export const MAX_ACCOUNTS = 5;

/** Parked photos, the account that signed out most recently last. Older versions kept one account: { owner, files }. */
async function readParked(): Promise<Parked[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.parkedScanPhotos);
    const value = raw ? (JSON.parse(raw) as Parked[] | Parked) : [];
    const list = Array.isArray(value) ? value : [value];
    return list.filter(item => item && typeof item.owner === 'string' && item.files && typeof item.files === 'object');
  } catch {
    return [];
  }
}

const writeParked = (list: Parked[]) =>
  (list.length
    ? AsyncStorage.setItem(STORAGE_KEYS.parkedScanPhotos, JSON.stringify(list))
    : AsyncStorage.removeItem(STORAGE_KEYS.parkedScanPhotos)
  ).catch(() => {});

const deleteFiles = (parked: Parked | undefined) => Object.values(parked?.files ?? {}).forEach(removePhotoFile);

/** Remembers which account is signed in (called once the account is known). */
export const rememberAccount = (id: string) => AsyncStorage.setItem(STORAGE_KEYS.accountId, id).catch(() => {});

/**
 * Sign-out: keeps this account's scan photos for its next sign-in on this phone. Returns false when the account is not
 * known, so the caller deletes the photos instead. Other accounts' parked photos are left alone.
 */
export async function parkScanPhotos(scans: StoredScan[]): Promise<boolean> {
  const owner = await AsyncStorage.getItem(STORAGE_KEYS.accountId).catch(() => null);
  if (!owner) {
    return false;
  }
  const list = await readParked();
  const files: Record<string, string> = { ...(list.find(item => item.owner === owner)?.files ?? {}) };
  scans.forEach(scan => {
    if (isStoredPhoto(scan.photoUri)) {
      files[scan.id] = scan.photoUri!;
    }
  });
  const next = [...list.filter(item => item.owner !== owner), { owner, files }];
  next.slice(0, Math.max(0, next.length - MAX_ACCOUNTS)).forEach(deleteFiles);
  await writeParked(next.slice(-MAX_ACCOUNTS));
  await AsyncStorage.removeItem(STORAGE_KEYS.accountId).catch(() => {});
  return true;
}

/**
 * Sign-in: puts this account's parked photos back on its restored scans and forgets them. Other accounts' photos stay
 * parked for them. Scans that already have a photo keep it.
 */
export async function unparkScanPhotos(accountId: string, restored: StoredScan[]): Promise<StoredScan[]> {
  const list = await readParked();
  const parked = list.find(item => item.owner === accountId);
  // Nothing parked, or nothing came back (offline, or the sync failed): keep them for the next sign-in.
  if (!parked || restored.length === 0) {
    return restored;
  }
  await writeParked(list.filter(item => item.owner !== accountId));
  const used = new Set<string>();
  const back = restored.map(scan => {
    const file = parked.files[scan.id];
    if (!scan.photoUri && file) {
      used.add(scan.id);
      return { ...scan, photoUri: file };
    }
    return scan;
  });
  // Photos of scans the account no longer has (deleted on another phone) are not needed.
  Object.entries(parked.files)
    .filter(([id]) => !used.has(id))
    .forEach(([, file]) => removePhotoFile(file));
  return back;
}
