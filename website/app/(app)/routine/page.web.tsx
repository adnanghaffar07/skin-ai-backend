'use client';
import { useMemo, useState } from 'react';
import type { RoutineStep } from '@/clara/data/routine';
import { routine } from '@/clara/data/routine';
import { useShelf } from '@/clara/hooks/useShelf';
import { shelfCoverage } from '@/clara/profile/shelfCoverage';
import { useRoutinePlan } from '@/clara/profile/useRoutinePlan';
import { useRoutine } from '@/clara/store/RoutineContext';
import { dateKey, greetingFor, longDate, parseKey, todayKey } from '@/clara/utils/dates';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { Icon, ICONS } from '@/web/ui/kit';
import { PlanNotes, RoutineBudgetCard, RoutineHero, RoutineSection, ShelfCoverageCard } from '@/web/ui/routine';

/** The app's RoutineScreen: the day's morning and evening steps, ticked off here, with any day in the past to look back on. */
export default function RoutinePage() {
  return (
    <AppShell>
      <Routine />
    </AppShell>
  );
}

function Routine() {
  const { isDone, canEdit, toggle } = useRoutine();
  const plan = useRoutinePlan();
  const { shelf, loaded: shelfLoaded } = useShelf();
  const coverage = useMemo(() => shelfCoverage(plan.rows, shelf), [plan.rows, shelf]);
  // A step the shelf covers shows that product throughout: its name and its photo (a plain picture when it has none).
  const withShelf = (step: RoutineStep) => {
    const own = coverage.owned[step.id];
    return own ? { ...step, name: own.name, photo: own.image_url ? { uri: own.image_url } : undefined, meta: 'From your shelf' } : step;
  };
  const [selected, setSelected] = useState(todayKey);
  const today = todayKey();
  const locked = !canEdit(selected);
  const missingIds = new Set(plan.missing.map(item => item.step.id));
  const mark = (step: RoutineStep) => ({ ...withShelf(step), missing: missingIds.has(step.id) });
  const morning = plan.rows.filter(step => step.period === 'morning').map(mark);
  const evening = plan.rows.filter(step => step.period === 'evening').map(mark);
  const completed = plan.steps.filter(step => isDone(step.id, selected)).length;
  const eyebrow = selected === today ? greetingFor(new Date().getHours()) : locked ? 'Upcoming routine' : 'Past routine';
  const shift = (days: number) => {
    const date = parseKey(selected);
    date.setDate(date.getDate() + days);
    setSelected(dateKey(date));
  };
  const hrefFor = (id: string) => `${routes.routineStep(id)}${selected === today ? '' : `&date=${selected}`}`;
  const tick = locked ? undefined : (id: string) => toggle(id, selected);

  return (
    <div className="c-page">
      <header className="c-home__head">
        <div>
          <p className="c-eyebrow">{eyebrow}</p>
          <h1 className="c-h1">Your routine</h1>
          <p className="c-small">{longDate(parseKey(selected))}</p>
        </div>
        <div className="c-daypick">
          <button type="button" className="c-icon-btn" aria-label="Previous day" onClick={() => shift(-1)}>
            <Icon paths={ICONS.back} size={20} />
          </button>
          <label className="c-daypick__date">
            <span className="c-sr">Pick a day</span>
            <input type="date" value={selected} max={today} onChange={event => event.target.value && setSelected(event.target.value)} />
          </label>
          <button type="button" className="c-icon-btn" aria-label="Next day" onClick={() => shift(1)}>
            <Icon paths={ICONS.chevron} size={20} />
          </button>
          {selected !== today ? (
            <button type="button" className="c-link" onClick={() => setSelected(today)}>
              Today
            </button>
          ) : null}
        </div>
      </header>
      <div className="c-stack-lg c-routine">
        <RoutineHero title={routine.heroTitle} subtitle={plan.heroSubtitle} completed={completed} total={plan.steps.length} label={selected === today ? undefined : 'Day’s progress'} />
        <div className="c-routine__days">
          <RoutineSection title="Morning routine" steps={morning} isDone={id => isDone(id, selected)} hrefFor={hrefFor} onToggle={tick} />
          <RoutineSection title="Evening routine" steps={evening} isDone={id => isDone(id, selected)} hrefFor={hrefFor} onToggle={tick} />
        </div>
        <PlanNotes />
        <div className="c-routine__more">
          <RoutineBudgetCard budget={plan.budget} />
          {shelfLoaded ? <ShelfCoverageCard coverage={coverage} empty={shelf.length === 0} items={shelf} href={routes.shelf} /> : null}
        </div>
      </div>
    </div>
  );
}
