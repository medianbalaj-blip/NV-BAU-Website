"use client";

import { useEffect, useRef, useState } from "react";
import { gsap, ScrollTrigger, useGSAP, MQ } from "@/lib/gsap";
import { setupReveals } from "@/lib/reveal";
import { getLenis } from "@/lib/scroll";
import type { ConstructionScene } from "@/lib/constructionScene";

const LAYERS = [
  { no: "01", title: "Baugrund", text: "Das Gelände entsteht, die Baugrube wird ausgehoben.", tag: "Tiefbau" },
  { no: "02", title: "Fundament", text: "Bodenplatte und Bewehrung legen das Fundament. Der Kran wird gestellt.", tag: "Tiefbau" },
  { no: "03", title: "Tragwerk", text: "Stützen wachsen, Unterzüge schwenken ein — Geschoss für Geschoss.", tag: "Visualisierung" },
  { no: "04", title: "Geschossdecken", text: "Die Decken werden eingeschoben und präzise abgesetzt.", tag: "Visualisierung" },
  { no: "05", title: "Fassade", text: "Glaselemente drehen in ihre Lage und schliessen die Hülle.", tag: "Visualisierung" },
  { no: "06", title: "Dach & Abschluss", text: "Der Kran hebt die Dachplatte ein — das Bauwerk ist geschlossen.", tag: "Visualisierung" },
];
const PHASE_LABEL = ["Baugrund", "Fundament", "Tragwerk", "Geschossdecken", "Fassade", "Dach", "Explosionsansicht", "Fertiggestellt", "Bauplan", "Röntgenblick & Schnitt"];
const CHAPTERS = [
  { at: 0, label: "Bauplan" },
  { at: 0.08, label: "Bau" },
  { at: 0.56, label: "Röntgen" },
  { at: 0.66, label: "Explosion" },
  { at: 0.84, label: "Finale" },
];

// the finale is narrated like a property film: one quiet title card per camera beat
const BEATS = [
  { at: 0.845, title: "Die Nachbarschaft", sub: "Luftaufnahme · Abendlicht" },
  { at: 0.882, title: "Architektur", sub: "Naturstein · Holz · Glas" },
  { at: 0.925, title: "Ankunft", sub: "Tor · Zufahrt · Garten" },
  { at: 0.958, title: "Wohnen", sub: "Salon mit Kamin" },
  { at: 0.975, title: "Kochen & Essen", sub: "Marmor · Nussbaum · Messing" },
  { at: 0.988, title: "Abendstimmung", sub: "Licht für Licht" },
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
  const viewport = useRef<HTMLDivElement>(null);
  const scene = useRef<ConstructionScene | null>(null);
  const trigger = useRef<ScrollTrigger | null>(null);
  const [stage, setStage] = useState(0);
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

  const progressBar = useRef<HTMLSpanElement>(null);
  const pctRef = useRef<HTMLSpanElement>(null);
  const callout = useRef<HTMLDivElement>(null);
  const tagsRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const lastProgress = useRef(0);
  const beatRef = useRef<HTMLDivElement>(null);
  const beatIdx = useRef(-2);

  // Lazy-create the WebGL scene only when the section approaches the viewport
  useEffect(() => {
    const el = root.current;
    const vp = viewport.current;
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
      const { createConstructionScene } = await import("@/lib/constructionScene");
      if (disposed || !canvas.current) return;
      const lowPower = window.matchMedia("(max-width: 899px)").matches || (navigator.hardwareConcurrency ?? 8) <= 4;
      let s: ConstructionScene;
      try {
        s = createConstructionScene(canvas.current, { lowPower, still: reduced });
      } catch {
        setMode("fallback");
        return;
      }
      scene.current = s;
      s.setStyle((window.localStorage.getItem("nv-3d-look-v2") as "clay" | "real" | null) ?? "real");
      setMode("webgl");
      ro.observe(canvas.current);
      s.setProgress(reduced ? 1 : lastProgress.current);

      s.onStage((st) => {
        setStage(st);
        callout.current?.classList.toggle("is-off", st > 5);
      });

      const duskEl = el.querySelector<HTMLElement>(".aufbau__dusk");
      s.onDusk((d) => {
        if (duskEl) duskEl.style.opacity = d.toFixed(3);
      });
      // blueprint + x-ray chapters darken the stage behind the model
      const nightEl = el.querySelector<HTMLElement>(".aufbau__night");
      s.onTone((t) => {
        if (nightEl) nightEl.style.opacity = t.toFixed(3);
      });

      // Callout pinned to the element being built
      let shown = -1;
      s.onAnchor((a, st) => {
        const c = callout.current;
        if (!c) return;
        c.style.transform = `translate3d(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px, 0)`;
        c.classList.toggle("is-visible", a.visible);
        if (st !== shown) {
          shown = st;
          const t = c.querySelector<HTMLElement>(".callout__title");
          const n = c.querySelector<HTMLElement>(".callout__no");
          if (t) t.textContent = LAYERS[st].title;
          if (n) n.textContent = `Phase ${LAYERS[st].no}`;
          c.classList.remove("is-swap");
          void c.offsetWidth;
          c.classList.add("is-swap");
        }
      });

      // Exploded view: a tag follows each component group
      s.onExplode((tags, amount) => {
        const wrap = tagsRef.current;
        if (!wrap) return;
        wrap.style.opacity = String(Math.max(0, (amount - 0.35) / 0.65));
        if (callout.current) callout.current.style.setProperty("--fade", String(1 - Math.min(1, amount * 2)));
        const nodes = wrap.children;
        tags.forEach((t, i) => {
          const n = nodes[i] as HTMLElement | undefined;
          if (!n) return;
          n.style.transform = `translate3d(${t.x.toFixed(1)}px, ${t.y.toFixed(1)}px, 0)`;
          n.style.visibility = t.visible ? "visible" : "hidden";
        });
      });

      // Hover: name the element under the cursor
      s.onHover((label) => {
        const tip = tipRef.current;
        if (!tip) return;
        tip.classList.toggle("is-on", !!label);
        if (label) tip.querySelector(".tip__label")!.textContent = label;
      });

      io = new IntersectionObserver(([entry]) => s.setVisible(entry.isIntersecting), { rootMargin: "100px" });
      io.observe(el);
      if (reduced) s.setVisible(true);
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

    const fine = window.matchMedia(MQ.fine).matches;
    const onPointer = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      scene.current?.setPointer((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
    };
    const onVpMove = (e: PointerEvent) => {
      const r = vp.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      scene.current?.setHoverPoint(x, y);
      if (tipRef.current) tipRef.current.style.transform = `translate3d(${x + 16}px, ${y + 16}px, 0)`;
    };
    const onVpLeave = () => scene.current?.setHoverPoint(null, null);
    // click / tap: the element under the pointer hops
    const onVpDown = (e: PointerEvent) => {
      const r = vp.getBoundingClientRect();
      scene.current?.setClick(e.clientX - r.left, e.clientY - r.top);
    };
    vp.addEventListener("pointerdown", onVpDown);
    if (fine) {
      el.addEventListener("pointermove", onPointer);
      vp.addEventListener("pointermove", onVpMove);
      vp.addEventListener("pointerleave", onVpLeave);
    }

    return () => {
      disposed = true;
      pre.disconnect();
      io?.disconnect();
      ro.disconnect();
      el.removeEventListener("pointermove", onPointer);
      vp.removeEventListener("pointermove", onVpMove);
      vp.removeEventListener("pointerleave", onVpLeave);
      vp.removeEventListener("pointerdown", onVpDown);
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useGSAP(
    () => {
      setupReveals(root.current);
      const mm = gsap.matchMedia();
      mm.add(MQ.motion, () => {
        // A long, dedicated scroll stage: the visitor directs the construction
        trigger.current = ScrollTrigger.create({
          trigger: ".aufbau__pin",
          start: "top top",
          end: () => `+=${window.innerHeight * (window.innerWidth < 900 ? 6 : 8)}`,
          pin: true,
          scrub: true,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            lastProgress.current = self.progress;
            scene.current?.setProgress(self.progress);
            if (progressBar.current) progressBar.current.style.transform = `scaleY(${self.progress})`;
            if (pctRef.current) pctRef.current.textContent = String(Math.round(self.progress * 100)).padStart(3, "0");
            // finale: letterbox bars close in, title cards follow the camera beats
            viewport.current?.style.setProperty("--lb", Math.min(1, Math.max(0, (self.progress - 0.835) / 0.03)).toFixed(3));
            const bi = BEATS.reduce((acc, b, i) => (self.progress >= b.at ? i : acc), -1);
            if (bi !== beatIdx.current) {
              beatIdx.current = bi;
              const el = beatRef.current;
              if (el) {
                if (bi < 0) el.classList.remove("is-on");
                else {
                  el.querySelector(".beat__no")!.textContent = `${String(bi + 1).padStart(2, "0")} / ${String(BEATS.length).padStart(2, "0")}`;
                  el.querySelector(".beat__title")!.textContent = BEATS[bi].title;
                  el.querySelector(".beat__sub")!.textContent = BEATS[bi].sub;
                  el.classList.remove("is-swap");
                  void el.offsetWidth;
                  el.classList.add("is-swap", "is-on");
                }
              }
            }
            const chips = root.current?.querySelectorAll<HTMLElement>(".chapters__item");
            chips?.forEach((c, i) => {
              const on = self.progress >= CHAPTERS[i].at && (i === CHAPTERS.length - 1 || self.progress < CHAPTERS[i + 1].at);
              c.classList.toggle("is-on", on);
              c.classList.toggle("is-past", self.progress >= (CHAPTERS[i + 1]?.at ?? 2));
            });
          },
        });
      });
    },
    { scope: root }
  );

  // Replay: glide back to the start of the sequence — the building deconstructs on the way
  const replay = () => {
    const st = trigger.current;
    if (!st) return;
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(st.start + 2, { duration: 3.2, easing: (t: number) => 1 - Math.pow(1 - t, 3) });
    else window.scrollTo({ top: st.start + 2, behavior: "smooth" });
  };

  const active = stage <= 5 ? stage : -1;
  const finished = stage === 7;
  const allDone = stage === 6 || stage === 7 || stage === 9;

  return (
    <section ref={root} id="aufbau" className="aufbau section--stone" data-cad data-nav="light" data-no="05" data-label="Aufbau" aria-labelledby="aufbau-title">
      <div className="aufbau__pin">
        <div className="aufbau__dusk" aria-hidden="true" />
        <div className="aufbau__grid-bg" aria-hidden="true" />
        <div className="shell aufbau__inner">
          <div className="aufbau__copy">
            <span className="eyebrow mono" data-reveal="scramble">
              (05) — Visualisierung · Ein Bauwerk entsteht
            </span>
            <h2 id="aufbau-title" className="display aufbau__title" data-reveal="chars-x">
              Schicht <span className="serif-i">für</span> Schicht.
            </h2>
            <p className="aufbau__lead" data-reveal="words" data-delay="0.2">
              Scrollen Sie und führen Sie Regie: vom Baugrund bis zum eingehobenen Dach — und zurück.
            </p>

            <ol className="layers" aria-label="Bauphasen" data-reveal="stagger-x" data-delay="0.3">
              {LAYERS.map((l, i) => (
                <li key={l.no} className={`layer ${i === active ? "is-active" : ""} ${(active >= 0 && i < active) || allDone ? "is-done" : ""}`}>
                  <span className="layer__no mono">{l.no}</span>
                  <div className="layer__body">
                    <h3 className="layer__title">{l.title}</h3>
                    <p className="layer__text">{l.text}</p>
                  </div>
                  <span className="layer__tag mono">{l.tag}</span>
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

          <div ref={viewport} className="aufbau__viewport" data-reveal="clip-c" data-start="top 80%">
            <div className="aufbau__night" aria-hidden="true" />
            <ol className="chapters mono" aria-hidden="true">
              {CHAPTERS.map((c, i) => (
                <li key={c.label} className="chapters__item">
                  <i>{String(i + 1).padStart(2, "0")}</i>
                  {c.label}
                </li>
              ))}
            </ol>
            <canvas
              ref={canvas}
              className={`aufbau__canvas ${mode === "webgl" ? "is-ready" : ""}`}
              role="img"
              aria-label="Interaktive 3D-Animation: Ein Gebäude baut sich beim Scrollen auf — Baugrund, Fundament, Tragwerk, Geschossdecken, Fassade und Dach, gefolgt von einer Explosionsansicht."
            />
            {mode === "fallback" && <StaticAxonometry />}

            <div ref={callout} className="callout" aria-hidden="true">
              <span className="callout__dot" />
              <span className="callout__line" />
              <span className="callout__label mono">
                <span className="callout__no">Phase 01</span>
                <span className="callout__title">Baugrund</span>
              </span>
            </div>

            <div ref={tagsRef} className="xtags" aria-hidden="true">
              {["Baugrund", "Fundament", "Tragwerk", "Geschossdecken", "Fassade", "Dach"].map((t, i) => (
                <span key={t} className="xtag mono">
                  <i>{String(i + 1).padStart(2, "0")}</i>
                  {t}
                </span>
              ))}
            </div>

            <div className="aufbau__letterbox" aria-hidden="true">
              <span />
              <span />
            </div>
            <div ref={beatRef} className="beat" aria-hidden="true">
              <span className="beat__no mono" />
              <span className="beat__title" />
              <span className="beat__sub mono" />
              <span className="beat__note mono">Visualisierung · kein ausgeführtes Projekt</span>
            </div>

            <div ref={tipRef} className="tip mono" aria-hidden="true">
              <span className="tip__label" />
              <span className="tip__hint">Klicken</span>
            </div>

            <span key={stage} className="aufbau__scan" aria-hidden="true" />
            <div className="aufbau__hud mono" aria-hidden="true">
              <span>Bauablauf · Echtzeit 3D</span>
              <span key={stage} className="hud-flash">
                {active >= 0 ? `Phase ${LAYERS[active].no} / 06 — ${PHASE_LABEL[stage]}` : PHASE_LABEL[stage]}
              </span>
            </div>
            <div className="aufbau__counter mono" aria-hidden="true">
              <span ref={pctRef}>000</span>%
            </div>
            <button type="button" className={`aufbau__replay mono ${finished ? "is-on" : ""}`} onClick={replay} tabIndex={finished ? 0 : -1} data-magnetic="0.3">
              <span className="aufbau__replay-icon" aria-hidden="true">
                ↺
              </span>
              Neu bauen
            </button>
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
