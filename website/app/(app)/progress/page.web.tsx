'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { compareScans, describeChange, scanFromStored } from '@/clara/analysis/present';
import { scanTag } from '@/clara/api/scanFindings';
import { useFindings, usePhotoReadings } from '@/clara/hooks/useFindings';
import { useAnswers } from '@/clara/store/AnswersContext';
import { useScans } from '@/clara/store/ScansContext';
import { useAccountGate } from '@/web/hooks';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { EmptyCard } from '@/web/ui/cards';
import { Button, EmptyState, Icon, ICONS, Img } from '@/web/ui/kit';
import ScanOverview from '@/web/ui/progress/ScanOverview';

/** The Skin report screen; not in routes.ts yet. */
const SKIN_REPORT = routes.skinReport;

/** The time of day a scan was made ("2:41 PM"), so several scans on one day can be told apart. */
const timeOf = (at?: string) => (at ? new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '');

/**
 * The app's ProgressScreen (the Scan tab): the latest scan's results, then progress from the scans made here: the two
 * latest side by side, what changed, the full report and Scan history.
 */
export default function ProgressPage() {
  return (
    <AppShell>
      <Progress />
    </AppShell>
  );
}

function Progress() {
  const router = useRouter();
  const { scans } = useScans();
  const { guest, createAccount, signIn } = useAccountGate();
  const { answers } = useAnswers();
  const skinType = answers.skinType?.[0];
  const startScan = () => router.push(routes.scanIntro);
  // Recent scans: the latest two on a computer, the rest one select away (a phone always lists them all, as the app does).
  const [allScans, setAllScans] = useState(false);

  const shown = useMemo(() => scans.map(item => scanFromStored(item, skinType)), [scans, skinType]);
  const [latest, previous] = shown;
  const { ai } = useFindings();
  const kept = usePhotoReadings();
  const changes = useMemo(
    () => (scans.length > 1 ? compareScans(scans[0], scans[1], ai, kept[scanTag(scans[1].id)]).map(describeChange) : []),
    [scans, ai, kept],
  );
  // Progress, the full report and Scan history, or the account and first-scan cards.
  const followUp = (
    <>
      {/* Scan history is a saved-history feature, so a guest is asked for an account first. */}
      {guest ? (
        <div className="c-prog__guest">
          <EmptyCard
            title="Save your progress"
            body="A free account keeps your scan history, so you can compare scans and see what changed over time."
            action="Create free account"
            onAction={createAccount}
          />
          <button type="button" className="c-link c-prog__signin" onClick={signIn}>
            I already have an account
          </button>
        </div>
      ) : null}

      {!latest && !guest ? (
        <EmptyState icon={ICONS.camera} title="No scans yet" body="Take a face scan to start your history. A second scan lets you compare what changed." action="Start a face scan" onAction={startScan} />
      ) : null}
      {!latest && guest ? <EmptyCard title="No scans yet" body="Take a face scan to start your history. A second scan lets you compare what changed." action="Start a face scan" onAction={startScan} /> : null}

      {!guest && latest && previous ? (
        <div className="c-prog__compare">
          <h2 className="c-h3">Your progress</h2>
          <div className="c-prog-compare">
            {[previous, latest].map((scan, index) => (
              <Link key={scan.id} href={routes.scanDetail(scan.id)} className="c-prog-compare__side" aria-label={`Open the ${index ? 'latest' : 'previous'} scan, ${scan.dateLabel}`}>
                {scan.photoUri ? (
                  <Img source={scan.photoUri} alt="" className="c-prog-compare__photo" />
                ) : (
                  <span className="c-prog-compare__photo c-prog-nophoto">No photo saved</span>
                )}
                <span className="c-prog-compare__label">{`${index ? 'Latest' : 'Previous'} - ${scan.dateLabel}`}</span>
              </Link>
            ))}
          </div>
          {changes.length > 0 ? (
        <div className="c-prog-changed">
          <p className="c-prog-changed__label">What changed</p>
          <ul className="c-prog-changed__list">
            {changes.slice(0, 3).map(item => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
          ) : null}
        </div>
      ) : null}

      {!guest && latest ? (
        <div className="c-prog__history">
          <Button variant="outline" block href={SKIN_REPORT}>
            Full skin report
          </Button>
          <div className="c-prog__history-head">
            <h2 className="c-h3">
              <span className="c-on-wide">Recent scans</span>
              <span className="c-on-phone">Scan history</span>
            </h2>
            {shown.length > 2 ? (
              <button type="button" className="c-link c-prog__history-all" aria-expanded={allScans} onClick={() => setAllScans(value => !value)}>
                {allScans ? 'Show less' : `View all (${shown.length})`}
              </button>
            ) : null}
          </div>
          <div className={allScans ? 'c-prog-history' : 'c-prog-history is-short'}>
            {shown.map((scan, index) => (
              <Link key={scan.id} href={routes.scanDetail(scan.id)} className="c-prog-history__row">
                <span className="c-prog-history__title">{index === 0 ? 'Latest scan' : 'Earlier scan'}</span>
                <span className="c-prog-history__meta">{`${scan.dateLabel}, ${timeOf(scans[index]?.analysis.at)} - ${scan.skinType}`}</span>
              </Link>
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
  const title = !latest ? 'Your skin, scan by scan.' : 'What Clara noticed about your skin.';

  return (
    <div className="c-page c-prog">
      <header className="c-home__head">
        <div>
          <p className="c-eyebrow">{latest ? `Your scan - ${latest.dateLabel}` : 'Your scan'}</p>
          <h1 className="c-h1 c-prog__title">{title}</h1>
        </div>
        <Link href={routes.notifications} className="c-icon-btn c-home__bell" aria-label="Notifications">
          <Icon paths={ICONS.bell} size={22} />
        </Link>
      </header>

      <div className={latest ? 'c-prog__grid c-prog__grid--results' : 'c-prog__grid c-prog__grid--single'}>
        {latest ? (
          <div className="c-prog__col">
            <ScanOverview onScanAgain={startScan} onOpenShop={() => router.push(routes.scanResult)} wide aside={followUp} />
          </div>
        ) : null}

        {latest ? null : <div className="c-prog__col">{followUp}</div>}
      </div>
    </div>
  );
}
