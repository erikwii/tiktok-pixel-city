// Connection to a TikTok LIVE room via tiktok-live-connector (read-only: no login,
// no TikTok password or session cookie is ever used). Handles reconnects and
// waiting for the host to go live.
import { ControlEvent, TikTokLiveConnection, WebcastEvent } from 'tiktok-live-connector';
import type { TikTokBridge } from './bridge';

export type TTState = 'off' | 'connecting' | 'live' | 'reconnecting' | 'offline' | 'error';
export interface TTStatus {
  state: TTState;
  username: string | null;
  roomId?: string;
  detail?: string;
  since: number;
}

const BACKOFF = [2, 5, 10, 20, 30, 60];
const OFFLINE_POLL_SEC = 30;

export class TikTokSource {
  status: TTStatus = { state: 'off', username: null, since: Date.now() };
  onStatus: (s: TTStatus) => void = () => {};
  /** host is live and we are receiving events */
  onLive: () => void = () => {};
  /** the host ended (or TikTok suspended) the stream */
  onStreamEnd: () => void = () => {};

  private conn: TikTokLiveConnection | null = null;
  private wanted: string | null = null;
  private attempt = 0;
  private timer: NodeJS.Timeout | null = null;
  private pumpTimer: NodeJS.Timeout | null = null;
  private gen = 0;

  constructor(private bridge: TikTokBridge, private signApiKey?: string) {}

  start(username: string) {
    const u = username.trim().replace(/^https?:\/\/(www\.)?tiktok\.com\//, '').replace(/\/live.*$/, '').replace(/^@/, '');
    if (!/^[A-Za-z0-9._]{2,24}$/.test(u)) {
      this.set({ state: 'error', detail: 'Username TikTok tidak valid' });
      return;
    }
    this.stop(false);
    this.wanted = u;
    this.attempt = 0;
    this.pumpTimer = setInterval(() => this.bridge.pump(), 1000);
    void this.connect();
  }

  stop(report = true) {
    this.gen++;
    this.wanted = null;
    if (this.timer) clearTimeout(this.timer);
    if (this.pumpTimer) clearInterval(this.pumpTimer);
    this.timer = this.pumpTimer = null;
    this.bridge.flushAll();
    void this.drop();
    if (report) this.set({ state: 'off', username: null, roomId: undefined, detail: undefined });
  }

  private set(p: Partial<TTStatus>) {
    const changed = p.state && p.state !== this.status.state;
    this.status = { ...this.status, ...p, ...(changed ? { since: Date.now() } : {}) };
    this.onStatus(this.status);
  }

  private async drop() {
    const c = this.conn;
    this.conn = null;
    if (!c) return;
    c.removeAllListeners();
    try {
      await c.disconnect();
    } catch {
      /* already closed */
    }
  }

  private async connect() {
    const gen = ++this.gen;
    const username = this.wanted;
    if (!username) return;
    await this.drop();
    this.set({ state: this.attempt ? 'reconnecting' : 'connecting', username, detail: undefined });
    const c = new TikTokLiveConnection(username, {
      processInitialData: false, // never replay old chat/gifts as new events
      // The room gift list (enableExtendedGiftInfo / fetchAvailableGifts) needs a signed
      // request that Euler Stream only offers on its paid Business plan. Gifts are
      // recorded from the gift events themselves instead (they carry name + price).
      enableExtendedGiftInfo: false,
      ...(this.signApiKey ? { signApiKey: this.signApiKey } : {}),
    });
    this.conn = c;
    const b = this.bridge;
    c.on(WebcastEvent.CHAT, (m) => b.ingest('chat', m));
    c.on(WebcastEvent.GIFT, (m) => b.ingest('gift', m));
    c.on(WebcastEvent.LIKE, (m) => b.ingest('like', m));
    c.on(WebcastEvent.FOLLOW, (m) => b.ingest('follow', m));
    c.on(WebcastEvent.SHARE, (m) => b.ingest('share', m));
    c.on(WebcastEvent.MEMBER, (m) => b.ingest('member', m));
    c.on(WebcastEvent.STREAM_END, () => {
      if (gen !== this.gen) return;
      b.flushAll();
      this.onStreamEnd();
      void this.drop();
      this.set({ state: 'offline', detail: 'Live selesai, menunggu live berikutnya' });
      this.later(OFFLINE_POLL_SEC);
    });
    c.on(ControlEvent.DISCONNECTED, ({ code, reason }) => {
      if (gen !== this.gen || !this.wanted) return;
      b.flushAll();
      this.set({ state: 'reconnecting', detail: `Terputus (${code}${reason ? ' ' + reason : ''})` });
      this.retry();
    });
    c.on(ControlEvent.ERROR, (e: any) => console.error('[tiktok]', e?.info ?? '', e?.exception?.message ?? e));

    try {
      const st = await c.connect();
      if (gen !== this.gen) return;
      this.attempt = 0;
      this.set({ state: 'live', roomId: st.roomId, detail: undefined });
      this.onLive();

    } catch (err: any) {
      if (gen !== this.gen) return;
      const name = err?.constructor?.name ?? err?.name ?? '';
      const msg = String(err?.message ?? err);
      if (name === 'UserOfflineError' || /offline|not.*live/i.test(msg)) {
        this.set({ state: 'offline', detail: `@${username} belum live, cek lagi tiap ${OFFLINE_POLL_SEC} detik` });
        this.later(OFFLINE_POLL_SEC);
      } else if (name === 'SignatureRateLimitError' || /rate.?limit/i.test(msg)) {
        this.set({ state: 'error', detail: 'Kena batas sign server (rate limit), coba lagi 60 detik' });
        this.later(60);
      } else {
        this.set({ state: 'error', detail: msg.slice(0, 160) });
        this.retry();
      }
    }
  }

  private retry() {
    const s = BACKOFF[Math.min(this.attempt, BACKOFF.length - 1)];
    this.attempt++;
    this.later(s);
  }

  private later(sec: number) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.wanted) void this.connect();
    }, sec * 1000);
  }
}
