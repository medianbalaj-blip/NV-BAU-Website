import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/**
 * Luxury world for the construction film: premium materials, a furnished interior that is fitted
 * out level by level and lights up at dusk, a landscaped residence (pool, gate, driveway, cars,
 * garden lighting) and an exclusive villa neighbourhood that is generated along real streets and
 * kept clear of every camera sight line.
 *
 * Everything repeated is instanced (one draw call per material × shape).
 */

export type LuxKit = {
  model: THREE.Group;
  keep: <T extends { dispose: () => void }>(d: T) => T;
  rand: () => number;
  cut: THREE.Plane;
  low: boolean;
  hoverables: THREE.Object3D[];
};

type Ease = (t: number) => number;
type PKey = { p: number; pos?: THREE.Vector3; rot?: THREE.Vector3; scl?: THREE.Vector3; e?: Ease };
export type PieceFn = (obj: THREE.Object3D, stage: number, keys: PKey[], o?: { explode?: THREE.Vector3; hideFrom?: number; building?: boolean }) => void;

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, t: number) => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};

/* ── shader motion: wind, curtains, light sweeping across glass ───────── */
export const LUX_TIME = { value: 0 };
function sway(mat: THREE.Material, amp: number, mode: "tree" | "frond" | "curtain") {
  const uAmp = { value: amp };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = LUX_TIME;
    sh.uniforms.uAmp = uAmp;
    const h = mode === "frond" ? "clamp(abs(transformed.x) * 2.0, 0.0, 1.0)" : mode === "curtain" ? "clamp(0.5 - transformed.y, 0.0, 1.0)" : "clamp(transformed.y + 0.5, 0.0, 1.0)";
    const move =
      mode === "curtain"
        ? "transformed.z += sin(uTime * 0.9 + transformed.x * 9.0 + wp0.x * 0.7) * uAmp * hh + sin(uTime * 0.37 + wp0.z) * uAmp * 0.4 * hh;"
        : "float gust = 0.65 + 0.35 * sin(uTime * 0.21 + wp0.x * 0.01);\n  transformed.x += (sin(uTime * 1.35 + wp0.x * 0.21 + wp0.z * 0.13) + 0.4 * sin(uTime * 2.7 + wp0.z * 0.5)) * uAmp * hh * gust;\n  transformed.z += cos(uTime * 1.1 + wp0.x * 0.17) * uAmp * 0.7 * hh * gust;" + (mode === "frond" ? "\n  transformed.y += sin(uTime * 1.9 + wp0.x + wp0.z) * uAmp * 0.8 * hh;" : "");
    sh.vertexShader =
      "uniform float uTime;\nuniform float uAmp;\n" +
      sh.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
{
  vec3 wp0 = transformed;
  #ifdef USE_INSTANCING
  wp0 = (instanceMatrix * vec4(transformed, 1.0)).xyz;
  #endif
  wp0 = (modelMatrix * vec4(wp0, 1.0)).xyz;
  float hh = ${h};
  ${move}
}`
      );
  };
  mat.customProgramCacheKey = () => "sway-" + mode;
}
/** a soft band of light drifting across glazing — reads as a passing reflection */
export function glassSweep(mat: THREE.Material, amount: number) {
  const uSweep = { value: amount };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uTime = LUX_TIME;
    sh.uniforms.uSweep = uSweep;
    sh.vertexShader = "varying vec3 vSweepW;\n" + sh.vertexShader.replace(
      "#include <project_vertex>",
      `#include <project_vertex>
{
  vec4 swp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  swp = instanceMatrix * swp;
  #endif
  vSweepW = (modelMatrix * swp).xyz;
}`
    );
    sh.fragmentShader = "uniform float uTime;\nuniform float uSweep;\nvarying vec3 vSweepW;\n" + sh.fragmentShader.replace(
      "#include <dithering_fragment>",
      `#include <dithering_fragment>
{
  float sb = fract(dot(vSweepW, vec3(0.045, 0.062, 0.03)) - uTime * 0.034);
  float sweep = smoothstep(0.0, 0.035, sb) * smoothstep(0.1, 0.035, sb);
  float glint = pow(smoothstep(0.045, 0.05, sb) * smoothstep(0.056, 0.05, sb), 2.0);
  gl_FragColor.rgb += vec3(1.0, 0.97, 0.92) * (sweep * uSweep + glint * uSweep * 1.6);
  gl_FragColor.a = clamp(gl_FragColor.a + (sweep + glint) * uSweep * 0.7, 0.0, 1.0);
}`
    );
  };
  mat.customProgramCacheKey = () => "sweep-" + mat.type;
}

/* ── procedural textures ─────────────────────────────────────────────── */
function noiseFn(rand: () => number, size: number, n: number) {
  const g = new Float32Array((n + 1) * (n + 1)).map(() => rand());
  const s = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const fx = ((x / size) * n) % n, fy = ((y / size) * n) % n;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = s(fx - x0), ty = s(fy - y0);
    const at = (a: number, b: number) => g[b * (n + 1) + a];
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx;
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
    return a + (b - a) * ty;
  };
}
function canvasTex(size: number, px: (x: number, y: number) => [number, number, number], srgb = true, repeat = 1) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [r, g, b] = px(x, y);
      const k = (y * size + x) * 4;
      img.data[k] = r;
      img.data[k + 1] = g;
      img.data[k + 2] = b;
      img.data[k + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ── materials ───────────────────────────────────────────────────────── */
export function luxMaterials(k: Pick<LuxKit, "keep" | "rand" | "cut" | "low">) {
  const { keep, rand, cut } = k;
  const S = k.low ? 256 : 512;
  const n1 = noiseFn(rand, S, 4), n2 = noiseFn(rand, S, 22), n3 = noiseFn(rand, S, 90);
  // travertine: warm, horizontally banded, with small voids
  const stoneMap = keep(
    canvasTex(S, (x, y) => {
      const band = Math.sin((y / S) * Math.PI * 14 + n1(x, y) * 5) * 7;
      let v = 214 + band + (n2(x, y) - 0.5) * 18 + (n3(x, y) - 0.5) * 10;
      if (n3(x * 3, y) > 0.86 && rand() > 0.6) v -= 26;
      return [v + 8, v, v - 16];
    })
  );
  // white marble with soft grey veins
  const marbleMap = keep(
    canvasTex(S, (x, y) => {
      const t = Math.abs(Math.sin(x * 0.018 + y * 0.011 + n1(x, y) * 9 + n2(x, y) * 2.5));
      const vein = Math.pow(1 - t, 18) * 70 + Math.pow(1 - Math.abs(Math.sin(y * 0.03 + n2(x, y) * 7)), 30) * 40;
      const v = 240 - vein + (n3(x, y) - 0.5) * 6;
      return [v, v, v + 2];
    })
  );
  // neutral wood grain (tinted per material)
  const grainMap = keep(
    canvasTex(S, (x, y) => {
      const g = Math.sin(y * 0.34 + n1(x, y) * 10 + n2(x, y) * 3) * 0.5 + 0.5;
      const v = 196 + g * 34 + (n3(x, y) - 0.5) * 16 - (((x / S) * 7) % 1 < 0.012 ? 40 : 0);
      return [v, v * 0.93, v * 0.84];
    })
  );
  const lawnMap = keep(canvasTex(256, (x, y) => {
    const v = (n2(x * 2, y * 2) - 0.5) * 30 + (rand() - 0.5) * 22;
    return [96 + v, 128 + v, 70 + v * 0.6];
  }, true, 1));
  const hedgeMap = keep(canvasTex(256, (x, y) => {
    const v = (n3(x, y) - 0.5) * 60 + (rand() - 0.5) * 40;
    return [60 + v * 0.6, 92 + v, 48 + v * 0.5];
  }));
  // water: rippled normal map, scrolled over time
  const wh = (x: number, y: number) => n2(x * 2, y * 2) * 0.6 + n3(x, y) * 0.4;
  const waterNrm = keep(
    canvasTex(256, (x, y) => {
      const dx = (wh(x + 1, y) - wh(x - 1, y)) * 3, dy = (wh(x, y + 1) - wh(x, y - 1)) * 3;
      const l = Math.hypot(dx, dy, 1);
      return [((-dx / l) * 0.5 + 0.5) * 255, ((-dy / l) * 0.5 + 0.5) * 255, (1 / l) * 255];
    }, false, 3)
  );

  const std = (o: THREE.MeshStandardMaterialParameters) => keep(new THREE.MeshStandardMaterial(o));
  const X = {
    stone: std({ color: 0xffffff, map: stoneMap, roughness: 0.62 }),
    granite: std({ color: 0x5a5753, map: stoneMap, roughness: 0.42, metalness: 0.05 }),
    marble: std({ color: 0xffffff, map: marbleMap, roughness: 0.2 }),
    walnut: std({ color: 0x7a5034, map: grainMap, roughness: 0.48 }),
    oak: std({ color: 0xd8b48a, map: grainMap, roughness: 0.55 }),
    teak: std({ color: 0xa8714a, map: grainMap, roughness: 0.6 }),
    plaster: std({ color: 0xf2efe9, roughness: 0.93 }),
    bronze: std({ color: 0x3e3328, metalness: 0.8, roughness: 0.34 }),
    brass: std({ color: 0xcaa46a, metalness: 1, roughness: 0.26 }),
    matte: std({ color: 0xffffff, roughness: 0.86 }),
    leather: std({ color: 0x8c5535, roughness: 0.46 }),
    lawn: std({ color: 0xc4d8a8, map: lawnMap, roughness: 1 }),
    hedge: std({ color: 0xffffff, map: hedgeMap, roughness: 0.96 }),
    leaf: std({ color: 0x5f7c3e, roughness: 0.88, flatShading: true }),
    leafIn: std({ color: 0x4f7a3a, roughness: 0.8, flatShading: true }),
    cypress: std({ color: 0x2c4629, roughness: 0.9, flatShading: true }),
    frond: std({ color: 0x5d8a3c, roughness: 0.8, side: THREE.DoubleSide, flatShading: true }),
    palmTrunk: std({ color: 0x8f7d63, roughness: 1 }),
    curtain: std({ color: 0xf1eadf, roughness: 1, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
    villaGlass: std({ color: 0x1b262b, metalness: 0.9, roughness: 0.06, emissive: 0xffc488, emissiveIntensity: 0 }),
    water: keep(
      new THREE.MeshPhysicalMaterial({
        color: 0x2fb0c4,
        roughness: 0.04,
        metalness: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.02,
        normalMap: waterNrm,
        normalScale: new THREE.Vector2(0.35, 0.35),
        transparent: true,
        opacity: 0.92,
        emissive: 0x2fd6f0,
        emissiveIntensity: 0,
      })
    ),
    paint: keep(new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.65, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.04 })),
    tint: std({ color: 0x111518, metalness: 0.7, roughness: 0.12 }),
    glow: keep(new THREE.MeshBasicMaterial({ color: 0xffffff })),
    glowOut: keep(new THREE.MeshBasicMaterial({ color: 0xffffff })),
    // building variants: clipped by the section plane
    stoneB: std({ color: 0xffffff, map: stoneMap, roughness: 0.62 }),
    woodB: std({ color: 0xa8714a, map: grainMap, roughness: 0.55 }),
    waterNrm,
  };
  [X.marble, X.walnut, X.oak, X.plaster, X.brass, X.matte, X.leather, X.leafIn, X.curtain, X.glow, X.stoneB, X.woodB].forEach((m) => (m.clippingPlanes = [cut]));
  // wind in the planting, a breath of air in the curtains, reflections drifting across the villas' glass
  sway(X.leaf, 0.05, "tree");
  sway(X.cypress, 0.035, "tree");
  sway(X.frond, 0.09, "frond");
  sway(X.hedge, 0.012, "tree");
  sway(X.leafIn, 0.012, "tree");
  sway(X.curtain, 1.1, "curtain");
  glassSweep(X.villaGlass, 0.06);
  return X;
}
export type LuxMats = ReturnType<typeof luxMaterials>;

/* ── instancing helper: buckets of (material × shape) with per-item animation ── */
type Shape = "box" | "soft" | "cyl" | "sphere" | "cone" | "ico";
type Item = { L: number; pos: THREE.Vector3; quat: THREE.Quaternion; scl: THREE.Vector3; delay: number; color: THREE.Color; glow: number; zone: number; fire: boolean };
function shapes(keep: LuxKit["keep"]) {
  return {
    box: keep(new THREE.BoxGeometry(1, 1, 1)),
    soft: keep(new RoundedBoxGeometry(1, 1, 1, 3, 0.16)),
    cyl: keep(new THREE.CylinderGeometry(0.5, 0.5, 1, 20)),
    sphere: keep(new THREE.SphereGeometry(0.5, 18, 12)),
    cone: keep(new THREE.ConeGeometry(0.5, 1, 18)),
    ico: keep(new THREE.IcosahedronGeometry(0.5, 1)),
  } as Record<Shape, THREE.BufferGeometry>;
}
class Batch {
  buckets = new Map<string, { mat: THREE.Material; geo: Shape; items: Item[]; mesh?: THREE.InstancedMesh }>();
  add(mat: THREE.Material, geo: Shape, it: Item) {
    const key = mat.uuid + geo;
    let b = this.buckets.get(key);
    if (!b) this.buckets.set(key, (b = { mat, geo, items: [] }));
    b.items.push(it);
  }
  build(parent: THREE.Object3D, geos: Record<Shape, THREE.BufferGeometry>, o: { shadow?: boolean; label?: string; hover?: THREE.Object3D[] } = {}) {
    const m4 = new THREE.Matrix4();
    this.buckets.forEach((b) => {
      const mesh = new THREE.InstancedMesh(geos[b.geo], b.mat, b.items.length);
      b.items.forEach((it, i) => {
        mesh.setMatrixAt(i, m4.compose(it.pos, it.quat, it.scl));
        mesh.setColorAt(i, it.color);
      });
      mesh.castShadow = !!o.shadow;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      if (o.label) {
        mesh.userData.label = o.label;
        o.hover?.push(mesh);
      }
      parent.add(mesh);
      b.mesh = mesh;
    });
  }
}
const Y = V(0, 1, 0);
function item(L: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0, color = 0xffffff, delay = 0, glow = 0): Item {
  return { L, pos: V(x, y, z), quat: new THREE.Quaternion().setFromAxisAngle(Y, ry), scl: V(sx, sy, sz), delay, color: new THREE.Color(color), glow, zone: 0, fire: false };
}

/* ════════════════════════════════════════════════════════════════════
   INTERIOR — a furnished apartment per level, fitted out and lit
   ════════════════════════════════════════════════════════════════════ */
export function buildInterior(k: LuxKit, X: LuxMats, o: { W: number; D: number; LEVELS: number; levelY: (L: number) => number; colX: number[]; colZ: number[] }) {
  const { W, D, LEVELS, levelY } = o;
  const batch = new Batch();
  const sofaCols = [0xdad2c5, 0x9ba39a, 0xcdb99e, 0x707b88, 0xe4ded3];
  const accents = [0xb5683f, 0x2f4d49, 0xc9a46a, 0x7d2e2e, 0x3b4a66];
  const arts = [0x1f3a4a, 0xc0763e, 0x2b2b2b, 0x8c9a7a, 0xd8b26a, 0x5b2a3a];
  let zone = 0; // 0 shell · 1 living · 2 kitchen · 3 dining · 4 bedroom · 5 study
  for (let L = 0; L < LEVELS; L++) {
    const y0 = levelY(L);
    const s = L % 2 ? -1 : 1; // the open plan is mirrored on alternate floors
    const A = (mat: THREE.Material, geo: Shape, x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0, color = 0xffffff, delay = 0.3, glow = 0) => {
      const it = item(L, x, y0 + y, z, sx, sy, sz, ry, color, delay, glow);
      it.zone = zone;
      batch.add(mat, geo, it);
      return it;
    };
    const sofa = sofaCols[L % sofaCols.length], acc = accents[L % accents.length];

    zone = 0;
    // shell: oak floor, plaster ceiling below the beams, light coves, downlights, curtains
    A(X.oak, "box", 0, 0.016, 0, W - 0.5, 0.03, D - 0.5, 0, 0xffffff, 0);
    A(X.plaster, "box", 0, 2.3, 0, W - 0.4, 0.04, D - 0.4, 0, 0xffffff, 0.05);
    // plastered casings hide the precast columns inside the apartment
    for (const x of o.colX) for (const z of o.colZ) A(X.plaster, "box", x, 1.15, z, 0.52, 2.28, 0.52, 0, 0xf4f1ec, 0.06);
    for (const z of [D / 2 - 0.55, -D / 2 + 0.55]) A(X.glow, "box", 0, 2.265, z, W - 1.3, 0.03, 0.07, 0, 0xffc98e, 0.5, 1.1);
    for (const x of [-4.6, -2.2, 0.3, 3.6]) for (const z of [-2, 2]) A(X.glow, "cyl", x, 2.274, z, 0.13, 0.012, 0.13, 0, 0xffe2b8, 0.5, 2.2);
    A(X.curtain, "box", -5.72, 1.14, 3.82, 0.75, 2.26, 0.05, 0, 0xffffff, 0.45);
    A(X.curtain, "box", -5.72, 1.14, -3.82, 0.75, 2.26, 0.05, 0, 0xffffff, 0.45);
    A(X.curtain, "box", 5.55, 1.14, 3.82, 0.95, 2.26, 0.05, 0, 0xffffff, 0.45);

    zone = 1;
    // living: L-shaped sofa, rug, marble coffee table, lounge chair, floor lamp, plants
    A(X.matte, "box", -3.5, 0.012, 2.05 * s, 3.8, 0.02, 2.7, 0, 0xcfc2ab, 0.12);
    A(X.matte, "soft", -3.5, 0.24, 1.05 * s, 2.9, 0.44, 1.0, 0, sofa, 0.2);
    A(X.matte, "soft", -3.5, 0.6, 0.62 * s, 2.9, 0.56, 0.26, 0, sofa, 0.22);
    A(X.matte, "soft", -5.05, 0.24, 1.95 * s, 1.0, 0.44, 1.8, 0, sofa, 0.24);
    A(X.matte, "soft", -1.95, 0.42, 1.05 * s, 0.22, 0.46, 1.0, 0, sofa, 0.26);
    [-4.4, -3.5, -2.6].forEach((x, i) => A(X.matte, "soft", x, 0.66, 0.82 * s, 0.5, 0.42, 0.16, (i - 1) * 0.12, i === 1 ? 0xefe9df : acc, 0.5));
    A(X.marble, "box", -3.3, 0.38, 2.3 * s, 1.3, 0.05, 0.8, 0, 0xffffff, 0.35);
    A(X.walnut, "box", -3.3, 0.18, 2.3 * s, 1.0, 0.34, 0.5, 0, 0xffffff, 0.33);
    A(X.matte, "cyl", -2.95, 0.52, 2.2 * s, 0.14, 0.24, 0.14, 0, 0x2a2826, 0.6);
    A(X.matte, "box", -3.6, 0.43, 2.35 * s, 0.34, 0.06, 0.26, 0.3, acc, 0.6);
    A(X.leather, "soft", -1.75, 0.24, 2.6 * s, 0.85, 0.44, 0.85, 0.6, 0xffffff, 0.3);
    A(X.leather, "soft", -1.98, 0.6, 2.95 * s, 0.85, 0.5, 0.18, 0.6, 0xffffff, 0.32);
    A(X.brass, "cyl", -5.5, 0.8, 0.55 * s, 0.03, 1.6, 0.03, 0, 0xffffff, 0.45);
    A(X.glow, "cyl", -5.5, 1.62, 0.55 * s, 0.4, 0.32, 0.4, 0, 0xffcf96, 0.5, 1.5);
    for (const [x, z, sc] of [[-5.55, 3.45, 1], [-0.9, 3.5, 0.75], [1.7, -3.5, 0.9]] as const) {
      A(X.matte, "cyl", x, 0.25 * sc, z * s, 0.5 * sc, 0.5 * sc, 0.5 * sc, 0, 0x3a3631, 0.4);
      A(X.leafIn, "ico", x, 0.5 * sc + 0.5 * sc, z * s, 1.0 * sc, 1.15 * sc, 1.0 * sc, x, 0xffffff, 0.55);
      A(X.leafIn, "ico", x + 0.15, 0.5 * sc + 1.05 * sc, z * s - 0.1, 0.7 * sc, 0.8 * sc, 0.7 * sc, x + 1, 0xffffff, 0.6);
    }

    zone = 2;
    // kitchen: walnut tall cabinetry on the core, marble island, stools, pendants
    A(X.walnut, "box", 1.98, 1.13, 0, 0.6, 2.26, 2.1, 0, 0xffffff, 0.2);
    A(X.brass, "box", 1.67, 1.1, -0.5, 0.02, 0.9, 0.02, 0, 0xffffff, 0.5);
    A(X.walnut, "box", 0, 0.44, -2.0 * s, 2.6, 0.88, 0.95, 0, 0xffffff, 0.22);
    A(X.marble, "box", 0, 0.905, -2.0 * s, 2.85, 0.05, 1.08, 0, 0xffffff, 0.3);
    A(X.brass, "cyl", 0.6, 1.08, -2.15 * s, 0.03, 0.32, 0.03, 0, 0xffffff, 0.55);
    for (const x of [-0.8, 0, 0.8]) {
      A(X.brass, "cyl", x, 0.34, -1.25 * s, 0.05, 0.66, 0.05, 0, 0xffffff, 0.45);
      A(X.leather, "soft", x, 0.7, -1.25 * s, 0.42, 0.08, 0.42, 0, 0xffffff, 0.47);
      A(X.brass, "cyl", x, 2.06, -2.0 * s, 0.012, 0.42, 0.012, 0, 0xffffff, 0.55);
      A(X.glow, "sphere", x, 1.78, -2.0 * s, 0.27, 0.27, 0.27, 0, 0xffd29c, 0.6, 1.8);
    }

    zone = 3;
    // dining: walnut table, six upholstered chairs, globe chandelier, sideboard
    A(X.walnut, "box", -4.0, 0.74, -2.1 * s, 2.3, 0.06, 1.0, 0, 0xffffff, 0.25);
    for (const x of [-4.95, -3.05]) A(X.walnut, "box", x, 0.355, -2.1 * s, 0.08, 0.71, 0.8, 0, 0xffffff, 0.24);
    for (const x of [-4.75, -4.0, -3.25])
      for (const side of [-1, 1]) {
        const zc = (-2.1 + side * 0.72) * s;
        A(X.matte, "soft", x, 0.46, zc, 0.5, 0.08, 0.5, 0, 0xd9cfbf, 0.4);
        A(X.matte, "soft", x, 0.78, zc + side * 0.24 * s, 0.5, 0.62, 0.07, 0, 0xd9cfbf, 0.42);
        A(X.brass, "cyl", x, 0.21, zc, 0.04, 0.42, 0.04, 0, 0xffffff, 0.4);
      }
    A(X.brass, "box", -4.0, 2.0, -2.1 * s, 1.7, 0.03, 0.06, 0, 0xffffff, 0.5);
    for (const x of [-4.7, -4.0, -3.3]) A(X.glow, "sphere", x, 1.84, -2.1 * s, 0.3, 0.3, 0.3, 0, 0xffd7a6, 0.6, 1.7);
    for (const x of [-4.35, -3.65]) {
      A(X.matte, "cyl", x, 0.83, -2.1 * s, 0.07, 0.12, 0.07, 0, 0xf3ede2, 0.6);
      A(X.glow, "sphere", x, 0.925, -2.1 * s, 0.035, 0.07, 0.035, 0, 0xffb05a, 0.65, 2.2).fire = true;
    }
    A(X.walnut, "box", -5.68, 0.4, -2.1 * s, 0.45, 0.8, 1.9, 0, 0xffffff, 0.3);
    A(X.matte, "cyl", -5.68, 0.98, -2.5 * s, 0.18, 0.36, 0.18, 0, 0xe8e2d6, 0.6);
    A(X.matte, "box", -6.0 + 0.06, 1.55, -2.1 * s, 0.04, 1.0, 1.4, 0, arts[(L + 2) % arts.length], 0.6);

    zone = 4;
    // bedroom (east, front): partition, bed, headboard, nightstands, lamps, bench, art
    A(X.plaster, "box", 2.3, 1.13, 2.62, 0.12, 2.26, 2.6, 0, 0xffffff, 0.1);
    // a linear fireplace in a marble surround faces the living room
    zone = 1;
    A(X.marble, "box", 2.215, 0.46, 2.62, 0.07, 0.82, 1.9, 0, 0xffffff, 0.3);
    A(X.matte, "box", 2.17, 0.42, 2.62, 0.04, 0.34, 1.4, 0, 0x141210, 0.35);
    A(X.glow, "box", 2.145, 0.36, 2.62, 0.03, 0.12, 1.25, 0, 0xff9446, 0.5, 2.6).fire = true;
    zone = 4;
    A(X.matte, "box", 2.22, 1.45, 2.4 * 1, 0.04, 1.0, 1.5, 0, arts[L % arts.length], 0.6);
    A(X.matte, "soft", 3.65, 0.22, 2.5, 1.8, 0.4, 2.1, 0, 0xcfc6b9, 0.25);
    A(X.matte, "soft", 3.65, 0.46, 2.7, 1.84, 0.13, 1.65, 0, 0xf2ede5, 0.35);
    for (const x of [3.2, 4.1]) A(X.matte, "soft", x, 0.56, 1.62, 0.72, 0.17, 0.42, 0, 0xeee8dc, 0.5);
    A(X.matte, "soft", 3.65, 0.65, 1.33, 2.1, 1.05, 0.12, 0, 0x8a7a68, 0.28);
    for (const x of [2.6, 4.7]) {
      A(X.walnut, "box", x, 0.25, 1.56, 0.45, 0.5, 0.4, 0, 0xffffff, 0.35);
      A(X.glow, "cyl", x, 0.68, 1.56, 0.22, 0.3, 0.22, 0, 0xffcd94, 0.6, 1.3);
    }
    A(X.leather, "soft", 3.65, 0.22, 3.7, 1.3, 0.42, 0.42, 0, 0xffffff, 0.4);

    zone = 5;
    // study (east, back): bookcase, books, desk, chair, desk lamp
    A(X.walnut, "box", 3.65, 1.05, -1.45, 2.2, 2.1, 0.32, 0, 0xffffff, 0.25);
    for (let r = 0; r < 3; r++)
      for (let b = 0; b < 5; b++) A(X.matte, "box", 2.82 + b * 0.42, 0.42 + r * 0.62, -1.62, 0.3 + ((b + r) % 3) * 0.04, 0.32, 0.05, 0, arts[(b + r + L) % arts.length], 0.55);
    A(X.walnut, "box", 3.65, 0.74, -3.05, 1.6, 0.05, 0.7, 0, 0xffffff, 0.3);
    for (const x of [2.95, 4.35]) A(X.brass, "box", x, 0.36, -3.05, 0.04, 0.72, 0.6, 0, 0xffffff, 0.3);
    A(X.leather, "soft", 3.65, 0.48, -2.45, 0.56, 0.1, 0.56, 0, 0xffffff, 0.4);
    A(X.leather, "soft", 3.65, 0.82, -2.2, 0.56, 0.58, 0.1, 0, 0xffffff, 0.42);
    A(X.glow, "cone", 4.15, 1.0, -3.15, 0.22, 0.2, 0.22, 0, 0xffd29c, 0.6, 1.2);
  }
  const group = new THREE.Group();
  batch.build(group, shapes(k.keep), { shadow: !k.low, label: "Innenausbau", hover: k.hoverables });
  k.model.add(group);

  const last = new Float32Array(LEVELS).fill(-1);
  const lastLight = new Float32Array(LEVELS).fill(-1);
  const m4 = new THREE.Matrix4(), sc = V(), col = new THREE.Color();
  return {
    group,
    /** fit: 0→1 per level (furniture arrives); light: 0→1 per level (lamps on) */
    update(fit: number[], light: number[], time = 0, boost: number[] = [1, 1, 1, 1, 1, 1]) {
      let dirty = false, lit = false;
      for (let L = 0; L < LEVELS; L++) {
        if (Math.abs(fit[L] - last[L]) > 1e-4) dirty = true;
        if (Math.abs(light[L] - lastLight[L]) > 1e-4 || light[L] > 0) lit = true; // fire + room accents animate every frame
      }
      if (!dirty && !lit) return;
      batch.buckets.forEach((b) => {
        const mesh = b.mesh!;
        let any = false;
        b.items.forEach((it, i) => {
          if (dirty) {
            const f = smooth(it.delay * 0.7, it.delay * 0.7 + 0.32, fit[it.L]);
            sc.copy(it.scl).multiplyScalar(Math.max(f, 1e-4));
            if (it.glow === 0 && it.delay < 0.08) sc.copy(it.scl).setY(it.scl.y * Math.max(f, 1e-4)); // floor/ceiling grow flat
            mesh.setMatrixAt(i, m4.compose(it.pos, it.quat, sc));
            any = true;
          }
          if (lit && it.glow > 0) {
            let l = light[it.L] * (boost[it.zone] ?? 1);
            if (it.fire) l *= 0.72 + 0.28 * Math.sin(time * 9.1 + i * 1.7) * Math.sin(time * 5.3 + i * 0.9);
            mesh.setColorAt(i, col.copy(it.color).multiplyScalar((it.fire ? 0.04 : 0.16) + l * it.glow * 1.6));
            if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
          }
        });
        if (any) mesh.instanceMatrix.needsUpdate = true;
      });
      last.set(fit);
      lastLight.set(light);
    },
  };
}

/* ════════════════════════════════════════════════════════════════════
   NEIGHBOURHOOD — villas along real streets, gardens, pools, palms
   ════════════════════════════════════════════════════════════════════ */
export type Street = { axis: "x" | "z"; at: number; from: number; to: number };
export function buildNeighbourhood(
  k: LuxKit,
  X: LuxMats,
  o: {
    path: THREE.Vector3[];
    site: { sx: number; sz: number };
    streets: Street[];
    road: (x: number, z: number, w: number, d: number) => void;
    walk: (x: number, z: number, w: number, d: number) => void;
    lampMat: THREE.Material;
    poleMat: THREE.Material;
    asphaltMark: THREE.Material;
  }
) {
  const { rand, keep } = k;
  const geos = shapes(keep);
  const B = new Batch(); // villas, gardens, cars
  const T = new Batch(); // trees and street furniture
  const glowItems: Item[] = [];
  const box = (b: Batch, mat: THREE.Material, geo: Shape, p: THREE.Vector3, s: THREE.Vector3, yaw: number, color = 0xffffff, glow = 0) => {
    const it = item(0, p.x, p.y, p.z, s.x, s.y, s.z, yaw, color, glow ? 0.06 + rand() * 0.42 : 0, glow);
    b.add(mat, geo, it);
    if (glow) glowItems.push(it);
  };

  // sight lines: a plot may not stand between any camera position and what it looks at
  const blocks = (x: number, z: number, r: number, h: number) =>
    o.path.some((c) => {
      const l2 = c.x * c.x + c.z * c.z || 1;
      const t = clamp01((x * c.x + z * c.z) / l2);
      const lineY = 4 + (c.y - 4) * t;
      if (lineY > h + 4) return false;
      return Math.hypot(x - c.x * t, z - c.z * t) < r + 4 || Math.hypot(x - c.x, z - c.z) < r + 6;
    });
  const nearStreet = (x: number, z: number, r: number) =>
    o.streets.some((s) => (s.axis === "x" ? Math.abs(z - s.at) < r + 6 && x > s.from - r && x < s.to + r : Math.abs(x - s.at) < r + 6 && z > s.from - r && z < s.to + r));

  /* streets: carriageway, both sidewalks, centre dashes */
  o.streets.slice(2).forEach((s) => {
    const len = s.to - s.from, mid = (s.from + s.to) / 2;
    if (s.axis === "x") {
      o.road(mid, s.at, len, 7);
      o.walk(mid, s.at + 4.4, len, 1.8);
      o.walk(mid, s.at - 4.4, len, 1.8);
    } else {
      o.road(s.at, mid, 7, len);
      o.walk(s.at + 4.4, mid, 1.8, len);
      o.walk(s.at - 4.4, mid, 1.8, len);
    }
    for (let t = s.from + 3; t < s.to; t += 6) {
      const p = s.axis === "x" ? V(t, 0.02, s.at) : V(s.at, 0.02, t);
      box(T, o.asphaltMark, "box", p, V(1.6, 0.02, 0.14), s.axis === "x" ? 0 : Math.PI / 2);
    }
  });

  /* plots along every street, both sides */
  type Plot = { x: number; z: number; yaw: number; w: number; d: number };
  const plots: Plot[] = [];
  const PLOT_W = 30, PLOT_D = 28;
  for (const s of o.streets)
    for (const side of [-1, 1])
      for (let t = s.from + 16; t < s.to - 16; t += PLOT_W + 1.5 + rand() * 3) {
        const off = 3.5 + 2 + 2.5 + PLOT_D / 2;
        const x = s.axis === "x" ? t : s.at + side * off;
        const z = s.axis === "x" ? s.at + side * off : t;
        // the house faces the street it stands on
        const yaw = s.axis === "x" ? (side > 0 ? Math.PI : 0) : side > 0 ? -Math.PI / 2 : Math.PI / 2;
        const r = Math.hypot(PLOT_W, PLOT_D) / 2;
        if (Math.hypot(x, z) > 200) continue;
        if (Math.abs(x) < o.site.sx + r + 4 && Math.abs(z) < o.site.sz + r + 4) continue;
        if (o.streets.some((q) => q !== s && (q.axis === "x" ? Math.abs(z - q.at) < r + 4 : Math.abs(x - q.at) < r + 4))) continue;
        if (plots.some((p) => Math.hypot(p.x - x, p.z - z) < PLOT_W * 0.98)) continue;
        if (blocks(x, z, 10.5, 9)) continue;
        plots.push({ x, z, yaw, w: PLOT_W, d: PLOT_D });
      }
  const MAX = k.low ? 30 : 64;
  plots.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  plots.length = Math.min(plots.length, MAX);

  const plasterCols = [0xf4f1ea, 0xece6da, 0xf7f5f0, 0xe7e1d3];
  const paintCols = [0x111214, 0xe9e9e6, 0x2b3a4a, 0x8a8f94, 0x5a1f22, 0x1d3b2f, 0xc8c2b4];
  const palmy = (px: number, pz: number) => (px + pz * 0.37) % 3 > 1; // some streets lean Mediterranean / desert
  plots.forEach((pl, idx) => {
    const q = new THREE.Quaternion().setFromAxisAngle(Y, pl.yaw);
    const L = (lx: number, ly: number, lz: number) => V(lx, ly, lz).applyQuaternion(q).add(V(pl.x, 0, pl.z));
    const add = (b: Batch, mat: THREE.Material, geo: Shape, lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, extra = 0, color = 0xffffff, glow = 0) =>
      box(b, mat, geo, L(lx, ly, lz), V(sx, sy, sz), pl.yaw + extra, color, glow);
    // local frame: street at +z, garden in front, house towards the back
    const style = (idx * 7 + Math.floor(rand() * 3)) % 3;
    const w = 17 + rand() * 7, d = 12 + rand() * 4;
    const hz = -pl.d / 2 + 2 + d / 2; // house centre (back of plot)
    const hx = (rand() - 0.5) * (pl.w - w - 2);
    const baseMat = style === 1 ? X.stone : X.plaster;
    const upMat = style === 0 ? X.teak : style === 1 ? X.plaster : X.bronze;
    const pc = plasterCols[idx % plasterCols.length];
    // lawn + hedges + driveway
    add(B, X.lawn, "box", 0, 0.02, 0, pl.w - 1, 0.04, pl.d - 1, 0);
    const hh = 1.5 + rand() * 0.6;
    add(B, X.hedge, "soft", 0, hh / 2, -pl.d / 2 + 0.5, pl.w, hh, 0.9);
    add(B, X.hedge, "soft", -pl.w / 2 + 0.5, hh / 2, 0, 0.9, hh, pl.d);
    add(B, X.hedge, "soft", pl.w / 2 - 0.5, hh / 2, 0, 0.9, hh, pl.d);
    const gx = pl.w / 2 - 4.5;
    const fl = gx - 2.4 + pl.w / 2;
    add(B, X.hedge, "soft", -pl.w / 2 + fl / 2, hh / 2, pl.d / 2 - 0.5, fl, hh, 0.9);
    add(B, X.stone, "box", gx - 2.6, 0.6, pl.d / 2 - 0.5, 0.5, 1.2, 0.95);
    add(B, X.stone, "box", gx + 2.6, 0.6, pl.d / 2 - 0.5, 0.5, 1.2, 0.95);
    add(B, X.granite, "box", gx, 0.035, pl.d / 4 - 0.5, 4.2, 0.05, pl.d / 2 + 1, 0);
    // ground volume
    const h1 = 3.6;
    add(B, baseMat, "box", hx, h1 / 2, hz, w, h1, d, 0, style === 1 ? 0xffffff : pc);
    add(B, X.plaster, "box", hx, h1 + 0.14, hz, w + 1.1, 0.28, d + 1.0, 0, 0xf7f5f1);
    add(B, X.villaGlass, "box", hx - w * 0.08, 1.6, hz + d / 2 + 0.03, w * 0.72, 2.9, 0.12, 0, 0xffffff);
    add(B, X.villaGlass, "box", hx + w / 2 + 0.03, 1.6, hz + d * 0.1, 0.12, 2.9, d * 0.55, 0, 0xffffff);
    // upper volume: cantilevered, offset, contrasting
    const uw = w * (0.55 + rand() * 0.3), ud = d * (0.7 + rand() * 0.25);
    const ux = hx + (rand() - 0.5) * (w - uw), uz = hz + 0.8 + rand() * 1.6;
    const h2 = 3.3;
    add(B, upMat, "box", ux, h1 + 0.28 + h2 / 2, uz, uw, h2, ud, 0, upMat === X.plaster ? pc : 0xffffff);
    add(B, X.plaster, "box", ux, h1 + 0.28 + h2 + 0.14, uz, uw + 1.2, 0.28, ud + 1.1, 0, 0xf7f5f1);
    add(B, X.villaGlass, "box", ux + uw * 0.08, h1 + 0.28 + 1.55, uz + ud / 2 + 0.03, uw * 0.62, 2.6, 0.12, 0, 0xffffff);
    // slatted wood screen on the upper floor
    for (let sl = 0; sl < 7; sl++) add(B, X.teak, "box", ux - uw / 2 + 0.4 + sl * 0.22, h1 + 0.28 + h2 / 2, uz + ud / 2 + 0.12, 0.08, h2 - 0.3, 0.14);
    // terrace balustrade on the ground-floor roof
    add(B, X.villaGlass, "box", hx, h1 + 0.75, hz + d / 2 + 0.4, w * 0.9, 0.9, 0.04, 0, 0xffffff);
    // penthouse pavilion on some
    if (rand() < 0.4) {
      const pw = uw * 0.45, pd = ud * 0.55, py = h1 + 0.56 + h2;
      add(B, X.plaster, "box", ux - uw * 0.2, py + 1.4, uz - ud * 0.1, pw, 2.8, pd, 0, pc);
      add(B, X.plaster, "box", ux - uw * 0.2, py + 2.94, uz - ud * 0.1, pw + 1.6, 0.24, pd + 1.4, 0, 0xf7f5f1);
      add(B, X.villaGlass, "box", ux - uw * 0.2, py + 1.3, uz - ud * 0.1 + pd / 2 + 0.03, pw * 0.8, 2.3, 0.1);
    }
    // pool + deck in the front garden
    const pw2 = 4 + rand() * 2.5, pd2 = 9 + rand() * 4;
    const pxl = -pl.w / 2 + 2.5 + pw2 / 2 + rand() * 3, pzl = hz + d / 2 + 2 + pd2 / 2 - 1.5;
    if (pzl + pd2 / 2 < pl.d / 2 - 1.5) {
      add(B, X.teak, "box", pxl, 0.05, pzl, pw2 + 2.6, 0.06, pd2 + 2.2);
      add(B, X.stone, "box", pxl, 0.08, pzl, pw2 + 0.5, 0.06, pd2 + 0.5);
      add(B, X.water, "box", pxl, 0.1, pzl, pw2, 0.04, pd2);
      for (let l = 0; l < 2; l++) add(B, X.matte, "soft", pxl + pw2 / 2 + 0.9, 0.22, pzl - 1.5 + l * 1.4, 0.7, 0.3, 1.9, 0, 0xf2eee6);
    }
    // car on the drive
    if (rand() < 0.75) {
      const cx = gx, cz = pl.d / 2 - 5 - rand() * 3, col = paintCols[(idx * 3) % paintCols.length];
      add(B, X.paint, "soft", cx, 0.62, cz, 1.95, 0.62, 4.8, 0, col);
      add(B, X.tint, "soft", cx, 1.12, cz + 0.2, 1.7, 0.5, 2.4, 0, 0xffffff);
      for (const wx of [-0.9, 0.9]) for (const wz of [-1.5, 1.5]) add(B, X.tint, "cyl", cx + wx, 0.34, cz + wz, 0.68, 0.26, 0.68, 0, 0x222222);
    }
    // garden trees
    const n = 3 + Math.floor(rand() * 3);
    for (let i = 0; i < n; i++) {
      const tx = (rand() - 0.5) * (pl.w - 4), tz = pl.d / 2 - 3 - rand() * 4;
      if (Math.abs(tx - gx) < 3) continue;
      const p = L(tx, 0, tz);
      tree(p.x, p.z, palmy(pl.x, pl.z) ? "palm" : rand() < 0.5 ? "cypress" : "olive", 0.8 + rand() * 0.5);
    }
    // garden lights along the drive
    for (let i = 0; i < 3; i++) add(T, X.glowOut, "cyl", gx + 2.4, 0.4, pl.d / 2 - 2 - i * 3, 0.14, 0.8, 0.14, 0, 0xffd6a0, 1.4);
  });

  /* trees: palm, cypress, olive */
  function tree(x: number, z: number, kind: "palm" | "cypress" | "olive", s: number) {
    if (kind === "cypress") {
      box(T, X.cypress, "cone", V(x, 3.8 * s, z), V(1.5 * s, 7.6 * s, 1.5 * s), rand() * 6);
      box(T, X.cypress, "ico", V(x, 1.6 * s, z), V(1.45 * s, 3 * s, 1.45 * s), rand() * 6);
    } else if (kind === "olive") {
      box(T, X.palmTrunk, "cyl", V(x, 1.1 * s, z), V(0.32 * s, 2.2 * s, 0.32 * s), 0);
      box(T, X.leaf, "ico", V(x, 3.0 * s, z), V(4.2 * s, 2.8 * s, 4.2 * s), rand() * 6);
      box(T, X.leaf, "ico", V(x + 0.8 * s, 3.6 * s, z - 0.4 * s), V(2.6 * s, 2 * s, 2.6 * s), rand() * 6);
    } else {
      const h = (7 + rand() * 3) * s;
      box(T, X.palmTrunk, "cyl", V(x, h / 2, z), V(0.4, h, 0.4), 0);
      for (let f = 0; f < 8; f++) {
        const a = (f / 8) * Math.PI * 2 + rand() * 0.3;
        const it = item(0, x + Math.cos(a) * 1.4, h - 0.35, z + Math.sin(a) * 1.4, 3.2, 0.05, 0.75, -a, 0xffffff);
        it.quat.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -0.45));
        T.add(X.frond, "box", it);
      }
    }
  }
  /* avenue trees and street lights along every street */
  const lampPos: THREE.Vector3[] = [];
  for (const s of o.streets)
    for (let t = s.from + 8; t < s.to - 8; t += 16) {
      for (const side of [-1, 1]) {
        const off = side * 5.6;
        const x = s.axis === "x" ? t + (side > 0 ? 8 : 0) : s.at + off;
        const z = s.axis === "x" ? s.at + off : t + (side > 0 ? 8 : 0);
        if (Math.abs(x) < o.site.sx + 3 && Math.abs(z) < o.site.sz + 3) continue;
        if (Math.hypot(x, z) > 210) continue;
        const ix = Math.round(t / 16);
        if (blocks(x, z, 1.2, 8)) continue;
        if (o.streets.some((q) => q !== s && (q.axis === "x" ? Math.abs(z - q.at) < 9 : Math.abs(x - q.at) < 9))) continue;
        if (ix % 2) lampPos.push(V(x, 0, z));
        else tree(x, z, palmy(x, z) ? "palm" : "olive", 0.9);
      }
    }
  lampPos.forEach((p) => {
    box(T, o.poleMat, "box", V(p.x, 2.6, p.z), V(0.14, 5.2, 0.14), 0);
    box(T, o.lampMat, "box", V(p.x, 5.2, p.z), V(0.7, 0.14, 0.32), 0);
  });
  /* open land between the estates: groves of olive trees and cypresses, never in a sight line */
  let groves = 0;
  for (let tries = 0; tries < 1400 && groves < (k.low ? 70 : 170); tries++) {
    const a = rand() * Math.PI * 2, r = 24 + rand() * 180;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (nearStreet(x, z, 2) || plots.some((p) => Math.hypot(p.x - x, p.z - z) < 19)) continue;
    if (Math.abs(x) < o.site.sx + 4 && Math.abs(z) < o.site.sz + 4) continue;
    if (blocks(x, z, 2.5, 8)) continue;
    tree(x, z, rand() < 0.45 ? "cypress" : "olive", 0.8 + rand() * 0.6);
    groves++;
  }
  /* a far ring of woodland closes the horizon */
  for (let i = 0; i < (k.low ? 60 : 120); i++) {
    const a = rand() * Math.PI * 2, r = 205 + rand() * 90;
    tree(Math.cos(a) * r, Math.sin(a) * r, rand() < 0.5 ? "cypress" : "olive", 1 + rand() * 0.8);
  }

  /* traffic on the estate streets: a few cars cruising slowly, headlights and tail lights at dusk */
  const headMat = keep(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const tailMat = keep(new THREE.MeshBasicMaterial({ color: 0xff3a2a }));
  const movers = o.streets.slice(2).flatMap((s, si) =>
    Array.from({ length: k.low ? 1 : 2 }, (_, j) => {
      const g = new THREE.Group();
      const paint = keep((X.paint as THREE.MeshPhysicalMaterial).clone());
      paint.color.setHex(paintCols[(si * 2 + j * 3) % paintCols.length]);
      const body = new THREE.Mesh(geos.soft, paint);
      body.scale.set(4.8, 0.62, 1.95);
      body.position.y = 0.62;
      body.castShadow = true;
      const cab = new THREE.Mesh(geos.soft, X.tint);
      cab.scale.set(2.4, 0.5, 1.7);
      cab.position.set(-0.3, 1.1, 0);
      const hl = new THREE.Mesh(geos.box, headMat);
      hl.scale.set(0.04, 0.08, 1.5);
      hl.position.set(2.42, 0.66, 0);
      const tl = new THREE.Mesh(geos.box, tailMat);
      tl.scale.set(0.04, 0.08, 1.6);
      tl.position.set(-2.42, 0.74, 0);
      g.add(body, cab, hl, tl);
      k.model.add(g);
      return { g, s, dir: j % 2 ? -1 : 1, speed: 3.5 + rand() * 3, off: rand() * 400 };
    })
  );

  const group = new THREE.Group();
  B.build(group, geos, { label: "Nachbarvilla", hover: [] });
  T.build(group, geos);
  k.model.add(group);
  let lastDusk = -1;
  return {
    group,
    update(dusk: number, time = 0) {
      movers.forEach((m) => {
        const len = m.s.to - m.s.from;
        const t = (time * m.speed + m.off) % len;
        const along = m.dir > 0 ? m.s.from + t : m.s.to - t;
        if (m.s.axis === "x") {
          m.g.position.set(along, 0, m.s.at + 1.75 * m.dir);
          m.g.rotation.y = m.dir > 0 ? 0 : Math.PI;
        } else {
          m.g.position.set(m.s.at - 1.75 * m.dir, 0, along);
          m.g.rotation.y = m.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
        }
      });
      if (Math.abs(dusk - lastDusk) < 0.002) return;
      headMat.color.setScalar(0.25 + dusk * 2.4);
      tailMat.color.setRGB(0.35 + dusk * 1.9, 0.05, 0.03);
      lastDusk = dusk;
      X.villaGlass.emissiveIntensity = dusk * 0.55;
      X.water.emissiveIntensity = dusk * 0.55;
      // garden + bollard lights
      [B, T].forEach((b) =>
        b.buckets.forEach((bk) => {
          if (bk.mat !== X.glowOut || !bk.mesh) return;
          const c = new THREE.Color();
          // each garden light switches on at its own moment
          bk.items.forEach((it, i) => bk.mesh!.setColorAt(i, c.copy(it.color).multiplyScalar(0.1 + smooth(it.delay, it.delay + 0.12, dusk) * it.glow * 1.8)));
          if (bk.mesh.instanceColor) bk.mesh.instanceColor.needsUpdate = true;
        })
      );
    },
    glowItems,
  };
}

/* ════════════════════════════════════════════════════════════════════
   RESIDENCE GARDEN — pool, deck, gate, driveway, cars, hedges, trees, lights
   ════════════════════════════════════════════════════════════════════ */
export function buildGarden(
  k: LuxKit,
  X: LuxMats,
  piece: PieceFn,
  E: { inOut: Ease; out: Ease; settle: Ease; lower: Ease },
  o: { W: number; D: number; SX: number; SZ: number; laneW: number; ROOF_Y: number }
) {
  const { W, D, SX, SZ } = o;
  const geos = shapes(k.keep);
  const mesh = (geo: Shape, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, parent: THREE.Object3D, ry = 0, label?: string) => {
    const m = new THREE.Mesh(geos[geo], mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.y = ry;
    m.castShadow = true;
    m.receiveShadow = true;
    if (label) {
      m.userData.label = label;
      k.hoverables.push(m);
    }
    parent.add(m);
    return m;
  };
  const grow = (obj: THREE.Object3D, at: THREE.Vector3, t0: number, dur = 0.012, flat = true) =>
    piece(obj, 5, [
      { p: t0, pos: at.clone(), scl: flat ? V(1, 0.001, 1) : V(0.001, 0.001, 0.001) },
      { p: t0 + dur, pos: at.clone(), scl: V(1, 1, 1), e: E.settle },
    ], { building: false });
  const glows: { m: THREE.Mesh; k: number }[] = [];
  const glow = (parent: THREE.Object3D, geo: Shape, x: number, y: number, z: number, sx: number, sy: number, sz: number, strength = 1.5) => {
    const m = mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffd09a }), x, y, z, sx, sy, sz, parent);
    m.castShadow = false;
    k.keep(m.material as THREE.Material);
    glows.push({ m, k: strength });
    return m;
  };

  /* pool terrace on the west side */
  const pool = new THREE.Group();
  const PX = -9.25, PZ = -1.0, PW = 3.0, PD = 11;
  mesh("box", X.teak, 0, 0.025, 0, 5.4, 0.05, PD + 1.8, pool, 0, "Pooldeck");
  for (const [x, z, sx, sz] of [[-PW / 2 - 0.15, 0, 0.3, PD + 0.6], [PW / 2 + 0.15, 0, 0.3, PD + 0.6], [0, -PD / 2 - 0.15, PW, 0.3], [0, PD / 2 + 0.15, PW, 0.3]] as const)
    mesh("box", X.stone, x, 0.06, z, sx, 0.08, sz, pool);
  const water = mesh("box", X.water, 0, 0.055, 0, PW, 0.02, PD, pool, 0, "Pool");
  water.castShadow = false;
  glow(pool, "box", -PW / 2 + 0.02, 0.03, -2, 0.03, 0.03, 0.5, 2);
  glow(pool, "box", -PW / 2 + 0.02, 0.03, 2, 0.03, 0.03, 0.5, 2);
  for (let i = 0; i < 3; i++) {
    const z = -3 + i * 1.6;
    mesh("box", X.teak, 2.35, 0.18, z, 0.7, 0.08, 1.9, pool, 0, "Liege");
    mesh("soft", X.matte, 2.35, 0.27, z + 0.1, 0.66, 0.1, 1.5, pool);
    const back = mesh("soft", X.matte, 2.35, 0.42, z - 0.75, 0.66, 0.08, 0.5, pool);
    back.rotation.x = -0.9;
  }
  mesh("cyl", X.bronze, 2.35, 1.2, 2.6, 0.06, 2.4, 0.06, pool);
  mesh("cone", X.matte, 2.35, 2.35, 2.6, 2.8, 0.55, 2.8, pool, 0, "Sonnenschirm");
  grow(pool, V(PX, 0, PZ), 0.955);

  /* driveway, entrance canopy, gate, perimeter wall + hedge */
  const drive = new THREE.Group();
  mesh("box", X.granite, 0, 0.03, 0, 4.6, 0.05, SZ - D / 2 + 0.2, drive, 0, "Zufahrt");
  for (let i = 0; i < 4; i++) for (const sx of [-2.6, 2.6]) glow(drive, "cyl", sx, 0.35, -2.4 + i * 1.6, 0.13, 0.7, 0.13, 1.3);
  grow(drive, V(2.2, 0, D / 2 + (SZ - D / 2) / 2), 0.956);

  const canopy = new THREE.Group();
  mesh("box", X.stoneB, 0, 0, 0, 5.2, 0.34, 2.6, canopy, 0, "Vordach");
  mesh("box", X.woodB, 0, -0.19, 0, 5.0, 0.04, 2.4, canopy);
  for (const x of [-1.6, 0, 1.6]) glow(canopy, "cyl", x, -0.22, 0.4, 0.16, 0.02, 0.16, 2.2);
  piece(canopy, 4, [
    { p: 0.6, pos: V(2.2, 3.0 + 7, D / 2 + 1.3), rot: V(0, 0.3, 0) },
    { p: 0.625, pos: V(2.2, 3.0 + 0.15, D / 2 + 1.3), rot: V(0, 0.02, 0), e: E.lower },
    { p: 0.632, pos: V(2.2, 3.0, D / 2 + 1.3), rot: V(), e: E.settle },
  ], { explode: V(1.5, 1.5, 5), building: true });

  // stone corner pilasters frame the glass volume
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz], i) => {
    const g = new THREE.Group();
    mesh("box", X.stoneB, 0, (o.ROOF_Y + 0.9) / 2, 0, 0.62, o.ROOF_Y + 0.9, 0.62, g, 0, "Natursteinlisene");
    piece(g, 4, [
      { p: 0.6 + i * 0.006, pos: V(sx * (W / 2 + 0.36), 0, sz * (D / 2 + 0.32)), scl: V(1, 0.001, 1) },
      { p: 0.635 + i * 0.006, pos: V(sx * (W / 2 + 0.36), 0, sz * (D / 2 + 0.32)), scl: V(1, 1, 1), e: E.inOut },
    ], { explode: V(sx * 4, 2, sz * 4), building: true });
  });

  const gate = new THREE.Group();
  const GX0 = -0.35, GX1 = 4.35, GZ = SZ + 0.25;
  mesh("box", X.stone, GX0, 1.2, 0, 0.7, 2.4, 0.7, gate, 0, "Einfahrtstor");
  mesh("box", X.stone, GX1, 1.2, 0, 0.7, 2.4, 0.7, gate);
  glow(gate, "box", GX0, 2.45, 0, 0.5, 0.06, 0.5, 1.4);
  glow(gate, "box", GX1, 2.45, 0, 0.5, 0.06, 0.5, 1.4);
  const leafL = new THREE.Group(), leafR = new THREE.Group();
  for (let s = 0; s < 9; s++) {
    mesh("box", X.bronze, -1.0 + s * 0.25, 1.05, 0, 0.1, 1.9, 0.06, leafL);
    mesh("box", X.bronze, -1.0 + s * 0.25, 1.05, 0, 0.1, 1.9, 0.06, leafR);
  }
  gate.add(leafL, leafR);
  grow(gate, V(0, 0, GZ), 0.955, 0.01);

  const hedges = new THREE.Group();
  const seg = (x: number, z: number, w: number, d: number) => {
    mesh("box", X.stone, x, 0.3, z, w, 0.6, d, hedges);
    mesh("soft", X.hedge, x, 1.15, z, w, 1.1, d * 0.85, hedges, 0, "Hecke");
  };
  seg((-SX - 0.4 + GX0 - 0.35) / 2, SZ + 0.25, GX0 - 0.35 + SX + 0.4, 0.7);
  seg((GX1 + 0.35 + SX + 0.4) / 2, SZ + 0.25, SX + 0.4 - GX1 - 0.35, 0.7);
  seg(0, -SZ - 0.25, 2 * SX + 0.8, 0.7);
  seg(-SX - 0.25, 0, 0.7, 2 * SZ);
  seg(SX + 0.25, 0, 0.7, 2 * SZ);
  grow(hedges, V(), 0.957, 0.014);

  /* garden planting */
  const plant = (kind: "palm" | "cypress" | "olive", x: number, z: number, s: number, t0: number) => {
    const g = new THREE.Group();
    if (kind === "cypress") {
      mesh("cone", X.cypress, 0, 3.6 * s, 0, 1.4 * s, 7.2 * s, 1.4 * s, g, 0, "Zypresse");
      mesh("ico", X.cypress, 0, 1.6 * s, 0, 1.35 * s, 3 * s, 1.35 * s, g);
    } else if (kind === "olive") {
      mesh("cyl", X.palmTrunk, 0, 1.0 * s, 0, 0.3 * s, 2 * s, 0.3 * s, g);
      mesh("ico", X.leaf, 0, 2.8 * s, 0, 3.8 * s, 2.6 * s, 3.8 * s, g, 0, "Olivenbaum");
      mesh("ico", X.leaf, 0.7 * s, 3.4 * s, -0.4 * s, 2.4 * s, 1.8 * s, 2.4 * s, g);
      glow(g, "cyl", 0.9, 0.08, 0.9, 0.18, 0.1, 0.18, 1.6);
    } else {
      const h = 8 * s;
      mesh("cyl", X.palmTrunk, 0, h / 2, 0, 0.42, h, 0.42, g, 0, "Palme");
      for (let f = 0; f < 9; f++) {
        const a = (f / 9) * Math.PI * 2;
        const fr = mesh("box", X.frond, Math.cos(a) * 1.4, h - 0.3, Math.sin(a) * 1.4, 3.3, 0.05, 0.75, g, -a);
        fr.rotateZ(-0.45);
      }
      glow(g, "cyl", 0.7, 0.08, 0.7, 0.18, 0.1, 0.18, 2);
    }
    piece(g, 5, [
      { p: t0, pos: V(x, 0, z), scl: V(0.001, 0.001, 0.001), rot: V(0, x, 0) },
      { p: t0 + 0.016, pos: V(x, 0, z), scl: V(1, 1, 1), rot: V(0, x + 0.4, 0), e: E.settle },
    ], { building: false });
  };
  plant("olive", -2.0, SZ - 1.4, 0.75, 0.962);
  plant("palm", 6.2, SZ - 1.3, 1.08, 0.964);
  for (let i = 0; i < 9; i++) plant("cypress", -10.4 + i * 2.6, -SZ + 1.0, 0.9 + (i % 2) * 0.12, 0.96 + i * 0.0018);
  plant("olive", 9.2, 6.6, 1, 0.966);
  plant("olive", 9.6, -1.5, 0.9, 0.968);
  plant("olive", -10.8, 8.2, 0.85, 0.97);
  // lawn panels on the east garden with stepping stones
  const lawn = new THREE.Group();
  mesh("box", X.lawn, 0, 0.04, 0, 4.6, 0.04, 2 * SZ - 2, lawn, 0, "Garten");
  for (let i = 0; i < 6; i++) mesh("box", X.stone, -0.8 + (i % 2) * 0.6, 0.07, -7.5 + i * 3, 1.1, 0.04, 0.7, lawn);
  grow(lawn, V(SX - 2.6, 0, 0), 0.955);

  /* entrance: glass sliding doors under the canopy (they part when the car arrives) + facade uplights */
  const doors = new THREE.Group();
  mesh("box", X.bronze, 0, 2.5, 0, 1.5, 0.1, 0.12, doors, 0, "Eingangstür");
  mesh("box", X.bronze, -0.72, 1.25, 0, 0.06, 2.5, 0.12, doors);
  mesh("box", X.bronze, 0.72, 1.25, 0, 0.06, 2.5, 0.12, doors);
  const doorL = mesh("box", X.tint, -0.33, 1.22, 0.05, 0.66, 2.4, 0.04, doors, 0, "Eingangstür");
  const doorR = mesh("box", X.tint, 0.33, 1.22, 0.08, 0.66, 2.4, 0.04, doors, 0, "Eingangstür");
  glow(doors, "box", 0, 2.38, 0.12, 1.3, 0.03, 0.05, 2.4);
  grow(doors, V(2.175, 0, D / 2 + 0.24), 0.6, 0.02);
  const up = new THREE.Group();
  for (let j = 0; j <= 8; j++) glow(up, "box", -W / 2 + 0.2 + ((W - 0.4) / 8) * j, 0.03, 0, 0.22, 0.04, 0.22, 2.6);
  grow(up, V(0, 0, D / 2 + 0.78), 0.956);

  /* cars: one parked, one arriving through the opening gate */
  function car(color: number, suv = false) {
    const g = new THREE.Group();
    const paint = (X.paint as THREE.MeshPhysicalMaterial).clone();
    paint.color.setHex(color);
    k.keep(paint);
    mesh("soft", paint, 0, suv ? 0.78 : 0.6, 0, 4.9, suv ? 0.85 : 0.6, 2.0, g, 0, "Fahrzeug");
    mesh("soft", X.tint, -0.35, suv ? 1.42 : 1.08, 0, suv ? 3.0 : 2.4, suv ? 0.6 : 0.48, 1.78, g);
    for (const wx of [-1.6, 1.6]) for (const wz of [-0.92, 0.92]) {
      const w = mesh("cyl", X.tint, wx, 0.36, wz, 0.72, 0.28, 0.72, g);
      w.rotation.x = Math.PI / 2;
    }
    glow(g, "box", 2.46, suv ? 0.85 : 0.66, 0, 0.04, 0.08, 1.6, 2);
    return g;
  }
  const parked = car(0xe8e7e2, true);
  piece(parked, 5, [
    { p: 0.955, pos: V(3.4, 0, 7.6), rot: V(0, Math.PI / 2, 0), scl: V(0.001, 0.001, 0.001) },
    { p: 0.962, pos: V(3.4, 0, 7.6), rot: V(0, Math.PI / 2, 0), scl: V(1, 1, 1), e: E.out },
  ], { building: false });
  const arriving = car(0x0f1012);
  piece(arriving, 5, [
    { p: 0.962, pos: V(70, 0, o.laneW), rot: V(0, Math.PI, 0) },
    { p: 0.976, pos: V(1.0, 0, o.laneW), rot: V(0, Math.PI, 0), e: E.out },
    { p: 0.984, pos: V(1.0, 0, 7.2), rot: V(0, Math.PI / 2, 0), e: E.inOut },
  ], { building: false });

  let lastL = -1;
  return {
    update(p: number, dusk: number, time: number) {
      const open = smooth(0.963, 0.972, p) * (1 - smooth(0.99, 0.998, p));
      leafL.position.x = 1.0 - open * 2.3;
      leafR.position.x = 3.0 + open * 2.3;
      const door = smooth(0.976, 0.986, p);
      doorL.position.x = -0.33 - door * 0.62;
      doorR.position.x = 0.33 + door * 0.62;
      X.waterNrm.offset.set((time * 0.012) % 1, (time * 0.008) % 1);
      const l = Math.round(dusk * 200) / 200;
      if (l !== lastL) {
        lastL = l;
        // the garden lights come on one after another, from the gate towards the house
        glows.forEach((g, i) => {
          const d = 0.06 + (i % 28) * 0.013;
          (g.m.material as THREE.MeshBasicMaterial).color.setHex(0xffd09a).multiplyScalar(0.08 + smooth(d, d + 0.08, dusk) * g.k * 1.7);
        });
      }
    },
  };
}
