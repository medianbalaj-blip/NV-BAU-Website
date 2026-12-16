"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { gsap, SplitText, useGSAP, MQ } from "@/lib/gsap";
import { setupReveals } from "@/lib/reveal";
import { company, services, telHref } from "@/content/site";
import { inquiryText, LIMITS, validateInquiry, type Inquiry, type InquiryErrors, type InquiryField } from "@/lib/inquiry";
import Floaters from "@/components/Floaters";
import RotatingBadge from "@/components/RotatingBadge";

type Status =
  | { kind: "idle" | "error" | "ok" | "sending"; msg: string }
  /** Online delivery unavailable: offer mail program + phone explicitly (never pretend success). */
  | { kind: "fallback"; msg: string; mailto: string | null };

const FIELD_ID: Record<InquiryField, string> = {
  name: "f-name",
  email: "f-email",
  phone: "f-phone",
  place: "f-place",
  message: "f-msg",
  consent: "f-consent",
};
const ORDER: InquiryField[] = ["name", "email", "phone", "place", "message", "consent"];

export default function Contact() {
  const root = useRef<HTMLElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const startedAt = useRef(0);
  const [topics, setTopics] = useState<string[]>([]);
  const [errors, setErrors] = useState<InquiryErrors>({});
  const [status, setStatus] = useState<Status>({ kind: "idle", msg: "" });

  // Spam heuristic: the server ignores forms submitted within seconds of page load.
  useEffect(() => {
    startedAt.current = Date.now();
  }, []);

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

  /** Move focus to the first invalid field and give tactile feedback. */
  const flagInvalid = (form: HTMLFormElement, errs: InquiryErrors) => {
    const first = ORDER.find((f) => errs[f]);
    if (first) document.getElementById(FIELD_ID[first])?.focus();
    if (window.matchMedia(MQ.motion).matches) {
      // invalid fields shake like a level bubble settling
      ORDER.filter((f) => errs[f]).forEach((f) => {
        const field = form.querySelector(`#${FIELD_ID[f]}`)?.closest(".field, .consent");
        if (field) gsap.fromTo(field, { x: 0 }, { keyframes: { x: [0, -10, 9, -6, 4, -2, 0] }, duration: 0.6, ease: "none" });
      });
    }
  };

  /** Clear a field's error as soon as the visitor corrects it. */
  const onInput = (e: React.FormEvent<HTMLFormElement>) => {
    const name = (e.target as HTMLInputElement).name as InquiryField;
    if (errors[name])
      setErrors((cur) => {
        const next = { ...cur };
        delete next[name];
        return next;
      });
  };

  const mailtoFor = (data: Inquiry) =>
    company.email
      ? `mailto:${company.email}?subject=${encodeURIComponent(`Anfrage über ${company.website} – ${data.name}`)}&body=${encodeURIComponent(inquiryText(data))}`
      : null;

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (status.kind === "sending") return;
    const form = e.currentTarget;
    const fd = new FormData(form);
    const data: Inquiry = {
      name: String(fd.get("name") ?? "").trim(),
      email: String(fd.get("email") ?? "").trim(),
      phone: String(fd.get("phone") ?? "").trim(),
      place: String(fd.get("place") ?? "").trim(),
      message: String(fd.get("message") ?? "").trim(),
      topics,
      consent: fd.get("consent") === "on",
    };

    const errs = validateInquiry(data);
    setErrors(errs);
    if (Object.keys(errs).length) {
      setStatus({ kind: "error", msg: "Bitte prüfen Sie die markierten Felder." });
      flagInvalid(form, errs);
      return;
    }

    setStatus({ kind: "sending", msg: "Ihre Anfrage wird gesendet …" });
    try {
      const res = await fetch("/api/anfrage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, website: fd.get("website") ?? "", startedAt: startedAt.current }),
      });
      const json: { ok?: boolean; error?: string; fields?: InquiryErrors } = await res.json().catch(() => ({}));
      if (res.ok && json.ok) {
        form.reset();
        setTopics([]);
        setStatus({ kind: "ok", msg: "Vielen Dank! Ihre Anfrage ist bei uns angekommen – wir melden uns so bald wie möglich bei Ihnen." });
      } else if (res.status === 422 && json.fields) {
        setErrors(json.fields);
        setStatus({ kind: "error", msg: "Bitte prüfen Sie die markierten Felder." });
        flagInvalid(form, json.fields);
      } else if (res.status === 429) {
        setStatus({ kind: "error", msg: "Zu viele Anfragen in kurzer Zeit. Bitte versuchen Sie es in ein paar Minuten erneut oder rufen Sie uns an." });
      } else {
        setStatus({ kind: "fallback", msg: "Die Online-Übermittlung ist gerade nicht verfügbar. Ihre Angaben bleiben erhalten – senden Sie sie per E-Mail oder rufen Sie uns an.", mailto: mailtoFor(data) });
      }
    } catch {
      setStatus({ kind: "fallback", msg: "Keine Verbindung. Ihre Angaben bleiben erhalten – senden Sie sie per E-Mail oder rufen Sie uns an.", mailto: mailtoFor(data) });
    }
  };

  /** aria wiring for a field's error message */
  const err = (f: InquiryField) =>
    errors[f] ? { "aria-invalid": true as const, "aria-describedby": `${FIELD_ID[f]}-err` } : {};
  const errMsg = (f: InquiryField) =>
    errors[f] ? (
      <p id={`${FIELD_ID[f]}-err`} className="field__error">
        {errors[f]}
      </p>
    ) : null;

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
                    <a className="link" href={telHref(company.phone)}>
                      {company.phone}
                    </a>
                  ) : (
                    <span className="placeholder">[Telefonnummer folgt]</span>
                  )}
                </dd>
              </div>
            </dl>
          </div>

          <form id="anfrage-form" className="form" onSubmit={onSubmit} onInput={onInput} noValidate data-reveal="stagger" data-delay="0.15">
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
              <div className={`field ${errors.name ? "is-invalid" : ""}`}>
                <input id="f-name" name="name" type="text" autoComplete="name" required maxLength={LIMITS.name} placeholder=" " {...err("name")} />
                <label htmlFor="f-name">Name *</label>
                {errMsg("name")}
              </div>
              <div className={`field ${errors.email ? "is-invalid" : ""}`}>
                <input id="f-email" name="email" type="email" inputMode="email" autoComplete="email" required maxLength={LIMITS.email} placeholder=" " {...err("email")} />
                <label htmlFor="f-email">E-Mail *</label>
                {errMsg("email")}
              </div>
            </div>
            <div className="form__row">
              <div className={`field ${errors.phone ? "is-invalid" : ""}`}>
                <input id="f-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={LIMITS.phone} placeholder=" " {...err("phone")} />
                <label htmlFor="f-phone">Telefon (für Rückfragen)</label>
                {errMsg("phone")}
              </div>
              <div className={`field ${errors.place ? "is-invalid" : ""}`}>
                <input id="f-place" name="place" type="text" autoComplete="address-level2" maxLength={LIMITS.place} placeholder=" " {...err("place")} />
                <label htmlFor="f-place">PLZ / Ort der Arbeiten</label>
                {errMsg("place")}
              </div>
            </div>
            <div className={`field ${errors.message ? "is-invalid" : ""}`}>
              <textarea id="f-msg" name="message" rows={4} required maxLength={LIMITS.message} placeholder=" " {...err("message")} />
              <label htmlFor="f-msg">Ihr Vorhaben *</label>
              {errMsg("message")}
            </div>

            <div className={`consent ${errors.consent ? "is-invalid" : ""}`}>
              <input id="f-consent" name="consent" type="checkbox" required {...err("consent")} />
              <label htmlFor="f-consent">
                Ich bin einverstanden, dass meine Angaben zur Bearbeitung der Anfrage verwendet werden (
                <Link href="/datenschutz" className="link">
                  Datenschutz
                </Link>
                ). *
              </label>
              {errMsg("consent")}
            </div>

            {/* Honeypot: invisible to people, tempting for bots. */}
            <div className="hp" aria-hidden="true">
              <label htmlFor="f-website">Website</label>
              <input id="f-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
            </div>

            <div className="form__foot">
              <p className="form__hint mono">* Pflichtfelder</p>
              <button ref={btn} type="submit" className="submit" data-cursor="Senden" disabled={status.kind === "sending"} aria-busy={status.kind === "sending"}>
                <span className="submit__label" data-text={status.kind === "sending" ? "Wird gesendet …" : "Anfrage senden"}>
                  <span>{status.kind === "sending" ? "Wird gesendet …" : "Anfrage senden"}</span>
                </span>
                <span className="submit__icon" aria-hidden="true">
                  →
                </span>
              </button>
            </div>
            {/* One persistent live region: only its content changes, so screen readers announce every update. */}
            <div className={`form__status form__status--${status.kind}`} role="status" aria-live="polite">
              {status.msg && <p>{status.msg}</p>}
              {status.kind === "fallback" && (
                <p className="form__fallback">
                  {status.mailto && (
                    <a className="btn btn--sm btn--light" href={status.mailto}>
                      Per E-Mail senden
                    </a>
                  )}
                  {company.phone && (
                    <a className="btn btn--sm btn--light" href={telHref(company.phone)}>
                      {company.phone} anrufen
                    </a>
                  )}
                </p>
              )}
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
