'use client';
import AppShell from '@/web/ui/AppShell';
import SkinPreferences from '@/web/ui/profile-more/SkinPreferences';

/** The app's SkinPreferencesScreen: skin goals and sensitivities. */
export default function SkinPreferencesPage() {
  return (
    <AppShell>
      <SkinPreferences mode="preferences" />
    </AppShell>
  );
}
