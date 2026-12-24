'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef } from 'react';
import { showAlert } from '@/clara/components/common/AppAlert';
import { routes } from '@/web/routes';

/**
 * The app's useUnsavedChanges: leaving a form with changes that were not saved (the back arrow, a link in the app, closing
 * the tab) asks first. `leave()` goes back without asking; the screen's Save calls it once it has saved.
 */
export function useUnsavedChanges(dirty: boolean, save: () => void) {
  const router = useRouter();
  const latest = useRef({ dirty, save });
  latest.current = { dirty, save };
  const leaving = useRef(false);

  const leave = useCallback(() => {
    leaving.current = true;
    if (window.history.length > 1) router.back();
    else router.push(routes.profile);
  }, [router]);

  const ask = useCallback((go: () => void) => {
    if (!latest.current.dirty || leaving.current) return go();
    showAlert('Save your changes?', 'You changed something on this page and have not saved it yet.', [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          leaving.current = true;
          go();
        },
      },
      { text: 'Save', onPress: () => latest.current.save() },
    ]);
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const onUnload = (event: BeforeUnloadEvent) => {
      if (!leaving.current) event.preventDefault();
    };
    // Links elsewhere in the app (side bar, tab bar) ask too, like the app's beforeRemove.
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!link || leaving.current || event.metaKey || event.ctrlKey || event.shiftKey || link.target === '_blank') return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      event.preventDefault();
      event.stopPropagation();
      ask(() => router.push(url.pathname + url.search));
    };
    window.addEventListener('beforeunload', onUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty, ask, router]);

  return { leave, back: () => ask(leave) };
}
