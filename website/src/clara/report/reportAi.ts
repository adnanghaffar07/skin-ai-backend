import { photoFindings } from '../analysis/present';
import { assessedList } from '../analysis/scanCards';
import { retakeSentences } from '../analysis/aiPhotoIssues';
import type { FaceAnalysis } from '../analysis/types';
import type { Recommendation, ScanResult } from '../api/endpoints';
import type { ReportAi } from './skinReportPdf';

const ANGLE_WORDS: Record<string, string> = { front: 'straight on', left: 'left', right: 'right', up: 'up', down: 'down' };

/**
 * The "What Clara's AI found" part of the PDF report, from the latest scan and the account's plan:
 * - the AI service's one-line summary (AI-built plans only);
 * - what the scan assessed: the AI service's own list when there is one, otherwise the phone's readings;
 * - what was noticed about each finding, with what can help (or that nothing stands out);
 * - how the scan was read (on the phone, from how many angles).
 */
export function reportAi(
  analysis: FaceAnalysis,
  plan: Recommendation | null,
  results: ScanResult[] | null = plan?.scan_results ?? null,
  photoIssues: string[] = [],
): ReportAi {
  // This scan's AI findings: the caller passes none while the plan still belongs to the scan before.
  const serverResults = results ?? [];
  // The same list and the same rule as the tiles: the AI's sure readings, the phone's for the areas it did not read.
  const assessed = assessedList(analysis.metrics, serverResults);

  // The same notes as the AI detail page: the AI's findings, then the phone's in areas the AI did not read.
  const noteList = photoFindings(analysis.metrics, serverResults).map(finding => ({ title: finding.title, text: finding.description }));
  // As on the tiles: what the AI found, then what the phone found in areas the AI did not read.
  const notes = noteList;
  const shownNotes = notes.length
    ? notes
    : [{ title: 'Nothing stands out', text: 'Your scan showed no visible concerns to work on. Keep up your routine and daily SPF.' }];

  const angles = analysis.frames?.map(frame => ANGLE_WORDS[frame.angle] ?? frame.angle) ?? [];
  const method = angles.length > 1
    ? `Read on your phone from one continuous scan, with photos from ${angles.length} angles (${angles.join(', ')}), then combined.`
    : 'Read on your phone from your scan photo.';
  // When the AI also read the photo, every issue it found is listed (see assessed), not only the phone's readings.
  const aiRead = serverResults.length > 0;

  return {
    // The plan's summary only with the plan's own findings: not while the plan belongs to the scan before.
    summary: plan?.basis === 'ai_assisted' && plan.summary && (results ?? null) === (plan.scan_results ?? null) ? plan.summary : undefined,
    assessed,
    notes: shownNotes,
    // No claim that photos stay on the phone: with "Help improve Clara" on, clear scan photos are kept privately (QA).
    method: aiRead ? `${method} Clara’s AI also read the photo for other common skin features.` : method,
    aiRead,
    photoWarning: retakeSentences(photoIssues),
  };
}
