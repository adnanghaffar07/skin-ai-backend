"use client";

import { useRef } from "react";
import { gsap, SplitText, MQ } from "@/motion/gsap";
import { useIsoLayoutEffect } from "@/motion/useIsoLayoutEffect";

/* Each panel pairs app photography with a real part of Clara's product pages. */
const PANELS = [
  {
    img: "/images/products-stone.webp",
    alt: "Skincare bottles and jars arranged on pale stone",
    label: "Why it’s picked for you",
    body: "Every recommendation names the answer or observation it responds to, so you can judge it for yourself.",
    shape: "arch",
  },
  {
    img: "/images/products-blocks.webp",
    alt: "Cream jars on soft pink blocks beside peonies",
    label: "Within your budget",
    body: "Set a monthly budget and Clara shows the closest matches inside it. When a step needs more, it tells you, and shows the closest match above it.",
    shape: "tall",
  },
  {
    img: "/images/products-botanical.webp",
    alt: "Aloe vera leaves next to a serum bottle and a jar of cream",
    label: "Ingredient check",
    body: "See ingredient cautions before you buy, including anything you told Clara you would rather avoid.",
    shape: "square",
  },
  {
    img: "/images/portrait-apply.webp",
    alt: "Woman with freckles applying cream to her cheek",
    label: "How to use",
    body: "Clear steps and a sensible start, such as two or three times a week, building up if your skin stays comfortable.",
    shape: "arch",
  },
  {
    img: "/images/products-lineup.webp",
    alt: "A row of pink and white skincare bottles, jars and a tube",
    label: "Compare with similar products",
    body: "Line up a pick against similar products, or tell Clara you already own something and let your routine count it.",
    shape: "tall",
  },
];

export default function Personalised() {
  const root = useRef<HTMLElement>(null);

  useIsoLayoutEffect(() => {
    const mm = gsap.matchMedia(root);
    const q = gsap.utils.selector(root);

    mm.add(MQ.motion, () => {
      const split = new SplitText(q(".pers__statement"), { type: "words,chars", charsClass: "ch", aria: "hidden" });
      gsap.fromTo(
        split.chars,
        { color: "rgba(254,248,245,0.18)" },
        {
          color: "rgba(254,248,245,1)",
          stagger: 0.02,
          ease: "none",
          scrollTrigger: { trigger: q(".pers__statement")[0], start: "top 80%", end: "bottom 45%", scrub: true },
        },
      );
      gsap.from(q(".pers__head .eyebrow"), {
        autoAlpha: 0,
        y: 20,
        duration: 1,
        scrollTrigger: { trigger: q(".pers__head")[0], start: "top 80%" },
      });
      return () => split.revert();
    });

    // Vertical scroll drives the horizontal gallery (desktop and tablet landscape).
    mm.add("(min-width: 900px) and (prefers-reduced-motion: no-preference)", () => {
      const rail = q(".pers__rail")[0] as HTMLElement;
      const distance = () => rail.scrollWidth - window.innerWidth;
      const tween = gsap.to(rail, {
        x: () => -distance(),
        ease: "none",
        scrollTrigger: {
          trigger: q(".pers__track")[0],
          start: "top top",
          end: "bottom bottom",
          scrub: 0.6,
          invalidateOnRefresh: true,
        },
      });
      q(".pers__panel img").forEach((img) => {
        gsap.fromTo(
          img,
          { xPercent: -8, scale: 1.12 },
          {
            xPercent: 8,
            ease: "none",
            scrollTrigger: {
              trigger: img.parentElement,
              containerAnimation: tween,
              start: "left right",
              end: "right left",
              scrub: true,
            },
          },
        );
      });
      gsap.to(q(".pers__progress i"), {
        scaleX: 1,
        ease: "none",
        scrollTrigger: { trigger: q(".pers__track")[0], start: "top top", end: "bottom bottom", scrub: true },
      });
    });
    return () => mm.revert();
  }, []);

  return (
    <section ref={root} className="pers chapter chapter--lift" id="personalised" aria-labelledby="pers-title">
      <div className="container pers__head">
        <p className="eyebrow">Personalized skincare</p>
        <h2 id="pers-title" className="h2 pers__title">
          Reason first. <em className="accent">Product second.</em>
        </h2>
        <p className="pers__statement">
          Clara uses what you tell it and what your scan shows to narrow the shelf down to products that fit your skin,
          your routine and your budget. Then it shows its working.
        </p>
      </div>

      <div className="pers__track">
        <div className="pers__sticky">
          <ul className="pers__rail">
            <li className="pers__panel pers__panel--intro">
              <p className="display">
                Every pick
                <br />
                comes with
                <br />a reason.
              </p>
              <span className="pers__hint" aria-hidden="true">
                Keep scrolling
              </span>
            </li>
            {PANELS.map((p, i) => (
              <li key={p.label} className={`pers__panel pers__panel--${p.shape}`}>
                <figure>
                  <img src={p.img} alt={p.alt} loading="lazy" decoding="async" width={768} height={768} />
                </figure>
                <div className="pers__caption">
                  <span className="pers__num">0{i + 1}</span>
                  <h3 className="h3">{p.label}</h3>
                  <p>{p.body}</p>
                </div>
              </li>
            ))}
          </ul>
          <span className="pers__progress" aria-hidden="true">
            <i />
          </span>
        </div>
      </div>
      <p className="container pers__foot note">
        Photography from the Clara app. The products Clara suggests depend on your answers, your budget and what is in
        stock.
      </p>
    </section>
  );
}
