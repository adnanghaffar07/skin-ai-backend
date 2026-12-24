import type { FaceBox } from './blazeface';
import type { Pt } from './geometry';
import type { PhotoIssue } from './types';

/**
 * The checks a photo must pass before Clara reads it or keeps it. A photo that fails any of them gives no results: the
 * person is asked to retake it. The numbers are measured once and saved with the photo, so photos kept for training
 * can be sorted by quality later.
 */
export type PhotoQuality = {
  /** How sure the face detector is that this is a face (0..1). */
  detectorScore: number;
  /** Other faces found in the photo. */
  otherFaces: number;
  /** Face width as a share of the photo width (0..1). */
  faceWidthRatio: number;
  /** Face width in pixels in the photo as it was taken. */
  facePixels: number;
  /** Sharpness of the middle of the face: the spread of the Laplacian on a 512 pixel crop. Higher is sharper. */
  sharpness: number;
  /** Head turned left or right: how far the nose tip sits from the middle of the face, as a share of face width. */
  yaw: number;
  /** Head tilted to the shoulder, in degrees. */
  rollDegrees: number;
  /** Whether part of the face is outside the photo. */
  cutOff: boolean;
  /** Degrees the saved photo was turned to make the face upright (0, 90, 180 or 270). */
  rotation: number;
};

export const QUALITY_LIMITS = {
  /** Below this the detector is unsure: a face partly hidden, very dark or out of focus. */
  minDetectorScore: 0.7,
  /**
   * The face must fill at least a fifth of the photo width, and be at least 250 pixels wide. A front camera held at
   * arm's length gives about 25 to 35%, so the old limit of 25% turned down people who did what the hint said.
   */
  minFaceWidthRatio: 0.18,
  minFacePixels: 250,
  /** More than this and the face is too close: the forehead or chin is usually cut off. */
  maxFaceWidthRatio: 0.85,
  /**
   * Measured on the middle of the face at its full size (never enlarged): blurry photos score under 5, sharp ones
   * well above 20.
   */
  minSharpness: 8,
  /** Nose tip off the middle by more than this share of the face width. People rarely hold a selfie dead straight. */
  maxYaw: 0.16,
  maxRollDegrees: 15,
} as const;

/** Faces other than `best` that the detector is fairly sure of. Boxes overlapping `best` are the same face seen again. */
export function countOtherFaces(boxes: FaceBox[], best: FaceBox): number {
  const others: FaceBox[] = [];
  boxes.forEach(box => {
    const apartFromBest = Math.abs(box.cx - best.cx) > best.w * 0.75 || Math.abs(box.cy - best.cy) > best.h * 0.75;
    const apartFromOthers = others.every(o => Math.abs(box.cx - o.cx) > o.w * 0.75 || Math.abs(box.cy - o.cy) > o.h * 0.75);
    if (apartFromBest && apartFromOthers) {
      others.push(box);
    }
  });
  return others.length;
}

/** True when the face, with room for the forehead and chin, does not fit inside the photo. Box values are fractions (0..1). */
export function isCutOff(face: Pick<FaceBox, 'cx' | 'cy' | 'w' | 'h'>): boolean {
  const left = face.cx - face.w * 0.6;
  const right = face.cx + face.w * 0.6;
  const top = face.cy - face.h * 0.7;
  const bottom = face.cy + face.h * 0.6;
  return left < 0 || right > 1 || top < 0 || bottom > 1;
}

/** Head tilt in degrees from the outer corners of the eyes (landmarks 33 and 263). */
export function rollOf(landmarks: Pt[]): number {
  const a = landmarks[33];
  const b = landmarks[263];
  return Math.abs((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI);
}

/** Head turn: how far the nose tip (4) sits from the middle of the cheeks (234, 454), as a share of the face width. */
export function yawOf(landmarks: Pt[]): number {
  const width = Math.hypot(landmarks[454].x - landmarks[234].x, landmarks[454].y - landmarks[234].y);
  if (!width) {
    return 1;
  }
  return Math.abs(landmarks[4].x - (landmarks[234].x + landmarks[454].x) / 2) / width;
}

/**
 * Sharpness of a grey image (one value per pixel, 0..255): the spread of the Laplacian over the middle of the face,
 * where the skin, eyes and nose are. The edges of the crop (hair, background) are left out.
 */
export function sharpnessOf(grey: Uint8Array | Float32Array, size: number): number {
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = Math.floor(size * 0.3); y < Math.floor(size * 0.8); y += 1) {
    for (let x = Math.floor(size * 0.25); x < Math.floor(size * 0.75); x += 1) {
      const i = y * size + x;
      const lap = 4 * grey[i] - grey[i - 1] - grey[i + 1] - grey[i - size] - grey[i + size];
      sum += lap;
      sumSq += lap * lap;
      n += 1;
    }
  }
  if (!n) {
    return 0;
  }
  const mean = sum / n;
  return sumSq / n - mean * mean;
}

/**
 * The order to tell the person about problems: framing first, then light (a dark photo also looks blurry, so the light
 * is the thing to fix), then head position, then focus.
 */
export const ISSUE_ORDER: PhotoIssue[] = [
  'multiple-faces',
  'eyewear',
  'face-cut-off',
  'face-small',
  'too-dark',
  'too-bright',
  'uneven-light',
  'tinted-light',
  'face-turned',
  'face-tilted',
  'blurry',
  'face-unclear',
];

/** Puts problems in ISSUE_ORDER, without repeats. */
export function orderIssues(issues: PhotoIssue[]): PhotoIssue[] {
  return ISSUE_ORDER.filter(issue => issues.includes(issue));
}

/** What is wrong with the photo, in the order the person should fix it. Empty when the photo is good to use. */
export function qualityIssues(q: PhotoQuality): PhotoIssue[] {
  const issues: PhotoIssue[] = [];
  if (q.otherFaces > 0) {
    issues.push('multiple-faces');
  }
  if (q.cutOff || q.faceWidthRatio > QUALITY_LIMITS.maxFaceWidthRatio) {
    issues.push('face-cut-off');
  } else if (q.faceWidthRatio < QUALITY_LIMITS.minFaceWidthRatio || q.facePixels < QUALITY_LIMITS.minFacePixels) {
    issues.push('face-small');
  }
  if (q.yaw > QUALITY_LIMITS.maxYaw) {
    issues.push('face-turned');
  }
  if (q.rollDegrees > QUALITY_LIMITS.maxRollDegrees) {
    issues.push('face-tilted');
  }
  if (q.sharpness < QUALITY_LIMITS.minSharpness) {
    issues.push('blurry');
  }
  if (q.detectorScore < QUALITY_LIMITS.minDetectorScore && !issues.length) {
    issues.push('face-unclear');
  }
  return issues;
}
