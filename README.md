# DineFlow Resto — 3D Hero & Self-Order

[README](README.md) · [MIT License](LICENSE)

**React 19 · TypeScript · React Three Fiber 9 · Three.js · Drei · GSAP · Tailwind CSS v4 · Vite 8**

Antarmuka hero 3D interaktif dan halaman pesan mandiri (self-order) untuk **DineFlow Resto**, terhubung langsung ke backend [DineFlow POS](https://github.com/fadhilfaith48/dineflow-pos). Seluruh aset resto (24 GLB Draco, 28 tekstur PBR WebP, dan audio ambience MP3) dibuat **prosedural lewat skrip Node** — tanpa aset eksternal — lalu dirender dari satu file layout JSON 20 × 12 m.

## Latar Belakang

Proyek ini melengkapi ekosistem **DineFlow POS** (tugas PKL jurusan Rekayasa Perangkat Lunak) dengan pengalaman masuk ke ruangan restoran secara 3D sebelum pelanggan memesan dari meja:

- **Tahap 1 — Adegan 3D & aset prosedural.** Membangun interior resto 20 × 12 m (bar minuman, dapur terbuka, 10 meja, 42 kursi, lampu gantung, dan staf beranimasi), lengkap dengan tur scroll, mode jalan kaki (first-person), siang/malam, dan audio ambience.
- **Tahap 2 — Integrasi DineFlow POS.** Menghubungkan QR meja (`?token=...`), katalog menu & varian live, keranjang tersimpan, checkout QRIS Xendit, serta polling status pembayaran dan progres dapur per item.

Seluruh tata letak meja dikontrol lewat data (`scripts/generate-layout.mjs` → `cafe_hero.json`) sehingga mudah divalidasi otomatis dan disinkronkan dengan nomor meja DineFlow (`T1`–`T10`).

## Fitur

### Eksplorasi & Pengalaman 3D
- **Interior 20 × 12 m prosedural** — bar 3 m, dapur terbuka, 10 meja, 42 kursi high-back (di-*instance* dengan `InstancedMesh`), 5 lampu gantung, jendela, dan staf beranimasi (`Idle`).
- **Tur 4 area berbasis scroll** — panggung sticky `480svh` dengan transisi kamera GSAP antar area (`1`–`4`, kembali dengan `0`).
- **Mode jalan kaki (first-person)** — navigasi `WASD`/panah + `Shift` lari di desktop (`PointerLockControls`) serta joystick virtual + dukungan *gyroscope* di perangkat sentuh, dilengkapi *collision* AABB.
- **Mode Siang / Malam & Lightformer** — pencahayaan siang 5600 K, suasana malam dengan lampu gantung penuh, serta toggle *lightformer* `rect` / `circle`.
- **Audio ambience orisinal** — `cafe_ambience.mp3` hasil sintesis skrip Node dengan tombol mute (`M`).

### Self-Order & Integrasi DineFlow POS
- **QR meja otomatis (`?token=<qr_code>`)** — token di-resolve lewat `GET /api/tables/{token}` dan otomatis menyorot meja 3D terkait (`T1`–`T10`), termasuk dukungan klik langsung pada label semua meja.
- **Katalog menu & varian live** — mengambil data terbaru dari `GET /api/menu-items` beserta pilihan varian dan catatan pesanan; otomatis jatuh ke mode demo lokal jika API kosong.
- **Pembayaran QRIS (Xendit via DineFlow)** — membuat order lewat `POST /api/orders`, lalu `POST /api/orders/{id}/checkout` menghasilkan kode QRIS yang dirender dengan `QRCodeSVG`. **Total final & PPN dihitung ulang oleh server.**
- **Tracking bayar & progres dapur** — polling otomatis ke `GET /api/order-status/{orderNumber}` (termasuk pembayaran tunai dari kasir) dengan tampilan nota pesanan dan status item (`baru` → `dimasak` → `siap` → `diantar`).

### Ketahanan & Performa
- **Anti order ganda** — mengirim header `X-Idempotency-Key` unik di setiap percobaan checkout dan `X-Device-Id` stabil per perangkat untuk kuota self-order DineFlow.
- **Sesi QR aman** — keranjang tersimpan di `localStorage` (`useOrderStore`), otomatis dikosongkan saat pindah meja, dan kedaluwarsa setelah 6 jam (`ORDER_SESSION_MS`).
- **Lazy-load & Instancing** — `three` dimuat lewat `React.lazy`, seluruh objek berulang memakai `InstancedMesh`, dan seluruh GLB memakai kompresi Draco dengan tekstur WebP bersama.
- **Tier kualitas adaptif** — tiga tingkat kualitas (`low` / `medium` / `high`) yang menyesuaikan otomatis berdasarkan FPS, serta menghentikan render saat hero keluar viewport (`IntersectionObserver`).
- **Fallback elegan** — poster HTML/CSS (`Fallback.tsx`) + Error Boundary tampil jika WebGL tidak tersedia atau pengguna mematikan 3D.

### Aksesibilitas
- Teks hero berupa HTML asli di atas scrim gradient agar kontras terbaca dan ramah screen reader.
- `canvas` memiliki `role="img"` + `aria-label`; kontrol interaktif memakai `aria-pressed` dan `aria-keyshortcuts`.
- Kartu info area memakai dialog dengan fokus awal, *focus trap* Tab, tutup dengan `Escape`, dan fokus kembali ke tombol pemicu.
- Menghormati `prefers-reduced-motion` (melewati intro, mengurangi partikel, mempercepat transisi kamera).

## Tech Stack

| Komponen | Teknologi |
| --- | --- |
| Frontend & State | React 19 (TypeScript), Vite 8, Zustand 5 |
| 3D Engine | Three.js, React Three Fiber 9, Drei 10, Postprocessing |
| Animasi & UI | GSAP 3, Tailwind CSS v4, Lucide React, `qrcode.react` |
| Backend Integrasi | [DineFlow POS](https://github.com/fadhilfaith48/dineflow-pos) REST API (Laravel + QRIS Xendit) |
| Aset Prosedural | Node.js, `@gltf-transform`, `draco3dgltf`, `sharp`, `@breezystack/lamejs` |
| Pengujian | Vitest (unit test), Playwright (E2E desktop & mobile), oxlint |

## Struktur Proyek

```text
kafe-3d-hero/
├── public/
│   ├── models/                # 24 GLB Draco + manifest.json (hasil generate)
│   ├── textures/              # 28 WebP PBR 512×512 + manifest.json
│   ├── audio/                 # cafe_ambience.mp3 + manifest.json
│   ├── draco/                 # decoder Draco lokal
│   ├── scene/cafe_hero.json   # salinan layout 20 × 12 m
│   ├── logo.png · favicon.png # logo resmi DineFlow Resto POS
│   └── fallback-hero.webp     # gambar fallback opsional
├── scripts/
│   ├── generate-layout.mjs    # sumber kebenaran denah 20 × 12 m
│   ├── render-layout.mjs      # render denah SVG & PNG ke shots/
│   ├── build-models.mjs       # generator 24 model GLB Draco
│   ├── build-textures.mjs     # generator 28 tekstur PBR WebP
│   ├── build-audio.mjs        # generator audio ambience MP3
│   ├── build-fallback.mjs     # generator gambar fallback
│   ├── build-assets.mjs       # jalankan seluruh pipeline aset
│   └── verify-assets.mjs      # verifikasi jumlah file, Draco, dan budget ukuran
├── src/
│   ├── components/            # HeroOverlay, OrderPanel, MenuSection, InfoCard, Fallback, ...
│   ├── config/scene.ts        # palet, pencahayaan, durasi intro, partikel, batas FPS
│   ├── data/                  # cafe_hero.json, sceneLayout.ts, tokens.ts, menu.ts, zones.ts
│   ├── hooks/                 # WebGL, reduced-motion, tier, visibility, gyro
│   ├── lib/                   # orderApi.ts, cart.ts, orderSession.ts, quality.ts, fps.ts
│   ├── store/                 # Zustand: useHeroStore, useMenuStore, useOrderStore, useSceneStore
│   ├── styles/index.css       # Tailwind CSS v4 + design tokens
│   ├── three/
│   │   ├── hero/              # HeroScene3D + AdaptiveQuality
│   │   ├── camera/            # CameraRig + jalur intro & tur
│   │   ├── scene/             # Cafe, LayoutModel (instancing), cafeMaterials (PBR)
│   │   ├── walk/              # WalkControls + collision AABB
│   │   └── fx/                # Steam, DustLight, LightShafts, Effects
│   └── types/                 # tipe TypeScript bersama
├── shots/                     # denah layout & tangkapan layar verifikasi
├── tests/
│   ├── unit/                  # Vitest (cart, layout, menu, orderApi, orderStore, tokens, walk, ...)
│   └── e2e/                   # Playwright (desktop & mobile)
├── .env.example
├── package.json
└── README.md
```

## Tangkapan Layar

| Suasana Siang | Suasana Malam |
| --- | --- |
| ![Suasana Siang](shots/phase3/01-day-settled.png) | ![Suasana Malam](shots/phase3/03-night.png) |

| Mode Jalan Kaki | Panel Self-Order |
| --- | --- |
| ![Mode Jalan Kaki](shots/phase3/03-walk.png) | ![Panel Self-Order](shots/phase3/15-order-panel.png) |

| Denah Layout 20 × 12 m |
| --- |
| ![Denah Layout](shots/cafe-layout.png) |

## Cara Menjalankan

### Prasyarat
- Node.js 20+ (diuji dengan Node 24)
- npm 10+

### Instalasi & Pengembangan

```powershell
cd kafe-3d-hero
npm install
npm run dev
```

Buka URL yang ditampilkan Vite (biasanya `http://localhost:5173`). Tambahkan `?debug` pada URL untuk menampilkan panel FPS, tier kualitas, dan *draw call*.

### Daftar Skrip

| Skrip | Fungsi |
| --- | --- |
| `npm run dev` | Server pengembangan |
| `npm run build` | Type-check (`tsc -b`) + build produksi |
| `npm run build:e2e` | Build khusus mode E2E |
| `npm run preview` | Menjalankan hasil build secara lokal |
| `npm run typecheck` | Cek TypeScript saja |
| `npm run lint` | Analisis kode dengan `oxlint` |
| `npm test` | Unit test (Vitest) |
| `npm run test:e2e` | E2E test (Playwright, butuh `npx playwright install chromium`) |
| `npm run assets` | Build ulang tekstur, GLB, audio, lalu verifikasi |
| `npm run assets:verify` | Verifikasi aset tanpa rebuild |
| `npm run layout:sync` | Tulis ulang `cafe_hero.json` dari generator layout |
| `npm run layout:preview` | Sinkronkan layout + render denah ke `shots/` |

## Integrasi DineFlow POS (QR & QRIS)

Semua panggilan API dipusatkan di `src/lib/orderApi.ts`. Base URL default adalah `https://dineflow.duckdns.org/api` dan dapat diatur lewat environment variable:

```env
VITE_DINEFLOW_API_URL=https://dineflow.duckdns.org/api
```

- Set `FRONTEND_URL=https://3-d-resto-dine-flow.vercel.app` di `.env` backend DineFlow (VPS) agar CORS mengizinkan origin ini.
- Untuk menjalankan **mode demo lokal** (tanpa server / offline / E2E), kosongkan `VITE_DINEFLOW_API_URL=`.
- **Secret key & callback token Xendit** hanya boleh berada di backend DineFlow — jangan pernah dimasukkan ke variabel `VITE_*`.

### Format URL QR Meja

```text
https://3-d-resto-dine-flow.vercel.app/?token=<qr_code_dineflow>
```

- `token` → `tables.qr_code` DineFlow, di-resolve ke `tables.id` dan nomor meja (`T1`–`T10`).
- Opsional `?table=03` (menerima `3`, `table_3`, atau `table_03`) untuk menyorot meja tertentu secara manual.
- Pemetaan token per meja untuk tombol label semua meja ada di `src/data/tokens.ts` (karena API publik menyembunyikan `qrCode`).

### Alur API Self-Order

1. `GET /api/menu-items` → katalog menu & varian terbaru.
2. `GET /api/tables/{token}` → `tables.id` numerik & nomor meja.
3. `POST /api/orders` (dengan header `X-Device-Id` & `X-Idempotency-Key`) → membuat pesanan baru.
4. `POST /api/orders/{id}/checkout` → mengembalikan `qrContent` QRIS Xendit & total final (termasuk PPN).
5. `GET /api/order-status/{orderNumber}` (fallback ke `GET /api/payments/{reference}/status`) → polling status bayar dan progres dapur per item.

## Layout & Aset Prosedural

- **Layout (20 × 12 m):** Sumber kebenaran ada di `scripts/generate-layout.mjs` yang menulis `src/data/cafe_hero.json` dan `public/scene/cafe_hero.json`. Lorong utama selebar 2 m (z −1…+1) dijaga bebas halangan oleh validator di `src/data/sceneLayout.ts`.
- **Aset 3D:** Seluruh model (`build-models.mjs`), tekstur (`build-textures.mjs`), dan audio (`build-audio.mjs`) dibangun tanpa file eksternal dengan batas verifikasi: maks. 2.000 tri/model, total GLB 3 MB, tekstur 4 MB, dan audio 1,5 MB.
- **Konfigurasi cepat (`src/config/scene.ts`):** ubah `PALETTE`, `LIGHTING`, `INTRO`, `PARTICLES`, `PERFORMANCE`, dan `SCROLL.heroHeightVh` di satu tempat.

## Kontrol & Aksesibilitas

| Aksi | Cara |
| --- | --- |
| Putar / zoom tampak penuh | Seret & scroll pada adegan (orbit) |
| Tur 4 area | Gulir halaman, tombol **Tur 4 area**, atau `1`–`4` |
| Kembali ke tampak penuh | Tombol **Kembali ke tampak penuh** atau `0` |
| Mode jalan kaki (first-person) | Tombol **Jelajahi Resto** / **Jelajah kaki**, atau `F` |
| Gerak saat walk | `WASD` / panah; `Shift` untuk lari (HP: joystick kiri + geser layar) |
| Keluar walk | `Esc` atau tombol **Keluar** |
| Siang / malam | Tombol ☀️/🌙 atau `N` |
| Lightformer rect / circle | Tombol **💡 Cahaya** |
| Musik ambience on/off | Tombol 🔊 atau `M` |
| Jeda / lanjut animasi | Tombol atau `P` |
| Matikan / nyalakan 3D | Tombol atau `3` (tersimpan di `localStorage`) |
| Gyroscope saat walk | Tombol **📱 Gyro** (perangkat sentuh) atau `G` |
| Buka QR meja | `?token=<qr_code>` atau `?table=03` pada URL |

## Verifikasi

```powershell
cd kafe-3d-hero
npm run build           # tsc -b + vite build
npm run lint            # oxlint
npm test                # vitest run
npm run test:e2e        # playwright test
npm run assets:verify   # validasi Draco, animasi Idle, dan budget ukuran aset
```

## Deploy

Proyek ini adalah frontend statis: jalankan `npm run build` lalu deploy folder `dist/` ke Vercel, Netlify, atau hosting statis lain. Pastikan header cache panjang diterapkan untuk `/assets/*` (`immutable` untuk file ber-hash) dan set environment variable `VITE_DINEFLOW_API_URL` sesuai URL backend produksi.

## Lisensi

Dirilis di bawah [MIT License](https://github.com/fadhilfaith48/3D-Kafe-DineFlow/blob/main/LICENSE).
Copyright (c) 2026 Fadhil Faith Al Abrisam Dewanto.

## Kredit

Dibuat oleh **fadhilfaith48** — [github.com/fadhilfaith48/3D-Kafe-DineFlow](https://github.com/fadhilfaith48/3D-Kafe-DineFlow).
Bagian dari ekosistem [DineFlow POS](https://github.com/fadhilfaith48/dineflow-pos) · Tugas PKL Rekayasa Perangkat Lunak, SMKN 1 Mejayan.
