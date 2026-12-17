"use client";

import { useRef } from "react";
import { gsap, SplitText, MQ } from "@/motion/gsap";
import { useIsoLayoutEffect } from "@/motion/useIsoLayoutEffect";

/* App product photography, scattered like a crowded shelf. */
const SHELF = [
  { src: "/images/products-stone.webp", alt: "Pump bottle, jars and a dropper bottle on a stone plinth", cls: "p1", d: 1.2 },
  { src: "/images/products-lineup.webp", alt: "A line-up of pink skincare bottles, jars and tubes", cls: "p2", d: 0.7 },
  { src: "/images/products-blocks.webp", alt: "Cream jars stacked on pink blocks with peonies", cls: "p3", d: 1.6 },
  { src: "/images/products-botanical.webp", alt: "Aloe leaves, a clear serum bottle and a jar of cream", cls: "p4", d: 0.9 },
  { src: "/images/product-cleanser.webp", alt: "A cream cleanser bottle on a stone pedestal", cls: "p5", d: 1.4 },
  { src: "/images/banner-products.webp", alt: "Serum, tube and jar beside pink flowers", cls: "p6", d: 1.1 },
];

const POINTS = [
  { t: "Too many choices.", d: "Thousands of products, and no way to know which suit you." },
  { t: "Advice that isn’t yours.", d: "What works for a friend or an influencer may not suit your skin." },
  { t: "Money spent on guesses.", d: "Half-used bottles you bought before you knew what your skin needed." },
];

/* Answer options from Clara's own questionnaire: the doubts people start with. */
const DOUBTS = ["Oily?", "Dry?", "Combination?", "Sometimes sensitive?", "Not sure", "Which serum?", "Morning or night?"];

export default function Problem() {
  const root = useRef<HTMLElement>(null);

  useIsoLayoutEffect(() => {
    const mm = gsap.matchMedia(root);
    mm.add(MQ.motion, () => {
      const q = gsap.utils.selector(root);
      const split = new SplitText(q(".problem__statement"), { type: "words,chars", charsClass: "ch", aria: "hidden" });

      // Entrance (plays once the section arrives).
      gsap
        .timeline({ scrollTrigger: { trigger: root.current, start: "top 65%" } })
        .from(q(".problem__h .mask > span"), { yPercent: 110, stagger: 0.12, duration: 1.3, ease: "expo.out" })
        .from(q(".shelf__item img"), { scale: 1.35, autoAlpha: 0, stagger: 0.07, duration: 1.4, ease: "expo.out" }, "<0.1")
        .from(q(".doubt > span"), { autoAlpha: 0, y: 16, stagger: 0.06, duration: 0.9, ease: "expo.out" }, "<0.3");

      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: q(".problem__track")[0], start: "top top", end: "bottom bottom", scrub: 0.8 },
      });

      // 1. Noise: the shelf drifts apart and blurs.
      q(".shelf__item").forEach((el) => {
        const d = Number((el as HTMLElement).dataset.d || 1);
        const ang = Number((el as HTMLElement).dataset.a || 0);
        tl.to(
          el,
          {
            x: Math.cos(ang) * 200 * d,
            y: Math.sin(ang) * 140 * d,
            rotate: (d - 1) * 14,
            filter: "blur(7px)",
            autoAlpha: 0.3,
            duration: 0.4,
          },
          0.05,
        );
      });
      tl.to(q(".doubt"), { y: (i: number) => (i % 2 ? -70 : 70), autoAlpha: 0.2, duration: 0.35, stagger: 0.015 }, 0.08)
        .to(q(".problem__h"), { autoAlpha: 0, scale: 0.94, filter: "blur(6px)", duration: 0.12 }, 0.3)
        // 2. The statement reads letter by letter.
        .fromTo(q(".problem__statement"), { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.08 }, 0.4)
        .fromTo(split.chars, { color: "rgba(59,42,46,0.16)" }, { color: "rgba(59,42,46,1)", stagger: 0.0025, duration: 0.04 }, 0.44)
        // 3. Clarity: a calm circle opens and carries us into Clara.
        .fromTo(q(".problem__clear"), { clipPath: "circle(0% at 50% 50%)" }, { clipPath: "circle(75% at 50% 50%)", duration: 0.16, ease: "power2.inOut" }, 0.82)
        .from(q(".problem__clear p"), { autoAlpha: 0, y: 30, duration: 0.06 }, 0.93);

      return () => split.revert();
    });
    return () => mm.revert();
  }, []);

  return (
    <section ref={root} className="problem chapter" id="problem" aria-labelledby="problem-title">
      <div className="problem__track">
        <div className="problem__stage">
          <h2 id="problem-title" className="h2 problem__h">
            <span className="mask">
              <span>So many products.</span>
            </span>
            <span className="mask">
              <span>
                So little <em>clarity.</em>
              </span>
            </span>
          </h2>

          <div className="shelf" aria-hidden="true">
            {SHELF.map((p, i) => (
              <figure
                key={p.cls}
                className={`shelf__item ${p.cls}`}
                data-d={p.d}
                data-a={(i / SHELF.length) * Math.PI * 2 + 0.6}
              >
                <img src={p.src} alt="" loading="lazy" decoding="async" />
              </figure>
            ))}
            {DOUBTS.map((d, i) => (
              <span key={d} className={`doubt doubt--${i + 1}`}>
                <span>{d}</span>
              </span>
            ))}
          </div>

          <p className="problem__statement">
            Shelves full of serums, endless reviews, advice that changes every week. Most people choose skincare by
            guessing, then wonder why it isn’t working for them. Clara starts somewhere simpler: with your own skin.
          </p>

          <div className="problem__clear" aria-hidden="true">
            <p className="display">What if you started with your skin?</p>
          </div>
        </div>
      </div>
      <ul className="container problem__points">
        {POINTS.map((p) => (
          <li key={p.t}>
            <h3 className="h3">{p.t}</h3>
            <p>{p.d}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
