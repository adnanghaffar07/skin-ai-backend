import { andMask, dist, ellipseMask, lerp, minusMask, orMask, Pt, polygonMask, scalePolygon } from './geometry';
import { LabImage } from './color';
import { MetricLevel, MetricReading, PhotoIssue } from './types';

// MediaPipe face-mesh landmark indices (the 478-point model), each list in order around its outline.
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const EYE_RIGHT = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7];
const EYE_LEFT = [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249];
const BROW_RIGHT = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46];
const BROW_LEFT = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];
const LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];

/**
 * Cut-offs between none / mild / moderate / high for each reading. Every reading is relative to the person's own skin,
 * so skin tone and the colour of the light count as little as possible. Tuned on 5 test photos (acne, redness, dark
 * circles, oily, clear) on 24 Nov 2026: a starting point, not clinically validated. A larger reviewed photo set across
 * skin tones is needed before these can be trusted.
 *   redness:     how much redder (Lab a*) the cheeks are than the forehead
 *   shine:       share of the forehead and nose that is glare (much brighter than its own middle, with washed-out colour)
 *   darkCircles: how much darker under the eyes than the cheek below, as a share of the skin's own lightness
 *   blemishes:   number of small red spots
 */
export const THRESHOLDS = {
  redness: [3, 5, 8],
  shine: [0.02, 0.06, 0.14],
  darkCircles: [0.11, 0.16, 0.22],
  blemishes: [3, 6, 12],
};

/** Skin hue (Lab, degrees) outside which the light is coloured (club, LED or sunset light) and colours cannot be read. */
const SKIN_HUE = [32, 80];

const levelOf = (value: number, [mild, moderate, high]: number[]): MetricLevel => {
  if (value >= high) {
    return 'high';
  }
  if (value >= moderate) {
    return 'moderate';
  }
  return value >= mild ? 'mild' : 'none';
};

const clamp = (value: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, value));
const scoreOf = (value: number, high: number) => Math.round(clamp(value / high) * 100);

function mean(values: Float32Array, mask: Uint8Array) {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < mask.length; i += 1) {
    if (mask[i]) {
      sum += values[i];
      n += 1;
    }
  }
  return n ? sum / n : NaN;
}

function median(values: Float32Array, mask: Uint8Array) {
  const picked: number[] = [];
  for (let i = 0; i < mask.length; i += 1) {
    if (mask[i]) {
      picked.push(values[i]);
    }
  }
  if (!picked.length) {
    return NaN;
  }
  picked.sort((a, b) => a - b);
  return picked[Math.floor(picked.length / 2)];
}

/** The value below which `share` of the masked pixels fall (0.75 gives the upper quarter's start). */
function percentile(values: Float32Array, mask: Uint8Array, share: number) {
  const picked: number[] = [];
  for (let i = 0; i < mask.length; i += 1) {
    if (mask[i]) {
      picked.push(values[i]);
    }
  }
  if (!picked.length) {
    return NaN;
  }
  picked.sort((a, b) => a - b);
  return picked[Math.min(picked.length - 1, Math.floor(picked.length * share))];
}

/**
 * Glasses and sunglasses. Around an uncovered eye there is always something bright: the white of the eye, or eyelid
 * skin when the eyes are closed or narrowed. A sunglass lens covers all of it with dark glass. So the brighter quarter
 * of each eye area is compared with the person's own skin; far darker on both sides means eyewear. Relative to the
 * skin, so it works the same on every skin tone. A lens also covers the skin under the eye, which then read as strong
 * dark circles; such a photo is retaken instead.
 */
export const EYEWEAR_LIMIT = 0.6;

export function eyeBrightness(L: Float32Array, eyeArea: Uint8Array, skinL: number): number {
  return percentile(L, eyeArea, 0.75) / Math.max(skinL, 1);
}

export const looksLikeEyewear = (right: number, left: number) => right < EYEWEAR_LIMIT && left < EYEWEAR_LIMIT;

type Input = {
  lab: LabImage;
  width: number;
  height: number;
  /** The 478 landmarks, in the same pixel space as `lab`. */
  landmarks: Pt[];
  /** Width in pixels of the face in the photo as it was taken (before it was cut down), to judge whether the face is too small. */
  originalFaceWidth: number;
};

export type Blob = { x: number; y: number; area: number; peak: number };
export type SkinMeasure = { metrics: MetricReading[]; issues: PhotoIssue[]; raw: Record<string, number>; blobs: Blob[] };

/** All the readings from one face. Everything is measured on the skin only: eyes, brows, lips and nostrils are cut out first. */
export function measureSkin({ lab, width, height, landmarks }: Input): SkinMeasure {
  const at = (indices: number[]) => indices.map(i => landmarks[i]);
  const faceW = dist(landmarks[234], landmarks[454]);
  const faceH = dist(landmarks[10], landmarks[152]);
  const ellipse = (c: Pt, rx: number, ry: number) => ellipseMask(c, rx, ry, width, height);

  // The skin: inside the face outline, without eyes, brows, lips and the nostril area.
  let skin = polygonMask(at(OVAL), width, height);
  [EYE_RIGHT, EYE_LEFT].forEach(ring => {
    skin = minusMask(skin, polygonMask(scalePolygon(at(ring), 1.5), width, height));
  });
  [BROW_RIGHT, BROW_LEFT].forEach(ring => {
    skin = minusMask(skin, polygonMask(scalePolygon(at(ring), 1.5), width, height));
  });
  skin = minusMask(skin, polygonMask(scalePolygon(at(LIPS), 1.35), width, height));
  skin = minusMask(skin, ellipse(landmarks[2], faceW * 0.08, faceW * 0.06));

  // Patches used by individual readings.
  const cheeks = andMask(skin, orMask(ellipse(landmarks[50], faceW * 0.12, faceW * 0.1), ellipse(landmarks[280], faceW * 0.12, faceW * 0.1)));
  const forehead = andMask(skin, ellipse(lerp(landmarks[10], landmarks[9], 0.55), faceW * 0.22, faceH * 0.08));
  const nose = andMask(skin, ellipse(lerp(landmarks[6], landmarks[4], 0.55), faceW * 0.07, faceH * 0.11));
  const shift = faceH * 0.05;
  const underEyes = orMask(
    ellipse({ x: landmarks[145].x, y: landmarks[145].y + shift }, faceW * 0.1, faceH * 0.03),
    ellipse({ x: landmarks[374].x, y: landmarks[374].y + shift }, faceW * 0.1, faceH * 0.03),
  );
  const lowerCheeks = andMask(skin, orMask(ellipse(landmarks[205], faceW * 0.1, faceW * 0.08), ellipse(landmarks[425], faceW * 0.1, faceW * 0.08)));

  // Spots are only looked for on cheeks, forehead, chin and jaw: the nose (creases, nostril edges) and the eye area
  // (lids, tear ducts, shadows) are full of marks that are not blemishes.
  let blemishZone = skin;
  [EYE_RIGHT, EYE_LEFT].forEach(ring => {
    blemishZone = minusMask(blemishZone, polygonMask(scalePolygon(at(ring), 2.4), width, height));
  });
  blemishZone = minusMask(blemishZone, ellipse(lerp(landmarks[6], landmarks[2], 0.6), faceW * 0.17, faceH * 0.15));
  blemishZone = minusMask(blemishZone, polygonMask(scalePolygon(at(LIPS), 1.7), width, height));

  // Photo quality.
  const issues: PhotoIssue[] = [];
  const skinL = mean(lab.L, skin);
  if (skinL < 32) {
    issues.push('too-dark');
  } else if (skinL > 88) {
    issues.push('too-bright');
  }
  // One side of the face much darker than the other: a lamp or window to one side hides the skin on the far side.
  const leftL = mean(lab.L, andMask(skin, ellipse(landmarks[50], faceW * 0.12, faceW * 0.1)));
  const rightL = mean(lab.L, andMask(skin, ellipse(landmarks[280], faceW * 0.12, faceW * 0.1)));
  if (Math.abs(leftL - rightL) > UNEVEN_LIGHT) {
    issues.push('uneven-light');
  }
  // Glasses or sunglasses over the eyes (see looksLikeEyewear).
  const eyeArea = (ring: number[]) => polygonMask(scalePolygon(at(ring), 1.6), width, height);
  const rightEye = eyeBrightness(lab.L, eyeArea(EYE_RIGHT), skinL);
  const leftEye = eyeBrightness(lab.L, eyeArea(EYE_LEFT), skinL);
  if (looksLikeEyewear(rightEye, leftEye)) {
    issues.push('eyewear');
  }
  // Blur, face size and head turn are judged by the photo checks in quality.ts, on the sharper full-size photo. Skin is
  // smooth by nature, so a blur test on the skin alone turned down good photos.
  // A slightly turned face still passes those checks, but spots are only counted on a face that looks straight on.
  const turned = Math.abs(landmarks[4].x - (landmarks[234].x + landmarks[454].x) / 2) / faceW > 0.1;

  // Redness: how much redder the cheeks are than the forehead. Measured against the person's own forehead, so neither
  // skin tone nor a warm or pink light makes the cheeks count as red.
  const cheekA = mean(lab.a, cheeks);
  const foreheadA = mean(lab.a, forehead);
  const rednessValue = Number.isNaN(cheekA) || Number.isNaN(foreheadA) ? NaN : Math.max(0, cheekA - foreheadA);

  // Coloured light: skin of every tone has a hue of about 45-70 degrees; far outside that, the light is tinted and the
  // colour readings would be wrong, so the photo is retaken instead.
  const hue = (Math.atan2(median(lab.b, skin), median(lab.a, skin)) * 180) / Math.PI;
  if (!Number.isNaN(hue) && (hue < SKIN_HUE[0] || hue > SKIN_HUE[1])) {
    issues.push('tinted-light');
  }

  // Shine: how much of the forehead and nose is glare: much brighter than the middle of that same area, and with less
  // colour than it (light reflected off oil is washed out). Relative to the area itself, so it works on every skin tone.
  const tzone = orMask(forehead, nose);
  const tzL: number[] = [];
  const tzC: number[] = [];
  for (let i = 0; i < tzone.length; i += 1) {
    if (tzone[i]) {
      tzL.push(lab.L[i]);
      tzC.push(Math.hypot(lab.a[i], lab.b[i]));
    }
  }
  const middle = (values: number[]) => [...values].sort((x, y) => x - y)[Math.floor(values.length / 2)];
  let shineValue = NaN;
  if (tzL.length > 40) {
    const tzMid = middle(tzL);
    const tzChroma = middle(tzC);
    let glare = 0;
    for (let k = 0; k < tzL.length; k += 1) {
      if (tzL[k] > tzMid + 12 && tzC[k] < tzChroma * 0.9) {
        glare += 1;
      }
    }
    shineValue = glare / tzL.length;
  }

  // Dark circles: how much darker the skin under the eyes is than the cheek below it, as a share of the skin's own
  // lightness, so the same shadow counts the same on light and dark skin.
  const darkValue = (mean(lab.L, lowerCheeks) - mean(lab.L, underEyes)) / Math.max(skinL, 20);

  // Blemishes: small, reddish spots that stand out from the skin around them.
  const blobs = turned ? [] : findBlemishes(lab, blemishZone, width, height);
  const spots = blobs.length;

  const metrics: MetricReading[] = [
    reading('redness', rednessValue, THRESHOLDS.redness, THRESHOLDS.redness[2], v => (v >= THRESHOLDS.redness[0] ? `${capital(levelOf(v, THRESHOLDS.redness))}, on cheeks` : 'Not noticeable')),
    reading('shine', shineValue, THRESHOLDS.shine, THRESHOLDS.shine[2], v => (v >= THRESHOLDS.shine[0] ? `${capital(levelOf(v, THRESHOLDS.shine))}, T-zone` : 'Matte')),
    reading('darkCircles', darkValue, THRESHOLDS.darkCircles, THRESHOLDS.darkCircles[2], v => (v >= THRESHOLDS.darkCircles[0] ? `${capital(levelOf(v, THRESHOLDS.darkCircles))}, under eyes` : 'Not noticeable')),
    turned
      ? { id: 'blemishes', level: 'unavailable', note: 'Face the camera straight to read this' }
      : {
      id: 'blemishes',
      level: levelOf(spots, THRESHOLDS.blemishes),
      score: scoreOf(spots, THRESHOLDS.blemishes[2]),
      count: spots,
      note: spots < THRESHOLDS.blemishes[0] ? 'Mostly clear' : `${spots} spots noticed`,
    },
  ];
  return { blobs, metrics, issues, raw: { rightEye, leftEye, cheekA, foreheadA, rednessValue, shineValue, darkValue, spots, skinL, hue, sharp: laplacianVariance(lab.L, skin, width, height) } };
}

/** Difference in lightness (0..100) between the two cheeks above which the light is too one-sided. */
const UNEVEN_LIGHT = 25;

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

function reading(id: MetricReading['id'], value: number, cuts: number[], high: number, note: (v: number) => string): MetricReading {
  if (Number.isNaN(value)) {
    return { id, level: 'unavailable', note: 'Could not be read' };
  }
  return { id, level: levelOf(value, cuts), score: scoreOf(value, high), note: note(value) };
}

/** Sharpness: the spread of the Laplacian over the skin. A blurry photo has almost no fine detail, so the number is small. */
function laplacianVariance(L: Float32Array, mask: Uint8Array, width: number, height: number) {
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      if (mask[i]) {
        const lap = 4 * L[i] - L[i - 1] - L[i + 1] - L[i - width] - L[i + width];
        sum += lap;
        sumSq += lap * lap;
        n += 1;
      }
    }
  }
  if (n < 100) {
    return 0;
  }
  const m = sum / n;
  return sumSq / n - m * m;
}

/** Counts small red blobs: pixels clearly redder than their surroundings, grouped, then filtered by size and shape. */
function findBlemishes(lab: LabImage, skin: Uint8Array, width: number, height: number): Blob[] {
  const n = width * height;
  const radius = Math.max(6, Math.round(width * 0.03));

  // Local average redness around every pixel, over skin only (an integral image makes this cheap).
  const sumA = new Float64Array((width + 1) * (height + 1));
  const sumL = new Float64Array((width + 1) * (height + 1));
  const sumM = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y += 1) {
    let rowA = 0;
    let rowL = 0;
    let rowM = 0;
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      rowA += skin[i] ? lab.a[i] : 0;
      rowL += skin[i] ? lab.L[i] : 0;
      rowM += skin[i];
      const j = (y + 1) * (width + 1) + x + 1;
      sumA[j] = sumA[j - (width + 1)] + rowA;
      sumL[j] = sumL[j - (width + 1)] + rowL;
      sumM[j] = sumM[j - (width + 1)] + rowM;
    }
  }
  const box = (grid: Float64Array, x: number, y: number) => {
    const x0 = Math.max(0, x - radius);
    const y0 = Math.max(0, y - radius);
    const x1 = Math.min(width, x + radius + 1);
    const y1 = Math.min(height, y + radius + 1);
    const w1 = width + 1;
    return grid[y1 * w1 + x1] - grid[y0 * w1 + x1] - grid[y1 * w1 + x0] + grid[y0 * w1 + x0];
  };

  const diff = new Float32Array(n);
  const spread: number[] = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      if (skin[i]) {
        const count = box(sumM, x, y);
        if (count > 20) {
          diff[i] = lab.a[i] - box(sumA, x, y) / count;
          spread.push(Math.abs(diff[i]));
        }
      }
    }
  }
  if (spread.length < 500) {
    return [];
  }
  spread.sort((a, b) => a - b);
  const sigma = spread[Math.floor(spread.length / 2)] * 1.4826;
  const threshold = Math.max(4, sigma * 3.5);

  const seen = new Uint8Array(n);
  const maxArea = Math.round(width * width * 0.0045);
  const minArea = Math.max(6, Math.round(width * width * 0.00012));
  const blobs: Blob[] = [];
  const stack: number[] = [];
  for (let start = 0; start < n; start += 1) {
    if (seen[start] || !skin[start] || diff[start] < threshold) {
      continue;
    }
    let area = 0;
    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;
    let peak = 0;
    let blobL = 0;
    let sx = 0;
    let sy = 0;
    stack.length = 0;
    stack.push(start);
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop() as number;
      const x = i % width;
      const y = (i - x) / width;
      area += 1;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      peak = Math.max(peak, diff[i]);
      blobL += lab.L[i];
      sx += x;
      sy += y;
      [i - 1, i + 1, i - width, i + width].forEach(j => {
        if (j >= 0 && j < n && !seen[j] && skin[j] && diff[j] >= threshold && Math.abs((j % width) - x) <= 1) {
          seen[j] = 1;
          stack.push(j);
        }
      });
    }
    const w = maxX - minX + 1;
    const h = maxY - minY + 1;
    const aspect = Math.max(w, h) / Math.min(w, h);
    const fill = area / (w * h);
    // A pimple is the same lightness as the skin around it or darker; a spot that is brighter is glare or a sweat drop.
    const cx = Math.round(sx / area);
    const cy = Math.round(sy / area);
    const around = box(sumM, cx, cy);
    const brighter = around > 0 && blobL / area > box(sumL, cx, cy) / around + 3;
    if (!brighter && area >= minArea && area <= maxArea && aspect <= 2.6 && fill >= 0.4 && peak >= Math.max(threshold * 1.4, 7)) {
      blobs.push({ x: sx / area, y: sy / area, area, peak });
    }
  }
  return blobs;
}
