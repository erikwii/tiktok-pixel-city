// Turns raw tiktok-live-connector messages into our LiveEvents.
// Pure and tolerant: the library's message shapes have changed between versions
// (README examples use `comment` / `likeCount` / `giftDetails`, the v3 protos use
// `content` / `count` / `gift`), so every field is read with fallbacks.
import type { LiveEvent, UserRef } from '../../shared/protocol';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = any;

const str = (v: unknown) => (v == null ? '' : String(v));
const firstUrl = (img: Raw): string | undefined => img?.urlList?.[0] ?? img?.url_list?.[0] ?? img?.url?.[0] ?? undefined;

/** Allowed hosts for profile pictures served through our /avatar proxy. */
export const AVATAR_HOSTS = [/\.tiktokcdn\.com$/, /\.tiktokcdn-us\.com$/, /\.tiktokcdn-eu\.com$/, /\.ibyteimg\.com$/, /\.byteimg\.com$/, /\.muscdn\.com$/];
export function avatarAllowed(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && AVATAR_HOSTS.some((r) => r.test(u.hostname));
  } catch {
    return false;
  }
}

export function userRef(raw: Raw): UserRef | null {
  const u = raw?.user;
  if (!u) return null;
  const id = str(u.userId ?? u.id);
  const name = str(u.uniqueId ?? u.displayId ?? u.nickname).replace(/^@/, '');
  if (!id && !name) return null;
  const pic = firstUrl(u.avatarThumb) ?? firstUrl(u.profilePicture) ?? firstUrl(u.avatarMedium);
  return {
    id: 'tt:' + (id || name.toLowerCase()),
    name: name || 'warga',
    avatar: pic && avatarAllowed(pic) ? '/avatar?u=' + encodeURIComponent(pic) : undefined,
  };
}

export function chatEvent(raw: Raw): LiveEvent | null {
  const user = userRef(raw);
  const text = str(raw?.comment ?? raw?.content).trim();
  return user && text ? { type: 'comment', user, text } : null;
}

export const followEvent = (raw: Raw): LiveEvent | null => {
  const user = userRef(raw);
  return user ? { type: 'follow', user } : null;
};
export const shareEvent = (raw: Raw): LiveEvent | null => {
  const user = userRef(raw);
  return user ? { type: 'share', user } : null;
};
export const joinEvent = (raw: Raw): LiveEvent | null => {
  const user = userRef(raw);
  return user ? { type: 'join', user } : null;
};

export interface RawGift {
  user: UserRef;
  giftId: string;
  name: string;
  /** coins per single gift; 0 when unknown (catalog fills it in) */
  coins: number;
  image?: string;
  /** giftType 1 = streakable (combo) */
  streakable: boolean;
  repeatCount: number;
  repeatEnd: boolean;
  groupId: string;
}

export function readGift(raw: Raw): RawGift | null {
  const user = userRef(raw);
  const giftId = str(raw?.giftId ?? raw?.gift?.id);
  if (!user || !giftId) return null;
  const d = raw.giftDetails ?? raw.gift ?? {};
  const x = raw.extendedGiftInfo ?? {};
  const type = Number(d.giftType ?? d.type ?? x.type ?? 0);
  return {
    user,
    giftId,
    name: str(d.giftName ?? d.name ?? x.name) || `Gift ${giftId}`,
    coins: Number(d.diamondCount ?? d.diamond_count ?? x.diamond_count ?? 0) || 0,
    image: firstUrl(d.image ?? d.giftImage ?? x.image ?? x.icon),
    streakable: type === 1 || d.combo === true,
    repeatCount: Math.max(1, Number(raw.repeatCount ?? raw.repeat_count ?? 1) || 1),
    repeatEnd: Boolean(Number(raw.repeatEnd ?? 0)) || raw.repeatEnd === true,
    groupId: str(raw.groupId ?? ''),
  };
}

/**
 * Collapses gift streaks: a streakable gift is counted once, when its streak ends
 * (`repeatEnd`), with the final repeatCount. Streaks that never get a `repeatEnd`
 * (e.g. the connection dropped) are flushed after `staleMs`.
 */
export class GiftStreaks {
  private open = new Map<string, { g: RawGift; last: number }>();
  constructor(private staleMs = 10_000) {}

  push(g: RawGift, now: number): RawGift | null {
    if (!g.streakable) return g;
    const key = `${g.user.id}|${g.giftId}|${g.groupId}`;
    if (g.repeatEnd) {
      const prev = this.open.get(key);
      this.open.delete(key);
      return { ...g, repeatCount: Math.max(g.repeatCount, prev?.g.repeatCount ?? 0) };
    }
    const prev = this.open.get(key);
    if (!prev || g.repeatCount >= prev.g.repeatCount) this.open.set(key, { g, last: now });
    return null;
  }

  flush(now: number, all = false): RawGift[] {
    const out: RawGift[] = [];
    for (const [k, s] of this.open)
      if (all || now - s.last >= this.staleMs) {
        out.push(s.g);
        this.open.delete(k);
      }
    return out;
  }

  get pending() {
    return this.open.size;
  }
}

/** Sums likes per user and releases them in one event per `everyMs`. */
export class LikeBatcher {
  private acc = new Map<string, { user: UserRef; count: number }>();
  add(raw: Raw) {
    const user = userRef(raw);
    const n = Number(raw?.likeCount ?? raw?.count ?? 0) || 0;
    if (!user || n <= 0) return;
    const a = this.acc.get(user.id);
    if (a) {
      a.count += n;
      a.user = user;
    } else this.acc.set(user.id, { user, count: n });
  }
  drain(): LiveEvent[] {
    const out: LiveEvent[] = [...this.acc.values()].map((a) => ({ type: 'like', user: a.user, count: a.count }));
    this.acc.clear();
    return out;
  }
}

/** Drops repeated messages (TikTok can resend the same msgId after a reconnect). */
export class Dedupe {
  private seen = new Set<string>();
  private order: string[] = [];
  constructor(private max = 5000) {}
  fresh(raw: Raw): boolean {
    const id = str(raw?.common?.msgId ?? raw?.msgId ?? '');
    if (!id || id === '0') return true;
    if (this.seen.has(id)) return false;
    this.seen.add(id);
    this.order.push(id);
    if (this.order.length > this.max) this.seen.delete(this.order.shift()!);
    return true;
  }
}
