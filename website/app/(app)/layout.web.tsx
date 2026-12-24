import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { Suspense } from 'react';
import ClaraProviders from '@/web/ClaraProviders';
import AppPromo from '@/web/ui/AppPromo';
import DemoSeed from '@/web/ui/DemoSeed';
import '@/web/styles/tokens.css';
import '@/web/styles/app.css';
import '@/web/styles/screens/progress.css';
import '@/web/styles/screens/scanresult.css';
import '@/web/styles/screens/diary.css';
import '@/web/styles/screens/profile-more.css';
import '@/web/styles/screens/profile.css';
import '@/web/styles/screens/account.css';
import '@/web/styles/screens/shop-more.css';

/* The app's heading face (Abhaya Libre); Bodoni, Didot and Inter come from the site's root layout. */
const abhaya = localFont({
  src: [
    { path: '../../src/fonts/AbhayaLibre-Regular.ttf', weight: '400' },
    { path: '../../src/fonts/AbhayaLibre-Bold.ttf', weight: '700' },
  ],
  variable: '--ff-abhaya',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Clara',
  robots: { index: false, follow: false },
};

export default function ClaraAppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`c-app ${abhaya.variable}`}>
      <ClaraProviders>
        <Suspense fallback={null}>{children}</Suspense>
        <AppPromo />
        <DemoSeed />
      </ClaraProviders>
    </div>
  );
}
