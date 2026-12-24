'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, useId, useState } from 'react';
import { images } from '@/clara/assets/images';
import type { Product } from '@/clara/data/products';

/** An image source from the app's modules: a bundled image (`require`), a `{ uri }` link or a plain URL. */
export function srcOf(source: unknown): string {
  if (!source) return '';
  if (typeof source === 'string') return source;
  if (typeof source === 'object') {
    const s = source as { uri?: string; src?: string; default?: unknown };
    if (s.uri) return s.uri;
    if (s.src) return s.src;
    if (s.default) return srcOf(s.default);
  }
  return '';
}

// eslint-disable-next-line @next/next/no-img-element
/** An image that swaps to `fallback` when it cannot be loaded (a store's photo that has gone, or no network). */
export function FallbackImg({ source, fallback, alt = '', ...rest }: { source: unknown; fallback: unknown; alt?: string } & React.ImgHTMLAttributes<HTMLImageElement>) {
  const [failed, setFailed] = useState(false);
  return <img src={srcOf(failed || !source ? fallback : source)} alt={alt} onError={() => setFailed(true)} {...rest} />;
}
export const Img = ({ source, alt = '', ...rest }: { source: unknown; alt?: string } & React.ImgHTMLAttributes<HTMLImageElement>) => <img src={srcOf(source)} alt={alt} {...rest} />;

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'outline' | 'soft' | 'ghost' | 'danger' | 'danger-outline'; size?: 'md' | 'sm' | 'xs'; block?: boolean; href?: string; loading?: boolean };

/** The app's PrimaryButton: a pill in Clara rose (56px on phones, 48px on desktop), outlined, soft (tonal) or ghost. */
export function Button({ variant = 'primary', size = 'md', block, href, loading, className = '', children, ...rest }: BtnProps) {
  const cls = `c-btn c-btn--${variant}${size !== 'md' ? ` c-btn--${size}` : ''}${block ? ' c-btn--block' : ''} ${className}`;
  if (href) {
    return (
      <Link href={href} className={cls} style={rest.style} aria-label={rest['aria-label']} title={rest.title}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" className={cls} aria-busy={loading || undefined} {...rest}>
      {children}
    </button>
  );
}

export function Icon({ paths, size = 24, stroke = 1.6, className }: { paths: string[]; size?: number; stroke?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {paths.map(d => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

export const ICONS = {
  back: ['M15 18l-6-6 6-6'],
  chevron: ['M9 18l6-6-6-6'],
  down: ['M6 9l6 6 6-6'],
  close: ['M18 6L6 18', 'M6 6l12 12'],
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  heart: ['M19.5 12.572L12 20l-7.5-7.428A5 5 0 1 1 12 6.006a5 5 0 1 1 7.5 6.572'],
  search: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'M21 21l-4.35-4.35'],
  edit: ['M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z', 'M14 8l3 3'],
  trash: ['M4 7h16', 'M10 11v6', 'M14 11v6', 'M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12', 'M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3'],
  plus: ['M12 5v14', 'M5 12h14'],
  minus: ['M5 12h14'],
  info: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 8h.01', 'M11 12h1v4h1'],
  sun: ['M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M12 2v2', 'M12 20v2', 'M4.93 4.93l1.41 1.41', 'M17.66 17.66l1.41 1.41', 'M2 12h2', 'M20 12h2', 'M4.93 19.07l1.41-1.41', 'M17.66 6.34l1.41-1.41'],
  moon: ['M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z'],
  bell: ['M10 5a2 2 0 1 1 4 0 7 7 0 0 1 4 6v3a4 4 0 0 0 2 3H4a4 4 0 0 0 2-3v-3a7 7 0 0 1 4-6', 'M9 17v1a3 3 0 0 0 6 0v-1'],
  sparkle: ['M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9z'],
  camera: ['M5 7h1a2 2 0 0 0 2-2 1 1 0 0 1 1-1h6a1 1 0 0 1 1 1 2 2 0 0 0 2 2h1a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2', 'M12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
  upload: ['M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2', 'M7 9l5-5 5 5', 'M12 4v12'],
  user: ['M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M6 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2'],
  mail: ['M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z', 'M3 7l9 6 9-6'],
  lock: ['M5 13a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6z', 'M11 16a1 1 0 1 0 2 0 1 1 0 0 0-2 0', 'M8 11V7a4 4 0 1 1 8 0v4'],
  eye: ['M10 12a2 2 0 1 0 4 0 2 2 0 0 0-4 0', 'M21 12c-2.4 4-5.4 6-9 6s-6.6-2-9-6c2.4-4 5.4-6 9-6s6.6 2 9 6'],
  eyeOff: ['M10.585 10.587a2 2 0 0 0 2.829 2.828', 'M16.681 16.673A8.717 8.717 0 0 1 12 18c-3.6 0-6.6-2-9-6 1.272-2.12 2.712-3.678 4.32-4.674m2.86-1.146A9.055 9.055 0 0 1 12 6c3.6 0 6.6 2 9 6-.666 1.11-1.379 2.067-2.138 2.87', 'M3 3l18 18'],
  star: ['M12 17.75l-6.172 3.245 1.179-6.873-5-4.867 6.9-1 3.086-6.253 3.086 6.253 6.9 1-5 4.867 1.179 6.873z'],
  calendar: ['M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 'M16 3v4', 'M8 3v4', 'M4 11h16'],
  bottle: ['M9 3h6v3H9z', 'M8 6h8l1.5 3v10a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2V9z', 'M9.5 13h5'],
  note: ['M6 3h8l4 4v14H6z', 'M14 3v4h4', 'M9 12h6', 'M9 16h6'],
  bag: ['M6 7h12l1 13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1L6 7z', 'M9 10V6a3 3 0 0 1 6 0v4'],
  truck: ['M5 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0', 'M15 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0', 'M5 17H3V6a1 1 0 0 1 1-1h9v12m-4 0h6m4 0h2v-6h-8m0-5h5l3 5'],
  settings: ['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z'],
  home: ['M4 11l8-7 8 7', 'M6 9.5V19a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V9.5', 'M10 20v-6h4v6'],
  briefcase: ['M5 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z', 'M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2', 'M3 12.5h18'],
  pin: ['M12 21s7-6.1 7-11.5a7 7 0 1 0-14 0C5 14.9 12 21 12 21z', 'M12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'],
  logout: ['M14 8V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2v-2', 'M9 12h12l-3-3', 'M18 15l3-3'],
};

export function BackButton({ onClick, label = 'Back', fallback }: { onClick?: () => void; label?: string; fallback?: string }) {
  const router = useRouter();
  const go = () => {
    if (onClick) return onClick();
    if (typeof window !== 'undefined' && window.history.length > 1) router.back();
    else router.push(fallback ?? '/home/');
  };
  return (
    <button type="button" className="c-icon-btn c-back" aria-label={label} onClick={go}>
      <Icon paths={ICONS.back} />
    </button>
  );
}

/**
 * The header of every page, as on Home and Scan: a small line, then the page's name. `eyebrow` is the page it belongs to,
 * or a few words about it when it is in the side bar. `back="phone"` is for pages in the side bar: they need a way back
 * only on phones, where there is no side bar. `onBack` replaces going back (to ask about unsaved changes first).
 */
export function PageHead({ eyebrow, title, back, fallback, onBack, right }: { eyebrow: string; title: string; back?: boolean | 'phone'; fallback?: string; onBack?: () => void; right?: ReactNode }) {
  return (
    <header className={`c-pagehead${back === 'phone' ? ' c-pagehead--root' : ''}`}>
      {back ? <BackButton onClick={onBack} fallback={fallback} /> : null}
      <div className="c-pagehead__text">
        <p className="c-eyebrow">{eyebrow}</p>
        <h1 className="c-pagehead__title">{title}</h1>
      </div>
      {right ? <div className="c-pagehead__right">{right}</div> : null}
    </header>
  );
}

/** One collapsible section: the title is the button, the content sits under it. The page decides which one is open. */
export function Accordion({ title, open, onToggle, children }: { title: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  const id = useId();
  return (
    <div className={`c-acc${open ? ' is-open' : ''}`}>
      <button type="button" className="c-acc__head" id={`${id}-head`} aria-expanded={open} aria-controls={`${id}-body`} onClick={onToggle}>
        {title}
        <Icon paths={ICONS.down} size={18} />
      </button>
      <div className="c-acc__body" id={`${id}-body`} role="region" aria-labelledby={`${id}-head`} hidden={!open}>
        {children}
      </div>
    </div>
  );
}

/** The app's SelectionMark: an 18px radio or checkbox drawn at the end of an option row. */
export function SelectionMark({ multiple, selected }: { multiple: boolean; selected: boolean }) {
  const fill = selected ? '#9C6470' : '#FEF8F5';
  const stroke = selected ? '#9C6470' : '#E9DDD4';
  return (
    <svg width={18} height={18} viewBox="0 0 18 18" aria-hidden="true">
      {multiple ? <rect x={0.5} y={0.5} width={17} height={17} rx={4} fill={fill} stroke={stroke} /> : <circle cx={9} cy={9} r={8.5} fill={fill} stroke={stroke} />}
      {selected ? <path d="M5.2 9.2L7.9 11.8L12.8 6.6" stroke="#fff" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null}
    </svg>
  );
}

export const displayLabel = (label: string) => label.replace(/(\$\d+)-(\$\d+)/g, '$1–$2');

export function OptionCard({ label, selected, multiple, onSelect }: { label: string; selected: boolean; multiple: boolean; onSelect: () => void }) {
  return (
    <button type="button" role={multiple ? 'checkbox' : 'radio'} aria-checked={selected} className="c-option" onClick={onSelect}>
      <span>{displayLabel(label)}</span>
      <SelectionMark multiple={multiple} selected={selected} />
    </button>
  );
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string; icon?: keyof typeof ICONS; error?: string; trailing?: ReactNode };

export function Field({ label, icon, error, trailing, id, ...rest }: FieldProps) {
  const auto = useId();
  const fieldId = id ?? auto;
  return (
    <div className="c-field">
      <label className="c-field__label" htmlFor={fieldId}>
        {label}
      </label>
      <div className={`c-field__box${error ? ' is-error' : ''}`}>
        {icon ? <Icon paths={ICONS[icon]} size={20} /> : null}
        <input id={fieldId} aria-invalid={!!error} aria-describedby={error ? `${fieldId}-err` : undefined} {...rest} />
        {trailing}
      </div>
      {error ? (
        <p className="c-field__error" id={`${fieldId}-err`}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function Blobs() {
  return (
    <div className="c-blobs" aria-hidden="true">
      <Img source={images.blobPrimary} />
      <Img source={images.blobSecondary} />
    </div>
  );
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="c-center">
      <div className="c-spinner" role="status" aria-label={label} />
    </div>
  );
}

export function Stars({ value, count }: { value: string; count?: string }) {
  if (!value) return null;
  return (
    <span className="c-rating">
      <svg width={12} height={12} viewBox="0 0 24 24" fill="#FCAF23" aria-hidden="true">
        <path d={ICONS.star[0]} />
      </svg>
      {value}
      {count ? <small>{count}</small> : null}
    </span>
  );
}

export function Price({ product }: { product: Pick<Product, 'price' | 'was'> }) {
  if (!product.price) return <span className="c-small">Price not available</span>;
  return (
    <span>
      <span className="c-price">{product.price}</span>
      {product.was ? <span className="c-was">{product.was}</span> : null}
    </span>
  );
}

export function Stepper({ value, onChange, min = 1, max = 10, label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; label: string }) {
  return (
    <div className="c-stepper" role="group" aria-label={`Quantity of ${label}`}>
      <button type="button" aria-label="One fewer" disabled={value <= min} onClick={() => onChange(value - 1)}>
        <Icon paths={ICONS.minus} size={16} />
      </button>
      <span aria-live="polite">{value}</span>
      <button type="button" aria-label="One more" disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Icon paths={ICONS.plus} size={16} />
      </button>
    </div>
  );
}

/** The design system's empty state: a round icon, a heading, one line and an optional action (a card on desktop). */
export function EmptyState({ icon, title, body, action, href, onAction, compact, children }: { icon: string[]; title: string; body?: string; action?: string; href?: string; onAction?: () => void; compact?: boolean; children?: ReactNode }) {
  return (
    <div className={compact ? 'c-empty c-empty--compact' : 'c-empty'}>
      <span className="c-empty__icon" aria-hidden="true">
        <Icon paths={icon} size={26} />
      </span>
      <h2 className="c-h3">{title}</h2>
      {body ? <p className="c-body">{body}</p> : null}
      {action ? (
        <Button href={href} onClick={onAction}>
          {action}
        </Button>
      ) : null}
      {children ? <div className="c-empty__actions">{children}</div> : null}
    </div>
  );
}
