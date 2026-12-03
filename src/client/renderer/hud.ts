// Screen-space overlay. Coordinates are in the 720×1280 design space.
import { THEME_LABEL } from '../../shared/config';
import type { CityView, GiftDef, UserRef } from '../../shared/protocol';
import { backOut, clamp, hash } from './draw';
import type { Face } from './people';
import type { SceneHud } from './scene';

export const CW = 720, CH = 1280;
let c: CanvasRenderingContext2D;
export const setHudCtx = (x: CanvasRenderingContext2D) => (c = x);

const avatars = new Map<string, HTMLImageElement | null>();
function img(url: string) {
  if (!avatars.has(url)) {
    avatars.set(url, null);
    const im = new Image();
    im.onload = () => avatars.set(url, im);
    im.src = url;
  }
  return avatars.get(url) ?? null;
}

export function txt(s: string, x: number, y: number, size: number, col = '#fff', weight = 600, align: CanvasTextAlign = 'left') {
  c.font = `${weight} ${size}px system-ui,-apple-system,sans-serif`;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillStyle = col;
  c.fillText(s, x, y);
}
export function pill(x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient, stroke?: string) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = 2; c.stroke(); }
}
const ucolor = (u: UserRef | 'PJ') => (u === 'PJ' ? '#7d8494' : `hsl(${hash(u.name) % 360},55%,48%)`);
const initials = (u: UserRef | 'PJ') => (u === 'PJ' ? 'PJ' : u.name.replace(/[^a-z]/gi, '').slice(0, 2).toUpperCase() || '?');

/** Profile photo (pixelated when available) or colored initials. */
export function avatar(u: UserRef | 'PJ', x: number, y: number, r: number, ring = '#fff') {
  const im = u !== 'PJ' && u.avatar ? img(u.avatar) : null;
  c.save();
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = ucolor(u);
  c.fill();
  if (im) {
    c.clip();
    c.imageSmoothingEnabled = false;
    c.drawImage(im, x - r, y - r, r * 2, r * 2);
  } else txt(initials(u), x, y + 1, Math.round(r * 0.75), '#fff', 800, 'center');
  c.restore();
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.lineWidth = Math.max(2.5, r * 0.13);
  c.strokeStyle = ring;
  c.stroke();
}
export function emoji(e: string, x: number, y: number, size: number) {
  c.font = `${size}px system-ui`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(e, x, y);
}
export function tag(t: string, x: number, y: number, size: number, bg: string, fg: string) {
  c.font = `700 ${size}px system-ui,sans-serif`;
  const w = c.measureText(t).width + size * 0.9;
  pill(x - w / 2, y - size * 0.75, w, size * 1.5, size * 0.75, bg);
  txt(t, x, y + 1, size, fg, 700, 'center');
}
function bubble(text: string, x: number, y: number) {
  c.font = '600 22px system-ui,sans-serif';
  const w = Math.min(460, c.measureText(text).width + 30), h = 46, bx = Math.min(704 - w, Math.max(16, x - w / 2)), by = y - h - 14;
  pill(bx, by, w, h, 18, '#ffffff');
  c.beginPath(); c.moveTo(x - 10, by + h - 1); c.lineTo(x + 10, by + h - 1); c.lineTo(x, by + h + 13); c.fill();
  c.save(); c.beginPath(); c.rect(bx, by, w, h); c.clip();
  txt(text, bx + 15, by + h / 2 + 1, 22, '#1b1d24', 600);
  c.restore();
}

export function drawFaces(faces: Face[], toScreen: (x: number, y: number) => [number, number], Z: number) {
  for (const f of faces) {
    const [x, y] = toScreen(f.x, f.y), r = Math.max(16, f.r * Z * 1.08);
    c.globalAlpha = f.alpha;
    avatar(f.user, x, y, r, f.ring ?? '#ffffff');
    if (f.crown) emoji('👑', x, y - r - r * 0.38, Math.round(r * 0.95));
    c.globalAlpha = 1;
  }
}

function politics(city: CityView) {
  const p = city.politics;
  pill(16, 128, 688, 124, 22, 'rgba(14,17,26,.8)');
  if (p.mayor) {
    avatar(p.mayor.user, 74, 196, 40, '#f5c542');
    emoji('👑', 74, 148, 30);
    txt('WALI KOTA', 130, 162, 16, '#f5c542', 800);
    txt('@' + p.mayor.user.name, 130, 192, 28, '#fff', 800);
    const sp = p.speech ? ` · 📢 “${p.speech.slice(0, 26)}${p.speech.length > 26 ? '…' : ''}”` : '';
    txt(`🪙 ${p.mayor.coins}${sp}`, 130, 226, 16, '#c9cbd3', 500);
  } else {
    avatar('PJ', 74, 196, 40, '#9aa3b8');
    txt('WALI KOTA · KURSI KOSONG', 130, 162, 16, '#9aa3b8', 800);
    txt('Pj. Wali Kota', 130, 192, 28, '#fff', 800);
    txt(`Minimal 100 🪙${p.top ? ` · teratas @${p.top.user.name} ${p.top.coins}` : ''}`, 130, 226, 16, '#c9cbd3', 500);
  }
  ([['WAKIL', p.vice], ['DPRD', p.dprd]] as const).forEach(([lab, s], i) => {
    const y = 170 + i * 50;
    if (s) {
      avatar(s.user, 486, y, 19, '#cfd6e6');
      txt(lab, 514, y - 11, 13, '#9aa3b8', 800);
      txt('@' + s.user.name.slice(0, 13), 514, y + 10, 18, '#fff', 700);
      txt(s.coins + ' 🪙', 690, y, 16, '#f5c542', 700, 'right');
    } else {
      avatar('PJ', 486, y, 19, '#5b6170');
      txt(lab, 514, y - 11, 13, '#9aa3b8', 800);
      txt(`kosong · min ${lab === 'WAKIL' ? 50 : 20} 🪙`, 514, y + 10, 16, '#8f939c', 600);
    }
  });
}
function goal(city: CityView) {
  pill(16, 262, 688, 64, 18, 'rgba(14,17,26,.8)');
  const g = city.goal;
  if (!g) { txt('🏙 Semua fasilitas kota sudah dibangun!', 34, 294, 18, '#fff', 700); return; }
  txt(`${g.icon} Gotong royong: ${g.name}`, 34, 286, 18, '#fff', 700);
  txt(`${g.cur.toLocaleString('id')} / ${g.max.toLocaleString('id')} 🪙`, 686, 286, 18, '#7ee0a1', 800, 'right');
  pill(34, 306, 652, 10, 5, 'rgba(255,255,255,.14)');
  if (g.cur > 0) pill(34, 306, Math.max(10, (652 * g.cur) / g.max), 10, 5, '#3fcf7a');
}
function queue(city: CityView) {
  const x = 16, y = 336, q = city.queue;
  pill(x, y, 516, 42, 21, 'rgba(14,17,26,.8)');
  txt('🏗', x + 20, y + 21, 18);
  q.build.forEach((u, i) => avatar(u, x + 58 + i * 30, y + 21, 14));
  if (q.buildTotal > 3) txt('+' + (q.buildTotal - 3), x + 142, y + 21, 16, '#c9cbd3', 700);
  if (!q.buildTotal) txt('–', x + 50, y + 21, 16, '#8f939c', 700);
  txt('🎥', x + 186, y + 21, 18); // spotlight queue: likes, visits, paint, share
  q.like.forEach((u, i) => avatar(u, x + 224 + i * 30, y + 21, 14));
  if (q.likeTotal > 3) txt('+' + (q.likeTotal - 3), x + 308, y + 21, 16, '#c9cbd3', 700);
  if (!q.likeTotal) txt('–', x + 216, y + 21, 16, '#8f939c', 700);
  if (city.waiting) txt(`⏳ ${city.waiting} menunggu kavling`, x + 340, y + 21, 14, '#9aa3b8', 600);
}
function clock(label: string) {
  pill(544, 336, 160, 42, 21, 'rgba(14,17,26,.8)');
  txt(label, 624, 358, 17, '#fff', 700, 'center');
}
function card(cd: NonNullable<SceneHud['card']>, progress: number) {
  const w = 460, h = 104, x = (CW - w) / 2, y = 392;
  pill(x, y, w, h, 20, 'rgba(14,17,26,.86)', cd.col);
  avatar(cd.user, x + 52, y + 52, 34, '#fff');
  txt(cd.badge, x + 100, y + 26, 15, cd.col, 800);
  const title = cd.title ?? (cd.user === 'PJ' ? 'Pj. Wali Kota' : '@' + cd.user.name);
  txt(title.length > 26 ? title.slice(0, 25) + '…' : title, x + 100, y + 54, 26, '#fff', 800);
  txt(cd.sub, x + 100, y + 82, 17, '#c9cbd3', 600);
  c.fillStyle = 'rgba(255,255,255,.12)';
  c.fillRect(x + 20, y + h - 6, w - 40, 3);
  c.fillStyle = cd.col;
  c.fillRect(x + 20, y + h - 6, (w - 40) * clamp(progress), 3);
}
function banner(b: NonNullable<SceneHud['banner']>) {
  const k = backOut(clamp(b.c / 0.35)), a = clamp(b.c / 0.2);
  c.save();
  c.globalAlpha = a;
  c.translate(CW / 2, 548);
  c.scale(k, k);
  const g = c.createLinearGradient(-300, 0, 300, 0);
  g.addColorStop(0, '#b8862b'); g.addColorStop(0.5, '#f5c542'); g.addColorStop(1, '#b8862b');
  pill(-310, -48, 620, 96, 22, g);
  pill(-302, -40, 604, 80, 16, 'rgba(20,16,8,.84)');
  c.font = '900 34px system-ui';
  const ts = Math.min(34, 34 * (560 / Math.max(1, c.measureText(b.t).width)));
  txt(b.t, 0, -10, ts, '#ffe39a', 900, 'center');
  txt(b.s, 0, 24, 19, '#fff', 600, 'center');
  c.restore();
}
function plaque(p: NonNullable<SceneHud['plaque']>) {
  const x = 150, y = 630, w = 420, h = 64 + p.top.length * 28;
  pill(x, y, w, h, 14, '#5b4a36', '#d9b25a');
  pill(x + 10, y + 10, w - 20, h - 20, 10, '#7a6447');
  txt(p.title, CW / 2, y + 34, 18, '#ffe39a', 900, 'center');
  p.top.forEach((s, i) => txt(`${['🥇', '🥈', '🥉'][i]} @${s.user.name} · ${s.coins} 🪙`, CW / 2, y + 66 + i * 28, 19, '#fff', 700, 'center'));
}

const TOAST_SEC = 4;
export const toasts: { text: string; at: number }[] = [];
function drawToasts(now: number) {
  while (toasts.length && now - toasts[0].at > TOAST_SEC) toasts.shift();
  toasts.slice(-2).forEach((t, i, arr) => {
    const age = now - t.at, a = clamp(Math.min(age / 0.25, (TOAST_SEC - age) / 0.4));
    c.globalAlpha = a;
    c.font = '700 19px system-ui';
    const w = Math.min(680, c.measureText(t.text).width + 36), y = 812 - (arr.length - 1 - i) * 48;
    pill((CW - w) / 2, y - 21, w, 42, 21, 'rgba(14,17,26,.85)', '#f5c542');
    txt(t.text, CW / 2, y + 1, 19, '#fff', 700, 'center');
    c.globalAlpha = 1;
  });
}

/** Rotating "which gift gives what" board (GDD §2.2). */
function giftBoard(gifts: GiftDef[], now: number) {
  const tiers = [1, 2, 3, 4], tier = tiers[Math.floor(now / 20) % tiers.length];
  const list = gifts.filter((g) => g.tier === tier && g.theme).slice(0, 5);
  if (!list.length) return;
  // Viewers see *which gift to send* (its icon + name), not a coin price.
  const x = 496, y = 872, w = 212, row = 42, h = 40 + list.length * row;
  pill(x, y, w, h, 16, 'rgba(14,17,26,.8)');
  txt(`🎁 KIRIM → ${['', 'CLUSTER', 'ELITE', 'VILLA', 'MANSION'][tier]}`, x + 14, y + 22, 13, '#f5c542', 800);
  list.forEach((g, i) => {
    const ry = y + 58 + i * row, im = g.image ? img(g.image) : null;
    pill(x + 12, ry - 17, 34, 34, 9, 'rgba(255,255,255,.1)');
    if (im) c.drawImage(im, x + 14, ry - 15, 30, 30);
    else txt('🎁', x + 29, ry + 1, 20, '#fff', 400, 'center');
    const name = g.name.length > 15 ? g.name.slice(0, 14) + '…' : g.name;
    txt(name, x + 54, ry - 7, 14.5, '#fff', 800);
    txt(THEME_LABEL[g.theme!], x + 54, ry + 11, 12.5, '#9fb0c8', 600);
  });
}

function safeZones() {
  c.save();
  c.setLineDash([10, 8]);
  c.lineWidth = 2;
  c.strokeStyle = 'rgba(255,90,90,.9)';
  for (const [a, b, w, h, t] of [[0, 0, 720, 118, 'UI TikTok: profil host, penonton'], [0, 860, 480, 300, 'Kolom komentar TikTok'], [0, 1170, 720, 110, 'Tombol komentar / gift / like']] as const) {
    c.fillStyle = 'rgba(255,60,60,.16)';
    c.fillRect(a, b, w, h);
    c.strokeRect(a + 1, b + 1, w - 2, h - 2);
    txt(t, a + 16, b + 24, 15, '#ffb3b3', 700);
  }
  c.restore();
}

export interface HudInput {
  city: CityView;
  hud: SceneHud;
  progress: number;
  faces: Face[];
  toScreen: (x: number, y: number) => [number, number];
  Z: number;
  clockLabel: string;
  tags: { x: number; y: number; text: string; gold: boolean }[];
  zoneTags: { x: number; y: number; text: string }[];
  now: number;
  safe: boolean;
}

export function drawHud(o: HudInput) {
  const vg = c.createRadialGradient(CW / 2, CH * 0.61, 200, CW / 2, CH * 0.61, 820);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,.32)');
  c.fillStyle = vg;
  c.fillRect(0, 0, CW, CH);
  for (const z of o.zoneTags) tag(z.text, z.x, z.y, 17, 'rgba(20,24,36,.8)', '#ffe9a8');
  for (const t of o.tags) tag(t.text, t.x, t.y, 15, t.gold ? 'rgba(110,80,10,.85)' : 'rgba(15,18,28,.55)', t.gold ? '#ffe39a' : '#fff');
  drawFaces(o.faces, o.toScreen, o.Z);
  const faceTop = (u: UserRef) => {
    const f = o.faces.find((q) => q.user !== 'PJ' && q.user.id === u.id);
    if (!f) return null;
    const [x, y] = o.toScreen(f.x, f.y);
    return [x, y - Math.max(16, f.r * o.Z * 1.08)] as const;
  };
  if (o.hud.bubble) { const p = faceTop(o.hud.bubble.user); if (p) bubble(o.hud.bubble.text, p[0], p[1]); }
  if (o.hud.chip) { const p = faceTop(o.hud.chip.user); if (p) tag(o.hud.chip.text, p[0], p[1] - 34, 19, '#f5c542', '#2a1d05'); }
  politics(o.city);
  goal(o.city);
  queue(o.city);
  clock(o.clockLabel);
  if (o.hud.card) card(o.hud.card, o.progress);
  if (o.hud.banner) banner(o.hud.banner);
  if (o.hud.plaque) plaque(o.hud.plaque);
  giftBoard(o.city.gifts, o.now);
  drawToasts(o.now);
  if (o.safe) safeZones();
}
