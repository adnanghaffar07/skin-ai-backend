"use client";

import { useRef, useState } from "react";
import { Phone } from "@/components/phone/Phone";
import type { ScreenId } from "@/components/phone/screens";
import { gsap, ScrollTrigger, MQ } from "@/motion/gsap";
import { useIsoLayoutEffect } from "@/motion/useIsoLayoutEffect";

const STEPS: { t: string; d: string; screen: ScreenId }[] = [
  { t: "Product details", d: "Why it’s picked for you, key benefits, an ingredient check and how to use it.", screen: "product" },
  { t: "Cart", d: "Your picks in one place, with the subtotal and delivery fee before you commit.", screen: "cart" },
  { t: "Checkout", d: "Choose Standard, Express or Next Day delivery, then review and place your order.", screen: "checkout" },
];

export default function Shop() {
  const root = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);

  useIsoLayoutEffect(() => {
    const mm = gsap.matchMedia(root);
    const q = gsap.utils.selector(root);

    mm.add("(min-width: 900px) and (prefers-reduced-motion: no-preference)", () => {
      const phones = q(".shop__device");
      const tl = gsap.timeline({
        defaults: { ease: "power2.inOut" },
        scrollTrigger: {
          trigger: q(".shop__track")[0],
          start: "top top",
          end: "bottom bottom",
          scrub: 0.8,
          invalidateOnRefresh: true,
          onUpdate: (self) => setActive(Math.min(STEPS.length - 1, Math.floor(self.progress * 1.25 * STEPS.length))),
        },
      });
      // Stacked deck -> fanned spread with depth.
      tl.fromTo(
        phones,
        { x: 0, z: (i: number) => -i * 60, rotationY: -28, rotationZ: (i: number) => -i * 3, y: (i: number) => i * 14 },
        {
          // Each phone lands straight above its own caption column.
          x: (i: number) => {
            const li = q(".shop__steps li")[i] as HTMLElement | undefined;
            const row = q(".shop__devices")[0] as HTMLElement | undefined;
            if (!li || !row) return (i - 1) * window.innerWidth * 0.28;
            const a = li.getBoundingClientRect();
            const b = row.getBoundingClientRect();
            return a.left + a.width / 2 - (b.left + b.width / 2);
          },
          z: 0,
          rotationY: (i: number) => (i - 1) * -8,
          rotationZ: 0,
          y: 0,
          duration: 1,
        },
      )
        .to(phones, { y: (i: number) => (i === 1 ? -10 : 0), duration: 0.6 }, ">")
        .from(q(".shop__head > *"), { y: 40, autoAlpha: 0, stagger: 0.08, duration: 0.3 }, 0);
      return () => tl.scrollTrigger?.kill();
    });

    mm.add(MQ.motion, () => {
      gsap.from(q(".shop__extra > *"), {
        y: 30,
        autoAlpha: 0,
        stagger: 0.12,
        duration: 1.1,
        ease: "expo.out",
        scrollTrigger: { trigger: q(".shop__extra")[0], start: "top 85%" },
      });
    });

    // Small screens: highlight the step whose phone is in view in the swipe row.
    mm.add("(max-width: 899.98px)", () => {
      const row = q(".shop__devices")[0] as HTMLElement;
      const onScroll = () => {
        const w = row.scrollWidth / STEPS.length;
        setActive(Math.min(STEPS.length - 1, Math.round(row.scrollLeft / w)));
      };
      row.addEventListener("scroll", onScroll, { passive: true });
      return () => row.removeEventListener("scroll", onScroll);
    });

    return () => mm.revert();
  }, []);

  useIsoLayoutEffect(() => {
    ScrollTrigger.refresh();
  }, []);

  return (
    <section ref={root} className="shop chapter chapter--lift" id="shop" aria-labelledby="shop-title">
      <div className="shop__track">
        <div className="shop__sticky">
          <div className="container shop__head">
            <p className="eyebrow">Shop inside Clara</p>
            <h2 id="shop-title" className="h2">
              From your picks to your door, <em className="accent">in one app.</em>
            </h2>
          </div>

          <div className="shop__devices" tabIndex={0} aria-label="Shopping screens in the Clara app">
            {STEPS.map((s, i) => (
              <div key={s.t} className={`shop__device${i === active ? " is-active" : ""}`}>
                <Phone screens={[s.screen]} width="var(--shop-pw)" />
              </div>
            ))}
          </div>

          <ol className="container shop__steps">
            {STEPS.map((s, i) => (
              <li key={s.t} className={i === active ? "is-active" : undefined}>
                <span className="shop__n">0{i + 1}</span>
                <span>
                  <h3>{s.t}</h3>
                  <p>{s.d}</p>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="container shop__extra">
        <figure className="shop__shelf">
          <img src="/images/banner-products.webp" alt="Serum, tube and jar arranged beside pink flowers" loading="lazy" width={353} height={183} />
        </figure>
        <div>
          <h3 className="h3">Buy only what is missing.</h3>
          <p>
            Add the products you already use to My Skincare Shelf, from Clara’s shop or anywhere else. Your routine
            shows which steps they cover, and after you order you can follow it from placed to delivered with Track
            order.
          </p>
        </div>
      </div>
    </section>
  );
}
