"use client";

import type Lenis from "lenis";

let lenis: Lenis | null = null;

export function setLenis(instance: Lenis | null) {
  lenis = instance;
}

export function getLenis() {
  return lenis;
}

/** Smoothly scrolls to a section id (falls back to native scrolling). */
export function scrollToId(id: string) {
  const el = id === "top" ? document.body : document.getElementById(id);
  if (!el) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (lenis && !reduced) {
    lenis.scrollTo(id === "top" ? 0 : (el as HTMLElement), { duration: 1.6, easing: (t) => 1 - Math.pow(1 - t, 4) });
  } else {
    if (id === "top") window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
    else el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }
  // Move focus for keyboard & screen reader users without jumping the page
  if (id !== "top") {
    const target = el as HTMLElement;
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  }
}

export function lockScroll(lock: boolean) {
  if (lenis) {
    if (lock) lenis.stop();
    else lenis.start();
  }
  document.documentElement.classList.toggle("is-locked", lock);
}
