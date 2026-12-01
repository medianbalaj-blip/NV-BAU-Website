"use client";

/**
 * Coordinates the one-time intro (loader) with the hero entrance.
 * The loader resolves the promise; the hero waits for it.
 */
let resolveIntro: (() => void) | null = null;
let done = false;

export const introDone: Promise<void> =
  typeof window === "undefined"
    ? Promise.resolve()
    : new Promise<void>((r) => {
        resolveIntro = () => {
          done = true;
          r();
        };
      });

export function finishIntro() {
  if (!done) resolveIntro?.();
}

export function needsIntro() {
  return typeof document !== "undefined" && document.documentElement.classList.contains("intro");
}
