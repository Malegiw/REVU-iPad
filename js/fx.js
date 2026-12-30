// Interaksi mikro bersama untuk seluruh aplikasi (vanilla JS, tanpa React/motion). Diadaptasi dari pola beUI (Tabs: indikator meluncur
// layoutId + pegas; Animated Badge: ikon & label bergulir, napas saat gagal; Number: digit bergulir), Arc (token semantik, fokus keyboard saja,
// gerak menjelaskan sebab-akibat, cabang reduced-motion) dan bencho.dev (jelly, edge light). Gaya di css/ymd.css.
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e }
export const reduced = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches } catch (e) { return false } }

// ---------------------------------------------------------------- rolling counter: tiap digit bergulir vertikal ke nilai barunya
// from (opsional): teks awal berbentuk sama (posisi digit sama) — kolom dibangun pada nilai itu lalu bergulir ke nilai baru
// Setelah bergulir, kolom diringkas kembali jadi teks biasa → salin-tempel, cari-di-halaman & pembaca layar membaca angka apa adanya.
const mask = (t) => String(t).replace(/\d/g, "0")
export function roll(node, text, from) {
  text = String(text)
  const explicit = from != null
  if (!explicit && !node.children.length && node.dataset.fxv != null) from = node.dataset.fxv   // nilai tampil terakhir
  node.dataset.fxv = text
  node.classList.add("fx-roll")
  clearTimeout(node._fxT)
  if (reduced() || (from === text && !node.children.length)) { node.textContent = text; return }
  node._fxT = setTimeout(() => { if (node.dataset.fxv === text && node.children.length) node.textContent = text }, 1300)
  const cols = [...node.children]
  const same = cols.length === text.length && cols.every((c, i) => (c.dataset.d != null) === /\d/.test(text[i]))
  if (!same) {
    node.textContent = ""
    const start = from != null && mask(from) === mask(text) ? String(from) : null
    for (let i = 0; i < text.length; i++) {
      const ch = text[i]
      if (/\d/.test(ch)) {
        const c = el("span", "fx-rd"), d0 = start ? start[i] : "0"; c.dataset.d = d0; c.setAttribute("aria-hidden", "true")
        const st = el("span", "fx-rs"); for (let k = 0; k < 10; k++) st.append(el("span", null, String(k)))
        st.style.transition = "none"; st.style.transform = `translateY(${-Number(d0) * 10}%)`; c.append(st); node.append(c)
      } else { const c = el("span", "fx-rc", ch); c.setAttribute("aria-hidden", "true"); node.append(c) }
    }
    if (explicit && !start) { clearTimeout(node._fxT); node.textContent = text; return }
  }
  const apply = () => [...node.children].forEach((c, i) => { if (c.dataset.d != null) { c.dataset.d = text[i]; c.firstChild.style.transition = ""; c.firstChild.style.transform = `translateY(${-Number(text[i]) * 10}%)` } else c.textContent = text[i] })
  if (!same) requestAnimationFrame(() => requestAnimationFrame(apply)); else apply()
}
// roll dengan ingatan per kunci: kunjungan pertama bergulir dari nol, berikutnya hanya digit yang berubah
const ROLLED = new Map()
export function rollKey(node, text, key) {
  text = String(text)
  const prev = ROLLED.has(key) ? ROLLED.get(key) : mask(text)
  ROLLED.set(key, text)
  if (prev === text && ROLLED.size && node.childElementCount === 0) { node.textContent = text; return }
  roll(node, text, prev)
}

// ---------------------------------------------------------------- jelly: pill terpilih membengkak lalu bergoyang (sekali)
export const jelly = (n) => { if (!n || reduced()) return; n.classList.remove("pop"); void n.offsetWidth; n.classList.add("pop") }

// ---------------------------------------------------------------- indikator meluncur (beUI Tabs "pill"/"segment")
// Satu elemen .fx-ind di belakang tombol .on; berpindah dengan pegas ke tombol yang baru dipilih. Posisi terakhir per kunci disimpan,
// sehingga indikator tetap meluncur walau grup tombol dibangun ulang (formulir Desain digambar ulang setiap perubahan).
const LAST = new Map()
// hanya bereaksi saat ukuran grup benar-benar berubah (laporan awal observe() diabaikan agar tidak memotong luncuran pertama)
const RO = typeof ResizeObserver !== "undefined" ? new ResizeObserver((es) => es.forEach((e) => {
  const t = e.target, sz = Math.round(e.contentRect.width) + "x" + Math.round(e.contentRect.height)
  if (t._fxSz === undefined) { t._fxSz = sz; return }
  if (t._fxSz !== sz) { t._fxSz = sz; if (t._fxPlace) t._fxPlace(false) }
})) : null
export function glide(box, key, sel = ".on") {
  if (!box) return
  box.classList.add("fx-glide")
  let ind = box.querySelector(":scope > .fx-ind")
  if (!ind) { ind = el("span", "fx-ind"); ind.setAttribute("aria-hidden", "true"); box.prepend(ind) }
  const place = (animate) => {
    const on = box.querySelector(`:scope > ${sel}`)
    if (!on || !box.isConnected || !on.offsetWidth) { box.classList.remove("fx-ready"); return }
    const r = { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight }
    const f0 = animate && key ? LAST.get(key) : null, from = f0 && f0.t && Date.now() - f0.t < 1500 ? f0 : null
    const set = (q) => { ind.style.transform = `translate(${q.x}px, ${q.y}px)`; ind.style.width = q.w + "px"; ind.style.height = q.h + "px" }
    if (from && !reduced() && (from.x !== r.x || from.y !== r.y || from.w !== r.w)) {
      ind.style.transition = "none"; set(from); void ind.offsetWidth; ind.style.transition = ""
      requestAnimationFrame(() => { set(r); jelly(ind) })
    } else { ind.style.transition = "none"; set(r); void ind.offsetWidth; ind.style.transition = "" }
    box.classList.add("fx-ready")
    if (key) LAST.set(key, r)
  }
  box._fxPlace = place
  if (RO && !box._fxObs) { RO.observe(box); box._fxObs = true }
  // ketukan pada tombol mencatat posisi indikator saat ini → grup yang dibangun ulang sesaat kemudian meluncur dari sana
  if (!box._fxTap && key) {
    box._fxTap = true
    box.addEventListener("click", () => { const on = box.querySelector(`:scope > ${sel}`); if (on && on.offsetWidth) LAST.set(key, { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight, t: Date.now() }) }, true)
  }
  requestAnimationFrame(() => place(true))
}

// ---------------------------------------------------------------- badge status (beUI Animated Badge): ikon + label bergulir saat status
// berubah, centang/silang digambar, latar "bernapas" saat gagal. node = span pill; kunci → status terakhir (untuk animasi hanya saat berubah)
const BADGE = new Map()
const ICO = { ok: "M5 12.5l4.2 4.2L19 7", bad: "M7 7l10 10M17 7L7 17", warn: "M12 7v6M12 16.5v.5" }
const NS = "http://www.w3.org/2000/svg"
export function badge(node, state, label, key) {
  node.classList.add("fx-badge")
  node.classList.remove("ok", "bad", "warn"); node.classList.add(state)
  const prev = key ? BADGE.get(key) : null, changed = !!prev && (prev.state !== state || prev.label !== label)
  node.textContent = ""
  const s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "fx-bi"); s.setAttribute("aria-hidden", "true")
  const p = document.createElementNS(NS, "path"); p.setAttribute("d", ICO[state] || ICO.ok); s.append(p)
  const t = el("span", "fx-bl", label)
  node.append(s, t)
  if (changed && !reduced()) node.classList.add("fx-swap")
  else if (!prev && !reduced()) node.classList.add("fx-draw")
  if (key) BADGE.set(key, { state, label })
  return node
}

// ---------------------------------------------------------------- edge light: tepi kartu .fx-edge menyala di arah penunjuk (mouse/trackpad saja)
if (typeof document !== "undefined" && !document._fxEdge) {
  document._fxEdge = true
  document.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return
    const c = e.target && e.target.closest && e.target.closest(".fx-edge"); if (!c) return
    const r = c.getBoundingClientRect()
    c.style.setProperty("--mx", `${e.clientX - r.left}px`); c.style.setProperty("--my", `${e.clientY - r.top}px`)
  }, { passive: true })
}

// kartu KPI (.pj-kpi / .dz-metric): angka bergulir ke nilai baru, tepi menyala
export function kpiFx(box, prefix) {
  if (!box) return box
  box.querySelectorAll(".pj-kpi").forEach((c) => {
    c.classList.add("fx-edge")
    const b = c.querySelector(":scope > b"), lab = c.querySelector(":scope > span")
    if (b && /\d/.test(b.textContent) && !b.children.length) rollKey(b, b.textContent, `${prefix}|${lab ? lab.textContent : ""}`)
  })
  return box
}
