// Real TikTok gift catalog + mapping gift → (tier, theme) (GDD §2.2).
//
// - Every gift seen (or fetched from the room's gift list) is recorded in
//   data/gift-catalog.json, so the creator can see the real Indonesian catalog.
// - Default mapping is automatic and deterministic per gift type (TikTok rule: no
//   chance-based gift effects): tier from the coin price, theme from the gift id.
// - config/gifts.json can override any gift: { "overrides": { "<giftId>": { "tier": 2, "theme": "jepang" } } }
import fs from 'node:fs';
import path from 'node:path';
import { THEMES, tierForCoins, type Theme, type Tier } from '../../shared/config';
import type { GiftDef } from '../../shared/protocol';
import { avatarAllowed } from './normalize';

export interface CatalogEntry {
  id: string;
  name: string;
  coins: number;
  image?: string;
  seen: number;
}

interface Override {
  tier?: Tier;
  theme?: Theme;
  name?: string;
}

export function autoTheme(id: string): Theme {
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return THEMES[(h >>> 0) % THEMES.length];
}

export class GiftCatalog {
  entries = new Map<string, CatalogEntry>();
  overrides: Record<string, Override> = {};
  private saveTimer: NodeJS.Timeout | null = null;

  constructor(private catalogFile: string | null, private configFile: string | null) {
    if (catalogFile && fs.existsSync(catalogFile)) {
      try {
        for (const e of JSON.parse(fs.readFileSync(catalogFile, 'utf8')) as CatalogEntry[]) this.entries.set(String(e.id), e);
      } catch (err) {
        console.error('[catalog] gagal baca', catalogFile, err);
      }
    }
    this.loadOverrides();
  }

  loadOverrides() {
    if (!this.configFile || !fs.existsSync(this.configFile)) return;
    try {
      const j = JSON.parse(fs.readFileSync(this.configFile, 'utf8'));
      const o: Record<string, Override> = {};
      for (const [id, v] of Object.entries((j.overrides ?? {}) as Record<string, Override>)) {
        if (v.tier != null && !(v.tier >= 1 && v.tier <= 4)) continue;
        if (v.theme != null && !THEMES.includes(v.theme)) continue;
        o[id] = v;
      }
      this.overrides = o;
    } catch (err) {
      console.error('[catalog] gagal baca', this.configFile, err);
    }
  }

  /** Records a gift; returns true when it was new or its info changed. */
  record(id: string, name: string, coins: number, image?: string): boolean {
    const e = this.entries.get(id);
    if (e && e.name === name && (coins <= 0 || e.coins === coins) && (!image || e.image)) return false;
    this.entries.set(id, { id, name: name || e?.name || `Gift ${id}`, coins: coins > 0 ? coins : e?.coins ?? 0, image: image ?? e?.image, seen: e?.seen ?? Date.now() });
    this.scheduleSave();
    return true;
  }

  coinsOf(id: string) {
    return this.entries.get(id)?.coins ?? 0;
  }

  def(id: string): GiftDef | undefined {
    const e = this.entries.get(id);
    const o = this.overrides[id];
    if (!e && !o) return undefined;
    const coins = e?.coins ?? 0;
    return {
      id,
      name: o?.name ?? e?.name ?? `Gift ${id}`,
      coins,
      image: e?.image && avatarAllowed(e.image) ? '/avatar?u=' + encodeURIComponent(e.image) : undefined,
      tier: o?.tier ?? tierForCoins(Math.max(1, coins)),
      theme: o?.theme ?? autoTheme(id),
    };
  }

  defs(): GiftDef[] {
    return [...this.entries.keys()].map((id) => this.def(id)!).sort((a, b) => a.coins - b.coins || a.id.localeCompare(b.id));
  }

  /** For the on-screen gift board: the cheapest gift per (tier, theme). */
  board(): GiftDef[] {
    const best = new Map<string, GiftDef>();
    for (const d of this.defs()) {
      if (d.coins <= 0 || !d.theme) continue;
      const k = `${d.tier}:${d.theme}`;
      if (!best.has(k)) best.set(k, d);
    }
    return [...best.values()];
  }

  private scheduleSave() {
    if (!this.catalogFile || this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.saveNow();
    }, 2000);
  }

  saveNow() {
    if (!this.catalogFile) return;
    try {
      fs.mkdirSync(path.dirname(this.catalogFile), { recursive: true });
      const list = [...this.entries.values()].sort((a, b) => a.coins - b.coins || a.id.localeCompare(b.id));
      fs.writeFileSync(this.catalogFile, JSON.stringify(list, null, 1));
    } catch (err) {
      console.error('[catalog] gagal simpan', err);
    }
  }
}
