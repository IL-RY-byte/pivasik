// Сцена: збірка, розкладка під екран, покадрове життя.
import * as THREE from '../vendor/three.js';
import { clamp, lerp, damp, smooth, easeInOut, rand, reduced, touch } from './util.js';
import { bakeCells, bakeFoam, makeBackdrop, makeFoamWipe, makeBubbles, makeBell, Splash, Mug, makeStream } from './liquid.js';
import { Painter, bakeCracks, makeCuts } from './paint.js';
import * as P from './props.js';

const $ = (id) => document.getElementById(id);
const H = 10, FOV = 30, D = H / 2 / Math.tan(FOV * Math.PI / 360);
const PROPS = [['aBarrel', 'purity', 'barrel', 'god', [.10, .16, -.10]], ['aHop', 'hops', 'hop', 'adam', [-.16, .02, .10]], ['aStele', 'law', 'stele', 'god', [.17, .30, .14]], ['aTablet', 'ninkasi', 'tablet', 'adam', [-.20, .26, -.16]], ['aMortar', 'cave', 'mortar', 'god', [.10, .26, .20]], ['aKylix', 'plato', 'kylix']]; // [рамка, розділ, річ, чия рука, де торкається й нахил]

export class Stage {
  constructor(snd) {
    this.snd = snd;
    this.S = { act: 'load', t: 0, hold: false, flow: 0, level: 0, foam: 0, wipe: 0, clink: 0, clinkT: -9, drag: 0, cheer: 0, shake: 0 };
    this.ptr = { x: 99, y: 99, nx: 0, ny: 0, on: false };
    this.rects = {}; this.quality = touch ? 2 : 0; this.slow = 0; this.frames = 0; this.y = 0;
    this.secs = [...document.querySelectorAll('section')]; this.onFull = () => {};
  }

  makeEnv() { // паб: тепла лампа згори, вікно ліворуч, пляшки навколо
    const s = new THREE.Scene(), panel = (w, h, x, y, z, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    s.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;void main(){vec3 c=mix(vec3(.10,.045,.02),vec3(.42,.27,.13),smoothstep(-.6,.8,p.y));gl_FragColor=vec4(c,1.);}' })));
    panel(8, 6, -8, 9, 9, '#ffe2b0', 8); panel(2.4, 11, -14, 2, 5, '#fff6e6', 8); panel(2, 10, 14, 1, 3, '#ffb45a', 6); panel(12, 2, 2, 14, -3, '#ffd08a', 7); panel(9, 4, 4, -9, 9, '#e8821a', 1.3); panel(1, 1, 5, 5, 13, '#fff', 12);
    const p = new THREE.PMREMGenerator(this.renderer), r = p.fromScene(s, .015).texture; p.dispose(); return r;
  }

  async build() {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false, powerPreference: 'high-performance' });
    r.toneMapping = THREE.NeutralToneMapping;
    const scene = this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(FOV, 1, 1, 60); this.cam.position.z = D;
    scene.environment = this.makeEnv(); scene.environmentIntensity = .9;
    const cells = this.cells = bakeCells(r); P.wall.cells.value = cells;
    const froth = bakeFoam(touch ? 768 : 1024), back = this.back = makeBackdrop(cells, froth, bakeCracks(touch ? 768 : 1024)); this.bu = back.userData.u; scene.add(back);
    this.wipe = makeFoamWipe(cells, this.bu); scene.add(this.wipe);
    this.paint = new Painter(this.bu, touch, touch ? 0 : 4);
    const sun = new THREE.DirectionalLight('#ffe6bd', 1.5); sun.position.set(-4, 9, 8); scene.add(sun, sun.target);
    this.bub = makeBubbles(touch ? 300 : 760); this.bell = makeBell(150); this.splash = new Splash(touch ? 220 : 420); scene.add(this.bub, this.bell, this.splash.mesh);
    this.mine = new Mug(cells, froth, touch); this.yours = new Mug(cells, froth, touch); this.gift = new Mug(cells, froth, touch); this.gift.set(.97, .95); this.giftY = 1; this.giftV = 0; scene.add(this.gift.group, this.mine.group, this.yours.group, this.mine.shade, this.yours.shade);
    this.tap = P.tap(); this.stream = makeStream(); this.counter = P.counter(); scene.add(this.tap, this.stream, this.counter);
    const [cuts] = await Promise.all([makeCuts(), document.fonts.load('40px Oi', '1516'), document.fonts.load('40px Oi', 'До')]);
    const cut = (n) => { const m = cuts[n]?.(); if (m) { scene.add(m); this.cuts.push(m); } return m; }; this.cuts = [];
    this.props = PROPS.map(([art, sec, make, who, hold], i) => { const g = P[make](); scene.add(g); return { g, hand: who && cut(who), hold, art, sec, i, spin: 0, v: 0, y: 1, vy: 0, live: false, s: 1, ...g.userData }; });
    this.hands = cuts.adam && cuts.god ? [cut('adam'), cut('god'), cut('adam'), cut('god')] : []; this.press = cut('god'); this.athens = cut('athens'); this.hera = cut('heraclitus'); this.epi = cut('epicurus');
    this.resize();
    addEventListener('resize', () => { if (innerWidth === this.vw && ($('lvh').clientHeight || innerHeight) === this.vh) this.measure(); else this.resize(); });
    new ResizeObserver(() => this.measure()).observe($('page'));
    // прогріти всі шейдери й текстури, щоб не смикалося під час занурення
    scene.traverse((o) => { o.frustumCulled0 = o.frustumCulled; o.frustumCulled = false; }); this.wipe.visible = true; for (const h of this.cuts) h.visible = true; this.mine.shade.visible = this.yours.shade.visible = true; this.mine.set(.5, .5); this.yours.set(1, 1);
    this.paint.render(r, scene, this.cam); scene.traverse((o) => { o.frustumCulled = o.frustumCulled0; }); this.wipe.visible = false;
  }

  // ── розкладка ──
  resize() {
    const vw = this.vw = innerWidth, vh = this.vh = $('lvh').clientHeight || innerHeight, m = this.over = Math.round(vh * .12), ch = this.ch = vh + 2 * m;
    this.W = H * vw / vh; this.portrait = vw / vh < .8;
    const q = this.quality, pr = devicePixelRatio > 1.3 ? Math.min(devicePixelRatio, [2, 1.7, 1.4, 1.15, .9][q]) : devicePixelRatio * [1, 1, 1, .8, .7][q];
    this.renderer.setPixelRatio(pr); this.renderer.setSize(vw, ch); this.paint.setSize(Math.floor(vw * pr), Math.floor(ch * pr)); this.cam.aspect = vw / vh; this.cam.setViewOffset(vw, vh, 0, -m, vw, ch);
    const b = this.bu; b.res.value.set(Math.floor(vw * pr), Math.floor(ch * pr)); b.off.value = m; b.dpr.value = pr; this.bub.userData.u.view.value.set(this.W, H);
    this.ms = this.portrait ? Math.min(1.34, this.W * .285) : 1.62; this.barY = this.portrait ? -2.75 : -3.75;
    this.measure();
  }
  measure() {
    const y = scrollY, R = this.rects;
    for (const s of this.secs) { const r = s.getBoundingClientRect(); R[s.id] = { top: r.top + y, h: r.height }; }
    for (const e of document.querySelectorAll('.art,#table')) { const r = e.getBoundingClientRect(); R[e.id] = { x: r.left + r.width / 2, y: r.top + y + r.height / 2, w: r.width, h: r.height, top: r.top + y }; }
    const f = this.foamY = R.hero.top + R.hero.h, e = this.botY = R.touch.top + this.vh * .09, span = e - f;
    this.kg = (R.purity.top - f - this.vh * .22) / span; this.bu.kg.value = this.kg; this.bu.kw.value = this.vh * .5 / span;
    const p = (k) => `${Math.round(f + span * k)}px`;
    if (this.S.act === 'page') $('stage').style.background = `linear-gradient(#e6d3ab ${f}px,#dfa944 ${f}px,#c98a2c ${p(this.kg)},#7d4118 ${p(this.kg + .07)},#472411 ${p(.8)},#2b150a ${e}px,#b5b2a6 ${e}px)`;
  }
  ndcY(cy) { return 1 - (cy + this.over) / this.ch * 2; }
  wx(px) { return (px / this.vw - .5) * this.W; }
  wy(py) { return (.5 - py / this.vh) * H; }
  seen(r, m = 160) { return r.top - this.y < this.vh + m && r.top + r.h - this.y > -m; }
  depth() { return clamp((this.y + this.vh / 2 - this.foamY) / (this.botY - this.foamY)); }

  // ── дотики ──
  pick(cx, cy, reach = 0) { // що під пальцем
    const ray = this.ray ||= new THREE.Raycaster(), v = this.tmp ||= new THREE.Vector3(); ray.setFromCamera({ x: cx / this.vw * 2 - 1, y: this.ndcY(cy) }, this.cam);
    for (const p of this.props) { if (!p.g.visible) continue; if (ray.intersectObject(p.g, true)[0]) return p; if (reach) { v.copy(p.g.position).project(this.cam); if (Math.hypot((v.x + 1) / 2 * this.vw - cx, (1 - v.y) / 2 * this.ch - this.over - cy) < p.px * .34 + reach) return p; } }
    return null;
  }
  poke(p, dir) { p.v += dir * 5.5; p.vy -= 2.2; this.splash.fizz(p.g.position.x, p.g.position.y, touch ? 20 : 36, p.s * p.size * .32); this.snd.knock(p.knock); this.snd.fizz(5); }

  // ── кадр ──
  frame(raw) {
    const dt = Math.min(raw, .04), { S } = this, page = S.act === 'page'; this.y = page ? scrollY : 0; S.t += dt;
    this.renderer.domElement.style.transform = `translate3d(0,${this.y - this.over}px,0)`; this.tune(raw);
    const t = S.t, u = this.bu, y0 = this.y, { vh } = this;
    u.t.value = t; u.sy.value = y0; this.splash.u.t.value = t;
    u.yFoam.value = page ? this.foamY - y0 : -1e5; u.yBot.value = page ? this.botY - y0 : -1e5;
    S.cheer = damp(S.cheer, 0, 1.6, dt); u.cheer.value = S.cheer;
    if (page) this.pageFrame(dt, t, y0); else this.introFrame(dt, t);
    const b = this.bub.userData.u; b.t.value = reduced ? t * .3 : t; b.scroll.value = y0 / vh * H; b.top.value = this.wy(u.yFoam.value) + .1; b.bot.value = this.wy(u.yBot.value);
    this.bub.visible = page && b.top.value > -H * .65 && b.bot.value < H * .65; b.amt.value = damp(b.amt.value, page && this.seen(this.rects.bubbles, -vh * .2) ? 1 : lerp(.62, .38, this.depth()), 2, dt);
    S.shake = damp(S.shake, 0, 6, dt); const k = reduced ? 0 : S.shake * .12; this.cam.position.set(rand(-k, k), rand(-k, k), D);
    this.paint.u.froth.value = this.wipe.visible ? smooth(.3, .9, S.wipe) : 0; this.paint.render(this.renderer, this.scene, this.cam);
  }
  tune(raw) {
    if (++this.frames < 60 || raw > .3) return; this.slow = damp(this.slow || raw, raw, 1.2, raw);
    if (this.slow > (this.quality < 3 ? .0215 : .036) && this.quality < 4) { this.quality++; this.slow = 0; this.frames = 0; this.resize(); }
  }

  introFrame(dt, t) {
    const { S, mine, yours, tap, stream, snd, ms } = this, full = S.act === 'full' || S.act === 'dive';
    for (const p of this.props) p.g.visible = false; for (const h of this.cuts) h.visible = false; this.bell.visible = this.gift.group.visible = false; this.bell.visible = this.yours.group.visible = false;
    this.counter.visible = tap.visible = mine.group.visible = true;
    this.splash.u.low.value = this.barY - .25; const x = this.portrait ? -.28 * ms : -.25; this.counter.position.set(0, this.barY, 0);
    mine.shade.visible = true; yours.shade.visible = false; mine.shade.position.set(x, this.barY + .012, -.5); mine.shade.scale.setScalar(ms); mine.group.position.set(x, this.barY + .03, -.5); mine.group.scale.setScalar(ms); mine.group.rotation.set(.10, -.35 + this.ptr.nx * .12, 0);
    const ts = ms * (this.portrait ? .58 : .84), ny = this.barY + ms * 2.9; tap.scale.setScalar(ts); tap.position.set(x, ny, -.5);
    S.flow = damp(S.flow, (S.act === 'pour' && S.hold) || full ? 1 : 0, 9, dt); const lv = tap.userData.lever, hp = this.press; lv.rotation.x = -.10; lv.rotation.z = -.10 + S.flow * .62;
    if (hp) { // Божий палець тисне на кран; поки не лиєш, між ними той самий проміжок
      const a = lv.rotation.z, gap = this.gap = damp(this.gap ?? 2.2, S.act === 'load' ? 2.2 : S.hold || full ? 0 : .42 + Math.sin(t * 1.3) * .05, S.hold ? 16 : 5, dt), w = this.portrait ? Math.max(this.W * .95, ms * 3) : Math.max(this.W * .60, ms * 3.6);
      hp.visible = true; hp.scale.setScalar(w); hp.rotation.z = (this.portrait ? -.10 : -.27) + S.flow * .05 + Math.sin(t * .8) * .006; hp.position.set(x + ts * (.15 - Math.sin(a) * 1.22) + gap, ny + ts * (.74 + Math.cos(a) * 1.22) + gap * .12, -.2);
    }
    if (S.act === 'pour') {
      S.level = clamp(S.level + S.flow * dt * .2); S.foam = damp(S.foam, S.flow > .1 ? .30 + S.level * .62 : .24 * smooth(0, .12, S.level), S.flow > .1 ? 2.4 : .35, dt);
      $('pour').style.setProperty('--p', S.level); if (S.level >= .9) this.onFull();
    } else if (full) { S.level = damp(S.level, .97, 3, dt); S.foam = damp(S.foam, 1.12, 3, dt); }
    mine.set(S.level, S.foam); mine.u.t.value = t; mine.u.fz.value = 1 + S.flow;
    snd.pour(S.act === 'load' ? 0 : S.flow * (S.act === 'dive' ? .6 : 1), S.level);
    const top = this.barY + ms * (mine.top + S.foam * .5) - .05, len = Math.max(.01, ny - top); // струмінь падає з прискоренням
    this.len = S.flow > .05 ? Math.min(len, (this.len || 0) + dt * 22) : 0; stream.visible = S.flow > .05; stream.position.set(x, ny + .03, -.5); stream.scale.set(ts * (.5 + .5 * S.flow), Math.max(.01, this.len), ts * (.5 + .5 * S.flow)); stream.userData.u.t.value = t;
    if (S.flow > .5 && Math.random() < .25 && S.act === 'pour') this.splash.drops(x, top + .1, 1, 1.6);
    const c = this.wipe.userData.u.ctr.value, my = this.barY + ms * 2.35; c.set(.5 + x / this.W, .5 - my / H); this.bu.lamp.value.set(.5, .34);
    if (full && !reduced && Math.random() < .5) this.splash.drops(x, my, 2, 5);
    this.wipe.visible = S.act === 'dive'; if (S.act === 'dive') { S.wipe = Math.min(1.5, S.wipe + dt * (.16 + S.wipe * 2.1)); this.wipe.userData.u.rad.value = S.wipe; }
  }

  pageFrame(dt, t, y0) {
    const { S, rects: R, vw, vh, W, mine, yours, ptr, splash } = this; if (this.press) this.press.visible = false; if (this.athens) this.athens.visible = false;
    this.wipe.visible = this.tap.visible = this.stream.visible = false;
    if (this.poured) { this.snd.pour(0, 1); this.poured = false; splash.u.low.value = -99; for (let i = 0; i < splash.n; i++) splash.p.setW(i, -99); splash.p.needsUpdate = true; }
    // речі пірнають, коли доходить їхня черга
    for (const p of this.props) {
      const r = R[p.art]; p.g.visible = this.seen(R[p.sec], 260) && y0 + vh > R[p.sec].top + vh * .12; if (p.hand) p.hand.visible = false; if (!p.g.visible) { if (y0 + vh < R[p.sec].top) p.live = false; continue; }
      let fit = Math.min(r.h / vh * H * .94 / p.size, r.w / vw * W * .92 / p.size), x = this.wx(r.x), y = this.wy(r.y - y0); const pl = !p.hand && p.art === 'aKylix' && this.athens;
      if (p.hand) { fit *= .86; x -= Math.sign(p.hold[0]) * .05 * W * (this.portrait ? 1 : .6); }
      if (pl) { // Платон крутить кілік на пальці
        const bh = r.h / vh * H, w = Math.min(bh / 1.04, r.w / vw * W / 1.14), left = x - w * .43, bot = y - bh * .5; pl.visible = this.seen(R[p.sec], 60); pl.scale.setScalar(w); pl.position.set(left + w * .5, bot, 0); fit = w * .42 / 3.5; x = left + w * .052; y = bot + w * (pl.userData.r - .088) + fit * .82;
      }
      p.s = fit; p.px = p.size * fit / H * vh;
      if (!p.live && r.y - y0 < vh * .86) { p.live = true; p.y = reduced ? 0 : 1; p.vy = 0; p.v = reduced ? 0 : 3.5; this.snd.plunge(.8); }
      if (!p.live) { p.g.visible = false; continue; }
      p.vy += (-p.y * 15 - p.vy * 4.6) * dt; p.y += p.vy * dt; p.v += (Math.round(p.spin / 6.2832) * 6.2832 - p.spin) * 2.2 * dt; p.v = damp(p.v, 0, 1.9, dt); p.spin += p.v * dt;
      if (Math.abs(p.vy) > .7 && Math.random() < .6) splash.fizz(x + rand(-.4, .4) * fit * p.size, y + p.y * 7 + .4 * fit, 3, .3);
      const k = (r.y - y0) / vh - .5, [rx, ry] = p.tilt; p.g.scale.setScalar(fit);
      if (pl) { p.turn = (p.turn || 0) + dt * 1.3; p.g.position.set(x, y + p.y * 7, 0); p.g.rotation.set(.16 + Math.sin(t * 1.7) * .03, p.turn + p.spin, Math.sin(t * 2.1) * .05 + p.y * .7); continue; }
      const hd = p.hand; if (hd) { const [hx, hy, ha] = p.hold, sd = Math.sign(hx), w = Math.max(W * (this.portrait ? .74 : .40), p.size * fit * .95), far = reduced ? 0 : (p.y * 1.5 + smooth(.55, 1.05, (r.y - y0) / vh) * .5) * W * .22 + Math.sin(t * .8 + p.i) * .05; hd.visible = true; hd.scale.setScalar(w); hd.rotation.z = ha + Math.sin(t * .6 + p.i) * .012 - p.v * .010; hd.position.set(x + hx * p.size * fit + sd * Math.max(0, far), y + hy * p.size * fit + Math.sin(t * .9 + p.i) * .10, 0); }
      p.g.position.set(x, y + p.y * 7 + Math.sin(t * .9 + p.i) * .10, 0);
      p.g.rotation.set(rx + Math.sin(t * .7 + p.i * 2) * .06 - k * .45 + (ptr.on ? -ptr.ny * .12 : 0), ry + p.spin + Math.sin(t * .5 + p.i) * .16 + k * .7 + ptr.nx * .25, Math.sin(t * .6 + p.i * 3) * .06 + p.y * .7);
    }
    // крива Госсета
    const br = R.aBell, bu = this.bell.userData.u; this.bell.visible = this.seen(R.gosset, 0);
    if (this.bell.visible) {
      const s = Math.min(br.w / vw * W * .5, br.h / vh * H * .56), bx = this.wx(br.x), by = this.wy(br.y - y0) - s * .05; this.bell.position.set(bx, by, 0); this.bell.scale.setScalar(s); bu.t.value = t;
      bu.go.value = damp(bu.go.value, br.y - y0 < vh * .82 ? 1 : 0, .95, dt); bu.poke.value.set((ptr.x - bx) / s, (ptr.y - by) / s, damp(bu.poke.value.z, ptr.on ? 1 : 0, 6, dt));
    }
    this.touchFrame(dt, t, y0);
    // золотий пльзенський, а внизу два кухлі на стійці
    const pm = R.aMug, tb = R.table, atEnd = this.seen(R.end, 100); mine.u.t.value = yours.u.t.value = t; mine.u.fz.value = 1;
    this.counter.visible = mine.shade.visible = yours.shade.visible = atEnd; yours.group.visible = atEnd; mine.group.visible = atEnd || this.seen(R.pilsner, 100); this.company(t, y0, dt);
    if (!atEnd && this.hands[2]) this.hands[2].visible = this.hands[3].visible = false;
    if (atEnd) {
      const floor = this.wy(tb.top + tb.h * .95 - y0), s = Math.min(tb.h / vh * H * .80 / 3.1, W * .95 / 6.4); this.counter.position.y = floor; splash.u.low.value = floor - .25; this.ts = s;
      this.bu.lamp.value.set(.5, (tb.top + tb.h * .35 - y0) / vh);
      const a = t - S.clinkT, hit = a < .26 ? easeInOut(a / .26) : Math.max(0, 1 - easeInOut((a - .34) / .9)); let k = Math.max(S.drag, a < 1.4 ? hit : 0); S.k = damp(S.k || 0, k, a < 1.4 ? 60 : 14, dt); k = S.k;
      if (S.boomAt && t > S.boomAt) { S.boomAt = 0; this.boom(floor + s * 2.6, s); }
      const rest = 1.72, dx = lerp(rest, 1.235, k) * s, lift = Math.sin(k * Math.PI / 2) * .42 * s, sway = this.ready ? 0 : Math.max(0, Math.sin(t * 2.4)) * .05;
      mine.group.scale.setScalar(s); yours.group.scale.setScalar(s); mine.set(.97, .95); yours.set(.97, .95);
      mine.group.position.set(dx - sway * s, floor + lift + sway * s * .5, .2); yours.group.position.set(-dx + sway * s, floor + lift + sway * s * .5, .2);
      mine.group.rotation.set(.10, -.30, k * .15 + sway); yours.group.rotation.set(.10, Math.PI + .30, 0); yours.group.rotation.z = -k * .15 - sway; yours.group.rotation.x = -.10; for (const m of [mine, yours]) { m.shade.position.set(m.group.position.x, floor + .012, .2); m.shade.scale.setScalar(s); }
      const [, , ha, hg] = this.hands; if (ha) { // на широкому екрані кухлі тримають ті самі руки
        const w = Math.max(W * .52, 5.2 * s), hx = dx - sway * s + 1.36 * s, hy = floor + lift + sway * s * .5 + 1.12 * s; ha.visible = hg.visible = !this.portrait; ha.scale.setScalar(w); hg.scale.setScalar(w);
        ha.position.set(-hx, hy, .2); hg.position.set(hx, hy, .2); ha.rotation.z = -.05 - k * .10 + Math.sin(t * .8) * .008; hg.rotation.z = .06 + k * .10 + Math.sin(t * .7 + 1) * .008;
      }
    } else if (this.seen(R.pilsner, 100)) {
      const s = Math.min(pm.h / vh * H * .86 / 2.9, pm.w / vw * W * .9 / 2.75), sp = this.mugSpin = damp(this.mugSpin || 0, 0, 1.2, dt);
      mine.set(1, 1); mine.group.scale.setScalar(s); mine.group.position.set(this.wx(pm.x) - .34 * s, this.wy(pm.y - y0) - 1.45 * s + Math.sin(t * .9) * .08, 0); mine.group.rotation.set(.16, -.45 + Math.sin(t * .5) * .22 + ptr.nx * .25 + sp, Math.sin(t * .7) * .04);
    }
  }
  // Геракліт п’є сам, Епікур знає, з ким: обидва з «Афінської школи», а кухлі вже наші
  company(t, y0, dt) {
    const { rects: R, vw, vh, W, mine, yours } = this; this.soloSpin = damp(this.soloSpin || 0, 0, 1.4, dt);
    for (const [pic, art, mug, u, v, h, rot] of [[this.hera, 'aHera', mine, .90, .44, .23, .25], [this.epi, 'aEpi', yours, .17, .60, .37, -.18]]) {
      if (!pic) continue; const r = R[art], on = pic.visible = this.seen(r, 40); if (!on) continue;
      const q = pic.userData.r, w = Math.min(r.h / vh * H / q * .98, r.w / vw * W * .94), x = this.wx(r.x), bot = this.wy(r.y - y0) - w * q * .5, s = w * q * h / 3.05, g = mug.group; pic.scale.setScalar(w); pic.position.set(x, bot, 0); pic.rotation.z = Math.sin(t * .5) * .004;
      g.visible = true; mug.set(.97, .95); mug.u.t.value = t; g.scale.setScalar(s); g.position.set(x + (u - .5) * w, bot + (1 - v) * w * q, .1); g.rotation.set(.14, rot + this.soloSpin, 0);
    }
  }
  // Створення: руки тягнуться одна до одної, а в проміжок стає кухоль
  touchFrame(dt, t, y0) {
    const { rects: R, vw, vh, W, gift, splash, ptr } = this, r = R.aTouch, on = this.seen(r, 60), [ha, hg] = this.hands; gift.group.visible = on; if (ha) ha.visible = hg.visible = on; if (!on) { if (y0 + vh < r.top) { this.giftIn = false; this.giftY = 1; this.giftV = 0; } return; }
    const pos = (r.y - y0) / vh, s = Math.min(W * (this.portrait ? .145 : .118), r.h / vh * H * .30, 1.55), w = Math.max(W * .66, 8.2 * s), x0 = -.12 * s, y = this.wy(r.y - y0);
    if (!this.giftIn && pos < .66) { this.giftIn = true; this.giftV = 0; this.giftHit = false; if (reduced) this.giftY = 0; }
    if (this.giftIn) { this.giftV += (-this.giftY * 60 - this.giftV * 7) * dt; this.giftY += this.giftV * dt; if (!this.giftHit && this.giftY < .02) { this.giftHit = true; this.snd.clink(); splash.u.low.value = -99; splash.drops(x0, y + 1.2 * s, touch ? 40 : 90, 4 * Math.max(.6, s)); } }
    const far = reduced ? 0 : smooth(.52, 1.15, pos) * W * .16 + (this.giftIn ? 0 : .05 * s), br = Math.sin(t * .9) * .035 * s, jolt = -this.giftV * .012;
    this.giftSpin = damp(this.giftSpin || 0, 0, 1.6, dt); gift.u.t.value = t; gift.group.scale.setScalar(s); gift.group.position.set(x0, y - 1.2 * s + this.giftY * 6.5 + Math.sin(t * 1.1) * .03, 0); gift.group.rotation.set(.12, -.26 + ptr.nx * .12 + this.giftSpin, this.giftY * .5 + Math.sin(t * .8) * .02);
    if (ha) { ha.scale.setScalar(w); hg.scale.setScalar(w); ha.position.set(x0 - 1.06 * s - far + br, y + .18 * s, 0); hg.position.set(x0 + 1.22 * s + far - br, y - .02 * s, 0); ha.rotation.z = -.03 + jolt + Math.sin(t * .6) * .01; hg.rotation.z = .02 - jolt + Math.sin(t * .7 + 2) * .01; }
  }
  clink() { const { S } = this; if (S.t - S.clinkT < .5) return false; S.clinkT = S.t; S.boomAt = S.t + .25; this.ready = true; return true; }
  boom(y, s) { const { S, snd } = this; snd.clink(); navigator.vibrate?.([30, 30, 60]); S.cheer = 1.4; S.shake = 1; this.splash.drops(0, y, touch ? 130 : 300, 6 * Math.max(.7, s)); for (const d of [-1, 1]) this.splash.fizz(d * s, y, 14, s * .6); this.onClink?.(); }
}
