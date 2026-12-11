"use client";

import { useEffect, useRef, useState } from "react";
import { Phone } from "./Phone";
import type { ScreenId } from "./screens";
import { gsap, ScrollTrigger, MQ } from "@/motion/gsap";
import { phoneStore } from "@/motion/phoneStore";

const ALL: ScreenId[] = [
  "welcome",
  "home",
  "question",
  "scan",
  "analysing",
  "insights",
  "routine",
  "product",
  "ready",
];

/** Base size of the travelling phone; slots scale it to their own width. */
const PW = 320;
const PH = PW * 2.061;

type Key = {
  s: number; // scroll position (px) where this state is reached
  x: number;
  y: number;
  scale: number;
  rx: number;
  ry: number;
  rz: number;
  opacity: number;
  screen?: ScreenId;
  controlled: boolean;
  /** Keys sharing a slot id move linearly with the page (phone stays attached). */
  slot: number;
};

function offscreen(k: { y: number; scale: number }) {
  const h = PH * k.scale;
  const c = k.y + PH / 2;
  return c + h / 2 < 0 || c - h / 2 > window.innerHeight;
}

function docTop(el: Element) {
  return el.getBoundingClientRect().top + window.scrollY;
}

/**
 * Read every [data-phone-slot] in the page and turn it into keyframes.
 *
 * Each slot holds the phone while it is in view. How the phone arrives and
 * leaves is set per slot with data-enter / data-leave:
 *  - "attach": the phone scrolls in (or out) with the section, turning into place
 *  - "travel": no extra key, so the phone glides straight from the previous slot
 */
function measure(): Key[] {
  const vh = window.innerHeight;
  const keys: Key[] = [];
  const edge = 0.8 * vh;
  document.querySelectorAll<HTMLElement>("[data-phone-slot]").forEach((slot, idx) => {
    const d = slot.dataset;
    if (d.hidden) return;
    const r = slot.getBoundingClientRect();
    const rx = Number(d.rx || 0);
    const ry = Number(d.ry || 0);
    const rz = Number(d.rz || 0);
    const screen = d.screen as ScreenId | undefined;
    const controlled = d.controlled === "true";
    const enter = d.enter || "attach";
    const leave = d.leave || "attach";
    const scale = r.width / PW;
    const x = r.left + r.width / 2 - PW / 2;
    const base = { x, scale, rx, ry, rz, opacity: 1, screen, controlled, slot: idx };

    const sticky = slot.closest<HTMLElement>("[data-sticky-section]");
    const inner = slot.closest<HTMLElement>("[data-sticky-inner]");
    let s1: number, s2: number, y1: number, y2: number;

    if (sticky && inner) {
      s1 = docTop(sticky);
      s2 = s1 + Math.max(1, sticky.offsetHeight - vh);
      y1 = y2 = r.top - inner.getBoundingClientRect().top + r.height / 2 - PH / 2;
    } else {
      const top = docTop(slot);
      const hold = Number(d.hold || 0.3) * vh;
      const mid = top + r.height / 2 - vh / 2;
      s1 = Math.max(0, mid - hold);
      s2 = Math.max(s1 + 1, mid + hold);
      y1 = top - s1 + r.height / 2 - PH / 2;
      y2 = top - s2 + r.height / 2 - PH / 2;
    }

    // Fully off-screen positions (centre beyond the edge by half the scaled height).
    const half = (PH * scale) / 2 + 60;
    const yBelow = vh + half - PH / 2;
    const yAbove = -half - PH / 2;
    if (enter === "attach") {
      const dist = Math.max(edge, yBelow - y1);
      if (s1 - dist > 0) keys.push({ ...base, s: s1 - dist, y: y1 + dist, ry: ry + 38, rx: rx - 14, rz: rz + 6 });
    }
    keys.push({ ...base, s: s1, y: y1 });
    keys.push({ ...base, s: s2, y: y2 });
    if (leave === "attach") {
      const dist = Math.max(edge, y2 - yAbove);
      keys.push({ ...base, s: s2 + dist, y: y2 - dist, ry: ry - 26, rx: rx + 10 });
    }
  });
  keys.sort((a, b) => a.s - b.s);
  return keys;
}

export default function TravellingPhone() {
  const root = useRef<HTMLDivElement>(null);
  const mover = useRef<HTMLDivElement>(null);
  const tilt = useRef<HTMLDivElement>(null);
  const [screen, setScreen] = useState<ScreenId>(phoneStore.get());

  useEffect(() => phoneStore.subscribe(setScreen), []);

  useEffect(() => {
    const mm = gsap.matchMedia();
    mm.add(MQ.desktop, () => {
      const el = mover.current!;
      let tl: gsap.core.Timeline | null = null;
      let st: ScrollTrigger | null = null;
      let keys: Key[] = [];

      const pickScreen = (scroll: number) => {
        if (!keys.length) return;
        let nearest = keys[0];
        for (const k of keys) if (Math.abs(k.s - scroll) < Math.abs(nearest.s - scroll)) nearest = k;
        // Between the two keys of a sticky slot, the nearest key is still that slot.
        if (!nearest.controlled && nearest.screen) phoneStore.set(nearest.screen);
      };

      const build = () => {
        st?.kill();
        tl?.kill();
        keys = measure();
        if (!keys.length) return;
        const max = ScrollTrigger.maxScroll(window);
        const k0 = keys[0];
        gsap.set(el, {
          x: k0.x,
          y: k0.y,
          scale: k0.scale,
          rotationX: k0.rx,
          rotationY: k0.ry,
          rotationZ: k0.rz,
          autoAlpha: k0.opacity,
        });
        tl = gsap.timeline({ paused: true, defaults: { ease: "power2.inOut" } });
        for (let i = 1; i < keys.length; i++) {
          const a = keys[i - 1];
          const b = keys[i];
          const dur = Math.max(1, b.s - a.s);
          tl.to(
            el,
            {
              x: b.x,
              y: b.y,
              scale: b.scale,
              rotationX: b.rx,
              rotationY: b.ry,
              rotationZ: b.rz,
              autoAlpha: b.opacity,
              duration: dur,
              ease: a.slot === b.slot ? "none" : offscreen(a) && offscreen(b) ? "steps(1)" : "power2.inOut",
            },
            a.s,
          );
        }
        // Pad the timeline to the full scroll length so time == scroll px.
        tl.to({}, { duration: Math.max(1, max - tl.duration()) }, tl.duration());
        // Drive the timeline by scroll position directly (time == scroll px).
        // Scrubbing by progress would squash every key when the last keys sit
        // beyond the end of the page, pushing the phone off its slots.
        const t = tl;
        t.time(Math.min(window.scrollY, t.duration()));
        st = ScrollTrigger.create({
          start: 0,
          end: () => ScrollTrigger.maxScroll(window),
          onUpdate: (self) => {
            gsap.to(t, { time: Math.min(self.scroll(), t.duration()), duration: 0.6, ease: "power3.out", overwrite: true });
            pickScreen(self.scroll());
          },
        });
        pickScreen(window.scrollY);
        // Show it only once the page has fully loaded (styles, fonts, images):
        // measuring earlier can place it in the top-left corner for a moment.
        if (root.current && document.readyState === "complete") root.current.style.opacity = "";
      };

      build();
      // Re-measure once everything has loaded; this also reveals the phone.
      const onLoad = () => ScrollTrigger.refresh();
      if (document.readyState !== "complete") window.addEventListener("load", onLoad, { once: true });
      ScrollTrigger.addEventListener("refreshInit", () => {
        st?.kill();
        tl?.kill();
      });
      const onRefresh = () => {
        build();
      };
      ScrollTrigger.addEventListener("refresh", onRefresh);

      // Keep the glass reflection in step with the rotation.
      const glare = () => {
        const ry = Number(gsap.getProperty(el, "rotationY")) || 0;
        el.style.setProperty("--glare", `${ry * -1.1}%`);
      };
      gsap.ticker.add(glare);

      // Subtle pointer tilt on the inner wrapper.
      const tx = gsap.quickTo(tilt.current!, "rotationY", { duration: 1.2, ease: "power3.out" });
      const ty = gsap.quickTo(tilt.current!, "rotationX", { duration: 1.2, ease: "power3.out" });
      const onMove = (e: PointerEvent) => {
        const nx = e.clientX / window.innerWidth - 0.5;
        const ny = e.clientY / window.innerHeight - 0.5;
        tx(nx * 8);
        ty(ny * -6);
      };
      window.addEventListener("pointermove", onMove, { passive: true });

      return () => {
        st?.kill();
        tl?.kill();
        ScrollTrigger.removeEventListener("refresh", onRefresh);
        window.removeEventListener("load", onLoad);
        gsap.ticker.remove(glare);
        window.removeEventListener("pointermove", onMove);
      };
    });
    return () => mm.revert();
  }, []);

  return (
    <div
      ref={root}
      className="tp"
      aria-hidden="true"
      // Opacity, not visibility: the active screen sets visibility: visible and
      // would show through. Hidden until the scroll path is measured, so the phone never flashes
      // in the wrong place (or unstyled) while the page is still loading.
      style={{ opacity: 0 }}
    >
      <div ref={mover} className="tp__mover" style={{ width: PW, height: PH }}>
        <div className="tp__intro">
          <div ref={tilt} className="tp__tilt">
            <div className="tp__float">
              <Phone screens={ALL} active={screen} width={`${PW}px`} decorative />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
