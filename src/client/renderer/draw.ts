// Isometric drawing primitives. World units: tiles (x, y) and height z in px.
export const TW = 64;
export const TH = 32;
export type Pt = [number, number];

/** Shared mutable render state for the current frame. */
export const R = {
  ctx: null as unknown as CanvasRenderingContext2D,
  Z: 1,
  OX: 0,
  OY: 0,
  LW: 1,
  t: 0,
  night: 0,
  lits: [] as Pt[][],
  glows: [] as [number, number, number][],
};

export const P = (x: number, y: number, z = 0): Pt => [((x - y) * TW) / 2, ((x + y) * TH) / 2 - z];
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const L2 = (a: Pt, b: Pt, t: number): Pt => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
export const backOut = (t: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

export function dk(hex: string, f: number) {
  const n = parseInt(hex.slice(1), 16);
  const q = (v: number) => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, '0');
  return '#' + q((n >> 16) & 255) + q((n >> 8) & 255) + q(n & 255);
}
/** Mixes `hex` toward `to` by t (0 = hex, 1 = to). */
export function mix(hex: string, to: string, t: number) {
  const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
  const ch = (sh: number) => Math.round(((a >> sh) & 255) * (1 - t) + ((b >> sh) & 255) * t).toString(16).padStart(2, '0');
  return '#' + ch(16) + ch(8) + ch(0);
}
export function hash(s: string) {
  let h = 2166136261;
  for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function mulberry(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const OUT = 'rgba(38,26,20,.5)';
export function poly(pts: Pt[], fill: string | null, stroke: string | null = OUT) {
  const c = R.ctx;
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = R.LW; c.stroke(); }
}
export function seg(a: Pt, b: Pt, col: string, w = 1) {
  const c = R.ctx;
  c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]);
  c.strokeStyle = col; c.lineWidth = R.LW * w; c.stroke();
}
export function circ(x: number, y: number, r: number, fill: string | null, stroke: string | null = null) {
  const c = R.ctx;
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = R.LW; c.stroke(); }
}
export function ell(x: number, y: number, rx: number, ry: number, fill: string) {
  const c = R.ctx;
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fillStyle = fill; c.fill();
}
export function rect(x: number, y: number, w: number, h: number, fill: string) {
  R.ctx.fillStyle = fill; R.ctx.fillRect(x, y, w, h);
}

export function box(x: number, y: number, w: number, d: number, z0: number, z1: number, top: string | null, left: string, right: string) {
  poly([P(x + w, y, z0), P(x + w, y + d, z0), P(x + w, y + d, z1), P(x + w, y, z1)], right);
  poly([P(x, y + d, z0), P(x + w, y + d, z0), P(x + w, y + d, z1), P(x, y + d, z1)], left);
  if (top) poly([P(x, y, z1), P(x + w, y, z1), P(x + w, y + d, z1), P(x, y + d, z1)], top);
}
export const boxC = (x: number, y: number, w: number, d: number, z0: number, z1: number, c: string) => box(x, y, w, d, z0, z1, dk(c, 1.08), c, dk(c, 0.8));
export const ground = (x: number, y: number, w: number, d: number, fill: string, stroke: string | null = null) => poly([P(x, y), P(x + w, y), P(x + w, y + d), P(x, y + d)], fill, stroke);

export interface Rect { x: number; y: number; w: number; d: number }
export const wall = (H: Rect, z0: number, z1: number, c: string) => box(H.x, H.y, H.w, H.d, z0, z1, null, c, dk(c, 0.82));
export type Face = (H: Rect, u0: number, u1: number, v0: number, v1: number) => Pt[];
export const fY: Face = (H, u0, u1, v0, v1) => [P(H.x + u0, H.y + H.d, v0), P(H.x + u1, H.y + H.d, v0), P(H.x + u1, H.y + H.d, v1), P(H.x + u0, H.y + H.d, v1)];
export const fX: Face = (H, u0, u1, v0, v1) => [P(H.x + H.w, H.y + u0, v0), P(H.x + H.w, H.y + u1, v0), P(H.x + H.w, H.y + u1, v1), P(H.x + H.w, H.y + u0, v1)];

export interface WinOpt { frame?: string; glass?: string; e?: number; ez?: number; grid?: number; mull?: boolean }
export function win(F: Face, H: Rect, u0: number, u1: number, v0: number, v1: number, lit: boolean, o: WinOpt = {}) {
  const fr = o.frame ?? '#fbf8f2', gl = o.glass ?? '#8fbad8', e = o.e ?? 0.04, ez = o.ez ?? 1.4, sh = F === fX ? 0.84 : 1;
  poly(F(H, u0, u1, v0, v1), dk(fr, sh));
  const g = F(H, u0 + e, u1 - e, v0 + ez, v1 - ez);
  poly(g, dk(gl, sh), null);
  poly(F(H, u0 + e, u0 + e + (u1 - u0 - 2 * e) * 0.3, v0 + ez, v1 - ez), 'rgba(255,255,255,.22)', null);
  if (o.grid) {
    for (let i = 1; i < o.grid; i++) { const u = lerp(u0 + e, u1 - e, i / o.grid), q = F(H, u, u, v0 + ez, v1 - ez); seg(q[0], q[3], dk(fr, sh), 0.9); }
    const zm = (v0 + v1) / 2, q = F(H, u0 + e, u1 - e, zm, zm); seg(q[0], q[1], dk(fr, sh), 0.9);
  } else if (o.mull !== false) {
    const um = (u0 + u1) / 2, q = F(H, um, um, v0 + ez, v1 - ez); seg(q[0], q[3], dk(fr, sh), 1);
  }
  if (lit) R.lits.push(g);
}
export function door(F: Face, H: Rect, u0: number, u1: number, v0: number, v1: number, col: string) {
  const sh = F === fX ? 0.84 : 1;
  poly(F(H, u0, u1, v0, v1), dk(col, sh));
  poly(F(H, u0 + (u1 - u0) * 0.18, u1 - (u1 - u0) * 0.18, v0 + 2, v1 - 2.5), null, 'rgba(0,0,0,.28)');
  const k = F(H, u1 - (u1 - u0) * 0.24, u1, (v0 + v1) / 2, (v0 + v1) / 2)[0];
  circ(k[0], k[1], 1.1, '#e8c15a');
}

export function hip(H: Rect, z: number, r: number, o: number, col: string, n = 6) {
  const { x, y, w, d } = H, x0 = x - o, x1 = x + w + o, y0 = y - o, y1 = y + d + o, cx = x + w / 2, cy = y + d / 2, along = w >= d, hh = Math.abs(w - d) / 2;
  const A = along ? P(cx - hh, cy, z + r) : P(cx, cy - hh, z + r), B = along ? P(cx + hh, cy, z + r) : P(cx, cy + hh, z + r);
  const c00 = P(x0, y0, z), c10 = P(x1, y0, z), c11 = P(x1, y1, z), c01 = P(x0, y1, z);
  let back: Pt[], left: Pt[], right: Pt[], front: Pt[];
  if (along) { back = [c00, c10, B, A]; left = [c00, c01, A]; right = [c10, c11, B]; front = [c01, c11, B, A]; }
  else { back = [c00, c10, A]; left = [c00, c01, B, A]; right = [c10, c11, B, A]; front = [c01, c11, B]; }
  poly(back, dk(col, 0.9)); poly(left, dk(col, 1.07)); poly(right, dk(col, 0.76)); poly(front, col);
  const ft = along ? [A, B] : [B, B], rt = along ? [B, B] : [A, B];
  for (let i = 1; i < n; i++) {
    const f = i / n;
    seg(L2(c01, ft[0], f), L2(c11, ft[1], f), 'rgba(0,0,0,.15)', 0.9);
    seg(L2(c10, rt[0], f), L2(c11, rt[1], f), 'rgba(0,0,0,.15)', 0.9);
  }
  seg(A, B, dk(col, 0.55), 2.4); seg(c11, B, dk(col, 0.62), 1.6);
  poly([c01, c11, [c11[0], c11[1] + 2.6], [c01[0], c01[1] + 2.6]], dk(col, 0.55));
  poly([c10, c11, [c11[0], c11[1] + 2.6], [c10[0], c10[1] + 2.6]], dk(col, 0.42));
}

/** Gable roof whose triangular end faces the street (+y). */
export function gableY(H: Rect, z: number, r: number, o: number, col: string, wallc: string) {
  const { x, y, w, d } = H, x0 = x - o, x1 = x + w + o, y0 = y - o, y1 = y + d + o, xm = x + w / 2, tb = P(xm, y0, z + r), tf = P(xm, y1, z + r);
  poly([P(x0, y0, z), P(x0, y1, z), tf, tb], dk(col, 1.06));
  const rs = [P(x1, y0, z), P(x1, y1, z), tf, tb];
  poly(rs, dk(col, 0.8));
  for (let i = 1; i < 7; i++) { const f = i / 7; seg(L2(rs[0], tb, f), L2(rs[1], tf, f), 'rgba(0,0,0,.16)', 0.9); }
  poly([P(x, y + d, z), P(x + w, y + d, z), P(xm, y + d, z + (r * (w / 2)) / (w / 2 + o))], wallc);
  const b1 = P(x0, y1, z), b2 = P(x1, y1, z);
  poly([b1, tf, [tf[0], tf[1] + 3.2], [b1[0], b1[1] + 3.2]], dk(col, 0.62));
  poly([tf, b2, [b2[0], b2[1] + 3.2], [tf[0], tf[1] + 3.2]], dk(col, 0.5));
  seg(tb, tf, dk(col, 0.5), 2.2);
}

export function shadow(H: Rect, h: number) {
  const s = h / 70;
  poly([P(H.x, H.y), P(H.x + H.w + s, H.y - s * 0.5), P(H.x + H.w + s, H.y + H.d - s * 0.5), P(H.x + H.w, H.y + H.d), P(H.x, H.y + H.d)], 'rgba(20,35,10,.2)', null);
}

/** Squash/stretch around a ground point (used for grow/pack animations). */
export function withScaleY(cx: number, cy: number, s: number, fn: () => void) {
  if (s >= 0.999) return fn();
  if (s <= 0.01) return;
  const [ax, ay] = P(cx, cy);
  const c = R.ctx;
  c.save(); c.translate(ax, ay); c.scale(1, s); c.translate(-ax, -ay); fn(); c.restore();
}
