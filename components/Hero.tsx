"use client";

import Image from "next/image";
import { useRef } from "react";
import { gsap, SplitText, useGSAP, MQ } from "@/lib/gsap";
import { introDone } from "@/lib/intro";
import { scrollToId } from "@/lib/scroll";
import { company, telHref } from "@/content/site";
import HeroStructure from "@/components/HeroStructure";

export default function Hero() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(MQ.motion, () => {
        const q = gsap.utils.selector(root);
        const lines = q(".hero__line-inner");
        // Characters for a 3D, per-letter entrance (the line masks stay as the clipping frame)
        const splits = lines.map((l) => SplitText.create(l, { type: "chars", charsClass: "hero__char" }));
        const chars = splits.map((s) => s.chars);

        gsap.set(q(".hero__title"), { perspective: 900 });
        chars.forEach((c, i) =>
          gsap.set(c, i === 2 ? { yPercent: 110, skewX: -18, autoAlpha: 0 } : { yPercent: 115, rotationX: -88, transformOrigin: "50% 100% -40px" })
        );
        // Desktop first visit: the photograph opens like a facade opening (narrow window → slot →
        // full bleed), continuing the loader's centred drawing so intro and hero read as one shot.
        // Everywhere else (phones, repeat visits) the photo is visible at once — it is the LCP
        // element — and only settles in scale (transform/opacity only, compositor-friendly).
        const cinematic =
          window.matchMedia(MQ.desktop).matches && document.documentElement.classList.contains("intro");
        if (cinematic) {
          gsap.set(q(".hero__media"), { clipPath: "inset(40% 44% 36% 44%)" });
          gsap.set(q(".hero__media-inner"), { scale: 1.5 });
          gsap.set(q(".hero__media-shade"), { opacity: 1 });
        } else {
          gsap.set(q(".hero__media-inner"), { scale: 1.12 });
          gsap.set(q(".hero__media-shade"), { opacity: 0.55 });
        }
        gsap.set(q(".hero__grid i"), { scaleY: 0 });
        gsap.set(q(".hero__cross"), { scale: 0, rotate: -90, autoAlpha: 0 });
        gsap.set(q("[data-hero-fade]"), { autoAlpha: 0, y: 24 });
        gsap.set(q(".hero__meta [data-hero-meta]"), { autoAlpha: 0 });
        gsap.set(q(".hero__rule"), { scaleX: 0 });
        gsap.set(q(".hero__cta"), { clipPath: "inset(0% 100% 0% 0%)" });
        root.current?.classList.add("is-ready");

        const tl = gsap.timeline({ paused: true });
        tl.to(q(".hero__grid i"), { scaleY: 1, duration: 1.6, stagger: { each: 0.06, from: "center" }, ease: "nv.inOut" }, 0);
        if (cinematic) {
          tl.to(q(".hero__media"), { clipPath: "inset(6% 44% 6% 44%)", duration: 0.75, ease: "nv.inOut" }, 0)
            .to(q(".hero__media"), { clipPath: "inset(0% 0% 0% 0%)", duration: 1.25, ease: "nv.inOut", clearProps: "clipPath" }, 0.7)
            .to(q(".hero__media-inner"), { scale: 1.08, duration: 2.8, ease: "nv.out" }, 0)
            .to(q(".hero__media-shade"), { opacity: 0, duration: 1.8, ease: "nv.soft" }, 0.5);
        } else {
          tl.to(q(".hero__media-inner"), { scale: 1.04, duration: 2, ease: "nv.out" }, 0).to(
            q(".hero__media-shade"),
            { opacity: 0, duration: 1.2, ease: "nv.soft" },
            0
          );
        }
        tl.to(q(".hero__cross"), { scale: 1, rotate: 0, autoAlpha: 1, duration: 0.9, stagger: 0.08, ease: "back.out(2)" }, 0.9)
          .to(chars[0], { yPercent: 0, rotationX: 0, duration: 1.25, stagger: 0.04, ease: "nv.expo" }, 0.7)
          .to(chars[1], { yPercent: 0, rotationX: 0, duration: 1.25, stagger: 0.04, ease: "nv.expo" }, 0.88)
          .to(chars[2], { yPercent: 0, skewX: 0, autoAlpha: 1, duration: 1.4, stagger: 0.05, ease: "nv.expo" }, 1.05)
          .to(q(".hero__rule"), { scaleX: 1, duration: 1.4, ease: "nv.inOut" }, 1.1);
        q(".hero__meta [data-hero-meta]").forEach((m, i) => {
          const text = m.textContent ?? "";
          tl.set(m, { autoAlpha: 1 }, 1.0 + i * 0.12).to(
            m,
            { duration: 1.1, scrambleText: { text, chars: "0123456789°NVBAU—", speed: 0.7, revealDelay: 0.2 }, ease: "none" },
            1.0 + i * 0.12
          );
        });
        tl.to(q("[data-hero-fade]"), { autoAlpha: 1, y: 0, duration: 1, stagger: 0.08 }, 1.35).to(
          q(".hero__cta"),
          { clipPath: "inset(0% 0% 0% 0%)", duration: 1.1, ease: "nv.inOut", clearProps: "clipPath" },
          1.5
        );

        // Once the letters stand, open the masks so the type can travel through depth on scroll
        tl.add(() => root.current?.classList.add("is-open"));
        introDone.then(() => tl.play());

        // SIGNATURE — leaving the hero, the headline disintegrates towards the viewer:
        // every letter flies forward on its own z-plane and turns, like a model exploding in 3D.
        const deep = window.matchMedia(`${MQ.desktop} and ${MQ.fine}`).matches;
        if (deep) {
          const flight = gsap.timeline({
            scrollTrigger: { trigger: root.current, start: "top top", end: "55% top", scrub: 0.6 },
          });
          chars.flat().forEach((c, i, all) => {
            const centre = Math.abs(i - all.length / 2) / (all.length / 2);
            flight.fromTo(
              c,
              { z: 0, rotationY: 0, opacity: 1 },
              {
                z: gsap.utils.random(260, 720),
                rotationY: gsap.utils.random(-50, 50),
                yPercent: gsap.utils.random(-40, 40),
                opacity: 0,
                ease: "power1.in",
                duration: 1,
                immediateRender: false,
              },
              0.05 + (1 - centre) * 0.12
            );
          });
        }

        // Ambient: crosshair markers breathe slowly once the scene has settled
        q(".hero__cross").forEach((c, i) =>
          gsap.to(c, { y: i % 2 ? 10 : -10, x: i % 2 ? -6 : 6, duration: 4 + i, yoyo: true, repeat: -1, ease: "sine.inOut", delay: 2.5 })
        );

        // Scroll: image recedes into a framed window; the three lines separate at different speeds → depth
        const st = gsap.timeline({
          scrollTrigger: { trigger: root.current, start: "top top", end: "bottom top", scrub: true },
        });
        st.to(q(".hero__media-wrap"), { clipPath: "inset(6% 4% 10% 4%)", ease: "none" }, 0)
          .to(q(".hero__media-wrap"), { yPercent: 18, ease: "none" }, 0)
          .to(q(".hero__media"), { opacity: 0.5, ease: "none" }, 0)
          .to(q(".hero__title"), { yPercent: -30, ease: "none" }, 0)
          .to(q(".hero__line")[0], { xPercent: -9, ease: "none" }, 0)
          .to(q(".hero__line")[1], { xPercent: 7, ease: "none" }, 0)
          .to(q(".hero__line")[2], { xPercent: -4, ease: "none" }, 0)
          .to(q(".hero__crosses"), { yPercent: -40, opacity: 0, ease: "none" }, 0)
          .to(q(".hero__grid"), { yPercent: -14, ease: "none" }, 0)
          .to(q(".hero__bottom, .hero__meta"), { y: -120, opacity: 0, ease: "none" }, 0);

        // Pointer depth (desktop only): image, grid and type drift in different planes
        const fine = window.matchMedia(MQ.fine).matches;
        const el = root.current;
        if (fine && el) {
          const mx = gsap.quickTo(q(".hero__media-inner"), "xPercent", { duration: 1.4, ease: "power3" });
          const my = gsap.quickTo(q(".hero__media-inner"), "yPercent", { duration: 1.4, ease: "power3" });
          const tx = gsap.quickTo(q(".hero__title"), "x", { duration: 1.6, ease: "power3" });
          const ry = gsap.quickTo(q(".hero__title"), "rotationY", { duration: 1.8, ease: "power3" });
          const rx = gsap.quickTo(q(".hero__title"), "rotationX", { duration: 1.8, ease: "power3" });
          const gx = gsap.quickTo(q(".hero__grid"), "x", { duration: 2, ease: "power3" });
          // Letters near the pointer lift and lean towards it, like magnets under the type
          const all = chars.flat();
          const ly = all.map((c) => gsap.quickTo(c, "y", { duration: 0.7, ease: "power3" }));
          const lr = all.map((c) => gsap.quickTo(c, "rotationZ", { duration: 0.9, ease: "power3" }));
          let boxes: DOMRect[] = [];
          const measure = () => (boxes = all.map((c) => c.getBoundingClientRect()));
          const onMove = (e: PointerEvent) => {
            if (!boxes.length || window.scrollY > 40) measure();
            boxes.forEach((r, i) => {
              const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
              const d = Math.hypot(e.clientX - cx, e.clientY - cy);
              const f = Math.max(0, 1 - d / 260);
              ly[i](-f * f * r.height * 0.14);
              lr[i](((e.clientX - cx) / 260) * f * -6);
            });
            const nx = e.clientX / window.innerWidth - 0.5;
            const ny = e.clientY / window.innerHeight - 0.5;
            mx(nx * -2.4);
            my(ny * -2.4);
            tx(nx * 22);
            ry(nx * 6);
            rx(ny * -4);
            gx(nx * -10);
          };
          const onLeave = () => {
            ly.forEach((fn) => fn(0));
            lr.forEach((fn) => fn(0));
          };
          el.addEventListener("pointermove", onMove);
          el.addEventListener("pointerleave", onLeave);
          window.addEventListener("resize", measure);
          return () => {
            el.removeEventListener("pointermove", onMove);
            el.removeEventListener("pointerleave", onLeave);
            window.removeEventListener("resize", measure);
            splits.forEach((s) => s.revert());
          };
        }
        return () => splits.forEach((s) => s.revert());
      });
    },
    { scope: root }
  );

  return (
    <section ref={root} id="top" className="hero" data-guard data-cad data-nav="dark" data-no="00" data-label="Start" aria-labelledby="hero-title">
      <div className="hero__media-wrap">
        <div className="hero__media">
          <div className="hero__media-inner">
            <Image
              src="/images/real/hero-umgebung.jpg"
              alt="Fertige Umgebung mit neuem Rasen vor einem Holzbau, davor das Fahrzeug von N.V. Bau"
              fill
              priority
              sizes="100vw"
              className="hero__img grade"
            />
          </div>
          <div className="hero__shade" />
          <div className="hero__media-shade" />
        </div>
      </div>

      <HeroStructure />

      <div className="hero__grid" aria-hidden="true">
        {Array.from({ length: 7 }).map((_, i) => (
          <i key={i} />
        ))}
      </div>

      <div className="hero__crosses" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className={`hero__cross hero__cross--${i}`} />
        ))}
      </div>

      <div className="hero__content shell">
        <div className="hero__meta mono">
          <span data-hero-meta>(Tiefbau · Gartenbau)</span>
          <span data-hero-meta>
            {company.city} — Kanton {company.canton}
          </span>
          <span data-hero-meta className="hide-sm">
            {company.coordinates}
          </span>
        </div>

        <h1 id="hero-title" className="hero__title">
          <span className="hero__line">
            <span className="hero__line-inner">Gebaut,</span>
          </span>
          <span className="hero__line hero__line--indent">
            <span className="hero__line-inner">um zu</span>
          </span>
          <span className="hero__line">
            <span className="hero__line-inner serif-i">bleiben.</span>
          </span>
        </h1>

        <div className="hero__bottom">
          <span className="hero__rule" aria-hidden="true" />
          <div className="hero__aside">
            <p data-hero-fade>
              Tiefbau und Gartenbau aus {company.city}: Aushub, Werkleitungen, Mauern, Pflästerungen und Gärten – mit dem
              Anspruch, dass jede Fuge und jede Mauer über Jahrzehnte hält.
            </p>
            <div className="hero__actions">
              <a
                href="#kontakt"
                className="btn btn--accent hero__cta"
                data-magnetic="0.25"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToId("kontakt");
                }}
              >
                <span data-magnetic-inner>Offerte anfragen</span>
                <span className="btn__arrow" aria-hidden="true">
                  ↘
                </span>
              </a>
              {company.phone && (
                <a href={telHref(company.phone)} className="hero__call" data-hero-fade aria-label={`Jetzt anrufen: ${company.phone}`}>
                  <span className="hero__call-label mono">Direkt anrufen</span>
                  <span className="hero__call-no">{company.phone}</span>
                </a>
              )}
            </div>
          </div>
          <button
            type="button"
            className="hero__scroll mono"
            data-hero-fade
            onClick={() => scrollToId("haltung")}
            aria-label="Zum nächsten Abschnitt scrollen"
          >
            <span>Scroll</span>
            <span className="hero__scroll-line" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
