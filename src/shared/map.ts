// Deterministic city layout shared by server (lot allocation) and renderer (drawing).
import type { LotZone, Tier } from './config';

export const PER = 6; // block period: 5 tiles of land + 1 tile road
export const NBX = 9;
export const NBY = 8;
export const MAP_W = NBX * PER + 1;
export const MAP_H = NBY * PER + 1;

export type BlockKind = LotZone | 'civic';
export type CivicId = 'sekolah' | 'taman' | 'alun' | 'balai' | 'pasar' | 'stadion' | 'bandara' | 'masjid';

/** Civic column (bx = 3) from top to bottom. */
export const CIVIC_ORDER: CivicId[] = ['sekolah', 'taman', 'alun', 'balai', 'pasar', 'stadion', 'bandara', 'masjid'];
export const CIVIC_BX = 3;

export function blockKind(bx: number, by: number): BlockKind {
  if (bx <= 2) return 'rakyat';
  if (bx === CIVIC_BX) return 'civic';
  if (bx <= 5) return 'cluster';
  return 'elite';
}

export const blockOrigin = (bx: number, by: number) => ({ x0: bx * PER + 1, y0: by * PER + 1 });

export function civicBlock(id: CivicId) {
  const by = CIVIC_ORDER.indexOf(id);
  return { bx: CIVIC_BX, by, ...blockOrigin(CIVIC_BX, by) };
}

export interface Lot {
  id: string;
  zone: LotZone;
  x: number;
  y: number;
  /** maximum footprint that fits the lot */
  sz: number;
  bx: number;
  by: number;
  /** row inside the block (0 = back, 1 = front) */
  row: number;
}

export const FOOTPRINT = {
  rakyat: 1.15,
  cluster: 1.6,
  elite: { 2: 2.2, 3: 2.4, 4: 3.0 } as Record<number, number>,
};

export function footprint(zone: LotZone, tier: Tier): number {
  if (zone === 'rakyat') return FOOTPRINT.rakyat;
  if (zone === 'cluster') return FOOTPRINT.cluster;
  return FOOTPRINT.elite[Math.max(2, tier)] ?? 2.2;
}

function genLots(): Lot[] {
  const lots: Lot[] = [];
  for (let by = 0; by < NBY; by++)
    for (let bx = 0; bx < NBX; bx++) {
      const k = blockKind(bx, by);
      const { x0, y0 } = blockOrigin(bx, by);
      if (k === 'rakyat') {
        for (let r = 0; r < 2; r++)
          for (let c = 0; c < 3; c++)
            lots.push({ id: `R${bx}.${by}.${r}${c}`, zone: 'rakyat', x: x0 + [0.25, 1.95, 3.65][c], y: y0 + [0.3, 3.3][r], sz: FOOTPRINT.rakyat, bx, by, row: r });
      } else if (k === 'cluster') {
        [[0.45, 0.45], [2.95, 0.45], [0.45, 2.95], [2.95, 2.95]].forEach(([a, b], i) =>
          lots.push({ id: `C${bx}.${by}.${i}`, zone: 'cluster', x: x0 + a, y: y0 + b, sz: FOOTPRINT.cluster, bx, by, row: b > 2 ? 1 : 0 }));
      } else if (k === 'elite') {
        lots.push({ id: `E${bx}.${by}`, zone: 'elite', x: x0 + 0.5, y: y0 + 0.5, sz: 3.0, bx, by, row: 1 });
      }
    }
  return lots;
}

export const LOTS: Lot[] = genLots();
export const LOT_BY_ID = new Map(LOTS.map((l) => [l.id, l]));

const alun = civicBlock('alun');
/** The city grows outward from the alun-alun. */
export const CITY_CENTER = { x: alun.x0 + 2.5, y: alun.y0 + 2.5 };

export function lotCenter(lot: Lot, sz = lot.sz) {
  return { x: lot.x + sz / 2, y: lot.y + sz / 2 };
}

export const isRoad = (x: number, y: number) => x % PER === 0 || y % PER === 0;
