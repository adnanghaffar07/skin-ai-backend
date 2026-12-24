'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { ReactNode, useState } from 'react';
import { images } from '@/clara/assets/images';
import { useProductDetail } from '@/clara/catalog/useProductDetail';
import { useFindings } from '@/clara/hooks/useFindings';
import { useShelf } from '@/clara/hooks/useShelf';
import { shelfCoverage } from '@/clara/profile/shelfCoverage';
import { guideFor, type StepKey } from '@/clara/profile/stepGuide';
import { useRoutinePlan } from '@/clara/profile/useRoutinePlan';
import { useSkinProfile } from '@/clara/profile/useSkinProfile';
import { useCatalog } from '@/clara/store/CatalogContext';
import { useRoutine } from '@/clara/store/RoutineContext';
import { todayKey } from '@/clara/utils/dates';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { ProductPhoto } from '@/web/ui/cards';
import { Accordion, Button, FallbackImg, Img, PageHead } from '@/web/ui/kit';
import { GuideCard, ProductLink } from '@/web/ui/routine';

/** The app's RoutineProductScreen: how to use one step's product, and marking it done. */
export default function RoutineStepPage() {
  return (
    <AppShell>
      <Step />
    </AppShell>
  );
}

function Step() {
  const params = useSearchParams();
  const router = useRouter();
  const stepId = params.get('id') ?? '';
  const date = params.get('date') ?? todayKey();
  const { toggle, isDone, canEdit } = useRoutine();
  const plan = useRoutinePlan();
  const { shelf } = useShelf();
  const { find } = useCatalog();
  const profile = useSkinProfile();
  const { readings } = useFindings();
  const [open, setOpen] = useState<string | null>('how');

  const step = plan.steps.find(item => item.id === stepId);
  const product = step?.detail ? plan.details[step.detail] : undefined;
  const planned = step ? plan.guides[step.id] : undefined;
  const owned = step ? shelfCoverage([step], shelf).owned[step.id] : undefined;
  // The whole screen is about one product: the person's own when the shelf covers this step, else the pick.
  const ownProduct = owned?.product_id ? find(owned.product_id) : undefined;
  const shown = owned ? ownProduct : planned?.pick;
  const { detail } = useProductDetail(shown?.id ?? '');

  const missing = plan.missing.find(item => item.step.id === stepId);
  if (missing) {
    return (
      <div className="c-page c-narrow">
        <PageHead eyebrow="Your routine" title={missing.category} back fallback={routes.routine} />
        <div className="c-stack">
          <GuideCard title="Not in your routine yet">
            <p className="c-body">{missing.reason}</p>
          </GuideCard>
          {missing.suggestion ? (
            <GuideCard title="Best option for this step">
              <p className="c-body">The closest match to your answers for this step.</p>
              <ProductLink product={missing.suggestion} />
            </GuideCard>
          ) : (
            <GuideCard title="No option yet">
              <p className="c-body">{`The shop has no ${missing.category.toLowerCase()} that matches your answers yet.`}</p>
            </GuideCard>
          )}
        </div>
      </div>
    );
  }

  if (!step || !product) {
    return (
      <div className="c-page c-narrow">
        <PageHead eyebrow="Your routine" title="Routine step" back fallback={routes.routine} />
        <p className="c-body">This step is no longer in your routine.</p>
      </div>
    );
  }

  const key = step.detail as StepKey;
  const samePick = !owned || (!!ownProduct && ownProduct.id === planned?.pick?.id);
  const guide = samePick ? planned : guideFor(key, ownProduct, [], profile, readings);
  const recommended = samePick ? undefined : planned?.pick;
  const swap = planned?.substitute && planned.substitute.product.id !== ownProduct?.id ? planned.substitute : undefined;
  const directions = detail?.id === shown?.id ? detail?.how_to_use?.trim() : undefined;
  const brand = owned ? owned.brand : shown?.brand;
  const bullets = (lines: string[]) => (
    <ul className="c-bullets">
      {lines.map(line => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );

  const sections: { id: string; title: string; body: ReactNode }[] = [
    {
      id: 'how',
      title: 'How to use',
      body: (
        <>
          <ol className="c-howto">
            {product.steps.map(line => (
              <li key={line}>{line}</li>
            ))}
          </ol>
          <p className="c-stepinfo__tip">
            <Img source={images.routineProduct.info} alt="" />
            {product.tip}
          </p>
        </>
      ),
    },
    ...(guide ? [{ id: 'often', title: 'How often', body: guide.frequency }] : []),
    // A product added by hand is not in the shop, so there is nothing to explain about it.
    ...(guide && (shown || !owned) ? [{ id: 'why', title: shown ? 'Why this product' : 'This step', body: bullets(guide.reasons) }] : []),
    ...(shown && directions ? [{ id: 'directions', title: `From ${shown.brand}${shown.brand.endsWith('s') ? '’' : '’s'} directions`, body: directions }] : []),
    ...(recommended && planned
      ? [
          {
            id: 'next',
            title: 'Recommended for when it runs out',
            body: (
              <>
                {bullets(planned.reasons)}
                <ProductLink product={recommended} />
              </>
            ),
          },
        ]
      : []),
    ...(swap
      ? [
          {
            id: 'swap',
            title: 'Simple swap',
            body: (
              <>
                {recommended ? <p>{`In place of the recommended ${recommended.name}:`}</p> : null}
                <p>{swap.why}</p>
                <ProductLink product={swap.product} />
              </>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="c-page c-pdp">
      <PageHead eyebrow="Your routine" title={owned?.name ?? product.name} back fallback={routes.routine} />
      <div className="c-two c-pdp__grid">
        <div className="c-pdp__gallery">
          <div className="c-pdp__photo c-stepinfo__photo">
            {owned ? (
              <FallbackImg key={owned.id} source={owned.image_url} fallback={images.routineThumbs[product.photo]} />
            ) : shown ? (
              <ProductPhoto product={shown} />
            ) : (
              <Img source={product.photo === 'cleanser' ? images.routineProduct.cleanser : images.routineThumbs[product.photo]} alt="" />
            )}
            <span className="c-phero__chip">
              <Img source={images.routineProduct.clock} alt="" /> {product.duration}
            </span>
          </div>
        </div>
        <div className="c-pdp__info">
          {owned ? (
            <div className="c-card c-card--soft">
              <p className="c-kicker">On your shelf</p>
              <p className="c-card__title">{brand ? `${owned.name} · ${brand}` : owned.name}</p>
              <p className="c-body">{`You already own a product for this step.${recommended ? ' Use it, and keep the recommended one below for when it runs out.' : ''}`}</p>
            </div>
          ) : brand ? (
            <p className="c-kicker">{brand}</p>
          ) : null}
          {guide && guide.cautions.length > 0 ? (
            <GuideCard title="Ingredient cautions" tone="caution">
              {bullets(guide.cautions)}
            </GuideCard>
          ) : null}
          <div className="c-pdp__acc">
            {sections.map(section => (
              <Accordion key={section.id} title={section.title} open={open === section.id} onToggle={() => setOpen(open === section.id ? null : section.id)}>
                {section.body}
              </Accordion>
            ))}
          </div>
          <div className="c-stepinfo__done">
            <Button
              block
              disabled={!canEdit(date)}
              onClick={() => {
                toggle(step.id, date);
                router.back();
              }}>
              {isDone(step.id, date) ? 'Mark as not done' : 'Mark as complete'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
