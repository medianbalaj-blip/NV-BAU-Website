"use client";

import Image from "next/image";
import { useRef } from "react";
import { gsap, useGSAP, MQ } from "@/lib/gsap";
import { setupReveals } from "@/lib/reveal";
import { beforeAfter } from "@/content/site";

/**
 * Vorher / Nachher — the same property at the start and at handover (photos: N.V. Bau).
 * The two photos were taken from different standpoints, so they are shown side by side
 * as a pair; an overlay slider would misalign them and look broken.
 */
export default function BeforeAfter() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      setupReveals(root.current);
      const mm = gsap.matchMedia();
      mm.add(MQ.motion, () => {
        // "Vorher" settles first, "Nachher" follows — reads as time passing (transform/opacity only)
        gsap.from(".ba__shot", {
          y: 60,
          autoAlpha: 0,
          duration: 1.2,
          stagger: 0.25,
          ease: "nv.out",
          scrollTrigger: { trigger: ".ba__pair", start: "top 80%" },
        });
        gsap.from(".ba__arrow", {
          scale: 0,
          rotate: -90,
          duration: 0.9,
          delay: 0.5,
          ease: "back.out(2)",
          scrollTrigger: { trigger: ".ba__pair", start: "top 80%" },
        });
      });
    },
    { scope: root }
  );

  const shots = [
    { key: "before", tag: "Vorher", ...beforeAfter.before },
    { key: "after", tag: "Nachher", ...beforeAfter.after },
  ] as const;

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
            Dieselbe Liegenschaft beim Baustart und bei der Übergabe: Aus Böschung und alter Steintreppe wurden eine
            Gabionenmauer, eine neue Betontreppe und eine Terrasse mit Geländer.
          </p>
          <ul className="ba__list mono" data-reveal="stagger" data-delay="0.3">
            <li>Aushub &amp; Baggerarbeiten</li>
            <li>Gabionenmauer</li>
            <li>Betontreppe</li>
            <li>Terrasse &amp; Belag</li>
          </ul>
        </div>

        <div className="ba__pair">
          {shots.map((s, i) => (
            <figure key={s.key} className={`ba__shot ba__shot--${s.key}`}>
              <div className="ba__media">
                <Image src={s.image} alt={s.alt} fill sizes="(min-width: 900px) 28vw, 92vw" className="ba__img" />
                <span className={`ba__tag ba__tag--${s.key} mono`}>{s.tag}</span>
              </div>
              <figcaption className="ba__caption">{s.caption}</figcaption>
              {i === 0 && (
                <span className="ba__arrow" aria-hidden="true">
                  →
                </span>
              )}
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
