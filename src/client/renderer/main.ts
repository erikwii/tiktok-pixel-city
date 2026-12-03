import { CONFIG } from '../../shared/config';
import { CIVIC_BX, CIVIC_ORDER, LOT_BY_ID, MAP_H, MAP_W, COL_LAND, NBX, NBY, PER, ROAD_X, blockKind, colOf, footprint, isRoad } from '../../shared/map';
import type { CityView, Cutscene } from '../../shared/protocol';
import { connect } from '../net';
import { civicKey, civicTileColor, decals, drawCivic, drawProp, propKey, props } from './decor';
import { P, R, clamp, dk, ground, hash, mulberry, poly, seg } from './draw';
import { poof } from './fx';
import { drawHouse, drawYard, houseRect, lotSign, type RenderHouse } from './houses';
import { CH, CW, drawHud, setHudCtx, toasts } from './hud';
import { car, faces, person } from './people';
import { cam, camUpdate, fmtClock, playScene, setClockOffset, visitorSpot, type Drawable } from './scene';

const canvas = document.getElementById('cv') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const S = canvas.width / CW; // output scale (1080 / 720)
R.ctx = ctx;
setHudCtx(ctx);
const params = new URLSearchParams(location.search);
const SAFE = params.has('safe');

let city: CityView | null = null;
let cs: Cutscene | null = null;
let csLocalStart = 0;
let clockOffset = 0; // serverNow - Date.now()
const perfNow = () => performance.now() / 1000;

connect('renderer', (m) => {
  if (m.t === 'state') {
    clockOffset = m.city.serverNow - Date.now();
    setClockOffset(clockOffset);
    trackRemovals(m.city);
    city = m.city;
  } else if (m.t === 'cutscene') {
    cs = m.cs;
    const elapsed = Math.max(0, (Date.now() + clockOffset - m.cs.startedAt) / 1000);
    csLocalStart = perfNow() - elapsed;
  } else if (m.t === 'toast') toasts.push({ text: m.text, at: perfNow() });
});

/* -------- houses that disappear get a poof -------- */
const poofs: { x: number; y: number; at: number }[] = [];
let lastHouses = new Map<string, string>();
function trackRemovals(next: CityView) {
  const now = new Map(next.houses.map((h) => [h.id, h.lotId]));
  const inCutscene = new Set(cs?.houses.map((h) => h.houseId));
  // houses that pop up without their own cutscene (overflowing build queue, grace moves)
  if (lastHouses.size)
    for (const [id, lotId] of now) {
      if (lastHouses.get(id) === lotId || inCutscene.has(id)) continue;
      const l = LOT_BY_ID.get(lotId);
      if (l) poofs.push({ x: l.x + l.sz / 2, y: l.y + l.sz / 2, at: perfNow() });
    }
  for (const [id, lotId] of lastHouses) {
    if (now.get(id) === lotId) continue;
    const l = LOT_BY_ID.get(lotId);
    if (l) poofs.push({ x: l.x + l.sz / 2, y: l.y + l.sz / 2, at: perfNow() });
  }
  lastHouses = now;
}

/* -------- ambient traffic -------- */
const rng = mulberry(9);
const walkers = Array.from({ length: 90 }, () => {
  const ax = rng() < 0.5, k = ax ? Math.floor(rng() * (NBY + 1)) * PER : ROAD_X[Math.floor(rng() * (NBX + 1))];
  return { ax, lane: k + (rng() < 0.5 ? 0.07 : 0.93), p: rng() * MAP_W, v: (rng() < 0.5 ? -1 : 1) * (0.25 + rng() * 0.25), sh: ['#e05a4f', '#4f86e0', '#f2c14e', '#5bbf73', '#b06ad9', '#f28c38', '#f4f4f4', '#2bb3b3'][Math.floor(rng() * 8)] };
});
const cars = Array.from({ length: 22 }, () => {
  const ax = rng() < 0.5, k = ax ? Math.floor(rng() * (NBY + 1)) * PER : ROAD_X[Math.floor(rng() * (NBX + 1))], v = (rng() < 0.5 ? -1 : 1) * (1 + rng() * 0.8);
  return { ax, lane: k + (v > 0 ? 0.32 : 0.68), p: rng() * MAP_W, v, col: ['#d94b4b', '#3f7fd9', '#3fa45b', '#e0a32b', '#8e5bd1', '#f4f4f1', '#2f3338'][Math.floor(rng() * 7)] };
});
const wrap = (v: number, m: number) => ((v % m) + m) % m;

/* -------- day / night -------- */
const FORCE_HOUR = params.has('jam') ? Number(params.get('jam')) : null; // e.g. ?jam=20 to preview night
function dayPhase() {
  if (FORCE_HOUR != null) return wrap(FORCE_HOUR / 24, 1);
  if (!city) return 0.3;
  const len = CONFIG.dayLengthMin * 60_000;
  return wrap((Date.now() + clockOffset - city.dayStart) / len + 0.25, 1); // start the session at 06:00
}
function nightAmount(p: number) {
  // 0..1 = 00:00..24:00 ; dark from 19:00 to 05:00 with 1h fades
  const h = p * 24;
  if (h >= 6 && h < 18) return 0;
  if (h >= 18 && h < 19.5) return (h - 18) / 1.5;
  if (h >= 4.5 && h < 6) return 1 - (h - 4.5) / 1.5;
  return 1;
}
const clockLabel = (p: number) => {
  const m = Math.floor(p * 24 * 60), h = Math.floor(m / 60), mm = m % 60;
  return `${nightAmount(p) > 0.5 ? '🌙' : h < 10 ? '🌅' : '☀️'} ${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
};

/* -------- world pass -------- */
function tileColor(x: number, y: number) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return (x * 7 + y * 13) % 5 === 0 ? '#6aa955' : '#70ae5b';
  if (isRoad(x, y)) return '#5b5f68';
  const bx = colOf(x), by = Math.floor(y / PER), k = blockKind(bx, by), v = (((x * 31 + y * 17) % 7) / 7) * 0.06;
  const base = k === 'civic' ? civicTileColor[CIVIC_ORDER[by]] : { rakyat: '#86bf6a', cluster: '#7dbb63', elite: '#74b55a' }[k];
  return dk(base, 0.97 + v);
}

function renderWorld(T: number, now: number) {
  R.lits = [];
  R.glows = [];
  faces.length = 0;
  const fr = playScene(cs, T, city, now);
  camUpdate(now);
  const Z = cam.z, [cx, cy] = P(cam.x, cam.y);
  R.Z = Z; R.OX = CW / 2 - cx * Z; R.OY = CH * 0.61 - cy * Z; R.LW = 1 / Z;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#6aa955';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(S * Z, 0, 0, S * Z, S * R.OX, S * R.OY);
  const vis = (wx: number, wy: number, m = 120) => {
    const sx = wx * Z + R.OX, sy = wy * Z + R.OY;
    return sx > -m && sx < CW + m && sy > -m && sy < CH + m * 1.6;
  };

  for (let y = -6; y < MAP_H + 6; y++)
    for (let x = -6; x < MAP_W + 6; x++) {
      const cc = P(x + 0.5, y + 0.5);
      if (!vis(cc[0], cc[1], 70)) continue;
      const col = tileColor(x, y);
      poly([P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)], col, col);
      if (x >= 0 && y >= 0 && x < MAP_W && y < MAP_H && isRoad(x, y)) {
        const vx = x % PER === 0, hz = y % PER === 0;
        if (vx && !hz) {
          ground(x, y, 0.13, 1, '#cbc4b5'); ground(x + 0.87, y, 0.13, 1, '#cbc4b5');
          if (y % 2) seg(P(x + 0.5, y + 0.2), P(x + 0.5, y + 0.8), '#e8e2c8', 1.6);
        } else if (hz && !vx) {
          ground(x, y, 1, 0.13, '#cbc4b5'); ground(x, y + 0.87, 1, 0.13, '#cbc4b5');
          if (x % 2) seg(P(x + 0.2, y + 0.5), P(x + 0.8, y + 0.5), '#e8e2c8', 1.6);
        } else for (let i = 0; i < 4; i++) { const f = 0.2 + i * 0.17; ground(x + f, y + 0.05, 0.08, 0.15, '#e8e4da'); }
      }
    }
  for (const d of decals) { const c = P(d.x + d.w / 2, d.y + d.d / 2); if (vis(c[0], c[1])) ground(d.x, d.y, d.w, d.d, d.col, 'rgba(0,0,0,.12)'); }

  // houses
  const list: RenderHouse[] = [];
  for (const h of city?.houses ?? []) {
    const ov = fr.overrides.get(h.id);
    if (ov?.hide) continue;
    list.push({ lot: LOT_BY_ID.get(h.lotId)!, tier: h.tier, theme: ov?.theme !== undefined ? ov.theme : h.theme, paint: h.paint, followed: h.followed, seed: hash(h.id), paintWipe: ov?.paintWipe });
  }
  for (const e of fr.extra) {
    const live = city?.houses.find((h) => h.id === e.houseId);
    list.push({ lot: LOT_BY_ID.get(e.snap.lotId)!, tier: e.snap.tier, theme: e.snap.theme, paint: live?.paint ?? null, followed: live?.followed ?? false, seed: hash(e.houseId.replace(':old', '')), scaleY: e.scaleY, build: e.build });
  }
  for (const h of list) { const r = houseRect(h), c = P(r.x + r.w / 2, r.y + r.d / 2); if (vis(c[0], c[1], 160)) drawYard(h); }

  const D: Drawable[] = [];
  for (const h of list) {
    const r = houseRect(h), k = r.x + r.w / 2 + r.y + r.d / 2, c = P(r.x + r.w / 2, r.y + r.d / 2);
    if (vis(c[0], c[1], 160)) D.push({ k, f: () => drawHouse(h) });
  }
  for (const rs of city?.reserved ?? []) {
    if (fr.hideReserved.has(rs.lotId)) continue;
    const l = LOT_BY_ID.get(rs.lotId)!;
    if (l.zone === 'elite') continue;
    const c = P(l.x + l.sz / 2, l.y + l.sz / 2);
    if (vis(c[0], c[1])) D.push({ k: l.x + l.y + l.sz, f: () => lotSign(l) });
  }
  for (const p of props) { const c = P(p.x, p.y); if (vis(c[0], c[1])) D.push({ k: propKey(p), f: () => drawProp(p) }); }
  const built = new Set(city?.built ?? []);
  if (fr.siteOverride) built.delete(fr.siteOverride);
  const goalId = fr.siteOverride ?? city?.goal?.id ?? null;
  const goalPct = fr.siteOverride ? 1 : city?.goal ? city.goal.cur / city.goal.max : 0;
  CIVIC_ORDER.forEach((id, by) => {
    const c = P(CIVIC_BX * PER + 3.5, by * PER + 3.5);
    if (vis(c[0], c[1], 300)) D.push({ k: civicKey(id), f: () => drawCivic(id, { built, goalId, goalPct }) });
  });
  for (const w of walkers) {
    const p = wrap(w.p + w.v * now, w.ax ? MAP_W : MAP_H), x = w.ax ? p : w.lane, y = w.ax ? w.lane : p, s = P(x, y);
    if (vis(s[0], s[1])) D.push({ k: x + y, f: () => person(x, y, { shirt: w.sh, walk: true, k: 0.9 }) });
  }
  for (const v of cars) {
    const p = wrap(v.p + v.v * now, v.ax ? MAP_W : MAP_H), x = v.ax ? p : v.lane, y = v.ax ? v.lane : p, s = P(x, y);
    if (vis(s[0], s[1])) D.push({ k: x + y, f: () => car(x, y, v.ax, v.col, false, R.night > 0.2) });
  }
  // named NPCs (penonton yang masuk live / share) walk on sidewalks near the camera
  (city?.npcs ?? []).forEach((n, i) => {
    const hsh = hash(n.id), ax = (hsh & 1) === 1;
    const ci = ROAD_X.reduce((b, r, j) => (Math.abs(r - cam.x) < Math.abs(ROAD_X[b] - cam.x) ? j : b), 0), lx = ROAD_X[Math.min(NBX, Math.max(0, ci + ((hsh >> 3) % 3 - 1)))], ly = Math.round(cam.y / PER) * PER + ((hsh >> 5) % 3 - 1) * PER;
    const t = wrap(now * 0.3 + (hsh % 100) / 10, 10), off = t < 5 ? t : 10 - t;
    const x = ax ? lx + 0.5 + off : lx + (i % 2 ? 0.07 : 0.93), y = ax ? ly + (i % 2 ? 0.07 : 0.93) : ly + 0.5 + off;
    const s = P(x, y);
    if (vis(s[0], s[1])) D.push({ k: x + y, f: () => person(x, y, { named: n.user, shirt: n.kind === 'share' ? '#5bbf73' : '#f2c14e', k: 0.95, walk: true }) });
  });
  // visitors stay at the house they visit for a minute
  for (const h of city?.houses ?? []) {
    if (!h.visitor || fr.hideVisitorOf.has(h.id) || h.visitorUntil <= Date.now() + clockOffset) continue;
    const [vx, vy] = visitorSpot(h), v = h.visitor, s = P(vx, vy);
    if (vis(s[0], s[1])) D.push({ k: vx + vy, f: () => person(vx, vy, { named: v, shirt: '#b06ad9', k: 1.15, wave: Math.sin(R.t * 3 + vx) > 0.6 }) });
  }
  D.push(...fr.actors);
  D.sort((a, b) => a.k - b.k);
  for (const d of D) d.f();
  for (const f of fr.fx) f();
  for (const p of poofs) { const q = P(p.x, p.y, 20); poof(q[0], q[1], now - p.at); }
  while (poofs.length && now - poofs[0].at > 1.2) poofs.shift();

  // night lighting
  if (R.night > 0.01) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = R.night * 0.78;
    ctx.fillStyle = '#2a3470';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(S * Z, 0, 0, S * Z, S * R.OX, S * R.OY);
    ctx.globalAlpha = R.night;
    for (const g of R.lits) poly(g, '#ffd57a', null);
    ctx.globalCompositeOperation = 'lighter';
    for (const [x, y, r] of R.glows) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,200,110,.5)'); g.addColorStop(1, 'rgba(255,200,110,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
  return fr;
}

/* -------- loop -------- */
function frame() {
  const now = perfNow();
  R.t = now;
  const phase = dayPhase();
  R.night = nightAmount(phase);
  const T = cs ? now - csLocalStart : 0;
  const fr = renderWorld(T, now);
  ctx.setTransform(S, 0, 0, S, 0, 0);
  if (city) {
    const toScreen = (x: number, y: number): [number, number] => [x * R.Z + R.OX, y * R.Z + R.OY];
    const focusIds = new Set(cs?.houses.map((h) => h.houseId));
    const tags: { x: number; y: number; text: string; gold: boolean }[] = [];
    if (R.Z > 1.25)
      for (const h of city.houses) {
        if (focusIds.has(h.id)) continue;
        const l = LOT_BY_ID.get(h.lotId)!, f = footprint(l.zone, h.tier), hx = l.x + f / 2, hy = l.y + f / 2, d = Math.hypot(hx - cam.x, hy - cam.y);
        if (d > (h.followed ? 4.5 : 3.2)) continue;
        const ht = h.tier === 0 ? 48 : h.tier >= 4 ? 110 : h.tier >= 2 ? 95 : 62;
        const [sx, sy] = toScreen(...P(hx, hy, ht));
        if (sy > 400 && sy < 1100) tags.push({ x: sx, y: sy, text: (h.followed ? '⭐ @' : '@') + h.owner.name, gold: h.followed });
      }
    for (const h of city.houses) {
      const left = Math.ceil((h.visitorUntil - (Date.now() + clockOffset)) / 1000);
      if (!h.visitor || left <= 0) continue;
      // the same viewer can be on screen twice (e.g. spotlighted at home): take the face at the visit spot
      const [vx, vy] = visitorSpot(h), foot = P(vx, vy);
      const f = faces
        .filter((q) => q.user !== 'PJ' && q.user.id === h.visitor!.id)
        .sort((a, b) => Math.hypot(a.x - foot[0], a.y - foot[1]) - Math.hypot(b.x - foot[0], b.y - foot[1]))[0];
      if (!f) continue;
      const [sx, sy] = toScreen(f.x, f.y);
      tags.push({ x: sx, y: sy - Math.max(16, f.r * R.Z * 1.08) - 26, text: `🏠 ${fmtClock(left)}`, gold: false });
    }
    const zoneTags: { x: number; y: number; text: string }[] = [];
    for (let by = 0; by < NBY; by += 3)
      for (const [bx, text] of [[1, '🏘 Perumahan Rakyat'], [4, '🏡 Perumahan Cluster'], [7, '✨ Kawasan Elite']] as const) {
        const [sx, sy] = toScreen(...P(ROAD_X[bx] + 1 + COL_LAND[bx] / 2, by * PER + 0.5, 2));
        if (sx > 60 && sx < 660 && sy > 420 && sy < 1100) zoneTags.push({ x: sx, y: sy, text });
      }
    drawHud({
      city, hud: fr.hud, progress: cs ? clamp(T / (cs.travel + cs.dur)) : 0, faces, toScreen, Z: R.Z,
      clockLabel: clockLabel(phase), tags, zoneTags, now, safe: SAFE,
    });
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
