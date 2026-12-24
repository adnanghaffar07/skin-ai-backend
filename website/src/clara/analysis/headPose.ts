/**
 * Head direction for the continuous face scan (like Face ID enrollment): where the nose points, from BlazeFace's six
 * keypoints, relative to the person's own straight-ahead pose measured at the start. Pure, so it can be tested without
 * a camera.
 *
 * Coordinates are as the person sees themselves in the preview (mirror view): x grows to the right of the screen, y
 * grows downwards. "Left" and "right" below are screen sides, which is how the guide ring is drawn.
 */

export type Point = { x: number; y: number };

/** Raw head direction: nose offset from the eyes' middle, in eye distances. Larger x: nose towards screen right. */
export type Pose = { yaw: number; pitch: number };

/** BlazeFace keypoints in order: right eye, left eye, nose tip, mouth, right ear, left ear. */
export function poseOf(keypoints: Point[]): Pose | null {
  const [eyeA, eyeB, nose] = keypoints;
  if (!eyeA || !eyeB || !nose) {
    return null;
  }
  const mid = { x: (eyeA.x + eyeB.x) / 2, y: (eyeA.y + eyeB.y) / 2 };
  const eyes = Math.hypot(eyeB.x - eyeA.x, eyeB.y - eyeA.y);
  if (eyes < 1e-4) {
    return null;
  }
  return { yaw: (nose.x - mid.x) / eyes, pitch: (nose.y - mid.y) / eyes };
}

/** The head's turn from its straight-ahead pose (dx > 0: towards screen right, dy > 0: downwards). */
export type Offset = { dx: number; dy: number };

export const offsetFrom = (pose: Pose, straight: Pose): Offset => ({ dx: pose.yaw - straight.yaw, dy: pose.pitch - straight.pitch });

/** Under this turn the head counts as looking straight at the camera. */
export const STRAIGHT_LIMIT = 0.07;
/** Over this turn the head is far enough round to fill the ring there (a slow, comfortable circle). */
export const TURN_MIN = 0.14;
/** Side photos are kept from this turn: far enough to see the cheek, short of hiding the far side of the face. */
const SIDE_MIN = 0.18;
const UPDOWN_MIN = 0.12;

/** Ticks around the guide ring, like Face ID's. */
export const RING_TICKS = 48;

/**
 * Which tick of the ring the head is pointing at (0 at the top, going clockwise), or null while it is too close to
 * straight ahead to point anywhere.
 */
export function tickFor({ dx, dy }: Offset): number | null {
  if (Math.hypot(dx, dy) < TURN_MIN) {
    return null;
  }
  // atan2 with y up: 0 at the top, clockwise.
  const angle = Math.atan2(dx, -dy);
  const turn = (angle + 2 * Math.PI) % (2 * Math.PI);
  return Math.round((turn / (2 * Math.PI)) * RING_TICKS) % RING_TICKS;
}

/**
 * The ticks a reading lights up: the one pointed at and its neighbours, so a smooth circle at a few readings a second
 * leaves no gaps.
 */
export function ticksAround(tick: number, spread = 2): number[] {
  const out: number[] = [];
  for (let k = -spread; k <= spread; k += 1) {
    out.push((tick + k + RING_TICKS) % RING_TICKS);
  }
  return out;
}

/** The angles the AI service understands for a scan frame. */
export type FrameAngle = 'front' | 'left' | 'right' | 'up' | 'down';

/** Which kind of photo this pose makes, if any. In between (a diagonal, a half turn) makes none. */
export function angleFor({ dx, dy }: Offset): FrameAngle | null {
  if (Math.hypot(dx, dy) < STRAIGHT_LIMIT) {
    return 'front';
  }
  if (Math.abs(dx) >= SIDE_MIN && Math.abs(dy) < Math.abs(dx) * 0.6) {
    return dx < 0 ? 'left' : 'right';
  }
  if (Math.abs(dy) >= UPDOWN_MIN && Math.abs(dx) < Math.abs(dy) * 0.6) {
    return dy < 0 ? 'up' : 'down';
  }
  return null;
}

/** The scan is done once the ring is mostly full and the front and both side photos are in. */
export const DONE_SHARE = 0.85;
export const NEEDED_ANGLES: FrameAngle[] = ['front', 'left', 'right'];

export function isComplete(lit: number, angles: Set<FrameAngle>): boolean {
  return lit / RING_TICKS >= DONE_SHARE && NEEDED_ANGLES.every(angle => angles.has(angle));
}

/** The middle of a few readings: one odd reading cannot move the person's straight-ahead pose. */
export function medianPose(poses: Pose[]): Pose {
  const mid = (values: number[]) => {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)] ?? 0;
  };
  return { yaw: mid(poses.map(pose => pose.yaw)), pitch: mid(poses.map(pose => pose.pitch)) };
}
