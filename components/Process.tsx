"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { gsap, ScrollTrigger, useGSAP, MQ } from "@/lib/gsap";
import { setupParallax, setupReveals } from "@/lib/reveal";
import { process } from "@/content/site";
import Floaters from "@/components/Floaters";

export default function Process() {
  const root = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);

  useGSAP(
    () => {
      setupReveals(root.current);
      setupParallax(root.current);
      const steps = gsap.utils.toArray<HTMLElement>(".step", root.current);
      const reduced = window.matchMedia(MQ.reduced).matches;

      steps.forEach((step, i) =>
        ScrollTrigger.create({
          trigger: step,
          start: "top 60%",
          end: "bottom 60%",
          onToggle: (self) => {
            if (!self.isActive) return;
            setActive(i);
            // Split-flap counter: the number flips over its horizontal axis like a station board
            const yTarget = (-100 / process.length) * i;
            if (reduced) gsap.set(".process__digits", { yPercent: yTarget });
            else
            {
              gsap.killTweensOf(".process__digits-mask");
              gsap
                .timeline()
                .to(".process__digits-mask", { rotationX: -90, transformPerspective: 700, transformOrigin: "50% 50%", duration: 0.26, ease: "power2.in" })
                .set(".process__digits", { yPercent: yTarget })
                .set(".process__digits-mask", { rotationX: 90 })
                .to(".process__digits-mask", { rotationX: 0, duration: 0.6, ease: "back.out(1.7)" });
            }
          },
        })
      );

      const mm = gsap.matchMedia();
      mm.add(MQ.motion, () => {
        // Each step arrives like a sheet laid onto the drawing table: tilted back, then flat
        steps.forEach((step, i) => {
          gsap.fromTo(
            step,
            { rotationX: 16, rotationZ: i % 2 ? 0.8 : -0.8, transformPerspective: 1200, transformOrigin: "50% 0%" },
            { rotationX: 0, rotationZ: 0, ease: "power2.out", scrollTrigger: { trigger: step, start: "top 98%", end: "top 55%", scrub: 0.5 } }
          );
        });
        gsap.fromTo(
          ".process__line-fill",
          { scaleY: 0 },
          { scaleY: 1, ease: "none", scrollTrigger: { trigger: ".process__steps", start: "top 60%", end: "bottom 60%", scrub: true } }
        );
      });
    },
    { scope: root }
  );

  return (
    <section ref={root} id="arbeitsweise" className="process section section--light" data-panel data-nav="light" data-no="06" data-label="Arbeitsweise" aria-labelledby="process-title">
      <Floaters set="b" tone="light" />
      <div className="shell">
        <header className="section-head">
          <span className="eyebrow mono" data-reveal="scramble">
            (06) — Arbeitsweise
          </span>
          <span className="section-head__rule" data-reveal="rule" />
          <span className="eyebrow mono section-head__meta" data-reveal="scramble" data-delay="0.3">
            Sechs Gedanken zum Bauen
          </span>
        </header>

        <div className="process__layout">
          <aside className="process__aside">
            <div className="process__sticky">
              <h2 id="process-title" className="display process__title" data-reveal="chars">
                Wie gutes <span className="serif-i">Bauen</span> entsteht.
              </h2>
              <div className="process__counter" aria-hidden="true">
                <span className="process__digits-mask">
                  <span className="process__digits">
                    {process.map((p) => (
                      <span key={p.no}>{p.no}</span>
                    ))}
                  </span>
                </span>
                <span className="process__of mono">/ 06</span>
              </div>
              <p className="process__current mono" aria-live="polite">
                {process[active].title}
              </p>
            </div>
          </aside>

          <div className="process__steps">
            <span className="process__line" aria-hidden="true">
              <span className="process__line-fill" />
            </span>
            {process.map((p, i) => (
              <article key={p.no} className={`step step--${i % 2 ? "b" : "a"} ${active === i ? "is-active" : ""}`}>
                <span className="step__node" aria-hidden="true" />
                <div className="step__text">
                  <span className="step__no mono" data-reveal="scramble">{p.no}</span>
                  <h3 className="step__title" data-reveal={i % 2 ? "chars" : "chars-x"}>
                    {p.title}
                  </h3>
                  <p className="step__body" data-reveal="words" data-delay="0.15">
                    {p.text}
                  </p>
                </div>
                <div className="step__media" data-reveal={i % 2 ? "clip-l" : "clip-r"} data-tilt="4">
                  <div className="step__media-inner" data-parallax="6" data-zoom="1.12">
                    <Image src={p.image} alt={p.alt} fill sizes="(min-width: 900px) 30vw, 90vw" className="grade" />
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
