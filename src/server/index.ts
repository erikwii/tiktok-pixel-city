import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { Game } from './game';
import { Bot } from './bot';
import type { ClientMsg, GiftDef, ServerMsg, TikTokStatus } from '../shared/protocol';
import { GiftCatalog } from './tiktok/catalog';
import { TikTokBridge } from './tiktok/bridge';
import { TikTokSource } from './tiktok/source';
import { avatarAllowed } from './tiktok/normalize';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT ?? 4321);
const DEV = process.env.NODE_ENV !== 'production';

if (DEV) {
  const esbuild = await import('esbuild');
  const ctx = await esbuild.context({
    entryPoints: { renderer: 'src/client/renderer/main.ts', sim: 'src/client/sim/main.ts', gallery: 'src/client/gallery/main.ts' },
    outdir: path.join(PUBLIC, 'build'),
    bundle: true,
    format: 'esm',
    sourcemap: true,
    target: 'es2022',
    absWorkingDir: ROOT,
    logLevel: 'warning',
  });
  await ctx.rebuild();
  await ctx.watch();
}

const catalog = new GiftCatalog(path.join(ROOT, 'data/gift-catalog.json'), path.join(ROOT, 'config/gifts.json'));
let game = new Game();
const clients = new Map<WebSocket, 'renderer' | 'sim'>();
const bot = new Bot();
let botTimer: NodeJS.Timeout | null = null;

function send(ws: WebSocket, m: ServerMsg) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m));
}
function broadcast(m: ServerMsg) {
  for (const [ws, role] of clients) if (m.t !== 'log' || role === 'sim') send(ws, m);
}
function wire(g: Game) {
  g.onMsg = broadcast;
  // real gifts (recorded catalog + config/gifts.json) on top of the simulator placeholders
  for (const d of catalog.defs()) g.gifts.set(d.id, d);
  const board = catalog.board();
  g.board = board.length ? board : null;
}
wire(game);

/* ---------- TikTok LIVE ---------- */
const bridge = new TikTokBridge(
  catalog,
  (ev) => safely('tiktok:' + ev.type, () => game.handle(ev)),
  (def: GiftDef) => {
    game.gifts.set(def.id, def);
    const board = catalog.board();
    game.board = board.length ? board : null;
    broadcast({ t: 'log', line: `🎁 katalog: ${def.name} (${def.coins}🪙) → T${def.tier} ${def.theme}` });
  },
);
const tiktok = new TikTokSource(bridge, process.env.EULER_API_KEY || undefined);
const ttStatus = (): TikTokStatus => ({ ...tiktok.status, counts: { ...bridge.counts }, catalog: catalog.defs() });
tiktok.onStatus = (st) => {
  console.log(`[tiktok] ${st.state}${st.username ? ' @' + st.username : ''}${st.detail ? ' · ' + st.detail : ''}`);
  broadcast({ t: 'log', line: `📡 TikTok: ${st.state}${st.detail ? ' · ' + st.detail : ''}` });
};
tiktok.onLive = () => safely('live', () => game.startLive());
tiktok.onStreamEnd = () => safely('live', () => game.endLive());
setInterval(() => {
  const m: ServerMsg = { t: 'tiktok', status: ttStatus() };
  for (const [ws, role] of clients) if (role === 'sim') send(ws, m);
}, 1000);
if (process.env.TIKTOK_USERNAME) tiktok.start(process.env.TIKTOK_USERNAME);
process.on('SIGINT', () => {
  catalog.saveNow();
  process.exit(0);
});

/* ---------- profile pictures: proxied so the renderer never hits TikTok's CDN directly ---------- */
const avatarCache = new Map<string, { type: string; body: Buffer }>();
async function serveAvatar(src: string | null, res: http.ServerResponse) {
  if (!src || !avatarAllowed(src)) return void res.writeHead(400).end();
  let hit = avatarCache.get(src);
  if (!hit) {
    try {
      const r = await fetch(src, { signal: AbortSignal.timeout(5000), redirect: 'error' });
      const type = r.headers.get('content-type') ?? '';
      if (!r.ok || !type.startsWith('image/')) return void res.writeHead(502).end();
      const body = Buffer.from(await r.arrayBuffer());
      if (body.length > 512 * 1024) return void res.writeHead(502).end();
      hit = { type, body };
      avatarCache.set(src, hit);
      if (avatarCache.size > 600) avatarCache.delete(avatarCache.keys().next().value!);
    } catch {
      return void res.writeHead(504).end();
    }
  }
  res.writeHead(200, { 'content-type': hit.type, 'cache-control': 'max-age=86400' }).end(hit.body);
}

/** A single bad event must never take the live stream down. */
function safely(what: string, fn: () => void) {
  try {
    fn();
  } catch (err) {
    console.error(`[${what}]`, err);
    broadcast({ t: 'log', line: `⚠️ error di ${what}: ${(err as Error).message}` });
  }
}

setInterval(() => safely('tick', () => game.tick()), 100);
setInterval(() => safely('state', () => broadcast({ t: 'state', city: game.view() })), 250);

function setBot(on: boolean, rate: number) {
  if (botTimer) clearInterval(botTimer);
  botTimer = null;
  if (on) botTimer = setInterval(() => safely('bot', () => game.handle(bot.next())), Math.max(20, 1000 / Math.max(0.1, rate)));
}

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.map': 'application/json', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname === '/avatar') return void serveAvatar(url.searchParams.get('u'), res);
  const file = url.pathname === '/' ? 'index.html' : url.pathname === '/sim' ? 'sim.html' : url.pathname === '/gallery' ? 'gallery.html' : url.pathname.slice(1);
  const full = path.join(PUBLIC, file);
  if (!full.startsWith(PUBLIC) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404).end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(full)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(full).pipe(res);
});

const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', (ws) => {
  clients.set(ws, 'renderer');
  send(ws, { t: 'state', city: game.view() });
  if (game.current) send(ws, { t: 'cutscene', cs: game.current });
  send(ws, { t: 'tiktok', status: ttStatus() });
  ws.on('message', (data) => {
    let m: ClientMsg;
    try {
      m = JSON.parse(String(data));
    } catch {
      return;
    }
    safely(m.t, () => {
      switch (m.t) {
        case 'hello': clients.set(ws, m.role); break;
        case 'event': game.handle(m.ev); break;
        case 'live': m.on ? game.startLive() : game.endLive(); break;
        case 'bot': setBot(m.on, m.rate); break;
        case 'skip': game.skip(); break;
        case 'tiktok':
          if (m.username) tiktok.start(m.username);
          else tiktok.stop();
          break;
        case 'reset':
          game = new Game();
          wire(game);
          broadcast({ t: 'log', line: 'Kota direset' });
          break;
      }
    });
  });
  ws.on('close', () => clients.delete(ws));
});

server.listen(PORT, () => {
  console.log(`Pixel City jalan di http://localhost:${PORT}  (renderer)`);
  console.log(`Simulator:        http://localhost:${PORT}/sim`);
});
