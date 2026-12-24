'use client';
import { KeyboardEvent, ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Icon, ICONS } from './kit';

export type DropdownOption = { value: string; content: ReactNode };

/**
 * One choice from a short list, shown closed as the chosen option (a listbox, as WAI-ARIA describes it).
 * `action` is a last row that does something instead of being chosen, such as "Add a new card".
 */
export default function Dropdown({ label, value, options, onChange, action }: { label: string; value: string; options: DropdownOption[]; onChange: (value: string) => void; action?: { content: ReactNode; onSelect: () => void } }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const rows = action ? [...options.map(o => o.value), '__action'] : options.map(o => o.value);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    list.current?.focus();
    const away = (event: PointerEvent) => !box.current?.contains(event.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  const show = () => {
    setActive(Math.max(0, rows.indexOf(value)));
    setOpen(true);
  };
  const pick = (index: number) => {
    setOpen(false);
    trigger.current?.focus();
    if (rows[index] === '__action') action?.onSelect();
    else onChange(rows[index]);
  };
  const onTriggerKey = (event: KeyboardEvent) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
      event.preventDefault();
      show();
    }
  };
  const onListKey = (event: KeyboardEvent) => {
    const move: Record<string, number> = { ArrowDown: active + 1, ArrowUp: active - 1, Home: 0, End: rows.length - 1 };
    if (event.key in move) {
      event.preventDefault();
      setActive(Math.min(rows.length - 1, Math.max(0, move[event.key])));
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      pick(active);
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') event.preventDefault();
      setOpen(false);
      if (event.key === 'Escape') trigger.current?.focus();
    }
  };
  const chosen = options.find(o => o.value === value);

  return (
    <div className={`c-dropdown${open ? ' is-open' : ''}`} ref={box}>
      <button ref={trigger} type="button" className="c-dropdown__trigger" aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-list`} aria-label={label} onClick={() => (open ? setOpen(false) : show())} onKeyDown={onTriggerKey}>
        <span className="c-dropdown__value">{chosen?.content ?? 'Choose'}</span>
        <span className="c-dropdown__chevron" aria-hidden="true">
          <Icon paths={ICONS.chevron} size={18} />
        </span>
      </button>
      {open ? (
        <ul ref={list} id={`${id}-list`} className="c-dropdown__list" role="listbox" aria-label={label} tabIndex={-1} aria-activedescendant={`${id}-${active}`} onKeyDown={onListKey}>
          {options.map((option, index) => (
            <li key={option.value} id={`${id}-${index}`} role="option" aria-selected={option.value === value} className={`c-dropdown__option${index === active ? ' is-active' : ''}`} onClick={() => pick(index)} onPointerMove={() => setActive(index)}>
              <span className="c-dropdown__value">{option.content}</span>
              {option.value === value ? <Icon paths={ICONS.check} size={18} /> : null}
            </li>
          ))}
          {action ? (
            <li id={`${id}-${options.length}`} role="option" aria-selected={false} className={`c-dropdown__option c-dropdown__action${active === options.length ? ' is-active' : ''}`} onClick={() => pick(options.length)} onPointerMove={() => setActive(options.length)}>
              {action.content}
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
