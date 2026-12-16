"use client";

import Image from "next/image";
import { useRef } from "react";
import { gsap, ScrollTrigger, useGSAP, MQ } from "@/lib/gsap";

/**
 * A cinematic pause: a small window into a concrete void opens to full bleed
 * while the statement splits apart — scroll-scrubbed, no pinning of the page itself
 * (CSS sticky), so native scrolling stays intact.
 */
export default function Interlude() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MQ.motion, () => {
        const q = gsap.utils.selector(root);
        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: { trigger: root.current, start: "top top", end: "bottom bottom", scrub: 0.8 },
        });
        // SIGNATURE — "Massstab": the statement travels through depth. Each line arrives from far
        // behind the opening, settles to be read, then flies past the viewer as the void opens up.
        const lines = [q(".interlude__l1")[0], q(".interlude__l2")[0], q(".interlude__l3")[0]];
        tl.fromTo(q(".interlude__window"), { clipPath: "inset(32% 36% 32% 36%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 0.9 }, 0)
          .fromTo(q(".interlude__img"), { scale: 1.5 }, { scale: 1.02, duration: 1.2 }, 0)
          .fromTo(q(".interlude__frame"), { scale: 0.62, rotate: -4 }, { scale: 1.06, rotate: 0, autoAlpha: 0, duration: 0.9 }, 0)
          .fromTo(q(".interlude__shade"), { opacity: 1 }, { opacity: 0.55, duration: 0.6 }, 0.1);
        lines.forEach((l, i) => {
          tl.fromTo(l, { z: -1400, opacity: 0, rotationX: 24 }, { z: 0, opacity: 1, rotationX: 0, duration: 0.34, ease: "power3.out" }, i * 0.07)
            .to(l, { xPercent: [-14, 12, -8][i], duration: 0.5 }, 0.3)
            .to(l, { z: 900, rotationX: -18, opacity: 0, duration: 0.26, ease: "power2.in" }, 0.8 + (2 - i) * 0.05);
        });
        // Scale ruler: slides past while the drawing scale zooms from site plan to detail
        tl.fromTo(q(".ruler__track"), { xPercent: 0 }, { xPercent: -50, duration: 1.1 }, 0)
          .fromTo(q(".ruler"), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.1 }, 0.05)
          .to(q(".ruler"), { autoAlpha: 0, duration: 0.1 }, 0.95);
        const scales = ["M 1:500", "M 1:200", "M 1:50", "M 1:20", "M 1:1"];
        let lastScale = 0;
        const label = q(".ruler__label")[0];
        ScrollTrigger.create({
          trigger: root.current,
          start: "top top",
          end: "bottom bottom",
          onUpdate: (self) => {
            const k = Math.min(scales.length - 1, Math.floor(self.progress * 1.3 * scales.length));
            if (k !== lastScale && label) {
              lastScale = k;
              gsap.to(label, { duration: 0.5, scrambleText: { text: scales[k], chars: "0123456789:", speed: 1 }, overwrite: true });
            }
          },
        });
        tl.fromTo(q(".interlude__caption"), { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.15 }, 0.5)
          .to(q(".interlude__caption"), { autoAlpha: 0, y: -20, duration: 0.12 }, 0.86)
          .to(q(".interlude__window"), { clipPath: "inset(0% 0% 18% 0%)", duration: 0.16 }, 1.04);
      });
    },
    { scope: root }
  );

  return (
    <section ref={root} className="interlude" data-nav="dark" aria-label="Zwischenspiel">
      <div className="interlude__sticky">
        <div className="interlude__window">
          <Image
            src="/images/real/terrasse-platten.jpg"
            alt="Frisch verlegte, nasse Terrassenplatten mit exakten Fugen, in denen sich Bäume und Himmel spiegeln"
            fill
            sizes="100vw"
            className="interlude__img grade"
          />
          <div className="interlude__shade" />
        </div>
        <span className="interlude__frame" aria-hidden="true" />
        <p className="interlude__type" aria-label="Präzision ist keine Frage des Massstabs.">
          <span className="interlude__l1" aria-hidden="true">Präzision ist</span>
          <span className="interlude__l2 serif-i" aria-hidden="true">keine Frage</span>
          <span className="interlude__l3" aria-hidden="true">des Massstabs.</span>
        </p>
        <div className="ruler" aria-hidden="true">
          <div className="ruler__track" />
          <span className="ruler__label mono">M 1:500</span>
          <span className="ruler__needle" />
        </div>
        <span className="interlude__caption mono">Ob Fundament oder Fuge — derselbe Anspruch.</span>
      </div>
    </section>
  );
}
