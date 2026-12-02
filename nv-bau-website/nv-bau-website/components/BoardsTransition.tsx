"use client";

import { useRef } from "react";
import { gsap, useGSAP, MQ } from "@/lib/gsap";

/**
 * SIGNATURE — «Schalung»: the bright model studio is closed by dark formwork boards that
 * rise one after another while you scroll, until the screen is fully shuttered and the
 * cinematic interlude can begin. A seam between two worlds, built from the brand's motif.
 */
const BOARDS = 9;

export default function BoardsTransition() {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MQ.motion, () => {
        const q = gsap.utils.selector(root);
        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: { trigger: root.current, start: "top bottom", end: "bottom bottom", scrub: 0.6 },
        });
        tl.fromTo(
          q(".boards__board"),
          { scaleY: 0 },
          { scaleY: 1, duration: 0.6, ease: "power2.inOut", stagger: { each: 0.05, from: "edges" } },
          0
        )
          .fromTo(q(".boards__seam"), { scaleY: 0 }, { scaleY: 1, duration: 0.6, stagger: { each: 0.05, from: "edges" } }, 0.05)
          .fromTo(q(".boards__label"), { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.25 }, 0.45)
          .to(q(".boards__label"), { autoAlpha: 0, y: -30, duration: 0.2 }, 0.85);
      });
    },
    { scope: root }
  );

  return (
    <div ref={root} className="boards" aria-hidden="true">
      <div className="boards__sticky">
        {Array.from({ length: BOARDS }).map((_, i) => (
          <span key={i} className="boards__board" style={{ left: `${(i * 100) / BOARDS}%`, width: `${100 / BOARDS + 0.2}%` }}>
            <span className="boards__seam" />
          </span>
        ))}
        <span className="boards__label mono">Schalung schliesst — Massstab wechselt</span>
      </div>
    </div>
  );
}
