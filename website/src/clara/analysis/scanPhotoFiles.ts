import { NativeModules } from 'react-native';
import type { Images as ImagesType } from 'react-native-nitro-image';

/**
 * Scan photos kept in the app's own storage (native module ScanPhotoStore). The camera and photo picker leave photos in
 * temporary folders that the phone may empty, and an iOS update moves the app's folder, so a saved full path stops
 * working. A scan therefore saves `stored:<file name>`, and the full path is worked out again from `dir` each launch.
 */
type Store = {
  dir?: string;
  getConstants?: () => { dir?: string };
  keep: (source: string, name: string) => Promise<string>;
  remove: (name: string) => Promise<void>;
  removeAll: () => Promise<void>;
};

const PREFIX = 'stored:';
const store: Store | undefined = NativeModules.ScanPhotoStore;
let dir: string | undefined;

function folder(): string | undefined {
  if (dir === undefined && store) {
    dir = store.dir ?? store.getConstants?.().dir;
  }
  return dir;
}

export const isStoredPhoto = (value?: string) => !!value && value.startsWith(PREFIX);

/** What an Image can show for a scan's saved photo value (old full paths are shown as they are). */
export function scanPhotoUri(value?: string): string | undefined {
  if (!value || !isStoredPhoto(value)) {
    return value;
  }
  const base = folder();
  return base ? `file://${base}/${value.slice(PREFIX.length)}` : undefined;
}

/** Scan photos are only ever shown small (cards, side-by-side compare), so this size is plenty. */
const DISPLAY_LONG_SIDE = 1080;
const DISPLAY_QUALITY = 85;

/**
 * An upright copy of the photo at most DISPLAY_LONG_SIDE pixels on its long side. A phone camera photo is 12 to 48
 * megapixels: loading that for a small card left the card blank for several seconds after a scan. `rotation` is the
 * turn the analysis found makes the face upright (re-saving drops the photo's rotation tag, so it is applied here).
 */
export async function displayCopy(source: string, rotation: number): Promise<string> {
  // Loaded here, not at the top: this file is also used where the native image module is not there (tests).
  const { Images } = (await import('react-native-nitro-image')) as unknown as { Images: typeof ImagesType };
  const path = source.startsWith('file://') ? source.slice(7) : source;
  // Each step makes a native image; all of them are freed at the end (see analyzeFace for why).
  const made: { dispose: () => void }[] = [];
  try {
    let image = await Images.loadFromFileAsync(path);
    made.push(image);
    if (rotation) {
      image = await image.rotateAsync(rotation, false);
      made.push(image);
    }
    const longSide = Math.max(image.width, image.height);
    if (longSide > DISPLAY_LONG_SIDE) {
      image = await image.resizeAsync(Math.round((image.width * DISPLAY_LONG_SIDE) / longSide), Math.round((image.height * DISPLAY_LONG_SIDE) / longSide));
      made.push(image);
    }
    return await image.saveToTemporaryFileAsync('jpg', DISPLAY_QUALITY);
  } finally {
    made.forEach(image => {
      try {
        image.dispose();
      } catch {
        // Already freed.
      }
    });
  }
}

/** Copies a scan's photo into the app's storage; resolves to the value to save, or rejects if the file is gone. */
export async function keepPhotoFile(source: string, scanId: string): Promise<string> {
  if (!store) {
    // Web: a blob: address dies with the page, so the (already small) display copy is kept as a data: address instead.
    if (typeof FileReader !== 'undefined' && /^blob:/.test(source)) {
      // A blob: address from an earlier visit is gone: report it as missing so the scan shows no photo, not a broken one.
      const blob = await fetch(source).then(response => response.blob()).catch(() => {
        throw Object.assign(new Error('The photo is gone.'), { code: 'missing' });
      });
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
    }
    throw new Error('Photo storage is not available.');
  }
  const name = await store.keep(source, `${scanId.replace(/[^\w-]/g, '')}.jpg`);
  return `${PREFIX}${name}`;
}

/** Deletes a scan's photo from the app's storage (nothing happens for old paths or no photo). */
export function removePhotoFile(value?: string) {
  if (store && value && isStoredPhoto(value)) {
    store.remove(value.slice(PREFIX.length)).catch(() => undefined);
  }
}

/** Deletes every scan photo from the app's storage (sign out). */
export function removeAllPhotoFiles() {
  store?.removeAll().catch(() => undefined);
}
