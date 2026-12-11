"use client";

import { useRef } from "react";
import { SlotPhone } from "@/components/phone/SlotPhone";
import { Logo } from "@/components/layout/Logo";
import { gsap, SplitText, MQ } from "@/motion/gsap";
import { useIsoLayoutEffect } from "@/motion/useIsoLayoutEffect";

/* The three sources Clara labels on every result (labels from the app). */
const SOURCES = [
  {
    n: "i.",
    t: "From your answers",
    d: "Your skin type, sensitivity, goals and routine come from the questionnaire. A photo can’t tell how hydrated your skin feels, so Clara asks.",
  },
  {
    n: "ii.",
    t: "From your photo",
    d: "A guided scan gives Clara a closer look at visible features such as tone, texture and the area under the eyes.",
  },
  {
    n: "iii.",
    t: "From your shelf",
    d: "Add the products you already own, and your routine shows which steps they cover, so you only buy what is missing.",
  },
];

export default function Intro() {
  const root = useRef<HTMLElement>(null);

  useIsoLayoutEffect(() => {
    const mm = gsap.matchMedia(root);
    mm.add(MQ.motion, () => {
      const q = gsap.utils.selector(root);
      const split = new SplitText(q(".intro__title"), { type: "lines", linesClass: "ln", mask: "lines" });

      gsap
        .timeline({ scrollTrigger: { trigger: q(".intro__head")[0], start: "top 78%" } })
        .from(q(".intro__logo"), { clipPath: "inset(0 100% 0 0)", duration: 1.8, ease: "expo.inOut" })
        .from(split.lines, { yPercent: 110, duration: 1.3, stagger: 0.1, ease: "expo.out" }, "<0.4")
        .from(q(".intro__head .eyebrow, .intro__lead"), { y: 24, autoAlpha: 0, duration: 1, stagger: 0.1 }, "<0.3");

      // Portraits drift at different speeds around the phone.
      q("[data-speed]").forEach((el) => {
        const s = Number((el as HTMLElement).dataset.speed);
        gsap.fromTo(
          el,
          { yPercent: 18 * s },
          {
            yPercent: -18 * s,
            ease: "none",
            scrollTrigger: { trigger: q(".intro__stage")[0], start: "top bottom", end: "bottom top", scrub: true },
          },
        );
      });
      gsap.from(q(".intro__frame"), {
        clipPath: "inset(30% 12% 30% 12% round 999px 999px 28px 28px)",
        ease: "power2.out",
        scrollTrigger: { trigger: q(".intro__stage")[0], start: "top 90%", end: "top 30%", scrub: true },
      });

      // Source lines draw in.
      gsap.from(q(".source"), {
        y: 40,
        autoAlpha: 0,
        stagger: 0.12,
        duration: 1.1,
        ease: "expo.out",
        scrollTrigger: { trigger: q(".sources")[0], start: "top 82%" },
      });
      gsap.from(q(".source__rule"), {
        scaleX: 0,
        transformOrigin: "0 50%",
        stagger: 0.12,
        duration: 1.4,
        ease: "expo.inOut",
        scrollTrigger: { trigger: q(".sources")[0], start: "top 82%" },
      });
      return () => split.revert();
    });
    return () => mm.revert();
  }, []);

  return (
    <section ref={root} className="intro chapter" id="meet-clara" aria-labelledby="intro-title">
      <div className="container intro__head">
        <p className="eyebrow">Introducing</p>
        <Logo className="intro__logo" width={420} />
        <h2 id="intro-title" className="h2 intro__title">
          A more personal way to understand and care for your skin.
        </h2>
        <p className="lead intro__lead">
          Clara listens first, looks closely second, and only then suggests what might suit you. Every result tells you
          where it came from, so you always know why.
        </p>
      </div>

      <ol className="container sources" aria-label="Where Clara’s results come from">
        {SOURCES.map((s) => (
          <li key={s.t} className="source">
            <span className="source__rule" aria-hidden="true" />
            <span className="source__n">{s.n}</span>
            <h3 className="h3">{s.t}</h3>
            <p>{s.d}</p>
          </li>
        ))}
      </ol>

      <div className="container intro__stage">
        <figure className="intro__frame intro__frame--l" data-speed="1">
          <img src="/images/portrait-sun.webp" alt="Woman with glowing skin in warm sunlight" loading="lazy" width={768} height={768} />
        </figure>
        <figure className="intro__frame intro__frame--r" data-speed="-0.8">
          <img src="/images/portrait-calm.webp" alt="Woman resting her cheek on her hand with her eyes closed" loading="lazy" width={768} height={768} />
        </figure>
        <figure className="intro__frame intro__frame--s" data-speed="1.6">
          <img src="/images/portrait-deep.webp" alt="Close profile of a woman with deep skin tone touching her jaw" loading="lazy" width={768} height={768} />
        </figure>
        <SlotPhone name="intro" screen="home" leave="travel" rx={2} ry={-6} rz={0} className="intro__phone" />
      </div>

    </section>
  );
}
