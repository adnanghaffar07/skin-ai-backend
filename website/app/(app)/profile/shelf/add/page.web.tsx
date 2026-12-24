'use client';
import { useRouter } from 'next/navigation';
import { ChangeEvent, FormEvent, useRef, useState } from 'react';
import { USING_LOCAL_BACKEND } from '@/clara/api/config';
import { SHELF_CATEGORIES, ShelfCategory } from '@/clara/api/shelf';
import { showAlert } from '@/clara/components/common/AppAlert';
import { useShelf } from '@/clara/hooks/useShelf';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { Button, Field, Icon, ICONS, PageHead } from '@/web/ui/kit';

const LABELS = SHELF_CATEGORIES.map(item => item.label);
const MAX_BYTES = 10 * 1024 * 1024;

/** The chosen photo, shrunk to at most 480px on its long side as a JPEG data URL, so it stays small. */
const shrink = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 480 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('unreadable'));
    };
    img.src = url;
  });

/** "Add a product you own", on its own page: Cancel and Save sit in the header; saving goes back to the shelf. */
export default function ShelfAddPage() {
  return (
    <AppShell>
      <ShelfAdd />
    </AppShell>
  );
}

function ShelfAdd() {
  const router = useRouter();
  const { add } = useShelf();
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<string>(LABELS[0]);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return setPhotoError('Choose a photo (JPG, PNG or WebP).');
    if (file.size > MAX_BYTES) return setPhotoError('That photo is over 10 MB. Choose a smaller one.');
    try {
      setPhoto(await shrink(file));
      setPhotoError(null);
    } catch {
      setPhotoError('That photo could not be opened. Try another one.');
    }
  };
  const cancel = () => router.push(routes.shelf);

  const save = async (event?: FormEvent) => {
    event?.preventDefault();
    setTried(true);
    if (!name.trim()) {
      document.getElementById('pm-shelf-name')?.focus();
      return;
    }
    setSaving(true);
    try {
      const code = SHELF_CATEGORIES.find(item => item.label === category)?.code ?? 'other';
      await add({ name: name.trim(), brand: brand.trim() || undefined, category_code: code as ShelfCategory, ...(photo ? { image_url: photo } : {}) });
      router.push(routes.shelf);
    } catch (error) {
      showAlert('Not added', error instanceof Error && error.message ? error.message : 'Check your connection and try again.');
      setSaving(false);
    }
  };

  return (
    <form className="c-page c-narrow c-shelfadd" onSubmit={save} noValidate>
      <PageHead
        eyebrow="My Skincare Shelf"
        title="Add a product"
        back
        fallback={routes.shelf}
        right={
          <div className="c-shelfadd__actions">
            <Button type="button" variant="outline" size="sm" onClick={cancel}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        }
      />
      <p className="c-body c-shelfadd__intro">Add something you already use, and your routine will show which step it covers.</p>
      <div className="c-card c-shelfadd__card">
        {/* The server keeps no photo for a product of one's own (nor does the app offer it). */}
        {USING_LOCAL_BACKEND ? (
        <div className="c-field">
          <span className="c-small" id="pm-shelf-photo">
            Product photo (optional)
          </span>
          <div className="c-shelfadd__photo">
            <button type="button" className={`c-shelfadd__drop${photo ? ' has-photo' : ''}`} aria-describedby="pm-shelf-photo" onClick={() => fileRef.current?.click()}>
              {photo ? <img src={photo} alt="Chosen product photo" /> : <Icon paths={ICONS.camera} size={24} />}
            </button>
            <div className="c-shelfadd__photo-text">
              <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
                {photo ? 'Change photo' : 'Upload a photo'}
              </Button>
              {photo ? (
                <button type="button" className="c-link" onClick={() => setPhoto(null)}>
                  Remove
                </button>
              ) : null}
              <p className="c-small">JPG, PNG or WebP, up to 10 MB.</p>
            </div>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick} />
          </div>
          {photoError ? <p className="c-field__error" role="alert">{photoError}</p> : null}
        </div>
        ) : null}
        <div className="c-pm-form__fields">
          <Field
            id="pm-shelf-name"
            label="Product name"
            value={name}
            onChange={event => setName(event.target.value)}
            autoCapitalize="words"
            placeholder="For example, Hydrating Cleanser"
            maxLength={160}
            error={tried && !name.trim() ? 'Enter the product’s name.' : undefined}
          />
          <Field label="Brand (optional)" value={brand} onChange={event => setBrand(event.target.value)} autoCapitalize="words" placeholder="For example, CeraVe" maxLength={120} />
        </div>
        <div className="c-field" role="group" aria-labelledby="pm-shelf-type">
          <span className="c-small" id="pm-shelf-type">
            Routine step
          </span>
          <div className="c-chips c-chips--wrap">
            {LABELS.map(label => (
              <button key={label} type="button" className="c-chip" aria-pressed={category === label} onClick={() => setCategory(label)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </form>
  );
}
