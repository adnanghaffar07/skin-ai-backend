/** BlazeFace (MediaPipe short-range) post-processing: anchors, box decoding and picking the best face. */

export const DETECTOR_SIZE = 128;

type Anchor = { x: number; y: number };

/** The 896 anchor centres the model was trained with: 2 per cell on a 16x16 grid, then 6 per cell on an 8x8 grid. */
function makeAnchors(): Anchor[] {
  const anchors: Anchor[] = [];
  const layers: { cells: number; perCell: number }[] = [
    { cells: DETECTOR_SIZE / 8, perCell: 2 },
    { cells: DETECTOR_SIZE / 16, perCell: 6 },
  ];
  layers.forEach(({ cells, perCell }) => {
    for (let row = 0; row < cells; row += 1) {
      for (let col = 0; col < cells; col += 1) {
        for (let k = 0; k < perCell; k += 1) {
          anchors.push({ x: (col + 0.5) / cells, y: (row + 0.5) / cells });
        }
      }
    }
  });
  return anchors;
}

const ANCHORS = makeAnchors();
const sigmoid = (value: number) => 1 / (1 + Math.exp(-Math.max(-80, Math.min(80, value))));

export type FaceBox = {
  /** Centre and size, as a fraction of the image the detector saw (0..1). */
  cx: number;
  cy: number;
  w: number;
  h: number;
  /** Right eye, left eye, nose tip, mouth, right ear, left ear, as fractions (0..1). */
  keypoints: { x: number; y: number }[];
  score: number;
};

function decode(regressors: Float32Array, index: number, score: number): FaceBox {
  const raw = regressors.subarray(index * 16, index * 16 + 16);
  const anchor = ANCHORS[index];
  const scale = DETECTOR_SIZE;
  const keypoints = [];
  for (let k = 0; k < 6; k += 1) {
    keypoints.push({ x: raw[4 + 2 * k] / scale + anchor.x, y: raw[5 + 2 * k] / scale + anchor.y });
  }
  return { cx: raw[0] / scale + anchor.x, cy: raw[1] / scale + anchor.y, w: raw[2] / scale, h: raw[3] / scale, keypoints, score };
}

/** The most confident face in the detector output, or null. `regressors` is 896x16 and `scores` is 896. */
export function bestFace(regressors: Float32Array, scores: Float32Array, minScore = 0.5): FaceBox | null {
  let best = -1;
  let bestScore = minScore;
  for (let i = 0; i < ANCHORS.length; i += 1) {
    const score = sigmoid(scores[i]);
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best < 0 ? null : decode(regressors, best, bestScore);
}

/** Every detection at or above `minScore`, used to notice a second face. The same face is usually found several times. */
export function allFaces(regressors: Float32Array, scores: Float32Array, minScore = 0.8): FaceBox[] {
  const faces: FaceBox[] = [];
  for (let i = 0; i < ANCHORS.length; i += 1) {
    const score = sigmoid(scores[i]);
    if (score >= minScore) {
      faces.push(decode(regressors, i, score));
    }
  }
  return faces;
}
