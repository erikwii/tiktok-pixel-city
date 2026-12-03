import { connect } from '../net';
import { SIM_GIFTS } from '../../shared/gifts';
import { PAINTS, THEMES, THEME_LABEL, TIERS, ZONE_LABEL, type LotZone } from '../../shared/config';
import { LOT_BY_ID } from '../../shared/map';
import type { CityView, Cutscene, LiveEvent, SeatView, TikTokStatus } from '../../shared/protocol';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
let city: CityView | null = null;
let cs: Cutscene | null = null;
let live = false;
let botOn = false;
const recent: string[] = [];

function setPill(el: HTMLElement, cls: string, text: string) {
  el.className = `pill ${cls}${el.classList.contains('hint') ? ' hint' : ''}`;
  el.lastElementChild!.textContent = text;
}

const send = connect('sim', (m) => {
  if (m.t === 'state') { city = m.city; live = m.city.live; renderCity(); }
  else if (m.t === 'cutscene') { cs = m.cs; renderCity(); }
  else if (m.t === 'log') log(m.line);
  else if (m.t === 'tiktok') renderTikTok(m.status);
}, (ok) => setPill($('status'), ok ? 'ok' : 'err', ok ? 'Server terhubung' : 'Server terputus'));

/* ---------- log ---------- */
function log(line: string) {
  const el = $('log');
  const d = document.createElement('div');
  const t = document.createElement('time');
  t.textContent = new Date().toLocaleTimeString('id', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const s = document.createElement('span');
  s.textContent = line;
  d.append(t, s);
  el.prepend(d);
  while (el.childElementCount > 300) el.lastElementChild!.remove();
}
$('clearLog').onclick = () => ($('log').innerHTML = '');

/* ---------- viewer ---------- */
const userInput = $('user') as HTMLInputElement;
const userRef = (name = userInput.value.trim().replace(/^@/, '') || 'warga') => ({ id: 'u:' + name.toLowerCase(), name });
function ev(e: LiveEvent) {
  send({ t: 'event', ev: e });
  const n = e.user.name;
  if (!e.user.id.startsWith('m') && !recent.includes(n)) { recent.unshift(n); recent.length = Math.min(recent.length, 8); }
  renderUsers();
}
function renderUsers() {
  const box = $('users');
  box.innerHTML = '';
  const cur = userInput.value.trim().replace(/^@/, '');
  for (const n of recent) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = '@' + n;
    b.setAttribute('aria-current', String(n === cur));
    b.onclick = () => { userInput.value = n; renderUsers(); };
    box.appendChild(b);
  }
}
userInput.oninput = renderUsers;
const comment = (text: string) => ev({ type: 'comment', user: userRef(), text });

$('rnd').onclick = () => {
  userInput.value = ['sari', 'budi', 'rina', 'fajar', 'yoga', 'intan', 'putri', 'gilang', 'nadya', 'dewi'][Math.floor(Math.random() * 10)] + ['_77', '.id', '88', '.p', ''][Math.floor(Math.random() * 5)];
  renderUsers();
};
document.querySelector<HTMLButtonElement>('[data-c=bangun]')!.onclick = () => comment('bangun');
$('like100').onclick = () => ev({ type: 'like', user: userRef(), count: 100 });
$('like10').onclick = () => ev({ type: 'like', user: userRef(), count: 10 });
$('follow').onclick = () => ev({ type: 'follow', user: userRef() });
$('share').onclick = () => ev({ type: 'share', user: userRef() });
$('join').onclick = () => ev({ type: 'join', user: userRef() });
const chat = $('chat') as HTMLInputElement;
$('send').onclick = () => { if (chat.value.trim()) comment(chat.value); chat.value = ''; chat.focus(); };
chat.onkeydown = (e) => { if (e.key === 'Enter') $('send').click(); };
const visit = $('visit') as HTMLInputElement;
$('visitBtn').onclick = () => { const t = visit.value.trim().replace(/^@/, ''); if (t) comment('kunjungi @' + t); };
visit.onkeydown = (e) => { if (e.key === 'Enter') $('visitBtn').click(); };

for (const [name, hex] of Object.entries(PAINTS)) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'swatch';
  b.style.background = hex;
  b.title = `cat ${name}`;
  b.setAttribute('aria-label', `Cat rumah warna ${name}`);
  b.onclick = () => comment('cat ' + name);
  $('swatches').appendChild(b);
}

/* ---------- session & load ---------- */
$('live').onclick = () => send({ t: 'live', on: !live });
$('skip').onclick = () => send({ t: 'skip' });
$('reset').onclick = () => { if (confirm('Reset seluruh kota? Semua rumah dan progres hilang.')) send({ t: 'reset' }); };
const sendBot = () => {
  const rate = Number(($('rate') as HTMLInputElement).value);
  $('rateV').textContent = String(rate);
  $('bot').setAttribute('aria-pressed', String(botOn));
  send({ t: 'bot', on: botOn, rate });
};
$('bot').onclick = () => { botOn = !botOn; sendBot(); };
$('rate').oninput = sendBot;
const mass = (n: number) => { for (let i = 0; i < n; i++) ev({ type: 'comment', user: { id: 'm' + Date.now() + i, name: 'warga' + Math.floor(Math.random() * 9000 + 1000) }, text: 'bangun' }); };
$('mass10').onclick = () => mass(10);
$('mass40').onclick = () => mass(40);

/* ---------- gifts ---------- */
const rep = $('repeat') as HTMLInputElement;
const setRep = (v: number) => (rep.value = String(Math.max(1, Math.min(99, v || 1))));
$('repMinus').onclick = () => setRep(Number(rep.value) - 1);
$('repPlus').onclick = () => setRep(Number(rep.value) + 1);
rep.onchange = () => setRep(Number(rep.value));
{
  const t = $('gifts');
  t.innerHTML = `<thead><tr><td></td>${THEMES.map((th) => `<th scope="col">${THEME_LABEL[th]}</th>`).join('')}</tr></thead>`;
  const body = document.createElement('tbody');
  for (const tier of [1, 2, 3, 4] as const) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<th scope="row">T${tier} · ${TIERS[tier].name}<small>${ZONE_LABEL[TIERS[tier].zone]}</small></th>`;
    for (const th of THEMES) {
      const g = SIM_GIFTS.find((x) => x.tier === tier && x.theme === th)!;
      const td = document.createElement('td');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn sm';
      b.innerHTML = `<span class="num">${g.coins}</span> koin`;
      b.setAttribute('aria-label', `Kirim ${g.name}, ${g.coins} koin`);
      b.onclick = () => ev({ type: 'gift', user: userRef(), giftId: g.id, giftName: g.name, coins: g.coins, repeat: Number(rep.value) || 1 });
      td.appendChild(b);
      tr.appendChild(td);
    }
    body.appendChild(tr);
  }
  t.appendChild(body);
}

/* ---------- city status ---------- */
const CS_LABEL: Record<Cutscene['kind'], string> = {
  build: 'Pembangunan', montage: 'Montase pembangunan', upgrade: 'Naik tier', renov: 'Renovasi', like: 'Sorotan 100 like',
  random: 'Sorotan acak', inaug: 'Pelantikan', share: 'Warga baru (share)', paint: 'Cat rumah', visit: 'Kunjungan', open: 'Peresmian', idle: 'Menunggu warga',
};
const seat = (s: SeatView | null, min: number) =>
  s ? `<span class="seat">@${esc(s.user.name)} <em class="num">${s.coins} koin</em></span>` : `<span class="empty">Kosong · min <span class="num">${min}</span> koin</span>`;

function renderCity() {
  if (!city) return;
  const btn = $('live');
  btn.className = `btn sm hint ${live ? 'live-on' : 'primary'}`;
  btn.style.color = live ? '#fff' : 'var(--on-accent)';
  btn.innerHTML = `<svg class="i"><use href="#i-${live ? 'stop' : 'play'}"/></svg>${live ? 'Akhiri LIVE' : 'Mulai LIVE'}`;
  setPill($('liveState'), live ? 'live' : '', live ? 'LIVE · timer jalan' : 'Tidak live');

  const zones: Record<LotZone, number> = { rakyat: 0, cluster: 0, elite: 0 };
  for (const h of city.houses) zones[LOT_BY_ID.get(h.lotId)!.zone]++;
  const p = city.politics, g = city.goal;
  const now = cs && cs.houses[0] ? ` · @${esc(cs.houses[0].owner.name)}` : '';
  $('city').innerHTML = `
    <div class="stats">
      <div class="stat"><b>${zones.rakyat}</b><span>Rakyat</span></div>
      <div class="stat"><b>${zones.cluster}</b><span>Cluster</span></div>
      <div class="stat"><b>${zones.elite}</b><span>Elite</span></div>
    </div>
    <dl class="kv" style="margin-top:14px">
      <dt>Tayang</dt><dd>${cs ? CS_LABEL[cs.kind] + now : '<span class="empty">–</span>'}</dd>
      <dt>Antrian</dt><dd>Bangun <span class="num">${city.queue.buildTotal}</span> · Sorotan <span class="num">${city.queue.likeTotal}</span>${city.waiting ? ` · Tunggu kavling <span class="num">${city.waiting}</span>` : ''}</dd>
      <dt>Wali Kota</dt><dd>${seat(p.mayor, 100)}</dd>
      <dt>Wakil</dt><dd>${seat(p.vice, 50)}</dd>
      <dt>DPRD</dt><dd>${seat(p.dprd, 20)}</dd>
      <dt>Gotong royong</dt><dd>${g ? `${esc(g.name)} <span class="num">${g.cur}/${g.max}</span><div class="bar"><i style="width:${Math.min(100, (g.cur / g.max) * 100)}%"></i></div>` : 'Semua fasilitas selesai'}</dd>
      <dt>Fasilitas</dt><dd>${city.built.length ? city.built.map(esc).join(', ') : '<span class="empty">Belum ada</span>'}</dd>
      <dt>Penonton jalan</dt><dd class="num">${city.npcs.length}</dd>
    </dl>`;
}

/* ---------- TikTok LIVE ---------- */
const TT: Record<TikTokStatus['state'], [string, string]> = {
  off: ['', 'Belum tersambung'],
  connecting: ['wait', 'Menyambungkan…'],
  live: ['ok', 'Tersambung'],
  reconnecting: ['wait', 'Menyambung ulang…'],
  offline: ['wait', 'Menunggu host live'],
  error: ['err', 'Gagal'],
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
  const [cls, label] = TT[st.state];
  setPill($('ttState'), cls, label + (st.username && st.state !== 'off' ? ` · @${st.username}` : ''));
  if (st.state !== 'off') $('ttDetail').textContent = st.detail ?? (st.roomId ? `Room ${st.roomId}` : '');
  for (const b of $('ttCounts').querySelectorAll<HTMLElement>('b[data-k]')) b.textContent = String(st.counts[b.dataset.k as keyof TikTokStatus['counts']] ?? 0);
  if (st.catalog.length !== catN) {
    catN = st.catalog.length;
    $('ttCatN').textContent = String(catN);
    if (catN)
      $('ttCatList').innerHTML = st.catalog
        .map((g) => `<tr><td>${g.image ? `<img src="${esc(g.image)}" alt="">` : ''}${esc(g.name)} <span class="muted">#${esc(g.id)}</span></td><td class="num">${g.coins}</td><td>T${g.tier} · ${g.theme ? THEME_LABEL[g.theme] : '–'}</td></tr>`)
        .join('');
  }
}
renderUsers();
