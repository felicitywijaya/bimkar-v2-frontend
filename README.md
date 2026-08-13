# lti-frontend

Dashboard SPA (Vite + React) yang cuma bisa diakses lewat launch dari Moodle,
sesuai alur `CLAUDE.md` §13 di [lti-auth-middleware](../lti-auth-middleware):

1. `/lti/launch` di middleware redirect ke sini dengan `?code=xxx` (sekali pakai).
2. Halaman ini tukar `code` itu lewat `POST /auth/exchange` → dapat JWT + cookie
   refresh token.
3. Kalau tidak ada `code` di URL (dibuka langsung, bukan dari Moodle), halaman
   coba `POST /lti/refresh` (pakai cookie sesi kalau masih ada). Kalau gagal
   juga → tampil "Akses ditolak".

## Setup

```bash
cp .env.example .env   # isi VITE_API_BASE_URL sesuai TOOL_BASE_URL middleware
npm install
npm run dev
```

Default jalan di `http://localhost:3000` (bind `0.0.0.0`, lihat `vite.config.js`).

## Catatan

- Middleware harus mengizinkan origin frontend ini di CORS (`FRONTEND_URL` di
  `.env` middleware menentukan origin yang diizinkan).
- JWT disimpan di memory (state React), bukan `localStorage`/`sessionStorage` —
  reload halaman = perlu launch/refresh ulang.

## Halaman Riasec

`/riasec` ([src/pages/RiasecPage.jsx](src/pages/RiasecPage.jsx)) memanggil
service [RIASEC Test](../RIASEC%20Test) (bukan lewat `lti-auth-middleware`).
Alur 3 langkah: pilih huruf/skor RIASEC → `GET /careers`, tulis personal
statement → `POST /personal-statement/filter` (LLM via Ollama, ~15–60 detik),
pilih satu karier → `POST /results` sebagai hasil akhir. Klien API-nya ada di
[src/riasecApi.js](src/riasecApi.js).

**Kenapa lewat proxy, bukan URL absolut:** halaman ini dibuka dari domain lain
(mis. tunnel `https://ui-bimkar.gpu3.petra.ac.id`), jadi memanggil
`http://localhost:8000` langsung dari browser salah — `localhost` merujuk ke
mesin si pengguna, bukan server, dan browser HTTPS memblokir fetch `http://`
biasa (mixed content). Solusinya: `riasecApi.js` default memanggil path
relatif `/riasec-api`, yang di-proxy `vite.config.js` (`server.proxy`) ke
`http://localhost:8000` — proxy ini jalan di sisi server (proses Vite), jadi
`localhost` di situ benar merujuk ke mesin yang sama dengan API RIASEC-nya.

Ini hanya berlaku selama `npm run dev`. Untuk build production (`dist/`
disajikan bukan oleh Vite), reverse proxy di depan (nginx dsb.) harus
meneruskan path `/riasec-api` ke container `riasec-api`, ATAU set
`VITE_RIASEC_API_URL` di `.env` ke URL publik layanan RIASEC sebelum build.
