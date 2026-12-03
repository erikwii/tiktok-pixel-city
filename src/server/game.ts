// Pixel City rules engine + camera director. Pure logic: time comes from `now()`,
// output goes through `onMsg`, so it can be unit-tested and driven by the simulator.
import {
  CONFIG, FACILITIES, PAINTABLE, PAINTS, THEMES, TIERS, durationMs, tierForCoins,
  type LotZone, type Theme, type Tier,
} from '../shared/config';
import { CITY_CENTER, LOTS, LOT_BY_ID, lotCenter, type Lot } from '../shared/map';
import { SIM_GIFTS } from '../shared/gifts';
import type {
  CityView, Cutscene, CutsceneHouse, CutsceneKind, GiftDef, HouseSnap, LiveEvent, NpcView, SeatView, ServerMsg, UserRef,
} from '../shared/protocol';
import { parseComment } from './commands';
import { displayName, moderateForDisplay } from './moderation';

interface Player {
  user: UserRef;
  sessionCoins: number;
  reachedAt: number;
  likeAcc: number;
  lastComment: { text: string; at: number } | null;
  followed: boolean;
  lastBuildAt: number;
  lastPaintAt: number;
  shareBonuses: number;
  lastActiveAt: number;
  facilityCoins: Record<string, number>;
}

export interface House {
  id: string;
  ownerId: string;
  tier: Tier;
  theme: Theme | null;
  savedTheme: Theme | null;
  paint: string | null;
  /** paint the city currently shows; catches up with `paint` in a paint cutscene */
  shownPaint: string | null;
  /** logical lot; null = waiting for a free lot */
  lotId: string | null;
  remainingMs: number;
  grace: boolean;
  /** what the city currently shows; changes only when a cutscene reveals it */
  display: HouseSnap | null;
  lastSpotlightAt: number;
  visitor: { id: string; until: number } | null;
  lastGift: { name: string; tier: Tier; theme: Theme | null } | null;
  /** shown on the map early because the build queue overflowed; still owed a build cutscene */
  preRevealed: boolean;
  seq: number;
}

type QBase = { prio: number; seq: number; at: number };
type QItem =
  | (QBase & { kind: 'reveal'; houseId: string; reason: 'gift' | 'build' })
  | (QBase & { kind: 'like'; userId: string })
  | (QBase & { kind: 'share'; userId: string })
  | (QBase & { kind: 'paint'; houseId: string })
  | (QBase & { kind: 'visit'; userId: string; houseId: string })
  | (QBase & { kind: 'inaug' })
  | (QBase & { kind: 'open'; facilityId: string });
type NewItem = QItem extends infer T ? (T extends QItem ? Omit<T, 'seq' | 'at'> : never) : never;

/** GDD §3.1: 1 pelantikan · 2 gift (upgrade/renovasi) & peresmian · 3 like & share · 4 pembangunan · 5 acak */
/** queue items shown in the HUD's spotlight strip (same priority level as 100 likes) */
const SPOTLIGHT_KINDS = new Set<QItem['kind']>(['like', 'visit', 'paint', 'share']);

export const PRIO = { inaug: 1, gift: 2, open: 2, like: 3, share: 3, paint: 3, visit: 3, build: 4 } as const;

export interface GameOptions {
  now?: () => number;
  rng?: () => number;
  gifts?: GiftDef[];
}

const sameSnap = (a: HouseSnap, b: HouseSnap) => a.lotId === b.lotId && a.tier === b.tier && a.theme === b.theme;
const paintName = (hex: string) => Object.entries(PAINTS).find(([, v]) => v === hex)?.[0] ?? hex;

export const fmtTime = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export class Game {
  readonly now: () => number;
  readonly rng: () => number;
  onMsg: (m: ServerMsg) => void = () => {};

  players = new Map<string, Player>();
  houses = new Map<string, House>();
  gifts = new Map<string, GiftDef>();
  /** gift list shown on the on-screen board (real catalog once known; else placeholders) */
  board: GiftDef[] | null = null;
  live = false;
  dayStart: number;
  goalIndex = 0;
  goalCur = 0;
  built: string[] = [];
  npcs: NpcView[] = [];

  queue: QItem[] = [];
  current: Cutscene | null = null;
  currentEnds = 0;
  lastInaugAt = -Infinity;
  celebratedMayorId: string | null = null;

  private seq = 0;
  private sinceBuild = 0;
  private csSeq = 0;
  private houseSeq = 0;
  private themeRot = 0;
  private lastTick: number;

  constructor(opts: GameOptions = {}) {
    this.now = opts.now ?? (() => Date.now());
    this.rng = opts.rng ?? Math.random;
    for (const g of opts.gifts ?? SIM_GIFTS) this.gifts.set(g.id, g);
    this.dayStart = this.now();
    this.lastTick = this.now();
  }

  /* ---------------- session ---------------- */

  startLive() {
    if (this.live) return;
    this.live = true;
    this.lastTick = this.now();
    for (const p of this.players.values()) {
      p.sessionCoins = 0;
      p.reachedAt = 0;
      p.shareBonuses = 0;
    }
    this.celebratedMayorId = null;
    this.queue = this.queue.filter((q) => q.kind !== 'inaug');
    this.log('LIVE dimulai: timer rumah berjalan, kursi politik direset');
  }

  endLive() {
    if (!this.live) return;
    this.advance();
    this.live = false;
    this.log('LIVE berakhir: sisa waktu rumah disimpan');
  }

  /* ---------------- events ---------------- */

  handle(ev: LiveEvent) {
    const p = this.player(ev.user);
    p.lastActiveAt = this.now();
    switch (ev.type) {
      case 'comment': return this.onComment(p, ev.text);
      case 'like': p.likeAcc += Math.max(0, ev.count); return this.maybeQueueLike(p);
      case 'gift': return this.onGift(p, ev);
      case 'follow': return this.onFollow(p);
      case 'share': return this.onShare(p);
      case 'join': return this.addNpc(p.user, 'join', CONFIG.npcJoinSec);
    }
  }

  private player(u: UserRef): Player {
    let p = this.players.get(u.id);
    const user = { ...u, name: displayName(u.name) };
    if (!p) {
      p = { user, sessionCoins: 0, reachedAt: 0, likeAcc: 0, lastComment: null, followed: false, lastBuildAt: -Infinity, lastPaintAt: -Infinity, shareBonuses: 0, lastActiveAt: 0, facilityCoins: {} };
      this.players.set(u.id, p);
    } else p.user = user;
    return p;
  }

  houseOf(userId: string): House | undefined {
    for (const h of this.houses.values()) if (h.ownerId === userId) return h;
    return undefined;
  }

  private onComment(p: Player, text: string) {
    const cmd = parseComment(text);
    const h = this.houseOf(p.user.id);
    switch (cmd.kind) {
      case 'build': {
        if (!h) {
          const nh = this.createHouse(p, 0, null);
          this.log(`@${p.user.name} bangun → Rumah Rakyat ${nh.lotId ? 'di ' + nh.lotId : '(menunggu kavling)'}`);
          if (nh.lotId) this.enqueueReveal(nh, 'build');
        } else if (h.tier === 0 && this.now() - p.lastBuildAt >= CONFIG.rebuildCooldownSec * 1000) {
          h.remainingMs = durationMs(0);
          h.grace = false;
          this.log(`@${p.user.name} bangun lagi → waktu Rumah Rakyat diisi ulang`);
        }
        p.lastBuildAt = this.now();
        return;
      }
      case 'paint': {
        if (!h) return;
        const design = h.tier === 0 ? 'rakyat' : h.theme ?? 'rakyat';
        if (!PAINTABLE[design] || this.now() - p.lastPaintAt < CONFIG.paintCooldownSec * 1000) return;
        h.paint = cmd.hex;
        p.lastPaintAt = this.now();
        this.log(`@${p.user.name} cat ${cmd.color}`);
        // Show the new colour in a short spotlight so viewers notice it; when the
        // director is swamped (or the house is not on the map yet) apply it directly.
        const busy = this.queue.length >= CONFIG.likeShortThreshold;
        if (!h.display || busy) h.shownPaint = h.paint;
        else if (!this.queue.some((q) => q.kind === 'paint' && q.houseId === h.id)) this.push({ kind: 'paint', prio: PRIO.paint, houseId: h.id });
        return;
      }
      case 'paintUnknown':
        return;
      case 'visit': {
        const target = [...this.players.values()].find((q) => q.user.name.toLowerCase() === cmd.target);
        const th = target && this.houseOf(target.user.id);
        if (!th || target!.user.id === p.user.id) return;
        // A visit is a spotlight: it waits in the queue at like level; the visitor
        // arrives (and the 1-minute countdown starts) when its cutscene plays.
        const ex = this.queue.find((q) => q.kind === 'visit' && q.userId === p.user.id);
        if (ex && ex.kind === 'visit') ex.houseId = th.id;
        else this.push({ kind: 'visit', prio: PRIO.visit, userId: p.user.id, houseId: th.id });
        this.log(`@${p.user.name} mau bertamu ke rumah @${target!.user.name}`);
        return;
      }
      case 'chat': {
        const shown = moderateForDisplay(cmd.text);
        if (shown) p.lastComment = { text: shown, at: this.now() };
        return;
      }
    }
  }

  private onGift(p: Player, ev: Extract<LiveEvent, { type: 'gift' }>) {
    const total = Math.max(0, ev.coins) * Math.max(1, ev.repeat);
    const goal = FACILITIES[this.goalIndex];
    if (goal) p.facilityCoins[goal.id] = (p.facilityCoins[goal.id] ?? 0) + total;
    p.sessionCoins += total;
    p.reachedAt = this.now();
    const def = this.gifts.get(ev.giftId);
    const tier: Tier = def?.tier ?? tierForCoins(ev.coins);
    const theme: Theme | null = def?.theme ?? null;
    const gift = { name: ev.giftName, tier, theme };

    const h = this.houseOf(p.user.id);
    if (!h) {
      const nh = this.createHouse(p, tier, theme ?? this.nextTheme());
      nh.lastGift = gift;
      this.log(`@${p.user.name} gift ${ev.giftName} → langsung ${TIERS[tier].name}`);
      if (nh.lotId) this.enqueueReveal(nh, 'gift');
    } else if (tier > h.tier) {
      const newTheme = theme ?? h.theme ?? h.savedTheme ?? this.nextTheme();
      const zone = TIERS[tier].zone;
      const curLot = h.lotId ? LOT_BY_ID.get(h.lotId) : undefined;
      if (!curLot || curLot.zone !== zone) {
        const lot = this.allocLot(zone, curLot ? lotCenter(curLot) : CITY_CENTER, h);
        h.lotId = lot?.id ?? null;
      }
      h.tier = tier;
      h.theme = newTheme;
      h.savedTheme = null;
      h.grace = false;
      h.remainingMs = Math.max(h.remainingMs, durationMs(tier));
      h.lastGift = gift;
      this.log(`@${p.user.name} gift ${ev.giftName} → naik ke ${TIERS[tier].name} (${newTheme})`);
      if (h.lotId) this.enqueueReveal(h, 'gift');
    } else if (theme && h.tier >= 1 && theme !== h.theme) {
      h.theme = theme;
      h.remainingMs = durationMs(h.tier);
      h.lastGift = gift;
      this.log(`@${p.user.name} gift ${ev.giftName} → renovasi ke ${theme}, timer di-reset`);
      if (h.lotId) this.enqueueReveal(h, 'gift');
    } else {
      const add = (total / 10) * CONFIG.extendMinPer10Coins * 60_000;
      h.remainingMs = Math.min(h.remainingMs + add, durationMs(h.tier) * CONFIG.maxExtendFactor);
      this.log(`@${p.user.name} gift ${ev.giftName} → waktu rumah +${fmtTime(add)}`);
    }
    this.addGoal(total);
    this.checkPolitics();
  }

  private onFollow(p: Player) {
    if (p.followed) return;
    p.followed = true;
    this.toast(`⭐ @${p.user.name} follow! Papan namanya jadi emas`, p.user);
  }

  private onShare(p: Player) {
    this.addNpc(p.user, 'share', CONFIG.npcShareSec);
    const h = this.houseOf(p.user.id);
    if (h && p.shareBonuses < CONFIG.shareBonusMaxPerSession) {
      p.shareBonuses++;
      h.remainingMs += CONFIG.shareBonusMin * 60_000;
    }
    if (!this.queue.some((q) => q.kind === 'share' && q.userId === p.user.id)) this.push({ kind: 'share', prio: PRIO.share, userId: p.user.id });
  }

  private addNpc(user: UserRef, kind: 'join' | 'share', sec: number) {
    this.npcs = this.npcs.filter((n) => n.user.id !== user.id);
    if (kind === 'join' && this.npcs.length >= CONFIG.maxNamedNpc) return;
    this.npcs.push({ id: `${kind}:${user.id}`, user, kind, until: this.now() + sec * 1000 });
  }

  /* ---------------- houses & lots ---------------- */

  private nextTheme(): Theme {
    return THEMES[this.themeRot++ % THEMES.length];
  }

  private createHouse(p: Player, tier: Tier, theme: Theme | null): House {
    const lot = this.allocLot(TIERS[tier].zone, CITY_CENTER);
    const h: House = {
      id: `h${++this.houseSeq}`, ownerId: p.user.id, tier, theme, savedTheme: null, paint: null, shownPaint: null,
      lotId: lot?.id ?? null, remainingMs: durationMs(tier), grace: false, display: null,
      lastSpotlightAt: 0, visitor: null, lastGift: null, preRevealed: false, seq: this.houseSeq,
    };
    this.houses.set(h.id, h);
    return h;
  }

  occupiedLots(except?: House): Set<string> {
    const s = new Set<string>();
    for (const h of this.houses.values()) {
      if (h.lotId) s.add(h.lotId);
      if (h.display && h !== except) s.add(h.display.lotId);
    }
    return s;
  }

  /** Nearest free lot in a zone, so the city grows outward from the reference point. */
  allocLot(zone: LotZone, near: { x: number; y: number }, except?: House): Lot | null {
    const used = this.occupiedLots(except);
    let best: Lot | null = null;
    let bd = Infinity;
    for (const l of LOTS) {
      if (l.zone !== zone || used.has(l.id)) continue;
      const c = lotCenter(l);
      const d = (c.x - near.x) ** 2 + (c.y - near.y) ** 2;
      if (d < bd) { bd = d; best = l; }
    }
    return best;
  }

  private removeHouse(h: House, why: string) {
    this.houses.delete(h.id);
    this.queue = this.queue.filter((q) => !(q.kind === 'reveal' && q.houseId === h.id));
    const owner = this.players.get(h.ownerId);
    this.log(`Rumah @${owner?.user.name} hilang (${why})`);
    this.assignWaiting();
  }

  private expire(h: House) {
    if (h.tier >= 1) {
      const from = h.lotId ? LOT_BY_ID.get(h.lotId) : undefined;
      const lot = this.allocLot('rakyat', from ? lotCenter(from) : CITY_CENTER, h);
      if (!lot) return this.removeHouse(h, 'waktu habis, Perumahan Rakyat penuh');
      h.savedTheme = h.theme;
      h.theme = null;
      h.tier = 0;
      h.grace = true;
      h.remainingMs = CONFIG.graceMin * 60_000;
      h.lotId = lot.id;
      h.display = { lotId: lot.id, tier: 0, theme: null };
      this.queue = this.queue.filter((q) => !(q.kind === 'reveal' && q.houseId === h.id));
      const owner = this.players.get(h.ownerId)!;
      this.toast(`⏳ Rumah @${owner.user.name} turun ke Rumah Rakyat (masa tenggang 5 menit)`, owner.user);
      this.assignWaiting();
      return;
    }
    this.removeHouse(h, h.grace ? 'masa tenggang habis' : 'waktu habis');
  }

  private assignWaiting() {
    const waiting = [...this.houses.values()].filter((h) => !h.lotId).sort((a, b) => a.seq - b.seq);
    for (const h of waiting) {
      const from = h.display ? LOT_BY_ID.get(h.display.lotId) : undefined;
      const lot = this.allocLot(TIERS[h.tier].zone, from ? lotCenter(from) : CITY_CENTER, h);
      if (!lot) continue;
      h.lotId = lot.id;
      this.enqueueReveal(h, h.tier > 0 ? 'gift' : 'build');
    }
  }

  /* ---------------- goal & politics ---------------- */

  private addGoal(total: number) {
    if (this.goalIndex >= FACILITIES.length) return;
    this.goalCur += total;
    while (this.goalIndex < FACILITIES.length && this.goalCur >= FACILITIES[this.goalIndex].coins) {
      const f = FACILITIES[this.goalIndex];
      this.goalCur -= f.coins;
      this.goalIndex++;
      this.push({ kind: 'open', prio: PRIO.open, facilityId: f.id });
      this.log(`Gotong royong ${f.name} tercapai!`);
    }
    if (this.goalIndex >= FACILITIES.length) this.goalCur = 0;
  }

  seats() {
    const ranked = [...this.players.values()].filter((p) => p.sessionCoins > 0)
      .sort((a, b) => b.sessionCoins - a.sessionCoins || a.reachedAt - b.reachedAt);
    const seat = (p: Player | undefined): SeatView | null => (p ? { user: p.user, coins: p.sessionCoins } : null);
    const slots: { key: 'mayor' | 'vice' | 'dprd'; min: number; p?: Player }[] = [
      { key: 'mayor', min: CONFIG.politics.mayor },
      { key: 'vice', min: CONFIG.politics.vice },
      { key: 'dprd', min: CONFIG.politics.dprd },
    ];
    for (const p of ranked) {
      const free = slots.find((s) => !s.p && p.sessionCoins >= s.min);
      if (free) free.p = p;
    }
    return { mayor: seat(slots[0].p), vice: seat(slots[1].p), dprd: seat(slots[2].p), top: seat(ranked[0]) };
  }

  private checkPolitics() {
    const m = this.seats().mayor;
    if (m && m.user.id !== this.celebratedMayorId && !this.queue.some((q) => q.kind === 'inaug'))
      this.push({ kind: 'inaug', prio: PRIO.inaug });
  }

  /* ---------------- queue & director ---------------- */

  private push(it: NewItem) {
    const q = it as QItem;
    q.seq = ++this.seq;
    q.at = this.now();
    this.queue.push(q);
  }

  private enqueueReveal(h: House, reason: 'gift' | 'build') {
    const prio = reason === 'gift' ? PRIO.gift : PRIO.build;
    const ex = this.queue.find((q) => q.kind === 'reveal' && q.houseId === h.id);
    if (ex && ex.kind === 'reveal') {
      if (prio < ex.prio) { ex.prio = prio; ex.reason = reason; }
      return;
    }
    this.push({ kind: 'reveal', prio, houseId: h.id, reason });
    if (reason === 'build') this.overflowBuilds();
  }

  /** GDD §3.2: when more than `montageThreshold` builds wait, the extra houses appear on the map right away. */
  private overflowBuilds() {
    const builds = this.queue
      .filter((q): q is Extract<QItem, { kind: 'reveal' }> => q.kind === 'reveal' && q.reason === 'build')
      .sort((a, b) => a.seq - b.seq);
    for (const q of builds.slice(CONFIG.montageThreshold)) {
      const h = this.houses.get(q.houseId);
      if (!h || h.display || !h.lotId || h.tier !== 0) continue;
      h.display = { lotId: h.lotId, tier: 0, theme: null };
      h.preRevealed = true;
    }
  }

  private maybeQueueLike(p: Player) {
    if (p.likeAcc < CONFIG.likesPerSpotlight) return;
    const h = this.houseOf(p.user.id);
    if (!h || !h.display) return;
    if (this.queue.some((q) => q.kind === 'like' && q.userId === p.user.id)) return;
    p.likeAcc -= CONFIG.likesPerSpotlight;
    this.push({ kind: 'like', prio: PRIO.like, userId: p.user.id });
  }

  private freshComment(p: Player | undefined): string | null {
    if (!p?.lastComment) return null;
    return this.now() - p.lastComment.at <= CONFIG.commentTtlSec * 1000 ? p.lastComment.text : null;
  }

  /** Advance timers and the director. Call often (e.g. every 100 ms). */
  tick() {
    this.advance();
    const now = this.now();
    this.npcs = this.npcs.filter((n) => n.until > now);
    for (const h of this.houses.values()) if (h.visitor && h.visitor.until <= now) h.visitor = null;
    // the idle shot (empty city) gives way as soon as something is queued
    if (this.current?.kind === 'idle' && this.queue.length && now - this.current.startedAt > 1500) this.currentEnds = now;
    if (this.current && now >= this.currentEnds) {
      this.current = null;
      this.assignWaiting();
    }
    if (!this.current) this.startNext();
  }

  private advance() {
    const now = this.now();
    const dt = now - this.lastTick;
    this.lastTick = now;
    if (!this.live || dt <= 0) return;
    for (const h of [...this.houses.values()]) {
      if (!h.display) continue; // not revealed yet: its time has not started
      h.remainingMs -= dt;
      if (h.remainingMs <= 0) this.expire(h);
    }
  }

  skip() {
    this.currentEnds = this.now();
  }

  private startNext() {
    const now = this.now();
    const order = [...this.queue].sort((a, b) => a.prio - b.prio || a.seq - b.seq);
    // Fairness: with a steady stream of gifts, "bangun" would never get a turn.
    // Every FAIR_EVERY higher-priority cutscenes, a build that has waited long enough goes first.
    const starving = order.find((q) => q.kind === 'reveal' && q.reason === 'build' && now - q.at >= CONFIG.buildMaxWaitSec * 1000);
    if (starving && this.sinceBuild >= CONFIG.fairEvery) {
      order.splice(order.indexOf(starving), 1);
      order.unshift(starving);
    }
    for (const it of order) {
      if (it.kind === 'inaug' && now - this.lastInaugAt < CONFIG.politics.inaugCooldownSec * 1000) continue;
      this.queue = this.queue.filter((q) => q !== it);
      const cs = this.buildCutscene(it, now);
      if (cs) return this.play(cs);
    }
    this.play(this.randomCutscene(now));
  }

  private base(kind: CutsceneKind, dur: number, now: number): Cutscene {
    return {
      id: ++this.csSeq, kind, startedAt: now, travel: CONFIG.cutscene.travel, dur, houses: [], comment: null,
      gift: null, mayor: this.seats().mayor, prevMayor: null, facility: null, sharer: null, timerMs: null, visitor: null, paint: null,
    };
  }

  private houseEntry(h: House, before: HouseSnap | null): CutsceneHouse {
    return { houseId: h.id, owner: this.players.get(h.ownerId)!.user, before, after: h.display! };
  }

  private buildCutscene(it: QItem, now: number): Cutscene | null {
    const C = CONFIG.cutscene;
    switch (it.kind) {
      case 'reveal': {
        const h = this.houses.get(it.houseId);
        if (!h || !h.lotId) return null;
        const after: HouseSnap = { lotId: h.lotId, tier: h.tier, theme: h.theme };
        const pre = h.preRevealed && after.tier === 0;
        h.preRevealed = false;
        const before = pre ? null : h.display;
        if (before && sameSnap(before, after)) return null;
        const isBuild = !before && after.tier === 0;
        const buildsQueued = this.queue.filter((q) => q.kind === 'reveal' && q.reason === 'build').length + 1;
        if (isBuild && buildsQueued > CONFIG.montageThreshold) {
          const cs = this.base('montage', C.montage, now);
          const extra = this.queue
            .filter((q): q is Extract<QItem, { kind: 'reveal' }> => q.kind === 'reveal' && q.reason === 'build')
            .sort((a, b) => a.seq - b.seq)
            .map((q) => this.houses.get(q.houseId))
            .filter((x): x is House => !!x && !!x.lotId && (!x.display || x.preRevealed) && x.tier === 0)
            .slice(0, CONFIG.montageSize - 1);
          for (const x of [h, ...extra]) {
            this.queue = this.queue.filter((q) => !(q.kind === 'reveal' && q.houseId === x.id));
            x.display = { lotId: x.lotId!, tier: 0, theme: null };
            x.preRevealed = false;
            x.lastSpotlightAt = now;
            cs.houses.push(this.houseEntry(x, null));
          }
          return cs;
        }
        const kind: CutsceneKind = isBuild ? 'build'
          : !before || before.lotId !== after.lotId || before.tier !== after.tier ? 'upgrade' : 'renov';
        const cs = this.base(kind, kind === 'build' ? C.build : kind === 'renov' ? C.renov : C.upgrade, now);
        h.display = after;
        h.lastSpotlightAt = now;
        cs.houses.push(this.houseEntry(h, before));
        cs.gift = kind === 'build' ? null : h.lastGift;
        cs.timerMs = h.remainingMs;
        return cs;
      }
      case 'like': {
        const p = this.players.get(it.userId);
        const h = p && this.houseOf(p.user.id);
        if (!p || !h || !h.display) return null;
        const short = this.queue.filter((q) => q.kind === 'like').length >= CONFIG.likeShortThreshold;
        const cs = this.base('like', short ? C.likeShort : C.like, now);
        h.lastSpotlightAt = now;
        cs.houses.push(this.houseEntry(h, h.display));
        cs.comment = this.freshComment(p);
        cs.timerMs = h.remainingMs;
        this.maybeQueueLike(p);
        return cs;
      }
      case 'paint': {
        const h = this.houses.get(it.houseId);
        const paintable = h && PAINTABLE[h.tier === 0 ? 'rakyat' : h.theme ?? 'rakyat'];
        if (!h || !h.display || h.shownPaint === h.paint || !h.paint || !paintable) {
          if (h) h.shownPaint = h.paint;
          return null;
        }
        const cs = this.base('paint', C.paint, now);
        cs.paint = { from: h.shownPaint, to: h.paint, name: paintName(h.paint) };
        h.shownPaint = h.paint;
        h.lastSpotlightAt = now;
        cs.houses.push(this.houseEntry(h, h.display));
        return cs;
      }
      case 'visit': {
        const p = this.players.get(it.userId);
        const h = this.houses.get(it.houseId);
        if (!p || !h || !h.display || h.ownerId === p.user.id) return null;
        const cs = this.base('visit', C.visit, now);
        for (const o of this.houses.values()) if (o.visitor?.id === p.user.id) o.visitor = null;
        h.visitor = { id: p.user.id, until: now + (CONFIG.cutscene.travel + CONFIG.visitSec) * 1000 };
        h.lastSpotlightAt = now;
        cs.visitor = p.user;
        cs.comment = this.freshComment(p);
        cs.timerMs = h.remainingMs;
        cs.houses.push(this.houseEntry(h, h.display));
        return cs;
      }
      case 'share': {
        const p = this.players.get(it.userId);
        if (!p) return null;
        const cs = this.base('share', C.share, now);
        cs.sharer = p.user;
        const h = this.houseOf(p.user.id);
        if (h?.display) cs.houses.push(this.houseEntry(h, h.display));
        return cs;
      }
      case 'inaug': {
        const m = this.seats().mayor;
        if (!m || m.user.id === this.celebratedMayorId) return null;
        const prev = this.celebratedMayorId ? this.players.get(this.celebratedMayorId) : undefined;
        const cs = this.base('inaug', C.inaug, now);
        cs.prevMayor = prev ? { user: prev.user, coins: prev.sessionCoins } : null;
        this.celebratedMayorId = m.user.id;
        this.lastInaugAt = now;
        this.log(`Pelantikan Wali Kota @${m.user.name}`);
        return cs;
      }
      case 'open': {
        const f = FACILITIES.find((x) => x.id === it.facilityId);
        if (!f) return null;
        const top = [...this.players.values()]
          .filter((p) => (p.facilityCoins[f.id] ?? 0) > 0)
          .sort((a, b) => (b.facilityCoins[f.id] ?? 0) - (a.facilityCoins[f.id] ?? 0))
          .slice(0, 3)
          .map((p) => ({ user: p.user, coins: p.facilityCoins[f.id] }));
        const cs = this.base('open', C.open, now);
        cs.facility = { id: f.id, name: f.name, icon: f.icon, top };
        if (!this.built.includes(f.id)) this.built.push(f.id);
        return cs;
      }
    }
  }

  private randomCutscene(now: number): Cutscene {
    const cands = [...this.houses.values()].filter((h) => h.display);
    if (!cands.length) return this.base('idle', CONFIG.cutscene.idle, now);
    const weights = cands.map((h) => {
      const p = this.players.get(h.ownerId);
      const idle = Math.min(600, (now - h.lastSpotlightAt) / 1000) + 1;
      return idle * (p && now - p.lastActiveAt < 5 * 60_000 ? 2 : 1);
    });
    let r = this.rng() * weights.reduce((a, b) => a + b, 0);
    let h = cands[0];
    for (let i = 0; i < cands.length; i++) {
      r -= weights[i];
      if (r <= 0) { h = cands[i]; break; }
    }
    const cs = this.base('random', CONFIG.cutscene.random, now);
    h.lastSpotlightAt = now;
    cs.houses.push(this.houseEntry(h, h.display));
    cs.comment = this.freshComment(this.players.get(h.ownerId));
    cs.timerMs = h.remainingMs;
    return cs;
  }

  private play(cs: Cutscene) {
    this.sinceBuild = cs.kind === 'build' || cs.kind === 'montage' ? 0 : this.sinceBuild + 1;
    this.current = cs;
    this.currentEnds = cs.startedAt + (cs.travel + cs.dur) * 1000;
    this.onMsg({ t: 'cutscene', cs });
  }

  /* ---------------- output ---------------- */

  private log(line: string) {
    this.onMsg({ t: 'log', line });
  }

  private toast(text: string, user?: UserRef) {
    this.onMsg({ t: 'toast', text, user });
    this.log(text);
  }

  view(): CityView {
    const now = this.now();
    const houses = [...this.houses.values()];
    const s = this.seats();
    const mayorP = s.mayor ? this.players.get(s.mayor.user.id) : undefined;
    const users = (kind: 'reveal' | 'like') =>
      this.queue
        .filter((q) => (kind === 'reveal' ? q.kind === 'reveal' && q.reason === 'build' : SPOTLIGHT_KINDS.has(q.kind)))
        .sort((a, b) => a.seq - b.seq)
        .map((q) => {
          if (q.kind === 'like' || q.kind === 'visit' || q.kind === 'share') return this.players.get(q.userId)?.user;
          if (q.kind === 'reveal' || q.kind === 'paint') return this.players.get(this.houses.get(q.houseId)?.ownerId ?? '')?.user;
          return undefined;
        })
        .filter((u): u is UserRef => !!u);
    const build = users('reveal');
    const like = users('like');
    const goal = FACILITIES[this.goalIndex];
    return {
      serverNow: now,
      live: this.live,
      dayStart: this.dayStart,
      houses: houses.filter((h) => h.display).map((h) => {
        const owner = this.players.get(h.ownerId)!;
        return {
          id: h.id, owner: owner.user, ...h.display!, paint: h.shownPaint, followed: owner.followed,
          remainingSec: Math.ceil(h.remainingMs / 1000), grace: h.grace,
          visitor: h.visitor ? this.players.get(h.visitor.id)?.user ?? null : null,
          visitorUntil: h.visitor?.until ?? 0,
        };
      }),
      reserved: houses.filter((h) => h.lotId && (!h.display || h.display.lotId !== h.lotId))
        .map((h) => ({ lotId: h.lotId!, owner: this.players.get(h.ownerId)!.user })),
      waiting: houses.filter((h) => !h.lotId).length,
      politics: { ...s, speech: mayorP?.lastComment?.text ?? null },
      goal: goal ? { index: this.goalIndex, id: goal.id, name: goal.name, icon: goal.icon, cur: this.goalCur, max: goal.coins } : null,
      built: [...this.built],
      queue: { build: build.slice(0, 3), like: like.slice(0, 3), buildTotal: build.length, likeTotal: like.length },
      npcs: this.npcs,
      gifts: this.board ?? [...this.gifts.values()],
    };
  }
}
