import AsyncStorage from '@react-native-async-storage/async-storage';
import { frameIssues } from '../analysis/combineFrames';
import type { FaceAnalysis } from '../analysis/types';
import type { ScanResult } from './endpoints';
import { scanTag } from '../analysis/scanTag';
import { STORAGE_KEYS } from '../store/storage';
import type { StoredScan } from '../store/ScansContext';

/**
 * What the phone read from a face scan, in the shape the server passes to the AI service (contract section 6, option 1):
 * findings only, never the photo. Readings that could not be made are left out.
 */
type Finding = { feature: string; level: string; score: number | null };

export type ServerScan = {
  source: 'on_device';
  captured_at: string;
  /** For a continuous scan, the middle reading across its photos. */
  findings: Finding[];
  photo_issues: string[];
  /** A continuous scan's photos, each with its own readings, for the AI service to combine (scan.frames). */
  frames?: { angle: string; findings: Finding[]; photo_issues: string[] }[];
  /** The scan photo uploaded for the AI to read (POST /scans/analysis-upload-url); deleted once the plan is built. */
  photo_key?: string;
  /** What the AI read from this same scan's photo before; sent when the plan is built again without the photo. */
  photo_reading?: PhotoReading;
};

/** The AI's earlier reading of a scan photo: its findings and whether it advised seeing a professional. */
export type PhotoReading = { scan_results: ScanResult[]; refer_to_professional: boolean; reason: string | null };

const findingsOf = (metrics: FaceAnalysis['metrics']): Finding[] =>
  metrics.filter(metric => metric.level !== 'unavailable').map(metric => ({ feature: metric.id, level: metric.level, score: metric.score ?? null }));

/** A scan plus a short tag for it, used in the plan's idempotency key so a new scan builds a new plan. */
/** `photo` is the scan's photo on the phone, sent for the AI to read once, right after the scan (see uploadForAnalysis). */
export type TaggedScan = { scan: ServerScan; tag: string; photo?: { uri: string; rotation: number } };

export { scanTag };

export function toServerScan(analysis: FaceAnalysis, id: string): TaggedScan {
  return {
    scan: {
      source: 'on_device',
      captured_at: analysis.at,
      findings: findingsOf(analysis.metrics),
      photo_issues: analysis.issues,
      // Side and up/down photos are turned on purpose, so "face turned" is not sent as a problem for them.
      ...(analysis.frames?.length
        ? { frames: analysis.frames.slice(0, 8).map(frame => ({ angle: frame.angle, findings: findingsOf(frame.metrics), photo_issues: frameIssues(frame) })) }
        : {}),
    },
    tag: scanTag(id),
  };
}

/** The newest scan analysed on this phone, or null when there is none. */
export async function latestStoredScan(): Promise<TaggedScan | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.scans);
    const scans = raw ? (JSON.parse(raw) as StoredScan[]) : [];
    const newest = scans.find(item => item.analysis?.source === 'device' && item.analysis.metrics?.length);
    return newest ? toServerScan(newest.analysis, newest.id) : null;
  } catch {
    return null;
  }
}
