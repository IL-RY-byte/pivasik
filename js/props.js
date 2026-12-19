// Греція на столі: чорнофігурний глек і мармурова плита.
import * as THREE from '../vendor/three.js';

const M = THREE.MeshStandardMaterial;
const load = (n) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = new URL(`../img/${n}?v=4`, import.meta.url).href; });
const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
export const picture = (n) => load(n).then(tex);

// Ойнохоя: точка повороту на носику, щоб струмінь завжди починався в одному місці
export async function jug() {
  const tondo = await load('tondo.webp').catch(() => null), GL = '#17100d', CL = '#d2703a';
  const c = document.createElement('canvas'), W = c.width = 2048, H = c.height = 1024, g = c.getContext('2d'); g.fillStyle = GL; g.fillRect(0, 0, W, H);
  const prof = [[0, 0], [.44, 0], [.47, .05], [.42, .12], [.50, .22], [.72, .48], [.88, .82], [.93, 1.12], [.86, 1.42], [.64, 1.68], [.42, 1.86], [.34, 2.02], [.35, 2.20], [.46, 2.38], [.50, 2.44]], top = 2.44, Y = (y) => H - y / top * H;
  const line = (y, h) => { g.fillStyle = CL; g.fillRect(0, Y(y) - h / 2, W, h); };
  const meander = (y, s) => { const u = s / 12, n = Math.round(W / (s * 1)), w = W / n; g.strokeStyle = CL; g.lineWidth = u * 1.25; g.lineCap = 'square'; for (let i = 0; i < n; i++) { g.save(); g.translate(i * w, Y(y) - s / 2); g.scale(w / 12, s / 12); g.lineWidth = 1.15; g.beginPath(); g.moveTo(0, 10.5); g.lineTo(2, 10.5); g.lineTo(2, 2); g.lineTo(10, 2); g.lineTo(10, 8); g.lineTo(4.6, 8); g.lineTo(4.6, 5); g.lineTo(7.4, 5); g.moveTo(10, 10.5); g.lineTo(12, 10.5); g.stroke(); g.restore(); } line(y + (s * .78) / H * top, 5); line(y - (s * .78) / H * top, 5); };
  for (let i = 0; i < 26; i++) { const x = (i + .5) * W / 26; g.fillStyle = CL; g.beginPath(); g.moveTo(x - 30, Y(.20)); g.lineTo(x, Y(.52)); g.lineTo(x + 30, Y(.20)); g.fill(); } line(.17, 8); line(.56, 5);
  meander(.68, 46); meander(1.56, 46);
  for (let i = 0; i < 40; i++) { const x = (i + .5) * W / 40; g.fillStyle = CL; g.beginPath(); g.ellipse(x, Y(1.80), 17, 34, 0, 0, 7); g.fill(); g.fillStyle = GL; g.beginPath(); g.ellipse(x, Y(1.80), 8, 25, 0, 0, 7); g.fill(); } line(1.90, 6); line(1.70, 6); line(2.40, 12);
  if (tondo) { const R = 148; g.save(); g.beginPath(); g.ellipse(W / 2, Y(1.12), R * .98, R, 0, 0, 7); g.clip(); g.drawImage(tondo, W / 2 - R * .98 * 1.03, Y(1.12) - R * 1.03, R * 1.96 * 1.03, R * 2 * 1.03); g.restore(); }
  const curve = new THREE.CatmullRomCurve3(prof.map((v) => new THREE.Vector3(v[0], v[1], 0)), false, 'catmullrom', .4), pts = curve.getPoints(110).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y));
  const geo = new THREE.LatheGeometry(pts, 96, Math.PI, Math.PI * 2), p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z); uv.setY(i, y / top); const k = Math.max(0, (y - 2.02) / .42), a = -x / (r || 1), f = 1 + k * k * (.62 * Math.pow(Math.max(0, a), 4) - .16 * Math.pow(Math.abs(z) / (r || 1), 3)); p.setXYZ(i, x * f, y + k * k * .10 * Math.max(0, a), z * f); }
  geo.computeVertexNormals();
  const map = tex(c), body = new THREE.Mesh(geo, new M({ map, roughness: .34, side: THREE.DoubleSide })), glaze = new M({ color: GL, roughness: .34 });
  const handle = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[.42, 2.36], [.72, 2.62], [1.06, 2.40], [1.12, 1.95], [.98, 1.55], [.80, 1.46]].map((v) => new THREE.Vector3(v[0], v[1], 0))), 48, .075, 12), glaze);
  const inner = new THREE.Group(); inner.add(body, handle); inner.position.set(.80, -2.54, 0); const o = new THREE.Group(); o.add(inner); return o;
}

// Мармурова плита з меандром по краю
export async function ledge() {
  const i = await load('marble.webp').catch(() => null), face = (w, h, band) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#d8d3c9'; g.fillRect(0, 0, w, h); if (i) { g.globalAlpha = .62; g.drawImage(i, 0, 0, w, w); g.globalAlpha = 1; }
    if (band) { const s = 64; for (const [dx, dy, col] of [[1.6, 1.8, 'rgba(255,255,250,.85)'], [0, 0, 'rgba(84,76,66,.82)']]) { g.strokeStyle = col; g.lineWidth = 6; g.lineCap = 'square'; for (let x = 0; x < w; x += s) { g.save(); g.translate(x + dx, 26 + dy); g.beginPath(); for (const [k, q] of [[0, 48], [10, 48], [10, 10], [54, 10], [54, 38], [26, 38], [26, 24], [40, 24]].entries()) k ? g.lineTo(...q) : g.moveTo(...q); g.moveTo(54, 48); g.lineTo(64, 48); g.stroke(); g.restore(); } g.fillStyle = col; g.fillRect(0, 10 + dy, w, 4); g.fillRect(0, 88 + dy, w, 4); } }
    return tex(c); };
  const o = new THREE.Group(), topT = face(1024, 1024), bandT = face(1024, 104, true), wall = face(1024, 1024); topT.repeat.set(5, .8); bandT.repeat.set(7, 1); wall.repeat.set(5, 9);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(34, 5).rotateX(-Math.PI / 2), new M({ map: topT, roughness: .5 })); top.position.set(0, 0, -.6);
  const lip = new THREE.Mesh(new THREE.PlaneGeometry(34, .72), new M({ map: bandT, roughness: .7 })); lip.position.set(0, -.36, 1.9);
  const under = new THREE.Mesh(new THREE.PlaneGeometry(34, .2), new THREE.MeshBasicMaterial({ color: '#4a4238' })); under.position.set(0, -.80, 1.85);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(34, 60), new M({ map: wall, roughness: .8 })); front.position.set(0, -30.8, 1.75); o.add(top, front, under, lip); return o;
}
