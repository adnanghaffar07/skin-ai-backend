/** One piece of a legal page: the title, the "Last updated" line, a section heading or a paragraph. */
export type LegalBlock = { kind: 'title' | 'date' | 'heading' | 'paragraph'; text: string };

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

const plain = (html: string) =>
  html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (match, code: string) => {
      if (ENTITIES[code.toLowerCase()]) {
        return ENTITIES[code.toLowerCase()];
      }
      if (code.startsWith('#x') || code.startsWith('#X')) {
        return String.fromCodePoint(parseInt(code.slice(2), 16));
      }
      if (code.startsWith('#')) {
        return String.fromCodePoint(Number(code.slice(1)));
      }
      return match;
    })
    .replace(/[ \t]+/g, ' ')
    .trim();

/**
 * Reads the server's legal page (/legal/terms, /legal/privacy) as headings and paragraphs, so the app can show it in its own
 * screen. Only the page body (`<main>`) is read; list items count as paragraphs.
 */
export function parseLegalPage(html: string): LegalBlock[] {
  const body = /<main[^>]*>([\s\S]*?)<\/main>/i.exec(html)?.[1] ?? html;
  const blocks: LegalBlock[] = [];
  const tag = /<(h1|h2|h3|p|li)(\s[^>]*)?>([\s\S]*?)<\/\1>/gi;
  for (let match = tag.exec(body); match; match = tag.exec(body)) {
    const name = match[1].toLowerCase();
    const text = plain(match[3]);
    if (!text) {
      continue;
    }
    const kind: LegalBlock['kind'] =
      name === 'h1' ? 'title' : name === 'h2' || name === 'h3' ? 'heading' : /class="[^"]*\bdate\b/.test(match[2] ?? '') ? 'date' : 'paragraph';
    blocks.push({ kind, text });
  }
  return blocks;
}
