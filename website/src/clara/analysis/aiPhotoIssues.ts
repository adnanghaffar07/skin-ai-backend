import type { Recommendation } from '../api/endpoints';
import { scanTag } from './scanTag';
import { blockedAreas } from './scanCards';
import type { ScanResult } from '../api/endpoints';

/**
 * The AI service's own photo problems (analysis.photo_issues, AI layer 10 Dec 2026). With any of these the photo must
 * not be called clear: the AI could not read every area ("not checked"), so the person is asked for a new photo.
 * The phone's own photo check cannot see makeup or a filter; the AI can.
 */
const RETAKE: Record<string, { note: string; sentence: string }> = {
  heavy_filter_or_makeup: { note: 'Makeup or filter', sentence: 'Makeup or a filter hides part of your skin, so some areas were not seen clearly.' },
  blurry: { note: 'Blurry photo', sentence: 'The photo is blurry, so fine details were not seen clearly.' },
  low_light: { note: 'Dark photo', sentence: 'The light is low, so fine details were not seen clearly.' },
  face_too_far: { note: 'Face far away', sentence: 'Your face is far from the camera, so fine details were not seen clearly.' },
  eyes_covered: { note: 'Eyes covered', sentence: 'Something covers your eyes, so the skin under them was not seen.' },
  face_partly_hidden: { note: 'Face partly hidden', sentence: 'Part of your face is hidden, so some areas were not seen.' },
  no_face: { note: 'No face found', sentence: 'No face could be seen in this photo, so nothing was read.' },
};

export const RETAKE_ADVICE = 'For a full reading, take a new photo of your whole face, without sunglasses, makeup, filters or shadows.';

/** The problems that call for a new photo, in the AI's order. */
export const retakeIssues = (issues: string[] | null | undefined) => (issues ?? []).filter(issue => issue in RETAKE);

/** Said when the AI could not see some areas for a reason it gave no photo problem for. */
export const SOME_NOT_SEEN = 'Some areas not seen';

/**
 * The photo's short note ("Makeup or filter") in place of "Clear photo"; the phone's own note when the AI raised none.
 * A photo is never called clear while the AI could not see some areas (they show "Not seen" on the tiles).
 */
export function photoNoteWith(
  phoneNote: string,
  issues: string[] | null | undefined,
  results?: ScanResult[] | null,
): string {
  const first = retakeIssues(issues)[0];
  if (first) {
    return RETAKE[first].note;
  }
  return phoneNote === 'Clear photo' && blockedAreas(results).size > 0 ? SOME_NOT_SEEN : phoneNote;
}

/** One sentence per problem, in Clara's words (the AI's own sentences show with the plan's notes). */
export const retakeSentences = (issues: string[] | null | undefined) => retakeIssues(issues).map(issue => RETAKE[issue].sentence);

/**
 * The AI's photo problems for one scan, picked like its findings (see aiForScan): the plan's, when the plan was built
 * from this scan's photo; else the ones the phone kept for this scan. Never the plan's for another scan.
 */
export function photoIssuesForScan(
  scanId: string | undefined,
  newestId: string | undefined,
  plan: Pick<Recommendation, 'id' | 'photo_issues'> | null,
  kept: Record<string, string[]>,
  planTags: Record<string, string>,
): string[] {
  if (!scanId) {
    return [];
  }
  const tag = scanTag(scanId);
  const planFor = plan ? planTags[plan.id] : undefined;
  if (plan && planFor === tag && plan.photo_issues?.length) {
    return plan.photo_issues;
  }
  if (kept[tag]?.length) {
    return kept[tag];
  }
  return plan && planFor === undefined && scanId === newestId ? plan.photo_issues ?? [] : [];
}
