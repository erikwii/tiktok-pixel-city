// Fake TikTok audience for development and load testing.
import { THEMES } from '../shared/config';
import { SIM_GIFTS } from '../shared/gifts';
import type { LiveEvent, UserRef } from '../shared/protocol';

const FIRST = ['andi', 'sari', 'budi', 'rina', 'fajar', 'yoga', 'intan', 'rizky', 'lala', 'agus', 'maya', 'doni', 'wulan', 'bayu', 'citra', 'eko', 'tari', 'hendra', 'vina', 'ojan', 'siti', 'arif', 'bella', 'dimas', 'putri', 'nadya', 'gilang', 'dewi', 'kopi', 'jono'];
const SUFFIX = ['', '.p', '_77', '88', '.id', '_', '.ok', 'x', '22', '.rt', '99', '_senja'];
const CHAT = ['mantap bang', 'halo warga!', 'rumahku mana nih', 'gas terus', 'kota makin rame 🔥', 'pak wali mantap', 'salam dari bandung', 'wkwkwk', 'semangat bang', 'pengen villa juga 🥹', 'kapan pasar jadi?', 'hadir 🙋'];
const COLORS = ['merah', 'biru', 'hijau', 'kuning', 'ungu', 'pink', 'tosca'];

export class Bot {
  users: UserRef[];
  constructor(n = 80, private rng = Math.random) {
    this.users = Array.from({ length: n }, (_, i) => {
      const name = FIRST[i % FIRST.length] + SUFFIX[Math.floor(i / FIRST.length) % SUFFIX.length] + (i >= FIRST.length * SUFFIX.length ? i : '');
      return { id: 'bot' + i, name };
    });
  }

  private pick<T>(a: T[]): T {
    return a[Math.floor(this.rng() * a.length)];
  }

  next(): LiveEvent {
    const user = this.pick(this.users);
    const r = this.rng();
    if (r < 0.15) return { type: 'join', user };
    if (r < 0.4) return { type: 'comment', user, text: this.pick(['bangun', 'Bangun!!', 'bangun 🏠', 'bngun']) };
    if (r < 0.58) return { type: 'comment', user, text: this.pick(CHAT) };
    if (r < 0.82) return { type: 'like', user, count: 5 + Math.floor(this.rng() * 30) };
    if (r < 0.9) {
      const q = this.rng();
      const tier = q < 0.7 ? 1 : q < 0.92 ? 2 : q < 0.98 ? 3 : 4;
      const theme = this.pick([...THEMES]);
      const g = SIM_GIFTS.find((x) => x.tier === tier && x.theme === theme)!;
      return { type: 'gift', user, giftId: g.id, giftName: g.name, coins: g.coins, repeat: tier === 1 ? 1 + Math.floor(this.rng() * 5) : 1 };
    }
    if (r < 0.94) return { type: 'follow', user };
    if (r < 0.96) return { type: 'share', user };
    return { type: 'comment', user, text: 'cat ' + this.pick(COLORS) };
  }
}
