import type { UserRef } from '../../shared/protocol';
import { OUT, P, R, box, circ, dk, ell, fX, fY, poly } from './draw';

export interface Face {
  x: number;
  y: number;
  r: number;
  user: UserRef | 'PJ';
  ring?: string;
  crown?: boolean;
  alpha: number;
}
export const faces: Face[] = [];

export interface PersonOpt {
  shirt?: string;
  hair?: string;
  k?: number;
  z?: number;
  jump?: number;
  walk?: boolean;
  wave?: boolean;
  cheer?: boolean;
  sash?: boolean;
  alpha?: number;
  named?: UserRef | 'PJ';
  ring?: string;
  crown?: boolean;
}

/** Chibi character. Named characters get their profile photo drawn as the head in the HUD pass. */
export function person(gx: number, gy: number, o: PersonOpt = {}) {
  const c = R.ctx, k = o.k ?? 1;
  let [x, y] = P(gx, gy, o.z ?? 0);
  y -= o.jump ?? 0;
  c.save();
  if (o.alpha != null) c.globalAlpha = o.alpha;
  ell(x, y + 1, 5 * k, 2.2 * k, 'rgba(0,0,0,.22)');
  const step = o.walk ? Math.sin(R.t * 14) * 1.6 * k : 0;
  c.fillStyle = '#2b2b33';
  c.fillRect(x - 3.2 * k, y - 7 * k + Math.max(0, step), 2.6 * k, 7 * k - Math.max(0, step));
  c.fillRect(x + 0.6 * k, y - 7 * k + Math.max(0, -step), 2.6 * k, 7 * k - Math.max(0, -step));
  c.beginPath();
  c.roundRect(x - 4.8 * k, y - 17 * k, 9.6 * k, 11 * k, 2.5 * k);
  c.fillStyle = o.shirt ?? '#4f86e0';
  c.fill();
  c.strokeStyle = OUT;
  c.lineWidth = R.LW;
  c.stroke();
  if (o.sash) {
    c.fillStyle = '#f5c542';
    c.beginPath();
    c.moveTo(x - 4.8 * k, y - 17 * k); c.lineTo(x - 2.2 * k, y - 17 * k); c.lineTo(x + 4.8 * k, y - 9 * k); c.lineTo(x + 4.8 * k, y - 6.5 * k);
    c.closePath();
    c.fill();
  }
  c.fillStyle = '#f1c7a0';
  const wx = o.wave && !o.cheer ? (Math.sin(R.t * 14) > 0 ? 1.6 * k : 0) : 0;
  if (o.cheer || o.wave) c.fillRect(x + 4.6 * k + wx, y - 25 * k, 2.4 * k, 8.5 * k);
  else c.fillRect(x + 4.6 * k, y - 16 * k, 2.4 * k, 8 * k);
  if (o.cheer) c.fillRect(x - 7 * k, y - 25 * k, 2.4 * k, 8.5 * k);
  else c.fillRect(x - 7 * k, y - 16 * k, 2.4 * k, 8 * k);
  const hr = (o.named ? 9 : 5.8) * k, hy = y - 17 * k - hr + 2.5 * k;
  circ(x, hy, hr, '#f1c7a0', OUT);
  if (!o.named) {
    c.fillStyle = o.hair ?? '#3a2a20';
    c.beginPath();
    c.arc(x, hy - hr * 0.2, hr * 1.02, Math.PI, 0);
    c.fill();
  }
  c.restore();
  if (o.named) faces.push({ x, y: hy, r: hr, user: o.named, ring: o.ring, crown: o.crown, alpha: o.alpha ?? 1 });
}

export function car(gx: number, gy: number, alongX: boolean, col: string, dinas = false, lights = false) {
  const L = 0.66, Wd = 0.32;
  if (alongX) {
    box(gx - L / 2, gy - Wd / 2, L, Wd, 2, 9, dk(col, 1.1), col, dk(col, 0.72));
    box(gx - L * 0.25, gy - Wd / 2 + 0.03, L * 0.5, Wd - 0.06, 9, 15, '#bcd6e6', '#9fc3d8', '#7ea4bc');
  } else {
    box(gx - Wd / 2, gy - L / 2, Wd, L, 2, 9, dk(col, 1.1), col, dk(col, 0.72));
    box(gx - Wd / 2 + 0.03, gy - L * 0.25, Wd - 0.06, L * 0.5, 9, 15, '#bcd6e6', '#9fc3d8', '#7ea4bc');
  }
  if (dinas) {
    const p = P(gx + (alongX ? L / 2 - 0.05 : 0), gy + (alongX ? 0 : L / 2 - 0.05), 9);
    R.ctx.fillStyle = '#ccc';
    R.ctx.fillRect(p[0] - 0.5, p[1] - 10, 1, 10);
    poly([[p[0] + 0.5, p[1] - 10], [p[0] + 8, p[1] - 9], [p[0] + 8, p[1] - 6.5], [p[0] + 0.5, p[1] - 7.5]], '#e23b3b', null);
    poly([[p[0] + 0.5, p[1] - 7.5], [p[0] + 8, p[1] - 6.5], [p[0] + 8, p[1] - 4], [p[0] + 0.5, p[1] - 5]], '#fff', null);
  }
  if (lights) { const q = P(gx + (alongX ? L / 2 : 0), gy + (alongX ? 0 : L / 2), 5); R.glows.push([q[0], q[1], 22]); }
}

export function truck(gx: number, gy: number) {
  box(gx - 0.7, gy - 0.2, 0.85, 0.4, 3, 24, '#f4f1ea', '#e9e4d8', '#c9c3b6');
  poly(fY({ x: gx - 0.7, y: gy - 0.2, w: 0.85, d: 0.4 }, 0.12, 0.73, 8, 20), '#e0a32b', null);
  box(gx + 0.18, gy - 0.18, 0.34, 0.36, 3, 16, '#3f7fd9', '#3f7fd9', '#2f5fa3');
  poly(fX({ x: gx + 0.18, y: gy - 0.18, w: 0.34, d: 0.36 }, 0.05, 0.31, 10, 15), '#bcd6e6', null);
}
