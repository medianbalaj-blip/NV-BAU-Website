import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { BokehPass } from "three/examples/jsm/postprocessing/BokehPass.js";
import { Lensflare, LensflareElement } from "three/examples/jsm/objects/Lensflare.js";
import { luxMaterials, buildNeighbourhood, glassSweep, LUX_TIME } from "./luxuryWorld";
import { CinemaShader, CLOUDS_UNIFORMS, CLOUDS_FUNCS, CLOUDS_APPLY, sunOnScreen, createStyle, CLAY_SKY, type StyleMode } from "./cinema";

/**
 * «Im Einsatz» — the services of N.V. Bau as one cinematic, scroll-driven 3D job site.
 *
 *   drone     an aerial reveal of the neighbourhood, the camera descends onto the plot
 *   01 Abbruch      the old concrete yard is broken up, piece by piece into the skip (dust bursts)
 *   02 Aushub       the mini excavator digs a trench, spoil flies onto the heap, barriers go up
 *   03 Werkleitungen pipes and a manhole are lowered in; backfill; the plate compactor follows
 *   04 Gabionen     wire baskets are set and filled with stone, block steps follow
 *   05 Pflästerung  gravel bed, granite blocks, pavers row by row, then compacted
 *   06 Garten       turf rolls out, hedge trimmed, tree pruned, lawn mowed, sprinklers —
 *   finale    golden hour turns to dusk: windows, bollards and garden lights come on, slow orbit
 *
 * Realism: graded sky (also image-based lighting), AgX, soft shadows, GTAO + bloom + SMAA on
 * desktop (adaptive), procedural soil/gravel/concrete with normal maps, wind in every plant,
 * reflections drifting over the glass, a living neighbourhood with traffic.
 * Everything is a pure function of scroll progress (plus a little time-based life).
 */

export type ServiceScene = {
  setProgress: (p: number) => void;
  setVisible: (v: boolean) => void;
  setPointer: (x: number, y: number) => void;
  setHoverPoint: (x: number | null, y: number | null) => void;
  onHover: (cb: (label: string | null) => void) => void;
  onStep: (cb: (i: number) => void) => void;
  setStyle: (m: StyleMode) => void;
  resize: () => void;
  dispose: () => void;
};

/** step boundaries (scroll progress) */
export const STEP_AT = [0, 0.15, 0.32, 0.49, 0.64, 0.79, 1];

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, t: number) => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};
const outBack = (t: number) => {
  const c1 = 1.4, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const settle = (t: number) => 1 - Math.pow(1 - t, 3) * Math.cos(t * Math.PI * 1.5);
let seed = 11;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/* ── procedural textures (colour + matching normal map) ─────────────────── */
function noise2(size: number, n: number) {
  const g = new Float32Array((n + 1) * (n + 1)).map(() => rand());
  const s = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const fx = ((x / size) * n) % n, fy = ((y / size) * n) % n;
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = s(fx - x0), ty = s(fy - y0);
    const at = (a: number, b: number) => g[b * (n + 1) + a];
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx;
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
    return a + (b - a) * ty;
  };
}
function makeTex(size: number, px: (x: number, y: number) => number, tint: [number, number, number], repeat: number, bump = 2) {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = px(x, y);
  const c = document.createElement("canvas"), n = document.createElement("canvas");
  c.width = c.height = n.width = n.height = size;
  const ci = c.getContext("2d")!.createImageData(size, size), ni = n.getContext("2d")!.createImageData(size, size);
  const at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const k = (y * size + x) * 4, v = at(x, y);
      ci.data[k] = tint[0] * v;
      ci.data[k + 1] = tint[1] * v;
      ci.data[k + 2] = tint[2] * v;
      ci.data[k + 3] = 255;
      const dx = (at(x + 1, y) - at(x - 1, y)) * bump, dy = (at(x, y + 1) - at(x, y - 1)) * bump, l = Math.hypot(dx, dy, 1);
      ni.data[k] = (-dx / l * 0.5 + 0.5) * 255;
      ni.data[k + 1] = (-dy / l * 0.5 + 0.5) * 255;
      ni.data[k + 2] = (1 / l) * 255;
      ni.data[k + 3] = 255;
    }
  c.getContext("2d")!.putImageData(ci, 0, 0);
  n.getContext("2d")!.putImageData(ni, 0, 0);
  const map = new THREE.CanvasTexture(c), nrm = new THREE.CanvasTexture(n);
  for (const t of [map, nrm]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
    t.anisotropy = 8;
  }
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, nrm };
}

export function createServiceScene(canvas: HTMLCanvasElement, opts: { lowPower: boolean; still?: boolean }): ServiceScene {
  const low = opts.lowPower;
  const post = !low;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !post, alpha: false, powerPreference: "high-performance" });
  let DPR = Math.min(window.devicePixelRatio, low ? 1.5 : 1.6);
  renderer.setPixelRatio(DPR);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.3, 3000);
  const disposables: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(d: T): T => (disposables.push(d), d);

  /* ── sky dome (also lights the scene through PMREM) ──────────────────── */
  const skyMat = keep(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color() },
        horizon: { value: new THREE.Color() },
        bottom: { value: new THREE.Color() },
        sunDir: { value: V(0, 1, 0) },
        sunCol: { value: new THREE.Color() },
        uCloudT: { value: 0 },
        uCloudAmt: { value: 0.95 },
        uCloudLight: { value: 1 },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: CLOUDS_UNIFORMS + CLOUDS_FUNCS + `uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunCol;
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir);
  vec3 c = mix(horizon, top, pow(clamp(d.y, 0.0, 1.0), 0.38));
  c = mix(c, bottom, smoothstep(0.0, -0.06, d.y));
  ${CLOUDS_APPLY}`
        + `
  float s = max(dot(d, normalize(sunDir)), 0.0);
  c += sunCol * (pow(s, 5.0) * 0.22 + pow(s, 140.0) * 0.9 + smoothstep(0.9994, 0.9997, s) * 6.0);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    })
  );
  const skyGeo = keep(new THREE.SphereGeometry(1500, 48, 24));
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  scene.add(sky);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(skyGeo, skyMat));
  const pmrem = keep(new THREE.PMREMGenerator(renderer));
  let envRT: THREE.WebGLRenderTarget | null = null, envKey = -1;
  const SKY = {
    day: [new THREE.Color(0x5b8ccc), new THREE.Color(0xe4e9ea).multiplyScalar(1.1), new THREE.Color(0x8b8a80)],
    gold: [new THREE.Color(0x4f78b8), new THREE.Color(0xf4c48e), new THREE.Color(0x8a7a66)],
    dusk: [new THREE.Color(0x1f3466), new THREE.Color(0xe39a76), new THREE.Color(0x2c2a2b)],
  };
  const sunDir = V();
  scene.fog = new THREE.Fog(0xdfe4e6, 200, 900);

  const hemi = new THREE.HemisphereLight(0xe6edf4, 0x6d6352, 0.35);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0dc, 3.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 22, bottom: -22, near: 1, far: 140 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const sunWarm = new THREE.Color(0xffe0b8), sunNoon = new THREE.Color(0xfff4e6), sunLow = new THREE.Color(0xff9348);
  // lens flare on the sun (only visible when the sun is in frame)
  const glowTex = (size: number, stops: [number, string][]) => {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d")!;
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(([o, col]) => gr.addColorStop(o, col));
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
    return keep(new THREE.CanvasTexture(c));
  };
  const flareMain = glowTex(256, [[0, "rgba(255,250,235,1)"], [0.18, "rgba(255,226,170,0.55)"], [1, "rgba(255,200,140,0)"]]);
  const flareRing = glowTex(128, [[0, "rgba(255,255,255,0)"], [0.62, "rgba(255,235,200,0.0)"], [0.78, "rgba(255,235,200,0.35)"], [1, "rgba(255,235,200,0)"]]);
  const flareDot = glowTex(64, [[0, "rgba(220,240,255,0.55)"], [1, "rgba(220,240,255,0)"]]);
  const flare = new Lensflare();
  flare.addElement(new LensflareElement(flareMain, 420, 0, new THREE.Color(0xffe2b5)));
  flare.addElement(new LensflareElement(flareDot, 50, 0.45));
  flare.addElement(new LensflareElement(flareRing, 130, 0.62));
  flare.addElement(new LensflareElement(flareDot, 80, 0.8));
  flare.addElement(new LensflareElement(flareRing, 220, 1.0));
  if (!low) scene.add(flare);

  /* ── materials ───────────────────────────────────────────────────────── */
  const cut = new THREE.Plane(V(-1, 0, 0), 1e6);
  const model = new THREE.Group();
  scene.add(model);
  const kit = { model, keep, rand, cut, low, hoverables: [] as THREE.Object3D[] };
  const X = luxMaterials(kit);
  const TS = low ? 256 : 512;
  const n1 = noise2(TS, 6), n2 = noise2(TS, 24), n3 = noise2(TS, 90);
  const soilT = makeTex(TS, (x, y) => 0.55 + n1(x, y) * 0.22 + n2(x, y) * 0.16 + n3(x, y) * 0.12 + (rand() > 0.985 ? -0.2 : 0), [210, 165, 120], 5, 3);
  const gravelT = makeTex(TS, (x, y) => 0.6 + n3(x, y) * 0.3 + (rand() - 0.5) * 0.35, [215, 210, 200], 6, 4);
  const concT = makeTex(TS, (x, y) => {
    let v = 0.74 + n1(x, y) * 0.1 + n2(x, y) * 0.08 + (rand() - 0.5) * 0.05;
    if (Math.abs(n2(x, y) - 0.5) < 0.012) v -= 0.25; // cracks
    return v;
  }, [205, 200, 192], 2, 2.5);
  const turfT = makeTex(256, (x, y) => 0.5 + n2(x, y) * 0.3 + (rand() - 0.5) * 0.35, [170, 165, 120], 8, 2);
  const boardT = (() => {
    const t = makeTex(TS, (x, y) => {
      const row = Math.floor((y / TS) * 24);
      const seam = (y / TS) * 24 - row < 0.07 ? 0.55 : 1;
      return (0.72 + ((row * 37) % 11) * 0.012 + n2(x * 0.2, y) * 0.08 + (rand() - 0.5) * 0.05) * seam;
    }, [190, 192, 196], 1, 1.5);
    t.map.repeat.set(3, 2);
    t.nrm.repeat.set(3, 2);
    return t;
  })();
  [soilT, gravelT, concT, turfT, boardT].forEach((t) => (keep(t.map), keep(t.nrm)));
  const std = (o: THREE.MeshStandardMaterialParameters) => keep(new THREE.MeshStandardMaterial(o));
  const M = {
    soil: std({ color: 0xffffff, map: soilT.map, normalMap: soilT.nrm, roughness: 1 }),
    soilDark: std({ color: 0x8a6e54, map: soilT.map, normalMap: soilT.nrm, roughness: 1 }),
    oldTurf: std({ color: 0xffffff, map: turfT.map, normalMap: turfT.nrm, roughness: 1 }),
    gravel: std({ color: 0xffffff, map: gravelT.map, normalMap: gravelT.nrm, roughness: 1 }),
    concrete: std({ color: 0xffffff, map: concT.map, normalMap: concT.nrm, roughness: 0.92 }),
    concreteNew: std({ color: 0xd9d6cf, map: concT.map, normalMap: concT.nrm, normalScale: new THREE.Vector2(0.3, 0.3), roughness: 0.85 }),
    paver: std({ color: 0xffffff, map: concT.map, normalMap: concT.nrm, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.78 }),
    house: std({ color: 0xffffff, map: boardT.map, normalMap: boardT.nrm, roughness: 0.82 }),
    houseDark: std({ color: 0x55595c, map: boardT.map, normalMap: boardT.nrm, roughness: 0.8 }),
    glass: std({ color: 0x1a2328, metalness: 0.9, roughness: 0.05, transparent: true, opacity: 0.62 }),
    asphalt: std({ color: 0x55575a, map: gravelT.map, roughness: 0.95 }),
    yellow: std({ color: 0xf2b705, roughness: 0.42, metalness: 0.25 }),
    dark: std({ color: 0x26292a, roughness: 0.55, metalness: 0.4 }),
    rubber: std({ color: 0x1b1c1c, roughness: 0.9 }),
    steel: std({ color: 0x9aa0a3, roughness: 0.35, metalness: 0.85 }),
    cabGlass: std({ color: 0x223036, metalness: 0.6, roughness: 0.1 }),
    green: std({ color: 0x17a05b, roughness: 0.45 }),
    white: std({ color: 0xf1f1ee, roughness: 0.35, metalness: 0.3 }),
    pipeO: std({ color: 0xe07a2c, roughness: 0.45 }),
    pipeG: std({ color: 0x2fa760, roughness: 0.45 }),
    pipeB: std({ color: 0x2667c9, roughness: 0.45 }),
    stone: std({ color: 0xffffff, roughness: 0.7, flatShading: true }),
    red: std({ color: 0xc23a2c, roughness: 0.5 }),
    barrierW: std({ color: 0xf3f1ec, roughness: 0.6 }),
    skin: std({ color: 0xc99a78, roughness: 0.7 }),
    shirt: std({ color: 0x17a05b, roughness: 0.7 }),
    pants: std({ color: 0x214434, roughness: 0.85 }),
    helmet: std({ color: 0xf07a1f, roughness: 0.35 }),
    hill: std({ color: 0x51704a, roughness: 1, flatShading: true }),
    mountain: std({ color: 0x7f8f99, roughness: 1, flatShading: true }),
    trunk: std({ color: 0x6b513b, roughness: 1 }),
  };
  glassSweep(M.glass, 0.1);
  const box = keep(new THREE.BoxGeometry(1, 1, 1));
  const rbox = keep(new RoundedBoxGeometry(1, 1, 1, 2, 0.08));
  const rbox2 = keep(new RoundedBoxGeometry(1, 1, 1, 3, 0.2));
  const cyl = keep(new THREE.CylinderGeometry(0.5, 0.5, 1, 20));
  const ico = keep(new THREE.IcosahedronGeometry(0.5, 0));
  const icoS = keep(new THREE.IcosahedronGeometry(0.5, 1));
  const sph = keep(new THREE.SphereGeometry(0.5, 16, 12));
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], x: number, y: number, z: number, sx: number, sy: number, sz: number, parent: THREE.Object3D = model) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number) => {
    const im = new THREE.InstancedMesh(geo, mat, n);
    im.castShadow = im.receiveShadow = true;
    im.frustumCulled = false;
    model.add(im);
    return im;
  };
  const dummy = new THREE.Object3D();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const glowMat = (c = 0xffd09a) => keep(new THREE.MeshBasicMaterial({ color: c }));

  /* ── site: street, ground with a trench strip, modern timber house ───── */
  const TX = -6.6, TW = 1.2, TZ0 = -8.4, TZ1 = 8.4, SEG = 14, SEGL = (TZ1 - TZ0) / SEG, TD = 1.4;
  const STREET_Z = 16;
  mesh(box, M.asphalt, 0, -0.03, STREET_Z, 500, 0.06, 7);
  mesh(box, X.stone, 0, 0.06, STREET_Z - 4.4, 500, 0.12, 1.8);
  mesh(box, X.stone, 0, 0.06, STREET_Z + 4.4, 500, 0.12, 1.8);
  const dashes = inst(box, X.stone, 40);
  for (let i = 0; i < 40; i++) dashes.setMatrixAt(i, new THREE.Matrix4().compose(V(-120 + i * 6, 0.005, STREET_Z), new THREE.Quaternion(), V(1.6, 0.02, 0.14)));
  const earth = [M.soilDark, M.soilDark, M.soil, M.soilDark, M.soilDark, M.soilDark];
  mesh(box, earth, (-18 + TX - TW / 2) / 2, -0.8, -0.2, TX - TW / 2 + 18, 1.6, 21.6);
  mesh(box, earth, (TX + TW / 2 + 20) / 2, -0.8, -0.2, 20 - TX - TW / 2, 1.6, 21.6);
  mesh(box, earth, TX, -0.8, (TZ0 - 11) / 2, TW, 1.6, TZ0 + 11);
  mesh(box, earth, TX, -0.8, (TZ1 + 10.6) / 2, TW, 1.6, 10.6 - TZ1);
  mesh(box, M.soilDark, TX, -TD - 0.1, 0, TW, 0.2, TZ1 - TZ0);
  const oldTurf = mesh(box, M.oldTurf, (-18 + TX - TW / 2) / 2, 0.012, -0.2, TX - TW / 2 + 18, 0.024, 21.6);
  // surrounding lawn outside the plot
  mesh(box, X.lawn, -260, -0.02, 0, 480, 0.02, 600);
  mesh(box, X.lawn, 270, -0.02, 0, 500, 0.02, 600);
  mesh(box, X.lawn, 0, -0.02, -265, 60, 0.02, 500);

  // the house: a three-storey timber-clad block with stepped volumes and loggias (like the real ones)
  const house = new THREE.Group();
  model.add(house);
  const HZ = -15.2;
  mesh(box, M.house, 0, 4.8, HZ, 24, 9.6, 9.4, house);
  mesh(box, M.house, 5.5, 11.1, HZ - 0.8, 12, 3.0, 7.4, house);
  mesh(box, M.houseDark, 0, 9.68, HZ, 24.3, 0.16, 9.7, house);
  mesh(box, M.houseDark, 5.5, 12.68, HZ - 0.8, 12.3, 0.16, 7.7, house);
  // loggias (recessed balconies) with railings
  for (const [x, y] of [[-6.5, 4.8], [6.5, 4.8], [-6.5, 8.0]] as const) {
    mesh(box, M.houseDark, x, y - 0.1, HZ + 4.2, 6.2, 2.6, 1.2, house);
    for (let r = 0; r < 26; r++) mesh(box, M.dark, x - 3 + r * 0.24, y - 1.2 + 0.55, HZ + 4.72, 0.03, 1.0, 0.03, house);
    mesh(box, M.dark, x, y - 0.15, HZ + 4.72, 6.2, 0.05, 0.06, house);
  }
  // windows: transparent glass over a warm glow that switches on window by window at dusk
  type Win = { x: number; y: number; w: number; h: number; z: number; d: number };
  const wins: Win[] = [];
  for (const x of [-9.6, -2.2, 2.2, 9.6]) for (const y of [1.6, 4.8, 8.0]) wins.push({ x, y, w: 2.2, h: 2.2, z: HZ + 4.71, d: rand() * 0.5 });
  for (const x of [-6.5, 6.5]) wins.push({ x, y: 1.5, w: 4.8, h: 2.4, z: HZ + 4.71, d: rand() * 0.5 });
  for (const x of [2, 5.5, 9]) wins.push({ x, y: 11.1, w: 2.2, h: 1.8, z: HZ + 2.91, d: rand() * 0.5 });
  const winGlow = new THREE.InstancedMesh(box, keep(new THREE.MeshBasicMaterial({ color: 0xffffff })), wins.length);
  const winGlass = new THREE.InstancedMesh(box, M.glass, wins.length);
  const winFrame = new THREE.InstancedMesh(box, M.dark, wins.length);
  wins.forEach((w, i) => {
    // order front to back: glass (reflective, transparent) → warm glow → frame on the facade
    winFrame.setMatrixAt(i, new THREE.Matrix4().compose(V(w.x, w.y, w.z - 0.005), new THREE.Quaternion(), V(w.w + 0.12, w.h + 0.12, 0.03)));
    winGlow.setMatrixAt(i, new THREE.Matrix4().compose(V(w.x, w.y, w.z + 0.02), new THREE.Quaternion(), V(w.w - 0.1, w.h - 0.1, 0.01)));
    winGlass.setMatrixAt(i, new THREE.Matrix4().compose(V(w.x, w.y, w.z + 0.045), new THREE.Quaternion(), V(w.w - 0.1, w.h - 0.1, 0.02)));
    winGlow.setColorAt(i, new THREE.Color(0x111111));
  });
  house.add(winFrame, winGlow, winGlass);
  winGlow.frustumCulled = winGlass.frustumCulled = winFrame.frustumCulled = false;

  /* ── 01 Abbruch: the old concrete yard breaks into the skip ──────────── */
  const YX0 = 0.6, YX1 = 12, YZ0 = -7.6, YZ1 = 6.4;
  type Frag = { x: number; z: number; w: number; d: number; ry: number; t: number; arc: number };
  const frags: Frag[] = [];
  {
    const cw = 1.6, cd = 1.55;
    for (let x = YX0; x < YX1 - 0.1; x += cw)
      for (let z = YZ0; z < YZ1 - 0.1; z += cd) frags.push({ x: x + cw / 2, z: z + cd / 2, w: cw - 0.05 - rand() * 0.14, d: cd - 0.05 - rand() * 0.14, ry: (rand() - 0.5) * 0.12, t: 0, arc: 2 + rand() * 2 });
    frags.sort((a, b) => b.z - a.z || a.x - b.x);
    frags.forEach((f, i) => (f.t = 0.025 + (i / frags.length) * 0.105));
  }
  const fragM = inst(rbox, M.concrete, frags.length);
  const SKIP = V(15.4, 0, 7.4);
  {
    const skip = new THREE.Group();
    skip.position.copy(SKIP);
    skip.rotation.y = -0.35;
    model.add(skip);
    mesh(box, M.green, 0, 0.5, 0, 3.8, 0.12, 2.1, skip);
    for (const [x, z, w, d] of [[0, 1.05, 3.8, 0.1], [0, -1.05, 3.8, 0.1], [1.9, 0, 0.1, 2.1], [-1.9, 0, 0.1, 2.1]] as const) mesh(box, M.green, x, 1.1, z, w, 1.25, d, skip);
    for (const x of [-1.3, 1.3]) mesh(box, M.dark, x, 0.22, 0, 0.3, 0.44, 2.2, skip);
    mesh(box, M.white, 0, 1.2, 1.12, 1.6, 0.4, 0.02, skip);
  }

  /* ── 02 Aushub: trench columns shrink as the excavator digs ─────────── */
  const trenchM = inst(box, M.soil, SEG);
  const heap = mesh(keep(new THREE.ConeGeometry(1, 1, 22, 3)), M.soilDark, TX - 3.6, 0, 6.6, 1, 1, 1);
  // red-white barrier boards around the open trench (like on the real sites)
  const barriers = new THREE.Group();
  model.add(barriers);
  {
    const stripe = (() => {
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 16;
      const g = c.getContext("2d")!;
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? "#f3f1ec" : "#c23a2c";
        g.fillRect(i * 32, 0, 32, 16);
      }
      const t = keep(new THREE.CanvasTexture(c));
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    const boardMat = std({ color: 0xffffff, map: stripe, roughness: 0.6 });
    boardMat.userData.keepMap = true;
    for (const side of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const z = TZ1 - 1.8 - i * 4.2, x = TX + side * 1.05;
        mesh(box, boardMat, x, 0.95, z, 0.06, 0.18, 3.6, barriers);
        mesh(box, boardMat, x, 0.55, z, 0.06, 0.18, 3.6, barriers);
        for (const dz of [-1.7, 1.7]) mesh(box, M.dark, x, 0.5, z + dz, 0.06, 1.1, 0.06, barriers);
      }
  }

  /* ── excavator (detailed) ────────────────────────────────────────────── */
  const exc = new THREE.Group();
  model.add(exc);
  const top = new THREE.Group(), boom = new THREE.Group(), stick = new THREE.Group(), bucket = new THREE.Group();
  {
    for (const z of [0.66, -0.66]) {
      mesh(rbox2, M.rubber, 0, 0.3, z, 2.5, 0.56, 0.46, exc);
      for (const x of [-0.95, 0.95]) mesh(cyl, M.dark, x, 0.3, z, 0.42, 0.48, 0.42, exc).rotation.x = Math.PI / 2;
    }
    mesh(rbox, M.dark, 0, 0.55, 0, 1.2, 0.18, 1.0, exc);
    top.position.y = 0.64;
    exc.add(top);
    mesh(rbox2, M.yellow, 0.1, 0.38, 0, 1.9, 0.62, 1.55, top);
    mesh(rbox2, M.yellow, -0.62, 0.5, 0, 0.75, 0.82, 1.55, top);
    mesh(box, M.dark, -0.98, 0.42, 0, 0.06, 0.5, 1.4, top);
    // cab with glazing and roof
    mesh(rbox, M.dark, 0.38, 1.25, 0.28, 0.98, 1.1, 0.9, top);
    mesh(box, M.cabGlass, 0.88, 1.3, 0.28, 0.02, 0.8, 0.78, top);
    mesh(box, M.cabGlass, 0.38, 1.3, 0.74, 0.86, 0.8, 0.02, top);
    mesh(rbox, M.yellow, 0.38, 1.84, 0.28, 1.04, 0.08, 0.96, top);
    mesh(box, M.green, -0.1, 0.62, 0.79, 1.4, 0.16, 0.02, top);
    mesh(box, M.white, 0.3, 0.62, 0.8, 0.6, 0.1, 0.02, top);
    boom.position.set(0.95, 0.6, -0.3);
    top.add(boom);
    mesh(rbox, M.yellow, 1.0, 0.12, 0, 2.15, 0.3, 0.3, boom);
    mesh(cyl, M.steel, 0.7, -0.12, 0, 0.1, 1.4, 0.1, boom).rotation.z = Math.PI / 2 - 0.25;
    stick.position.set(2.05, 0.12, 0);
    boom.add(stick);
    mesh(rbox, M.yellow, 0.75, 0, 0, 1.55, 0.24, 0.24, stick);
    mesh(cyl, M.steel, 0.5, 0.2, 0, 0.08, 1.0, 0.08, stick).rotation.z = Math.PI / 2;
    bucket.position.set(1.55, 0, 0);
    stick.add(bucket);
    mesh(rbox, M.dark, 0.18, -0.22, 0, 0.42, 0.5, 0.62, bucket);
    for (let t = 0; t < 4; t++) mesh(box, M.steel, 0.38, -0.5, -0.22 + t * 0.15, 0.08, 0.1, 0.06, bucket);
  }
  exc.traverse((o) => (o.castShadow = true));

  // the company truck at the kerb (white tipper with the green stripe)
  const truck = new THREE.Group();
  model.add(truck);
  {
    mesh(rbox, M.white, 2.2, 1.2, 0, 1.9, 1.7, 2.1, truck);
    mesh(box, M.cabGlass, 3.16, 1.5, 0, 0.04, 0.7, 1.8, truck);
    mesh(box, M.green, 2.2, 0.75, 1.06, 1.6, 0.18, 0.02, truck);
    mesh(box, M.dark, -0.3, 0.55, 0, 6.4, 0.25, 1.9, truck);
    mesh(box, M.steel, -1.1, 1.05, 0, 3.6, 0.1, 2.1, truck);
    for (const [x, z, w, d] of [[-1.1, 1.05, 3.6, 0.05], [-1.1, -1.05, 3.6, 0.05], [-2.9, 0, 0.05, 2.1]] as const) mesh(box, M.steel, x, 1.4, z, w, 0.6, d, truck);
    for (const x of [2.1, -1.8]) for (const z of [-0.95, 0.95]) mesh(cyl, M.rubber, x, 0.42, z, 0.84, 0.32, 0.84, truck).rotation.x = Math.PI / 2;
  }
  truck.position.set(10, 0, STREET_Z - 1.75);
  truck.rotation.y = Math.PI;

  /* ── 03 Werkleitungen ───────────────────────────────────────────────── */
  const pipes = [
    { m: mesh(cyl, M.pipeO, TX - 0.25, 0, 0, 0.32, TZ1 - TZ0 - 0.4, 0.32), y: -TD + 0.22, t: 0.345 },
    { m: mesh(cyl, M.pipeG, TX + 0.28, 0, 0, 0.22, TZ1 - TZ0 - 0.4, 0.22), y: -TD + 0.17, t: 0.37 },
    { m: mesh(cyl, M.pipeB, TX + 0.05, 0, 0, 0.1, TZ1 - TZ0 - 0.4, 0.1), y: -TD + 0.55, t: 0.395 },
  ];
  pipes.forEach((p) => (p.m.rotation.x = Math.PI / 2));
  const manhole = new THREE.Group();
  model.add(manhole);
  let coverLid: THREE.Mesh;
  {
    const ringMat = (M.concreteNew as THREE.MeshStandardMaterial).clone();
    ringMat.side = THREE.DoubleSide;
    keep(ringMat);
    const ring = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.62, 0.62, 1.5, 32, 1, true)), ringMat);
    ring.castShadow = ring.receiveShadow = true;
    manhole.add(ring);
    mesh(keep(new THREE.TorusGeometry(0.62, 0.07, 8, 32)), M.concreteNew, 0, 0.75, 0, 1, 1, 1, manhole).rotation.x = Math.PI / 2;
    coverLid = mesh(cyl, M.dark, 0, 0.77, 0, 1.12, 0.04, 1.12, manhole);
  }
  // plate compactor (Rüttelplatte)
  const compactor = new THREE.Group();
  model.add(compactor);
  mesh(rbox, M.dark, 0, 0.12, 0, 0.9, 0.16, 0.6, compactor);
  mesh(rbox, M.yellow, 0, 0.42, 0, 0.55, 0.4, 0.45, compactor);
  mesh(box, M.dark, -0.55, 0.75, 0, 0.04, 0.95, 0.04, compactor).rotation.z = 0.6;

  /* ── 04 Gabionen ───────────────────────────────────────────────────── */
  const GZ = -9.1;
  const baskets: { x: number; w: number; t: number }[] = [];
  for (const [x0, x1] of [[-16.6, TX - TW / 2 - 0.2], [TX + TW / 2 + 0.2, -0.2]] as const) {
    const n = Math.max(1, Math.round((x1 - x0) / 2));
    const w = (x1 - x0) / n;
    for (let i = 0; i < n; i++) baskets.push({ x: x0 + w * (i + 0.5), w: w - 0.04, t: 0 });
  }
  baskets.forEach((b, i) => (b.t = 0.5 + (i / baskets.length) * 0.08));
  const GH = 1.0, GD = 0.6;
  const wire: number[] = [];
  baskets.forEach((b) => {
    const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = GZ - GD / 2, z1 = GZ + GD / 2;
    for (let x = x0; x <= x1 + 1e-3; x += 0.1) wire.push(x, 0, z1, x, GH, z1, x, 0, z0, x, GH, z0, x, GH, z0, x, GH, z1);
    for (let y = 0; y <= GH + 1e-3; y += 0.1) wire.push(x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z0, x0, y, z0, x0, y, z1, x1, y, z0, x1, y, z1);
  });
  const wireGeo = keep(new THREE.BufferGeometry());
  wireGeo.setAttribute("position", new THREE.Float32BufferAttribute(wire, 3));
  const wireMat = keep(new THREE.LineBasicMaterial({ color: 0xb8bec1, transparent: true, opacity: 0 }));
  const wireLines = new THREE.LineSegments(wireGeo, wireMat);
  model.add(wireLines);
  type Stone = { x: number; y: number; z: number; s: number; r: number; t: number; c: THREE.Color };
  const stones: Stone[] = [];
  baskets.forEach((b) => {
    const nx = Math.floor(b.w / 0.2), ny = 5, nz = 3;
    for (let iy = 0; iy < ny; iy++)
      for (let ix = 0; ix < nx; ix++)
        for (let iz = 0; iz < nz; iz++) {
          const k = 0.35 + rand() * 0.5;
          stones.push({
            x: b.x - b.w / 2 + 0.1 + ix * (b.w / nx) + (rand() - 0.5) * 0.05,
            y: 0.1 + iy * 0.2,
            z: GZ - GD / 3 + iz * (GD / 3) + (rand() - 0.5) * 0.05,
            s: 0.2 + rand() * 0.06,
            r: rand() * 6,
            t: b.t + 0.012 + (iy / ny) * 0.03 + rand() * 0.006,
            c: new THREE.Color().setHSL(0.6, 0.05, k * (rand() < 0.15 ? 1.3 : 0.75)),
          });
        }
  });
  const stoneM = inst(ico, M.stone, stones.length);
  stones.forEach((s, i) => stoneM.setColorAt(i, s.c));
  const steps = Array.from({ length: 4 }, (_, i) => mesh(rbox, M.concreteNew, TX, 0, GZ + 0.3 - i * 0.36, TW + 0.4, 0.18 * (i + 1), 0.42));

  /* ── 05 Pflästerung ────────────────────────────────────────────────── */
  const bed = mesh(box, M.gravel, (YX0 + YX1) / 2, 0.06, (YZ0 + YZ1) / 2, YX1 - YX0, 0.12, YZ1 - YZ0);
  const blocks: { x: number; y: number; t: number }[] = [];
  for (let c = 0; c < 2; c++) for (let x = YX0 + 0.5; x < YX1; x += 1.05) blocks.push({ x: x + (c ? 0.5 : 0), y: 0.25 + c * 0.5, t: 0 });
  blocks.forEach((b, i) => (b.t = 0.655 + i * 0.0018));
  const blockM = inst(rbox, X.granite, blocks.length);
  type Paver = { x: number; z: number; t: number; c: THREE.Color };
  const pavers: Paver[] = [];
  {
    const pw = 0.5, pd = 0.25;
    const rows = Math.floor((YZ1 - 0.5 - YZ0) / pd);
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? pw / 2 : 0;
      for (let x = YX0 + 0.05 - off; x < YX1 - pw / 2; x += pw) {
        if (x < YX0) continue;
        const k = 0.62 + rand() * 0.14;
        pavers.push({ x: x + pw / 2, z: YZ0 + r * pd + pd / 2, t: 0.69 + (r / rows) * 0.085 + ((x - YX0) / (YX1 - YX0)) * 0.006, c: new THREE.Color(k, k, k * 0.98) });
      }
    }
  }
  const paverM = inst(rbox, M.paver, pavers.length);
  pavers.forEach((p, i) => paverM.setColorAt(i, p.c));

  /* ── 06 Garten ─────────────────────────────────────────────────────── */
  const LX0 = -17.6, LX1 = -0.6, LZ0 = -8.6, LZ1 = 9.8;
  const STRIPS = Math.round((LX1 - LX0) / 1.0);
  const sw = (LX1 - LX0) / STRIPS;
  const lawnLight = std({ color: 0xd4ec9e, map: (X.lawn as THREE.MeshStandardMaterial).map, roughness: 0.95 });
  const lawnDarkM = std({ color: 0xa9cc7e, map: (X.lawn as THREE.MeshStandardMaterial).map, roughness: 0.95 });
  const turfL = inst(box, lawnLight, STRIPS);
  const turfD = inst(box, lawnDarkM, STRIPS);
  const rolls = inst(cyl, lawnDarkM, STRIPS);
  const hedgeN = 14;
  const hedgeM = inst(rbox2, X.hedge, hedgeN);
  const hedgeWild = Array.from({ length: hedgeN }, () => 1.9 + rand() * 0.6);
  const tree = new THREE.Group();
  tree.position.set(-12.5, 0, -5.8);
  model.add(tree);
  mesh(cyl, M.trunk, 0, 1.4, 0, 0.34, 2.8, 0.34, tree);
  const crown = mesh(icoS, X.leaf, 0, 3.8, 0, 3.8, 3.1, 3.8, tree);
  mesh(icoS, X.leaf, 0.9, 4.5, -0.4, 2.4, 2.0, 2.4, tree);
  const crownWild = [0, 1, 2, 3, 4].map((i) => mesh(ico, X.leaf, Math.cos(i * 1.3) * 1.7, 4.1 + (i % 2) * 0.9, Math.sin(i * 1.3) * 1.7, 1.6, 1.5, 1.6, tree));
  // cypresses along the boundary, planted with the garden
  const cypresses = [-16.6, -15.2, -2.2].map((x, i) => {
    const g = new THREE.Group();
    g.position.set(x, 0, i < 2 ? -7.6 + i * 0.3 : -7.4);
    mesh(keep(new THREE.ConeGeometry(0.7, 5.4, 9)), X.cypress, 0, 2.9, 0, 1, 1, 1, g);
    mesh(icoS, X.cypress, 0, 1.2, 0, 1.3, 2.4, 1.3, g);
    model.add(g);
    return g;
  });
  const mower = new THREE.Group();
  model.add(mower);
  mesh(rbox, M.red, 0, 0.22, 0, 0.62, 0.3, 0.52, mower);
  mesh(box, M.dark, -0.55, 0.65, 0, 0.04, 0.9, 0.42, mower).rotation.z = 0.5;
  // garden lights (bollards) along the lawn edge, the drive and the gabions
  const bollards: { x: number; z: number; d: number }[] = [];
  for (let z = LZ1 - 1; z > LZ0 + 1; z -= 3.2) bollards.push({ x: LX1 + 0.4, z, d: 0 });
  for (let x = YX0 + 1; x < YX1; x += 2.6) bollards.push({ x, z: YZ1 + 1.1, d: 0 });
  for (const b of baskets) bollards.push({ x: b.x, z: GZ + 0.45, d: 0 });
  bollards.forEach((b, i) => (b.d = 0.05 + (i / bollards.length) * 0.45));
  const bollardPost = inst(cyl, M.dark, bollards.length);
  const bollardGlow = new THREE.InstancedMesh(cyl, keep(new THREE.MeshBasicMaterial({ color: 0xffffff })), bollards.length);
  bollardGlow.frustumCulled = false;
  model.add(bollardGlow);
  // sprinklers
  const SPR = low ? 80 : 200;
  const sprGeo = keep(new THREE.BufferGeometry());
  const sprPos = new Float32Array(SPR * 3);
  sprGeo.setAttribute("position", new THREE.BufferAttribute(sprPos, 3));
  const sprMat = keep(new THREE.PointsMaterial({ color: 0xdff1ff, size: 0.06, transparent: true, opacity: 0, depthWrite: false }));
  const sprinkler = new THREE.Points(sprGeo, sprMat);
  sprinkler.frustumCulled = false;
  model.add(sprinkler);
  const SPR_AT = [V(-12, 0, 4), V(-5, 0, -3)];

  /* ── particles: demolition dust, flying spoil, clippings ─────────────── */
  // soft round sprite for every particle system
  const dotTex = (() => {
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
  })();
  sprMat.map = dotTex;
  sprMat.size = 0.14;
  function particles(n: number, color: number, size: number, opacity = 1) {
    const g = keep(new THREE.BufferGeometry());
    const a = new Float32Array(n * 3);
    g.setAttribute("position", new THREE.BufferAttribute(a, 3));
    const m = keep(new THREE.PointsMaterial({ color, size, map: dotTex, transparent: true, opacity: 0, depthWrite: false }));
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    model.add(pts);
    return { g, a, m, pts, seed: Float32Array.from({ length: n }, () => rand()), max: opacity };
  }
  const dust = particles(low ? 50 : 120, 0xcfc3ad, 0.16, 0.3);
  const spoil = particles(low ? 30 : 70, 0x6a5038, 0.22, 0.95);
  const clips = particles(low ? 60 : 140, 0x6f9a44, 0.14, 0.9);

  /* ── crew: people in N.V. Bau green with orange helmets, walking & working ── */
  type Worker = { g: THREE.Group; legL: THREE.Object3D; legR: THREE.Object3D; armL: THREE.Object3D; armR: THREE.Object3D; pos: THREE.Vector3 };
  const capsule = keep(new THREE.CapsuleGeometry(0.5, 1, 6, 14));
  const dome = keep(new THREE.SphereGeometry(0.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2));
  const crew: Worker[] = [0, 1, 2].map(() => {
    const g = new THREE.Group();
    // capsule limbs hang from shoulder / hip pivots
    const limb = (mat: THREE.Material, x: number, y: number, len: number, w: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      g.add(pivot);
      mesh(capsule, mat, 0, -len / 2, 0, w, len / 2, w, pivot);
      return pivot;
    };
    const legL = limb(M.pants, -0.1, 0.9, 0.88, 0.15), legR = limb(M.pants, 0.1, 0.9, 0.88, 0.15);
    mesh(capsule, M.shirt, 0, 1.22, 0, 0.4, 0.3, 0.26, g);
    mesh(sph, M.skin, 0, 1.53, 0, 0.12, 0.12, 0.12, g);
    const armL = limb(M.shirt, -0.25, 1.46, 0.62, 0.1), armR = limb(M.shirt, 0.25, 1.46, 0.62, 0.1);
    mesh(sph, M.skin, 0, 1.7, 0, 0.21, 0.24, 0.22, g);
    mesh(dome, M.helmet, 0, 1.76, 0, 0.27, 0.22, 0.29, g);
    mesh(cyl, M.helmet, 0, 1.77, 0.02, 0.33, 0.015, 0.35, g);
    model.add(g);
    return { g, legL, legR, armL, armR, pos: V() };
  });

  /* ── real grass: tens of thousands of blades that sway, grow where the turf lands and lean in mowing stripes ── */
  const rollK = new Array<number>(STRIPS).fill(0);
  let grassU: { uTime: THREE.IUniform; uRoll: THREE.IUniform<number[]>; uMow: THREE.IUniform } | null = null;
  {
    const N = low ? 14000 : 70000;
    const bg = new THREE.BufferGeometry();
    // a tapered blade in 2 segments, uv.y = height
    bg.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.32, 0.5, 0, 0.32, 0.5, 0, 0, 1, 0], 3));
    bg.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 0.5, 1, 0.5, 0.5, 1], 2));
    bg.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0.3, 1, 0, 0.3, 1, 0, 0.3, 1, 0, 0.3, 1, 0, 0.3, 1], 3));
    bg.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
    keep(bg);
    const strip = new Float32Array(N), rnd = new Float32Array(N);
    const gm = std({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide });
    const uni = { uTime: { value: 0 }, uRoll: { value: new Array<number>(STRIPS).fill(0) }, uMow: { value: 0 } };
    grassU = uni;
    gm.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uni);
      sh.vertexShader =
        `uniform float uTime; uniform float uRoll[${STRIPS}]; uniform float uMow;
attribute float aStrip; attribute float aRnd; varying float vH; varying float vShade;
` +
        sh.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
{
  vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
  int si = int(aStrip + 0.5);
  float roll = 0.0;
  for (int k = 0; k < ${STRIPS}; k++) if (k == si) roll = uRoll[k];
  float show = step(${LZ1.toFixed(2)} - ip.z, roll * ${(LZ1 - LZ0).toFixed(2)});
  float mowed = step(aStrip + 0.5, uMow);
  float t = uv.y;
  transformed.y *= mix(1.0, 0.62, mowed) * show;
  transformed.x *= show;
  float gust = 0.6 + 0.4 * sin(uTime * 0.4 + ip.x * 0.05);
  float wind = (sin(uTime * 1.8 + ip.x * 0.55 + ip.z * 0.35) * 0.09 + sin(uTime * 3.3 + ip.z * 1.4 + aRnd * 6.0) * 0.035) * gust;
  float lean = mowed * (mod(aStrip, 2.0) < 1.0 ? 0.2 : -0.2);
  transformed.z += (wind + lean + (aRnd - 0.5) * 0.25) * t * t * 0.55;
  transformed.x += (aRnd - 0.5) * 0.08 * t;
  vH = t;
  vShade = 0.85 + aRnd * 0.3 + mowed * (mod(aStrip, 2.0) < 1.0 ? 0.14 : -0.1);
}`
        );
      sh.fragmentShader =
        "varying float vH; varying float vShade;\n" +
        sh.fragmentShader.replace(
          "vec4 diffuseColor = vec4( diffuse, opacity );",
          "vec4 diffuseColor = vec4( mix(vec3(0.13, 0.24, 0.06), vec3(0.5, 0.66, 0.24), vH) * vShade, opacity );"
        );
    };
    gm.customProgramCacheKey = () => "grass-blades";
    const grass = new THREE.InstancedMesh(bg, gm, N);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < N; i++) {
      const x = LX0 + 0.05 + rand() * (LX1 - LX0 - 0.1), z = LZ0 + 0.05 + rand() * (LZ1 - LZ0 - 0.1);
      const h = 0.13 + rand() * 0.11;
      grass.setMatrixAt(i, m4.makeScale(0.022 + rand() * 0.012, h, 1).setPosition(x, 0.06, z));
      strip[i] = Math.min(STRIPS - 1, Math.floor((x - LX0) / sw));
      rnd[i] = rand();
    }
    bg.setAttribute("aStrip", new THREE.InstancedBufferAttribute(strip, 1));
    bg.setAttribute("aRnd", new THREE.InstancedBufferAttribute(rnd, 1));
    grass.frustumCulled = false;
    grass.receiveShadow = true;
    model.add(grass);
  }
  // warm motes drifting through the light
  const motes = particles(low ? 90 : 260, 0xfff1cf, 0.07, 1);
  motes.m.blending = THREE.AdditiveBlending;
  motes.pts.visible = true;

  // hover names
  const hoverables: THREE.Object3D[] = [];
  const label = (o: THREE.Object3D, l: string) => {
    o.userData.label = l;
    hoverables.push(o);
  };
  label(exc, "Kleinbagger");
  label(truck, "Fahrzeug N.V. Bau");
  label(house, "Wohnhaus");
  label(fragM, "Altbeton – Abbruch");
  label(heap, "Aushub");
  label(manhole, "Kontrollschacht");
  pipes.forEach((pp) => label(pp.m, "Werkleitung"));
  label(compactor, "Rüttelplatte");
  label(stoneM, "Gabione");
  steps.forEach((st) => label(st, "Blockstufe"));
  label(blockM, "Granit-Blockstein");
  label(paverM, "Pflästerung");
  label(hedgeM, "Hecke");
  label(tree, "Baum");
  crew.forEach((w) => label(w.g, "Team N.V. Bau"));
  label(barriers, "Absperrung");

  /* ── context: a premium neighbourhood (villas, gardens, traffic) + hills and mountains ── */
  const SHOTS = [
    { p: 0.0, pos: V(-70, 54, 82), look: V(0, 0, -2), fov: 38 }, // drone: the neighbourhood
    { p: 0.06, pos: V(22, 11, 22), look: V(6, 0, 0), fov: 32 }, // approach the old yard
    { p: 0.12, pos: V(13, 4.2, 12), look: V(6, 0.5, -1), fov: 38 }, // close to the breaking
    { p: 0.22, pos: V(-1, 5.4, 15), look: V(TX, -0.6, 1), fov: 36 }, // the trench opens
    { p: 0.3, pos: V(-12, 2.6, 6), look: V(TX, -0.8, -2), fov: 42 }, // low, tracking the trench
    { p: 0.4, pos: V(-3.4, 6.6, 4.5), look: V(TX, -1, -2), fov: 36 }, // pipes from above
    { p: 0.47, pos: V(-3.5, 3, 12), look: V(TX, -0.3, 0), fov: 38 }, // backfill, compactor
    { p: 0.56, pos: V(-2, 3.4, -1.5), look: V(-7, 0.6, GZ), fov: 40 }, // gabions close
    { p: 0.62, pos: V(-15, 4.6, 1.5), look: V(-6, 0.5, -8.8), fov: 34 }, // along the gabion wall
    { p: 0.71, pos: V(15, 9, 11), look: V(6, 0, -0.5), fov: 34 }, // paving from above
    { p: 0.77, pos: V(9, 1.6, 9.4), look: V(6, 0.2, 0), fov: 44 }, // low across the pavers
    { p: 0.85, pos: V(-3, 5.5, 17), look: V(-9, 0.6, 1), fov: 34 }, // turf rolls out
    { p: 0.92, pos: V(-19, 3.2, 12), look: V(-7, 1, -2), fov: 36 }, // golden hour in the garden
    { p: 1.0, pos: V(24, 13, 30), look: V(-1, 2, -4), fov: 32 }, // hero at dusk
  ];
  const posC = new THREE.CatmullRomCurve3(SHOTS.map((s) => s.pos), false, "centripetal");
  const lookC = new THREE.CatmullRomCurve3(SHOTS.map((s) => s.look), false, "centripetal");
  const hood = buildNeighbourhood(kit, X, {
    path: posC.getSpacedPoints(200),
    site: { sx: 20, sz: 17 },
    streets: [
      { axis: "x", at: STREET_Z, from: -230, to: 230 },
      { axis: "z", at: 40, from: -230, to: STREET_Z - 4 },
      { axis: "x", at: -62, from: -230, to: 230 },
      { axis: "z", at: -48, from: -230, to: 230 },
      { axis: "x", at: 70, from: -230, to: 230 },
    ],
    road: (x, z, w, d) => mesh(box, M.asphalt, x, -0.03, z, w, 0.06, d).castShadow = false,
    walk: (x, z, w, d) => mesh(box, X.stone, x, 0.06, z, w, 0.12, d).castShadow = false,
    lampMat: glowMat(0xffd6a0),
    poleMat: M.dark,
    asphaltMark: X.stone,
  });
  mesh(box, M.asphalt, 40, -0.03, -108, 7, 0.06, 250).castShadow = false; // the cross street drawn above starts at the kerb
  // the Rheintal: green hills and blue mountains on the horizon
  {
    const hillG = keep(new THREE.IcosahedronGeometry(1, 2));
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + rand() * 0.2, r = 330 + rand() * 90;
      const h = mesh(hillG, M.hill, Math.cos(a) * r, -10, Math.sin(a) * r, 120 + rand() * 80, 30 + rand() * 50, 90 + rand() * 60);
      h.castShadow = h.receiveShadow = false;
    }
    const peakG = keep(new THREE.ConeGeometry(1, 1, 7));
    for (let i = 0; i < 12; i++) {
      const a = -0.6 - (i / 12) * 2.2 + rand() * 0.1, r = 620 + rand() * 120;
      const m = mesh(peakG, M.mountain, Math.cos(a) * r, 50, Math.sin(a) * r, 120 + rand() * 90, 140 + rand() * 120, 120 + rand() * 80);
      m.position.y = m.scale.y / 2 - 20;
      m.castShadow = m.receiveShadow = false;
    }
  }

  /* ── look: architectural clay model (default) or realistic ── */
  const style = createStyle(scene);
  style.set("real");

  /* ── post-processing (desktop) with adaptive quality ─────────────────── */
  let composer: EffectComposer | null = null, gtao: GTAOPass | null = null, bloom: UnrealBloomPass | null = null;
  let bokeh: BokehPass | null = null, cinema: ShaderPass | null = null;
  if (post) {
    composer = new EffectComposer(renderer);
    composer.setPixelRatio(DPR);
    composer.addPass(new RenderPass(scene, camera));
    gtao = new GTAOPass(scene, camera, 512, 512);
    gtao.blendIntensity = 0.85;
    gtao.updateGtaoMaterial({ radius: 0.8, distanceExponent: 1.4, thickness: 2, scale: 1.1, samples: 12 });
    composer.addPass(gtao);
    bokeh = new BokehPass(scene, camera, { focus: 25, aperture: 0.00035, maxblur: 0.0065 });
    composer.addPass(bokeh);
    bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.3, 0.55, 0.88);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    composer.addPass(new SMAAPass());
    cinema = new ShaderPass(CinemaShader);
    composer.addPass(cinema);
  }
  let tier = post ? 4 : 1, qSum = 0, qN = 0;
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
    } else if (tier === 0) setDPR(1);
  }

  /* ── state ── */
  const camT = V(), lookT = V(), camP = V(), camL = V();
  let camInit = false, fovT = 34;
  let target = 0, progress = 0, visible = false, raf = 0, aspect = 1, px = 0, py = 0, tpx = 0, tpy = 0;
  let stepCb: ((i: number) => void) | null = null, lastStep = -1, sweepAt = -10;
  let hoverCb: ((l: string | null) => void) | null = null, hoverPt: { x: number; y: number } | null = null, hoverLabel: string | null = null, hoverTick = 0;
  const camV = V(), lookV = V(), ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let focusD = 25;
  const clock = new THREE.Clock();
  const tV = V(), tV2 = V();

  function walk(w: Worker, to: THREE.Vector3, time: number, dt: number, i: number, working: boolean) {
    const before = w.pos.clone();
    w.pos.lerp(to, 1 - Math.exp(-dt * 2.2));
    const speed = before.distanceTo(w.pos) / Math.max(dt, 1e-3);
    const moving = speed > 0.25;
    const ph = time * 8 + i * 2;
    const sw = moving ? Math.sin(ph) * 0.55 : 0;
    w.legL.rotation.x = sw;
    w.legR.rotation.x = -sw;
    w.armL.rotation.x = moving ? -sw * 0.8 : working ? -0.9 + Math.sin(time * 3 + i) * 0.5 : 0.05;
    w.armR.rotation.x = moving ? sw * 0.8 : working ? -0.9 + Math.sin(time * 3 + i + 1.4) * 0.5 : 0.05;
    w.g.position.set(w.pos.x, moving ? Math.abs(Math.sin(ph)) * 0.05 : 0, w.pos.z);
    const dir = tV2.copy(to).sub(w.pos);
    if (moving) w.g.rotation.y = Math.atan2(dir.x, dir.z);
    else w.g.rotation.y += (Math.atan2(-w.pos.x + (working ? to.x + 1 : 0), 1) * 0 + Math.sin(time * 0.3 + i) * 0.003);
  }

  function apply(time: number, dt: number) {
    const p = progress;
    LUX_TIME.value = time;
    const step = Math.min(5, STEP_AT.findIndex((a, i) => p >= a && p < (STEP_AT[i + 1] ?? 2)));
    if (step !== lastStep) {
      if (lastStep >= 0) sweepAt = time;
      lastStep = step;
      stepCb?.(step);
    }

    /* light: morning → noon → golden hour → dusk */
    const dusk = smooth(0.9, 1, p);
    const gold = smooth(0.78, 0.92, p) * (1 - dusk);
    const elev = (THREE.MathUtils.lerp(26, 50, Math.sin(Math.min(1, p * 1.25) * Math.PI)) * (1 - gold * 0.6)) * (1 - dusk) + dusk * 4;
    const az = THREE.MathUtils.lerp(110, 245, p);
    sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elev), THREE.MathUtils.degToRad(az));
    (skyMat.uniforms.sunDir.value as THREE.Vector3).copy(sunDir);
    sun.position.copy(sunDir).multiplyScalar(80);
    sun.target.position.set(0, 0, -2);
    sun.color.copy(sunWarm).lerp(sunNoon, Math.sin(Math.min(1, p * 1.2) * Math.PI)).lerp(sunLow, Math.max(gold, dusk));
    sun.intensity = 3.2 - dusk * 1.9;
    hemi.intensity = 0.35 - dusk * 0.05;
    scene.environmentIntensity = 0.55 - dusk * 0.15;
    renderer.toneMappingExposure = 1.0 + dusk * 0.12;
    (["top", "horizon", "bottom"] as const).forEach((k, i) => (skyMat.uniforms[k].value as THREE.Color).copy(SKY.day[i]).lerp(SKY.gold[i], gold).lerp(SKY.dusk[i], dusk));
    const clay = style.mode === "clay";
    if (clay) (["top", "horizon", "bottom"] as const).forEach((k2) => (skyMat.uniforms[k2].value as THREE.Color).lerp(CLAY_SKY[k2], 1 - dusk * 0.55));
    (skyMat.uniforms.sunCol.value as THREE.Color).copy(sun.color);
    (scene.fog as THREE.Fog).color.copy(skyMat.uniforms.horizon.value as THREE.Color).multiplyScalar(0.92);
    const key = Math.round(p * 20) + Math.round(dusk * 6) * 100 + (clay ? 5000 : 0);
    if (key !== envKey) {
      envKey = key;
      const rt = pmrem.fromScene(envScene, 0, 1, 3000);
      envRT?.dispose();
      envRT = rt;
      scene.environment = rt.texture;
    }
    hood.update(dusk, time);
    // windows light up one by one, a few stay dark
    const wc = new THREE.Color();
    wins.forEach((w, i) => {
      const on = smooth(0.15 + w.d, 0.25 + w.d, dusk) * (i % 5 === 3 ? 0.15 : 1);
      winGlow.setColorAt(i, wc.setHex(0xffc98a).multiplyScalar(0.015 + on * 2.2));
    });
    if (winGlow.instanceColor) winGlow.instanceColor.needsUpdate = true;

    /* 01 Abbruch */
    let breaking = -1;
    frags.forEach((f, i) => {
      const k = clamp01((p - f.t) / 0.022);
      if (k >= 1) return fragM.setMatrixAt(i, zero);
      if (k > 0 && k < 0.3) breaking = i;
      const shake = k > 0 ? 0 : smooth(f.t - 0.02, f.t, p) * 0.05 * Math.sin(time * 42 + i);
      const e = k * k * (3 - 2 * k);
      dummy.position.set(f.x + (SKIP.x - f.x) * e + shake, 0.12 + Math.sin(e * Math.PI) * f.arc + e * 0.9, f.z + (SKIP.z - f.z) * e);
      dummy.rotation.set(e * 2.2, f.ry + e * 1.4, e * 0.8);
      dummy.scale.set(f.w, 0.22, f.d).multiplyScalar(1 - e * 0.35);
      dummy.updateMatrix();
      fragM.setMatrixAt(i, dummy.matrix);
    });
    fragM.instanceMatrix.needsUpdate = true;

    /* 02/03 trench */
    const digP = (p - 0.16) / 0.15, fillP = (p - 0.44) / 0.05;
    for (let i = 0; i < SEG; i++) {
      const dug = clamp01(digP * SEG - i), filled = clamp01(fillP * SEG - (SEG - 1 - i));
      const h = Math.max(0.0001, TD * (1 - dug + filled));
      dummy.position.set(TX, -TD + h / 2, TZ1 - SEGL * (i + 0.5));
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(TW, h, SEGL + 0.002);
      dummy.updateMatrix();
      trenchM.setMatrixAt(i, dummy.matrix);
    }
    trenchM.instanceMatrix.needsUpdate = true;
    const dugTotal = clamp01(digP) * (1 - clamp01(fillP));
    heap.scale.set(0.2 + dugTotal * 2.6, Math.max(0.001, dugTotal * 1.8), 0.2 + dugTotal * 2.1);
    heap.position.y = heap.scale.y / 2;
    heap.visible = dugTotal > 0.01;
    const bar = smooth(0.15, 0.18, p) * (1 - smooth(0.48, 0.5, p));
    barriers.visible = bar > 0.01;
    barriers.scale.set(1, Math.max(bar, 0.001), 1);

    /* excavator */
    const work = Math.sin(time * 2.2), dig = Math.min(SEG - 0.01, Math.max(0, digP * SEG));
    if (p < 0.15) {
      const k = smooth(0.02, 0.13, p);
      exc.position.set(9.5 - k * 3, 0, 8.8 - k * 6);
      exc.rotation.y = Math.PI / 2 - 0.25;
      top.rotation.y = Math.sin(time * 0.9) * 0.25 * smooth(0.02, 0.04, p);
      boom.rotation.z = 0.1 + work * 0.16;
      stick.rotation.z = -1.15 + work * 0.35;
      bucket.rotation.z = -0.4 + Math.sin(time * 2.2 + 1) * 0.5;
    } else if (p < 0.49) {
      const z = TZ1 - SEGL * dig + 1.6;
      exc.position.set(TX - 2.6, 0, Math.min(9.5, z));
      exc.rotation.y = 0;
      const active = p < 0.31 ? 1 : 0.25;
      top.rotation.y = (Math.sin(time * 1.1) * 0.5 + 0.5) * 0.9 * active; // swing to the heap and back
      boom.rotation.z = -0.25 + work * 0.22 * active;
      stick.rotation.z = -1.35 + work * 0.4 * active;
      bucket.rotation.z = -0.6 + Math.sin(time * 2.2 + 1.2) * 0.6 * active;
    } else {
      const k = smooth(0.49, 0.56, p);
      exc.position.set(TX - 2.6 + k * 20, 0, 1 + k * 7.6);
      exc.rotation.y = -k * 0.6;
      top.rotation.y = 0;
      boom.rotation.z = 0.4;
      stick.rotation.z = -1.75;
      bucket.rotation.z = -1;
    }

    /* pipes, manhole, compactor */
    pipes.forEach((pp) => {
      const k = smooth(pp.t, pp.t + 0.03, p);
      pp.m.position.y = pp.y + (1 - k) * 6;
      pp.m.rotation.z = (1 - k) * Math.sin(time * 1.3) * 0.04;
      pp.m.visible = p > pp.t - 0.005;
    });
    const mk = smooth(0.405, 0.435, p);
    manhole.position.set(TX, -TD + 0.75 + (1 - outBack(mk)) * 5, TZ0 + 0.9);
    manhole.visible = p > 0.4;
    coverLid.visible = p > 0.48;
    const compA = smooth(0.445, 0.455, p) * (1 - smooth(0.49, 0.5, p));
    const compB = smooth(0.765, 0.775, p) * (1 - smooth(0.79, 0.8, p));
    compactor.visible = compA + compB > 0.01;
    if (compactor.visible) {
      const vib = Math.sin(time * 60) * 0.012;
      if (compA > 0) compactor.position.set(TX + vib, vib * 0.5, TZ1 - ((p - 0.445) / 0.05) * (TZ1 - TZ0));
      else compactor.position.set(YX0 + 1 + ((p - 0.765) / 0.03) * (YX1 - YX0 - 2) + vib, 0.2 + vib * 0.5, -1 + Math.sin(p * 400) * 4);
      compactor.rotation.y = compA > 0 ? Math.PI / 2 : 0;
    }

    /* 04 Gabionen */
    wireMat.opacity = smooth(0.5, 0.52, p) * 0.9;
    wireLines.visible = wireMat.opacity > 0.01;
    stones.forEach((s, i) => {
      const k = clamp01((p - s.t) / 0.01);
      if (k <= 0) return stoneM.setMatrixAt(i, zero);
      dummy.position.set(s.x, s.y + (1 - settle(k)) * 1.8, s.z);
      dummy.rotation.set(s.r, s.r * 1.3, s.r * 0.7);
      dummy.scale.setScalar(s.s);
      dummy.updateMatrix();
      stoneM.setMatrixAt(i, dummy.matrix);
    });
    stoneM.instanceMatrix.needsUpdate = true;
    steps.forEach((st, i) => {
      const k = smooth(0.6 + i * 0.008, 0.612 + i * 0.008, p);
      st.visible = k > 0.001;
      st.position.y = 0.09 * (i + 1) + (1 - settle(k)) * 3;
    });

    /* 05 Pflästerung */
    const bedK = smooth(0.645, 0.665, p);
    bed.visible = bedK > 0.001;
    bed.scale.y = 0.12 * Math.max(bedK, 0.01);
    bed.position.y = bed.scale.y / 2;
    blocks.forEach((b, i) => {
      const k = clamp01((p - b.t) / 0.012);
      if (k <= 0) return blockM.setMatrixAt(i, zero);
      dummy.position.set(b.x, b.y + (1 - settle(k)) * 2.5, YZ1 + 0.45);
      dummy.rotation.set(0, (1 - k) * 0.6, 0);
      dummy.scale.set(1.0, 0.48, 0.62);
      dummy.updateMatrix();
      blockM.setMatrixAt(i, dummy.matrix);
    });
    blockM.instanceMatrix.needsUpdate = true;
    pavers.forEach((pv, i) => {
      const k = clamp01((p - pv.t) / 0.008);
      if (k <= 0) return paverM.setMatrixAt(i, zero);
      dummy.position.set(pv.x, 0.16 + (1 - settle(k)) * 0.7, pv.z);
      dummy.rotation.set(0, (1 - k) * 0.4, 0);
      dummy.scale.set(0.48, 0.08, 0.235);
      dummy.updateMatrix();
      paverM.setMatrixAt(i, dummy.matrix);
    });
    paverM.instanceMatrix.needsUpdate = true;

    /* 06 Garten */
    oldTurf.visible = p < 0.84;
    let li = 0, di = 0;
    const mowP = smooth(0.915, 0.985, p) * STRIPS;
    for (let s = 0; s < STRIPS; s++) {
      const k = smooth(0.8 + s * 0.004, 0.82 + s * 0.004, p);
      rollK[s] = k;
      const len = (LZ1 - LZ0) * k, x = LX0 + sw * (s + 0.5);
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(x, 0.035, LZ1 - len / 2);
      dummy.scale.set(sw - 0.015, 0.05, Math.max(len, 0.0001));
      dummy.updateMatrix();
      if (s % 2 === 1 && mowP > s) turfD.setMatrixAt(di++, dummy.matrix);
      else turfL.setMatrixAt(li++, dummy.matrix);
      if (k > 0 && k < 1) {
        dummy.position.set(x, 0.22, LZ1 - len);
        dummy.rotation.set(0, 0, Math.PI / 2);
        dummy.scale.set(0.42 * (1 - k * 0.6), sw - 0.04, 0.42 * (1 - k * 0.6));
        dummy.updateMatrix();
        rolls.setMatrixAt(s, dummy.matrix);
      } else rolls.setMatrixAt(s, zero);
    }
    while (li < STRIPS) turfL.setMatrixAt(li++, zero);
    while (di < STRIPS) turfD.setMatrixAt(di++, zero);
    turfL.instanceMatrix.needsUpdate = turfD.instanceMatrix.needsUpdate = rolls.instanceMatrix.needsUpdate = true;
    const grow = smooth(0.8, 0.85, p), trim = smooth(0.87, 0.92, p);
    for (let i = 0; i < hedgeN; i++) {
      const h = Math.max(0.0001, grow * (hedgeWild[i] + (1.55 - hedgeWild[i]) * clamp01(trim * hedgeN - i * 0.6)));
      dummy.position.set(LX0 + 0.6 + i * ((LX1 - LX0 - 1.2) / hedgeN) + 0.6, h / 2, LZ1 + 0.4);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set((LX1 - LX0 - 1.2) / hedgeN + 0.12, h, 0.95 + (1 - trim) * 0.25);
      dummy.updateMatrix();
      hedgeM.setMatrixAt(i, dummy.matrix);
    }
    hedgeM.instanceMatrix.needsUpdate = true;
    const prune = smooth(0.9, 0.95, p);
    crownWild.forEach((c) => {
      c.visible = prune < 0.99;
      c.scale.setScalar(1.6 * (1 - prune) + 0.001);
    });
    crown.scale.set(3.8 - prune * 0.5, 3.1 - prune * 0.3, 3.8 - prune * 0.5);
    cypresses.forEach((c, i) => {
      const k = smooth(0.83 + i * 0.01, 0.85 + i * 0.01, p);
      c.visible = k > 0.001;
      c.scale.setScalar(Math.max(0.001, settle(k)));
    });
    mower.visible = mowP > 0 && mowP < STRIPS;
    if (mower.visible) {
      const s = Math.floor(mowP), f = mowP - s;
      mower.position.set(LX0 + sw * (s + 0.5), 0.06, s % 2 ? LZ0 + 0.6 + f * (LZ1 - LZ0 - 1.2) : LZ1 - 0.6 - f * (LZ1 - LZ0 - 1.2));
      mower.rotation.y = s % 2 ? -Math.PI / 2 : Math.PI / 2;
    }
    // bollards rise with the garden and switch on one by one at dusk
    const bc = new THREE.Color();
    bollards.forEach((b, i) => {
      const k = smooth(0.83, 0.86, p);
      bollardPost.setMatrixAt(i, k > 0 ? new THREE.Matrix4().compose(V(b.x, 0.35 * k, b.z), new THREE.Quaternion(), V(0.16, 0.7 * k, 0.16)) : zero);
      bollardGlow.setMatrixAt(i, k > 0 ? new THREE.Matrix4().compose(V(b.x, 0.62 * k, b.z), new THREE.Quaternion(), V(0.18, 0.1, 0.18)) : zero);
      bollardGlow.setColorAt(i, bc.setHex(0xffd6a0).multiplyScalar(0.08 + smooth(b.d, b.d + 0.1, dusk) * 2.6));
    });
    bollardPost.instanceMatrix.needsUpdate = bollardGlow.instanceMatrix.needsUpdate = true;
    if (bollardGlow.instanceColor) bollardGlow.instanceColor.needsUpdate = true;
    // sprinklers: rotating arcs of water at golden hour
    const sprOn = smooth(0.95, 0.965, p) * (1 - smooth(0.99, 1, p));
    sprMat.opacity = sprOn * 0.75;
    sprinkler.visible = sprOn > 0.01;
    if (sprinkler.visible)
      for (let i = 0; i < SPR; i++) {
        const src = SPR_AT[i % 2], life = (time * 0.9 + (i / SPR) * 7.3) % 1;
        const a = time * 1.2 + (i % 2) * 3 + Math.sin(i) * 0.25;
        const r = life * 3.6;
        sprPos[i * 3] = src.x + Math.cos(a) * r;
        sprPos[i * 3 + 1] = 0.3 + life * 2.4 - life * life * 2.6;
        sprPos[i * 3 + 2] = src.z + Math.sin(a) * r;
      }
    sprGeo.attributes.position.needsUpdate = sprinkler.visible;

    /* particles */
    const dustOn = smooth(0.015, 0.03, p) * (1 - smooth(0.13, 0.15, p)) + (compA + compB) * 0.6;
    dust.m.opacity = dustOn * dust.max;
    dust.pts.visible = dustOn > 0.02;
    if (dust.pts.visible) {
      const src = compA + compB > 0.01 ? compactor.position : breaking >= 0 ? tV.set(frags[breaking].x, 0, frags[breaking].z) : tV.set(exc.position.x + 2.4, 0, exc.position.z - 0.6);
      for (let i = 0; i < dust.seed.length; i++) {
        const sd = dust.seed[i], life = (time * 0.4 + sd * 3) % 1;
        dust.a[i * 3] = src.x + Math.cos(sd * 50) * life * 2.6;
        dust.a[i * 3 + 1] = 0.15 + life * 2.4 * (0.6 + sd * 0.4);
        dust.a[i * 3 + 2] = src.z + Math.sin(sd * 50) * life * 2.6;
      }
      dust.g.attributes.position.needsUpdate = true;
    }
    const spoilOn = smooth(0.165, 0.18, p) * (1 - smooth(0.3, 0.315, p));
    spoil.m.opacity = spoilOn * spoil.max;
    spoil.pts.visible = spoilOn > 0.02;
    if (spoil.pts.visible) {
      const from = tV.set(TX, 0.2, TZ1 - SEGL * dig), to = tV2.set(TX - 3.6, 1.4, 6.6);
      for (let i = 0; i < spoil.seed.length; i++) {
        const sd = spoil.seed[i], life = (time * 0.7 + sd * 2) % 1;
        spoil.a[i * 3] = from.x + (to.x - from.x) * life + (sd - 0.5) * 0.4;
        spoil.a[i * 3 + 1] = from.y + (to.y - from.y) * life + Math.sin(life * Math.PI) * 2.2;
        spoil.a[i * 3 + 2] = from.z + (to.z - from.z) * life + (sd - 0.5) * 0.4;
      }
      spoil.g.attributes.position.needsUpdate = true;
    }
    const clipOn = Math.max(trim * (1 - trim) * 4, prune * (1 - prune) * 4);
    clips.m.opacity = clipOn * clips.max;
    clips.pts.visible = clipOn > 0.02;
    if (clips.pts.visible) {
      for (let i = 0; i < clips.seed.length; i++) {
        const sd = clips.seed[i], life = (time * 0.6 + sd * 5) % 1, fromTree = i % 3 === 0;
        clips.a[i * 3] = fromTree ? tree.position.x + (sd - 0.5) * 3 : LX0 + sd * (LX1 - LX0);
        clips.a[i * 3 + 1] = (fromTree ? 4.4 : 1.7) - life * (fromTree ? 4.2 : 1.6);
        clips.a[i * 3 + 2] = fromTree ? tree.position.z + Math.sin(sd * 40) * 1.5 : LZ1 + 0.4 + Math.sin(sd * 30) * 0.6;
      }
      clips.g.attributes.position.needsUpdate = true;
    }

    /* crew */
    const spots = [
      [V(8, 0, 8.2), V(4, 0, 3), V(11, 0, -1)],
      [V(TX + 1.4, 0, 6), V(TX - 1.6, 0, 2), V(TX + 1.6, 0, -3)],
      [V(TX + 1.3, 0, 1), V(TX + 1.3, 0, -5), V(TX - 1.4, 0, -6.8)],
      [V(-13, 0, -8), V(-3, 0, -8), V(-8.6, 0, -7.6)],
      [V(3, 0, 2), V(7, 0, -2), V(10, 0, 4)],
      [V(-12, 0, 8.6), V(-4, 0, 9), V(-11, 0, -2)],
    ][Math.max(0, step)];
    crew.forEach((w, i) => walk(w, spots[i], time, dt, i, true));

    /* camera: continuous dolly through the shots, drone float, pointer parallax, final orbit */
    let i = 0;
    while (i < SHOTS.length - 2 && p >= SHOTS[i + 1].p) i++;
    const a = SHOTS[i], b = SHOTS[i + 1];
    const lt = clamp01((p - a.p) / (b.p - a.p));
    const e = lt * lt * (3 - 2 * lt) * 0.4 + lt * 0.6;
    const u = (i + e) / (SHOTS.length - 1);
    posC.getPoint(u, camT);
    lookC.getPoint(u, lookT);
    fovT = THREE.MathUtils.lerp(a.fov, b.fov, e);
    const orbit = smooth(0.97, 1, p) * (Math.sin(time * 0.08) * 0.22);
    if (orbit) {
      const ox = camT.x - lookT.x, oz = camT.z - lookT.z;
      camT.x = lookT.x + ox * Math.cos(orbit) - oz * Math.sin(orbit);
      camT.z = lookT.z + ox * Math.sin(orbit) + oz * Math.cos(orbit);
    }
    if (aspect < 1) camT.sub(lookT).multiplyScalar(aspect < 0.7 ? 1.4 : 1.18).add(lookT);
    const fl = opts.still ? 0 : 1;
    camT.x += px * 1.1 + (Math.sin(time * 0.31) * 0.14 + Math.sin(time * 0.17 + 2) * 0.08) * fl;
    camT.y += -py * 0.7 + Math.sin(time * 0.23 + 1) * 0.09 * fl;
    camT.z += Math.sin(time * 0.27 + 3) * 0.1 * fl;
    // a little punch when slab pieces break loose
    if (breaking >= 0 && !opts.still) camT.y += Math.sin(time * 55) * 0.015;
    const kc = 1 - Math.exp(-dt * 4.2);
    if (!camInit) {
      camP.copy(camT);
      camL.copy(lookT);
      camV.set(0, 0, 0);
      lookV.set(0, 0, 0);
      camInit = true;
    } else {
      // critically damped springs: the camera carries momentum and settles without overshoot
      const spring = (pos: THREE.Vector3, vel: THREE.Vector3, tgt: THREE.Vector3, w: number) => {
        const f = 1 + 2 * dt * w, hoo = dt * w * w, hhoo = dt * hoo, inv = 1 / (f + hhoo);
        const nx = (pos.x * f + vel.x * dt + tgt.x * hhoo) * inv, ny = (pos.y * f + vel.y * dt + tgt.y * hhoo) * inv, nz = (pos.z * f + vel.z * dt + tgt.z * hhoo) * inv;
        vel.set((vel.x + (tgt.x - pos.x) * hoo) * inv, (vel.y + (tgt.y - pos.y) * hoo) * inv, (vel.z + (tgt.z - pos.z) * hoo) * inv);
        pos.set(nx, ny, nz);
      };
      spring(camP, camV, camT, 4.4);
      spring(camL, lookV, lookT, 5.2);
    }
    camera.position.copy(camP);
    camera.lookAt(camL);
    const fov = (aspect < 0.8 ? 1.25 : 1) * fovT;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov += (fov - camera.fov) * Math.max(kc, dt >= 1 ? 1 : 0);
      camera.updateProjectionMatrix();
    }

    /* cinema grade: develop the plan into reality on entry, sweep light on step change */
    if (cinema) {
      const cu = cinema.uniforms;
      cu.uTime.value = time;
      cu.uReveal.value = opts.still ? 1 : smooth(0.0, 0.045, p);
      cu.uSweep.value = clamp01((time - sweepAt) / 1.1);
      cu.uDusk.value = Math.max(gold, dusk);
      cu.uVig.value = 0.3 + dusk * 0.12;
      cu.uRays.value = sunOnScreen(camera, sunDir, cu.uSun.value) * (0.55 + gold * 0.9 + dusk * 0.4) * (elev > 0 ? 1 : 0);
    }
    skyMat.uniforms.uCloudT.value = time;
    skyMat.uniforms.uCloudLight.value = 1 - dusk * 0.45;
    const fogS = scene.fog as THREE.Fog;
    if (style.mode === "clay") {
      // studio key light with real contrast: strong warm sun, little fill, distant soft haze
      skyMat.uniforms.uCloudAmt.value = 0.15;
      fogS.color.copy(skyMat.uniforms.horizon.value as THREE.Color);
      fogS.near = 120;
      fogS.far = 520;
      sun.intensity = 3.8 - dusk * 2.2;
      hemi.intensity = 0.42 - dusk * 0.12;
      scene.environmentIntensity = 0.5 - dusk * 0.12;
      renderer.toneMappingExposure = 0.94 + dusk * 0.1;
      if (bokeh) {
        const bu = bokeh.uniforms as Record<string, THREE.IUniform>;
        bu.aperture.value = Math.min(0.0008, bu.aperture.value * 1.3);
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
        bloom.threshold = 0.88;
        bloom.strength = 0.3;
      }
      skyMat.uniforms.uCloudAmt.value = 0.95;
      fogS.near = 200;
      fogS.far = 900;
      if (cinema) {
        cinema.uniforms.uGrain.value = 0.035;
        cinema.uniforms.uAberr.value = 0.6;
        cinema.uniforms.uSharp.value = 0.25;
      }
      if (gtao) gtao.blendIntensity = 0.85;
    }
    /* rack focus: the focal plane follows what the camera looks at, with a short lag */
    if (bokeh) {
      focusD += (camera.position.distanceTo(camL) - focusD) * (1 - Math.exp(-dt * 2.2));
      const bu = bokeh.uniforms as Record<string, THREE.IUniform>;
      bu.focus.value = focusD;
      bu.aperture.value = (p < 0.05 ? 0.00012 : 0.00032) * (1 + smooth(0.97, 1, p) * 0.4);
    }
    /* sun flare + motes */
    flare.position.copy(sunDir).multiplyScalar(1200);
    flare.visible = elev > 1;
    motes.m.opacity = (0.1 + gold * 0.3 + dusk * 0.08) * (opts.still ? 0 : 1);
    for (let i = 0; i < motes.seed.length; i++) {
      const sd = motes.seed[i];
      motes.a[i * 3] = -22 + ((sd * 997 + time * 0.25 * (0.5 + sd)) % 44);
      motes.a[i * 3 + 1] = 0.4 + ((sd * 613 + Math.sin(time * 0.3 + sd * 20) * 0.6 + time * 0.05) % 7);
      motes.a[i * 3 + 2] = -12 + ((sd * 7919) % 26) + Math.sin(time * 0.2 + sd * 40) * 0.8;
    }
    motes.g.attributes.position.needsUpdate = true;
    /* grass follows the turf rolls and the mower */
    if (grassU) {
      grassU.uTime.value = time;
      for (let s2 = 0; s2 < STRIPS; s2++) grassU.uRoll.value[s2] = rollK[s2];
      grassU.uMow.value = mowP;
    }
    /* hover: name what is under the cursor (throttled) */
    if (hoverCb && hoverPt && ++hoverTick % 3 === 0) {
      ndc.set((hoverPt.x / canvas.clientWidth) * 2 - 1, -(hoverPt.y / canvas.clientHeight) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(hoverables, true).find((h) => {
        let o: THREE.Object3D | null = h.object;
        while (o) {
          if (!o.visible) return false;
          o = o.parent;
        }
        return true;
      });
      let lbl: string | null = null;
      let o: THREE.Object3D | null = hit?.object ?? null;
      while (o && !lbl) {
        lbl = (o.userData.label as string) ?? null;
        o = o.parent;
      }
      if (lbl !== hoverLabel) {
        hoverLabel = lbl;
        hoverCb(lbl);
      }
    }
  }

  function render() {
    if (composer) composer.render();
    else renderer.render(scene, camera);
  }

  function frame() {
    raf = 0;
    if (!visible) return;
    const raw = clock.getDelta();
    const dt = Math.min(raw, 0.1);
    if (opts.still) {
      progress = target;
      camInit = false;
      apply(0, 1);
      render();
      return;
    }
    if (tier > 0 && raw > 0 && raw < 0.25) {
      qSum += raw;
      if (++qN >= 45) {
        if (qSum / qN > 0.024) degrade();
        qSum = qN = 0;
      }
    }
    progress += (target - progress) * (1 - Math.exp(-dt * 8));
    if (Math.abs(target - progress) < 1e-5) progress = target;
    px += (tpx - px) * (1 - Math.exp(-dt * 2.5));
    py += (tpy - py) * (1 - Math.exp(-dt * 2.5));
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
    setProgress(v) {
      target = clamp01(v);
      if (!visible) progress = target;
    },
    setVisible(v) {
      visible = v;
      if (v && !raf) {
        clock.getDelta();
        raf = requestAnimationFrame(frame);
      }
    },
    setPointer(x, y) {
      tpx = x;
      tpy = y;
    },
    setHoverPoint(x, y) {
      hoverPt = x === null || y === null ? null : { x, y };
      if (!hoverPt && hoverLabel !== null) {
        hoverLabel = null;
        hoverCb?.(null);
      }
    },
    onHover(cb) {
      hoverCb = cb;
    },
    onStep(cb) {
      stepCb = cb;
    },
    setStyle(m) {
      style.set(m);
      envKey = -1;
      renderer.toneMapping = m === "clay" ? THREE.ACESFilmicToneMapping : THREE.AgXToneMapping;
      skyMat.needsUpdate = true;
      gtao?.updateGtaoMaterial({ radius: m === "clay" ? 1.4 : 0.8, distanceExponent: 1.4, thickness: 2, scale: m === "clay" ? 1.3 : 1.1, samples: 12 });
      if (!visible) {
        apply(clock.elapsedTime, 0.016);
        render();
      }
    },
    resize,
    dispose() {
      cancelAnimationFrame(raf);
      visible = false;
      envRT?.dispose();
      composer?.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    },
  };
}
