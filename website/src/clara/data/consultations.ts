import { ImageSourcePropType } from 'react-native';

/** A consultation note as the screens show one. The notes come from the account (see hooks/useConsultationNotes). */
export type Consultation = {
  id: string;
  doctor: string;
  initials: string;
  role: string;
  /** "16 Oct 2026" */
  date: string;
  /** "2026-10-16", for editing. */
  visitedOn?: string;
  /** Heading of the visit note, shown on the detail screen. */
  title?: string;
  hasAttachment: boolean;
  /** The visit photo the person added (a signed link), when there is one. */
  attachment?: string;
  note: string;
  /** Doctor portrait; the initials circle is shown while this is missing. */
  photo?: ImageSourcePropType;
};
