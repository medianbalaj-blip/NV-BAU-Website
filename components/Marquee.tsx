"use client";

import { useRef } from "react";
import { gsap, ScrollTrigger, useGSAP, MQ } from "@/lib/gsap";

const WORDS = ["Abbruch & Aushub", "Werkleitungen", "Baggerarbeiten", "Gartengestaltung", "Gartenpflege", "Hecken- & Baumschnitt", "Pflästerungen", "Belagsarbeiten"];

/**
 * Two counter-running bands of disciplines. They drift on their own and react to
 * scroll speed & direction — a kinetic seam between «Haltung» and «Leistungen».
 */
export default function Marquee() {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MQ.motion, () => {
        const rows = gsap.utils.toArray<HTMLElement>(".marquee__row", root.current);
        const wrap = gsap.utils.wrap(-50, 0);
        const setters = rows.map((r) => gsap.quickSetter(r, "xPercent"));
        const pos: number[] = rows.map((_, i) => (i % 2 ? -25 : 0));
        let boost = 0; // extra speed from scrolling
        let dir = 1; // follows scroll direction
        let visible = false;
        const st = ScrollTrigger.create({
          trigger: root.current,
          start: "top bottom",
          end: "bottom top",
          onToggle: (self) => (visible = self.isActive),
          onUpdate: (self) => {
            dir = self.direction;
            boost = Math.min(Math.abs(self.getVelocity()) / 90, 26);
          },
        });
        const tick = (_t: number, dt: number) => {
          if (!visible) return;
          boost *= 0.93;
          const step = (dt / 1000) * (1.1 + boost) * dir;
          pos.forEach((p, i) => {
            pos[i] = wrap(p + (i % 2 ? step : -step));
            setters[i](pos[i]);
          });
        };
        gsap.ticker.add(tick);
        gsap.from(".marquee__band", {
          clipPath: "inset(0% 50% 0% 50%)",
          duration: 1.6,
          ease: "nv.inOut",
          stagger: 0.15,
          scrollTrigger: { trigger: root.current, start: "top 90%", toggleActions: "play none none none" },
        });
        return () => {
          st.kill();
          gsap.ticker.remove(tick);
        };
      });
    },
    { scope: root }
  );

  const row = (
    <>
      {[...WORDS, ...WORDS].map((w, i) => (
        <span key={i} className="marquee__item">
          <span className={i % 2 ? "serif-i" : undefined}>{w}</span>
          <span className="marquee__sep" aria-hidden="true">
            ✕
          </span>
        </span>
      ))}
    </>
  );

  return (
    <div ref={root} className="marquee" aria-hidden="true">
      <div className="marquee__band marquee__band--a" data-velocity="x">
        <div className="marquee__row">{row}</div>
      </div>
      <div className="marquee__band marquee__band--b" data-velocity="x">
        <div className="marquee__row">{row}</div>
      </div>
    </div>
  );
}
