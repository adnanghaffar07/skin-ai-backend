import { useMemo } from 'react';
import { images } from '../assets/images';
import { skinTypeLabel } from '../analysis/present';
import { home } from '../data/home';
import { useAnswers } from '../store/AnswersContext';
import { useFindings, useScanPhotoIssues } from '../hooks/useFindings';
import { photoNoteWith } from '../analysis/aiPhotoIssues';
import { blockedAreas, phoneIdOf, trustedResults } from '../analysis/scanCards';
import { photoNote } from '../analysis/present';
import { skinFocus } from './plans';
import { useSkinProfile } from './useSkinProfile';
import { scanPhotoUri } from '../analysis/scanPhotoFiles';

const sameDay = (iso: string) =>
  new Date(iso).toDateString() === new Date().toDateString();

const NICE: Record<string, string> = {
  redness: 'Calm',
  blemishes: 'Clarity',
  darkCircles: 'Rested',
  shine: 'Matte',
};
/** Where a bar sits for each level, when the AI's level for that area differs from the phone's own (fuller is better). */
const BAR_FOR_LEVEL: Record<string, number> = {
  none: 90,
  mild: 70,
  moderate: 50,
  high: 25,
};
/** The emptiest a bar gets. */
const MIN_BAR = 10;

/** What Home shows. The snapshot comes from a real scan and stays empty (null) until there is one; the focus also uses the questionnaire. */
export function useHomeView() {
  const { latest, readings, ai } = useFindings();
  const photoIssues = useScanPhotoIssues(latest?.id);
  const { answers } = useAnswers();
  const profile = useSkinProfile();

  return useMemo(() => {
    const personal = skinFocus(profile, readings);
    const focus = personal
      ? { eyebrow: home.focus.eyebrow, ...personal }
      : home.focus;

    if (!latest) {
      return { dateLine: 'No skin check yet', snapshot: null, focus };
    }

    const when = new Date(latest.analysis.at);
    const dateLabel = `${when.getDate()} ${when.toLocaleDateString('en-US', {
      month: 'long',
    })}`;
    const blocked = blockedAreas(ai);
    const aiRead = new Set(
      trustedResults(ai).map(result => phoneIdOf(result.code)),
    );
    // Bars show how clear, calm, rested or matte the skin looks, so a fuller bar is better, like in the design.
    const metrics = ['redness', 'blemishes', 'darkCircles', 'shine']
      .map(id => latest.analysis.metrics.find(metric => metric.id === id))
      // An area the AI could not see shows no bar: the phone's guess would contradict "Not seen" on the Scan tab.
      .filter(
        metric =>
          metric && metric.score !== undefined && !blocked.has(metric.id),
      )
      // Areas the AI read come first, so every phone shows the same two bars for the same scan: a scan synced to another
      // phone lacks this phone's own guesses, and Android showed "Rested" where the iPhone showed "Clarity" (QA).
      .sort((a, b) => Number(aiRead.has(b!.id)) - Number(aiRead.has(a!.id)))
      .slice(0, 2)
      .map(metric => {
        // The bar agrees with the tiles: where the AI read this area, the bar follows the AI's level. Never empty: an empty
        // bar ("Calm 0%") read as broken, not as "a lot of redness".
        const shared = readings.find(
          reading => reading.id === metric!.id,
        )?.level;
        const percent =
          shared && BAR_FOR_LEVEL[shared] !== undefined
            ? BAR_FOR_LEVEL[shared]
            : Math.max(MIN_BAR, 100 - (metric!.score as number));
        return { id: metric!.id, label: NICE[metric!.id], percent };
      });
    const photoUri = scanPhotoUri(latest.photoUri);
    return {
      dateLine: `Your latest skin check ${dateLabel}${
        sameDay(latest.analysis.at) ? ' - Today' : ''
      }`,
      snapshot: {
        photo: photoUri ? { uri: photoUri } : images.scanNoPhoto,
        title: skinTypeLabel(answers.skinType?.[0]),
        subtitle: `${photoNoteWith(
          photoNote(latest.analysis.issues),
          photoIssues,
          ai,
        )} - ${dateLabel}`,
        metrics,
      },
      focus,
    };
  }, [latest, readings, ai, profile, answers.skinType, photoIssues]);
}
