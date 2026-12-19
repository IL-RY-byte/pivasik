// Рідина, піна, скло, бульбашки: усі шейдери в одному місці.
import * as THREE from '../vendor/three.js';
import { rand } from './util.js';

const OUT = `
#include <tonemapping_fragment>
#include <colorspace_fragment>`;

// Намальоване студійне світло: відблиски рахуються формулою, без текстур
export const STUDIO = /* glsl */`
vec3 studio(vec3 d){
  vec3 c=mix(vec3(.015,.035,.028),vec3(.10,.15,.12),d.y*.5+.5);
  c+=vec3(1.5,1.42,1.25)*smoothstep(.16,.05,abs(d.x+.58))*smoothstep(.85,.6,abs(d.y-.1))*step(0.,d.z);
  c+=vec3(.8,.66,.48)*smoothstep(.09,.02,abs(d.x-.72))*smoothstep(.8,.5,abs(d.y))*step(0.,d.z);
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

// Пакунок різних за розміром пухирів: RG зсув від центра, B відстань (1 = край), A радіус
export function bakePack(renderer) {
  const N = 170, c = [], d = (x) => { x = Math.abs(x); return Math.min(x, 1 - x); }; let q = 7; const R = () => (q = (q * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 6000 && c.length < N; k++) { const r = k < 260 ? .115 - k * .0002 : Math.max(.018, .075 - k * .000011), x = R(), y = R(); let m = 1; for (const o of c) m = Math.min(m, Math.hypot(d(x - o.x), d(y - o.y)) - o.z); if (m > .017) c.push(new THREE.Vector3(x, y, Math.min(m * .985, r * (.75 + .5 * R()), .125))); }
  while (c.length < N) c.push(new THREE.Vector3(0, 0, .0001));
  const rt = new THREE.WebGLRenderTarget(1024, 1024, { type: 1016 /* HalfFloat */, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, blending: THREE.NoBlending, uniforms: { c: { value: c } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 v;uniform vec3 c[${N}];void main(){vec4 o=vec4(0.,0.,9.,0.);for(int i=0;i<${N};i++){vec2 q=fract(v-c[i].xy+.5)-.5;float d=length(q)/c[i].z;if(d<o.z)o=vec4(q/c[i].z,d,c[i].z);}gl_FragColor=vec4(clamp(o.xy,-2.,2.),min(o.z,3.),o.w);}` }));
  const s = new THREE.Scene(); s.add(m); m.frustumCulled = false; renderer.setRenderTarget(rt); renderer.render(s, new THREE.PerspectiveCamera()); renderer.setRenderTarget(null); return rt.texture;
}

// Піна на весь екран: кожен пухир надувається сам, блищить і лускає. Три шари, від дрібного до великого
export function makeFoamWipe(cells, shared, pack) {
  const u = { res: shared.res, off: shared.off, dpr: shared.dpr, t: shared.t, sy: shared.sy, cells: { value: cells }, pack: { value: pack }, rad: { value: 0 }, ctr: { value: new THREE.Vector2(.5, .4) }, open: { value: -1 }, zoom: { value: 0 }, hole: { value: new THREE.Vector2(.5, .6) }, holeR: { value: new THREE.Vector2(.45, .45) }, hero: { value: 1e5 } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, transparent: true, uniforms: u,
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `uniform vec2 res,ctr,hole,holeR;uniform float off,dpr,t,rad,sy,open,zoom,hero;uniform sampler2D cells,pack;vec2 R;float K;
    // скільки пікселів усередині піни точка c (від’ємне = піни нема)
    float inside(vec2 c){
      float n=(texture2D(cells,c/(900.*K)).b-.5)*260.*K;vec2 q=c-ctr*R;q.y*=q.y>0.?.82:1.12;
      float a=rad*length(R)-length(q)+n;
      vec2 h=(c-hole*R)/(holeR*R);h.y*=h.y>0.?.62:1.;h=abs(h);float e=pow(pow(h.x,2.6)+pow(h.y,2.6),1./2.6);
      a=min(a,(e-open)*min(R.x,R.y)*.46+n*.45*step(-.5,open));return min(a,hero-c.y+n*.6);}
    void layer(inout vec3 c,inout float al,vec2 p,float tile,float z,float lead,float keep,float sh){
      tile*=K;vec2 o=ctr*R,g=(p-o)/z+o;vec2 uv=(g+vec2(tile*.37,t*(5.+lead*.05)))/tile;uv.y=-uv.y;vec4 b=texture2D(pack,uv);float r=b.a*tile*z,id=fract(b.a*977.);
      if(b.a<.004||id>keep)return;bool page=open>-.49;lead*=page?-.35:1.;vec2 q=b.rg;q.y=-q.y;vec2 cc=p-q*r;
      float ph=fract(t*(.035+.03*id)+id*7.),life=smoothstep(0.,.05,ph)*smoothstep(1.,.985,ph);
      float s=clamp((inside(cc)+lead+(id-.5)*50.*K)/(62.*K),0.,1.);s=s*s*(3.-2.*s)*(page&&keep<1.?life:1.);s*=1.+.025*sin(t*1.7+id*40.);
      if(s<.03)return;float d=b.b/s;float aa=1.6/(r*s);
      c*=1.-sh*smoothstep(1.28,.98,length(q/s-vec2(.05,.09)))*smoothstep(.82,.95,length(q)/b.b);
      float k=smoothstep(1.,1.-aa,d);if(k<=0.)return;q/=s;float D=min(d,1.),zz=sqrt(max(0.,1.-D*D)),fr=pow(1.-zz,1.7);vec2 nq=q/max(D,.001);
      vec3 under=mix(vec3(.93,.70,.36),c,al),w=mix(under*1.05,vec3(1.,.95,.82),.13+.62*fr);
      w+=vec3(.95,.66,.26)*.34*smoothstep(.35,.95,D)*smoothstep(.15,.95,dot(nq,vec2(.55,.83)));          // світло, що пройшло наскрізь
      w*=mix(vec3(1.),vec3(.66,.42,.19),.75*smoothstep(.90,1.,D)+.16*smoothstep(.2,.9,dot(q,vec2(.45,.8))));
      w+=.055*cos(6.283*(D*1.6+id+vec3(0.,.33,.67)))*smoothstep(.25,.85,D);                              // мильна веселка
      vec2 hq=q-vec2(-.40,-.46);hq=vec2(hq.x*.75+hq.y*.66,-hq.x*.66+hq.y*.75);float win=smoothstep(.17,.11,abs(hq.y)-.02*cos(hq.x*9.))*smoothstep(.30,.22,abs(hq.x))*smoothstep(.030,.045,abs(hq.x+.02));
      w+=vec3(1.,.97,.9)*(.62*win+.40*smoothstep(.10,.03,length(q-vec2(.48,.50)))+.10*smoothstep(.7,.0,length(q-vec2(-.3,-.35))));
      float glass=clamp(.16+.75*fr+.6*win+.3*smoothstep(.5,.95,D)*smoothstep(.2,.9,dot(nq,vec2(.55,.83))),0.,1.),ka=k*mix(glass,1.,al),na=ka+al*(1.-ka);c=(w*ka+c*al*(1.-ka))/max(na,.001);al=na;}
    void main(){R=res/dpr-vec2(0.,2.*off);K=clamp(min(R.x,R.y)/760.,.62,1.3);vec2 p=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)/dpr-vec2(0.,off)+vec2(0.,sy);
      float a0=inside(p);if(a0<-480.*K)discard;
      float n=texture2D(cells,p/700.).b;vec3 c=mix(vec3(.90,.66,.33),vec3(1.,.91,.70),.35+.6*n);float al=smoothstep(78.*K,96.*K,a0);
      layer(c,al,p,250.,1.+.15*zoom,12.,1.,.16);layer(c,al,p+vec2(210.,90.),640.,1.+.3*zoom,34.*K,.999,.26);layer(c,al,p+vec2(-320.,430.),1300.,1.+.55*zoom,96.*K,.42,.30);
      if(al<.004)discard;gl_FragColor=vec4(clamp(c,0.,1.),al);}`,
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
        if(drop>.5){float h=smoothstep(.45,.1,length(q-vec2(-.3,.35)));vec3 c=mix(vec3(.80,.34,.02),vec3(1.,.72,.22),q.y*.5+.5)+h*.7;gl_FragColor=vec4(c,1.);${OUT}
        float da=al*smoothstep(1.,.8,r)*(.62+.38*max(h,smoothstep(.5,1.,r)));gl_FragColor=vec4(gl_FragColor.rgb*da,da);return;}`)}`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 30;
  }
  put(x, y, z, vx, vy, vz, size) { const i = this.i = (this.i + 1) % this.n; this.p.setXYZW(i, x, y, z, this.u.t.value + Math.random() * .04); this.v.setXYZW(i, vx, vy, vz, size); this.p.needsUpdate = this.v.needsUpdate = true; }
  fizz(x, y, n = 18, r = .25) { for (let k = 0; k < n; k++) { const a = rand(0, 6.28), d = Math.sqrt(Math.random()) * r; this.put(x + Math.cos(a) * d, y + Math.sin(a) * d, .6, Math.cos(a) * rand(.3, 1.6), Math.sin(a) * rand(.3, 1.4), 0, -rand(.025, .10)); } }
  drops(x, y, n, p) { for (let k = 0; k < n; k++) { const a = rand(.15, 2.99); const s = p * (.3 + .7 * Math.random()); this.put(x + rand(-.15, .15), y, rand(0, .8), Math.cos(a) * s, Math.sin(a) * s + 1, rand(-.5, 2), rand(.5, 1) ** 4 * .10 + .012); } }
}

// Кухоль на камені написаний тією ж фарбою, що й картина: приглушений колір, мазок, теплий лак, знизу тінь
const PAINT = `uniform float paint,dusk;uniform sampler2D cells;
vec3 oil(vec3 c,vec3 o,float f){float a=atan(o.z,o.x),n=texture2D(cells,vec2(a*.318+o.y*.05,o.y*.10)).b*.6+texture2D(cells,vec2(o.x*.22+o.y*.30,o.y*.9-o.x*.2)).b*.4;
  vec3 k=c;float l=dot(k,vec3(.3,.59,.11));k=mix(vec3(l),k,.90);k=mix(k,floor(k*8.+n*1.6)/8.,.42);k*=.86+.40*n;
  k*=mix(.34,1.04,smoothstep(.12,.92,f))*vec3(1.02,.89,.71)*mix(.70,1.12,smoothstep(-.1,2.1,o.y+o.x*-.35));k+=vec3(.050,.034,.018)*(1.-l);k=mix(k,k*vec3(.50,.54,.80),dusk);return mix(c,k,paint);}`;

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
    const G = mugGeo(touch); this.group = new THREE.Group(); this.u = { t: { value: 0 }, cells: { value: cells }, froth: { value: froth }, rim: { value: 9 }, lvl: { value: 0 }, fz: { value: 1 }, dusk: { value: 0 }, paint: { value: 0 } }; this.paint = this.u.paint;
    this.ink = { value: 1 }; // скло обведене темним, як на фресці
    const glass = (side) => new THREE.ShaderMaterial({
      ...PREMUL, side, uniforms: { ink: this.ink, paint: this.paint, dusk: this.u.dusk, cells: this.u.cells }, vertexShader: VTX,
      fragmentShader: `${VN}uniform float ink;${STUDIO}${PAINT}void main(){vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.),V=normalize(cameraPosition-w);float nv=abs(dot(N,V));
        float f=.05+.95*pow(1.-nv,4.);vec3 r=studio(reflect(-V,N));vec3 c=r*(f*1.5+.10);c+=paint*vec3(1.,.74,.40)*(smoothstep(.10,.03,abs(N.x+.66))*.50*smoothstep(-.2,.6,o.y)+smoothstep(.05,.02,abs(N.x-.80))*.22);float edge=smoothstep(.42,.0,nv);
        c+=vec3(.012,.03,.022)*edge;float a=clamp(edge*.34+max(c.r,max(c.g,c.b))*.85,0.,.94);gl_FragColor=vec4(c/max(a,.02),1.);${OUT}
        float sh=1.;gl_FragColor=vec4(oil(gl_FragColor.rgb,vec3(o.x,o.y*.5+1.,o.z),.82)*a*sh,a*sh);float d=ink*(.80*smoothstep(.40,.06,nv)+mix(.13,.05,paint));gl_FragColor=vec4(mix(gl_FragColor.rgb,mix(vec3(.23,.20,.15),vec3(.16,.11,.065),paint)*d,d*(1.-a*.5)),max(a,d));}`,
    });
    const back = new THREE.Mesh(G.glass, glass(THREE.BackSide)), front = new THREE.Mesh(G.glass, glass(THREE.FrontSide)), hb = new THREE.Mesh(G.handle, glass(THREE.BackSide)), hf = new THREE.Mesh(G.handle, glass(THREE.FrontSide));
    back.renderOrder = hb.renderOrder = 8; front.renderOrder = hf.renderOrder = 14;
    this.beer = new THREE.Mesh(G.beer, new THREE.ShaderMaterial({
      uniforms: this.u, vertexShader: VTX,
      fragmentShader: `${VN}uniform float t,lvl,fz;${STUDIO}${PAINT}
      void main(){vec3 N=normalize(n),V=normalize(cameraPosition-w);float nv=max(dot(N,V),0.),y=o.y*lvl;
        float a=atan(o.z,o.x);float fl=abs(cos(a*5.)); // грані заломлюють світло
        float th=pow(nv,.75);vec3 c=mix(vec3(.30,.075,.004),vec3(1.0,.49,.035),th);
        c=mix(c,vec3(1.,.70,.16),smoothstep(.55,1.,fl)*.35*th);c*=mix(vec3(.82,.60,.40),vec3(1.12,1.10,1.0),smoothstep(0.,1.7,y));
        c+=vec3(1.,.60,.12)*smoothstep(.25,0.,y)*.5;
        for(int i=0;i<2;i++){float k=float(i);vec2 g=vec2(a*(9.+k*6.),y*(5.+k*3.)-t*(1.5+k*.8));float col=floor(g.x);g.y+=fract(sin(col*91.7+k*7.)*437.5)*9.;vec2 f=fract(g)-.5;float h=fract(sin(dot(floor(g),vec2(12.9,78.2)))*4375.5);
          float d=length(f*vec2(1.,1.1)+vec2((h-.5)*.5,0.));c+=vec3(1.,.86,.5)*smoothstep(.16,.05,d)*step(.45,h)*.55*th*fz;}
        vec3 r=studio(reflect(-V,N));c+=r*.045;
        if(N.y>.5)c=vec3(1.,.66,.18);
        gl_FragColor=vec4(c,1.);${OUT}gl_FragColor.rgb=oil(gl_FragColor.rgb,vec3(o.x,y,o.z),mix(.45,.5+.5*dot(N,vec3(-.70,.25,.67)),.95));gl_FragColor.rgb*=mix(vec3(1.),vec3(1.06,.96,.62),paint);}`,
    }));
    this.beer.renderOrder = 10; this.beer.position.y = .2;
    this.foam = new THREE.Mesh(G.foam, new THREE.ShaderMaterial({
      uniforms: this.u, vertexShader: `${VN}uniform sampler2D cells;uniform float t,rim;void main(){o=position;vec3 p=position;float a=atan(p.z,p.x),up=smoothstep(rim-.02,rim+.22,p.y);float k=texture2D(cells,vec2(a*.318,p.y*.45+t*.01)).b-.45;vec4 q0=texture2D(cells,vec2(a*.477,p.y*.6));p+=normal*(k*.26+(.42-q0.r)*.11)*up;
        float rr=length(p.xz);p.xz*=mix(min(1.,.885/max(rr,.01)),1.,up);
        n=normalize(mat3(modelMatrix)*normal);vec4 q=modelMatrix*vec4(p,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}`,
      fragmentShader: `${VN}uniform sampler2D froth;${PAINT}void main(){vec3 N=normalize(n);float a=atan(o.z,o.x);vec2 uv=mix(vec2(a*.318*2.,o.y*1.1),o.xz*.7,smoothstep(.75,.95,o.y));vec3 br=texture2D(froth,uv*.62).rgb;
        vec4 c1=texture2D(cells,uv),c2=texture2D(cells,uv*2.3+.3);N=normalize(N+vec3(c1.b-.5,c1.r*.4-.2,c2.b-.5)*.55);
        float l=.5+.5*dot(N,normalize(vec3(-.45,.75,.6)));vec3 c=mix(vec3(.72,.42,.16),vec3(1.,.94,.80),smoothstep(.15,.85,l));
        c*=.90+.10*smoothstep(0.,.25,c2.g)+.05*(1.-c2.a);c*=mix(vec3(1.),br*1.22,.75);c=mix(c*vec3(.96,.72,.42),c,smoothstep(0.,.25,o.y));gl_FragColor=vec4(c,1.);${OUT}gl_FragColor.rgb=oil(gl_FragColor.rgb,vec3(o.x,o.y+1.5,o.z),.10+.62*(.5+.5*dot(N,vec3(-.70,.25,.67))));}`,
    }));
    this.foam.renderOrder = 11;
    this.shade = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 4.2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...PREMUL, uniforms: this.u, vertexShader: VTX,
      fragmentShader: `${VN}uniform float lvl;uniform sampler2D cells;void main(){vec2 p=o.xz;float d=length(p/vec2(1.02,1.02));float a=.72*smoothstep(1.9,.8,d);vec2 q=p-vec2(.55,.55);float g=smoothstep(1.5,.1,length(q*vec2(.75,1.1)));g*=.45+1.1*pow(texture2D(cells,p*.16).b,2.)*2.;
        vec3 c=vec3(1.,.50,.08)*g*.13*smoothstep(0.,1.4,lvl);gl_FragColor=vec4(c,a);${OUT}}` }));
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
    fragmentShader: `uniform float t;${VN}${STUDIO}void main(){vec3 N=normalize(n),V=normalize(cameraPosition-w);float nv=max(dot(N,V),0.);vec3 c=mix(vec3(.55,.18,.01),vec3(1.,.62,.10),nv)+studio(reflect(-V,N))*.10;c*=.86+.22*sin(o.y*7.+o.x*30.+t*4.);gl_FragColor=vec4(c,1.);${OUT}gl_FragColor.rgb*=vec3(.98,.76,.46);}`,
  }));
  m.renderOrder = 7; m.userData.u = u; return m;
}
