"use client";

import Image from "next/image";
import { Fragment, useRef } from "react";
import { gsap, useGSAP, MQ } from "@/lib/gsap";
import { setupParallax, setupReveals } from "@/lib/reveal";
import Floaters from "@/components/Floaters";

type Token = string | { img: string; alt: string };

const statement: Token[] = [
  "Wir", "sind", "N.V.", "Bau", "–", "Tief-", "und", "Gartenbau", "aus", "St.", "Margrethen.",
  { img: "/images/real/gabionen-treppe.jpg", alt: "" },
  "Wir", "glauben,", "dass", "gutes", "Bauen", "leise", "beginnt:", "mit", "einem", "genauen", "Plan,",
  { img: "/images/real/pflaesterung-hof.jpg", alt: "" },
  "solidem", "Handwerk", "und", "Respekt", "vor", "dem,", "was", "bleibt.",
];

const principles = [
  { no: "I", title: "Präzision", text: "Achsen, Masse und Höhen stimmen – vom ersten Schnurgerüst bis zur letzten Fuge." },
  { no: "II", title: "Verlässlichkeit", text: "Klare Absprachen, nachvollziehbare Abläufe und eine Baustelle, die man gerne betritt." },
  { no: "III", title: "Handwerk", text: "Beton, Stein und Stahl verlangen Erfahrung im Detail. Genau dort liegt unser Fokus." },
];

export default function Intro() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      setupReveals(root.current);
      setupParallax(root.current);
      const mm = gsap.matchMedia();
      mm.add(MQ.motion, () => {
        const q = gsap.utils.selector(root);
        // Dimension line: drawn like a draughtsman's annotation as the composition arrives
        const dim = q(".dimline__draw")[0] as unknown as SVGPathElement | undefined;
        if (dim) {
          const len = dim.getTotalLength();
          gsap.fromTo(
            dim,
            { strokeDasharray: len, strokeDashoffset: len },
            { strokeDashoffset: 0, ease: "none", scrollTrigger: { trigger: q(".dimline")[0], start: "top 90%", end: "top 45%", scrub: 0.6 } }
          );
          gsap.from(q(".dimline__label"), {
            yPercent: 120,
            autoAlpha: 0,
            duration: 1,
            scrollTrigger: { trigger: q(".dimline")[0], start: "top 70%", toggleActions: "play none none none" },
          });
        }
        gsap.from(q(".principle__no"), {
          rotate: -90,
          scale: 0.4,
          autoAlpha: 0,
          duration: 1.1,
          stagger: 0.12,
          ease: "back.out(1.8)",
          scrollTrigger: { trigger: q(".principles")[0], start: "top 85%", toggleActions: "play none none none" },
        });
        gsap.from(q(".principle"), {
          "--rule": 0,
          duration: 1.4,
          stagger: 0.12,
          ease: "nv.inOut",
          scrollTrigger: { trigger: q(".principles")[0], start: "top 85%", toggleActions: "play none none none" },
        });
        // Desktop: the statement is held in place (pinned) while it is "written" word by word,
        // then released — a cinematic reading moment. Mobile: the same, without the pin.
        const desk = window.matchMedia(MQ.desktop).matches;
        const tl = gsap.timeline({
          scrollTrigger: desk
            ? { trigger: q(".statement")[0], start: "top 22%", end: "+=90%", scrub: 0.6, pin: true, pinSpacing: true, anticipatePin: 1 }
            : { trigger: q(".statement")[0], start: "top 80%", end: "bottom 45%", scrub: 0.6 },
        });
        tl.fromTo(q(".statement__word"), { opacity: 0.12, y: "0.22em", rotate: 2 }, { opacity: 1, y: 0, rotate: 0, stagger: 0.1, ease: "none" }, 0).fromTo(
          q(".statement__img"),
          { width: "0em" },
          { width: "2.4em", stagger: 1.2, duration: 1.2, ease: "nv.soft" },
          0.4
        );
      });
    },
    { scope: root }
  );

  return (
    <section ref={root} id="haltung" className="intro section section--light" data-panel data-nav="light" data-no="01" data-label="Haltung" aria-labelledby="intro-title">
      <Floaters set="a" tone="light" />
      <div className="shell">
        <header className="section-head">
          <span className="eyebrow mono" data-reveal="scramble">
            (01) — Haltung
          </span>
          <span className="section-head__rule" data-reveal="rule" />
          <span className="eyebrow mono section-head__meta" data-reveal="scramble" data-delay="0.3">
            N.V. Bau · St. Margrethen
          </span>
        </header>

        <h2 id="intro-title" className="statement">
          {statement.map((t, i) =>
            typeof t === "string" ? (
              <Fragment key={i}>
                <span className="statement__word">{t}</span>{" "}
              </Fragment>
            ) : (
              <Fragment key={i}>
                <span className="statement__img" aria-hidden="true">
                  <Image src={t.img} alt={t.alt} fill sizes="120px" className="grade" />
                </span>{" "}
              </Fragment>
            )
          )}
        </h2>

        <div className="intro__composition">
          <div className="dimline" aria-hidden="true">
            <svg className="dimline__svg" viewBox="0 0 1000 24" preserveAspectRatio="none">
              <path className="dimline__draw" d="M1 2 V22 M1 12 H999 M999 2 V22 M0 18 L8 6 M992 18 L1000 6" />
            </svg>
            <span className="dimline__label mono">Massstab 1 : 1 — Handwerk im Detail</span>
          </div>
          <figure className="intro__fig intro__fig--a" data-velocity="y">
            <div className="intro__frame" data-reveal="clip-l" data-tilt="4">
              <div className="intro__parallax" data-parallax="8" data-zoom="1.15">
                <Image src="/images/real/terrasse-gabionen.jpg" alt="Neue Terrasse mit Gabionenmauer und Treppe" fill sizes="(min-width: 900px) 40vw, 90vw" className="grade" />
              </div>
            </div>
            <figcaption className="mono caption" data-reveal="scramble">Fig. 01 — Material & Licht</figcaption>
          </figure>

          <div className="intro__copy">
            <p className="lead" data-reveal="lines">
              Bauen heisst <span className="hl" data-reveal="hl">Verantwortung</span> übernehmen – für Menschen, die in einem Gebäude leben und arbeiten, und für
              eine Landschaft, die es über Generationen prägt.
            </p>
            <ol className="principles" data-reveal="stagger-x">
              {principles.map((p) => (
                <li key={p.no} className="principle">
                  <span className="principle__no serif-i">{p.no}</span>
                  <h3 className="principle__title">{p.title}</h3>
                  <p className="principle__text">{p.text}</p>
                </li>
              ))}
            </ol>
          </div>

          <figure className="intro__fig intro__fig--b" data-velocity="y">
            <div className="intro__frame" data-reveal="clip-d" data-delay="0.15" data-tilt="4">
              <div className="intro__parallax" data-parallax="12">
                <Image src="/images/real/rasenpflege.jpg" alt="Frisch gemähter Rasen mit Streifenmuster" fill sizes="(min-width: 900px) 26vw, 60vw" className="grade" />
              </div>
            </div>
            <figcaption className="mono caption" data-reveal="scramble">Fig. 02 — Rhythmus</figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}
