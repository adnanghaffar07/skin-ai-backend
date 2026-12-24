import { Images } from 'react-native-nitro-image';
import { api } from './http';

/** A consultation note as the server keeps it. Photos come as signed links that stop working after an hour. */
export type ServerNote = {
  id: string;
  dermatologist_id: string | null;
  doctor_name: string;
  visited_on: string;
  title: string | null;
  notes: string;
  photo_url: string | null;
  doctor_photo_url: string | null;
};

export type NoteInput = {
  doctor_name: string;
  visited_on: string;
  title?: string | null;
  notes?: string;
  /** From uploadNotePhoto; leave out to keep the current one, null to remove it. */
  photo_object_key?: string | null;
  doctor_photo_object_key?: string | null;
};

export const listNotes = () => api<ServerNote[]>('/me/consultations');
export const createNote = (input: NoteInput) => api<ServerNote>('/me/consultations', { method: 'POST', body: input });
export const updateNote = (id: string, input: NoteInput) => api<ServerNote>(`/me/consultations/${id}`, { method: 'PUT', body: input });
export const deleteNote = (id: string) => api<void>(`/me/consultations/${id}`, { method: 'DELETE' });

const LONG_SIDE = 1600;

/** Uploads a photo for a note to the account's private storage and returns its key, to save with the note. */
export async function uploadNotePhoto(photoUri: string): Promise<string> {
  const path = photoUri.startsWith('file://') ? photoUri.slice(7) : photoUri;
  let image = await Images.loadFromFileAsync(path);
  const longSide = Math.max(image.width, image.height);
  if (longSide > LONG_SIDE) {
    image = await image.resizeAsync(Math.round((image.width * LONG_SIDE) / longSide), Math.round((image.height * LONG_SIDE) / longSide));
  }
  const file = await image.saveToTemporaryFileAsync('jpg', 85);
  const blob = await fetch(/^(data|blob|https?):/.test(file) ? file : `file://${file.replace(/^file:\/\//, '')}`).then(response => response.blob());
  const link = await api<{ upload_url: string; method: 'PUT'; headers: Record<string, string>; object_key: string }>('/me/consultations/photo-upload-url', {
    method: 'POST',
    body: { content_type: 'image/jpeg', byte_size: blob.size },
  });
  const put = await fetch(link.upload_url, { method: link.method, headers: link.headers, body: blob });
  if (!put.ok) {
    throw new Error(`The photo upload answered ${put.status}.`);
  }
  return link.object_key;
}
