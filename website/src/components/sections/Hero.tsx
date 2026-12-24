"use client";

import { useRef } from "react";
import { OfficialStoreBadges } from "@/components/layout/OfficialStoreBadges";
import { StoreBadges } from "@/components/layout/StoreBadges";
import { webApp } from "@/config/webApp";
import { gsap, SplitText, MQ } from "@/motion/gsap";
import { useIsoLayoutEffect } from "@/motion/useIsoLayoutEffect";

/*
 * Scan frames placed on the portrait, in % of the portrait box (707 x 846).
 * Labels are features a Clara scan reads.
 */
const FRAMES = [
  { label: "Shine", x: 39, y: 10, s: 12, side: "in" },
  { label: "Dark circles", x: 27.5, y: 28.5, s: 11, side: "out" },
  { label: "Even tone", x: 50, y: 34, s: 13, side: "in" },
  { label: "Redness", x: 33, y: 46.5, s: 10, side: "out" },
] as const;

const FACTS = [
  { k: "10", v: "short questions to start, about a minute or two", icon: "q" },
  { k: "1", v: "guided face scan, read by Clara's AI", icon: "scan" },
  { k: "2", v: "routines a day, morning and evening", icon: "sun" },
] as const;

function FactIcon({ name }: { name: string }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: 1.2 } as const;
  if (name === "q")
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <rect x="10" y="6" width="20" height="28" rx="3" {...p} />
        <path d="M15 14h10M15 19h10M15 24h6" {...p} />
      </svg>
    );
  if (name === "scan")
    return (
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <path d="M6 13V6h7M27 6h7v7M34 27v7h-7M13 34H6v-7" {...p} />
        <ellipse cx="20" cy="20" rx="7" ry="9" {...p} />
        <path d="M9 20h22" {...p} strokeDasharray="2 2" />
      </svg>
    );
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="7" {...p} />
      <path d="M20 5v4M20 31v4M5 20h4M31 20h4M9.4 9.4l2.8 2.8M27.8 27.8l2.8 2.8M9.4 30.6l2.8-2.8M27.8 12.2l2.8-2.8" {...p} />
    </svg>
  );
}

export default function Hero() {
  const root = useRef<HTMLElement>(null);

  useIsoLayoutEffect(() => {
    const el = root.current;
    const mm = gsap.matchMedia(root);
    mm.add(MQ.motion, () => {
      const q = gsap.utils.selector(root);
      const split = new SplitText(q(".hero__title .mask > span"), { type: "words", wordsClass: "w", aria: "none" });

      // Entrance: the portrait rises out of the light, then the scan reads the face.
      const tl = gsap.timeline({ delay: 0.05, defaults: { ease: "expo.out" } });
      tl.from(q(".hero__portrait-wrap"), { yPercent: 6, scale: 1.08, autoAlpha: 0, duration: 2.2 }, 0)
        .from(q(".hero__halo"), { scale: 0.6, autoAlpha: 0, duration: 2.4 }, 0)
        .from(split.words, { yPercent: 110, rotate: 4, duration: 1.2, stagger: 0.06 }, 0.35)
        // The lead paragraph is left still on purpose: it is the LCP element on phones.
        .from(q(".hero__pill, .hero__stores li, .hero__note"), { y: 20, autoAlpha: 0, duration: 1, stagger: 0.08 }, 0.6)
        .fromTo(q(".hero__sweep"), { top: "-12%", autoAlpha: 1 }, { top: "62%", duration: 2, ease: "power2.inOut" }, 0.9)
        .to(q(".hero__sweep"), { autoAlpha: 0, duration: 0.4 }, ">-0.3")
        .from(q(".hero__frame-box"), { scale: 1.7, autoAlpha: 0, duration: 0.9, stagger: 0.35, ease: "power3.out" }, 1.2)
        .from(q(".hero__frame-label"), { autoAlpha: 0, y: 6, duration: 0.6, stagger: 0.35 }, 1.6)
        .from(q(".hero__fact"), { autoAlpha: 0, x: 24, duration: 1, stagger: 0.12 }, 1.1)
        // After the entrance, the looping "live" motion takes over (CSS keyframes).
        .add(() => el?.classList.add("is-live"), 2.4);

      // Scroll out: layers part at different speeds.
      gsap.timeline({
        scrollTrigger: { trigger: el, start: "top top", end: "bottom top", scrub: true },
        defaults: { ease: "none" },
      })
        .to(q(".hero__copy"), { yPercent: -30, autoAlpha: 0.15 }, 0)
        .to(q(".hero__facts"), { yPercent: -40, autoAlpha: 0 }, 0)
        .to(q(".hero__stage-inner"), { yPercent: 10, scale: 1.05 }, 0);

      // Pointer parallax (desktop pointers only).
      let off = () => {};
      if (window.matchMedia("(pointer: fine)").matches) {
        const xs = q("[data-depth]").map((n) => ({
          x: gsap.quickTo(n, "x", { duration: 1.6, ease: "power3.out" }),
          y: gsap.quickTo(n, "y", { duration: 1.6, ease: "power3.out" }),
          d: Number((n as HTMLElement).dataset.depth),
        }));
        const onMove = (e: PointerEvent) => {
          const nx = e.clientX / window.innerWidth - 0.5;
          const ny = e.clientY / window.innerHeight - 0.5;
          xs.forEach((o) => {
            o.x(nx * o.d * 36);
            o.y(ny * o.d * 24);
          });
        };
        window.addEventListener("pointermove", onMove, { passive: true });
        off = () => window.removeEventListener("pointermove", onMove);
      }
      return () => {
        off();
        split.revert();
        el?.classList.remove("is-live");
      };
    });
    return () => mm.revert();
  }, []);

  return (
    <section ref={root} className="hero chapter" id="top" aria-labelledby="hero-title">
      <div className="hero__bg" aria-hidden="true" />

      {/* Centre stage: the portrait, with a live scan over it */}
      <div className="hero__stage">
        {/* Scroll motion goes on this inner layer, never on the stage itself:
            the stage is centred with CSS translate, which GSAP would freeze in px. */}
        <div className="hero__stage-inner">
        <div className="hero__halo" aria-hidden="true" />
        <div className="hero__portrait-wrap" data-depth="0.35">
          <div className="hero__portrait-motion">
            <img
              className="hero__portrait"
              src="/images/portrait-hero.webp"
              width={707}
              height={846}
              alt="Portrait of a woman with long dark hair, with scan frames over her forehead, under-eye, cheek and chin"
              fetchPriority="high"
            />
            <span className="hero__light" aria-hidden="true" />
            <span className="hero__sweep" aria-hidden="true" />
            <ul className="hero__frames" aria-label="Examples of what a Clara scan looks at">
              {FRAMES.map((f, i) => (
                <li
                  key={f.label}
                  className={`hero__frame hero__frame--${f.side}`}
                  style={{ left: `${f.x}%`, top: `${f.y}%`, width: `${f.s}%`, ["--i" as string]: i }}
                >
                  <span className="hero__frame-box" aria-hidden="true">
                    <i />
                  </span>
                  <span className="hero__frame-label">{f.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        </div>
      </div>

      <div className="container hero__grid">
        <div className="hero__copy">
          <p className="hero__pill">
            <span className="hero__pill-dot" aria-hidden="true" />
            AI skin analysis app
          </p>
          <h1 id="hero-title" className="display hero__title">
            <span className="mask">
              <span>Your skin,</span>
            </span>
            <span className="mask">
              <span>
                <em>clearly</em> understood.
              </span>
            </span>
          </h1>
          <p className="lead hero__lead">
            Answer a few short questions and take a quick face scan. Clara describes what your skin is showing in
            plain words, picks products that suit your skin and your budget, and builds a simple morning and evening
            routine.
          </p>
          <div className="hero__ctas">
            {webApp ? <OfficialStoreBadges className="hero__stores" /> : <StoreBadges tone="solid" className="hero__stores" />}
          </div>
          <p className="note hero__note">Free to use. Start as a guest, no account needed.</p>
          <p className="note hero__note">Cosmetic, not medical. Clara describes visible skin features and does not diagnose.</p>
        </div>

        <ul className="hero__facts" aria-label="What getting started involves">
          {FACTS.map((f) => (
            <li key={f.k} className="hero__fact">
              <span className="hero__fact-icon">
                <FactIcon name={f.icon} />
              </span>
              <span className="hero__fact-text">
                <b className="display">{f.k}</b>
                <span>{f.v}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

    </section>
  );
}
