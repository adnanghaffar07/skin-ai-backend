/* The two routines Clara builds; steps follow the app's routine template. */
const ROUTINES = [
  {
    id: "morning",
    when: "Morning",
    title: "Calm and protect",
    steps: ["Cleanse, about a minute", "Serum for your main goal", "Eye care", "Moisturise", "Protect with sunscreen"],
  },
  {
    id: "evening",
    when: "Evening",
    title: "Repair and smooth",
    steps: [
      "Cleanse, about a minute",
      "Smooth with a gentle exfoliant or toner",
      "Serum for your main goal",
      "Eye care",
      "Moisturise",
    ],
  },
];

const POINTS = [
  { t: "Gentle reminders.", d: "At 8:00 AM and 9:00 PM by default, and you can change them." },
  { t: "Clear steps.", d: "How to apply each product, how often, and what to watch for." },
  { t: "Weekly check-in.", d: "A short look back at how your skin felt this week." },
];

function TimeIcon({ evening }: { evening: boolean }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: 1.3 } as const;
  return evening ? (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <path d="M26 7a13 13 0 1 0 7 21A11 11 0 0 1 26 7z" {...p} />
    </svg>
  ) : (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="7" {...p} />
      <path d="M20 5v4M20 31v4M5 20h4M31 20h4M9.4 9.4l2.8 2.8M27.8 27.8l2.8 2.8M9.4 30.6l2.8-2.8M27.8 12.2l2.8-2.8" {...p} />
    </svg>
  );
}

export default function Routine() {
  return (
    <section className="routine chapter chapter--lift" id="routine" aria-labelledby="routine-title">
      <div className="container routine__head">
        <p className="eyebrow">Your routine</p>
        <h2 id="routine-title" className="h2">
          A routine that fits your mornings <em className="accent">and your evenings.</em>
        </h2>
        <p className="lead">
          Clara builds two simple routines from the products you pick. If you haven’t picked a product for a step, that
          step is skipped, so your routine only asks for what you have.
        </p>
      </div>

      <div className="container routine__grid">
        {ROUTINES.map((r) => (
          <article key={r.id} className={`routine__card routine__card--${r.id}`} aria-labelledby={`routine-${r.id}`}>
            <header>
              <span className="routine__icon">
                <TimeIcon evening={r.id === "evening"} />
              </span>
              <p className="routine__when">{r.when}</p>
              <h3 id={`routine-${r.id}`} className="h3">
                {r.title}
              </h3>
            </header>
            <ol>
              {r.steps.map((s, i) => (
                <li key={s}>
                  <span aria-hidden="true">{i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
          </article>
        ))}
      </div>

      <ul className="container routine__points">
        {POINTS.map((p) => (
          <li key={p.t}>
            <b>{p.t}</b> {p.d}
          </li>
        ))}
      </ul>
    </section>
  );
}
