"use client";

import Image from "next/image";
import { useRef } from "react";
import { gsap, useGSAP, MQ } from "@/lib/gsap";
import { setupReveals } from "@/lib/reveal";
import { beforeAfter } from "@/content/site";

/**
 * Vorher / Nachher — a comparison of the same property (photos: N.V. Bau).
 * While the section scrolls through, the divider sweeps from «Vorher» to «Nachher» by itself;
 * as soon as the visitor drags (or uses the keyboard), they take over the handle.
 */
export default function BeforeAfter() {
  const root = useRef<HTMLElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const touched = useRef(false);

  const setPos = (v: number) => frame.current?.style.setProperty("--pos", `${v}%`);

  useGSAP(
    () => {
      setupReveals(root.current);
      const mm = gsap.matchMedia();
      mm.add(MQ.motion, () => {
        const st = { v: 88 };
        gsap.to(st, {
          v: 12,
          ease: "none",
          scrollTrigger: { trigger: frame.current, start: "top 75%", end: "bottom 35%", scrub: 0.8 },
          onUpdate: () => {
            if (!touched.current) setPos(st.v);
          },
        });
        // the frame opens like a window, the labels slide in from their sides
        gsap.fromTo(frame.current, { clipPath: "inset(10% 10% 10% 10% round 2px)" }, {
          clipPath: "inset(0% 0% 0% 0% round 2px)",
          ease: "none",
          scrollTrigger: { trigger: frame.current, start: "top 95%", end: "top 45%", scrub: true },
        });
        gsap.from(".ba__tag--before", { xPercent: -120, autoAlpha: 0, duration: 1.1, ease: "nv.out", scrollTrigger: { trigger: frame.current, start: "top 70%" } });
        gsap.from(".ba__tag--after", { xPercent: 120, autoAlpha: 0, duration: 1.1, ease: "nv.out", scrollTrigger: { trigger: frame.current, start: "top 70%" } });
        // the handle breathes gently until someone grabs it
        gsap.to(".ba__knob", { scale: 1.12, duration: 1.1, yoyo: true, repeat: -1, ease: "sine.inOut" });
      });
      mm.add(MQ.reduced, () => setPos(50));
    },
    { scope: root }
  );

  return (
    <section ref={root} id="vorher-nachher" className="ba section section--light" data-panel data-nav="light" aria-labelledby="ba-title">
      <div className="shell ba__grid">
        <div className="ba__copy">
          <span className="eyebrow mono" data-reveal="scramble">
            (04b) — Vorher / Nachher
          </span>
          <h2 id="ba-title" className="display ba__title" data-reveal="chars-x">
            Aus dem Hang <span className="serif-i">wird</span> Garten.
          </h2>
          <p className="ba__lead" data-reveal="words" data-delay="0.2">
            Dieselbe Liegenschaft, vorher und nachher: verwilderter Hang und alte Steintreppe – danach Gabionenmauer, neue
            Treppe und eine Terrasse mit Geländer. Ziehen Sie den Regler, um zu vergleichen.
          </p>
          <ul className="ba__list mono" data-reveal="stagger" data-delay="0.3">
            <li>Aushub &amp; Baggerarbeiten</li>
            <li>Gabionenmauer</li>
            <li>Betontreppe</li>
            <li>Terrasse &amp; Belag</li>
          </ul>
        </div>

        <div ref={frame} className="ba__frame" style={{ "--pos": "88%" } as React.CSSProperties}>
          <Image src={beforeAfter.after.image} alt={beforeAfter.after.alt} fill sizes="(min-width: 900px) 46vw, 92vw" className="ba__img" />
          <div className="ba__before">
            <Image src={beforeAfter.before.image} alt={beforeAfter.before.alt} fill sizes="(min-width: 900px) 46vw, 92vw" className="ba__img" />
          </div>
          <span className="ba__tag ba__tag--before mono">Vorher</span>
          <span className="ba__tag ba__tag--after mono">Nachher</span>
          <span className="ba__line" aria-hidden="true">
            <span className="ba__knob">
              <span>‹</span>
              <span>›</span>
            </span>
          </span>
          <input
            className="ba__range"
            type="range"
            min={0}
            max={100}
            defaultValue={88}
            aria-label="Vergleich Vorher / Nachher verschieben"
            onInput={(e) => {
              touched.current = true;
              setPos(Number((e.target as HTMLInputElement).value));
            }}
          />
        </div>
      </div>
    </section>
  );
}
