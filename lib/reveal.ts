"use client";

import { gsap, ScrollTrigger, SplitText, MQ } from "@/lib/gsap";

/**
 * NV Bau motion vocabulary — declarative scroll reveals.
 * Inside `scope`, any element with data-reveal="…" animates once when it enters:
 *
 *   up        rise & fade                       blur      settle out of a soft focus
 *   lines     masked lines rise in sequence     words     words lift with a slight blur (motion-blur feel)
 *   chars     masked characters rise + tilt     chars-x   characters slide in from the right
 *   scramble  mono label decodes like a plotter
 *   clip      wipe up from below (image settles in scale)
 *   clip-l    wipe from left        clip-r    wipe from right       clip-c   opens from the centre
 *   clip-d    diagonal architectural cut
 *   rule      hairline draws from the left      rule-v    vertical hairline draws downwards
 *   stagger   direct children rise one after another
 *   stagger-x direct children slide in from the left
 *   pop       small elements scale in with a crisp snap
 *
 * Optional: data-delay="0.2", data-start="top 80%".
 * Must be called inside useGSAP (cleanup is handled by its context).
 */

const CLIPS: Record<string, string> = {
  clip: "inset(100% 0% 0% 0%)",
  "clip-l": "inset(0% 100% 0% 0%)",
  "clip-r": "inset(0% 0% 0% 100%)",
  "clip-c": "inset(50% 50% 50% 50%)",
  "clip-d": "polygon(0% 0%, 0% 0%, 0% 100%, 0% 100%)",
};
const CLIP_OPEN: Record<string, string> = {
  "clip-d": "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)",
};

export function setupReveals(scope: HTMLElement | null) {
  if (!scope) return;
  const mm = gsap.matchMedia();

  mm.add(MQ.motion, () => {
    const els = scope.querySelectorAll<HTMLElement>("[data-reveal]");
    const splits: SplitText[] = [];

    els.forEach((el) => {
      const type = el.dataset.reveal ?? "up";
      const delay = parseFloat(el.dataset.delay ?? "0");
      const st = { trigger: el, start: el.dataset.start ?? "top 88%", toggleActions: "play none none none" } as const;

      switch (type) {
        case "up":
          gsap.from(el, { y: 56, autoAlpha: 0, duration: 1.2, delay, scrollTrigger: st });
          break;
        case "blur":
          gsap.from(el, { autoAlpha: 0, scale: 0.94, y: 30, transformOrigin: "50% 100%", duration: 1.4, delay, scrollTrigger: st });
          break;
        case "stagger":
          gsap.from(el.children, { y: 40, autoAlpha: 0, duration: 1.1, stagger: 0.08, delay, scrollTrigger: st });
          break;
        case "stagger-x":
          gsap.from(el.children, { x: -48, autoAlpha: 0, duration: 1.1, stagger: 0.07, delay, ease: "nv.expo", scrollTrigger: st });
          break;
        case "pop":
          gsap.from(el.children.length ? el.children : el, {
            scale: 0.6,
            autoAlpha: 0,
            duration: 0.8,
            stagger: { each: 0.05, from: "start" },
            ease: "back.out(2)",
            delay,
            scrollTrigger: st,
          });
          break;
        case "hl":
          {
          // SplitText may re-wrap the span, so the stable parent block carries the state
          const host = el.parentElement?.closest<HTMLElement>("p, h2, h3, dd, li") ?? el;
          ScrollTrigger.create({ trigger: host, start: "top 75%", onEnter: () => host.classList.add("hl-on") });
        }
          break;
        case "rule":
          gsap.from(el, { scaleX: 0, transformOrigin: "0% 50%", duration: 1.6, ease: "nv.inOut", delay, scrollTrigger: st });
          break;
        case "rule-v":
          gsap.from(el, { scaleY: 0, transformOrigin: "50% 0%", duration: 1.6, ease: "nv.inOut", delay, scrollTrigger: st });
          break;
        case "scramble": {
          const text = el.textContent ?? "";
          gsap.from(el, { autoAlpha: 0, duration: 0.3, delay, scrollTrigger: st });
          gsap.to(el, {
            duration: Math.min(1.6, 0.4 + text.length * 0.03),
            delay,
            scrambleText: { text, chars: "01NVBAU/—+", speed: 0.6, revealDelay: 0.15 },
            scrollTrigger: st,
          });
          break;
        }
        case "clip":
        case "clip-l":
        case "clip-r":
        case "clip-c":
        case "clip-d": {
          const img = el.querySelector("img");
          const tl = gsap.timeline({ scrollTrigger: { ...st, start: el.dataset.start ?? "top 85%" }, delay });
          tl.fromTo(
            el,
            { clipPath: CLIPS[type] },
            { clipPath: CLIP_OPEN[type] ?? "inset(0% 0% 0% 0%)", duration: type === "clip-c" ? 1.7 : 1.5, ease: "nv.inOut", clearProps: "clipPath" }
          );
          if (img) {
            const fromX = type === "clip-l" ? -8 : type === "clip-r" ? 8 : 0;
            tl.from(img, { scale: 1.35, xPercent: fromX, duration: 2.1, ease: "nv.out" }, 0);
          }
          break;
        }
        case "lines":
        case "words":
        case "chars":
        case "chars-x": {
          const kind = type === "lines" ? "lines" : type === "words" ? "words,lines" : "chars,words,lines";
          const split = SplitText.create(el, {
            type: kind,
            mask: type === "words" ? "lines" : type === "lines" ? "lines" : "lines",
            linesClass: "split-line",
            autoSplit: true,
            onSplit(self) {
              if (type === "lines")
                return gsap.from(self.lines, { yPercent: 110, duration: 1.2, stagger: 0.09, delay, scrollTrigger: st });
              if (type === "words")
                return gsap.from(self.words, {
                  yPercent: 110,
                  rotationX: -70,
                  transformOrigin: "50% 100% -20px",
                  transformPerspective: 600,
                  autoAlpha: 0,
                  duration: 1.15,
                  stagger: 0.03,
                  delay,
                  ease: "nv.expo",
                  scrollTrigger: st,
                });
              if (type === "chars")
                return gsap.from(self.chars, {
                  yPercent: 115,
                  rotate: 8,
                  transformOrigin: "0% 100%",
                  duration: 1.1,
                  stagger: 0.022,
                  delay,
                  ease: "nv.expo",
                  scrollTrigger: st,
                });
              return gsap.from(self.chars, {
                xPercent: 140,
                autoAlpha: 0,
                duration: 1,
                stagger: 0.018,
                delay,
                ease: "nv.expo",
                scrollTrigger: st,
              });
            },
          });
          splits.push(split);
          break;
        }
      }
    });

    return () => splits.forEach((s) => s.revert());
  });
}

/**
 * Scroll-linked parallax for elements with data-parallax="-12" (yPercent over the viewport pass).
 * data-zoom="1.2" additionally scales the element from that value down to 1 while it crosses the screen.
 */
export function setupParallax(scope: HTMLElement | null) {
  if (!scope) return;
  const mm = gsap.matchMedia();
  mm.add(MQ.motion, () => {
    scope.querySelectorAll<HTMLElement>("[data-parallax]").forEach((el) => {
      const amount = parseFloat(el.dataset.parallax ?? "10");
      const zoom = el.dataset.zoom ? parseFloat(el.dataset.zoom) : null;
      gsap.fromTo(
        el,
        { yPercent: -amount, scale: zoom ?? 1 },
        {
          yPercent: amount,
          scale: 1,
          ease: "none",
          scrollTrigger: { trigger: el.parentElement ?? el, start: "top bottom", end: "bottom top", scrub: true },
        }
      );
    });
  });
}
