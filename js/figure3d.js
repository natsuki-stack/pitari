// 3Dの着用イメージ（設計書 10-2）
// 体型を反映した人形に、実寸から作ったシンプルな形の服を着せる。単位は cm。
import { bodyModel, garmentGeometry } from './figure2d.js';
import { groupOf } from './parts.js';
import { EMBEDDED } from './nav.js';

// Three.js は 3D を開いたときだけ読み込む（同梱のファイル）。
// claude.ai のお試し表示だけは同梱のファイルがないため、公開されている配布元（jsDelivr）から同じ版を読む
let THREE = null;
export async function loadThree() {
  if (THREE) return THREE;
  try {
    THREE = await import('../vendor/three.module.min.js');
  } catch (err) {
    if (!EMBEDDED) throw err;
    THREE = await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js');
  }
  return THREE;
}

const V2 = (x, y) => new THREE.Vector2(Math.max(0.05, x), y);

function lathe(points, material, sx = 1, sz = 0.74, seg = 56) {
  const pts = points.slice().sort((a, b) => a[1] - b[1]).map(([r, y]) => V2(r, y));
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(pts, seg), material);
  mesh.scale.set(sx, 1, sz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function limb(a, b, r1, r2, material, caps = [true, true], sz = 1) {
  const g = new THREE.Group();
  const A = new THREE.Vector3(...a);
  const Bv = new THREE.Vector3(...b);
  const len = A.distanceTo(Bv);
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, len, 28, 1, true), material);
  cyl.position.copy(A).add(Bv).multiplyScalar(0.5);
  cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), Bv.clone().sub(A).normalize());
  cyl.castShadow = true;
  g.add(cyl);
  [[A, r1, caps[0]], [Bv, r2, caps[1]]].forEach(([p, r, on]) => {
    if (!on) return;
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 14), material);
    s.position.copy(p);
    s.castShadow = true;
    g.add(s);
  });
  g.scale.z = sz;
  return g;
}

function makeBody(B, mat) {
  const g = new THREE.Group();
  const { H, y, half, arm, legC } = B;
  g.add(lathe([
    [0.1, y.crotch - 1.5], [half.hip * 0.9, y.crotch], [half.hip, y.hip], [half.waist, y.waist], [half.bust, y.bust],
    [half.bust * 0.96, H * 0.765], [half.shoulder * 0.55, H * 0.818], [half.neck * 1.2, H * 0.848], [half.neck, H * 0.858],
    [half.neck * 0.95, y.chin], [0.1, y.chin + 0.6],
  ], mat, 1, 0.72));
  const head = new THREE.Mesh(new THREE.SphereGeometry(H * 0.056, 40, 28), mat);
  head.scale.set(0.84, 1.13, 0.95);
  head.position.set(0, H * 0.935, 0.6);
  head.castShadow = true;
  g.add(head);
  g.add(limb([-(half.shoulder - 3), H * 0.808, 0], [half.shoulder - 3, H * 0.808, 0], H * 0.034, H * 0.034, mat));
  for (const s of [-1, 1]) {
    g.add(limb([s * arm.top[0], arm.top[1], 0], [s * arm.elbow[0], arm.elbow[1], 0.5], arm.upper, arm.fore, mat));
    g.add(limb([s * arm.elbow[0], arm.elbow[1], 0.5], [s * arm.wrist[0], arm.wrist[1], 1.5], arm.fore, arm.wristW, mat));
    g.add(limb([s * arm.wrist[0], arm.wrist[1], 1.5], [s * (arm.wrist[0] + 0.3), H * 0.41, 2], arm.wristW * 1.15, arm.wristW * 0.9, mat));
    g.add(limb([s * legC, y.crotch + 2, 0], [s * legC, y.knee, 0.5], half.hip * 0.48, H * 0.031, mat, [true, true], 0.92));
    g.add(limb([s * legC, y.knee, 0.5], [s * legC * 0.96, y.ankle, 0], H * 0.031, H * 0.017, mat, [true, true], 0.92));
    const foot = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14), mat);
    foot.scale.set(H * 0.024, H * 0.013, H * 0.068);
    foot.position.set(s * legC * 0.96, H * 0.011, H * 0.03);
    foot.castShadow = true;
    g.add(foot);
  }
  return g;
}

// 服：2Dと同じ寸法の計算（figure2d の garmentGeometry）から立体を作る
function makeGarment(kind, m, B, mat, line) {
  const g = new THREE.Group();
  const geo = garmentGeometry(kind, m, B, line);
  const grp = groupOf(kind);
  const { H } = B;
  const minR = (yy, r) => Math.max(r, bodyRadiusAt(B, yy) + 0.6);

  if (grp === 'tops' || grp === 'onepiece') {
    const hem = grp === 'onepiece' ? geo.hemY : geo.hemY;
    const pts = [];
    if (grp === 'onepiece') {
      const hemHalf = Math.max(B.half.hip + 3, geo.chestHalf) * 1.25;
      pts.push([hemHalf, hem], [Math.max(B.half.hip + 1.5, geo.waistHalf), B.y.hip], [minR(B.y.waist, geo.waistHalf), B.y.waist]);
    } else {
      pts.push([minR(hem, geo.chestHalf * (kind === 'coat' ? 1.06 : 1)), hem], [minR(hem + 5, geo.chestHalf), hem + 5]);
    }
    pts.push([minR(geo.pitY, geo.chestHalf), Math.min(geo.pitY, B.y.bust + 2)]);
    pts.push([Math.max(geo.shHalf * 0.6, B.half.shoulder * 0.62), geo.shY + 1]);
    pts.push([geo.neckHalf, geo.hps], [geo.neckHalf * 0.96, geo.hps + 1.5]);
    g.add(lathe(pts, mat, 1, 0.8));
    // 肩：体の肩（makeBody の横棒）を必ず包む
    const shY = Math.max(geo.shY - 1.2, H * 0.808 + 0.4);
    const shX = Math.max(geo.shHalf - 2.5, B.half.shoulder - 2.6);
    g.add(limb([-shX, shY, 0], [shX, shY, 0], H * 0.034 + 1.1, H * 0.034 + 1.1, mat, [true, true], 1));
    // 袖
    for (const s of [-1, 1]) {
      const v = sleeveOf(geo, B, s);
      g.add(limb(v.start.toArray(), v.end.toArray(), v.rTop, v.rEnd, mat, [true, false], 0.9));
    }
    // 細部
    const dark = new THREE.MeshStandardMaterial({ color: 0x1a1918, roughness: 0.6 });
    if (kind === 'shirt' || kind === 'jacket' || kind === 'coat') {
      const zf = geo.chestHalf * 0.8 + 0.25;
      const top = geo.hps - geo.depth;
      const n = kind === 'shirt' ? 6 : 3;
      for (let i = 0; i < n; i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(kind === 'shirt' ? 0.55 : 1.1, 12, 8), dark);
        b.position.set(0, top - 4 - i * ((top - geo.hemY - 10) / Math.max(1, n - 1)), zf);
        g.add(b);
      }
    }
    if (kind === 'shirt' || kind === 'tshirt' || kind === 'knit') {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(geo.neckHalf * 1.02, kind === 'shirt' ? 1.4 : 0.9, 12, 40, Math.PI * 2), mat);
      collar.rotation.x = Math.PI / 2;
      collar.scale.set(1, 0.82, 1);
      collar.position.set(0, geo.hps - 0.4, 0);
      g.add(collar);
    }
    if (kind === 'hoodie') {
      const hood = new THREE.Mesh(new THREE.SphereGeometry(H * 0.075, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat);
      hood.scale.set(1, 0.9, 0.9);
      hood.rotation.x = -Math.PI / 2.4;
      hood.position.set(0, geo.hps + 1, -H * 0.045);
      hood.castShadow = true;
      g.add(hood);
    }
  } else if (grp === 'pants') {
    g.add(lathe([
      [minR(geo.waistY, geo.wHalf), geo.waistY], [minR(B.y.hip, geo.hipHalf), B.y.hip], [geo.hipHalf * 0.98, B.y.crotch], [0.2, B.y.crotch - 2],
    ], mat, 1, 0.78));
    for (const s of [-1, 1]) {
      const legR0 = Math.max(geo.thighW, B.half.hip * 0.48 + 0.8);
      const legR1 = Math.max(geo.hemW, H * 0.017 + 1.2);
      g.add(limb([s * geo.c0, B.y.crotch + 1, 0], [s * geo.c1, geo.hemY, 0.3], legR0, legR1, mat, [true, false], 0.92));
    }
  } else if (grp === 'skirt') {
    const pts = [[minR(geo.waistY, geo.wHalf), geo.waistY]];
    if (geo.hemY < B.y.hip) pts.push([minR(B.y.hip, Math.max(geo.wHalf, B.half.hip + 1)), B.y.hip]);
    pts.push([geo.hemHalf, geo.hemY]);
    const sk = lathe(pts, mat, 1, 0.82);
    g.add(sk);
  }
  return g;
}

function sleeveOf(geo, B, s) {
  // 袖の中心線は、肩の縫い目より少し内側から始まり、腕の線の上で終わる（腕がはみ出さない）
  const { arm } = B;
  const A = new THREE.Vector3(s * arm.top[0], arm.top[1], 0);
  const E = new THREE.Vector3(s * arm.elbow[0], arm.elbow[1], 0.5);
  const W = new THREE.Vector3(s * arm.wrist[0], arm.wrist[1], 1.5);
  const l1 = A.distanceTo(E);
  const l2 = E.distanceTo(W);
  const pointAt = (d) => {
    if (d <= l1) return A.clone().lerp(E, d / l1);
    if (d <= l1 + l2) return E.clone().lerp(W, (d - l1) / l2);
    return W.clone().add(W.clone().sub(E).normalize().multiplyScalar(d - l1 - l2));
  };
  const armR = (d) => (d <= l1 ? arm.upper + (arm.fore - arm.upper) * (d / l1) : d <= l1 + l2 ? arm.fore + (arm.wristW - arm.fore) * ((d - l1) / l2) : arm.wristW);
  const rTop0 = Math.max(arm.upper + 1.8, (geo.shY - geo.pitY) * 0.42);
  const start = new THREE.Vector3(s * Math.max(arm.top[0], geo.shHalf - rTop0 * 0.55), geo.shY - 1.5, 0);
  const len = Math.max(4, Math.hypot(geo.cuff[0] - -geo.shHalf, geo.cuff[1] - geo.shY));
  let lo = 0;
  let hi = 220;
  for (let i = 0; i < 32; i++) {
    const mid = (lo + hi) / 2;
    if (pointAt(mid).distanceTo(start) < len) lo = mid; else hi = mid;
  }
  const end = pointAt(lo);
  const u = end.clone().sub(start).normalize();
  const off = Math.abs(start.x - A.x);
  const rTop = Math.max(rTop0, off + arm.upper + 0.6);
  const rEnd = geo.sleeveShort
    ? Math.max(armR(lo) + 1.4, rTop * 0.82)
    : Math.max(armR(lo) + 0.9, B.H * 0.02 + (geo.chestHalf - B.half.bust) * 0.1);
  return { u, start, end, rTop, rEnd };
}

// 目標のサイズ：黄色いメジャーの輪で見せる（手前は濃く、体の向こう側は薄く）
function ring(r, y, sz, x = 0) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.34, 6, 80));
  m.rotation.x = Math.PI / 2;
  m.scale.set(1, sz, 1);
  m.position.set(x, y, 0);
  return m;
}

function makeTarget(kind, m, B, line) {
  const g = new THREE.Group();
  const geo = garmentGeometry(kind, m, B, line);
  const grp = groupOf(kind);
  const minR = (yy, r) => Math.max(r, bodyRadiusAt(B, yy) + 0.6) + 0.5;
  if (grp === 'tops' || grp === 'onepiece') {
    const chestY = Math.min(geo.pitY, B.y.bust + 2) - 3;
    g.add(ring(minR(chestY, geo.chestHalf), chestY, 0.8));
    if (grp === 'onepiece') {
      g.add(ring(minR(B.y.waist, geo.waistHalf), B.y.waist, 0.8));
      g.add(ring(Math.max(B.half.hip + 3, geo.chestHalf) * 1.25 + 0.5, geo.hemY + 0.4, 0.8));
    } else {
      g.add(ring(minR(geo.hemY, geo.chestHalf * (kind === 'coat' ? 1.06 : 1)), geo.hemY + 0.4, 0.8));
    }
    for (const s of [-1, 1]) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(1.15, 16, 10));
      dot.position.set(s * geo.shHalf, geo.shY + 0.6, 0);
      g.add(dot);
      const v = sleeveOf(geo, B, s);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(v.rEnd + 0.5, 0.34, 6, 48));
      cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), v.u);
      cuff.position.copy(v.end);
      cuff.scale.set(1, 1, 1);
      g.add(cuff);
    }
  } else if (grp === 'pants') {
    g.add(ring(minR(geo.waistY, geo.wHalf), geo.waistY, 0.78));
    g.add(ring(minR(B.y.hip, geo.hipHalf), B.y.hip, 0.78));
    const y0 = B.y.crotch + 1;
    const legR0 = Math.max(geo.thighW, B.half.hip * 0.48 + 0.8);
    const legR1 = Math.max(geo.hemW, B.H * 0.017 + 1.2);
    for (const s of [-1, 1]) {
      const at = (yy) => {
        const t = (y0 - yy) / (y0 - geo.hemY);
        return { x: s * (geo.c0 + (geo.c1 - geo.c0) * t), r: legR0 + (legR1 - legR0) * t };
      };
      const th = at(B.y.crotch - 2.5);
      g.add(ring(th.r + 0.5, B.y.crotch - 2.5, 0.92, th.x));
      const hm = at(geo.hemY + 0.6);
      g.add(ring(hm.r + 0.5, geo.hemY + 0.6, 0.92, hm.x));
    }
  } else if (grp === 'skirt') {
    g.add(ring(minR(geo.waistY, geo.wHalf), geo.waistY, 0.82));
    if (geo.hemY < B.y.hip) g.add(ring(minR(B.y.hip, Math.max(geo.wHalf, B.half.hip + 1)), B.y.hip, 0.82));
    g.add(ring(geo.hemHalf + 0.5, geo.hemY + 0.4, 0.82));
  }
  return g;
}

function bodyRadiusAt(B, yy) {
  const pts = [[B.H * 0.818, B.half.shoulder * 0.62], [B.y.bust, B.half.bust], [B.y.waist, B.half.waist], [B.y.hip, B.half.hip], [B.y.crotch, B.half.hip * 0.9]];
  if (yy >= pts[0][0]) return pts[0][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [y0, r0] = pts[i];
    const [y1, r1] = pts[i + 1];
    if (yy <= y0 && yy >= y1) return r0 + ((y0 - yy) / (y0 - y1)) * (r1 - r0);
  }
  return 0;
}

function disposeGroup(obj) {
  obj?.traverse?.((o) => {
    o.geometry?.dispose?.();
  });
  obj?.parent?.remove(obj);
}

export function mountFit3D(container, opts) {
  if (!THREE) return null;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.setAttribute('aria-label', '3Dの着用イメージ。ドラッグで回転できます');
  renderer.domElement.setAttribute('role', 'img');
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x121110);
  const camera = new THREE.PerspectiveCamera(24, 1, 1, 5000);
  const hemi = new THREE.HemisphereLight(0x8a8478, 0x0b0b0a, 0.22);
  const key = new THREE.SpotLight(0xfff3e0, 1, 0, 0.3, 0.75, 2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0006;
  const rim = new THREE.DirectionalLight(0xdfe6ff, 2.1);
  scene.add(hemi, key, key.target, rim);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.ShadowMaterial({ opacity: 0.55 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.renderOrder = 2;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const cx = cv.getContext('2d');
  const gr = cx.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(236,231,223,0.20)');
  gr.addColorStop(0.45, 'rgba(236,231,223,0.08)');
  gr.addColorStop(1, 'rgba(236,231,223,0)');
  cx.fillStyle = gr;
  cx.fillRect(0, 0, 256, 256);
  const poolTex = new THREE.CanvasTexture(cv);
  poolTex.colorSpace = THREE.SRGBColorSpace;
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, toneMapped: false }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.05;
  pool.renderOrder = 1;
  scene.add(pool, floor);

  const figure = new THREE.Group();
  scene.add(figure);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x46433f, roughness: 0.5, metalness: 0.05 });
  const clothMat = new THREE.MeshStandardMaterial({ color: 0xeeece7, roughness: 0.9, side: THREE.DoubleSide });
  const tapeMat = new THREE.MeshBasicMaterial({ color: 0xf2c230, toneMapped: false });
  const tapeBack = new THREE.MeshBasicMaterial({ color: 0xf2c230, transparent: true, opacity: 0.3, depthTest: false, depthWrite: false, toneMapped: false });

  let parts = { body: null, cloth: null, ghost: null };
  let H = 170;
  let yaw = -0.42;
  let pitch = 0;
  let zoom = 1;
  let needs = true;
  let raf = 0;

  function place() {
    const dist = H * 3.3 * zoom;
    const ty = H * 0.52;
    camera.position.set(Math.sin(yaw) * dist, ty + H * (0.08 + pitch), Math.cos(yaw) * dist);
    camera.lookAt(0, ty, 0);
    const s = H / 172;
    key.intensity = 760000 * s * s;
    key.position.set(-H * 0.55, H * 2.7, H * 1.05);
    key.target.position.set(0, H * 0.5, 0);
    pool.scale.setScalar(H * 0.95);
    rim.position.set(H, H * 1.2, -H * 1.3);
    needs = true;
  }

  function build(o) {
    disposeGroup(parts.body);
    disposeGroup(parts.cloth);
    disposeGroup(parts.ghost);
    const B = bodyModel(o.profile);
    H = B.H;
    clothMat.color.set(o.color || '#EEECE7');
    parts.body = makeBody(B, bodyMat);
    parts.cloth = makeGarment(o.kind, o.measures, B, clothMat, o.line);
    figure.add(parts.body, parts.cloth);
    if (o.showTarget && o.target) {
      const front = makeTarget(o.kind, { ...o.measures, ...o.target }, B, o.line);
      const back = front.clone();
      front.traverse((m) => { if (m.isMesh) m.material = tapeMat; });
      back.traverse((m) => { if (m.isMesh) { m.material = tapeBack; m.renderOrder = 5; } });
      parts.ghost = new THREE.Group();
      parts.ghost.add(front, back);
      figure.add(parts.ghost);
    }
    place();
  }

  function size() {
    const w = container.clientWidth || 360;
    const h = container.clientHeight || 520;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    needs = true;
  }

  function loop() {
    raf = requestAnimationFrame(loop);
    if (!needs) return;
    needs = false;
    renderer.render(scene, camera);
  }

  // 操作：ドラッグで回転、上下で目線、2本指で拡大、ダブルタップで元に戻す
  const pts = new Map();
  let pinch0 = null;
  const el = renderer.domElement;
  el.style.touchAction = 'none';
  el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); });
  el.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    const [px, py] = pts.get(e.pointerId);
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch0) zoom = Math.max(0.55, Math.min(1.5, zoom * (pinch0 / d)));
      pinch0 = d;
    } else {
      yaw -= (e.clientX - px) * 0.008;
      pitch = Math.max(-0.12, Math.min(0.35, pitch + (e.clientY - py) * 0.0015));
    }
    place();
  });
  const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch0 = null; };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', (e) => { e.preventDefault(); zoom = Math.max(0.55, Math.min(1.5, zoom * (1 + e.deltaY * 0.001))); place(); }, { passive: false });
  el.addEventListener('dblclick', () => { yaw = -0.42; pitch = 0; zoom = 1; place(); });

  const ro = new ResizeObserver(size);
  ro.observe(container);
  size();
  build(opts);

  // 最初に少しだけ回って、回せることを伝える
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const t0 = performance.now();
    const from = -1.1;
    const spin = (t) => {
      const k = Math.min(1, (t - t0) / 1100);
      if (pts.size) return;
      yaw = from + (-0.42 - from) * (1 - (1 - k) ** 3);
      place();
      if (k < 1) requestAnimationFrame(spin);
    };
    requestAnimationFrame(spin);
  }
  loop();

  return {
    update(o) { build(o); },
    reset() { yaw = -0.42; pitch = 0; zoom = 1; place(); },
    snapshot() { renderer.render(scene, camera); return renderer.domElement.toDataURL('image/png'); },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      disposeGroup(parts.body);
      disposeGroup(parts.cloth);
      disposeGroup(parts.ghost);
      floor.geometry.dispose();
      pool.geometry.dispose();
      poolTex.dispose();
      [bodyMat, clothMat, tapeMat, tapeBack, floor.material, pool.material].forEach((m) => m.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
