// Режисура: порожній кухоль → наливаємо → піна → углиб історії → «по пиву?»
import CFG from '../config.js';
import { clamp, lerp, smooth, reduced } from './util.js';
import { Stage } from './stage.js';
import { Sound } from './audio.js';

const $ = (id) => document.getElementById(id), body = document.body, wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
const params = new URLSearchParams(location.search), guest = (params.get('to') || '').trim().slice(0, 40);
const snd = new Sound(), stage = new Stage(snd), { S, ptr } = stage; let gl = true, spin = 0;
const el = (tag, text) => { const e = document.createElement(tag); e.textContent = text; return e; };

if (guest) { $('guest').hidden = false; $('guest').textContent = `Цей кухоль для: ${guest}`; }

// ═════ наливаємо ═════
const act = (a) => { S.act = a; body.dataset.act = a; };
let sayId = 0;
async function say(text) {
  const p = $('say'); sayId++; p.textContent = ''; p.setAttribute('aria-label', text); let i = 0;
  text.split(' ').forEach((w, k) => { if (k) p.append(' '); const s = el('span', ''); s.style.whiteSpace = 'nowrap'; if (guest && !k && text.startsWith(guest)) s.className = 'name'; s.ariaHidden = 'true'; for (const c of w) { const b = el('b', c); b.style.setProperty('--i', i++); s.append(b); } p.append(s); });
}
let pours = 0;
const press = () => { if (S.act !== 'pour' || S.hold) return; snd.start(); S.hold = true; $('pour').classList.add('down'); snd.lever(true); $('hint').textContent = ''; };
const release = () => {
  if (!S.hold) return; S.hold = false; $('pour').classList.remove('down'); if (S.act !== 'pour') return;
  snd.lever(false); pours++; $('hint').textContent = S.level < .12 ? 'Це лише губи намочити. Тримай довше' : S.level < .6 ? 'Хто ж наливає пів кухля? Доливай' : 'Ще трошки, по вінця';
};
const pour = $('pour'), intro = $('intro'); // тиснути можна і на напис, і просто на кран
intro.addEventListener('pointerdown', (e) => { if (!e.isPrimary) return; try { intro.setPointerCapture(e.pointerId); } catch { } press(); });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) intro.addEventListener(n, release);
intro.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => { if (S.act !== 'pour' || (e.code !== 'Space' && e.code !== 'Enter') || ['skip', 'sound'].includes(document.activeElement?.id)) return; e.preventDefault(); press(); });
addEventListener('keyup', release); addEventListener('blur', release);

stage.onFull = async () => {
  if (S.act !== 'pour') return; act('full'); pour.hidden = true; $('hint').textContent = ''; say('Оце піна!'); snd.gush(); navigator.vibrate?.([20, 40, 20, 40, 90]);
  await wait(reduced ? .5 : 1.15); if (S.act === 'full') dive();
};
async function dive() { if (S.act === 'page') return; act('dive'); S.level = Math.max(S.level, .9); S.wipe = Math.max(S.wipe, .06); await wait(reduced ? .9 : 1.35); page(); }
function page() {
  if (S.act === 'page') return; S.hold = false; S.flow = 0; stage.poured = true; act('page'); body.dataset.tone = 'light'; $('page').inert = false; scrollTo(0, 0); stage.measure(); snd.play(); onScroll(); for (const n of arts) { n.classList.add('wait'); put.observe(n); }
}
$('skip').onclick = () => { snd.start(); snd.gush(); pour.hidden = true; dive(); };
$('sound').onclick = () => { const on = $('sound').getAttribute('aria-pressed') !== 'true'; $('sound').setAttribute('aria-pressed', on); snd.mute(!on); if (on) { snd.start(); if (S.act === 'page') snd.play(); } };
document.addEventListener('visibilitychange', () => snd.suspend(document.hidden));
addEventListener('pointerup', () => { if (S.act === 'page' && !snd.ctx && !snd.muted) { snd.start(); snd.play(); } });

// ═════ глибиномір ═════
const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'); let shown = '', tone = '', marks = [];
const year = (v) => { const n = Math.abs(v), s = v > 1200 ? 1 : n > 3000 ? 100 : 10, r = Math.round(n / s) * s; return v < 0 ? `${r > 9999 ? fmt(r) : r} до н. е.` : String(Math.max(1, r)); };
let scrolled = false, saidAt = 0;
function onScroll(y = scrollY) {
  if (S.act !== 'page') return; const R = stage.rects, vh = innerHeight, mid = y + vh / 2, now = performance.now(); if (!R.hero) return;
  marks = stage.secs.filter((s) => s.dataset.year).map((s) => [R[s.id].top + R[s.id].h / 2, +s.dataset.year]);
  let i = 0; while (i < marks.length - 2 && mid > marks[i + 1][0]) i++;
  const [a, ya] = marks[i], [b, yb] = marks[i + 1], last = marks[marks.length - 1][0], bot = stage.botY ?? R.end.top;
  const t = mid > bot ? 'зараз' : mid > last + R.cave.h * .55 ? 'поза часом' : year(lerp(ya, yb, smooth(.12, .88, clamp((mid - a) / (b - a)))));
  if (t !== shown) { if (now - saidAt < 70) scrolled = true; else { saidAt = now; shown = t; $('depth').textContent = t; $('depth').classList.toggle('quiet', !/\d/.test(t)); } } $('depth').classList.toggle('on', y > vh * .35);
  const top = y + 30, sec = stage.secs.findLast((s) => R[s.id].top <= top) || stage.secs[0], tn = sec.matches('.black') || (sec.id === 'end' && top < R.table.top + R.table.h * .9) ? 'dark' : 'light'; if (tn !== tone) { tone = tn; body.dataset.tone = tn; document.querySelector('meta[name=theme-color]').content = sec.matches('.clay') ? '#c4602d' : sec.matches('.gold') ? '#dfa540' : sec.matches('.black') ? '#1d1512' : sec.id === 'end' ? '#3f6672' : '#ecdcb9'; }
  snd.setDepth(mid > bot ? 0 : gl ? stage.depth() * .95 : .3);
}
addEventListener('scroll', () => { if (gl) scrolled = true; else onScroll(); }, { passive: true }); // рахуємо раз на кадр, після читання scrollY

// ═════ дрібниці в розділах ═════
const io = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return; io.unobserve(e.target); e.target.classList.add('in');
  if (e.target.id === 'million') { if (reduced) return; const t0 = performance.now(), n = +e.target.dataset.n; (function up(now) { const k = clamp((now - t0) / 2200), v = k >= 1 ? n : Math.floor(n * (1 - Math.pow(1 - k, 3))); e.target.textContent = fmt(v); if (k < 1) requestAnimationFrame(up); })(t0); }
}), { threshold: .6 });
io.observe($('million')); io.observe(document.querySelector('#franklin blockquote'));
const arts = [...document.querySelectorAll('.art,.drift')].filter((a) => a.querySelector('.bit')), put = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting && S.act === 'page') { put.unobserve(e.target); e.target.classList.remove('wait'); snd.paper(); } }), { threshold: .3 }); // шматки лягають на вазу

const VERDICT = ['', 'Кант проти: філософу шкідливо', 'Замало для Канта. Для нас саме раз', 'Як грацій. Кант схвалює', 'Ідеально, щоб сперечатися двоє на двоє', 'Хтось уже розказує анекдот', 'Пора зсувати столи', 'Замовляй одразу глечиками', 'Хтось дістав гітару', 'Як муз. Кант каже: досить', 'Кант уже пішов додому'];
for (let i = 1; i <= 10; i++) {
  const b = el('button', ''); b.type = 'button'; b.setAttribute('aria-label', String(i)); b.innerHTML = '<svg aria-hidden="true"><use href="#mug"/></svg>';
  b.onclick = () => { [...$('count').children].forEach((c, k) => { c.classList.toggle('full', k < i); c.setAttribute('aria-pressed', k < i); }); $('verdict').textContent = `${i}. ${VERDICT[i]}`; snd.start(); for (let k = 0; k < Math.min(i, 5); k++) setTimeout(() => snd.plip(.2, 380 + k * 110), k * 45); };
  $('count').append(b);
}

// ═════ вказівник ═════
addEventListener('pointermove', (e) => { if (stage.W) Object.assign(ptr, { x: stage.wx(e.clientX), y: stage.wy(e.clientY), nx: e.clientX / stage.vw * 2 - 1, ny: 1 - e.clientY / stage.vh * 2, on: true }); }, { passive: true });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { if (e.pointerType !== 'mouse') ptr.on = false; });
document.documentElement.addEventListener('pointerleave', () => { ptr.on = false; });
// Дотик ловимо самі: Safari на iPhone не шле click зі звичайних блоків
let tap = null;
addEventListener('pointerdown', (e) => { tap = e.isPrimary && !e.target.closest?.('a,button,label,summary,#table') ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null; });
addEventListener('pointercancel', () => { tap = null; });
addEventListener('pointerup', (e) => {
  const p = tap; tap = null; if (!p || S.act !== 'page' || !gl || e.timeStamp - p.t > 600 || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 14) return;
  const x = stage.wx(e.clientX), y = stage.wy(e.clientY), yy = e.clientY + scrollY, over = (q) => Math.abs(e.clientX - q.x) < q.w / 2 && Math.abs(yy - q.y) < q.h / 2, R = stage.rects;
  const bit = arts.flatMap((n) => [...n.querySelectorAll('.bit')]).reverse().find((n) => { const q = n.getBoundingClientRect(); return e.clientX > q.left && e.clientX < q.right && e.clientY > q.top && e.clientY < q.bottom; });
  if (bit) { navigator.vibrate?.(15); if (bit.matches('.cup')) { spin += 360; bit.style.setProperty('--s', spin + 'deg'); snd.knock('clay'); } else { bit.classList.remove('shake'); void bit.offsetWidth; bit.classList.add('shake'); snd.paper(); } stage.splash.fizz(x, y, 18, .5); return; }
  if (over(R.aTouch)) { stage.giftSpin = (stage.giftSpin || 0) + Math.PI * 2; stage.giftV -= 3; stage.gapV += 2.5; stage.splash.drops(0, y, 24, 3.5); snd.clink(); navigator.vibrate?.(20); return; }
  if (over(R.aMug)) { stage.mugSpin = (stage.mugSpin || 0) + Math.PI * 2; snd.clink(); }
  if (yy > stage.foamY && yy < stage.botY) { stage.splash.fizz(x, y, 26, .35); snd.fizz(7); } else if (yy < stage.foamY) snd.fizz(3);
});

// ═════ цокаємось ═════
const table = $('table'); let grab = null;
const clink = () => { snd.start(); snd.play(); if (gl) stage.clink(); else deal(); };
$('clink').onclick = (e) => { e.stopPropagation(); clink(); };
table.addEventListener('pointerdown', (e) => { if (e.target.closest('button') || !e.isPrimary) return; grab = { x: e.clientX, y: e.clientY, t: e.timeStamp, done: false }; if (e.pointerType === 'mouse') table.setPointerCapture(e.pointerId); });
table.addEventListener('pointermove', (e) => { if (!grab || grab.done) return; const d = Math.abs(e.clientX - grab.x) / Math.min(innerWidth * .22, 170); S.drag = clamp(d) * .8; if (d >= 1) { grab.done = true; S.drag = 0; clink(); } });
table.addEventListener('pointerup', (e) => { const g = grab; grab = null; S.drag = 0; if (g && !g.done && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 14 && e.timeStamp - g.t < 700) clink(); });
table.addEventListener('pointercancel', () => { grab = null; S.drag = 0; });

let dealt = false, pick = -1;
function deal() {
  if (dealt) return; dealt = true; $('clink').hidden = true; $('endLead').textContent = 'Дзень!'; $('endLead').classList.add('cheers');
  setTimeout(() => { $('deal').hidden = false; $('deal').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' }); }, reduced ? 0 : 750);
}
stage.onClink = () => { deal(); if (S.act === 'bye') setTimeout(() => { home2(); $('deal').scrollIntoView({ block: 'center' }); }, reduced ? 100 : 1100); };

const hi = `Привіт! ${guest ? `Це ${guest}. ` : ''}`, tg = (t) => `https://t.me/${CFG.telegram.replace('@', '')}?text=${encodeURIComponent(t)}`;
const refresh = () => { $('send').href = tg(`${hi}То що, по пиву? Я за! ${pick < 0 ? 'Коли зручно?' : CFG.when[pick][1]}`); };
CFG.when.forEach(([label], i) => { const b = el('button', label); b.type = 'button'; b.className = 'ost'; b.style.setProperty('--o', `url(${new URL(`../img/ost${i % 4 + 1}.webp?v=6`, import.meta.url).href})`); b.setAttribute('aria-pressed', false); b.onclick = () => { pick = pick === i ? -1 : i; [...$('when').children].forEach((c, k) => c.setAttribute('aria-pressed', k === pick)); snd.plip(.25, 520); refresh(); }; $('when').append(b); });
$('send').textContent = CFG.button; $('place').textContent = CFG.place ? `Де: ${CFG.place}` : 'Місце вигадаємо разом';
$('leave').href = $('no').href = tg(`${hi}Цього разу не вийде, але наступний кухоль за мною.`); refresh();

// ═════ «Іншим разом»: сцена розставання ═════
let home = 0, byeId = 0; // картину для сцени підвантажуємо заздалегідь, щойно видно фінал
new IntersectionObserver((es, o) => { if (es.some((e) => e.isIntersecting)) { o.disconnect(); for (const i of document.querySelectorAll('#part img')) i.loading = 'eager'; } }, { rootMargin: '60%' }).observe($('end'));
const byeSay = (a, b) => { $('byeH').textContent = a; $('byeP').textContent = b; };
$('no').onclick = async (e) => {
  if (!gl) return; e.preventDefault(); if (S.act !== 'page') return; const id = ++byeId; home = scrollY; snd.start(); $('page').inert = true; stage.bye(); body.dataset.act = 'bye'; body.classList.remove('torn', 'back'); scrollTo(0, 0); $('bye').hidden = false; $('depth').classList.remove('on');
  byeSay('Орфей озирнувся й\u00a0втратив Евридіку', 'У нас навпаки. Озирнись, поки піна не\u00a0осіла.'); $('look').hidden = false; $('leave').textContent = 'Усе ж піду'; snd.sad(true); $('look').focus({ preventScroll: true });
  await wait(reduced ? .1 : 1.5); if (id === byeId && S.act === 'bye' && !S.backT) { body.classList.add('torn'); snd.rip(); snd.slide(); }
};
const home2 = () => { $('bye').hidden = true; body.classList.remove('torn', 'back'); act('page'); $('page').inert = false; stage.measure(); scrollTo(0, home); scrolled = true; };
$('look').onclick = () => { if (S.act !== 'bye' || S.backT) return; byeId++; S.backT = S.t; body.classList.remove('torn'); body.classList.add('back'); snd.sad(false); byeSay('От і\u00a0добре!', 'Евридіка б\u00a0заздрила.'); };
$('leave').onclick = () => { byeSay('До зустрічі!', 'Наступний кухоль за\u00a0тобою, я\u00a0запам’ятав.'); };
addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.act === 'bye') $('look').click(); });

// ═════ старт ═════
history.scrollRestoration = 'manual';
snd.load(); stage.build().then(() => {
  let last = performance.now();
  requestAnimationFrame(function loop(now) { requestAnimationFrame(loop); const d = clamp((now - last) / 1000, 0, 1); last = now; stage.frame(d); if (scrolled) { scrolled = false; onScroll(stage.y); } });
  if (location.hash === '#page') { pour.hidden = true; page(); return; }
  act('pour'); pour.hidden = false; say(guest ? `${guest}, спершу налий` : 'Спершу налий'); $('hint').textContent = 'Зі звуком смачніше';
}).catch((e) => { console.error(e); gl = false; for (const h of ['hA', 'hG']) $(h).style.transform = h === 'hA' ? 'translateX(calc(50vw - 96%))' : 'translateX(calc(50vw - 4%))'; body.classList.add('nogl'); act('page'); $('page').inert = false; for (const s of [...stage.secs, $('table')]) { const r = s.getBoundingClientRect(); stage.rects[s.id] = { top: r.top + scrollY, h: r.height }; } });
if (params.has('debug')) window.__beer = stage;
