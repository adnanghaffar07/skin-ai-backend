'use client';
import Link from 'next/link';
import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { images } from '@/clara/assets/images';
import { photoNoteWith, RETAKE_ADVICE, retakeSentences } from '@/clara/analysis/aiPhotoIssues';
import { findingFor, NOTHING_STANDS_OUT, photoFindings } from '@/clara/analysis/present';
import { shortReason } from '@/clara/analysis/safetyText';
import { assessedList, iconOf, isFound, scanCards, unseenLine } from '@/clara/analysis/scanCards';
import { nameOf } from '@/clara/analysis/scanResults';
import type { PlanWellness, ScanResult } from '@/clara/api/endpoints';
import { MetricIconName, metricIcons } from '@/clara/components/home/metricIcons';
import type { Product } from '@/clara/data/products';
import type { Recommendation } from '@/clara/data/recommendations';
import { usePlanIsForNewest, useScanAi, useScanPhotoIssues } from '@/clara/hooks/useFindings';
import { useScan } from '@/clara/hooks/useScan';
import { recommend, withAiFindings, type Readings } from '@/clara/profile/recommend';
import type { Concern } from '@/clara/profile/skinProfile';
import { useRoutinePlan } from '@/clara/profile/useRoutinePlan';
import { useSkinProfile } from '@/clara/profile/useSkinProfile';
import { useCart } from '@/clara/store/CartContext';
import { useCatalog } from '@/clara/store/CatalogContext';
import { usePlan } from '@/clara/store/PlanContext';
import { useScans } from '@/clara/store/ScansContext';
import { useWishlist } from '@/clara/store/WishlistContext';
import { routes } from '@/web/routes';
import { ProductCard, ProductPhoto } from '@/web/ui/cards';
import { Button, Icon, ICONS, Img } from '@/web/ui/kit';

/** "View full AI analysis" opens the Recommendations screen for that scan (built at /shop/recommendations/?scanId=). */
export const recommendationsFor = (scanId: string) => `${routes.recommendations}?scanId=${encodeURIComponent(scanId)}`;

/** The app's line icons for the skin readings, drawn in Clara rose. */
export function MetricIcon({ icon, size = 32, stroke = 2 }: { icon: MetricIconName; size?: number; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {metricIcons[icon].map(d => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A full-page layer (the app's Modal): Escape or a tap outside closes it. While open, the page behind does not scroll,
 * Tab stays inside the layer, and focus goes back to what opened it on close.
 */
export function Layer({ open, onClose, label, className, children }: { open: boolean; onClose: () => void; label: string; className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    // Desktop scrolls inside the white panel (#main), phones scroll the page: lock both.
    const panel = document.getElementById('main');
    const overflow = document.body.style.overflow;
    const panelOverflow = panel?.style.overflow ?? '';
    document.body.style.overflow = 'hidden';
    if (panel) panel.style.overflow = 'hidden';
    // A layer can name where focus starts (data-autofocus), else its first control.
    (ref.current?.querySelector<HTMLElement>('[data-autofocus]') ?? ref.current?.querySelector<HTMLElement>(FOCUSABLE))?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') return close.current();
      if (event.key !== 'Tab' || !ref.current) return;
      const items = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (!items.length) return;
      const [first, last] = [items[0], items[items.length - 1]];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      if (panel) panel.style.overflow = panelOverflow;
      opener?.focus?.();
    };
  }, [open]);
  if (!open) return null;
  // Drawn at the top of the app, so the page's own layers (the phone tab bar) cannot cover it.
  return createPortal(
    <div ref={ref} className={className} role="dialog" aria-modal="true" aria-label={label} onClick={event => event.target === event.currentTarget && onClose()}>
      {children}
    </div>,
    document.querySelector('.c-app') ?? document.body,
  );
}

/** The app's SummaryCard: scan thumbnail (tap to see it full screen), skin type, note and date, and "Scan again". */
function SummaryCard({ photo, title, subtitle, summary, onScanAgain, canEnlarge, detailHref }: { photo: unknown; title: string; subtitle: string; summary?: string; onScanAgain?: () => void; canEnlarge?: boolean; detailHref?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="c-prog-summary">
      <button type="button" className="c-prog-summary__photo" aria-label="View your scan photo" disabled={!canEnlarge} onClick={() => setOpen(true)}>
        <Img source={photo} alt="" />
      </button>
      <Layer open={open} onClose={() => setOpen(false)} label="Your scan photo" className="c-prog-viewer">
        <Img source={photo} alt="Your scan photo" className="c-prog-viewer__photo" onClick={() => setOpen(false)} />
        <button type="button" className="c-prog-viewer__close" aria-label="Close photo" onClick={() => setOpen(false)}>
          Close
        </button>
        {subtitle ? <p className="c-prog-viewer__caption">{subtitle}</p> : null}
      </Layer>
      <div className="c-prog-summary__text">
        <p className="c-prog-summary__title">{title}</p>
        <p className="c-prog-summary__sub">{subtitle}</p>
        {summary ? <p className="c-prog-summary__line">{summary}</p> : null}
        <div className="c-prog-summary__actions">
          {onScanAgain ? (
            <button type="button" className="c-btn c-btn--primary c-btn--sm c-prog-summary__again" onClick={onScanAgain}>
              <Icon paths={ICONS.camera} size={18} />
              Scan your face
            </button>
          ) : null}
          {detailHref ? (
            <Link href={detailHref} className="c-btn c-btn--outline c-btn--sm c-prog-summary__detail">
              View full AI analysis
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** The app's MetricCard: a line icon, the metric name and its status. */
function MetricTile({ icon, title, status, onPress }: { icon: MetricIconName; title: string; status: string; onPress?: () => void }) {
  return (
    <button type="button" className="c-prog-tile" aria-label={`${title}: ${status}`} disabled={!onPress} onClick={onPress}>
      <span className="c-prog-tile__icon">
        <MetricIcon icon={icon} />
      </span>
      <span className="c-prog-tile__title">{title}</span>
      <span className="c-prog-tile__status">{status}</span>
    </button>
  );
}

/** One icon per kind of suggestion the AI sends; anything new falls back to the sparkle. */
const TOPIC_ICON: Record<string, MetricIconName> = { goal: 'sparkle', season: 'leaf', hydration: 'glass', sleep: 'moon', stress: 'breath' };
const PER_TIP = 2;
const LONG = 80;
// The app shows 3; the web shows a full row of 4 (owner, 17 December).
const FIRST = 4;

/** The app's WellnessCard: the AI's wellness suggestions for this scan (or a habit per finding for older plans). */
function WellnessCard({ wellness, aiResults }: { wellness: PlanWellness; aiResults: ScanResult[] | null | undefined }) {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (key: string) =>
    setOpen(previous => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const { find } = useCatalog();
  const found = new Set((aiResults ?? []).filter(isFound).map(result => result.code));
  const tips = [
    ...(wellness.suggestions ?? []).map(item => ({
      key: `s-${item.title}`,
      icon: TOPIC_ICON[item.topic] ?? ('sparkle' as MetricIconName),
      heading: item.title,
      text: item.text,
      productIds: item.product_ids ?? [],
    })),
    ...(wellness.suggestions?.length ? [] : wellness.notes)
      .filter(note => note.habit && found.has(note.concern_code))
      .map(note => ({
        key: `n-${note.concern_code}`,
        icon: iconOf(note.concern_code),
        heading: `For ${nameOf(note.concern_code).toLowerCase()}`,
        text: note.habit as string,
        productIds: note.product_ids ?? [],
      })),
  ];
  if (!tips.length) return null;
  // Each product once, under the first tip that names it; only products in the shop and in stock.
  const seen = new Set<string>();
  const productsOf = new Map<string, Product[]>();
  for (const tip of tips) {
    const picked: Product[] = [];
    for (const id of tip.productIds) {
      const product = find(id);
      if (!product || product.inStock === false || seen.has(product.id) || picked.length >= PER_TIP) continue;
      seen.add(product.id);
      picked.push(product);
    }
    productsOf.set(tip.key, picked);
  }
  const shown = all ? tips : tips.slice(0, FIRST);
  return (
    <section className="c-prog-wellness" aria-label="Your skin wellness">
      <h2 className="c-h3">Your skin wellness</h2>
      <div className="c-prog-wellness__grid">
      {shown.map(tip => {
        const expanded = open.has(tip.key);
        return (
          <div key={tip.key} className="c-prog-tip">
            <span className="c-prog-tip__badge">
              <MetricIcon icon={tip.icon} size={22} stroke={2.2} />
            </span>
            <div className="c-prog-tip__text">
              <button type="button" className="c-prog-tip__toggle" aria-expanded={expanded} onClick={() => toggle(tip.key)}>
                <span className="c-prog-tip__heading">{tip.heading}</span>
                <span className={`c-prog-tip__body${expanded ? '' : ' is-clamped'}`}>{tip.text}</span>
                {tip.text.length > LONG || (productsOf.get(tip.key) ?? []).length ? <span className="c-prog-tip__more">{expanded ? 'Show less' : 'Read more'}</span> : null}
              </button>
              {(expanded ? (productsOf.get(tip.key) ?? []) : []).map(product => (
                <Link key={product.id} href={routes.product(product.id)} className="c-prog-tip__product" aria-label={`${product.name}, ${product.price}`}>
                  <ProductPhoto product={product} />
                  <span className="c-prog-tip__pname">{product.name}</span>
                  {product.price ? <span className="c-prog-tip__pprice">{product.price}</span> : null}
                </Link>
              ))}
            </div>
          </div>
        );
      })}
      </div>
      {tips.length > FIRST ? (
        <button type="button" className="c-link c-prog-wellness__more" onClick={() => setAll(value => !value)}>
          {all ? 'Show less' : `Show ${tips.length - FIRST} more`}
        </button>
      ) : null}
      <p className="c-prog-wellness__reminder">{wellness.reminder}</p>
    </section>
  );
}

/** Levels that mean the scan could not tell: named once below the list instead. */
const NOT_SEEN = ['Not assessed', 'Not sure'];

/** The app's ScanResultsCard: the photo warning, then "What your scan saw" as the AI read it. */
function ScanResultsCard({ aiResults, phone, warning = [], onRetake }: { aiResults: ScanResult[] | null | undefined; phone: { id: string; level: string }[]; warning?: string[]; onRetake?: () => void }) {
  const rows = assessedList(phone, aiResults);
  const read = (aiResults ?? []).length > 0 && rows.length > 0;
  if (!read && !warning.length) return null;
  const seen = rows.filter(row => !NOT_SEEN.includes(row.level));
  const unchecked = rows.filter(row => NOT_SEEN.includes(row.level)).map(row => row.name.toLowerCase());
  return (
    <div className="c-prog-results">
      {warning.length > 0 ? (
        <div className="c-prog-results__warning">
          <p className="c-prog-results__title">Some areas were not seen clearly</p>
          <p className="c-prog-results__lead">{`${warning.join(' ')} ${RETAKE_ADVICE}`}</p>
          {onRetake ? (
            <button type="button" className="c-prog-results__retake" onClick={onRetake}>
              Take a new photo ›
            </button>
          ) : null}
        </div>
      ) : null}
      {read ? (
        <>
          <p className="c-prog-results__title">What your scan saw</p>
          {seen.map(row => (
            <div key={row.name} className="c-prog-results__row">
              <span className="c-prog-results__name">{row.name}</span>
              <span className={row.found ? 'c-prog-results__level is-found' : 'c-prog-results__level'}>{row.level}</span>
            </div>
          ))}
          {unchecked.length > 0 ? <p className="c-prog-results__lead">{unseenLine(seen.length, unchecked)}</p> : null}
          <p className="c-prog-results__small">Cosmetic observations, not a diagnosis.</p>
        </>
      ) : null}
    </div>
  );
}

/** The app's SafetyNotice: shown when the AI service advises seeing a professional. */
function SafetyNotice() {
  const { plan } = usePlan();
  const forNewest = usePlanIsForNewest();
  const safety = forNewest ? plan?.safety : null;
  if (!safety?.refer_to_professional) return null;
  return (
    <div role="alert" className="c-prog-safety">
      <p className="c-prog-results__title">Please see a dermatologist</p>
      <p className="c-body">{shortReason(safety.reason)}</p>
      <p className="c-body">Swelling or trouble breathing after a product? Get medical help now.</p>
    </div>
  );
}

const SHOWN = 4;

/** The app's ScanProducts: the best products for what this scan found, the plan's own first. */
function ScanProducts({ levels, aiResults, planProductIds = [], onOpenShop, wide }: { levels: Readings; aiResults: ScanResult[] | null | undefined; planProductIds?: string[]; onOpenShop?: () => void; wide?: boolean }) {
  const profile = useSkinProfile();
  const { products, find } = useCatalog();
  const { add } = useCart();
  const wishlist = useWishlist();
  const readings = useMemo(() => withAiFindings(levels, aiResults), [levels, aiResults]);
  const picks = useMemo(() => recommend(products, profile, readings, false), [products, profile, readings]);
  const planKey = planProductIds.join(',');
  const shown = useMemo(() => {
    const fromPlan = [...new Set(planKey ? planKey.split(',') : [])]
      .map(id => find(id))
      .filter((product): product is NonNullable<typeof product> => !!product && product.inStock !== false);
    const inStock = picks.ordered.filter(p => p.inStock !== false);
    const matches = inStock.filter(p => picks.forYou.has(p.id));
    const rest = (matches.length ? matches : inStock).filter(p => !fromPlan.some(item => item.id === p.id));
    return [...fromPlan, ...rest].slice(0, SHOWN);
  }, [picks, planKey, find]);
  const planIds = useMemo(() => new Set(planKey ? planKey.split(',') : []), [planKey]);
  if (!shown.length) return null;
  return (
    <section className="c-prog-products">
      <div className="c-prog-products__head">
        <div>
          <h2 className="c-h3">Products for your skin</h2>
          <p className="c-prog-products__note">Picked for what this scan found, within your budget.</p>
        </div>
        {onOpenShop ? (
          <Button variant="outline" size="sm" onClick={onOpenShop}>
            <span className="c-on-wide">View all recommendations</span>
            <span className="c-on-phone">See all</span>
          </Button>
        ) : null}
      </div>
      <div className={wide ? 'c-grid c-prog-products__grid' : 'c-grid c-grid--two'}>
        {shown.map(product => (
          <ProductCard
            key={product.id}
            product={product}
            liked={wishlist.has(product.id)}
            onToggleLike={() => wishlist.toggle(product.id)}
            onAdd={() => add(product.id)}
            href={routes.product(product.id)}
            bestMatch={planIds.has(product.id) || picks.forYou.has(product.id)}
          />
        ))}
      </div>
    </section>
  );
}

/** What each finding is about and what tends to help (the app's FindingSheet DETAILS). */
const DETAILS: Record<string, { concern?: Concern; tips: string[] }> = {
  redness: { concern: 'redness', tips: ['Use a gentle, fragrance-free cleanser.', 'Rinse with lukewarm water, not hot.', 'Skip harsh scrubs while skin feels sensitive.', 'Wear SPF every day.'] },
  shine: { concern: 'oiliness', tips: ['Use a light, oil-free moisturizer; skipping it can make skin oilier.', 'Cleanse morning and evening, not more.', 'Blot during the day instead of washing again.'] },
  darkCircles: { tips: ['Regular sleep and drinking water help most.', 'A gentle eye cream with caffeine or vitamin C may help.', 'Put SPF around the eyes too.'] },
  blemishes: { concern: 'acne', tips: ['Try not to pick or squeeze spots.', 'Niacinamide or salicylic acid can help; bring them in slowly.', 'Change pillowcases often and keep phones clean.'] },
  'a-hydration': { concern: 'dryness', tips: ['Moisturize morning and night, on slightly damp skin.', 'Choose a cream with ceramides or glycerin.', 'Avoid long hot showers.'] },
  'a-lines': { concern: 'fine-lines', tips: ['Daily SPF does the most to prevent new lines.', 'Bring in retinol slowly, at night only.', 'Keep skin well moisturized.'] },
  'a-spots': { concern: 'dark-spots', tips: ['SPF every day stops spots getting darker.', 'Vitamin C in the morning can help even tone.', 'Give any brightening product 8 to 12 weeks.'] },
  'a-texture': { concern: 'texture', tips: ['A gentle exfoliant once or twice a week can help.', 'Start slowly and stop if skin stings.', 'Always follow with moisturizer and SPF.'] },
  'a-reaction': { tips: ['Patch test any new product on your jaw for a few days.', 'Bring in one new product at a time.', 'See a doctor or dermatologist if a reaction is severe or keeps coming back.'] },
  'a-age': { tips: ['Keep the routine simple and consistent.', 'Hydration and daily SPF matter most.'] },
  clear: { tips: ['Keep your routine simple: cleanse, moisturize, protect.', 'Scan again in a few weeks to see how your skin changes.'] },
};

/** The app's FindingSheet: what a finding means, what helps, and the routine's products for it. */
function FindingSheet({ finding, onClose }: { finding: Recommendation | null; onClose: () => void }) {
  const { products } = useRoutinePlan();
  const details = finding ? DETAILS[finding.id] : undefined;
  const fromAnswers = !!finding && (finding.id.startsWith('a-') || finding.description.startsWith('From your answers'));
  const forIt = details?.concern ? products.filter(product => product.helpsWith?.includes(details.concern as Concern)) : [];
  return (
    <Layer open={!!finding} onClose={onClose} label={finding?.title ?? ''} className="c-prog-sheet">
      {finding ? (
        <div className="c-prog-sheet__panel">
          <span className="c-prog-sheet__handle" aria-hidden="true" />
          <div className="c-prog-sheet__head">
            <div>
              <p className="c-prog-sheet__eyebrow">{fromAnswers ? 'From your answers' : finding.id === 'clear' ? 'From your scan' : 'From your photo'}</p>
              <h2 className="c-prog-sheet__title">{finding.title}</h2>
            </div>
            <button type="button" className="c-prog-sheet__close" aria-label="Close" onClick={onClose}>
              <Icon paths={ICONS.close} size={20} stroke={1.8} />
            </button>
          </div>
          <p className="c-prog-sheet__lead">{finding.description.replace(/^From your answers: /, '')}</p>
          {details?.tips.length ? (
            <>
              <p className="c-prog-sheet__heading">What can help</p>
              <ul className="c-prog-sheet__tips">
                {details.tips.map(tip => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </>
          ) : null}
          {forIt.length > 0 ? (
            <>
              <p className="c-prog-sheet__heading">In your routine for this</p>
              {forIt.map(product => (
                <Link key={product.id} href={routes.product(product.id)} className="c-prog-sheet__product">
                  <ProductPhoto product={product} />
                  <span className="c-prog-sheet__ptext">
                    <span className="c-prog-sheet__pname">{product.name}</span>
                    <span className="c-small">{product.price}</span>
                  </span>
                  <span className="c-btn c-btn--outline c-btn--xs c-prog-sheet__view" aria-hidden="true">
                    View
                  </span>
                </Link>
              ))}
            </>
          ) : null}
          <p className="c-prog-sheet__note">Cosmetic guidance, not a medical diagnosis. See a doctor or dermatologist about anything that worries you.</p>
        </div>
      ) : null}
    </Layer>
  );
}

/** The sheet for a "Not seen" tile, in the AI's terms. */
function notSeenFinding(id: string, title: string, unchecked: boolean): Recommendation {
  return {
    id: `not-seen-${id}`,
    title,
    description: unchecked ? `This area was not seen clearly in this photo. ${RETAKE_ADVICE}` : `Clara did not see ${title.toLowerCase()} in this photo.`,
  };
}

/**
 * The app's ScanOverview: one scan's results (the latest without `scanId`): photo card, a tile per finding, the AI's
 * wellness (latest scan only), "View full AI analysis" (in the photo card), what the scan saw, the dermatologist notice and the best products.
 * `wide` lays it out in two columns on large screens (Scan detail); otherwise it stays one column.
 */
export default function ScanOverview({ scanId, onScanAgain, onOpenShop, wide, aside }: { scanId?: string; onScanAgain: () => void; onOpenShop?: () => void; wide?: boolean; aside?: ReactNode }) {
  const { scan } = useScan(scanId);
  const { scans } = useScans();
  const aiResults = useScanAi(scan?.id);
  const photoIssues = useScanPhotoIssues(scan?.id);
  const cards = useMemo(() => scanCards(scan?.metrics ?? [], aiResults), [scan?.metrics, aiResults]);
  const [openFinding, setOpenFinding] = useState<Recommendation | null>(null);
  const { plan } = usePlan();
  const planForNewest = usePlanIsForNewest();
  if (!scan) return null;
  const latest = scans[0]?.id === scan.id;
  // The app's own words for the main thing this photo showed (the first finding), as one line under the scan.
  const summary = (photoFindings(scans.find(item => item.id === scan.id)?.analysis.metrics ?? [], aiResults)[0] ?? NOTHING_STANDS_OUT).description.replace(/^From your answers: /, '');
  const openMetric = (id: string) => {
    const reading = scans.find(item => item.id === scan.id)?.analysis.metrics.find(metric => metric.id === id);
    if (reading) setOpenFinding(findingFor(reading));
  };
  return (
    <div className={`c-prog-overview${wide ? ' c-prog-overview--wide' : ''}`}>
      <div className="c-prog-overview__col">
        <section className="c-prog-analysis" aria-label="Your skin analysis">
          {wide ? <h2 className="c-h3 c-prog-analysis__title c-on-wide">Your skin analysis</h2> : null}
          <SummaryCard
          photo={scan.photoUri ? { uri: scan.photoUri } : images.scanNoPhoto}
          title={scan.skinType}
          subtitle={`${photoNoteWith(scan.skinNote, photoIssues, aiResults)} · ${scan.dateLabel}`}
          onScanAgain={onScanAgain}
          canEnlarge={!!scan.photoUri}
          detailHref={recommendationsFor(scan.id)}
          summary={wide ? summary : undefined}
        />
        </section>
        <section className="c-prog-observations" aria-label="Your observations">
        {wide ? <h2 className="c-h3 c-on-wide">Your observations</h2> : null}
        <div className="c-prog-tiles">
          {cards.map(tile => (
            <MetricTile
              key={tile.id}
              icon={tile.icon}
              title={tile.title}
              status={tile.status}
              onPress={() =>
                tile.finding
                  ? setOpenFinding(tile.finding)
                  : tile.status === 'Not seen'
                    ? setOpenFinding(notSeenFinding(tile.id, tile.title, !!tile.unchecked))
                    : openMetric(tile.id)
              }
            />
          ))}
        </div>
        {/* "What your scan saw" is folded into this section on a computer: its disclaimer under the cards. */}
        {wide ? <p className="c-prog-observations__note c-on-wide">Cosmetic observations, not a diagnosis.</p> : null}
        </section>
        {latest && planForNewest && plan?.wellness ? <WellnessCard wellness={plan.wellness} aiResults={aiResults} /> : null}
      </div>
      <div className="c-prog-overview__col">
        <ScanResultsCard aiResults={aiResults} phone={scan.levels ?? []} warning={retakeSentences(photoIssues)} onRetake={onScanAgain} />
        {latest ? <SafetyNotice /> : null}
      </div>
      <ScanProducts
        levels={scan.levels ?? []}
        aiResults={aiResults}
        planProductIds={latest && planForNewest ? (plan?.products ?? []).map(item => item.product_id) : []}
        onOpenShop={onOpenShop}
        wide={wide}
      />
      {/* The page's own follow-up (progress and history): after the products on a phone, beside the result on a computer. */}
      {aside ? <div className="c-prog-overview__aside">{aside}</div> : null}
      <FindingSheet finding={openFinding} onClose={() => setOpenFinding(null)} />
    </div>
  );
}
