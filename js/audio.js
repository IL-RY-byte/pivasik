// Справжні записи (пиво з крана, піна, цокання, пісня), а поки вони вантажаться або не дійшли, той самий звук синтезується.
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
// «Ох, мій любий Августин», народний віденський вальс: [нота, частки]
const N = { g: 67, C: 72, D: 74, E: 76, F: 77, G: 79, A: 81 };
const parse = (s) => s.split(' ').map((x) => [N[x[0]], +x.slice(1)]);
const A = 'G1.5 A.5 G.5 F.5 E1 C1 C1 D1 g1 g1 E1 C1 C1 G1.5 A.5 G.5 F.5 E1 C1 C1 D1 g1 g1 C3';
const TUNE = parse(`${A} D1 g1 g1 E1 C1 C1 D1 g1 g1 E1 C1 C1 G1.5 A.5 G.5 F.5 E1 C1 C1 D1 g1 g1 C3`);
const AT = []; { let x = 0; for (const [m, l] of TUNE) { AT.push([x, m, l]); x += l; } }
const I = [48, 64, 67, 72], V = [43, 65, 67, 71], BARS = [I, I, V, I, I, I, V, I, V, I, V, I, I, I, V, I], BEAT = 60 / 158;

const FILES = ['pour', 'foam', 'clink'], at = (f) => new URL(`../snd/${f}.mp3?v=3`, import.meta.url).href;
const SONG = .2; // гучність пісні
const LOOP = [1.2, 5.8]; // у pour.mp3 струмінь однаковий у цих двох точках, тож петлі не чути

export class Sound {
  constructor() { this.muted = false; this.on = false; this.depth = 0; this.buf = {}; this.at = 0; }
  async load() { // розкодувати ще до першого дотику, щоб пиво зашуміло одразу
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OC) return; const c = new OC(1, 1, 44100);
    await Promise.all(FILES.map(async (f) => { try { const a = await (await fetch(at(f))).arrayBuffer(); this.buf[f] = await new Promise((ok, no) => { c.decodeAudioData(a, ok, no)?.catch?.(no); }); } catch { } }));
  }
  song() { // пісню не завантажуємо цілком: вона тече потоком
    const a = this.tape = new Audio(); a.src = at('galway'); a.loop = true; a.preload = 'auto'; a.addEventListener('error', () => { this.tape = null; if (this.on) { this.on = false; this.play(); } }, { once: true });
    this.ctx.createMediaElementSource(a).connect(this.band); a.play().then(() => { if (!this.on) { a.pause(); a.currentTime = 0; } }).catch(() => { });
  }
  start() {
    if (this.ctx) return; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try {
      const c = this.ctx = new AC(); c.resume();
      this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : .8;
      const lim = c.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 8; lim.attack.value = .003; lim.release.value = .2;
      this.out.connect(lim).connect(c.destination);
      this.sfx = this.gain(1, this.out);
      this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 9000; this.lp.Q.value = .6; this.lp.connect(this.out); this.music = this.gain(0, this.lp); this.band = this.gain(0, this.lp);
      const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const ir = c.createBuffer(2, c.sampleRate * 1.6, c.sampleRate); for (let k = 0; k < 2; k++) { const x = ir.getChannelData(k); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / x.length, 3); }
      this.rev = c.createConvolver(); this.rev.buffer = ir; this.rev.connect(this.gain(.35, this.out));
      // струмінь: шум крізь резонанс, що піднімається разом із рівнем
      const s = c.createBufferSource(); s.buffer = n; s.loop = true; this.pf = c.createBiquadFilter(); this.pf.type = 'bandpass'; this.pf.Q.value = 3.2; this.pg = this.gain(0, this.sfx); s.connect(this.pf).connect(this.pg);
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4200; this.ph = this.gain(0, this.sfx); s.connect(hp).connect(this.ph); s.start();
      this.ring = c.createBiquadFilter(); this.ring.type = 'peaking'; this.ring.Q.value = 2.4; this.ring.gain.value = 9; this.jet = this.gain(0, this.sfx); this.ring.connect(this.jet);
      this.timer = setInterval(() => this.tick(), 60); this.song();
    } catch { this.ctx = null; }
  }
  gain(v, to) { const g = this.ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
  mute(m) { this.muted = m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : .8, this.ctx.currentTime, .05); }
  suspend(s) { if (!this.ctx) return; if (s) { this.ctx.suspend(); this.tape?.pause(); } else { this.ctx.resume(); if (this.on) this.tape?.play().catch(() => { }); } }
  shot(f, vol, rate = 1, wet = false) { // один справжній звук; false, якщо запису ще немає
    if (!this.ctx || !this.buf[f]) return false; const s = this.ctx.createBufferSource(), g = this.gain(vol, this.sfx); s.buffer = this.buf[f]; s.playbackRate.value = rate; s.connect(g); if (wet) g.connect(this.rev); s.start(); return true;
  }
  osc(type, f, t, dur, vol, to, { a = .004, bend = 0, cut = 0, cutEnd = 0, q = 1 } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (bend) o.frequency.exponentialRampToValueAtTime(bend, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    let n = o; if (cut) { const b = c.createBiquadFilter(); b.type = 'lowpass'; b.Q.value = q; b.frequency.setValueAtTime(cut, t); if (cutEnd) b.frequency.exponentialRampToValueAtTime(cutEnd, t + dur); o.connect(b); n = b; }
    n.connect(g); [].concat(to).forEach((x) => g.connect(x)); o.start(t); o.stop(t + dur + .02);
  }
  hiss(t, dur, vol, type, f, to, { q = .8, fEnd = 0, a = .002 } = {}) {
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), b = c.createBiquadFilter(); s.buffer = this.noise; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (fEnd) b.frequency.exponentialRampToValueAtTime(fEnd, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(b).connect(g); [].concat(to).forEach((x) => g.connect(x)); s.start(t, Math.random()); s.stop(t + dur + .02);
  }
  get now() { return this.ctx.currentTime + .01; }

  // ── ефекти
  pour(v, level) { // щокадру, поки крутиться кран
    if (!this.ctx) return; const t = this.ctx.currentTime;
    if (this.buf.pour || this.tap) { // справжній кран: що повніший кухоль, то вищий голос струменя
      if (v > .04 && !this.tap) { const s = this.tap = this.ctx.createBufferSource(); s.buffer = this.buf.pour; s.loop = true; s.loopStart = LOOP[0]; s.loopEnd = LOOP[1]; s.connect(this.ring); s.start(t, this.at); this.from = t; this.pg.gain.setTargetAtTime(0, t, .05); this.ph.gain.setTargetAtTime(0, t, .05); }
      if (!this.tap) return; this.jet.gain.setTargetAtTime(v * 1.05, t, .05); this.ring.frequency.setTargetAtTime(320 + 1250 * level * level, t, .08); this.tap.playbackRate.setTargetAtTime(.92 + .2 * level, t, .1);
      if (v > .3 && Math.random() < .10) this.plip(.05, 240 + 600 * level);
      if (v < .012) { this.tap.stop(t + .25); this.tap = null; this.at = LOOP[0] + Math.random() * 2; this.shot('foam', .5); } return;
    }
    this.pf.frequency.setTargetAtTime(340 + 1500 * level * level + Math.sin(t * 23) * 40, t, .04); this.pg.gain.setTargetAtTime(v * .55, t, .05); this.ph.gain.setTargetAtTime(v * .05, t, .05);
    if (v > .3 && Math.random() < .22) this.plip(.10, 220 + 600 * level);
  }
  plip(vol = .16, f = 0) { if (!this.ctx) return; const x = f || 420 + Math.random() * 900; this.osc('sine', x, this.now + Math.random() * .02, .05 + Math.random() * .05, vol, this.sfx, { bend: x * 1.9 }); }
  fizz(n = 7) { if (!this.ctx) return; for (let i = 0; i < n; i++) setTimeout(() => this.plip(.14), i * 38 + Math.random() * 30); this.hiss(this.now, .5, .05, 'highpass', 5200, this.sfx, { a: .05 }); }
  lever(up) { if (!this.ctx) return; this.hiss(this.now, .05, .3, 'bandpass', up ? 1500 : 900, this.sfx, { q: 2 }); this.osc('sine', up ? 260 : 180, this.now, .08, .25, this.sfx, { bend: 90 }); }
  gush() { if (!this.ctx) return; const t = this.now; this.shot('foam', 1.5); this.hiss(t, 1.9, .5, 'lowpass', 500, [this.sfx, this.rev], { fEnd: 5200, a: 1.0 }); this.hiss(t + .9, 2.6, .16, 'highpass', 5200, this.sfx, { a: .25 }); }
  plunge(k = 1) { if (!this.ctx) return; const t = this.now; this.osc('sine', 150, t, .5, .4 * k, this.sfx, { bend: 42 }); this.hiss(t, .7, .2 * k, 'lowpass', 1300, this.sfx, { fEnd: 160, a: .03 }); this.fizz(4); }
  paper() { if (!this.ctx) return; const t = this.now; this.hiss(t, .16, .16, 'bandpass', 2600, this.sfx, { q: .6, fEnd: 900, a: .01 }); this.hiss(t + .07, .07, .12, 'lowpass', 700, this.sfx); }
  rip() { if (!this.ctx) return; const t = this.now; for (let i = 0; i < 9; i++) this.hiss(t + i * .035 + Math.random() * .015, .06, .10 + Math.random() * .14, 'bandpass', 1500 + i * 260, this.sfx, { q: .7 }); this.hiss(t, .4, .10, 'highpass', 3200, this.sfx, { a: .04 }); }
  knock(kind) {
    if (!this.ctx) return; const t = this.now, to = [this.sfx, this.rev];
    if (kind === 'wood') { this.osc('sine', 190, t, .22, .6, to, { bend: 120 }); this.osc('triangle', 420, t, .09, .25, to); }
    else if (kind === 'stone') { this.osc('triangle', 720, t, .07, .4, to); this.osc('sine', 1650, t, .05, .2, to); this.hiss(t, .05, .25, 'bandpass', 2600, to); }
    else if (kind === 'clay') { this.osc('triangle', 940, t, .16, .3, to); this.osc('sine', 1490, t, .12, .16, to); }
    else this.hiss(t, .14, .3, 'bandpass', 1500, to, { fEnd: 600 });
  }
  clink() { if (!this.ctx) return; const t = this.now, real = this.shot('clink', 1.3, .95 + Math.random() * .08, true), q = real ? .3 : 1; [[1870, 1.5, .20], [2710, 1.2, .16], [3930, .9, .12], [5480, .6, .09], [7350, .4, .06]].forEach(([f, d, v]) => { this.osc('sine', f, t, d, v * q, [this.sfx, this.rev], { a: .001 }); this.osc('sine', f * 1.013, t + .035, d * .8, v * .6 * q, [this.sfx, this.rev], { a: .001 }); }); if (!real) this.hiss(t, .03, .5, 'highpass', 3500, this.sfx); this.osc('sine', 240, t, .12, .4, this.sfx, { bend: 120 }); }
  tada() { if (!this.ctx) return; const t = this.now; [60, 64, 67, 72, 76].forEach((m, i) => this.reed(hz(m), t + .12 + i * .05, 1.2, .05, [this.sfx, this.rev])); }

  // ── музика: запис паб-гурту, а без нього синтезований вальс; обидва приглушені глибиною
  play() {
    if (!this.ctx || this.on) return; this.on = true; if (this.tape) { this.tape.play().catch(() => { }); this.band.gain.setTargetAtTime(SONG, this.now + .5, .9); return; }
    this.t0 = this.now + .6; this.step = 0; this.music.gain.setTargetAtTime(.4, this.t0, .8);
  }
  // лірою, нота за нотою вниз
  sad(on) { if (!this.ctx) return; const t = this.now; this.band.gain.setTargetAtTime(on ? .035 : this.on ? SONG : 0, t, .6); if (on) [76, 72, 71, 69, 64, 60, 57].forEach((m, i) => { const f = 440 * Math.pow(2, (m - 69) / 12), s = t + .5 + i * .42; this.osc('triangle', f, s, 1.9, .16, [this.sfx, this.rev], { a: .004 }); this.osc('sine', f * 2, s, .7, .05, [this.sfx, this.rev], { a: .002 }); }); }
  slide() { if (!this.ctx) return; this.hiss(this.now, 3.0, .10, 'bandpass', 520, this.sfx, { q: 1.4, fEnd: 260, a: .5 }); }
  setDepth(d) { if (!this.ctx || Math.abs(d - this.depth) < .004) return; this.depth = d; this.lp.frequency.setTargetAtTime(11000 * Math.pow(.13, d), this.ctx.currentTime, .15); }
  reed(f, t, d, v, to) { for (const k of [.9965, 1.0035]) this.osc('sawtooth', f * k, t, d, v, to, { a: .03, cut: 3000, cutEnd: 1500 }); this.osc('square', f / 2, t, d, v * .35, to, { a: .03, cut: 1200 }); }
  tick() {
    const c = this.ctx; if (!c || c.state !== 'running' || !this.on || this.tape) return; const st = BEAT / 2;
    if (this.t0 + this.step * st < c.currentTime - 1) this.step = Math.ceil((c.currentTime - this.t0) / st);
    while (this.t0 + this.step * st < c.currentTime + .25) { this.note(this.step, this.t0 + this.step * st); this.step++; }
  }
  note(s, t) {
    const beat = s / 2, bar = Math.floor(beat / 3), q = beat % 3, ch = BARS[bar % 16], part = Math.floor(bar / 16) % 4, M = this.music;
    if (q === 0) { const r = bar % 2 ? ch[0] - 5 : ch[0] - 12; this.osc('triangle', hz(r), t, BEAT * 1.1, .5, M, { a: .015, cut: 700 }); this.osc('sawtooth', hz(r), t, BEAT * .8, .10, M, { a: .02, cut: 420 }); }
    if (q === 1 || q === 2) { for (const m of ch.slice(1)) this.reed(hz(m), t, BEAT * .42, .030, M); this.hiss(t, .05, .05, 'highpass', 6500, M); }
    if (part === 2) return; // перепочинок: тільки «ум-ца-ца»
    const x = beat % 48;
    for (const [at, m, l] of AT) if (Math.abs(at - x) < .01) { this.reed(hz(m - (part === 1 ? 12 : 0)), t, l * BEAT * .95, .062, [M]); if (part === 3) this.osc('sine', hz(m + 12), t, l * BEAT, .05, M, { a: .01 }); }
  }
}
