import { R, circ, clamp, easeOut, lerp } from './draw';

const COLS = ['#ff5d73', '#ffd34d', '#4fd1c5', '#7c8cff', '#7bd96b'];

export function confetti(x: number, y: number, t: number, s = 1) {
  const c = R.ctx;
  for (let i = 0; i < 40; i++) {
    const a = i * 2.39996, sp = (22 + (i % 6) * 8) * s;
    const px = x + Math.cos(a) * sp * t * 1.3, py = y - Math.abs(Math.sin(a)) * sp * t * 1.8 + 60 * s * t * t;
    c.fillStyle = COLS[i % 5];
    c.save(); c.translate(px, py); c.rotate(t * 8 + i); c.fillRect(-2 * s, -1.2 * s, 4 * s, 2.4 * s); c.restore();
  }
}

export function dust(x: number, y: number, s = 1) {
  const c = R.ctx;
  c.save();
  for (let i = 0; i < 7; i++) {
    const a = (R.t * 1.2 + i / 7) % 1, an = i * 2.1;
    c.globalAlpha = (1 - a) * 0.7;
    circ(x + Math.cos(an) * (14 + a * 22) * s, y - a * 14 * s + Math.sin(an) * 6 * s, (5 + a * 8) * s, '#e9e1d2');
  }
  c.restore();
}

export function sparkle(x: number, y: number, t: number, s = 1) {
  const c = R.ctx;
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 8; i++) {
    const a = (t * 1.5 + i / 8) % 1, an = i * 0.8;
    const px = x + Math.cos(an) * (10 + i * 4) * s, py = y - a * 30 * s - i * 2;
    c.globalAlpha = Math.sin(a * Math.PI);
    c.strokeStyle = '#fff3b0';
    c.lineWidth = 1.6;
    const r = (3 + 2 * Math.sin(R.t * 10 + i)) * s;
    c.beginPath(); c.moveTo(px - r, py); c.lineTo(px + r, py); c.moveTo(px, py - r); c.lineTo(px, py + r); c.stroke();
  }
  c.restore();
}

/** u: 0..1 lifecycle (grow, hold, fade) */
export function cloud(x: number, y: number, Rr: number, u: number) {
  const a = u < 0.2 ? u / 0.2 : u > 0.75 ? (1 - u) / 0.25 : 1;
  const c = R.ctx;
  c.save();
  c.globalAlpha = clamp(a);
  for (let i = 0; i < 16; i++) {
    const an = i * 2.4, rr = Rr * (0.35 + ((i * 37) % 10) / 16);
    const s = Rr * 0.4 * (0.85 + 0.25 * Math.sin(R.t * 3 + i));
    circ(x + Math.cos(an) * rr, y + Math.sin(an) * rr * 0.5 - Rr * 0.3, s, i % 3 ? '#f4f1ea' : '#dcd6cc', 'rgba(0,0,0,.12)');
  }
  c.restore();
}

export function poof(x: number, y: number, t: number) {
  if (t > 1) return;
  cloud(x, y, 30, t);
}

export function fireworks(x: number, y: number, t: number) {
  const c = R.ctx;
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let b = 0; b < 6; b++) {
    if (t < b * 0.45) continue;
    const tt = (((t - b * 0.45) % 2.7) + 2.7) % 2.7;
    const bx = x + [-90, 70, -30, 110, -120, 20][b], by = y - [60, 90, 120, 50, 100, 140][b], col = COLS[b % 5];
    if (tt < 0.4) circ(bx, lerp(y + 80, by, tt / 0.4), 2.2, col);
    else if (tt < 1.9) {
      const u = (tt - 0.4) / 1.5;
      c.globalAlpha = 1 - u;
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2, rr = easeOut(u) * 46;
        circ(bx + Math.cos(a) * rr, by + Math.sin(a) * rr + u * u * 18, 2.2, col);
      }
      c.globalAlpha = 1;
    }
  }
  c.restore();
}

export function hearts(x: number, y: number, t: number) {
  const c = R.ctx;
  c.save();
  c.font = '16px system-ui';
  c.textAlign = 'center';
  for (let i = 0; i < 6; i++) {
    const a = (t * 0.8 + i / 6) % 1;
    c.globalAlpha = Math.sin(a * Math.PI);
    c.fillText('❤️', x + Math.sin(i * 2 + t * 2) * 16, y - a * 60);
  }
  c.restore();
}
