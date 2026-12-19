// Греція на столі: амфора з краном і камінь. Усе написано в світлі й мазку картини Черча, тому тут лише пласкі шари.
import * as THREE from '../vendor/three.js';

const load = (n) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = new URL(`../img/${n}?v=6`, import.meta.url).href; });
const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
export const picture = (n) => load(n).then(tex);
const flat = (map) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });

// Шари рендерились на полотні 2400 px; box — де шар лежить на ньому, нуль координат на носику крана
const BOX = { d: [502, 62, 1000, 1716], m: [574, 346, 840, 1426], tap: [1010, 678, 360, 290], tap2: [962, 690, 408, 256], lever: [1246, 308, 116, 448] };
const K = 10.107 / 2400 / 1.27, SX = 1304.5, SY = 931;
const layer = (map, [x, y, w, h], px = SX, py = SY) => new THREE.Mesh(new THREE.PlaneGeometry(w * K, h * K).translate((x + w / 2 - px) * K, (py - y - h / 2) * K, 0), flat(map));
export async function amphora() {
  const [d, m, t, t2, l] = await Promise.all(['vase-d.webp', 'vase-m.webp', 'tap-d.webp', 'tap-m.webp', 'lever.webp'].map(picture)), o = new THREE.Group(), lever = layer(l, BOX.lever, SX, 739);
  const wide = layer(d, BOX.d), tall = layer(m, BOX.m), tap = layer(t, BOX.tap), tap2 = layer(t2, BOX.tap2); lever.position.set(0, (SY - 739) * K, 0);
  wide.renderOrder = tall.renderOrder = 3; lever.renderOrder = 4; tap.renderOrder = tap2.renderOrder = 5; o.add(wide, tall, lever, tap, tap2); o.userData = { lever, wide: [wide, tap], tall: [tall, tap2] }; return o;
}

// Кам’яна плита з меандром по краю
export async function ledge() {
  const [a, b, c] = await Promise.all(['st-top.webp', 'st-lip.webp', 'st-wall.webp'].map(picture)); for (const t of [a, b]) { t.wrapS = 1002; /* дзеркальний повтор */ t.wrapT = 1001; /* без повтору */ t.repeat.set(34 / 13, 1); t.offset.set(.18, 0); } c.repeat.set(34 / 6.5, 60 / 6.5);
  const o = new THREE.Group(), add = (g, m, x, y, z, r) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.renderOrder = r; o.add(q); return q; };
  add(new THREE.PlaneGeometry(34, 8).rotateX(-Math.PI / 2), flat(a), 0, 0, -2.1, 0); add(new THREE.PlaneGeometry(34, 60), flat(c), 0, -30.7, 1.8, 0); add(new THREE.PlaneGeometry(34, .80), flat(b), 0, -.395, 1.9, 1);
  const g = document.createElement('canvas'); g.width = 4; g.height = 64; const q = g.getContext('2d'), k = q.createLinearGradient(0, 0, 0, 64); k.addColorStop(0, 'rgba(18,11,5,.80)'); k.addColorStop(1, 'rgba(18,11,5,0)'); q.fillStyle = k; q.fillRect(0, 0, 4, 64); const sh = tex(g); sh.wrapT = 1001; add(new THREE.PlaneGeometry(34, 1.1), flat(sh), 0, -1.32, 1.85, 1);
  o.userData.mats = o.children.map((m) => m.material); return o;
}
