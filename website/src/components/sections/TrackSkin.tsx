/* What Clara keeps over time (screens in the app). */
const ITEMS = [
  { t: "Home", d: "Today’s skin focus, today’s routine and your week at a glance." },
  { t: "Skin report", d: "Your full results in one place, and as a PDF you can keep or share." },
  { t: "Scan history", d: "Look back at earlier scans and see what changed." },
  { t: "Skin diary", d: "Note how your skin feels, new products and any reactions." },
  { t: "Skincare shelf", d: "Everything you own, matched to your routine." },
];

export default function TrackSkin() {
  return (
    <section className="track chapter chapter--lift" id="track" aria-labelledby="track-title">
      <div className="container track__grid">
        <div className="track__head">
          <p className="eyebrow">Track your skin</p>
          <h2 id="track-title" className="h2">
            See your skin <em className="accent">over time.</em>
          </h2>
        </div>
        <ul className="track__list">
          {ITEMS.map((it, i) => (
            <li key={it.t}>
              <span className="track__n" aria-hidden="true">
                0{i + 1}
              </span>
              <h3>{it.t}</h3>
              <p>{it.d}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
