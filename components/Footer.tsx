"use client";

import Link from "next/link";
import { useRef } from "react";
import { gsap, useGSAP, MQ } from "@/lib/gsap";
import { scrollToId } from "@/lib/scroll";
import { company, nav } from "@/content/site";
import SectionGrid from "@/components/SectionGrid";

export default function Footer({ minimal = false }: { minimal?: boolean }) {
  const root = useRef<HTMLElement>(null);
  const year = new Date().getFullYear();

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MQ.motion, () => {
        // On the home page (desktop) the footer sits *behind* the page and is uncovered as the
        // contact section lifts away — so its animations are driven by the contact section's exit.
        const reveal = !minimal && window.matchMedia("(min-width: 900px) and (min-height: 760px)").matches && document.getElementById("kontakt");
        const markST = reveal
          ? { trigger: "#kontakt", start: "bottom bottom", end: "bottom 15%", scrub: 0.6 }
          : { trigger: ".footer__mark", start: "top bottom", end: "bottom bottom", scrub: 0.6 };
        const colST = reveal ? { trigger: "#kontakt", start: "bottom 85%", toggleActions: "play none none none" } : { trigger: ".footer__grid", start: "top 90%", toggleActions: "play none none none" };
        if (reveal) {
          gsap.fromTo(".footer > .shell", { yPercent: 18, scale: 0.94, transformOrigin: "50% 100%" }, { yPercent: 0, scale: 1, ease: "none", scrollTrigger: { trigger: "#kontakt", start: "bottom bottom", end: "bottom top", scrub: true } });
        }
        // The wordmark is erected letter by letter like storeys — tied to the last stretch of scroll
        gsap.fromTo(
          ".footer__mark span",
          { yPercent: 100, scaleY: 0.6, transformOrigin: "50% 100%" },
          {
            yPercent: 0,
            scaleY: 1,
            ease: "power2.out",
            stagger: { each: 0.08, from: "edges" },
            scrollTrigger: markST,
          }
        );
        gsap.from(".footer__col", {
          y: 40,
          autoAlpha: 0,
          stagger: 0.1,
          duration: 1.1,
          scrollTrigger: colST,
        });
        gsap.from(".footer__base", { "--rule": 0, duration: 1.6, ease: "nv.inOut", scrollTrigger: reveal ? { trigger: "#kontakt", start: "bottom 40%", toggleActions: "play none none none" } : { trigger: ".footer__base", start: "top 98%", toggleActions: "play none none none" } });
      });
      // The wordmark letters lift towards the pointer — a last playful moment
      mm.add(`${MQ.motion} and ${MQ.fine}`, () => {
        const mark = root.current?.querySelector<HTMLElement>(".footer__mark");
        if (!mark) return;
        const letters = gsap.utils.toArray<HTMLElement>(".footer__mark span", mark);
        const setters = letters.map((l) => gsap.quickTo(l, "y", { duration: 0.7, ease: "power3" }));
        const move = (e: PointerEvent) => {
          letters.forEach((l, i) => {
            const r = l.getBoundingClientRect();
            const d = Math.abs(e.clientX - (r.left + r.width / 2));
            const f = Math.max(0, 1 - d / (window.innerWidth * 0.22));
            setters[i](-f * r.height * 0.16);
          });
        };
        const leave = () => setters.forEach((s) => s(0));
        mark.addEventListener("pointermove", move);
        mark.addEventListener("pointerleave", leave);
        return () => {
          mark.removeEventListener("pointermove", move);
          mark.removeEventListener("pointerleave", leave);
        };
      });
    },
    { scope: root }
  );

  return (
    <footer ref={root} className={`footer ${minimal ? "" : "footer--reveal"}`} data-nav="dark" data-spotlight>
      <SectionGrid tone="dark" cols={8} />
      <div className="shell">
        {!minimal && (
          <div className="footer__grid">
            <div className="footer__col">
              <span className="footer__label mono">Navigation</span>
              <ul>
                {nav.map((n) => (
                  <li key={n.id}>
                    <a href={`#${n.id}`} className="link">
                      {n.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            <div className="footer__col">
              <span className="footer__label mono">Adresse</span>
              <address>
                {company.name}
                <br />
                {company.street}
                <br />
                {company.zip} {company.city}
                <br />
                Kanton {company.canton}, {company.country}
                {company.phone && (
                  <>
                    <br />
                    <a className="link" href={`tel:${company.phone.replace(/\s/g, "")}`}>
                      {company.phone}
                    </a>
                  </>
                )}
                {company.email && (
                  <>
                    <br />
                    <a className="link" href={`mailto:${company.email}`}>
                      {company.email}
                    </a>
                  </>
                )}
              </address>
            </div>
            <div className="footer__col">
              <span className="footer__label mono">Rechtliches</span>
              <ul>
                <li>
                  <Link href="/impressum" className="link">
                    Impressum
                  </Link>
                </li>
                <li>
                  <Link href="/datenschutz" className="link">
                    Datenschutz
                  </Link>
                </li>
              </ul>
            </div>
            <div className="footer__col footer__col--end">
              <button type="button" className="footer__top mono" onClick={() => scrollToId("top")} data-magnetic="0.4">
                <span>Nach oben</span>
                <span aria-hidden="true" className="footer__top-arrow">↑</span>
              </button>
            </div>
          </div>
        )}

        <p className="footer__mark" aria-label={company.wordmark}>
          {"N.V.BAU".split("").map((c, i) => (
            <span key={i} aria-hidden="true" className={c === "." ? "is-dot" : undefined}>
              {c}
            </span>
          ))}
        </p>

        <div className="footer__base mono">
          <span>
            © {year} {company.name}
          </span>
          <span>
            {company.city} · {company.cantonShort} · CH
          </span>
          <span>Fotos: N.V. Bau · ergänzend Unsplash & Wikimedia Commons</span>
        </div>
      </div>
    </footer>
  );
}
