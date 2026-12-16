"use client";

/**
 * True when the 3D scenes should run their light profile (no post-processing, smaller
 * shadow maps, lower pixel ratio): phones/tablets, few CPU cores, little memory, or the
 * visitor asked the browser to save data.
 */
export function isLowPowerDevice(): boolean {
  if (typeof window === "undefined") return true;
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return (
    window.matchMedia("(max-width: 899px)").matches ||
    (nav.hardwareConcurrency ?? 8) <= 4 ||
    (nav.deviceMemory ?? 8) <= 4 ||
    nav.connection?.saveData === true
  );
}
