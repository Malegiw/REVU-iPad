// Merek Code Finding: lambang + tulisan yang interaktif (vanilla JS, tanpa pustaka). Berkas ini SAMA PERSIS di YMD-RTS (kepala app) dan
// YMD-CAL (kepala tab Code Finding). Gaya di css/brand.css; warnanya dari token tema (--cf-*), jadi ikut keempat gaya tampilan dan terang/gelap.
//  · Lambang: ubin dengan baris kode bertingkat dan kaca pembesar. Di dalam lensa, baris kode tampak diperbesar (salinan baris yang
//    diskalakan 1,5× dan dipotong lingkaran lensa). Lensa mengikuti penunjuk (mouse/pena) lalu kembali ke tempatnya.
//  · Ketuk / klik / saat app dibuka: lensa memindai beberapa baris lalu berhenti di satu baris yang menyala ("ditemukan"), dan sorotan
//    hasil cari tersapu di bawah kata "Finding" — sorotan yang sama dengan kata kueri di hasil pencarian.
//  · Tulisan: "Code" huruf mono, "Finding" huruf judul tema; huruf terangkat sedikit di dekat penunjuk.
//  prefers-reduced-motion: tidak ada animasi, lambang & tulisan diam di keadaan akhirnya.
import { reduced } from "./fx.js"

export const BRAND = "Code Finding"
export const BY = "by YMD"   // tanda tangan pembuat, kecil di belakang "Finding"
const NS = "http://www.w3.org/2000/svg"
const sv = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs || {}) e.setAttribute(k, attrs[k]); return e }
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e }

// baris kode: [x, y, lebar] — tinggi 4, bertingkat seperti blok kode; baris HIT adalah yang "ditemukan"
export const LINES = [[11, 12, 18], [17, 21, 27], [17, 30, 21], [23, 39, 22], [17, 48, 15]]
export const HIT = 2
const REST = { x: 41, y: 37 }, R = 11, ZOOM = 1.5
// rute pindai: ke beberapa baris lalu berhenti di baris HIT
const SCAN = [{ x: 22, y: 15 }, { x: 37, y: 24 }, { x: 34, y: 42 }, { x: 28, y: 33 }]
const lerp = (a, b, k) => a + (b - a) * k
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
let uid = 0

// lambang SVG yang bisa digerakkan; kembalikan { svg, place(x, y), hit(on) }
export function emblem() {
  const id = "cf" + ++uid
  const svg = sv("svg", { class: "cf-mark", viewBox: "0 0 64 64", "aria-hidden": "true", focusable: "false" })
  const defs = sv("defs")
  const g = sv("linearGradient", { id: id + "t", x1: "0", y1: "0", x2: "1", y2: "1" })
  g.append(sv("stop", { offset: "0", class: "cf-t1" }), sv("stop", { offset: "1", class: "cf-t2" }))
  const clip = sv("clipPath", { id: id + "c" }), lc = sv("circle", { cx: REST.x, cy: REST.y, r: R - 1.5 })
  clip.append(lc); defs.append(g, clip); svg.append(defs)
  svg.append(sv("rect", { class: "cf-tile", width: 64, height: 64, rx: 15, fill: `url(#${id}t)` }))
  const lines = (cls) => { const gg = sv("g", { class: cls }); LINES.forEach(([x, y, w], i) => gg.append(sv("rect", { x, y, width: w, height: 4, rx: 2, class: i === HIT ? "cf-l cf-lhit" : "cf-l" }))); return gg }
  svg.append(lines("cf-lines"))
  const zoom = sv("g", { class: "cf-zoom", "clip-path": `url(#${id}c)` })
  const glass = sv("circle", { class: "cf-glass", cx: REST.x, cy: REST.y, r: R })
  const zl = lines("cf-zl"); zoom.append(glass, zl); svg.append(zoom)
  const lens = sv("g", { class: "cf-lens" })
  lens.append(sv("line", { class: "cf-handle", x1: 7.6, y1: 7.6, x2: 14.5, y2: 14.5 }), sv("circle", { class: "cf-ring", r: R }), sv("path", { class: "cf-glint", d: "M-6.2 -3.6 A7.4 7.4 0 0 1 -2.6 -6.6" }))
  svg.append(lens)
  const place = (x, y) => {
    lens.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)})`)
    lc.setAttribute("cx", x.toFixed(2)); lc.setAttribute("cy", y.toFixed(2)); glass.setAttribute("cx", x.toFixed(2)); glass.setAttribute("cy", y.toFixed(2))
    zl.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${ZOOM}) translate(${(-x).toFixed(2)} ${(-y).toFixed(2)})`)
    svg._at = { x, y }
  }
  place(REST.x, REST.y)
  return { svg, place, hit: (on) => svg.classList.toggle("cf-found", on) }
}

// tulisan: "Code" (mono) + "Finding" (huruf judul tema) dengan sorotan hasil cari di bawah "Finding"
function wordmark() {
  const b = el("b", "cf-wm"); b.setAttribute("aria-hidden", "true")
  const word = (cls, txt) => { const w = el("span", cls); [...txt].forEach((c) => w.append(el("span", "cf-ch", c))); return w }
  const code = word("cf-code", "Code"), find = word("cf-find", "Finding")
  find.prepend(el("i", "cf-hl"))
  const by = el("span", "cf-by", "by "); by.append(el("span", "cf-by-n", "YMD"))
  b.append(code, find, by)
  return b
}

// pasang di <a class="brand">: ganti isi logo & nama, sambungkan interaksi. sub = elemen <small> keterangan (dipertahankan).
export function mountBrand(a) {
  if (!a || a._cf) return
  a._cf = true
  const logo = a.querySelector(".logo"), bt = a.querySelector(".bt"), sub = bt && bt.querySelector("small")
  const E = emblem()
  logo.textContent = ""; logo.append(E.svg); logo.classList.add("cf-logo")
  const wm = wordmark()
  if (bt) { bt.textContent = ""; bt.append(wm); if (sub) bt.append(sub) }
  a.classList.add("cf-brand"); a.setAttribute("aria-label", `${BRAND} ${BY}`)
  const chars = [...wm.querySelectorAll(".cf-ch")]

  // lensa: posisi sekarang mengejar sasaran (rAF), jadi gerak penunjuk terasa lembut
  let cur = { ...REST }, tgt = { ...REST }, raf = 0, scanning = false
  const tick = () => {
    raf = 0
    cur = { x: lerp(cur.x, tgt.x, 0.22), y: lerp(cur.y, tgt.y, 0.22) }
    E.place(cur.x, cur.y)
    if (Math.abs(cur.x - tgt.x) > 0.05 || Math.abs(cur.y - tgt.y) > 0.05) raf = requestAnimationFrame(tick)
  }
  const aim = (x, y) => { tgt = { x, y }; if (reduced()) { cur = { ...tgt }; E.place(x, y); return } if (!raf) raf = requestAnimationFrame(tick) }

  // penunjuk (mouse/pena): lensa mengikuti posisi di sepanjang merek, huruf di dekatnya terangkat
  a.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch" || scanning) return
    const r = a.getBoundingClientRect()
    const kx = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), ky = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))
    aim(lerp(19, 45, kx), lerp(19, 45, ky))
    if (reduced()) return
    for (const c of chars) { const b = c.getBoundingClientRect(), d = Math.abs(e.clientX - (b.left + b.width / 2)); c.style.setProperty("--p", Math.max(0, 1 - d / 34).toFixed(3)) }
  })
  a.addEventListener("pointerleave", () => { if (!scanning) aim(REST.x, REST.y); chars.forEach((c) => c.style.setProperty("--p", "0")) })

  // pindai: lensa melewati rute SCAN (masing-masing ±230 ms, easing), lalu baris HIT menyala & sorotan tersapu di bawah "Finding"
  function scan() {
    if (reduced()) { E.place(REST.x, REST.y); E.hit(true); wm.classList.add("cf-on"); return }
    if (scanning) return
    scanning = true; if (raf) { cancelAnimationFrame(raf); raf = 0 }
    E.hit(false); wm.classList.remove("cf-on"); a.classList.add("cf-scan")
    const pts = [{ ...cur }, ...SCAN], seg = 230, t0 = performance.now()
    const step = (t) => {
      // stempel waktu rAF bisa sedikit lebih awal dari t0 → jaga agar indeks rute tidak negatif
      const k = Math.max(0, (t - t0) / seg), i = Math.min(pts.length - 2, Math.floor(k)), f = Math.min(1, k - i)
      const p = { x: lerp(pts[i].x, pts[i + 1].x, ease(f)), y: lerp(pts[i].y, pts[i + 1].y, ease(f)) }
      E.place(p.x, p.y); cur = p
      if (k < pts.length - 1) { requestAnimationFrame(step); return }
      scanning = false; a.classList.remove("cf-scan")
      void wm.offsetWidth; E.hit(true); wm.classList.add("cf-on")
      tgt = { ...cur }
      setTimeout(() => { if (!scanning && !a.matches(":hover")) aim(REST.x, REST.y) }, 900)
    }
    requestAnimationFrame(step)
  }
  a.addEventListener("click", scan)
  a.scan = scan
  // sekali saat app dibuka (setelah huruf termuat), agar orang tahu lambangnya hidup
  setTimeout(scan, 450)
  return a
}
