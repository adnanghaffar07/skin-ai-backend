import { NativeModules, Platform } from 'react-native';
import { showAlert } from '../components/common/AppAlert';
import { buildSkinReportPdf, SkinReportData } from './skinReportPdf';

type ReportFileModule = {
  readAsset: (path: string) => Promise<string>;
  readFile: (path: string) => Promise<string>;
  /** iPhone: shows the share sheet; resolves whether the person saved or sent it. */
  sharePdf?: (base64: string, name: string) => Promise<boolean>;
  /** Android: saves to Downloads (Android 10+) or the app's cache, and returns a content:// address. */
  savePdf?: (base64: string, name: string) => Promise<{ place: 'downloads' | 'app'; uri: string }>;
  open?: (uri: string) => Promise<boolean>;
  share?: (uri: string, title: string) => Promise<boolean>;
};

const native = NativeModules.ReportFile as ReportFileModule | undefined;

/** The photos' file addresses (file://…), read into the PDF; one that is gone is left out. */
export type ReportInput = Omit<SkinReportData, 'photos'> & { photos: { label: string; uri?: string }[] };

const fileName = (createdOn: string) => `Clara skin report ${createdOn}.pdf`.replace(/\s+/g, '-');

/**
 * "Download report": makes the PDF on the phone, then on an iPhone shows the share sheet (Save to Files, Mail, Print…) and
 * on Android saves it to Downloads and offers to open or share it. Resolves when that is done; failures are explained.
 */
export async function downloadSkinReport(input: ReportInput): Promise<void> {
  if (!native) {
    showAlert('Report not available', 'Please update Clara to download your report.');
    return;
  }
  let base64: string;
  try {
    const [heading, body, bodySemiBold] = await Promise.all(
      ['fonts/AbhayaLibre-Bold.ttf', 'fonts/Inter-Regular.ttf', 'fonts/Inter-SemiBold.ttf'].map(path => native.readAsset(path)),
    );
    const photos = await Promise.all(
      input.photos.map(async photo => ({ label: photo.label, jpegOrPngBase64: photo.uri ? await native.readFile(photo.uri).catch(() => undefined) : undefined })),
    );
    base64 = await buildSkinReportPdf({ ...input, photos }, { heading, body, bodySemiBold });
  } catch (error) {
    console.warn('[report] could not be made', error);
    showAlert('Report not ready', 'Your report could not be made just now. Please try again.');
    return;
  }

  const name = fileName(input.createdOn);
  try {
    if (Platform.OS === 'ios' && native.sharePdf) {
      await native.sharePdf(base64, name);
      return;
    }
    if (native.savePdf && native.open && native.share) {
      const saved = await native.savePdf(base64, name);
      const { open, share } = native;
      if (saved.place === 'downloads') {
        showAlert('Report downloaded', `${name} is saved in your Downloads folder.`, [
          { text: 'Share', onPress: () => share(saved.uri, 'Clara skin report').catch(() => {}) },
          {
            text: 'Open',
            onPress: () => open(saved.uri).catch(() => showAlert('No PDF viewer', 'Install an app that opens PDF files, or find the report in your Downloads folder.')),
          },
        ]);
      } else {
        await share(saved.uri, 'Clara skin report');
      }
    }
  } catch (error) {
    console.warn('[report] could not be saved', error);
    showAlert('Report not saved', 'Your report could not be saved on this phone. Please check there is free space and try again.');
  }
}
