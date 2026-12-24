import AsyncStorage from '@react-native-async-storage/async-storage';
import { Images } from 'react-native-nitro-image';
import type { PhotoQuality } from '../analysis/quality';
import { STORAGE_KEYS } from '../store/storage';
import { getMe } from './endpoints';
import { ApiError } from './errors';
import { api } from './http';
import { apiLog } from './log';
import { getSession } from './session';

/**
 * Keeps accepted scan photos for training Clara's skin model, only for people who ticked that option on the consent
 * screen. A photo is kept only after it passed every photo check (see analysis/quality.ts), so blurry, dark, far,
 * turned or crowded photos never leave the phone.
 *
 * The photo is turned upright, cut down to 1600 pixels on its long side and sent to the API's private storage through
 * a one-time upload link. Without an account (or a network) it waits on the phone and is sent after sign-in.
 */

const LONG_SIDE = 1600;
const JPEG_QUALITY = 90;
/** At most this many photos wait on the phone; older ones are dropped. */
const MAX_WAITING = 3;

/** `scanId` is the scan on this phone the photo belongs to, so deleting that scan deletes its photo too. */
type Waiting = { id: string; path: string; quality: PhotoQuality; scanId?: string };

type Scan = { id: string; status: string };
type UploadLink = { upload_url: string; method: 'PUT'; headers: Record<string, string> };

export async function setTrainingOptIn(optedIn: boolean) {
  await AsyncStorage.setItem(STORAGE_KEYS.trainingOptIn, optedIn ? '1' : '0').catch(() => {});
}

export const isOptedIn = async () => (await AsyncStorage.getItem(STORAGE_KEYS.trainingOptIn).catch(() => null)) === '1';

const readWaiting = async (): Promise<Waiting[]> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.pendingScanPhotos);
    return raw ? (JSON.parse(raw) as Waiting[]) : [];
  } catch {
    return [];
  }
};
const writeWaiting = (items: Waiting[]) => AsyncStorage.setItem(STORAGE_KEYS.pendingScanPhotos, JSON.stringify(items)).catch(() => {});

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
const writeJson = (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});
const readLinks = () => readJson<Record<string, string>>(STORAGE_KEYS.scanPhotoLinks, {});
const readDeletes = () => readJson<string[]>(STORAGE_KEYS.pendingScanDeletes, []);

/** An upright JPEG of the photo, at most LONG_SIDE pixels on its long side, saved as a file. */
async function preparePhoto(photoUri: string, rotation: number): Promise<string> {
  const path = photoUri.startsWith('file://') ? photoUri.slice(7) : photoUri;
  let image = await Images.loadFromFileAsync(path);
  if (rotation) {
    image = await image.rotateAsync(rotation, false);
  }
  const longSide = Math.max(image.width, image.height);
  if (longSide > LONG_SIDE) {
    image = await image.resizeAsync(Math.round((image.width * LONG_SIDE) / longSide), Math.round((image.height * LONG_SIDE) / longSide));
  }
  return image.saveToTemporaryFileAsync('jpg', JPEG_QUALITY);
}

const qualityForServer = (q: PhotoQuality) => ({
  detector_score: q.detectorScore,
  other_faces: q.otherFaces,
  face_width_ratio: q.faceWidthRatio,
  face_pixels: q.facePixels,
  sharpness: q.sharpness,
  yaw: q.yaw,
  roll_degrees: q.rollDegrees,
  cut_off: q.cutOff,
  rotation: q.rotation,
});

/** Creates the scan on the server, uploads the photo and confirms it. Throws when any step fails, so the photo can wait. */
async function upload(item: Waiting): Promise<'sent' | 'drop'> {
  const me = await getMe();
  const submissionId = me.onboarding.status === 'completed' ? me.onboarding.submission_id : null;
  if (!submissionId) {
    throw new Error('Onboarding is not on the server yet');
  }
  const file = await fetch(readable(item.path)).then(response => response.blob()).catch(() => null);
  if (!file || !file.size) {
    // The phone cleared its temporary files: nothing left to send.
    return 'drop';
  }
  const scan = await api<Scan>('/scans', { method: 'POST', body: { submission_id: submissionId }, headers: { 'Idempotency-Key': `photo-${item.id}` } });
  if (scan.status !== 'awaiting_upload') {
    return 'drop';
  }
  const link = await api<UploadLink>(`/scans/${scan.id}/upload-url`, { method: 'POST', body: { content_type: 'image/jpeg', byte_size: file.size } });
  const put = await fetch(link.upload_url, { method: link.method, headers: link.headers, body: file });
  if (!put.ok) {
    throw new Error(`Photo upload answered ${put.status}`);
  }
  await api(`/scans/${scan.id}/submit`, { method: 'POST', body: { quality: qualityForServer(item.quality) } });
  if (item.scanId) {
    await writeJson(STORAGE_KEYS.scanPhotoLinks, { ...(await readLinks()), [item.scanId]: scan.id });
  }
  return 'sent';
}

let flushing: Promise<void> | null = null;

/** Sends the photos waiting on the phone, oldest first. Ones that fail stay for next time. One run at a time. */
export function flushScanPhotos(): Promise<void> {
  if (!flushing) {
    flushing = sendWaiting().finally(() => {
      flushing = null;
    });
  }
  return flushing;
}

async function sendWaiting() {
  if (!getSession()) {
    return;
  }
  // Deletions first: a photo the person asked to delete must not wait behind new uploads.
  await sendDeletes();
  const items = await readWaiting();
  if (!items.length) {
    return;
  }
  const left: Waiting[] = [];
  for (const item of items) {
    try {
      await upload(item);
    } catch (error) {
      apiLog('scan photo could not be sent, keeping it', String(error));
      left.push(item);
    }
  }
  await writeWaiting(left);
  apiLog('scan photos sent', { sent: items.length - left.length, left: left.length });
}

/**
 * Called after a photo passed every check. Does nothing unless the person opted in to training. Never throws: keeping
 * the photo must not get in the way of the scan result.
 */
// In a browser the photo is a blob: or data: address, which fetch reads as it is (a file:// form of it is invalid).
const readable = (path: string) => (/^(data|blob|https?):/.test(path) ? path : `file://${path.replace(/^file:\/\//, '')}`);

export async function keepScanPhoto(photoUri: string, quality: PhotoQuality | undefined, scanId?: string) {
  try {
    if (!quality || !(await isOptedIn())) {
      return;
    }
    const path = await preparePhoto(photoUri, quality.rotation);
    const item: Waiting = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`, path, quality, scanId };
    await writeWaiting([...(await readWaiting()), item].slice(-MAX_WAITING));
    await flushScanPhotos();
  } catch (error) {
    apiLog('scan photo could not be prepared', String(error));
  }
}

/**
 * Uploads the scan photo for the AI service to read every skin issue on it (blackheads, pores, fine lines, patchy
 * pigmentation and the rest, not only what the phone measures). Returns the storage key to send with the plan request, or
 * null when it could not be sent (the plan is then built from the phone's readings). The server deletes the photo as soon
 * as the plan is built; it is never kept for this.
 */
export async function uploadForAnalysis(photoUri: string, rotation = 0): Promise<string | null> {
  try {
    const path = await preparePhoto(photoUri, rotation);
    const file = await fetch(readable(path)).then(response => response.blob());
    if (!file.size) {
      return null;
    }
    const link = await api<UploadLink & { object_key: string }>('/scans/analysis-upload-url', {
      method: 'POST',
      body: { content_type: 'image/jpeg', byte_size: file.size },
    });
    const put = await fetch(link.upload_url, { method: link.method, headers: link.headers, body: file });
    if (!put.ok) {
      throw new Error(`Photo upload answered ${put.status}`);
    }
    return link.object_key;
  } catch (error) {
    apiLog('scan photo for the AI could not be sent', String(error));
    return null;
  }
}

/** Deletes, on the server, the photos of scans the person deleted. Ones that fail stay for next time. */
async function sendDeletes() {
  const ids = await readDeletes();
  if (!ids.length || !getSession()) {
    return;
  }
  const left: string[] = [];
  for (const id of ids) {
    try {
      await api(`/scans/${id}`, { method: 'DELETE' });
    } catch (error) {
      // Already gone (404) counts as done; anything else is tried again later.
      if (!(error instanceof ApiError && error.status === 404)) {
        left.push(id);
      }
    }
  }
  await writeJson(STORAGE_KEYS.pendingScanDeletes, left);
  apiLog('scan photos deleted', { deleted: ids.length - left.length, left: left.length });
}

/**
 * The person deleted a scan on this phone: its kept photo is deleted too, whether it is still waiting on the phone or
 * already on the server (deleted now, or as soon as the phone is online and signed in). Never throws.
 */
export async function forgetScanPhoto(scanId: string) {
  try {
    await writeWaiting((await readWaiting()).filter(item => item.scanId !== scanId));
    const links = await readLinks();
    const serverId = links[scanId];
    if (serverId) {
      delete links[scanId];
      await writeJson(STORAGE_KEYS.scanPhotoLinks, links);
      await writeJson(STORAGE_KEYS.pendingScanDeletes, [...(await readDeletes()), serverId]);
      await flushScanPhotos();
    }
  } catch (error) {
    apiLog('scan photo could not be forgotten', String(error));
  }
}

/** Sends deletions the person asked for while the session still works (called before signing out). */
export const sendScanDeletes = () => sendDeletes().catch(() => {});

/** Forgets photos waiting to be sent and the opt-in (sign-out: the next person on this phone decides for themselves). */
export async function clearScanPhotos() {
  await AsyncStorage.removeItem(STORAGE_KEYS.pendingScanPhotos).catch(() => {});
  await AsyncStorage.removeItem(STORAGE_KEYS.trainingOptIn).catch(() => {});
  await AsyncStorage.removeItem(STORAGE_KEYS.scanPhotoLinks).catch(() => {});
}
