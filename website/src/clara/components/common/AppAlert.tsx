'use client';
import { useEffect, useState } from 'react';
import type { AlertButton, AlertOptions } from 'react-native';

/**
 * Clara's own popup (web version of the app's AppAlert): same `showAlert(title, message, buttons, options)` call,
 * drawn in Clara's fonts and colours. Popups opened while one is showing wait their turn.
 */
type Request = { id: number; title: string; message?: string; buttons: AlertButton[]; options?: AlertOptions };

let nextId = 1;
let queue: Request[] = [];
let listener: ((current: Request | null) => void) | null = null;
const publish = () => listener?.(queue[0] ?? null);

export function showAlert(title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions) {
  queue = [...queue, { id: nextId++, title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }], options }];
  publish();
}

function close(request: Request, button?: AlertButton) {
  queue = queue.filter(item => item.id !== request.id);
  publish();
  setTimeout(() => button?.onPress?.(), 0);
}

export function AppAlertHost() {
  const [current, setCurrent] = useState<Request | null>(queue[0] ?? null);
  useEffect(() => {
    listener = setCurrent;
    return () => {
      listener = null;
    };
  }, []);
  // Escape or a click outside closes it when there is a Cancel button or the caller allowed it, as in the app.
  const cancel = current?.buttons.find(button => button.style === 'cancel');
  const dismissible = !!current && (!!cancel || !!current.options?.cancelable);
  const dismiss = () => {
    if (current && dismissible) close(current, cancel);
  };
  useEffect(() => {
    if (!current) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  if (!current) return null;
  // Side by side only when every label is short, otherwise one per row (the app's rule). Cancel first, the main action
  // last and filled, the others outlined.
  const stacked = current.buttons.length > 2 || current.buttons.some(button => (button.text ?? '').length > SIDE_BY_SIDE_CHARS);
  const ordered = [...current.buttons].sort((a, b) => Number(b.style === 'cancel') - Number(a.style === 'cancel'));
  return (
    <div className="c-alert" role="presentation" onClick={dismiss}>
      {/* Focus goes to the card, not a button, so no focus ring shows until someone uses the keyboard. */}
      <div className="c-alert__card c-alert__card--app" role="alertdialog" aria-modal="true" aria-labelledby="c-alert-title" tabIndex={-1} ref={card => card?.focus()} onClick={e => e.stopPropagation()}>
        <h2 id="c-alert-title" className="c-alert__title">{current.title}</h2>
        {current.message ? <p className="c-alert__message">{current.message}</p> : null}
        <div className={`c-alert__buttons${stacked ? ' is-stacked' : ''}`}>
          {ordered.map((button, index) => {
            const main = index === ordered.length - 1 && button.style !== 'cancel';
            const destructive = button.style === 'destructive';
            const look = main ? (destructive ? 'c-btn--danger' : 'c-btn--primary') : destructive ? 'c-btn--danger-outline' : 'c-btn--outline';
            return (
              <button key={`${button.text}-${index}`} type="button" className={`c-btn ${look} c-alert__btn`} onClick={() => close(current, button)}>
                {button.text ?? 'OK'}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const SIDE_BY_SIDE_CHARS = 14;
