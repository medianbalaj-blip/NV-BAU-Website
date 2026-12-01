"use client";

import { useEffect, useRef, useState } from "react";
import { gsap, ScrollTrigger, useGSAP, MQ } from "@/lib/gsap";
import { setupReveals } from "@/lib/reveal";
import type { StructureScene } from "@/lib/structureScene";

const LAYERS = [
  { no: "01", title: "Baugrund", text: "Aushub und Erdarbeiten schaffen die Voraussetzung für alles, was folgt.", tag: "Tiefbau" },
  { no: "02", title: "Fundament", text: "Bodenplatte und Fundamente leiten die Lasten sicher in den Baugrund.", tag: "Baumeisterarbeiten" },
  { no: "03", title: "Tragwerk", text: "Stützen, Wände und Kern bilden das Rückgrat des Gebäudes.", tag: "Hochbau" },
  { no: "04", title: "Geschossdecken", text: "Decken und Stützenraster geben dem Raum seine Ordnung.", tag: "Hochbau" },
  { no: "05", title: "Dach & Abschluss", text: "Die Dachplatte wird eingehoben und millimetergenau abgesetzt.", tag: "Hochbau" },
];

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export default function Structure3D() {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<StructureScene | null>(null);
  const [active, setActive] = useState(0);
  const [mode, setMode] = useState<"pending" | "webgl" | "fallback">("pending");
  const progressBar = useRef<HTMLSpanElement>(null);
  const callout = useRef<HTMLDivElement>(null);
  const lastProgress = useRef(0);

  // Lazy-create the WebGL scene only when the section approaches the viewport
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    if (!hasWebGL()) {
      setMode("fallback");
      return;
    }
    let disposed = false;
    let io: IntersectionObserver | null = null;
    const ro = new ResizeObserver(() => scene.current?.resize());

    const init = async () => {
      const { createStructureScene } = await import("@/lib/structureScene");
      if (disposed || !canvas.current) return;
      const lowPower = window.matchMedia("(max-width: 899px)").matches || (navigator.hardwareConcurrency ?? 8) <= 4;
      try {
        scene.current = createStructureScene(canvas.current, { lowPower, still: window.matchMedia(MQ.reduced).matches });
      } catch {
        setMode("fallback");
        return;
      }
      setMode("webgl");
      ro.observe(canvas.current);
      scene.current.setProgress(lastProgress.current);
      // Evening falls over the whole section as the building completes
      const duskEl = el.querySelector<HTMLElement>(".aufbau__dusk");
      scene.current.onDusk((d) => {
        if (duskEl) duskEl.style.opacity = d.toFixed(3);
      });
      // Callout: an HTML label pinned to a 3D point of the active layer
      let shownLayer = -1;
      scene.current.onAnchor((a, layer) => {
        const c = callout.current;
        if (!c) return;
        c.style.transform = `translate3d(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px, 0)`;
        c.classList.toggle("is-visible", a.visible);
        if (layer !== shownLayer) {
          shownLayer = layer;
          const t = c.querySelector<HTMLElement>(".callout__title");
          const n = c.querySelector<HTMLElement>(".callout__no");
          if (t) t.textContent = LAYERS[layer].title;
          if (n) n.textContent = `Lage ${LAYERS[layer].no}`;
          c.classList.remove("is-swap");
          void c.offsetWidth;
          c.classList.add("is-swap");
        }
      });
      io = new IntersectionObserver(([entry]) => scene.current?.setVisible(entry.isIntersecting), { rootMargin: "100px" });
      io.observe(el);
      if (window.matchMedia(MQ.reduced).matches) {
        scene.current.setVisible(true);
        scene.current.setProgress(1);
      }
      ScrollTrigger.refresh();
    };

    const pre = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          pre.disconnect();
          init();
        }
      },
      { rootMargin: "120% 0px" }
    );
    pre.observe(el);

    const onPointer = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      scene.current?.setPointer((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
    };
    if (window.matchMedia(MQ.fine).matches) el.addEventListener("pointermove", onPointer);

    return () => {
      disposed = true;
      pre.disconnect();
      io?.disconnect();
      ro.disconnect();
      el.removeEventListener("pointermove", onPointer);
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useGSAP(
    () => {
      setupReveals(root.current);
      const mm = gsap.matchMedia();
      mm.add(MQ.motion, () => {
        let last = -1;
        ScrollTrigger.create({
          trigger: ".aufbau__pin",
          start: "top top",
          end: () => `+=${window.innerHeight * (window.innerWidth < 900 ? 2 : 2.6)}`,
          pin: true,
          scrub: true,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            lastProgress.current = self.progress;
            scene.current?.setProgress(self.progress);
            if (progressBar.current) progressBar.current.style.transform = `scaleY(${self.progress})`;
            const idx = Math.min(LAYERS.length - 1, Math.floor(self.progress * LAYERS.length * 0.999));
            if (idx !== last) {
              last = idx;
              setActive(idx);
            }
          },
        });
      });
    },
    { scope: root }
  );

  return (
    <section ref={root} id="aufbau" className="aufbau section--stone" data-cad data-nav="light" data-no="03" data-label="Aufbau" aria-labelledby="aufbau-title">
      <div className="aufbau__pin">
        <div className="aufbau__dusk" aria-hidden="true" />
        <div className="aufbau__grid-bg" aria-hidden="true" />
        <div className="shell aufbau__inner">
          <div className="aufbau__copy">
            <span className="eyebrow mono" data-reveal="scramble">
              (03) — Aufbau eines Bauwerks
            </span>
            <h2 id="aufbau-title" className="display aufbau__title" data-reveal="chars-x">
              Schicht <span className="serif-i">für</span> Schicht.
            </h2>
            <p className="aufbau__lead" data-reveal="words" data-delay="0.2">
              Jedes Gebäude ist die Summe seiner Schichten. Scrollen Sie, um das Modell Lage um Lage zusammenzusetzen.
            </p>

            <ol className="layers" aria-label="Bauschichten" data-reveal="stagger-x" data-delay="0.3">
              {LAYERS.map((l, i) => (
                <li key={l.no} className={`layer ${i === active ? "is-active" : ""} ${i < active ? "is-done" : ""}`}>
                  <span className="layer__no mono">{l.no}</span>
                  <div className="layer__body">
                    <h3 className="layer__title">{l.title}</h3>
                    <p className="layer__text">{l.text}</p>
                  </div>
                  <span className="layer__tag mono">{l.tag}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="aufbau__viewport" data-reveal="clip-c" data-start="top 80%">
            <canvas
              ref={canvas}
              className={`aufbau__canvas ${mode === "webgl" ? "is-ready" : ""}`}
              role="img"
              aria-label="Interaktives 3D-Modell: Ein Gebäude setzt sich aus Baugrund, Fundament, Tragwerk, Geschossdecken und Dach zusammen."
            />
            {mode === "fallback" && <StaticAxonometry />}
            <div ref={callout} className="callout" aria-hidden="true">
              <span className="callout__dot" />
              <span className="callout__line" />
              <span className="callout__label mono">
                <span className="callout__no">Lage 01</span>
                <span className="callout__title">Baugrund</span>
              </span>
            </div>
            <span key={active} className="aufbau__scan" aria-hidden="true" />
            <div className="aufbau__hud mono" aria-hidden="true">
              <span>Axonometrie · M 1:200</span>
              <span key={active} className="hud-flash">
                Lage {LAYERS[active].no} / 05 — {LAYERS[active].title}
              </span>
            </div>
            <div className="aufbau__progress" aria-hidden="true">
              <span ref={progressBar} />
            </div>
            <span className="corner corner--tl" aria-hidden="true" />
            <span className="corner corner--br" aria-hidden="true" />
          </div>
        </div>
      </div>
    </section>
  );
}

/** Static exploded-axonometric drawing used when WebGL is unavailable. */
function StaticAxonometry() {
  const iso = (x: number, y: number, z: number) => [200 + (x - z) * 0.866 * 14, 230 + (x + z) * 0.5 * 14 - y * 14] as const;
  const slab = (w: number, d: number, y: number, h: number) => {
    const p = (x: number, yy: number, z: number) => iso(x, yy, z).join(",");
    const top = [p(-w / 2, y + h, -d / 2), p(w / 2, y + h, -d / 2), p(w / 2, y + h, d / 2), p(-w / 2, y + h, d / 2)].join(" ");
    const front = [p(-w / 2, y, d / 2), p(w / 2, y, d / 2), p(w / 2, y + h, d / 2), p(-w / 2, y + h, d / 2)].join(" ");
    const side = [p(w / 2, y, -d / 2), p(w / 2, y, d / 2), p(w / 2, y + h, d / 2), p(w / 2, y + h, -d / 2)].join(" ");
    return { top, front, side };
  };
  const parts = [
    { ...slab(14, 10, -2, 1.6), fill: "#8b7a63" },
    { ...slab(10.6, 7.6, 1, 0.5), fill: "#d9d3c8" },
    { ...slab(10, 7, 3.4, 2.4), fill: "#efebe4" },
    { ...slab(10, 7, 7.8, 0.3), fill: "#efebe4" },
    { ...slab(10.3, 7.3, 11, 0.4), fill: "#efebe4" },
  ];
  return (
    <svg className="aufbau__fallback" viewBox="0 0 400 420" role="img" aria-label="Explosionszeichnung der Bauschichten">
      {parts.map((p, i) => (
        <g key={i} stroke="#1d1e1b" strokeWidth="0.8" strokeLinejoin="round">
          <polygon points={p.side} fill={p.fill} style={{ filter: "brightness(0.8)" }} />
          <polygon points={p.front} fill={p.fill} style={{ filter: "brightness(0.9)" }} />
          <polygon points={p.top} fill={p.fill} />
        </g>
      ))}
    </svg>
  );
}
