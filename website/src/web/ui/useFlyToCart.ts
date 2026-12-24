'use client';
import { useEffect, useRef, useState } from 'react';

/**
 * Add to cart, wherever the button is: when the cart count goes up right after a click, a small copy of the product
 * photo near that button lifts, arcs into the visible cart link (side bar or tab bar) and fades, then the cart icon
 * bumps and the count it shows goes up (the returned count). Transform and opacity only; with reduced motion the count
 * just changes.
 */
export function useFlyToCart(count: number) {
  const [shown, setShown] = useState(count);
  const lastPress = useRef<{ target: Element; at: number } | null>(null);
  const previous = useRef<number | null>(null);

  useEffect(() => {
    const remember = (event: PointerEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent && event.key !== 'Enter' && event.key !== ' ') return;
      if (event.target instanceof Element) lastPress.current = { target: event.target, at: Date.now() };
    };
    // A second click on the same add-to-cart button while its product is still flying is dropped before React sees it,
    // so a double click adds once.
    let lastAdd: { button: Element; at: number } | null = null;
    const once = (event: MouseEvent) => {
      const button = event.target instanceof Element ? event.target.closest('button') : null;
      if (!button || !/^add(ed)? to cart$/i.test(button.textContent?.trim() ?? '')) return;
      if (lastAdd && lastAdd.button === button && Date.now() - lastAdd.at < FLIGHT_MS + 150) {
        event.stopPropagation();
        event.preventDefault();
        return;
      }
      lastAdd = { button, at: Date.now() };
    };
    document.addEventListener('pointerdown', remember, true);
    document.addEventListener('keydown', remember, true);
    document.addEventListener('click', once, true);
    return () => {
      document.removeEventListener('pointerdown', remember, true);
      document.removeEventListener('keydown', remember, true);
      document.removeEventListener('click', once, true);
    };
  }, []);

  useEffect(() => {
    const before = previous.current;
    previous.current = count;
    // Only a rise that follows a press (not the cart loading from storage or the account).
    const press = lastPress.current;
    const target = before !== null && count > before && press && Date.now() - press.at < 2500 ? visibleCartLink() : null;
    if (!target || !press || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(count);
      return;
    }
    lastPress.current = null;
    const photo = photoNear(press.target);
    fly(photo ?? press.target, photo?.currentSrc ?? null, target, () => setShown(count));
  }, [count]);
  return shown;
}

const FLIGHT_MS = 680;

function visibleCartLink() {
  return Array.from(document.querySelectorAll<HTMLElement>('[data-cart-target]')).find(el => el.offsetParent !== null) ?? null;
}

/** The product photo that belongs to the pressed button: the nearest one up its ancestors, inside the page. */
function photoNear(start: Element) {
  let node: Element | null = start;
  for (let depth = 0; node && depth < 8 && node.tagName !== 'MAIN'; depth++, node = node.parentElement) {
    const photo = Array.from(node.querySelectorAll('img')).find(img => img.getBoundingClientRect().width >= 48 && !img.closest('[aria-hidden="true"]'));
    if (photo) return photo;
  }
  return null;
}

function fly(from: Element, src: string | null, to: HTMLElement, landed: () => void) {
  const start = from.getBoundingClientRect();
  const end = (to.querySelector('.c-tab__icon, svg') ?? to).getBoundingClientRect();
  const size = 72;
  const ghost = document.createElement(src ? 'img' : 'span');
  if (src) (ghost as HTMLImageElement).src = src;
  ghost.className = 'c-fly';
  ghost.setAttribute('aria-hidden', 'true');
  const x0 = start.left + start.width / 2 - size / 2;
  const y0 = start.top + start.height / 2 - size / 2;
  const dx = end.left + end.width / 2 - size / 2 - x0;
  const dy = end.top + end.height / 2 - size / 2 - y0;
  ghost.style.left = `${x0}px`;
  ghost.style.top = `${y0}px`;
  document.body.appendChild(ghost);
  // Up a little first, then along a curve to the cart: the midpoint sits above the straight line.
  const lift = Math.min(-40, dy / 2 - 120);
  const animation = ghost.animate(
    [
      { transform: 'translate(0, 0) scale(0.9)', opacity: 0 },
      { transform: 'translate(0, -14px) scale(1)', opacity: 1, offset: 0.15 },
      { transform: `translate(${dx * 0.5}px, ${lift}px) scale(0.7)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0.2 },
    ],
    { duration: FLIGHT_MS, easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)' },
  );
  animation.onfinish = () => {
    ghost.remove();
    landed();
    to.querySelector('.c-tab__icon, svg')?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.22)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });
    // The badge is drawn again with the new count first.
    requestAnimationFrame(() => to.querySelector('.c-tab__badge')?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' }));
  };
}
