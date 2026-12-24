'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DiarySummary, getDiarySummary } from '@/clara/api/endpoints';
import { home } from '@/clara/data/home';
import { SCAN_FOLLOW_UP_DAYS } from '@/clara/data/skinPreferences';
import { useFindings, usePlanIsForNewest } from '@/clara/hooks/useFindings';
import { useShelf } from '@/clara/hooks/useShelf';
import { recommend } from '@/clara/profile/recommend';
import { routineComplete } from '@/clara/profile/routineStatus';
import { shelfCoverage } from '@/clara/profile/shelfCoverage';
import { useHomeView } from '@/clara/profile/useHomeView';
import { useRoutinePlan } from '@/clara/profile/useRoutinePlan';
import { useRoutineWeek } from '@/clara/profile/useRoutineWeek';
import { useSkinProfile } from '@/clara/profile/useSkinProfile';
import { useCart } from '@/clara/store/CartContext';
import { useCatalog } from '@/clara/store/CatalogContext';
import { useNotifications } from '@/clara/store/NotificationsContext';
import { usePlan } from '@/clara/store/PlanContext';
import { useRoutine } from '@/clara/store/RoutineContext';
import { useScans } from '@/clara/store/ScansContext';
import { useUser } from '@/clara/store/UserContext';
import { useWishlist } from '@/clara/store/WishlistContext';
import { greetingFor, todayKey } from '@/clara/utils/dates';
import { useAccountGate } from '@/web/hooks';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { BadgeCard, EmptyCard, icons, ProductCard, Section, SnapshotCard, WeekChart } from '@/web/ui/cards';
import { CheckTick, ShelfCoverageCard } from '@/web/ui/routine';
import { Icon, ICONS } from '@/web/ui/kit';

/** "3-day streak · 4 of 7 days this week · feeling 3.8 of 5" */
function diaryLine(summary: DiarySummary) {
  if (!summary.last_entry_date) return 'Note how your skin feels each day to see what helps and what does not.';
  return [
    summary.streak_days > 1 ? `${summary.streak_days}-day streak` : null,
    `${summary.entries_last_7_days} of 7 days this week`,
    summary.average_feel_last_7_days !== null ? `feeling ${summary.average_feel_last_7_days} of 5` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** The app's HomeScreen: greeting, latest scan, today's ritual, the week, diary, shelf and two picks. */
export default function HomePage() {
  return (
    <AppShell>
      <Home />
    </AppShell>
  );
}

/**
 * One block of the dashboard. On a phone the blocks stack in the app's order; from tablet width they sit on a
 * 12-column grid: `span` is the width on a wide screen, `tablet` the width between (6 = half, 12 = whole row), `rows`
 * lets a tall block sit beside two short ones, and `fill={false}` keeps a short card at its own height.
 */
/**
 * One cell of the dashboard's 12-column grid. On desktop the page reads as a wide main column (8) and a right rail (4):
 * `side` puts a block in the rail even when it comes first on the page (phones keep the app's order).
 */
function Block({ span, tablet = 12, rows, fill = true, side, children }: { span: number; tablet?: 6 | 12; rows?: 2; fill?: boolean; side?: boolean; children: React.ReactNode }) {
  return (
    <div className="c-dash__block" data-span={span} data-tablet={tablet} data-rows={rows} data-fill={fill ? undefined : 'no'} data-side={side ? '' : undefined}>
      {children}
    </div>
  );
}

function Home() {
  const router = useRouter();
  const { isDone } = useRoutine();
  const week = useRoutineWeek();
  const { name } = useUser();
  const { guest, requireAccount, createAccount } = useAccountGate();
  const view = useHomeView();
  const { products, find } = useCatalog();
  const profile = useSkinProfile();
  const { scans } = useScans();
  const { unread } = useNotifications();
  // The same two products that lead "Products for your skin": the AI plan's first (the routine is built from them),
  // then the best local matches, never one out of stock and never the same one twice.
  const { readings } = useFindings();
  const { plan } = usePlan();
  const planForNewest = usePlanIsForNewest();
  const picks = useMemo(() => {
    const fromPlan = (planForNewest ? (plan?.products ?? []) : [])
      .map(item => find(item.product_id))
      .filter((product): product is NonNullable<typeof product> => !!product && product.inStock !== false);
    const ranked = recommend(products, profile, readings).ordered.filter(product => product.inStock !== false && !fromPlan.some(item => item.id === product.id));
    return [...new Map([...fromPlan, ...ranked].map(product => [product.id, product])).values()].slice(0, 2);
  }, [products, profile, readings, plan, planForNewest, find]);
  const { add } = useCart();
  const wishlist = useWishlist();

  // Diary status for the signed-in person, fetched each time Home opens (an entry may just have been saved). A guest
  // has no diary. A failed request says so and offers a retry, rather than looking like an empty diary.
  const [diary, setDiary] = useState<DiarySummary | null>(null);
  const [diaryState, setDiaryState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const loadDiary = useCallback(() => {
    if (guest) {
      setDiary(null);
      setDiaryState('ready');
      return () => undefined;
    }
    let live = true;
    setDiaryState('loading');
    getDiarySummary(todayKey())
      .then(summary => {
        if (!live) return;
        setDiary(summary);
        setDiaryState('ready');
      })
      .catch(() => {
        if (!live) return;
        setDiary(null);
        setDiaryState('failed');
      });
    return () => {
      live = false;
    };
  }, [guest]);
  useEffect(() => loadDiary(), [loadDiary]);
  const openDiary = () => requireAccount('Your skin diary is kept with your account.') && router.push(routes.diary);
  const diaryCard =
    diaryState === 'failed'
      ? { title: 'Your diary could not be loaded', body: 'Check your connection and try again.', action: 'Try again', onAction: () => void loadDiary() }
      : !diary
        ? { title: 'Start your skin diary', body: 'Note how your skin feels each day to see what helps and what does not.', action: 'Write today’s entry', onAction: openDiary }
        : diary.today_logged
          ? { title: 'Today’s entry is saved', body: diaryLine(diary), action: 'Open diary', onAction: openDiary }
          : { title: 'How is your skin today?', body: diaryLine(diary), action: 'Write today’s entry', onAction: openDiary };

  // Steps left out of the routine to fit the budget are not on the checklist either.
  const { steps: planSteps, rows: planRows } = useRoutinePlan();
  // "My Skincare Shelf" is for signed-in people only (a guest has no shelf).
  const { shelf, loaded: shelfLoaded } = useShelf();
  const coverage = useMemo(() => shelfCoverage(planRows, shelf), [planRows, shelf]);
  const hour = new Date().getHours();
  // From the evening greeting on, Today's ritual is the evening routine.
  const evening = hour >= 17;
  const checklist = evening ? home.eveningChecklist : home.morningChecklist;
  const items = checklist.filter(item => planSteps.some(step => step.id === item.id)).map(item => ({ ...item, done: isDone(item.id) }));
  const done = items.filter(item => item.done).length;
  // Whole days since the latest scan, once a weekly check-in is due; null before that or with no scan.
  const lastScanAt = scans[0]?.analysis.at;
  const daysSinceScan = lastScanAt ? Math.floor((Date.now() - new Date(lastScanAt).getTime()) / 86_400_000) : null;
  const checkInDays = daysSinceScan !== null && daysSinceScan >= SCAN_FOLLOW_UP_DAYS ? daysSinceScan : null;

  const showShelf = !guest && shelfLoaded;
  const showPicks = picks.length > 0;

  return (
    <div className="c-page c-home">
      <header className="c-home__head">
        <div className="c-home__hello">
          <p className="c-eyebrow">{greetingFor(hour)}</p>
          <h1 className="c-h1 c-home__title">{guest ? 'Hello there' : `Hello, ${name.split(' ')[0]}`}</h1>
          <p className="c-small">{view.dateLine}</p>
        </div>
        <a href={routes.notifications} className="c-icon-btn c-home__bell" aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}>
          <Icon paths={ICONS.bell} size={22} />
          {unread > 0 ? <span className="c-home__dot" aria-hidden="true" /> : null}
        </a>
      </header>

      <div className="c-dash">
        {checkInDays !== null ? (
          <Block span={12}>
            <EmptyCard
              title="Time for your weekly check-in"
              body={`Your last scan was ${checkInDays} days ago. A new photo lets Clara show what has changed since then.`}
              action="Start check-in"
              href={routes.scanIntro}
            />
          </Block>
        ) : null}

        <Block span={8}>
          {view.snapshot ? (
            <SnapshotCard
              photo={view.snapshot.photo}
              title={view.snapshot.title}
              subtitle={view.snapshot.subtitle}
              metrics={view.snapshot.metrics}
              onViewReport={() => requireAccount('An account keeps your full skin report and scan history.') && router.push(routes.skinReport)}
              scanAgainHref={routes.scanIntro}
            />
          ) : (
            <EmptyCard title="Get your first skin check" body="A face scan adds photo observations to the guidance from your answers." action="Start a face scan" href={routes.scanIntro} />
          )}
        </Block>
        <Block span={4}>
          <BadgeCard icon={icons.drop} eyebrow={view.focus.eyebrow} title={view.focus.title}>
            <p className="c-body">{view.focus.body}</p>
          </BadgeCard>
        </Block>

        <Block span={8} tablet={6}>
          <Section title="Today’s ritual" link="See routine" href={routes.routine}>
            <BadgeCard
              icon={evening ? icons.moon : icons.sun}
              eyebrow={evening ? 'Evening routine' : 'Morning routine'}
              title={routineComplete(items.length, done) ? `${evening ? 'Evening' : 'Morning'} routine completed` : `${done} of ${items.length} steps complete`}>
              <div
                className="c-progress c-home__ritualbar"
                role="progressbar"
                aria-label="Today’s ritual"
                aria-valuemin={0}
                aria-valuemax={items.length}
                aria-valuenow={done}>
                <span style={{ width: `${(100 * done) / Math.max(items.length, 1)}%` }} />
              </div>
              <div className="c-ritual">
                {items.map(item => (
                  <button key={item.id} type="button" className="c-ritual__item" aria-label={`${item.label}${item.done ? ', done' : ''}`} onClick={() => router.push(routes.routineStep(item.id))}>
                    <span className="c-check" aria-checked={item.done}>
                      <CheckTick />
                    </span>
                    {item.label}
                  </button>
                ))}
              </div>
            </BadgeCard>
          </Section>
        </Block>
        <Block span={4} tablet={6}>
          <Section title="Your progress" link="View all" href={routes.progress}>
            <WeekChart eyebrow="Routine - this week" title={`${week.activeDays} of 7 days active`} days={week.days} />
          </Section>
        </Block>

        <Block span={showShelf || (guest && showPicks) ? 4 : 12} tablet={showShelf || (guest && showPicks) ? 6 : 12} side={showShelf || (guest && showPicks)}>
          <Section title="Skin diary">
            {diaryState === 'loading' && !guest ? (
              <div className="c-card c-emptycard" aria-busy="true">
                <p className="c-body">Loading your diary…</p>
              </div>
            ) : (
              <EmptyCard title={diaryCard.title} body={diaryCard.body} action={diaryCard.action} onAction={diaryCard.onAction} />
            )}
          </Section>
        </Block>
        {showShelf ? (
          <Block span={8} tablet={6}>
            <Section title="My Skincare Shelf" link="Manage" href={routes.shelf}>
              <ShelfCoverageCard coverage={coverage} empty={shelf.length === 0} items={shelf} kicker={shelf.length ? `${shelf.length} product${shelf.length === 1 ? '' : 's'} you own` : 'Products you own'} href={routes.shelf} />
            </Section>
          </Block>
        ) : null}

        {showPicks ? (
          <Block span={8} rows={guest ? 2 : undefined}>
            <Section title="Picked for your skin" link="View all" href={routes.scanResult}>
              <div className="c-grid c-grid--two">
                {picks.map(product => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    liked={wishlist.has(product.id)}
                    onToggleLike={() => wishlist.toggle(product.id)}
                    onAdd={() => add(product.id)}
                    href={routes.product(product.id)}
                  />
                ))}
              </div>
            </Section>
          </Block>
        ) : null}
        {guest ? (
          <Block span={showPicks ? 4 : 12} tablet={showPicks ? 6 : 12} side={showPicks}>
            <Section title="Keep your progress">
              <EmptyCard
                title="Save your skin profile"
                body="You are using Clara as a guest, so everything stays in this browser. A free account saves your profile, routine and scans."
                action="Create free account"
                onAction={createAccount}
              />
            </Section>
          </Block>
        ) : (
          <Block span={showPicks ? 4 : 12} fill={false}>
            {/* The app's SkinNoteCard: the sparkle badge on the same card as Today's skin focus. */}
            <BadgeCard icon={icons.sparkle} eyebrow="A little skin note" title={home.note.title}>
              <p className="c-body">{home.note.body}</p>
            </BadgeCard>
          </Block>
        )}
      </div>
    </div>
  );
}
