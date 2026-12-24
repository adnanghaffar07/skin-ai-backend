'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { compareScans, describeChange, MetricChange, scanFromStored } from '@/clara/analysis/present';
import { scanCards } from '@/clara/analysis/scanCards';
import { scanTag } from '@/clara/api/scanFindings';
import { images } from '@/clara/assets/images';
import type { MetricIconName } from '@/clara/components/home/metricIcons';
import { useFindings, usePhotoReadings, useScanPhotoIssues } from '@/clara/hooks/useFindings';
import { useShelf } from '@/clara/hooks/useShelf';
import { routineStatus } from '@/clara/profile/routineStatus';
import { shelfCoverage } from '@/clara/profile/shelfCoverage';
import { buildProfile } from '@/clara/profile/skinProfile';
import { useRoutinePlan } from '@/clara/profile/useRoutinePlan';
import { reportAi } from '@/clara/report/reportAi';
import { useAnswers } from '@/clara/store/AnswersContext';
import { usePlan } from '@/clara/store/PlanContext';
import { useRoutine } from '@/clara/store/RoutineContext';
import { useScans } from '@/clara/store/ScansContext';
import { useUser } from '@/clara/store/UserContext';
import { dayMonthYear } from '@/clara/utils/dates';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { icons } from '@/web/ui/cards';
import { EmptyState, ICONS, Img, PageHead } from '@/web/ui/kit';
import { MetricIcon } from '@/web/ui/progress/ScanOverview';

const CHANGE_STATUS: Record<MetricChange['direction'], string> = { lower: 'Lower than last scan', same: 'About the same', higher: 'Higher than last scan' };
// The sparkline is 38px tall and smaller y values are drawn higher; 4px is kept clear at the top and bottom.
const chartY = (score: number) => Math.round(4 + (score / 100) * 30);
const W = 78;
const H = 38;

/** The app's Sparkline: a trend line that draws itself in, with a soft fill under it. */
function Sparkline({ id, points, tone, delay }: { id: string; points: number[]; tone: 'up' | 'flat'; delay: number }) {
  const step = W / (points.length - 1);
  const length = 1.1 * points.reduce((sum, y, i) => (i ? sum + Math.hypot(step, y - points[i - 1]) : 0), 0);
  const line = points.map((y, i) => `${i ? 'L' : 'M'}${(i * step).toFixed(1)} ${y}`).join(' ');
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className={`c-prog-spark c-prog-spark--${tone}`} aria-hidden="true" style={{ ['--len' as string]: `${length}px`, ['--delay' as string]: `${350 + delay}ms` }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="currentColor" stopOpacity={0.4} />
          <stop offset="1" stopColor="currentColor" stopOpacity={0} />
        </linearGradient>
      </defs>
      <path className="c-prog-spark__area" d={`${line} L${W} ${H} L0 ${H} Z`} fill={`url(#${id})`} />
      <path className="c-prog-spark__line" d={line} stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" fill="none" strokeDasharray={`${length} ${length}`} />
    </svg>
  );
}

/** The app's SkinReportScreen: the report from the scans made here, with a PDF download. */
export default function SkinReportPage() {
  return (
    <AppShell>
      <SkinReport />
    </AppShell>
  );
}

function SkinReport() {
  const { name } = useUser();
  const { scans } = useScans();
  const { answers } = useAnswers();
  const { steps, rows } = useRoutinePlan();
  const { shelf } = useShelf();
  const owned = useMemo(() => shelfCoverage(rows, shelf).owned, [rows, shelf]);
  const { isDone } = useRoutine();
  const { plan } = usePlan();
  const kept = usePhotoReadings();
  const { ai: newestAi } = useFindings();
  const photoIssues = useScanPhotoIssues(scans[0]?.id);
  const [making, setMaking] = useState(false);
  const skinType = answers.skinType?.[0];

  const report = useMemo(() => {
    if (!scans[0]) return null;
    const latest = scanFromStored(scans[0], skinType);
    const previous = scans[1] ? scanFromStored(scans[1], skinType) : null;
    const changes = scans[1] ? compareScans(scans[0], scans[1], newestAi ?? undefined, kept[scanTag(scans[1].id)]) : [];
    const cards = scanCards(latest.metrics, newestAi);
    const glance = cards.map(card => {
      const reading = scans[0].analysis.metrics.find(item => item.id === card.id);
      const change = changes.find(item => item.id === card.id);
      const changed = change ? CHANGE_STATUS[change.direction] : undefined;
      const trend = change?.direction === 'lower' ? ('up' as const) : ('flat' as const);
      // Where the AI read this area (or it was clear or not seen), no phone score or chart beside its level.
      if (!reading || card.finding || card.status === 'Not seen') {
        return { id: card.id, icon: card.icon as MetricIconName, title: card.title, status: changed ?? card.status, reading: card.status, change: changed, score: undefined, trend, points: undefined };
      }
      const history = [...scans].reverse().flatMap(scan => scan.analysis.metrics.find(item => item.id === reading.id)?.score ?? []);
      const points = (history.length > 1 ? history : [history[0] ?? 0, history[0] ?? 0]).map(chartY);
      return { id: card.id, icon: card.icon as MetricIconName, title: card.title, status: changed ?? reading.note, reading: card.status, change: changed, score: reading.score, trend, points };
    });
    return { latest, previous, glance, changed: changes.map(describeChange) };
  }, [scans, skinType, kept, newestAi]);
  // The identity line on wide screens: sensitivity and concerns from the person's own answers.
  const profile = useMemo(() => buildProfile(answers), [answers]);

  const morning = steps.filter(step => step.period === 'morning').length;
  const evening = steps.length - morning;
  const morningDone = steps.filter(step => step.period === 'morning' && isDone(step.id)).length;
  const eveningDone = steps.filter(step => step.period !== 'morning' && isDone(step.id)).length;

  if (!report) {
    return (
      <div className="c-page c-narrow">
        <PageHead eyebrow="Your scan" title="Skin report" back fallback={routes.progress} />
        <EmptyState icon={ICONS.sparkle} title="No report yet" body="Your skin report appears here after your first face scan." action="Start a face scan" href={routes.scanIntro} />
      </div>
    );
  }

  const { latest, previous, glance, changed } = report;
  const sensitivity = profile.sensitivity ? `${profile.sensitivity[0].toUpperCase()}${profile.sensitivity.slice(1)} sensitive` : null;
  const concerns = profile.concerns.slice(0, 3).map(item => item.replace(/-/g, ' '));
  const comparison = !previous
    ? `Scan from ${latest.dateLabel}`
    : previous.dateLabel === latest.dateLabel
      ? `Two scans on ${latest.dateLabel}`
      : `Scan comparison ${previous.dateLabel} → ${latest.dateLabel}`;

  const download = async () => {
    if (making) return;
    setMaking(true);
    try {
      const routine = (period: 'morning' | 'evening') => steps.filter(step => step.period === period).map(step => ({ kicker: step.kicker, name: owned[step.id]?.name ?? step.name }));
      // Loaded only when asked: the PDF maker is a large piece of code.
      const { downloadSkinReport } = await import('@/web/ui/progress/downloadReport');
      await downloadSkinReport({
        name,
        skinType: latest.skinType,
        comparison,
        createdOn: dayMonthYear(new Date()),
        photos: [...(previous ? [{ label: `Previous - ${previous.dateLabel}`, uri: previous.photoUri }] : []), { label: `Latest - ${latest.dateLabel}`, uri: latest.photoUri }],
        areas: glance.map(item => ({ title: item.title, reading: item.reading, change: item.change, score: item.score })),
        morning: routine('morning'),
        evening: routine('evening'),
        ai: reportAi(scans[0].analysis, plan, newestAi, photoIssues),
      });
    } finally {
      setMaking(false);
    }
  };

  return (
    <div className="c-page c-prog-report">
      <PageHead
        eyebrow="Your scan"
        title="Skin report"
        back
        fallback={routes.progress}
        right={
          <button type="button" className="c-icon-btn c-prog-download" aria-label="Download report as PDF" aria-busy={making} onClick={download}>
            {making ? (
              <span className="c-spinner c-prog-download__spin" role="status" aria-label="Making your report" />
            ) : (
              <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 4V15M12 15L7.5 10.5M12 15L16.5 10.5M5 19H19" />
              </svg>
            )}
            <span className="c-on-wide c-prog-download__text">Download PDF</span>
          </button>
        }
      />
      <div className="c-prog-report__grid">
        <section className="c-prog-report__col c-prog-report__identity">
          <div className="c-prog-profile">
            <Img source={latest.photoUri ? { uri: latest.photoUri } : images.scanNoPhoto} alt="" className="c-prog-profile__photo" />
            <div className="c-prog-profile__text">
              <p className="c-eyebrow">Skin analysis & progress</p>
              <p className="c-prog-profile__name">{name}</p>
              <p className="c-prog-profile__meta">{comparison}</p>
            </div>
            <dl className="c-prog-facts c-on-wide">
              <div>
                <dt>Skin type</dt>
                <dd>{latest.skinType}</dd>
              </div>
              {sensitivity ? (
                <div>
                  <dt>Sensitivity</dt>
                  <dd>{sensitivity}</dd>
                </div>
              ) : null}
              {concerns.length ? (
                <div>
                  <dt>Concerns</dt>
                  <dd className="c-prog-facts__caps">{concerns.join(', ')}</dd>
                </div>
              ) : null}
            </dl>
          </div>
        </section>

        <section className="c-prog-report__col c-prog-report__glance">
          <h2 className="c-h3">Your skin at a glance</h2>
          <div className="c-prog-glance">
            {glance.map((item, index) => (
              <div key={item.id} className="c-prog-glance__row">
                <span className="c-prog-glance__badge">
                  <MetricIcon icon={item.icon} size={22} />
                </span>
                <span className="c-prog-glance__text">
                  <span className="c-prog-glance__title">{item.title}</span>
                  {/* Phones keep the app's single line (the change, else the reading); wide screens show both. */}
                  <span className={`c-prog-glance__status c-prog-glance__status--${item.trend} c-on-phone`}>{item.status}</span>
                  <span className="c-prog-glance__value c-on-wide">{item.reading}</span>
                  {item.change ? <span className={`c-prog-glance__status c-prog-glance__status--${item.trend} c-on-wide`}>{item.change}</span> : null}
                </span>
                {item.points ? <Sparkline id={`spark-${item.id}`} points={item.points} tone={item.trend} delay={index * 250} /> : null}
              </div>
            ))}
          </div>
        </section>

        {previous ? (
          <section className="c-prog-report__col c-prog-report__changes">
            <h2 className="c-h3">Visible changes</h2>
            <div className="c-prog-visible-card">
              <div className="c-prog-visible">
                {[previous, latest].map((scan, index) => (
                  <div key={scan.id} className="c-prog-visible__side">
                    {scan.photoUri ? <Img source={scan.photoUri} alt="" className="c-prog-visible__photo" /> : <span className="c-prog-visible__photo c-prog-nophoto">No photo saved</span>}
                    <span className="c-prog-compare__label">{`${index ? 'Latest' : 'Previous'} scan`}</span>
                    <span className="c-prog-compare__label c-prog-nowrap">{scan.dateLabel}</span>
                  </div>
                ))}
              </div>
              {changed.length ? (
                <div className="c-prog-changed c-on-wide">
                  <p className="c-prog-changed__label">What changed</p>
                  <ul className="c-prog-changed__list">
                    {changed.slice(0, 4).map(item => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        <section className="c-prog-report__col c-prog-report__routine">
          <h2 className="c-h3">Personalized routine</h2>
          <div className="c-prog-routines">
            {(
              [
                { title: 'Morning', icon: icons.sun, tone: 'morning', status: routineStatus(morning, morningDone) },
                { title: 'Evening', icon: icons.moon, tone: 'evening', status: routineStatus(evening, eveningDone) },
              ] as const
            ).map(card => (
              <Link key={card.title} href={routes.routine} className={`c-prog-routine c-prog-routine--${card.tone}`} aria-label={`${card.title} routine, ${card.status}`}>
                <Img source={card.icon} alt="" className="c-prog-routine__icon" />
                <span className="c-prog-routine__title">{card.title}</span>
                <span className="c-prog-routine__steps">{card.status}</span>
              </Link>
            ))}
          </div>
          <p className="c-small">AI observations are informational, not a diagnosis.</p>
        </section>
      </div>
    </div>
  );
}
