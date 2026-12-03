// Turns a server Cutscene into camera moves, house overrides, actors and effects.
import { CONFIG, TIERS, THEME_LABEL, ZONE_LABEL } from '../../shared/config';
import { LOT_BY_ID, PER, civicBlock, footprint, type CivicId, type Lot } from '../../shared/map';
import type { CityView, Cutscene, CutsceneHouse, HouseSnap, SeatView, UserRef } from '../../shared/protocol';
import { P, R, backOut, boxC, clamp, ease, easeOut, lerp, mulberry, seg } from './draw';
import { cloud, confetti, dust, fireworks, hearts, sparkle } from './fx';
import { car, person, truck } from './people';

/* ---------------- camera ---------------- */
export const cam = { x: 20, y: 20, z: 1.2 };
/** serverNow - Date.now(), set by main */
export let clockOffsetMs = 0;
export const setClockOffset = (v: number) => (clockOffsetMs = v);
let tw: { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; t0: number; dur: number } | null = null;
export function camTo(x: number, y: number, z: number, now: number, dur = 1.2) {
  tw = { x0: cam.x, y0: cam.y, z0: cam.z, x1: x, y1: y, z1: z, t0: now, dur };
}
export function camSnap(x: number, y: number, z: number) {
  tw = null;
  cam.x = x; cam.y = y; cam.z = z;
}
export function camUpdate(now: number) {
  if (!tw) return;
  const u = clamp((now - tw.t0) / tw.dur), e = ease(u), dist = Math.hypot(tw.x1 - tw.x0, tw.y1 - tw.y0);
  const dip = Math.min(0.55, dist * 0.04) * Math.sin(Math.PI * u);
  cam.x = lerp(tw.x0, tw.x1, e);
  cam.y = lerp(tw.y0, tw.y1, e);
  cam.z = Math.max(0.6, lerp(tw.z0, tw.z1, e) - dip);
  if (u >= 1) tw = null;
}

/* ---------------- helpers ---------------- */
export type Drawable = { k: number; f: () => void };
export interface HouseOverride { hide?: boolean; theme?: HouseSnap['theme']; paintWipe?: { from: string | null; u: number } }
export interface ExtraHouse { snap: HouseSnap; owner: UserRef; scaleY: number; build?: { state: 'lot' | 'build'; prog: number }; houseId: string }

export interface SceneFrame {
  overrides: Map<string, HouseOverride>;
  extra: ExtraHouse[];
  actors: Drawable[];
  fx: (() => void)[];
  /** facilities to show as construction site during an opening cutscene */
  siteOverride: string | null;
  hideReserved: Set<string>;
  /** houses whose ambient visitor is drawn by the cutscene instead */
  hideVisitorOf: Set<string>;
  hud: SceneHud;
  focus: { x: number; y: number } | null;
}
export interface SceneHud {
  card: { badge: string; col: string; user: UserRef | 'PJ'; title?: string; sub: string } | null;
  banner: { t: string; s: string; c: number } | null;
  bubble: { user: UserRef; text: string } | null;
  chip: { user: UserRef; text: string } | null;
  plaque: { title: string; top: SeatView[] } | null;
}

const lotOf = (s: HouseSnap) => LOT_BY_ID.get(s.lotId)!;
const center = (s: HouseSnap) => { const l = lotOf(s), f = footprint(l.zone, s.tier); return { x: l.x + f / 2, y: l.y + f / 2, f, l }; };
const ownerAt = (s: HouseSnap) => { const c = center(s); return [c.l.x + c.f / 2 - 0.18, c.l.y + c.f + 0.42] as const; };
const mayorAt = (s: HouseSnap) => { const c = center(s); return [c.l.x + c.f / 2 + 0.34, c.l.y + c.f + 0.14] as const; };
const zoomFor = (l: Lot) => (l.zone === 'rakyat' ? 1.95 : l.zone === 'cluster' ? 1.8 : 1.5);
const alun = civicBlock('alun');

function mayorPerson(m: SeatView | null, x: number, y: number, o: Parameters<typeof person>[2] = {}) {
  if (m) person(x, y, { named: m.user, shirt: '#26314d', sash: true, ring: '#f5c542', crown: true, k: 1.3, ...o });
  else person(x, y, { named: 'PJ', shirt: '#6b707a', ring: '#cfd3dc', k: 1.3, ...o });
}

function addOwner(A: Drawable[], s: HouseSnap, user: UserRef, o: Parameters<typeof person>[2] = {}) {
  const [x, y] = ownerAt(s);
  A.push({ k: x + y + 0.03, f: () => person(x, y, { named: user, shirt: '#4f86e0', k: 1.3, ...o }) });
}
function addMayorPop(A: Drawable[], F: (() => void)[], m: SeatView | null, x: number, y: number, c: number) {
  A.push({ k: x + y + 0.02, f: () => mayorPerson(m, x, y, { wave: Math.sin(R.t * 2) > 0.4 }) });
  if (c >= 0 && c < 0.6) F.push(() => { const p = P(x, y, 20); sparkle(p[0], p[1], c, 1.2); });
}
function addMayorCar(A: Drawable[], m: SeatView | null, s: HouseSnap, c: number) {
  const { x: cx, l, f } = center(s), front = l.y + f, ry = Math.ceil(front / PER) * PER + 0.32, [mx, my] = mayorAt(s);
  const carX = lerp(cx - 7, cx + 0.5, easeOut(clamp(c / 0.9)));
  A.push({ k: carX + ry, f: () => car(carX, ry, true, '#1d2230', true, R.night > 0.2) });
  if (c < 0.9) return;
  const w = clamp((c - 0.9) / 0.55), px = lerp(cx + 0.5, mx, w), py = lerp(ry - 0.3, my, w);
  A.push({ k: px + py + 0.02, f: () => mayorPerson(m, px, py, { walk: w > 0 && w < 1, wave: w >= 1 && Math.sin(R.t * 2) > 0.4 }) });
}
/** Where a visitor stands at the house they visit. */
export const visitorSpot = (s: HouseSnap) => { const [x, y] = ownerAt(s); return [x - 0.45, y + 0.3] as const; };
export const fmtClock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
const fmtCard = (s: HouseSnap) => `${s.tier === 0 ? 'Rumah Rakyat' : TIERS[s.tier].name + (s.theme ? ' · ' + THEME_LABEL[s.theme] : '')}`;

/* ---------------- cutscene playback ---------------- */
let started = -1;

/** `T` = seconds since the cutscene started (travel included). */
export function playScene(cs: Cutscene | null, T: number, city: CityView | null, now: number): SceneFrame {
  const fr: SceneFrame = { overrides: new Map(), extra: [], actors: [], fx: [], siteOverride: null, hideReserved: new Set(), hideVisitorOf: new Set(), focus: null, hud: { card: null, banner: null, bubble: null, chip: null, plaque: null } };
  if (!cs) return fr;
  const c = T - cs.travel, A = fr.actors, F = fr.fx, H = fr.hud, mayor = city?.politics.mayor ?? cs.mayor;
  const e: CutsceneHouse | undefined = cs.houses[0];
  /** house timer counting down in real time (timers only run while live) */
  const timer = () => {
    const ms = Math.max(0, (cs.timerMs ?? 0) - (city?.live ? T * 1000 : 0));
    return fmtClock(Math.ceil(ms / 1000));
  };

  // camera cues (once per cutscene)
  const cues: [number, number, number, number][] = [];
  switch (cs.kind) {
    case 'build': case 'like': case 'random': case 'renov': case 'paint': case 'visit': {
      const ct = center(e.after);
      cues.push([0, ct.x, ct.y, cs.kind === 'like' || cs.kind === 'random' || cs.kind === 'visit' ? zoomFor(ct.l) - 0.15 : zoomFor(ct.l)]);
      break;
    }
    case 'montage': {
      const cs3 = cs.houses.map((h) => center(h.after));
      const mx = cs3.reduce((a, b) => a + b.x, 0) / cs3.length, my = cs3.reduce((a, b) => a + b.y, 0) / cs3.length;
      const spread = Math.max(...cs3.map((p) => Math.hypot(p.x - mx, p.y - my)));
      cues.push([0, mx, my, clamp(1.9 - spread * 0.18, 0.9, 1.9)]);
      break;
    }
    case 'upgrade': {
      const a = center(e.after);
      if (e.before && e.before.lotId !== e.after.lotId) {
        const b = center(e.before);
        cues.push([0, b.x, b.y, zoomFor(b.l)], [cs.travel + 2.2, a.x, a.y, zoomFor(a.l)]);
      } else cues.push([0, a.x, a.y, zoomFor(a.l)]);
      break;
    }
    case 'inaug': cues.push([0, alun.x0 + 2.5, alun.y0 + 1.9, 1.9]); break;
    case 'share': {
      if (e) { const ct = center(e.after); cues.push([0, ct.x, ct.y + 0.6, 1.7]); }
      else cues.push([0, alun.x0 + 2.5, alun.y0 + 5.3, 1.75]);
      break;
    }
    case 'open': { const b = civicBlock(cs.facility!.id as CivicId); cues.push([0, b.x0 + 2.5, b.y0 + 2.2, 1.3]); break; }
    case 'idle': cues.push([0, alun.x0 + 2.5, alun.y0 + 2.5, 1.1]); break;
  }
  if (started !== cs.id) {
    started = cs.id;
    (cue as { done: number }).done = 0;
  }
  for (let i = (cue as { done: number }).done; i < cues.length; i++) {
    if (T < cues[i][0]) break;
    const late = T - cues[i][0];
    if (late > cs.travel + 0.5) camSnap(cues[i][1], cues[i][2], cues[i][3]);
    else camTo(cues[i][1], cues[i][2], cues[i][3], now - late, cs.travel);
    (cue as { done: number }).done = i + 1;
  }
  const last = cues.filter((q) => T >= q[0]).pop();
  if (last) fr.focus = { x: last[1], y: last[2] };

  switch (cs.kind) {
    case 'build': {
      const ov = { snap: e.after, owner: e.owner, houseId: e.houseId, scaleY: 1, build: c < 1 ? { state: 'lot' as const, prog: 0 } : c < 4 ? { state: 'build' as const, prog: clamp((c - 1) / 3) } : undefined };
      fr.overrides.set(e.houseId, { hide: true });
      fr.extra.push(ov);
      addOwner(A, e.after, e.owner, { wave: c < 1.2, cheer: c >= 4, jump: c >= 4 ? Math.abs(Math.sin(R.t * 10)) * 5 : 0 });
      const [mx, my] = mayorAt(e.after);
      addMayorPop(A, F, mayor, mx, my, c);
      const ct = center(e.after);
      if (c >= 1 && c < 4) F.push(() => { const p = P(ct.x, ct.y + ct.f / 2, 0); dust(p[0], p[1]); });
      if (c >= 4) F.push(() => { const p = P(ct.x, ct.y, 50); confetti(p[0], p[1], c - 4); });
      H.card = { badge: '🏗 PEMBANGUNAN', col: '#f29f3d', user: e.owner, sub: c < 1 ? 'Menyiapkan kavling…' : c < 4 ? `Membangun… ${Math.round(clamp((c - 1) / 3) * 100)}%` : `Rumah Rakyat · ⏳ ${timer()}` };
      if (c >= 4) H.banner = { t: 'RUMAH JADI!', s: `@${e.owner.name} · Perumahan Rakyat`, c: c - 4 };
      if (c < 1.3) H.bubble = { user: e.owner, text: 'bangun 🏠' };
      break;
    }
    case 'montage': {
      for (const h of cs.houses) {
        fr.overrides.set(h.houseId, { hide: true });
        fr.extra.push({ snap: h.after, owner: h.owner, houseId: h.houseId, scaleY: 1, build: c < 1 ? { state: 'lot', prog: 0 } : c < 4 ? { state: 'build', prog: clamp((c - 1) / 3) } : undefined });
        addOwner(A, h.after, h.owner, { wave: c < 1.2, cheer: c >= 4, jump: c >= 4 ? Math.abs(Math.sin(R.t * 10 + h.houseId.length)) * 5 : 0 });
        const ct = center(h.after);
        if (c >= 4) F.push(() => { const p = P(ct.x, ct.y, 50); confetti(p[0], p[1], c - 4, 0.8); });
      }
      H.card = { badge: '🏗 PEMBANGUNAN BERSAMA', col: '#f29f3d', user: e.owner, title: cs.houses.map((h) => '@' + h.owner.name).join(', '), sub: c < 4 ? `${cs.houses.length} rumah dibangun sekaligus…` : 'Rumah Rakyat · ⏳ 5:00' };
      if (c >= 4) H.banner = { t: `${cs.houses.length} RUMAH JADI!`, s: 'Perumahan Rakyat makin ramai', c: c - 4 };
      break;
    }
    case 'upgrade': {
      const moved = !!e.before && e.before.lotId !== e.after.lotId;
      const growAt = !e.before ? 1 : moved ? 3.4 : 2.4;
      fr.overrides.set(e.houseId, { hide: true });
      fr.hideReserved.add(e.after.lotId);
      if (e.before && c < 2.2) fr.extra.push({ snap: e.before, owner: e.owner, houseId: e.houseId + ':old', scaleY: c < 1.2 ? 1 : 1 - easeOut(clamp((c - 1.2) / 1)) });
      if (c >= growAt) fr.extra.push({ snap: e.after, owner: e.owner, houseId: e.houseId, scaleY: backOut(clamp((c - growAt) / 1.3)) });
      const here = e.before && c < 2.2 ? e.before : e.after;
      const cheerAt = growAt + 1.8;
      if (!(moved && c >= 2.2 && c < growAt)) {
        addOwner(A, here, e.owner, { wave: c < 1.2, cheer: c >= cheerAt, jump: c >= cheerAt ? Math.abs(Math.sin(R.t * 10)) * 5 : 0 });
        const [mx, my] = mayorAt(here);
        addMayorPop(A, F, mayor, mx, my, c >= growAt ? c - growAt : c);
      }
      if (e.before && c >= 1.2 && c < 2.2) { const b = center(e.before); F.push(() => { const p = P(b.x, b.y + b.f / 2, 0); dust(p[0], p[1], 1.3); }); }
      if (c >= growAt && c < growAt + 1.6) { const a = center(e.after); F.push(() => { const p = P(a.x, a.y, 40); sparkle(p[0], p[1], c, 1.6); }); }
      if (c >= cheerAt) { const a = center(e.after); F.push(() => { const p = P(a.x, a.y, 70); confetti(p[0], p[1], c - cheerAt); }); }
      const zoneTo = ZONE_LABEL[lotOf(e.after).zone];
      H.card = { badge: '⬆️ NAIK TIER', col: '#4fd1c5', user: e.owner, sub: c < growAt ? `${e.before ? fmtCard(e.before) : 'Rumah baru'} → ${zoneTo}…` : `${fmtCard(e.after)} · ⏳ ${timer()}` };
      if (cs.gift && c < 1.6) H.chip = { user: e.owner, text: `🎁 ${cs.gift.name}` };
      if (moved && c >= 1.2 && c < growAt) H.banner = { t: `NAIK KE ${zoneTo.toUpperCase()}`, s: `${e.before ? fmtCard(e.before) : ''} → ${TIERS[e.after.tier].name}`, c: c - 1.2 };
      else if (c >= cheerAt) H.banner = { t: e.after.tier >= 2 ? `SELAMAT, ${TIERS[e.after.tier].name.toUpperCase()}!` : 'SELAMAT DATANG DI CLUSTER', s: `${e.after.theme ? THEME_LABEL[e.after.theme] : ''} · ⏳ ${timer()}`, c: c - cheerAt };
      break;
    }
    case 'renov': {
      const swapped = c >= 1.7;
      fr.overrides.set(e.houseId, { theme: swapped ? e.after.theme : e.before?.theme ?? e.after.theme });
      addOwner(A, e.after, e.owner, { cheer: c >= 3.4, jump: c >= 3.4 ? Math.abs(Math.sin(R.t * 10)) * 5 : 0 });
      addMayorCar(A, mayor, e.after, c);
      const ct = center(e.after);
      if (c >= 1 && c < 2.6) F.push(() => { const p = P(ct.x, ct.y, 10); cloud(p[0], p[1], 30 + ct.f * 12, (c - 1) / 1.6); });
      if (c >= 2.2 && c < 3.4) F.push(() => { const p = P(ct.x, ct.y, 40); sparkle(p[0], p[1], c, 1.6); });
      if (c >= 3.4) F.push(() => { const p = P(ct.x, ct.y, 60); confetti(p[0], p[1], c - 3.4); });
      const from = e.before?.theme ? THEME_LABEL[e.before.theme] : '';
      const to = e.after.theme ? THEME_LABEL[e.after.theme] : '';
      H.card = { badge: '🔨 RENOVASI', col: '#b06ad9', user: e.owner, sub: swapped ? `${fmtCard(e.after)} · ⏳ ${timer()} (reset)` : fmtCard(e.before ?? e.after) };
      if (cs.gift && c < 1.4) H.chip = { user: e.owner, text: `🎁 ${cs.gift.name}` };
      if (c >= 2.4) H.banner = { t: 'RENOVASI SELESAI', s: `${from} → ${to} · timer di-reset`, c: c - 2.4 };
      break;
    }
    case 'paint': {
      // 0–0.8 owner steps out with a bucket · 0.8–2.6 the new colour sweeps across · 2.8+ cheer
      const pt = cs.paint!, u = clamp((c - 0.8) / 1.8), ct = center(e.after), done = c >= 2.8;
      fr.overrides.set(e.houseId, { paintWipe: { from: pt.from, u } });
      addOwner(A, e.after, e.owner, { shirt: pt.to, cheer: done, jump: done ? Math.abs(Math.sin(R.t * 10)) * 5 : 0, wave: !done && c < 0.8 });
      const [ox, oy] = ownerAt(e.after);
      A.push({ k: ox + oy + 0.35, f: () => boxC(ox + 0.32, oy + 0.08, 0.16, 0.16, 0, 9, pt.to) });
      addMayorCar(A, mayor, e.after, c);
      if (u > 0 && u < 1) {
        // sparkles riding the wipe edge
        F.push(() => {
          const l = P(ct.l.x, ct.l.y + ct.f), r = P(ct.l.x + ct.f, ct.l.y), x = lerp(l[0] - 30, r[0] + 30, u);
          const top = P(ct.x, ct.y, 60 + ct.f * 12)[1];
          for (let i = 0; i < 5; i++) sparkle(x, lerp(top, l[1], (i + 0.5) / 5), c + i * 0.13, 0.5);
        });
      }
      if (done) F.push(() => { const p = P(ct.x, ct.y, 60); confetti(p[0], p[1], c - 2.8); });
      H.card = { badge: '🎨 CAT RUMAH', col: pt.to, user: e.owner, sub: `${fmtCard(e.after)} · warna ${pt.name}` };
      if (c < 1.6) H.chip = { user: e.owner, text: `🎨 cat ${pt.name}` };
      if (done) H.banner = { t: `CAT BARU: ${pt.name.toUpperCase()}!`, s: `Rumah @${e.owner.name}`, c: c - 2.8 };
      break;
    }
    case 'visit': {
      // visitor walks in from the street (0–1.6) → both wave · comment bubble · 1-minute countdown starts
      const v = cs.visitor!, [vx, vy] = visitorSpot(e.after), ct = center(e.after);
      const street = Math.ceil((ct.l.y + ct.f) / PER) * PER + 0.3, w = clamp(c / 1.6);
      const px = lerp(vx - 1.2, vx, w), py = lerp(street, vy, easeOut(w));
      fr.hideVisitorOf.add(e.houseId);
      A.push({ k: px + py, f: () => person(px, py, { named: v, shirt: '#b06ad9', k: 1.2, walk: w < 1, wave: w >= 1 && Math.sin(R.t * 3) > 0 }) });
      addOwner(A, e.after, e.owner, { wave: c > 1.2 && c < 3, cheer: c >= 3 && c < 3.8 });
      if (c >= 1.6 && c < 3) F.push(() => { const p = P(ct.x, ct.y, 70 + ct.f * 10); hearts(p[0], p[1], c - 1.6); });
      const left = Math.max(0, Math.ceil((city?.houses.find((h) => h.id === e.houseId)?.visitorUntil ?? 0) / 1000 - (Date.now() + clockOffsetMs) / 1000));
      H.card = { badge: '🏠 KUNJUNGAN', col: '#b06ad9', user: v, sub: `ke rumah @${e.owner.name} · ⏳ ${fmtClock(Math.min(CONFIG.visitSec, left || CONFIG.visitSec))}` };
      if (cs.comment && c >= 1.6) H.bubble = { user: v, text: cs.comment };
      if (c >= 1.6 && c < 3.6) H.banner = { t: 'ADA TAMU!', s: `@${v.name} bertamu ke @${e.owner.name}`, c: c - 1.6 };
      break;
    }
    case 'like': case 'random': {
      addOwner(A, e.after, e.owner, { wave: c > 2.6 && c < 3.6, shirt: '#f28c38' });
      addMayorCar(A, mayor, e.after, c);
      if (cs.kind === 'like' && c < 3) { const ct = center(e.after); F.push(() => { const p = P(ct.x, ct.y, 70 + ct.f * 10); hearts(p[0], p[1], c); }); }
      H.card = cs.kind === 'like'
        ? { badge: '❤️ 100 LIKE', col: '#ef4f7a', user: e.owner, sub: `${fmtCard(e.after)} · ⏳ ${timer()}` }
        : { badge: '🎲 SOROTAN ACAK', col: '#5b8def', user: e.owner, sub: `${fmtCard(e.after)} · ⏳ ${timer()}` };
      if (cs.comment && c >= 1.4) H.bubble = { user: e.owner, text: cs.comment };
      break;
    }
    case 'inaug': {
      const sx = alun.x0 + 2.45, sy = alun.y0 + 1.3, rng = mulberry(5);
      for (let i = 0; i < 16; i++) {
        const gx = alun.x0 + 1.0 + (i % 6) * 0.6 + rng() * 0.2, gy = alun.y0 + 2.9 + Math.floor(i / 6) * 0.55 + rng() * 0.15;
        const sh = ['#e05a4f', '#4f86e0', '#f2c14e', '#5bbf73', '#b06ad9', '#f28c38'][i % 6];
        A.push({ k: gx + gy, f: () => person(gx, gy, { shirt: sh, cheer: c > 3.5, jump: c > 3.5 ? Math.abs(Math.sin(R.t * 8 + i)) * 4 : 0 }) });
      }
      if (c < 2) {
        const u = clamp((c - 0.5) / 1.5), px = lerp(sx, sx + 1.15, u), alpha = 1 - clamp((c - 1.5) / 0.5);
        A.push({ k: sx + sy + 5, f: () => mayorPerson(cs.prevMayor, px, sy, { z: 8, walk: u > 0 && u < 1, alpha, crown: false }) });
      }
      let ky = alun.y0 + 2.55, kz = 0;
      if (c >= 2) {
        const u1 = clamp((c - 2) / 0.8), u2 = clamp((c - 2.8) / 0.7);
        ky = u2 > 0 ? lerp(alun.y0 + 2.05, sy, u2) : lerp(alun.y0 + 2.55, alun.y0 + 2.05, u1);
        kz = lerp(0, 8, u2);
      }
      const kx = sx, newM = cs.mayor;
      A.push({ k: kx + ky + 6, f: () => (c >= 3.5 ? mayorPerson(newM, kx, ky, { z: kz, cheer: c > 4.2, wave: c < 4.2 }) : person(kx, ky, { named: newM!.user, shirt: '#26314d', k: 1.3, z: kz, walk: c >= 2 && c < 3.5 })) });
      if (c >= 3.5 && c < 4.4) F.push(() => { const p = P(kx, ky, 30); sparkle(p[0], p[1], c, 1.6); });
      if (c >= 4) F.push(() => { const p = P(alun.x0 + 2.5, alun.y0 + 0.8, 60); fireworks(p[0], p[1], c - 4); if (c < 6.5) confetti(p[0], p[1] + 30, (c - 4) * 0.7, 1.3); });
      H.card = { badge: '🎖 PELANTIKAN', col: '#f5c542', user: newM!.user, sub: `Skor sesi 🪙 ${newM!.coins}${cs.prevMayor ? ' · menyalip @' + cs.prevMayor.user.name : ''}` };
      if (c < 2) H.banner = { t: 'PELANTIKAN WALI KOTA', s: `@${newM!.user.name} ${cs.prevMayor ? 'menyalip!' : 'tembus 100 koin!'}`, c };
      else if (c >= 3.5) H.banner = { t: 'WALI KOTA BARU', s: `@${newM!.user.name} dilantik 🎉`, c: c - 3.5 };
      break;
    }
    case 'share': {
      const u = cs.sharer!;
      let rx: number, ry: number;
      if (e) { const ct = center(e.after); rx = ct.x - 0.4; ry = Math.ceil((ct.l.y + ct.f) / PER) * PER + 0.32; }
      else { rx = alun.x0 + 2.2; ry = alun.y0 + 5 + 0.32; }
      const tx = lerp(rx - 8, rx, easeOut(clamp(c / 1.6)));
      A.push({ k: tx + ry, f: () => truck(tx, ry) });
      if (c >= 1.6) {
        const v = clamp((c - 1.6) / 0.6), px = lerp(rx - 0.1, rx + 0.5, v), py = lerp(ry - 0.1, ry - 0.55, v), j = v < 1 ? Math.sin(v * Math.PI) * 8 : 0;
        A.push({ k: px + py + 0.03, f: () => person(px, py, { named: u, shirt: '#5bbf73', k: 1.3, jump: j, wave: v >= 1 }) });
        for (let i = 0; i < 3; i++) if (c > 1.9 + i * 0.3) { const bx = rx - 0.7 + i * 0.22, by = ry - 0.5; A.push({ k: bx + by, f: () => boxC(bx, by, 0.18, 0.18, 0, 8, '#c9965a') }); }
        addMayorPop(A, F, mayor, rx + 1.1, ry - 0.7, c - 1.8);
      }
      H.card = { badge: '🚚 SHARE', col: '#5bbf73', user: u, sub: e ? 'Warga baru pindah ke kota · rumah +1:00' : 'Warga baru pindah ke kota' };
      if (c >= 2.2) H.banner = { t: 'WARGA BARU!', s: `@${u.name} membagikan live ini`, c: c - 2.2 };
      break;
    }
    case 'open': {
      const f = cs.facility!, b = civicBlock(f.id as CivicId);
      if (c < 1.8) fr.siteOverride = f.id;
      const ry = b.y0 + 4.35, rx0 = b.x0 + 1.8, rx1 = b.x0 + 3.2;
      A.push({ k: rx0 + ry + 0.1, f: () => {
        for (const x of [rx0, rx1]) { const p = P(x, ry); R.ctx.fillStyle = '#d9d9d9'; R.ctx.fillRect(p[0] - 1.2, p[1] - 18, 2.4, 18); }
        const a = P(rx0, ry, 15), z = P(rx1, ry, 15), m = P((rx0 + rx1) / 2, ry, 15);
        if (c < 3.7) seg(a, z, '#e23b3b', 3);
        else { const dr = clamp((c - 3.7) / 0.6) * 10; seg(a, [m[0] - 3, m[1] + dr], '#e23b3b', 3); seg(z, [m[0] + 3, m[1] + dr], '#e23b3b', 3); }
      } });
      const w = clamp((c - 2.4) / 1.1), my = lerp(ry + 1.2, ry + 0.25, w), mx = (rx0 + rx1) / 2;
      A.push({ k: mx + my, f: () => mayorPerson(mayor, mx, my, { walk: w > 0 && w < 1, cheer: c > 3.9 }) });
      const vice = city?.politics.vice, dprd = city?.politics.dprd;
      if (vice) A.push({ k: mx - 0.6 + my + 0.3, f: () => person(mx - 0.6, my + 0.3, { named: vice.user, shirt: '#8e5bd1', k: 1.2, walk: w > 0 && w < 1, cheer: c > 3.9 }) });
      if (dprd) A.push({ k: mx + 0.6 + my + 0.3, f: () => person(mx + 0.6, my + 0.3, { named: dprd.user, shirt: '#3fa45b', k: 1.2, walk: w > 0 && w < 1, cheer: c > 3.9 }) });
      if (c >= 1 && c < 2.6) F.push(() => { const p = P(b.x0 + 2.5, b.y0 + 2.2, 20); cloud(p[0], p[1], 110, (c - 1) / 1.6); });
      if (c >= 3.7) F.push(() => { const p = P(b.x0 + 2.5, b.y0 + 2, 100); fireworks(p[0], p[1], c - 3.7); if (c < 6) confetti(p[0], p[1] + 40, (c - 3.7) * 0.7, 1.4); });
      H.card = { badge: '🎀 PERESMIAN', col: '#f5c542', user: mayor?.user ?? 'PJ', sub: c < 1.8 ? `Gotong royong ${f.name} tercapai…` : `${f.icon} ${f.name} resmi dibuka!` };
      if (c >= 3.7) H.banner = { t: `PERESMIAN ${f.name.toUpperCase()}`, s: 'Hasil gotong royong warga', c: c - 3.7 };
      if (c >= 4.4 && f.top.length) H.plaque = { title: `PRASASTI ${f.name.toUpperCase()}`, top: f.top };
      break;
    }
    case 'idle':
      H.card = { badge: '🏙 PIXEL CITY', col: '#9aa3b8', user: 'PJ', title: 'Kota menunggu warga', sub: 'Komen "bangun" untuk dapat rumah!' };
      break;
  }
  return fr;
}
const cue = { done: 0 };
