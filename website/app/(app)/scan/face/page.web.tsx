'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { quickLook, QuickLook } from '@/clara/analysis/analyzeFace';
import { angleFor, FrameAngle, isComplete, medianPose, offsetFrom, Pose, poseOf, RING_TICKS, tickFor, ticksAround } from '@/clara/analysis/headPose';
import { loadFaceModels } from '@/clara/analysis/models';
import { isCutOff } from '@/clara/analysis/quality';
import { recordConsent } from '@/clara/api/pending';
import { devLog } from '@/clara/utils/devLog';
import { routes } from '@/web/routes';
import { pickPhoto, setScanPhotos, useScanAgeGuard } from '@/web/scanSession';
import { Images } from '@/shims/nitro-image';
import { BackButton, Button } from '@/web/ui/kit';

type Phase = 'starting' | 'align' | 'circle' | 'done';
type Kept = { uri: string; score: number };
/** 'blocked': the browser will not ask again (the person turned it off in site settings); 'denied': closed the prompt. */
type Camera = 'starting' | 'ready' | 'denied' | 'blocked' | 'none' | 'unsupported' | 'failed';

/** Same timings as the app's FaceScanScreen. */
const STRAIGHT_READINGS = 3;
const STEADY = 0.06;
const FINISH_OFFER_MS = 30000;
const LOOP_GAP_MS = 80;
const DONE_PAUSE_MS = 900;
/** As the app: after this long without a picture, the camera did not start. */
const CAMERA_START_LIMIT_MS = 8000;

/** The camera permission as the browser keeps it, where the browser can tell (not every browser can). */
async function cameraPermission(): Promise<PermissionState | null> {
  try {
    return (await navigator.permissions.query({ name: 'camera' as PermissionName })).state;
  } catch {
    return null;
  }
}

/** What the camera circle says while there is no picture: the app's LivePreview messages, for a browser. */
const CAMERA_MESSAGE: Partial<Record<Camera, { title: string; body: string; retry?: boolean }>> = {
  starting: { title: 'Waiting for camera access', body: 'Allow the camera when your browser asks, so Clara can scan your skin.' },
  denied: { title: 'Camera access is off', body: 'Clara needs the camera to scan your skin. Allow it when your browser asks.', retry: true },
  blocked: { title: 'Camera access is off', body: 'Turn on the camera for this site in your browser: select the camera icon in the address bar, then try again.', retry: true },
  none: { title: 'No camera found', body: 'Connect a camera and try again, or choose a photo instead.', retry: true },
  unsupported: { title: 'This browser cannot use the camera', body: 'Open Clara in a current version of Chrome, Edge, Safari or Firefox, or choose a photo instead.' },
  failed: { title: 'The camera could not start', body: 'Another app may be using it. Close that app and try again, or choose a photo instead.', retry: true },
};

const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

/** Where on the ring the person has not turned yet, in words: the middle of the longest unlit stretch. */
function missingDirection(lit: Set<number>): string | null {
  let best = { start: -1, length: 0 };
  for (let start = 0; start < RING_TICKS; start += 1) {
    const startsHere = !lit.has(start) && lit.has((start - 1 + RING_TICKS) % RING_TICKS);
    if (!startsHere) continue;
    let length = 0;
    while (length < RING_TICKS && !lit.has((start + length) % RING_TICKS)) length += 1;
    if (length > best.length) best = { start, length };
  }
  if (best.start < 0 || best.length < 4) return null;
  const middle = (best.start + best.length / 2) % RING_TICKS;
  const words = ['up', 'up and to the right', 'to the right', 'down and to the right', 'down', 'down and to the left', 'to the left', 'up and to the left'];
  return words[Math.round((middle / RING_TICKS) * 8) % 8];
}

/** Whole face inside the picture, by the same rule the analysis uses afterwards (isCutOff). */
function framingProblem(face: NonNullable<QuickLook['face']>): string | null {
  if (!isCutOff(face)) return null;
  if (face.cy + face.h * 0.6 > 1) return 'Fit your whole face in the circle, chin included';
  if (face.cy - face.h * 0.7 < 0) return 'Fit your whole face in the circle, forehead included';
  return 'Center your face in the circle';
}

/** What stops a reading. `straight`: the first, straight-on photo, which must show the whole face. */
function liveProblem(look: QuickLook, straight: boolean): string | null {
  const face = look.face;
  if (!face) return 'Move your face into the circle';
  if (look.otherFaces > 0) return 'Make sure only you are in view';
  if (look.brightness < 55) return 'Find more light: face a window or a lamp';
  if (look.brightness > 232) return 'Too bright: move out of direct light';
  if (face.w < 0.26) return 'Move a little closer';
  // On a computer the camera sits on the screen, not in the hand.
  if (face.w > 0.8) return 'Move a little further from the camera';
  if (Math.abs(face.cx - 0.5) > 0.22 || Math.abs(face.cy - 0.5) > 0.25) return 'Center your face in the circle';
  return straight ? framingProblem(face) : null;
}

/**
 * The app's continuous face scan in the browser: hold still, then slowly move the head in a circle while the ring
 * fills. Photos (front, left, right, up, down) are kept automatically and read together on the analysing screen.
 * Only the small face detector runs live, on this device.
 */
export default function FaceScanPage() {
  useScanAgeGuard();
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const [camera, setCamera] = useState<Camera>('starting');
  /** Bumped by "Try again" to ask for the camera once more. */
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<Phase>('starting');
  const [lit, setLit] = useState<boolean[]>(() => Array(RING_TICKS).fill(false));
  const [hint, setHint] = useState('Getting the camera ready');
  const [offerFinish, setOfferFinish] = useState(false);
  const finishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const run = useRef({ straight: [] as Pose[], base: null as Pose | null, kept: new Map<FrameAngle, Kept>(), lit: new Set<number>(), done: false });

  useEffect(() => {
    loadFaceModels().catch(error => console.warn('[analysis] could not load the face models', error));
  }, []);

  // The front camera, as the person sees themselves (the preview is mirrored in CSS; the photos are not). A browser only
  // offers the camera on a secure page (https, or localhost while developing).
  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setCamera('unsupported');
      return undefined;
    }
    setCamera('starting');
    const limit = setTimeout(() => !stopped && setCamera(current => (current === 'starting' ? 'failed' : current)), CAMERA_START_LIMIT_MS);
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false })
      .then(async media => {
        if (stopped) {
          media.getTracks().forEach(track => track.stop());
          return;
        }
        stream = media;
        recordConsent('camera_access', true, 'face_scan');
        // A camera unplugged or taken by another app ends the stream.
        media.getVideoTracks().forEach(track => track.addEventListener('ended', () => !stopped && setCamera('failed')));
        const el = video.current;
        if (!el) return;
        el.srcObject = media;
        await el.play().catch(() => undefined);
        clearTimeout(limit);
        if (!stopped) setCamera('ready');
      })
      .catch(async (error: DOMException) => {
        clearTimeout(limit);
        console.warn('[camera] could not start', error.name);
        if (stopped) return;
        if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
          setCamera((await cameraPermission()) === 'denied' ? 'blocked' : 'denied');
        } else {
          setCamera(error.name === 'NotFoundError' || error.name === 'OverconstrainedError' ? 'none' : 'failed');
        }
      });
    return () => {
      stopped = true;
      clearTimeout(limit);
      stream?.getTracks().forEach(track => track.stop());
      if (finishTimer.current) clearTimeout(finishTimer.current);
    };
  }, [attempt]);

  const finish = useCallback(() => {
    const state = run.current;
    const front = state.kept.get('front');
    if (state.done || !front) return;
    state.done = true;
    setPhase('done');
    setHint('All done. Reading your skin…');
    const frames = [...state.kept.entries()].map(([angle, kept]) => ({ angle, photoUri: kept.uri }));
    devLog(`[scan] finished with ${frames.length} photos: ${frames.map(frame => frame.angle).join(', ')}`);
    setScanPhotos({ photoUri: front.uri, frames });
    finishTimer.current = setTimeout(() => router.push(routes.analysing), DONE_PAUSE_MS);
  }, [router]);

  /** One camera reading: where the face is and how the head is turned; keeps the photo when it fills a needed angle. */
  const step = useCallback(async () => {
    const state = run.current;
    const el = video.current;
    if (!el || !el.videoWidth) {
      await wait(200);
      return;
    }
    const image = Images.fromDrawable(el, el.videoWidth, el.videoHeight);
    try {
      const look = await quickLook(image);
      const problem = liveProblem(look, !state.base);
      const face = look.face;
      const raw = face ? poseOf(face.keypoints) : null;
      if (problem || !face || !raw) {
        setHint(problem ?? 'Move your face into the circle');
        if (!state.base) state.straight = [];
        return;
      }
      // The ring is drawn as the person sees themselves (mirrored); the camera image is not, so its sides are swapped.
      const pose = { yaw: -raw.yaw, pitch: raw.pitch };
      const score = face.score * Math.min(1, face.w / 0.4);
      let angle: FrameAngle | null = null;

      if (!state.base) {
        state.straight.push(pose);
        const recent = state.straight.slice(-STRAIGHT_READINGS);
        const middle = medianPose(recent);
        const steady = recent.length === STRAIGHT_READINGS && recent.every(item => Math.hypot(item.yaw - middle.yaw, item.pitch - middle.pitch) < STEADY);
        if (!steady) {
          setPhase('align');
          setHint('Look straight at the camera and hold still');
          return;
        }
        state.base = middle;
        angle = 'front';
        setPhase('circle');
        setHint('Now slowly move your head in a circle');
      } else {
        const offset = offsetFrom(pose, state.base);
        const tick = tickFor(offset);
        if (tick !== null) {
          const before = state.lit.size;
          ticksAround(tick).forEach(item => state.lit.add(item));
          if (state.lit.size !== before) setLit(Array.from({ length: RING_TICKS }, (_, index) => state.lit.has(index)));
        }
        angle = angleFor(offset);
        if (angle === 'front' && framingProblem(face)) angle = null;
        const share = state.lit.size / RING_TICKS;
        const missing = share > 0.35 ? missingDirection(state.lit) : null;
        setHint(missing ? `Keep going: turn your head ${missing}` : 'Keep moving your head slowly in a circle');
      }

      // Keep the best photo for each angle (sharper and closer wins).
      const kept = angle ? state.kept.get(angle) : undefined;
      if (angle && (!kept || score > kept.score + 0.05)) {
        if (kept) URL.revokeObjectURL(kept.uri);
        state.kept.set(angle, { uri: await image.saveToTemporaryFileAsync('jpg', 92), score });
      }
      if (isComplete(state.lit.size, new Set(state.kept.keys()))) finish();
    } finally {
      image.dispose();
    }
  }, [finish]);

  // The scan loop: readings one after another while the camera runs.
  useEffect(() => {
    if (camera !== 'ready') return undefined;
    let stopped = false;
    (async () => {
      await loadFaceModels().catch(() => undefined);
      while (!stopped && !run.current.done) {
        try {
          await step();
        } catch (error) {
          devLog(`[scan] reading failed: ${String(error)}`);
          await wait(400);
        }
        await wait(LOOP_GAP_MS);
      }
    })();
    return () => {
      stopped = true;
    };
  }, [camera, step]);

  // After a while, someone who cannot complete the circle may finish with the photos they have.
  useEffect(() => {
    if (phase !== 'circle') return undefined;
    const timer = setTimeout(() => setOfferFinish(true), FINISH_OFFER_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  // A photo from the computer goes through the photo review and the same checks.
  const chooseFromGallery = async () => {
    const uri = await pickPhoto().catch(() => null);
    if (!uri) return;
    recordConsent('photo_library', true, 'face_scan');
    setScanPhotos({ photoUri: uri, fromLibrary: true });
    router.push(routes.photoReview);
  };

  const share = phase === 'done' ? 1 : lit.filter(Boolean).length / RING_TICKS;
  const title = phase === 'circle' ? 'Slowly circle your head' : phase === 'done' ? 'Scan complete' : 'Look straight ahead';
  const progress = phase === 'circle' || phase === 'done' ? `${Math.round(share * 100)}% scanned` : '';
  const finishVisible = offerFinish && phase === 'circle' && run.current.kept.has('front');
  const message = camera === 'ready' ? null : CAMERA_MESSAGE[camera];
  const status = camera === 'ready' ? hint : '';
  return (
    <div className="c-flow c-scanflow c-facescan-page">
      <div className="c-flow__col c-scanflow__col c-facescan">
        <div className="c-scanflow__back">
          <BackButton fallback={routes.scanConsent} />
        </div>
        <p className="c-scanflow__eyebrow">Face scan</p>
        <h1 className="c-facescan__title">{title}</h1>
        {/* On a computer: the step and its tips sit to the left of the camera. */}
        <div className="c-facescan__intro" aria-hidden="true">
          <p className="c-scanflow__eyebrow">Face scan</p>
          <p className="c-facescan__big">{title}</p>
          <p className="c-facescan__lead">Position your face in the circle and hold still for a few seconds.</p>
          <ul className="c-facescan__tips">
            {/* "Keep your head steady" would contradict the head-circling step, so it is hidden then. */}
            {TIPS.filter(tip => !(phase === 'circle' && tip.title === 'Keep your head steady')).map(tip => (
              <li key={tip.title}>
                <span className="c-know__icon">
                  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                    {tip.icon}
                  </svg>
                </span>
                <div>
                  <h2>{tip.title}</h2>
                  <p>{tip.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="c-facescan__middle">
          <div className="c-ring">
            {lit.map((on, index) => (
              <span key={index} className="c-ring__slot" style={{ transform: `rotate(${(index / RING_TICKS) * 360}deg)` }}>
                <span className={`c-ring__tick${on || phase === 'done' ? ' is-lit' : ''}`} />
              </span>
            ))}
            <div className="c-ring__camera">
              <video ref={video} muted playsInline aria-label="Your camera" />
              {message ? (
                <div className="c-ring__message" role="status">
                  <p className="c-ring__message-title">{message.title}</p>
                  <p className="c-ring__message-body">{message.body}</p>
                  {message.retry ? (
                    <button type="button" className="c-btn c-btn--primary c-btn--sm c-ring__retry" onClick={() => setAttempt(value => value + 1)}>
                      Try again
                    </button>
                  ) : null}
                </div>
              ) : null}
              {camera === 'ready' ? <span className="c-brackets c-facescan__brackets" aria-hidden="true" /> : null}
              <div className={`c-ring__done${phase === 'done' ? ' is-on' : ''}`} aria-hidden="true">
                <svg width="96" height="96" viewBox="0 0 96 96">
                  <circle cx="48" cy="48" r="46" fill="var(--c-accent)" />
                  <path d="M28 49L42 63L69 35" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                </svg>
              </div>
            </div>
          </div>
          <div className="c-facescan__status" aria-live="polite">
            <svg className="c-facescan__statusicon" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
              <path d="M4 8V5.5A1.5 1.5 0 015.5 4H8M16 4h2.5A1.5 1.5 0 0120 5.5V8M20 16v2.5a1.5 1.5 0 01-1.5 1.5H16M8 20H5.5A1.5 1.5 0 014 18.5V16M9.5 10v.5M14.5 10v.5M9.5 15c1.4 1 3.6 1 5 0" />
            </svg>
            <p className="c-facescan__percent">{progress}</p>
            <p className="c-facescan__hint">{status}</p>
          </div>
        </div>
        <div className="c-facescan__actions">
          {finishVisible ? (
            <Button block variant="outline" onClick={finish}>
              Finish scan
            </Button>
          ) : null}
          <button type="button" className="c-link c-facescan__pick" onClick={chooseFromGallery}>
            <svg className="c-facescan__pickicon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
              <rect x="3.5" y="5" width="17" height="14" rx="2" />
              <path d="M3.5 16l5-5 4 4 2.5-2.5 5 5M15.5 9.5h.01" strokeLinecap="round" />
            </svg>
            Choose a photo instead
          </button>
        </div>
      </div>
    </div>
  );
}

/** Tips beside the camera on a computer (from the design mock-up). */
const TIPS = [
  { title: 'Keep your face centered', body: 'Make sure your full face is visible.', icon: <path d="M4 8V5.5A1.5 1.5 0 015.5 4H8M16 4h2.5A1.5 1.5 0 0120 5.5V8M20 16v2.5a1.5 1.5 0 01-1.5 1.5H16M8 20H5.5A1.5 1.5 0 014 18.5V16M9.5 10v.5M14.5 10v.5M9.5 15c1.4 1 3.6 1 5 0" /> },
  { title: 'Use good lighting', body: 'Find a bright spot, like near a window or lamp.', icon: <path d="M12 8.5a3.5 3.5 0 110 7 3.5 3.5 0 010-7zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /> },
  { title: 'Keep your head steady', body: 'Avoid moving during the scan.', icon: <path d="M8.5 3h7A1.5 1.5 0 0117 4.5v15a1.5 1.5 0 01-1.5 1.5h-7A1.5 1.5 0 017 19.5v-15A1.5 1.5 0 018.5 3zM11 18h2" /> },
];
