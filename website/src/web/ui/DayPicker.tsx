'use client';
import { KeyboardEvent, useEffect, useRef, useState } from 'react';
import { dateKey, parseKey } from '@/clara/utils/dates';
import { Icon, ICONS } from './kit';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const shift = (key: string, days: number) => {
  const d = parseKey(key);
  d.setDate(d.getDate() + days);
  return dateKey(d);
};
const monthOf = (key: string) => key.slice(0, 7);

/**
 * A month calendar for picking one day between `min` and `max` (dates as yyyy-mm-dd). Days in `marked` get a dot.
 * Arrow keys move by day and week, Page Up/Down by month, Enter picks, Escape closes.
 */
export function DayPicker({ value, min, max, marked, onPick, onMonth, onClose }: { value: string; min: string; max: string; marked: Set<string>; onPick: (day: string) => void; onMonth?: (month: string) => void; onClose: () => void }) {
  const [focus, setFocus] = useState(value);
  const [month, setMonth] = useState(monthOf(value));
  const root = useRef<HTMLDivElement>(null);
  const clamp = (key: string) => (key < min ? min : key > max ? max : key);

  useEffect(() => {
    root.current?.querySelector<HTMLElement>(`[data-day="${focus}"]`)?.focus();
  }, [focus, month]);
  useEffect(() => {
    const away = (event: PointerEvent) => !root.current?.contains(event.target as Node) && onClose();
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [onClose]);

  // The page loads the entries of the month being looked at.
  useEffect(() => {
    onMonth?.(month);
  }, [month, onMonth]);

  const move = (to: string) => {
    const next = clamp(to);
    setFocus(next);
    setMonth(monthOf(next));
  };
  const onKey = (event: KeyboardEvent) => {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, PageUp: -30, PageDown: 30 };
    if (event.key in steps) {
      event.preventDefault();
      move(shift(focus, steps[event.key]));
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
  };

  const first = parseKey(`${month}-01`);
  const lead = (first.getDay() + 6) % 7; // Monday first
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
  const prevMonth = shift(`${month}-01`, -1);
  const nextMonth = shift(`${month}-${String(days).padStart(2, '0')}`, 1);
  const title = first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  return (
    <div ref={root} className="c-daypicker" role="dialog" aria-label="Choose a day" onKeyDown={onKey}>
      <div className="c-daypicker__head">
        <button type="button" className="c-icon-btn" aria-label="Previous month" disabled={prevMonth < min} onClick={() => setMonth(monthOf(prevMonth))}>
          <Icon paths={ICONS.back} size={18} />
        </button>
        <p className="c-daypicker__title" aria-live="polite">
          {title}
        </p>
        <button type="button" className="c-icon-btn" aria-label="Next month" disabled={nextMonth > max} onClick={() => setMonth(monthOf(nextMonth))}>
          <Icon paths={ICONS.chevron} size={18} />
        </button>
      </div>
      <div className="c-daypicker__grid" role="grid">
        {WEEKDAYS.map(day => (
          <span key={day} className="c-daypicker__wd" aria-hidden="true">
            {day}
          </span>
        ))}
        {cells.map((day, i) =>
          day ? (
            <button
              key={day}
              type="button"
              data-day={day}
              tabIndex={day === focus ? 0 : -1}
              disabled={day < min || day > max}
              aria-pressed={day === value}
              aria-label={`${parseKey(day).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}${marked.has(day) ? ', has an entry' : ''}`}
              className={`c-daypicker__day${day === value ? ' is-on' : ''}${day === max ? ' is-today' : ''}${marked.has(day) ? ' has-entry' : ''}`}
              onClick={() => onPick(day)}
            >
              {Number(day.slice(8))}
            </button>
          ) : (
            <span key={`blank-${i}`} />
          ),
        )}
      </div>
    </div>
  );
}
