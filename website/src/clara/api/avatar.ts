import { Images } from 'react-native-nitro-image';
import { api } from './http';

/** Profile photos are sent at most this big on the long side: plenty for a round avatar, and a small upload. */
const LONG_SIDE = 800;
const JPEG_QUALITY = 85;

type UploadLink = { upload_url: string; method: 'PUT'; headers: Record<string, string>; object_key: string };

/**
 * Uploads a profile photo to the account (the private user-media bucket in Supabase) and returns the link to show it.
 * The photo is cut down first; the server checks it and deletes the previous one. Throws when any step fails.
 */
export async function uploadAvatar(photoUri: string): Promise<string> {
  const path = photoUri.startsWith('file://') ? photoUri.slice(7) : photoUri;
  let image = await Images.loadFromFileAsync(path);
  const longSide = Math.max(image.width, image.height);
  if (longSide > LONG_SIDE) {
    image = await image.resizeAsync(Math.round((image.width * LONG_SIDE) / longSide), Math.round((image.height * LONG_SIDE) / longSide));
  }
  const file = await image.saveToTemporaryFileAsync('jpg', JPEG_QUALITY);
  // In a browser the image is a data: or blob: address, which fetch reads as it is.
  const blob = await fetch(/^(data|blob|https?):/.test(file) ? file : `file://${file.replace(/^file:\/\//, '')}`).then(response => response.blob());
  const link = await api<UploadLink>('/me/avatar/upload-url', { method: 'POST', body: { content_type: 'image/jpeg', byte_size: blob.size } });
  const put = await fetch(link.upload_url, { method: link.method, headers: link.headers, body: blob });
  if (!put.ok) {
    throw new Error(`The photo upload answered ${put.status}.`);
  }
  const saved = await api<{ avatar_url: string }>('/me/avatar', { method: 'PUT', body: { object_key: link.object_key } });
  return saved.avatar_url;
}

export const removeAvatar = () => api<void>('/me/avatar', { method: 'DELETE' });
