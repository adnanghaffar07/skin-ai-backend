"use client";

import { useRef } from "react";
import { gsap, SplitText, MQ } from "@/motion/gsap";
import { useIsoLayoutEffect } from "@/motion/useIsoLayoutEffect";

/*
 * Scroll interlude between Trust & privacy and the FAQ.
 * A rose lens opens out of the page, a scan frame locks onto the line,
 * then the lens folds into an arch and lifts away to reveal the FAQ.
 */
/** An arch about the width of the FAQ image, centred in the viewport. */
function archClip() {
  const vw = window.innerWidth;
  const aw = Math.min(Math.max(240, vw * 0.28), 420);
  const x = ((1 - aw / vw) / 2) * 100;
  return `inset(16% ${x.toFixed(2)}% 16% ${x.toFixed(2)}% round 400px 400px 28px 28px)`;
}

export default function Bridge() {
  const root = useRef<HTMLElement>(null);

  useIsoLayoutEffect(() => {
    const mm = gsap.matchMedia(root);
    mm.add(MQ.motion, () => {
      const q = gsap.utils.selector(root);
      const split = new SplitText(q(".bridge__line"), { type: "words", wordsClass: "bw", aria: "hidden" });

      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: root.current, start: "top top", end: "bottom bottom", scrub: 0.8, invalidateOnRefresh: true },
      });
      tl
        // 1. the lens opens
        .fromTo(q(".bridge__lens"), { clipPath: "circle(4% at 50% 55%)" }, { clipPath: "circle(78% at 50% 50%)", duration: 3, ease: "power2.in" })
        .fromTo(q(".bridge__orb"), { scale: 1.6, autoAlpha: 1 }, { scale: 0.4, autoAlpha: 0, duration: 2.4 }, 0)
        .from(q(".bridge__ring"), { scale: 0.2, autoAlpha: 0, duration: 2.6, ease: "power2.out" }, 0.4)
        // 2. the line rises, the frame locks on
        .from(split.words, { yPercent: 120, autoAlpha: 0, stagger: 0.12, duration: 1.2, ease: "power3.out" }, 2.2)
        .from(q(".bridge__corner"), { scale: 2.4, autoAlpha: 0, duration: 1.4, stagger: 0.1, ease: "power3.out" }, 3)
        .from(q(".bridge__sub"), { y: 20, autoAlpha: 0, duration: 1 }, 3.6)
        .to({}, { duration: 1.2 })
        // 3. the lens folds into an arch and lifts away
        .fromTo(
          q(".bridge__lens"),
          { clipPath: "inset(0% 0% 0% 0% round 0px 0px 0px 0px)" },
          { clipPath: () => archClip(), duration: 2.2, ease: "power3.inOut", immediateRender: false },
        )
        .to(q(".bridge__frame, .bridge__sub, .bridge__ring"), { autoAlpha: 0, duration: 1 }, "<")
        .fromTo(q(".bridge__q"), { autoAlpha: 0, scale: 0.6 }, { autoAlpha: 1, scale: 1, duration: 1.4, ease: "power3.out" }, "<0.8")
        .to(q(".bridge__lens"), { yPercent: -70, autoAlpha: 0, duration: 2, ease: "power2.in" });

      return () => split.revert();
    });
    return () => mm.revert();
  }, []);

  return (
    <section ref={root} className="bridge" aria-label="Still curious?">
      <div className="bridge__pin">
        <div className="bridge__lens">
          <span className="bridge__ring" aria-hidden="true" />
          <span className="bridge__ring bridge__ring--2" aria-hidden="true" />
          <div className="bridge__frame">
            <span className="bridge__corner bridge__corner--tl" aria-hidden="true" />
            <span className="bridge__corner bridge__corner--tr" aria-hidden="true" />
            <span className="bridge__corner bridge__corner--bl" aria-hidden="true" />
            <span className="bridge__corner bridge__corner--br" aria-hidden="true" />
            <p className="display bridge__line">
              Still <em>curious?</em>
            </p>
          </div>
          <p className="bridge__sub">Here is what people ask before they start.</p>
          <span className="display bridge__q" aria-hidden="true">
            ?
          </span>
        </div>
        <img className="bridge__orb" src="/images/analysing-orb.webp" alt="" aria-hidden="true" loading="lazy" />
      </div>
    </section>
  );
}
