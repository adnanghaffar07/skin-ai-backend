"use client";
import { useRef, useState } from "react";
import { site } from "@/config/site";

/** The official store badges (artwork from Apple and Google, in public/badges/), used in the hero. */
export function OfficialStoreBadges({ className = "" }: { className?: string }) {
  const items = [
    { key: "googlePlay", label: "Get it on Google Play", href: site.stores.googlePlay, src: "/badges/google-play-badge.png" },
    { key: "appStore", label: "Download on the App Store", href: site.stores.appStore, src: "/badges/app-store-badge.svg" },
  ];
  return (
    <ul className={`stores stores--official ${className}`.trim()} aria-label="Download Clara">
      {items.map(({ key, label, href, src }) => (
        <li key={key}>
          {href ? (
            <a className="badge" href={href} target="_blank" rel="noopener noreferrer">
              <img src={src} alt={label} />
            </a>
          ) : (
            <SoonButton className="badge" store={label}>
              <img src={src} alt={`${label} (coming soon)`} />
            </SoonButton>
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * A store badge whose listing is not live yet: it looks the same as before, and a click explains that the download link
 * is added at launch (a small dialog), instead of doing nothing.
 */
function SoonButton({ className, store, ariaLabel, children }: { className: string; store: string; ariaLabel?: string; children: React.ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const name = store.replace(/^(Get it on|Download on the) /, "");
  const show = () => {
    setOpen(true);
    requestAnimationFrame(() => dialog.current?.showModal());
  };
  const close = () => {
    dialog.current?.close();
    setOpen(false);
  };
  return (
    <>
      <button type="button" className={`${className} soon-btn`} aria-label={ariaLabel} aria-haspopup="dialog" onClick={show}>
        {children}
      </button>
      {open ? (
        <dialog ref={dialog} className="soon-dialog" aria-labelledby="soon-title" onClose={() => setOpen(false)} onClick={e => e.target === e.currentTarget && close()}>
          <h2 id="soon-title">{`Coming soon to the ${name}`}</h2>
          <p>{`The ${name} link will be added here when the app launches there.`}</p>
          <button type="button" className="soon-dialog__ok" onClick={close} autoFocus>
            OK
          </button>
        </dialog>
      ) : null}
    </>
  );
}
