"use client";

import { useEffect, useRef } from "react";
import { gsap, ScrollTrigger, MQ } from "@/lib/gsap";
import { introDone } from "@/lib/intro";
import type { HeroScene } from "@/lib/heroScene";

/**
 * Mounts the WebGL structural frame inside the hero. Loads lazily after the intro,
 * never blocks the headline, silently does nothing without WebGL.
 */
export default function HeroStructure() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let scene: HeroScene | null = null;
    let disposed = false;
    const cleanups: (() => void)[] = [];

    const start = async () => {
      try {
        const test = document.createElement("canvas");
        if (!(test.getContext("webgl2") || test.getContext("webgl"))) return;
      } catch {
        return;
      }
      const { createHeroScene } = await import("@/lib/heroScene");
      if (disposed) return;
      const still = window.matchMedia(MQ.reduced).matches;
      const compact = window.matchMedia("(max-width: 899px)").matches;
      try {
        scene = createHeroScene(el, { still, compact });
      } catch {
        return;
      }
      const s = scene;
      el.classList.add("is-ready");

      const ro = new ResizeObserver(() => s.resize());
      ro.observe(el);
      const io = new IntersectionObserver(([e]) => s.setVisible(e.isIntersecting));
      io.observe(el);
      cleanups.push(() => {
        ro.disconnect();
        io.disconnect();
      });

      if (still) {
        s.setVisible(true);
        return;
      }

      // Draw-in: the frame is erected floor by floor
      const state = { r: 0 };
      const tw = gsap.to(state, { r: 1, duration: 3.4, ease: "power2.inOut", delay: 0.2, onUpdate: () => s.setReveal(state.r) });
      cleanups.push(() => tw.kill());

      const st = ScrollTrigger.create({
        trigger: el.closest("section"),
        start: "top top",
        end: "bottom top",
        onUpdate: (self) => s.setScroll(self.progress),
      });
      cleanups.push(() => st.kill());

      if (window.matchMedia(MQ.fine).matches) {
        const move = (e: PointerEvent) => s.setPointer(e.clientX / window.innerWidth - 0.5, e.clientY / window.innerHeight - 0.5);
        window.addEventListener("pointermove", move, { passive: true });
        cleanups.push(() => window.removeEventListener("pointermove", move));
      }
    };

    // Start once the intro has handed over, so the loader stays perfectly smooth
    introDone.then(() => window.setTimeout(start, 500));

    return () => {
      disposed = true;
      cleanups.forEach((c) => c());
      scene?.dispose();
    };
  }, []);

  return <canvas ref={canvas} className="hero__3d" aria-hidden="true" />;
}
