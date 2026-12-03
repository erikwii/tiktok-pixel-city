# Pixel City: Game Design Document (draft v0.5)

Game kota pixel **isometrik** yang dimainkan penonton TikTok LIVE. Penonton membangun rumah lewat komentar, menaikkan rumahnya lewat gift, dan berebut jabatan Wali Kota. Kamera terus berkeliling kota menyorot rumah penonton.

> Angka (koin, durasi, ambang) di dokumen ini masih **placeholder**. Semua dibuat bisa diatur di file konfigurasi supaya bisa di-tuning setelah beberapa kali live.

**Keputusan yang sudah diambil:** gaya **isometrik** (final) · setiap jenis gift = tier + tema · 1 hari game = 20 menit · Wali Kota direset setiap sesi · kamera zoom-in saat menyorot.

Mockup acuan: [`mockups/iso-city.html`](../mockups/iso-city.html) (kota + 8 cutscene).

---

## 1. Peta event TikTok → aksi game

| Event TikTok | Aksi di game |
|---|---|
| Komentar `bangun` | Rumah Rakyat dibangun untuk akun itu (masuk antrian pembangunan). Satu akun = satu rumah. |
| Komentar lain | Disimpan sebagai "komentar terakhir" (berlaku 60 detik), muncul di atas karakter saat rumahnya disorot. |
| Komentar `cat <warna>` | Mengganti warna aksen rumah sendiri (kalau desainnya bisa diwarnai). |
| Komentar `kunjungi @user` | Karakter kamu "bertamu" ke rumah teman. |
| 100 like (kumulatif per akun) | Rumahnya masuk antrian sorotan 10 detik. |
| Gift | Menaikkan tier rumah, menambah skor politik, dan mengisi target gotong royong (lihat §2.2). |
| Follow | Papan nama rumahnya naik kelas jadi papan emas (§6.1). |
| Share | Warga baru (NPC bernama akun itu) pindah ke kota (lihat §6.2). |
| Penonton masuk live | NPC kecil dengan nama penonton berjalan-jalan sebentar. |

---

## 2. Sistem rumah

### 2.1 Tier & kawasan

| Tier | Nama | Kawasan | Isi per kavling | Durasi |
|---|---|---|---|---|
| T0 | Rumah Rakyat | **Perumahan Rakyat** (BTN, seragam) | 6 rumah | 5 menit |
| T1 | Rumah Cluster | **Perumahan Cluster** | 4 rumah | 15 menit |
| T2 | Rumah Elite Bertingkat | **Kawasan Elite** | 1 rumah | 30 menit |
| T3 | Villa (tambah kolam/taman) | Kawasan Elite | 1 rumah | 60 menit |
| T4 | Mansion | Kawasan Elite (kavling premium, lebih luas) | 1 rumah | 120 menit |

- **Kavling tidak boleh dempet.** Setiap rumah punya jarak dan halaman, supaya fasad depan (sisi kiri-bawah dan kanan-bawah dalam tampilan isometrik) tetap terlihat. Blok standar 5×5 petak:
  - Perumahan Rakyat: 2 baris × 3 rumah, dengan jalan setapak/taman kecil di tengah.
  - Perumahan Cluster: blok **lebih lebar (10×5 petak)**, berisi 4 rumah berjajar menghadap jalan. Setiap kavling 2,5×5 petak: rumah di belakang, lalu **halaman depan yang dalam** (rumput, carport, jalan setapak, bunga, pohon kecil) dan pagar tanaman antar kavling. Jadi proses bangun/naik tier terlihat jelas tanpa tertutup rumah tetangga.
  - Kawasan Elite: 1 rumah per blok, plus taman, kolam (T3+), dan pagar + gerbang (T4).
- Mulai T1, rumah punya **tema** (§2.4). T1 adalah versi kecil 1 lantai dari tema itu; T2–T4 versi yang makin besar dan mewah. Tema **tetap sama** saat naik tier, hanya ukurannya yang bertambah.
- Saat naik ke kawasan yang berbeda, rumah **pindah** ke kavling kosong terdekat di kawasan baru, lalu kavling lamanya kosong lagi.
- Kalau seseorang langsung gift tanpa pernah komen `bangun`, rumahnya otomatis dibuat di tier gift tersebut.

### 2.2 Pemetaan gift → tier + tema (per jenis gift)

Setiap jenis gift punya **tier tetap dan tema tetap** di file konfigurasi. Jadi gift-gift dengan nilai koin yang mirip (satu tier) dibagi ke 5 tema:

| | Modern | Joglo | Tropis | Jepang | Kolonial |
|---|---|---|---|---|---|
| **T1** (1–9 koin) | gift A | gift B | gift C | gift D | gift E |
| **T2** (10–99 koin) | gift F | gift G | … | … | … |
| **T3** (100–499 koin) | … | … | … | … | … |
| **T4** (≥ 500 koin) | … | … | … | … | … |

(Nama gift diisi setelah katalog gift Indonesia tercatat. Rose = 1 koin bisa jadi salah satu gift T1.)

**Efek gift pada rumah** (semuanya pasti, tidak ada unsur acak):
- **Tier gift > tier rumah** → **naik tier** ke tier gift itu (pindah kawasan kalau perlu), memakai **tema gift itu**. Timer = `max(sisa waktu, durasi tier baru)`.
- **Tier gift ≤ tier rumah, tema berbeda** → **renovasi**: tema diganti ke tema gift itu, timer **di-reset penuh** ke durasi tier saat ini.
- **Tier gift ≤ tier rumah, tema sama** → tidak ada perubahan bentuk, waktu bertambah (+1 menit per 10 koin, maksimal 2× durasi tier).
- Gift combo/streak dihitung sekali saat streak selesai, dengan total koinnya.
- **Pemetaan otomatis** (sebelum host mengisi tabel): tier dari harga koin gift (1–9 = T1, 10–99 = T2, 100–499 = T3, 500+ = T4), tema tetap per jenis gift (diturunkan dari ID gift). Host bisa menimpa gift mana pun di `config/gifts.json`.

**Kenapa begini:** satu aksi (kirim gift) sudah cukup untuk memilih tema, jadi tidak perlu perintah `tema` atau gift "Renovasi" khusus. Setiap gift juga punya efek yang tetap dan bisa ditebak, sesuai aturan TikTok (§10).

**Hal yang perlu disiapkan:**
- **Papan info gift**: panel kecil yang bergiliran setiap ±20 detik, satu tier sekali tampil ("🎁 KIRIM → CLUSTER"). Isinya **ikon + nama gift** yang harus dikirim beserta temanya (bukan jumlah koin), karena penonton memilih gift dari ikonnya di panel gift TikTok. Penonton perlu tahu gift mana menghasilkan apa. Host juga bisa menyematkan komentar berisi daftarnya.
- **Katalog gift tidak selalu cukup**: kalau satu tier punya kurang dari 5 gift, beberapa tema boleh berbagi gift atau tidak tersedia di tier itu. Tema yang tidak tersedia tetap bisa didapat lewat renovasi dari tier yang lebih rendah. Server **mencatat otomatis** setiap gift yang masuk (ID, nama, nilai koin), lalu host memetakannya di panel admin.
- Gift yang belum dipetakan: berlaku sebagai gift tier sesuai nilai koinnya, tanpa mengubah tema (atau, untuk rumah baru, memakai tema berikutnya dalam urutan tetap).

**Efek gift di luar rumah:** nilai koinnya selalu masuk ke skor politik (§4) dan target gotong royong (§5).

### 2.3 Aturan durasi
- Timer **hanya berjalan saat live**. Saat live berakhir, sisa waktu setiap rumah disimpan, lalu lanjut di live berikutnya.
- Naik tier tidak pernah membuat waktu jadi lebih pendek.
- **Renovasi** (gift dengan tema berbeda, §2.2) me-reset timer ke durasi penuh tier saat ini.
- **Waktu habis**: rumah Cluster/Elite turun menjadi Rumah Rakyat dengan "masa tenggang" 5 menit, baru setelah itu hilang. Tema disimpan, jadi kalau dia gift lagi, rumahnya kembali dengan tema yang sama.
- Rumah Rakyat yang habis waktunya hilang, dan kavlingnya kosong lagi.
- Komen `bangun` lagi saat rumah masih ada: tidak membangun rumah kedua, tapi mengisi ulang waktu Rumah Rakyat ke 5 menit (cooldown 60 detik).

### 2.4 Tema (mulai T1)

| Tema | Bisa diwarnai (`cat`)? | Bagian yang diwarnai |
|---|---|---|
| 1. Modern Minimalis | Ya | Atap datar (dak) + panel fasad depan; T2+ dak lantai atas juga |
| 2. Joglo Jawa | Tidak | Kayu jati alami |
| 3. Tropis Bali | Tidak | Kayu & alang-alang alami |
| 4. Jepang | Tidak | Kayu gelap & genteng slate |
| 5. Kolonial Klasik | Ya | Atap + dinding pastel + daun jendela (shutter) |
| Rumah Rakyat (BTN) | Ya | Atap + kanopi + pintu + pagar |

**Cara tema dipilih**: tema ditentukan oleh **jenis gift** yang dikirim (§2.2), bukan diacak. Saat naik tier, tema tetap mengikuti gift yang membuatnya naik.

### 2.5 Warna (`cat <warna>`)
- Palet tetap: merah, biru, hijau, kuning, ungu, pink, tosca, hitam, putih.
- Warna harus **terlihat jelas dari kamera isometrik**, jadi yang dicat adalah bidang terbesar yang terlihat dari atas: **atap**. Bentuk dan material khas tema tetap sama (dinding BTN tetap putih, kolom Kolonial tetap putih), supaya rumah tetap dikenali temanya.
- Perbandingan semua desain × warna bisa dilihat di halaman `/gallery`.
- Warna baru **tidak langsung berubah di peta**, tapi diperlihatkan lewat sorotan singkat "Cat rumah" (§3.6, prioritas setara like), supaya penonton melihat perubahannya. Kalau pemilik ganti warna lagi sebelum sorotannya tampil, sorotannya memakai warna terakhir (tidak menumpuk). Kalau antrian kamera sedang padat (≥ 8 item) atau rumahnya belum muncul di peta, warna langsung dipasang tanpa sorotan.
- Cooldown 30 detik per akun. Kalau desainnya tidak bisa diwarnai, karakter menunjukkan reaksi "🤷" saat disorot berikutnya.

---

## 3. Sutradara kamera

### 3.1 Prioritas (tertinggi → terendah)
1. **Pelantikan Wali Kota baru**: cutscene sekitar 4 detik.
2. **Upgrade / Renovasi karena gift**: disorot setelah sorotan yang berjalan selesai (tidak memotong di tengah), dengan animasi renovasi/pindah kawasan.
3. **Antrian sorotan**: 100 like (10 detik per rumah), kunjungan, share, dan sorotan `cat`. Semuanya tampil di strip 🎥 pada HUD.
   - Timer rumah di kartu sorotan **menghitung mundur real time** selama cutscene (saat live).
4. **Antrian pembangunan**: 5 detik per rumah (1 dtk melambai → 3 dtk membangun → 1 dtk bersorak).
5. **Sorotan acak**: 10 detik, hanya kalau semua antrian kosong.

### 3.2 Aturan antrian
- Satu akun maksimal punya 1 entri di setiap antrian.
- Kalau antrian pembangunan > 6, kamera memakai **montase**: 3 rumah dibangun bersamaan dalam satu frame selama 5 detik. Rumahnya sendiri langsung muncul di peta.
- Kalau antrian like > 8, durasi sorotan otomatis dipendekkan jadi 6 detik.
- **Keadilan antrian**: kalau ada pembangunan yang sudah menunggu ≥ 30 detik, setelah 2 cutscene berprioritas lebih tinggi, pembangunan itu diberi giliran. Tanpa aturan ini, gift yang terus masuk bisa membuat penonton "bangun" tidak pernah disorot.
- Rumah yang belum disorot (masih di antrian pembangunan) **belum menjalankan timer**, kecuali rumah yang sudah muncul karena antrian meluap.
- Sorotan acak mengutamakan rumah yang **lama tidak disorot** dan pemiliknya **sedang menonton**.

### 3.3 Zoom kamera
Kamera bergerak dengan **tarik-mundur lalu dorong-masuk**: saat pindah jauh, zoom sedikit keluar di tengah perjalanan (±1,2 detik), lalu zoom-in ke target.

| Situasi | Zoom (relatif) |
|---|---|
| Pembangunan Rumah Rakyat | paling dekat (≈ 1,9×) |
| Renovasi / naik tier | dekat (≈ 1,8×) |
| Sorotan like / acak | sedang (≈ 1,7×), menyesuaikan ukuran rumah |
| Pelantikan (panggung alun-alun) | dekat (≈ 1,9×) |
| Peresmian fasilitas | lebih jauh (≈ 1,35×), bangunan besar |

Rumah yang disorot berada di sekitar 60% tinggi layar, di atas kolom komentar TikTok dan di bawah panel HUD.

### 3.4 Yang selalu ada di layar
- Wali Kota (§3.5), kartu sorotan (jenis sorotan, @username, tier/tema, sisa waktu), dan gelembung komentar terakhir pemilik.

### 3.5 Cara Wali Kota "pindah" mengikuti kamera
Wali Kota **tidak berjalan menyusuri kota**, karena itu terlalu lama. Perpindahannya disembunyikan di transisi kamera:

1. Saat kamera mulai pindah ke rumah berikutnya (geser ±0,8 detik), Wali Kota menghilang dari rumah lama dengan efek kecil (melambai lalu keluar frame).
2. Begitu kamera tiba, **mobil dinas** Wali Kota masuk dari tepi layar lewat jalan terdekat, berhenti di depan rumah, lalu Wali Kota turun dan berdiri di samping pemilik rumah. Durasinya sekitar 1 detik dan memakan jatah waktu sorotan.
3. Pada sorotan pembangunan (5 detik), Wali Kota langsung muncul di samping pemilik tanpa mobil, karena waktunya terlalu pendek.
4. Kalau yang disorot **rumah Wali Kota sendiri**, dia berdiri di depan pintu sebagai tuan rumah, dan rumahnya diberi bendera "Rumah Dinas".
5. Kalau Wali Kota berganti saat sorotan berlangsung, cutscene pelantikan (prioritas #1) mengambil alih di sorotan berikutnya.
6. Kalau **kursi Wali Kota kosong** (belum ada yang mencapai minimum, §4), yang mengikuti kamera adalah **Pj. Wali Kota**: NPC tanpa foto dengan papan "Kursi Wali Kota kosong".

Wakil Wali Kota dan Ketua DPRD **tidak** mengikuti kamera. Mereka hanya muncul di panel atas, di cutscene pelantikan, di peresmian gotong royong, dan saat rumah mereka sendiri disorot.

### 3.6 Daftar cutscene (storyboard)

Semua cutscene bisa diputar di `mockups/iso-city.html`. Setiap cutscene diawali ±1,2 detik perjalanan kamera.

| # | Cutscene | Pemicu | Urutan adegan | Durasi isi |
|---|---|---|---|---|
| 1 | **Pembangunan rumah** | komen `bangun` | Kavling kosong dengan papan nama → pemilik melambai (1 dtk) → fondasi, dinding naik, rangka atap, genteng jatuh (3 dtk) → bersorak + konfeti + banner "RUMAH JADI!" (1 dtk) | 5 dtk |
| 2 | **Sorotan + mobil dinas** | 100 like / acak | Mobil dinas masuk & berhenti → Wali Kota turun, berjalan ke samping pemilik → gelembung komentar terakhir | 6–10 dtk |
| 3 | **Pelantikan Wali Kota** | skor #1 tembus minimum / salip | Warga berkumpul di alun-alun → banner "PELANTIKAN" → pejabat lama turun panggung → yang baru naik → selempang + mahkota + bingkai emas → kembang api, panel politik diperbarui | ±7,5 dtk |
| 4 | **Naik tier / pindah kawasan** | gift tier lebih tinggi | Chip gift ("Gift T1 · tema Tropis") → rumah lama dikemas (mengecil + debu) → kamera terbang ke kavling baru → rumah baru tumbuh (bounce + kilau) → bersorak, timer baru | ±7 dtk |
| 5 | **Renovasi** | gift tier sama/lebih rendah, tema beda | Chip gift → awan debu menutupi rumah → tema berganti di balik awan → awan hilang + kilau → bersorak, "timer di-reset" | ±5 dtk |
| 6 | **Warga baru** | share | Truk pindahan masuk & berhenti → warga baru (foto penge-share) melompat turun, kardus diturunkan → Wali Kota menyambut, banner "WARGA BARU!" | ±5 dtk |
| 6b | **Cat rumah** | komen `cat <warna>` | Pemilik keluar membawa ember cat warna itu → warna baru menyapu rumah dari kiri ke kanan (atap & bidang besar), kilau di garis sapuan → bersorak + konfeti, banner "CAT BARU: MERAH!" | 5 dtk |
| 7 | **Peresmian fasilitas** | target gotong royong penuh | Bar terisi penuh → awan debu, perancah & crane hilang, bangunan jadi → Wali Kota, Wakil, DPRD berjalan ke pita → pita digunting, kembang api → prasasti 3 kontributor terbesar, target berikutnya muncul | ±8 dtk |

Aturan umum: cutscene tidak memotong cutscene lain yang sedang berjalan, kecuali pelantikan, yang menunggu sampai cutscene saat ini selesai lalu langsung jalan (prioritas #1).

---

## 4. Sistem politik

- Skor politik = total nilai koin gift **di sesi live ini**. Direset setiap live baru.
- **Minimum untuk masuk politik** (placeholder):

| Jabatan | Syarat | Minimum skor sesi |
|---|---|---|
| Wali Kota | Peringkat #1 | ≥ 100 koin |
| Wakil Wali Kota | Peringkat #2 | ≥ 50 koin |
| Ketua DPRD | Peringkat #3 | ≥ 20 koin |

  **Cara kursi diisi**: berurutan dari peringkat teratas, setiap orang mendapat jabatan tertinggi yang syaratnya ia penuhi dan masih kosong. Contoh: skor 86 / 64 / 25 → Wali Kota kosong, Wakil = 86, DPRD = 64. Begitu yang teratas tembus 120 → Wali Kota = 120, Wakil = 64, DPRD = 25.

  Kalau belum ada yang mencapai 100 koin, kursi Wali Kota **kosong** (Pj. Wali Kota, §3.5). Panel atas menampilkan "Kursi kosong · minimum 100 koin", dengan progres peringkat #1 saat ini. Begitu ada yang lewat minimum, langsung **pelantikan pertama**. Aturan yang sama berlaku untuk Wakil dan DPRD.
- Seri: yang lebih dulu mencapai angka itu yang menang.
- Untuk merebut kursi dari pemegang jabatan, skornya harus **lebih tinggi**, tidak cukup sama.
- **Pelantikan**: Wali Kota lama "lengser", yang baru naik panggung. Cooldown cutscene 60 detik. Kalau posisi berganti berkali-kali dalam cooldown, panel tetap ikut berubah, tapi cutscene hanya untuk pemenang terakhir.
- **Pidato Wali Kota**: komentar terakhir Wali Kota (setelah moderasi) tampil di panel atas.

---

## 5. Gotong royong (pembangunan fasilitas kota)

- Setiap koin gift ikut mengisi progres fasilitas kota yang sedang dibangun.
- Urutan fasilitas (placeholder): Taman Kota (500) → Sekolah (1.000) → Balai Kota (2.000) → Pasar (3.000) → Stadion (5.000) → Bandara (10.000).
- Progres **disimpan antar live**. Fasilitas yang sedang dikerjakan terlihat setengah jadi di peta (perancah, crane), sesuai persentasenya.
- Kalau penuh: upacara peresmian (Wali Kota memotong pita), lalu prasasti dengan **3 kontributor terbesar** dipasang permanen.
- ⚠️ **Penamaan**: hindari kata "donasi", "sumbangan", atau "amal" di layar, dan hindari tempat ibadah sebagai target. Lihat §10, poin 4. Masjid tetap boleh ada di kota sebagai bangunan dekorasi, asal tidak dibangun lewat gift.

---

## 6. Interaksi tambahan

| Perintah / event | Detail | Batasan |
|---|---|---|
| `cat <warna>` | Lihat §2.5. | Cooldown 30 dtk |
| `kunjungi @user` | Masuk **antrian sorotan** (setara 100 like). Saat gilirannya, kamera ke rumah @user, tamu berjalan dari jalan ke depan rumah, pemilik melambai, banner "ADA TAMU!" (+ komentar terakhir tamu). Setelah itu tamu tetap berdiri di depan rumah selama **1 menit** dengan hitung mundur `🏠 0:59` di atas kepalanya. | 1 kunjungan per akun (kunjungan baru menggantikan yang lama); @user harus punya rumah |
| Follow | Papan nama emas (§6.1). | Sekali per akun |
| Share | Lihat §6.2. | |
| Masuk live | NPC bernama berjalan-jalan 60 detik. | Maksimal 15 NPC bernama di layar |

Perintah dicocokkan dengan longgar: `Bangun!!`, `bangun 🏠`, dan `bngun` tetap diterima.

### 6.1 Papan nama & follow
- **Semua rumah** punya papan nama sederhana: papan putih kecil di halaman depan, dan tag `@nama` yang muncul di atas atap saat kamera dekat.
- Penonton yang **follow** mendapat papan yang lebih bagus: papan **emas** dengan bintang dan lampu kecil (menyala di malam hari), plus tag `⭐ @nama` berwarna emas yang tetap terlihat dari jarak lebih jauh.
- Saat follow, muncul notifikasi "⭐ @nama follow! Papan namanya jadi emas". Kalau dia belum punya rumah, status follow disimpan dan papan emasnya langsung dipakai begitu rumahnya dibangun.

### 6.2 Share itu apa?
Di TikTok LIVE, penonton bisa menekan tombol **Bagikan** untuk mengirim link live kamu ke teman (WhatsApp, DM, salin link, dan sebagainya). TikTok lalu mengirim event "share" yang berisi **siapa** yang membagikan. Dari event ini kita tidak tahu apakah ada yang benar-benar membuka link-nya.

Reaksi di game:
- Sebuah **truk pindahan** masuk kota, lalu NPC "warga baru" bernama akun itu turun dan berjalan-jalan selama 2 menit ("@andi.p mengajak warga baru!").
- Kalau dia punya rumah: bonus +1 menit, maksimal 3× per sesi.

Tujuannya mendorong penonton menyebarkan live (penonton baru = calon pembangun rumah), dengan imbalan kecil yang tidak bisa di-spam.

---

## 7. Siklus siang & malam
- 1 hari game = **20 menit** nyata.
- Siang: terang. Senja: oranye. Malam: tint biru gelap, lampu jendela dan lampu jalan menyala.
- Rumah bertier tinggi punya lampu taman/kolam di malam hari, jadi rumah mewah lebih mencolok.

---

## 8. Moderasi

> Kebijakan TikTok menyebut kreator **bertanggung jawab** atas apa pun yang tampil lewat tool pihak ketiga, termasuk tampilan komentar di layar. Jadi moderasi ini **wajib**, bukan pelengkap.

### 8.1 Alur komentar
```
komentar masuk
  → normalisasi: huruf kecil, buang huruf berulang ("anjiiing" → "anjing"),
                 leetspeak (4→a, 1→i, 3→e, 0→o, @→a), hapus spasi/titik di tengah kata
  → cek perintah (bangun / cat / kunjungi)  ← perintah tetap diproses walaupun komentarnya tidak ditampilkan
  → filter tampilan:
       1. blocklist kata kasar / SARA / seksual (Bahasa Indonesia + daerah + Inggris)
       2. link, domain, nomor HP, ajakan "cek bio"/"dm aku", nama platform lain  → tidak ditampilkan
       3. panjang > 60 karakter                                                    → dipotong + "…"
       4. > 3 emoji berurutan / > 50% huruf kapital                                 → dirapikan
       5. komentar sama persis dari akun yang sama dalam 60 dtk                    → diabaikan
  → lolos → disimpan sebagai "komentar terakhir" (TTL 60 dtk)
  → gagal → tidak ditampilkan + strike
```

### 8.2 Strike
- 1 strike: komentar tidak ditampilkan (pengirim tidak diberi tahu).
- 3 strike dalam 10 menit: semua komentar akun itu disembunyikan selama 10 menit. Rumahnya tetap ada.
- Strike hilang sendiri setelah 30 menit.

### 8.3 Username & foto profil
- Username dicek dengan blocklist yang sama. Kalau kena, tampilkan sebagai `Warga #1234`.
- Foto profil dipixelasi (24×24) supaya menyatu dengan gaya visual. Host bisa mengganti foto akun tertentu ke avatar default lewat panel admin.

### 8.4 Panel admin (host / moderator)
Halaman web terpisah, tidak tampil di stream:
- Sembunyikan komentar yang sedang tampil (hotkey).
- Mute akun (sesi ini) / Ban (rumah dihapus, permanen).
- Ganti foto akun ke avatar default.
- Lewati sorotan.
- Edit blocklist dan pemetaan gift → tier tanpa restart.
- Log semua tindakan.

### 8.5 Opsional: moderasi AI
Untuk komentar yang lolos blocklist tapi mencurigakan, tambahkan pengecekan oleh model kecil (misalnya Claude Haiku) dengan batas waktu 1 detik. Kalau terlambat, komentar tidak ditampilkan. Fitur ini nanti saja.

---

## 9. Arsitektur teknis

```
TikTok LIVE ──► [Adapter TikTok]  (tiktok-live-connector, tidak resmi)
                     │ event dinormalisasi: comment / like / gift / follow / share / join
[Simulator] ─────────┤ (event palsu untuk development & uji beban)
                     ▼
              [Game Server]  Node.js + TypeScript
               ├─ Rules engine   (rumah, tier, durasi, politik, gotong royong)
               ├─ Moderasi
               ├─ Camera director (antrian & prioritas)
               └─ SQLite         (rumah, sisa durasi, tema, katalog gift, progres fasilitas, ban)
                     │ WebSocket (state + event sinematik)
          ┌──────────┴──────────┐
          ▼                     ▼
   [Renderer isometrik]     [Panel Admin]
   Browser (Canvas 2D)       Web, untuk host
   1080×1920 → TikTok LIVE Studio / OBS
```

- **Renderer**: Canvas 2D biasa (bukan PixiJS) supaya bisa langsung memakai kode gambar dari mockup tanpa dependensi. Kalau art final berupa sprite dan performanya kurang, renderer bisa dipindah ke PixiJS tanpa mengubah server.
- **Gift streak**: koin dihitung saat streak selesai (`repeatEnd`), supaya tidak terhitung dobel.
- **Like** datang berkelompok, jadi dijumlahkan per akun dan dikirim ke game sekali per detik.
- **Live otomatis**: saat tersambung ke room yang sedang live, sesi LIVE dimulai (timer jalan, politik direset). Saat host mengakhiri live, sesi berakhir dan adapter menunggu live berikutnya (cek tiap 30 detik). Kalau hanya koneksi yang putus, sesi tetap jalan dan adapter menyambung ulang (2, 5, 10, 20, 30, 60 detik), dan streak gift yang masih terbuka dihitung saat itu.
- **Riwayat chat tidak diputar ulang** saat (re)connect, dan pesan dengan ID yang sama dibuang, supaya gift tidak terhitung dobel.
- **Foto profil**: diunduh lewat server (proxy + cache), lalu dipixelasi.
- **Adapter bisa diganti**: kalau library tidak resmi rusak atau diblokir, adapter bisa diganti (misalnya ke TikFinity) tanpa menyentuh game.

---

## 10. Aturan TikTok yang relevan (dicek 1 Des 2026)

Sumber utama: Community Guidelines TikTok bagian *Accounts and Features* (versi 2025H2; versi 2026H2 sudah berlaku sejak 24 Sep 2026, jadi cek ulang). Poin lain berasal dari panduan pihak ketiga, dan itu ditandai.

1. **Umur**: harus 18+ untuk go LIVE dan untuk mengirim gift. *(resmi)*
2. **Kreator bertanggung jawab atas tool pihak ketiga**, termasuk "on-screen comment displays". Masalah berulang dari tool pihak ketiga bisa membuat fitur LIVE dibatasi. → Moderasi §8 wajib, dan panel admin harus selalu terbuka saat live. *(resmi)*
3. **Game/gameplay lewat LIVE Studio atau tool pihak ketiga diperbolehkan.** *(resmi)* Game interaktif yang dipicu gift juga umum dan disebut di bantuan LIVE Studio. *(pihak ketiga)*
4. **Gift tidak boleh dijanjikan imbalan di luar TikTok** (uang, barang, akses berbayar), dan **jangan dibingkai sebagai donasi/penggalangan dana**. *(pihak ketiga, mengutip Rewards Policy TikTok)* → Semua imbalan di game ini murni visual di dalam game: aman. Tapi gotong royong jangan memakai kata "donasi/sumbangan" dan jangan menjadikan tempat ibadah sebagai target (§5).
5. **Hindari efek gift yang bergantung pada keberuntungan (undian/gacha).** Setiap gift sebaiknya punya efek tetap yang jelas. *(pihak ketiga)* → Sudah ditangani: tema ditentukan jenis gift (§2.2). Sorotan acak aman karena tidak terkait gift.
6. **LIVE tanpa host / otomatis / berulang** berisiko tidak direkomendasikan di FYP atau kehilangan monetisasi. Banyak kreator game melaporkan peringatan "unoriginal content". *(pihak ketiga; TikTok sendiri menyebut konten "inauthentic/low quality" tidak layak monetisasi)* → **Host harus hadir**: facecam kecil di pojok dan/atau suara, ikut bereaksi pada pelantikan, renovasi, dan komentar. Jangan biarkan live jalan sendiri berjam-jam.
7. **Jangan tampilkan QR code atau ajakan ke platform lain** di layar. *(pihak ketiga)* → Juga dimasukkan ke filter komentar §8.1.
8. **Library koneksi tidak resmi** (tiktok-live-connector) tidak didukung TikTok dan bisa rusak kapan saja. Tool sejenis seperti TikFinity hanya memakai @username publik, bukan password. → Jangan pernah memasukkan password TikTok ke tool apa pun. Adapter dibuat bisa diganti (§9).

Kesimpulan: konsep Pixel City **aman secara umum** selama (a) moderasi berjalan, (b) host hadir, (c) efek gift deterministik, dan (d) tidak ada framing donasi atau tempat ibadah. Sebelum live rutin, baca LIVE Monetization Guidelines terbaru di *LIVE Safety Education Center* di aplikasi, karena isinya tidak tersedia publik di web.

---

## 11. Rencana development

| Fase | Isi | Selesai bila |
|---|---|---|
| **M1. Inti simulasi** ✅ | Server, model data rumah/tier/kawasan/durasi, pemetaan gift, event normalizer, **simulator + panel tombol**. | Bisa "main" penuh lewat tombol simulator, state terlihat di log/JSON. |
| **M2. Renderer isometrik dasar** ✅ | Peta 3 kawasan + kavling (6/4/1), art placeholder, kamera + director + antrian, kartu sorotan, karakter dengan foto profil, Wali Kota + mobil dinas. | Alur bangun → sorot → acak jalan mulus 30 menit tanpa error. |
| **M3. Koneksi TikTok** ✅ | Adapter TikTok, katalog gift otomatis, gift streak, like batch, reconnect otomatis. | Uji di live privat/kecil. |
| **M4. Tier, tema & renovasi** | 5 tema × T1–T4, pindah kawasan, Renovasi + reset timer, masa tenggang, `cat`. | Semua tema dan tier tampil, timer dan downgrade benar. |
| **M5. Politik** | Minimum per jabatan, Pj. Wali Kota, pelantikan, pidato. | Pergantian Wali Kota terasa dramatis dan tidak spam. |
| **M6. Moderasi & panel admin** | Pipeline §8, strike, mute/ban, hotkey, edit pemetaan gift. | Komentar uji berisi kata kasar/link tidak pernah tampil. |
| **M7. Interaksi & gotong royong** | Kunjungi, follow, share (truk pindahan), NPC penonton, fasilitas + peresmian + prasasti. | Semua event TikTok punya reaksi visual. |
| **M8. Persistensi & siang/malam** | Simpan/lanjutkan sisa durasi antar live, siklus 20 menit, lampu malam. | Restart server di tengah live tidak menghilangkan data. |
| **M9. Polish & uji beban** | Art final, SFX, uji simulator 500 event/menit selama 3 jam, setup LIVE Studio + facecam host. | Siap live publik. |

---

## 12. Keputusan yang masih terbuka
1. **Tabel gift → tier + tema**: diisi setelah katalog gift Indonesia tercatat dari beberapa live.
2. **Angka placeholder**: batas koin per tier gift, minimum politik, dan target fasilitas, di-tuning setelah beberapa live.
