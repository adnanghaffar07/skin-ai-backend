/** Real abbreviations, which stay in capitals. Everything else a store sends in capitals is shown in normal letters. */
const KEEP = new Set(['SPF', 'PPD', 'UV', 'UVA', 'UVB', 'AM', 'PM', 'AHA', 'BHA', 'PHA', 'LHA', 'NMF', 'DNA', 'LED', 'USA', 'US', 'UK', 'EU', 'PEG', 'EDTA', 'PVP', 'PCA', 'BHT', 'EOP', 'MEA', 'FDA', 'II', 'III', 'IV', 'MD']);

/**
 * Store text without all-caps words (owner's rule): "DRMTLGY" becomes "Drmtlgy", and in a sentence "DOES OILY SKIN"
 * becomes "Does oily skin". For display only; nothing saved is changed.
 */
export const calmCaps = (text: string, sentence = false): string =>
  text.replace(/\b[A-Z]{3,}\b(?:\s+[A-Z]+\b)*/g, run => {
    let first = true;
    return run.replace(/[A-Z]+/g, word => {
      const start = first;
      first = false;
      if (KEEP.has(word)) return word;
      return sentence && !start ? word.toLowerCase() : word[0] + word.slice(1).toLowerCase();
    });
  });
