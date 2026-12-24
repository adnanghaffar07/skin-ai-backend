import React, { createContext, ReactNode, useCallback, useContext, useMemo } from 'react';
import { STORAGE_KEYS } from './storage';
import { useAccountStoredState } from './accountStorage';

export type NotificationKind = 'scan' | 'routine' | 'order' | 'appointment' | 'tip';

export type AppNotification = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  /** ISO timestamp. */
  createdAt: string;
  read: boolean;
  /** Id of the order or appointment this is about, so tapping it can open the right screen. */
  ref?: string;
};

type NotificationsValue = {
  /** Newest first. */
  items: AppNotification[];
  unread: number;
  add: (notification: Omit<AppNotification, 'id' | 'createdAt' | 'read'>) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  remove: (id: string) => void;
  /** Adds notifications with their own times (newest first overall), e.g. the demo account's history. */
  addMany: (list: Omit<AppNotification, 'id'>[]) => void;
  /** This account's notifications have been read from storage. */
  ready: boolean;
};

const NotificationsContext = createContext<NotificationsValue | null>(null);


/** Only the newest are kept on the phone, so the list (saved whole on every change) stays small. */
const MAX_NOTIFICATIONS = 100;

export function NotificationsProvider({ children }: { children: ReactNode }) {
  // A new person starts with no notifications; they come from what happens in the app (a scan, a reminder, an order).
  const [items, setItems, ready] = useAccountStoredState<AppNotification[]>(STORAGE_KEYS.notifications, []);

  const add = useCallback(
    (notification: Omit<AppNotification, 'id' | 'createdAt' | 'read'>) =>
      setItems(prev => [{ ...notification, id: `n-${Date.now()}`, createdAt: new Date().toISOString(), read: false }, ...prev].slice(0, MAX_NOTIFICATIONS)),
    [setItems],
  );
  const markRead = useCallback((id: string) => setItems(prev => prev.map(item => (item.id === id ? { ...item, read: true } : item))), [setItems]);
  const markAllRead = useCallback(() => setItems(prev => prev.map(item => ({ ...item, read: true }))), [setItems]);
  const remove = useCallback((id: string) => setItems(prev => prev.filter(item => item.id !== id)), [setItems]);
  const addMany = useCallback(
    (list: Omit<AppNotification, 'id'>[]) =>
      setItems(prev =>
        [...list.map((item, i) => ({ ...item, id: `n-${Date.now()}-${i}` })), ...prev].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, MAX_NOTIFICATIONS),
      ),
    [setItems],
  );

  const value = useMemo<NotificationsValue>(
    () => ({ items, unread: items.filter(item => !item.read).length, add, markRead, markAllRead, remove, addMany, ready }),
    [items, add, markRead, markAllRead, remove, addMany, ready],
  );
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications() {
  const ctx = useContext(NotificationsContext);
  if (!ctx) {
    throw new Error('useNotifications must be used inside NotificationsProvider');
  }
  return ctx;
}
