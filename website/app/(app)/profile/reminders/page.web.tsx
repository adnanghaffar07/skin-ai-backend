'use client';
import AppShell from '@/web/ui/AppShell';
import SkinPreferences from '@/web/ui/profile-more/SkinPreferences';

/** Routine and scan reminder times, from Profile > Reminders. */
export default function RemindersPage() {
  return (
    <AppShell>
      <SkinPreferences mode="reminders" />
    </AppShell>
  );
}
