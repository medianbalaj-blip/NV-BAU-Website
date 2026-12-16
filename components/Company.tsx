"use client";

import Image from "next/image";
import { useRef } from "react";
import { gsap, useGSAP, MQ } from "@/lib/gsap";
import { setupParallax, setupReveals } from "@/lib/reveal";
import { company, telHref } from "@/content/site";
import SectionGrid from "@/components/SectionGrid";

/** Company data as printed on the business card (see content/site.ts). */
const facts: { k: string; v: string; href?: string }[] = [
  { k: "Firma", v: company.name },
  { k: "Kontakt", v: company.contact },
  { k: "Adresse", v: `${company.street}, ${company.zip} ${company.city}` },
  { k: "Region", v: `${company.region} · Kanton ${company.canton}` },
  ...(company.phone ? [{ k: "Telefon", v: company.phone, href: telHref(company.phone) }] : []),
  ...(company.email ? [{ k: "E-Mail", v: company.email, href: `mailto:${company.email}` }] : []),
  { k: "Tätigkeit", v: "Tiefbau · Gartenbau" },
];

export default function Company() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      setupReveals(root.current);
      setupParallax(root.current);
      const mm = gsap.matchMedia();
      mm.add(MQ.motion, () => {
        const rows = gsap.utils.toArray<HTMLElement>(".facts__row");
        const ftl = gsap.timeline({ scrollTrigger: { trigger: ".facts", start: "top 82%", toggleActions: "play none none none" } });
        rows.forEach((row, i) => {
          const dd = row.querySelector("dd")!;
          const tgt = dd.querySelector<HTMLElement>("a") ?? dd; // keep links intact while scrambling
          const text = tgt.textContent ?? "";
          ftl
            .from(row, { "--rule": 0, duration: 1.2, ease: "nv.inOut" }, i * 0.09)
            .from(row.querySelector("dt"), { x: -20, autoAlpha: 0, duration: 0.8 }, i * 0.09 + 0.1)
            .fromTo(dd, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2 }, i * 0.09 + 0.2)
            .to(tgt, { duration: 0.9, scrambleText: { text, chars: "0123456789.-ABCDEFGHNUV@", speed: 0.8, revealDelay: 0.2 }, ease: "none" }, i * 0.09 + 0.2);
        });
        // Outline word slowly fills with stone as the section is read
        gsap.fromTo(".company__big", { "--fill": "0%" }, { "--fill": "100%", ease: "none", scrollTrigger: { trigger: root.current, start: "top 70%", end: "bottom 40%", scrub: true } });
        gsap.fromTo(
          ".company__logo-plate",
          { rotationY: -85, transformPerspective: 900, transformOrigin: "0% 50%" },
          { rotationY: 0, duration: 1.6, ease: "elastic.out(1, 0.75)", scrollTrigger: { trigger: ".company__logo", start: "top 88%", toggleActions: "play none none none" } }
        );
        gsap.to(".company__logo-plate", { y: -8, rotate: 0.6, duration: 3.2, yoyo: true, repeat: -1, ease: "sine.inOut" });
        gsap.fromTo(
          ".company__big",
          { xPercent: 6 },
          { xPercent: -12, ease: "none", scrollTrigger: { trigger: root.current, start: "top bottom", end: "bottom top", scrub: true } }
        );
      });
    },
    { scope: root }
  );

  return (
    <section ref={root} id="unternehmen" className="company section section--dark" data-panel data-nav="dark" data-spotlight data-no="07" data-label="Über uns" aria-labelledby="company-title">
      <SectionGrid tone="dark" cols={8} />
      <p className="company__big" aria-hidden="true">
        Rheintal
      </p>
      <div className="shell company__grid">
        <figure className="company__media">
          <div className="company__frame" data-reveal="clip-d" data-tilt="3">
            <div className="company__parallax" data-parallax="8" data-zoom="1.18">
              <Image src="/images/region/rheintal-bodensee.jpg" alt="Luftbild des St. Galler Rheintals mit dem Bodensee im Hintergrund" fill sizes="(min-width: 900px) 46vw, 92vw" className="grade" />
            </div>
          </div>
          <figcaption className="caption mono" data-reveal="scramble">Rheintal &amp; Bodensee — Foto: Asurnipal, CC BY-SA 4.0, Wikimedia Commons (zugeschnitten)</figcaption>
        </figure>

        <div className="company__copy">
          <span className="eyebrow mono" data-reveal="scramble">
            (07) — Unternehmen
          </span>
          <h2 id="company-title" className="display company__title" data-reveal="chars-x" data-drift="3">
            Zuhause <span className="serif-i">im</span> Rheintal.
          </h2>
          <p className="company__lead" data-reveal="words" data-delay="0.2">
            N.V. Bau ist ein Tief- und Gartenbauunternehmen aus {company.city}, zwischen Rhein und Bodensee. Direkte Wege,
            klare Absprachen und ein <span className="hl" data-reveal="hl">hoher Anspruch</span> an die Ausführung prägen unsere Arbeit.
          </p>

          <dl className="facts">
            {facts.map((f) => (
              <div key={f.k} className="facts__row">
                <dt className="mono">{f.k}</dt>
                <dd>{f.href ? <a className="link" href={f.href}>{f.v}</a> : f.v}</dd>
              </div>
            ))}
          </dl>

          <div className="company__logo" data-reveal="blur">
            <div className="company__logo-plate">
              <Image src="/brand/nv-bau-logo-trimmed.png" alt={`Logo ${company.name}`} width={1369} height={647} sizes="260px" />
            </div>
            <span className="mono caption">Unser Zeichen</span>
          </div>
        </div>
      </div>
    </section>
  );
}
