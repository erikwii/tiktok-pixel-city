import { connect } from '../net';
import { SIM_GIFTS } from '../../shared/gifts';
import { THEMES, THEME_LABEL, TIERS, ZONE_LABEL, type LotZone } from '../../shared/config';
import { LOT_BY_ID } from '../../shared/map';
import type { CityView, Cutscene, LiveEvent, TikTokStatus } from '../../shared/protocol';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
let city: CityView | null = null;
let cs: Cutscene | null = null;
let live = false;
let botOn = false;
const recent: string[] = [];

const send = connect('sim', (m) => {
  if (m.t === 'state') { city = m.city; live = m.city.live; renderCity(); }
  else if (m.t === 'cutscene') cs = m.cs;
  else if (m.t === 'log') log(m.line);
  else if (m.t === 'tiktok') renderTikTok(m.status);
}, (ok) => { $('status').textContent = ok ? 'terhubung' : 'terputus'; $('status').className = ok ? 'ok' : ''; });

function log(line: string) {
  const el = $('log');
  const d = document.createElement('div');
  d.textContent = `${new Date().toLocaleTimeString('id')}  ${line}`;
  el.prepend(d);
  while (el.childElementCount > 300) el.lastElementChild!.remove();
}

const userRef = (name = ($('user') as HTMLInputElement).value.trim().replace(/^@/, '') || 'warga') => ({ id: 'u:' + name.toLowerCase(), name });
function ev(e: LiveEvent) {
  send({ t: 'event', ev: e });
  const n = e.user.name;
  if (!recent.includes(n)) { recent.unshift(n); recent.length = Math.min(recent.length, 10); renderUsers(); }
}
function renderUsers() {
  $('users').innerHTML = '';
  for (const n of recent) {
    const b = document.createElement('button');
    b.textContent = '@' + n;
    b.onclick = () => (($('user') as HTMLInputElement).value = n);
    $('users').appendChild(b);
  }
}
const comment = (text: string) => ev({ type: 'comment', user: userRef(), text });

$('live').onclick = () => send({ t: 'live', on: !live });
$('bot').onclick = () => { botOn = !botOn; sendBot(); };
const sendBot = () => {
  const rate = Number(($('rate') as HTMLInputElement).value);
  $('rateV').textContent = String(rate);
  $('bot').textContent = `🤖 Bot penonton: ${botOn ? 'nyala' : 'mati'}`;
  $('bot').className = botOn ? 'on' : '';
  send({ t: 'bot', on: botOn, rate });
};
$('rate').oninput = sendBot;
$('skip').onclick = () => send({ t: 'skip' });
$('reset').onclick = () => { if (confirm('Reset seluruh kota?')) send({ t: 'reset' }); };
const mass = (n: number) => { for (let i = 0; i < n; i++) ev({ type: 'comment', user: { id: 'm' + Date.now() + i, name: 'warga' + Math.floor(Math.random() * 9000 + 1000) }, text: 'bangun' }); };
$('mass10').onclick = () => mass(10);
$('mass40').onclick = () => mass(40);
$('rnd').onclick = () => (($('user') as HTMLInputElement).value = ['sari', 'budi', 'rina', 'fajar', 'yoga', 'intan', 'putri', 'gilang', 'nadya', 'dewi'][Math.floor(Math.random() * 10)] + ['_77', '.id', '88', '.p', ''][Math.floor(Math.random() * 5)]);
document.querySelector<HTMLButtonElement>('[data-c=bangun]')!.onclick = () => comment('bangun');
$('like100').onclick = () => ev({ type: 'like', user: userRef(), count: 100 });
$('like10').onclick = () => ev({ type: 'like', user: userRef(), count: 10 });
$('follow').onclick = () => ev({ type: 'follow', user: userRef() });
$('share').onclick = () => ev({ type: 'share', user: userRef() });
$('join').onclick = () => ev({ type: 'join', user: userRef() });
$('send').onclick = () => { const i = $('chat') as HTMLInputElement; if (i.value.trim()) comment(i.value); i.value = ''; };
($('chat') as HTMLInputElement).onkeydown = (e) => { if (e.key === 'Enter') $('send').click(); };
$('paintBtn').onclick = () => comment('cat ' + ($('paint') as HTMLSelectElement).value);
$('visitBtn').onclick = () => comment('kunjungi ' + ($('visit') as HTMLInputElement).value);

const grid = $('gifts');
grid.appendChild(document.createElement('div'));
for (const th of THEMES) { const d = document.createElement('div'); d.className = 'muted'; d.textContent = THEME_LABEL[th]; grid.appendChild(d); }
for (const tier of [1, 2, 3, 4] as const) {
  const d = document.createElement('div');
  d.className = 'muted';
  d.textContent = `T${tier} · ${TIERS[tier].name}`;
  grid.appendChild(d);
  for (const th of THEMES) {
    const g = SIM_GIFTS.find((x) => x.tier === tier && x.theme === th)!;
    const b = document.createElement('button');
    b.textContent = `🎁 ${g.coins}🪙`;
    b.title = g.name;
    b.onclick = () => ev({ type: 'gift', user: userRef(), giftId: g.id, giftName: g.name, coins: g.coins, repeat: Number(($('repeat') as HTMLInputElement).value) || 1 });
    grid.appendChild(b);
  }
}

function renderCity() {
  if (!city) return;
  $('live').textContent = live ? '⏹ Akhiri LIVE' : '▶️ Mulai LIVE';
  $('live').className = live ? 'on' : '';
  const zones: Record<LotZone, number> = { rakyat: 0, cluster: 0, elite: 0 };
  for (const h of city.houses) zones[LOT_BY_ID.get(h.lotId)!.zone]++;
  const p = city.politics;
  const seat = (s: typeof p.mayor) => (s ? `@${s.user.name} (${s.coins}🪙)` : '—');
  const rows: [string, string][] = [
    ['LIVE', live ? '🔴 berjalan (timer rumah jalan)' : '⚪ tidak live (timer berhenti)'],
    ['Cutscene', cs ? `${cs.kind}${cs.houses[0] ? ' · @' + cs.houses[0].owner.name : ''}` : '—'],
    ['Antrian', `🏗 ${city.queue.buildTotal} · ❤️ ${city.queue.likeTotal} · menunggu kavling ${city.waiting}`],
    ['Rumah', (Object.keys(zones) as LotZone[]).map((z) => `${ZONE_LABEL[z]} ${zones[z]}`).join(' · ')],
    ['Wali Kota', seat(p.mayor)],
    ['Wakil', seat(p.vice)],
    ['DPRD', seat(p.dprd)],
    ['Gotong royong', city.goal ? `${city.goal.icon} ${city.goal.name} ${city.goal.cur}/${city.goal.max}` : 'selesai semua'],
    ['Fasilitas jadi', city.built.join(', ') || '—'],
    ['NPC bernama', String(city.npcs.length)],
  ];
  $('city').innerHTML = rows.map(([k, v]) => `<b>${k}</b><span>${v.replace(/</g, '&lt;')}</span>`).join('');
}

/* ---------- TikTok LIVE ---------- */
const TT_LABEL: Record<TikTokStatus['state'], [string, string]> = {
  off: ['mati', ''],
  connecting: ['menyambungkan…', 'wait'],
  live: ['🔴 tersambung', 'live'],
  reconnecting: ['menyambung ulang…', 'wait'],
  offline: ['menunggu host live', 'wait'],
  error: ['error', 'err'],
};
const ttInput = $('ttUser') as HTMLInputElement;
ttInput.value = localStorage.getItem('ttUser') ?? '';
$('ttConnect').onclick = () => {
  const u = ttInput.value.trim();
  if (!u) return ttInput.focus();
  localStorage.setItem('ttUser', u);
  send({ t: 'tiktok', username: u });
};
ttInput.onkeydown = (e) => { if (e.key === 'Enter') $('ttConnect').click(); };
$('ttStop').onclick = () => send({ t: 'tiktok', username: null });
let catN = -1;
function renderTikTok(st: TikTokStatus) {
  const [label, cls] = TT_LABEL[st.state];
  $('ttState').textContent = label + (st.username ? ` · @${st.username}` : '');
  $('ttState').className = 'pill ' + cls;
  if (st.detail || st.state !== 'off') $('ttDetail').textContent = st.detail ?? (st.roomId ? `room ${st.roomId}` : '');
  const c = st.counts;
  $('ttCounts').textContent = st.state === 'off' && !c.chat && !c.gift ? '' : `💬 ${c.chat} · 🎁 ${c.gift} · ❤️ ${c.like} · ⭐ ${c.follow} · 🚚 ${c.share} · 👋 ${c.member}`;
  if (st.catalog.length !== catN) {
    catN = st.catalog.length;
    $('ttCatN').textContent = String(catN);
    $('ttCatList').innerHTML = st.catalog
      .map((g) => `<span>${g.name.replace(/</g, '&lt;')} <span class="muted">#${g.id}</span></span><span>${g.coins}🪙</span><span>T${g.tier} ${g.theme ? THEME_LABEL[g.theme] : ''}</span>`)
      .join('');
  }
}
