"use client";

import { useRef } from "react";
import { gsap, ScrollTrigger, useGSAP, MQ } from "@/lib/gsap";

/**
 * A circular stamp — "Jetzt anfragen · N.V. Bau · St. Margrethen" — that turns slowly,
 * speeds up with scroll velocity and leads to the form. Magnetic on desktop.
 */
export default function RotatingBadge({ target = "anfrage-form" }: { target?: string }) {
  const root = useRef<HTMLAnchorElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MQ.motion, () => {
        const ring = root.current?.querySelector(".badge__ring");
        if (!ring) return;
        const spin = gsap.to(ring, { rotation: 360, duration: 18, ease: "none", repeat: -1 });
        const st = ScrollTrigger.create({
          trigger: root.current,
          start: "top bottom",
          end: "bottom top",
          onUpdate: (self) => {
            const v = Math.min(Math.abs(self.getVelocity()) / 300, 8);
            gsap.to(spin, { timeScale: (1 + v) * self.direction, duration: 0.3, overwrite: true });
            gsap.to(spin, { timeScale: self.direction, duration: 1.2, delay: 0.3 });
          },
        });
        gsap.from(root.current, {
          scale: 0,
          rotation: -180,
          duration: 1.4,
          ease: "back.out(1.6)",
          scrollTrigger: { trigger: root.current, start: "top 90%", toggleActions: "play none none none" },
        });
        return () => st.kill();
      });
    },
    { scope: root }
  );

  const text = "JETZT ANFRAGEN · N.V. BAU · ST. MARGRETHEN · ";
  return (
    <a ref={root} href={`#${target}`} className="badge" data-magnetic="0.4" data-cursor="Anfrage" aria-label="Zum Anfrageformular">
      <svg className="badge__ring" viewBox="0 0 200 200" aria-hidden="true">
        <defs>
          <path id="badge-circle" d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0" />
        </defs>
        <text>
          <textPath href="#badge-circle" textLength="488">
            {text}
          </textPath>
        </text>
      </svg>
      <span className="badge__core" data-magnetic-inner aria-hidden="true">
        ↘
      </span>
    </a>
  );
}
