import { images } from '../assets/images';

export type ProfileMenuItem = {
  id: string;
  icon: keyof typeof images.profileIcons;
  title: string;
  subtitle: string;
  route?: 'PersonalDetails' | 'SkinPreferences' | 'ConsultationHistory' | 'MyOrders' | 'Wishlist' | 'Shelf' | 'PrivacyPermissions' | 'PaymentMethods' | 'SavedAddresses';
};

/** Sample account shown on the Profile tab until sign-in and the scan API are connected. */
export const profile = {
  name: '',
  email: '',
  skinType: 'Combination',
  concerns: ['Dryness', 'Uneven tone'],
  lastScan: '16 Oct 2026',
  birthday: '14 May 1996',
  menu: [
    { id: 'personal', icon: 'personal', title: 'Personal details', subtitle: 'Name, email, birthday', route: 'PersonalDetails' },
    { id: 'orders', icon: 'orders', title: 'My Orders', subtitle: 'Track your orders', route: 'MyOrders' },
    { id: 'payment', icon: 'payment', title: 'Payment methods', subtitle: 'Your saved cards', route: 'PaymentMethods' },
    { id: 'addresses', icon: 'addresses', title: 'Saved addresses', subtitle: 'Where your orders go', route: 'SavedAddresses' },
    { id: 'wishlist', icon: 'wishlist', title: 'Wishlist', subtitle: 'Save favorites', route: 'Wishlist' },
    { id: 'shelf', icon: 'drop', title: 'My Skincare Shelf', subtitle: 'Products you already own', route: 'Shelf' },
    // Menu text, typos included, is copied from the Figma design.
    { id: 'preferences', icon: 'preferences', title: 'Skin preferences', subtitle: 'Goals and sensitivities', route: 'SkinPreferences' },
    { id: 'history', icon: 'history', title: 'Consultation history', subtitle: 'Appointments, notes and care plans', route: 'ConsultationHistory' },
    // Reminder settings (the alarms); the inbox of notifications is the bell at the top of each page.
    { id: 'notifications', icon: 'notifications', title: 'Reminders', subtitle: 'Routine and scan reminder times' },
    { id: 'appointments', icon: 'appointments', title: 'Appointments', subtitle: 'Your upcoming appointments' },
    { id: 'privacy', icon: 'privacy', title: 'Privacy & permissions', subtitle: 'Your data and camera access', route: 'PrivacyPermissions' },
  ] as ProfileMenuItem[],
};
