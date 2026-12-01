import type { Theme, Tier } from '../../shared/config';
import { footprint, type Lot } from '../../shared/map';
import {
  P, R, box, boxC, circ, clamp, dk, door, mix, easeOut, fX, fY, gableY, ground, hip, poly, seg, shadow, wall, win, withScaleY, type Rect,
} from './draw';

export interface RenderHouse {
  lot: Lot;
  tier: Tier;
  theme: Theme | null;
  paint: string | null;
  followed: boolean;
  seed: number;
  /** construction animation for rakyat houses */
  build?: { state: 'lot' | 'build'; prog: number };
  scaleY?: number;
  /** paint cutscene: `from` colour is wiped over by `paint`, u = 0..1 (left → right on screen) */
  paintWipe?: { from: string | null; u: number };
}

const litAt = (h: RenderHouse, i: number) => ((h.seed >> i) & 3) !== 0;
/** Roof tone for a paint colour: white/black get a slightly softened tone so roof shading still reads. */
const roofPaint = (c: string) => (c === '#f4f4f1' ? '#e6e4dc' : c === '#2f3338' ? '#3d434b' : dk(c, 0.95));
const WALL = '#f1e6cc';

export function houseRect(h: { lot: Lot; tier: Tier }): Rect {
  const s = footprint(h.lot.zone, h.tier);
  return { x: h.lot.x, y: h.lot.y, w: s, d: s };
}

/* ---------- Rumah Rakyat (BTN, seragam) ---------- */
function rakyat(H: Rect, h: RenderHouse, roofDrop = 0) {
  box(H.x - 0.04, H.y - 0.04, H.w + 0.08, H.d + 0.08, 0, 3, '#d2cabb', '#c3baa8', '#a99f8c');
  wall(H, 3, 24, WALL);
  win(fY, H, 0.1, 0.46, 9, 19.5, litAt(h, 0));
  win(fX, H, 0.28, 0.82, 9, 19.5, litAt(h, 2));
  door(fY, H, H.w * 0.58, H.w * 0.86, 3, 19, h.paint ?? '#8a5a3b');
  const aw = h.paint ? roofPaint(h.paint) : '#d06a48';
  box(H.x + H.w * 0.52, H.y + H.d, H.w * 0.4, 0.2, 19.5, 21.5, dk(aw, 1.04), dk(aw, 0.9), dk(aw, 0.76));
  const c = R.ctx;
  c.save();
  c.translate(0, -roofDrop);
  // `cat` repaints the roof: the biggest surface seen from the isometric camera
  gableY(H, 24, 16, 0.1, h.paint ? roofPaint(h.paint) : '#c9603f', '#eadfc3');
  const v = P(H.x + H.w / 2, H.y + H.d, 31);
  poly([[v[0] - 3, v[1] - 2], [v[0] + 3, v[1] - 2], [v[0] + 3, v[1] + 2], [v[0] - 3, v[1] + 2]], '#cdbf9e');
  c.restore();
  const fc = h.paint ?? '#f7f3ea', fy = H.y + H.d + 0.32;
  for (let u = -0.05; u <= H.w + 0.06; u += 0.13) {
    if (u > H.w * 0.54 && u < H.w * 0.92) continue;
    box(H.x + u, fy, 0.035, 0.035, 0, 7, null, fc, dk(fc, 0.8));
  }
  box(H.x - 0.05, fy, H.w * 0.6, 0.03, 5, 6, null, fc, dk(fc, 0.8));
  box(H.x + H.w * 0.92, fy, H.w * 0.12 + 0.05, 0.03, 5, 6, null, fc, dk(fc, 0.8));
}

export function lotSign(lot: Lot) {
  const H = { x: lot.x, y: lot.y, w: lot.sz, d: lot.sz };
  ground(H.x, H.y, H.w, H.d, '#b98c5c', 'rgba(90,60,30,.5)');
  for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const p = P(H.x + a * H.w, H.y + b * H.d);
    R.ctx.fillStyle = '#7a5532';
    R.ctx.fillRect(p[0] - 1, p[1] - 6, 2, 6);
  }
  const p = P(H.x + 0.2, H.y + H.d - 0.1);
  R.ctx.fillStyle = '#6b4a2e';
  R.ctx.fillRect(p[0] - 1, p[1] - 20, 2, 20);
  box(H.x + 0.02, H.y + H.d - 0.12, 0.36, 0.03, 13, 22, null, '#fbf7ee', '#ddd6c6');
}

function rakyatBuild(h: RenderHouse) {
  const H = houseRect(h), p = h.build!.prog;
  ground(H.x - 0.08, H.y - 0.08, H.w + 0.16, H.d + 0.16, '#b98c5c', 'rgba(90,60,30,.4)');
  if (p >= 0.82) {
    shadow(H, 30);
    rakyat(H, h, (1 - easeOut((p - 0.82) / 0.18)) * 40);
    return;
  }
  const zf = 3 * clamp(p / 0.15);
  box(H.x - 0.04, H.y - 0.04, H.w + 0.08, H.d + 0.08, 0, zf, '#d2cabb', '#c3baa8', '#a99f8c');
  if (p > 0.15) {
    const wz = 3 + 21 * easeOut(clamp((p - 0.15) / 0.45));
    wall(H, 3, wz, WALL);
    if (p > 0.5) {
      win(fY, H, 0.1, 0.46, 9, Math.min(19.5, wz), false);
      door(fY, H, H.w * 0.58, H.w * 0.86, 3, Math.min(19, wz), '#8a5a3b');
    }
  }
  if (p > 0.6) {
    const tf = P(H.x + H.w / 2, H.y + H.d + 0.1, 40), l = P(H.x - 0.1, H.y + H.d + 0.1, 24), r = P(H.x + H.w + 0.1, H.y + H.d + 0.1, 24), tb = P(H.x + H.w / 2, H.y - 0.1, 40);
    seg(l, tf, '#9a6b3c', 2); seg(tf, r, '#9a6b3c', 2); seg(tf, tb, '#9a6b3c', 2); seg(r, P(H.x + H.w + 0.1, H.y - 0.1, 24), '#9a6b3c', 1.5);
  }
  const c = R.ctx;
  c.lineWidth = R.LW * 1.4;
  c.strokeStyle = '#b07a3e';
  c.beginPath();
  for (const [a, b] of [[-0.15, H.d + 0.15], [H.w / 2, H.d + 0.15], [H.w + 0.15, H.d + 0.15], [H.w + 0.15, -0.15]]) {
    const q0 = P(H.x + a, H.y + b, 0), q1 = P(H.x + a, H.y + b, 34);
    c.moveTo(q0[0], q0[1]); c.lineTo(q1[0], q1[1]);
  }
  for (let z = 8; z <= 32; z += 8) {
    const a = P(H.x - 0.15, H.y + H.d + 0.15, z), b = P(H.x + H.w + 0.15, H.y + H.d + 0.15, z), d = P(H.x + H.w + 0.15, H.y - 0.15, z);
    c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(d[0], d[1]);
  }
  c.stroke();
}

/* ---------- Themed houses (Cluster & Elite) ---------- */
const THEME: Record<Theme, (H: Rect, h: RenderHouse) => void> = {
  modern(H, h) {
    const S = h.tier >= 2 ? 2 : 1, Wc = '#f4f4f1', A = h.paint ?? '#3f7fd9', G = { glass: '#3f5a72', frame: '#2f3338', e: 0.025, ez: 0.8 };
    box(H.x - 0.04, H.y - 0.04, H.w + 0.08, H.d + 0.08, 0, 3, '#d0d0cb', '#c4c4bf', '#aeaeaa');
    wall(H, 3, 27, Wc);
    win(fY, H, 0.12, H.w * 0.56, 6, 25, litAt(h, 0), G);
    // feature panel: natural wood by default, painted with `cat`
    const panel = h.paint ?? '#b07a4c';
    poly(fY(H, H.w * 0.6, H.w - 0.08, 3, 27), panel);
    for (let u = H.w * 0.64; u < H.w - 0.1; u += 0.07) { const q = fY(H, u, u, 3, 27); seg(q[0], q[3], dk(panel, 0.8), 0.8); }
    if (h.paint) poly(fX(H, 0.06, 0.4, 3, 27), dk(h.paint, 0.82)); // panel wraps the corner
    door(fX, H, H.d * 0.56, H.d * 0.8, 3, 22, '#2f3338');
    win(fX, H, 0.12, H.d * 0.46, 8, 22, litAt(h, 2), G);
    box(H.x - 0.12, H.y - 0.08, H.w + 0.24, H.d + 0.3, 27, 30.5, dk(A, 1.12), A, dk(A, 0.74));
    if (S >= 2) {
      const U = { x: H.x + H.w * 0.14, y: H.y + 0.04, w: H.w * 0.86, d: H.d * 0.8 };
      wall(U, 30.5, 55, h.paint ? mix(h.paint, Wc, 0.12) : Wc); // upper volume takes the paint colour
      win(fY, U, 0.1, U.w - 0.1, 35, 51, litAt(h, 4), G);
      win(fX, U, 0.15, U.d - 0.15, 35, 51, litAt(h, 6), G);
      // upper roof slab is what the camera sees most: it takes the paint colour too
      if (h.paint) box(U.x - 0.05, U.y - 0.05, U.w + 0.1, U.d + 0.1, 55, 58, dk(A, 1.12), A, dk(A, 0.74));
      else box(U.x - 0.05, U.y - 0.05, U.w + 0.1, U.d + 0.1, 55, 58, '#e4e4e0', '#d4d4cf', '#bdbdb8');
      if (h.tier >= 4) {
        const V = { x: U.x + 0.2, y: U.y + 0.1, w: U.w * 0.6, d: U.d * 0.7 };
        wall(V, 58, 78, Wc);
        win(fY, V, 0.08, V.w - 0.08, 61, 75, litAt(h, 8), G);
        box(V.x - 0.05, V.y - 0.05, V.w + 0.1, V.d + 0.1, 78, 81, '#e4e4e0', '#d4d4cf', '#bdbdb8');
      }
    } else box(H.x + 0.1, H.y + 0.1, 0.25, 0.25, 30.5, 36, '#5fa64a', '#4f9440', '#3f7d33');
  },
  tropis(H, h) {
    const S = h.tier >= 2 ? 2 : 1, top = 6 + 22 * S, F = { frame: '#5a3820' };
    box(H.x - 0.06, H.y - 0.06, H.w + 0.12, H.d + 0.12, 0, 6, '#9a968b', '#8e8a7f', '#77736a');
    wall(H, 6, top, '#ad784c');
    for (let u = 0.12; u < H.w; u += 0.14) { const q = fY(H, u, u, 6, top); seg(q[0], q[3], '#8a5b38', 0.7); }
    for (let u = 0.12; u < H.d; u += 0.14) { const q = fX(H, u, u, 6, top); seg(q[0], q[3], '#70492c', 0.7); }
    for (let s = 0; s < S; s++) {
      const z = 6 + 22 * s;
      win(fY, H, 0.12, 0.42, z + 6, z + 18, litAt(h, s * 2), F);
      win(fY, H, H.w - 0.42, H.w - 0.12, z + 6, z + 18, litAt(h, s * 2 + 1), F);
      win(fX, H, 0.3, H.d - 0.3, z + 6, z + 18, litAt(h, s * 2 + 5), F);
    }
    door(fY, H, H.w * 0.42, H.w * 0.6, 6, 24, '#5a3820');
    hip(H, top, 26 + S * 3, 0.4, '#dbb66b', 10);
    const tp = P(H.x + H.w / 2, H.y + H.d / 2, top + 26 + S * 3);
    R.ctx.fillStyle = '#8f7038';
    R.ctx.fillRect(tp[0] - 2, tp[1] - 7, 4, 7);
  },
  kolonial(H, h) {
    const S = h.tier >= 4 ? 3 : h.tier >= 2 ? 2 : 1, top = 4 + 26 * S, A = h.paint ?? '#2f6b4f';
    box(H.x - 0.05, H.y - 0.05, H.w + 0.1, H.d + 0.1, 0, 4, '#cfc7b6', '#c3baa8', '#a99f8c');
    wall(H, 4, top, h.paint ? mix(h.paint, '#fbf6ea', 0.5) : '#f6f1e5'); // pastel walls in the paint colour
    const n = Math.max(2, Math.round(H.w / 0.62));
    for (let s = 0; s < S; s++) {
      const z = 4 + 26 * s;
      box(H.x - 0.04, H.y - 0.04, H.w + 0.08, H.d + 0.08, z + 23, z + 26, '#fffdf7', '#ece6d8', '#d5cfc1');
      for (let i = 0; i < n; i++) {
        const u = ((i + 0.5) * H.w) / n - 0.13;
        if (s === 0 && Math.abs(u + 0.13 - H.w / 2) < 0.3) continue;
        win(fY, H, u, u + 0.26, z + 6, z + 20, litAt(h, i + s * 3));
        poly(fY(H, u - 0.09, u - 0.01, z + 6, z + 20), A);
        poly(fY(H, u + 0.27, u + 0.35, z + 6, z + 20), A);
      }
      const m = Math.max(2, Math.round(H.d / 0.7));
      for (let i = 0; i < m; i++) {
        const u = ((i + 0.5) * H.d) / m - 0.12;
        win(fX, H, u, u + 0.24, z + 6, z + 20, litAt(h, i + s * 3 + 1));
        poly(fX(H, u - 0.08, u - 0.01, z + 6, z + 20), dk(A, 0.8));
        poly(fX(H, u + 0.25, u + 0.32, z + 6, z + 20), dk(A, 0.8));
      }
    }
    door(fY, H, H.w / 2 - 0.16, H.w / 2 + 0.16, 4, 22, '#5b3b2a');
    const px = H.x + H.w / 2 - 0.55;
    box(px, H.y + H.d, 1.1, 0.42, 0, 4, '#e9e3d5', '#ddd6c6', '#c5bead');
    for (const u of [0.05, 0.35, 0.7, 0.98]) box(px + u, H.y + H.d + 0.3, 0.08, 0.08, 4, 30, null, '#ffffff', '#dcdcdc');
    box(px - 0.04, H.y + H.d - 0.04, 1.18, 0.5, 30, 33, '#fffdf7', '#ece6d8', '#d5cfc1');
    gableY({ x: px - 0.04, y: H.y + H.d - 0.04, w: 1.18, d: 0.5 }, 33, 9, 0.03, h.paint ? roofPaint(dk(h.paint, 0.86)) : '#6b7584', '#f6f1e5');
    const roof = h.paint ? roofPaint(dk(h.paint, 0.86)) : '#6b7584';
    hip(H, top, 20, 0.2, roof, 7);
    boxC(H.x + H.w * 0.75, H.y + H.d * 0.25, 0.18, 0.18, top + 6, top + 22, '#a9705a');
  },
  jepang(H, h) {
    const S = h.tier >= 2 ? 2 : 1, dark = '#4a3426', SH = { frame: dark, glass: '#f8f2e0', e: 0.02, ez: 0.6 };
    box(H.x - 0.06, H.y - 0.06, H.w + 0.12, H.d + 0.12, 0, 5, '#a19e96', '#97948c', '#7f7c74');
    box(H.x - 0.08, H.y + H.d, H.w + 0.16, 0.34, 3, 6, '#a8835a', '#94704b', '#7a5a39');
    wall(H, 5, 27, '#f2e9d2');
    for (let i = 0; i <= 4; i++) { const u = (i * H.w) / 4; poly(fY(H, Math.max(0, u - 0.03), Math.min(H.w, u + 0.03), 5, 27), dark, null); }
    for (let i = 0; i <= 3; i++) { const u = (i * H.d) / 3; poly(fX(H, Math.max(0, u - 0.03), Math.min(H.d, u + 0.03), 5, 27), dk(dark, 0.8), null); }
    poly(fY(H, 0, H.w, 15, 16.5), dark, null);
    poly(fX(H, 0, H.d, 15, 16.5), dk(dark, 0.8), null);
    win(fY, H, 0.08, H.w * 0.22, 6.5, 14.5, litAt(h, 0), { ...SH, grid: 3 });
    win(fY, H, H.w * 0.78, H.w - 0.08, 6.5, 14.5, litAt(h, 1), { ...SH, grid: 3 });
    door(fY, H, H.w * 0.4, H.w * 0.6, 5, 15, '#8a6a45');
    win(fX, H, 0.1, H.d - 0.1, 6.5, 14.5, litAt(h, 3), { ...SH, grid: 5 });
    if (S >= 2) {
      hip(H, 27, 8, 0.48, '#3e4652', 4);
      const U = { x: H.x + H.w * 0.2, y: H.y + H.d * 0.2, w: H.w * 0.6, d: H.d * 0.6 };
      wall(U, 30, 47, '#f2e9d2');
      win(fY, U, 0.08, U.w - 0.08, 33, 44, litAt(h, 5), { ...SH, grid: 4 });
      win(fX, U, 0.1, U.d - 0.1, 33, 44, litAt(h, 6), { ...SH, grid: 3 });
      hip(U, 47, 13, 0.32, '#3e4652', 6);
    } else hip(H, 27, 15, 0.48, '#3e4652', 7);
    const c1 = P(H.x - 0.48, H.y + H.d + 0.48, 27), c2 = P(H.x + H.w + 0.48, H.y + H.d + 0.48, 27);
    poly([c1, [c1[0] - 5, c1[1] - 6], [c1[0] + 3, c1[1] - 1]], '#3e4652');
    poly([c2, [c2[0] + 5, c2[1] - 6], [c2[0] - 3, c2[1] - 1]], '#323945');
    const tl = P(H.x + H.w + 0.25, H.y + H.d + 0.25);
    R.ctx.fillStyle = '#9c9a92'; R.ctx.fillRect(tl[0] - 2, tl[1] - 9, 4, 9);
    R.ctx.fillStyle = '#b2b0a8'; R.ctx.fillRect(tl[0] - 4, tl[1] - 12, 8, 3);
  },
  joglo(H, h) {
    const S = h.tier >= 2 ? 2 : 1, F = { frame: '#5a3a22' };
    box(H.x - 0.1, H.y - 0.1, H.w + 0.2, H.d + 0.55, 0, 6, '#b8ad98', '#a89d88', '#8f846f');
    const I = { x: H.x + 0.12, y: H.y + 0.08, w: H.w - 0.24, d: H.d - 0.4 };
    wall(I, 6, 27, '#8f5e39');
    for (let u = 0.15; u < I.w; u += 0.3) poly(fY(I, u, u + 0.2, 10, 23), null, 'rgba(255,220,160,.25)');
    win(fY, I, 0.12, 0.38, 11, 21, litAt(h, 0), F);
    win(fY, I, I.w - 0.38, I.w - 0.12, 11, 21, litAt(h, 1), F);
    door(fY, I, I.w / 2 - 0.22, I.w / 2, 6, 23, '#6b4527');
    door(fY, I, I.w / 2, I.w / 2 + 0.22, 6, 23, '#6b4527');
    win(fX, I, 0.2, I.d - 0.2, 11, 21, litAt(h, 2), F);
    for (let i = 0; i < 4; i++) { const u = 0.08 + (i * (H.w - 0.26)) / 3; box(H.x + u, H.y + H.d + 0.22, 0.1, 0.1, 6, 27, null, '#5a3a22', '#45301c'); }
    hip({ x: H.x - 0.02, y: H.y - 0.02, w: H.w + 0.04, d: H.d + 0.4 }, 27, 9, 0.42, '#7a5434', 4);
    const Tg = { x: H.x + H.w * 0.28, y: H.y + H.d * 0.22, w: H.w * 0.44, d: H.w * 0.44 };
    wall(Tg, 31, 37, '#6b4527');
    hip(Tg, 37, 22 + S * 8, 0.16, '#5e4129', 7);
    const tp = P(Tg.x + Tg.w / 2, Tg.y + Tg.d / 2, 37 + 22 + S * 8);
    circ(tp[0], tp[1] - 3, 3, '#d9a441');
  },
};

/** Name plate: every house has a simple one; followers get a gold, lit plate. */
export function namePlate(h: RenderHouse) {
  const H = houseRect(h);
  const x = h.lot.zone === 'rakyat' ? H.x - 0.12 : H.x - 0.22, y = H.y + H.d + (h.lot.zone === 'rakyat' ? 0.3 : 0.22);
  const p = P(x, y);
  const c = R.ctx;
  c.fillStyle = h.followed ? '#6b5320' : '#6b4a2e';
  c.fillRect(p[0] - 1, p[1] - (h.followed ? 16 : 12), 2, h.followed ? 16 : 12);
  if (h.followed) {
    box(x - 0.06, y - 0.03, 0.42, 0.03, 12, 22, null, '#f5c542', '#c99a2e');
    const s = P(x + 0.15, y, 17);
    circ(s[0], s[1], 2.2, '#fff6c8');
    const lamp = P(x - 0.06, y, 23);
    circ(lamp[0], lamp[1], 1.6, '#fff3c0');
    R.glows.push([lamp[0], lamp[1], 16]);
  } else box(x - 0.04, y - 0.03, 0.32, 0.03, 9, 15, null, '#fbf7ee', '#ddd6c6');
}

export function drawHouse(h: RenderHouse) {
  const H = houseRect(h);
  if (h.build?.state === 'lot') return lotSign(h.lot);
  if (h.build?.state === 'build') return rakyatBuild(h);
  const s = h.scaleY ?? 1;
  if (s <= 0.01) return;
  shadow(H, h.tier === 0 ? 30 : 30 + h.tier * 16);
  const body = (hh: RenderHouse) => withScaleY(H.x + H.w / 2, H.y + H.d / 2, s, () => {
    if (hh.tier === 0 || !hh.theme) rakyat(H, hh);
    else THEME[hh.theme](H, hh);
  });
  const w = h.paintWipe;
  if (!w || w.u >= 1) body(h);
  else {
    body({ ...h, paint: w.from });
    if (w.u > 0) {
      const x0 = P(H.x, H.y + H.d)[0] - 30, x1 = P(H.x + H.w, H.y)[0] + 30, xe = x0 + (x1 - x0) * w.u;
      const c = R.ctx;
      c.save();
      c.beginPath();
      c.rect(x0, -1e5, xe - x0, 2e5);
      c.clip();
      body(h);
      c.restore();
    }
  }
  if (s > 0.95) namePlate(h);
}

/** Yard extras that depend on tier (pool, gate). Drawn in the ground pass. */
export function drawYard(h: RenderHouse) {
  if (h.lot.zone !== 'elite' || (h.scaleY ?? 1) < 0.5) return;
  const L = h.lot;
  if (h.tier >= 3) {
    const p = h.tier === 3 ? { x: L.x + 2.75, y: L.y + 0.1, w: 1.25, d: 2.2 } : { x: L.x + 3.25, y: L.y + 0.1, w: 0.95, d: 2.5 };
    poly([P(p.x, p.y), P(p.x + p.w, p.y), P(p.x + p.w, p.y + p.d), P(p.x, p.y + p.d)], '#eef1ef', 'rgba(0,0,0,.25)');
    const w = [P(p.x + 0.1, p.y + 0.1), P(p.x + p.w - 0.1, p.y + 0.1), P(p.x + p.w - 0.1, p.y + p.d - 0.1), P(p.x + 0.1, p.y + p.d - 0.1)];
    poly(w, '#4fb8e2', null);
    for (let i = 0; i < 4; i++) { const f = (R.t * 0.15 + i / 4) % 1; seg([w[0][0] + (w[3][0] - w[0][0]) * f, w[0][1] + (w[3][1] - w[0][1]) * f], [w[1][0] + (w[2][0] - w[1][0]) * f, w[1][1] + (w[2][1] - w[1][1]) * f], 'rgba(255,255,255,.35)', 1); }
    if (R.night > 0.1) { const m = P(p.x + p.w / 2, p.y + p.d / 2); R.glows.push([m[0], m[1], 30]); }
  }
}
