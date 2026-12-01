# Pixel City

Game kota pixel isometrik untuk TikTok LIVE. Penonton membangun rumah lewat komentar dan menaikkannya lewat gift. Kursi Wali Kota diperebutkan lewat total gift. Desain lengkapnya ada di [docs/GDD.md](docs/GDD.md).

Status: **M1 (inti simulasi + simulator) dan M2 (renderer isometrik)** sudah jalan. Koneksi ke TikTok sungguhan baru dikerjakan di M3.

## Menjalankan

```bash
npm install
npm run dev
```

- Renderer (untuk TikTok LIVE Studio / OBS, 1080×1920): http://localhost:4321
  - `?safe`: menampilkan area yang tertutup UI TikTok
  - `?jam=20`: memaksa jam game (misalnya untuk melihat malam)
- Simulator (event palsu): http://localhost:4321/sim

Di simulator: klik **Mulai LIVE** (timer rumah hanya berjalan saat live), lalu kirim event sendiri, atau nyalakan **Bot penonton**.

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
| `src/server/index.ts` | HTTP + WebSocket, bot penonton |
| `src/client/renderer/` | Renderer isometrik Canvas 2D: rumah, dekorasi, karakter, efek, cutscene, HUD |
| `src/client/sim/` | Halaman simulator |
| `test/` | Unit test rules engine & director |
| `mockups/` | Mockup awal (perbandingan gaya, cutscene) |

Semua angka yang bisa di-tuning ada di `src/shared/config.ts`.
