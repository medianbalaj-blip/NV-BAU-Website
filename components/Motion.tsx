"use client";

import { useEffect } from "react";
import { gsap, ScrollTrigger, MQ } from "@/lib/gsap";

/**
 * Global interaction layer (desktop/fine pointer only, never with reduced motion):
 *
 *  [data-magnetic="0.3"]   element is pulled towards the pointer; [data-magnetic-inner] moves further (parallax inside)
 *  [data-tilt="6"]         3D tilt towards the pointer with a moving light sheen
 *  [data-scramble]         text decodes on hover
 *  [data-velocity="y|x"]   reacts to scroll speed with a subtle skew (a restrained "motion blur")
 *  .btn, .chip, .submit…   click ripple from the exact press point
 */
export default function Motion() {
  useEffect(() => {
    const motionOK = window.matchMedia(MQ.motion).matches;
    if (!motionOK) return;
    const fine = window.matchMedia(MQ.fine).matches;
    const cleanups: (() => void)[] = [];

    /* ── Velocity skew ── */
    const skewEls = gsap.utils.toArray<HTMLElement>("[data-velocity]");
    if (skewEls.length && window.innerWidth >= 900) {
      const setters = skewEls.map((el) => ({
        el,
        axis: el.dataset.velocity === "x" ? "skewX" : "skewY",
        to: gsap.quickTo(el, el.dataset.velocity === "x" ? "skewX" : "skewY", { duration: 0.6, ease: "power3" }),
      }));
      const clamp = gsap.utils.clamp(-5, 5);
      let idle: number | undefined;
      const st = ScrollTrigger.create({
        start: 0,
        end: "max",
        onUpdate: (self) => {
          const v = clamp(self.getVelocity() / -380);
          setters.forEach((s) => s.to(s.axis === "skewX" ? v * 1.4 : v));
          window.clearTimeout(idle);
          idle = window.setTimeout(() => setters.forEach((s) => s.to(0)), 120);
        },
      });
      cleanups.push(() => {
        st.kill();
        window.clearTimeout(idle);
      });
    }

    /* ── Section panels: each chapter rises as a slightly inset panel and widens to full bleed ── */
    const panelTweens = gsap.utils.toArray<HTMLElement>("[data-panel]").map((sec) => {
      const inset = window.innerWidth < 900 ? 3 : 4.5;
      return gsap.fromTo(
        sec,
        { clipPath: `inset(0% ${inset}% 0% ${inset}%)` },
        {
          clipPath: "inset(0% 0% 0% 0%)",
          ease: "none",
          scrollTrigger: { trigger: sec, start: "top bottom", end: "top 35%", scrub: 0.4 },
        }
      );
    });
    cleanups.push(() => panelTweens.forEach((t) => t.revert()));

    /* ── …and as a chapter leaves, its content tilts back into depth while the next one arrives ── */
    if (window.innerWidth >= 900) {
      const recede = gsap.utils.toArray<HTMLElement>("[data-panel]:not(#kontakt):not(#haltung) > .shell").map((shell) =>
        gsap.fromTo(
          shell,
          { rotationX: 0, scale: 1, opacity: 1, transformPerspective: 1400, transformOrigin: "50% 100%" },
          {
            rotationX: 7,
            scale: 0.93,
            opacity: 0.3,
            ease: "power1.in",
            scrollTrigger: { trigger: shell.parentElement, start: "bottom 70%", end: "bottom top", scrub: true },
          }
        )
      );
      cleanups.push(() => recede.forEach((t) => t.revert()));
    }

    /* ── Floating drafting marks: each on its own depth plane, rotating with scroll ── */
    const floatTweens: gsap.core.Animation[] = [];
    gsap.utils.toArray<HTMLElement>("[data-float]").forEach((el, i) => {
      const speed = parseFloat(el.dataset.float || "0");
      const rot = parseFloat(el.dataset.rot || "0");
      const host = el.closest("section, footer") ?? el.parentElement!;
      floatTweens.push(
        gsap.fromTo(
          el,
          { yPercent: -speed * 4, rotation: 0 },
          { yPercent: speed * 4, rotation: rot, ease: "none", scrollTrigger: { trigger: host, start: "top bottom", end: "bottom top", scrub: 0.8 } }
        ),
        gsap.to(el, { x: i % 2 ? 12 : -12, duration: 3 + (i % 4), yoyo: true, repeat: -1, ease: "sine.inOut" }),
        gsap.from(el, { scale: 0, autoAlpha: 0, duration: 1.2, ease: "back.out(2)", scrollTrigger: { trigger: host, start: "top 75%", toggleActions: "play none none none" }, delay: i * 0.05 })
      );
    });
    cleanups.push(() => floatTweens.forEach((t) => t.revert()));

    /* ── Section column grids: draw in, drift, then keep a slow pulse running ── */
    const gridTweens = gsap.utils.toArray<HTMLElement>("[data-sgrid]").flatMap((g) => {
      const lines = g.querySelectorAll(".sgrid__line");
      return [
        gsap.fromTo(lines, { scaleY: 0 }, { scaleY: 1, transformOrigin: "50% 0%", duration: 1.8, ease: "nv.inOut", stagger: { each: 0.08, from: "center" }, scrollTrigger: { trigger: g.parentElement, start: "top 85%", toggleActions: "play none none none" } }),
        gsap.fromTo(g, { yPercent: -4 }, { yPercent: 4, ease: "none", scrollTrigger: { trigger: g.parentElement, start: "top bottom", end: "bottom top", scrub: true } }),
      ];
    });
    cleanups.push(() => gridTweens.forEach((t) => t.revert()));

    /* ── Display headlines drift sideways while they cross the screen (kinetic type) ── */
    const driftTweens = gsap.utils.toArray<HTMLElement>("[data-drift]").map((el, i) =>
      gsap.fromTo(
        el,
        { xPercent: (i % 2 ? -1 : 1) * parseFloat(el.dataset.drift || "4") },
        { xPercent: (i % 2 ? 1 : -1) * parseFloat(el.dataset.drift || "4"), ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true } }
      )
    );
    cleanups.push(() => driftTweens.forEach((t) => t.revert()));

    /* ── Spotlight: in dark chapters the cursor uncovers a hidden blueprint grid ── */
    if (fine) {
      gsap.utils.toArray<HTMLElement>("[data-spotlight]").forEach((sec) => {
        const sx = gsap.quickTo(sec, "--sx", { duration: 0.6, ease: "power3" });
        const sy = gsap.quickTo(sec, "--sy", { duration: 0.6, ease: "power3" });
        const move = (e: PointerEvent) => {
          const r = sec.getBoundingClientRect();
          sx(e.clientX - r.left);
          sy(e.clientY - r.top);
          sec.classList.add("is-lit");
        };
        const leave = () => sec.classList.remove("is-lit");
        sec.addEventListener("pointermove", move);
        sec.addEventListener("pointerleave", leave);
        cleanups.push(() => {
          sec.removeEventListener("pointermove", move);
          sec.removeEventListener("pointerleave", leave);
        });
      });
    }

    /* ── Mono labels decode on hover (eyebrows, captions, data labels) ── */
    document.querySelectorAll<HTMLElement>(".eyebrow, .caption, .facts__row dt, .slot__data dt, .footer__label, .layer__tag, .service__kicker").forEach((el) => {
      if (!el.children.length) el.setAttribute("data-scramble", "");
    });

    /* ── Images lean towards the cursor (subtle inner parallax) ── */
    if (fine) {
      gsap.utils.toArray<HTMLElement>(".step__media, .company__frame, .intro__frame").forEach((frame) => {
        const img = frame.querySelector("img");
        if (!img) return;
        const xTo = gsap.quickTo(img, "xPercent", { duration: 1.2, ease: "power3" });
        const yTo = gsap.quickTo(img, "yPercent", { duration: 1.2, ease: "power3" });
        const move = (e: PointerEvent) => {
          const r = frame.getBoundingClientRect();
          xTo(((e.clientX - r.left) / r.width - 0.5) * -5);
          yTo(((e.clientY - r.top) / r.height - 0.5) * -5);
        };
        const leave = () => {
          xTo(0);
          yTo(0);
        };
        frame.addEventListener("pointermove", move);
        frame.addEventListener("pointerleave", leave);
        cleanups.push(() => {
          frame.removeEventListener("pointermove", move);
          frame.removeEventListener("pointerleave", leave);
        });
      });
    }

    /* ── Click ripple (all pointers) ── */
    const onDown = (e: PointerEvent) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>(".btn, .chip, .submit, .burger, .footer__top, .menu__link");
      if (!t) return;
      const r = t.getBoundingClientRect();
      const dot = document.createElement("span");
      dot.className = "ripple";
      dot.style.left = `${e.clientX - r.left}px`;
      dot.style.top = `${e.clientY - r.top}px`;
      t.appendChild(dot);
      gsap.fromTo(
        dot,
        { scale: 0, opacity: 0.55 },
        { scale: Math.max(r.width, r.height) / 6, opacity: 0, duration: 0.9, ease: "nv.out", onComplete: () => dot.remove() }
      );
    };
    document.addEventListener("pointerdown", onDown);
    cleanups.push(() => document.removeEventListener("pointerdown", onDown));

    if (fine) {
      /* ── Magnetic ── */
      gsap.utils.toArray<HTMLElement>("[data-magnetic]").forEach((el) => {
        const strength = parseFloat(el.dataset.magnetic || "0.3");
        const inner = el.querySelector<HTMLElement>("[data-magnetic-inner]");
        const xTo = gsap.quickTo(el, "x", { duration: 0.8, ease: "elastic.out(1, 0.45)" });
        const yTo = gsap.quickTo(el, "y", { duration: 0.8, ease: "elastic.out(1, 0.45)" });
        const ixTo = inner ? gsap.quickTo(inner, "x", { duration: 0.8, ease: "elastic.out(1, 0.45)" }) : null;
        const iyTo = inner ? gsap.quickTo(inner, "y", { duration: 0.8, ease: "elastic.out(1, 0.45)" }) : null;
        const move = (e: PointerEvent) => {
          const r = el.getBoundingClientRect();
          const dx = e.clientX - (r.left + r.width / 2);
          const dy = e.clientY - (r.top + r.height / 2);
          xTo(dx * strength);
          yTo(dy * strength);
          ixTo?.(dx * strength * 0.6);
          iyTo?.(dy * strength * 0.6);
        };
        const leave = () => {
          xTo(0);
          yTo(0);
          ixTo?.(0);
          iyTo?.(0);
        };
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerleave", leave);
        cleanups.push(() => {
          el.removeEventListener("pointermove", move);
          el.removeEventListener("pointerleave", leave);
        });
      });

      /* ── 3D tilt with sheen ── */
      gsap.utils.toArray<HTMLElement>("[data-tilt]").forEach((el) => {
        const max = parseFloat(el.dataset.tilt || "6");
        gsap.set(el, { transformPerspective: 1100 });
        const rx = gsap.quickTo(el, "rotationX", { duration: 0.9, ease: "power3" });
        const ry = gsap.quickTo(el, "rotationY", { duration: 0.9, ease: "power3" });
        const move = (e: PointerEvent) => {
          const r = el.getBoundingClientRect();
          const px = (e.clientX - r.left) / r.width;
          const py = (e.clientY - r.top) / r.height;
          ry((px - 0.5) * max * 2);
          rx((0.5 - py) * max * 2);
          el.style.setProperty("--mx", `${px * 100}%`);
          el.style.setProperty("--my", `${py * 100}%`);
        };
        const leave = () => {
          rx(0);
          ry(0);
        };
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerleave", leave);
        cleanups.push(() => {
          el.removeEventListener("pointermove", move);
          el.removeEventListener("pointerleave", leave);
        });
      });

      /* ── Scramble on hover ── */
      const onEnter = (e: Event) => {
        const el = (e.target as HTMLElement).closest<HTMLElement>("[data-scramble]");
        if (!el || gsap.isTweening(el)) return;
        const text = el.dataset.scrambleText ?? el.textContent ?? "";
        el.dataset.scrambleText = text;
        gsap.to(el, { duration: 0.6, scrambleText: { text, chars: "NVBAU01/+", speed: 0.8 }, ease: "none" });
      };
      document.addEventListener("pointerover", onEnter);
      cleanups.push(() => document.removeEventListener("pointerover", onEnter));
    }

    return () => cleanups.forEach((c) => c());
  }, []);

  return null;
}
