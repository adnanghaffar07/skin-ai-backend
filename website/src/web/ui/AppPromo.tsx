'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { site } from '@/config/site';
import { useUser } from '@/clara/store/UserContext';
import { Icon, ICONS } from './kit';
import { Layer } from './progress/ScanOverview';

// shortcut: no App Store listing exists yet (src/config/site.ts has none either), so the badge says "coming soon"; set the URL here when the owner has it.
const APP_STORE: string | null = null;

const inScan = (path: string) => path.startsWith('/progress') || path.startsWith('/scan');
// The first scan during sign-up comes straight from the questions: no message there.
const fromOnboarding = (path: string | null) => !!path && (path.startsWith('/start') || path.startsWith('/sign-'));

/**
 * Each time someone enters the scan area (the Scan tab, or starting a scan from elsewhere in the app), Clara suggests
 * the phone app, whose camera guidance gives clearer photos. Moving within the scan area does not show it again.
 */
export default function AppPromo() {
  const path = usePathname() ?? '/';
  const { user, guest, ready } = useUser();
  const previous = useRef<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const before = previous.current;
    previous.current = path;
    // Going back (or anywhere else) with the message open closes it.
    if (!inScan(path)) setOpen(false);
    if (!ready || (!user && !guest)) return;
    if (inScan(path) && !(before && inScan(before)) && !fromOnboarding(before)) setOpen(true);
  }, [path, ready, user, guest]);

  const close = () => setOpen(false);
  return (
    <Layer open={open} onClose={close} label="Your Skincare Journey, Made Clearer." className="c-alert c-promo">
      <div className="c-promo__card">
        <div className="c-promo__media" aria-hidden="true">
          <div className="c-promo__phone">
            <img src="/screens/scan.webp" alt="" width={760} height={1600} />
          </div>
        </div>
        <button type="button" className="c-promo__close" aria-label="Close" onClick={close}>
          <Icon paths={ICONS.close} size={18} />
        </button>
        <div className="c-promo__content">
          <p className="c-promo__eyebrow">The Clara app</p>
          <h2 className="c-promo__title" tabIndex={-1} data-autofocus>
            Your Skincare Journey,
            <br />
            Made Clearer.
          </h2>
          <p className="c-promo__body">Get a more guided skin-scanning experience with the Clara app.</p>
          <ul className="c-promo__stores" aria-label="Download the Clara app">
            <li>
              <a href={site.stores.googlePlay ?? undefined} target="_blank" rel="noopener noreferrer" className="c-promo__badge">
                <img src="/badges/google-play-badge.png" alt="Get it on Google Play" width={148} height={44} />
              </a>
            </li>
            <li>
              {APP_STORE ? (
                <a href={APP_STORE} target="_blank" rel="noopener noreferrer" className="c-promo__badge">
                  <img src="/badges/app-store-badge.svg" alt="Download on the App Store" width={132} height={44} />
                </a>
              ) : (
                <span className="c-promo__badge is-soon" aria-disabled="true">
                  <img src="/badges/app-store-badge.svg" alt="App Store, coming soon" width={132} height={44} />
                  <span className="c-promo__soon" aria-hidden="true">Coming soon</span>
                </span>
              )}
            </li>
          </ul>
          <button type="button" className="c-promo__web" onClick={close}>
            Continue on web
          </button>
        </div>
      </div>
    </Layer>
  );
}
