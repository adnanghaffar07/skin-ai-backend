/** Internal reason codes the server also keeps in `limitations` ("no_product_for_cleansers", "over_budget"): not for people. */
const CODE = /^[a-z0-9_]+$/;
/** Clara already shows its own "wellness, not medical" note, so the AI's copy of it is not repeated. */
const DISCLAIMER = /cosmetic suggestions, not medical advice/i;
/** The AI asks for a new scan when the photo was not usable (sunglasses, a hidden face, poor light). */
const RETAKE = /scan again|take (them|it) off/i;

/** The AI saying it had no photo ("No photo was analysed, so this is based on your answers only"). */
const NO_PHOTO = /no photo was analy[sz]ed/i;

/**
 * The AI's plain-language notes on the plan (what it skipped and why), as the AI integration notes ask the app to show.
 * `hasScan`: the phone has a scan, so a plan built before it that says "No photo was analysed" would contradict the
 * scan shown everywhere else (QA); that note is left out until the plan is rebuilt with the scan.
 */
export function planNotes(limitations: string[] | undefined, hasScan = false, forNewest = true): string[] {
  return [...new Set((limitations ?? []).map(line => line.trim()))].filter(
    line =>
      line &&
      !CODE.test(line) &&
      !DISCLAIMER.test(line) &&
      !(hasScan && NO_PHOTO.test(line)) &&
      // A plan built from an earlier scan: its notes about that photo would be read as about the newest one.
      !(!forNewest && PHOTO.test(line)),
  );
}

/** A note about the photo itself (makeup, light, blur, glasses, the face). */
const PHOTO = /photo|makeup|filter|light|blur|glasses|sunglasses|face|scan again/i;

/** True when a note asks the person to scan again (the photo was not usable). */
export const asksForRetake = (notes: string[]) => notes.some(note => RETAKE.test(note));
