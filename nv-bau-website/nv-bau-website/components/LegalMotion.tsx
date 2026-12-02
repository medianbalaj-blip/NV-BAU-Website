"use client";

import { useEffect } from "react";
import { gsap, SplitText, MQ } from "@/lib/gsap";

/** Entrance choreography for the legal pages and the 404 page. */
export default function LegalMotion() {
  useEffect(() => {
    if (!window.matchMedia(MQ.motion).matches) return;
    const ctx = gsap.context(() => {
      const title = document.querySelector<HTMLElement>(".legal__title, .notfound h1");
      const split = title ? SplitText.create(title, { type: "chars,words", mask: "words" }) : null;
      const tl = gsap.timeline({ defaults: { ease: "nv.expo" } });
      tl.from(".legal-head__row > *", { yPercent: -120, autoAlpha: 0, duration: 1, stagger: 0.08 }, 0)
        .from(".legal .eyebrow, .notfound .eyebrow", { autoAlpha: 0, x: -20, duration: 0.8 }, 0.2);
      if (split) tl.from(split.chars, { yPercent: 110, rotation: 8, duration: 1.2, stagger: 0.035 }, 0.25);
      tl.from(".legal__body > *", { y: 50, autoAlpha: 0, rotationX: -18, transformPerspective: 900, transformOrigin: "50% 0%", duration: 1.1, stagger: 0.08 }, 0.6)
        .from(".notfound p, .notfound .btn", { y: 30, autoAlpha: 0, duration: 1, stagger: 0.1 }, 0.7);
      // hairline under each heading draws in
      gsap.utils.toArray<HTMLElement>(".legal__body h2").forEach((h, i) =>
        gsap.from(h, { "--line": 0, duration: 1.2, delay: 0.8 + i * 0.08, ease: "nv.inOut" })
      );
      return () => split?.revert();
    });
    return () => ctx.revert();
  }, []);
  return null;
}
