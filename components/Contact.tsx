"use client";

import { useRef, useState } from "react";
import { gsap, SplitText, useGSAP, MQ } from "@/lib/gsap";
import { setupReveals } from "@/lib/reveal";
import { company, services } from "@/content/site";
import Floaters from "@/components/Floaters";
import RotatingBadge from "@/components/RotatingBadge";

type Status = { kind: "idle" | "error" | "ok" | "info"; msg: string };

export default function Contact() {
  const root = useRef<HTMLElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const [topics, setTopics] = useState<string[]>([]);
  const [status, setStatus] = useState<Status>({ kind: "idle", msg: "" });

  useGSAP(
    () => {
      setupReveals(root.current);
      const mm = gsap.matchMedia();
      mm.add(MQ.motion, () => {
        // SIGNATURE — "Bauen wir": the letters lie scattered like building parts on site and are
        // assembled into the word as you scroll towards them (scrubbed, fully reversible).
        const first = root.current?.querySelector<HTMLElement>(".contact__word:first-child .contact__word-inner");
        const split = first ? SplitText.create(first, { type: "chars", charsClass: "contact__char" }) : null;
        if (split) {
          const vw = window.innerWidth;
          gsap.fromTo(
            split.chars,
            {
              x: () => gsap.utils.random(-vw * 0.28, vw * 0.28),
              y: () => gsap.utils.random(-140, 220),
              rotation: () => gsap.utils.random(-75, 75),
              opacity: 0,
            },
            {
              x: 0,
              y: 0,
              rotation: 0,
              opacity: 1,
              ease: "power3.out",
              stagger: { each: 0.04, from: "random" },
              scrollTrigger: { trigger: ".contact__headline", start: "top 100%", end: "top 40%", scrub: 0.8 },
            }
          );
        }
        gsap.from(".contact__word--indent .contact__word-inner", {
          yPercent: 110,
          rotate: 3,
          duration: 1.4,
          scrollTrigger: { trigger: ".contact__headline", start: "top 55%", toggleActions: "play none none none" },
        });
        const path = root.current?.querySelector<SVGPathElement>(".contact__underline path");
        if (path) {
          const len = path.getTotalLength();
          gsap.fromTo(path, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 1.6, delay: 0.7, ease: "nv.inOut", scrollTrigger: { trigger: ".contact__headline", start: "top 55%", toggleActions: "play none none none" } });
        }
        // Headline leans gently with scroll velocity-free parallax: the two lines slide apart
        gsap.fromTo(".contact__word:first-child .contact__word-inner", { xPercent: -4 }, { xPercent: 2, ease: "none", scrollTrigger: { trigger: ".contact__headline", start: "top bottom", end: "bottom top", scrub: true } });
        gsap.fromTo(".contact__word--indent .contact__word-inner", { xPercent: 5 }, { xPercent: -3, ease: "none", scrollTrigger: { trigger: ".contact__headline", start: "top bottom", end: "bottom top", scrub: true } });
        return () => split?.revert();
      });
      // Magnetic submit button (desktop, fine pointer only)
      mm.add(`${MQ.motion} and ${MQ.fine}`, () => {
        const el = btn.current;
        if (!el) return;
        const xTo = gsap.quickTo(el, "x", { duration: 0.6, ease: "elastic.out(1, 0.5)" });
        const yTo = gsap.quickTo(el, "y", { duration: 0.6, ease: "elastic.out(1, 0.5)" });
        const move = (e: PointerEvent) => {
          const r = el.getBoundingClientRect();
          xTo((e.clientX - (r.left + r.width / 2)) * 0.25);
          yTo((e.clientY - (r.top + r.height / 2)) * 0.35);
        };
        const leave = () => {
          xTo(0);
          yTo(0);
        };
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerleave", leave);
        return () => {
          el.removeEventListener("pointermove", move);
          el.removeEventListener("pointerleave", leave);
        };
      });
    },
    { scope: root }
  );

  const toggleTopic = (t: string) => setTopics((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!form.checkValidity()) {
      form.reportValidity();
      setStatus({ kind: "error", msg: "Bitte füllen Sie die markierten Felder aus." });
      // tactile feedback: invalid fields shake like a level bubble settling
      if (window.matchMedia(MQ.motion).matches)
        form.querySelectorAll<HTMLElement>(":invalid").forEach((el) => {
          const field = el.closest(".field");
          if (field) gsap.fromTo(field, { x: 0 }, { keyframes: { x: [0, -10, 9, -6, 4, -2, 0] }, duration: 0.6, ease: "none" });
        });
      gsap.fromTo(btn.current, { rotation: 0 }, { keyframes: { rotation: [0, -2, 2, -1, 0] }, duration: 0.5, ease: "none" });
      return;
    }
    const data = new FormData(form);
    const body = [
      `Name: ${data.get("name")}`,
      `E-Mail: ${data.get("email")}`,
      data.get("phone") ? `Telefon: ${data.get("phone")}` : "",
      topics.length ? `Bereich: ${topics.join(", ")}` : "",
      "",
      String(data.get("message") ?? ""),
    ]
      .filter((l) => l !== null)
      .join("\n");

    if (company.email) {
      const subject = `Anfrage über nvbau.ch – ${data.get("name")}`;
      window.location.href = `mailto:${company.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      setStatus({ kind: "ok", msg: "Ihr E-Mail-Programm wurde geöffnet. Vielen Dank für Ihre Anfrage." });
    } else {
      if (btn.current) {
        const icon = btn.current.querySelector(".submit__icon");
        gsap.fromTo(icon, { rotation: 0, scale: 1 }, { rotation: 360, scale: 1.15, duration: 0.8, ease: "back.out(2)", yoyo: true, repeat: 1 });
      }
      setStatus({
        kind: "info",
        msg: `Die Online-Anfrage wird in Kürze freigeschaltet. Bis dahin erreichen Sie uns per Post: ${company.name}, ${company.street}, ${company.zip} ${company.city}.`,
      });
    }
  };

  return (
    <section ref={root} id="kontakt" className="contact section section--light" data-panel data-nav="light" data-no="08" data-label="Kontakt" aria-labelledby="contact-title">
      <Floaters set="a" tone="light" />
      <div className="shell">
        <header className="section-head">
          <span className="eyebrow mono" data-reveal="scramble">
            (08) — Kontakt
          </span>
          <span className="section-head__rule" data-reveal="rule" />
          <span className="eyebrow mono section-head__meta" data-reveal="scramble" data-delay="0.3">
            Anfragen & Offerten
          </span>
        </header>

        <h2 id="contact-title" className="contact__headline">
          <span className="contact__word">
            <span className="contact__word-inner">Bauen wir</span>
          </span>
          <span className="contact__word contact__word--indent">
            <span className="contact__word-inner serif-i">
              zusammen.
              <svg className="contact__underline" viewBox="0 0 400 24" preserveAspectRatio="none" aria-hidden="true">
                <path d="M2 16 C 80 6, 160 4, 240 10 S 360 18, 398 8" />
              </svg>
            </span>
          </span>
        </h2>

        <div className="contact__grid">
          <div className="contact__info">
            <RotatingBadge />
            <p className="contact__lead" data-reveal="words">
              Erzählen Sie uns von Ihrem Vorhaben – ob Aushub, Werkleitungen, Gartengestaltung oder Pflästerung. Wir melden uns mit einer <span className="hl" data-reveal="hl">ersten</span>{" "}
              Einschätzung bei Ihnen.
            </p>

            <dl className="contact__details" data-reveal="stagger-x" data-delay="0.2">
              <div>
                <dt className="mono">Adresse</dt>
                <dd>
                  {company.name} · {company.contact}
                  <br />
                  {company.street}
                  <br />
                  {company.zip} {company.city}
                </dd>
              </div>
              <div>
                <dt className="mono">E-Mail</dt>
                <dd>
                  {company.email ? (
                    <a className="link" href={`mailto:${company.email}`}>
                      {company.email}
                    </a>
                  ) : (
                    <span className="placeholder">[E-Mail-Adresse folgt]</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="mono">Telefon</dt>
                <dd>
                  {company.phone ? (
                    <a className="link" href={`tel:${company.phone.replace(/\s/g, "")}`}>
                      {company.phone}
                    </a>
                  ) : (
                    <span className="placeholder">[Telefonnummer folgt]</span>
                  )}
                </dd>
              </div>
            </dl>
          </div>

          <form id="anfrage-form" className="form" onSubmit={onSubmit} noValidate data-reveal="stagger" data-delay="0.15">
            <fieldset className="form__chips">
              <legend className="mono">Worum geht es?</legend>
              <div className="chips" data-reveal="pop" data-delay="0.4">
                {services.map((s) => {
                  const label = s.title.replace("­", "");
                  const on = topics.includes(label);
                  return (
                    <button key={s.id} type="button" className={`chip ${on ? "is-on" : ""}`} aria-pressed={on} onClick={() => toggleTopic(label)}>
                      {label}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="form__row">
              <div className="field">
                <input id="f-name" name="name" type="text" autoComplete="name" required placeholder=" " />
                <label htmlFor="f-name">Name *</label>
              </div>
              <div className="field">
                <input id="f-email" name="email" type="email" autoComplete="email" required placeholder=" " />
                <label htmlFor="f-email">E-Mail *</label>
              </div>
            </div>
            <div className="field">
              <input id="f-phone" name="phone" type="tel" autoComplete="tel" placeholder=" " />
              <label htmlFor="f-phone">Telefon (optional)</label>
            </div>
            <div className="field">
              <textarea id="f-msg" name="message" rows={4} required placeholder=" " />
              <label htmlFor="f-msg">Ihr Vorhaben *</label>
            </div>

            <div className="form__foot">
              <p className="form__hint mono">* Pflichtfelder</p>
              <button ref={btn} type="submit" className="submit" data-cursor="Senden">
                <span className="submit__label" data-text="Anfrage senden">
                  <span>Anfrage senden</span>
                </span>
                <span className="submit__icon" aria-hidden="true">
                  →
                </span>
              </button>
            </div>
            <p key={status.msg} className={`form__status form__status--${status.kind}`} role="status" aria-live="polite">
              {status.msg}
            </p>
          </form>
        </div>
      </div>
    </section>
  );
}
