"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { gsap, ScrollTrigger, SplitText, useGSAP, MQ } from "@/lib/gsap";
import { setupReveals } from "@/lib/reveal";
import { services } from "@/content/site";
import SectionGrid from "@/components/SectionGrid";

const STRIPS = 6;

export default function Services() {
  const root = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);

  const activate = (i: number) => {
    if (i === activeRef.current) return;
    const prev = activeRef.current;
    activeRef.current = i;
    setActive(i);

    // Clip-path transition on the sticky media stage (desktop)
    const stage = root.current?.querySelector(".services__stage");
    if (!stage) return;
    if (window.matchMedia(MQ.reduced).matches) {
      const m = stage.querySelectorAll<HTMLElement>(".services__stage-meta span");
      if (m[0]) m[0].textContent = services[i].no;
      if (m[1]) m[1].textContent = services[i].kicker;
      return;
    }
    const layers = stage.querySelectorAll<HTMLElement>(".services__layer");
    const dir = i > prev ? 1 : -1;
    gsap.killTweensOf(layers);
    const meta = stage.querySelectorAll<HTMLElement>(".services__stage-meta span");
    meta.forEach((m, k) => {
      const text = k === 0 ? services[i].no : services[i].kicker;
      gsap.to(m, { duration: 0.8, scrambleText: { text, chars: "0123456789/—+", speed: 0.9 }, ease: "none", overwrite: true });
    });
    layers.forEach((l, idx) => {
      if (idx === i) {
        // SIGNATURE — "formwork": the next image drops in as vertical boards, one after another,
        // like shuttering panels being set; each board travels with its own slight delay.
        gsap.set(l, { zIndex: 2 });
        const boards = l.querySelectorAll<HTMLElement>(".services__strip-inner");
        gsap.killTweensOf(boards);
        gsap.fromTo(
          boards,
          { yPercent: dir * 102 },
          { yPercent: 0, duration: 1.15, delay: 0.18, ease: "nv.expo", stagger: { each: 0.065, from: dir > 0 ? "start" : "end" } }
        );
        gsap.fromTo(l.querySelectorAll("img"), { scale: 1.22 }, { scale: 1.04, duration: 1.9, delay: 0.18, ease: "nv.out" });
      } else if (idx === prev) {
        gsap.set(l, { zIndex: 1 });
      } else {
        gsap.set(l, { zIndex: 0 });
      }
    });
  };

  useGSAP(
    () => {
      setupReveals(root.current);
      const mm = gsap.matchMedia();

      // Desktop: the row crossing the viewport centre drives the media stage
      mm.add(MQ.desktop, () => {
        const rows = gsap.utils.toArray<HTMLElement>(".service", root.current);
        rows.forEach((row, i) =>
          ScrollTrigger.create({
            trigger: row,
            start: "top 55%",
            end: "bottom 55%",
            onToggle: (self) => self.isActive && activate(i),
          })
        );
      });

      mm.add(`${MQ.motion} and ${MQ.desktop}`, () => {
        gsap.fromTo(".services__stage-frame", { clipPath: "inset(12% 12% 12% 12%)" }, {
          clipPath: "inset(0% 0% 0% 0%)",
          ease: "none",
          scrollTrigger: { trigger: ".services__body", start: "top 85%", end: "top 25%", scrub: true },
        });
        gsap.utils.toArray<HTMLElement>(".service").forEach((row) => {
          const st = { trigger: row, start: "top 88%", toggleActions: "play none none none" };
          const tl = gsap.timeline({ scrollTrigger: st });
          tl.fromTo(row.querySelector(".service__rule"), { scaleX: 0 }, { scaleX: 1, duration: 1.4, ease: "nv.inOut" }, 0)
            .fromTo(row.querySelector(".service__title-inner"), { yPercent: 105, skewY: 4 }, { yPercent: 0, skewY: 0, duration: 1.3, ease: "nv.expo", clearProps: "transform" }, 0.15)
            .fromTo(row.querySelectorAll(".service__top > *"), { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, stagger: 0.08, duration: 0.8, clearProps: "transform" }, 0.25);
        });
        // Giant outline numerals float behind each discipline at their own depth
        gsap.utils.toArray<HTMLElement>(".service__ghost").forEach((g, i) => {
          gsap.fromTo(
            g,
            { yPercent: 40, rotation: i % 2 ? 6 : -6 },
            { yPercent: -40, rotation: 0, ease: "none", scrollTrigger: { trigger: g.parentElement, start: "top bottom", end: "bottom top", scrub: true } }
          );
        });
        // The sticky stage drifts slightly against the scroll for depth
        gsap.to(".services__stage-frame", {
          yPercent: -6,
          ease: "none",
          scrollTrigger: { trigger: ".services__body", start: "top top", end: "bottom bottom", scrub: true },
        });
      });

      // Title wave: hovering a discipline sends a ripple through its letters
      mm.add(`${MQ.motion} and ${MQ.desktop} and ${MQ.fine}`, () => {
        const splits = gsap.utils.toArray<HTMLElement>(".service__title-inner").map((t) =>
          SplitText.create(t, { type: "chars,words", charsClass: "svc-char" })
        );
        const rows = gsap.utils.toArray<HTMLElement>(".service");
        const enter = rows.map((row, i) => () => {
          gsap.fromTo(
            splits[i].chars,
            { yPercent: 0 },
            { keyframes: [{ yPercent: -14, ease: "power2.out" }, { yPercent: 0, ease: "bounce.out" }], duration: 0.7, stagger: 0.025, overwrite: true }
          );
        });
        rows.forEach((row, i) => row.addEventListener("pointerenter", enter[i]));
        return () => {
          rows.forEach((row, i) => row.removeEventListener("pointerenter", enter[i]));
          splits.forEach((sp) => sp.revert());
        };
      });

      // Hidden depth: under the pointer the boards of the active image shift like an accordion
      mm.add(`${MQ.motion} and ${MQ.desktop} and ${MQ.fine}`, () => {
        const stage = root.current?.querySelector<HTMLElement>(".services__stage-frame");
        if (!stage) return;
        const strips = gsap.utils.toArray<HTMLElement>(".services__strip", stage);
        const setters = strips.map((s) => gsap.quickTo(s, "y", { duration: 0.9, ease: "power3" }));
        const move = (e: PointerEvent) => {
          const r = stage.getBoundingClientRect();
          const px = (e.clientX - r.left) / r.width;
          const py = (e.clientY - r.top) / r.height - 0.5;
          strips.forEach((_, i) => {
            const k = (i % STRIPS) / (STRIPS - 1);
            setters[i](py * 26 * (1 - Math.abs(k - px) * 1.6));
          });
        };
        const leave = () => setters.forEach((s) => s(0));
        stage.addEventListener("pointermove", move);
        stage.addEventListener("pointerleave", leave);
        return () => {
          stage.removeEventListener("pointermove", move);
          stage.removeEventListener("pointerleave", leave);
        };
      });
    },
    { scope: root }
  );

  return (
    <section ref={root} id="leistungen" className="services section section--dark" data-panel data-nav="dark" data-spotlight data-no="02" data-label="Leistungen" aria-labelledby="services-title">
      <SectionGrid tone="dark" />
      <div className="shell">
        <header className="services__head">
          <span className="eyebrow mono" data-reveal="scramble">
            (02) — Leistungen
          </span>
          <h2 id="services-title" className="display services__title" data-reveal="chars" data-drift="3">
            Vom Aushub <span className="serif-i">bis zum</span> Garten.
          </h2>
          <p className="services__intro" data-reveal="words" data-delay="0.2">
            Tiefbau und Gartenbau aus einer Hand – mit eigenem Bagger, eigenem Team und dem Anspruch, dass man die Arbeit auch nach Jahren noch gerne ansieht.
          </p>
          <span className="services__count mono" aria-hidden="true" data-reveal="pop">
            <b>{String(services.length).padStart(2, "0")}</b> Bereiche
          </span>
        </header>

        <div className="services__body">
          <div className="services__stage" aria-hidden="true">
            <div className="services__stage-frame">
              {services.map((s, i) => (
                <div key={s.id} className="services__layer" style={{ zIndex: i === 0 ? 2 : 0 }}>
                  {Array.from({ length: STRIPS }).map((_, k) => (
                    <div
                      key={k}
                      className="services__strip"
                      style={{ clipPath: `inset(0% ${100 - ((k + 1) * 100) / STRIPS}% 0% ${(k * 100) / STRIPS}%)` }}
                    >
                      <div className="services__strip-inner">
                        <Image src={s.image} alt="" fill sizes="(min-width: 900px) 42vw, 1px" className="grade" />
                      </div>
                    </div>
                  ))}
                </div>
              ))}
              <div className="services__stage-meta mono">
                <span>{services[0].no}</span>
                <span>{services[0].kicker}</span>
              </div>
              <span className="services__wipe" />
              <span className="corner corner--tl" />
              <span className="corner corner--br" />
            </div>
          </div>

          <ol className="services__list">
            {services.map((s, i) => (
              <li
                key={s.id}
                className={`service ${active === i ? "is-active" : ""}`}
                onMouseEnter={() => window.matchMedia(MQ.desktop).matches && activate(i)}
              >
                <span className="service__rule" aria-hidden="true" />
                <span className="service__ghost" aria-hidden="true">
                  {s.no}
                </span>
                <div className="service__top">
                  <span className="service__no mono">{s.no}</span>
                  <span className="service__kicker mono">{s.kicker}</span>
                </div>
                <h3 className="service__title">
                  <span className="service__title-mask">
                    <span className="service__title-inner">
                      {/* soft hyphen → explicit break, so the letter split keeps the intended hyphenation */}
                      {s.title.split("­").map((part, k, arr) => (
                        <span key={k}>
                          {part}
                          {k < arr.length - 1 && (
                            <>
                              -<br />
                            </>
                          )}
                        </span>
                      ))}
                    </span>
                  </span>
                </h3>
                <div className="service__media" data-reveal={i % 2 ? "clip-r" : "clip-l"}>
                  <Image src={s.image} alt={s.alt} fill sizes="(max-width: 899px) 92vw, 1px" className="grade" />
                </div>
                <div className="service__detail">
                  <div className="service__detail-inner">
                  <p>{s.text}</p>
                  <ul className="service__points mono">
                    {s.points.map((p, k) => (
                      <li key={p} style={{ "--i": k } as React.CSSProperties}>{p}</li>
                    ))}
                  </ul>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
