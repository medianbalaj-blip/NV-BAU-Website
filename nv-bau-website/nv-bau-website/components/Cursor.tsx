"use client";

import { useEffect, useRef } from "react";
import { gsap, MQ } from "@/lib/gsap";

/**
 * Precise drafting cursor — desktop with a fine pointer only, never with reduced motion.
 *  · a crosshair dot + lagging ring
 *  · data-cursor="Ansehen" turns the ring into a green label disc, data-cursor="hide" hides it
 *  · inside [data-cad] areas (hero, 3D model) it becomes a CAD crosshair: full-screen hairlines
 *    and a live coordinate readout, like working on a drafting table
 * The native cursor remains for usability; this is an enhancement layer.
 */
export default function Cursor() {
  const root = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const cad = useRef<HTMLDivElement>(null);
  const coords = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = root.current;
    const cadEl = cad.current;
    if (!el || !cadEl) return;
    if (!window.matchMedia(`${MQ.fine} and ${MQ.motion}`).matches) return;

    document.documentElement.classList.add("has-cursor");
    const xTo = gsap.quickTo(el, "x", { duration: 0.45, ease: "power3" });
    const yTo = gsap.quickTo(el, "y", { duration: 0.45, ease: "power3" });
    const hx = cadEl.querySelector<HTMLElement>(".cad__h")!;
    const vy = cadEl.querySelector<HTMLElement>(".cad__v")!;
    const setH = gsap.quickSetter(hx, "y", "px");
    const setV = gsap.quickSetter(vy, "x", "px");
    const setC = gsap.quickSetter(coords.current, "css");
    let visible = false;
    let lx = 0, ly = 0, pending = false;

    const paint = () => {
      pending = false;
      setH(ly);
      setV(lx);
      setC({ x: lx + 18, y: ly + 18 });
      if (coords.current) coords.current.textContent = `X ${String(Math.round(lx)).padStart(4, "0")}  Y ${String(Math.round(ly + window.scrollY)).padStart(5, "0")}`;
    };

    const move = (e: PointerEvent) => {
      if (!visible) {
        gsap.set(el, { x: e.clientX, y: e.clientY });
        el.classList.add("is-visible");
        visible = true;
      }
      xTo(e.clientX);
      yTo(e.clientY);
      lx = e.clientX;
      ly = e.clientY;
      if (!pending) {
        pending = true;
        requestAnimationFrame(paint);
      }
    };
    const over = (e: PointerEvent) => {
      const target = e.target as HTMLElement;
      cadEl.classList.toggle("is-on", !!target.closest("[data-cad]") && !target.closest("a, button, [data-cursor]"));
      const t = target.closest<HTMLElement>("[data-cursor], a, button, input, textarea, select, label");
      el.classList.remove("is-link", "is-label", "is-hidden");
      if (!t) return;
      const c = t.dataset.cursor;
      if (c === "hide" || t.matches("input, textarea, select")) el.classList.add("is-hidden");
      else if (c) {
        el.classList.add("is-label");
        if (label.current) label.current.textContent = c;
      } else el.classList.add("is-link");
    };
    const leave = () => {
      el.classList.remove("is-visible");
      cadEl.classList.remove("is-on");
      visible = false;
    };
    const down = () => el.classList.add("is-down");
    const up = () => el.classList.remove("is-down");

    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerover", over, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    return () => {
      document.documentElement.classList.remove("has-cursor");
      window.removeEventListener("pointermove", move);
      document.removeEventListener("pointerover", over);
      document.documentElement.removeEventListener("pointerleave", leave);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
    };
  }, []);

  return (
    <>
      <div ref={cad} className="cad" aria-hidden="true">
        <span className="cad__h" />
        <span className="cad__v" />
        <span ref={coords} className="cad__coords mono" />
      </div>
      <div ref={root} className="cursor" aria-hidden="true">
        <span className="cursor__ring" />
        <span className="cursor__dot" />
        <span ref={label} className="cursor__label mono" />
      </div>
    </>
  );
}
