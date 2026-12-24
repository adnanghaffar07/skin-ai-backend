'use client';
import Link from 'next/link';
import { ReactNode, useState } from 'react';
import type { Product } from '@/clara/data/products';
import { PLACEHOLDER } from '@/clara/catalog/fromApi';
import { images } from '@/clara/assets/images';
import { Button, Icon, ICONS, Img, srcOf, Stars } from './kit';

/** A product photo that falls back to the category placeholder when it cannot be loaded (the app's Photo component). */
export function ProductPhoto({ product, className }: { product: Product; className?: string }) {
  const [failed, setFailed] = useState(false);
  const src = srcOf(failed || !product.photo ? PLACEHOLDER[product.category] : product.photo);
  return <img src={src} alt="" className={className} loading="lazy" onError={() => setFailed(true)} />;
}

export function Heart({ liked, onToggle, className = 'c-heart' }: { liked: boolean; onToggle: () => void; className?: string }) {
  return (
    <button type="button" className={className} aria-pressed={liked} aria-label={liked ? 'Remove from wishlist' : 'Save to wishlist'} title={liked ? 'Saved to your wishlist' : 'Save to wishlist'} onClick={onToggle}>
      <svg width={16} height={16} viewBox="0 0 24 24" fill={liked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
        <path d={ICONS.heart[0]} />
      </svg>
    </button>
  );
}

/**
 * The app's ProductCard: photo with origin badge and heart, name, price, rating, and "Add to cart" ("Add to wishlist"
 * when out of stock). A paid placement is labelled Sponsored and never as a match.
 */
export function ProductCard({ product, liked, onToggleLike, onAdd, href, bestMatch }: { product: Product; liked: boolean; onToggleLike: () => void; onAdd: () => void; href?: string; bestMatch?: boolean }) {
  const out = product.inStock === false;
  const tag = out ? 'Out of stock' : product.sponsored ? 'Sponsored' : bestMatch ? 'For you' : null;
  return (
    <article className="c-pcard">
      <div className="c-pcard__photo">
        <ProductPhoto product={product} />
        {product.origin ? <span className="c-pcard__origin">{product.origin}</span> : null}
        {tag ? <span className={`c-tag c-pcard__badge${out ? ' c-tag--muted' : product.sponsored ? ' c-tag--dark' : ''}`}>{tag}</span> : null}
      </div>
      <Heart liked={liked} onToggle={onToggleLike} />
      <div className="c-pcard__body">
        {href ? (
          <Link href={href} className="c-pcard__name c-pcard__link">
            {product.name}
          </Link>
        ) : (
          <span className="c-pcard__name">{product.name}</span>
        )}
        <span>
          <span className="c-price">{product.price}</span>
          {product.was ? <span className="c-was">{product.was}</span> : null}
        </span>
        {product.rating ? <Stars value={product.rating} count={product.reviews} /> : <span className="c-rating"><small>No reviews yet</small></span>}
        <div className="c-pcard__cta">
          {out ? (
            <Button variant="outline" size="sm" block onClick={onToggleLike} aria-pressed={liked}>
              {liked ? 'Remove from wishlist' : 'Add to wishlist'}
            </Button>
          ) : (
            <Button size="sm" block onClick={onAdd}>
              Add to cart
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}

/** A section heading with an optional link on the right (Home's Section). */
export function Section({ title, link, href, onLink, children }: { title: string; link?: string; href?: string; onLink?: () => void; children: ReactNode }) {
  return (
    <section className="c-home-section">
      <div className="c-section-title">
        <h2 className="c-h3">{title}</h2>
        {link ? (
          href ? (
            <Link href={href} className="c-link">
              {link}
            </Link>
          ) : (
            <button type="button" className="c-link" onClick={onLink}>
              {link}
            </button>
          )
        ) : null}
      </div>
      {children}
    </section>
  );
}

/** The app's EmptyStateCard: shown where results will appear once there is real data. */
export function EmptyCard({ title, body, action, onAction, href }: { title: string; body: string; action?: string; onAction?: () => void; href?: string }) {
  return (
    <div className="c-card c-emptycard">
      <h3 className="c-h3">{title}</h3>
      <p className="c-body">{body}</p>
      {action ? (
        <Button href={href} onClick={onAction} size="sm">
          {action}
        </Button>
      ) : null}
    </div>
  );
}

/** Rose card with a round icon badge, eyebrow, title and body (SkinFocusCard, RitualCard header). */
export function BadgeCard({ icon, eyebrow, title, children, tone = 'rose' }: { icon: unknown; eyebrow: string; title: string; children?: ReactNode; tone?: 'rose' | 'white' }) {
  return (
    <div className={`c-badgecard c-badgecard--${tone}`}>
      <div className="c-badgecard__head">
        <span className="c-badgecard__badge">
          <Img source={icon} alt="" />
        </span>
        <div>
          <p className="c-eyebrow">{eyebrow}</p>
          <p className="c-badgecard__title">{title}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

/** The app's SkinSnapshotCard: portrait, headline, two score tiles with bars, report link and "Scan again". */
export function SnapshotCard({ photo, title, subtitle, metrics, onViewReport, scanAgainHref }: { photo: unknown; title: string; subtitle: string; metrics: { id: string; label: string; percent: number }[]; onViewReport: () => void; scanAgainHref?: string }) {
  return (
    <div className="c-snapshot">
      <Img source={photo} alt="Your latest scan photo" className="c-snapshot__photo" />
      <div className="c-snapshot__copy">
        <p className="c-snapshot__title">{title}</p>
        <p className="c-small">{subtitle}</p>
        <div className="c-snapshot__tiles">
          {metrics.map(metric => (
            <div key={metric.id} className="c-snapshot__tile">
              <span>{metric.label}</span>
              <strong>{metric.percent}%</strong>
              <span className="c-progress">
                <span style={{ width: `${metric.percent}%` }} />
              </span>
            </div>
          ))}
        </div>
        <div className="c-snapshot__links">
          <button type="button" className="c-link" onClick={onViewReport}>
            View full skin report <Icon paths={ICONS.chevron} size={12} />
          </button>
          {scanAgainHref ? (
            <Link href={scanAgainHref} className="c-btn c-btn--outline c-btn--xs c-snapshot__again">
              Scan your face
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** Seven-day column chart, today's column in rose (ProgressCard). */
export function WeekChart({ eyebrow, title, days }: { eyebrow: string; title: string; days: { day: string; tone: string; today?: boolean }[] }) {
  return (
    <div className="c-card c-week">
      <p className="c-eyebrow">{eyebrow}</p>
      <p className="c-badgecard__title">{title}</p>
      <div className="c-week__bars" role="img" aria-label={title}>
        {days.map((item, index) => (
          <div key={item.day} className="c-week__col">
            <span className={`c-week__bar c-week__bar--${item.tone}`} style={{ animationDelay: `${index * 70}ms` }} />
            <span className={item.today || item.tone === 'active' ? 'c-week__day is-active' : 'c-week__day'}>{item.day}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SummaryRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`c-row${strong ? ' c-row--total' : ''}`}>
      <span className="c-row__label">{label}</span>
      <span className="c-row__value">{value}</span>
    </div>
  );
}

export const icons = images.profileIcons;
