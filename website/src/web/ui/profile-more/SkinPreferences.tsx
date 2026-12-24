'use client';
import { useEffect, useState } from 'react';
import { rebuildPlan } from '@/clara/api/account';
import { putPreferences } from '@/clara/api/endpoints';
import { toServerCode } from '@/clara/api/onboardingMap';
import { getSession } from '@/clara/api/session';
import { images } from '@/clara/assets/images';
import { showAlert } from '@/clara/components/common/AppAlert';
import { Preference, Reminder, sensitivities, skinGoals } from '@/clara/data/skinPreferences';
import { usePreferences } from '@/clara/store/PreferencesContext';
import { useReminders } from '@/clara/store/RemindersContext';
import { askNotificationPermission, notificationPermission } from '@/clara/native/alarm';
import { Button, Img, PageHead } from '@/web/ui/kit';
import { useUnsavedChanges } from '@/web/ui/profile-more/parts';

const toggled = (list: string[], id: string) => (list.includes(id) ? list.filter(item => item !== id) : [...list, id]);
const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every(item => b.includes(item));

const CHIP_ICONS = { drop: images.profileIcons.drop, leaf: images.profileIcons.leaf, sparkles: images.profileIcons.sparkles };
const REMINDER_ICONS = { sun: images.profileIcons.sun, moon: images.profileIcons.moon, calendar: images.profileIcons.calendarAlt };


/** The app's PreferenceChip: icon, label and a filled tick (selected) or empty ring. */
function PreferenceChip({ item, selected, onToggle }: { item: Preference; selected: boolean; onToggle: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={selected} className="c-pm-chip" onClick={onToggle}>
      {item.icon === 'circles' ? (
        // Three overlapping bubbles, drawn here because the "Clearer skin" icon has not been exported yet.
        <svg width={18} height={18} viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.5} className="c-pm-chip__icon">
          <circle cx={9} cy={5} r={3.6} />
          <circle cx={5} cy={12.5} r={3.6} />
          <circle cx={13} cy={13.5} r={2.6} />
        </svg>
      ) : (
        <Img source={CHIP_ICONS[item.icon]} className="c-pm-chip__icon" />
      )}
      <span className="c-pm-chip__label">{item.label}</span>
      {selected ? <Img source={images.profileIcons.radioSelected} className="c-pm-chip__mark" /> : <span className="c-pm-chip__mark c-pm-chip__ring" />}
    </button>
  );
}

/** The app's ReminderRow: round icon badge, title, time and an on/off switch. */
function ReminderRow({ reminder, enabled, note, onToggle }: { reminder: Reminder; enabled: boolean; note?: string; onToggle: (value: boolean) => void }) {
  return (
    <div className="c-pm-reminder">
      <span className="c-pm-reminder__badge">
        <Img source={REMINDER_ICONS[reminder.icon]} />
      </span>
      <span className="c-pm-reminder__text">
        <strong>{reminder.title}</strong>
        <span className="c-small">{note ?? reminder.time}</span>
      </span>
      <button type="button" role="switch" aria-checked={enabled} aria-label={reminder.title} className="c-pm-switch" onClick={() => onToggle(!enabled)}>
        <span />
      </button>
    </div>
  );
}

/**
 * The app's SkinPreferencesScreen, shown on the web as two pages: skin goals and sensitivities, and reminders.
 * Each page saves only what it shows.
 */
export default function SkinPreferences({ mode }: { mode: 'preferences' | 'reminders' }) {
  const forPrefs = mode === 'preferences';
  // Starts from what was saved, or from what the questionnaire answers point to; Save keeps the choice and the app uses it.
  const prefs = usePreferences();
  const [goals, setGoals] = useState(prefs.goals);
  const [sensitive, setSensitive] = useState(prefs.sensitivities);
  const { isOn, setOn, skipToday, isSkippedToday, shown } = useReminders();
  // Reminder switches are a draft like the goals and sensitivities: nothing changes until Save. 'skip' is "off just for today".
  type ReminderState = 'on' | 'off' | 'skip';
  const savedState = (id: string): ReminderState => (!isOn(id) ? 'off' : isSkippedToday(id) ? 'skip' : 'on');
  const [draft, setDraft] = useState<Record<string, ReminderState>>({});
  const stateOf = (id: string) => draft[id] ?? savedState(id);
  const setReminder = (id: string, value: ReminderState) => setDraft(current => ({ ...current, [id]: value }));
  const remindersChanged = shown.some(item => stateOf(item.id) !== savedState(item.id));

  // The app's note when reminders are on but notifications are off. In a browser, notifications are allowed per site.
  const [permission, setPermission] = useState<ReturnType<typeof notificationPermission>>('granted');
  useEffect(() => {
    const check = () => setPermission(notificationPermission());
    check();
    window.addEventListener('focus', check);
    return () => window.removeEventListener('focus', check);
  }, []);
  const anyOn = shown.some(item => stateOf(item.id) !== 'off');
  const turnOnNotifications = async () => {
    if (permission === 'default') {
      await askNotificationPermission();
      setPermission(notificationPermission());
    } else if (permission === 'denied') {
      showAlert('Notifications are blocked', 'Your browser is blocking Clara’s notifications. Allow them in the site settings (the icon beside the address bar), then come back to this page.');
    } else {
      showAlert('Notifications are not available', 'This browser cannot show notifications. Reminders still show on the page while Clara is open.');
    }
  };

  // Switching a daily reminder off asks whether it is for today only or for good; the weekly check-in just turns off.
  const toggleReminder = (item: Reminder, value: boolean) => {
    if (value || item.on) {
      setReminder(item.id, value ? 'on' : 'off');
      return;
    }
    showAlert(`Turn off ${item.title.toLowerCase()} reminder?`, 'Skip it just for today, or turn it off until you switch it back on.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Just for today', onPress: () => setReminder(item.id, 'skip') },
      { text: 'Turn off', style: 'destructive', onPress: () => setReminder(item.id, 'off') },
    ]);
  };

  const save = () => {
    if (!forPrefs) {
      for (const item of shown) {
      const next = stateOf(item.id);
      if (next !== savedState(item.id)) {
        if (next === 'skip') skipToday(item.id);
        else setOn(item.id, next === 'on');
      }
      }
      leave();
      return;
    }
    prefs.save(goals, sensitive);
    // A guest's choices stay on this phone and go to the server with the account at sign-up.
    (getSession()
      ? putPreferences({ goal_codes: goals.map(toServerCode), avoid_codes: sensitive.map(toServerCode) })
          // The server's plan is built from the goals and avoided ingredients, so build it again with the new ones.
          .then(() => rebuildPlan(goals, sensitive))
      : Promise.resolve()
    ).catch(error => {
      showAlert('Saved on this device', error instanceof Error ? `${error.message} Your choices will be sent the next time you save.` : 'Your choices will be sent the next time you save.');
    });
    leave();
  };
  const { leave, back } = useUnsavedChanges(forPrefs ? !sameSet(goals, prefs.goals) || !sameSet(sensitive, prefs.sensitivities) : remindersChanged, save);

  return (
    <div className="c-page c-narrow">
      <PageHead eyebrow="Profile" title={forPrefs ? 'Skin preferences' : 'Reminders'} back onBack={back} />
      {forPrefs ? (
        <div className="c-pm-prefs__choices">
          <section className="c-pm-block">
            <h2 className="c-h3">Your skin goals</h2>
            <div className="c-pm-chips">
              {skinGoals.map(item => (
                <PreferenceChip key={item.id} item={item} selected={goals.includes(item.id)} onToggle={() => setGoals(list => toggled(list, item.id))} />
              ))}
            </div>
          </section>
          <section className="c-pm-block">
            <h2 className="c-h3">Sensitivities</h2>
            <div className="c-pm-chips">
              {sensitivities.map(item => (
                <PreferenceChip key={item.id} item={item} selected={sensitive.includes(item.id)} onToggle={() => setSensitive(list => toggled(list, item.id))} />
              ))}
            </div>
          </section>
          <Button onClick={save} className="c-pm-save">
            Save preferences
          </Button>
        </div>
      ) : (
        <section className="c-pm-block c-pm-prefs__reminders">
          <p className="c-body">Choose when Clara reminds you about your routine and your next scan.</p>
          <div className="c-pm-reminders">
            {shown.map(item => (
              <ReminderRow
                key={item.id}
                reminder={item}
                enabled={stateOf(item.id) === 'on'}
                note={stateOf(item.id) === 'skip' ? `Off today · back tomorrow, ${item.time}` : undefined}
                onToggle={value => toggleReminder(item, value)}
              />
            ))}
          </div>
          {anyOn && permission !== 'granted' ? (
            <p className="c-pm-note" role="status">
              {permission === 'unsupported' ? 'This browser cannot show notifications, so reminders show on the page while Clara is open. ' : 'Notifications are off for Clara, so reminders cannot ring. '}
              {permission !== 'unsupported' ? (
                <button type="button" className="c-link" onClick={turnOnNotifications}>
                  Turn on notifications
                </button>
              ) : null}
            </p>
          ) : null}
          {anyOn && permission === 'granted' ? <p className="c-small c-pm-fine">Reminders ring while Clara is open in a browser tab.</p> : null}
          <Button onClick={save} className="c-pm-save">
            Save reminders
          </Button>
        </section>
      )}
    </div>
  );
}
