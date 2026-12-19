// Греція на столі: амфора з краном і мармурова плита.
import * as THREE from '../vendor/three.js';

const M = THREE.MeshStandardMaterial;
const load = (n) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = new URL(`../img/${n}?v=5`, import.meta.url).href; });
const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
export const picture = (n) => load(n).then(tex);

// Амфора з краном. Розпис зі справжньої вази Евтиміда; нуль координат на носику крана
const PROF = [[0, 0], [.62, 0], [.67, .05], [.62, .15], [.46, .26], [.50, .38], [.82, .92], [1.10, 1.62], [1.23, 2.35], [1.17, 2.98], [.95, 3.48], [.69, 3.80], [.57, 4.12], [.57, 4.46], [.70, 4.76], [.75, 4.88], [.68, 4.92]], TOP = 4.92;
export async function amphora(small) {
  const pic = await load('hector.webp').catch(() => null), GL = '#17100d', CL = '#d8743c', c = document.createElement('canvas'), W = c.width = 1024, H = c.height = 1024, g = c.getContext('2d'); g.fillStyle = GL; g.fillRect(0, 0, W, H);
  const Y = (y) => H - y / TOP * H, line = (y, h) => { g.fillStyle = CL; g.fillRect(0, Y(y) - h / 2, W, h); };
  for (let i = 0; i < 24; i++) { const x = (i + .5) * W / 24; g.fillStyle = CL; g.beginPath(); g.moveTo(x - 17, Y(.36)); g.lineTo(x, Y(.86)); g.lineTo(x + 17, Y(.36)); g.fill(); } line(.33, 6); line(.93, 4); line(.98, 3); line(4.80, 10); line(.08, 8);
  for (let i = 0; i < 34; i++) { const x = (i + .5) * W / 34; g.fillStyle = CL; g.beginPath(); g.ellipse(x, Y(3.60), 11, 27, 0, 0, 7); g.fill(); g.fillStyle = GL; g.beginPath(); g.ellipse(x, Y(3.60), 5, 20, 0, 0, 7); g.fill(); } line(3.44, 4); line(3.76, 4);
  for (let i = 0; i < 16; i++) { const x = (i + .5) * W / 16; g.strokeStyle = CL; g.lineWidth = 4; g.beginPath(); for (let a = 0; a < 9; a += .3) g.lineTo(x + Math.cos(a) * (22 - a * 2.2), Y(4.28) + Math.sin(a) * (26 - a * 2.6)); g.stroke(); } line(4.02, 4); line(4.55, 4);
  const curve = new THREE.CatmullRomCurve3(PROF.map((v) => new THREE.Vector3(v[0], v[1], 0)), false, 'catmullrom', .4), pts = curve.getPoints(130).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y));
  const wrap = (p, seg, from, len, y0, y1) => { const geo = new THREE.LatheGeometry(p, seg, from, len), q = geo.attributes; for (let i = 0; i < q.position.count; i++) q.uv.setY(i, (q.position.getY(i) - y0) / (y1 - y0)); return geo; };
  const glaze = { roughness: .26, envMapIntensity: 1.25 }, o = new THREE.Group(), vase = new THREE.Group(); vase.add(new THREE.Mesh(wrap(pts, 96, Math.PI, Math.PI * 2, 0, TOP), new M({ map: tex(c), side: THREE.DoubleSide, ...glaze })));
  if (pic) { const y0 = 1.02, y1 = 3.40, f = document.createElement('canvas'), k = small ? .62 : 1; f.width = pic.width * k; f.height = pic.height * k; f.getContext('2d').drawImage(pic, 0, 0, f.width, f.height); const p = []; for (let i = 0; i <= 40; i++) { const y = y0 + (y1 - y0) * i / 40; let n = 1; while (n < pts.length - 1 && pts[n].y < y) n++; const a = pts[n - 1], b = pts[n]; p.push(new THREE.Vector2(a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y || 1) + .006, y)); }
    vase.add(new THREE.Mesh(wrap(p, 80, -1.52, 3.04, y0, y1), new M({ map: tex(f), ...glaze }))); }
  const black = new M({ color: GL, ...glaze }); for (const s of [-1, 1]) vase.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[.56, 4.44], [.86, 4.52], [1.14, 4.28], [1.24, 3.86], [1.16, 3.46], [1.0, 3.18]].map((v) => new THREE.Vector3(v[0] * s, v[1], 0))), 40, .085, 12), black));
  const sc = document.createElement('canvas'); sc.width = sc.height = 128; const sg = sc.getContext('2d'), gr = sg.createRadialGradient(64, 64, 18, 64, 64, 64); gr.addColorStop(0, 'rgba(30,18,10,.75)'); gr.addColorStop(1, 'rgba(30,18,10,0)'); sg.fillStyle = gr; sg.fillRect(0, 0, 128, 128);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(3, 2.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex(sc), transparent: true, depthWrite: false })); shade.position.set(.25, .015, .1); vase.add(shade);
  // кран
  const brass = new M({ color: '#e0a548', metalness: 1, roughness: .24, envMapIntensity: 1.5 }), red = new M({ color: '#b02a18', roughness: .2, envMapIntensity: 1.3 }), t = new THREE.Group(), lathe = (p, s = 40) => new THREE.LatheGeometry(p.map((v) => new THREE.Vector2(v[0], v[1])), s);
  const add = (geo, mat, x = 0, y = 0, z = 0, to = t) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); to.add(m); return m; };
  add(lathe([[0, .02], [.075, 0], [.095, .02], [.10, .05], [.10, .30], [.135, .35], [.135, .42], [.10, .47], [.10, .62], [0, .62]]), brass); add(new THREE.SphereGeometry(.185, 32, 20), brass, 0, .62, 0);
  add(lathe([[0, 0], [.105, 0], [.105, 1.0], [.17, 1.04], [.17, 1.13], [.12, 1.18], [.12, 2.9], [0, 2.9]]).rotateX(-Math.PI / 2), brass, 0, .62, 0); add(lathe([[0, 0], [.10, 0], [.11, .06], [.06, .10], [0, .10]]).rotateX(Math.PI / 2), brass, 0, .62, .15);
  const lever = new THREE.Group(); lever.position.set(0, .74, 0); add(lathe([[0, 0], [.10, 0], [.10, .06], [.05, .10], [.045, .28], [0, .28]]), brass, 0, 0, 0, lever); add(lathe([[.0, .26], [.115, .26], [.125, .30], [.115, .34], [0, .34]]), brass, 0, 0, 0, lever); add(lathe([[0, 0], [.075, 0], [.10, .05], [.085, .16], [.13, .62], [.165, .98], [.15, 1.10], [.08, 1.18], [0, 1.2]]), red, 0, .33, 0, lever); add(new THREE.SphereGeometry(.05, 16, 12), brass, 0, 1.55, 0, lever); t.add(lever);
  t.scale.setScalar(.86); const yaw = .46, far = 2.95; t.rotation.y = yaw; vase.scale.setScalar(1.25); vase.position.set(-Math.sin(yaw) * far, -2.9, -Math.cos(yaw) * far); vase.rotation.y = .12; o.add(vase, t); o.userData = { lever, vase }; return o;
}

// Мармурова плита з меандром по краю
export async function ledge() {
  const i = await load('marble.webp').catch(() => null), face = (w, h, band) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#d8d3c9'; g.fillRect(0, 0, w, h); if (i) { g.globalAlpha = .62; g.drawImage(i, 0, 0, w, w); g.globalAlpha = 1; }
    if (band) { const s = 64; for (const [dx, dy, col] of [[1.6, 1.8, 'rgba(255,255,250,.85)'], [0, 0, 'rgba(84,76,66,.82)']]) { g.strokeStyle = col; g.lineWidth = 6; g.lineCap = 'square'; for (let x = 0; x < w; x += s) { g.save(); g.translate(x + dx, 26 + dy); g.beginPath(); for (const [k, q] of [[0, 48], [10, 48], [10, 10], [54, 10], [54, 38], [26, 38], [26, 24], [40, 24]].entries()) k ? g.lineTo(...q) : g.moveTo(...q); g.moveTo(54, 48); g.lineTo(64, 48); g.stroke(); g.restore(); } g.fillStyle = col; g.fillRect(0, 10 + dy, w, 4); g.fillRect(0, 88 + dy, w, 4); } }
    return tex(c); };
  const o = new THREE.Group(), topT = face(1024, 1024), bandT = face(1024, 104, true), wall = face(1024, 1024); topT.repeat.set(5, 1.2); bandT.repeat.set(7, 1); wall.repeat.set(5, 9);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(34, 8).rotateX(-Math.PI / 2), new M({ map: topT, roughness: .5 })); top.position.set(0, 0, -2.1);
  const lip = new THREE.Mesh(new THREE.PlaneGeometry(34, .72), new M({ map: bandT, roughness: .7 })); lip.position.set(0, -.36, 1.9);
  const under = new THREE.Mesh(new THREE.PlaneGeometry(34, .2), new THREE.MeshBasicMaterial({ color: '#4a4238' })); under.position.set(0, -.80, 1.85);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(34, 60), new M({ map: wall, roughness: .8 })); front.position.set(0, -30.8, 1.75); o.add(top, front, under, lip); return o;
}
