"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { Phone } from "./Phone";
import type { ScreenId } from "./screens";
import { phoneStore } from "@/motion/phoneStore";

type SlotPhoneProps = {
  name: string;
  /** Screen the travelling phone shows when it settles here. */
  screen?: ScreenId;
  /** Screens for the inline phone (shown on tablets, phones and with reduced motion). */
  screens?: ScreenId[];
  /** The section drives the screen through phoneStore (How it works). */
  controlled?: boolean;
  rx?: number;
  ry?: number;
  rz?: number;
  /** How the travelling phone arrives / leaves (see TravellingPhone). */
  enter?: "attach" | "travel";
  leave?: "attach" | "travel";
  className?: string;
  style?: CSSProperties;
};

/**
 * Marks where the travelling phone settles on desktop, and renders an inline
 * phone in the same box for every other context.
 */
export function SlotPhone({
  name,
  screen,
  screens,
  controlled,
  rx = 0,
  ry = 0,
  rz = 0,
  enter,
  leave,
  className,
  style,
}: SlotPhoneProps) {
  const list = screens ?? (screen ? [screen] : []);
  const [active, setActive] = useState<ScreenId | undefined>(screen);

  useEffect(() => {
    if (!controlled) return;
    setActive(phoneStore.get());
    return phoneStore.subscribe(setActive);
  }, [controlled]);

  return (
    <div
      className={`slot${className ? ` ${className}` : ""}`}
      style={{ ...({ "--srx": rx * 0.5, "--sry": ry * 0.5 } as CSSProperties), ...style }}
      data-phone-slot={name}
      data-screen={screen}
      data-controlled={controlled ? "true" : undefined}
      data-rx={rx}
      data-ry={ry}
      data-rz={rz}
      data-enter={enter}
      data-leave={leave}
    >
      <div className="slot__inline">
        <Phone screens={list} active={active && list.includes(active) ? active : list[0]} width="100cqw" />
      </div>
    </div>
  );
}
