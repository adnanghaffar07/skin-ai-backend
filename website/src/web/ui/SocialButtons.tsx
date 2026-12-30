'use client';
import { useEffect, useRef, useState } from 'react';
import { track } from '@/clara/analytics/track';
import { socialLogin } from '@/clara/api/account';
import { recordConsent } from '@/clara/api/pending';
import { USING_LOCAL_BACKEND } from '@/clara/api/config';
import { demoGoogleToken, drawGoogleButton, type SocialToken } from '@/clara/auth/socialSignIn';
import { showAlert } from '@/clara/components/common/AppAlert';
import { useSignInFlow } from '../hooks';

const GOOGLE = (
  <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

/** "Continue with Google" (the app's SocialButtons): Google's own button, or a stand-in with the demo backend. */
export default function SocialButtons({ from }: { from: 'sign_in' | 'sign_up' }) {
  const { local, finish } = useSignInFlow();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const place = useRef<HTMLDivElement>(null);

  const signIn = async (token: SocialToken) => {
    setBusy(true);
    try {
      if (from === 'sign_up') track('registration_started', { method: 'google' });
      const restored = await socialLogin(token.provider, token.idToken, token.nonce, token.name, local);
      if (from === 'sign_up') {
        recordConsent('terms_of_service', true, 'sign_up');
        track('registration_completed', { method: 'google', result: 'signed_in' });
      }
      finish(restored);
    } catch (error) {
      showAlert('Couldn’t sign you in with Google', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };
  // Google keeps the function it was given first, so it always calls the newest one through this.
  const latest = useRef(signIn);
  latest.current = signIn;
  useEffect(() => {
    const box = place.current;
    if (USING_LOCAL_BACKEND || !box) return;
    let width = box.clientWidth;
    let timer: ReturnType<typeof setTimeout>;
    const draw = () => drawGoogleButton(box, token => void latest.current(token)).catch(error => setProblem(error instanceof Error ? error.message : 'Google sign-in could not be loaded.'));
    draw();
    // Google draws its button at a fixed width, so it is drawn again when the space changes (a phone turned around).
    const watch = new ResizeObserver(() => {
      if (box.clientWidth === width) return;
      width = box.clientWidth;
      clearTimeout(timer);
      timer = setTimeout(draw, 200);
    });
    watch.observe(box);
    return () => {
      clearTimeout(timer);
      watch.disconnect();
    };
  }, []);

  if (!USING_LOCAL_BACKEND) {
    return (
      <div>
        <div ref={place} style={{ display: 'flex', justifyContent: 'center', minHeight: 44, visibility: busy ? 'hidden' : undefined }} />
        {busy || problem ? (
          <p className="c-small" role="status" style={{ textAlign: 'center' }}>
            {busy ? 'Signing you in…' : problem}
          </p>
        ) : null}
      </div>
    );
  }
  return (
    <button type="button" className="c-social" disabled={busy} onClick={() => demoGoogleToken().then(signIn, () => {})}>
      {GOOGLE}
      {busy ? 'Opening Google…' : 'Continue with Google'}
    </button>
  );
}
