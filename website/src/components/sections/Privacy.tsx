"use client";

import { useRef } from "react";
import { gsap, SplitText, MQ } from "@/motion/gsap";
import { useIsoLayoutEffect } from "@/motion/useIsoLayoutEffect";

/*
 * Every point below is backed by the Clara app's own text or the
 * Clara Compliance Plan (16 Nov 2026). Nothing here is a certification.
 */
const POINTS = [
  {
    t: "Consent comes first",
    d: "Clara asks for your explicit consent before a face scan, and you can withdraw it later. Face scans are not available to anyone under 18.",
  },
  {
    t: "Start as a guest",
    d: "Use Clara without an account and your answers, routine and cart stay on your phone. Create a free account only when you want to save your profile.",
  },
  {
    t: "Observations, not a diagnosis",
    d: "Clara shares cosmetic wellness observations. Results are estimates and can be wrong, especially in poor light. See a doctor or dermatologist about anything that worries you.",
  },
  {
    t: "Your data stays in your hands",
    d: "Download a copy of your data or delete your account from Privacy & permissions in the app. You can also delete individual scans and photos.",
  },
  {
    t: "We do not sell your personal information",
    d: "Any sharing with service providers follows Clara’s privacy practices. Your account can only ever see your own records.",
  },
  {
    t: "Passwords never reach Clara’s servers",
    d: "Sign-up and sign-in are handled by a dedicated authentication service, so Clara’s own servers never see your password.",
  },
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
      <p className="container privacy__fine note">
        Clara’s backend was built with technical safeguards that line up with SOC 2 and HIPAA security controls and
        with GDPR data-protection principles. These are safeguards, not certifications: Clara has not been audited or
        certified under these standards.
      </p>
    </section>
  );
}
