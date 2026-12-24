'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { track } from '@/clara/analytics/track';
import { ApiError } from '@/clara/api/errors';
import { DiaryEntry, DiaryEntryInput, DiaryReaction, deleteDiaryEntry, listDiary, saveDiaryEntry } from '@/clara/api/endpoints';
import { showAlert } from '@/clara/components/common/AppAlert';
import { dateKey, parseKey } from '@/clara/utils/dates';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { DayPicker } from '@/web/ui/DayPicker';
import { Button, Icon, ICONS, PageHead, Spinner } from '@/web/ui/kit';

const FEELS = [
  { value: 1, label: 'Very sore' },
  { value: 2, label: 'Uneasy' },
  { value: 3, label: 'Okay' },
  { value: 4, label: 'Good' },
  { value: 5, label: 'Great' },
];
/** The questionnaire's concern codes, plus two that come and go day to day. */
const CONCERNS = [
  { code: 'acne_breakouts', label: 'Breakouts' },
  { code: 'dryness_dehydration', label: 'Dryness' },
  { code: 'oiliness', label: 'Oiliness' },
  { code: 'redness_sensitivity', label: 'Redness' },
  { code: 'itching', label: 'Itching' },
  { code: 'uneven_texture', label: 'Texture' },
  { code: 'dark_spots', label: 'Dark spots' },
  { code: 'fine_lines', label: 'Fine lines' },
];
const REACTIONS: { value: DiaryReaction; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'mild', label: 'Mild' },
  { value: 'severe', label: 'Severe' },
];
const HISTORY_DAYS = 14;
/** How far back the date picker reaches. */
const PICK_DAYS = 365;
const monthOf = (day: string) => day.slice(0, 7);
/** The latest days at the top: the list scrolls inside its card. */
const newestFirst = (list: DiaryEntry[]) => [...list].sort((a, b) => b.date.localeCompare(a.date));
const LEVELS = [
  { value: 1, label: 'Mild' },
  { value: 2, label: 'Moderate' },
  { value: 3, label: 'Strong' },
];
const SEVERE_ADVICE =
  'Stop using any new or recently changed product. If you have swelling, blistering, burning that does not ease, or trouble breathing, get medical help now. Otherwise, please see a doctor or dermatologist before using it again.';

const EMPTY: DiaryEntryInput = {
  skin_feel: null,
  concerns: [],
  concern_levels: {},
  morning_routine_done: null,
  evening_routine_done: null,
  new_products: null,
  reaction: null,
  reaction_note: null,
  notes: null,
};

const addDays = (key: string, days: number) => {
  const date = parseKey(key);
  date.setDate(date.getDate() + days);
  return dateKey(date);
};
const dayLabel = (key: string, today: string) =>
  key === today
    ? 'Today'
    : key === addDays(today, -1)
      ? 'Yesterday'
      : `${parseKey(key).toLocaleDateString('en-US', { weekday: 'long' })}, ${parseKey(key).getDate()} ${parseKey(key).toLocaleDateString('en-US', { month: 'short' })}`;
const toInput = (entry: DiaryEntry): DiaryEntryInput => ({
  skin_feel: entry.skin_feel,
  concerns: entry.concerns ?? [],
  concern_levels: entry.concern_levels ?? {},
  morning_routine_done: entry.morning_routine_done,
  evening_routine_done: entry.evening_routine_done,
  new_products: entry.new_products,
  reaction: entry.reaction,
  reaction_note: entry.reaction_note,
  notes: entry.notes,
});

function Chip({ label, selected, onPress, tone }: { label: string; selected: boolean; onPress: () => void; tone?: 'danger' }) {
  return (
    <button type="button" role="checkbox" aria-checked={selected} onClick={onPress} className={`c-diary-chip${selected ? (tone === 'danger' ? ' is-danger' : ' is-on') : ''}`}>
      {label}
    </button>
  );
}

/** The app's DiaryScreen: how the skin feels, what bothered it, routine, new products, reactions and notes. */
export default function DiaryPage() {
  return (
    <AppShell>
      <Diary />
    </AppShell>
  );
}

function Diary() {
  const router = useRouter();
  const today = dateKey(new Date());
  const [date, setDate] = useState(today);
  const [entries, setEntries] = useState<DiaryEntry[]>([]);
  const [form, setForm] = useState<DiaryEntryInput>(EMPTY);
  const [months, setMonths] = useState<Record<string, 'loading' | 'ready' | 'failed'>>({});
  const requested = useRef(new Set<string>());
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const [problemText, setProblemText] = useState<string | null>(null);

  const historyStart = addDays(today, -(HISTORY_DAYS - 1));
  // The form waits for its own day's month: shown sooner, a blank form could be saved over an entry already there.
  const needed = [...new Set([monthOf(date), monthOf(historyStart), monthOf(today)])];
  const failed = needed.some(month => months[month] === 'failed');
  const loading = !failed && needed.some(month => months[month] !== 'ready');
  const error = failed ? problemText : null;

  const saved = entries.find(entry => entry.date === date);
  const set = <K extends keyof DiaryEntryInput>(key: K, value: DiaryEntryInput[K]) => setForm(current => ({ ...current, [key]: value }));
  const goBack = () => (window.history.length > 1 ? router.back() : router.push(routes.home));

  // Entries are loaded a month at a time, as the days or the calendar reach them (the server gives 92 days at most).
  const loadMonth = useCallback(async (month: string) => {
    if (requested.current.has(month)) return;
    requested.current.add(month);
    setMonths(current => ({ ...current, [month]: 'loading' }));
    try {
      const [year, number] = month.split('-').map(Number);
      const reply = await listDiary(`${month}-01`, dateKey(new Date(year, number, 0)));
      const items = Array.isArray(reply?.items) ? reply.items : [];
      setEntries(list => newestFirst([...items, ...list.filter(entry => monthOf(entry.date) !== month)]));
      setMonths(current => ({ ...current, [month]: 'ready' }));
    } catch (problem) {
      requested.current.delete(month);
      setMonths(current => ({ ...current, [month]: 'failed' }));
      // The raw server text ("Cannot GET ...") means nothing to a person; only a lost connection gets its own wording.
      setProblemText(problem instanceof ApiError && problem.isNetwork ? problem.message : 'Your diary could not be loaded. Please try again in a moment.');
    }
  }, []);
  const neededKey = needed.join(' ');
  const load = useCallback(() => neededKey.split(' ').forEach(loadMonth), [neededKey, loadMonth]);

  useEffect(() => {
    load();
  }, [load]);

  // Switching day shows that day's saved entry, or a blank one. Another month arriving (looking around in the calendar)
  // leaves what is being typed alone.
  useEffect(() => {
    setForm(saved ? toInput(saved) : EMPTY);
  }, [date, saved]);

  const save = async () => {
    setBusy(true);
    try {
      const entry = await saveDiaryEntry(date, form);
      track('first_diary_entry');
      setEntries(list => newestFirst([entry, ...list.filter(item => item.date !== date)]));
      if (entry.advice) {
        showAlert('Please look after this reaction', entry.advice, [{ text: 'OK', onPress: goBack }]);
      } else {
        goBack();
      }
    } catch (problem) {
      showAlert('Not saved', problem instanceof ApiError ? problem.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const remove = () =>
    showAlert('Delete this entry?', `${dayLabel(date, today)}'s diary entry will be removed.`, [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteDiaryEntry(date);
            setEntries(list => list.filter(item => item.date !== date));
          } catch (problem) {
            showAlert('Not deleted', problem instanceof ApiError ? problem.message : 'Please try again.');
          }
        },
      },
    ]);

  const oldest = addDays(today, -(PICK_DAYS - 1));
  const recent = entries.filter(entry => entry.date >= historyStart);
  const empty = JSON.stringify(form) === JSON.stringify(EMPTY);

  return (
    <div className="c-page c-diary">
      <PageHead eyebrow="How your skin feels" title="Skin diary" back="phone" fallback={routes.home} />
      <div className="c-diary-day">
        <button type="button" className="c-icon-btn" aria-label="Previous day" disabled={date <= oldest} onClick={() => setDate(addDays(date, -1))}>
          <Icon paths={ICONS.back} size={22} />
        </button>
        <div className="c-diary-day__text" aria-live="polite">
          <button type="button" className="c-diary-day__pick" aria-haspopup="dialog" aria-expanded={picking} onClick={() => setPicking(open => !open)}>
            <span className="c-diary-day__label">{dayLabel(date, today)}</span>
            <Icon paths={ICONS.calendar} size={18} />
          </button>
          <p className="c-diary-day__sub">{saved ? 'Saved' : 'Not written yet'}</p>
          {picking ? (
            <DayPicker
              value={date}
              min={oldest}
              max={today}
              marked={new Set(entries.map(entry => entry.date))}
              onPick={day => {
                setDate(day);
                setPicking(false);
              }}
              onMonth={loadMonth}
              onClose={() => setPicking(false)}
            />
          ) : null}
        </div>
        <button type="button" className="c-icon-btn" aria-label="Next day" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}>
          <Icon paths={ICONS.chevron} size={22} />
        </button>
      </div>

      {loading ? <Spinner label="Loading your diary" /> : null}
      {error ? (
        <div className="c-diary-error">
          <p className="c-body">{error}</p>
          <Button variant="outline" onClick={load}>
            Try again
          </Button>
        </div>
      ) : null}

      {!loading && !error ? (
        <div className="c-two c-diary-grid">
          <div className="c-diary-form">
            <h2 className="c-diary-heading">How does your skin feel?</h2>
            <div className="c-diary-chips">
              {FEELS.map(feel => (
                <Chip key={feel.value} label={feel.label} selected={form.skin_feel === feel.value} onPress={() => set('skin_feel', form.skin_feel === feel.value ? null : feel.value)} />
              ))}
            </div>

            <h2 className="c-diary-heading">Anything bothering it?</h2>
            <div className="c-diary-chips">
              {CONCERNS.map(concern => (
                <Chip
                  key={concern.code}
                  label={concern.label}
                  selected={form.concerns.includes(concern.code)}
                  onPress={() => set('concerns', form.concerns.includes(concern.code) ? form.concerns.filter(code => code !== concern.code) : [...form.concerns, concern.code])}
                />
              ))}
            </div>
            {/* How bad each ticked concern is. */}
            {form.concerns.map(code => (
              <div key={code} className="c-diary-level">
                <p className="c-diary-level__label">{CONCERNS.find(concern => concern.code === code)?.label ?? code}</p>
                <div className="c-diary-chips">
                  {LEVELS.map(level => (
                    <Chip
                      key={level.value}
                      label={level.label}
                      selected={form.concern_levels[code] === level.value}
                      onPress={() => {
                        const next = { ...form.concern_levels };
                        if (next[code] === level.value) delete next[code];
                        else next[code] = level.value;
                        set('concern_levels', next);
                      }}
                    />
                  ))}
                </div>
              </div>
            ))}

            <h2 className="c-diary-heading">Routine</h2>
            <div className="c-diary-chips">
              <Chip label="Morning done" selected={form.morning_routine_done === true} onPress={() => set('morning_routine_done', form.morning_routine_done ? null : true)} />
              <Chip label="Evening done" selected={form.evening_routine_done === true} onPress={() => set('evening_routine_done', form.evening_routine_done ? null : true)} />
            </div>

            <h2 className="c-diary-heading">
              <label htmlFor="c-diary-new">New products</label>
            </h2>
            <input
              id="c-diary-new"
              className="c-diary-input"
              value={form.new_products ?? ''}
              onChange={event => set('new_products', event.target.value || null)}
              placeholder="Anything new you started using?"
              maxLength={300}
            />

            <h2 className="c-diary-heading">Any reaction?</h2>
            <div className="c-diary-chips">
              {REACTIONS.map(reaction => (
                <Chip
                  key={reaction.value}
                  label={reaction.label}
                  tone={reaction.value === 'severe' ? 'danger' : undefined}
                  selected={form.reaction === reaction.value}
                  onPress={() => set('reaction', form.reaction === reaction.value ? null : reaction.value)}
                />
              ))}
            </div>
            {form.reaction === 'mild' || form.reaction === 'severe' ? (
              <input
                aria-label="Reaction details"
                className="c-diary-input c-diary-input--note"
                value={form.reaction_note ?? ''}
                onChange={event => set('reaction_note', event.target.value || null)}
                placeholder="What happened, and after which product?"
                maxLength={500}
              />
            ) : null}
            {form.reaction === 'severe' ? (
              <div className="c-diary-advice" role="alert">
                <p className="c-diary-advice__title">Please look after this reaction</p>
                <p className="c-diary-advice__body">{SEVERE_ADVICE}</p>
              </div>
            ) : null}

            <h2 className="c-diary-heading">
              <label htmlFor="c-diary-notes">Notes</label>
            </h2>
            <textarea
              id="c-diary-notes"
              className="c-textarea"
              value={form.notes ?? ''}
              onChange={event => set('notes', event.target.value || null)}
              placeholder="Sleep, stress, weather, anything you noticed..."
              maxLength={1000}
            />

            <div className="c-diary-actions">
              {saved ? (
                <button type="button" className="c-diary-delete" onClick={remove}>
                  Delete this entry
                </button>
              ) : null}
              <Button block className="c-diary-save" disabled={busy || (empty && !saved)} loading={busy} onClick={save}>
                {busy ? 'Saving…' : saved ? 'Save changes' : 'Save entry'}
              </Button>
            </div>
          </div>

          <div className="c-sticky c-diary-side">
            <h2 className="c-diary-heading c-diary-heading--history">Last {HISTORY_DAYS} days</h2>
            {recent.length === 0 ? (
              <div className="c-diary-none">
                <span className="c-diary-none__icon" aria-hidden="true">
                  <Icon paths={ICONS.sparkle} size={20} />
                </span>
                <p className="c-body">No entries yet. Your first one will show here.</p>
              </div>
            ) : null}
            {recent.length ? (
              <div className="c-diary-list">
                {recent.map(entry => (
                  <button key={entry.date} type="button" aria-pressed={entry.date === date} onClick={() => setDate(entry.date)} className={`c-diary-history${entry.date === date ? ' is-on' : ''}`}>
                    <span className="c-diary-history__day">{dayLabel(entry.date, today)}</span>
                    <span className="c-diary-history__meta">
                      {[
                        // A value from the server outside 1-5 is left out rather than crashing the page.
                        FEELS.find(feel => feel.value === entry.skin_feel)?.label ?? null,
                        ...(entry.concerns ?? []).map(code => {
                          const label = CONCERNS.find(concern => concern.code === code)?.label ?? code;
                          const level = LEVELS.find(item => item.value === entry.concern_levels?.[code]);
                          return level ? `${label} (${level.label.toLowerCase()})` : label;
                        }),
                        entry.reaction && entry.reaction !== 'none' ? `${REACTIONS.find(item => item.value === entry.reaction)?.label ?? entry.reaction} reaction` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Notes only'}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
