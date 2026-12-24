'use client';
import { FormEvent, useState } from 'react';
import { rebuildPlan } from '@/clara/api/account';
import { patchMe } from '@/clara/api/endpoints';
import { clearProfilePending, markProfilePending } from '@/clara/api/pending';
import { showAlert } from '@/clara/components/common/AppAlert';
import { canadaProvinces } from '@/clara/data/canadaProvinces';
import { countryNames } from '@/clara/data/countries';
import { usStates } from '@/clara/data/usStates';
import { usePreferences } from '@/clara/store/PreferencesContext';
import { useUser } from '@/clara/store/UserContext';
import { dateKey } from '@/clara/utils/dates';
import AppShell from '@/web/ui/AppShell';
import { Button, Field, Icon, ICONS, PageHead } from '@/web/ui/kit';
import { useUnsavedChanges } from '@/web/ui/profile-more/parts';

type Errors = Partial<Record<'name' | 'state', string>>;

/** The first choice in the country list: no country saved, so the server uses the internet connection's country. */
const AUTOMATIC = 'Automatic (from your connection)';

/**
 * State/Province follows the country: a list of US states for the USA (and Automatic, as Clara is US based), Canada's
 * provinces for Canada, and a text box anywhere else (there is no list of every country's regions).
 */
const regionsFor = (country: string) => (country === 'Canada' ? canadaProvinces : !country || country === 'United States' ? usStates : null);

/** The app's PersonalDetailsScreen (the photo is changed on Profile): name, sign-in email, birthday, country, state and address. */
export default function PersonalDetailsPage() {
  return (
    <AppShell>
      <PersonalDetails />
    </AppShell>
  );
}

function PersonalDetails() {
  const saved = useUser();
  const prefs = usePreferences();
  const [name, setName] = useState(saved.name);
  const [birthday, setBirthday] = useState(saved.birthday);
  const [country, setCountry] = useState(saved.country);
  const [state, setState] = useState(saved.state);
  const [address, setAddress] = useState(saved.address);
  const [errors, setErrors] = useState<Errors>({});

  const edit = (key: keyof Errors, set: (text: string) => void) => (event: { target: { value: string } }) => {
    set(event.target.value);
    setErrors(current => ({ ...current, [key]: undefined }));
  };

  const regions = regionsFor(country);
  const chooseCountry = (next: string) => {
    // A state from the old country's list does not belong to the new one: the person picks again.
    const nextRegions = regionsFor(next);
    if (state && (nextRegions ? !nextRegions.includes(state) : regions !== null)) setState('');
    setCountry(next);
  };

  const save = () => {
    const next: Errors = {
      name: name.trim() ? undefined : 'Please enter your full name.',
      state: state.trim() ? undefined : regions ? 'Please select your state or province.' : 'Please enter your state, province or region.',
    };
    setErrors(next);
    const first = (['name', 'state'] as const).find(key => next[key]);
    if (first) {
      document.getElementById(`pm-${first}`)?.focus();
      return;
    }
    saved.update({ name: name.trim(), birthday, state: state.trim(), address: address.trim(), country });
    // The AI allows for the local weather, so a new country builds the plan again.
    if (country !== saved.country) rebuildPlan(prefs.goals, prefs.sensitivities, undefined, country);
    // Kept on the phone first; the server copy follows.
    patchMe({ display_name: name.trim(), ...(birthday ? { birth_date: birthday } : {}), ...(state.trim() ? { state_province: state.trim() } : {}), ...(address.trim() ? { address_line: address.trim() } : {}) })
      .then(() => clearProfilePending())
      .catch(error => {
        markProfilePending();
        showAlert('Saved on this device', error instanceof Error ? `${error.message} Your details will be sent when you are back online.` : 'Your details will be sent when you are back online.');
      });
    leave();
  };
  const changed = name !== saved.name || birthday !== saved.birthday || state !== saved.state || address !== saved.address || country !== saved.country;
  const { leave, back } = useUnsavedChanges(changed, save);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save();
  };


  return (
    <form className="c-page c-pm-detailspage" onSubmit={submit} noValidate>
      <PageHead eyebrow="Profile" title="Personal details" back onBack={back} />
      <div className="c-pm-details c-pm-details--form">
        <section className="c-pm-info" aria-labelledby="pm-info-title">
          <h2 className="c-pm-info__title" id="pm-info-title">
            Personal information
          </h2>
        <div className="c-pm-fields">
          <Field id="pm-name" label="Full name" icon="user" value={name} onChange={edit('name', setName)} autoCapitalize="words" autoComplete="name" error={errors.name} />
          <div className="c-pm-email">
            <Field label="Email address" icon="mail" value={saved.email} placeholder="Not signed in" readOnly />
            {/* The sign-in email belongs to the account and is not changed here. */}
            {saved.email ? <p className="c-pm-email__note">This is the email you sign in with.</p> : null}
          </div>
          <Field id="pm-birthday" className={birthday ? undefined : 'is-empty'} label="Date of birth" type="date" value={birthday} max={dateKey(new Date())} onChange={event => setBirthday(event.target.value)} placeholder="Select date of birth" />
          <div className="c-field">
            <label className="c-field__label" htmlFor="pm-country">
              Country
            </label>
            <div className="c-field__box">
              <select id="pm-country" value={country || AUTOMATIC} onChange={event => chooseCountry(event.target.value === AUTOMATIC ? '' : event.target.value)}>
                {[AUTOMATIC, ...countryNames].map(option => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
              <Icon paths={ICONS.down} size={18} />
            </div>
          </div>
          {regions ? (
            <div className="c-field">
              <label className="c-field__label" htmlFor="pm-state">
                State/Province
              </label>
              <div className={`c-field__box${errors.state ? ' is-error' : ''}`}>
                <select id="pm-state" value={state} onChange={edit('state', setState)} aria-invalid={!!errors.state} aria-describedby={errors.state ? 'pm-state-err' : undefined}>
                  <option value="">Select state or province</option>
                  {regions.map(option => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
                <Icon paths={ICONS.down} size={18} />
              </div>
              {errors.state ? (
                <p className="c-field__error" id="pm-state-err">
                  {errors.state}
                </p>
              ) : null}
            </div>
          ) : (
            <Field id="pm-state" label="State/Province/Region" value={state} onChange={edit('state', setState)} placeholder="Enter your state, province or region" autoCapitalize="words" error={errors.state} />
          )}
          <div className="c-field c-pm-wide">
            <label className="c-field__label" htmlFor="pm-address">
              Your address
            </label>
            <textarea id="pm-address" className="c-textarea c-pm-address" rows={4} value={address} onChange={event => setAddress(event.target.value)} placeholder="Enter your address" autoComplete="street-address" />
          </div>
          <div className="c-pm-info__actions">
            <Button type="submit" className="c-pm-save" disabled={!changed}>
              Save changes
            </Button>
          </div>
        </div>
        </section>
      </div>
    </form>
  );
}
