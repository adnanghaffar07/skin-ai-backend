'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { photoNoteWith } from '@/clara/analysis/aiPhotoIssues';
import { images } from '@/clara/assets/images';
import { showAlert } from '@/clara/components/common/AppAlert';
import { plan } from '@/clara/data/plan';
import type { Product } from '@/clara/data/products';
import type { Recommendation } from '@/clara/data/recommendations';
import { useScanPhotoIssues } from '@/clara/hooks/useFindings';
import { useScan } from '@/clara/hooks/useScan';
import { routineStatus } from '@/clara/profile/routineStatus';
import type { Concern } from '@/clara/profile/skinProfile';
import { useRoutinePlan } from '@/clara/profile/useRoutinePlan';
import { useRoutine } from '@/clara/store/RoutineContext';
import { useScans } from '@/clara/store/ScansContext';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { icons, ProductPhoto } from '@/web/ui/cards';
import { EmptyState, Icon, ICONS, Img, PageHead } from '@/web/ui/kit';
import { MetricIcon } from '@/web/ui/progress/ScanOverview';
import type { MetricIconName } from '@/clara/components/home/metricIcons';

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The same line icons the scan results use for each finding. */
const FINDING_ICON: Record<string, MetricIconName> = {
  redness: 'sun',
  shine: 'drop',
  darkCircles: 'eye',
  blemishes: 'waves',
  'a-hydration': 'drop',
  'a-lines': 'lines',
  'a-spots': 'dots',
  'a-texture': 'grain',
  'a-reaction': 'patch',
  'a-age': 'leaf',
  clear: 'sparkle',
};

/** The app's RecommendationsScreen ("AI skin detail"): the plan, the scan snapshot and what Clara noticed, for ?scanId= or the newest scan. */
export default function RecommendationsPage() {
  return (
    <AppShell>
      <Recommendations />
    </AppShell>
  );
}

function Recommendations() {
  const router = useRouter();
  const scanId = useSearchParams().get('scanId') ?? undefined;
  const { scan: scanResult, noticed, results } = useScan(scanId);
  const photoIssues = useScanPhotoIssues(scanResult?.id);
  const { remove } = useScans();
  const [open, setOpen] = useState<Recommendation | null>(null);
  const { steps } = useRoutinePlan();
  const { isDone } = useRoutine();
  // One card per part of the day, from the person's own routine: its steps in order and how many there are.
  const cards = (['morning', 'evening'] as const).flatMap(period => {
    const own = steps.filter(step => step.period === period);
    if (!own.length) return [];
    const names = own.map(step => step.kicker.toLowerCase()).join(', ');
    return [
      {
        id: period,
        kicker: period === 'morning' ? 'Morning' : 'Evening',
        title: plan.titles[period],
        subtitle: names.charAt(0).toUpperCase() + names.slice(1),
        time: routineStatus(own.length, own.filter(step => isDone(step.id)).length),
      },
    ];
  });
  const goBack = () => (window.history.length > 1 ? router.back() : router.push(routes.progress));
  const deleteScan = () => {
    if (!scanResult) return;
    showAlert('Delete this scan?', 'It is removed from this phone, and its photo is deleted from Clara if you chose to keep photos. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          remove(scanResult.id);
          goBack();
        },
      },
    ]);
  };

  if (!scanResult) {
    return (
      <div className="c-page c-srd">
        <PageHead eyebrow="Your scan" title="AI skin detail" back fallback={routes.progress} />
        <EmptyState icon={ICONS.sparkle} title="No scan to show yet" body="Your detail page appears here after your first face scan." action="Start a face scan" href={routes.scanIntro} />
      </div>
    );
  }

  const count = noticed.filter(item => item.id !== 'clear' && !item.id.startsWith('a-')).length;
  return (
    <div className="c-page c-srd">
      <PageHead
        eyebrow="Your scan"
        title="AI skin detail"
        back
        fallback={routes.progress}
        right={
          <button type="button" className="c-srd__delete" onClick={deleteScan} aria-label="Delete scan">
            <Icon paths={ICONS.trash} size={16} /> <span className="c-srd__delete-label">Delete scan</span>
          </button>
        }
      />

      <section className="c-card c-srd__hero" aria-label="Scan snapshot">
        <Img source={scanResult.photoUri ?? images.scanNoPhoto} alt="Your scan photo" className="c-srd__hero-photo" />
        <div className="c-srd__hero-text">
          <p className="c-srd__hero-date">{`Scan · ${scanResult.dateLabel}`}</p>
          <h2 className="c-srd__hero-title">{count === 0 ? 'Nothing stands out' : `${count} ${count === 1 ? 'area' : 'areas'} to explore`}</h2>
          <p className="c-body c-srd__hero-body">A closer look at visible features from your scan.</p>
          <p className="c-srd__hero-meta">
            <Icon paths={ICONS.camera} size={16} />
            {photoNoteWith(scanResult.skinNote, photoIssues, results)}
          </p>
        </div>
      </section>

      <div className="c-srd__cols">
        <section className="c-srd__col" aria-labelledby="srd-noticed">
          <div className="c-srd__head">
            <h2 className="c-srd__section" id="srd-noticed">
              What Clara noticed
            </h2>
            <span className="c-srd__count">{noticed.length === 1 ? '1 finding' : `${noticed.length} findings`}</span>
          </div>
          <ul className="c-srd__findings">
            {noticed.map(item => {
              const fromAnswers = item.id.startsWith('a-') || item.description.startsWith('From your answers');
              const level = item.description.match(/\b(mild|moderate|strong|noticeable|slight)\b/i)?.[1];
              return (
                <li key={item.id}>
                  <button type="button" className="c-srd__finding" onClick={() => setOpen(item)}>
                    <span className="c-srd__finding-icon" aria-hidden="true">
                      <MetricIcon icon={FINDING_ICON[item.id] ?? 'sparkle'} size={22} />
                    </span>
                    <span className="c-srd__finding-text">
                      <span className="c-srd__finding-top">
                        <span className="c-srd__finding-title">{item.title}</span>
                        {level ? <span className="c-srd__level">{level.charAt(0).toUpperCase() + level.slice(1).toLowerCase()}</span> : null}
                      </span>
                      <span className="c-srd__finding-desc">{sentence(item.description.replace(/^From your answers: /, ''))}</span>
                      <span className="c-srd__source">{fromAnswers ? 'From your answers' : item.id === 'clear' ? 'From your scan' : 'From your photo'}</span>
                    </span>
                    <Icon paths={ICONS.chevron} size={18} />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="c-srd__col c-srd__col--side" aria-labelledby="srd-plan">
          <div className="c-srd__head">
            <h2 className="c-srd__section" id="srd-plan">
              {plan.eyebrow}
            </h2>
            <span className="c-srd__count">{plan.title}</span>
          </div>
          <div className="c-srd__list">
            {cards.map(item => (
              <Link key={item.id} href={routes.routine} className="c-srd__plan">
                <span className={`c-srd__plan-icon c-srd__plan-icon--${item.id}`} aria-hidden="true">
                  <Img source={item.id === 'morning' ? icons.sun : icons.moon} alt="" />
                </span>
                <span className="c-srd__plan-text">
                  <span className="c-srd__kicker">{item.kicker}</span>
                  <span className="c-srd__row-title">{item.title}</span>
                  <span className="c-srd__muted">{item.subtitle}</span>
                </span>
                <span className="c-srd__chip">{item.time}</span>
              </Link>
            ))}
          </div>
        </section>
      </div>

      <div className="c-srd__note">
        <Icon paths={ICONS.info} size={22} stroke={2} />
        <div>
          <p>AI observations are informational, not a diagnosis.</p>
          <p className="c-srd__note-accent">For concerning symptoms, consult a dermatologist.</p>
        </div>
      </div>
      <FindingSheet
        finding={open}
        onClose={() => setOpen(null)}
        onOpenProduct={product => {
          setOpen(null);
          router.push(routes.product(product.id));
        }}
      />
    </div>
  );
}

/** What each finding is about, what tends to help, and which skin concern its products are for. Gentle, never medical. */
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

/** The app's FindingSheet: the whole explanation, where it came from, what helps, and routine products for it. */
function FindingSheet({ finding, onClose, onOpenProduct }: { finding: Recommendation | null; onClose: () => void; onOpenProduct: (product: Product) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { products } = useRoutinePlan();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (finding && !dialog.open) dialog.showModal();
    if (!finding && dialog.open) dialog.close();
  }, [finding]);
  const details = finding ? DETAILS[finding.id] : undefined;
  const fromAnswers = !!finding && (finding.id.startsWith('a-') || finding.description.startsWith('From your answers'));
  const forIt = details?.concern ? products.filter(product => product.helpsWith?.includes(details.concern as Concern)) : [];

  return (
    <dialog ref={ref} className="c-srd__sheet" aria-label={finding?.title} onClose={onClose} onClick={event => event.target === ref.current && onClose()}>
      {finding ? (
        <div className="c-srd__sheet-body">
          <button type="button" className="c-icon-btn c-srd__sheet-close" aria-label="Close" onClick={onClose}>
            <Icon paths={ICONS.close} size={20} />
          </button>
          <p className="c-eyebrow">{fromAnswers ? 'From your answers' : finding.id === 'clear' ? 'From your scan' : 'From your photo'}</p>
          <h2 className="c-h3">{finding.title}</h2>
          <p className="c-body">{finding.description.replace(/^From your answers: /, '')}</p>
          {details?.tips.length ? (
            <>
              <h3 className="c-srd__sheet-heading">What can help</h3>
              <ul className="c-srd__tips">
                {details.tips.map(tip => (
                  <li key={tip} className="c-body">
                    {tip}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {forIt.length > 0 ? (
            <>
              <h3 className="c-srd__sheet-heading">In your routine for this</h3>
              {forIt.map(product => (
                <button key={product.id} type="button" className="c-srd__product" onClick={() => onOpenProduct(product)}>
                  <ProductPhoto product={product} className="c-srd__product-photo" />
                  <span className="c-srd__row-text">
                    <span className="c-srd__row-title c-srd__one-line">{product.name}</span>
                    <span className="c-srd__muted">{product.price}</span>
                  </span>
                  <span className="c-link">View</span>
                </button>
              ))}
            </>
          ) : null}
          <p className="c-small c-srd__sheet-note">Cosmetic guidance, not a medical diagnosis. See a doctor or dermatologist about anything that worries you.</p>
        </div>
      ) : null}
    </dialog>
  );
}
