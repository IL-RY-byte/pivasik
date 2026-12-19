// Рідина, піна, скло, бульбашки: усі шейдери в одному місці.
import * as THREE from '../vendor/three.js';
import { rand, rng } from './util.js';
import { PLASTER } from './paint.js';

const OUT = `
#include <tonemapping_fragment>
#include <colorspace_fragment>`;

// Намальоване студійне світло: відблиски рахуються формулою, без текстур
export const STUDIO = /* glsl */`
vec3 studio(vec3 d){
  vec3 c=mix(vec3(.015,.035,.028),vec3(.10,.15,.12),d.y*.5+.5);
  c+=vec3(2.6,2.4,2.0)*smoothstep(.13,.09,abs(d.x+.58))*smoothstep(.85,.6,abs(d.y-.1))*step(0.,d.z);
  c+=vec3(1.5,1.2,.85)*smoothstep(.06,.03,abs(d.x-.72))*smoothstep(.8,.5,abs(d.y))*step(0.,d.z);
  c+=vec3(3.2,2.3,1.3)*smoothstep(.86,.95,d.y);
  c+=vec3(.9,.5,.16)*smoothstep(.35,.9,-d.z)*smoothstep(.8,.0,abs(d.y));
  return c;
}`;

// Безшовна текстура: R великі комірки піни, G стінки між ними, B м’який шум, A дрібні комірки
export function bakeCells(renderer) {
  const rt = new THREE.WebGLRenderTarget(512, 512, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, blending: THREE.NoBlending, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 v;
    vec2 h(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
    vec2 vor(vec2 p,float n){p*=n;vec2 i=floor(p),f=fract(p);float a=9.,b=9.;
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=h(mod(i+g,n)+n*1.7);float s=.75+.5*o.x;float d=length(g+.5+(o-.5)*.8-f)/s;if(d<a){b=a;a=d;}else if(d<b)b=d;}
      return vec2(a,b-a);}
    float vn(vec2 p,float n){p*=n;vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(h(mod(i,n)+n).x,h(mod(i+vec2(1,0),n)+n).x,f.x),mix(h(mod(i+vec2(0,1),n)+n).x,h(mod(i+vec2(1,1),n)+n).x,f.x),f.y);}
    void main(){vec2 a=vor(v,11.),b=vor(v,34.);float n=vn(v,4.)*.5+vn(v,8.)*.27+vn(v,16.)*.15+vn(v,32.)*.08;gl_FragColor=vec4(a.x,a.y,n,b.x);}`,
  }));
  const s = new THREE.Scene(); s.add(m); m.frustumCulled = false;
  renderer.setRenderTarget(rt); renderer.render(s, new THREE.PerspectiveCamera()); renderer.setRenderTarget(null);
  return rt.texture;
}

// Піна: тисячі щільно складених бульбашок, намальованих один раз на безшовному полотні
export function bakeFoam(N) {
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), k = N / 1024, list = [], cell = 64, G = new Map(), R = rng(12);
  g.fillStyle = '#e3bd7c'; g.fillRect(0, 0, N, N);
  const near = (x, y, r) => { const a = x / cell | 0, b = y / cell | 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of G.get(((a + i + 16) % 16) * 16 + (b + j + 16) % 16) || []) { let dx = Math.abs(q[0] - x), dy = Math.abs(q[1] - y); dx = Math.min(dx, 1024 - dx); dy = Math.min(dy, 1024 - dy); if (dx * dx + dy * dy < (q[2] + r) ** 2 * .90) return true; } return false; };
  for (const [r0, r1, n] of [[19, 29, 260], [11, 18, 1500], [6, 10, 5200], [3.2, 5.5, 12000]]) for (let i = 0; i < n; i++) { const x = R() * 1024, y = R() * 1024, r = r0 + R() * (r1 - r0); if (near(x, y, r)) continue; const q = [x, y, r], key = (x / cell | 0) * 16 + (y / cell | 0); G.has(key) ? G.get(key).push(q) : G.set(key, [q]); list.push(q); }
  const S = 64, stamp = document.createElement('canvas'); stamp.width = stamp.height = S; const s = stamp.getContext('2d'); // одна бульбашка-штамп
  let gr = s.createRadialGradient(S * .40, S * .36, 0, S / 2, S / 2, S / 2); gr.addColorStop(0, '#fffaf0'); gr.addColorStop(.55, '#fbecca'); gr.addColorStop(.86, '#f3d9a4'); gr.addColorStop(1, '#d9aa62'); s.fillStyle = gr; s.beginPath(); s.arc(S / 2, S / 2, S / 2 - 1, 0, 7); s.fill();
  s.strokeStyle = 'rgba(255,253,246,.95)'; s.lineWidth = 3.4; s.lineCap = 'round'; s.beginPath(); s.arc(S / 2, S / 2, S * .37, 3.5, 4.75); s.stroke(); s.strokeStyle = 'rgba(255,250,235,.6)'; s.lineWidth = 2; s.beginPath(); s.arc(S / 2, S / 2, S * .40, .5, 1.3); s.stroke();
  for (const [x, y, r] of list) for (const ox of [0, -1024, 1024]) for (const oy of [0, -1024, 1024]) { const a = x + ox, b = y + oy; if (a > -32 && a < 1056 && b > -32 && b < 1056) { g.globalAlpha = r > 10 ? .78 : .92; g.drawImage(stamp, (a - r) * k, (b - r) * k, 2 * r * k, 2 * r * k); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

const FOAM = /* glsl */`
uniform sampler2D froth;
vec3 foam(vec2 p,sampler2D cells){ // p у пікселях
  float n=texture2D(cells,p/1500.).b;vec3 c=texture2D(froth,p/760.).rgb;
  return mix(c,vec3(.97,.84,.60),.30)*(.80+.34*n);
}`;

// Тло всієї сторінки: піна → пиво, що темнішає з глибиною → паб
export function makeBackdrop(cells, froth, cracks) {
  const u = {
    res: { value: new THREE.Vector2(1, 1) }, off: { value: 0 }, dpr: { value: 1 }, t: { value: 0 }, cells: { value: cells }, froth: { value: froth }, cracks: { value: cracks },
    yFoam: { value: -1e5 }, yBot: { value: -1e5 }, kg: { value: .3 }, kw: { value: .07 }, lamp: { value: new THREE.Vector2(.5, .4) }, sy: { value: 0 }, cheer: { value: 0 },
    c0: { value: new THREE.Color('#ffcf45') }, c1: { value: new THREE.Color('#f6a81f') }, c2: { value: new THREE.Color('#8c3c08') }, c3: { value: new THREE.Color('#3b1405') }, c4: { value: new THREE.Color('#1a0802') },
  };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: u,
    vertexShader: 'void main(){gl_Position=vec4(position.xy,1.,1.);}',
    fragmentShader: `uniform vec2 res,lamp;uniform float off,dpr,t,yFoam,yBot,kg,kw,sy,cheer;uniform sampler2D cells;uniform vec3 c0,c1,c2,c3,c4;${FOAM}${PLASTER}
    float h21(vec2 p){p=mod(p,289.);vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    vec3 pub(vec2 px,vec2 R){ // кахляна стіна під лампою
      vec2 s=vec2(112.,54.),p=px+vec2(R.x*-.5,0.);float row=floor(p.y/s.y);p.x+=mod(row,2.)*s.x*.5;
      vec2 id=vec2(floor(p.x/s.x),row),f=fract(p/s);vec2 e=min(f,1.-f)*s;float g=min(e.x,e.y);
      float r=h21(id+7.);vec3 c=mix(vec3(.010,.060,.042),vec3(.022,.115,.080),r);
      float gl=texture2D(cells,(px+r*400.)/900.).b;
      c*=.75+.6*gl;c+=vec3(.10,.13,.10)*smoothstep(7.,2.5,abs(f.y*s.y-5.))*smoothstep(2.,14.,e.x)*(.3+.7*r)*.5;
      c*=mix(.28,1.,smoothstep(.6,2.6,g));
      vec2 q=(px-lamp*R)/max(R.x*.75,R.y*.8);float l=exp(-dot(q,q)*3.2);
      return c*(.10+1.75*l*(1.+cheer*.5))*mix(vec3(1.),vec3(1.5,1.02,.62),l)+vec3(.075,.036,.008)*l*l*(1.+cheer);
    }
    void main(){
      vec2 px=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)/dpr-vec2(0.,off),R=res/dpr-vec2(0.,2.*off);
      vec2 w=vec2(px.x,px.y+sy);vec3 col;
      float bow=px.x/R.x-.5,yb=yBot-bow*bow*110.;
      float edge=yFoam;
      if(abs(px.y-yFoam)<90.){vec4 n=texture2D(cells,w/330.+vec2(t*.004,0.));edge+=(.62-n.r)*46.+(n.b-.5)*70.;}
      if(px.y<edge){
        col=foam(w+vec2(0.,-t*5.),cells);
        float d=edge-px.y;col*=mix(vec3(.93,.66,.34),vec3(1.),smoothstep(0.,46.,d));
      }else if(px.y<yb){
        float k=clamp((px.y-yFoam)/max(yBot-yFoam,1.),0.,1.);
        col=mix(c0,c1,clamp(k/kg,0.,1.));col=mix(col,c2,smoothstep(kg,kg+kw,k));col=mix(col,c3,smoothstep(kg+kw,.80,k));col=mix(col,c4,smoothstep(.80,1.,k));
        float a=(px.x-R.x*.35)/R.x+(px.y/R.y)*.22;
        float ray=texture2D(cells,vec2(a*.55+t*.006,t*.009)).b*.6+texture2D(cells,vec2(a*1.3-t*.010,.5+t*.006)).b*.4;
        ray=smoothstep(.46,.72,ray)*smoothstep(1.25,-.1,px.y/R.y);
        col+=col*ray*mix(.75,1.15,k);
        vec2 q=px/R-vec2(.5,.35);float vg=clamp(dot(q,q)*1.1,0.,1.);col*=mix(vec3(1.08),vec3(.80,.52,.22),vg);
        col+=vec3(1.,.72,.3)*.30*smoothstep(130.,0.,px.y-edge)*step(-1e4,yFoam);
        float gl=yb-px.y; // товсте скляне дно збирає світло
        col+=vec3(1.,.50,.12)*(.55*smoothstep(90.,0.,gl)*smoothstep(0.,16.,gl)+.9*smoothstep(5.,0.,abs(gl-20.)))*(.5+.7*texture2D(cells,vec2(px.x/700.+t*.01,.3)).b);
      }else{
        bool fr=yBot>-9e4;col=fr?plaster(w,px,R,lamp):pub(px,R);float d=px.y-yb;
        if(d<74.){float n=texture2D(cells,vec2(px.x/900.,.7)).b;vec3 g=vec3(.10,.17,.13)+vec3(.9,.95,.85)*(smoothstep(3.,0.,abs(d-3.))*.8+smoothstep(9.,0.,abs(d-60.))*.35*n+smoothstep(2.,0.,abs(d-72.))*.5)+vec3(.8,.38,.08)*smoothstep(40.,0.,d)*.5*n;col=mix(g,col*1.4,fr?.45:.25);}
        else col*=mix(.45,1.,smoothstep(74.,150.,d));
      }
      gl_FragColor=vec4(col,1.);${OUT}
    }`,
  }));
  m.frustumCulled = false; m.renderOrder = -10; m.userData.u = u; return m;
}

// Піна, що накриває екран, коли пірнаємо
export function makeFoamWipe(cells, shared) {
  const u = { res: shared.res, off: shared.off, dpr: shared.dpr, t: shared.t, sy: shared.sy, froth: shared.froth, cells: { value: cells }, rad: { value: 0 }, ctr: { value: new THREE.Vector2(.5, .4) } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, transparent: true, uniforms: u,
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `uniform vec2 res,ctr;uniform float off,dpr,t,rad,sy;uniform sampler2D cells;${FOAM}
    void main(){vec2 px=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)/dpr-vec2(0.,off),R=res/dpr-vec2(0.,2.*off);
      vec2 d=px-ctr*R;vec4 n=texture2D(cells,px/330.);float r=length(d)+(n.r-.5)*70.+(n.b-.5)*160.;float a=rad*length(R)-r;
      if(a<0.)discard;vec3 c=foam(px+vec2(0.,sy-t*5.),cells)*mix(vec3(.93,.66,.34),vec3(1.),smoothstep(0.,60.,a));
      gl_FragColor=vec4(c,smoothstep(0.,3.,a));${OUT}}`,
  }));
  m.frustumCulled = false; m.renderOrder = 100; m.visible = false; m.userData.u = u; return m;
}

// ── бульбашки ────────────────────────────────────────────
const BUBBLE_FRAG = `varying vec2 q;varying float al,bright;uniform vec3 tint;
void main(){float r=length(q);if(r>1.)discard;
  float rim=smoothstep(.66,.96,r)*smoothstep(1.,.95,r);
  float hi=smoothstep(.30,.08,length(q-vec2(-.36,.42)))+.55*smoothstep(.55,.98,r)*smoothstep(.2,.9,dot(normalize(q),normalize(vec2(.6,-.75))));
  float dark=smoothstep(.45,1.,r)*smoothstep(-.3,.9,q.y*.8+.2)*.35;
  vec3 c=tint*(rim*.75+hi*1.25+.07)*bright;float a=clamp(rim*.55+hi*.9+dark*.45+.06,0.,1.);gl_FragColor=vec4(c/max(a,.05),1.);${OUT}
  a*=al;gl_FragColor=vec4(gl_FragColor.rgb*a,a);}`;

function quads(n, attrs) {
  const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(2, 2);
  g.index = p.index; g.setAttribute('position', p.attributes.position);
  for (const [k, size, fill] of attrs) { const a = new Float32Array(n * size); for (let i = 0; i < n; i++) fill(a, i * size, i); g.setAttribute(k, new THREE.InstancedBufferAttribute(a, size)); }
  g.instanceCount = n; return g;
}
const PREMUL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

// Вічний потік угору на весь екран
export function makeBubbles(n) {
  const u = { t: { value: 0 }, view: { value: new THREE.Vector2(16, 10) }, scroll: { value: 0 }, amt: { value: 0 }, tint: { value: new THREE.Color('#fff3d6') }, top: { value: 99 }, bot: { value: -99 } };
  const g = quads(n, [['s', 4, (a, i) => { for (let j = 0; j < 4; j++) a[i + j] = Math.random(); }]]);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    ...PREMUL, uniforms: u,
    vertexShader: `attribute vec4 s;uniform float t,scroll,amt,top,bot;uniform vec2 view;varying vec2 q;varying float al,bright;
    void main(){q=position.xy;float z=mix(-4.,3.,s.w),sz=mix(.028,.24,pow(s.z,5.))*(1.+.4*s.w);
      float H=view.y*1.4,sp=.55+sz*9.+s.x*.4;float y=mod(s.y*H+t*sp+scroll*(.75+.45*s.w),H)-H*.5;
      float cl=floor(s.x*9.)/9.;float x=mix(s.x,cl+.03*s.z,step(.45,s.w))*2.-1.; // частина йде ланцюжками
      vec3 p=vec3(x*view.x*.56+sin(t*(1.5+s.z*2.)+s.x*40.+y*1.3)*.05*(1.+s.w),y,0.);
      al=step(s.z*.999,amt)*smoothstep(top,top-.5,y)*smoothstep(bot,bot+.4,y);bright=.65+.5*s.w;
      vec4 mv=viewMatrix*vec4(p,1.);mv.xy+=q*sz;gl_Position=al>.01?projectionMatrix*mv:vec4(2.,2.,2.,1.);}`,
    fragmentShader: BUBBLE_FRAG,
  }));
  m.frustumCulled = false; m.renderOrder = 20; m.userData.u = u; return m;
}

// Бульбашки вишиковуються у криву розподілу — привіт Госсету
export function makeBell(n) {
  const cols = 21, hgt = new Array(cols).fill(0), tgt = [];
  const pdf = (x) => Math.pow(1 + x * x / 4, -2.5); const w = []; let sum = 0;
  for (let c = 0; c < cols; c++) { const x = (c / (cols - 1) * 2 - 1) * 4.2; w.push(pdf(x)); sum += w[c]; }
  for (let i = 0; i < n; i++) { let best = 0, gap = -1; for (let c = 0; c < cols; c++) { const d = w[c] / sum * n - hgt[c]; if (d > gap) { gap = d; best = c; } } tgt.push([best, hgt[best]++]); }
  const max = Math.max(...hgt);
  const u = { t: { value: 0 }, go: { value: 0 }, tint: { value: new THREE.Color('#fffaf0') }, poke: { value: new THREE.Vector3(99, 99, 0) } };
  const g = quads(n, [['tg', 2, (a, k, i) => { a[k] = tgt[i][0] / (cols - 1) * 2 - 1; a[k + 1] = tgt[i][1] / max; }], ['s', 3, (a, k) => { a[k] = Math.random(); a[k + 1] = Math.random(); a[k + 2] = Math.random(); }]]);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    ...PREMUL, uniforms: u,
    vertexShader: `attribute vec2 tg;attribute vec3 s;uniform float t,go;uniform vec3 poke;varying vec2 q;varying float al,bright;
    void main(){q=position.xy;float k=clamp(go*2.2-tg.y*.9-s.x*.35,0.,1.);k=1.-pow(1.-k,3.);
      vec3 p=vec3(tg.x,tg.y*1.42-.72,0.);vec3 from=vec3(s.y*2.4-1.2,-2.4-s.x,0.);p=mix(from,p,k);
      p.x+=sin(t*1.6+s.x*9.+p.y*3.)*(.012+.12*(1.-k));p.y+=sin(t*1.3+s.y*9.)*.010;
      vec2 d=p.xy-poke.xy;float f=exp(-dot(d,d)*16.)*poke.z;p.xy+=normalize(d+1e-4)*f*.22;
      al=smoothstep(0.,.1,k);bright=1.1;vec4 mv=modelViewMatrix*vec4(p,1.);float sc=length(modelMatrix[0].xyz);mv.xy+=q*sc*(.033+.006*s.z);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: BUBBLE_FRAG,
  }));
  m.frustumCulled = false; m.renderOrder = 21; m.userData.u = u; return m;
}

// Бризки та збиті бульбашки: короткі сплески, кільцевий буфер
export class Splash {
  constructor(n) {
    this.n = n; this.i = 0;
    const g = quads(n, [['p0', 4, (a, k) => { a[k + 3] = -99; }], ['v0', 4, () => {}]]);
    this.p = g.attributes.p0; this.v = g.attributes.v0; this.p.setUsage(THREE.DynamicDrawUsage); this.v.setUsage(THREE.DynamicDrawUsage);
    this.u = { t: { value: 0 }, low: { value: -99 }, tint: { value: new THREE.Color('#fff3d6') } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...PREMUL, uniforms: this.u,
      vertexShader: `attribute vec4 p0,v0;uniform float t,low;varying vec2 q;varying float al,bright,drop;
      void main(){q=position.xy;float a=t-p0.w;drop=step(0.,v0.w);float sz=abs(v0.w);
        vec3 p=p0.xyz;vec2 st=vec2(1.);
        if(drop>.5){p+=v0.xyz*a+vec3(0.,-11.,0.)*a*a*.5;al=step(0.,a)*step(a,2.4)*step(low,p.y);vec2 v=v0.xy+vec2(0.,-11.)*a;float l=length(v);st=vec2(1.,1.+min(l*.07,.9));vec2 d=v/max(l,.01);q=position.xy;vec2 o=position.xy*st*sz;vec4 mv=viewMatrix*vec4(p,1.);mv.xy+=vec2(d.y,-d.x)*o.x+d*o.y;gl_Position=al>.5?projectionMatrix*mv:vec4(2.,2.,2.,1.);}
        else{float k=1.-exp(-a*2.6);p+=v0.xyz*k*.5;p.y+=a*(1.1+sz*8.);p.x+=sin(a*6.+sz*200.)*.05;al=step(0.,a)*smoothstep(1.9,1.1,a);vec4 mv=viewMatrix*vec4(p,1.);mv.xy+=q*sz*min(a*9.,1.);gl_Position=al>.01?projectionMatrix*mv:vec4(2.,2.,2.,1.);}
        bright=1.;}`,
      fragmentShader: `varying float drop;${BUBBLE_FRAG.replace('void main(){float r=length(q);if(r>1.)discard;', `void main(){float r=length(q);if(r>1.)discard;
        if(drop>.5){float h=smoothstep(.45,.1,length(q-vec2(-.3,.35)));vec3 c=mix(vec3(.80,.34,.02),vec3(1.,.72,.22),q.y*.5+.5)+h*1.4;gl_FragColor=vec4(c,1.);${OUT}
        float da=al*smoothstep(1.,.8,r)*(.62+.38*max(h,smoothstep(.5,1.,r)));gl_FragColor=vec4(gl_FragColor.rgb*da,da);return;}`)}`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 30;
  }
  put(x, y, z, vx, vy, vz, size) { const i = this.i = (this.i + 1) % this.n; this.p.setXYZW(i, x, y, z, this.u.t.value + Math.random() * .04); this.v.setXYZW(i, vx, vy, vz, size); this.p.needsUpdate = this.v.needsUpdate = true; }
  fizz(x, y, n = 18, r = .25) { for (let k = 0; k < n; k++) { const a = rand(0, 6.28), d = Math.sqrt(Math.random()) * r; this.put(x + Math.cos(a) * d, y + Math.sin(a) * d, .6, Math.cos(a) * rand(.3, 1.6), Math.sin(a) * rand(.3, 1.4), 0, -rand(.025, .10)); } }
  drops(x, y, n, p) { for (let k = 0; k < n; k++) { const a = rand(.15, 2.99); const s = p * (.3 + .7 * Math.random()); this.put(x + rand(-.15, .15), y, rand(0, .8), Math.cos(a) * s, Math.sin(a) * s + 1, rand(-.5, 2), rand(.5, 1) ** 4 * .10 + .012); } }
}

// ── кухоль ───────────────────────────────────────────────
const VN = 'varying vec3 n,w;varying vec3 o;';
const VTX = `${VN}void main(){o=position;n=normalize(mat3(modelMatrix)*normal);vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`;

function fluted(profile, seg, flute) { // лите скло з гранями
  const g = new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(p[0], p[1])), seg), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = flute(y) * (Math.abs(Math.cos(a * 5)) - .5); const r = Math.hypot(x, z); if (r > .5) { p.setX(i, x * (1 + k / r)); p.setZ(i, z * (1 + k / r)); } }
  g.computeVertexNormals();
  const n = g.attributes.normal, rows = profile.length; // шов
  for (let j = 0; j < rows; j++) { const a = j, b = seg * rows + j; const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); }
  return g;
}
let geo = null;
function mugGeo(touch) {
  if (geo) return geo; const s = touch ? 80 : 130, band = (y) => (y > .34 && y < 1.72 ? .075 * Math.min(1, (y - .34) * 6, (1.72 - y) * 6) : 0);
  const prof = [[0, 0], [.9, 0], [.99, .05], [1.02, .14], [1.0, .26]]; for (let i = 0; i <= 14; i++) prof.push([1.0, .34 + i / 14 * 1.38]); prof.push([.985, 1.85], [.985, 2.2], [.965, 2.27], [.92, 2.28], [.885, 2.24]);
  const curve = new THREE.CatmullRomCurve3([[.93, 1.86], [1.28, 1.97], [1.66, 1.74], [1.72, 1.2], [1.55, .72], [1.22, .50], [.94, .52]].map((p) => new THREE.Vector3(p[0], p[1], 0)));
  const foam = []; for (const p of new THREE.CatmullRomCurve3([[.0, 0], [.6, 0], [.872, .03], [.885, .25], [.89, .42], [.975, .52], [1.0, .64], [.95, .78], [.80, .90], [.56, .98], [.3, 1.02], [0, 1.04]].map((p) => new THREE.Vector3(p[0], p[1], 0))).getPoints(46)) foam.push(new THREE.Vector2(Math.max(0, p.x), p.y));
  geo = { glass: fluted(prof, s, band), handle: new THREE.TubeGeometry(curve, 40, .125, 14), beer: new THREE.CylinderGeometry(.885, .87, 1, 64, 1, false).translate(0, .5, 0), foam: new THREE.LatheGeometry(foam, 72) };
  return geo;
}
export class Mug {
  constructor(cells, froth, touch) {
    const G = mugGeo(touch); this.group = new THREE.Group(); this.u = { t: { value: 0 }, cells: { value: cells }, froth: { value: froth }, rim: { value: 9 }, lvl: { value: 0 }, fz: { value: 1 } };
    this.ink = { value: 0 }; // на світлій штукатурці скло обведене темним, як на фресці
    const glass = (side) => new THREE.ShaderMaterial({
      ...PREMUL, side, uniforms: { ink: this.ink }, vertexShader: VTX,
      fragmentShader: `${VN}uniform float ink;${STUDIO}void main(){vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.),V=normalize(cameraPosition-w);float nv=abs(dot(N,V));
        float f=.05+.95*pow(1.-nv,4.);vec3 r=studio(reflect(-V,N));vec3 c=r*(f*1.5+.10);float edge=smoothstep(.42,.0,nv);
        c+=vec3(.012,.03,.022)*edge;float a=clamp(edge*.34+max(c.r,max(c.g,c.b))*.85,0.,.94);gl_FragColor=vec4(c/max(a,.02),1.);${OUT}
        gl_FragColor=vec4(gl_FragColor.rgb*a,a);float d=ink*(.80*smoothstep(.40,.06,nv)+.13);gl_FragColor=vec4(mix(gl_FragColor.rgb,vec3(.23,.20,.15)*d,d*(1.-a*.5)),max(a,d));}`,
    });
    const back = new THREE.Mesh(G.glass, glass(THREE.BackSide)), front = new THREE.Mesh(G.glass, glass(THREE.FrontSide)), hb = new THREE.Mesh(G.handle, glass(THREE.BackSide)), hf = new THREE.Mesh(G.handle, glass(THREE.FrontSide));
    back.renderOrder = hb.renderOrder = 8; front.renderOrder = hf.renderOrder = 14;
    this.beer = new THREE.Mesh(G.beer, new THREE.ShaderMaterial({
      uniforms: this.u, vertexShader: VTX,
      fragmentShader: `${VN}uniform float t,lvl,fz;uniform sampler2D cells;${STUDIO}
      void main(){vec3 N=normalize(n),V=normalize(cameraPosition-w);float nv=max(dot(N,V),0.),y=o.y*lvl;
        float a=atan(o.z,o.x);float fl=abs(cos(a*5.)); // грані заломлюють світло
        float th=pow(nv,.75);vec3 c=mix(vec3(.30,.075,.004),vec3(1.0,.49,.035),th);
        c=mix(c,vec3(1.,.70,.16),smoothstep(.55,1.,fl)*.35*th);c*=mix(vec3(.82,.60,.40),vec3(1.12,1.10,1.0),smoothstep(0.,1.7,y));
        c+=vec3(1.,.60,.12)*smoothstep(.25,0.,y)*.5;
        for(int i=0;i<2;i++){float k=float(i);vec2 g=vec2(a*(9.+k*6.),y*(5.+k*3.)-t*(1.5+k*.8));float col=floor(g.x);g.y+=fract(sin(col*91.7+k*7.)*437.5)*9.;vec2 f=fract(g)-.5;float h=fract(sin(dot(floor(g),vec2(12.9,78.2)))*4375.5);
          float d=length(f*vec2(1.,1.1)+vec2((h-.5)*.5,0.));c+=vec3(1.,.86,.5)*smoothstep(.16,.05,d)*step(.45,h)*.55*th*fz;}
        vec3 r=studio(reflect(-V,N));c+=r*.045;
        if(N.y>.5)c=vec3(1.,.66,.18);
        gl_FragColor=vec4(c,1.);${OUT}}`,
    }));
    this.beer.renderOrder = 10; this.beer.position.y = .2;
    this.foam = new THREE.Mesh(G.foam, new THREE.ShaderMaterial({
      uniforms: this.u, vertexShader: `${VN}uniform sampler2D cells;uniform float t,rim;void main(){o=position;vec3 p=position;float a=atan(p.z,p.x),up=smoothstep(rim-.02,rim+.22,p.y);float k=texture2D(cells,vec2(a*.318,p.y*.45+t*.01)).b-.45;vec4 q0=texture2D(cells,vec2(a*.477,p.y*.6));p+=normal*(k*.26+(.42-q0.r)*.11)*up;
        float rr=length(p.xz);p.xz*=mix(min(1.,.885/max(rr,.01)),1.,up);
        n=normalize(mat3(modelMatrix)*normal);vec4 q=modelMatrix*vec4(p,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}`,
      fragmentShader: `${VN}uniform sampler2D cells,froth;void main(){vec3 N=normalize(n);float a=atan(o.z,o.x);vec2 uv=mix(vec2(a*.318*2.,o.y*1.1),o.xz*.7,smoothstep(.75,.95,o.y));vec3 br=texture2D(froth,uv*.62).rgb;
        vec4 c1=texture2D(cells,uv),c2=texture2D(cells,uv*2.3+.3);N=normalize(N+vec3(c1.b-.5,c1.r*.4-.2,c2.b-.5)*.55);
        float l=.5+.5*dot(N,normalize(vec3(-.45,.75,.6)));vec3 c=mix(vec3(.72,.42,.16),vec3(1.,.94,.80),smoothstep(.15,.85,l));
        c*=.90+.10*smoothstep(0.,.25,c2.g)+.05*(1.-c2.a);c*=mix(vec3(1.),br*1.22,.75);c=mix(c*vec3(.96,.72,.42),c,smoothstep(0.,.25,o.y));gl_FragColor=vec4(c,1.);${OUT}}`,
    }));
    this.foam.renderOrder = 11;
    this.shade = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 4.2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...PREMUL, uniforms: this.u, vertexShader: VTX,
      fragmentShader: `${VN}uniform float lvl;uniform sampler2D cells;void main(){vec2 p=o.xz;float d=length(p/vec2(1.02,1.02));float a=.78*smoothstep(1.75,.75,d);vec2 q=p-vec2(.55,.55);float g=smoothstep(1.5,.1,length(q*vec2(.75,1.1)));g*=.45+1.1*pow(texture2D(cells,p*.16).b,2.)*2.;
        vec3 c=vec3(1.,.50,.08)*g*.42*smoothstep(0.,1.4,lvl);gl_FragColor=vec4(c,a);${OUT}}` }));
    this.shade.renderOrder = 2; this.shade.position.y = .012; this.shade.visible = false;
    this.group.add(back, hb, this.beer, this.foam, front, hf); this.set(0, 0);
  }
  set(level, foam) { // level 0..1, foam 0..1
    const h = Math.max(.001, level * 1.62); this.level = level; this.u.lvl.value = h; this.beer.scale.y = h; this.beer.visible = level > .004;
    this.foam.visible = foam > .01; this.foam.position.y = .2 + h - .02; const k = this.foam.scale.y = Math.max(.01, foam * .92); this.u.rim.value = (2.25 - this.foam.position.y) / k;
  }
  get top() { return .2 + this.level * 1.62; }
}

// Струмінь із крана
export function makeStream() {
  const u = { t: { value: 0 } };
  const m = new THREE.Mesh(new THREE.CylinderGeometry(.085, .06, 1, 20, 24, true).translate(0, -.5, 0), new THREE.ShaderMaterial({
    uniforms: u, vertexShader: `uniform float t;${VN}void main(){o=position;vec3 p=position;float k=-p.y;p.x+=sin(k*9.-t*16.)*.012*k;p.xz*=1.+.10*sin(k*24.-t*30.)*k;n=normalize(mat3(modelMatrix)*normal);vec4 q=modelMatrix*vec4(p,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}`,
    fragmentShader: `${VN}${STUDIO}void main(){vec3 N=normalize(n),V=normalize(cameraPosition-w);float nv=max(dot(N,V),0.);vec3 c=mix(vec3(.55,.18,.01),vec3(1.,.62,.10),nv)+studio(reflect(-V,N))*.22;gl_FragColor=vec4(c,1.);${OUT}}`,
  }));
  m.renderOrder = 7; m.userData.u = u; return m;
}
