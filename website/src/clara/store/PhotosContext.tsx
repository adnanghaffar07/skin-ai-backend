import React, { createContext, ReactNode, useCallback, useContext, useMemo } from 'react';
import { STORAGE_KEYS, useStoredState } from './storage';

export type PhotoPurpose = 'profile' | 'doctor' | 'attachment';

type PhotosValue = {
  photos: Partial<Record<PhotoPurpose, string>>;
  setPhoto: (purpose: PhotoPurpose, uri: string) => void;
  clearPhoto: (purpose: PhotoPurpose) => void;
  /** Forgets every photo (sign-out: they belong to the person leaving). */
  clearAll: () => void;
};

const PhotosContext = createContext<PhotosValue | null>(null);

/** Camera-captured photos for the profile avatar, the doctor and the visit attachment (file:// URIs). */
export function PhotosProvider({ children }: { children: ReactNode }) {
  // Kept on the phone so a photo is still there after the app restarts (a signed-in person's profile photo is also
  // saved on the account; see PersonalDetailsScreen).
  const [photos, setPhotos] = useStoredState<PhotosValue['photos']>(STORAGE_KEYS.photos, {});

  const setPhoto = useCallback((purpose: PhotoPurpose, uri: string) => setPhotos(prev => ({ ...prev, [purpose]: uri })), [setPhotos]);
  const clearPhoto = useCallback((purpose: PhotoPurpose) => setPhotos(prev => ({ ...prev, [purpose]: undefined })), [setPhotos]);

  const clearAll = useCallback(() => setPhotos({}), [setPhotos]);
  const value = useMemo(() => ({ photos, setPhoto, clearPhoto, clearAll }), [photos, setPhoto, clearPhoto, clearAll]);
  return <PhotosContext.Provider value={value}>{children}</PhotosContext.Provider>;
}

export function usePhotos() {
  const ctx = useContext(PhotosContext);
  if (!ctx) {
    throw new Error('usePhotos must be used inside PhotosProvider');
  }
  return ctx;
}
