import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";
import { luxMaterials, buildInterior, buildNeighbourhood, buildGarden, glassSweep, LUX_TIME } from "./luxuryWorld";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { BokehPass } from "three/examples/jsm/postprocessing/BokehPass.js";
import { CinemaShader, CLOUDS_UNIFORMS, CLOUDS_FUNCS, CLOUDS_APPLY, makeLensflare, makeDotTexture, spring, sunOnScreen, createGrass, createStyle, CLAY_SKY, type StyleMode } from "./cinema";

/**
 * «Ein Bauwerk entsteht» — v3: an architectural CGI film in real time.
 *
 * Chapters (global scroll progress P):
 *   BAUPLAN   0.00–0.08  the finished building is drafted as glowing line-work
 *   BAU       0.08–0.56  a realistic precast construction sequence (construction time p 0→0.8)
 *   RÖNTGEN   0.56–0.66  the skin dissolves, services glow, a section plane cuts the building
 *   EXPLOSION 0.66–0.84  every component separates in space and is reassembled
 *   FINALE    0.84–1.00  the site becomes a landscaped plaza, sunset, lit windows, hero shot
 *
 * Realism: graded sky dome + sun (also drives image-based lighting), AgX tone mapping, soft shadows,
 * ground-truth ambient occlusion and a gentle bloom (desktop), rounded edges on every concrete
 * element, procedural concrete with stains/pores/formwork, aluminium window units, steel connection
 * plates, piles, membrane, rebar, rooftop plant, solar array, a Swiss village context, roads and street lights.
 * Motion: precast elements are lowered by crane with weight — decelerated descent, pendulum sway
 * while suspended, a damped settle on contact — and a continuous, damped "dolly" camera.
 *
 * Structural elements are instanced (one draw call per element type) and animated per instance.
 */

export type Anchor = { x: number; y: number; visible: boolean };
export type ExplodeTag = Anchor & { label: string };

export type ConstructionScene = {
  setStyle: (m: StyleMode) => void;
  setProgress: (p: number) => void;
  setPointer: (x: number, y: number) => void;
  setVisible: (v: boolean) => void;
  setHoverPoint: (x: number | null, y: number | null) => void;
  setClick: (x: number, y: number) => void;
  onStage: (cb: (stage: number) => void) => void;
  onAnchor: (cb: (a: Anchor, stage: number) => void) => void;
  onExplode: (cb: (tags: ExplodeTag[], amount: number) => void) => void;
  onHover: (cb: (label: string | null) => void) => void;
  onDusk: (cb: (d: number) => void) => void;
  onTone: (cb: (t: number) => void) => void;
  resize: () => void;
  dispose: () => void;
};

/** construction-time stage boundaries (used for the UI list) */
export const STAGES = [0, 0.1, 0.2, 0.36, 0.48, 0.66, 0.8, 0.95] as const;
export const STAGE_INDEX = (p: number) => {
  for (let i = STAGES.length - 1; i >= 0; i--) if (p >= STAGES[i]) return Math.min(i, 7);
  return 0;
};

/* ── easing: weight, not cartoon ───────────────────────────────────── */
type Ease = (t: number) => number;
const E = {
  inOut: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out: (t: number) => 1 - Math.pow(1 - t, 3),
  /** heavy descent: long deceleration as the load approaches its bearing */
  lower: (t: number) => 1 - Math.pow(1 - t, 4),
  /** contact: a tiny damped settle (no bounce) */
  settle: (t: number) => 1 - Math.pow(1 - t, 3) * Math.cos(t * Math.PI * 1.5),
  /** controlled snap used for reassembly */
  snap: (t: number) => {
    const c1 = 0.9, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
};
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, t: number) => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};
const rand = (() => {
  let s = 7;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
})();

/* ── procedural textures ───────────────────────────────────────────── */
function valueNoise(size: number, n: number) {
  const grid = new Float32Array((n + 1) * (n + 1)).map(() => rand());
  const s = (t: number) => t * t * (3 - 2 * t);
  const at = (xx: number, yy: number) => grid[yy * (n + 1) + xx];
  return (x: number, y: number) => {
    const fx = (x / size) * n, fy = (y / size) * n;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = s(fx - x0), ty = s(fy - y0);
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx;
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
    return a + (b - a) * ty;
  };
}
/** concrete: cloudy cast surface, pores, faint vertical weathering streaks, optional board joints */
function concreteCanvas(size: number, base: number, variance: number, boards = 0) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const o1 = valueNoise(size, 5), o2 = valueNoise(size, 18), o3 = valueNoise(size, 60);
  const streak = valueNoise(size, 40);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const k = (y * size + x) * 4;
      let v = base + (o1(x, y) - 0.5) * variance * 1.3 + (o2(x, y) - 0.5) * variance * 0.7 + (o3(x, y) - 0.5) * variance * 0.4;
      v -= Math.max(0, streak(x, 0) - 0.62) * 70 * (y / size); // run-off streaks, stronger towards the bottom
      if (rand() > 0.9965) v -= 55; // pores
      img.data[k] = v + 2;
      img.data[k + 1] = v;
      img.data[k + 2] = v - 5;
      img.data[k + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  if (boards) {
    const step = size / boards;
    ctx.fillStyle = "#000";
    for (let y = 0; y < size; y += step) {
      ctx.globalAlpha = 0.1;
      ctx.fillRect(0, y, size, 1.5);
      ctx.globalAlpha = 0.04;
      ctx.fillRect(0, y + 2, size, 3);
    }
  }
  return c;
}
function noiseCanvas(size: number, rgb: [number, number, number], variance: number, freq = 20) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const o1 = valueNoise(size, 6), o2 = valueNoise(size, freq);
  for (let i = 0; i < size * size; i++) {
    const x = i % size, y = (i / size) | 0;
    const n = (o1(x, y) - 0.5) * variance + (o2(x, y) - 0.5) * variance * 0.6 + (rand() - 0.5) * variance * 0.5;
    img.data[i * 4] = rgb[0] + n;
    img.data[i * 4 + 1] = rgb[1] + n;
    img.data[i * 4 + 2] = rgb[2] + n;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
function normalFromHeight(src: HTMLCanvasElement, strength = 2) {
  const size = src.width;
  const h = src.getContext("2d")!.getImageData(0, 0, size, size).data;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const out = ctx.createImageData(size, size);
  const at = (x: number, y: number) => h[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const k = (y * size + x) * 4;
      out.data[k] = ((-dx / len) * 0.5 + 0.5) * 255;
      out.data[k + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
      out.data[k + 2] = (1 / len) * 255;
      out.data[k + 3] = 255;
    }
  ctx.putImageData(out, 0, 0);
  return c;
}
function tex(canvas: HTMLCanvasElement, srgb: boolean, repeat = 1) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ── pieces ─────────────────────────────────────────────────────────── */
type Key = { p: number; pos?: THREE.Vector3; rot?: THREE.Vector3; scl?: THREE.Vector3; e?: Ease };
type FullKey = { p: number; pos: THREE.Vector3; rot: THREE.Vector3; scl: THREE.Vector3 };
type Piece = {
  obj: THREE.Object3D;
  keys: FullKey[];
  eases: Ease[];
  stage: number;
  explode: THREE.Vector3;
  explodeRot: THREE.Vector3;
  showFrom: number;
  hideFrom?: number;
  /** crane-hung window: sway + rope while descending */
  hang?: [number, number];
  /** top of the element above its origin (for the rope) */
  top: number;
  building: boolean;
};
type IGroup = { mesh: THREE.InstancedMesh; objs: THREE.Object3D[]; local?: THREE.Matrix4 };

export function createConstructionScene(canvas: HTMLCanvasElement, opts: { lowPower: boolean; still?: boolean }): ConstructionScene {
  const low = opts.lowPower;
  const post = !low;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !post, alpha: false, powerPreference: "high-performance" });
  let DPR = Math.min(window.devicePixelRatio, low ? 1.25 : 1.6);
  renderer.setPixelRatio(DPR);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.localClippingEnabled = true;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.3, 5000);
  const disposables: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

  /* ── sky, sun, image-based lighting ───────────────────────────────── */
  const skyMat = keep(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color() },
        horizon: { value: new THREE.Color() },
        bottom: { value: new THREE.Color() },
        sunDir: { value: new THREE.Vector3(0, 1, 0) },
        sunCol: { value: new THREE.Color() },
        sunAmt: { value: 1 },
        uCloudT: { value: 0 },
        uCloudAmt: { value: 0.95 },
        uCloudLight: { value: 1 },
      },
      vertexShader: `varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
      fragmentShader: CLOUDS_UNIFORMS + CLOUDS_FUNCS + `uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom;
uniform vec3 sunDir; uniform vec3 sunCol; uniform float sunAmt;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 c = mix(horizon, top, pow(clamp(h, 0.0, 1.0), 0.36));
  c = mix(c, bottom, smoothstep(0.0, -0.06, h));
  ${CLOUDS_APPLY}
  float s = max(dot(d, normalize(sunDir)), 0.0);
  c += sunCol * sunAmt * (pow(s, 5.0) * 0.22 + pow(s, 120.0) * 0.9 + smoothstep(0.9994, 0.9997, s) * 7.0);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    })
  );
  const skyGeo = keep(new THREE.SphereGeometry(2000, 48, 24));
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -2;
  scene.add(skyMesh);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(skyGeo, skyMat));
  const pmrem = keep(new THREE.PMREMGenerator(renderer));
  let envRT: THREE.WebGLRenderTarget | null = null;
  let envKey = -1;
  const sunDir = V();
  const SKY = {
    day: [new THREE.Color(0x5b8ccc), new THREE.Color(0xe4e9ea).multiplyScalar(1.12), new THREE.Color(0x8b8a80)],
    dusk: [new THREE.Color(0x1f3466), new THREE.Color(0xe39a76), new THREE.Color(0x2c2a2b)],
    ink: [new THREE.Color(0x0b0d0c), new THREE.Color(0x141917), new THREE.Color(0x0b0d0c)],
  };
  const skyU = skyMat.uniforms;
  function setSky(dusk: number, tone: number) {
    (["top", "horizon", "bottom"] as const).forEach((k, i) => {
      (skyU[k].value as THREE.Color).copy(SKY.day[i]).lerp(SKY.dusk[i], dusk).lerp(SKY.ink[i], tone);
    });
    skyU.sunAmt.value = 1 - tone;
  }
  function setSun(elevDeg: number, azDeg: number) {
    const phi = THREE.MathUtils.degToRad(90 - elevDeg);
    const theta = THREE.MathUtils.degToRad(azDeg);
    sunDir.setFromSphericalCoords(1, phi, theta);
    (skyU.sunDir.value as THREE.Vector3).copy(sunDir);
  }
  function refreshEnv(key: number) {
    if (key === envKey) return;
    envKey = key;
    const rt = pmrem.fromScene(envScene, 0, 1, 4000);
    envRT?.dispose();
    envRT = rt;
    scene.environment = rt.texture;
  }
  const LT = { exp: 1.0, env: 0.55, sun: 3.4, hemi: 0.3 };
  scene.environmentIntensity = LT.env;

  const hemi = new THREE.HemisphereLight(0xdfe8f2, 0x8a7d68, 0.35);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1de, 3.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(low ? 768 : 2048, low ? 768 : 2048);
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 30, bottom: -18, near: 1, far: 160 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target);

  scene.fog = new THREE.Fog(0xcdd6dc, 140, 560);

  /* ── materials ─────────────────────────────────────────────────────── */
  const TS = low ? 256 : 512;
  const concA = concreteCanvas(TS, 190, 24), concB = concreteCanvas(TS, 182, 28, 7);
  const mapA = keep(tex(concA, true)), nrmA = keep(tex(normalFromHeight(concA, 1.4), false));
  const mapB = keep(tex(concB, true)), nrmB = keep(tex(normalFromHeight(concB, 2.0), false));
  const soilC = noiseCanvas(256, [128, 106, 82], 60, 30);
  const soilMap = keep(tex(soilC, true)), soilNrm = keep(tex(normalFromHeight(soilC, 3), false));
  const grassMap = keep(tex(noiseCanvas(256, [104, 124, 78], 34, 40), true, 1));
  const asphaltMap = keep(tex(noiseCanvas(256, [70, 71, 70], 18, 60), true, 1));
  const cut = new THREE.Plane(V(-1, 0, 0), 80);
  const std = (o: THREE.MeshStandardMaterialParameters) => keep(new THREE.MeshStandardMaterial(o));
  const M = {
    conc: std({ color: 0xd2cdc3, map: mapA, normalMap: nrmA, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.86 }),
    conc2: std({ color: 0xc8c3b8, map: mapA, normalMap: nrmA, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.9 }),
    board: std({ color: 0xcfcac0, map: mapB, normalMap: nrmB, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.9 }),
    dark: std({ color: 0xa9a397, map: mapA, normalMap: nrmA, roughness: 0.94 }),
    soil: std({ color: 0xffffff, map: soilMap, normalMap: soilNrm, normalScale: new THREE.Vector2(1, 1), roughness: 1 }),
    pit: std({ color: 0x8a7458, map: soilMap, normalMap: soilNrm, roughness: 1 }),
    grass: std({ color: 0xa8b88c, map: grassMap, roughness: 1 }),
    paving: std({ color: 0xded8cc, map: mapA, normalMap: nrmA, roughness: 0.92 }),
    asphalt: std({ color: 0x8c8d8b, map: asphaltMap, roughness: 0.96 }),
    membrane: std({ color: 0x2a2c2b, roughness: 0.55, metalness: 0.1 }),
    rebar: std({ color: 0x6b4a33, metalness: 0.6, roughness: 0.55 }),
    steel: std({ color: 0x3b3e3c, metalness: 0.85, roughness: 0.38 }),
    alu: std({ color: 0x7d8284, metalness: 0.85, roughness: 0.32 }),
    spandrel: std({ color: 0x3b3229, metalness: 0.75, roughness: 0.32 }),
    crane: std({ color: 0xe6e1d6, metalness: 0.35, roughness: 0.5 }),
    green: std({ color: 0x17a05b, metalness: 0.2, roughness: 0.45 }),
    machine: std({ color: 0x2b2d2a, metalness: 0.4, roughness: 0.55 }),
    fence: std({ color: 0x7a7d77, metalness: 0.5, roughness: 0.5, transparent: true, opacity: 0.5 }),
    tree: std({ color: 0x2d573a, roughness: 0.85, flatShading: true }),
    leaf: std({ color: 0x55703c, roughness: 0.9, flatShading: true }),
    trunk: std({ color: 0x5a4636, roughness: 1 }),
    context: std({ color: 0xdcd6cc, map: mapA, roughness: 0.9 }),
    lamp: std({ color: 0x2b2d2a, metalness: 0.6, roughness: 0.4, emissive: 0xffc78a, emissiveIntensity: 0 }),
    solar: std({ color: 0x1b2430, metalness: 0.6, roughness: 0.22 }),
    glass: keep(
      new THREE.MeshPhysicalMaterial({
        color: 0xc6d4d4,
        metalness: 0.05,
        roughness: 0.03,
        transparent: true,
        opacity: 0.2,
        ior: 1.5,
        reflectivity: 0.7,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
        envMapIntensity: 1.8,
        emissive: 0xffb46e,
        emissiveIntensity: 0,
      })
    ),
  };
  const structural = [M.conc, M.conc2, M.board, M.dark];
  structural.forEach((m) => {
    m.transparent = true;
    m.side = THREE.DoubleSide;
    m.clippingPlanes = [cut];
  });
  [M.glass, M.alu, M.spandrel, M.rebar, M.steel].forEach((m) => (m.clippingPlanes = [cut]));
  // premium palette: travertine, marble, walnut/oak/teak, bronze, brass, water, lawn, hedges
  const X = luxMaterials({ keep, rand, cut, low });
  glassSweep(M.glass, 0.13); // reflections drift across the curtain wall

  /* ── geometry helpers ──────────────────────────────────────────────── */
  const geoCache = new Map<string, THREE.BufferGeometry>();
  function rbox(w: number, h: number, d: number, r = 0.035) {
    const key = `r${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}|${r}`;
    let g = geoCache.get(key);
    if (!g) {
      g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.2, h / 2.2, d / 2.2));
      const uv = g.attributes.uv as THREE.BufferAttribute;
      const nrm = g.attributes.normal as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) {
        const ax = Math.abs(nrm.getX(i)), ay = Math.abs(nrm.getY(i));
        uv.setXY(i, (uv.getX(i) * (ax > 0.5 ? d : w)) / 5, (uv.getY(i) * (ay > 0.5 ? d : h)) / 5);
      }
      keep(g);
      geoCache.set(key, g);
    }
    return g;
  }
  function box(w: number, h: number, d: number) {
    const key = `b${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}`;
    let g = geoCache.get(key);
    if (!g) {
      g = keep(new THREE.BoxGeometry(w, h, d));
      geoCache.set(key, g);
    }
    return g;
  }

  const model = new THREE.Group();
  scene.add(model);
  const pieces: Piece[] = [];
  const hoverables: THREE.Object3D[] = [];
  const groups: IGroup[] = [];

  function instanced(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], count: number, label: string, shadow = true) {
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.userData.label = label;
    mesh.count = 0;
    model.add(mesh);
    hoverables.push(mesh);
    const g: IGroup = { mesh, objs: [] };
    groups.push(g);
    return g;
  }
  /** a second instanced mesh that follows the objects of another group with a fixed local offset */
  function linked(of: IGroup, geo: THREE.BufferGeometry, mat: THREE.Material, label: string, local = new THREE.Matrix4(), shadow = true) {
    const mesh = new THREE.InstancedMesh(geo, mat, 400);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.userData.label = label;
    mesh.count = 0;
    model.add(mesh);
    hoverables.push(mesh);
    const g: IGroup = { mesh, objs: of.objs, local };
    groups.push(g);
    return g;
  }
  function slot(g: IGroup, dims: [number, number, number]) {
    const o = new THREE.Object3D();
    o.userData.dims = dims;
    g.objs.push(o);
    return o;
  }

  function piece(obj: THREE.Object3D, stage: number, keys: Key[], o: { explode?: THREE.Vector3; explodeRot?: THREE.Vector3; hideFrom?: number; hang?: [number, number]; top?: number; building?: boolean } = {}) {
    const full: FullKey[] = [];
    const eases: Ease[] = [];
    let last = { pos: V(), rot: V(), scl: V(1, 1, 1) };
    keys.forEach((k) => {
      last = { pos: k.pos ?? last.pos, rot: k.rot ?? last.rot, scl: k.scl ?? last.scl };
      full.push({ p: k.p, pos: last.pos.clone(), rot: last.rot.clone(), scl: last.scl.clone() });
      eases.push(k.e ?? E.inOut);
    });
    if (!obj.parent) model.add(obj);
    pieces.push({
      obj,
      keys: full,
      eases,
      stage,
      explode: o.explode ?? V(),
      explodeRot: o.explodeRot ?? V(),
      showFrom: keys[0].p,
      hideFrom: o.hideFrom,
      hang: o.hang,
      top: o.top ?? 0.5,
      building: o.building ?? stage >= 1,
    });
  }
  /** a precast element lowered by crane: hangs high, descends with weight, settles on its bearing */
  function craned(obj: THREE.Object3D, stage: number, at: THREE.Vector3, t0: number, dur: number, o: { yaw?: number; drop?: number; explode?: THREE.Vector3; explodeRot?: THREE.Vector3; top?: number } = {}) {
    const drop = o.drop ?? 9;
    const yaw = o.yaw ?? 0.5;
    piece(
      obj,
      stage,
      [
        { p: t0, pos: V(at.x, at.y + drop, at.z), rot: V(0, yaw, 0) },
        { p: t0 + dur * 0.78, pos: V(at.x, at.y + 0.18, at.z), rot: V(0, yaw * 0.08, 0), e: E.lower },
        { p: t0 + dur, pos: at.clone(), rot: V(), e: E.settle },
      ],
      { explode: o.explode, explodeRot: o.explodeRot, hang: [t0, t0 + dur * 0.8], top: o.top }
    );
  }

  /* ════════════════════════════════════════════════════════════════════
     ARCHITECTURE  (5 storeys desktop, 4 mobile)
     ════════════════════════════════════════════════════════════════════ */
  const W = 12, D = 8, H = 3.1, LEVELS = low ? 4 : 5, SLAB = 0.32;
  const ROOF_Y = LEVELS * H;
  const colX = [-W / 2 + 0.3, -W / 4 + 0.15, 0, W / 4 - 0.15, W / 2 - 0.3];
  const colZ = [-D / 2 + 0.3, 0, D / 2 - 0.3];
  const levelY = (L: number) => L * H;

  /* ── 01 Baugrund: terrain tiles (instanced), excavation ── */
  const T = 2;
  const PIT_X = W / 2 + 0.8, PIT_Z = D / 2 + 0.8;
  const tileGeo = rbox(T - 0.012, 1.2, T - 0.012, 0.025);
  const tilesPit = instanced(tileGeo, M.pit, 200, "Baugrund");
  const tilesNear = instanced(tileGeo, [M.soil, M.soil, M.soil, X.stone, M.soil, M.soil], 200, "Baugrund");
  const tilesFar = instanced(tileGeo, [M.soil, M.soil, M.soil, X.lawn, M.soil, M.soil], 200, "Baugrund");
  const SX = 12, SZ = 10; // half extents of the site in metres
  for (let ix = -SX / T; ix < SX / T; ix++)
    for (let iz = -SZ / T; iz < SZ / T; iz++) {
      const cx = ix * T + T / 2, cz = iz * T + T / 2;
      const inPit = Math.abs(cx) < PIT_X && Math.abs(cz) < PIT_Z;
      const dist = Math.hypot(cx, cz) / 15;
      const g = inPit ? tilesPit : dist < 0.62 ? tilesNear : tilesFar;
      const o = slot(g, [T, 1.2, T]);
      const t0 = 0.004 + dist * 0.06;
      const keys: Key[] = [
        { p: t0, pos: V(cx, -6, cz), rot: V(0.12 * (ix % 2 ? 1 : -1), 0, 0.1) },
        { p: t0 + 0.03, pos: V(cx, -0.6, cz), rot: V(), e: E.settle },
      ];
      if (inPit) keys.push({ p: 0.07 + dist * 0.02, pos: V(cx, -0.6, cz) }, { p: 0.1 + dist * 0.02, pos: V(cx, -1.4, cz), e: E.inOut });
      else {
        const f0 = 0.951 + dist * 0.012;
        keys.push(
          { p: f0, pos: V(cx, -0.6, cz), rot: V() },
          { p: f0 + 0.006, pos: V(cx, 0.5, cz), rot: V(Math.PI / 2, 0, 0), e: E.inOut },
          { p: f0 + 0.014, pos: V(cx, -0.6, cz), rot: V(Math.PI, 0, 0), e: E.settle }
        );
      }
      const r = Math.hypot(cx, cz) || 1;
      piece(o, 0, keys, { explode: V((cx / r) * 3, -3.4, (cz / r) * 3), explodeRot: V(0.1, 0, -0.08), building: false });
    }

  /* ── environment ring: lawn, roads, sidewalks, context city, street lights, forest ── */
  {
    const ring: [number, number, number, number][] = [
      [-300, 300, SZ, 300],
      [-300, 300, -300, -SZ],
      [-300, -SX, -SZ, SZ],
      [SX, 300, -SZ, SZ],
    ];
    ring.forEach(([x0, x1, z0, z1]) => {
      const w = x1 - x0, d = z1 - z0;
      const g = keep(new THREE.PlaneGeometry(w, d));
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 14, (uv.getY(i) * d) / 14);
      const m = new THREE.Mesh(g, M.grass);
      m.rotation.x = -Math.PI / 2;
      m.position.set((x0 + x1) / 2, -0.01, (z0 + z1) / 2);
      m.receiveShadow = true;
      model.add(m);
    });
    const road = (x: number, z: number, w: number, d: number) => {
      const g = keep(new THREE.PlaneGeometry(w, d));
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 10, (uv.getY(i) * d) / 10);
      const m = new THREE.Mesh(g, M.asphalt);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.005, z);
      m.receiveShadow = true;
      model.add(m);
    };
    road(0, SZ + 6, 600, 7);
    road(SX + 7, -150 + SZ + 2.5, 7, 300);
    const walk = (x: number, z: number, w: number, d: number) => {
      const m = new THREE.Mesh(box(w, 0.14, d), M.paving);
      m.position.set(x, 0.07, z);
      m.receiveShadow = true;
      model.add(m);
    };
    walk(0, SZ + 1.6, 600, 1.8);
    walk(SX + 2.6, -150 + SZ + 2.5, 1.8, 300);
    const dashes = new THREE.InstancedMesh(box(1.6, 0.02, 0.14), M.paving, 80);
    for (let i = 0; i < 40; i++) dashes.setMatrixAt(i, new THREE.Matrix4().makeTranslation(-120 + i * 6, 0.02, SZ + 6));
    for (let i = 0; i < 40; i++) dashes.setMatrixAt(40 + i, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(SX + 7, 0.02, SZ + 2 - i * 6));
    model.add(dashes);
  }
  const lamps = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const x = -14 + i * 7;
    const pole = new THREE.Mesh(box(0.12, 4.2, 0.12), M.machine);
    pole.position.set(x, 2.1, SZ + 2.7);
    pole.castShadow = true;
    const head = new THREE.Mesh(box(0.9, 0.16, 0.3), M.lamp);
    head.position.set(x, 4.2, SZ + 3.05);
    lamps.add(pole, head);
  }
  model.add(lamps);

  /* ── 02 Fundament: piles driven, membrane laid, rebar mats lowered, slab poured ── */
  const pileG = instanced(keep(new THREE.CylinderGeometry(0.28, 0.28, 4, 14)), M.conc2, 20, "Bohrpfahl");
  {
    let i = 0;
    for (const x of colX)
      for (const z of colZ) {
        const o = slot(pileG, [0.56, 4, 0.56]);
        const t0 = 0.1 + i * 0.0028;
        // pile driving: hangs above, then is driven down in strokes
        piece(o, 1, [
          { p: t0, pos: V(x, 5.6, z) },
          { p: t0 + 0.006, pos: V(x, 2.2, z), e: E.lower },
          { p: t0 + 0.01, pos: V(x, 0.4, z), e: E.out },
          { p: t0 + 0.014, pos: V(x, -1.2, z), e: E.out },
          { p: t0 + 0.019, pos: V(x, -2.6, z), e: E.settle },
        ], { explode: V(0, -4.2, 0) });
        i++;
      }
  }
  const membrane = new THREE.Mesh(box(W + 1.4, 0.03, D + 1.4), M.membrane);
  membrane.receiveShadow = true;
  membrane.userData.label = "Abdichtung";
  hoverables.push(membrane);
  piece(membrane, 1, [
    { p: 0.142, pos: V(-W / 2 - 0.7, -0.78, 0), scl: V(0.001, 1, 1) },
    { p: 0.158, pos: V(0, -0.78, 0), scl: V(1, 1, 1), e: E.inOut },
  ], { explode: V(0, -2.4, 0) });
  const rebarX = instanced(box(W + 0.4, 0.05, 0.05), M.rebar, 40, "Bewehrung", false);
  const rebarZ = instanced(box(0.05, 0.05, D + 0.4), M.rebar, 40, "Bewehrung", false);
  {
    let i = 0;
    for (let z = -D / 2; z <= D / 2 + 0.01; z += 0.5) {
      const o = slot(rebarX, [W, 0.05, 0.05]);
      craned(o, 1, V(0, -0.52, z), 0.152 + (i % 4) * 0.003, 0.012, { drop: 5, yaw: 0.15, explode: V(0, -1.4, 0), top: 0 });
      i++;
    }
    i = 0;
    for (let x = -W / 2; x <= W / 2 + 0.01; x += 0.5) {
      const o = slot(rebarZ, [0.05, 0.05, D]);
      craned(o, 1, V(x, -0.47, 0), 0.158 + (i % 4) * 0.003, 0.012, { drop: 5, yaw: 0.15, explode: V(0, -1.2, 0), top: 0 });
      i++;
    }
  }
  const baseSlab = new THREE.Mesh(rbox(W + 1.2, 0.8, D + 1.2, 0.05), M.dark);
  baseSlab.castShadow = baseSlab.receiveShadow = true;
  baseSlab.userData.label = "Bodenplatte";
  hoverables.push(baseSlab);
  piece(baseSlab, 1, [
    { p: 0.172, pos: V(0, -0.78, 0), scl: V(1, 0.001, 1) },
    { p: 0.198, pos: V(0, -0.4, 0), scl: V(1, 1, 1), e: E.inOut },
  ], { explode: V(0, -1.8, 0) });

  /* ── 03/04 Tragwerk + Decken: precast columns, beams, core, hollow-core planks, level by level ── */
  const CH = H - SLAB;
  const colGroup = instanced(rbox(0.42, CH, 0.42, 0.03), M.board, LEVELS * 15, "Stütze");
  linked(colGroup, box(0.7, 0.04, 0.7), M.steel, "Stützenfuss", new THREE.Matrix4().makeTranslation(0, -CH / 2 + 0.02, 0));
  linked(colGroup, box(0.5, 0.1, 0.5), M.steel, "Konsole", new THREE.Matrix4().makeTranslation(0, CH / 2 - 0.06, 0), false);
  const spanX = colX[1] - colX[0], spanZ = colZ[1] - colZ[0];
  const beamXG = instanced(rbox(spanX - 0.42, 0.5, 0.32, 0.03), M.conc, LEVELS * 12, "Unterzug");
  linked(beamXG, box(0.03, 0.42, 0.36), M.steel, "Stahlverbindung", new THREE.Matrix4().makeTranslation(-(spanX - 0.42) / 2 - 0.01, 0, 0), false);
  linked(beamXG, box(0.03, 0.42, 0.36), M.steel, "Stahlverbindung", new THREE.Matrix4().makeTranslation((spanX - 0.42) / 2 + 0.01, 0, 0), false);
  const beamZG = instanced(rbox(0.32, 0.5, spanZ - 0.42, 0.03), M.conc, LEVELS * 10, "Unterzug");
  const coreG = instanced(rbox(2.6, CH, 0.24, 0.03), M.board, LEVELS * 2, "Kernwand");
  const coreSG = instanced(rbox(0.24, CH, 2.1, 0.03), M.board, LEVELS * 2, "Kernwand");
  const PLANKS = 4;
  const plankW = W / PLANKS;
  const plankG = instanced(rbox(plankW - 0.03, SLAB, D + 0.2, 0.025), M.conc2, LEVELS * PLANKS, "Hohldielen-Decke");
  const edgeBandG = instanced(rbox(W + 0.24, 0.42, 0.2, 0.02), X.stoneB, LEVELS, "Deckenstirn (Travertin)");
  for (let L = 0; L < LEVELS; L++) {
    const yb = levelY(L);
    const lv = 0.28 / LEVELS;
    const t0 = 0.2 + L * lv;
    const lift = L * 4.4;
    let n = 0;
    for (const z of colZ)
      for (const x of colX) {
        const o = slot(colGroup, [0.42, CH, 0.42]);
        craned(o, 2, V(x, yb + CH / 2, z), t0 + n * lv * 0.03, lv * 0.32, { drop: 7 + (n % 3), yaw: 0.6, explode: V(x * 0.08, 1.2 + lift, z * 0.1), top: CH / 2 });
        n++;
      }
    [-1.05, 1.05].forEach((z, i) => {
      const o = slot(coreG, [2.6, CH, 0.24]);
      craned(o, 2, V(W / 4 + 0.6, yb + CH / 2, z), t0 + lv * (0.08 + i * 0.04), lv * 0.34, { drop: 8, yaw: 0.25, explode: V(1.5, 1.4 + lift, z * 0.8), top: CH / 2 });
    });
    [W / 4 - 0.58, W / 4 + 1.78].forEach((x, i) => {
      const o = slot(coreSG, [0.24, CH, 2.1]);
      craned(o, 2, V(x, yb + CH / 2, 0), t0 + lv * (0.16 + i * 0.04), lv * 0.34, { drop: 8, yaw: 0.25, explode: V(1.5 + i, 1.4 + lift, 0), top: CH / 2 });
    });
    const by = yb + CH - 0.25;
    let b = 0;
    for (const z of colZ)
      for (let s = 0; s < 4; s++) {
        const o = slot(beamXG, [spanX - 0.42, 0.5, 0.32]);
        const cx = (colX[s] + colX[s + 1]) / 2;
        craned(o, 2, V(cx, by, z), t0 + lv * 0.42 + b * lv * 0.022, lv * 0.3, { drop: 6, yaw: 0.9, explode: V(cx * 0.12, 2.2 + lift, z * 0.3), top: 0.25 });
        b++;
      }
    for (const x of colX)
      for (let s = 0; s < 2; s++) {
        const o = slot(beamZG, [0.32, 0.5, spanZ - 0.42]);
        const cz = (colZ[s] + colZ[s + 1]) / 2;
        craned(o, 2, V(x, by, cz), t0 + lv * 0.5 + b * lv * 0.022, lv * 0.3, { drop: 6, yaw: 0.9, explode: V(x * 0.2, 2.2 + lift, cz * 0.3), top: 0.25 });
        b++;
      }
    for (let k = 0; k < PLANKS; k++) {
      const o = slot(plankG, [plankW - 0.03, SLAB, D + 0.2]);
      const x = -W / 2 + plankW * (k + 0.5);
      craned(o, 3, V(x, yb + H - SLAB / 2, 0), t0 + lv * 0.9 + k * lv * 0.1, lv * 0.42, { drop: 10, yaw: 0.35, explode: V(x * 0.15, 3.3 + lift, 0), explodeRot: V(0.04, 0, 0), top: SLAB / 2 });
    }
    const band = slot(edgeBandG, [W + 0.24, 0.42, 0.2]);
    piece(band, 3, [
      { p: t0 + lv * 1.3, pos: V(0, yb + H - 0.12, D / 2 + 0.2), scl: V(0.001, 1, 1) },
      { p: t0 + lv * 1.5, pos: V(0, yb + H - 0.12, D / 2 + 0.2), scl: V(1, 1, 1), e: E.inOut },
    ], { explode: V(0, 3.3 + lift, 2.4) });
  }

  /* ── 05 Fassade: unitised curtain wall, fins, balconies ── */
  const UF = 8, US = 3;
  const uw = (W - 0.4) / UF, ud = (D - 0.4) / US;
  const UH = H - 0.42;
  function frameGeo(w: number, h: number, d: number) {
    const t = 0.07;
    const parts = [
      new THREE.BoxGeometry(w, t, d).translate(0, h / 2 - t / 2, 0),
      new THREE.BoxGeometry(w, t, d).translate(0, -h / 2 + t / 2, 0),
      new THREE.BoxGeometry(t, h, d).translate(-w / 2 + t / 2, 0, 0),
      new THREE.BoxGeometry(t, h, d).translate(w / 2 - t / 2, 0, 0),
      new THREE.BoxGeometry(w, t * 0.7, d * 0.8).translate(0, -h / 2 + h * 0.36, 0),
    ];
    const g = keep(mergeGeometries(parts)!);
    parts.forEach((p) => p.dispose());
    return g;
  }
  const unitFront = instanced(box(uw - 0.08, UH - 0.08, 0.03), M.glass, LEVELS * UF * 2, "Glasfassade", false);
  linked(unitFront, frameGeo(uw - 0.02, UH, 0.12), M.alu, "Fassadenprofil");
  linked(unitFront, box(uw - 0.02, 0.38, 0.1), M.spandrel, "Brüstungspaneel", new THREE.Matrix4().makeTranslation(0, -UH / 2 - 0.2, -0.02));
  const unitSide = instanced(box(0.03, UH - 0.08, ud - 0.08), M.glass, LEVELS * US * 2, "Glasfassade", false);
  linked(unitSide, keep(frameGeo(ud - 0.02, UH, 0.12).clone().rotateY(Math.PI / 2)), M.alu, "Fassadenprofil");
  const finG = instanced(rbox(0.12, UH + 0.4, 0.55, 0.02), X.woodB, LEVELS * (UF + 1), "Holzlamelle");
  const balG = instanced(rbox(W * 0.3, 0.2, 1.6, 0.03), X.stoneB, LEVELS * 2, "Terrasse (Naturstein)");
  const railG = instanced(box(W * 0.3, 0.95, 0.03), M.glass, LEVELS * 2, "Glasgeländer", false);
  linked(railG, box(W * 0.3 + 0.04, 0.05, 0.08), M.alu, "Handlauf", new THREE.Matrix4().makeTranslation(0, 0.5, 0));
  for (let L = 0; L < LEVELS; L++) {
    const yc = levelY(L) + 0.21 + UH / 2 + 0.05;
    const fl = 0.18 / LEVELS;
    const f0 = 0.48 + L * fl;
    for (const side of [1, -1])
      for (let i = 0; i < UF; i++) {
        const x = -W / 2 + 0.2 + uw * (i + 0.5);
        const z = side * (D / 2 + 0.08);
        const o = slot(unitFront, [uw, UH, 0.12]);
        o.rotation.y = 0;
        const ti = f0 + (side > 0 ? 0 : fl * 0.35) + i * fl * 0.045;
        piece(o, 4, [
          { p: ti, pos: V(x, yc + 7, z + side * 3.5), rot: V(side * 0.18, 0.35, 0) },
          { p: ti + fl * 0.3, pos: V(x, yc + 0.25, z + side * 0.5), rot: V(side * 0.03, 0.04, 0), e: E.lower },
          { p: ti + fl * 0.42, pos: V(x, yc, z), rot: V(), e: E.settle },
        ], { explode: V(0, 3 + L * 4.4, side * 4.2), hang: [ti, ti + fl * 0.3], top: UH / 2 });
      }
    for (const side of [1, -1])
      for (let i = 0; i < US; i++) {
        const z = -D / 2 + 0.2 + ud * (i + 0.5);
        const x = side * (W / 2 + 0.08);
        const o = slot(unitSide, [0.12, UH, ud]);
        const ti = f0 + fl * 0.2 + i * fl * 0.06 + (side > 0 ? 0 : fl * 0.1);
        piece(o, 4, [
          { p: ti, pos: V(x + side * 3.5, yc + 7, z), rot: V(0, 0.3, side * 0.18) },
          { p: ti + fl * 0.3, pos: V(x + side * 0.5, yc + 0.25, z), rot: V(0, 0.03, side * 0.03), e: E.lower },
          { p: ti + fl * 0.42, pos: V(x, yc, z), rot: V(), e: E.settle },
        ], { explode: V(side * 4.2, 3 + L * 4.4, 0), hang: [ti, ti + fl * 0.3], top: UH / 2 });
      }
    for (let j = 0; j <= UF; j++) {
      const x = -W / 2 + 0.2 + uw * j;
      const o = slot(finG, [0.12, UH + 0.4, 0.55]);
      craned(o, 4, V(x, yc, D / 2 + 0.42), f0 + fl * 0.5 + j * fl * 0.03, fl * 0.35, { drop: 6, yaw: 0.2, explode: V(0, 3.2 + L * 4.4, 6), top: UH / 2 });
    }
    [-W * 0.27, W * 0.27].forEach((bx, k) => {
      if ((L + k) % 2) return;
      const o = slot(balG, [W * 0.3, 0.2, 1.6]);
      craned(o, 4, V(bx, levelY(L) + H - 0.1, D / 2 + 1.0), f0 + fl * 0.6, fl * 0.4, { drop: 7, yaw: 0.3, explode: V(bx * 0.2, 3.6 + L * 4.4, 7), top: 0.1 });
      const r = slot(railG, [W * 0.3, 0.95, 0.03]);
      craned(r, 4, V(bx, levelY(L) + H + 0.48, D / 2 + 1.78), f0 + fl * 0.78, fl * 0.3, { drop: 4, yaw: 0.1, explode: V(bx * 0.2, 4 + L * 4.4, 7.8), top: 0.48 });
    });
  }
  groups.forEach((g) => (g.mesh.count = Math.min(g.objs.length, (g.mesh.instanceMatrix.array.length / 16) | 0)));

  /* ── fit-out: a furnished apartment on every level (instanced), lit at dusk ── */
  const kit = { model, keep, rand, cut, low, hoverables };
  const inside = buildInterior(kit, X, { W, D, LEVELS, levelY, colX, colZ });
  const fitArr = new Array<number>(LEVELS).fill(0), lightArr = new Array<number>(LEVELS).fill(0);
  const zoneBoost = [1, 1, 1, 1, 1, 1];

  /* ── 06 Dach: assembled on the ground, lifted by the crane as one piece ── */
  const roof = new THREE.Group();
  {
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, label: string, cast = true) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      mesh.userData.label = label;
      hoverables.push(mesh);
      roof.add(mesh);
      return mesh;
    };
    add(rbox(W + 0.3, 0.38, D + 0.3, 0.04), M.conc, 0, 0.19, 0, "Dachplatte");
    add(rbox(W + 0.4, 0.55, 0.18, 0.03), M.conc, 0, 0.6, D / 2 + 0.1, "Attika");
    add(rbox(W + 0.4, 0.55, 0.18, 0.03), M.conc, 0, 0.6, -D / 2 - 0.1, "Attika");
    add(rbox(0.18, 0.55, D, 0.03), M.conc, W / 2 + 0.1, 0.6, 0, "Attika");
    add(rbox(0.18, 0.55, D, 0.03), M.conc, -W / 2 - 0.1, 0.6, 0, "Attika");
    for (const z of [D / 2 + 0.1, -D / 2 - 0.1]) add(box(W + 0.5, 0.04, 0.26), M.alu, 0, 0.9, z, "Abdeckblech", false);
    add(rbox(3, 2.4, 2.6, 0.04), X.stoneB, W / 4 + 0.6, 1.58, 0, "Dachpavillon");
    add(box(3.5, 0.12, 3.1), X.woodB, W / 4 + 0.6, 2.84, 0, "Dachpavillon");
    add(box(0.04, 1.9, 1.7), M.glass, W / 4 - 0.92, 1.4, 0, "Verglasung", false);
    add(box(6.8, 0.07, 4.4), X.woodB, -2.3, 0.415, -1.55, "Dachterrasse");
    add(rbox(4.8, 0.55, 2.4, 0.03), X.stoneB, -2.4, 0.655, 2.45, "Dachpool");
    add(box(4.44, 0.04, 2.04), X.water, -2.4, 0.92, 2.45, "Dachpool", false);
    for (const [x, z] of [[-5.4, -3.4], [-1.2, -3.4], [-5.4, -0.3], [-1.2, -0.3]]) add(box(0.09, 2.5, 0.09), X.bronze, x, 1.7, z, "Pergola");
    for (let i = 0; i < 11; i++) add(box(4.5, 0.06, 0.1), X.woodB, -3.3, 2.96, -3.45 + i * 0.31, "Pergola");
    for (const x of [-4.4, -2.4]) {
      add(rbox(0.72, 0.14, 1.9, 0.03), X.woodB, x, 0.56, -1.7, "Liege");
      add(rbox(0.68, 0.1, 1.5, 0.04), X.matte, x, 0.68, -1.6, "Liege");
    }
    const icoG = keep(new THREE.IcosahedronGeometry(0.5, 1));
    for (const [x, z] of [[-5.6, 2.9], [0.6, 2.9], [0.6, -3.4]]) {
      add(rbox(1, 0.6, 1, 0.03), X.stoneB, x, 0.7, z, "Pflanztrog");
      const pl = add(icoG, X.leaf, x, 1.45, z, "Pflanztrog");
      pl.scale.set(1.3, 1.4, 1.3);
    }
    for (const z of [D / 2 + 0.1, -D / 2 - 0.1]) add(box(W + 0.3, 0.95, 0.03), M.glass, 0, 1.38, z, "Glasbrüstung", false);
    }
  const ROOF_START = V(-14, 0.05, 7);
  piece(roof, 5, [
    { p: 0.655, pos: ROOF_START.clone(), rot: V(0, 0.9, 0) },
    { p: 0.7, pos: V(-14, ROOF_Y + 6, 7), rot: V(0, 0.9, 0), e: E.inOut },
    { p: 0.742, pos: V(0, ROOF_Y + 6, 0), rot: V(0, 0.12, 0), e: E.inOut },
    { p: 0.772, pos: V(0, ROOF_Y + 0.18, 0), rot: V(0, 0.01, 0), e: E.lower },
    { p: 0.782, pos: V(0, ROOF_Y, 0), rot: V(), e: E.settle },
  ], { explode: V(0, 4 + LEVELS * 4.4, 0), explodeRot: V(0.05, 0.15, 0) });

  /* ── cranes, hook, ropes, excavator, containers, fence, hoist, trees ── */
  const CRANE = V(-10, 0, -8.8);
  const MAST_H = ROOF_Y + 15;
  const JIB = 22;
  function lattice(list: THREE.Matrix4[], a: THREE.Vector3, b: THREE.Vector3, t: number) {
    const dir = b.clone().sub(a);
    const len = dir.length();
    list.push(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize()), V(t, len, t)));
  }
  function buildCrane(pos: THREE.Vector3) {
    const crane = new THREE.Group();
    crane.position.copy(pos);
    const mast = new THREE.Group();
    crane.add(mast);
    const ml: THREE.Matrix4[] = [];
    const w = 1;
    const cs = [V(-w / 2, 0, -w / 2), V(w / 2, 0, -w / 2), V(w / 2, 0, w / 2), V(-w / 2, 0, w / 2)];
    cs.forEach((c) => lattice(ml, c, c.clone().setY(MAST_H), 0.1));
    for (let y = 0; y < MAST_H; y += 1.25)
      for (let k = 0; k < 4; k++) {
        const a = cs[k].clone().setY(y), b2 = cs[(k + 1) % 4].clone().setY(y);
        lattice(ml, a, b2, 0.05);
        lattice(ml, a, b2.clone().setY(Math.min(MAST_H, y + 1.25)), 0.04);
      }
    const mm = new THREE.InstancedMesh(box(1, 1, 1), M.crane, ml.length);
    ml.forEach((m, i) => mm.setMatrixAt(i, m));
    mm.castShadow = true;
    mast.add(mm);
    const base = new THREE.Mesh(rbox(3, 0.6, 3, 0.05), M.dark);
    base.position.y = 0.3;
    base.castShadow = true;
    crane.add(base);
    const slew = new THREE.Group();
    slew.position.y = MAST_H;
    crane.add(slew);
    const jl: THREE.Matrix4[] = [];
    const a1 = V(-0.4, 0, 0), a2 = V(0.4, 0, 0), top = V(0, 1, 0);
    lattice(jl, a1, a1.clone().setZ(JIB), 0.08);
    lattice(jl, a2, a2.clone().setZ(JIB), 0.08);
    lattice(jl, top, top.clone().setZ(JIB - 1), 0.08);
    for (let z = 0; z < JIB - 1; z += 1) {
      lattice(jl, a1.clone().setZ(z), top.clone().setZ(z + 0.5), 0.04);
      lattice(jl, a2.clone().setZ(z), top.clone().setZ(z + 0.5), 0.04);
    }
    lattice(jl, a1, a1.clone().setZ(-7), 0.08);
    lattice(jl, a2, a2.clone().setZ(-7), 0.08);
    lattice(jl, V(0, 0, 0), V(0, 3.8, 0), 0.16);
    lattice(jl, V(0, 3.8, 0), V(0, 1, JIB * 0.6), 0.035);
    lattice(jl, V(0, 3.8, 0), V(0, 0.2, -6.6), 0.035);
    const jm = new THREE.InstancedMesh(box(1, 1, 1), M.crane, jl.length);
    jl.forEach((m, i) => jm.setMatrixAt(i, m));
    jm.castShadow = true;
    slew.add(jm);
    const cw = new THREE.Mesh(rbox(1.6, 1.4, 1.9, 0.04), M.dark);
    cw.position.set(0, -0.5, -6);
    cw.castShadow = true;
    slew.add(cw);
    const cab = new THREE.Mesh(rbox(1, 1, 1.2, 0.06), M.green);
    cab.position.set(1, -0.4, 0.6);
    slew.add(cab);
    const trolley = new THREE.Mesh(box(0.9, 0.28, 0.7), M.steel);
    slew.add(trolley);
    model.add(crane);
    return { crane, mast, slew, trolley };
  }
  const C1 = buildCrane(CRANE);
  const C2 = buildCrane(V(13.6, 0, -7));
  const hook = new THREE.Mesh(rbox(0.5, 0.7, 0.36, 0.05), M.green);
  hook.castShadow = true;
  model.add(hook);
  const load2 = new THREE.Mesh(rbox(2.2, 0.7, 1.2, 0.04), M.conc2);
  load2.castShadow = true;
  C2.slew.add(load2);

  const CABLES = 6 + 1 + 90;
  const cablePos = new Float32Array(CABLES * 6);
  const cableGeo = keep(new THREE.BufferGeometry());
  cableGeo.setAttribute("position", new THREE.BufferAttribute(cablePos, 3));
  const cables = new THREE.LineSegments(cableGeo, keep(new THREE.LineBasicMaterial({ color: 0x232523, transparent: true, opacity: 0.9 })));
  cables.frustumCulled = false;
  model.add(cables);

  const excavator = new THREE.Group();
  const boomPivot = new THREE.Group();
  const stickPivot = new THREE.Group();
  {
    const add = (g: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = excavator) => {
      const m = new THREE.Mesh(g, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.userData.label = "Bagger";
      hoverables.push(m);
      parent.add(m);
      return m;
    };
    add(rbox(3, 0.6, 0.65, 0.12), M.steel, 0, 0.3, 0.85);
    add(rbox(3, 0.6, 0.65, 0.12), M.steel, 0, 0.3, -0.85);
    add(rbox(2.2, 0.9, 1.8, 0.08), M.machine, 0.1, 1.05, 0);
    add(rbox(0.9, 1, 0.9, 0.06), M.green, 0.55, 1.98, 0.45);
    add(rbox(1, 0.55, 1.5, 0.06), M.machine, 1.05, 1.62, -0.2);
    boomPivot.position.set(-0.7, 1.4, -0.25);
    excavator.add(boomPivot);
    add(rbox(2.9, 0.34, 0.34, 0.05), M.machine, -1.45, 0, 0, boomPivot);
    stickPivot.position.set(-2.9, 0, 0);
    boomPivot.add(stickPivot);
    add(rbox(2, 0.28, 0.28, 0.05), M.machine, -1, 0, 0, stickPivot);
    add(rbox(0.65, 0.6, 0.75, 0.06), M.steel, -2.05, -0.2, 0, stickPivot);
  }
  piece(excavator, 0, [
    { p: 0.012, pos: V(-22, 0, 10), rot: V(0, -0.5, 0) },
    { p: 0.05, pos: V(-3, 0, 1.6), rot: V(0, 0.35, 0), e: E.inOut },
    { p: 0.07, pos: V(-3, 0, 1.6) },
    { p: 0.1, pos: V(-3, -0.8, 1.6), e: E.inOut },
    { p: 0.13, pos: V(-22, 0, -5), rot: V(0, 1.1, 0), e: E.inOut },
  ], { explode: V(-4, -2, 4), hideFrom: 0.131, building: false });

  [V(9.6, 0.65, -8.6), V(9.6, 1.95, -8.6)].forEach((c, i) => {
    const m = new THREE.Mesh(rbox(3.6, 1.3, 1.5, 0.04), i ? M.machine : M.green);
    m.castShadow = m.receiveShadow = true;
    m.userData.label = "Baucontainer";
    hoverables.push(m);
    piece(
      m,
      0,
      i
        ? [
            { p: 0.13, pos: V(c.x, 10, c.z), rot: V(0, 0.6, 0) },
            { p: 0.152, pos: V(c.x, c.y + 0.15, c.z), rot: V(0, 0.02, 0), e: E.lower },
            { p: 0.158, pos: c.clone(), rot: V(), e: E.settle },
            { p: 0.935, pos: c.clone() },
            { p: 0.95, pos: V(c.x, 12, c.z), e: E.inOut },
          ]
        : [
            { p: 0.1, pos: V(30, c.y, c.z) },
            { p: 0.13, pos: c.clone(), e: E.inOut },
            { p: 0.94, pos: c.clone() },
            { p: 0.955, pos: V(32, c.y, c.z), e: E.inOut },
          ],
      { explode: V(3, -1, -3), hideFrom: 0.956, building: false, hang: i ? [0.13, 0.152] : undefined, top: 0.65 }
    );
  });

  {
    let i = 0;
    const panel = (x: number, z: number, along: "x" | "z") => {
      const m = new THREE.Mesh(box(along === "x" ? 3.9 : 0.05, 1.5, along === "z" ? 3.9 : 0.05), M.fence);
      m.userData.label = "Bauzaun";
      hoverables.push(m);
      piece(m, 0, [
        { p: 0.05 + i * 0.0015, pos: V(x, 0, z), scl: V(1, 0.001, 1) },
        { p: 0.066 + i * 0.0015, pos: V(x, 0.75, z), scl: V(1, 1, 1), e: E.settle },
        { p: 0.944 + i * 0.0005, pos: V(x, 0.75, z) },
        { p: 0.952 + i * 0.0005, pos: V(x, 0, z), scl: V(1, 0.001, 1), e: E.inOut },
      ], { explode: V(0, -2, 0), hideFrom: 0.965, building: false });
      i++;
    };
    for (let k = -SZ / 4; k < SZ / 4; k++) {
      panel(-SX - 0.1, k * 4 + 2, "z");
      panel(SX + 0.1, k * 4 + 2, "z");
    }
    for (let k = -SX / 4; k < SX / 4; k++) {
      if (k === 0) continue;
      panel(k * 4 + 2, SZ + 0.1, "x");
      panel(k * 4 + 2, -SZ - 0.1, "x");
    }
  }

  const hoist = new THREE.Group();
  const hoistMast = new THREE.Mesh(box(0.35, ROOF_Y + 2.5, 0.35), M.crane);
  hoistMast.castShadow = true;
  hoist.add(hoistMast);
  const cage = new THREE.Mesh(rbox(1.2, 1.4, 1.4, 0.05), M.green);
  cage.castShadow = true;
  cage.position.set(0.8, 0.7, 0);
  cage.userData.label = "Bauaufzug";
  hoverables.push(cage);
  hoist.add(cage);
  hoist.position.set(-W / 2 - 1.3, 0, D / 2 - 1.6);
  model.add(hoist);

  /* ── life on site: crew in hi-vis, a mixer truck for the pour, a flatbed with facade units, traffic ── */
  const vestMat = std({ color: 0xff7a1a, roughness: 0.6, emissive: 0xff5a00, emissiveIntensity: 0.18 });
  const helmetMat = std({ color: 0xf4f1e8, roughness: 0.35 });
  const CREW = low ? 8 : 14;
  const crewLegs = new THREE.InstancedMesh(rbox(0.36, 0.86, 0.22, 0.05), M.machine, CREW);
  const crewVest = new THREE.InstancedMesh(rbox(0.46, 0.6, 0.28, 0.08), vestMat, CREW);
  const crewHead = new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.15, 10, 8)), helmetMat, CREW);
  [crewLegs, crewVest, crewHead].forEach((m) => {
    m.castShadow = true;
    m.frustumCulled = false;
    m.userData.label = "Baustellenteam";
    hoverables.push(m);
    model.add(m);
  });
  const crew = Array.from({ length: CREW }, (_, i) => {
    const deck = i < CREW - 4;
    return {
      deck,
      x0: deck ? (rand() - 0.5) * (W - 3) : -9 + rand() * 18,
      z0: deck ? (rand() - 0.5) * (D - 2.4) : D / 2 + 1.6 + rand() * 3,
      ax: deck ? 0.6 + rand() * 1.6 : 1.5 + rand() * 3,
      az: deck ? 0.3 + rand() * 1 : 0.4 + rand() * 1,
      sp: 0.18 + rand() * 0.3,
      ph: rand() * 6.28,
    };
  });
  const dummy = new THREE.Object3D();

  type Truck = { g: THREE.Group; drum?: THREE.Group; wheels: THREE.Mesh[] };
  const wheelG = keep(new THREE.CylinderGeometry(0.5, 0.5, 0.36, 18));
  wheelG.rotateX(Math.PI / 2);
  function truck(kind: "mixer" | "flat"): Truck {
    const g = new THREE.Group();
    const label = kind === "mixer" ? "Fahrmischer" : "Tieflader mit Fassadenelementen";
    const wheels: THREE.Mesh[] = [];
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = g) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.userData.label = label;
      hoverables.push(m);
      parent.add(m);
      return m;
    };
    add(rbox(7.4, 0.36, 2.2, 0.05), M.machine, 0, 0.78, 0);
    add(rbox(1.9, 2.0, 2.4, 0.2), M.green, 3.15, 1.92, 0);
    add(rbox(0.08, 0.78, 2.1, 0.03), M.solar, 4.1, 2.36, 0);
    add(rbox(1.2, 0.18, 2.42, 0.04), M.crane, 3.15, 2.98, 0);
    for (const x of [3.0, -1.4, -2.75]) for (const z of [-1.02, 1.02]) wheels.push(add(wheelG, M.machine, x, 0.5, z));
    let drum: THREE.Group | undefined;
    if (kind === "mixer") {
      const tilt = new THREE.Group();
      tilt.position.set(-1.0, 2.2, 0);
      tilt.rotation.z = 0.2;
      g.add(tilt);
      drum = new THREE.Group();
      tilt.add(drum);
      const body = add(keep(new THREE.CylinderGeometry(0.75, 1.15, 4.4, 22)), M.crane, 0, 0, 0, drum);
      body.rotation.z = Math.PI / 2;
      for (let k = 0; k < 4; k++) {
        const fin = add(rbox(4.0, 0.12, 0.3, 0.03), M.green, 0, 0, 0, drum);
        const a = (k / 4) * Math.PI * 2;
        fin.position.set(0, Math.cos(a) * 0.97, Math.sin(a) * 0.97);
        fin.rotation.x = a;
      }
      add(rbox(0.9, 0.9, 1.4, 0.08), M.machine, -3.3, 1.9, 0);
    } else {
      add(rbox(5.2, 0.24, 2.4, 0.04), M.steel, -1.1, 1.08, 0);
      for (const side of [-1, 1]) {
        const unit = add(rbox(4.6, 2.0, 0.2, 0.03), M.spandrel, -1.1, 2.2, side * 0.42);
        unit.rotation.x = side * 0.16;
        const pane = add(rbox(4.2, 1.6, 0.06, 0.01), M.glass, -1.1, 2.24, side * 0.55);
        pane.rotation.x = side * 0.16;
      }
    }
    return { g, drum, wheels };
  }
  const LANE_W = SZ + 6 - 1.75, LANE_E = SZ + 6 + 1.75; // westbound / eastbound lanes of the street
  const mixer = truck("mixer");
  piece(mixer.g, 0, [
    { p: 0.118, pos: V(80, 0, LANE_W), rot: V(0, Math.PI, 0) },
    { p: 0.15, pos: V(4.5, 0, LANE_W), rot: V(0, Math.PI, 0), e: E.out },
    { p: 0.165, pos: V(2, 0, 7.4), rot: V(0, Math.PI / 2, 0), e: E.inOut },
    { p: 0.2, pos: V(2, 0, 7.4) },
    { p: 0.214, pos: V(2.6, 0, LANE_W), rot: V(0, Math.PI, 0), e: E.inOut },
    { p: 0.25, pos: V(-80, 0, LANE_W), e: E.inOut },
  ], { explode: V(0, -3, 3), hideFrom: 0.251, building: false });
  const flat = truck("flat");
  piece(flat.g, 0, [
    { p: 0.36, pos: V(SX + 8.75, 0, -110), rot: V(0, -Math.PI / 2, 0) },
    { p: 0.4, pos: V(SX + 8.75, 0, -3), e: E.out },
    { p: 0.47, pos: V(SX + 8.75, 0, -3) },
    { p: 0.49, pos: V(SX + 9.5, 0, LANE_E - 1), rot: V(0, -Math.PI / 2, 0), e: E.inOut },
    { p: 0.5, pos: V(SX + 13, 0, LANE_E), rot: V(0, 0, 0), e: E.inOut },
    { p: 0.54, pos: V(110, 0, LANE_E), e: E.inOut },
  ], { explode: V(3, -3, 0), hideFrom: 0.541, building: false });

  // traffic: cars that keep circulating on the street (time-based, independent of scroll)
  const carPaint = [0xe9e8e4, 0x2b2f33, 0x8e2b25, 0xa9adb0, 0x2f4a63, 0xd9d2c0].map((c) => std({ color: c, metalness: 0.55, roughness: 0.32 }));
  const cars = carPaint.map((mat, i) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(rbox(4.3, 0.72, 1.82, 0.22), mat);
    body.position.y = 0.62;
    const cab = new THREE.Mesh(rbox(2.3, 0.62, 1.62, 0.26), M.solar);
    cab.position.set(-0.25, 1.22, 0);
    const lights = new THREE.Mesh(rbox(0.08, 0.14, 1.5, 0.02), M.lamp);
    lights.position.set(2.16, 0.72, 0);
    [body, cab].forEach((m) => (m.castShadow = true));
    g.add(body, cab, lights);
    for (const x of [1.35, -1.35]) for (const z of [-0.86, 0.86]) {
      const w = new THREE.Mesh(wheelG, M.machine);
      w.scale.setScalar(0.66);
      w.position.set(x, 0.33, z);
      g.add(w);
    }
    g.userData = { east: i % 2 === 0, speed: 7 + rand() * 5, off: rand() * 260 };
    model.add(g);
    return g;
  });

  /* ── blueprint (from every building element's final pose) + drawing-board grid ── */
  const bpSegs: number[][] = [];
  {
    const edgeCache = new Map<string, THREE.EdgesGeometry>();
    const edgesFor = (dims: number[]) => {
      const k = dims.map((d) => d.toFixed(3)).join("|");
      let e = edgeCache.get(k);
      if (!e) {
        const bg = new THREE.BoxGeometry(dims[0], dims[1], dims[2]);
        e = new THREE.EdgesGeometry(bg);
        bg.dispose();
        edgeCache.set(k, e);
      }
      return e;
    };
    const va = V(), vb = V(), mtx = new THREE.Matrix4();
    const push = (eg: THREE.BufferGeometry, m: THREE.Matrix4) => {
      const pos = eg.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i += 2) {
        va.fromBufferAttribute(pos, i).applyMatrix4(m);
        vb.fromBufferAttribute(pos, i + 1).applyMatrix4(m);
        bpSegs.push([va.x, va.y, va.z, vb.x, vb.y, vb.z]);
      }
    };
    const usable = (pc: Piece) => pc.building && pc.hideFrom === undefined && pc.stage >= 1;
    pieces.forEach((pc) => {
      if (!usable(pc)) return;
      const k = pc.keys[pc.keys.length - 1];
      pc.obj.position.copy(k.pos);
      pc.obj.rotation.set(k.rot.x, k.rot.y, k.rot.z);
      pc.obj.scale.copy(k.scl);
    });
    model.updateMatrixWorld(true);
    pieces.forEach((pc) => {
      if (!usable(pc)) return;
      if (pc.obj.userData.dims) push(edgesFor(pc.obj.userData.dims as number[]), pc.obj.matrixWorld);
      else
        pc.obj.traverse((o) => {
          if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && o.geometry) {
            o.geometry.computeBoundingBox();
            const bb = o.geometry.boundingBox!;
            const s = bb.getSize(V());
            mtx.copy(o.matrixWorld).multiply(new THREE.Matrix4().makeTranslation(bb.getCenter(V())));
            push(edgesFor([s.x, s.y, s.z]), mtx);
          }
        });
    });
    for (const x of colX) bpSegs.push([x, 0.03, -D / 2 - 7, x, 0.03, D / 2 + 7]);
    for (const z of colZ) bpSegs.push([-W / 2 - 7, 0.03, z, W / 2 + 7, 0.03, z]);
    bpSegs.sort((a, b) => Math.min(a[1], a[4]) - Math.min(b[1], b[4]));
    edgeCache.forEach((e) => e.dispose());
  }
  const bpCount = bpSegs.length;
  const bpGeo = keep(new THREE.BufferGeometry());
  bpGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(bpSegs.flat()), 3));
  const bpMat = keep(new THREE.LineBasicMaterial({ color: 0x2bd47f, transparent: true, opacity: 1, depthWrite: false, fog: false }));
  const bpLines = new THREE.LineSegments(bpGeo, bpMat);
  bpLines.frustumCulled = false;
  model.add(bpLines);
  const gridMinor = keep(new THREE.LineBasicMaterial({ color: 0x1fbf6d, transparent: true, opacity: 0.12, depthWrite: false, fog: false }));
  const gridMajor = keep(new THREE.LineBasicMaterial({ color: 0x1fbf6d, transparent: true, opacity: 0.32, depthWrite: false, fog: false }));
  const grid = new THREE.Group();
  {
    const minor: number[] = [], major: number[] = [];
    for (let i = -26; i <= 26; i++) {
      const arr = i % 5 === 0 ? major : minor;
      arr.push(i, 0.03, -26, i, 0.03, 26, -26, 0.03, i, 26, 0.03, i);
    }
    const mk = (arr: number[], mat: THREE.LineBasicMaterial) => {
      const g = keep(new THREE.BufferGeometry());
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(arr), 3));
      grid.add(new THREE.LineSegments(g, mat));
    };
    mk(minor, gridMinor);
    mk(major, gridMajor);
  }
  model.add(grid);

  /* ── x-ray internals + section plane ── */
  const xrMat = keep(new THREE.MeshBasicMaterial({ color: 0x2bd47f, transparent: true, opacity: 0, depthWrite: false }));
  const xrWarm = keep(new THREE.MeshBasicMaterial({ color: 0xffd9a8, transparent: true, opacity: 0, depthWrite: false }));
  const xray = new THREE.Group();
  model.add(xray);
  const riser = keep(new THREE.CylinderGeometry(0.1, 0.1, ROOF_Y, 10));
  for (const dz of [-0.6, 0.6]) {
    const r = new THREE.Mesh(riser, xrMat);
    r.position.set(W / 4 - 0.2, ROOF_Y / 2, dz);
    xray.add(r);
  }
  for (let L = 0; L < LEVELS; L++) {
    const d1 = new THREE.Mesh(box(W - 1.4, 0.2, 0.45), xrMat);
    d1.position.set(0, levelY(L) + H - 0.62, -D / 4);
    xray.add(d1);
    const d2 = new THREE.Mesh(box(0.32, 0.16, D - 1.8), xrMat);
    d2.position.set(-W / 4, levelY(L) + H - 0.62, 0);
    xray.add(d2);
  }
  const cabin = new THREE.Mesh(box(1.5, 2, 1.5), xrWarm);
  cabin.position.set(W / 4 + 0.6, 1, 0);
  xray.add(cabin);
  const secMat = keep(new THREE.MeshBasicMaterial({ color: 0x2bd47f, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  const section = new THREE.Mesh(keep(new THREE.PlaneGeometry(D + 6, ROOF_Y + 6)), secMat);
  section.rotation.y = Math.PI / 2;
  section.position.y = ROOF_Y / 2;
  const secEdgeMat = keep(new THREE.LineBasicMaterial({ color: 0x2bd47f, transparent: true, opacity: 0 }));
  section.add(new THREE.LineSegments(keep(new THREE.EdgesGeometry(section.geometry)), secEdgeMat));
  model.add(section);

  /* ── living site: sparks, height gauge, laser scan, dust, set-down ring ── */
  const SPARKS = low ? 40 : 100;
  const spGeo = keep(new THREE.BufferGeometry());
  const spPos = new Float32Array(SPARKS * 3);
  spGeo.setAttribute("position", new THREE.BufferAttribute(spPos, 3));
  const spMat = keep(new THREE.PointsMaterial({ color: 0xffa04a, size: 0.12, transparent: true, opacity: 0.9, depthWrite: false }));
  const sparks = new THREE.Points(spGeo, spMat);
  sparks.frustumCulled = false;
  model.add(sparks);
  const spSeed = Float32Array.from({ length: SPARKS }, () => rand());
  const gPos = new Float32Array((LEVELS + 4) * 6);
  const gGeo = keep(new THREE.BufferGeometry());
  gGeo.setAttribute("position", new THREE.BufferAttribute(gPos, 3));
  const gaugeMat = keep(new THREE.LineBasicMaterial({ color: 0x17a05b, transparent: true, opacity: 0.9 }));
  const gauge = new THREE.LineSegments(gGeo, gaugeMat);
  gauge.frustumCulled = false;
  model.add(gauge);
  const scanMat = keep(new THREE.LineBasicMaterial({ color: 0x2bd47f, transparent: true, opacity: 0.8 }));
  const scanRing = new THREE.LineLoop(keep(new THREE.BufferGeometry().setFromPoints([V(-W / 2 - 1, 0, -D / 2 - 1), V(W / 2 + 1, 0, -D / 2 - 1), V(W / 2 + 1, 0, D / 2 + 1), V(-W / 2 - 1, 0, D / 2 + 1)])), scanMat);
  model.add(scanRing);
  const DUST = low ? 90 : 240;
  const dustGeo = keep(new THREE.BufferGeometry());
  const dp = new Float32Array(DUST * 3);
  const seeds = new Float32Array(DUST);
  for (let i = 0; i < DUST; i++) {
    dp[i * 3] = (rand() - 0.5) * 34;
    dp[i * 3 + 1] = rand() * 22 - 1;
    dp[i * 3 + 2] = (rand() - 0.5) * 28;
    seeds[i] = rand() * 100;
  }
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dp, 3));
  model.add(new THREE.Points(dustGeo, keep(new THREE.PointsMaterial({ color: 0xbfb4a2, size: 0.06, transparent: true, opacity: 0.45, depthWrite: false }))));
  const ringTex = keep(
    (() => {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const x = c.getContext("2d")!;
      const g = x.createRadialGradient(64, 64, 30, 64, 64, 62);
      g.addColorStop(0, "rgba(210,200,180,0)");
      g.addColorStop(0.7, "rgba(210,200,180,0.55)");
      g.addColorStop(1, "rgba(210,200,180,0)");
      x.fillStyle = g;
      x.fillRect(0, 0, 128, 128);
      return new THREE.CanvasTexture(c);
    })()
  );
  const ringMat = keep(new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false }));
  const ring = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = ROOF_Y + 0.05;
  model.add(ring);

  const interior: THREE.PointLight[] = [];
  if (!low)
    for (let L = 0; L < LEVELS; L++) {
      const pl = new THREE.PointLight(0xffb978, 0, 13, 1.4);
      pl.position.set(-2.2, levelY(L) + 2.0, 0.2);
      model.add(pl);
      interior.push(pl);
    }

  /* ── post-processing (desktop) ── */
  let composer: EffectComposer | null = null;
  let gtao: GTAOPass | null = null;
  let bloom: UnrealBloomPass | null = null;
  let bokeh: BokehPass | null = null, cinema: ShaderPass | null = null;
  if (post) {
    composer = new EffectComposer(renderer);
    composer.setPixelRatio(DPR);
    composer.addPass(new RenderPass(scene, camera));
    gtao = new GTAOPass(scene, camera, 512, 512);
    gtao.blendIntensity = 0.85;
    gtao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.4, thickness: 2.2, scale: 1.1, samples: 12 });
    composer.addPass(gtao);
    bokeh = new BokehPass(scene, camera, { focus: 30, aperture: 0.0002, maxblur: 0.006 });
    composer.addPass(bokeh);
    bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.24, 0.55, 0.9);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    composer.addPass(new SMAAPass());
    cinema = new ShaderPass(CinemaShader);
    composer.addPass(cinema);
  }

  /* ════════════════════════════════════════════════════════════════════
     CAMERA: a continuous dolly through key shots (global progress)
     ════════════════════════════════════════════════════════════════════ */
  const RY = ROOF_Y;
  type Shot = { p: number; pos: THREE.Vector3; look: THREE.Vector3; fov: number };
  const SHOTS: Shot[] = [
    { p: 0.0, pos: V(2, 78, 40), look: V(0, 4, 0), fov: 30 }, // BAUPLAN: drawing board from above
    { p: 0.05, pos: V(-52, 26, 44), look: V(0, 7, 0), fov: 30 }, // the drawing swings into perspective
    { p: 0.085, pos: V(-74, 7, 76), look: V(0, 3, 0), fov: 22 }, // telephoto establishing shot, city around
    { p: 0.115, pos: V(-18, 3.6, 17), look: V(-3, 0, 1.6), fov: 34 }, // tracking the excavator
    { p: 0.15, pos: V(12, 3.2, 15), look: V(2, -0.6, 2), fov: 34 }, // piles being driven
    { p: 0.188, pos: V(18, 16, 22), look: V(0, -0.4, 0), fov: 32 }, // the pour from above
    { p: 0.225, pos: V(22, 2.2, 15), look: V(-4, 3, 0), fov: 36 }, // low lateral dolly along the front
    { p: 0.262, pos: V(0.6, 1.7, 2.2), look: V(-16, 2.4, -1.5), fov: 46 }, // fly-through between the columns
    { p: 0.3, pos: V(28, RY * 1.25, -30), look: V(0, RY * 0.4, 0), fov: 30 }, // aerial at crane height
    { p: 0.338, pos: V(38, RY * 0.6, 10), look: V(0, RY * 0.5, 0), fov: 30 }, // slow side orbit
    { p: 0.39, pos: V(9, 1.8, 13.5), look: V(2, RY * 0.5, 4), fov: 42 }, // facade close-up, looking up
    { p: 0.44, pos: V(-34, RY * 0.55, 28), look: V(0, RY * 0.5, 0), fov: 30 }, // facade 3/4
    { p: 0.48, pos: V(-32, 7, 34), look: V(-14, 3, 7), fov: 32 }, // roof waiting on the ground
    { p: 0.515, pos: V(-22, 4.5, 22), look: V(-6, RY + 5, 3), fov: 38 }, // tracking up with the lift
    { p: 0.548, pos: V(-15, RY + 5, 21), look: V(0, RY, 0), fov: 34 }, // set-down close-up
    { p: 0.578, pos: V(34, RY * 0.8, 30), look: V(0, RY * 0.5, 0), fov: 30 }, // RÖNTGEN: skin dissolves
    { p: 0.615, pos: V(36, RY * 0.55, 1.5), look: V(0, RY * 0.48, 0), fov: 32 }, // SCHNITT: square-on to the cut
    { p: 0.643, pos: V(9, RY * 0.36, 7), look: V(-5, RY * 0.4, -1), fov: 44 }, // into the section
    { p: 0.668, pos: V(34, RY * 1.1, 42), look: V(0, RY * 0.5, 0), fov: 30 }, // pull back
    { p: 0.732, pos: V(46, RY * 1.55, 54), look: V(0, RY * 0.7, 0), fov: 32 }, // EXPLOSION, wide
    { p: 0.81, pos: V(32, RY * 0.7, 36), look: V(0, RY * 0.42, 0), fov: 30 }, // reassembly
    { p: 0.86, pos: V(-120, 78, 110), look: V(0, 2, 0), fov: 36 }, // FINALE: aerial reveal of the whole neighbourhood
    { p: 0.885, pos: V(-58, 34, 56), look: V(0, 5, 0), fov: 30 }, // slow push-in from the landscape towards the property
    { p: 0.905, pos: V(-10, 18, 40), look: V(0, 7, 0), fov: 30 }, // orbit: the front elevation
    { p: 0.925, pos: V(24, 11, 30), look: V(0, 7, 0), fov: 32 }, // orbit: the east corner, lower
    { p: 0.945, pos: V(4, levelY(2) + 2.4, 20), look: V(-3.9, levelY(2) + 1.4, 0), fov: 34 }, // arrival: gate, drive, entrance
    { p: 0.958, pos: V(-3.95, levelY(2) + 1.75, 7), look: V(-3.9, levelY(2) + 1.4, 0), fov: 40 }, // at the glass
    { p: 0.97, pos: V(-3.9, levelY(2) + 1.6, 2.6), look: V(-0.6, levelY(2) + 1.1, -2.4), fov: 50 }, // inside: living → kitchen
    { p: 0.981, pos: V(-3.9, levelY(2) + 1.6, 1.5), look: V(-4.6, levelY(2) + 0.9, -2.2), fov: 50 }, // pan to the dining table
    { p: 0.99, pos: V(-3.95, levelY(2) + 2.3, 9.5), look: V(-2, levelY(2) + 0.6, 0), fov: 38 }, // back out through the facade
    { p: 1.0, pos: V(-30, 4.4, 30), look: V(0, RY * 0.5, 0), fov: 30 }, // hero shot at dusk
  ];
  const posCurve = new THREE.CatmullRomCurve3(SHOTS.map((s) => s.pos), false, "centripetal", 0.5);
  const lookCurve = new THREE.CatmullRomCurve3(SHOTS.map((s) => s.look), false, "centripetal", 0.5);
  const camTarget = V(), lookTarget = V();
  let fovTarget = 32;

  /* ── context: an exclusive villa neighbourhood along real streets + the residence's garden ── */
  const lux = (() => {
    const path = posCurve.getSpacedPoints(260);
    const road = (x: number, z: number, w: number, d: number) => {
      const g = keep(new THREE.PlaneGeometry(w, d));
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 10, (uv.getY(i) * d) / 10);
      const m = new THREE.Mesh(g, M.asphalt);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.006, z);
      m.receiveShadow = true;
      model.add(m);
    };
    const walk = (x: number, z: number, w: number, d: number) => {
      const m = new THREE.Mesh(box(w, 0.14, d), X.stone);
      m.position.set(x, 0.07, z);
      m.receiveShadow = true;
      model.add(m);
    };
    const hood = buildNeighbourhood(kit, X, {
      path,
      site: { sx: SX, sz: SZ },
      streets: [
        { axis: "x", at: SZ + 6, from: -230, to: 230 },
        { axis: "z", at: SX + 7, from: -230, to: SZ + 2.5 },
        { axis: "x", at: -50, from: -230, to: 230 },
        { axis: "z", at: -54, from: -230, to: 230 },
        { axis: "z", at: 64, from: -230, to: 230 },
        { axis: "x", at: 78, from: -230, to: 230 },
        { axis: "x", at: -118, from: -230, to: 230 },
      ],
      road,
      walk,
      lampMat: M.lamp,
      poleMat: M.machine,
      asphaltMark: M.paving,
    });
    const garden = buildGarden(kit, X, piece, E, { W, D, SX, SZ, laneW: LANE_W, ROOF_Y });
    // street lights near the site that would stand in front of the lens are left out
    for (let i = 0; i < lamps.children.length; i += 2) {
      const pole = lamps.children[i], x = pole.position.x, z = pole.position.z;
      const inView = path.some((c) => {
        if (Math.hypot(x - c.x, z - c.z) > 11) return false;
        const l = Math.hypot(c.x, c.z) || 1;
        const along = (x * c.x + z * c.z) / l;
        return Math.abs(x * c.z - z * c.x) / l < 3.2 && along > 0 && along < l;
      });
      if (inView) pole.visible = lamps.children[i + 1].visible = false;
    }
    return { hood, garden };
  })();
  // real grass in the finished garden (east lawn, front lawns, behind the pool)
  const gardenGrass = createGrass(keep, rand, {
    count: low ? 12000 : 52000,
    rects: [
      [7.2, 11.8, -9.6, 9.6],
      [-11.8, -0.6, 5.8, 9.6],
      [4.8, 7.0, 5.0, 9.6],
      [-11.9, -6.6, -9.6, -7.6],
    ],
    exclude: (x, z) => (Math.abs(x) < 6.6 && Math.abs(z) < 4.7) || (x > -12 && x < -6.4 && z > -7.4 && z < 5.4) || (x > -0.6 && x < 4.8 && z > 4.4),
  });
  model.add(gardenGrass.mesh);
  // look: architectural clay model (default) or realistic
  const style = createStyle(scene);
  style.set("real");
  function shotAt(P: number) {
    let i = 0;
    while (i < SHOTS.length - 2 && P >= SHOTS[i + 1].p) i++;
    const a = SHOTS[i], b = SHOTS[i + 1];
    const lt = clamp01((P - a.p) / (b.p - a.p));
    const e = lt * lt * (3 - 2 * lt) * 0.35 + lt * 0.65; // mostly constant speed, gentle ease at keys
    const u = (i + e) / (SHOTS.length - 1);
    posCurve.getPoint(u, camTarget);
    lookCurve.getPoint(u, lookTarget);
    fovTarget = THREE.MathUtils.lerp(a.fov, b.fov, e);
  }
  const camPos = V(), camLook = V();
  let camInit = false;

  /* ── state ── */
  let progress = 0, target = 0;
  let px = 0, py = 0, tpx = 0, tpy = 0;
  let visible = false, raf = 0, aspect = 1;
  let stageCb: ((s: number) => void) | null = null;
  let anchorCb: ((a: Anchor, s: number) => void) | null = null;
  let explodeCb: ((t: ExplodeTag[], a: number) => void) | null = null;
  let hoverCb: ((l: string | null) => void) | null = null;
  let duskCb: ((d: number) => void) | null = null;
  let toneCb: ((t: number) => void) | null = null;
  let lastStage = -1;
  let hoverPt: { x: number; y: number } | null = null;
  let hoveredLabel: string | null = null;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const clock = new THREE.Clock();
  const tA = V(), tB = V(), tV = V(), tR = V(), tS = V();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const tmpM = new THREE.Matrix4();
  const pops = new Map<THREE.Object3D, number>();
  const sunWarm = new THREE.Color(0xffd9b0), sunNoon = new THREE.Color(0xfff4e6), sunLow = new THREE.Color(0xff9348);
  const flare = makeLensflare(keep);
  if (!low) scene.add(flare);
  // warm motes drifting through the light around the building
  const MOTES = low ? 90 : 260;
  const moteGeo = keep(new THREE.BufferGeometry());
  const motePos = new Float32Array(MOTES * 3);
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  const moteMat = keep(new THREE.PointsMaterial({ color: 0xfff1cf, size: 0.08, map: makeDotTexture(keep), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  scene.add(motes);
  const moteSeed = Float32Array.from({ length: MOTES }, () => rand());
  const camVel = V(), lookVel = V();
  let sweepAt = -10, focusD = 30;

  const EXPLODE_LABELS = ["Baugrund", "Fundament", "Tragwerk", "Geschossdecken", "Fassade", "Dach"];
  const explodeAnchors = [V(-12, -4, 10), V(W / 2 + 1, -2.6, D / 2), V(-W / 2 - 1.2, RY * 0.6, D / 2), V(W / 2 + 0.8, RY * 0.95, -D / 2), V(W / 2 + 4.6, RY * 0.7, D / 2 + 4), V(0, RY + 5 + LEVELS * 4.4, D / 2)];
  const stageAnchors = [V(10, -0.6, 8), V(W / 2 + 0.4, 0, D / 2 + 0.4), V(W / 2 - 0.3, RY * 0.45, D / 2), V(W / 2, RY * 0.62, D / 2), V(W / 2 + 0.2, RY * 0.5, D / 2 + 0.2), V(W / 2, RY + 0.6, D / 2)];

  function project(v: THREE.Vector3): Anchor {
    tA.copy(v).applyMatrix4(model.matrixWorld).project(camera);
    return { x: (tA.x * 0.5 + 0.5) * canvas.clientWidth, y: (-tA.y * 0.5 + 0.5) * canvas.clientHeight, visible: tA.z < 1 && Math.abs(tA.x) < 1.05 && Math.abs(tA.y) < 1.05 };
  }
  function isShown(o: THREE.Object3D) {
    for (let x: THREE.Object3D | null = o; x; x = x.parent) if (!x.visible) return false;
    return true;
  }

  function evaluate(pc: Piece, p: number, ex: number, time: number, idx: number) {
    const k = pc.keys;
    let i = 0;
    while (i < k.length - 1 && p >= k[i + 1].p) i++;
    if (i >= k.length - 1 || p <= k[0].p) {
      const kk = p <= k[0].p ? k[0] : k[k.length - 1];
      tV.copy(kk.pos);
      tR.copy(kk.rot);
      tS.copy(kk.scl);
    } else {
      const a = k[i], b = k[i + 1];
      const t = pc.eases[i + 1]((p - a.p) / (b.p - a.p));
      tV.lerpVectors(a.pos, b.pos, t);
      tR.lerpVectors(a.rot, b.rot, t);
      tS.lerpVectors(a.scl, b.scl, t);
    }
    // suspended loads swing gently and lose amplitude as they approach their bearing
    if (pc.hang && p > pc.hang[0] && p < pc.hang[1]) {
      const h = (p - pc.hang[0]) / (pc.hang[1] - pc.hang[0]);
      const amp = Math.sin(h * Math.PI) * 0.06;
      tR.x += Math.sin(time * 1.4 + idx) * amp;
      tR.z += Math.cos(time * 1.1 + idx * 0.7) * amp;
    }
    const o = pc.obj;
    o.position.copy(tV).addScaledVector(pc.explode, ex);
    o.rotation.set(tR.x + pc.explodeRot.x * ex, tR.y + pc.explodeRot.y * ex, tR.z + pc.explodeRot.z * ex);
    if (ex > 0.001) {
      o.position.y += Math.sin(time * 0.6 + idx * 0.37) * 0.16 * ex;
      o.rotation.y += Math.sin(time * 0.35 + idx) * 0.03 * ex;
    }
    const pop = pops.get(o);
    if (pop !== undefined) {
      const kk = (time - pop) / 0.9;
      if (kk >= 1 || kk < 0) pops.delete(o);
      else {
        o.position.y += Math.sin(kk * Math.PI) * (1 - kk) * 1.2;
        o.rotation.z += Math.sin(kk * Math.PI * 2) * (1 - kk) * 0.08;
      }
    }
    o.scale.set(Math.max(tS.x, 1e-4), Math.max(tS.y, 1e-4), Math.max(tS.z, 1e-4));
    o.visible = p >= pc.showFrom - 1e-4 && (pc.hideFrom === undefined || p < pc.hideFrom);
  }

  const tM = new THREE.Matrix4(), tM2 = new THREE.Matrix4();
  function apply(time: number, dt: number) {
    const P = progress;
    LUX_TIME.value = time;
    const p = P < 0.08 ? 0 : P < 0.56 ? (P - 0.08) / 0.6 : P < 0.66 ? 0.8 : P < 0.84 ? 0.8 + (P - 0.66) / 1.2 : 0.95 + (P - 0.84) / 3.2;

    const exOut = smooth(0.8, 0.86, p);
    const back = clamp01((p - 0.895) / 0.055);
    const ex = exOut * (1 - (back > 0 ? E.snap(back) : 0));
    pieces.forEach((pc, i) => evaluate(pc, p, ex, time, i));

    if (excavator.visible) {
      boomPivot.rotation.z = 0.45 + Math.sin(time * 1.5) * 0.32;
      stickPivot.rotation.z = -1.1 + Math.sin(time * 1.5 + 1.1) * 0.48;
    }

    /* life: drum turns, crew walks the working deck, cars circulate */
    if (mixer.drum && mixer.g.visible) mixer.drum.rotation.x = time * 2.6;
    const inXray = P >= 0.56 && P < 0.66;
    const lvW = 0.28 / LEVELS;
    const done = Math.min(LEVELS - 1, Math.floor((p - 0.2) / lvW - 0.85));
    const deckY = p > 0.66 ? ROOF_Y + 0.1 : done >= 0 ? levelY(done + 1) + 0.08 : 0.32;
    const crewOn = (inXray || P < 0.075 ? 0 : 1) * (1 - smooth(0.78, 0.8, p));
    crew.forEach((c, i) => {
      const on = crewOn * (c.deck ? smooth(0.2, 0.21, p) : smooth(0.1, 0.11, p));
      const t = time * c.sp + c.ph;
      const x = c.x0 + Math.sin(t) * c.ax, z = c.z0 + Math.sin(t * 0.7 + 1) * c.az;
      const vx = Math.cos(t) * c.ax, vz = Math.cos(t * 0.7 + 1) * c.az * 0.7;
      const y = (c.deck ? deckY : 0.02) + Math.abs(Math.sin(t * 9)) * 0.035;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, Math.atan2(-vz, vx), 0);
      dummy.scale.setScalar(Math.max(on, 0.0001));
      dummy.updateMatrix();
      const base = dummy.matrix;
      crewLegs.setMatrixAt(i, tM.copy(base).multiply(tM2.makeTranslation(0, 0.43, 0)));
      crewVest.setMatrixAt(i, tM.copy(base).multiply(tM2.makeTranslation(0, 1.16, 0)));
      crewHead.setMatrixAt(i, tM.copy(base).multiply(tM2.makeTranslation(0, 1.64, 0)));
    });
    crewLegs.instanceMatrix.needsUpdate = crewVest.instanceMatrix.needsUpdate = crewHead.instanceMatrix.needsUpdate = true;
    const carsOn = !(inXray || P < 0.075);
    cars.forEach((g) => {
      const u = g.userData as { east: boolean; speed: number; off: number };
      const d = ((time * u.speed + u.off) % 260) - 130;
      g.visible = carsOn;
      g.position.set(u.east ? d : -d, 0, u.east ? LANE_E : LANE_W);
      g.rotation.y = u.east ? 0 : Math.PI;
    });

    const st = P < 0.075 ? 8 : P >= 0.56 && P < 0.66 ? 9 : STAGE_INDEX(p);
    if (st !== lastStage) {
      if (lastStage !== -1) sweepAt = time;
      lastStage = st;
      stageCb?.(st);
    }

    // cranes: erected with the foundation, dismantled for the finale
    const erect = smooth(0.12, 0.2, p) * (1 - smooth(0.8, 0.86, p));
    const slewS = smooth(0.17, 0.21, p) * (1 - smooth(0.8, 0.84, p)) + 0.001;
    for (const C of [C1, C2]) {
      C.mast.scale.set(1, Math.max(erect, 0.001), 1);
      C.crane.visible = erect > 0.002;
      C.slew.position.y = MAST_H * Math.max(erect, 0.001);
      C.slew.scale.setScalar(slewS);
    }
    C2.slew.rotation.y = -2.4 + Math.sin(time * 0.11) * 1.1 + p * 2.2;
    C2.trolley.position.set(0, -0.15, 13 + Math.sin(time * 0.17) * 4);
    load2.position.set(0, -12 + Math.sin(time * 0.4) * 2.2, C2.trolley.position.z);
    load2.rotation.set(Math.sin(time * 0.9) * 0.03, Math.sin(time * 0.3) * 0.25, Math.cos(time * 0.8) * 0.03);

    // roof lift on crane 1
    const attached = p >= 0.645 && p < 0.776;
    const release = smooth(0.78, 0.8, p);
    model.updateMatrixWorld();
    const roofPos = roof.position;
    const hookTarget = tB.set(roofPos.x, roofPos.y + 1.2 + 3.6, roofPos.z);
    const startYaw = Math.atan2(ROOF_START.x - CRANE.x, ROOF_START.z - CRANE.z);
    const prep = smooth(0.6, 0.645, p);
    const roofYaw = Math.atan2(roofPos.x - CRANE.x, roofPos.z - CRANE.z);
    const yaw = p < 0.645 ? THREE.MathUtils.lerp(startYaw - 1.3 + Math.sin(time * 0.09) * 0.5 * (1 - prep), startYaw, prep) : roofYaw + release * 0.9;
    C1.slew.rotation.y = yaw;
    const startReach = Math.hypot(ROOF_START.x - CRANE.x, ROOF_START.z - CRANE.z);
    const reach = Math.hypot(hookTarget.x - CRANE.x, hookTarget.z - CRANE.z);
    const tz = p < 0.645 ? THREE.MathUtils.lerp(10 + Math.sin(time * 0.14) * 4 * (1 - prep), startReach, prep) : THREE.MathUtils.lerp(reach, 6, release);
    C1.trolley.position.set(0, -0.15, Math.min(JIB - 0.6, Math.max(3, tz)));
    C1.slew.updateMatrixWorld(true);
    C2.slew.updateMatrixWorld(true);
    model.worldToLocal(C1.trolley.getWorldPosition(tA));
    if (p < 0.645) hook.position.set(tA.x, THREE.MathUtils.lerp(tA.y - 6, ROOF_START.y + 1.2 + 3.6, prep), tA.z);
    else if (attached) hook.position.copy(hookTarget);
    else hook.position.set(tA.x, THREE.MathUtils.lerp(hookTarget.y, tA.y - 1.3, release), tA.z);
    hook.rotation.y = C1.slew.rotation.y;
    hook.visible = C1.crane.visible && slewS > 0.2;

    // ropes
    let k = 0;
    const put = (x: number, y: number, z: number) => {
      cablePos[k++] = x;
      cablePos[k++] = y;
      cablePos[k++] = z;
    };
    if (hook.visible) {
      for (const o of [-0.15, 0.15]) {
        put(tA.x + o, tA.y - 0.1, tA.z);
        put(hook.position.x + o, hook.position.y + 0.35, hook.position.z);
      }
      roof.updateMatrix();
      for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        put(hook.position.x, hook.position.y - 0.35, hook.position.z);
        if (attached) {
          tV.set((cx * (W - 1)) / 2, 1.2, (cz * (D - 1)) / 2).applyMatrix4(roof.matrix);
          put(tV.x, tV.y, tV.z);
        } else put(hook.position.x, hook.position.y - 0.38, hook.position.z);
      }
    }
    if (C2.crane.visible) {
      model.worldToLocal(C2.trolley.getWorldPosition(tV));
      put(tV.x, tV.y - 0.1, tV.z);
      model.worldToLocal(load2.getWorldPosition(tS));
      put(tS.x, tS.y + 0.35, tS.z);
    }
    let ropes = 0;
    for (const pc of pieces) {
      if (!pc.hang || !pc.obj.visible || p <= pc.hang[0] || p >= pc.hang[1] || ropes > 88) continue;
      const o = pc.obj;
      put(o.position.x, o.position.y + pc.top, o.position.z);
      put(o.position.x, o.position.y + pc.top + 26, o.position.z);
      ropes++;
    }
    cableGeo.setDrawRange(0, k / 3);
    cableGeo.attributes.position.needsUpdate = true;

    // instanced elements: write matrices
    for (const g of groups) {
      const objs = g.objs;
      const n = Math.min(objs.length, g.mesh.count);
      for (let i = 0; i < n; i++) {
        const o = objs[i];
        if (!o.visible) g.mesh.setMatrixAt(i, zero);
        else {
          o.updateMatrix();
          g.mesh.setMatrixAt(i, g.local ? tmpM.multiplyMatrices(o.matrix, g.local) : o.matrix);
        }
      }
      g.mesh.instanceMatrix.needsUpdate = true;
    }

    const r1 = clamp01((p - 0.776) / 0.03);
    ring.visible = r1 > 0 && r1 < 1;
    ring.scale.setScalar(4 + r1 * 26);
    ringMat.opacity = (1 - r1) * 0.8;

    /* BAUPLAN */
    const bpDraw = smooth(0.003, 0.066, P);
    bpGeo.setDrawRange(0, Math.floor(bpCount * bpDraw) * 2);
    const xr = smooth(0.56, 0.585, P) * (1 - smooth(0.64, 0.66, P));
    const bpGhost = 1 - smooth(0.08, 0.14, P) * 0.9 - smooth(0.14, 0.24, P) * 0.1;
    bpMat.opacity = Math.max(bpGhost, xr * 0.9);
    bpLines.visible = bpMat.opacity > 0.01;
    const gridA = 1 - smooth(0.07, 0.16, P);
    gridMinor.opacity = 0.12 * gridA;
    gridMajor.opacity = 0.32 * gridA;
    grid.visible = gridA > 0.01;

    /* RÖNTGEN + SCHNITT */
    structural.forEach((m) => {
      m.opacity = 1 - xr * 0.88;
      m.depthWrite = xr < 0.35;
    });
    M.glass.opacity = 0.2 * (1 - xr * 0.6);
    xrMat.opacity = xr * 0.85;
    xrWarm.opacity = xr * 0.9;
    xray.visible = xr > 0.01;
    cabin.position.y = 1 + (Math.sin(time * 0.6) * 0.5 + 0.5) * (ROOF_Y - 2.4);
    const cutA = smooth(0.592, 0.615, P) * (1 - smooth(0.638, 0.658, P));
    cut.constant = THREE.MathUtils.lerp(80, 0.4, cutA);
    section.position.x = Math.min(cut.constant, 40);
    secMat.opacity = cutA * 0.08;
    secEdgeMat.opacity = cutA * 0.9;
    section.visible = cutA > 0.01;

    /* living site */
    const built = clamp01((p - 0.2) / 0.28);
    const topY = Math.max(0.6, built * LEVELS * H + (p > 0.78 ? 1.2 : 0));
    const live = smooth(0.18, 0.22, p) * (1 - smooth(0.8, 0.84, p));
    hoist.visible = live > 0.01;
    const hm = Math.max(0.01, Math.min(1, (topY + 2.5) / (ROOF_Y + 2.5))) * Math.max(live, 0.01);
    hoistMast.scale.y = hm;
    hoistMast.position.y = (hm * (ROOF_Y + 2.5)) / 2;
    cage.position.y = 0.7 + (Math.sin(time * 0.4) * 0.5 + 0.5) * Math.max(0, hm * (ROOF_Y + 2.5) - 1.8);
    const sparking = smooth(0.2, 0.23, p) * (1 - smooth(0.6, 0.64, p));
    sparks.visible = sparking > 0.01;
    if (sparks.visible) {
      for (let i = 0; i < SPARKS; i++) {
        const sd = spSeed[i];
        const life = (time * 0.85 + sd * 7) % 1;
        const ang = sd * 40;
        const cx = colX[i % colX.length], cz = colZ[(i >> 2) % colZ.length];
        spPos[i * 3] = cx + Math.cos(ang) * life * 0.9;
        spPos[i * 3 + 1] = topY - 0.35 + life * 0.5 - life * life * 3.4;
        spPos[i * 3 + 2] = cz + Math.sin(ang) * life * 0.9;
      }
      spGeo.attributes.position.needsUpdate = true;
      spMat.opacity = sparking * (0.6 + Math.sin(time * 31) * 0.3);
    }
    const gaugeOn = smooth(0.2, 0.22, p) * (1 - smooth(0.8, 0.82, p));
    gauge.visible = gaugeOn > 0.01;
    if (gauge.visible) {
      const gx = W / 2 + 2.6, gz = D / 2 + 2.6;
      let n = 0;
      const seg = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number) => gPos.set([x1, y1, z1, x2, y2, z2], n++ * 6);
      seg(gx, 0, gz, gx, topY, gz);
      for (let L = 0; L <= LEVELS; L++) if (L * H <= topY + 0.01) seg(gx - 0.35, L * H, gz, gx + 0.35, L * H, gz);
      seg(gx - 0.8, topY, gz, gx + 0.8, topY, gz);
      gGeo.setDrawRange(0, n * 2);
      gGeo.attributes.position.needsUpdate = true;
      gaugeMat.opacity = gaugeOn * 0.85;
    }
    scanRing.visible = live > 0.01;
    const sc = (time * 0.18) % 1;
    scanRing.position.y = sc * topY;
    scanMat.opacity = live * Math.sin(sc * Math.PI) * 0.7;
    const dpos = dustGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < DUST; i++) {
      let y = dpos.getY(i) + 0.004 + Math.sin(time * 0.5 + seeds[i]) * 0.002;
      if (y > 21) y = -1;
      dpos.setY(i, y);
    }
    dpos.needsUpdate = true;

    /* light: morning → noon → golden hour → dusk */
    const dusk = smooth(0.93, 1, p);
    const elev = THREE.MathUtils.lerp(24, 48, Math.sin(Math.min(1, p * 1.15) * Math.PI)) * (1 - dusk) + dusk * 4;
    const az = THREE.MathUtils.lerp(120, 250, p);
    setSun(elev, az);
    sun.position.copy(sunDir).multiplyScalar(70);
    sun.target.position.set(0, ROOF_Y * 0.3, 0);
    sun.color.copy(sunWarm).lerp(sunNoon, Math.sin(Math.min(1, p * 1.2) * Math.PI)).lerp(sunLow, dusk);
    const tone = Math.max(1 - smooth(0.06, 0.13, P), xr * 0.85);
    sun.intensity = (LT.sun - dusk * 1.7) * (1 - tone * 0.6);
    hemi.intensity = (LT.hemi - dusk * 0.12) * (1 - tone * 0.4);
    scene.environmentIntensity = (LT.env - dusk * 0.3) * (1 - tone * 0.55);
    renderer.toneMappingExposure = LT.exp - dusk * 0.08;
    M.glass.emissiveIntensity = dusk * 0.08;
    M.lamp.emissiveIntensity = dusk * 6;
    // fit-out arrives level by level after the facade; hidden while the building is exploded
    const shown = clamp01(1 - smooth(0.8, 0.83, p) + smooth(0.935, 0.955, p));
    for (let L = 0; L < LEVELS; L++) {
      fitArr[L] = smooth(0.6 + L * 0.028, 0.655 + L * 0.028, p) * shown;
      // lights come on floor by floor at dusk, with a short flicker as each floor switches on
      const t = clamp01((dusk - (0.2 + L * 0.09)) / 0.07);
      lightArr[L] = t > 0 && t < 1 ? (Math.sin(time * 53 + L * 2.3) > 0.1 ? t : t * 0.25) : t;
    }
    // room by room: the living room, then the kitchen, then the dining table take the light as the camera visits them
    const iz = (a: number, b: number) => 1 + 0.9 * smooth(a, a + 0.006, P) * (1 - smooth(b, b + 0.006, P));
    zoneBoost[1] = iz(0.955, 0.976);
    zoneBoost[2] = iz(0.966, 0.982);
    zoneBoost[3] = iz(0.976, 0.99);
    inside.update(fitArr, lightArr, time, zoneBoost);
    interior.forEach((pl, i) => (pl.intensity = lightArr[i] * 14));
    lux.hood.update(dusk, time);
    lux.garden.update(p, dusk, time);
    setSky(dusk, tone);
    const clay = style.mode === "clay";
    if (clay) (["top", "horizon", "bottom"] as const).forEach((k2) => (skyU[k2].value as THREE.Color).lerp(CLAY_SKY[k2], (1 - tone) * (1 - dusk * 0.55)));
    const fog = scene.fog as THREE.Fog;
    fog.color.copy(skyU.horizon.value as THREE.Color).multiplyScalar(0.92);
    fog.near = THREE.MathUtils.lerp(230, 55, tone);
    fog.far = THREE.MathUtils.lerp(900, 150, tone);
    refreshEnv(Math.round(p * 24) + Math.round(dusk * 6) * 100 + Math.round(tone * 5) * 1000 + (clay ? 50000 : 0));
    duskCb?.(dusk);
    toneCb?.(tone);

    /* camera: damped dolly towards the shot, subtle pointer parallax, slow finale orbit */
    shotAt(P);
    const follow = smooth(0.48, 0.5, P) * (1 - smooth(0.54, 0.556, P));
    lookTarget.lerp(tV.set(roofPos.x, roofPos.y + 1, roofPos.z), follow * 0.5);
    const fin = smooth(0.985, 1, P);
    const indoor = smooth(0.952, 0.962, P) * (1 - smooth(0.984, 0.991, P));
    const orbit = fin * (Math.sin(time * 0.08) * 0.18 + px * 0.5);
    const ox = camTarget.x, oz = camTarget.z;
    camTarget.x = ox * Math.cos(orbit) - oz * Math.sin(orbit);
    camTarget.z = ox * Math.sin(orbit) + oz * Math.cos(orbit);
    if (aspect < 1.05) camTarget.multiplyScalar(1 + ((aspect < 0.75 ? 1.28 : 1.1) - 1) * (1 - indoor));
    camTarget.x += px * 0.9 * (1 - fin) * (1 - indoor * 0.85);
    camTarget.y += -py * 0.7 * (1 - indoor * 0.85);
    // drone float: a slow sway built from incommensurate sines, so it never visibly repeats
    const flo = (1 - indoor * 0.75) * (opts.still ? 0 : 1);
    camTarget.x += (Math.sin(time * 0.31) * 0.16 + Math.sin(time * 0.17 + 2) * 0.1) * flo;
    camTarget.y += Math.sin(time * 0.23 + 1) * 0.1 * flo;
    camTarget.z += Math.sin(time * 0.27 + 3) * 0.12 * flo;
    lookTarget.x += Math.sin(time * 0.19 + 4) * 0.08 * flo;
    const kc = 1 - Math.exp(-dt * 4.4);
    if (!camInit) {
      camPos.copy(camTarget);
      camLook.copy(lookTarget);
      camVel.set(0, 0, 0);
      lookVel.set(0, 0, 0);
      camInit = true;
    } else {
      // critically damped springs: inertia without overshoot (tighter indoors)
      spring(camPos, camVel, camTarget, 4.4 + indoor * 2.5, dt);
      spring(camLook, lookVel, lookTarget, 5.0 + indoor * 2.5, dt);
    }
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    const fov = (aspect < 0.75 ? 1.35 : aspect < 1.05 ? 1.12 : 1) * fovTarget;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov += (fov - camera.fov) * Math.max(kc, dt >= 1 ? 1 : 0);
      camera.updateProjectionMatrix();
    }

    /* cinema: grade, sun shafts, chapter sweep; rack focus; flare; motes; clouds; garden grass */
    const day = 1 - tone;
    if (cinema) {
      const cu = cinema.uniforms;
      cu.uTime.value = time;
      cu.uSweep.value = clamp01((time - sweepAt) / 1.1);
      cu.uDusk.value = dusk;
      cu.uVig.value = 0.28 + dusk * 0.12 + tone * 0.1;
      cu.uGrain.value = 0.04 + tone * 0.02;
      cu.uRays.value = sunOnScreen(camera, sunDir, cu.uSun.value) * (0.6 + dusk * 0.9) * day * (elev > 0 ? 1 : 0);
    }
    if (bokeh) {
      focusD += (camera.position.distanceTo(camLook) - focusD) * (1 - Math.exp(-dt * 2.2));
      const bu = bokeh.uniforms as Record<string, THREE.IUniform>;
      bu.focus.value = focusD;
      // shallow focus inside the apartment, a touch on the hero shot, none for the drawing
      bu.aperture.value = (0.00018 + indoor * 0.0011 + smooth(0.985, 1, P) * 0.00012) * day;
    }
    flare.position.copy(sunDir).multiplyScalar(1200);
    flare.visible = elev > 1 && tone < 0.4;
    moteMat.opacity = (0.08 + dusk * 0.2 + indoor * 0.18) * day * (opts.still ? 0 : 1);
    for (let i = 0; i < MOTES; i++) {
      const sd = moteSeed[i];
      if (indoor > 0.5) {
        motePos[i * 3] = -6 + ((sd * 997 + time * 0.08) % 8);
        motePos[i * 3 + 1] = levelY(2) + 0.3 + ((sd * 613 + time * 0.03) % 2.0);
        motePos[i * 3 + 2] = -3.6 + ((sd * 7919) % 7.2) + Math.sin(time * 0.2 + sd * 40) * 0.2;
      } else {
        motePos[i * 3] = -24 + ((sd * 997 + time * 0.25 * (0.5 + sd)) % 48);
        motePos[i * 3 + 1] = 0.4 + ((sd * 613 + time * 0.05) % (ROOF_Y + 4));
        motePos[i * 3 + 2] = -14 + ((sd * 7919) % 30) + Math.sin(time * 0.2 + sd * 40) * 0.8;
      }
    }
    moteGeo.attributes.position.needsUpdate = true;
    skyU.uCloudT.value = time;
    skyU.uCloudAmt.value = 0.95 * day;
    skyU.uCloudLight.value = 1 - dusk * 0.45;
    gardenGrass.uniforms.uTime.value = time;
    gardenGrass.uniforms.uGrow.value = smooth(0.958, 0.99, p);
    gardenGrass.mesh.visible = p > 0.955;
    if (style.mode === "clay") {
      // studio key light with contrast; a distant soft haze instead of milky fog
      skyU.uCloudAmt.value = 0.15 * day;
      const fogC = scene.fog as THREE.Fog;
      fogC.near *= 0.9;
      fogC.far *= 0.8;
      sun.intensity *= 1.1;
      hemi.intensity *= 0.9;
      renderer.toneMappingExposure *= 0.95;
      if (bokeh) {
        const bu = bokeh.uniforms as Record<string, THREE.IUniform>;
        bu.aperture.value = Math.min(0.0014, bu.aperture.value * 1.15);
      }
      if (cinema) {
        cinema.uniforms.uGrain.value = 0.018;
        cinema.uniforms.uAberr.value = 0;
        cinema.uniforms.uSharp.value = 0.4;
      }
      if (gtao) gtao.blendIntensity = 1;
      if (bloom) {
        bloom.threshold = 0.97;
        bloom.strength = 0.18 + dusk * 0.15;
      }
      if (cinema) cinema.uniforms.uRays.value *= 0.35;
    } else {
      if (bloom) {
        bloom.threshold = 0.9;
        bloom.strength = 0.24;
      }
      if (cinema) {
        cinema.uniforms.uAberr.value = 0.6;
        cinema.uniforms.uSharp.value = 0.25;
      }
      if (gtao) gtao.blendIntensity = 0.85;
    }

    /* HTML hooks */
    if (anchorCb && st <= 5) anchorCb(project(stageAnchors[st]), st);
    if (explodeCb) explodeCb(EXPLODE_LABELS.map((label, i) => ({ ...project(explodeAnchors[i]), label })), ex);

    /* hover pick */
    if (hoverPt && hoverCb) {
      ndc.set((hoverPt.x / canvas.clientWidth) * 2 - 1, -(hoverPt.y / canvas.clientHeight) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(hoverables, true).find((h) => isShown(h.object));
      const label = (hit?.object.userData.label as string) ?? null;
      if (label !== hoveredLabel) {
        hoveredLabel = label;
        hoverCb(label);
      }
    }
  }

  function render() {
    if (composer) composer.render();
    else renderer.render(scene, camera);
  }

  // adaptive quality: measure real frame times and shed the most expensive effects first
  let tier = post ? 4 : 1;
  let qSum = 0, qN = 0;
  function setDPR(d: number) {
    DPR = Math.min(DPR, d);
    renderer.setPixelRatio(DPR);
    composer?.setPixelRatio(DPR);
    resize();
  }
  function degrade() {
    tier--;
    if (tier === 3 && bokeh) bokeh.enabled = false;
    else if (tier === 2 && gtao) gtao.enabled = false;
    else if (tier === 1) {
      if (bloom) bloom.enabled = false;
      setDPR(1.25);
    } else if (tier === 0) {
      setDPR(1);
      sun.shadow.mapSize.set(Math.min(sun.shadow.mapSize.x, 1024), Math.min(sun.shadow.mapSize.y, 1024));
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
  }

  function frame() {
    raf = 0;
    if (!visible) return;
    const raw = clock.getDelta();
    const dt = Math.min(raw, 0.1);
    if (!opts.still && tier > 0 && raw > 0 && raw < 0.25) {
      qSum += raw;
      if (++qN >= 45) {
        if (qSum / qN > 0.024) degrade();
        qSum = qN = 0;
      }
    }
    if (opts.still) {
      progress = target;
      camInit = false;
      apply(0, 1);
      render();
      return;
    }
    progress += (target - progress) * (1 - Math.exp(-dt * 9));
    if (Math.abs(target - progress) < 0.00005) progress = target;
    const kq = 1 - Math.exp(-dt * 2.5);
    px += (tpx - px) * kq;
    py += (tpy - py) * kq;
    apply(clock.elapsedTime, dt);
    render();
    raf = requestAnimationFrame(frame);
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    composer?.setSize(w, h);
    gtao?.setSize(w * DPR, h * DPR);
    bloom?.setSize(w * DPR, h * DPR);
    cinema?.uniforms.uRes.value.set(w * DPR, h * DPR);
    aspect = w / h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    camInit = false;
    apply(clock.elapsedTime, 1);
    render();
  }
  resize();

  return {
    setStyle(m) {
      style.set(m);
      envKey = -1;
      renderer.toneMapping = m === "clay" ? THREE.ACESFilmicToneMapping : THREE.AgXToneMapping;
      skyMat.needsUpdate = true;
      gtao?.updateGtaoMaterial({ radius: m === "clay" ? 1.3 : 0.9, distanceExponent: 1.4, thickness: 2.2, scale: m === "clay" ? 1.3 : 1.1, samples: 12 });
      if (!visible) {
        apply(clock.elapsedTime, 0.016);
        render();
      }
    },
    setProgress(v) {
      target = clamp01(v);
      if (!visible) {
        progress = target;
        camInit = false;
      } else if (opts.still && !raf) raf = requestAnimationFrame(frame);
    },
    setPointer(x, y) {
      tpx = x;
      tpy = y;
    },
    setHoverPoint(x, y) {
      hoverPt = x === null || y === null ? null : { x, y };
      if (!hoverPt && hoveredLabel) {
        hoveredLabel = null;
        hoverCb?.(null);
      }
    },
    setClick(x, y) {
      ndc.set((x / canvas.clientWidth) * 2 - 1, -(y / canvas.clientHeight) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(hoverables, true).find((h) => isShown(h.object));
      if (!hit) return;
      let owner: THREE.Object3D | null = null;
      const im = hit.object as THREE.InstancedMesh;
      if (im.isInstancedMesh && hit.instanceId !== undefined) {
        const g = groups.find((gg) => gg.mesh === im);
        owner = g?.objs[hit.instanceId] ?? null;
      } else {
        const set = new Set(pieces.map((pc) => pc.obj));
        for (let o: THREE.Object3D | null = hit.object; o; o = o.parent)
          if (set.has(o)) {
            owner = o;
            break;
          }
      }
      if (owner) pops.set(owner, clock.elapsedTime);
    },
    setVisible(v) {
      if (v === visible) return;
      visible = v;
      if (v && !raf) {
        clock.getDelta();
        raf = requestAnimationFrame(frame);
      } else if (!v && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    },
    onStage: (cb) => (stageCb = cb),
    onAnchor: (cb) => (anchorCb = cb),
    onExplode: (cb) => (explodeCb = cb),
    onHover: (cb) => (hoverCb = cb),
    onDusk: (cb) => (duskCb = cb),
    onTone: (cb) => (toneCb = cb),
    resize,
    dispose() {
      if (raf) cancelAnimationFrame(raf);
      envRT?.dispose();
      composer?.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    },
  };
}
