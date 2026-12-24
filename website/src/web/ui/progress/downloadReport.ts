import { showAlert } from '@/clara/components/common/AppAlert';
import { buildSkinReportPdf, type SkinReportData } from '@/clara/report/skinReportPdf';

/** The app's ReportInput: photos arrive as addresses and are read into the PDF here; one that cannot be read is left out. */
export type ReportInput = Omit<SkinReportData, 'photos'> & { photos: { label: string; uri?: string }[] };

const FONTS = [
  new URL('../../../clara/assets/fonts/AbhayaLibre-Bold.ttf', import.meta.url),
  new URL('../../../clara/assets/fonts/Inter-Regular.ttf', import.meta.url),
  new URL('../../../clara/assets/fonts/Inter-SemiBold.ttf', import.meta.url),
];

const toBase64 = (bytes: Uint8Array) => {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
};

const fontBase64 = async (url: URL) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`font ${response.status}`);
  return toBase64(new Uint8Array(await response.arrayBuffer()));
};

/** Any photo the browser can show, as JPEG base64 (the PDF takes only JPEG or PNG). */
const photoBase64 = (uri: string) =>
  new Promise<string>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');
      if (!context) return reject(new Error('no canvas'));
      context.drawImage(image, 0, 0);
      resolve(canvas.toDataURL('image/jpeg', 0.9).split(',')[1]);
    };
    image.onerror = reject;
    image.src = uri;
  });

const fileName = (createdOn: string) => `Clara skin report ${createdOn}.pdf`.replace(/\s+/g, '-');

/** "Download report" on the web: makes the PDF in the browser (photos never leave it) and saves it as a download. */
export async function downloadSkinReport(input: ReportInput): Promise<void> {
  let base64: string;
  try {
    const [heading, body, bodySemiBold] = await Promise.all(FONTS.map(fontBase64));
    const photos = await Promise.all(
      input.photos.map(async photo => ({ label: photo.label, jpegOrPngBase64: photo.uri ? await photoBase64(photo.uri).catch(() => undefined) : undefined })),
    );
    base64 = await buildSkinReportPdf({ ...input, photos }, { heading, body, bodySemiBold });
  } catch (error) {
    console.warn('[report] could not be made', error);
    showAlert('Report not ready', 'Your report could not be made just now. Please try again.');
    return;
  }
  try {
    const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName(input.createdOn);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  } catch (error) {
    console.warn('[report] could not be saved', error);
    showAlert('Report not saved', 'Your report could not be saved. Please try again.');
  }
}
