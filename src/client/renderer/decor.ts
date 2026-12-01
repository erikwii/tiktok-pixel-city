// Static city dressing (trees, paths, lamps) and civic facilities.
import { COL_LAND, LOTS, MAP_H, ROAD_X, NBX, NBY, PER, blockKind, blockOrigin, civicBlock, type CivicId } from '../../shared/map';
import {
  OUT, P, R, box, boxC, circ, clamp, dk, door, ell, fX, fY, gableY, ground, hip, lerp, mulberry, poly, seg, wall, win, type Rect,
} from './draw';

export interface Decal { x: number; y: number; w: number; d: number; col: string }
export interface Prop { t: 'tree' | 'palm' | 'hedge' | 'flowers' | 'lamp' | 'bench'; x: number; y: number; s?: number; w?: number; d?: number }

export const decals: Decal[] = [];
export const props: Prop[] = [];

(function generate() {
  for (let by = 0; by < NBY; by++)
    for (let bx = 0; bx < NBX; bx++) {
      const k = blockKind(bx, by), { x0, y0 } = blockOrigin(bx, by);
      if (k === 'rakyat') {
        decals.push({ x: x0, y: y0 + 2.05, w: 5, d: 0.5, col: '#d8cfbd' });
        props.push({ t: 'tree', x: x0 + 1.6, y: y0 + 2.95, s: 0.75 }, { t: 'tree', x: x0 + 3.3, y: y0 + 2.95, s: 0.75 });
      } else if (k === 'cluster') {
        // 4 lots side by side; each has a deep front yard toward the street (+y)
        decals.push({ x: x0, y: y0 + 4.7, w: COL_LAND[bx], d: 0.3, col: '#d8cfbd' }); // sidewalk
        for (let i = 1; i < 4; i++) props.push({ t: 'hedge', x: x0 + i * 2.5 - 0.06, y: y0 + 2.25, w: 0.12, d: 2.35 });
      } else if (k === 'elite') {
        props.push({ t: 'palm', x: x0 + 4.5, y: y0 + 4.45, s: 1.1 }, { t: 'tree', x: x0 + 0.4, y: y0 + 4.5, s: 1.05 }, { t: 'flowers', x: x0 + 1.6, y: y0 + 4.6 });
      }
    }
  for (const l of LOTS) {
    if (l.zone === 'rakyat') decals.push({ x: l.x + 0.64, y: l.y + l.sz, w: 0.34, d: l.row ? 0.55 : 0.6, col: '#ddd5c4' });
    else if (l.zone === 'cluster') {
      const cx0 = l.x - 0.45, front = l.y + l.sz, street = l.y - 0.35 + 4.7;
      decals.push({ x: cx0 + 0.15, y: front + 0.5, w: 2.2, d: street - front - 0.5, col: '#8fcb72' }); // lawn
      decals.push({ x: l.x + 0.95, y: front, w: 0.6, d: street - front, col: '#c9c3b6' }); // carport / driveway
      for (let k = 0; k < 4; k++) decals.push({ x: l.x + 0.25, y: front + 0.15 + k * 0.62, w: 0.36, d: 0.32, col: '#ddd5c4' }); // stepping stones
      props.push(
        { t: 'hedge', x: cx0 + 0.15, y: street - 0.16, w: 0.7, d: 0.12 },
        { t: 'flowers', x: l.x + 0.1, y: front + 0.25 },
        { t: 'flowers', x: l.x + 1.75, y: front + 0.25 },
        { t: 'tree', x: cx0 + 2.15, y: street - 0.5, s: 0.62 },
      );
    } else decals.push({ x: l.x + 0.9, y: l.y + 2.4, w: 0.7, d: 2.1, col: '#c9c3b6' });
  }
  for (let y = 0; y < MAP_H; y += PER) for (const x of ROAD_X) props.push({ t: 'lamp', x: x + 0.93, y: y + 0.93 });
})();

export const propKey = (p: Prop) => p.x + (p.w ?? 0) / 2 + p.y + (p.d ?? 0) / 2;

export function tree(x0: number, y0: number, s = 1, palm = false) {
  const [x, y] = P(x0, y0), c = R.ctx;
  ell(x + 4 * s, y, 10 * s, 4.5 * s, 'rgba(20,35,10,.22)');
  if (palm) {
    c.strokeStyle = '#8a6a45'; c.lineWidth = 3 * s;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 4 * s, y - 20 * s, x + 2 * s, y - 40 * s); c.stroke();
    const tx = x + 2 * s, ty = y - 40 * s;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      c.strokeStyle = i % 2 ? '#3f8a4a' : '#56a35e'; c.lineWidth = 4 * s;
      c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo(tx + Math.cos(a) * 12 * s, ty + Math.sin(a) * 5 * s - 8 * s, tx + Math.cos(a) * 20 * s, ty + Math.sin(a) * 8 * s + 4 * s); c.stroke();
    }
    return;
  }
  c.fillStyle = '#6b4a2e'; c.fillRect(x - 2 * s, y - 14 * s, 4 * s, 14 * s);
  circ(x, y - 24 * s, 14 * s, '#3f8a4a', OUT); circ(x - 8 * s, y - 18 * s, 9 * s, '#3f8a4a', OUT); circ(x + 8 * s, y - 19 * s, 9 * s, '#3a7f44', OUT);
  circ(x - 3 * s, y - 29 * s, 8 * s, '#5aa862'); circ(x + 4 * s, y - 23 * s, 4 * s, '#6cbb73');
}

export function drawProp(o: Prop) {
  switch (o.t) {
    case 'tree': return tree(o.x, o.y, o.s);
    case 'palm': return tree(o.x, o.y, o.s, true);
    case 'hedge': return box(o.x, o.y, o.w!, o.d!, 0, 7, '#6db357', '#5a9e46', '#4a8a39');
    case 'flowers': { const [x, y] = P(o.x, o.y); for (let i = 0; i < 7; i++) circ(x + ((i * 7) % 11) - 5, y - 2 - ((i * 5) % 5), 1.8, ['#ff6b8a', '#ffd34d', '#ffffff', '#c77dff'][i % 4]); return; }
    case 'bench': return box(o.x, o.y, 0.5, 0.15, 3, 5, '#9a6b3c', '#8a5d33', '#734b2a');
    case 'lamp': {
      const [x, y] = P(o.x, o.y), c = R.ctx;
      c.fillStyle = '#3a3d44'; c.fillRect(x - 1.2, y - 44, 2.4, 44); c.fillRect(x - 1.2, y - 44, 9, 2);
      const head: [number, number][] = [[x + 5, y - 42], [x + 11, y - 42], [x + 10, y - 39], [x + 6, y - 39]];
      poly(head, '#e9e4d2');
      R.lits.push(head);
      R.glows.push([x + 8, y - 40, 48]);
    }
  }
}

/* ---------------- civic facilities ---------------- */
export interface CivicState { built: Set<string>; goalId: string | null; goalPct: number }

function flag(x: number, y: number, h = 70) {
  const [px, py] = P(x, y), c = R.ctx, wv = Math.sin(R.t * 4) * 2;
  c.fillStyle = '#d9d9d9'; c.fillRect(px - 1, py - h, 2, h);
  poly([[px + 1, py - h], [px + 24, py - h + 2 + wv], [px + 24, py - h + 9 + wv], [px + 1, py - h + 7]], '#e23b3b', null);
  poly([[px + 1, py - h + 7], [px + 24, py - h + 9 + wv], [px + 24, py - h + 16 + wv], [px + 1, py - h + 14]], '#ffffff', null);
}

function crane(x: number, y: number, jibTo: number) {
  const c = R.ctx, t0 = P(x, y, 0), t1 = P(x, y, 150), j = P(jibTo, y, 150);
  c.strokeStyle = '#e0a32b'; c.lineWidth = R.LW * 3;
  c.beginPath(); c.moveTo(t0[0], t0[1]); c.lineTo(t1[0], t1[1]); c.lineTo(j[0], j[1]); c.moveTo(t1[0], t1[1]); c.lineTo(t1[0] + 30, t1[1] + 8); c.stroke();
  c.lineWidth = R.LW;
  c.beginPath();
  for (let z = 0; z < 150; z += 12) { const a = P(x, y, z), b = P(x, y, z + 12); c.moveTo(a[0] - 3, a[1]); c.lineTo(b[0] + 3, b[1]); }
  c.stroke();
  const hx = lerp(t1[0], j[0], 0.5 + 0.12 * Math.sin(R.t * 0.8)), hy = lerp(t1[1], j[1], 0.5);
  seg([hx, hy], [hx, hy + 70], '#444444', 1);
  c.fillStyle = '#e0a32b'; c.fillRect(hx - 4, hy + 70, 8, 6);
}

function site(x0: number, y0: number, pct: number) {
  ground(x0 + 0.3, y0 + 0.3, 4.4, 4.4, '#b98c5c', 'rgba(90,60,30,.4)');
  const H = { x: x0 + 0.8, y: y0 + 0.8, w: 3.4, d: 2.6 };
  const hgt = 5 + 30 * clamp(pct);
  boxC(H.x - 0.1, H.y - 0.1, H.w + 0.2, H.d + 0.2, 0, 4, '#d9d2c2');
  if (pct > 0.05) {
    wall(H, 4, hgt, '#e9e3d6');
    for (let i = 0; i < 6; i++) { const u = 0.25 + i * 0.52; if (hgt > 22) poly(fY(H, u, u + 0.26, 10, 20), '#5d6874', null); }
  }
  const c = R.ctx;
  c.lineWidth = R.LW * 1.5; c.strokeStyle = '#b07a3e'; c.beginPath();
  for (let u = -0.2; u <= H.w + 0.2; u += 0.68) { const a = P(H.x + u, H.y + H.d + 0.2, 0), b = P(H.x + u, H.y + H.d + 0.2, 52); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }
  for (let z = 10; z <= 50; z += 10) { const a = P(H.x - 0.2, H.y + H.d + 0.2, z), b = P(H.x + H.w + 0.2, H.y + H.d + 0.2, z), d = P(H.x + H.w + 0.2, H.y - 0.2, z); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(d[0], d[1]); }
  c.stroke();
  crane(H.x + H.w + 0.6, H.y + 0.2, H.x - 1.2);
}

function emptyPlot(x0: number, y0: number) {
  const c = R.ctx;
  for (let i = 0; i <= 10; i++) {
    for (const [px, py] of [[x0 + 0.3 + i * 0.44, y0 + 4.7], [x0 + 4.7, y0 + 0.3 + i * 0.44]]) {
      const p = P(px, py); c.fillStyle = '#c9b48a'; c.fillRect(p[0] - 1, p[1] - 7, 2, 7);
    }
  }
  const s = P(x0 + 2.5, y0 + 4.6);
  c.fillStyle = '#6b4a2e'; c.fillRect(s[0] - 1, s[1] - 22, 2, 22);
  box(x0 + 2.2, y0 + 4.55, 0.6, 0.03, 14, 26, null, '#fbf7ee', '#ddd6c6');
}

function taman(x0: number, y0: number) {
  ground(x0, y0 + 2.3, 5, 0.4, '#e2d6b8', 'rgba(0,0,0,.1)');
  ground(x0 + 2.3, y0, 0.4, 5, '#e2d6b8', 'rgba(0,0,0,.1)');
  const items: [number, number, () => void][] = [];
  for (const [a, b] of [[0.6, 0.6], [4.4, 0.6], [0.6, 4.4], [4.4, 4.4], [1.3, 1.4], [3.8, 3.8], [1.2, 3.9], [3.7, 1.2]]) items.push([a, b, () => tree(x0 + a, y0 + b, 1)]);
  items.push([2.5, 2.5, () => {
    const [x, y] = P(x0 + 2.5, y0 + 2.5), c = R.ctx;
    ell(x, y, 30, 15, '#cfc8b8'); ell(x, y - 2, 26, 12.5, '#5cbfe4'); ell(x, y - 2, 10, 5, '#cfc8b8');
    c.fillStyle = '#cfc8b8'; c.fillRect(x - 2, y - 20, 4, 18);
    c.fillStyle = 'rgba(200,240,255,.9)';
    for (let i = 0; i < 10; i++) { const a = (R.t * 1.4 + i / 10) % 1, an = (i / 10) * Math.PI * 2; c.fillRect(x + Math.cos(an) * a * 16, y - 20 + (-Math.sin(a * Math.PI) * 10 + a * 18) + Math.sin(an) * a * 6, 1.8, 1.8); }
  }]);
  items.push([1.5, 2.05, () => box(x0 + 1.5, y0 + 2.05, 0.5, 0.15, 3, 5, '#9a6b3c', '#8a5d33', '#734b2a')]);
  items.push([3.1, 2.05, () => box(x0 + 3.1, y0 + 2.05, 0.5, 0.15, 3, 5, '#9a6b3c', '#8a5d33', '#734b2a')]);
  items.sort((a, b) => a[0] + a[1] - b[0] - b[1]).forEach((i) => i[2]());
}

function sekolah(x0: number, y0: number) {
  ground(x0 + 0.5, y0 + 2.9, 4, 1.8, '#7cc46a', 'rgba(255,255,255,.7)');
  seg(P(x0 + 2.5, y0 + 2.9), P(x0 + 2.5, y0 + 4.7), 'rgba(255,255,255,.8)', 1.5);
  const H = { x: x0 + 0.6, y: y0 + 0.6, w: 3.8, d: 1.6 };
  box(H.x - 0.05, H.y - 0.05, H.w + 0.1, H.d + 0.1, 0, 3, '#d2cabb', '#c3baa8', '#a99f8c');
  wall(H, 3, 50, '#f4efe2');
  poly(fY(H, 0, H.w, 3, 10), '#c0392b', null);
  for (let r = 0; r < 2; r++) for (let i = 0; i < 7; i++) { const u = 0.15 + i * 0.52; if (r === 0 && i === 3) continue; win(fY, H, u, u + 0.3, 13 + r * 18, 25 + r * 18, (i + r) % 2 === 0); }
  for (let i = 0; i < 2; i++) win(fX, H, 0.25 + i * 0.7, 0.55 + i * 0.7, 13, 25, i === 0);
  door(fY, H, 1.72, 2.08, 3, 24, '#5b3b2a');
  hip(H, 50, 16, 0.2, '#c9603f', 7);
  flag(x0 + 2.5, y0 + 2.6, 80);
}

function balai(x0: number, y0: number) {
  const H = { x: x0 + 0.8, y: y0 + 0.7, w: 3.4, d: 2.4 };
  boxC(H.x - 0.12, H.y - 0.12, H.w + 0.24, H.d + 0.24, 0, 5, '#d9d2c2');
  for (let i = 0; i < 3; i++) boxC(H.x + 1.05, H.y + H.d + 0.12 + i * 0.15, 1.3, 0.15, 0, 5 - i * 1.6, '#e2dccd');
  wall(H, 5, 40, '#f6f2e8');
  for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) { const u = 0.25 + i * 0.52, z = 10 + r * 15; if (r === 0 && i >= 2 && i <= 3) continue; win(fY, H, u, u + 0.26, z, z + 10, (i + r) % 3 !== 0); }
  for (let i = 0; i < 4; i++) { const u = 0.3 + i * 0.55; win(fX, H, u, u + 0.24, 10, 20, i % 2 === 0); win(fX, H, u, u + 0.24, 25, 35, i % 2 === 1); }
  const pc = { x: H.x + 1.05, y: H.y + H.d, w: 1.3, d: 0.4 };
  for (let i = 0; i < 4; i++) box(pc.x + 0.05 + i * 0.38, pc.y + 0.25, 0.1, 0.1, 5, 40, null, '#ffffff', '#dcdcdc');
  box(pc.x - 0.04, pc.y - 0.04, pc.w + 0.08, pc.d + 0.08, 40, 43, '#fffdf7', '#ece6d8', '#d5cfc1');
  gableY({ x: pc.x - 0.04, y: pc.y - 0.04, w: pc.w + 0.08, d: pc.d + 0.08 }, 43, 14, 0.04, '#b5452f', '#f6f2e8');
  door(fY, H, 1.5, 1.9, 5, 25, '#5b3b2a');
  hip(H, 40, 16, 0.2, '#b5452f', 7);
  const T = { x: H.x + 1.45, y: H.y + 0.95, w: 0.5, d: 0.5 };
  wall(T, 48, 82, '#f6f2e8');
  const cf = P(T.x + T.w / 2, T.y + T.d, 72), c = R.ctx;
  ell(cf[0], cf[1], 7, 6, '#fffdf2');
  c.strokeStyle = '#333'; c.lineWidth = R.LW;
  c.beginPath(); c.moveTo(cf[0], cf[1]); c.lineTo(cf[0], cf[1] - 4.5); c.moveTo(cf[0], cf[1]); c.lineTo(cf[0] + 3.5, cf[1] + 1); c.stroke();
  hip(T, 82, 14, 0.1, '#b5452f', 4);
  flag(T.x + T.w / 2 + 0.6, T.y + T.d / 2 + 0.6, 130);
}

function pasar(x0: number, y0: number) {
  const H = { x: x0 + 0.7, y: y0 + 0.6, w: 3.6, d: 2.2 };
  box(H.x - 0.05, H.y - 0.05, H.w + 0.1, H.d + 0.1, 0, 3, '#cfc6b3', '#c3baa8', '#a99f8c');
  wall({ x: H.x + 0.2, y: H.y + 0.2, w: H.w - 0.4, d: H.d - 0.4 }, 3, 18, '#e8dfcc');
  for (let i = 0; i < 6; i++) box(H.x + i * 0.7, H.y + H.d - 0.05, 0.08, 0.08, 3, 26, null, '#7a6a55', '#5f5241');
  hip(H, 26, 18, 0.25, '#3f8a5a', 6);
  const cols = ['#e23b3b', '#3f7fd9', '#e0a32b', '#3fa45b', '#8e5bd1', '#e06aa6'];
  for (let i = 0; i < 6; i++) {
    const S: Rect = { x: x0 + 0.4 + i * 0.72, y: y0 + 3.5, w: 0.55, d: 0.5 };
    boxC(S.x, S.y, S.w, S.d, 0, 9, '#b08350');
    for (let j = 0; j < 3; j++) poly([P(S.x, S.y + S.d + 0.15, 13), P(S.x + S.w, S.y + S.d + 0.15, 13), P(S.x + S.w, S.y + S.d * (j / 3), 17), P(S.x, S.y + S.d * (j / 3), 17)], j % 2 ? '#ffffff' : cols[i], null);
    for (let k = 0; k < 3; k++) { const p = P(S.x + 0.12 + k * 0.15, S.y + S.d + 0.02, 9.5); circ(p[0], p[1], 1.8, ['#ff8a3d', '#7bd96b', '#ffd34d'][k]); }
  }
}

function stadion(x0: number, y0: number) {
  const cx = x0 + 2.5, cy = y0 + 2.5, n = 28;
  const ring = (rx: number, ry: number, z: number, a: number) => P(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, z);
  const quad = (i: number) => {
    const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2;
    poly([ring(2.3, 2.3, 22, a), ring(2.3, 2.3, 22, b), ring(1.5, 1.5, 6, b), ring(1.5, 1.5, 6, a)], i % 2 ? '#c9ced8' : '#b9bfcb', 'rgba(0,0,0,.15)');
  };
  const back: number[] = [], front: number[] = [];
  for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2; (Math.sin(a) + Math.cos(a) < 0 ? back : front).push(i); }
  for (const i of back) quad(i);
  const field: [number, number][] = [];
  for (let i = 0; i < n; i++) field.push(ring(1.5, 1.5, 4, (i / n) * Math.PI * 2));
  poly(field, '#5fb34a', 'rgba(255,255,255,.6)');
  seg(P(cx - 1.2, cy + 1.2, 4), P(cx + 1.2, cy - 1.2, 4), 'rgba(255,255,255,.7)', 1.2);
  for (const i of front) {
    const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2;
    poly([ring(2.3, 2.3, 0, a), ring(2.3, 2.3, 0, b), ring(2.3, 2.3, 22, b), ring(2.3, 2.3, 22, a)], '#8f97a6', 'rgba(0,0,0,.2)');
  }
  for (const [a, b] of [[x0 + 0.2, y0 + 0.2], [x0 + 4.8, y0 + 0.2], [x0 + 0.2, y0 + 4.8], [x0 + 4.8, y0 + 4.8]]) {
    const p = P(a, b), c = R.ctx;
    c.fillStyle = '#5b606b'; c.fillRect(p[0] - 1.5, p[1] - 90, 3, 90);
    c.fillStyle = '#f4f4f4'; c.fillRect(p[0] - 7, p[1] - 96, 14, 7);
    R.lits.push([[p[0] - 7, p[1] - 96], [p[0] + 7, p[1] - 96], [p[0] + 7, p[1] - 89], [p[0] - 7, p[1] - 89]]);
    R.glows.push([p[0], p[1] - 92, 60]);
  }
}

function bandara(x0: number, y0: number) {
  ground(x0 + 0.2, y0 + 3.2, 4.6, 1.2, '#4a4d55', null);
  for (let i = 0; i < 6; i++) ground(x0 + 0.5 + i * 0.75, y0 + 3.75, 0.4, 0.1, '#f0f0f0', null);
  const T = { x: x0 + 0.5, y: y0 + 0.5, w: 2.8, d: 1.4 };
  wall(T, 0, 24, '#e9edf2');
  win(fY, T, 0.1, T.w - 0.1, 4, 20, true, { glass: '#5b88b0', frame: '#cfd6de', grid: 8, e: 0.02, ez: 0.8 });
  box(T.x - 0.1, T.y - 0.1, T.w + 0.2, T.d + 0.2, 24, 28, '#dfe4ea', '#cfd6de', '#b6bec8');
  const tw = { x: x0 + 3.8, y: y0 + 0.6, w: 0.45, d: 0.45 };
  wall(tw, 0, 62, '#e9edf2');
  box(tw.x - 0.12, tw.y - 0.12, tw.w + 0.24, tw.d + 0.24, 62, 72, '#46637f', '#5b88b0', '#46637f');
  box(tw.x - 0.15, tw.y - 0.15, tw.w + 0.3, tw.d + 0.3, 72, 75, '#dfe4ea', '#cfd6de', '#b6bec8');
  const px = x0 + 1.9, py = y0 + 2.5;
  box(px - 0.9, py - 0.12, 1.8, 0.24, 6, 13, '#ffffff', '#f2f2f2', '#d8d8d8');
  poly([P(px - 0.1, py - 0.12, 9), P(px + 0.25, py - 0.12, 9), P(px - 0.2, py - 1.2, 9)], '#e6e6e6');
  poly([P(px - 0.1, py + 0.12, 9), P(px + 0.25, py + 0.12, 9), P(px - 0.2, py + 1.2, 9)], '#f2f2f2');
  poly([P(px - 0.9, py, 13), P(px - 0.65, py, 13), P(px - 0.85, py, 26)], '#3f7fd9');
}

function masjid(x0: number, y0: number) {
  const H = { x: x0 + 1.0, y: y0 + 1.0, w: 3.0, d: 3.0 };
  boxC(H.x - 0.15, H.y - 0.15, H.w + 0.3, H.d + 0.3, 0, 4, '#e2dccd');
  wall(H, 4, 34, '#fbf8f0');
  for (let i = 0; i < 4; i++) { const u = 0.3 + i * 0.7; if (i === 1 || i === 2) continue; win(fY, H, u, u + 0.3, 10, 26, true, { glass: '#2f8f6a' }); win(fX, H, u, u + 0.3, 10, 26, true, { glass: '#2f8f6a' }); }
  door(fY, H, 1.2, 1.8, 4, 28, '#2f8f6a');
  box(H.x, H.y, H.w, H.d, 34, 37, '#ece6d8', '#e2dccd', '#cfc8b8');
  const top = P(H.x + H.w / 2, H.y + H.d / 2, 37), c = R.ctx;
  c.beginPath(); c.arc(top[0], top[1], 46, Math.PI, 0); c.fillStyle = '#2f8f6a'; c.fill(); c.strokeStyle = OUT; c.lineWidth = R.LW; c.stroke();
  c.beginPath(); c.arc(top[0] - 12, top[1] - 18, 16, Math.PI * 1.1, Math.PI * 1.6); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 4; c.stroke();
  circ(top[0], top[1] - 50, 4, '#f5c542');
  const M = { x: x0 + 4.2, y: y0 + 0.6, w: 0.4, d: 0.4 };
  wall(M, 0, 100, '#fbf8f0');
  box(M.x - 0.06, M.y - 0.06, M.w + 0.12, M.d + 0.12, 70, 74, '#ece6d8', '#e2dccd', '#cfc8b8');
  const mt = P(M.x + M.w / 2, M.y + M.d / 2, 100);
  c.beginPath(); c.arc(mt[0], mt[1], 10, Math.PI, 0); c.fillStyle = '#2f8f6a'; c.fill();
}

export function stage(x0: number, y0: number) {
  const x = x0 + 1.2, y = y0 + 0.55;
  boxC(x, y - 0.05, 2.6, 0.1, 8, 46, '#b8312b');
  poly(fY({ x, y: y - 0.05, w: 2.6, d: 0.1 }, 0.25, 2.35, 24, 42), '#f5c542');
  box(x, y, 2.6, 1.5, 0, 8, '#a3734a', '#956a43', '#7b5534');
  poly([P(x + 1.05, y, 8.1), P(x + 1.55, y, 8.1), P(x + 1.55, y + 1.5, 8.1), P(x + 1.05, y + 1.5, 8.1)], '#c0392b', null);
  for (let i = 0; i < 3; i++) box(x + 1.05, y + 1.5 + i * 0.18, 0.5, 0.18, 0, 8 - i * 2.6 - 2.6, '#bfb3a0', '#b0a491', '#94897a');
  boxC(x + 1.9, y + 0.4, 0.3, 0.25, 8, 20, '#6b4527');
}

function alun(x0: number, y0: number) {
  for (let i = 1; i < 5; i++) {
    seg(P(x0 + i, y0), P(x0 + i, y0 + 5), 'rgba(0,0,0,.06)', 1);
    seg(P(x0, y0 + i), P(x0 + 5, y0 + i), 'rgba(0,0,0,.06)', 1);
  }
  tree(x0 + 0.45, y0 + 0.5, 1.35);
  stage(x0, y0);
  tree(x0 + 4.55, y0 + 0.5, 1.35);
  flag(x0 + 0.5, y0 + 4.5);
  flag(x0 + 4.5, y0 + 4.5);
}

const BUILT: Record<CivicId, (x0: number, y0: number) => void> = { taman, sekolah, balai, pasar, stadion, bandara, masjid, alun };

export function civicKey(id: CivicId) {
  const b = civicBlock(id);
  return b.x0 + b.y0 + 5;
}

export function drawCivic(id: CivicId, st: CivicState) {
  const { x0, y0 } = civicBlock(id);
  if (id === 'alun' || id === 'masjid' || st.built.has(id)) return BUILT[id](x0, y0);
  if (st.goalId === id) return site(x0, y0, st.goalPct);
  emptyPlot(x0, y0);
}

export const civicTileColor: Record<CivicId, string> = {
  sekolah: '#86bf6a', taman: '#8fcf72', alun: '#ddd4c3', balai: '#d6cdb9', pasar: '#d3cab7', stadion: '#86bf6a', bandara: '#9cc58a', masjid: '#ddd4c3',
};

