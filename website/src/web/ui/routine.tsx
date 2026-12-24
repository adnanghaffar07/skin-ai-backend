"use client";
import { useState } from "react";
import Link from "next/link";
import { ReactNode } from "react";
import { retakeIssues } from "@/clara/analysis/aiPhotoIssues";
import { images } from "@/clara/assets/images";
import type { Product, ProductCategory } from "@/clara/data/products";
import type { RoutineStep } from "@/clara/data/routine";
import type { ShelfItem } from "@/clara/api/shelf";
import { usePlanIsForNewest } from "@/clara/hooks/useFindings";
import { asksForRetake, planNotes } from "@/clara/profile/planNotes";
import { routineComplete } from "@/clara/profile/routineStatus";
import type { ShelfCoverage } from "@/clara/profile/shelfCoverage";
import type { RoutineBudget } from "@/clara/profile/useRoutinePlan";
import { toMoney } from "@/clara/store/CartContext";
import { usePlan } from "@/clara/store/PlanContext";
import { useScans } from "@/clara/store/ScansContext";
import { routes } from "../routes";
import { FallbackImg, Icon, ICONS, Img } from "./kit";

const listWords = (items: string[]) =>
  items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

/** Which routine steps the person's own products cover, and what is still missing. */
/** A shelf product's picture: the catalog photo, or a plain bottle icon on blush when it has none (never initials). */
export function ShelfThumb({ item, className = "" }: { item: Pick<ShelfItem, "image_url" | "name">; className?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={`c-shelfthumb ${className}`.trim()} aria-hidden="true">
      {item.image_url && !failed ? (
        <img src={item.image_url} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <Icon paths={ICONS.bottle} size={22} />
      )}
    </span>
  );
}

export function ShelfCoverageCard({
  coverage,
  empty,
  href,
  kicker = "My Skincare Shelf",
  items = [],
}: {
  coverage: ShelfCoverage;
  empty: boolean;
  href: string;
  kicker?: string;
  /** The person's shelf, shown as a row of thumbnails. */
  items?: ShelfItem[];
}) {
  const { covered, missing } = coverage;
  const shown = items.slice(0, 4);
  return (
    <div className={`c-card c-shelfcover${empty ? "" : " c-shelfcover--full"}`}>
      <div className="c-shelfcover__body">
        <div className="c-shelfcover__text">
          <p className="c-kicker">{kicker}</p>
          {empty ? (
            <>
              <p className="c-card__title">Already own some of these?</p>
              <p className="c-body">
                Add the products you use today, and your routine will show which
                steps they cover.
              </p>
            </>
          ) : (
            <>
              <p className="c-card__title">
                {covered.length
                  ? `Your products cover ${listWords(covered).toLowerCase()}`
                  : "Nothing on your shelf fits these steps yet"}
              </p>
              <p className="c-body">
                {missing.length
                  ? `Still needed: ${listWords(missing).toLowerCase()}.`
                  : "Every step is covered by something you already own."}
              </p>
            </>
          )}
          {shown.length ? (
            <ul className="c-shelfcover__thumbs" aria-label={`${items.length} products on your shelf`}>
              {shown.map(item => (
                <li key={item.id}>
                  <ShelfThumb item={item} />
                </li>
              ))}
              {items.length > shown.length ? <li className="c-shelfcover__more">+{items.length - shown.length}</li> : null}
            </ul>
          ) : null}
        </div>
        <div className="c-card__actions">
          <Link href={empty ? routes.shelfAdd : href} className="c-btn c-btn--outline c-btn--sm">
            {empty ? <Icon paths={ICONS.plus} size={16} stroke={2} /> : null}
            {empty ? "Add my products" : "View shelf"}
          </Link>
        </div>
      </div>
    </div>
  );
}

/** Banner with headline, subtitle and a strip with one segment per step (RoutineHero). */
export function RoutineHero({
  title,
  subtitle,
  completed,
  total,
  label = "Today’s progress",
}: {
  title: string;
  subtitle: string;
  completed: number;
  total: number;
  label?: string;
}) {
  return (
    <div
      className={`c-rhero${routineComplete(total, completed) ? " is-complete" : ""}`}
    >
      <Img source={images.routineHero} alt="" className="c-rhero__img" />
      <div className="c-rhero__copy">
        <h2 className="c-rhero__title">{title}</h2>
        <p className="c-rhero__sub">{subtitle}</p>
      </div>
      <div className="c-rhero__strip">
        <span>{routineComplete(total, completed) ? "Completed" : label}</span>
        <span className="c-rhero__segs" aria-hidden="true">
          {Array.from({ length: total }, (_, index) => (
            <i key={index} className={index < completed ? "is-on" : ""} />
          ))}
        </span>
        <span>{`${completed}/${total} steps`}</span>
      </div>
    </div>
  );
}

/** A routine row: tick, "1. CLEANSE" kicker, product name, amount and thumbnail. The row opens "How to use". */
export function StepRow({
  step,
  position,
  done,
  href,
  onToggle,
  missing,
}: {
  step: RoutineStep;
  position: number;
  done: boolean;
  href: string;
  onToggle?: () => void;
  missing?: boolean;
}) {
  // The pop and the drawn tick play only when the person ticks it, not when the page opens with it already done.
  const [played, setPlayed] = useState(false);
  return (
    <div
      className={`c-step${missing ? " is-missing" : ""}${done ? " is-done" : ""}`}
    >
      <button
        type="button"
        className={`c-check${missing ? " c-check--dashed" : ""}${played ? " is-anim" : ""}`}
        role="checkbox"
        aria-checked={done}
        aria-label={`${step.name}: done`}
        disabled={missing || !onToggle}
        onClick={() => {
          setPlayed(true);
          onToggle?.();
        }}
      >
        <CheckTick />
      </button>
      <Link href={href} className="c-step__text c-step__link">
        <span className="c-step__kicker">{`${position}. ${step.kicker}`}</span>
        <span className="c-step__name">{step.name}</span>
        <span className="c-small">{step.meta}</span>
      </Link>
      <span className="c-step__thumb">
        <FallbackImg
          source={step.photo}
          fallback={images.routineThumbs[step.thumb]}
          alt=""
        />
      </span>
    </div>
  );
}

/** The tick inside a step's checkbox; it draws itself in when the box is ticked (CSS, stroke-dashoffset). */
export function CheckTick() {
  return (
    <svg
      className="c-check__tick"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M5 12.5l4.5 4.5L19 7.5"
        pathLength={1}
        stroke="currentColor"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RoutineSection({
  title,
  steps,
  isDone,
  hrefFor,
  onToggle,
}: {
  title: string;
  steps: (RoutineStep & { missing?: boolean })[];
  isDone: (id: string) => boolean;
  hrefFor: (id: string) => string;
  onToggle?: (id: string) => void;
}) {
  return (
    <section>
      <h2 className="c-h3" style={{ margin: "0 0 10px" }}>
        {title}
      </h2>
      {steps.map((step, index) => (
        <StepRow
          key={step.id}
          step={step}
          position={index + 1}
          done={isDone(step.id)}
          missing={step.missing}
          href={hrefFor(step.id)}
          onToggle={
            onToggle && !step.missing ? () => onToggle(step.id) : undefined
          }
        />
      ))}
    </section>
  );
}

const STEP_WORDS: Record<ProductCategory, string> = {
  Cleanser: "Cleanser",
  Serum: "Serum",
  Moisturizer: "Moisturizer",
  Sunscreen: "Sunscreen",
  Exfoliant: "Exfoliant",
  "Eye care": "Eye cream",
};

/** What the routine costs a month against the budget from the questionnaire. */
export function RoutineBudgetCard({ budget }: { budget: RoutineBudget }) {
  const { ceiling, total, over, dropped, owned, best } = budget;
  if (ceiling === undefined || (total === 0 && owned.length === 0)) return null;
  return (
    <div className="c-card">
      <p className="c-kicker">Your monthly budget</p>
      <p className="c-card__title">{`${toMoney(total)} a month`}</p>
      <p className="c-body">
        {over
          ? `Above your $${ceiling} budget, even with the most affordable picks for each step.`
          : `Within your $${ceiling} budget.`}
        {dropped.length > 0
          ? ` The ${dropped.map((item) => STEP_WORDS[item].toLowerCase()).join(" and ")} is left out ${over ? "to keep the cost down" : "to stay within it"}.`
          : ""}
        {owned.length > 0
          ? ` Not counting the ${owned.map((item) => STEP_WORDS[item].toLowerCase()).join(" and ")} you already own.`
          : ""}
      </p>
      {best ? (
        <div className="c-budget-best">
          <p className="c-kicker">Best for your skin</p>
          <p className="c-card__title">{`${toMoney(best.total)} a month`}</p>
          <p className="c-body">
            Above your budget, but the closest match for each step. Swap in any
            of them.
          </p>
          {best.picks.map((product) => (
            <Link
              key={product.id}
              href={routes.product(product.id)}
              className="c-row c-row--link"
            >
              <span className="c-row__label">
                {STEP_WORDS[product.category]}
              </span>
              <span className="c-row__name">{product.name}</span>
              <span className="c-row__value">{product.price}</span>
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** "Notes on your picks", with "Scan again" when the AI asks for a new photo. */
export function PlanNotes() {
  const { plan } = usePlan();
  const { scans } = useScans();
  const forNewest = usePlanIsForNewest();
  const notes = planNotes(plan?.limitations, scans.length > 0, forNewest);
  if (!notes.length) return null;
  return (
    <section>
      <h2 className="c-h3" style={{ margin: "0 0 10px" }}>
        Notes on your picks
      </h2>
      <div className="c-card c-card--soft">
        <ul className="c-bullets c-picknotes">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
        {asksForRetake(notes) ||
        (forNewest && retakeIssues(plan?.photo_issues).length > 0) ? (
          <Link href={routes.scanIntro} className="c-link">
            Scan your face ›
          </Link>
        ) : null}
      </div>
    </section>
  );
}

export function GuideCard({
  title,
  tone,
  children,
}: {
  title: string;
  tone?: "caution";
  children: ReactNode;
}) {
  return (
    <div className={`c-card${tone === "caution" ? " c-card--caution" : ""}`}>
      <p className="c-card__title">{title}</p>
      {children}
    </div>
  );
}

export function ProductLink({ product }: { product: Product }) {
  return (
    <Link
      href={routes.product(product.id)}
      className="c-plink"
      aria-label={`Open ${product.brand} ${product.name}`}
    >
      <span>
        <span className="c-plink__name">{`${product.brand} ${product.name}`}</span>
        {product.price ? (
          <span className="c-small">{product.price}</span>
        ) : null}
      </span>
      <span className="c-link">View</span>
    </Link>
  );
}
