'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { showAlert } from '@/clara/components/common/AppAlert';
import { DERMATOLOGIST_ENABLED } from '@/clara/data/dermatologists';
import { AppNotification, useNotifications } from '@/clara/store/NotificationsContext';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { NotificationRow } from '@/web/ui/diary/NotificationRow';
import { Icon, ICONS, PageHead } from '@/web/ui/kit';

/** The app's NotificationsScreen: one list, newest first, tap to open, long press to delete. */
export default function NotificationsPage() {
  return (
    <AppShell>
      <Notifications />
    </AppShell>
  );
}

function Notifications() {
  const router = useRouter();
  const { items: all, unread, markAllRead, remove, ready } = useNotifications();
  // Opening this page reads everything, and so does being on it when a new one arrives.
  useEffect(() => {
    if (ready && unread > 0) markAllRead();
  }, [ready, unread, markAllRead]);
  // Appointment notifications belong to the dermatologist section, hidden until it launches.
  const items = DERMATOLOGIST_ENABLED ? all : all.filter(item => item.kind !== 'appointment');

  // Opens whatever the notification is about.
  const open = (item: AppNotification) => {
    switch (item.kind) {
      case 'order':
        router.push(routes.myOrders);
        break;
      // 'appointment' only shows once DERMATOLOGIST_ENABLED is on; the web has no appointment page yet.
      case 'routine':
        router.push(routes.routine);
        break;
      case 'scan':
        router.push(routes.progress);
        break;
      case 'tip':
        router.push(routes.home);
        break;
    }
  };

  const confirmRemove = (item: AppNotification) =>
    showAlert('Delete notification', 'Remove this notification?', [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove(item.id) },
    ]);

  return (
    <div className="c-page c-notif">
      <PageHead eyebrow="Updates" title="Notifications" back="phone" fallback={routes.home} />
      {items.length === 0 ? (
        <div className="c-notif-empty">
          <span className="c-notif-empty__icon" aria-hidden="true">
            <Icon paths={ICONS.bell} size={26} />
          </span>
          <h2 className="c-h3">You’re all caught up</h2>
          <p className="c-body">New reminders and updates will show up here.</p>
        </div>
      ) : (
        <div className="c-notif-panel">
          <div className="c-notif-list">
            {items.map(item => (
              <NotificationRow key={item.id} notification={item} onPress={() => open(item)} onLongPress={() => confirmRemove(item)} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
