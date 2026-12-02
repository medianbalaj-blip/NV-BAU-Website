"use client";

import Image from "next/image";
import { useRef } from "react";
import { gsap, useGSAP, MQ } from "@/lib/gsap";
import { setupReveals } from "@/lib/reveal";
import { projectSlots } from "@/content/site";

/**
 * Referenzen — structurally ready for real projects.
 * The current images are mood photographs (clearly labelled), NOT NV Bau projects.
 * Replace entries in content/site.ts → projectSlots with real data when available.
 */
export default function Projects() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      setupReveals(root.current);
      const mm = gsap.matchMedia();

      // Desktop: vertical scroll drives a horizontal filmstrip (pinned, scrubbed)
      mm.add(`${MQ.motion} and ${MQ.desktop}`, () => {
        const track = root.current!.querySelector<HTMLElement>(".work__track")!;
        const distance = () => track.scrollWidth - window.innerWidth;
        const tween = gsap.to(track, {
          x: () => -distance(),
          ease: "none",
          scrollTrigger: {
            trigger: ".work__pin",
            start: "top top",
            end: () => `+=${distance()}`,
            pin: true,
            scrub: 0.6,
            invalidateOnRefresh: true,
          },
        });

        // Background plane: a giant outlined word drifts against the filmstrip → two depth planes
        gsap.fromTo(
          ".work__ghost",
          { xPercent: 8 },
          {
            xPercent: -38,
            ease: "none",
            scrollTrigger: { trigger: ".work__pin", start: "top top", end: () => `+=${distance()}`, scrub: true, invalidateOnRefresh: true },
          }
        );

        // SIGNATURE — curved filmstrip: every frame turns on its vertical axis as it travels,
        // facing the viewer only at the centre — the gallery reads like a panoramic drum.
        gsap.utils.toArray<HTMLElement>(".slot").forEach((slot) => {
          gsap.set(slot, { rotationY: -24, z: -140, transformPerspective: 1600, transformOrigin: "50% 50%" });
          gsap.to(slot, {
            keyframes: [
              { rotationY: 0, z: 0, ease: "sine.out" },
              { rotationY: 24, z: -140, ease: "sine.in" },
            ],
            ease: "none",
            scrollTrigger: { trigger: slot, containerAnimation: tween, start: "left right", end: "right left", scrub: true },
          });
        });

        // Images glide inside their frames as they cross the screen
        gsap.utils.toArray<HTMLElement>(".slot__img-inner").forEach((img) => {
          gsap.fromTo(
            img,
            { xPercent: -8 },
            {
              xPercent: 8,
              ease: "none",
              scrollTrigger: { trigger: img.closest(".slot"), containerAnimation: tween, start: "left right", end: "right left", scrub: true },
            }
          );
        });

        gsap.utils.toArray<HTMLElement>(".slot__frame").forEach((f) => {
          gsap.fromTo(f, { clipPath: "inset(0% 0% 0% 100%)" }, {
            clipPath: "inset(0% 0% 0% 0%)",
            ease: "nv.inOut",
            duration: 1.4,
            scrollTrigger: { trigger: f, containerAnimation: tween, start: "left 92%", toggleActions: "play none none reverse" },
          });
        });

        gsap.utils.toArray<HTMLElement>(".slot__meta").forEach((m) => {
          gsap.fromTo(m.children, { y: 30, autoAlpha: 0 }, {
            y: 0,
            autoAlpha: 1,
            stagger: 0.08,
            duration: 1,
            ease: "nv.expo",
            scrollTrigger: { trigger: m, containerAnimation: tween, start: "left 88%", toggleActions: "play none none reverse" },
          });
        });
        // The intro text drifts left slower than the track → parallax depth inside the filmstrip
        gsap.to(".work__intro", { xPercent: 30, autoAlpha: 0.25, ease: "none", scrollTrigger: { trigger: ".work__intro", containerAnimation: tween, start: "left left", end: "right left", scrub: true } });

        gsap.to(".work__bar span", {
          scaleX: 1,
          ease: "none",
          scrollTrigger: { trigger: ".work__pin", start: "top top", end: () => `+=${distance()}`, scrub: true, invalidateOnRefresh: true },
        });
      });

      // Mobile / tablet: a vertical sequence with wipe reveals
      mm.add(`${MQ.motion} and (max-width: 899px)`, () => {
        gsap.utils.toArray<HTMLElement>(".slot__frame").forEach((f) => {
          gsap.fromTo(f, { clipPath: "inset(100% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 1.4, ease: "nv.inOut", scrollTrigger: { trigger: f, start: "top 85%", toggleActions: "play none none none" } });
          gsap.fromTo(f.querySelector("img"), { scale: 1.3 }, { scale: 1, duration: 2, scrollTrigger: { trigger: f, start: "top 85%", toggleActions: "play none none none" } });
        });
        // Mobile: each card swings in on its vertical axis like a door, alternating sides
        gsap.utils.toArray<HTMLElement>(".slot").forEach((slot, i) => {
          gsap.fromTo(
            slot,
            { rotationY: i % 2 ? -28 : 28, transformPerspective: 900, transformOrigin: i % 2 ? "100% 50%" : "0% 50%" },
            { rotationY: 0, ease: "power2.out", scrollTrigger: { trigger: slot, start: "top 100%", end: "top 45%", scrub: 0.5 } }
          );
        });
      });
    },
    { scope: root }
  );

  return (
    <section ref={root} id="referenzen" className="work section--ink" data-nav="dark" data-no="04" data-label="Referenzen" aria-labelledby="work-title">
      <div className="work__pin">
        <span className="work__ghost" aria-hidden="true">
          Referenzen
        </span>
        <div className="work__track">
          <header className="work__intro">
            <span className="eyebrow mono" data-reveal="scramble">
              (04) — Referenzen
            </span>
            <h2 id="work-title" className="display work__title" data-reveal="chars">
              Arbeit, <span className="serif-i">die</span> bleibt.
            </h2>
            <p className="work__lead" data-reveal="words" data-delay="0.25">
              Hier entsteht unser Referenzarchiv. Ausgewählte Bauprojekte von NV Bau werden in Kürze mit Bildern, Ort und
              Leistungsumfang vorgestellt.
            </p>
            <p className="work__note mono" data-reveal="blur" data-delay="0.5">
              <span className="dot" aria-hidden="true" /> Abgebildet: Stimmungsbilder, keine NV-Bau-Projekte
            </p>
          </header>

          {projectSlots.map((p, i) => (
            <article key={p.slot} className={`slot slot--${(i % 3) + 1}`} data-cursor="In Vorbereitung" data-velocity="x">
              <div className="slot__frame" data-tilt="5">
                <div className="slot__img-inner">
                  <Image src={p.image} alt={p.alt} fill sizes="(min-width: 900px) 46vw, 92vw" className="grade" />
                </div>
                <span className="slot__badge mono">Platzhalter</span>
                <span className="slot__sheen" aria-hidden="true" />
                <span className="slot__blueprint" aria-hidden="true">
                  <span className="slot__dim slot__dim--h mono">Achse {String.fromCharCode(65 + i)}–{String.fromCharCode(66 + i)}</span>
                  <span className="slot__dim slot__dim--v mono">Niveau ±0.00</span>
                </span>
                <span className="slot__view mono" aria-hidden="true">
                  <span>Projekt in Vorbereitung</span>
                </span>
              </div>
              <div className="slot__meta">
                <span className="slot__no mono" data-scramble>P—{p.slot}</span>
                <h3 className="slot__title">
                  Projekt <span className="serif-i">folgt</span>
                </h3>
                <dl className="slot__data mono">
                  <div>
                    <dt>Bereich</dt>
                    <dd>{p.category}</dd>
                  </div>
                  <div>
                    <dt>Ort</dt>
                    <dd>—</dd>
                  </div>
                  <div>
                    <dt>Jahr</dt>
                    <dd>—</dd>
                  </div>
                </dl>
              </div>
            </article>
          ))}

          <div className="work__end">
            <p className="display work__end-title" data-reveal="chars">
              Ihr Projekt <span className="serif-i">hier?</span>
            </p>
            <a href="#kontakt" className="btn btn--light" data-magnetic="0.35">
              <span data-magnetic-inner>Vorhaben besprechen</span>
              <span className="btn__arrow" aria-hidden="true">
                →
              </span>
            </a>
          </div>
        </div>
        <div className="work__bar" aria-hidden="true">
          <span />
        </div>
      </div>
    </section>
  );
}
