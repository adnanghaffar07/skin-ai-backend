'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { routes } from '@/web/routes';
import { getScanPhotos, pickPhoto, setScanPhotos, useScanAgeGuard } from '@/web/scanSession';
import { FlowAside } from '@/web/ui/FlowAside';
import { BackButton, Button } from '@/web/ui/kit';

/** The app's PhotoReviewScreen: a photo chosen from the computer, before it is read. */
export default function PhotoReviewPage() {
  useScanAgeGuard();
  const router = useRouter();
  const [photo, setPhoto] = useState<string | null>(null);

  useEffect(() => {
    const uri = getScanPhotos()?.photoUri;
    // Nothing to review (the page was reloaded): back to the scan.
    if (!uri) router.replace(routes.faceScan);
    else setPhoto(uri);
  }, [router]);

  // The photo came from the computer, so "another photo" opens the picker again rather than the camera.
  const chooseAnother = async () => {
    const uri = await pickPhoto().catch(() => null);
    if (!uri) return;
    setScanPhotos({ photoUri: uri, fromLibrary: true });
    setPhoto(uri);
  };

  return (
    <div className="c-flow c-flow--split c-scanflow">
      <div className="c-flow__col c-flow__col--center c-scanflow__col c-review">
        <div className="c-scanflow__back">
          <BackButton fallback={routes.faceScan} />
        </div>
        <p className="c-scanflow__eyebrow">Photo review</p>
        <h1 className="c-facescan__title">How does this look?</h1>
        <div className="c-review__frame c-flow__inline-visual">{photo ? <img src={photo} alt="The photo you chose" /> : null}</div>
        <p className="c-review__caption">Wearing glasses? Retake the photo without them</p>
        <div className="c-flow__spacer" />
        <div className="c-review__actions">
          <Button block onClick={() => router.push(routes.analysing)} disabled={!photo}>
            Analyze this photo
          </Button>
          <Button block variant="outline" onClick={chooseAnother}>
            Choose another photo
          </Button>
        </div>
      </div>
      {photo ? <FlowAside>{<img src={photo} alt="" />}</FlowAside> : null}
    </div>
  );
}
