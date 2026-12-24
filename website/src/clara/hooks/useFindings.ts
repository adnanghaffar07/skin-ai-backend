import { useEffect, useMemo, useState } from 'react';
import { photoReadings, planScans, scanPhotoIssues } from '../api/account';
import { photoIssuesForScan } from '../analysis/aiPhotoIssues';
import type { ScanResult } from '../api/endpoints';
import { aiForScan } from '../analysis/aiForScan';

export { aiForScan };
import { scanTag } from '../api/scanFindings';
import { foundByStrength } from '../analysis/scanCards';
import { withAiFindings, type Readings } from '../profile/recommend';
import { usePlan } from '../store/PlanContext';
import { useScans } from '../store/ScansContext';

/**
 * The newest scan's findings, the same on every screen: the AI's reading of the photo where it has one, the phone's
 * readings for the rest (see withAiFindings). The plan's AI results belong to the newest scan, so with no scan there are none.
 */
export function useFindings() {
  const { scans } = useScans();
  const latest = scans[0];
  const ai = useScanAi(latest?.id);
  return useMemo(() => {
    const phone: Readings = latest ? latest.analysis.metrics.map(metric => ({ id: metric.id, level: metric.level })) : [];
    return {
      latest,
      /** The AI's results for the newest scan, or null. */
      ai,
      /** One reading per skin area, the AI's level winning: for products, reasons, focus and concerns. */
      readings: withAiFindings(phone, ai),
      /** What the AI found (mild or stronger, not unsure), strongest first. Empty without an AI reading. */
      found: foundByStrength(ai),
    };
  }, [latest, ai]);
}

/** Whether the plan's doctor advice and findings may be shown with the newest scan (see aiForScan). */
export function usePlanIsForNewest(): boolean {
  const { scans } = useScans();
  const { plan } = usePlan();
  const planTags = usePlanScans();
  if (!plan || !scans[0]) {
    return !!plan;
  }
  const planFor = planTags[plan.id];
  return planFor === undefined || planFor === scanTag(scans[0].id);
}

/** The AI's findings for this scan (see aiForScan). */
export function useScanAi(scanId: string | undefined): ScanResult[] | null {
  const { scans } = useScans();
  const { plan } = usePlan();
  const kept = usePhotoReadings();
  const planTags = usePlanScans();
  return useMemo(() => aiForScan(scanId, scans[0]?.id, plan, kept, planTags), [scanId, scans, plan, kept, planTags]);
}

/** The AI's photo problems for this scan (see photoIssuesForScan): makeup, blur, low light, face too far. */
export function useScanPhotoIssues(scanId: string | undefined): string[] {
  const { scans } = useScans();
  const { plan } = usePlan();
  const planTags = usePlanScans();
  const [kept, setKept] = useState<Record<string, string[]>>(lastPhotoIssues);
  useEffect(() => {
    let live = true;
    scanPhotoIssues().then(store => {
      lastPhotoIssues = store;
      if (live) {
        setKept(store);
      }
    });
    return () => {
      live = false;
    };
  }, [plan]);
  return useMemo(() => photoIssuesForScan(scanId, scans[0]?.id, plan, kept, planTags), [scanId, scans, plan, kept, planTags]);
}

let lastPhotoIssues: Record<string, string[]> = {};
// The last copies read, so a screen opened right after a scan starts from them instead of from nothing.
let lastReadings: Record<string, ScanResult[]> = {};
let lastPlanScans: Record<string, string> = {};

/** Which scan each plan built on this phone was for, read again whenever the plan changes. */
export function usePlanScans(): Record<string, string> {
  const { plan } = usePlan();
  const [tags, setTags] = useState(lastPlanScans);
  useEffect(() => {
    let live = true;
    planScans().then(store => {
      lastPlanScans = store;
      if (live) {
        setTags(store);
      }
    });
    return () => {
      live = false;
    };
  }, [plan]);
  return tags;
}

/**
 * The AI's kept readings of earlier scans' photos, by scan tag (api/scanFindings scanTag). Loaded again whenever the
 * plan changes, since a new plan may have just kept a new reading.
 */
export function usePhotoReadings(): Record<string, ScanResult[]> {
  const { plan } = usePlan();
  const [readings, setReadings] = useState<Record<string, ScanResult[]>>(lastReadings);
  useEffect(() => {
    let live = true;
    photoReadings().then(store => {
      lastReadings = Object.fromEntries(Object.entries(store).map(([tag, reading]) => [tag, reading.scan_results ?? []]));
      if (live) {
        setReadings(lastReadings);
      }
    });
    return () => {
      live = false;
    };
  }, [plan]);
  return readings;
}
