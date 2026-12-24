import type { Recommendation, ScanResult } from '../api/endpoints';
import { scanTag } from './scanTag';

/**
 * The AI's findings for one scan, or null when there are none to show:
 * - the plan's, when the plan was built for this scan (or, for the newest scan, when the phone does not know which scan
 *   the plan was for: a plan built on another phone);
 * - else the reading the phone kept for this scan's photo.
 * Right after a new scan the plan is still the one for the scan before, for a few seconds until the new plan is built:
 * its findings must not be shown as the new scan's (QA: the new photo briefly showed the old photo's findings).
 */
export function aiForScan(
  scanId: string | undefined,
  newestId: string | undefined,
  plan: Pick<Recommendation, 'id' | 'scan_results'> | null,
  kept: Record<string, ScanResult[]>,
  planTags: Record<string, string>,
): ScanResult[] | null {
  if (!scanId) {
    return null;
  }
  const tag = scanTag(scanId);
  const planFor = plan ? planTags[plan.id] : undefined;
  if (plan && planFor === tag) {
    return plan.scan_results ?? null;
  }
  if (kept[tag]?.length) {
    return kept[tag];
  }
  return plan && planFor === undefined && scanId === newestId ? plan.scan_results ?? null : null;
}
