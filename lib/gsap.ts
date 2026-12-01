"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { CustomEase } from "gsap/CustomEase";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import { useGSAP } from "@gsap/react";

let registered = false;

if (typeof window !== "undefined" && !registered) {
  gsap.registerPlugin(ScrollTrigger, SplitText, CustomEase, ScrambleTextPlugin, useGSAP);
  // Signature eases of the motion system
  CustomEase.create("nv.out", "0.16, 1, 0.3, 1"); // long, confident deceleration
  CustomEase.create("nv.inOut", "0.76, 0, 0.24, 1"); // architectural wipes
  CustomEase.create("nv.soft", "0.33, 1, 0.68, 1");
  CustomEase.create("nv.snap", "0.87, 0, 0.13, 1"); // hard architectural snap
  CustomEase.create("nv.expo", "0.19, 1, 0.22, 1");
  gsap.defaults({ ease: "nv.out", duration: 1.1 });
  ScrollTrigger.config({ ignoreMobileResize: true });
  registered = true;
}

/** Media query helpers shared by all motion code */
export const MQ = {
  motion: "(prefers-reduced-motion: no-preference)",
  reduced: "(prefers-reduced-motion: reduce)",
  desktop: "(min-width: 900px)",
  fine: "(hover: hover) and (pointer: fine)",
} as const;

export { gsap, ScrollTrigger, SplitText, useGSAP };
