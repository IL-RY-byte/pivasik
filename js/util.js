export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const easeInOut = (t) => { t = clamp(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
export const rand = (a, b) => a + Math.random() * (b - a);
export const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const h3 = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };
// Гладкий об’ємний шум −1..1
export function noise3(x, y, z) {
  const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - a), v = f(y - b), w = f(z - c); let r = 0;
  for (let i = 0; i < 8; i++) { const p = i & 1, q = (i >> 1) & 1, s = i >> 2; r += h3(a + p, b + q, c + s) * (p ? u : 1 - u) * (q ? v : 1 - v) * (s ? w : 1 - w); }
  return r * 2 - 1;
}
export const touch = matchMedia('(pointer:coarse)').matches;
export const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
