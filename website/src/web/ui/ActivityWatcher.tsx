'use client';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { trackScreen, watchAppOpens } from '@/clara/analytics/appActivity';

/** The app's screen names, so the Activity page counts the same screen in the apps and on the website as one. */
const SCREENS: Record<string, string> = {
  start: 'Welcome',
  'start/questions': 'Question',
  'start/profile': 'ProfilePreview',
  'sign-in': 'SignIn',
  'sign-up': 'SignUp',
  home: 'Home',
  'scan/intro': 'ScanIntro',
  'scan/consent': 'ScanConsent',
  'scan/face': 'FaceScan',
  'scan/review': 'PhotoReview',
  'scan/analysing': 'Analysing',
  shop: 'ScanResult',
  'shop/result': 'LatestScan',
  'shop/recommendations': 'Recommendations',
  'shop/product': 'ProductDetail',
  'shop/compare': 'Compare',
  'shop/reviews': 'Reviews',
  progress: 'ProgressHome',
  'progress/report': 'SkinReport',
  'progress/scan': 'ScanDetail',
  routine: 'RoutineHome',
  'routine/step': 'RoutineStep',
  cart: 'CartHome',
  'cart/checkout': 'Checkout',
  'cart/review': 'ReviewOrder',
  'cart/placed': 'OrderPlaced',
  'orders/track': 'TrackOrder',
  profile: 'ProfileHome',
  'profile/orders': 'MyOrders',
  'profile/wishlist': 'Wishlist',
  'profile/shelf': 'Shelf',
  'profile/shelf/add': 'ShelfAdd',
  'profile/details': 'PersonalDetails',
  'profile/preferences': 'SkinPreferences',
  'profile/reminders': 'Reminders',
  'profile/privacy': 'PrivacyPermissions',
  'profile/payment': 'PaymentMethods',
  'profile/addresses': 'Addresses',
  'profile/addresses/edit': 'EditAddress',
  'profile/consultations': 'ConsultationHistory',
  'profile/consultations/detail': 'ConsultationDetail',
  'profile/consultations/add': 'AddNotes',
  diary: 'Diary',
  notifications: 'Notifications',
};

/** Records visits, time spent and the pages opened (their names only), like the app does. Draws nothing. */
export default function ActivityWatcher() {
  const path = usePathname();
  useEffect(() => watchAppOpens(), []);
  useEffect(() => trackScreen(SCREENS[path.replace(/^\/|\/$/g, '')]), [path]);
  return null;
}
