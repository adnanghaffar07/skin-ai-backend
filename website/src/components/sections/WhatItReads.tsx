/* The eleven visible features a Clara scan rates, in the app's own plain words. */
const FEATURES = [
  { t: "Breakouts", d: "Spots and bumps on the surface of the skin" },
  { t: "Redness", d: "Areas that look pink or flushed" },
  { t: "Dark spots", d: "Small spots that are darker than the skin around them" },
  { t: "Larger darker patches", d: "Wider areas of uneven tone" },
  { t: "Dark circles", d: "Darkness under the eyes" },
  { t: "Texture", d: "How smooth or uneven the surface looks" },
  { t: "Shine", d: "Oiliness that catches the light" },
  { t: "Dryness", d: "Areas that look tight, flaky or dull" },
  { t: "Blackheads", d: "Small dark dots, often on the nose and chin" },
  { t: "Pores", d: "How visible your pores are" },
  { t: "Fine lines", d: "Light lines, often around the eyes and mouth" },
];

const SCALE = ["Not seen", "Mild", "Moderate", "Marked"];

export default function WhatItReads() {
  return (
    <section className="reads chapter chapter--lift" id="what-it-reads" aria-labelledby="reads-title">
      <div className="container reads__head">
        <p className="eyebrow">What the scan looks for</p>
        <h2 id="reads-title" className="h2">
          Eleven things Clara <em className="accent">looks for.</em>
        </h2>
        <p className="lead">
          Clara reads visible, cosmetic features of your skin and rates each one as not seen, mild, moderate or marked.
          No jargon, no scores to decode.
        </p>
        <ol className="reads__scale" aria-label="How each feature is rated">
          {SCALE.map((s, i) => (
            <li key={s} style={{ ["--i" as string]: i }}>
              <i aria-hidden="true" />
              {s}
            </li>
          ))}
        </ol>
      </div>

      <dl className="container reads__grid">
        {FEATURES.map((f, i) => (
          <div key={f.t} className="reads__item">
            <span className="reads__n" aria-hidden="true">
              {String(i + 1).padStart(2, "0")}
            </span>
            <dt className="h3">{f.t}</dt>
            <dd>{f.d}</dd>
          </div>
        ))}
      </dl>

      <div className="container reads__foot">
        <p>If the photo is too dark, blurry or at an angle, Clara asks you for a better one instead of guessing.</p>
        <p className="note">Clara shares cosmetic observations, not a medical diagnosis.</p>
      </div>
    </section>
  );
}
