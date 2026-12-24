import type { FaceAnalysis, MetricId, MetricReading, PhotoIssue, ScanFrameReading } from './types';

/**
 * One result from a continuous scan's photos (front, sides, up, down). For each reading the middle value across the
 * photos wins, so one bad photo (a shadow, a blink) cannot change the result; the AI service combines its frames the
 * same way. The front photo decides whether the scan is usable and is the photo kept with the scan.
 */

/** Problems a side, up or down photo has by design: the head is turned on purpose. */
const EXPECTED_WHEN_TURNED: PhotoIssue[] = ['face-turned', 'face-tilted', 'face-cut-off'];

/** A frame's own problems, without the ones its angle causes on purpose. */
export function frameIssues(frame: ScanFrameReading): PhotoIssue[] {
  return frame.angle === 'front' ? frame.issues : frame.issues.filter(issue => !EXPECTED_WHEN_TURNED.includes(issue));
}

/** Whether a frame may vote on a reading: glasses hide the skin under the eyes, so they never vote on dark circles. */
function votes(frame: ScanFrameReading, id: MetricId): boolean {
  const issues = frameIssues(frame);
  if (issues.some(issue => issue === 'too-dark' || issue === 'too-bright' || issue === 'tinted-light' || issue === 'blurry')) {
    return false;
  }
  return !(id === 'darkCircles' && issues.includes('eyewear'));
}

/** The middle reading by score, keeping that reading's own wording ("Mild, on cheeks"). */
function middle(readings: MetricReading[]): MetricReading | null {
  const scored = readings.filter(reading => reading.level !== 'unavailable' && typeof reading.score === 'number');
  if (!scored.length) {
    return null;
  }
  const sorted = [...scored].sort((a, b) => (a.score ?? 0) - (b.score ?? 0));
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

export function combineFrames(front: FaceAnalysis, frames: ScanFrameReading[]): FaceAnalysis {
  const metrics = front.metrics.map(reading => {
    const voters = frames.filter(frame => votes(frame, reading.id));
    const candidates = voters.map(frame => frame.metrics.find(item => item.id === reading.id)).filter((item): item is MetricReading => !!item);
    return middle(candidates) ?? reading;
  });
  return { ...front, metrics, frames };
}
