# Pixel City

Game kota pixel isometrik untuk TikTok LIVE. Penonton membangun rumah lewat komentar dan menaikkannya lewat gift. Kursi Wali Kota diperebutkan lewat total gift. Desain lengkapnya ada di [docs/GDD.md](docs/GDD.md).

Status: **M1 (inti simulasi + simulator), M2 (renderer isometrik), dan M3 (koneksi TikTok LIVE)** sudah jalan.

## Menjalankan

```bash
npm install
npm run dev
```

- Renderer (untuk TikTok LIVE Studio / OBS, 1080×1920): http://localhost:4321
  - `?safe`: menampilkan area yang tertutup UI TikTok
  - `?jam=20`: memaksa jam game (misalnya untuk melihat malam)
- Simulator (event palsu): http://localhost:4321/sim
- Galeri desain rumah × warna `cat`: http://localhost:4321/gallery (`?tema=joglo` untuk T1–T4 satu tema)

Di simulator: klik **Mulai LIVE** (timer rumah hanya berjalan saat live), lalu kirim event sendiri, atau nyalakan **Bot penonton**.

### Menyambung ke TikTok LIVE

Di simulator, isi **@username host** di panel 📡 TikTok LIVE, lalu klik **Sambungkan**. Bisa juga lewat environment variable:

```bash
TIKTOK_USERNAME=namahost npm run dev
```

- Hanya membaca event live publik lewat `tiktok-live-connector` (tidak resmi). Tidak butuh login: **jangan pernah memasukkan password atau cookie TikTok**.
- Kalau host belum live, adapter menunggu dan mengecek tiap 30 detik. Begitu tersambung, sesi LIVE dimulai otomatis.
- Opsional: `EULER_API_KEY=...` untuk batas sign server yang lebih longgar.
- Gift yang terlihat terekam di `data/gift-catalog.json`. Pemetaan gift → tier + tema bisa ditimpa di `config/gifts.json`.

### Test

```bash
npm test
```

```bash
npm run typecheck
```

## Struktur

| Folder | Isi |
|---|---|
| `src/shared/` | Konfigurasi (tier, durasi, angka tuning), peta kota, protokol pesan, katalog gift placeholder |
| `src/server/game.ts` | Rules engine + sutradara kamera (antrian, prioritas, cutscene) |
| `src/server/index.ts` | HTTP + WebSocket, bot penonton, proxy foto profil |
| `src/server/tiktok/` | Adapter TikTok LIVE: normalisasi event, streak gift, batch like, katalog gift, reconnect |
| `config/gifts.json` | Override pemetaan gift TikTok → tier + tema |
| `src/client/renderer/` | Renderer isometrik Canvas 2D: rumah, dekorasi, karakter, efek, cutscene, HUD |
| `src/client/sim/` | Halaman simulator |
| `test/` | Unit test rules engine, director, dan adapter TikTok |
| `mockups/` | Mockup awal (perbandingan gaya, cutscene) |

Semua angka yang bisa di-tuning ada di `src/shared/config.ts`.
