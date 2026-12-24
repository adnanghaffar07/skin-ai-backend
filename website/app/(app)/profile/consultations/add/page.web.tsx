'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { createNote } from '@/clara/api/consultations';
import { images } from '@/clara/assets/images';
import { showAlert } from '@/clara/components/common/AppAlert';
import { dateKey } from '@/clara/utils/dates';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { uploadNotePhoto } from '@/web/ui/account/notePhoto';
import { Button, Field, Img, PageHead } from '@/web/ui/kit';

/** The app's AddNotesScreen: a new note about a dermatologist visit, saved to the account with its photos. */
export default function AddNotesPage() {
  return (
    <AppShell>
      <AddNotes />
    </AppShell>
  );
}

/** A picked image as an object URL (the web stand-in for the app's camera photo), freed when replaced or left. */
function usePickedPhoto() {
  const [uri, setUri] = useState<string>();
  useEffect(() => () => void (uri && URL.revokeObjectURL(uri)), [uri]);
  const pick = (file?: File) => file && setUri(URL.createObjectURL(file));
  return [uri, pick] as const;
}

function AddNotes() {
  const router = useRouter();
  const notesId = useId();
  const [doctorPhoto, pickDoctorPhoto] = usePickedPhoto();
  const [attachment, pickAttachment] = usePickedPhoto();
  const doctorInput = useRef<HTMLInputElement>(null);
  const attachmentInput = useRef<HTMLInputElement>(null);
  const [doctor, setDoctor] = useState('');
  const [visitedOn, setVisitedOn] = useState(dateKey(new Date()));
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);

  const save = async () => {
    setTried(true);
    if (!doctor.trim()) return;
    setSaving(true);
    try {
      const [photoKey, doctorPhotoKey] = await Promise.all([attachment ? uploadNotePhoto(attachment) : Promise.resolve(null), doctorPhoto ? uploadNotePhoto(doctorPhoto) : Promise.resolve(null)]);
      await createNote({ doctor_name: doctor.trim(), visited_on: visitedOn, title: title.trim() || null, notes: notes.trim(), photo_object_key: photoKey, doctor_photo_object_key: doctorPhotoKey });
      router.replace(routes.consultations);
    } catch (error) {
      showAlert('Notes not saved', error instanceof Error && error.message ? error.message : 'Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="c-page c-narrow c-accp">
      <PageHead eyebrow="Consultation history" title="Add notes" back fallback={routes.consultations} />
      <div className="c-accp-form">
        <button type="button" className="c-accp-photopick" onClick={() => doctorInput.current?.click()}>
          <span className="c-accp-photopick__circle">{doctorPhoto ? <img src={doctorPhoto} alt="" /> : <Img source={images.profileIcons.userGrey} className="c-accp-photopick__person" />}</span>
          <span className="c-accp-photopick__badge" aria-hidden="true">
            <Img source={images.profileIcons.camera} />
          </span>
          <span className="c-accp-photopick__label">Upload Doctor photo</span>
        </button>
        <input ref={doctorInput} type="file" accept="image/*" hidden onChange={event => pickDoctorPhoto(event.target.files?.[0])} />

        <Field label="Dermatologist" icon="user" value={doctor} onChange={event => setDoctor(event.target.value)} autoCapitalize="words" placeholder="Doctor’s name" error={tried && !doctor.trim() ? 'Enter the doctor’s name.' : undefined} />
        {/* The browser's date picker stands in for the app's calendar popover; no day after today, like the app. */}
        <Field label="Visit date" type="date" value={visitedOn} max={dateKey(new Date())} onChange={event => event.target.value && setVisitedOn(event.target.value)} />
        <Field label="Note title" value={title} onChange={event => setTitle(event.target.value)} autoCapitalize="sentences" placeholder="For example, Evening treatment plan" />
        <div className="c-field">
          <label className="c-field__label" htmlFor={notesId}>
            Your notes
          </label>
          <textarea id={notesId} className="c-textarea c-accp-notes" value={notes} onChange={event => setNotes(event.target.value)} maxLength={2000} placeholder="Write the advice, questions, or observations you want to remember..." />
        </div>

        <button type="button" className="c-accp-upload" onClick={() => attachmentInput.current?.click()}>
          <span className="c-accp-upload__circle">{attachment ? <img src={attachment} alt="" /> : <Img source={images.profileIcons.upload} />}</span>
          <span className="c-accp-upload__text">
            <span className="c-accp-upload__title">{attachment ? 'Photo added' : 'Add a photo'}</span>
            <span className="c-accp-upload__hint">{attachment ? 'Tap to retake' : 'A photo of a prescription, a care plan or your skin'}</span>
          </span>
        </button>
        <input ref={attachmentInput} type="file" accept="image/*" hidden onChange={event => pickAttachment(event.target.files?.[0])} />

        <Button block onClick={save} disabled={saving} className="c-accp-save">
          {saving ? 'Saving…' : 'Save notes'}
        </Button>
      </div>
    </div>
  );
}
