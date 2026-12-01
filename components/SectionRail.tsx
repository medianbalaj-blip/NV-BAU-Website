"use client";

import { useRef, useState } from "react";
import { gsap, ScrollTrigger, useGSAP, MQ } from "@/lib/gsap";
import { introDone } from "@/lib/intro";
import { scrollToId } from "@/lib/scroll";

const SECTIONS = [
  { id: "top", label: "Start" },
  { id: "haltung", label: "Haltung" },
  { id: "leistungen", label: "Leistungen" },
  { id: "aufbau", label: "Aufbau" },
  { id: "referenzen", label: "Referenzen" },
  { id: "arbeitsweise", label: "Arbeitsweise" },
  { id: "unternehmen", label: "Unternehmen" },
  { id: "kontakt", label: "Kontakt" },
];

/**
 * Vertical chapter rail (desktop): a tick per section, the active one extends,
 * and a continuous progress line runs through the whole page.
 */
export default function SectionRail() {
  const root = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useGSAP(
    () => {
      SECTIONS.forEach((s, i) => {
        const el = document.getElementById(s.id);
        if (!el) return;
        ScrollTrigger.create({
          trigger: el,
          start: "top 50%",
          end: "bottom 50%",
          refreshPriority: -1,
          onToggle: (self) => self.isActive && setActive(i),
        });
      });
      document.querySelectorAll<HTMLElement>("[data-nav]").forEach((sec) =>
        ScrollTrigger.create({
          trigger: sec,
          start: "top 50%",
          end: "bottom 50%",
          refreshPriority: -1,
          onToggle: (self) => self.isActive && setTheme((sec.dataset.nav as "dark" | "light") ?? "dark"),
        })
      );
      gsap.to(".rail__fill", { scaleY: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: 0.4, refreshPriority: -1 } });
      // live percentage readout at the foot of the rail (no React re-render: text only)
      const pctEl = root.current?.querySelector<HTMLElement>(".rail__pct");
      let lastPct = -1;
      ScrollTrigger.create({
        start: 0,
        end: "max",
        refreshPriority: -1,
        onUpdate: (self) => {
          const v = Math.round(self.progress * 100);
          if (v !== lastPct && pctEl) {
            lastPct = v;
            pctEl.textContent = String(v).padStart(3, "0");
          }
        },
      });

      const mm = gsap.matchMedia();
      mm.add(MQ.motion, () => {
        gsap.set(".rail__item", { x: 24, autoAlpha: 0 });
        introDone.then(() => gsap.to(".rail__item", { x: 0, autoAlpha: 1, stagger: 0.05, duration: 0.9, delay: 1.6, ease: "nv.expo" }));
      });
    },
    { scope: root }
  );

  return (
    <nav ref={root} className={`rail rail--${theme}`} aria-label="Kapitel">
      <span className="rail__pct mono" aria-hidden="true">000</span>
      <span className="rail__track" aria-hidden="true">
        <span className="rail__fill" />
      </span>
      <ol>
        {SECTIONS.map((s, i) => (
          <li key={s.id} className={`rail__item ${i === active ? "is-active" : ""}`}>
            <a
              href={`#${s.id}`}
              onClick={(e) => {
                e.preventDefault();
                scrollToId(s.id);
              }}
              aria-current={i === active ? "true" : undefined}
            >
              <span className="rail__label mono">{s.label}</span>
              <span className="rail__tick" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
