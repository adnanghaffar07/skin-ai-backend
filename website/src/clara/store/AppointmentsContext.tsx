import React, { createContext, ReactNode, useCallback, useContext, useMemo } from 'react';
import { STORAGE_KEYS } from './storage';
import { useAccountStoredState } from './accountStorage';

export type Appointment = {
  id: string;
  doctorId: string;
  /** "yyyy-m-d", the booking day id used by the date picker. */
  dayId: string;
  slot: string;
  reason: string;
  /** How the visit happens: a video consultation or a phone call. */
  mode?: 'video' | 'call';
  /** ISO timestamp. */
  createdAt: string;
};

type AppointmentsValue = {
  /** Newest first. */
  appointments: Appointment[];
  /** Saves a booking and returns its id. */
  add: (appointment: Omit<Appointment, 'id' | 'createdAt'>) => string;
  cancel: (id: string) => void;
  get: (id: string) => Appointment | undefined;
};

const AppointmentsContext = createContext<AppointmentsValue | null>(null);

/** Booked dermatologist appointments, kept on the device until the appointments API exists. */
export function AppointmentsProvider({ children }: { children: ReactNode }) {
  const [appointments, setAppointments] = useAccountStoredState<Appointment[]>(STORAGE_KEYS.appointments, []);

  const add = useCallback(
    (appointment: Omit<Appointment, 'id' | 'createdAt'>) => {
      const id = `apt-${Date.now()}`;
      setAppointments(prev => [{ ...appointment, id, createdAt: new Date().toISOString() }, ...prev]);
      return id;
    },
    [setAppointments],
  );
  const cancel = useCallback((id: string) => setAppointments(prev => prev.filter(item => item.id !== id)), [setAppointments]);

  const value = useMemo<AppointmentsValue>(
    () => ({ appointments, add, cancel, get: (id: string) => appointments.find(item => item.id === id) }),
    [appointments, add, cancel],
  );
  return <AppointmentsContext.Provider value={value}>{children}</AppointmentsContext.Provider>;
}

export function useAppointments() {
  const ctx = useContext(AppointmentsContext);
  if (!ctx) {
    throw new Error('useAppointments must be used inside AppointmentsProvider');
  }
  return ctx;
}
