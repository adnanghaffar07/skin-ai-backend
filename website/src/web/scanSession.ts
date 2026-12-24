'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import type { FrameAngle } from '@/clara/analysis/headPose';
import { isScanAgeRestricted } from '@/clara/profile/scanEligibility';
import { useSkinProfile } from '@/clara/profile/useSkinProfile';
import { useUser } from '@/clara/store/UserContext';
import { routes } from './routes';

/** What the app passes between its scan screens as route params: the photo(s) to read and where they came from. */
export type ScanPhotos = { photoUri: string; frames?: { angle: FrameAngle; photoUri: string }[]; fromLibrary?: boolean };

// shortcut: kept in memory only (the photos are object URLs that a reload forgets), so a reload on review or analysing
// goes back to the scan; move to IndexedDB if people need to resume a scan after reloading.
let current: ScanPhotos | null = null;

export const setScanPhotos = (photos: ScanPhotos | null) => {
  current = photos;
};
export const getScanPhotos = () => current;

/** The app's useScanAgeGuard: under 18, back to the scan intro, which explains that face scans are for adults. */
export function useScanAgeGuard() {
  const router = useRouter();
  const { ageBand } = useSkinProfile();
  const { user } = useUser();
  const restricted = isScanAgeRestricted(ageBand, user?.birthday);
  useEffect(() => {
    if (restricted) router.replace(routes.scanIntro);
  }, [restricted, router]);
  return restricted;
}

/** Opens the browser's photo picker; resolves with an object URL for the chosen photo, or null when closed. */
export function pickPhoto(): Promise<string | null> {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
      const file = input.files?.[0];
      resolve(file && file.type.startsWith('image/') ? URL.createObjectURL(file) : null);
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}
