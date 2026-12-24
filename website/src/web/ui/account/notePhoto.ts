import { api } from '@/clara/api/http';
import { Images } from 'react-native-nitro-image';

const LONG_SIDE = 1600;

/**
 * Web version of the app's uploadNotePhoto (api/consultations.ts), which reads a phone file path: same resize, JPEG and
 * signed upload, starting from an object URL of the picked file. Returns the key to save with the note.
 */
export async function uploadNotePhoto(objectUrl: string): Promise<string> {
  let image = await Images.loadFromFileAsync(objectUrl);
  const longSide = Math.max(image.width, image.height);
  if (longSide > LONG_SIDE) {
    image = await image.resizeAsync(Math.round((image.width * LONG_SIDE) / longSide), Math.round((image.height * LONG_SIDE) / longSide));
  }
  const blob = await image.toBlob(85);
  const link = await api<{ upload_url: string; method: 'PUT'; headers: Record<string, string>; object_key: string } | undefined>('/me/consultations/photo-upload-url', {
    method: 'POST',
    body: { content_type: 'image/jpeg', byte_size: blob.size },
  });
  if (!link?.upload_url) throw new Error('The photo could not be uploaded.');
  const put = await fetch(link.upload_url, { method: link.method, headers: link.headers, body: blob });
  if (!put.ok) throw new Error(`The photo upload answered ${put.status}.`);
  return link.object_key;
}
