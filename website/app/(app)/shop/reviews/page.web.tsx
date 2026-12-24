'use client';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { deleteReview, hideReviewAuthor, listReviews, markHelpful, type ReportReason, reportReview, type ReviewList, writeReview } from '@/clara/api/endpoints';
import { getSession } from '@/clara/api/session';
import { showAlert } from '@/clara/components/common/AppAlert';
import type { Review } from '@/clara/data/products';
import { useCatalog } from '@/clara/store/CatalogContext';
import { useAccountGate } from '@/web/hooks';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { Button, EmptyState, ICONS, PageHead } from '@/web/ui/kit';

/** The app's ReviewsScreen: rating summary, Latest / Highest rating filter, review cards, write, edit and delete your own. */
export default function ReviewsPage() {
  return (
    <AppShell>
      <Reviews />
    </AppShell>
  );
}

const FILTERS = ['Latest', 'Highest rating'] as const;
type Item = Review & { mine: boolean };
type StarBar = { stars: number; percent: string; share: number };

function Reviews() {
  const productId = useSearchParams().get('id') ?? '';
  const product = useCatalog().find(productId);
  const { signIn, createAccount } = useAccountGate();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('Latest');
  const [helpful, setHelpful] = useState<string[]>([]);
  // Reviews written in Clara, from the server. Anyone can read them; writing one needs an account.
  const [list, setList] = useState<ReviewList | null>(null);
  const [failed, setFailed] = useState(false);
  const [writing, setWriting] = useState(false);

  const apply = useCallback((next: ReviewList) => {
    setList(next);
    setHelpful(next.items.filter(item => item.helpful_by_me).map(item => item.id));
  }, []);
  const load = useCallback(() => {
    setFailed(false);
    listReviews(productId).then(apply).catch(() => setFailed(true));
  }, [productId, apply]);
  useEffect(load, [load]);

  const items: Item[] = useMemo(
    () =>
      (list?.items ?? []).map(item => {
        const [first = '', last = ''] = item.author.split(' ');
        return {
          id: item.id,
          name: item.author,
          initials: `${first[0] ?? ''}${last[0] ?? ''}`.toUpperCase(),
          rating: item.rating,
          date: new Date(item.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
          text: item.body,
          // The card adds one when the person marked it, so the count here leaves their own mark out.
          helpful: item.helpful_count - (item.helpful_by_me ? 1 : 0),
          mine: item.mine,
        };
      }),
    [list],
  );
  // Newest first; "Highest rating" keeps that order among reviews with the same stars.
  const shown = useMemo(() => (filter === 'Highest rating' ? [...items].sort((a, b) => b.rating - a.rating) : items), [filter, items]);
  const bars = product?.rating ? undefined : starBars(list?.items.map(item => item.rating) ?? []);

  const needAccount = () =>
    showAlert('Sign in to continue', 'Writing a review or marking one helpful needs a free account.', [
      { text: 'Not now', style: 'cancel' },
      { text: 'Sign in', onPress: signIn },
      { text: 'Create account', onPress: createAccount },
    ]);
  const startWriting = () => (getSession() ? setWriting(true) : needAccount());
  const addReview = (rating: number, text: string) => {
    writeReview(productId, rating, text)
      .then(next => {
        apply(next);
        setFilter('Latest');
      })
      .catch(error => showAlert('Review not posted', error instanceof Error ? error.message : 'Please try again.'));
  };
  const toggleHelpful = (review: Item) => {
    if (!getSession()) {
      needAccount();
      return;
    }
    if (review.mine) return;
    const on = !helpful.includes(review.id);
    setHelpful(current => (on ? [...current, review.id] : current.filter(id => id !== review.id)));
    markHelpful(review.id, on).catch(() => setHelpful(current => (on ? current.filter(id => id !== review.id) : [...current, review.id])));
  };
  const done = (title: string, message: string) => {
    load();
    showAlert(title, message);
  };
  const failedAction = () => showAlert('That did not work', 'Check your connection and try again.');
  const sendReport = (review: Review, reason: ReportReason) =>
    reportReview(review.id, reason)
      .then(() => done('Thanks for telling us', "We'll check this review. You won't see it again."))
      .catch(failedAction);
  const chooseReason = (review: Review) =>
    showAlert('Why are you reporting it?', undefined, [
      { text: 'Spam or advertising', onPress: () => sendReport(review, 'spam') },
      { text: 'Offensive or hateful', onPress: () => sendReport(review, 'offensive') },
      { text: 'False or misleading', onPress: () => sendReport(review, 'misleading') },
      { text: 'Something else', onPress: () => sendReport(review, 'other') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  const openReport = (review: Item) => {
    if (!getSession()) {
      showAlert('Sign in to continue', 'Reporting or hiding a review needs a free account.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Sign in', onPress: signIn },
        { text: 'Create account', onPress: createAccount },
      ]);
      return;
    }
    showAlert(`${review.name}'s review`, undefined, [
      { text: 'Report this review', onPress: () => chooseReason(review) },
      {
        text: `Hide reviews from ${review.name}`,
        onPress: () =>
          hideReviewAuthor(review.id)
            .then(() => done('Reviews hidden', `You won't see reviews from ${review.name} any more.`))
            .catch(failedAction),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };
  const removeMine = () =>
    showAlert('Delete your review?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteReview(productId).then(load).catch(() => showAlert('Review not deleted', 'Please try again.')) },
    ]);
  const hasMine = items.some(item => item.mine);

  // The store's own rating when it has one; otherwise the average of the reviews written in Clara.
  const total = product?.rating ? product.reviews.replace(/[()]/g, '') : list?.count ? String(list.count) : '';
  const average = product?.rating ? product.rating : list?.average ? list.average.toFixed(1) : '';

  return (
    <div className="c-page c-narrow">
      <PageHead eyebrow="Shop" title="Customer Reviews" back fallback={productId ? routes.product(productId) : routes.shop} />
      <div className="c-sm-reviews">
        <aside className="c-sm-reviews__side">
          <RatingSummary total={total} average={average} bars={bars} />
        </aside>
        <div className="c-sm-reviews__main">
          <div className="c-sm-filters" role="group" aria-label="Sort reviews">
            {FILTERS.map(option => (
              <button key={option} type="button" className="c-chip" aria-pressed={option === filter} onClick={() => setFilter(option)}>
                {option}
              </button>
            ))}
          </div>
          {shown.length === 0 && list && !failed ? (
            <EmptyState compact icon={ICONS.star} title="No written reviews yet" body="Be the first." action="Write a review" onAction={startWriting} />
          ) : shown.length === 0 ? (
            <p className="c-sm-none" role="status">
              {failed ? 'Reviews could not be loaded. Check your connection and open this page again.' : list ? 'No written reviews yet. Be the first.' : 'Loading reviews…'}
            </p>
          ) : (
            <ul className="c-sm-list">
              {shown.map(review => (
                <li key={review.id}>
                  <ReviewCard review={review} helpful={helpful.includes(review.id)} onToggleHelpful={() => toggleHelpful(review)} onReport={review.mine ? undefined : () => openReport(review)} />
                </li>
              ))}
            </ul>
          )}
          {shown.length === 0 && list && !failed ? null : (
          <div className="c-sm-write">
            <Button block onClick={startWriting}>
              {hasMine ? 'Edit your review' : 'Write a review'}
            </Button>
            {hasMine ? (
              <button type="button" className="c-link c-sm-delete" onClick={removeMine}>
                Delete your review
              </button>
            ) : null}
          </div>
          )}
        </div>
      </div>
      <WriteReviewDialog visible={writing} onClose={() => setWriting(false)} onSubmit={addReview} />
    </div>
  );
}

/** The 5-to-1 star breakdown of Clara's own reviews; empty when there are none. */
function starBars(ratings: number[]): StarBar[] {
  if (!ratings.length) return [];
  return [5, 4, 3, 2, 1].map(stars => {
    const share = ratings.filter(rating => rating === stars).length / ratings.length;
    return { stars, percent: `${Math.round(share * 100)}%`, share };
  });
}

const STAR_ROW = 'M7 0.9L8.7 5H13.1L9.5 7.6L10.9 12L7 9.4L3.1 12L4.5 7.6L0.9 5H5.3L7 0.9Z';

/** The app's StarRow: `filled` is how much of the row is yellow, to the tenth of a star. */
function StarRow({ count = 5, size, filled = count }: { count?: number; size: number; filled?: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const amount = Math.max(0, Math.min(count, Math.round(filled * 10) / 10));
  const width = size * count;
  const scale = size / 14;
  return (
    <svg width={width} height={size} viewBox={`0 0 ${width} ${size}`} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => {
        const share = Math.max(0, Math.min(1, amount - index));
        return (
          <g key={index} transform={`translate(${index * size} 0) scale(${scale})`}>
            {share < 1 && <path d={STAR_ROW} fill="rgba(216, 199, 185, 0.4)" />}
            {share >= 1 && <path d={STAR_ROW} fill="#FCAF23" />}
            {share > 0 && share < 1 && (
              <>
                <defs>
                  <clipPath id={`${id}-${index}`}>
                    <rect x={0} y={0} width={14 * share} height={14} />
                  </clipPath>
                </defs>
                <path d={STAR_ROW} fill="#FCAF23" clipPath={`url(#${id}-${index})`} />
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** The app's RatingSummary: five big stars, "4.5 out of 5 · 1,069 ratings" and, when known, the 5-to-1 star bars. */
function RatingSummary({ total, average, bars }: { total: string; average: string; bars?: StarBar[] }) {
  return (
    <div className="c-sm-summary">
      <div className="c-sm-summary__top">
        <span role="img" aria-label={total ? `${average} out of 5 stars` : 'No ratings yet'}>
          <StarRow size={20} filled={total ? Number(average) || 0 : 0} />
        </span>
        <p className="c-sm-summary__total">
          {total ? (
            <>
              {`${average} out of 5`} <span className="c-sm-summary__sub">{`· ${total} ${total === '1' ? 'rating' : 'ratings'}`}</span>
            </>
          ) : (
            <span className="c-sm-summary__sub">No ratings yet</span>
          )}
        </p>
      </div>
      {!bars?.length ? (
        <p className="c-sm-summary__note">{total ? 'Rating from the store where this product is sold.' : 'Be the first to rate this product.'}</p>
      ) : (
        <ul className="c-sm-bars">
          {bars.map(bar => (
            <li key={bar.stars}>
              <span>{`${bar.stars} star`}</span>
              <span className="c-sm-bars__track">
                <span className="c-sm-bars__fill" style={{ width: `${bar.share * 100}%` }} />
              </span>
              <span>{bar.percent}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The app's ReviewCard: initials, name, stars, date, comment, a "Helpful" thumbs-up and, on other people's reviews, "Report". */
function ReviewCard({ review, helpful, onToggleHelpful, onReport }: { review: Item; helpful: boolean; onToggleHelpful: () => void; onReport?: () => void }) {
  return (
    <article className="c-sm-card">
      <span className="c-sm-card__avatar" aria-hidden="true">
        {review.initials}
      </span>
      <div className="c-sm-card__body">
        <div className="c-sm-card__head">
          <p className="c-sm-card__name">{review.name}</p>
          <p className="c-sm-card__date">{review.date}</p>
        </div>
        <span role="img" aria-label={`${review.rating} out of 5 stars`}>
          <StarRow count={review.rating} size={12} />
        </span>
        <p className="c-sm-card__text">{review.text}</p>
        <div className="c-sm-card__foot">
          <button type="button" className="c-sm-helpful" aria-pressed={helpful} onClick={onToggleHelpful}>
            <svg width={12} height={12} viewBox="0 0 12 12" aria-hidden="true">
              <path
                d="M1 5.5H3V10.5H1V5.5ZM3 5.8L5.2 1.5C5.9 1.5 6.5 2.1 6.4 2.8L6.1 4.5H9.6C10.2 4.5 10.7 5.1 10.5 5.7L9.5 9.7C9.4 10.2 9 10.5 8.5 10.5H3"
                stroke={helpful ? '#9C6470' : '#161C24'}
                strokeWidth={0.9}
                strokeLinejoin="round"
                fill={helpful ? '#9C6470' : 'none'}
              />
            </svg>
            {`Helpful (${review.helpful + (helpful ? 1 : 0)})`}
          </button>
          {onReport ? (
            <button type="button" className="c-sm-report" aria-label={`Report or hide ${review.name}'s review`} onClick={onReport}>
              Report
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}

const STAR = 'M12 2L14.9 8.6L22 9.3L16.6 14L18.2 21L12 17.3L5.8 21L7.4 14L2 9.3L9.1 8.6L12 2Z';

/** The app's WriteReviewSheet: tap 1-5 stars, write a comment and submit. Both are required. */
function WriteReviewDialog({ visible, onClose, onSubmit }: { visible: boolean; onClose: () => void; onSubmit: (rating: number, text: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const ready = rating > 0 && text.trim().length > 0;
  const inputId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (visible && !dialog.open) dialog.showModal();
    if (!visible && dialog.open) dialog.close();
  }, [visible]);

  const close = () => {
    setRating(0);
    setText('');
    onClose();
  };
  const submit = () => {
    onSubmit(rating, text.trim());
    close();
  };

  return (
    <dialog
      ref={ref}
      className="c-sm-sheet"
      aria-labelledby={`${inputId}-title`}
      onCancel={event => {
        event.preventDefault();
        close();
      }}
      onClick={event => {
        if (event.target === event.currentTarget) close();
      }}>
      <div className="c-sm-sheet__inner">
        <span className="c-sm-sheet__handle" aria-hidden="true" />
        <h2 id={`${inputId}-title`} className="c-h3 c-sm-sheet__title">
          Write a review
        </h2>
        <p className="c-field__label">Your rating</p>
        <div className="c-sm-sheet__stars" role="radiogroup" aria-label="Your rating">
          {[1, 2, 3, 4, 5].map(value => (
            <button key={value} type="button" role="radio" aria-checked={value === rating} aria-label={`${value} star${value > 1 ? 's' : ''}`} onClick={() => setRating(value)}>
              <svg width={32} height={32} viewBox="0 0 24 24" aria-hidden="true">
                <path d={STAR} fill={value <= rating ? '#FCAF23' : '#EDEDEE'} />
              </svg>
            </button>
          ))}
        </div>
        <label className="c-field__label" htmlFor={inputId}>
          Your comment
        </label>
        <textarea id={inputId} className="c-textarea c-sm-sheet__input" value={text} onChange={event => setText(event.target.value)} maxLength={300} placeholder="Share what you liked or didn't like..." />
        <p className="c-small c-sm-sheet__count">{`${text.length}/300`}</p>
        <Button block onClick={submit} disabled={!ready}>
          Submit review
        </Button>
      </div>
    </dialog>
  );
}
