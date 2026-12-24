import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/http';
import { apiLog } from '../api/log';
import { BOOKING_LIVE, Dermatologist } from '../data/dermatologists';

type ServerDoctor = {
  id: string;
  name: string;
  speciality: string;
  focus: string;
  about: string;
  languages: string[];
  rating: number | null;
  review_count: number;
  fee: string;
  currency: string;
  photo_url: string | null;
  video: boolean;
  call: boolean;
  slot_times: string[];
};

const toDoctor = (doctor: ServerDoctor): Dermatologist => ({
  id: doctor.id,
  name: doctor.name,
  speciality: doctor.speciality,
  rating: doctor.rating === null ? 'New' : doctor.rating.toFixed(1),
  reviews: `(${doctor.review_count.toLocaleString('en-US')} reviews)`,
  languages: doctor.languages.join(', '),
  price: doctor.currency === 'USD' ? `$${doctor.fee}` : `${doctor.fee} ${doctor.currency}`,
  available: doctor.slot_times.length > 0,
  // Booking is not live yet, so no made-up "next available" time is shown.
  next: BOOKING_LIVE && doctor.slot_times[0] ? `Tomorrow, ${doctor.slot_times[0]}` : 'Coming soon',
  focus: doctor.focus,
  about: doctor.about,
  photo: doctor.photo_url ?? undefined,
  slots: doctor.slot_times,
  video: doctor.video,
  call: doctor.call,
});

// Shared by every screen that shows a doctor, so opening a profile does not load the list again.
let cache: Dermatologist[] | null = null;
let loading: Promise<Dermatologist[]> | null = null;

function load(fresh = false): Promise<Dermatologist[]> {
  if (fresh || !loading) {
    const request = api<ServerDoctor[]>('/dermatologists').then(list => {
      cache = list.map(toDoctor);
      return cache;
    });
    request.catch(() => {
      loading = null;
    });
    loading = request;
  }
  return loading;
}

/** The dermatologists from the server (edited by the Clara team in the database). */
export function useDermatologists() {
  const [doctors, setDoctors] = useState<Dermatologist[] | null>(cache);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(() => {
    setFailed(false);
    load(true)
      .then(setDoctors)
      .catch(error => {
        apiLog('dermatologists could not be loaded', String(error));
        setFailed(true);
      });
  }, []);

  useEffect(() => {
    load()
      .then(setDoctors)
      .catch(() => setFailed(true));
  }, []);

  const find = useCallback((id: string) => doctors?.find(doctor => doctor.id === id), [doctors]);
  return { doctors: doctors ?? [], loaded: doctors !== null, failed, refresh, find };
}
