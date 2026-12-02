"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { gsap, ScrollTrigger, useGSAP, MQ } from "@/lib/gsap";
import { setupReveals } from "@/lib/reveal";
import type { ServiceScene } from "@/lib/serviceScene";

/** The services from the business card, as six steps of one job site */
const STEPS = [
  { no: "01", group: "Tiefbau", title: "Abbruch", text: "Der alte Betonplatz wird aufgebrochen und Stück für Stück in die Mulde verladen." },
  { no: "02", group: "Tiefbau", title: "Aushub & Baggerarbeiten", text: "Der Kleinbagger öffnet den Graben, der Aushub wird seitlich gelagert." },
  { no: "03", group: "Tiefbau", title: "Werkleitungen", text: "Abwasser-, Sicker- und Wasserleitung samt Schacht werden verlegt, dann wird verfüllt." },
  { no: "04", group: "Gartenbau", title: "Gartengestaltung", text: "Gabionenkörbe werden gesetzt und mit Stein gefüllt, Blockstufen führen zum Haus." },
  { no: "05", group: "Gartenbau", title: "Pflästerungen & Beläge", text: "Kieskoffer, Granit-Blocksteine – dann wird gepflästert, Reihe für Reihe." },
  { no: "06", group: "Gartenbau", title: "Rasen, Hecken & Bäume", text: "Rollrasen wird verlegt, die Hecke geschnitten, der Baum zurückgeschnitten, der Rasen gemäht." },
];

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export default function Services3D() {
  const root = useRef<HTMLElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const scene = useRef<ServiceScene | null>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const pct = useRef<HTMLSpanElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const last = useRef(0);
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState<"pending" | "webgl" | "fallback">("pending");
  // look toggle: «Modell» (clay) or «Realistisch», shared by both 3D sections
  const [look, setLook] = useState<"clay" | "real">("real");
  useEffect(() => {
    const saved = window.localStorage.getItem("nv-3d-look-v2");
    if (saved === "real" || saved === "clay") setLook(saved);
    const onLook = (e: Event) => setLook((e as CustomEvent<"clay" | "real">).detail);
    window.addEventListener("nv-look", onLook);
    return () => window.removeEventListener("nv-look", onLook);
  }, []);
  useEffect(() => {
    scene.current?.setStyle(look);
  }, [look]);
  const changeLook = (m: "clay" | "real") => {
    window.localStorage.setItem("nv-3d-look-v2", m);
    window.dispatchEvent(new CustomEvent("nv-look", { detail: m }));
  };


  // lazy-create the scene when the section approaches
  useEffect(() => {
    const el = root.current, vp = viewport.current;
    if (!el || !vp) return;
    if (!hasWebGL()) {
      setMode("fallback");
      return;
    }
    let disposed = false;
    let io: IntersectionObserver | null = null;
    const ro = new ResizeObserver(() => scene.current?.resize());
    const reduced = window.matchMedia(MQ.reduced).matches;
    const init = async () => {
      const { createServiceScene } = await import("@/lib/serviceScene");
      if (disposed || !canvas.current) return;
      const lowPower = window.matchMedia("(max-width: 899px)").matches || (navigator.hardwareConcurrency ?? 8) <= 4;
      let s: ServiceScene;
      try {
        s = createServiceScene(canvas.current, { lowPower, still: reduced });
      } catch {
        setMode("fallback");
        return;
      }
      scene.current = s;
      s.setStyle((window.localStorage.getItem("nv-3d-look-v2") as "clay" | "real" | null) ?? "real");
      setMode("webgl");
      ro.observe(canvas.current);
      s.setProgress(reduced ? 1 : last.current);
      s.onStep((i) => {
        setStep(i);
        const c = card.current;
        if (c) {
          c.classList.remove("is-swap");
          void c.offsetWidth;
          c.classList.add("is-swap");
        }
      });
      s.onHover((label) => {
        const tip = tipRef.current;
        if (!tip) return;
        tip.classList.toggle("is-on", !!label);
        if (label) tip.querySelector(".tip__label")!.textContent = label;
      });
      io = new IntersectionObserver(([e]) => s.setVisible(e.isIntersecting), { rootMargin: "100px" });
      io.observe(el);
      if (reduced) s.setVisible(true);
      ScrollTrigger.refresh();
    };
    const pre = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          pre.disconnect();
          init();
        }
      },
      { rootMargin: "120% 0px" }
    );
    pre.observe(el);
    const fine = window.matchMedia(MQ.fine).matches;
    const onPointer = (e: PointerEvent) => {
      const r = vp.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      scene.current?.setPointer(x / r.width - 0.5, y / r.height - 0.5);
      scene.current?.setHoverPoint(x, y);
      if (tipRef.current) tipRef.current.style.transform = `translate3d(${x + 16}px, ${y + 16}px, 0)`;
    };
    const onLeave = () => scene.current?.setHoverPoint(null, null);
    if (fine) {
      vp.addEventListener("pointermove", onPointer);
      vp.addEventListener("pointerleave", onLeave);
    }
    return () => {
      disposed = true;
      pre.disconnect();
      io?.disconnect();
      ro.disconnect();
      vp.removeEventListener("pointermove", onPointer);
      vp.removeEventListener("pointerleave", onLeave);
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useGSAP(
    () => {
      setupReveals(root.current);
      const mm = gsap.matchMedia();
      mm.add(MQ.motion, () => {
        ScrollTrigger.create({
          trigger: pin.current,
          start: "top top",
          end: () => `+=${window.innerHeight * (window.innerWidth < 900 ? 5 : 6)}`,
          pin: true,
          scrub: true,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            last.current = self.progress;
            scene.current?.setProgress(self.progress);
            if (bar.current) bar.current.style.transform = `scaleY(${self.progress})`;
            if (pct.current) pct.current.textContent = String(Math.round(self.progress * 100)).padStart(3, "0");
            // cinematic letterbox: closes during the drone intro, opens for the work, closes again for the dusk finale
            const lb = Math.max(1 - Math.min(1, self.progress / 0.06), Math.min(1, Math.max(0, (self.progress - 0.9) / 0.05)));
            viewport.current?.style.setProperty("--lb", (0.35 + lb * 0.65).toFixed(3));
            viewport.current?.classList.toggle("is-intro", self.progress < 0.05);
            viewport.current?.classList.toggle("is-finale", self.progress > 0.93);
          },
        });
        // the step numbers tick like a site counter
        gsap.fromTo(".einsatz__ghost", { xPercent: 8 }, { xPercent: -14, ease: "none", scrollTrigger: { trigger: pin.current, start: "top bottom", end: () => `+=${window.innerHeight * 7}`, scrub: true } });
      });
    },
    { scope: root }
  );

  const s = STEPS[Math.max(0, step)];
  return (
    <section ref={root} id="einsatz" className="einsatz section--stone" data-cad data-nav="light" data-no="03" data-label="Im Einsatz" aria-labelledby="einsatz-title">
      <div ref={pin} className="einsatz__pin">
        <span className="einsatz__ghost" aria-hidden="true">
          Im Einsatz
        </span>
        <div className="aufbau__grid-bg" aria-hidden="true" />
        <div className="shell einsatz__inner">
          <div className="einsatz__copy">
            <span className="eyebrow mono" data-reveal="scramble">
              (03) — Im Einsatz
            </span>
            <h2 id="einsatz-title" className="display einsatz__title" data-reveal="chars-x">
              Eine Baustelle, <span className="serif-i">alle</span> Leistungen.
            </h2>
            <p className="einsatz__lead" data-reveal="words" data-delay="0.2">
              Scrollen Sie durch einen typischen Auftrag: vom Abbruch über Graben und Leitungen bis zum fertigen Garten.
            </p>
            <ol className="layers einsatz__steps" aria-label="Arbeitsschritte">
              {STEPS.map((st, i) => (
                <li key={st.no} className={`layer ${i === step ? "is-active" : ""} ${i < step ? "is-done" : ""}`}>
                  <span className="layer__no mono">{st.no}</span>
                  <div className="layer__body">
                    <h3 className="layer__title">{st.title}</h3>
                    <p className="layer__text">{st.text}</p>
                  </div>
                  <span className="layer__tag mono">{st.group}</span>
                </li>
              ))}
            </ol>
            <div className="look mono " role="group" aria-label="Darstellung der 3D-Szene">
              <span className="look__label">Darstellung</span>
              <button type="button" className={look === "clay" ? "is-on" : ""} aria-pressed={look === "clay"} onClick={() => changeLook("clay")}>
                Modell
              </button>
              <button type="button" className={look === "real" ? "is-on" : ""} aria-pressed={look === "real"} onClick={() => changeLook("real")}>
                Realistisch
              </button>
            </div>
          </div>

          <div ref={viewport} className="aufbau__viewport einsatz__viewport" data-reveal="clip-c" data-start="top 80%">
            <canvas
              ref={canvas}
              className={`aufbau__canvas ${mode === "webgl" ? "is-ready" : ""}`}
              role="img"
              aria-label="Interaktive 3D-Animation einer Baustelle: Abbruch, Aushub, Werkleitungen, Gabionen, Pflästerung und Garten. Visualisierung."
            />
            {mode === "fallback" && (
              <div className="einsatz__fallback">
                <Image src="/images/real/pflaesterung-hof.jpg" alt="Gepflästerter Vorplatz von N.V. Bau" fill sizes="60vw" />
              </div>
            )}
            <div ref={tipRef} className="tip mono" aria-hidden="true">
              <span className="tip__label" />
            </div>
            <div className="aufbau__letterbox" aria-hidden="true">
              <span />
              <span />
            </div>
            <div className="einsatz__intro" aria-hidden="true">
              <span className="mono">St. Margrethen · Rheintal</span>
              <span className="einsatz__intro-title">Ein Auftrag, von Anfang an.</span>
            </div>
            <div className="einsatz__finale" aria-hidden="true">
              <span className="mono">Fertig · Abendstimmung</span>
              <span className="einsatz__intro-title">Bereit für den Feierabend.</span>
            </div>
            <div ref={card} className="einsatz__card" aria-hidden="true">
              <span className="einsatz__card-no mono">
                {s.no} / 06 · {s.group}
              </span>
              <span className="einsatz__card-title">{s.title}</span>
            </div>
            <div className="aufbau__counter mono einsatz__counter" aria-hidden="true">
              <span ref={pct}>000</span>%
            </div>
            <div className="aufbau__progress" aria-hidden="true">
              <span ref={bar} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
