import { Images } from 'react-native-nitro-image';
import type { Image, RawPixelData } from 'react-native-nitro-image';
import { allFaces, bestFace, DETECTOR_SIZE, FaceBox } from './blazeface';
import { toLab } from './color';
import { Pt } from './geometry';
import { loadFaceModels } from './models';
import { countOtherFaces, isCutOff, orderIssues, PhotoQuality, qualityIssues, rollOf, sharpnessOf, yawOf } from './quality';
import { measureSkin } from './skin';
import { AnalysisError, FaceAnalysis, PhotoIssue } from './types';

/** The photo is cut down to this before anything else: plenty for skin readings, and fast on an old phone. */
const WORK_SIZE = 720;
/** The face is cut out, as a square with this much margin, and fed to the landmark model at 256 (its size) and measured at 320. */
const LANDMARK_SIZE = 256;
const MEASURE_SIZE = 320;
/**
 * The middle of the face is checked for blur at up to this size, cut from a copy of the photo this big. The face is
 * never enlarged for the check: enlarging softens every edge and made sharp photos look blurry.
 */
const SHARPNESS_SIZE = 512;
const DETAIL_SIZE = 1600;
const FACE_MARGIN = 1.5;
/** Orientations tried, in order: phones can save a photo turned on its side. */
const TURNS = [0, 90, 270, 180];
/** A face found this surely is taken as upright without trying the other turns. */
const SURE_UPRIGHT = 0.9;

type Channels = { r: number; g: number; b: number; stride: number };

function channelsOf(format: RawPixelData['pixelFormat']): Channels {
  switch (format) {
    case 'RGBA':
    case 'RGBX':
      return { r: 0, g: 1, b: 2, stride: 4 };
    case 'BGRA':
    case 'BGRX':
      return { r: 2, g: 1, b: 0, stride: 4 };
    case 'ARGB':
    case 'XRGB':
      return { r: 1, g: 2, b: 3, stride: 4 };
    case 'ABGR':
    case 'XBGR':
      return { r: 3, g: 2, b: 1, stride: 4 };
    case 'RGB':
      return { r: 0, g: 1, b: 2, stride: 3 };
    case 'BGR':
      return { r: 2, g: 1, b: 0, stride: 3 };
    default:
      throw new AnalysisError('model-error', `Unsupported pixel format ${format}`);
  }
}

async function pixels(image: Image, size: number) {
  const resized = await image.resizeAsync(size, size);
  let raw: RawPixelData;
  try {
    raw = await resized.toRawPixelDataAsync();
  } finally {
    // The resized copy is only needed for its pixels; its native memory is freed now rather than whenever GC runs.
    resized.dispose();
  }
  const channels = channelsOf(raw.pixelFormat);
  // A copy, so nothing here points into memory the image owned.
  const data = new Uint8Array(raw.buffer.slice(0));
  if (data.length < size * size * channels.stride) {
    throw new AnalysisError('model-error', `Pixel buffer too small (${data.length} for ${size}x${size})`);
  }
  return { data, channels };
}

/** RGB values to the 3 floats per pixel a model wants, scaled by `scale` and shifted by `shift`. */
function modelInput(data: Uint8Array, channels: Channels, size: number, scale: number, shift: number) {
  const out = new Float32Array(size * size * 3);
  for (let i = 0; i < size * size; i += 1) {
    out[i * 3] = data[i * channels.stride + channels.r] * scale + shift;
    out[i * 3 + 1] = data[i * channels.stride + channels.g] * scale + shift;
    out[i * 3 + 2] = data[i * channels.stride + channels.b] * scale + shift;
  }
  return out;
}

type Found = { face: FaceBox; otherFaces: number };

async function findFace(base: Image, models: Awaited<ReturnType<typeof loadFaceModels>>): Promise<Found | null> {
  const { data, channels } = await pixels(base, DETECTOR_SIZE);
  const input = modelInput(data, channels, DETECTOR_SIZE, 1 / 127.5, -1);
  const outputs = await models.detector.run([input.buffer as ArrayBuffer]);
  // The two outputs are the box numbers (16 per anchor) and the scores (1 per anchor); tell them apart by size.
  const arrays = outputs.map(buffer => new Float32Array(buffer));
  const regressors = arrays.find(a => a.length === 896 * 16);
  const scores = arrays.find(a => a.length === 896);
  if (!regressors || !scores) {
    throw new AnalysisError('model-error', `Unexpected detector outputs: ${arrays.map(a => a.length).join(', ')}`);
  }
  const face = bestFace(regressors, scores);
  return face ? { face, otherFaces: countOtherFaces(allFaces(regressors, scores), face) } : null;
}

/** What a quick look at a live camera image finds: enough to guide the continuous scan, nowhere near a full analysis. */
export type QuickLook = {
  /** The most confident face, keypoints as fractions of the image (0..1), or null. */
  face: FaceBox | null;
  /** Other faces in view (someone behind the person). */
  otherFaces: number;
  /** Average brightness of the image, 0 (black) to 255 (white). */
  brightness: number;
};

/**
 * The face, its keypoints and the light in one camera image, for the live guide of the continuous scan. Only the
 * 128-pixel face detector runs (a few milliseconds), not the landmark model or the skin readings. The image must be
 * upright (the camera's Photo.toImageAsync() turns it so). The caller disposes of `image`.
 */
export async function quickLook(image: Image): Promise<QuickLook> {
  const models = await loadFaceModels();
  const { data, channels } = await pixels(image, DETECTOR_SIZE);
  let sum = 0;
  for (let i = 0; i < DETECTOR_SIZE * DETECTOR_SIZE; i += 1) {
    const at = i * channels.stride;
    sum += 0.299 * data[at + channels.r] + 0.587 * data[at + channels.g] + 0.114 * data[at + channels.b];
  }
  const found = await findFace(image, models);
  return { face: found?.face ?? null, otherFaces: found?.otherFaces ?? 0, brightness: sum / (DETECTOR_SIZE * DETECTOR_SIZE) };
}

/** Luma (0..255) of each pixel. */
function greyOf(data: Uint8Array, channels: Channels, size: number) {
  const out = new Float32Array(size * size);
  for (let i = 0; i < size * size; i += 1) {
    const at = i * channels.stride;
    out[i] = 0.299 * data[at + channels.r] + 0.587 * data[at + channels.g] + 0.114 * data[at + channels.b];
  }
  return out;
}

/**
 * Looks at one photo and returns what can be read from it on the phone: redness, shine, dark circles and blemishes.
 * Nothing leaves the device. A server version of this function can return the same `FaceAnalysis` with `source: 'server'`.
 */
export async function analyzeFace(photoUri: string): Promise<FaceAnalysis> {
  // A camera photo is 12 to 48 megapixels (up to ~190 MB once decoded), and each resize, turn and crop is another native
  // image. JavaScript's garbage collector does not see that memory, so every image made here is freed as soon as the
  // analysis ends; without this, a few scans in a row could get the app closed for using too much memory.
  const made: Image[] = [];
  const keep = <T extends Image>(image: T): T => {
    made.push(image);
    return image;
  };
  try {
    return await analyse(photoUri, keep);
  } finally {
    new Set(made).forEach(image => {
      try {
        image.dispose();
      } catch {
        // Already freed.
      }
    });
  }
}

async function analyse(photoUri: string, keep: <T extends Image>(image: T) => T): Promise<FaceAnalysis> {
  const models = await loadFaceModels();
  const path = photoUri.startsWith('file://') ? photoUri.slice(7) : photoUri;
  const original = keep(await Images.loadFromFileAsync(path));

  const longSide = Math.max(original.width, original.height);
  const work = longSide > WORK_SIZE ? keep(await original.resizeAsync(Math.round((original.width * WORK_SIZE) / longSide), Math.round((original.height * WORK_SIZE) / longSide))) : original;

  // Phones often save a photo sideways (or mirrored) and only tag how to turn it, and the detector still finds a
  // sideways face, just less surely (about 0.75 against 0.95 upright). Taking the first turn with any face analysed a
  // sideways face and gave "We could not see your face" (QA, Redmi Note 9 Pro). So the turn the detector is surest
  // about wins; a photo that is clearly upright at the first try is not turned at all.
  let upright: Image | null = null;
  let found: Found | null = null;
  let rotation = 0;
  for (const turn of TURNS) {
    const candidate = turn === 0 ? work : keep(await work.rotateAsync(turn, false));
    const here = await findFace(candidate, models);
    if (here && (!found || here.face.score > found.face.score)) {
      found = here;
      upright = candidate;
      rotation = turn;
    }
    if (found && found.face.score >= SURE_UPRIGHT) {
      break;
    }
  }
  if (!found || !upright) {
    throw new AnalysisError('no-face', 'No face found in the photo');
  }

  const { face } = found;
  // A square around the face, kept inside the photo.
  const W = upright.width;
  const H = upright.height;
  const side = Math.min(Math.max(face.w * W, face.h * H) * FACE_MARGIN, W, H);
  const x0 = Math.round(Math.min(Math.max(face.cx * W - side / 2, 0), W - side));
  const y0 = Math.round(Math.min(Math.max(face.cy * H - side / 2, 0), H - side));
  const sideInt = Math.floor(side);
  const crop = keep(await upright.cropAsync(x0, y0, x0 + sideInt, y0 + sideInt));

  const small = await pixels(crop, LANDMARK_SIZE);
  const landmarkOutputs = await models.landmarks.run([modelInput(small.data, small.channels, LANDMARK_SIZE, 1 / 255, 0).buffer as ArrayBuffer]);
  const points = landmarkOutputs.map(buffer => new Float32Array(buffer));
  const mesh = points.find(a => a.length === 478 * 3);
  const flag = points.find(a => a.length === 1);
  if (!mesh) {
    throw new AnalysisError('model-error', `Unexpected landmark outputs: ${points.map(a => a.length).join(', ')}`);
  }
  if (flag && flag[0] < 0) {
    throw new AnalysisError('no-face', 'The face landmarks were not confident');
  }
  const scale = MEASURE_SIZE / LANDMARK_SIZE;
  const landmarks: Pt[] = [];
  for (let i = 0; i < 478; i += 1) {
    landmarks.push({ x: mesh[i * 3] * scale, y: mesh[i * 3 + 1] * scale });
  }

  const measured = await pixels(crop, MEASURE_SIZE);
  const lab = toLab(measured.data, measured.channels, MEASURE_SIZE * MEASURE_SIZE, measured.channels.stride);
  const { metrics, issues } = measureSkin({
    lab,
    width: MEASURE_SIZE,
    height: MEASURE_SIZE,
    landmarks,
    // Face width in the photo as it was taken, not as cut down.
    originalFaceWidth: (face.w * W * original.width) / W,
  });

  // The same square, cut from a bigger copy of the photo turned the same way, for the blur check.
  const detailBase = longSide > DETAIL_SIZE ? keep(await original.resizeAsync(Math.round((original.width * DETAIL_SIZE) / longSide), Math.round((original.height * DETAIL_SIZE) / longSide))) : original;
  const detail = rotation === 0 ? detailBase : keep(await detailBase.rotateAsync(rotation, false));
  const k = detail.width / W;
  const detailSide = Math.min(Math.floor(sideInt * k), detail.width, detail.height);
  const dx = Math.min(Math.max(Math.round(x0 * k), 0), detail.width - detailSide);
  const dy = Math.min(Math.max(Math.round(y0 * k), 0), detail.height - detailSide);
  const detailCrop = keep(await detail.cropAsync(dx, dy, dx + detailSide, dy + detailSide));
  const sharpSize = Math.max(64, Math.min(SHARPNESS_SIZE, detailSide));
  const sharp = await pixels(detailCrop, sharpSize);
  const quality: PhotoQuality = {
    detectorScore: face.score,
    otherFaces: found.otherFaces,
    faceWidthRatio: face.w,
    facePixels: Math.round(face.w * (rotation % 180 === 0 ? original.width : original.height)),
    sharpness: sharpnessOf(greyOf(sharp.data, sharp.channels, sharpSize), sharpSize),
    yaw: yawOf(landmarks),
    rollDegrees: rollOf(landmarks),
    cutOff: isCutOff(face),
    rotation,
  };
  // The photo checks and the light checks from the skin readings, most important first.
  const all: PhotoIssue[] = orderIssues([...qualityIssues(quality), ...issues]);
  return { source: 'device', at: new Date().toISOString(), metrics, issues: all, quality };
}
