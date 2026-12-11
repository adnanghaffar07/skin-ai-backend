"use client";

import type { ScreenId } from "@/components/phone/screens";

/**
 * Tiny store for the screen shown on the travelling phone.
 * Sections write to it; the phone (and inline phones on small screens) read it.
 */
type Listener = (id: ScreenId) => void;
let current: ScreenId = "welcome";
const listeners = new Set<Listener>();

export const phoneStore = {
  get: () => current,
  set(id: ScreenId) {
    if (id === current) return;
    current = id;
    listeners.forEach((l) => l(id));
  },
  subscribe(l: Listener) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
};
