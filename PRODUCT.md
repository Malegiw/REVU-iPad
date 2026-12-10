# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Engineer sipil dan struktur fasilitas minyak & gas (lingkungan PHR / Rokan): desain pondasi peralatan, gedung control room / MCC, power pole, pipe support, drainase permukaan. Mereka bekerja di iPad, di kantor proyek maupun di lapangan tanpa sinyal, sering berpindah antara isian data, hasil pemeriksaan, dan gambar. Antarmuka dwibahasa: Indonesia (utama) dan Inggris.

## Product Purpose

Satu proyek mengalir dalam satu alur: data tanah → parameter gempa → desain pondasi / struktur (dangkal atau dalam, diakhiri penurunan) → laporan Excel & PDF. Berhasil bila engineer bisa mengisi data, melihat pemeriksaan yang menentukan (UR, OK / tidak OK), membaca langkah hitung dan gambar, lalu mengekspor laporan, semuanya offline.

## Positioning

Kalkulator desain sipil migas yang berjalan penuh di iPad tanpa internet, dengan alur proyek tunggal (tanah → gempa → desain → laporan) dan langkah hitung, gambar teknik, MTO serta saran perbaikan yang bisa diperiksa engineer, bukan sekadar angka akhir.

## Operating Context

- PWA statis (GitHub Pages), dipasang ke layar utama iPad; service worker menyimpan semua berkas untuk offline.
- Layar iPad landscape dan portrait, sentuhan jari (target ≥ 44 px), kadang di luar ruangan dengan cahaya terang; tema terang / gelap / otomatis.
- Data proyek di localStorage perangkat; simpan / buka berkas .json, tempel dari Excel, ekspor .xlsx dan .pdf.
- Kode acuan: SNI 1726/1727/2847, ASCE 7-22, ACI 318-19, AISC 360-22, AISI S100, API 650, RTS (Rokan Technical Standard).

## Capabilities and Constraints

- Menu: Beranda, Alur Migas, Tanah, Gempa, Desain (modul tiang, tangki, vessel, peralatan dinamis, trafo, power pole, pipe support, gedung control room, drainase permukaan), Laporan, RTS.
- JavaScript vanilla (ES module) tanpa build step dan tanpa dependensi jaringan; gambar teknik dibuat sebagai SVG di klien.
- Satuan: kN·kPa, ton·t/m², kip·ft·in.
- Semua id, kelas, dan handler yang dibaca skrip serta tes (tests/) harus tetap.

## Brand Commitments

- Nama: YMD-CAL; ikon aplikasi (icons/logo.svg, app-icon-v2-192/512/180) tetap dipakai.
- Hak cipta laporan: © Yan Malegi Diardi.
- Peringatan: alat bantu desain & pembanding; ikuti Design Basis dan kode yang berlaku.

## Evidence on Hand

- Hasil hitungan nyata dari modul (UR, kombinasi, penurunan), gambar teknik SVG, data alur produksi (data/flow_*.json), dokumen RTS.
- Tidak ada testimoni, logo pelanggan, atau metrik penggunaan; jangan dibuat-buat.

## Product Principles

1. Angka yang menentukan selalu terlihat dan bisa ditelusuri ke langkah hitungnya.
2. Bekerja offline di iPad tanpa kompromi: tidak ada ketergantungan jaringan saat dipakai.
3. Isian cepat dengan jari: kontrol besar, satuan jelas, nilai bawaan yang aman.
4. Jujur terhadap kode: koreksi dan batas berlaku dinyatakan, bukan disembunyikan.

## Accessibility & Inclusion

Target sentuh minimal 44 px; kontras cukup untuk dipakai di luar ruangan; tema gelap; dwibahasa ID/EN.
