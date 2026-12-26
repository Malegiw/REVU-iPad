# YMD-CAL (repo REVU-iPad)

Kalkulator desain pondasi dan sipil migas yang berjalan offline di iPad. PWA, vanilla JS (ES module), tanpa langkah build dan tanpa framework. Live di https://malegiw.github.io/REVU-iPad/ (GitHub Pages dari `main`). Balas pengguna dalam bahasa Indonesia.

Baca dulu `DESIGN.md` (sistem desain yang dikunci) dan `PRODUCT.md` (pengguna, tujuan, nada) sebelum mengubah tampilan.

## Aturan kerja

- Kerjakan di branch, buat PR, lalu merge sendiri ke `main`. Jangan force-push.
- Sesudah mengubah berkas aplikasi, jalankan `python3 tools/build_sw.py` (daftar berkas dan `VERSION` di `sw.js`).
- Uji: `python3 -m http.server 8610`, buka `/tests/run.html`. Judul tab harus "LOLOS n/n".
- Repo publik: jangan pernah commit isi dokumen RTS asli. Pakai dokumen uji fiktif.
- Uji yang mengubah localStorage harus mengembalikannya seperti semula.
- CSP `script-src 'self'`: tidak ada skrip dari CDN. Pustaka pihak ketiga disalin ke `js/vendor/` bersama lisensinya.
- App saudara Code Finding (repo `Malegiw/YMD-RTS`) berbagi kode dengan tab Code Finding di sini:
  - Sama persis, ubah di kedua repo: `js/rts.js`, `js/cmdk.js`, `css/primer.css`, `js/bencho.js`, `css/bencho.css`, `js/brand.js`, `css/brand.css`, `tests/suite_bencho.js`.
  - Hanya di sini: `css/beton.css`, `css/matcha.css` (gaya Koral dan Onyx sudah dihapus di sini, tetapi masih ada di YMD-RTS; sisa baris `coral`/`onyx` di berkas bersama dibiarkan supaya tetap sama persis).
  - Mirip tapi berbeda: `js/rts_store.js` (DB `ymd-rts` di sini, `ymd-rts-app` di YMD-RTS), `js/rts_ui.js`, `css/rts.css`.
  - Paket sinkron `.zip` harus tetap terbaca oleh kedua app.

## Referensi desain dan alat

Terpasang untuk Claude lewat `.claude/settings.json` (marketplace plugin) dan `.claude/skills/` (Hairline). Semuanya alat bantu, bukan dependensi aplikasi. `DESIGN.md` tetap menang bila ada yang bertentangan.

| Referensi | Bentuk | Kapan dipakai |
|---|---|---|
| [Hallmark](https://github.com/nutlope/hallmark) | plugin `hallmark@hallmark` | Audit atau desain ulang halaman bila pengguna menyebut Hallmark (`/hallmark audit <path>`). `DESIGN.md` adalah sistem yang dikunci baginya. |
| [Unslop](https://github.com/heydamir/unslop) | plugin `unslop@heydamir` | Merapikan tampilan yang terasa buatan AI. Untuk app ini selalu mode polish: pertahankan empat gaya (Stone & Ink, Raven & Poppy, Beton & Jingga, Matcha & Krem) dan merek YMD-CAL. |
| [Hairline](https://github.com/lucasmarkes/hairline) | skill `hairline-create`, `hairline-adopt` | Membuat figur garis isometrik yang menjawab pointer. Pustakanya sudah disalin ke `js/vendor/hairline.mjs` (MIT). |
| [Astryx](https://github.com/meta/astryx) | plugin `astryx@astryx` | Hanya referensi pola komponen dan token. App ini vanilla JS tanpa build: jangan tambahkan paket `@astryxdesign/*`, jangan jalankan `astryx init`. |
| [21st.dev](https://21st.dev) | plugin `21st@21st-dev` (MCP `https://21st.dev/api/mcp`, masuk lewat OAuth di `/mcp`) | Mencari inspirasi komponen. Hasilnya React/Tailwind: terjemahkan ke HTML, CSS, dan JS vanilla di sini, jangan tambahkan React atau Tailwind. |
