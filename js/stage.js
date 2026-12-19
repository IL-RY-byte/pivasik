// Сцена: усе, що рухається поверх розписаної сторінки. Канва прозора, тла й картинки малює звичайний HTML.
import * as THREE from '../vendor/three.js';
import { clamp, lerp, damp, smooth, easeInOut, rand, reduced, touch } from './util.js';
import { bakeCells, bakePack, makeFoamWipe, makeBubbles, makeBell, Splash, Mug, makeStream } from './liquid.js';
import * as P from './props.js';

const $ = (id) => document.getElementById(id);
const H = 10, FOV = 30, D = H / 2 / Math.tan(FOV * Math.PI / 360);

export class Stage {
  constructor(snd) {
    this.snd = snd;
    this.S = { act: 'load', t: 0, hold: false, flow: 0, level: 0, foam: 0, wipe: 0, clinkT: -9, drag: 0, shake: 0 };
    this.ptr = { x: 99, y: 99, nx: 0, ny: 0, on: false };
    this.rects = {}; this.quality = 0; this.slow = 0; this.frames = 0; this.y = 0; this.gap = 0; this.gapV = 0;
    this.secs = [...document.querySelectorAll('section')]; this.onFull = () => {};
  }

  makeEnv() { // тепле світло згори, небо ліворуч
    const s = new THREE.Scene(), panel = (w, h, x, y, z, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    s.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;void main(){vec3 c=mix(vec3(.34,.24,.14),vec3(.44,.52,.54),smoothstep(-.3,.7,p.y));gl_FragColor=vec4(c,1.);}' })));
    panel(8, 6, -8, 9, 9, '#ffe9c8', 8); panel(2.4, 11, -14, 2, 5, '#f4fbff', 8); panel(2, 10, 14, 1, 3, '#ffcf8a', 5); panel(9, 4, 4, -9, 9, '#e8a24a', .9);
    const p = new THREE.PMREMGenerator(this.renderer), r = p.fromScene(s, .02).texture; p.dispose(); return r;
  }

  async build() {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: $('gl'), alpha: true, antialias: true, powerPreference: 'high-performance' });
    r.setClearColor(0, 0); r.toneMapping = THREE.NeutralToneMapping;
    const scene = this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(FOV, 1, 1, 60); this.cam.position.z = D;
    scene.environment = this.makeEnv(); scene.environmentIntensity = .75;
    const cells = bakeCells(r), sun = new THREE.DirectionalLight('#ffe2b0', 2); sun.position.set(-5, 8, 8); scene.add(sun, sun.target);
    this.sun = sun; const fonts = ['ДО', '1516'].map((x) => document.fonts.load('40px Forum', x));
    const [froth, rig, ledge] = await Promise.all([P.picture('g-foam.webp'), P.amphora(), P.ledge(), ...fonts]);
    this.bu = { res: { value: new THREE.Vector2(1, 1) }, off: { value: 0 }, dpr: { value: 1 }, t: { value: 0 }, sy: { value: 0 }, froth: { value: froth } };
    this.wipe = makeFoamWipe(cells, this.bu, bakePack(r)); scene.add(this.wipe);
    this.bub = makeBubbles(touch ? 240 : 520); this.bell = makeBell(150); this.splash = new Splash(touch ? 220 : 420); scene.add(this.bub, this.bell, this.splash.mesh);
    this.mine = new Mug(cells, froth, touch); this.yours = new Mug(cells, froth, touch); this.gift = new Mug(cells, froth, touch); this.gift.set(.97, .95); this.giftY = 1; this.giftV = 0; scene.add(this.gift.group, this.mine.group, this.yours.group, this.mine.shade, this.yours.shade);
    this.rig = rig; this.ledge = ledge; this.stream = makeStream(); scene.add(rig, ledge, this.stream);
    this.resize();
    addEventListener('resize', () => { if (innerWidth === this.vw && ($('lvh').clientHeight || innerHeight) === this.vh) this.measure(); else this.resize(); });
    new ResizeObserver(() => this.measure()).observe($('page'));
    // прогріти всі шейдери й текстури, щоб не смикалося під час занурення
    scene.traverse((o) => { o.frustumCulled0 = o.frustumCulled; o.frustumCulled = false; }); this.wipe.visible = this.mine.shade.visible = this.yours.shade.visible = true; this.mine.set(.5, .5); this.yours.set(1, 1);
    r.render(scene, this.cam); scene.traverse((o) => { o.frustumCulled = o.frustumCulled0; }); this.wipe.visible = false;
  }

  // ── розкладка ──
  resize() {
    const vw = this.vw = innerWidth, vh = this.vh = $('lvh').clientHeight || innerHeight, m = this.over = Math.round(vh * .12), ch = this.ch = vh + 2 * m;
    this.W = H * vw / vh; this.portrait = vw / vh < .8;
    const pr = Math.min(devicePixelRatio, touch ? [2, 1.6, 1.25, 1][this.quality] : [2, 1.5, 1.1, .85][this.quality]);
    this.renderer.setPixelRatio(pr); this.renderer.setSize(vw, ch); this.cam.aspect = vw / vh; this.cam.setViewOffset(vw, vh, 0, -m, vw, ch);
    const b = this.bu; b.res.value.set(Math.floor(vw * pr), Math.floor(ch * pr)); b.off.value = m; b.dpr.value = pr; this.bub.userData.u.view.value.set(this.W, H);
    this.ms = this.portrait ? Math.min(1.14, this.W * .232) : Math.min(1.27, this.W * .105); this.barY = this.portrait ? -1.85 : -2.55; for (const o of this.rig.userData.wide) o.visible = !this.portrait; for (const o of this.rig.userData.tall) o.visible = this.portrait;
    const sill = Math.round((.5 - (this.barY - .72) * D / (D - 1.9) / H) * vh); document.body.style.setProperty('--sill', sill + 'px'); document.body.style.setProperty('--lvh', vh + 'px'); this.wipe.userData.u.hole.value.set(.5, this.portrait ? .56 : .60); this.wipe.userData.u.holeR.value.set(this.portrait ? .50 : .455, this.portrait ? .42 : .47);
    this.measure();
  }
  measure() {
    const y = scrollY, R = this.rects;
    for (const s of this.secs) { const r = s.getBoundingClientRect(); R[s.id] = { top: r.top + y, h: r.height }; }
    for (const e of document.querySelectorAll('.art,#table,#aBell')) { const r = e.getBoundingClientRect(); R[e.id] = { x: r.left + r.width / 2, y: r.top + y + r.height / 2, w: r.width, h: r.height, top: r.top + y }; }
    this.foamY = R.hero.top + R.hero.h; this.botY = R.touch.top; this.halfW = [$('hA').offsetWidth, $('hG').offsetWidth]; this.gapWas = NaN;
  }
  ndcY(cy) { return 1 - (cy + this.over) / this.ch * 2; }
  wx(px) { return (px / this.vw - .5) * this.W; }
  wy(py) { return (.5 - py / this.vh) * H; }
  seen(r, m = 160) { return r.top - this.y < this.vh + m && r.top + r.h - this.y > -m; }
  depth() { return clamp((this.y + this.vh / 2 - this.foamY) / (this.botY - this.foamY)); }

  // ── кадр ──
  frame(raw) {
    const dt = Math.min(raw, .04), { S } = this, page = S.act === 'page', t = S.t += dt, y0 = this.y = page ? scrollY : 0, u = this.bu;
    this.renderer.domElement.style.transform = `translate3d(0,${y0 - this.over}px,0)`; this.tune(raw);
    u.t.value = t; u.sy.value = y0; this.splash.u.t.value = t;
    if (page) this.pageFrame(dt, t, y0); else if (S.act === 'bye') this.byeFrame(dt, t); else this.introFrame(dt, t);
    const night = this.night = damp(this.night || 0, S.act === 'bye' && !S.backT ? 1 : 0, S.backT ? 5 : 1.1, dt); this.scene.environmentIntensity = lerp(.75, .24, night); this.sun.intensity = lerp(2, .5, night); this.sun.color.setRGB(1, lerp(.76, .80, night), lerp(.43, 1.0, night));
    for (const m of this.ledge.userData.mats) m.color.setRGB(lerp(1, .40, night), lerp(1, .44, night), lerp(1, .74, night)); for (const m of [this.mine, this.yours]) { m.paint.value = page && !this.atEnd ? 0 : 1; m.u.dusk.value = night; }
    const b = this.bub.userData.u; b.t.value = reduced ? t * .3 : t; b.scroll.value = y0 / this.vh * H; b.top.value = page ? this.wy(this.foamY - y0) - .25 : -99; b.bot.value = page ? this.wy(this.botY - y0) : -99;
    this.bub.visible = page && b.top.value > -H * .65 && b.bot.value < H * .65; b.amt.value = damp(b.amt.value, page && this.seen(this.rects.bubbles, -this.vh * .2) ? .9 : lerp(.5, .26, this.depth()), 2, dt);
    S.shake = damp(S.shake, 0, 6, dt); const k = reduced ? 0 : S.shake * .12; this.cam.position.set(rand(-k, k), rand(-k, k), D);
    this.renderer.render(this.scene, this.cam);
  }
  tune(raw) {
    if (++this.frames < 60 || raw > .3) return; this.slow = damp(this.slow || raw, raw, 1.2, raw);
    if (this.slow > .0215 && this.quality < 3) { this.quality++; this.slow = 0; this.frames = 0; this.resize(); }
  }

  introFrame(dt, t) {
    const { S, mine, yours, rig, stream, snd, ms, barY } = this, full = S.act === 'full' || S.act === 'dive';
    this.bell.visible = this.gift.group.visible = yours.group.visible = yours.shade.visible = false; this.ledge.visible = rig.visible = mine.group.visible = mine.shade.visible = true;
    const x = this.portrait ? .24 * ms : .35 * ms, ny = barY + ms * 2.9, ts = ms; this.splash.u.low.value = barY - .25; this.ledge.position.set(0, barY, 0);
    mine.shade.position.set(x, barY + .012, -.2); mine.shade.scale.setScalar(ms); mine.group.position.set(x, barY + .03, -.2); mine.group.scale.setScalar(ms); mine.group.rotation.set(.10, -.35 + this.ptr.nx * .12, 0);
    S.flow = damp(S.flow, (S.act === 'pour' && S.hold) || full ? 1 : 0, 9, dt);
    const on = S.flow, lv = rig.userData.lever; rig.scale.setScalar(ms); rig.position.set(x, ny, -.2); lv.rotation.z = on * .42; lv.scale.y = 1 - on * .16;
    if (S.act === 'pour' && on < .05 && S.level < .88 && t > (this.drip || 2)) { this.drip = t + 1.6 + Math.random() * 1.6; this.splash.drops(x, ny, 1, .25); } // кран підтікає
    if (S.act === 'pour') {
      S.level = clamp(S.level + on * dt * .2); S.foam = damp(S.foam, on > .1 ? .30 + S.level * .62 : .24 * smooth(0, .12, S.level), on > .1 ? 2.4 : .35, dt);
      $('pour').style.setProperty('--p', S.level); if (S.level >= .9) this.onFull();
    } else if (full) { S.level = damp(S.level, .97, 3, dt); S.foam = damp(S.foam, 1.12, 3, dt); }
    mine.set(S.level, S.foam); mine.u.t.value = t; mine.u.fz.value = 1 + on;
    snd.pour(S.act === 'load' ? 0 : on * (S.act === 'dive' ? .6 : 1), S.level);
    const top = barY + ms * (mine.top + S.foam * .5) - .05, len = Math.max(.01, ny - top); // струмінь падає з прискоренням
    this.len = on > .05 ? Math.min(len, (this.len || 0) + dt * 22) : 0; stream.visible = on > .05; stream.position.set(x, ny + .03, -.2); stream.scale.set(ts * 1.05 * (.5 + .5 * on), Math.max(.01, this.len), ts * 1.05 * (.5 + .5 * on)); stream.userData.u.t.value = t;
    if (on > .5 && Math.random() < .25 && S.act === 'pour') this.splash.drops(x, top + .1, 1, 1.6);
    const my = barY + ms * 2.35; this.wipe.userData.u.ctr.value.set(.5 + x / this.W, .5 - my / H);
    if (full && !reduced && Math.random() < .5) this.splash.drops(x, my, 2, 5);
    // кухоль закипає: спершу шапка лізе через вінця, потім пухирі летять в обличчя
    const w = this.wipe.userData.u; this.wipe.visible = full; w.open.value = -1; w.hero.value = 1e5; if (full) { S.wipe = S.act === 'full' ? Math.min(.17, S.wipe + dt * (.10 + S.wipe * 1.4)) : Math.min(1.9, S.wipe + dt * (.10 + S.wipe * 2.5)); w.rad.value = S.wipe - .05; w.zoom.value = clamp((S.wipe - .15) / 1.6); }
  }

  pageFrame(dt, t, y0) {
    const { S, rects: R, vw, vh, W, mine, yours, ptr, splash } = this;
    this.rig.visible = this.stream.visible = false;
    const w = this.wipe.userData.u; this.wipe.visible = y0 < R.hero.h + 60; if (this.wipe.visible) { if (this.poured) this.open = -.5; this.open = this.open === undefined || reduced ? 1 : damp(this.open, 1.01, 2.1, dt); w.open.value = Math.min(1, this.open); w.rad.value = 3; w.zoom.value = damp(w.zoom.value, 1.12, .8, dt); w.hero.value = R.hero.h + 8; w.ctr.value.set(.5, .6); }
    if (this.poured) { this.snd.pour(0, 1); this.poured = false; splash.u.low.value = -99; for (let i = 0; i < splash.n; i++) splash.p.setW(i, -99); splash.p.needsUpdate = true; }
    // крива Госсета
    const br = R.aBell, bu = this.bell.userData.u; this.bell.visible = this.seen(R.gosset, 0);
    if (this.bell.visible) {
      const s = Math.min(br.w / vw * W * .5, br.h / vh * H * .56), bx = this.wx(br.x), by = this.wy(br.y - y0) - s * .05; this.bell.position.set(bx, by, 0); this.bell.scale.setScalar(s); bu.t.value = t;
      bu.go.value = damp(bu.go.value, br.y - y0 < vh * .95 ? 1 : 0, .95, dt); bu.poke.value.set((ptr.x - bx) / s, (ptr.y - by) / s, damp(bu.poke.value.z, ptr.on ? 1 : 0, 6, dt));
    }
    this.touchFrame(dt, t, y0);
    // золотий пльзенський, а внизу два кухлі на мармурі
    const pm = R.aMug, tb = R.table, atEnd = this.atEnd = this.seen(R.end, 100), pils = this.seen(R.pilsner, 100); mine.u.t.value = yours.u.t.value = t; mine.u.fz.value = 1;
    this.ledge.visible = mine.shade.visible = yours.shade.visible = yours.group.visible = atEnd; mine.group.visible = atEnd || pils;
    if (atEnd) {
      const floor = this.wy(tb.top + tb.h - y0) + 1.95, s = Math.min((tb.h / vh * H - 1.95) * .93 / 3.1, W * .95 / 6.4, 1.75); this.ledge.position.y = floor; splash.u.low.value = floor - .25;
      const a = t - S.clinkT, hit = a < .26 ? easeInOut(a / .26) : Math.max(0, 1 - easeInOut((a - .34) / .9)); let k = Math.max(S.drag, a < 1.4 ? hit : 0); S.k = damp(S.k || 0, k, a < 1.4 ? 60 : 14, dt); k = S.k;
      if (S.boomAt && t > S.boomAt) { S.boomAt = 0; this.boom(floor + s * 2.6, s); }
      const dx = lerp(1.72, 1.235, k) * s, lift = Math.sin(k * Math.PI / 2) * .42 * s, sway = this.ready ? 0 : Math.max(0, Math.sin(t * 2.4)) * .05;
      mine.group.scale.setScalar(s); yours.group.scale.setScalar(s); mine.set(.97, .95); yours.set(.97, .95);
      mine.group.position.set(dx - sway * s, floor + lift + sway * s * .5, .2); yours.group.position.set(-dx + sway * s, floor + lift + sway * s * .5, .2);
      mine.group.rotation.set(.10, -.30, k * .15 + sway); yours.group.rotation.set(-.10, Math.PI + .30, -k * .15 - sway); for (const m of [mine, yours]) { m.shade.position.set(m.group.position.x, floor + .012, .2); m.shade.scale.setScalar(s); }
    } else if (pils) {
      const s = Math.min(pm.h / vh * H * .66 / 3, pm.w / vw * W * .62 / 2.75), sp = this.mugSpin = damp(this.mugSpin || 0, 0, 1.2, dt);
      mine.set(1, 1); mine.group.scale.setScalar(s); mine.group.position.set(this.wx(pm.x) - .34 * s, this.wy(pm.y - y0) - 1.4 * s + Math.sin(t * .9) * .06, 0); mine.group.rotation.set(.16, -.45 + Math.sin(t * .5) * .22 + ptr.nx * .25 + sp, Math.sin(t * .7) * .03);
    }
  }
  // Розставання: сутінки, чужий кухоль іде зі столу, а на моєму осідає піна
  byeFrame(dt, t) {
    const { S, mine, yours, W, barY, splash } = this, b = t - S.byeT, s = this.ms * (this.portrait ? .84 : .92), x0 = (this.portrait ? 1.62 : 3.9) * s;
    this.wipe.visible = this.rig.visible = this.stream.visible = this.bell.visible = this.gift.group.visible = this.bub.visible = false; this.ledge.visible = mine.group.visible = yours.group.visible = mine.shade.visible = yours.shade.visible = true; this.ledge.position.set(0, barY, 0); splash.u.low.value = barY - .25;
    const go = easeInOut(clamp((b - 1.5) / 3.4)), a = S.backT ? easeInOut(clamp((t - S.backT) / .75)) : 0, out = W / 2 + 2.6 * s, part = go * (1 - a), hit = 1.235 * s;
    const mx = S.backT ? lerp(this.byeM, hit, a) : lerp(x0, 0, easeInOut(clamp((b - 2.4) / 3.2))), yx = S.backT ? lerp(this.byeY, -hit, a) : -lerp(x0, out, go); if (!S.backT) { this.byeM = mx; this.byeY = yx; }
    const sad = S.backT ? 0 : clamp((b - 2.5) / 9); this.byeFoam = S.backT ? damp(this.byeFoam, .95, 5, dt) : lerp(.95, .16, sad); mine.set(.97, this.byeFoam); yours.set(.97, .95); mine.u.t.value = yours.u.t.value = t; mine.u.fz.value = 1;
    const tilt = Math.sin(clamp((b - 1.5) / 3.4) * Math.PI) * .07 * (1 - a), lift = S.backT ? Math.sin(a * Math.PI / 2) * .42 * s : 0;
    mine.group.scale.setScalar(s); yours.group.scale.setScalar(s); mine.group.position.set(mx, barY + lift, .2); yours.group.position.set(yx, barY + lift, .2); mine.group.rotation.set(.10, -.30, a * .15); yours.group.rotation.set(-.10, Math.PI + .30, -a * .15 + tilt); for (const m of [mine, yours]) { m.shade.position.set(m.group.position.x, barY + .012, .2); m.shade.scale.setScalar(s); }
    if (S.backT && a >= 1 && !this.byeHit) { this.byeHit = true; this.boom(barY + s * 2.6, s); }
  }
  // Створення Адама: фреска рветься навпіл, і в розрив стає кухоль
  touchFrame(dt, t, y0) {
    const { rects: R, vw, vh, W, gift, splash, ptr } = this, r = R.aTouch, on = this.seen(r, 60); gift.group.visible = on; if (!on) { if (y0 + vh < r.top) { this.giftIn = false; this.giftY = 1; this.giftV = this.gap = this.gapV = 0; } return; }
    const pos = (r.y - y0) / vh, s = Math.min(W * (this.portrait ? .165 : .12), r.h / vh * H * .24, 1.6), y = this.wy(r.y - y0) - r.h / vh * H * .06;
    if (!this.giftIn && pos < .68) { this.giftIn = true; this.giftV = 0; this.giftHit = false; this.snd.rip(); if (reduced) { this.giftY = 0; this.gap = 1; } }
    if (this.giftIn) {
      this.gapV += ((1 - this.gap) * 70 - this.gapV * 11) * dt; this.gap += this.gapV * dt; this.giftV += (-this.giftY * 60 - this.giftV * 7) * dt; this.giftY += this.giftV * dt;
      if (!this.giftHit && this.giftY < .02) { this.giftHit = true; this.snd.clink(); splash.u.low.value = -99; splash.drops(0, y + 1.2 * s, touch ? 40 : 90, 4 * Math.max(.6, s)); }
    }
    this.giftSpin = damp(this.giftSpin || 0, 0, 1.6, dt); gift.u.t.value = t; gift.group.scale.setScalar(s); gift.group.position.set(-.30 * s, y - 1.3 * s + this.giftY * 8 + Math.sin(t * 1.1) * .03, 0); gift.group.rotation.set(.12, -.26 + ptr.nx * .12 + this.giftSpin, this.giftY * .5 + Math.sin(t * .8) * .02);
    const g = this.gap * s * 1.12 / W * vw - r.h * .062, k = Math.round(g * 4) / 4; if (k !== this.gapWas) { this.gapWas = k; $('hA').style.transform = `translate3d(${vw / 2 - k - this.halfW[0]}px,0,0) rotate(${-1.6 * this.gap}deg)`; $('hG').style.transform = `translate3d(${vw / 2 + k}px,0,0) rotate(${1.4 * this.gap}deg)`; }
  }
  bye() { const { S } = this; S.act = 'bye'; S.byeT = S.t; S.backT = 0; this.byeHit = false; }
  clink() { const { S } = this; if (S.t - S.clinkT < .5) return false; S.clinkT = S.t; S.boomAt = S.t + .25; this.ready = true; return true; }
  boom(y, s) { const { S, snd } = this; snd.clink(); navigator.vibrate?.([30, 30, 60]); S.shake = 1; this.splash.drops(0, y, touch ? 130 : 300, 6 * Math.max(.7, s)); for (const d of [-1, 1]) this.splash.fizz(d * s, y, 14, s * .6); this.onClink?.(); }
}
