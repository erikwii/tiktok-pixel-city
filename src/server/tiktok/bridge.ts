// Network-free part of the TikTok adapter: raw messages in, LiveEvents out.
// Kept separate from the connection so it can be unit-tested with fixtures.
import type { GiftDef, LiveEvent } from '../../shared/protocol';
import type { GiftCatalog } from './catalog';
import { chatEvent, Dedupe, followEvent, GiftStreaks, joinEvent, LikeBatcher, readGift, shareEvent, type RawGift } from './normalize';

export type RawKind = 'chat' | 'gift' | 'like' | 'follow' | 'share' | 'member';

export class TikTokBridge {
  private streaks = new GiftStreaks();
  private likes = new LikeBatcher();
  private dedupe = new Dedupe();
  counts: Record<RawKind, number> = { chat: 0, gift: 0, like: 0, follow: 0, share: 0, member: 0 };

  constructor(
    public catalog: GiftCatalog,
    /** receives every normalized event */
    private emit: (ev: LiveEvent) => void,
    /** called whenever a gift's mapping becomes known/changes */
    private onGiftDef: (def: GiftDef) => void = () => {},
  ) {}

  ingest(kind: RawKind, raw: unknown, now = Date.now()) {
    if (!this.dedupe.fresh(raw)) return;
    this.counts[kind]++;
    switch (kind) {
      case 'chat': return this.out(chatEvent(raw));
      case 'follow': return this.out(followEvent(raw));
      case 'share': return this.out(shareEvent(raw));
      case 'member': return this.out(joinEvent(raw));
      case 'like': return this.likes.add(raw);
      case 'gift': {
        const g = readGift(raw);
        if (!g) return;
        if (this.catalog.record(g.giftId, g.name, g.coins, g.image)) this.onGiftDef(this.catalog.def(g.giftId)!);
        const done = this.streaks.push(g, now);
        if (done) this.giftOut(done);
      }
    }
  }

  /** Call ~once a second: releases batched likes and stale gift streaks. */
  pump(now = Date.now()) {
    for (const ev of this.likes.drain()) this.emit(ev);
    for (const g of this.streaks.flush(now)) this.giftOut(g);
  }

  /** On disconnect / stream end: count every open streak now. */
  flushAll() {
    for (const ev of this.likes.drain()) this.emit(ev);
    for (const g of this.streaks.flush(0, true)) this.giftOut(g);
  }

  /** Imports the room's gift list (fetchAvailableGifts). */
  importGiftList(list: unknown) {
    const arr: any[] = Array.isArray(list) ? list : (list as any)?.gifts ?? (list as any)?.data?.gifts ?? [];
    let n = 0;
    for (const x of arr) {
      const id = String(x?.id ?? '');
      if (!id) continue;
      const img = x.image?.url_list?.[0] ?? x.image?.urlList?.[0] ?? x.icon?.url_list?.[0];
      if (this.catalog.record(id, String(x.name ?? ''), Number(x.diamond_count ?? x.diamondCount ?? 0), img)) {
        this.onGiftDef(this.catalog.def(id)!);
        n++;
      }
    }
    return n;
  }

  private giftOut(g: RawGift) {
    const coins = g.coins || this.catalog.coinsOf(g.giftId);
    this.emit({ type: 'gift', user: g.user, giftId: g.giftId, giftName: g.name, coins, repeat: g.repeatCount });
  }

  private out(ev: LiveEvent | null) {
    if (ev) this.emit(ev);
  }
}
