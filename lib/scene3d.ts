"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Shared state for the two 3D sections (Services3D, Structure3D), read through
 * useSyncExternalStore so no effect has to copy browser state into React state.
 */

export type SceneLook = "clay" | "real";

const LOOK_KEY = "nv-3d-look-v2";
const LOOK_EVENT = "nv-look";

/** In-memory value, so the toggle also works where localStorage is unavailable. */
let memLook: SceneLook | null = null;

function readLook(): SceneLook {
  if (memLook) return memLook;
  try {
    const v = window.localStorage.getItem(LOOK_KEY);
    return v === "clay" ? "clay" : "real";
  } catch {
    return "real";
  }
}

function subscribeLook(onChange: () => void) {
  window.addEventListener(LOOK_EVENT, onChange);
  window.addEventListener("storage", onChange); // other tabs
  return () => {
    window.removeEventListener(LOOK_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** «Modell» (clay) or «Realistisch» — persisted and shared by both 3D sections. */
export function useSceneLook(): [SceneLook, (look: SceneLook) => void] {
  const look = useSyncExternalStore(subscribeLook, readLook, () => "real" as const);
  const setLook = useCallback((next: SceneLook) => {
    memLook = next;
    try {
      window.localStorage.setItem(LOOK_KEY, next);
    } catch {
      /* private mode: the toggle still works for this page view */
    }
    window.dispatchEvent(new Event(LOOK_EVENT));
  }, []);
  return [look, setLook];
}

/** Current look outside React (initial style of a freshly created scene). */
export const currentSceneLook = readLook;

let webgl: boolean | null = null;
function detectWebGL(): boolean {
  if (webgl === null) {
    try {
      const c = document.createElement("canvas");
      webgl = !!(c.getContext("webgl2") || c.getContext("webgl"));
    } catch {
      webgl = false;
    }
  }
  return webgl;
}
const noSubscribe = () => () => {};

/** WebGL support; `true` during SSR/hydration so the markup matches, then the real value. */
export function useWebGLSupport(): boolean {
  return useSyncExternalStore(noSubscribe, detectWebGL, () => true);
}
