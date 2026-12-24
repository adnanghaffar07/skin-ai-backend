'use client';
import { useRef } from 'react';
import { images } from '@/clara/assets/images';
import { AppNotification, NotificationKind } from '@/clara/store/NotificationsContext';
import { relativeTime } from '@/clara/utils/dates';
import { Img } from '@/web/ui/kit';

const ICONS: Record<NotificationKind, unknown> = {
  scan: images.profileIcons.sparkle,
  routine: images.profileIcons.sun,
  order: images.profileIcons.orders,
  appointment: images.profileIcons.appointments,
  tip: images.profileIcons.drop,
};

/**
 * The app's NotificationRow: a round icon badge, the title, up to three lines of text and the time on the right.
 * Opening the page marks everything read, so all rows look the same. The app's long press to delete works here as a
 * long press, a right click or the Delete key.
 */
export function NotificationRow({ notification, onPress, onLongPress }: { notification: AppNotification; onPress: () => void; onLongPress: () => void }) {
  const { kind, title, body, createdAt } = notification;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);
  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  return (
    <button
      type="button"
      className="c-notif-row"
      aria-label={`${title}. ${body}. ${relativeTime(createdAt)}`}
      aria-description="Long press, right click or press Delete to delete"
      onPointerDown={() => {
        held.current = false;
        cancel();
        timer.current = setTimeout(() => {
          held.current = true;
          onLongPress();
        }, 500);
      }}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={event => {
        event.preventDefault();
        cancel();
        if (!held.current) onLongPress();
      }}
      onKeyDown={event => {
        if (event.key === 'Delete' || event.key === 'Backspace') onLongPress();
      }}
      onClick={() => {
        if (held.current) held.current = false;
        else onPress();
      }}
    >
      <span className="c-notif-row__badge">
        <Img source={ICONS[kind]} />
      </span>
      <span className="c-notif-row__text">
        <span className="c-notif-row__head">
          <span className="c-notif-row__title">{title}</span>
          <span className="c-notif-row__side">
            <span className="c-notif-row__time">{relativeTime(createdAt)}</span>
          </span>
        </span>
        <span className="c-notif-row__body">{body}</span>
      </span>
    </button>
  );
}
