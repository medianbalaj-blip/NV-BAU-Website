import * as THREE from "three";
import { Lensflare, LensflareElement } from "three/examples/jsm/objects/Lensflare.js";

/**
 * Shared «cinema» toolkit for the 3D films:
 *  - CinemaShader: final grade (split toning, S-curve), vignette, edge aberration, film grain,
 *    screen-space sun shafts, a light sweep for chapter changes and the «plan → reality» reveal
 *  - CLOUDS_GLSL: procedural clouds for the sky domes (fbm), lit by the sun
 *  - makeLensflare, makeDotTexture, spring (critically damped camera), createGrass (shader grass)
 */

type Keep = <T extends { dispose: () => void }>(d: T) => T;

export const CinemaShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uReveal: { value: 1 },
    uSweep: { value: 0 },
    uGrain: { value: 0.045 },
    uVig: { value: 0.32 },
    uDusk: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uSun: { value: new THREE.Vector2(0.5, 0.5) },
    uRays: { value: 0 },
    uAberr: { value: 1 },
    uSharp: { value: 0.25 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse;
uniform float uTime, uReveal, uSweep, uGrain, uVig, uDusk, uRays, uAberr, uSharp;
uniform vec2 uRes, uSun;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 uv = vUv, c = uv - 0.5;
  float r2 = dot(c, c);
  vec2 off = c * r2 * 0.014 * uAberr;
  vec3 col = vec3(texture2D(tDiffuse, uv + off).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - off).b);
  // unsharp mask: crisper edges after AA / bloom / focus blur
  if (uSharp > 0.0) {
    vec2 px = 1.0 / uRes;
    vec3 nb = texture2D(tDiffuse, uv + vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, uv - vec2(px.x, 0.0)).rgb
            + texture2D(tDiffuse, uv + vec2(0.0, px.y)).rgb + texture2D(tDiffuse, uv - vec2(0.0, px.y)).rgb;
    col = clamp(col + (col - nb * 0.25) * uSharp, 0.0, 1.0);
  }
  // sun shafts: march towards the sun and gather the brightest pixels
  if (uRays > 0.001) {
    vec2 dir = (uSun - uv) / 30.0;
    vec2 tc = uv;
    float decay = 1.0;
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 30; i++) {
      tc += dir;
      vec3 s = texture2D(tDiffuse, clamp(tc, 0.001, 0.999)).rgb;
      float b = max(dot(s, vec3(0.3, 0.59, 0.11)) - 0.9, 0.0) * 4.0; // only the sun and its glare, never bright surfaces
      acc += s * b * decay;
      decay *= 0.95;
    }
    col += acc * uRays * mix(vec3(1.0, 0.95, 0.85), vec3(1.0, 0.72, 0.45), uDusk) * 0.12;
  }
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.22);
  vec3 shadowT = vec3(0.94, 1.0, 1.06);
  vec3 highT = mix(vec3(1.04, 1.0, 0.95), vec3(1.1, 0.98, 0.88), uDusk);
  col *= mix(shadowT, highT, smoothstep(0.12, 0.85, l));
  col *= 1.0 - uVig * smoothstep(0.12, 0.72, r2 * 1.7);
  if (uSweep > 0.001 && uSweep < 0.999) {
    float band = uv.x * 0.8 + uv.y * 0.45 - (uSweep * 2.4 - 0.7);
    col += vec3(1.0, 0.96, 0.9) * exp(-band * band * 70.0) * (1.0 - uSweep) * 0.16;
  }
  if (uReveal < 0.999) {
    vec2 a = c * vec2(uRes.x / uRes.y, 1.0);
    float d = length(a), rad = uReveal * 1.3;
    vec3 bp = vec3(0.04, 0.07, 0.06) + vec3(0.17, 0.83, 0.5) * smoothstep(0.25, 0.95, l) * 0.75;
    vec2 g = fract(uv * uRes / 28.0);
    bp += vec3(0.09, 0.5, 0.3) * min(step(g.x, 0.035) + step(g.y, 0.035), 1.0) * 0.3;
    col = mix(col, bp, smoothstep(rad - 0.12, rad, d));
    col += vec3(0.3, 1.0, 0.6) * exp(-pow((d - rad) * 22.0, 2.0)) * 0.35 * (1.0 - uReveal);
  }
  col += (hash(uv * uRes + fract(uTime * 7.0) * 113.0) - 0.5) * uGrain;
  gl_FragColor = vec4(col, 1.0);
}`,
};

/** GLSL: fbm clouds. Needs uniforms uCloudT, uCloudAmt, uCloudLight and variables d (dir), c (colour), horizon, sunDir, sunCol. */
export const CLOUDS_UNIFORMS = "uniform float uCloudT; uniform float uCloudAmt; uniform float uCloudLight;\n";
export const CLOUDS_FUNCS = `
float cHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cHash(i), cHash(i + vec2(1.0, 0.0)), f.x), mix(cHash(i + vec2(0.0, 1.0)), cHash(i + vec2(1.0, 1.0)), f.x), f.y); }
float cFbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * cNoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return v; }
`;
export const CLOUDS_APPLY = `
  if (d.y > 0.0 && uCloudAmt > 0.001) {
    vec2 cp = d.xz / (d.y + 0.12) * 0.85 + vec2(uCloudT * 0.006, uCloudT * 0.0022);
    float n = cFbm(cp * 1.35);
    float cov = smoothstep(0.44, 0.66, n) * smoothstep(0.0, 0.18, d.y);
    float sunAmt2 = pow(max(dot(d, normalize(sunDir)), 0.0), 5.0);
    vec3 cc = mix(horizon * 1.08, vec3(1.0, 0.985, 0.96) * 1.4, smoothstep(0.0, 0.5, d.y));
    cc = mix(cc, sunCol * 1.3 + horizon * 0.35, sunAmt2 * 0.65);
    cc *= 0.72 + 0.28 * smoothstep(0.44, 0.85, n); // darker cloud bases, bright tops
    c = mix(c, cc * uCloudLight, cov * uCloudAmt);
  }
`;

export function makeDotTexture(keep: Keep) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.45, "rgba(255,255,255,0.55)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return keep(new THREE.CanvasTexture(c));
}

export function makeLensflare(keep: Keep) {
  const glow = (size: number, stops: [number, string][]) => {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d")!;
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(([o, col]) => gr.addColorStop(o, col));
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
    return keep(new THREE.CanvasTexture(c));
  };
  const main = glow(256, [[0, "rgba(255,250,235,1)"], [0.18, "rgba(255,226,170,0.55)"], [1, "rgba(255,200,140,0)"]]);
  const ring = glow(128, [[0, "rgba(255,255,255,0)"], [0.62, "rgba(255,235,200,0)"], [0.78, "rgba(255,235,200,0.35)"], [1, "rgba(255,235,200,0)"]]);
  const dot = glow(64, [[0, "rgba(220,240,255,0.55)"], [1, "rgba(220,240,255,0)"]]);
  const flare = new Lensflare();
  flare.addElement(new LensflareElement(main, 420, 0, new THREE.Color(0xffe2b5)));
  flare.addElement(new LensflareElement(dot, 50, 0.45));
  flare.addElement(new LensflareElement(ring, 130, 0.62));
  flare.addElement(new LensflareElement(dot, 80, 0.8));
  flare.addElement(new LensflareElement(ring, 220, 1.0));
  return flare;
}

/** critically damped spring (implicit Euler): smooth, momentum, no overshoot */
export function spring(pos: THREE.Vector3, vel: THREE.Vector3, tgt: THREE.Vector3, w: number, dt: number) {
  const f = 1 + 2 * dt * w, hoo = dt * w * w, hhoo = dt * hoo, inv = 1 / (f + hhoo);
  const nx = (pos.x * f + vel.x * dt + tgt.x * hhoo) * inv;
  const ny = (pos.y * f + vel.y * dt + tgt.y * hhoo) * inv;
  const nz = (pos.z * f + vel.z * dt + tgt.z * hhoo) * inv;
  vel.set((vel.x + (tgt.x - pos.x) * hoo) * inv, (vel.y + (tgt.y - pos.y) * hoo) * inv, (vel.z + (tgt.z - pos.z) * hoo) * inv);
  pos.set(nx, ny, nz);
}

/** sun position on screen (uv) and how strongly its shafts should show */
const tmpV = new THREE.Vector3();
export function sunOnScreen(camera: THREE.Camera, sunDir: THREE.Vector3, out: THREE.Vector2) {
  tmpV.copy(camera.position).addScaledVector(sunDir, 1000).project(camera);
  out.set(tmpV.x * 0.5 + 0.5, tmpV.y * 0.5 + 0.5);
  if (tmpV.z > 1) return 0;
  const m = Math.max(Math.abs(tmpV.x), Math.abs(tmpV.y));
  return Math.max(0, Math.min(1, (1.6 - m) / 0.7));
}

/**
 * Shader grass: blades scattered over rectangles, swaying in the wind, growing with `uGrow`.
 * Returns the mesh and its uniforms (uTime, uGrow).
 */
export function createGrass(keep: Keep, rand: () => number, o: { count: number; rects: [number, number, number, number][]; exclude?: (x: number, z: number) => boolean; clip?: THREE.Plane[] }) {
  const bg = new THREE.BufferGeometry();
  bg.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.32, 0.5, 0, 0.32, 0.5, 0, 0, 1, 0], 3));
  bg.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 0.5, 1, 0.5, 0.5, 1], 2));
  bg.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0.3, 1, 0, 0.3, 1, 0, 0.3, 1, 0, 0.3, 1, 0, 0.3, 1], 3));
  bg.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  keep(bg);
  const uni = { uTime: { value: 0 }, uGrow: { value: 1 } };
  const mat = keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide }));
  if (o.clip) mat.clippingPlanes = o.clip;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader =
      "uniform float uTime; uniform float uGrow; attribute float aRnd; varying float vH; varying float vShade;\n" +
      sh.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
{
  vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
  float g = smoothstep(aRnd * 0.5, aRnd * 0.5 + 0.5, uGrow);
  transformed.y *= g;
  transformed.x *= step(0.001, g);
  float t = uv.y;
  float gust = 0.6 + 0.4 * sin(uTime * 0.4 + ip.x * 0.05);
  float wind = (sin(uTime * 1.8 + ip.x * 0.55 + ip.z * 0.35) * 0.09 + sin(uTime * 3.3 + ip.z * 1.4 + aRnd * 6.0) * 0.035) * gust;
  transformed.z += (wind + (aRnd - 0.5) * 0.25) * t * t * 0.55;
  vH = t;
  vShade = 0.85 + aRnd * 0.3;
}`
      );
    sh.fragmentShader =
      "varying float vH; varying float vShade;\n" +
      sh.fragmentShader.replace(
        "vec4 diffuseColor = vec4( diffuse, opacity );",
        "vec4 diffuseColor = vec4( mix(vec3(0.13, 0.24, 0.06), vec3(0.5, 0.66, 0.24), vH) * vShade, opacity );"
      );
  };
  mat.customProgramCacheKey = () => "grass-generic";
  const area = o.rects.reduce((a, r) => a + (r[1] - r[0]) * (r[3] - r[2]), 0);
  const mesh = new THREE.InstancedMesh(bg, mat, o.count);
  const rnd = new Float32Array(o.count);
  const m4 = new THREE.Matrix4();
  let i = 0, guard = 0;
  while (i < o.count && guard++ < o.count * 4) {
    let pick = rand() * area, r = o.rects[0];
    for (const q of o.rects) {
      const a = (q[1] - q[0]) * (q[3] - q[2]);
      if (pick <= a) {
        r = q;
        break;
      }
      pick -= a;
    }
    const x = r[0] + rand() * (r[1] - r[0]), z = r[2] + rand() * (r[3] - r[2]);
    if (o.exclude?.(x, z)) continue;
    mesh.setMatrixAt(i, m4.makeScale(0.022 + rand() * 0.012, 0.13 + rand() * 0.11, 1).setPosition(x, 0.06, z));
    rnd[i] = rand();
    i++;
  }
  mesh.count = i;
  bg.setAttribute("aRnd", new THREE.InstancedBufferAttribute(rnd, 1));
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return { mesh, uniforms: uni };
}

/* ── «Modell» style: the whole scene as an architectural clay model ───────────
 * Every standard material is re-tinted in place (so animated opacities, clipping and shader
 * mods keep working): neutral warm white clay, soft sage for planting, pale teal water,
 * and only the brand/accent colours (N.V. green, orange, yellow) stay saturated.
 * set("real") restores the original look exactly. */
export type StyleMode = "clay" | "real";
const avgCanvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
function averageColor(tex: THREE.Texture): THREE.Color | null {
  const img = tex.image as CanvasImageSource | undefined;
  if (!img || !avgCanvas) return null;
  try {
    avgCanvas.width = avgCanvas.height = 8;
    const g = avgCanvas.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, 8, 8);
    const d = g.getImageData(0, 0, 8, 8).data;
    let r = 0, gr = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) {
      r += d[i];
      gr += d[i + 1];
      b += d[i + 2];
    }
    const n = d.length / 4;
    const c = new THREE.Color();
    if (tex.colorSpace === THREE.SRGBColorSpace) c.setRGB(r / n / 255, gr / n / 255, b / n / 255, THREE.SRGBColorSpace);
    else c.setRGB(r / n / 255, gr / n / 255, b / n / 255);
    return c;
  } catch {
    return null;
  }
}
export function createStyle(root: THREE.Object3D) {
  type Saved = { color: THREE.Color; map: THREE.Texture | null; roughness: number; metalness: number; env: number; keepMap: boolean };
  const mats = new Map<THREE.MeshStandardMaterial, Saved>();
  root.traverse((o) => {
    if (o instanceof THREE.Points || o instanceof THREE.Line) return;
    const m = (o as THREE.Mesh).material;
    if (!m) return;
    (Array.isArray(m) ? m : [m]).forEach((mt) => {
      if (!(mt instanceof THREE.MeshStandardMaterial) || mats.has(mt)) return;
      mats.set(mt, { color: mt.color.clone(), map: mt.map, roughness: mt.roughness, metalness: mt.metalness, env: mt.envMapIntensity, keepMap: !!mt.userData.keepMap });
      // the real colour of a textured material lives in its map: average it once
      if (mt.map && !mt.userData.keepMap) mt.userData.mapAvg = averageColor(mt.map);
    });
  });
  const hsl = { h: 0, s: 0, l: 0 };
  // colourful model palette: every material keeps its hue, saturation is lifted, values are evened out
  const clayColor = (c: THREE.Color, out: THREE.Color) => {
    c.getHSL(hsl);
    if (hsl.s > 0.6 && hsl.l > 0.2 && hsl.l < 0.75) return out.setHSL(hsl.h, Math.min(1, hsl.s * 1.05), Math.min(0.55, Math.max(0.34, hsl.l))); // strong accents stay vivid (machine yellow, N.V. green, orange)
    const l = Math.min(0.82, Math.max(0.36, 0.36 + hsl.l * 0.55));
    if (hsl.h > 0.17 && hsl.h < 0.45 && hsl.s > 0.12) return out.setHSL(0.3, 0.48, 0.46 + (hsl.l - 0.5) * 0.2); // planting: fresh green
    if (hsl.h > 0.47 && hsl.h < 0.58 && hsl.s > 0.3) return out.setHSL(0.52, 0.6, 0.6); // water: clear turquoise
    if (hsl.s < 0.08) return out.setHSL(0.09, 0.1, l); // neutrals: warm stone / concrete
    return out.setHSL(hsl.h, Math.min(0.85, hsl.s * 1.05 + 0.12), l); // everything else keeps its colour
  };
  let mode: StyleMode = "real";
  return {
    get mode() {
      return mode;
    },
    set(next: StyleMode) {
      if (next === mode) return;
      mode = next;
      mats.forEach((s, mt) => {
        if (next === "clay") {
          if (s.keepMap) mt.color.copy(s.color);
          else {
            const base = mt.userData.mapAvg ? s.color.clone().multiply(mt.userData.mapAvg as THREE.Color) : s.color;
            clayColor(base, mt.color);
            mt.map = null;
          }
          mt.roughness = Math.max(0.55, Math.min(0.92, s.roughness + 0.15));
          mt.metalness = Math.min(s.metalness, 0.15);
          mt.envMapIntensity = 0.7;
        } else {
          mt.color.copy(s.color);
          mt.map = s.map;
          mt.roughness = s.roughness;
          mt.metalness = s.metalness;
          mt.envMapIntensity = s.env;
        }
        mt.needsUpdate = true;
      });
    },
  };
}
/** studio sky for the clay look */
export const CLAY_SKY = { top: new THREE.Color(0x7fb0e0), horizon: new THREE.Color(0xe9eef0), bottom: new THREE.Color(0xa99f8f) };
