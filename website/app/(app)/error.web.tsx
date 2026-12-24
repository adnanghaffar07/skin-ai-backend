'use client';
import { useEffect } from 'react';
import { STORAGE_KEYS } from '@/clara/store/storage';
import { Button } from '@/web/ui/kit';

const FAILED_BEFORE = 'clara.failedOnce';

/**
 * Shown when a page cannot be drawn, as in the app. If it fails again in this visit, the downloaded copies (product
 * catalogue, saved plan) are cleared before the next try, in case one of them is the cause; Clara fetches them again.
 * What the person saved is never cleared.
 */
export default function AppError({ error }: { error: Error }) {
  useEffect(() => console.warn('[web] a page failed to draw', error), [error]);
  const retry = () => {
    try {
      if (sessionStorage.getItem(FAILED_BEFORE)) {
        localStorage.removeItem(STORAGE_KEYS.catalog);
        localStorage.removeItem(STORAGE_KEYS.plan);
      }
      sessionStorage.setItem(FAILED_BEFORE, '1');
    } catch {
      // Storage can be blocked; reloading still helps.
    }
    window.location.reload();
  };
  return (
    <main className="c-page c-narrow c-stack" role="alert" style={{ minHeight: '70vh', justifyContent: 'center', textAlign: 'center' }}>
      <h1 className="c-h2">Something went wrong</h1>
      <p className="c-body">Sorry about that. Your answers, routine and cart are saved.</p>
      <Button block onClick={retry}>
        Try again
      </Button>
    </main>
  );
}
