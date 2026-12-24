"use client";

import { useEffect, useRef, useState } from "react";
import { nav } from "@/config/site";
import { webApp } from "@/config/webApp";
import { Logo } from "./Logo";

function Roll({ children }: { children: string }) {
  return (
    <span className="roll">
      <span className="roll__a">{children}</span>
      <span className="roll__b" aria-hidden="true">
        {children}
      </span>
    </span>
  );
}

export default function Nav() {
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const last = useRef(0);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 24);
      setHidden(y > last.current && y > 400);
      last.current = y;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const lenis = (window as unknown as { __lenis?: { stop(): void; start(): void } }).__lenis;
    document.documentElement.classList.toggle("menu-open", open);
    if (open) lenis?.stop();
    else lenis?.start();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) {
        setOpen(false);
        toggle.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className={`nav${hidden && !open ? " is-hidden" : ""}${scrolled ? " is-scrolled" : ""}${open ? " is-open" : ""}`}>
      <div className="nav__bar">
        <a href="/#top" className="nav__logo" aria-label="Clara Skin AI home" onClick={() => setOpen(false)}>
          <Logo width={104} />
        </a>
        <nav className="nav__links" aria-label="Main">
          <ul>
            {nav.map((l) => (
              <li key={l.href}>
                <a href={l.href}>
                  <Roll>{l.label}</Roll>
                </a>
              </li>
            ))}
          </ul>
        </nav>
        {webApp ? (
          <div className="nav__actions">
            <a className="nav__login" href="/sign-in/">
              <Roll>Log in</Roll>
            </a>
            <a className="nav__cta" href="/start/">
              <Roll>Get started</Roll>
            </a>
          </div>
        ) : (
          <a className="nav__cta" href="/#download">
            <Roll>Get the app</Roll>
          </a>
        )}
        <button
          ref={toggle}
          className="nav__toggle"
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen((v) => !v)}
        >
          <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
          <i />
          <i />
        </button>
      </div>
      <div id="mobile-menu" className="nav__sheet" inert={!open}>
        <nav aria-label="Mobile">
          <ul>
            {nav.map((l, i) => (
              <li key={l.href} style={{ transitionDelay: `${0.08 + i * 0.06}s` }}>
                <a href={l.href} onClick={() => setOpen(false)}>
                  <small>0{i + 1}</small>
                  {l.label}
                </a>
              </li>
            ))}
            {(webApp
              ? [
                  { href: "/start/", label: "Get started" },
                  { href: "/sign-in/", label: "Log in" },
                ]
              : [{ href: "/#download", label: "Get the app" }]
            ).map((l, i) => (
              <li key={l.href} style={{ transitionDelay: `${0.4 + i * 0.06}s` }}>
                <a href={l.href} onClick={() => setOpen(false)}>
                  <small>0{nav.length + 1 + i}</small>
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <p className="nav__sheet-note">Cosmetic guidance, not a medical diagnosis.</p>
      </div>
    </header>
  );
}
