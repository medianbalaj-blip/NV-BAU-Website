import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/**
 * «Schicht für Schicht» — a cinematic architectural visualisation in WebGL.
 *
 * An exploded construction drawing assembles itself while you scroll:
 *   01 Baugrund (soil strata + excavation pit)
 *   02 Fundament (base slab, footings, exposed rebar mesh)
 *   03 Tragwerk (columns with starter bars, core, shear wall)
 *   04 Geschossdecken (floor plates, glazed facade with mullions)
 *   05 Dach (roof slab & parapet) — lowered into place by a tower crane
 *
 * Everything is procedural: no model files, textures are generated on small canvases
 * (concrete colour + normal map, board-formwork lines, soil).
 * Renders only while visible; cheaper settings on small/low-power devices.
 */

export type Anchor = { x: number; y: number; visible: boolean };

export type StructureScene = {
  setProgress: (p: number) => void;
  setPointer: (x: number, y: number) => void;
  setVisible: (v: boolean) => void;
  onAnchor: (cb: (a: Anchor, layer: number) => void) => void;
  onDusk: (cb: (d: number) => void) => void;
  resize: () => void;
  dispose: () => void;
};

const C = {
  concrete: 0xd6d1c7,
  concreteDark: 0xb9b3a7,
  earth1: 0x8a785f,
  earth2: 0x6e5d48,
  earth3: 0x55483a,
  gravel: 0x9c9384,
  steel: 0x3a3c3a,
  rebar: 0x6b4a33,
  crane: 0xe9e4da,
  green: 0x17a05b,
  edge: 0x1d1e1b,
  glass: 0x9fb4b0,
};

/* ── Procedural textures ─────────────────────────────────────────────── */

function valueNoise(size: number, n: number) {
  const grid = new Float32Array((n + 1) * (n + 1)).map(() => Math.random());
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

function noiseCanvas(size: number, base: number, variance: number, boards = 0, pores = 0.996) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const o1 = valueNoise(size, 6), o2 = valueNoise(size, 24);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const k = (y * size + x) * 4;
      const n = (o1(x, y) - 0.5) * variance * 1.2 + (o2(x, y) - 0.5) * variance * 0.6 + (Math.random() - 0.5) * variance * 0.5;
      const v = base + n + (Math.random() > pores ? -50 : 0);
      img.data[k] = v;
      img.data[k + 1] = v - 2;
      img.data[k + 2] = v - 6;
      img.data[k + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  if (boards) {
    // board-formwork imprint
    const step = size / boards;
    ctx.fillStyle = "#000";
    ctx.globalAlpha = 0.09;
    for (let y = 0; y < size; y += step) ctx.fillRect(0, y, size, 1.5);
    ctx.globalAlpha = 0.05;
    for (let y = 0, r = 0; y < size; y += step, r++) for (let x = (r % 2) * (size / 4); x < size; x += size / 2) ctx.fillRect(x, y, 1, step);
  }
  return c;
}

/** Height canvas → tangent-space normal map */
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

function tex(canvas: HTMLCanvasElement, repeat: number, srgb: boolean) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function shadowBlob() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
  g.addColorStop(0, "rgba(20,18,14,0.5)");
  g.addColorStop(1, "rgba(20,18,14,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/* ── Scene ───────────────────────────────────────────────────────────── */

export function createStructureScene(canvas: HTMLCanvasElement, opts: { lowPower: boolean; still?: boolean }): StructureScene {
  const low = opts.lowPower;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, low ? 1.5 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 260);
  const disposables: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  // Soft studio reflections for glass & steel
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envRT = pmrem.fromScene(room, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.55;
  disposables.push(envRT, pmrem);

  /* Lights: low warm sun, cool sky, cool rim */
  const hemi = new THREE.HemisphereLight(0xf2efe8, 0x7d7262, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 3.1);
  sun.position.set(18, 26, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 26, bottom: -16, near: 1, far: 90 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 5;
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xdfe8ff, 0.8);
  rim.position.set(-20, 10, -16);
  scene.add(rim);

  /* Materials */
  const concH = noiseCanvas(256, 196, 26);
  const concBoard = noiseCanvas(256, 200, 22, 8);
  const mapConc = keep(tex(concH, 1, true));
  const mapBoard = keep(tex(concBoard, 1, true));
  const nrmConc = keep(tex(normalFromHeight(concH, 1.6), 1, false));
  const nrmBoard = keep(tex(normalFromHeight(concBoard, 2.2), 1, false));
  const soil = keep(tex(noiseCanvas(256, 150, 70, 0, 0.985), 1, true));

  const mConcrete = keep(new THREE.MeshStandardMaterial({ color: C.concrete, map: mapConc, normalMap: nrmConc, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.88 }));
  const mBoard = keep(new THREE.MeshStandardMaterial({ color: C.concrete, map: mapBoard, normalMap: nrmBoard, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.9 }));
  const mConcreteDark = keep(new THREE.MeshStandardMaterial({ color: C.concreteDark, map: mapConc, normalMap: nrmConc, roughness: 0.93 }));
  const mEarth = [C.earth1, C.earth2, C.earth3].map((c) => keep(new THREE.MeshStandardMaterial({ color: c, map: soil, roughness: 1 })));
  const mGravel = keep(new THREE.MeshStandardMaterial({ color: C.gravel, map: soil, roughness: 1 }));
  const mSteel = keep(new THREE.MeshStandardMaterial({ color: C.steel, metalness: 0.75, roughness: 0.42 }));
  const mRebar = keep(new THREE.MeshStandardMaterial({ color: C.rebar, metalness: 0.55, roughness: 0.6 }));
  const mCrane = keep(new THREE.MeshStandardMaterial({ color: C.crane, metalness: 0.35, roughness: 0.5 }));
  const mGreen = keep(new THREE.MeshStandardMaterial({ color: C.green, metalness: 0.2, roughness: 0.45 }));
  const mGlass = keep(new THREE.MeshStandardMaterial({ color: C.glass, metalness: 0.6, roughness: 0.06, transparent: true, opacity: 0.42, envMapIntensity: 1.4, emissive: 0xffb36b, emissiveIntensity: 0 }));
  const edgeMat = keep(new THREE.LineBasicMaterial({ color: C.edge, transparent: true, opacity: 0.3 }));
  const edgeMatActive = keep(new THREE.LineBasicMaterial({ color: C.green, transparent: true, opacity: 1 }));
  const unitBox = keep(new THREE.BoxGeometry(1, 1, 1));
  const unitCyl = keep(new THREE.CylinderGeometry(0.5, 0.5, 1, 6));

  const layers: THREE.Group[] = [];
  const edgeSets: THREE.LineSegments[][] = [];

  function box(group: THREE.Group, edges: THREE.LineSegments[] | null, w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) {
    const g = keep(new THREE.BoxGeometry(w, h, d));
    // world-scale UVs: constant texture density across box sizes
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const nrm = g.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      const ax = Math.abs(nrm.getX(i)), ay = Math.abs(nrm.getY(i));
      const su = ax > 0.5 ? d : w;
      const sv = ay > 0.5 ? d : h;
      uv.setXY(i, (uv.getX(i) * su) / 4, (uv.getY(i) * sv) / 4);
    }
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    if (edges) {
      const l = new THREE.LineSegments(keep(new THREE.EdgesGeometry(g)), edgeMat);
      l.position.copy(m.position);
      group.add(l);
      edges.push(l);
    }
    return m;
  }

  /** Collects thin members (rebar, lattice) into one InstancedMesh → one draw call */
  function beams(mat: THREE.Material, geo: THREE.BufferGeometry = unitCyl) {
    const list: THREE.Matrix4[] = [];
    const up = new THREE.Vector3(0, 1, 0);
    return {
      add(a: THREE.Vector3, b: THREE.Vector3, t: number) {
        const dir = b.clone().sub(a);
        const len = dir.length();
        const q = new THREE.Quaternion().setFromUnitVectors(up, dir.normalize());
        list.push(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(t, len, t)));
      },
      build() {
        const im = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach((m, i) => im.setMatrixAt(i, m));
        im.castShadow = true;
        im.receiveShadow = true;
        return im;
      },
    };
  }
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  const W = 10, D = 7;

  /* 01 — Baugrund: soil strata with excavation pit (a section cut) */
  {
    const g = new THREE.Group();
    const e: THREE.LineSegments[] = [];
    const GW = 18, GD = 13, pitW = W + 1.2, pitD = D + 1.2;
    const strata = [0.7, 0.9, 0.8];
    let top = 0;
    strata.forEach((t, i) => {
      const y = top - t / 2;
      const sideW = (GW - pitW) / 2, sideD = (GD - pitD) / 2;
      const ed = i === 0 ? e : null;
      box(g, ed, sideW, t, GD, -(pitW / 2 + sideW / 2), y, 0, mEarth[i]);
      box(g, ed, sideW, t, GD, pitW / 2 + sideW / 2, y, 0, mEarth[i]);
      box(g, ed, pitW, t, sideD, 0, y, -(pitD / 2 + sideD / 2), mEarth[i]);
      box(g, ed, pitW, t, sideD, 0, y, pitD / 2 + sideD / 2, mEarth[i]);
      top -= t;
    });
    box(g, e, pitW, 0.84, pitD, 0, -2.4 + 0.42, 0, mGravel); // gravel bed, top at -1.56
    layers.push(g);
    edgeSets.push(e);
  }

  /* 02 — Fundament: base slab, strip footings, exposed reinforcement mesh */
  {
    const g = new THREE.Group();
    const e: THREE.LineSegments[] = [];
    box(g, e, W + 0.6, 0.5, D + 0.6, 0, 0.25, 0, mConcreteDark);
    for (const x of [-W / 2 + 0.4, W / 2 - 0.4]) box(g, e, 0.9, 0.3, D + 0.6, x, -0.15, 0, mConcreteDark);
    const rb = beams(mRebar);
    for (let x = -W / 2; x <= W / 2 + 0.01; x += 0.5) rb.add(V(x, 0.53, -D / 2), V(x, 0.53, D / 2), 0.045);
    for (let z = -D / 2; z <= D / 2 + 0.01; z += 0.5) rb.add(V(-W / 2, 0.57, z), V(W / 2, 0.57, z), 0.045);
    g.add(rb.build());
    layers.push(g);
    edgeSets.push(e);
  }

  /* 03 — Tragwerk: columns with starter bars, lift core, shear wall */
  {
    const g = new THREE.Group();
    const e: THREE.LineSegments[] = [];
    const H = 2.8;
    const bars = beams(mRebar);
    for (const x of [-W / 2 + 0.3, -W / 6, W / 6, W / 2 - 0.3])
      for (const z of [-D / 2 + 0.3, D / 2 - 0.3]) {
        box(g, e, 0.38, H, 0.38, x, H / 2, z, mBoard);
        for (const [ox, oz] of [[-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1], [0.1, 0.1]]) bars.add(V(x + ox, H, z + oz), V(x + ox, H + 0.45, z + oz), 0.035);
      }
    box(g, e, 2.4, H, 0.25, -W / 2 + 1.6, H / 2, 0, mBoard);
    box(g, e, 1.9, H, 1.9, W / 4, H / 2, 0.4, mBoard);
    g.add(bars.build());
    layers.push(g);
    edgeSets.push(e);
  }

  /* 04 — Geschossdecken: plates + glazed facade with mullions */
  {
    const g = new THREE.Group();
    const e: THREE.LineSegments[] = [];
    box(g, e, W, 0.3, D, 0, 0.15, 0, mConcrete);
    for (const x of [-W / 2 + 0.3, 0, W / 2 - 0.3]) for (const z of [-D / 2 + 0.3, D / 2 - 0.3]) box(g, e, 0.32, 2.4, 0.32, x, 1.5, z, mBoard);
    box(g, e, 1.9, 2.4, 1.9, W / 4, 1.5, 0.4, mBoard);
    box(g, e, W, 0.3, D, 0, 2.85, 0, mConcrete);
    const gf = new THREE.Mesh(keep(new THREE.BoxGeometry(W - 0.7, 2.4, 0.04)), mGlass);
    gf.position.set(0, 1.5, D / 2 - 0.12);
    g.add(gf);
    const gs = new THREE.Mesh(keep(new THREE.BoxGeometry(0.04, 2.4, D - 0.7)), mGlass);
    gs.position.set(W / 2 - 0.12, 1.5, 0);
    g.add(gs);
    const mul = beams(mSteel, unitBox);
    for (let i = 0; i <= 8; i++) {
      const x = -W / 2 + 0.35 + ((W - 0.7) / 8) * i;
      mul.add(V(x, 0.3, D / 2 - 0.1), V(x, 2.7, D / 2 - 0.1), 0.05);
    }
    for (let i = 0; i <= 5; i++) {
      const z = -D / 2 + 0.35 + ((D - 0.7) / 5) * i;
      mul.add(V(W / 2 - 0.1, 0.3, z), V(W / 2 - 0.1, 2.7, z), 0.05);
    }
    mul.add(V(-W / 2 + 0.35, 1.5, D / 2 - 0.1), V(W / 2 - 0.35, 1.5, D / 2 - 0.1), 0.035);
    g.add(mul.build());
    layers.push(g);
    edgeSets.push(e);
  }

  /* 05 — Dach: roof slab, parapet, rooftop plant room */
  const ROOF = { w: W + 0.3, d: D + 0.3, top: 1.1 };
  {
    const g = new THREE.Group();
    const e: THREE.LineSegments[] = [];
    box(g, e, ROOF.w, 0.35, ROOF.d, 0, 0.175, 0, mConcrete);
    box(g, e, ROOF.w, 0.45, 0.15, 0, 0.55, D / 2 + 0.075, mConcrete);
    box(g, e, ROOF.w, 0.45, 0.15, 0, 0.55, -D / 2 - 0.075, mConcrete);
    box(g, e, 0.15, 0.45, D, W / 2 + 0.075, 0.55, 0, mConcrete);
    box(g, e, 0.15, 0.45, D, -W / 2 - 0.075, 0.55, 0, mConcrete);
    box(g, e, 2.2, 1, 2.2, W / 4, 0.85, 0.4, mConcreteDark);
    box(g, null, 0.9, 0.06, 0.9, -W / 4, 0.38, -D / 4, mGreen);
    layers.push(g);
    edgeSets.push(e);
  }

  // Interior glow for the dusk finale (cheap point lights, no shadows)
  const interior: THREE.PointLight[] = [];
  for (const x of [-W / 4, W / 4]) {
    const pl = new THREE.PointLight(0xffb36b, 0, 9, 1.6);
    pl.position.set(x, 1.5, 0.6);
    layers[3].add(pl);
    interior.push(pl);
  }

  // Resting heights (each layer sits on the one below) and exploded heights
  const assembled = [0, -1.26, -0.76, 2.04, 5.04];
  const exploded = [-1.4, 0.6, 3.0, 7.8, 13.4];

  const model = new THREE.Group();
  layers.forEach((l, i) => {
    l.position.y = exploded[i];
    model.add(l);
  });
  model.position.y = -2.6;
  scene.add(model);

  /* ── Tower crane ── */
  const CRANE_POS = V(-8.2, 0, -5.4);
  const crane = new THREE.Group();
  crane.position.copy(CRANE_POS);
  model.add(crane);
  const MAST_H = 21, MW = 0.9;
  {
    const lat = beams(mCrane, unitBox);
    const corners = [V(-MW / 2, 0, -MW / 2), V(MW / 2, 0, -MW / 2), V(MW / 2, 0, MW / 2), V(-MW / 2, 0, MW / 2)];
    corners.forEach((c) => lat.add(c, c.clone().setY(MAST_H), 0.09));
    for (let y = 0; y < MAST_H; y += 1.2)
      for (let k = 0; k < 4; k++) {
        const a = corners[k].clone().setY(y), b = corners[(k + 1) % 4].clone().setY(y);
        lat.add(a, b, 0.05);
        lat.add(a, b.clone().setY(Math.min(MAST_H, y + 1.2)), 0.04);
      }
    crane.add(lat.build());
    const base = new THREE.Mesh(unitBox, mConcreteDark);
    base.scale.set(2.4, 0.5, 2.4);
    base.position.y = 0.25;
    base.castShadow = base.receiveShadow = true;
    crane.add(base);
  }
  const slew = new THREE.Group();
  slew.position.y = MAST_H;
  crane.add(slew);
  const toCenter = Math.atan2(-CRANE_POS.x, -CRANE_POS.z); // yaw so the jib (+z) points at the building
  const JIB = 15, CJIB = 5.5;
  {
    const lat = beams(mCrane, unitBox);
    const h = 0.9, w = 0.7;
    const a1 = V(-w / 2, 0, 0), a2 = V(w / 2, 0, 0), top = V(0, h, 0);
    lat.add(a1, a1.clone().setZ(JIB), 0.07);
    lat.add(a2, a2.clone().setZ(JIB), 0.07);
    lat.add(top, top.clone().setZ(JIB - 1), 0.07);
    for (let z = 0; z < JIB - 1; z += 1) {
      lat.add(a1.clone().setZ(z), top.clone().setZ(z + 0.5), 0.035);
      lat.add(a2.clone().setZ(z), top.clone().setZ(z + 0.5), 0.035);
      lat.add(a1.clone().setZ(z), a2.clone().setZ(z), 0.035);
    }
    lat.add(a1, a1.clone().setZ(-CJIB), 0.07);
    lat.add(a2, a2.clone().setZ(-CJIB), 0.07);
    for (let z = 0; z > -CJIB + 0.5; z -= 1) lat.add(a1.clone().setZ(z), a2.clone().setZ(z - 1), 0.035);
    lat.add(V(0, 0, 0), V(0, 3.2, 0), 0.14);
    lat.add(V(0, 3.2, 0), V(0, h, JIB * 0.62), 0.03);
    lat.add(V(0, 3.2, 0), V(0, 0.2, -CJIB + 0.4), 0.03);
    slew.add(lat.build());
    const cw = new THREE.Mesh(unitBox, mConcreteDark);
    cw.scale.set(1.4, 1.2, 1.6);
    cw.position.set(0, -0.4, -CJIB + 0.9);
    cw.castShadow = true;
    slew.add(cw);
    const cab = new THREE.Mesh(unitBox, mGreen);
    cab.scale.set(0.9, 0.9, 1.1);
    cab.position.set(0.9, -0.3, 0.6);
    cab.castShadow = true;
    slew.add(cab);
    const tip = new THREE.Mesh(unitBox, mGreen);
    tip.scale.set(0.8, 0.12, 0.4);
    tip.position.set(0, 0.06, JIB);
    slew.add(tip);
  }
  const trolley = new THREE.Mesh(unitBox, mSteel);
  trolley.scale.set(0.8, 0.25, 0.6);
  slew.add(trolley);
  const hook = new THREE.Group();
  const hookBlock = new THREE.Mesh(unitBox, mGreen);
  hookBlock.scale.set(0.45, 0.6, 0.3);
  hookBlock.castShadow = true;
  hook.add(hookBlock);
  model.add(hook);

  // cables: trolley→hook (2) + hook→roof corners (4) = 6 segments
  const cableGeo = keep(new THREE.BufferGeometry());
  const cablePos = new Float32Array(6 * 2 * 3);
  cableGeo.setAttribute("position", new THREE.BufferAttribute(cablePos, 3));
  const cables = new THREE.LineSegments(cableGeo, keep(new THREE.LineBasicMaterial({ color: 0x2a2b28, transparent: true, opacity: 0.85 })));
  cables.frustumCulled = false;
  model.add(cables);

  /* Ground: soft contact shadow + shadow catcher */
  const blob = new THREE.Mesh(keep(new THREE.PlaneGeometry(34, 26)), keep(new THREE.MeshBasicMaterial({ map: keep(shadowBlob()), transparent: true, depthWrite: false })));
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = -2.66;
  model.add(blob);
  const catcher = new THREE.Mesh(keep(new THREE.PlaneGeometry(120, 120)), keep(new THREE.ShadowMaterial({ opacity: 0.16 })));
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.y = -2.62;
  catcher.receiveShadow = true;
  model.add(catcher);

  /* Dust motes drifting through the sunlight */
  const DUST = low ? 90 : 240;
  const dustGeo = keep(new THREE.BufferGeometry());
  const dp = new Float32Array(DUST * 3);
  const seeds = new Float32Array(DUST);
  for (let i = 0; i < DUST; i++) {
    dp[i * 3] = (Math.random() - 0.5) * 26;
    dp[i * 3 + 1] = Math.random() * 18 - 2;
    dp[i * 3 + 2] = (Math.random() - 0.5) * 20;
    seeds[i] = Math.random() * 100;
  }
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dp, 3));
  model.add(new THREE.Points(dustGeo, keep(new THREE.PointsMaterial({ color: 0x8c8274, size: 0.07, transparent: true, opacity: 0.5, depthWrite: false }))));

  /* ── Camera path (cinematic keyframes through the assembly) ── */
  const camPath = new THREE.CatmullRomCurve3([V(-34, 28, 46), V(-8, 23, 48), V(26, 18, 38), V(35, 14, 22), V(18, 9, 38), V(-24, 4.5, 27)], false, "catmullrom", 0.4);
  const lookPath = new THREE.CatmullRomCurve3([V(0, 5.2, 0), V(0, 4.4, 0), V(0, 4.2, 0), V(0, 4.6, 0), V(0, 3.6, 0), V(0, 4.2, 0)]);

  /* ── State ── */
  let progress = 0, target = 0;
  let px = 0, py = 0, tpx = 0, tpy = 0;
  let visible = false;
  let raf = 0;
  let activeIdx = -1;
  let zoom = 1;
  let anchorCb: ((a: Anchor, layer: number) => void) | null = null;
  let duskCb: ((d: number) => void) | null = null;
  const sunCol = new THREE.Color();
  const morning = new THREE.Color(0xffd7a8), noon = new THREE.Color(0xfff6ea), evening = new THREE.Color(0xff9a52);
  const clock = new THREE.Clock();
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const trolleyModel = new THREE.Vector3();
  const roofCorners = [V(-ROOF.w / 2 + 0.3, ROOF.top, -ROOF.d / 2 + 0.3), V(ROOF.w / 2 - 0.3, ROOF.top, -ROOF.d / 2 + 0.3), V(ROOF.w / 2 - 0.3, ROOF.top, ROOF.d / 2 - 0.3), V(-ROOF.w / 2 + 0.3, ROOF.top, ROOF.d / 2 - 0.3)];
  const anchorsLocal = [V(9, -0.4, 6.5), V(W / 2 + 0.3, 0.3, D / 2 + 0.3), V(W / 2, 2.2, D / 2), V(W / 2, 1.8, D / 2), V(W / 2, 0.6, D / 2)];

  function setActive(i: number) {
    if (i === activeIdx) return;
    activeIdx = i;
    edgeSets.forEach((set, idx) => set.forEach((l) => (l.material = idx === i ? edgeMatActive : edgeMat)));
  }

  const ease = (t: number) => 1 - Math.pow(1 - t, 3);
  const smooth = (a: number, b: number, t: number) => THREE.MathUtils.smoothstep(t, a, b);

  function apply(time: number) {
    const n = layers.length;
    layers.forEach((l, i) => {
      const start = (i / n) * 0.78;
      const local = THREE.MathUtils.clamp((progress - start) / 0.2, 0, 1);
      l.position.y = THREE.MathUtils.lerp(exploded[i], assembled[i], ease(local));
    });
    setActive(Math.min(n - 1, Math.floor(progress * n * 0.999)));

    /* Roof hangs from the crane with a gentle pendulum sway until it lands */
    const roof = layers[4];
    const landed = smooth(0.78, 0.84, progress);
    const sway = (1 - landed) * 0.03;
    roof.rotation.z = Math.sin(time * 0.9) * sway;
    roof.rotation.x = Math.cos(time * 0.7) * sway * 0.6;
    roof.position.x = Math.sin(time * 0.9) * sway * 5;

    /* After landing: hook rises, trolley retracts, crane slews away */
    const release = smooth(0.86, 1, progress);
    slew.rotation.y = toCenter + release * 0.9 + Math.sin(time * 0.2) * 0.006;
    const reach = Math.hypot(CRANE_POS.x, CRANE_POS.z);
    trolley.position.set(0, -0.15, THREE.MathUtils.lerp(reach, 5, release));
    model.updateMatrixWorld();
    model.worldToLocal(trolley.getWorldPosition(trolleyModel));
    const roofTop = roof.position.y + ROOF.top;
    hook.position.set(trolleyModel.x, THREE.MathUtils.lerp(roofTop + 2.6, MAST_H - 2, release), trolleyModel.z);
    hook.rotation.y = slew.rotation.y;

    /* Cables */
    let k = 0;
    const put = (v: THREE.Vector3) => {
      cablePos[k++] = v.x;
      cablePos[k++] = v.y;
      cablePos[k++] = v.z;
    };
    for (const off of [-0.15, 0.15]) {
      put(tmp2.set(trolleyModel.x + off, trolleyModel.y - 0.1, trolleyModel.z));
      put(tmp2.set(hook.position.x + off, hook.position.y + 0.3, hook.position.z));
    }
    roof.updateMatrix();
    roofCorners.forEach((c) => {
      put(tmp2.set(hook.position.x, hook.position.y - 0.3, hook.position.z));
      if (release > 0.02) put(tmp2.set(hook.position.x, hook.position.y - 0.3 - 0.6 * (1 - release), hook.position.z));
      else put(tmp2.copy(c).applyMatrix4(roof.matrix));
    });
    cableGeo.attributes.position.needsUpdate = true;

    /* Dust */
    const pos = dustGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < DUST; i++) {
      let y = pos.getY(i) + 0.004 + Math.sin(time * 0.5 + seeds[i]) * 0.002;
      if (y > 16) y = -2;
      pos.setY(i, y);
      pos.setX(i, pos.getX(i) + Math.sin(time * 0.3 + seeds[i]) * 0.003);
    }
    pos.needsUpdate = true;

    /* Light: morning → midday → dusk. The building is completed in the evening light,
       and its windows begin to glow — the finale of the sequence. */
    const dusk = smooth(0.84, 1, progress);
    const arc = progress * Math.PI;
    sun.position.set(Math.cos(arc) * -26 + 4, 10 + Math.sin(arc) * 20 - dusk * 6, 14);
    sunCol.copy(morning).lerp(noon, Math.sin(Math.min(1, progress * 1.25) * Math.PI)).lerp(evening, dusk);
    sun.color.copy(sunCol);
    sun.intensity = 3.1 - dusk * 1.5;
    hemi.intensity = 0.9 - dusk * 0.45;
    renderer.toneMappingExposure = 1 - dusk * 0.12;
    mGlass.emissiveIntensity = dusk * 2.4;
    mGlass.opacity = 0.42 + dusk * 0.3;
    interior.forEach((pl) => (pl.intensity = dusk * 26));
    if (duskCb) duskCb(dusk);

    /* Camera */
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    camPath.getPoint(p, tmp).multiplyScalar(zoom);
    tmp.x += px * 3;
    tmp.y += -py * 2;
    camera.position.copy(tmp);
    lookPath.getPoint(p, tmp2);
    camera.lookAt(tmp2);

    /* Anchor for the HTML callout */
    if (anchorCb && activeIdx >= 0) {
      const l = layers[activeIdx];
      l.updateMatrixWorld();
      tmp2.copy(anchorsLocal[activeIdx]).applyMatrix4(l.matrixWorld).project(camera);
      anchorCb(
        { x: (tmp2.x * 0.5 + 0.5) * canvas.clientWidth, y: (-tmp2.y * 0.5 + 0.5) * canvas.clientHeight, visible: tmp2.z < 1 && Math.abs(tmp2.x) < 1 && Math.abs(tmp2.y) < 1 },
        activeIdx
      );
    }
  }

  function frame() {
    raf = 0;
    if (!visible) return;
    if (opts.still) {
      // reduced motion: a single, calm still frame
      progress = target;
      apply(0);
      renderer.render(scene, camera);
      return;
    }
    progress += (target - progress) * 0.09;
    px += (tpx - px) * 0.05;
    py += (tpy - py) * 0.05;
    apply(clock.getElapsedTime());
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 0.75 ? 42 : w / h < 1.2 ? 35 : 30;
    zoom = w / h < 0.75 ? 1.08 : w / h < 1.2 ? 0.95 : 1;
    camera.updateProjectionMatrix();
    apply(clock.getElapsedTime());
    renderer.render(scene, camera);
  }

  resize();

  return {
    setProgress(p) {
      target = THREE.MathUtils.clamp(p, 0, 1);
      if (!visible) progress = target;
      else if (opts.still && !raf) raf = requestAnimationFrame(frame);
    },
    setPointer(x, y) {
      tpx = x;
      tpy = y;
    },
    setVisible(v) {
      if (v === visible) return;
      visible = v;
      if (v && !raf) raf = requestAnimationFrame(frame);
      else if (!v && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    },
    onAnchor(cb) {
      anchorCb = cb;
    },
    onDusk(cb) {
      duskCb = cb;
    },
    resize,
    dispose() {
      if (raf) cancelAnimationFrame(raf);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    },
  };
}
