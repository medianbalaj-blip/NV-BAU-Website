"use client";

import { useRef } from "react";
import { gsap, useGSAP } from "@/lib/gsap";
import { finishIntro, needsIntro } from "@/lib/intro";
import { lockScroll } from "@/lib/scroll";

/**
 * «Bauplan» — the opening titles.
 *
 * A structural axis grid (A–F / 1–3) is drafted onto the screen, the building elevation
 * draws itself line by line and the wordmark is set letter by letter. The counter reports
 * REAL progress (fonts, hero photograph, window load) — it can never get stuck: a hard cap
 * releases the page after 4.5 s, and cached visits finish as soon as the drawing is done.
 * When complete, the drawing retracts and six formwork columns lift to reveal the hero.
 * Once per browser session; never with reduced motion (see the inline script in layout.tsx).
 */

const AXES_X = ["A", "B", "C", "D", "E", "F"];
const AXES_Y = ["1", "2", "3"];

export default function Loader() {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!needsIntro()) {
        finishIntro();
        return;
      }
      lockScroll(true);
      const q = gsap.utils.selector(root);
      const pct = q(".loader__pct")[0];
      const bar = q(".loader__bar-fill")[0];

      /* ── Real loading signals ── */
      const weights = { fonts: 0.3, hero: 0.4, load: 0.3 };
      const done = { fonts: false, hero: false, load: false };
      const real = () => (done.fonts ? weights.fonts : 0) + (done.hero ? weights.hero : 0) + (done.load ? weights.load : 0);
      document.fonts?.ready.then(() => (done.fonts = true)).catch(() => (done.fonts = true));
      if (!document.fonts) done.fonts = true;
      const heroImg = document.querySelector<HTMLImageElement>(".hero__img");
      if (!heroImg || heroImg.complete) done.hero = true;
      else {
        heroImg.addEventListener("load", () => (done.hero = true), { once: true });
        heroImg.addEventListener("error", () => (done.hero = true), { once: true });
      }
      if (document.readyState === "complete") done.load = true;
      else window.addEventListener("load", () => (done.load = true), { once: true });

      /* ── Drafting timeline (runs while loading) ── */
      q(".loader__draw").forEach((l) => {
        const len = (l as unknown as SVGGeometryElement).getTotalLength?.() ?? 400;
        gsap.set(l, { strokeDasharray: len, strokeDashoffset: len });
      });
      gsap.set(q(".loader__axis--v"), { scaleY: 0, transformOrigin: "50% 0%" });
      gsap.set(q(".loader__axis--h"), { scaleX: 0, transformOrigin: "0% 50%" });
      gsap.set(q(".loader__bubble"), { scale: 0, autoAlpha: 0 });
      gsap.set(q(".loader__word span"), { yPercent: 110, rotate: 10 });
      gsap.set(q(".loader__meta > *, .loader__foot > *"), { autoAlpha: 0, y: 12 });
      gsap.set(q(".loader__fill"), { scaleY: 0, transformOrigin: "50% 100%" });

      const draft = gsap.timeline({ defaults: { ease: "nv.inOut" } });
      draft
        .to(q(".loader__axis--v"), { scaleY: 1, duration: 1.1, stagger: 0.06 }, 0)
        .to(q(".loader__axis--h"), { scaleX: 1, duration: 1.1, stagger: 0.08 }, 0.15)
        .to(q(".loader__bubble"), { scale: 1, autoAlpha: 1, duration: 0.6, stagger: 0.04, ease: "back.out(2)" }, 0.5)
        .to(q(".loader__meta > *, .loader__foot > *"), { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.06, ease: "nv.out" }, 0.2)
        .to(q(".loader__draw--ground"), { strokeDashoffset: 0, duration: 0.6 }, 0.25)
        .to(q(".loader__draw--found"), { strokeDashoffset: 0, duration: 0.45 }, 0.55)
        .to(q(".loader__draw--col"), { strokeDashoffset: 0, duration: 0.4, stagger: 0.05 }, 0.75)
        .to(q(".loader__draw--slab"), { strokeDashoffset: 0, duration: 0.4, stagger: 0.07 }, 0.95)
        .to(q(".loader__word span"), { yPercent: 0, rotate: 0, duration: 0.8, stagger: { each: 0.045, from: "center" }, ease: "nv.expo" }, 0.9);

      /* ── Counter: eases towards real progress, gated by elapsed time so it never jumps ── */
      const t0 = performance.now();
      let shown = 0;
      let finished = false;
      const tick = () => {
        const elapsed = (performance.now() - t0) / 1000;
        const cap = Math.min(1, elapsed / 1.0); // the drawing needs ~1 s to read
        const target = elapsed > 4.5 ? 1 : Math.min(real(), cap);
        shown += (target - shown) * 0.15;
        if (target >= 1 && shown > 0.985) shown = 1;
        const v = Math.round(shown * 100);
        if (pct) pct.textContent = String(v).padStart(3, "0");
        if (bar) bar.style.transform = `scaleX(${shown})`;
        gsap.set(q(".loader__fill"), { scaleY: shown });
        if (shown >= 1 && !finished) {
          finished = true;
          gsap.ticker.remove(tick);
          outro();
        }
      };
      gsap.ticker.add(tick);

      /* ── Outro: drawing retracts, formwork columns lift, hero takes over ── */
      const outro = () => {
        const tl = gsap.timeline({
          defaults: { ease: "nv.inOut" },
          onComplete: () => {
            sessionStorage.setItem("nv-intro", "1");
            document.documentElement.classList.remove("intro");
            lockScroll(false);
          },
        });
        tl.to(q(".loader__pct-wrap"), { yPercent: -110, duration: 0.5, ease: "power3.in" }, 0)
          .to(q(".loader__word span"), { yPercent: -110, duration: 0.55, stagger: { each: 0.03, from: "edges" }, ease: "power3.in" }, 0.05)
          .to(q(".loader__meta > *, .loader__foot > *:not(.loader__pct-wrap)"), { autoAlpha: 0, y: -10, duration: 0.4, stagger: 0.03 }, 0)
          .to(q(".loader__bubble"), { scale: 0, autoAlpha: 0, duration: 0.35, stagger: 0.02 }, 0.05)
          .to(q(".loader__axis--v"), { scaleY: 0, transformOrigin: "50% 100%", duration: 0.6, stagger: 0.04 }, 0.1)
          .to(q(".loader__axis--h"), { scaleX: 0, transformOrigin: "100% 50%", duration: 0.6, stagger: 0.05 }, 0.1)
          .to(q(".loader__svg"), { scale: 0.6, autoAlpha: 0, duration: 0.55, ease: "power3.in" }, 0.15)
          .add(() => finishIntro(), 0.3)
          .to(q(".loader__col"), { yPercent: -100, duration: 0.9, stagger: { each: 0.05, from: "center" } }, 0.35)
          .set(root.current, { display: "none" });
      };

      // Skip on click / key — the outro still plays, just sooner
      const skip = () => {
        if (!finished) {
          Object.keys(done).forEach((k) => (done[k as keyof typeof done] = true));
          shown = Math.max(shown, 0.98);
        }
      };
      window.addEventListener("keydown", skip, { once: true });
      root.current?.addEventListener("click", skip, { once: true });
      return () => {
        gsap.ticker.remove(tick);
        window.removeEventListener("keydown", skip);
      };
    },
    { scope: root }
  );

  return (
    <div className="loader" ref={root} aria-hidden="true">
      <div className="loader__cols">
        {Array.from({ length: 6 }).map((_, i) => (
          <span key={i} className="loader__col" />
        ))}
      </div>

      {/* structural axis grid */}
      <div className="loader__axes">
        {AXES_X.map((a, i) => (
          <span key={a} className="loader__axis loader__axis--v" style={{ left: `${10 + i * 16}%` }}>
            <span className="loader__bubble mono">{a}</span>
          </span>
        ))}
        {AXES_Y.map((a, i) => (
          <span key={a} className="loader__axis loader__axis--h" style={{ top: `${22 + i * 28}%` }}>
            <span className="loader__bubble mono">{a}</span>
          </span>
        ))}
      </div>

      <div className="loader__meta mono">
        <span>N.V. Bau · Tiefbau & Gartenbau</span>
        <span>St. Margrethen · Kanton St. Gallen</span>
        <span>47.452° N · 9.637° E</span>
      </div>

      <div className="loader__inner">
        <svg className="loader__svg" viewBox="0 0 240 160" fill="none">
          <rect className="loader__fill" x="96" y="44" width="48" height="96" />
          <path className="loader__draw loader__draw--ground" d="M4 140 H236" />
          <path className="loader__draw loader__draw--found" d="M40 140 V128 H200 V140" />
          <path className="loader__draw loader__draw--col" d="M56 128 V44" />
          <path className="loader__draw loader__draw--col" d="M96 128 V44" />
          <path className="loader__draw loader__draw--col" d="M144 128 V44" />
          <path className="loader__draw loader__draw--col" d="M184 128 V44" />
          <path className="loader__draw loader__draw--slab" d="M44 100 H196" />
          <path className="loader__draw loader__draw--slab" d="M44 72 H196" />
          <path className="loader__draw loader__draw--slab" d="M40 44 H200 V36 H40 Z" />
        </svg>
        <div className="loader__word">
          {"N.V. BAU".split("").map((c, i) => (
            <span key={i} className={c === "." ? "is-dot" : undefined}>
              {c === " " ? " " : c}
            </span>
          ))}
        </div>
      </div>

      <div className="loader__foot mono">
        <span className="loader__status">Bauplan wird geladen</span>
        <span className="loader__bar">
          <span className="loader__bar-fill" />
        </span>
        <span className="loader__pct-wrap">
          <span className="loader__pct">000</span>
          <span className="loader__pct-unit">%</span>
        </span>
      </div>
    </div>
  );
}
