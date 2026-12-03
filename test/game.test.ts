import { describe, expect, it } from 'vitest';
import { Game } from '../src/server/game';
import { parseComment } from '../src/server/commands';
import { moderateForDisplay } from '../src/server/moderation';
import { Bot } from '../src/server/bot';
import { LOT_BY_ID } from '../src/shared/map';
import type { Cutscene, LiveEvent, ServerMsg } from '../src/shared/protocol';

function setup() {
  let t = 1_000_000;
  const msgs: ServerMsg[] = [];
  const g = new Game({ now: () => t, rng: () => 0.5 });
  g.onMsg = (m) => msgs.push(m);
  const advance = (sec: number, step = 0.1) => {
    for (let s = 0; s < sec; s += step) {
      t += step * 1000;
      g.tick();
    }
  };
  const cutscenes = () => msgs.filter((m): m is Extract<ServerMsg, { t: 'cutscene' }> => m.t === 'cutscene').map((m) => m.cs);
  const u = (id: string) => ({ id, name: id });
  const send = (ev: LiveEvent) => g.handle(ev);
  const gift = (id: string, giftId: string, coins: number, repeat = 1) =>
    send({ type: 'gift', user: u(id), giftId, giftName: giftId, coins, repeat });
  /** run until the director starts a cutscene of this kind */
  const until = (kind: Cutscene['kind'], maxSec = 120): Cutscene => {
    const start = cutscenes().length;
    for (let s = 0; s < maxSec; s += 0.1) {
      t += 100;
      g.tick();
      const found = cutscenes().slice(start).find((c) => c.kind === kind);
      if (found) return found;
    }
    throw new Error(`no ${kind} cutscene`);
  };
  return { g, msgs, advance, cutscenes, u, send, gift, until, get t() { return t; } };
}

describe('commands', () => {
  it('matches build loosely', () => {
    for (const s of ['bangun', 'Bangun!!', 'BANGUNNN', 'bangun 🏠', 'bngun', 'baangun'])
      expect(parseComment(s).kind, s).toBe('build');
    for (const s of ['bangunan itu bagus', 'bagus', 'abang']) expect(parseComment(s).kind, s).not.toBe('build');
  });
  it('parses paint and visit', () => {
    expect(parseComment('cat biru')).toMatchObject({ kind: 'paint', color: 'biru' });
    expect(parseComment('cat emas').kind).toBe('paintUnknown');
    expect(parseComment('kunjungi @Andi.P')).toEqual({ kind: 'visit', target: 'andi.p' });
  });
  it('filters links and swearing', () => {
    expect(moderateForDisplay('cek www.judi.com')).toBeNull();
    expect(moderateForDisplay('dm aku ya')).toBeNull();
    expect(moderateForDisplay('anjiiing lu')).toBeNull();
    expect(moderateForDisplay('a'.repeat(80))!.length).toBe(60);
    expect(moderateForDisplay('mantap pak wali')).toBe('mantap pak wali');
  });
});

describe('houses', () => {
  it('builds a rakyat house and reveals it with a build cutscene', () => {
    const s = setup();
    s.send({ type: 'comment', user: s.u('a'), text: 'bangun' });
    const h = s.g.houseOf('a')!;
    expect(h.display).toBeNull();
    expect(LOT_BY_ID.get(h.lotId!)!.zone).toBe('rakyat');
    const cs = s.until('build');
    expect(cs.houses[0].owner.id).toBe('a');
    expect(h.display?.tier).toBe(0);
  });

  it('one account = one house', () => {
    const s = setup();
    s.send({ type: 'comment', user: s.u('a'), text: 'bangun' });
    s.send({ type: 'comment', user: s.u('a'), text: 'bangun' });
    expect([...s.g.houses.values()].length).toBe(1);
  });

  it('gift of a higher tier moves the house to the cluster with that theme', () => {
    const s = setup();
    s.send({ type: 'comment', user: s.u('a'), text: 'bangun' });
    s.until('build');
    s.gift('a', 'sim_t1_jepang', 1);
    const cs = s.until('upgrade');
    const h = s.g.houseOf('a')!;
    expect(h.tier).toBe(1);
    expect(h.theme).toBe('jepang');
    expect(LOT_BY_ID.get(h.lotId!)!.zone).toBe('cluster');
    expect(cs.houses[0].before?.tier).toBe(0);
    expect(cs.houses[0].after.lotId).toBe(h.lotId);
  });

  it('same-tier gift with another theme renovates and resets the timer', () => {
    const s = setup();
    s.g.startLive();
    s.gift('a', 'sim_t1_jepang', 1);
    s.until('upgrade');
    s.advance(60);
    const h = s.g.houseOf('a')!;
    expect(h.remainingMs).toBeLessThan(15 * 60_000);
    s.gift('a', 'sim_t1_modern', 1);
    expect(h.theme).toBe('modern');
    expect(h.remainingMs).toBe(15 * 60_000);
    expect(s.until('renov').houses[0].before?.theme).toBe('jepang');
  });

  it('same tier + same theme only extends time, capped at 2x', () => {
    const s = setup();
    s.gift('a', 'sim_t1_jepang', 1);
    s.until('upgrade');
    s.gift('a', 'sim_t1_jepang', 1000);
    expect(s.g.houseOf('a')!.remainingMs).toBe(30 * 60_000);
  });

  it('timers only run while live, and only after the house is revealed', () => {
    const s = setup();
    s.send({ type: 'comment', user: s.u('a'), text: 'bangun' });
    s.until('build');
    const h = s.g.houseOf('a')!;
    s.advance(30);
    expect(h.remainingMs).toBe(5 * 60_000);
    s.g.startLive();
    s.advance(30);
    expect(h.remainingMs).toBeLessThan(5 * 60_000 - 29_000);
    s.g.endLive();
    const left = h.remainingMs;
    s.advance(30);
    expect(h.remainingMs).toBe(left);
  });

  it('expired cluster house drops to a rakyat grace house, then disappears', () => {
    const s = setup();
    s.g.startLive();
    s.gift('a', 'sim_t1_tropis', 1);
    s.until('upgrade');
    s.advance(15 * 60 + 1, 1);
    const h = s.g.houseOf('a')!;
    expect(h.tier).toBe(0);
    expect(h.grace).toBe(true);
    expect(h.savedTheme).toBe('tropis');
    expect(LOT_BY_ID.get(h.lotId!)!.zone).toBe('rakyat');
    s.advance(5 * 60 + 1, 1);
    expect(s.g.houseOf('a')).toBeUndefined();
  });
});

describe('director', () => {
  it('plays inauguration before other queued cutscenes', () => {
    const s = setup();
    s.send({ type: 'comment', user: s.u('a'), text: 'bangun' });
    s.send({ type: 'comment', user: s.u('b'), text: 'bangun' });
    s.gift('c', 'sim_t3_modern', 150);
    s.advance(0.2);
    const order = s.cutscenes().map((c) => c.kind);
    expect(order[0]).toBe('inaug');
  });

  it('100 likes queue a spotlight that carries the fresh comment', () => {
    const s = setup();
    s.send({ type: 'comment', user: s.u('a'), text: 'bangun' });
    s.until('build');
    s.send({ type: 'comment', user: s.u('a'), text: 'halo warga' });
    s.send({ type: 'like', user: s.u('a'), count: 100 });
    const cs = s.until('like');
    expect(cs.comment).toBe('halo warga');
  });

  it('groups a long build queue into montages of 3', () => {
    const s = setup();
    for (let i = 0; i < 9; i++) s.send({ type: 'comment', user: s.u('u' + i), text: 'bangun' });
    const cs = s.until('montage');
    expect(cs.houses.length).toBe(3);
  });

  it('when more than 6 builds wait, the extra houses appear on the map right away', () => {
    const s = setup();
    for (let i = 0; i < 10; i++) s.send({ type: 'comment', user: s.u('u' + i), text: 'bangun' });
    expect(s.g.view().houses.length).toBe(4);
    // they still get their build cutscene later (as part of a montage)
    const cs = s.until('montage');
    expect(cs.houses.every((h) => h.before === null)).toBe(true);
  });

  it('a steady stream of gifts cannot starve "bangun" forever', () => {
    const s = setup();
    s.send({ type: 'comment', user: s.u('builder'), text: 'bangun' });
    let n = 0;
    for (let sec = 0; sec < 120; sec++) {
      if (sec % 3 === 0) s.gift('g' + n++, 'sim_t1_modern', 1);
      s.advance(1);
      if (s.cutscenes().some((c) => c.kind === 'build')) break;
    }
    const build = s.cutscenes().find((c) => c.kind === 'build');
    expect(build?.houses[0].owner.id).toBe('builder');
  });

  it('"cat" plays a short paint spotlight and only then shows the new colour', () => {
    const s = setup();
    s.send({ type: 'comment', user: s.u('a'), text: 'bangun' });
    s.until('build');
    s.send({ type: 'comment', user: s.u('a'), text: 'cat biru' });
    expect(s.g.view().houses[0].paint).toBeNull();
    const cs = s.until('paint');
    expect(cs.paint).toEqual({ from: null, to: '#3f7fd9', name: 'biru' });
    expect(s.g.view().houses[0].paint).toBe('#3f7fd9');
  });

  it('when the director is swamped, paint applies without a spotlight', () => {
    const s = setup();
    s.send({ type: 'comment', user: s.u('a'), text: 'bangun' });
    s.until('build');
    for (let i = 0; i < 10; i++) s.gift('g' + i, 'sim_t1_modern', 1);
    s.send({ type: 'comment', user: s.u('a'), text: 'cat merah' });
    expect(s.g.view().houses.find((h) => h.owner.id === 'a')!.paint).toBe('#d94b4b');
    expect(s.g.queue.some((q) => q.kind === 'paint')).toBe(false);
  });

  it('a visit waits in the spotlight queue, then the visitor stays for one minute', () => {
    const s = setup();
    s.send({ type: 'comment', user: s.u('a'), text: 'bangun' });
    s.until('build');
    s.send({ type: 'comment', user: s.u('b'), text: 'kunjungi @a' });
    const h = () => s.g.view().houses.find((x) => x.owner.id === 'a')!;
    expect(h().visitor).toBeNull();
    expect(s.g.view().queue.like.map((u) => u.id)).toEqual(['b']);
    const cs = s.until('visit');
    expect(cs.visitor?.id).toBe('b');
    expect(h().visitor?.id).toBe('b');
    expect(h().visitorUntil - s.t).toBeGreaterThan(59_000);
    s.advance(62);
    expect(h().visitor).toBeNull();
  });

  it('cutscenes carry the house timer so the renderer can count it down', () => {
    const s = setup();
    s.send({ type: 'comment', user: s.u('a'), text: 'bangun' });
    expect(s.until('build').timerMs).toBe(5 * 60_000);
  });

  it('falls back to random spotlights when the queue is empty', () => {
    const s = setup();
    s.send({ type: 'comment', user: s.u('a'), text: 'bangun' });
    s.until('build');
    expect(s.until('random').houses[0].owner.id).toBe('a');
  });
});

describe('politics', () => {
  it('fills seats top-down by minimum', () => {
    const s = setup();
    s.g.startLive();
    s.gift('a', 'x', 86);
    s.gift('b', 'x', 64);
    s.gift('c', 'x', 25);
    let seats = s.g.seats();
    expect(seats.mayor).toBeNull();
    expect(seats.vice?.user.id).toBe('a');
    expect(seats.dprd?.user.id).toBe('b');
    s.gift('a', 'x', 34);
    seats = s.g.seats();
    expect(seats.mayor?.user.id).toBe('a');
    expect(seats.vice?.user.id).toBe('b');
    expect(seats.dprd?.user.id).toBe('c');
  });

  it('a tie does not take the seat from the first to reach it', () => {
    const s = setup();
    s.gift('a', 'x', 100);
    s.gift('b', 'x', 100);
    expect(s.g.seats().mayor?.user.id).toBe('a');
  });

  it('resets every live session', () => {
    const s = setup();
    s.g.startLive();
    s.gift('a', 'x', 200);
    s.g.endLive();
    s.g.startLive();
    expect(s.g.seats().mayor).toBeNull();
  });
});

describe('bot', () => {
  it('produces valid events and the game survives a long random run', () => {
    const s = setup();
    const bot = new Bot(60, mulberryTest(3));
    s.g.startLive();
    for (let i = 0; i < 3000; i++) {
      s.send(bot.next());
      if (i % 5 === 0) s.advance(0.5, 0.5);
    }
    const v = s.g.view();
    expect(v.houses.length).toBeGreaterThan(5);
    const lots = v.houses.map((h) => h.lotId);
    expect(new Set(lots).size).toBe(lots.length);
  });
});

function mulberryTest(a: number) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('gotong royong', () => {
  it('completes a facility and plays the opening with top contributors', () => {
    const s = setup();
    s.gift('a', 'x', 300);
    s.gift('b', 'x', 250);
    const cs = s.until('open');
    expect(cs.facility?.id).toBe('taman');
    expect(cs.facility?.top.map((t) => t.user.id)).toEqual(['a', 'b']);
    expect(s.g.view().goal?.id).toBe('sekolah');
    expect(s.g.view().goal?.cur).toBe(50);
  });
});
