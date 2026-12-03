// All tunable numbers live here (GDD: angka placeholder, bisa di-tuning).

export const THEMES = ['modern', 'joglo', 'tropis', 'jepang', 'kolonial'] as const;
export type Theme = (typeof THEMES)[number];
export type Tier = 0 | 1 | 2 | 3 | 4;
export type LotZone = 'rakyat' | 'cluster' | 'elite';

export const THEME_LABEL: Record<Theme, string> = {
  modern: 'Modern Minimalis',
  joglo: 'Joglo Jawa',
  tropis: 'Tropis Bali',
  jepang: 'Jepang',
  kolonial: 'Kolonial Klasik',
};

/** Which designs have a paintable accent (`cat <warna>`). */
export const PAINTABLE: Record<Theme | 'rakyat', boolean> = {
  rakyat: true,
  modern: true,
  kolonial: true,
  tropis: false,
  jepang: false,
  joglo: false,
};

export const TIERS: Record<Tier, { name: string; zone: LotZone; durationMin: number }> = {
  0: { name: 'Rumah Rakyat', zone: 'rakyat', durationMin: 5 },
  1: { name: 'Rumah Cluster', zone: 'cluster', durationMin: 15 },
  2: { name: 'Rumah Elite Bertingkat', zone: 'elite', durationMin: 30 },
  3: { name: 'Villa', zone: 'elite', durationMin: 60 },
  4: { name: 'Mansion', zone: 'elite', durationMin: 120 },
};

export const ZONE_LABEL: Record<LotZone, string> = {
  rakyat: 'Perumahan Rakyat',
  cluster: 'Perumahan Cluster',
  elite: 'Kawasan Elite',
};

/** Default tier for an unmapped gift, by coin value of ONE gift. */
export function tierForCoins(coins: number): Tier {
  if (coins >= 500) return 4;
  if (coins >= 100) return 3;
  if (coins >= 10) return 2;
  return 1;
}

export const PAINTS: Record<string, string> = {
  merah: '#d94b4b',
  biru: '#3f7fd9',
  hijau: '#3fa45b',
  kuning: '#e0a32b',
  ungu: '#8e5bd1',
  pink: '#e06aa6',
  tosca: '#2bb3b3',
  hitam: '#2f3338',
  putih: '#f4f4f1',
};

export interface FacilityDef {
  id: string;
  name: string;
  icon: string;
  coins: number;
}

/** Gotong royong ladder (GDD §5). Order matters. */
export const FACILITIES: FacilityDef[] = [
  { id: 'taman', name: 'Taman Kota', icon: '🌳', coins: 500 },
  { id: 'sekolah', name: 'Sekolah', icon: '🏫', coins: 1000 },
  { id: 'balai', name: 'Balai Kota', icon: '🏛', coins: 2000 },
  { id: 'pasar', name: 'Pasar', icon: '🛒', coins: 3000 },
  { id: 'stadion', name: 'Stadion', icon: '🏟', coins: 5000 },
  { id: 'bandara', name: 'Bandara', icon: '✈️', coins: 10000 },
];

export const CONFIG = {
  graceMin: 5,
  rebuildCooldownSec: 60,
  paintCooldownSec: 30,
  likesPerSpotlight: 100,
  extendMinPer10Coins: 1,
  maxExtendFactor: 2,
  commentTtlSec: 60,
  shareBonusMin: 1,
  shareBonusMaxPerSession: 3,
  /** how long a visitor stays at the house they visit (countdown shown above them) */
  visitSec: 60,
  npcJoinSec: 60,
  npcShareSec: 120,
  maxNamedNpc: 15,
  dayLengthMin: 20,
  politics: { mayor: 100, vice: 50, dprd: 20, inaugCooldownSec: 60 },
  /** Seconds of content per cutscene; camera travel is added on top. */
  cutscene: {
    travel: 1.2,
    build: 5,
    montage: 5,
    upgrade: 7,
    renov: 5,
    like: 10,
    likeShort: 6,
    random: 10,
    inaug: 7.5,
    share: 5,
    paint: 5,
    visit: 6,
    open: 8,
    idle: 6,
  },
  likeShortThreshold: 8,
  montageThreshold: 6,
  /** a "bangun" that waited this long gets a slot after `fairEvery` higher-priority cutscenes */
  buildMaxWaitSec: 30,
  fairEvery: 2,
  montageSize: 3,
};

export const durationMs = (tier: Tier) => TIERS[tier].durationMin * 60_000;
