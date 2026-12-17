"use client";

import { useRef, useState } from "react";
import { SlotPhone } from "@/components/phone/SlotPhone";
import { ArrowDiag } from "@/components/layout/Icons";
import type { ScreenId } from "@/components/phone/screens";
import { gsap, ScrollTrigger, MQ } from "@/motion/gsap";
import { phoneStore } from "@/motion/phoneStore";
import { useIsoLayoutEffect } from "@/motion/useIsoLayoutEffect";

type Stage = { title: string; body: string; screen: ScreenId; img: string; ry: number };

const STAGES: Stage[] = [
  {
    title: "Tell Clara about your skin",
    body: "A few short questions about your skin type, goals, ingredients to avoid and the budget you are comfortable with each month.",
    screen: "question",
    img: "/images/portrait-calm.webp",
    ry: -14,
  },
  {
    title: "Take a guided face scan",
    body: "A front-facing photo with clear guidance on light and angle. You give your consent first, and the photo is deleted after the analysis. For adults aged 18 and over.",
    screen: "scan",
    img: "/images/portrait-apply.webp",
    ry: 10,
  },
  {
    title: "See your results in plain words",
    body: "Redness, dark spots, shine, texture and more, each rated from not seen to marked, with short skin wellness tips.",
    screen: "insights",
    img: "/images/portrait-deep.webp",
    ry: -10,
  },
  {
    title: "Get your products and routine",
    body: "Product picks that suit your skin and your budget, each with a reason, built into a morning and evening routine.",
    screen: "routine",
    img: "/images/products-botanical.webp",
    ry: 12,
  },
  {
    title: "Buy in the app and track your order",
    body: "Add your picks to the cart, pay securely by card and follow your order to your door.",
    screen: "product",
    img: "/images/products-stone.webp",
    ry: -8,
  },
];

export default function HowItWorks() {
  const root = useRef<HTMLElement>(null);
  const [stage, setStage] = useState(0);

  useIsoLayoutEffect(() => {
    let last = -1;
    const apply = (i: number) => {
      if (i === last) return;
      last = i;
      setStage(i);
      phoneStore.set(STAGES[i].screen);
      // A small turn of the travelling phone marks each new step (desktop only).
      if (window.matchMedia(MQ.desktop).matches) {
        gsap.to(".tp__intro", { rotationY: STAGES[i].ry, rotationZ: STAGES[i].ry * -0.08, duration: 1.6, ease: "expo.out", overwrite: "auto" });
      }
    };
    const rest = () => {
      last = -1;
      if (window.matchMedia(MQ.desktop).matches) {
        gsap.to(".tp__intro", { rotationY: 0, rotationZ: 0, duration: 1.2, ease: "power3.out", overwrite: "auto" });
      }
    };

    const st = ScrollTrigger.create({
      trigger: root.current!.querySelector(".how__track"),
      start: "top top",
      end: "bottom bottom",
      onUpdate: (self) => {
        const i = Math.min(STAGES.length - 1, Math.floor(self.progress * STAGES.length));
        apply(i);
        root.current!.style.setProperty("--how-p", self.progress.toFixed(4));
      },
      onToggle: (self) => {
        if (self.isActive) apply(Math.min(STAGES.length - 1, Math.floor(self.progress * STAGES.length)));
        else rest();
      },
    });

    const mm = gsap.matchMedia(root);
    mm.add(MQ.motion, () => {
      const q = gsap.utils.selector(root);
      gsap.from(q(".how__intro > *"), {
        y: 40,
        autoAlpha: 0,
        stagger: 0.1,
        duration: 1.2,
        ease: "expo.out",
        scrollTrigger: { trigger: q(".how__intro")[0], start: "top 80%" },
      });
      // The arch behind the phone breathes with scroll.
      gsap.fromTo(
        q(".how__arch"),
        { scale: 0.86, yPercent: 6 },
        {
          scale: 1,
          yPercent: 0,
          ease: "none",
          scrollTrigger: { trigger: q(".how__track")[0], start: "top bottom", end: "top top", scrub: true },
        },
      );
    });

    return () => {
      st.kill();
      mm.revert();
    };
  }, []);

  const go = (i: number) => {
    const track = root.current!.querySelector<HTMLElement>(".how__track")!;
    const top = track.getBoundingClientRect().top + window.scrollY;
    const span = track.offsetHeight - window.innerHeight;
    const y = top + (span * (i + 0.5)) / STAGES.length;
    const lenis = (window as unknown as { __lenis?: { scrollTo(y: number, o?: object): void } }).__lenis;
    if (lenis) lenis.scrollTo(y, { duration: 1.4 });
    else window.scrollTo({ top: y, behavior: "smooth" });
  };

  return (
    <section ref={root} className="how chapter chapter--lift" id="how-it-works" aria-labelledby="how-title">
      <div className="container how__intro">
        <p className="eyebrow">How Clara works</p>
        <h2 id="how-title" className="h2">
          Five steps from <em className="accent">guessing</em> to knowing.
        </h2>
      </div>

      <div className="how__track" data-sticky-section style={{ height: `${STAGES.length * 100 + 40}vh` }}>
        <div className="how__stage" data-sticky-inner>
          <div className="container how__grid">
            <div className="how__copy">
              <div className="how__count" aria-hidden="true">
                <span className="how__count-roll" style={{ transform: `translateY(${-stage}em)` }}>
                  {STAGES.map((_, i) => (
                    <span key={i}>0{i + 1}</span>
                  ))}
                </span>
                <span className="how__count-total">/ 0{STAGES.length}</span>
              </div>

              <ol className="how__steps">
                {STAGES.map((s, i) => (
                  <li
                    key={s.title}
                    className={`how__step${i === stage ? " is-active" : ""}${i < stage ? " is-past" : ""}`}
                    aria-current={i === stage ? "step" : undefined}
                  >
                    <h3 className="h3">
                      <span className="mask">
                        <span>{s.title}</span>
                      </span>
                    </h3>
                    <p>{s.body}</p>
                  </li>
                ))}
              </ol>

              <div className="how__nav" role="group" aria-label="Jump to a step">
                {STAGES.map((s, i) => (
                  <button
                    key={s.title}
                    type="button"
                    className={i === stage ? "is-active" : undefined}
                    aria-label={`Step ${i + 1}: ${s.title}`}
                    aria-pressed={i === stage}
                    onClick={() => go(i)}
                  >
                    <span />
                  </button>
                ))}
                <span className="how__bar" aria-hidden="true">
                  <i />
                </span>
              </div>
            </div>

            <div className="how__visual">
              <div className="how__arch" aria-hidden="true">
                {STAGES.map((s, i) => (
                  <img
                    key={s.img}
                    src={s.img}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className={i === stage ? "is-active" : undefined}
                  />
                ))}
              </div>
              <SlotPhone
                name="how"
                screens={STAGES.map((s) => s.screen)}
                screen={STAGES[0].screen}
                controlled
                enter="travel"
                rx={4}
                ry={-12}
                rz={0}
                className="how__phone"
              />
            </div>
          </div>
        </div>
      </div>
      <div className="container how__cta">
        <a className="btn" href="/#download">
          Start your scan
          <span className="btn__icon" aria-hidden="true">
            <ArrowDiag />
          </span>
        </a>
      </div>
    </section>
  );
}
