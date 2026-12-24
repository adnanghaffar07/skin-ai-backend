import { useMemo } from 'react';
import { aiForScan, usePhotoReadings, usePlanScans } from './useFindings';
import { answerNotesFor, NOTHING_STANDS_OUT, photoFindings, scanFromStored } from '../analysis/present';
import { Recommendation } from '../data/recommendations';
import type { ScanResult } from '../api/endpoints';
import { Scan } from '../data/scanResult';
import { useSkinProfile } from '../profile/useSkinProfile';
import { useAnswers } from '../store/AnswersContext';
import { useScans } from '../store/ScansContext';
import { usePlan } from '../store/PlanContext';

/** The scan to show from this phone (the one asked for by id, or else the newest), or null when the person has no scan yet. */
export function useScan(id?: string): { scan: Scan | null; noticed: Recommendation[]; results: ScanResult[] | null } {
  const { scans } = useScans();
  const { answers } = useAnswers();
  const skinType = answers.skinType?.[0];
  const profile = useSkinProfile();
  const { plan } = usePlan();
  const kept = usePhotoReadings();
  const planTags = usePlanScans();
  return useMemo(() => {
    const stored = scans.find(item => item.id === id) ?? scans[0];
    if (!stored) {
      return { scan: null, noticed: [], results: null };
    }
    // What the AI read from this scan's photo, as on the tiles (an older scan's from the kept readings), else the phone's.
    // Same rule as the tiles and the PDF (photoFindings); answers the AI already read are not repeated.
    const results = aiForScan(stored.id, scans[0]?.id, plan, kept, planTags);
    const lines = [...photoFindings(stored.analysis.metrics, results), ...answerNotesFor(profile, results)];
    return { scan: scanFromStored(stored, skinType), noticed: lines.length ? lines : [NOTHING_STANDS_OUT], results };
  }, [id, scans, skinType, profile, plan, kept, planTags]);
}
