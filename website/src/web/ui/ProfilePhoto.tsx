'use client';
import { ChangeEvent, useRef, useState } from 'react';
import { uploadAvatar } from '@/clara/api/avatar';
import { getSession } from '@/clara/api/session';
import { showAlert } from '@/clara/components/common/AppAlert';
import { usePhotos } from '@/clara/store/PhotosContext';
import { useUser } from '@/clara/store/UserContext';
import { Images } from '@/shims/nitro-image';

/** "Dev Tester" -> "DT" (the app's Avatar initials). */
const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0].toUpperCase())
    .join('');

/** A chosen photo, cut down to the size the app picks (1600 on the long side), as a data URL kept in this browser. */
async function photoFromFile(file: File) {
  const url = URL.createObjectURL(file);
  try {
    let image = await Images.loadFromFileAsync(url);
    const longSide = Math.max(image.width, image.height);
    if (longSide > 1600) image = await image.resizeAsync(Math.round((image.width * 1600) / longSide), Math.round((image.height * 1600) / longSide));
    return image.canvas.toDataURL('image/jpeg', 0.9);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The app's Avatar: the person's photo, or their initials. */
export function Avatar({ photo, name, className = 'c-pm-avatar' }: { photo?: string; name: string; className?: string }) {
  // A photo that cannot be loaded (an expired account link) shows the initials, never an empty circle.
  const [broken, setBroken] = useState<string | undefined>();
  return (
    <span className={className}>
      <span aria-hidden="true">{initialsOf(name)}</span>
      {photo && broken !== photo ? <img src={photo} alt="" onError={() => setBroken(photo)} /> : null}
    </span>
  );
}

/**
 * The app's useProfilePhotoPicker: "Take a photo" or "Choose from photos", through the browser's file picker. The photo
 * is kept in this browser first; a signed-in person's is saved on the account too. Render `input` once on the page.
 */
export function useProfilePhotoPicker() {
  const { setPhoto } = usePhotos();
  const { update } = useUser();
  const fileRef = useRef<HTMLInputElement>(null);

  const pick = (camera: boolean) => {
    const input = fileRef.current;
    if (!input) return;
    if (camera) input.setAttribute('capture', 'user');
    else input.removeAttribute('capture');
    input.click();
  };
  const change = () =>
    showAlert('Profile photo', undefined, [
      { text: 'Take a photo', onPress: () => pick(true) },
      { text: 'Choose from photos', onPress: () => pick(false) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const uri = await photoFromFile(file).catch(() => null);
    if (!uri) {
      showAlert('Photo not added', 'That file could not be opened as a photo. Choose a JPG or PNG photo.');
      return;
    }
    setPhoto('profile', uri);
    if (getSession()) {
      uploadAvatar(uri)
        .then(avatarUrl => update({ avatarUrl }))
        .catch(() => showAlert('Photo not saved to your account', 'It is kept in this browser. Check your connection and choose it again to save it to your account.'));
    }
  };
  const input = <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} data-profile-photo />;
  return { change, input };
}
