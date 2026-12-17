"use client";

import { useRef } from "react";
import { gsap, SplitText, MQ } from "@/motion/gsap";
import { useIsoLayoutEffect } from "@/motion/useIsoLayoutEffect";

/*
 * Every point below is backed by the Clara app's own text or the
 * Clara Compliance Plan (16 Nov 2026). Nothing here is a certification.
 */
const POINTS = [
  { t: "Consent comes first", d: "Clara asks before every scan and explains what happens to your photo." },
  { t: "Your photo is deleted", d: "The face photo is used for the analysis and then deleted." },
  { t: "Start as a guest", d: "Try Clara without an account. Create one only when you want to save your profile." },
  { t: "Observations, not a diagnosis", d: "Clara describes visible, cosmetic features. It does not diagnose or treat." },
  { t: "Your data stays in your hands", d: "Download your data or delete your account in the app, at any time." },
  { t: "We do not sell your personal information", d: "Your skin profile is yours." },
];

export default function Privacy() {
  const root = useRef<HTMLElement>(null);

  useIsoLayoutEffect(() => {
    const mm = gsap.matchMedia(root);
    mm.add(MQ.motion, () => {
      const q = gsap.utils.selector(root);
      const split = new SplitText(q(".privacy__title"), { type: "lines", linesClass: "ln", mask: "lines" });
      gsap.from(split.lines, {
        yPercent: 110,
        stagger: 0.1,
        duration: 1.3,
        ease: "expo.out",
        scrollTrigger: { trigger: q(".privacy__title")[0], start: "top 80%" },
      });
      q(".privacy__item").forEach((el) => {
        const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: "top 88%" } });
        tl.from(el.querySelector(".privacy__rule"), { scaleX: 0, transformOrigin: "0 50%", duration: 1.4, ease: "expo.inOut" })
          .from(el.querySelectorAll("h3, p, .privacy__n"), { y: 26, autoAlpha: 0, duration: 1, stagger: 0.08, ease: "expo.out" }, "<0.3");
      });
      gsap.to(q(".privacy__badge svg"), {
        rotate: 360,
        ease: "none",
        scrollTrigger: { trigger: root.current, start: "top bottom", end: "bottom top", scrub: 1 },
      });
      return () => split.revert();
    });
    return () => mm.revert();
  }, []);

  return (
    <section ref={root} className="privacy chapter chapter--lift" id="privacy" aria-labelledby="privacy-title">
      <div className="container privacy__grid">
        <div className="privacy__head">
          <p className="eyebrow">Trust &amp; privacy</p>
          <h2 id="privacy-title" className="h2 privacy__title">
            Your skin journey, your privacy.
          </h2>
          <p className="lead">
            A face photo is personal. Clara is designed so that you decide what it sees, what it keeps and when it
            forgets.
          </p>
          <div className="privacy__badge" aria-hidden="true">
            <svg viewBox="0 0 160 160">
              <defs>
                <path id="pcirc" d="M80,80 m-62,0 a62,62 0 1,1 124,0 a62,62 0 1,1 -124,0" />
              </defs>
              <text>
                <textPath href="#pcirc">your skin · your data · your choice · </textPath>
              </text>
            </svg>
            <img src="/images/analysing-orb.webp" alt="" loading="lazy" />
          </div>
        </div>
        <ol className="privacy__list">
          {POINTS.map((p, i) => (
            <li key={p.t} className="privacy__item">
              <span className="privacy__rule" aria-hidden="true" />
              <span className="privacy__n">0{i + 1}</span>
              <h3>{p.t}</h3>
              <p>{p.d}</p>
            </li>
          ))}
        </ol>
      </div>
      <p className="container privacy__fine note">Sign in with email, Apple or Google. Payments are handled by Stripe.</p>
    </section>
  );
}
