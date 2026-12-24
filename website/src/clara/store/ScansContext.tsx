import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { displayCopy, isStoredPhoto, keepPhotoFile, removeAllPhotoFiles, removePhotoFile } from '../analysis/scanPhotoFiles';
import { FaceAnalysis } from '../analysis/types';
import { forgetScanPhoto } from '../api/scanPhotos';
import { deleteScanResult, sendScan } from '../api/scanSync';
import { STORAGE_KEYS, useStoredState } from './storage';

export type StoredScan = {
  id: string;
  analysis: FaceAnalysis;
  /** The photo that was analysed, when there was one: `stored:<file>` in the app's own storage (see scanPhotoFiles). */
  photoUri?: string;
};

type ScansValue = {
  /** Real scans made on this phone, newest first. */
  scans: StoredScan[];
  add: (analysis: FaceAnalysis, photoUri?: string) => string;
  /** Deletes a scan from this phone, and its kept photo (if the person opted in to keeping photos) from the server. */
  remove: (id: string) => void;
  /** Adds scans made on another phone (from the account), keeping newest first. */
  merge: (more: StoredScan[]) => void;
  clear: (photos?: 'scans' | 'keep' | 'all') => void;
  /** The saved scans have been read from storage. */
  ready: boolean;
};

const MAX_SCANS = 20;
const ScansContext = createContext<ScansValue | null>(null);

/** The face scans this phone has analysed, kept on the device. (A server would hold these once there is an account backend.) */
export function ScansProvider({ children }: { children: ReactNode }) {
  const [scans, setScans, ready] = useStoredState<StoredScan[]>(STORAGE_KEYS.scans, []);
  const latest = useRef(scans);
  latest.current = scans;

  const setPhoto = useCallback(
    (id: string, photoUri: string | undefined) => setScans(prev => prev.map(scan => (scan.id === id ? { ...scan, photoUri } : scan))),
    [setScans],
  );

  // The camera's file is temporary, so the photo is copied into the app's own storage straight away.
  // A new scan's photo is kept as a small upright copy (see displayCopy); when the turn is not known (older scans) or the
  // copy cannot be made, the photo is kept as it is.
  const keepPhoto = useCallback(
    (id: string, source: string, rotation?: number) =>
      (rotation === undefined ? Promise.resolve(source) : displayCopy(source, rotation).catch(() => source))
        .then(file => keepPhotoFile(file, id))
        .then(stored => setPhoto(id, stored))
        .catch(error => {
          // Gone already (an older scan whose temporary file was cleared): no photo rather than a blank square.
          if (error?.code === 'missing') {
            setPhoto(id, undefined);
          }
        }),
    [setPhoto],
  );

  // Scans saved before photos were kept properly point at temporary files: copy any that are still there, once.
  const moved = useRef(false);
  useEffect(() => {
    if (!ready || moved.current) {
      return;
    }
    moved.current = true;
    latest.current.filter(scan => scan.photoUri && !isStoredPhoto(scan.photoUri)).forEach(scan => keepPhoto(scan.id, scan.photoUri as string));
  }, [ready, keepPhoto]);

  const add = useCallback(
    (analysis: FaceAnalysis, photoUri?: string) => {
      const id = `scan-${Date.now()}`;
      setScans(prev => {
        // Photos of scans pushed out of the history are deleted with them.
        prev.slice(MAX_SCANS - 1).forEach(scan => removePhotoFile(scan.photoUri));
        return [{ id, analysis, photoUri }, ...prev].slice(0, MAX_SCANS);
      });
      if (photoUri) {
        keepPhoto(id, photoUri, analysis.quality?.rotation ?? 0);
      }
      // The readings go to the account too (signed in), so the history follows the person to a new phone.
      sendScan({ id, analysis });
      return id;
    },
    [setScans, keepPhoto],
  );
  const remove = useCallback(
    (id: string) => {
      removePhotoFile(latest.current.find(scan => scan.id === id)?.photoUri);
      setScans(prev => prev.filter(scan => scan.id !== id));
      forgetScanPhoto(id);
      deleteScanResult(id);
    },
    [setScans],
  );
  const merge = useCallback(
    (more: StoredScan[]) => {
      if (more.length) {
        setScans(prev => {
          const known = new Set(prev.map(scan => scan.id));
          const all = [...prev, ...more.filter(scan => !known.has(scan.id))].sort((a, b) => b.analysis.at.localeCompare(a.analysis.at));
          all.slice(MAX_SCANS).forEach(scan => removePhotoFile(scan.photoUri));
          return all.slice(0, MAX_SCANS);
        });
      }
    },
    [setScans],
  );
  /**
   * Empties the history. Photos: 'scans' deletes those of the scans being cleared; 'keep' leaves them (parked at
   * sign-out for the same account's next sign-in); 'all' deletes every scan photo on the phone (deleting the account).
   */
  const clear = useCallback(
    (photos: 'scans' | 'keep' | 'all' = 'scans') => {
      setScans(prev => {
        if (photos === 'scans') {
          prev.forEach(scan => removePhotoFile(scan.photoUri));
        }
        return [];
      });
      if (photos === 'all') {
        removeAllPhotoFiles();
      }
    },
    [setScans],
  );

  const value = useMemo(() => ({ scans, add, remove, merge, clear, ready }), [scans, add, remove, merge, clear, ready]);
  return <ScansContext.Provider value={value}>{children}</ScansContext.Provider>;
}

export function useScans() {
  const ctx = useContext(ScansContext);
  if (!ctx) {
    throw new Error('useScans must be used inside ScansProvider');
  }
  return ctx;
}
