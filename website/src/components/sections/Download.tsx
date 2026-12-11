"use client";

import { useRef } from "react";
import { SlotPhone } from "@/components/phone/SlotPhone";
import { StoreBadges } from "@/components/layout/StoreBadges";
import { gsap, SplitText, MQ } from "@/motion/gsap";
import { useIsoLayoutEffect } from "@/motion/useIsoLayoutEffect";

/* Features verified in the app (tabs and screens), used for the closing marquee. */
const FEATURES = [
  "Skin questionnaire",
  "Guided face scan",
  "Skin observations",
  "Morning & evening routine",
  "My Skincare Shelf",
  "Skin diary",
  "Progress & skin report",
  "Shop & track orders",
];

export default function Download() {
  const root = useRef<HTMLElement>(null);

  useIsoLayoutEffect(() => {
    const mm = gsap.matchMedia(root);
    mm.add(MQ.motion, () => {
      const q = gsap.utils.selector(root);
      // The rose card opens from an inset window to full bleed.
      gsap.fromTo(
        q(".download__card"),
        { clipPath: "inset(14% 10% 0% 10% round 48px)" },
        {
          clipPath: "inset(0% 0% 0% 0% round 0px)",
          ease: "none",
          scrollTrigger: { trigger: root.current, start: "top bottom", end: "top top", scrub: true },
        },
      );
      const split = new SplitText(q(".download__title"), { type: "lines", linesClass: "ln", mask: "lines" });
      gsap
        .timeline({ scrollTrigger: { trigger: q(".download__title")[0], start: "top 80%" } })
        .from(split.lines, { yPercent: 110, stagger: 0.12, duration: 1.4, ease: "expo.out" })
        .from(q(".download__copy > :not(h2)"), { y: 30, autoAlpha: 0, stagger: 0.1, duration: 1, ease: "expo.out" }, "<0.4");
      q("[data-speed]").forEach((el) => {
        const s = Number((el as HTMLElement).dataset.speed);
        gsap.fromTo(
          el,
          { yPercent: 20 * s },
          { yPercent: -20 * s, ease: "none", scrollTrigger: { trigger: root.current, start: "top bottom", end: "bottom top", scrub: true } },
        );
      });
      return () => split.revert();
    });
    return () => mm.revert();
  }, []);

  return (
    <section ref={root} className="download chapter" id="download" aria-labelledby="download-title">
      <div className="download__card">
        <div className="container download__grid">
          <div className="download__copy">
            <p className="eyebrow eyebrow--light">Get the app</p>
            <h2 id="download-title" className="display download__title">
              Stop guessing.
              <br />
              Start with your skin.
            </h2>
            <p className="download__lead">
              Download Clara, answer ten questions and see what your skin has been trying to tell you. No account is
              needed to start: continue as a guest and decide later.
            </p>
            <StoreBadges tone="light" />
            <p className="download__fine">Cosmetic guidance, not a medical diagnosis.</p>
          </div>
          <div className="download__visual">
            <figure className="download__frame download__frame--a" data-speed="0.8">
              <img src="/images/portrait-hand.webp" alt="Woman with closed eyes touching her face in soft light" loading="lazy" width={353} height={369} />
            </figure>
            <figure className="download__frame download__frame--b" data-speed="-0.6">
              <img src="/images/product-cleanser-round.webp" alt="A cream cleanser bottle on a stone plinth" loading="lazy" width={224} height={224} />
            </figure>
            <SlotPhone name="download" screen="ready" rx={4} ry={14} rz={-3} className="download__phone" />
          </div>
        </div>
        <div className="marquee" aria-label="What is inside Clara">
          <div className="marquee__inner">
            {[0, 1].map((k) => (
              <ul key={k} aria-hidden={k === 1 ? true : undefined}>
                {FEATURES.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
