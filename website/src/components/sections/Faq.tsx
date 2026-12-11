"use client";

import { useRef, useState } from "react";
import { FAQ } from "@/content/faq";
import { gsap, SplitText, MQ } from "@/motion/gsap";
import { useIsoLayoutEffect } from "@/motion/useIsoLayoutEffect";

const pad = (n: number) => String(n).padStart(2, "0");

export default function Faq() {
  const root = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(0);
  const shown = open < 0 ? 0 : open;

  // Scroll entrance.
  useIsoLayoutEffect(() => {
    const mm = gsap.matchMedia(root);
    mm.add(MQ.motion, () => {
      const q = gsap.utils.selector(root);
      const split = new SplitText(q(".faq__title"), { type: "lines", linesClass: "ln", mask: "lines" });
      gsap.from(split.lines, {
        yPercent: 110,
        stagger: 0.1,
        duration: 1.3,
        ease: "expo.out",
        scrollTrigger: { trigger: q(".faq__title")[0], start: "top 82%" },
      });
      gsap.from(q(".faq__stage"), {
        clipPath: "inset(100% 0% 0% 0% round 999px 999px 28px 28px)",
        duration: 1.6,
        ease: "expo.inOut",
        scrollTrigger: { trigger: q(".faq__stage")[0], start: "top 85%" },
      });
      q(".faq__row").forEach((el) => {
        gsap
          .timeline({ scrollTrigger: { trigger: el, start: "top 90%" } })
          .from(el.querySelector(".faq__rule"), { scaleX: 0, transformOrigin: "0 50%", duration: 1.3, ease: "expo.inOut" })
          .from(el.querySelector(".faq__q"), { y: 30, autoAlpha: 0, duration: 1, stagger: 0.07, ease: "expo.out" }, "<0.25");
      });
      // The big number drifts as the list scrolls past.
      gsap.to(q(".faq__ghost"), {
        yPercent: -30,
        ease: "none",
        scrollTrigger: { trigger: root.current, start: "top bottom", end: "bottom top", scrub: true },
      });
      return () => split.revert();
    });
    return () => mm.revert();
  }, []);

  // Answer reveal: words rise in each time a question opens.
  useIsoLayoutEffect(() => {
    if (open < 0 || !window.matchMedia(MQ.motion).matches) return;
    const el = root.current?.querySelector<HTMLElement>(`#faq-a-${open} .faq__a-text`);
    if (!el) return;
    const split = new SplitText(el, { type: "words", wordsClass: "aw", aria: "hidden" });
    const tw = gsap.from(split.words, { y: 14, autoAlpha: 0, duration: 0.7, stagger: 0.012, ease: "power3.out", delay: 0.12 });
    return () => {
      tw.kill();
      split.revert();
    };
  }, [open]);

  return (
    <section ref={root} className="faq chapter" id="faq" aria-labelledby="faq-title">
      <span className="faq__ghost display" aria-hidden="true">
        ?
      </span>
      <div className="container faq__grid">
        <div className="faq__side">
          <p className="eyebrow">Questions</p>
          <h2 id="faq-title" className="display faq__title">
            Asked often, <em>answered</em> clearly.
          </h2>

          <div className="faq__stage" aria-hidden="true">
            {FAQ.map((f, i) => (
              <img
                key={f.img}
                className={`faq__img${i === shown ? " is-on" : ""}`}
                src={f.img}
                alt=""
                width={768}
                height={768}
                loading="lazy"
                decoding="async"
              />
            ))}
            <span className="faq__frame">
              <i />
            </span>
            <div className="faq__meter">
              <span className="faq__count">
                <span className="faq__count-roll" style={{ transform: `translateY(${-shown * 1.1}em)` }}>
                  {FAQ.map((_, i) => (
                    <span key={i}>{pad(i + 1)}</span>
                  ))}
                </span>
              </span>
              <span className="faq__count-total">/ {pad(FAQ.length)}</span>
              <span className="faq__tag">{FAQ[shown].tag}</span>
            </div>
          </div>
        </div>

        <ul className="faq__list">
          {FAQ.map((f, i) => {
            const isOpen = i === open;
            return (
              <li key={f.q} className={`faq__row${isOpen ? " is-open" : ""}`}>
                <span className="faq__rule" aria-hidden="true" />
                <h3 className="faq__h">
                  <button
                    type="button"
                    className="faq__q"
                    id={`faq-q-${i}`}
                    aria-expanded={isOpen}
                    aria-controls={`faq-a-${i}`}
                    onClick={() => setOpen(isOpen ? -1 : i)}
                  >
                    <span className="faq__fill" aria-hidden="true" />
                    <span className="faq__n">{pad(i + 1)}</span>
                    <span className="faq__q-text">{f.q}</span>
                    <span className="faq__icon" aria-hidden="true">
                      <i />
                      <i />
                    </span>
                  </button>
                </h3>
                <div className="faq__a" id={`faq-a-${i}`} role="region" aria-labelledby={`faq-q-${i}`}>
                  <div className="faq__a-inner">
                    <p className="faq__a-text">{f.a}</p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
