'use client';
import { ComponentType, ReactNode, useEffect, useState } from 'react';
import { USING_LOCAL_BACKEND } from '@/clara/api/config';
import { AppAlertHost } from '@/clara/components/common/AppAlert';
import { AnswersProvider } from '@/clara/store/AnswersContext';
import { AppointmentsProvider } from '@/clara/store/AppointmentsContext';
import { CartProvider } from '@/clara/store/CartContext';
import { CatalogProvider } from '@/clara/store/CatalogContext';
import { NotificationsProvider } from '@/clara/store/NotificationsContext';
import { OrdersProvider } from '@/clara/store/OrdersContext';
import { PhotosProvider } from '@/clara/store/PhotosContext';
import { PlanProvider } from '@/clara/store/PlanContext';
import { PreferencesProvider } from '@/clara/store/PreferencesContext';
import { QuestionnaireProvider } from '@/clara/store/QuestionnaireContext';
import { RemindersProvider } from '@/clara/store/RemindersContext';
import { RoutineProvider } from '@/clara/store/RoutineContext';
import { ScansProvider } from '@/clara/store/ScansContext';
import { UserProvider } from '@/clara/store/UserContext';
import { WishlistProvider } from '@/clara/store/WishlistContext';
import { installLocalBackend } from './localBackend';
import { AccountSync } from './sync';
import ActivityWatcher from './ui/ActivityWatcher';

/** The app's stores, outermost first, exactly as App.tsx in the mobile app lists them. */
const PROVIDERS: ComponentType<{ children: ReactNode }>[] = [
  QuestionnaireProvider,
  UserProvider,
  CatalogProvider,
  PlanProvider,
  NotificationsProvider,
  AnswersProvider,
  PreferencesProvider,
  RoutineProvider,
  PhotosProvider,
  CartProvider,
  OrdersProvider,
  WishlistProvider,
  AppointmentsProvider,
  ScansProvider,
  RemindersProvider,
];

if (typeof window !== 'undefined' && USING_LOCAL_BACKEND) {
  // Before any store asks for data.
  installLocalBackend();
}

export default function ClaraProviders({ children }: { children: ReactNode }) {
  // The stores read the browser's storage, so they only start in the browser (the static pages ship an empty shell).
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) {
    return (
      <div className="c-center" style={{ minHeight: '100dvh' }}>
        <div className="c-spinner" aria-label="Loading" />
      </div>
    );
  }
  return (
    <>
      {PROVIDERS.reduceRight(
        (inner, Provider) => (
          <Provider>{inner}</Provider>
        ),
        <>
          <ActivityWatcher />
          <AccountSync />
          {children}
          <AppAlertHost />
        </>,
      )}
    </>
  );
}
