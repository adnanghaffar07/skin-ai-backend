/** Whether visits can be booked. Off until a real consultation service (doctors, times, payment) is connected. */
export const BOOKING_LIVE = false;

/**
 * Whether the dermatologist section shows at all: Talk to / Share with dermatologist on the skin report, Consultation
 * history and Appointments in Profile, and appointment notifications. Off for the first release; dermatologists launch in
 * the next phase. The screens stay in the app, only the ways into them are hidden. Set to true to bring them back.
 */
export const DERMATOLOGIST_ENABLED = false;

/** Profile menu rows that belong to the dermatologist section. */
export const DERMATOLOGIST_MENU_IDS = ['history', 'appointments'];

/** A dermatologist as the screens show one. The list comes from the server (see hooks/useDermatologists). */
export type Dermatologist = {
  id: string;
  name: string;
  speciality: string;
  rating: string;
  reviews: string;
  languages: string;
  price: string;
  available: boolean;
  next: string;
  focus: string;
  about: string;
  /** Photo address; the initials are shown when there is none. */
  photo?: string;
  /** Visit times offered (shown on the profile; booking itself is not live yet). */
  slots?: string[];
  video?: boolean;
  call?: boolean;
};
