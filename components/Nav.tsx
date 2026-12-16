"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { gsap, ScrollTrigger, useGSAP, MQ } from "@/lib/gsap";
import { introDone } from "@/lib/intro";
import { lockScroll, scrollToId } from "@/lib/scroll";
import { company, nav, projects, services, telHref } from "@/content/site";

/** One real project photo per menu entry (same order as `nav`). */
const menuImages = [
  services[0].image,
  projects[0].image,
  "/images/real/bagger-blocksteine.jpg",
  "/images/region/rheintal-bodensee.jpg",
  "/images/real/umgebung-rasen-fahrzeug.jpg",
];

function RollText({ children }: { children: string }) {
  return (
    <span className="roll" data-text={children}>
      <span>{children}</span>
    </span>
  );
}

export default function Nav() {
  const header = useRef<HTMLElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const menuTl = useRef<gsap.core.Timeline | null>(null);
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [active, setActive] = useState({ no: "00", label: "Start" });
  const [hoverIdx, setHoverIdx] = useState(0);

  /* ── Header entrance, hide-on-scroll, progress, theme + active section ── */
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MQ.motion, () => {
        gsap.set(".header__row > *", { yPercent: -120, autoAlpha: 0 });
        introDone.then(() =>
          gsap.to(".header__row > *", { yPercent: 0, autoAlpha: 1, duration: 1.1, stagger: 0.06, delay: 0.9 })
        );
      });

      gsap.to(".header__progress", {
        scaleX: 1,
        ease: "none",
        scrollTrigger: { start: 0, end: "max", scrub: 0.3, refreshPriority: -1 },
      });

      // Hide while scrolling down, reveal when scrolling up
      ScrollTrigger.create({
        start: "top -120",
        end: "max",
        refreshPriority: -1,
        onUpdate: (self) => {
          header.current?.classList.toggle("is-hidden", self.direction === 1 && self.scroll() > 400);
          header.current?.classList.toggle("is-scrolled", self.scroll() > 40);
        },
      });

      // Adapt to section backgrounds & show the active chapter
      document.querySelectorAll<HTMLElement>("[data-nav]").forEach((sec) => {
        ScrollTrigger.create({
          trigger: sec,
          start: "top 36px",
          end: "bottom 36px",
          refreshPriority: -1,
          onToggle: (self) => {
            if (!self.isActive) return;
            setTheme((sec.dataset.nav as "dark" | "light") ?? "dark");
            if (sec.dataset.no) setActive({ no: sec.dataset.no, label: sec.dataset.label ?? "" });
          },
        });
      });
    },
    { scope: header }
  );

  /* ── Menu choreography ── */
  useGSAP(
    () => {
      const q = gsap.utils.selector(menu);
      const tl = gsap.timeline({ paused: true, defaults: { ease: "nv.inOut" } });
      // Formwork columns rise to build the menu surface, then the content is set onto it
      tl.set(menu.current, { visibility: "visible", clipPath: "inset(0% 0% 0% 0%)" })
        .fromTo(q(".menu__panel"), { scaleY: 0 }, { scaleY: 1, transformOrigin: "50% 100%", duration: 0.75, stagger: { each: 0.06, from: "start" }, ease: "nv.inOut" }, 0)
        .fromTo(q(".menu__lines i"), { scaleY: 0 }, { scaleY: 1, duration: 1.2, stagger: 0.05, ease: "nv.inOut" }, 0.3)
        .fromTo(q(".menu__link-inner"), { yPercent: 110, rotation: 4 }, { yPercent: 0, rotation: 0, duration: 0.9, stagger: 0.06, ease: "nv.expo" }, 0.45)
        .fromTo(q(".menu__link"), { x: -40 }, { x: 0, duration: 1.1, stagger: 0.06, ease: "nv.expo" }, 0.45)
        .fromTo(q(".menu__no"), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.6, stagger: 0.05 }, 0.55)
        .fromTo(q(".menu__media"), { clipPath: "inset(100% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 1 }, 0.3)
        .fromTo(q(".menu__media-img"), { scale: 1.3 }, { scale: 1, duration: 1.4, ease: "nv.out" }, 0.3)
        .fromTo(q(".menu__foot > *"), { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, stagger: 0.06, duration: 0.7, ease: "nv.out" }, 0.6);
      menuTl.current = tl;
    },
    { scope: menu }
  );

  const toggle = useCallback((next?: boolean) => {
    setOpen((prev) => {
      const value = next ?? !prev;
      const tl = menuTl.current;
      const reduced = window.matchMedia(MQ.reduced).matches;
      if (tl) {
        if (value) {
          tl.timeScale(1).play();
          if (reduced) tl.progress(1);
        } else {
          tl.timeScale(1.6).reverse();
          if (reduced) tl.progress(0);
        }
      }
      lockScroll(value);
      return value;
    });
  }, []);

  // Escape to close + focus handling
  useEffect(() => {
    if (!open) return;
    const first = menu.current?.querySelector<HTMLElement>(".menu__link");
    const t = window.setTimeout(() => first?.focus(), 350);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        toggle(false);
        menuBtn.current?.focus();
      }
      if (e.key === "Tab" && menu.current) {
        const f = Array.from(menu.current.querySelectorAll<HTMLElement>("a, button")).concat(menuBtn.current ? [menuBtn.current] : []);
        const i = f.indexOf(document.activeElement as HTMLElement);
        if (e.shiftKey && i <= 0) {
          e.preventDefault();
          f[f.length - 1]?.focus();
        } else if (!e.shiftKey && i === f.length - 1) {
          e.preventDefault();
          f[0]?.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, toggle]);

  const go = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    if (open) {
      toggle(false);
      window.setTimeout(() => scrollToId(id), 420);
    } else scrollToId(id);
  };

  return (
    <>
      <header ref={header} className={`header header--${open ? "menu" : theme}`}>
        <div className="header__row">
          <a href="#top" className="wordmark" onClick={go("top")} aria-label={`${company.name} – zum Seitenanfang`} data-cursor="hide">
            <span className="wordmark__nv">N.V.</span>
            <span className="wordmark__bau">Bau</span>
          </a>

          <div className="header__chapter mono" aria-hidden="true">
            <span className="header__chapter-no" key={active.no}>
              {active.no}
            </span>
            <span className="header__chapter-line" />
            <span className="header__chapter-label" key={active.label}>
              {active.label}
            </span>
          </div>

          <nav className="header__nav" aria-label="Hauptnavigation">
            <ul>
              {nav.filter((n) => n.id !== "kontakt").map((n) => (
                <li key={n.id}>
                  <a href={`#${n.id}`} onClick={go(n.id)} data-magnetic="0.25">
                    <RollText>{n.label}</RollText>
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="header__actions">
            <a href="#kontakt" className="btn btn--sm btn--accent header__cta" onClick={go("kontakt")} data-magnetic="0.3">
              <span className="btn__dot" aria-hidden="true" />
              <RollText>Anfrage</RollText>
            </a>
            <button
              ref={menuBtn}
              type="button"
              className={`burger ${open ? "is-open" : ""}`}
              data-magnetic="0.35"
              aria-expanded={open}
              aria-controls="site-menu"
              onClick={() => toggle()}
            >
              <span className="burger__label mono" data-scramble>{open ? "Schliessen" : "Menü"}</span>
              <span className="burger__icon" aria-hidden="true">
                <span />
                <span />
              </span>
            </button>
          </div>
        </div>
        <span className="header__progress" aria-hidden="true" />
      </header>

      <div
        id="site-menu"
        ref={menu}
        className="menu"
        role="dialog"
        aria-modal="true"
        aria-label="Menü"
        aria-hidden={!open}
        inert={!open}
      >
        <div className="menu__panels" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className="menu__panel" />
          ))}
        </div>
        <div className="menu__lines" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <i key={i} />
          ))}
        </div>
        <div className="menu__grid">
          <nav className="menu__nav" aria-label="Menü">
            <ol>
              {nav.map((n, i) => (
                <li key={n.id} onMouseEnter={() => setHoverIdx(i)} onFocus={() => setHoverIdx(i)}>
                  <a className="menu__link" href={`#${n.id}`} onClick={go(n.id)}>
                    <span className="menu__no mono">{String(i + 1).padStart(2, "0")}</span>
                    <span className="menu__link-mask">
                      <span className="menu__link-inner" data-text={n.label}>
                        <span>{n.label}</span>
                      </span>
                    </span>
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <div className="menu__media" aria-hidden="true">
            {menuImages.map((src, i) => (
              <div key={src} className={`menu__media-img ${i === hoverIdx ? "is-active" : ""}`}>
                <Image src={src} alt="" fill sizes="40vw" className="grade" />
              </div>
            ))}
            <span className="menu__media-caption mono">
              {String(hoverIdx + 1).padStart(2, "0")} — {nav[hoverIdx].label}
            </span>
          </div>
        </div>
        <div className="menu__foot mono">
          <span>{company.name}</span>
          <span>
            {company.street}, {company.zip} {company.city}
          </span>
          {company.phone ? (
            <a className="link" href={telHref(company.phone)}>
              {company.phone}
            </a>
          ) : (
            <span>{`Kanton ${company.canton} · Schweiz`}</span>
          )}
        </div>
      </div>
    </>
  );
}
