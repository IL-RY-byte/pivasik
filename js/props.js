// Речі, що тонуть у пиві: бочка, хміль, стела, табличка, ступка, кілік, кран.
import * as THREE from '../vendor/three.js';
import { rng, noise3 } from './util.js';

const M = THREE.MeshStandardMaterial;
const lathe = (p, s = 64) => new THREE.LatheGeometry(p.map((v) => new THREE.Vector2(v[0], v[1])), s);
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
const tex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };

// Світлові мережива під водою — додаються до будь-якого матеріалу
export const caustic = { t: { value: 0 }, cells: { value: null }, amt: { value: 1 } };
function wet(m, k = 1) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { cT: caustic.t, cTex: caustic.cells, cK: { value: k } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 cP,cN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nmat4 cM=modelMatrix;\n#ifdef USE_INSTANCING\ncM=modelMatrix*instanceMatrix;\n#endif\ncP=(cM*vec4(position,1.)).xyz;cN=normalize(mat3(cM)*normal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 cP,cN;uniform float cT,cK;uniform sampler2D cTex;').replace('#include <opaque_fragment>', `vec2 cu=cP.xz*.13+cP.xy*.07;float ca=texture2D(cTex,cu+vec2(cT*.012,cT*.008)).g+texture2D(cTex,cu*1.3-vec2(cT*.010,-cT*.011)).g;
      outgoingLight+=diffuseColor.rgb*vec3(1.,.74,.36)*smoothstep(.34,.02,ca)*smoothstep(-.2,.8,cN.y+.35)*1.05*cK;\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'wet'; return m;
}

// Клинопис: ряди клинців (орнамент, не текст)
function cuneiform(c, w, h, rows, R, pad = .07) {
  const lh = h * (1 - pad * 2) / rows;
  for (let r = 0; r < rows; r++) {
    let x = w * pad; const y = h * pad + lh * (r + .5);
    c.lineWidth = 2; c.strokeStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.moveTo(w * pad, y + lh * .5); c.lineTo(w * (1 - pad), y + lh * .5); c.stroke();
    while (x < w * (1 - pad) - lh * .6) {
      const n = 2 + (R() * 4 | 0), sw = lh * (.5 + R() * .5);
      for (let k = 0; k < n; k++) {
        const t = R() < .5 ? 0 : R() < .6 ? Math.PI / 2 : .75, L = lh * (.35 + R() * .3); c.save(); c.translate(x + R() * sw * .7, y + (R() - .5) * lh * .45); c.rotate(t);
        c.fillStyle = '#000'; const q = lh * .13; c.beginPath(); c.moveTo(-q, -q); c.lineTo(-q, q); c.lineTo(q * .9, 0); c.fill(); c.lineWidth = q * .55; c.strokeStyle = '#000'; c.beginPath(); c.moveTo(0, 0); c.lineTo(L, 0); c.stroke(); c.restore();
      }
      x += sw + lh * .22;
    }
  }
}
const planar = (g, w, h) => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5); return g; };

export function barrel() {
  const g = new THREE.Group(), R = rng(5);
  const wood = tex(canvas(1024, 512, (c, w, h) => {
    const n = 22; for (let i = 0; i < n; i++) { const x = i * w / n, l = 30 + R() * 11; c.fillStyle = `hsl(${24 + R() * 7} ${52 + R() * 12}% ${l}%)`; c.fillRect(x, 0, w / n + 1, h); for (let k = 0; k < 26; k++) { c.fillStyle = `rgba(40,16,4,${R() * .22})`; c.fillRect(x + R() * w / n, 0, 1 + R() * 2, h); } c.fillStyle = 'rgba(15,5,0,.8)'; c.fillRect(x, 0, 3, h); c.fillStyle = 'rgba(255,200,130,.16)'; c.fillRect(x + 3, 0, 2, h); }
  }));
  const prof = []; for (let i = 0; i <= 24; i++) { const y = i / 24 * 2 - 1; prof.push([.80 + .24 * Math.cos(y * Math.PI / 2) ** .9 - .0, y * 1.3]); }
  g.add(new THREE.Mesh(lathe(prof, 72), wet(new M({ map: wood, roughness: .55, side: THREE.DoubleSide }))));
  const top = tex(canvas(512, 512, (c) => { for (let i = 0; i < 9; i++) { c.fillStyle = `hsl(27 55% ${36 + R() * 10}%)`; c.fillRect(i * 57, 0, 57, 512); c.fillStyle = 'rgba(20,7,0,.75)'; c.fillRect(i * 57, 0, 3, 512); } c.fillStyle = 'rgba(38,12,0,.86)'; c.font = '150px Oi'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('1516', 256, 262, 400); }));
  for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.CircleGeometry(.80, 48), wet(new M({ map: top, roughness: .6 }))); m.rotation.x = s * -Math.PI / 2; m.position.y = s * 1.19; g.add(m); }
  const iron = wet(new M({ color: '#55504a', metalness: .9, roughness: .42 }), .5);
  for (const y of [-1.2, -.82, -.42, .42, .82, 1.2]) { const r = .80 + .24 * Math.cos(y / 1.3 * Math.PI / 2) ** .9; const m = new THREE.Mesh(lathe([[r - .02, -.075], [r + .022, -.075], [r + .03, 0], [r + .022, .075], [r - .02, .075]], 72), iron); m.position.y = y; g.add(m); }
  const h = new THREE.Group(); g.rotation.set(1.12, 0, .0); h.add(g); h.userData = { tilt: [.12, -.5], size: 2.75, knock: 'wood' }; return h;
}

export function hop() {
  const g = new THREE.Group(), petal = new THREE.PlaneGeometry(1, 1, 10, 14), p = petal.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, v = p.getY(i) + .5; const w = .52 * Math.pow(Math.sin(Math.PI * Math.min(1, .12 + v * .88)), .62) * (1 - v * .22); p.setXYZ(i, u * w, -v * 1.05, .42 * Math.sin(v * 2.1) - .24 * u * u * (1 - v * .3) + .03 * Math.cos(u * 9) * v); }
  petal.computeVertexNormals();
  const rows = 13, list = [], O = new THREE.Object3D(); O.rotation.order = 'YXZ'; const c = new THREE.Color();
  for (let r = 0; r < rows; r++) { const v = r / (rows - 1), n = Math.round(4 + 4.2 * Math.sin(Math.PI * Math.min(.94, .16 + v * .78))); for (let i = 0; i < n; i++) list.push([v, i / n * Math.PI * 2 + r * .62]); }
  const m = new THREE.InstancedMesh(petal, wet(new M({ roughness: .62, side: THREE.DoubleSide })), list.length);
  list.forEach(([v, a], i) => { const rad = .52 * Math.pow(Math.sin(Math.PI * (.14 + v * .82)), .8) * (1.06 - .22 * v); O.position.set(Math.sin(a) * rad, .98 - v * 1.85, Math.cos(a) * rad); O.rotation.set(-.34 + v * .30, a, 0); const s = .66 * (.66 + .5 * Math.sin(Math.PI * (.18 + v * .7))); O.scale.set(s, s, s); O.updateMatrix(); m.setMatrixAt(i, O.matrix); m.setColorAt(i, c.setHSL(.205 + Math.random() * .03, .55, .34 + .13 * (1 - v) + Math.random() * .05)); });
  g.add(m);
  const core = new THREE.Mesh(new THREE.SphereGeometry(.5, 20, 16).scale(.86, 1.75, .86), new M({ color: '#4c6414', roughness: .9 })); core.position.y = .1; g.add(core);
  const stem = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, .9, 0), new THREE.Vector3(.05, 1.3, .02), new THREE.Vector3(-.12, 1.62, .05), new THREE.Vector3(.16, 1.86, 0)]), 16, .045, 8), wet(new M({ color: '#6d8a26', roughness: .7 }))); g.add(stem);
  const leafS = new THREE.Shape(); leafS.moveTo(0, 0); for (const [x, y, qx, qy] of [[.5, .25, .2, -.1], [.36, .42, .42, .30], [.72, .72, .6, .42], [.42, .74, .55, .76], [0, 1.35, .28, 1.1], [-.42, .74, -.28, 1.1], [-.72, .72, -.55, .76], [-.36, .42, -.6, .42], [-.5, .25, -.42, .30], [0, 0, -.2, -.1]]) leafS.quadraticCurveTo(qx, qy, x, y);
  const lg = new THREE.ShapeGeometry(leafS, 8), lp = lg.attributes.position; for (let i = 0; i < lp.count; i++) lp.setZ(i, -.22 * Math.abs(lp.getX(i)) + .10 * Math.sin(lp.getY(i) * 3)); lg.computeVertexNormals();
  for (const [a, s] of [[-2.05, .74], [1.85, .6]]) { const l = new THREE.Mesh(lg, wet(new M({ color: '#55781f', roughness: .6, side: THREE.DoubleSide }))); l.position.set(.05, 1.22, .12); l.rotation.set(.30, 0, a); l.scale.setScalar(s); g.add(l); }
  const h = new THREE.Group(); g.position.y = -.2; h.add(g); h.userData = { tilt: [.15, 0], size: 2.9, knock: 'soft' }; return h;
}

export function stele() {
  const w = 1.5, hh = 2.9, g = new THREE.BoxGeometry(w, hh, .62, 34, 70, 18), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { let x = p.getX(i) / (w / 2), y = p.getY(i) / (hh / 2), z = p.getZ(i) / .31; const k = Math.pow(Math.pow(Math.abs(x), 5) + Math.pow(Math.abs(z), 5), -1 / 5) * Math.max(Math.abs(x), Math.abs(z)) || 1; const top = y > .72 ? Math.sqrt(Math.max(0, 1 - ((y - .72) / .28) ** 2)) : 1; const tp = (1 - .10 * (y * .5 + .5)) * (.35 + .65 * top); x *= k * tp; z *= k * (.5 + .5 * top); const n = noise3(x * 1.5, y * 2, z * 2) * .035; p.setXYZ(i, x * w / 2 * (1 + n), y * hh / 2, z * .31 * (1 + n)); }
  g.computeVertexNormals(); planar(g, w, hh);
  const R = rng(9), b = tex(canvas(512, 1280, (c, W, H) => {
    c.fillStyle = '#999'; c.fillRect(0, 0, W, H); c.save(); c.translate(0, H * .33); cuneiform(c, W, H * .66, 19, R, .05); c.restore();
    c.strokeStyle = '#000'; c.lineWidth = 7; c.strokeRect(W * .12, H * .32, W * .76, 1); // рельєф: той, хто стоїть, і той, хто сидить
    c.fillStyle = '#fff'; const fig = (x, sit) => { c.beginPath(); c.ellipse(x, H * .135, 24, 30, 0, 0, 7); c.fill(); c.beginPath(); c.roundRect(x - 30, H * .135 + 26, 60, sit ? 110 : 205, 22); c.fill(); if (sit) { c.beginPath(); c.roundRect(x - 84, H * .135 + 112, 112, 46, 14); c.fill(); c.beginPath(); c.roundRect(x - 84, H * .135 + 112, 38, 116, 12); c.fill(); c.fillRect(x - 10, H * .135 + 150, 64, 80); } c.lineWidth = 17; c.strokeStyle = '#fff'; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, H * .135 + 62); c.lineTo(x + (sit ? -74 : 62), H * .135 + 40); c.stroke(); }; fig(W * .31, false); fig(W * .68, true);
  }), false);
  const h = new THREE.Group(); h.add(new THREE.Mesh(g, wet(new M({ color: '#5d5a60', roughness: .42, metalness: .1, bumpMap: b, bumpScale: 9 }), .9))); h.userData = { tilt: [.05, -.42], size: 3.0, knock: 'stone' }; return h;
}

export function tablet() {
  const w = 1.75, hh = 2.15, g = new THREE.SphereGeometry(1, 80, 60), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e); const n = noise3(x * 2.2, y * 2.2, z * 2.2) * .03; p.setXYZ(i, f(x, .42) * w / 2 * (1 + n), f(y, .42) * hh / 2 * (1 + n), f(z, .62) * .27 * (1 + n)); }
  // відколотий кут
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), d = x * .72 + y * .70 - .98 - noise3(x * 5, y * 5, p.getZ(i) * 5) * .05; if (d > 0) { p.setX(i, x - d * .72); p.setY(i, y - d * .70); } }
  g.computeVertexNormals(); planar(g, w, hh);
  const R = rng(21), b = tex(canvas(1024, 1280, (c, W, H) => { c.fillStyle = '#bbb'; c.fillRect(0, 0, W, H); cuneiform(c, W, H, 12, R, .08); }), false);
  const h = new THREE.Group(); h.add(new THREE.Mesh(g, wet(new M({ color: '#b87443', roughness: .82, bumpMap: b, bumpScale: 7 })))); h.userData = { tilt: [-.12, .42], size: 2.5, knock: 'clay' }; return h;
}

export function mortar() {
  const pts = [[0, -.85], [.55, -.86], [.92, -.70], [1.14, -.30], [1.18, .12], [1.06, .48], [.90, .60], [.72, .56], [.62, .30], [.50, -.05], [.30, -.28], [0, -.34]], prof = new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(v[0], v[1], 0))).getPoints(60).map((v) => [Math.max(0, v.x), v.y]);
  const g = lathe(prof, 90), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = noise3(x * 1.3 + 4, y * 1.3, z * 1.3) * .16 + noise3(x * 5, y * 5, z * 5) * .035; p.setXYZ(i, x * (1 + n), y * (1 + n * .5), z * (1 + n)); }
  g.computeVertexNormals();
  const R = rng(3), sp = tex(canvas(512, 512, (c) => { c.fillStyle = '#bba98a'; c.fillRect(0, 0, 512, 512); for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${R() < .5 ? '70,52,34' : '240,228,204'},${R() * .25})`; c.beginPath(); c.arc(R() * 512, R() * 512, R() * 5, 0, 7); c.fill(); } }));
  const h = new THREE.Group(); h.add(new THREE.Mesh(g, wet(new M({ map: sp, roughness: .95, side: THREE.DoubleSide }))));
  const grain = new THREE.InstancedMesh(new THREE.SphereGeometry(.05, 8, 6).scale(.8, .8, 1.9), wet(new M({ color: '#e3b457', roughness: .6 })), 70), O = new THREE.Object3D();
  for (let i = 0; i < 70; i++) { const a = R() * 6.28, r = Math.sqrt(R()) * .52; O.position.set(Math.cos(a) * r, -.12 + R() * .16 + r * .18, Math.sin(a) * r); O.rotation.set(R() * 3, R() * 6, R() * 3); O.updateMatrix(); grain.setMatrixAt(i, O.matrix); } h.add(grain);
  h.userData = { tilt: [.62, 0], size: 2.5, knock: 'stone' }; return h;
}

export function kylix() {
  const pts = [[0, .16], [.5, .20], [1.0, .42], [1.28, .74], [1.32, .80], [1.28, .80], [1.02, .37], [.55, .10], [.16, .0], [.11, -.2], [.13, -.52], [.35, -.66], [.62, -.72], [.64, -.80], [0, -.80]].reverse();
  const g = lathe(new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(v[0], v[1], 0)), false, 'catmullrom', .3).getPoints(90).map((v) => [Math.max(0, v.x), v.y]), 96);
  const map = tex(canvas(2048, 512, (c, W, H) => { // чорний лак і меандр
    c.fillStyle = '#17100d'; c.fillRect(0, 0, W, H); const y0 = H * .515, hh = H * .105; c.fillStyle = '#d4642a'; c.fillRect(0, H - y0 - hh, W, hh); c.strokeStyle = '#17100d'; c.lineWidth = 6; const s = 32; for (let x = 0; x < W; x += s * 2) { const y = H - y0 - hh + 8, k = hh - 16; c.beginPath(); c.moveTo(x, y + k); c.lineTo(x, y); c.lineTo(x + s * 1.5, y); c.lineTo(x + s * 1.5, y + k * .68); c.lineTo(x + s * .6, y + k * .68); c.lineTo(x + s * .6, y + k * .36); c.moveTo(x, y + k); c.lineTo(x + s * 2, y + k); c.stroke(); }
    c.fillStyle = '#d4642a'; c.fillRect(0, H * .12, W, 10); c.fillRect(0, H * .86, W, 9); }));
  const mat = wet(new M({ map, roughness: .28, side: THREE.DoubleSide })), h = new THREE.Group(); h.add(new THREE.Mesh(g, mat));
  for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([[1.12, .50, .26], [1.45, .62, .25], [1.78, .80, .16], [1.86, .86, 0], [1.78, .80, -.16], [1.45, .62, -.25], [1.12, .50, -.26]].map((v) => new THREE.Vector3(v[0] * s, v[1], v[2]))); h.add(new THREE.Mesh(new THREE.TubeGeometry(c, 40, .058, 10), wet(new M({ color: '#1a120e', roughness: .28 })))); }
  h.userData = { tilt: [.20, .3], size: 3.5, knock: 'clay' }; return h;
}

// Кран і стійка бару
export function tap() {
  const g = new THREE.Group(), chrome = new M({ color: '#f2e2c0', metalness: 1, roughness: .16 });
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  add(lathe([[0, 0], [.085, 0], [.10, .03], [.10, .34], [.13, .38], [.13, .46], [.10, .50], [.10, .62], [0, .62]], 32), chrome); // носик
  add(new THREE.CylinderGeometry(.15, .15, .5, 32).rotateX(Math.PI / 2), chrome, 0, .62, -.1); add(new THREE.CylinderGeometry(.075, .1, 1.6, 24).rotateX(Math.PI / 2), chrome, 0, .62, -1.1); add(new THREE.SphereGeometry(.15, 24, 16), chrome, 0, .62, .15);
  const lever = new THREE.Group(); lever.position.set(0, .74, 0);
  const l1 = new THREE.Mesh(new THREE.CylinderGeometry(.035, .045, .3, 12).translate(0, .15, 0), chrome);
  const l2 = new THREE.Mesh(lathe([[0, 0], [.07, 0], [.10, .05], [.085, .16], [.13, .62], [.16, .98], [.14, 1.12], [.07, 1.19], [0, 1.2]], 32), new M({ color: '#b3201a', roughness: .2 })); l2.position.y = .26;
  const ring = new THREE.Mesh(lathe([[.088, 0], [.115, .01], [.115, .05], [.09, .06]], 32), chrome); ring.position.y = .28; lever.add(l1, l2, ring); g.add(lever); g.userData.lever = lever; return g;
}
export function counter() {
  const R = rng(8), t = tex(canvas(1024, 256, (c, w, h) => { c.fillStyle = '#5b2c10'; c.fillRect(0, 0, w, h); for (let i = 0; i < 420; i++) { c.strokeStyle = `rgba(${R() < .6 ? '28,10,2' : '160,88,38'},${R() * .28})`; c.lineWidth = .6 + R() * 2.4; const y = R() * h, a = R() * 7; c.beginPath(); for (let x = 0; x <= w; x += 64) c.lineTo(x, y + Math.sin(x / 150 + a) * 4); c.stroke(); } }));
  t.repeat.set(2, 1); const t2 = t.clone(); t2.repeat.set(2, 8); const g = new THREE.Group(), m = new M({ map: t, roughness: .24 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(34, .34, 5), m); top.position.set(0, -.17, -.6); const front = new THREE.Mesh(new THREE.BoxGeometry(34, 60, 1), new M({ map: t2, color: '#8d6a55', roughness: .6 })); front.position.set(0, -30.3, 1.1); g.add(top, front); return g;
}
