import { describe, expect, it } from 'vitest';
import { TikTokBridge } from '../src/server/tiktok/bridge';
import { autoTheme, GiftCatalog } from '../src/server/tiktok/catalog';
import { avatarAllowed, userRef } from '../src/server/tiktok/normalize';
import { Game } from '../src/server/game';
import type { GiftDef, LiveEvent } from '../src/shared/protocol';

// Fixtures follow the tiktok-live-proto v3 field names (content, count, gift, displayId…)
const user = (id: string, handle = id) => ({
  id,
  nickname: handle.toUpperCase(),
  displayId: handle,
  avatarThumb: { urlList: [`https://p16-sign-sg.tiktokcdn.com/${id}.webp`] },
});
let msg = 0;
const common = () => ({ msgId: String(++msg) });
const rose = (u: string, repeatCount: number, repeatEnd: number) => ({
  common: common(),
  user: user(u),
  giftId: '5655',
  repeatCount,
  repeatEnd,
  groupId: 'g1',
  gift: { id: '5655', name: 'Rose', diamondCount: 1, type: 1 },
});

function setup() {
  const events: LiveEvent[] = [];
  const defs: GiftDef[] = [];
  const b = new TikTokBridge(new GiftCatalog(null, null), (e) => events.push(e), (d) => defs.push(d));
  return { b, events, defs };
}

describe('tiktok normalize', () => {
  it('reads users from v3 protos and from the README shape', () => {
    expect(userRef({ user: user('77', 'andi.p') })).toMatchObject({ id: 'tt:77', name: 'andi.p' });
    expect(userRef({ user: { userId: '9', uniqueId: '@sari' } })).toMatchObject({ id: 'tt:9', name: 'sari' });
    expect(userRef({ user: user('1') })!.avatar).toMatch(/^\/avatar\?u=https%3A%2F%2Fp16/);
  });

  it('only proxies avatars from TikTok CDNs', () => {
    expect(avatarAllowed('https://p16-sign-va.tiktokcdn.com/a.jpeg')).toBe(true);
    expect(avatarAllowed('http://p16.tiktokcdn.com/a.jpeg')).toBe(false);
    expect(avatarAllowed('https://evil.com/?x=tiktokcdn.com')).toBe(false);
    expect(avatarAllowed('https://localhost:4321/a')).toBe(false);
  });

  it('chat, follow, share, join', () => {
    const { b, events } = setup();
    b.ingest('chat', { common: common(), user: user('1', 'budi'), content: 'bangun' });
    b.ingest('chat', { common: common(), user: user('2'), comment: 'halo' });
    b.ingest('follow', { common: common(), user: user('1') });
    b.ingest('share', { common: common(), user: user('1') });
    b.ingest('member', { common: common(), user: user('3') });
    expect(events.map((e) => e.type)).toEqual(['comment', 'comment', 'follow', 'share', 'join']);
    expect(events[0]).toMatchObject({ text: 'bangun', user: { name: 'budi' } });
  });

  it('drops duplicated messages', () => {
    const { b, events } = setup();
    const m = { common: { msgId: '42' }, user: user('1'), content: 'bangun' };
    b.ingest('chat', m);
    b.ingest('chat', m);
    expect(events.length).toBe(1);
  });
});

describe('gift streaks', () => {
  it('a combo counts once, at repeatEnd, with the final count', () => {
    const { b, events } = setup();
    b.ingest('gift', rose('1', 1, 0), 0);
    b.ingest('gift', rose('1', 2, 0), 100);
    b.ingest('gift', rose('1', 7, 0), 200);
    expect(events.length).toBe(0);
    b.ingest('gift', rose('1', 7, 1), 300);
    expect(events).toEqual([expect.objectContaining({ type: 'gift', giftId: '5655', coins: 1, repeat: 7 })]);
  });

  it('a single streakable gift (sent once) is not counted twice', () => {
    const { b, events } = setup();
    b.ingest('gift', rose('1', 1, 0), 0);
    b.ingest('gift', rose('1', 1, 1), 50);
    b.pump(60_000);
    expect(events.length).toBe(1);
  });

  it('non-streakable gifts count immediately', () => {
    const { b, events } = setup();
    b.ingest('gift', { common: common(), user: user('1'), giftId: '6064', repeatCount: 1, repeatEnd: 0, gift: { id: '6064', name: 'GG', diamondCount: 99, type: 2 } });
    expect(events).toEqual([expect.objectContaining({ coins: 99, repeat: 1 })]);
  });

  it('a streak that never ends is flushed after a while', () => {
    const { b, events } = setup();
    b.ingest('gift', rose('1', 3, 0), 0);
    b.pump(5_000);
    expect(events.length).toBe(0);
    b.pump(11_000);
    expect(events).toEqual([expect.objectContaining({ repeat: 3 })]);
  });

  it('two viewers streaking the same gift are tracked apart', () => {
    const { b, events } = setup();
    b.ingest('gift', rose('1', 4, 0), 0);
    b.ingest('gift', rose('2', 2, 0), 0);
    b.ingest('gift', rose('2', 2, 1), 10);
    b.ingest('gift', rose('1', 5, 1), 20);
    expect(events.map((e) => e.type === 'gift' && [e.user.id, e.repeat])).toEqual([['tt:2', 2], ['tt:1', 5]]);
  });
});

describe('likes', () => {
  it('are batched per viewer', () => {
    const { b, events } = setup();
    for (let i = 0; i < 10; i++) b.ingest('like', { common: common(), user: user('1'), count: 15 });
    b.ingest('like', { common: common(), user: user('2'), likeCount: 5 });
    expect(events.length).toBe(0);
    b.pump();
    expect(events).toEqual([
      expect.objectContaining({ type: 'like', count: 150, user: expect.objectContaining({ id: 'tt:1' }) }),
      expect.objectContaining({ type: 'like', count: 5 }),
    ]);
  });
});

describe('gift catalog', () => {
  it('records gifts and maps them deterministically by price', () => {
    const { b, defs } = setup();
    b.ingest('gift', rose('1', 1, 1));
    expect(defs).toEqual([expect.objectContaining({ id: '5655', name: 'Rose', coins: 1, tier: 1, theme: autoTheme('5655') })]);
    b.ingest('gift', rose('2', 1, 1));
    expect(defs.length).toBe(1); // already known
    expect(b.catalog.def('5655')!.theme).toBe(b.catalog.def('5655')!.theme);
  });

  it('imports the room gift list and builds the board (cheapest per tier × theme)', () => {
    const { b } = setup();
    b.importGiftList([
      { id: 1, name: 'A', diamond_count: 1 },
      { id: 2, name: 'B', diamond_count: 30 },
      { id: 3, name: 'C', diamond_count: 199 },
      { id: 4, name: 'D', diamond_count: 1000 },
    ]);
    expect(b.catalog.defs().map((d) => d.tier)).toEqual([1, 2, 3, 4]);
    expect(b.catalog.board().length).toBe(4);
  });

  it('overrides win over the automatic mapping', () => {
    const c = new GiftCatalog(null, null);
    c.record('5655', 'Rose', 1);
    c.overrides['5655'] = { tier: 2, theme: 'joglo' };
    expect(c.def('5655')).toMatchObject({ tier: 2, theme: 'joglo' });
  });

  it('a real gift drives the game end to end', () => {
    const g = new Game({ now: () => 0, rng: () => 0.5 });
    const c = new GiftCatalog(null, null);
    const b = new TikTokBridge(c, (e) => g.handle(e), (d) => g.gifts.set(d.id, d));
    b.ingest('gift', { common: common(), user: user('9'), giftId: '7934', repeatCount: 1, repeatEnd: 0, gift: { id: '7934', name: 'Heart Me', diamondCount: 150, type: 2 } });
    const h = g.houseOf('tt:9')!;
    expect(h.tier).toBe(3);
    expect(h.theme).toBe(autoTheme('7934'));
  });
});
