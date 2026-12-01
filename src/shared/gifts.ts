// Placeholder gift catalog used by the simulator and as the default mapping.
// Real TikTok gift IDs get mapped here once the Indonesian catalog is recorded (GDD §2.2).
import { THEMES, THEME_LABEL, type Tier } from './config';
import type { GiftDef } from './protocol';

const TIER_COINS: Record<number, number[]> = {
  1: [1, 1, 5, 5, 9],
  2: [10, 15, 20, 30, 50],
  3: [100, 150, 199, 299, 450],
  4: [500, 699, 999, 1500, 3000],
};

export const SIM_GIFTS: GiftDef[] = [1, 2, 3, 4].flatMap((tier) =>
  THEMES.map((theme, i) => ({
    id: `sim_t${tier}_${theme}`,
    name: `Gift T${tier} ${THEME_LABEL[theme]}`,
    coins: TIER_COINS[tier][i],
    tier: tier as Tier,
    theme,
  })),
);
