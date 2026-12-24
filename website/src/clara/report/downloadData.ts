import { NativeModules, Platform } from 'react-native';
import { showAlert } from '../components/common/AppAlert';

type FileModule = {
  /** iPhone: saves the text as a file and shows the share sheet (Save to Files, Mail…). */
  shareText?: (text: string, name: string) => Promise<boolean>;
  /** Android: saves to Downloads (Android 10+) or the app's cache; returns a content:// address. */
  saveText?: (text: string, name: string, mime: string) => Promise<{ place: 'downloads' | 'app'; uri: string }>;
  shareAs?: (uri: string, title: string, mime: string) => Promise<boolean>;
};

const native = NativeModules.ReportFile as FileModule | undefined;
const MIME = 'application/json';

/** The export's file name, with the day it was made: clara-data-export-2026-12-05.json. */
export const exportFileName = (now = new Date()) => {
  // The person's own day, not the UTC one (just after midnight in Pakistan it is still the day before in UTC).
  const pad = (n: number) => String(n).padStart(2, '0');
  return `clara-data-export-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
};

/**
 * "Download my data": the export is saved as a JSON file, like the PDF report, instead of being handed to the share
 * sheet as one long message (Android refuses messages that large, so the button seemed to do nothing).
 */
export async function saveDataExport(data: unknown): Promise<void> {
  const text = JSON.stringify(data, null, 2);
  const name = exportFileName();
  if (Platform.OS === 'ios' && native?.shareText) {
    await native.shareText(text, name);
    return;
  }
  if (native?.saveText && native.shareAs) {
    const saved = await native.saveText(text, name, MIME);
    const { shareAs } = native;
    if (saved.place === 'downloads') {
      showAlert('Your data is downloaded', `${name} is saved in your Downloads folder.`, [
        { text: 'Close', style: 'cancel' },
        { text: 'Share', onPress: () => shareAs(saved.uri, 'Clara data export', MIME).catch(() => {}) },
      ]);
    } else {
      await shareAs(saved.uri, 'Clara data export', MIME);
    }
    return;
  }
  showAlert('Update Clara', 'Please update Clara to download your data.');
}
