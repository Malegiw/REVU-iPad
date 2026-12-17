// Figur garis isometrik dari Hairline (@lucasmarkes/hairline 0.5.1, MIT © 2026 Lucas Marques; js/vendor/hairline.mjs).
// Sama persis di YMD-RTS dan YMD-CAL. Warna figur mengikuti token tema lewat --hairline-* (css/figure.css);
// gerak berhenti saat figur tidak terlihat dan mengikuti prefers-reduced-motion (diatur pustakanya).
import { loupe, riffle, terrain } from "./vendor/hairline.mjs"

const L = (id, en) => (document.documentElement.lang === "en" ? en : id)

export const FIGURES = {
  loupe: { make: loupe, label: () => L("Kaca pembesar di atas lembar bergaris. Geser untuk membaca baris di bawah kaca.", "A loupe on a ruled sheet. Move it to read the lines under the glass.") },
  riffle: { make: riffle, label: () => L("Baki berisi delapan berkas dokumen. Berkas di bawah jari berdiri; tombol panah berpindah berkas.", "A tray of eight document cards. The card under your finger stands up; the arrow keys walk the cards.") },
  terrain: { make: terrain, label: () => L("Delapan puluh satu tiang di atas pelat yang naik di sekitar jari, seperti kelompok tiang di tanah.", "Eighty-one pillars on a plinth that rise around your finger, like a pile group in the ground.") },
}

// figur yang masih hidup; yang elemennya sudah lepas dari halaman (pindah tab/rute) dibereskan pada pemasangan berikutnya
const live = new Set()
export function sweepFigures() { for (const f of live) if (!f.el.isConnected) { f.h.destroy(); live.delete(f) } }
export const liveFigures = () => live.size

/** Buat <div class="hl-fig"> berisi figur `name`. Gagal atau nama tak dikenal → div kosong (tanpa figur). */
export function figure(name, cls) {
  const el = document.createElement("div")
  el.className = "hl-fig" + (cls ? " " + cls : "")
  const f = FIGURES[name]
  if (!f) return el
  sweepFigures()
  try { live.add({ el, h: f.make(el, { label: f.label(), intensity: 0.5 }) }) } catch (e) { el.hidden = true }
  return el
}
