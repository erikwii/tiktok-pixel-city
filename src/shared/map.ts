// Deterministic city layout shared by server (lot allocation) and renderer (drawing).
import type { LotZone, Tier } from './config';

export const PER = 6; // row period: 5 tiles of land + 1 tile road
export const NBX = 9;
export const NBY = 8;
/** Land width of each block column. Cluster columns are wider so every house
 *  gets its own deep front yard (4 lots side by side, facing the street). */
export const COL_LAND = Array.from({ length: NBX }, (_, bx) => (bx === 4 || bx === 5 ? 10 : 5));
/** x of the road left of each column (plus the closing road at the end). */
export const ROAD_X: number[] = COL_LAND.reduce((a, w) => (a.push(a[a.length - 1] + w + 1), a), [0]);
export const MAP_W = ROAD_X[NBX] + 1;
export const MAP_H = NBY * PER + 1;
const ROAD_XS = new Set(ROAD_X);
export const colOf = (x: number) => {
  for (let bx = NBX - 1; bx >= 0; bx--) if (x >= ROAD_X[bx]) return bx;
  return 0;
};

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

export const blockOrigin = (bx: number, by: number) => ({ x0: ROAD_X[bx] + 1, y0: by * PER + 1, w: COL_LAND[bx] });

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
  /** cluster lot = 2.5 wide x 5 deep; house sits at the back */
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
        for (let i = 0; i < 4; i++)
          lots.push({ id: `C${bx}.${by}.${i}`, zone: 'cluster', x: x0 + i * 2.5 + 0.45, y: y0 + 0.35, sz: FOOTPRINT.cluster, bx, by, row: 0 });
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

export const isRoad = (x: number, y: number) => ROAD_XS.has(x) || y % PER === 0;
