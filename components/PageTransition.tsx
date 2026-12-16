"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { gsap, MQ } from "@/lib/gsap";

const LABELS: Record<string, string> = { "/": "Startseite", "/impressum": "Impressum", "/datenschutz": "Datenschutz" };

/**
 * Cinematic route transitions: four concrete-coloured columns rise to cover the page,
 * the route changes underneath, then the columns lift away. Hash links are left alone.
 */
export default function PageTransition() {
  const root = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const pending = useRef(false);
  const failsafe = useRef<number | undefined>(undefined);

  /** Lift the cover immediately (no animation) — used if navigation stalls or the user goes back/forward. */
  const reset = () => {
    window.clearTimeout(failsafe.current);
    pending.current = false;
    const q = gsap.utils.selector(root);
    gsap.killTweensOf([q(".pt__col"), q(".pt__label")]);
    gsap.set(q(".pt__col"), { yPercent: 100 });
    gsap.set(root.current, { visibility: "hidden" });
  };

  // Back/forward bypasses the click handler: never leave the cover up
  useEffect(() => {
    const onPop = () => pending.current && reset();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Intercept internal route links
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement).closest<HTMLAnchorElement>("a[href]");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname) return;
      if (!window.matchMedia(MQ.motion).matches || pending.current) return;
      e.preventDefault();
      const q = gsap.utils.selector(root);
      if (label.current) label.current.textContent = LABELS[url.pathname] ?? "";
      pending.current = true;
      gsap
        .timeline()
        .set(root.current, { visibility: "visible" })
        .fromTo(q(".pt__col"), { yPercent: 100 }, { yPercent: 0, duration: 0.75, stagger: 0.06, ease: "nv.inOut" })
        .fromTo(q(".pt__label"), { yPercent: 110 }, { yPercent: 0, duration: 0.6, ease: "nv.out" }, 0.45)
        .add(() => {
          router.push(url.pathname + url.search + url.hash);
          // If the new route never renders (network error, aborted navigation), uncover the page anyway.
          failsafe.current = window.setTimeout(reset, 4000);
        });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [router]);

  // Reveal once the new route has rendered
  useEffect(() => {
    if (!pending.current) return;
    pending.current = false;
    window.clearTimeout(failsafe.current);
    window.scrollTo(0, 0);
    const q = gsap.utils.selector(root);
    gsap
      .timeline({ delay: 0.15 })
      .to(q(".pt__label"), { yPercent: -110, duration: 0.5, ease: "nv.inOut" })
      .to(q(".pt__col"), { yPercent: -100, duration: 0.8, stagger: 0.06, ease: "nv.inOut" }, 0.15)
      .set(root.current, { visibility: "hidden" });
  }, [pathname]);

  return (
    <div ref={root} className="pt" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className="pt__col" />
      ))}
      <span className="pt__label-mask">
        <span ref={label} className="pt__label" />
      </span>
    </div>
  );
}
