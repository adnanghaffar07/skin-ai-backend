/**
 * What a face analysis returns. The Scan and Progress screens read this shape only, so a server can fill it in later:
 * the on-device analysis (`source: 'device'`) is replaced by one `analyzeFace()` call that returns the same thing with `source: 'server'`.
 */
export type MetricId = 'redness' | 'shine' | 'darkCircles' | 'blemishes';

export type MetricLevel = 'none' | 'mild' | 'moderate' | 'high' | 'unavailable';

export type MetricReading = {
  id: MetricId;
  level: MetricLevel;
  /** 0 (nothing seen) to 100 (a lot), for charts; absent when the level is `unavailable`. */
  score?: number;
  /** Short, plain wording for the result card ("Mild, on cheeks"). */
  note: string;
  /** Spots found, for `blemishes`. */
  count?: number;
};

import type { PhotoQuality } from './quality';

/** Things about the photo that make the readings unreliable. */
export type PhotoIssue =
  | 'too-dark'
  | 'too-bright'
  | 'uneven-light'
  /** Coloured light (club, LED, sunset): skin colours cannot be read. */
  | 'tinted-light'
  | 'blurry'
  | 'face-small'
  | 'face-cut-off'
  | 'face-turned'
  | 'face-tilted'
  | 'multiple-faces'
  | 'face-unclear'
  /** Glasses or sunglasses over the eyes: they hide the skin around the eyes and read as dark circles. */
  | 'eyewear';

/** One photo of a continuous scan (front, a side, up or down) and what was read from it. */
export type ScanFrameReading = {
  angle: 'front' | 'left' | 'right' | 'up' | 'down';
  metrics: MetricReading[];
  issues: PhotoIssue[];
};

export type FaceAnalysis = {
  source: 'device' | 'server';
  /** ISO time of the analysis. */
  at: string;
  /** For a continuous scan, the middle reading across its photos (see combineFrames). */
  metrics: MetricReading[];
  issues: PhotoIssue[];
  /** The photo checks' numbers (on-device analyses from this version on); the front photo's for a continuous scan. */
  quality?: PhotoQuality;
  /** A continuous scan's photos, each with its own readings, sent to the AI service as scan.frames. */
  frames?: ScanFrameReading[];
};

export type AnalysisFailure = 'no-face' | 'model-error';

export class AnalysisError extends Error {
  reason: AnalysisFailure;

  constructor(reason: AnalysisFailure, message: string) {
    super(message);
    this.reason = reason;
  }
}

export const METRIC_TITLES: Record<MetricId, string> = {
  redness: 'Redness',
  shine: 'Shine',
  darkCircles: 'Dark circles',
  // "Breakouts", as the AI, Compare and the Diary call it: one name for one thing (QA).
  blemishes: 'Breakouts',
};
