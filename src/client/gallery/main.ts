// Dev page: every house design × every `cat` colour side by side (/gallery).
import { PAINTS, THEME_LABEL, THEMES, TIERS, type LotZone, type Theme, type Tier } from '../../shared/config';
import { footprint, type Lot } from '../../shared/map';
import { P, R, ground } from '../renderer/draw';
import { drawHouse, type RenderHouse } from '../renderer/houses';

const params = new URLSearchParams(location.search);
const only = params.get('tema') as Theme | null;
const rows: { label: string; tier: Tier; theme: Theme | null }[] = [{ label: 'Rumah Rakyat (BTN)', tier: 0, theme: null }];
for (const th of only ? [only] : THEMES) for (const t of [1, 2, 3, 4] as Tier[]) if (only || t <= 2) rows.push({ label: `${THEME_LABEL[th]} · T${t} ${TIERS[t].name}`, tier: t, theme: th });
const cols: [string, string | null][] = [['asli', null], ...Object.entries(PAINTS)];

const CW = 150, RH = 210, LX = 230, TOP = 40;
const cv = document.querySelector('canvas')!;
const dpr = window.devicePixelRatio || 1;
cv.width = (LX + cols.length * CW) * dpr;
cv.height = (TOP + rows.length * RH) * dpr;
cv.style.width = LX + cols.length * CW + 'px';
const ctx = cv.getContext('2d')!;
R.ctx = ctx;

function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#1a1d24';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.font = '600 13px system-ui';
  ctx.fillStyle = '#cfd6e6';
  cols.forEach(([n], i) => ctx.fillText(n, LX + i * CW + CW / 2 - ctx.measureText(n).width / 2, 24));
  rows.forEach((r, j) => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#cfd6e6';
    ctx.fillText(r.label, 12, TOP + j * RH + RH / 2);
    const zone: LotZone = TIERS[r.tier].zone;
    const sz = footprint(zone, r.tier);
    const lot: Lot = { id: 'g', zone, x: 0, y: 0, sz, bx: 0, by: 0, row: 0 };
    const Z = Math.min(1.3, 1.7 / sz);
    cols.forEach(([, hex], i) => {
      const [cx, cy] = P(sz / 2, sz / 2);
      R.Z = Z; R.LW = 1 / Z; R.lits = []; R.glows = [];
      ctx.setTransform(dpr * Z, 0, 0, dpr * Z, dpr * (LX + i * CW + CW / 2 - cx * Z), dpr * (TOP + j * RH + RH * 0.72 - cy * Z));
      ground(-0.3, -0.3, sz + 0.6, sz + 0.6, '#7dbb63', null);
      const h: RenderHouse = { lot, tier: r.tier, theme: r.theme, paint: hex, followed: false, seed: 0x5a5a5a };
      drawHouse(h);
    });
  });
}
draw();
