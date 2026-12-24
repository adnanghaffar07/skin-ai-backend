'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { analyzeFace } from '@/clara/analysis/analyzeFace';
import { combineFrames } from '@/clara/analysis/combineFrames';
import { QUALITY_LIMITS } from '@/clara/analysis/quality';
import { AnalysisError, FaceAnalysis, PhotoIssue, ScanFrameReading } from '@/clara/analysis/types';
import { track } from '@/clara/analytics/track';
import { rebuildPlan } from '@/clara/api/account';
import { toServerScan } from '@/clara/api/scanFindings';
import { keepScanPhoto } from '@/clara/api/scanPhotos';
import { getSession } from '@/clara/api/session';
import { images } from '@/clara/assets/images';
import { showAlert } from '@/clara/components/common/AppAlert';
import { useAnalysisProgress } from '@/clara/hooks/useAnalysisProgress';
import { usePreferences } from '@/clara/store/PreferencesContext';
import { useScans } from '@/clara/store/ScansContext';
import { useLeaveScanFlow } from '@/web/hooks';
import { routes } from '@/web/routes';
import { getScanPhotos, pickPhoto, ScanPhotos, setScanPhotos, useScanAgeGuard } from '@/web/scanSession';
import { FlowAside } from '@/web/ui/FlowAside';
import { BackButton, Img } from '@/web/ui/kit';

const ANALYSIS_STEPS = ['Image quality confirmed', 'Tone and texture read', 'Checking for visible dryness', 'Preparing your insights'];
const FINISH_DELAY_MS = 1200;
// Bar position after 0…4 finished steps (the app's values).
const PROGRESS_BY_STEP = [0.12, 0.4, 245 / 353, 0.9, 1];
const START_AFTER_MS = 400;

/** A continuous scan's photos, read one after another and combined into one result (the app's analyseFrames). */
async function analyseFrames(frames: NonNullable<ScanPhotos['frames']>): Promise<FaceAnalysis> {
  const readings: { angle: ScanFrameReading['angle']; analysis: FaceAnalysis }[] = [];
  for (const frame of frames) {
    try {
      readings.push({ angle: frame.angle, analysis: await analyzeFace(frame.photoUri) });
    } catch (error) {
      console.warn(`[analysis] ${frame.angle} photo could not be read`, error);
    }
  }
  const front = readings.find(reading => reading.angle === 'front');
  if (!front) throw new AnalysisError('no-face', 'The front photo of the scan has no clear face');
  return combineFrames(
    front.analysis,
    readings.map(reading => ({ angle: reading.angle, metrics: reading.analysis.metrics, issues: reading.analysis.issues })),
  );
}

type Outcome = 'running' | 'done' | 'no-face' | 'failed' | 'poor-photo';

/** The app's words for each photo problem: the title says the problem, the line says what to change. */
const UNUSABLE: Record<PhotoIssue, string> = {
  eyewear: 'It looks like you are wearing glasses or sunglasses. Please take them off and retake the photo, so the skin around your eyes can be read.',
  'multiple-faces': 'There is more than one face in the photo. Make sure only you are in the frame.',
  'face-cut-off': 'Part of your face is outside the frame. Move a little further from the camera.',
  'face-small': 'Your face is too far from the camera. Move a little closer.',
  'face-turned': 'Your head is turned. Look straight at the camera.',
  'face-tilted': 'Your head is tilted. Keep it straight and level.',
  blurry: 'The photo is blurry. Hold still and let the camera focus.',
  'face-unclear': 'We could not see your face clearly. Remove glasses or anything covering your face.',
  'too-dark': 'The photo is too dark. Face a window or a bright light.',
  'too-bright': 'The photo is too bright. Move out of direct light.',
  'uneven-light': 'One side of your face is in shadow. Face the light evenly.',
  'tinted-light': 'The light is colored, so your skin tone cannot be read. Use daylight or a plain white light.',
};

const UNUSABLE_TITLE: Record<PhotoIssue, string> = {
  eyewear: 'Please take off your glasses',
  'multiple-faces': 'More than one face in the photo',
  'face-cut-off': 'Your face is not fully in the frame',
  'face-small': 'Move a little closer',
  'face-turned': 'Look straight at the camera',
  'face-tilted': 'Keep your head straight',
  blurry: 'The photo is blurry',
  'face-unclear': 'Your face is partly covered',
  'too-dark': 'The photo is too dark',
  'too-bright': 'The photo is too bright',
  'uneven-light': 'The light is uneven',
  'tinted-light': 'The light is colored',
};

/** A chosen photo: camera directions do not fit, so the words say to choose another photo. */
const LIBRARY_UNUSABLE: Partial<Record<PhotoIssue, [string, string]>> = {
  'face-small': ['The face is too small in this photo', 'Choose a photo where your face fills more of the picture, such as a close-up selfie.'],
  'face-cut-off': ['Your face is not fully in this photo', 'Choose a photo that shows your whole face, from forehead to chin.'],
  'multiple-faces': ['More than one face in this photo', 'Choose a photo with only you in it.'],
  'face-turned': ['Your head is turned in this photo', 'Choose a photo where you look straight at the camera.'],
  'face-tilted': ['Your head is tilted in this photo', 'Choose a photo where your head is straight and level.'],
  blurry: ['This photo is blurry', 'Choose a sharper photo of your face.'],
};

/** The app's AnalysingScreen: the photo is read in the browser while the steps play. */
export default function AnalysingPage() {
  const ageRestricted = useScanAgeGuard();
  const router = useRouter();
  const [photos] = useState(getScanPhotos);
  const { add } = useScans();
  const { goals, sensitivities } = usePreferences();
  const preferences = useRef({ goals, sensitivities });
  preferences.current = { goals, sensitivities };
  const leaveScanFlow = useLeaveScanFlow();
  const [outcome, setOutcome] = useState<Outcome>('running');
  const [problem, setProblem] = useState('');
  const [problemTitle, setProblemTitle] = useState('');
  const done = useAnalysisProgress(ANALYSIS_STEPS.length);
  const fromLibrary = !!photos?.fromLibrary;
  // The last step stays in progress until the reading has really finished: a slow reading never looks complete early.
  const shown = outcome === 'running' ? Math.min(done, ANALYSIS_STEPS.length - 1) : done;

  const pickAnother = useCallback(async () => {
    const uri = await pickPhoto().catch(() => null);
    if (uri) setScanPhotos({ photoUri: uri, fromLibrary: true });
    // Closing the picker goes back to the review of the photo before, as in the app.
    router.replace(routes.photoReview);
  }, [router]);

  useEffect(() => {
    if (!photos) router.replace(routes.faceScan);
  }, [photos, router]);

  useEffect(() => {
    if (!photos || ageRestricted) return undefined;
    const { photoUri, frames } = photos;
    let cancelled = false;
    const timer = setTimeout(() => {
      (frames?.length ? analyseFrames(frames) : analyzeFace(photoUri))
        .then(result => {
          if (cancelled) return;
          // One problem at a time, glasses first; a chosen photo is only "too far" when the face has too few pixels.
          const issues = fromLibrary ? result.issues.filter(issue => issue !== 'face-small' || (result.quality?.facePixels ?? 0) < QUALITY_LIMITS.minFacePixels) : result.issues;
          if (issues.length) {
            const first = issues.includes('eyewear') ? 'eyewear' : issues[0];
            const library = fromLibrary ? LIBRARY_UNUSABLE[first] : undefined;
            setProblem(library?.[1] ?? UNUSABLE[first]);
            setProblemTitle(library?.[0] ?? UNUSABLE_TITLE[first]);
            setOutcome('poor-photo');
            track('scan_completed', { result: 'poor_photo', issue: first });
            return;
          }
          const scanId = add(issues === result.issues ? result : { ...result, issues }, photoUri);
          keepScanPhoto(photoUri, result.quality, scanId);
          if (getSession()) {
            rebuildPlan(preferences.current.goals, preferences.current.sensitivities, {
              ...toServerScan(result, scanId),
              photo: { uri: photoUri, rotation: result.quality?.rotation ?? 0 },
            });
          }
          setOutcome('done');
          track('scan_completed', { result: 'ok' });
        })
        .catch(error => {
          console.warn('[analysis] failed', error);
          if (cancelled) return;
          const noFace = error instanceof AnalysisError && error.reason === 'no-face';
          setOutcome(noFace ? 'no-face' : 'failed');
          track('scan_completed', { result: noFace ? 'no_face' : 'failed' });
        });
    }, START_AFTER_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [photos, fromLibrary, add, ageRestricted]);

  useEffect(() => {
    if (done < ANALYSIS_STEPS.length || outcome === 'running') return undefined;
    if (outcome !== 'done') {
      const title = outcome === 'no-face' ? 'We could not see your face' : outcome === 'poor-photo' ? problemTitle || 'This photo is not clear enough' : 'We could not read this photo';
      const hint = fromLibrary
        ? 'Choose a clear, well-lit photo of your face, looking straight at the camera.'
        : 'Sit about an arm’s length from the camera, keep your whole face inside the frame and look straight at the camera, in good light.';
      showAlert(title, outcome === 'poor-photo' ? problem : hint, [
        { text: fromLibrary ? 'Try another photo' : 'Scan your face', onPress: fromLibrary ? pickAnother : () => router.replace(routes.faceScan) },
        { text: 'Continue without scan', onPress: () => leaveScanFlow() },
      ]);
      return undefined;
    }
    const timer = setTimeout(() => leaveScanFlow(), FINISH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [done, outcome, problem, problemTitle, fromLibrary, router, leaveScanFlow, pickAnother]);

  return (
    <div className="c-flow c-flow--split c-scanflow">
      <div className="c-flow__col c-flow__col--center c-scanflow__col c-analysing">
        <div className="c-scanflow__back">
          <BackButton fallback={routes.faceScan} />
        </div>
        <p className="c-scanflow__eyebrow">Analysing</p>
        <h1 className="c-scanflow__title">
          Reading
          <br />
          your skin.
        </h1>
        <Img className="c-analysing__orb c-flow__inline-visual" source={images.analysingOrb} alt="" />
        <ol className="c-analysing__steps">
          {ANALYSIS_STEPS.map((label, index) => {
            const status = index < shown ? 'done' : index === shown ? 'active' : 'pending';
            return (
              <li key={label} className={`is-${status}`}>
                <span className="c-analysing__icon" aria-hidden="true">
                  {status === 'done' ? (
                    <svg width="24" height="24" viewBox="0 0 24 24">
                      <circle cx="12" cy="12" r="12" fill="var(--c-accent)" />
                      <path d="M7 12.5l3.2 3.2L17 9" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                    </svg>
                  ) : null}
                </span>
                {label}
                <span className="c-sr">{status === 'done' ? ' (done)' : status === 'active' ? ' (in progress)' : ''}</span>
              </li>
            );
          })}
        </ol>
        <div className="c-analysing__track" role="progressbar" aria-valuemin={0} aria-valuemax={ANALYSIS_STEPS.length} aria-valuenow={shown} aria-label="Reading your skin">
          <div style={{ transform: `scaleX(${PROGRESS_BY_STEP[shown]})` }} />
        </div>
        <p className="c-review__caption">This usually takes 30 seconds</p>
        <div className="c-analysing__note">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--c-accent)" strokeWidth="1.6" aria-hidden="true">
            <circle cx="12" cy="12" r="9.5" />
            <path d="M12 11v6M12 7.5v.5" strokeLinecap="round" />
          </svg>
          <p>Clara shares wellness observations, not a medical diagnosis.</p>
        </div>
      </div>
      {/* On a computer: the photo being read, with the app's orb over it. */}
      <FlowAside>
        <Img source={photos?.photoUri ? { uri: photos.photoUri } : images.scanReview} alt="" />
        <span className="c-aside__orb" aria-hidden="true">
          <Img className="c-analysing__orb" source={images.analysingOrb} alt="" />
        </span>
      </FlowAside>
    </div>
  );
}
