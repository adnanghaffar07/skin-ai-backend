'use client';
import { images } from '@/clara/assets/images';
import type { Consultation } from '@/clara/data/consultations';
import { Img } from '@/web/ui/kit';

/** The app's DoctorHeader: avatar (or initials), name, role, date and the delete button of a visit card. */
function DoctorHeader({ visit, showAttachment, onDelete }: { visit: Consultation; showAttachment?: boolean; onDelete?: () => void }) {
  return (
    <div className="c-accp-doctor">
      <span className="c-accp-doctor__avatar">{visit.photo ? <Img source={visit.photo} /> : visit.initials}</span>
      <span className="c-accp-doctor__text">
        <span className="c-accp-doctor__name">{visit.doctor}</span>
        <span className="c-accp-doctor__role">{visit.role}</span>
        <span className="c-accp-doctor__date">
          {visit.date}
          {showAttachment ? <Img source={images.profileIcons.attachment} className="c-accp-doctor__clip" /> : null}
        </span>
      </span>
      <button type="button" className="c-accp-doctor__trash" aria-label="Delete visit" onClick={onDelete}>
        <Img source={images.profileIcons.trash} />
      </button>
    </div>
  );
}

/** The app's ConsultationCard: doctor, date, visit note and a "View" pill. */
export function ConsultationCard({ visit, onView, onDelete }: { visit: Consultation; onView: () => void; onDelete: () => void }) {
  return (
    <div className="c-accp-visit">
      <DoctorHeader visit={visit} showAttachment={visit.hasAttachment} onDelete={onDelete} />
      <div className="c-accp-visit__foot">
        <Img source={images.profileIcons.history} className="c-accp-visit__icon" />
        <p className="c-accp-visit__note">{visit.note || visit.title || 'No notes written'}</p>
        <button type="button" className="c-accp-visit__view" onClick={onView}>
          View
        </button>
      </div>
    </div>
  );
}

/** The app's VisitDetailCard: the doctor, the note heading, the full note and the visit photo. */
export function VisitDetailCard({ visit, onDelete }: { visit: Consultation; onDelete: () => void }) {
  return (
    <div className="c-accp-visit">
      <DoctorHeader visit={visit} onDelete={onDelete} />
      <div className="c-accp-visit__body">
        {visit.title ? <p className="c-accp-visit__title">{visit.title}</p> : null}
        <div className="c-accp-visit__noterow">
          <Img source={images.profileIcons.history} className="c-accp-visit__icon" />
          <p className="c-accp-visit__full">{visit.note || 'No notes written.'}</p>
        </div>
        {visit.attachment ? <Img source={visit.attachment} alt="Visit photo" className="c-accp-visit__photo" /> : null}
      </div>
    </div>
  );
}

/** The app's AddNotesButton: dashed rose outline button. */
export function AddNotesButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="c-accp-addnotes" onClick={onClick}>
      <Img source={images.profileIcons.plus} />
      {label}
    </button>
  );
}
