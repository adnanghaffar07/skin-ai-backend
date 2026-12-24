'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { useScan } from '@/clara/hooks/useScan';
import { routes } from '@/web/routes';
import AppShell from '@/web/ui/AppShell';
import { PageHead } from '@/web/ui/kit';
import ScanOverview from '@/web/ui/progress/ScanOverview';

/** The app's ScanDetailScreen: one scan from Scan history (or a photo on the comparison), with its own results. */
export default function ScanDetailPage() {
  return (
    <AppShell>
      <ScanDetail />
    </AppShell>
  );
}

function ScanDetail() {
  const router = useRouter();
  const scanId = useSearchParams().get('id') ?? '';
  const { scan } = useScan(scanId);
  return (
    <div className="c-page c-prog-detail">
      <PageHead eyebrow="Past scan" title={scan ? scan.dateLabel : 'Scan'} back fallback={routes.progress} />
      <ScanOverview scanId={scanId} onScanAgain={() => router.push(routes.scanIntro)} wide />
    </div>
  );
}
