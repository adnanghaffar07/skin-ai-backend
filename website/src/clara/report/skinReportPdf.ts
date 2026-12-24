import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, PDFFont, PDFImage, PDFPage, rgb } from 'pdf-lib';
import { LOGO_PNG_BASE64, LOGO_SIZE } from './logo';
import { unseenLine } from '../analysis/scanCards';

/**
 * The downloadable skin report: an A4 PDF in Clara's colours and fonts with the person's latest scan, how each skin area
 * changed since the scan before, their routine and the disclaimer. Made on the phone (scan photos never leave it), from
 * the same data the Skin report screen shows. Fonts and photos arrive as base64 (read by the ReportFile native module).
 */

export type ReportArea = {
  title: string;
  /** What the latest scan found, e.g. "Mild, on cheeks". */
  reading: string;
  /** Compared with the scan before, e.g. "About the same"; missing with only one scan. */
  change?: string;
  /** 0-100, how strongly the latest scan shows it; no bar when it is not known. */
  score?: number;
};

export type ReportStep = { kicker: string; name: string };

/**
 * What Clara's AI made of the face scan: the AI service's one-line summary, what the scan assessed (each with its
 * level: "Not seen", "Mild"... or "Not assessed"), what was noticed about each finding with what can help, and how the
 * scan was read. Every part is optional: a guest has no AI summary, an older scan has no angles.
 */
export type ReportAi = {
  summary?: string;
  assessed: { name: string; level: string; found: boolean }[];
  notes: { title: string; text: string }[];
  method?: string;
  /** False when only the phone read the photo: then, as in the app, there is no "What the scan saw" table. */
  aiRead?: boolean;
  /** The photo problems the AI raised, one sentence each, as in the app's warning. */
  photoWarning?: string[];
};

export type SkinReportData = {
  name: string;
  skinType: string;
  /** "Scan comparison 2 December → 3 December" or "Scan from 3 December". */
  comparison: string;
  createdOn: string;
  photos: { label: string; jpegOrPngBase64?: string }[];
  areas: ReportArea[];
  morning: ReportStep[];
  evening: ReportStep[];
  ai?: ReportAi;
};

export type ReportFonts = { heading: string; body: string; bodySemiBold: string };

// Clara's palette (src/theme/colors.ts).
const hex = (value: string) => rgb(parseInt(value.slice(1, 3), 16) / 255, parseInt(value.slice(3, 5), 16) / 255, parseInt(value.slice(5, 7), 16) / 255);
const C = {
  page: hex('#FDF6F3'),
  card: hex('#FFFFFF'),
  rose: hex('#F7E9E8'),
  accent: hex('#9C6470'),
  navy: hex('#121E33'),
  text: hex('#3B3236'),
  muted: hex('#71636A'),
  line: hex('#EADCD8'),
  track: hex('#F0E2E0'),
};

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 40;
const CONTENT = A4.width - MARGIN * 2;

/** Splits text into lines that fit `width` at `size`. */
function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= width || !line) {
      line = next;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) {
    lines.push(line);
  }
  return lines;
}

const isPng = (base64: string) => base64.startsWith('iVBORw0KGgo');

export async function buildSkinReportPdf(data: SkinReportData, fonts: ReportFonts): Promise<string> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(`Clara skin report - ${data.name}`);
  doc.setAuthor('Clara Skin AI');
  doc.setCreator('Clara Skin AI');
  const heading = await doc.embedFont(fonts.heading, { subset: false });
  const body = await doc.embedFont(fonts.body, { subset: false });
  const bold = await doc.embedFont(fonts.bodySemiBold, { subset: false });
  const logo = await doc.embedPng(LOGO_PNG_BASE64);
  // The logo at a given height, its top at `top` (measured from the top of the page).
  const drawLogo = (x: number, top: number, height: number) => {
    const width = (LOGO_SIZE.width / LOGO_SIZE.height) * height;
    page.drawImage(logo, { x, y: A4.height - top - height, width, height });
    return width;
  };

  const photos: { label: string; image?: PDFImage }[] = [];
  for (const photo of data.photos) {
    let image: PDFImage | undefined;
    if (photo.jpegOrPngBase64) {
      image = await (isPng(photo.jpegOrPngBase64) ? doc.embedPng(photo.jpegOrPngBase64) : doc.embedJpg(photo.jpegOrPngBase64)).catch(() => undefined);
    }
    photos.push({ label: photo.label, image });
  }

  const pages: PDFPage[] = [];
  let page!: PDFPage;
  // y is measured from the top of the page, as a reader sees it; draw() turns it into PDF coordinates.
  let y = 0;
  const newPage = () => {
    page = doc.addPage([A4.width, A4.height]);
    page.drawRectangle({ x: 0, y: 0, width: A4.width, height: A4.height, color: C.page });
    pages.push(page);
    y = MARGIN;
    // Later pages carry a slim header, so a printed page still says whose report it is.
    if (pages.length > 1) {
      drawLogo(MARGIN, y - 4, 24);
      const who = `Skin report  ·  ${data.name}  ·  ${data.createdOn}`;
      text(who, A4.width - MARGIN - body.widthOfTextAtSize(who, 9), y + 5, body, 9, C.muted);
      y += 28;
      page.drawLine({ start: { x: MARGIN, y: A4.height - y }, end: { x: A4.width - MARGIN, y: A4.height - y }, thickness: 0.8, color: C.line });
      y += 24;
    }
  };
  const ensure = (room: number) => {
    if (y + room > A4.height - 70) {
      newPage();
    }
  };
  const text = (value: string, x: number, top: number, font: PDFFont, size: number, color = C.text) =>
    page.drawText(value, { x, y: A4.height - top - size, size, font, color });
  const box = (x: number, top: number, width: number, height: number, color = C.card, borderColor?: typeof C.line) =>
    page.drawRectangle({ x, y: A4.height - top - height, width, height, color, borderColor, borderWidth: borderColor ? 0.8 : 0 });
  /** A section heading, moved to a new page with what follows it when that would not fit (never left alone at the foot of a page). */
  const sectionTitle = (title: string, following = 26) => {
    ensure(34 + following);
    text(title, MARGIN, y, heading, 20, C.navy);
    y += 34;
  };

  newPage();

  // Header: the brand on the left, what this is and when it was made on the right.
  // The Clara Skin AI logo.
  drawLogo(MARGIN - 4, y - 10, 48);
  const kind = 'Skin report';
  text(kind, A4.width - MARGIN - bold.widthOfTextAtSize(kind, 10), y + 4, bold, 10, C.accent);
  const made = `Made on ${data.createdOn}`;
  text(made, A4.width - MARGIN - body.widthOfTextAtSize(made, 9), y + 20, body, 9, C.muted);
  y += 46;
  page.drawLine({ start: { x: MARGIN, y: A4.height - y }, end: { x: A4.width - MARGIN, y: A4.height - y }, thickness: 0.8, color: C.line });
  y += 22;

  // Who it is for.
  box(MARGIN, y, CONTENT, 86, C.rose);
  text('Skin analysis & progress', MARGIN + 18, y + 16, bold, 9, C.accent);
  text(data.name, MARGIN + 18, y + 30, heading, 22, C.navy);
  // The skin type may already say "skin" ("Combination skin") or not ("Combination").
  const skin = /\bskin$/i.test(data.skinType.trim()) ? data.skinType.trim() : `${data.skinType.trim()} skin`;
  text(`${skin}  ·  ${data.comparison}`, MARGIN + 18, y + 60, body, 10.5, C.muted);
  y += 86 + 26;

  // The scan photos (only the ones still on this phone).
  const shown = photos.filter(photo => photo.image);
  if (shown.length) {
    sectionTitle(shown.length > 1 ? 'Your scans, side by side' : 'Your latest scan');
    // Two photos of 180 x 210 side by side (one alone sits in the middle), so the whole scan fits on the first page.
    const gap = 16;
    const width = 180;
    const height = 210;
    const left = MARGIN + (CONTENT - (shown.length * width + (shown.length - 1) * gap)) / 2;
    ensure(height + 30);
    shown.forEach((photo, index) => {
      const x = left + index * (width + gap);
      const image = photo.image as PDFImage;
      // Fit inside the frame and centre it (the rose card shows round the edges of a photo of another shape).
      const scale = Math.min(width / image.width, height / image.height);
      const w = image.width * scale;
      const h = image.height * scale;
      box(x, y, width, height, C.rose);
      page.drawImage(image, { x: x + (width - w) / 2, y: A4.height - y - height + (height - h) / 2, width: w, height: h });
      // A thin frame over the edges of the photo.
      page.drawRectangle({ x, y: A4.height - y - height, width, height, borderColor: C.line, borderWidth: 0.8 });
      const label = photo.label;
      text(label, x + (width - body.widthOfTextAtSize(label, 10)) / 2, y + height + 8, body, 10, C.muted);
    });
    y += height + 34;
  }

  // Each skin area: what the latest scan found, how it changed, and a bar for how strongly it shows.
  sectionTitle('Your skin at a glance');
  // A 2 x 2 grid of cards: the area and its score, what the scan found, how it changed, and a bar for how strongly it shows.
  const cardGap = 12;
  const cardWidth = (CONTENT - cardGap) / 2;
  const cardHeight = 84;
  data.areas.forEach((area, index) => {
    const column = index % 2;
    if (column === 0) {
      ensure(cardHeight + cardGap);
    }
    const x = MARGIN + column * (cardWidth + cardGap);
    box(x, y, cardWidth, cardHeight, C.card, C.line);
    text(area.title, x + 16, y + 14, bold, 12.5, C.navy);
    text(area.reading, x + 16, y + 33, body, 10.5, C.muted);
    if (area.change) {
      text(area.change, x + 16, y + 49, body, 10, C.accent);
    }
    if (typeof area.score === 'number') {
      const score = `${Math.round(area.score)}/100`;
      text(score, x + cardWidth - 16 - body.widthOfTextAtSize(score, 9), y + 16, body, 9, C.muted);
      const barWidth = cardWidth - 32;
      page.drawRectangle({ x: x + 16, y: A4.height - y - 72, width: barWidth, height: 4, color: C.track });
      page.drawRectangle({ x: x + 16, y: A4.height - y - 72, width: Math.max(2, (barWidth * Math.min(100, Math.max(0, area.score))) / 100), height: 4, color: C.accent });
    }
    if (column === 1 || index === data.areas.length - 1) {
      y += cardHeight + cardGap;
    }
  });
  y += 18;

  // What Clara's AI found in the scan: its summary, what it assessed, and what it noticed with what can help.
  const ai = data.ai;
  if (ai && (ai.summary || ai.assessed.length || ai.notes.length)) {
    sectionTitle('What Clara’s AI found');
    if (ai.summary) {
      const lines = wrap(ai.summary, body, 11, CONTENT - 36);
      const boxHeight = 30 + lines.length * 15;
      ensure(boxHeight + 12);
      box(MARGIN, y, CONTENT, boxHeight, C.rose);
      text('AI summary', MARGIN + 18, y + 12, bold, 8.5, C.accent);
      lines.forEach((line, n) => text(line, MARGIN + 18, y + 28 + n * 15, body, 11, C.navy));
      y += boxHeight + 14;
    }
    // As on the Scan tab: the table lists what the scan saw; areas it could not check are named once below it.
    if (ai.photoWarning?.length) {
      const lines = ai.photoWarning.flatMap(sentence => wrap(sentence, body, 10.5, CONTENT - 36));
      const warnHeight = 30 + lines.length * 14;
      ensure(warnHeight + 12);
      box(MARGIN, y, CONTENT, warnHeight, C.rose);
      text('About this photo', MARGIN + 18, y + 12, bold, 8.5, C.accent);
      lines.forEach((line, n) => text(line, MARGIN + 18, y + 28 + n * 14, body, 10.5, C.navy));
      y += warnHeight + 14;
    }
    const tableRows = ai.aiRead === false ? [] : ai.assessed;
    const seenRows = tableRows.filter(item => item.level !== 'Not assessed' && item.level !== 'Not sure');
    const unchecked = tableRows.filter(item => !seenRows.includes(item)).map(item => item.name.toLowerCase());
    if (seenRows.length) {
      const rowHeight = 26;
      const tableHeight = 34 + seenRows.length * rowHeight;
      ensure(tableHeight + 12);
      box(MARGIN, y, CONTENT, tableHeight, C.card, C.line);
      text('What the scan saw', MARGIN + 18, y + 14, bold, 8.5, C.accent);
      seenRows.forEach((item, n) => {
        const top = y + 34 + n * rowHeight;
        if (n > 0) {
          page.drawLine({ start: { x: MARGIN + 18, y: A4.height - top + 4 }, end: { x: A4.width - MARGIN - 18, y: A4.height - top + 4 }, thickness: 0.5, color: C.line });
        }
        text(item.name, MARGIN + 18, top + 4, body, 11, C.text);
        const font = item.found ? bold : body;
        text(item.level, A4.width - MARGIN - 18 - font.widthOfTextAtSize(item.level, 10.5), top + 4, font, 10.5, item.found ? C.accent : C.muted);
      });
      y += tableHeight + 14;
    }
    if (unchecked.length) {
      const line = unseenLine(seenRows.length, unchecked) ?? '';
      const lines = wrap(line, body, 10, CONTENT);
      ensure(lines.length * 13 + 14);
      lines.forEach((l, n) => text(l, MARGIN, y + n * 13, body, 10, C.muted));
      y += lines.length * 13 + 14;
    }
    ai.notes.forEach(note => {
      const lines = wrap(note.text, body, 10.5, CONTENT - 36);
      const noteHeight = 40 + lines.length * 14;
      ensure(noteHeight + 10);
      box(MARGIN, y, CONTENT, noteHeight, C.card, C.line);
      text(note.title, MARGIN + 18, y + 14, bold, 12, C.navy);
      lines.forEach((line, n) => text(line, MARGIN + 18, y + 34 + n * 14, body, 10.5, C.text));
      y += noteHeight + 10;
    });
    if (ai.method) {
      const lines = wrap(ai.method, body, 9, CONTENT);
      ensure(lines.length * 12 + 10);
      lines.forEach((line, n) => text(line, MARGIN, y + n * 12, body, 9, C.muted));
      y += lines.length * 12;
    }
    y += 22;
  }

  // The routine, morning and evening side by side.
  const columns: [string, ReportStep[]][] = [
    ['Morning', data.morning],
    ['Evening', data.evening],
  ];
  const colWidth = (CONTENT - 16) / 2;
  const lineHeight = 14;
  const columnHeight = (steps: ReportStep[]) =>
    44 + steps.reduce((sum, step) => sum + 16 + wrap(step.name, body, 10.5, colWidth - 36).length * lineHeight + 6, 0);
  const height = Math.max(...columns.map(([, steps]) => columnHeight(steps)), 70);
  sectionTitle('Your personalized routine', height + 10);
  columns.forEach(([title, steps], index) => {
    const x = MARGIN + index * (colWidth + 16);
    box(x, y, colWidth, height, C.card, C.line);
    text(title, x + 18, y + 14, heading, 16, C.navy);
    let top = y + 44;
    if (!steps.length) {
      text('No steps yet', x + 18, top, body, 10.5, C.muted);
    }
    steps.forEach((step, n) => {
      text(`${n + 1}. ${step.kicker}`, x + 18, top, bold, 8.5, C.accent);
      top += 14;
      for (const line of wrap(step.name, body, 10.5, colWidth - 36)) {
        text(line, x + 18, top, body, 10.5, C.text);
        top += lineHeight;
      }
      top += 8;
    });
  });
  y += height + 26;

  // Footer on every page: the disclaimer and the page number.
  const disclaimer =
    'AI observations are informational, not a diagnosis. Clara gives cosmetic skincare guidance from a photo and your answers; results can be wrong, especially in poor light. See a doctor or dermatologist about any skin condition or concern.';
  pages.forEach((each, index) => {
    page = each;
    const lines = wrap(disclaimer, body, 8.5, CONTENT);
    const top = A4.height - 34 - lines.length * 11;
    page.drawLine({ start: { x: MARGIN, y: A4.height - top + 8 }, end: { x: A4.width - MARGIN, y: A4.height - top + 8 }, thickness: 0.6, color: C.line });
    lines.forEach((line, n) => text(line, MARGIN, top + n * 11, body, 8.5, C.muted));
    const number = `${index + 1} / ${pages.length}`;
    text(number, A4.width - MARGIN - body.widthOfTextAtSize(number, 8.5), A4.height - 24, body, 8.5, C.muted);
  });

  return doc.saveAsBase64();
}
