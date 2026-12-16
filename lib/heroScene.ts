import * as THREE from "three";

/**
 * Hero «Tragwerk» — a structural skeleton (columns, beams, slab edges) drawn in true
 * 3D perspective over the hero photograph, like an engineer's line drawing projected
 * onto the site. It builds itself floor by floor, drifts with the pointer and the camera
 * rises through it as the visitor scrolls away. Lines only → extremely light to render.
 */

export type HeroScene = {
  setReveal: (t: number) => void; // 0..1 draw-in
  setScroll: (t: number) => void; // 0..1 hero exit
  setPointer: (x: number, y: number) => void;
  setVisible: (v: boolean) => void;
  resize: () => void;
  dispose: () => void;
};

export function createHeroScene(canvas: HTMLCanvasElement, opts: { still: boolean; compact: boolean }): HeroScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !opts.compact, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, opts.compact ? 1.5 : 1.75));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0d0e0c, 44, 84);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);

  /* ── Build the frame, ordered bottom-up so drawRange reveals it like construction ── */
  const BX = 5, BZ = 3, FLOORS = 8, SX = 3.2, SZ = 3.4, FH = 2.7;
  const ox = (BX * SX) / 2, oz = (BZ * SZ) / 2;
  const lines: number[] = [];
  const accents: number[] = [];
  const nodes: number[] = [];
  const floorEnds: number[] = []; // vertex count at the end of each floor
  const seg = (a: number[], b: number[], arr = lines) => arr.push(...a, ...b);
  const P = (i: number, f: number, k: number) => [i * SX - ox, f * FH, k * SZ - oz];

  // irregular top: the frame steps back on upper floors (more architectural than a box)
  const extent = (f: number) => (f >= 6 ? 3 : f >= 4 ? 4 : BX);

  for (let f = 0; f < FLOORS; f++) {
    const ex = extent(f);
    for (let i = 0; i <= ex; i++)
      for (let k = 0; k <= BZ; k++) {
        seg(P(i, f, k), P(i, f + 1, k));
        if (f === 0) nodes.push(...P(i, 0, k));
        nodes.push(...P(i, f + 1, k));
      }
    for (let k = 0; k <= BZ; k++) seg(P(0, f + 1, k), P(ex, f + 1, k));
    for (let i = 0; i <= ex; i++) seg(P(i, f + 1, 0), P(i, f + 1, BZ));
    // diagonal bracing in two bays (gives the "engineered" read)
    if (f % 2 === 0) {
      seg(P(0, f, 0), P(1, f + 1, 0));
      seg(P(ex, f, BZ), P(ex - 1, f + 1, BZ));
    }
    floorEnds.push(lines.length / 3);
  }
  // green accents: core outline + ground grid
  for (let f = 0; f < FLOORS; f++) {
    seg(P(2, f, 1), P(2, f + 1, 1), accents);
    seg(P(3, f, 1), P(3, f + 1, 1), accents);
  }
  for (let i = -2; i <= BX + 2; i++) seg([i * SX - ox, 0, -oz - 6], [i * SX - ox, 0, oz + 6], accents);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
  const total = lines.length / 3;
  const mat = new THREE.LineBasicMaterial({ color: 0xf3f0ea, transparent: true, opacity: 0.5, fog: true });
  const frame = new THREE.LineSegments(geo, mat);

  const ageo = new THREE.BufferGeometry();
  ageo.setAttribute("position", new THREE.Float32BufferAttribute(accents, 3));
  const amat = new THREE.LineBasicMaterial({ color: 0x1fbf6d, transparent: true, opacity: 0.55, fog: true });
  const accent = new THREE.LineSegments(ageo, amat);

  const ngeo = new THREE.BufferGeometry();
  ngeo.setAttribute("position", new THREE.Float32BufferAttribute(nodes, 3));
  const nmat = new THREE.PointsMaterial({ color: 0x1fbf6d, size: 0.2, transparent: true, opacity: 0.9, fog: true });
  const nodePts = new THREE.Points(ngeo, nmat);
  const nodeTotal = nodes.length / 3;

  // faint floor plates give the skeleton volume and depth
  const slabMat = new THREE.MeshBasicMaterial({ color: 0xf3f0ea, transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false, fog: true });
  const slabs: THREE.Mesh[] = [];
  const slabGeos: THREE.BufferGeometry[] = [];
  for (let f = 1; f <= FLOORS; f++) {
    const ex = extent(f - 1);
    const g = new THREE.PlaneGeometry(ex * SX, BZ * SZ);
    slabGeos.push(g);
    const m = new THREE.Mesh(g, slabMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set((ex * SX) / 2 - ox, f * FH, 0);
    m.visible = false;
    slabs.push(m);
  }

  // survey scan: a green level line that sweeps up the structure, like a laser level
  const scanGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-ox - 0.6, 0, -oz - 0.6), new THREE.Vector3(ox + 0.6, 0, -oz - 0.6),
    new THREE.Vector3(ox + 0.6, 0, oz + 0.6), new THREE.Vector3(-ox - 0.6, 0, oz + 0.6),
  ]);
  const scanMat = new THREE.LineBasicMaterial({ color: 0x1fbf6d, transparent: true, opacity: 0, fog: true });
  const scan = new THREE.LineLoop(scanGeo, scanMat);
  const scanPlaneGeo = new THREE.PlaneGeometry(BX * SX + 1.2, BZ * SZ + 1.2);
  const scanPlaneMat = new THREE.MeshBasicMaterial({ color: 0x1fbf6d, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const scanPlane = new THREE.Mesh(scanPlaneGeo, scanPlaneMat);
  scanPlane.rotation.x = -Math.PI / 2;

  const group = new THREE.Group();
  group.add(frame, accent, nodePts, ...slabs, scan, scanPlane);
  scene.add(group);

  /* ── State ── */
  let reveal = opts.still ? 1 : 0;
  let scroll = 0, sTarget = 0;
  let px = 0, py = 0, tpx = 0, tpy = 0;
  let visible = false;
  let raf = 0;
  const clock = new THREE.Clock();

  function apply(t: number) {
    // draw-in, floor by floor
    const r = THREE.MathUtils.clamp(reveal, 0, 1);
    const fl = r * FLOORS;
    const fi = Math.floor(fl);
    const prevEnd = fi > 0 ? floorEnds[fi - 1] : 0;
    const thisEnd = fi < FLOORS ? floorEnds[fi] : total;
    const count = fi >= FLOORS ? total : Math.floor(prevEnd + (thisEnd - prevEnd) * (fl - fi));
    geo.setDrawRange(0, count - (count % 2));
    ageo.setDrawRange(0, Math.floor((accents.length / 3) * Math.min(1, r * 1.3)) & ~1);
    ngeo.setDrawRange(0, Math.floor(nodeTotal * r));
    slabs.forEach((m, i) => (m.visible = fl >= i + 1));

    // slow architectural turntable + pointer parallax
    group.rotation.y = -0.55 + Math.sin(t * 0.08) * 0.08 + px * 0.42;
    group.rotation.x = py * 0.08;

    // laser-level sweep (starts once the frame stands)
    const cycle = (t % 7) / 7;
    const live = r >= 1 && !opts.still ? 1 : 0;
    const h = cycle * FLOORS * FH * 1.05;
    scan.position.y = h;
    scanPlane.position.y = h;
    const env = Math.sin(Math.min(1, cycle * 1.1) * Math.PI);
    scanMat.opacity = 0.9 * env * live;
    scanPlaneMat.opacity = 0.06 * env * live;

    // scroll: camera rises up the frame and pushes in, lines fade out
    const s = scroll;
    const base = opts.compact ? { x: 2, y: 9, z: 62 } : { x: -15, y: 6, z: 50 };
    camera.position.set(base.x + px * 5, base.y + s * 16 - py * 3, base.z - s * 22);
    camera.lookAt(opts.compact ? 0 : -13.5, 9.5 + s * 12, 0);
    const fade = 1 - THREE.MathUtils.smoothstep(s, 0.35, 0.95);
    mat.opacity = 0.5 * fade;
    slabMat.opacity = 0.05 * fade;
    amat.opacity = 0.5 * fade;
    nmat.opacity = 0.85 * fade;
    scanMat.opacity *= fade;
    scanPlaneMat.opacity *= fade;
  }

  function loop() {
    raf = 0;
    if (!visible) return;
    scroll += (sTarget - scroll) * 0.12;
    px += (tpx - px) * 0.04;
    py += (tpy - py) * 0.04;
    apply(clock.getElapsedTime());
    renderer.render(scene, camera);
    if (!opts.still) raf = requestAnimationFrame(loop);
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    apply(clock.getElapsedTime());
    renderer.render(scene, camera);
  }
  resize();

  const kick = () => {
    if (visible && !raf) raf = requestAnimationFrame(loop);
  };

  return {
    setReveal(t) {
      reveal = t;
      kick();
    },
    setScroll(t) {
      sTarget = t;
      kick();
    },
    setPointer(x, y) {
      tpx = x;
      tpy = y;
    },
    setVisible(v) {
      visible = v;
      if (v) kick();
      else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    },
    resize,
    dispose() {
      if (raf) cancelAnimationFrame(raf);
      [geo, ageo, ngeo, mat, amat, nmat, slabMat, ...slabGeos, scanGeo, scanMat, scanPlaneGeo, scanPlaneMat].forEach((d) => d.dispose());
      renderer.dispose();
    },
  };
}
