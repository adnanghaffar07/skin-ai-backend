"use client";

import { forwardRef, useEffect, useRef, useState, type CSSProperties } from "react";
import { SCREENS, SCREEN_IMAGES, SCREEN_LABELS, type ScreenId } from "./screens";

type PhoneProps = {
  /** Screens mounted in this phone. The first one is shown unless `active` is set. */
  screens: ScreenId[];
  active?: ScreenId;
  /** Phone width in CSS (any length). */
  width?: string;
  className?: string;
  style?: CSSProperties;
  /** Hide the side thickness (for phones that never rotate). */
  flat?: boolean;
  /** Mark decorative copies (e.g. the desktop travelling phone duplicates inline phones). */
  decorative?: boolean;
};

export const Phone = forwardRef<HTMLDivElement, PhoneProps>(function Phone(
  { screens, active, width, className, style, flat, decorative },
  ref,
) {
  const current = active ?? screens[0];
  const [leaving, setLeaving] = useState<ScreenId | null>(null);
  const prev = useRef<ScreenId>(current);

  useEffect(() => {
    if (prev.current !== current) {
      setLeaving(prev.current);
      prev.current = current;
      const t = window.setTimeout(() => setLeaving(null), 800);
      return () => window.clearTimeout(t);
    }
  }, [current]);

  return (
    <div
      ref={ref}
      className={`phone${flat ? " phone--flat" : ""}${className ? ` ${className}` : ""}`}
      style={{ ...(width ? ({ "--pw": width } as CSSProperties) : null), ...style }}
      role={decorative ? undefined : "img"}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : `Clara app: ${SCREEN_LABELS[current]}`}
    >
      <div className="phone__body">
        {!flat &&
          [1, 0.75, 0.5, 0.25].map((z) => <div key={z} className="phone__rim" style={{ "--z": z } as CSSProperties} />)}
        <div className="phone__back" />
        <span className="phone__btn phone__btn--action" />
        <span className="phone__btn phone__btn--volup" />
        <span className="phone__btn phone__btn--voldown" />
        <span className="phone__btn phone__btn--power" />
        <div className="phone__front">
          <div className="phone__bezel">
          <div className="phone__screen">
            <div className="screens">
              {screens.map((id) => {
                const Screen = SCREENS[id];
                const img = SCREEN_IMAGES[id];
                return (
                  <div
                    key={id}
                    className={`screen${id === current ? " is-active" : ""}${id === leaving ? " is-leaving" : ""}`}
                    data-screen={id}
                  >
                    {img ? <img className="screen__img" src={img} alt="" /> : <Screen />}
                  </div>
                );
              })}
            </div>
            <div className="phone__status" aria-hidden="true">
              <span className="phone__time">9:41</span>
              <span className="phone__icons">
                <svg viewBox="0 0 18 12" className="phone__sig"><rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" /><rect x="10" y="3" width="3" height="9" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" /></svg>
                <svg viewBox="0 0 16 12" className="phone__wifi"><path d="M8 2.2c2.4 0 4.6.9 6.3 2.5l1.2-1.3A10.6 10.6 0 0 0 8 .4 10.6 10.6 0 0 0 .5 3.4l1.2 1.3A8.9 8.9 0 0 1 8 2.2Zm0 3.6c1.4 0 2.7.5 3.7 1.4l1.2-1.3A7.2 7.2 0 0 0 8 4a7.2 7.2 0 0 0-4.9 1.9l1.2 1.3c1-.9 2.3-1.4 3.7-1.4Zm0 3.5c-.6 0-1.1.2-1.5.6L8 11.6l1.5-1.7A2.2 2.2 0 0 0 8 9.3Z" /></svg>
                <span className="phone__batt"><i /></span>
              </span>
            </div>
            <span className="phone__island"><i /></span>
            <span className="phone__home" aria-hidden="true" />
            <span className="phone__glare" />
          </div>
          </div>
        </div>
      </div>
      <span className="phone__shadow" />
    </div>
  );
});
