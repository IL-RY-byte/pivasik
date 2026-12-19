// Пензель: готова сцена перекладається мазками й лягає на стару стіну: тріщини, потерті місця, плями.
// Плюс вирізані з фресок руки Мікеланджело та філософи Рафаеля.
import * as THREE from '../vendor/three.js';
import { rng } from './util.js';

const T = 640; // розмір плитки мазків у пікселях сторінки

// Карта мазків: RG — куди дивитися по колір (центр мазка), B — рельєф щетини, A — тон мазка
function bakeStrokes(N, n, len, wid, seed) {
  const R = rng(seed), d = new Uint8Array(N * N * 4).fill(128), k = N / T, hair = new Float32Array(256).map(() => R());
  for (let i = 0; i < n; i++) {
    const cx = R() * N, cy = R() * N, L = (len[0] + R() * (len[1] - len[0])) * k / 2, W = (wid[0] + R() * (wid[1] - wid[0])) * k / 2, tone = R() * 255 | 0, h0 = R() * 256 | 0;
    const a = -.16 + .34 * Math.sin(cx / N * 6.2832 + 1) + .26 * Math.cos(cy / N * 12.566 + cx / N * 6.2832) + (R() - .5) * (.45 + .9 * R() * R()), c = Math.cos(a), s = Math.sin(a), bend = (R() - .5) * .5 / L;
    const bx = Math.ceil(Math.abs(c) * L + Math.abs(s) * W + 3), by = Math.ceil(Math.abs(s) * L + Math.abs(c) * W + 3);
    for (let y = -by; y <= by; y++) for (let x = -bx; x <= bx; x++) {
      const u = x * c + y * s, v = -x * s + y * c + bend * u * u, q = v / W; if (q < -1 || q > 1) continue;
      const b = hair[(h0 + ((q + 1) * 5.5 | 0)) & 255], end = L * (1 - .30 * b - .25 * q * q); if (u < -end || u > end) continue;
      const p = (((cy + y | 0) + N) % N * N + ((cx + x | 0) + N) % N) * 4, edge = Math.min(1, (1 - Math.abs(q)) * 3) * Math.min(1, (end - Math.abs(u)) / 2.5);
      d[p] = 128 - x / k * 3.4; d[p + 1] = 128 - y / k * 3.4; d[p + 2] = 255 * (.28 + .72 * edge) * (.62 + .38 * b); d[p + 3] = tone;
    }
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}

export class Painter {
  constructor(shared, small, samples) {
    const N = small ? 576 : 1024;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { samples }); this.rt.texture.colorSpace = THREE.SRGBColorSpace; this.rt.texture.internalFormat = 'RGBA8'; this.rt.isXRRenderTarget = true; // щоб кольори в буфері були такі самі, як на екрані
    this.u = { res: shared.res, dpr: shared.dpr, sy: shared.sy, off: shared.off, yFoam: shared.yFoam, cracks: shared.cracks, froth: { value: 0 }, img: { value: this.rt.texture }, big: { value: bakeStrokes(N, small ? 3000 : 4600, [30, 66], [8, 17], 4) }, fine: { value: bakeStrokes(N, small ? 13000 : 26000, [9, 19], [3, 5.4], 9) } };
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: this.u, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `uniform vec2 res;uniform float dpr,sy,off,yFoam,froth;uniform sampler2D img,big,fine,cracks;
      vec3 at(vec2 g,vec2 o){return texture2D(img,(g+vec2(o.x,-o.y)*dpr)/res).rgb;}
      void main(){
        vec2 g=gl_FragCoord.xy,w=vec2(g.x,res.y-g.y)/dpr+vec2(0.,sy-off);
        vec4 a=texture2D(big,w/${T}.),b=texture2D(fine,w/${T}.);float lit=texture2D(big,(w+vec2(-1.1,-1.3))/${T}.).b,lif=texture2D(fine,(w+vec2(-.9,-1.))/${T}.).b;
        vec2 oa=(a.rg*255.-128.)/3.4,ob=(b.rg*255.-128.)/3.4;
        vec3 raw=at(g,vec2(0.)),ca=at(g,oa),cb=at(g,ob);
        float da=length(ca-raw),db=length(cb-raw),k=smoothstep(.045,.16,da); // біля країв беремо тонкий пензель
        vec3 c=mix(ca,mix(cb,raw,.25+.45*smoothstep(.12,.4,db)),k);
        float tone=mix(a.a,b.a,k)-.5,h=mix(a.b-lit,(b.b-lif)*.7,k);
        float l=dot(c,vec3(.3,.6,.1));
        float f=max(froth,smoothstep(20.,-20.,w.y-sy-yFoam));c=mix(c,raw,f*.42); // піну лишаємо трохи пухкішою
        c*=1.+tone*.10*(1.-f*.5);c+=(h*.075)*(.22+l);
        vec4 k1=texture2D(cracks,w/1400.);float q=k1.b; // стіна: фарба місцями витерлась, місцями потріскалась
        c=mix(vec3(l),c,.90);c*=.90+.22*smoothstep(.32,.66,q);
        float wear=smoothstep(.57,.68,q)*(.5+.5*b.b);c=mix(c,c*.72+vec3(.80,.74,.62)*(.10+.22*l),wear*.42);
        c+=(1.-k1.r)*k1.g*.16*(.35+l);c*=1.-k1.r*.58;
        gl_FragColor=vec4(c,1.);}`,
    }));
    m.frustumCulled = false; this.scene.add(m);
  }
  setSize(w, h) { this.rt.setSize(w, h); }
  render(r, scene, cam) { r.setRenderTarget(this.rt); r.render(scene, cam); r.setRenderTarget(null); r.render(this.scene, this.cam); }
}

// Стара стіна: безшовне полотно, R — темна щілина, G — світлий край, B — де фарба витерлась
export function bakeCracks(N) {
  const R = rng(31), mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.lineCap = 'round'; g.globalCompositeOperation = 'lighter'; return g; }, g = mk(), k = N / 1024;
  const line = (x0, y0, x1, y1, w, a) => { for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { if (Math.max(x0, x1) + ox < -9 || Math.min(x0, x1) + ox > N + 9 || Math.max(y0, y1) + oy < -9 || Math.min(y0, y1) + oy > N + 9) continue;
    g.strokeStyle = `rgba(0,255,0,${a * .55})`; g.lineWidth = w * 1.6; g.beginPath(); g.moveTo(x0 + ox + 1.5 * k, y0 + oy + 1.2 * k); g.lineTo(x1 + ox + 1.5 * k, y1 + oy + 1.2 * k); g.stroke(); g.strokeStyle = `rgba(255,0,0,${a})`; g.lineWidth = w; g.beginPath(); g.moveTo(x0 + ox, y0 + oy); g.lineTo(x1 + ox, y1 + oy); g.stroke(); } };
  const walk = (x, y, a, w, n, dep) => { let drift = a; for (let i = 0; i < n && w > .35; i++) { drift += (R() - .5) * .16; a = drift + (R() - .5) * 1.5; const s = (5 + R() * 15) * k, nx = x + Math.cos(a) * s, ny = y + Math.sin(a) * s; line(x % N, y % N, x % N + nx - x, y % N + ny - y, w * (.7 + R() * .6) * k, .55 + R() * .4); x = (nx + N) % N; y = (ny + N) % N; if (dep < 3 && R() < .05) walk(x, y, drift + (R() < .5 ? -1 : 1) * (.5 + R() * .7), w * .62, n * .45, dep + 1); if (R() < .03) w *= .85; } };
  walk(N * .22, 0, 1.75, 3.1, 110, 0); walk(N * .70, N * .1, 1.3, 2.5, 95, 0); walk(N * .48, N * .55, 2.0, 1.7, 55, 1); for (let i = 0; i < 5; i++) walk(R() * N, R() * N, R() * 6.28, 1, 14, 2);
  const n = 256, w = document.createElement('canvas'), x = (w.width = w.height = n, w.getContext('2d')), o = x.createImageData(n, n), lat = (k) => { const a = new Float32Array(k * k).map(() => R()); return (u, v) => { u *= k / n; v *= k / n; const i = u | 0, j = v | 0, f = u - i, h = v - j, s = f * f * (3 - 2 * f), e = h * h * (3 - 2 * h), i1 = (i + 1) % k, j1 = (j + 1) % k; return (a[j * k + i] * (1 - s) + a[j * k + i1] * s) * (1 - e) + (a[j1 * k + i] * (1 - s) + a[j1 * k + i1] * s) * e; }; }, L = [lat(5), lat(11), lat(26), lat(64)];
  for (let j = 0, p = 0; j < n; j++) for (let i = 0; i < n; i++, p += 4) { o.data[p + 2] = 255 * (L[0](i, j) * .40 + L[1](i, j) * .28 + L[2](i, j) * .20 + L[3](i, j) * .12); o.data[p + 3] = 255; }
  x.putImageData(o, 0, 0); g.drawImage(w, 0, 0, N, N);
  const t = new THREE.CanvasTexture(g.canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

export const PLASTER = /* glsl */`
vec3 plaster(vec2 w,vec2 px,vec2 R,vec2 lamp){
  float n=texture2D(cells,w/1500.).b,m=texture2D(cells,w/640.+.4).b,st=texture2D(cells,vec2(w.x/1500.,w.y/190.)).b,fs=texture2D(cells,vec2(w.x/420.,w.y/42.)).b;
  vec3 c=mix(vec3(.56,.555,.53),vec3(.76,.71,.60),smoothstep(.36,.64,n*.6+st*.4));
  c=mix(c,vec3(.46,.50,.53),.34*smoothstep(.54,.70,st*.6+m*.4));c=mix(c,vec3(.80,.75,.64),.55*smoothstep(.56,.74,m));
  c*=.86+.28*fs;c=mix(c,vec3(.50,.36,.21),.22*smoothstep(.60,.78,texture2D(cells,w/900.+.17).b));
  vec2 q=(px-lamp*R)/max(R.x*.8,R.y*.8);return c*(.62+.42*exp(-dot(q,q)*1.6));
}`;

// Вирізки з фресок. dot — яка точка картинки стає нулем (кінчик пальця), k — ширина відносно руки Адама
const CUTS = { adam: [[.9927, .4203], 1], god: [[.0072, .6599], 1390 / 1499], athens: [[.5, 1], 1], heraclitus: [[.5, 1], 1], epicurus: [[.5, 1], 1] }, PICTURE = ['athens', 'heraclitus', 'epicurus'];
export async function makeCuts() {
  const load = (n) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = new URL(`../img/${n}.webp?v=3`, import.meta.url).href; }), out = {};
  await Promise.all(Object.entries(CUTS).map(async ([n, [dot, w]]) => {
    const i = await load(n).catch(() => null); if (!i) return; const c = document.createElement('canvas'), W = c.width = i.naturalWidth, H = c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0);
    const t = new THREE.CanvasTexture(c); t.premultiplyAlpha = true; t.anisotropy = 4; const r = H / W * w, geo = new THREE.PlaneGeometry(w, r); geo.translate(w / 2 - dot[0] * w, dot[1] * r - r / 2, 0);
    const mat = new THREE.ShaderMaterial({ transparent: !PICTURE.includes(n), depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { map: { value: t } },
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform sampler2D map;void main(){gl_FragColor=texture2D(map,v);}' });
    out[n] = () => { const m = new THREE.Mesh(geo, mat); m.renderOrder = 7; m.visible = false; m.userData.r = r; return m; };
  }));
  return out;
}
