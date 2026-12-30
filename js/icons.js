// Ikon garis SVG seragam (24×24, stroke = currentColor) pengganti emoji: tampil sama di iPad, terang/gelap, dan ikut warna aksen.
// ico(x) menerima nama ikon atau emoji lama (dipetakan otomatis); teks lain dikembalikan apa adanya.
const P = {
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>',
  flow: '<path d="M7 21 10 4h1.5l3 17"/><path d="M8.3 14h6M9.1 9.5h4.4"/><path d="M3 21h18"/><path d="M15.5 7h5m-1.8-1.8L20.5 7l-1.8 1.8"/>',
  soil: '<rect x="3" y="3.5" width="18" height="17" rx="2.5"/><path d="M3 9h18M3 14.5h18"/><circle cx="7.5" cy="6.3" r=".9"/><circle cx="15" cy="11.8" r=".9"/><circle cx="10" cy="17.5" r=".9"/><circle cx="17" cy="17.5" r=".9"/>',
  seismic: '<path d="M2 12h3.2l2-5 3 10 3-14 3 12 2-6 1.8 3H22"/>',
  design: '<circle cx="12" cy="5.5" r="2"/><path d="M11 7.3 6 20.5M13 7.3l5 13.2"/><path d="M8 15.2h8"/>',
  settle: '<path d="M3 20.5h18"/><rect x="6" y="8.5" width="12" height="4.5" rx="1"/><path d="M12 2.5v4m-2-2 2 2 2-2"/><path d="M5 16.8c2 .9 4.3 1.3 7 1.3s5-.4 7-1.3"/>',
  report: '<path d="M6 3h8.5L19 7.5V21H6z"/><path d="M14.5 3v4.5H19"/><path d="M9 12h7M9 15.5h7M9 8.5h3"/>',
  pipesup: '<path d="M5 21V8M19 21V8"/><path d="M3.5 8h17"/><circle cx="9" cy="5.2" r="2.2"/><circle cx="15.5" cy="5.6" r="1.8"/><path d="M3 21h4M17 21h4"/>',
  frame: '<path d="M5 20.5V6.5h14v14"/><path d="M5 12.5h14"/><path d="M5 9.5 8 6.5M19 9.5l-3-3M5 15.5l3-3M19 15.5l-3-3"/><path d="M3 20.5h4.5M16.5 20.5H21"/>',
  building: '<path d="M3 10.5 12 4l9 6.5"/><path d="M5 9.2V20.5h14V9.2"/><path d="M3.5 20.5h17"/><path d="M5 14h14"/><path d="M9 20.5v-3.5h6v3.5"/><path d="M8.5 11.2h2M13.5 11.2h2"/>',
  drain: '<path d="M2.5 9.5 7 20h10l4.5-10.5"/><path d="M5.2 14.5h13.6"/><path d="M8 17.2c1.3.8 2.7.8 4 0s2.7-.8 4 0"/><path d="M8 3.5 7 6M12.5 3 11.5 5.5M17 3.5 16 6"/>',
  pole: '<path d="M12 2.5v19"/><path d="M5 6.5h14"/><path d="M7 6.5V9M12 6.5V9M17 6.5V9"/><path d="M12 11.5 6 21.5"/><path d="M8.5 21.5h7"/>',
  pile: '<rect x="3.5" y="5.5" width="17" height="4.5" rx="1.2"/><path d="M10 5.5V2.5h4v3"/><path d="M7 10v11M12 10v11M17 10v11"/>',
  tank: '<ellipse cx="12" cy="6" rx="7" ry="2.5"/><path d="M5 6v12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6"/><path d="M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5"/>',
  vessel: '<path d="M8 7a4 3 0 0 1 8 0v9.5a4 3 0 0 1-8 0z"/><path d="M9 19l-1 2.5h8l-1-2.5"/><path d="M16 10h3.5M4.5 13.5H8"/>',
  pump: '<circle cx="9" cy="13" r="5.2"/><circle cx="9" cy="13" r="1.7"/><path d="M14.2 13H21V9h-3"/><path d="M4.5 21h9"/><path d="M9 7.8V3.5h4.5"/>',
  trafo: '<rect x="4" y="9" width="16" height="10" rx="1.6"/><path d="M8 9V5.5M12 9V4.5M16 9V5.5"/><path d="M7.5 12.5h9M7.5 15.5h9"/><path d="M3 21.5h18"/>',
  project: '<path d="M3 7.2A2.2 2.2 0 0 1 5.2 5h4.1l2.2 2.2h7.3A2.2 2.2 0 0 1 21 9.4v8.4a2.2 2.2 0 0 1-2.2 2.2H5.2A2.2 2.2 0 0 1 3 17.8z"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12.4 2.7 2.7L16.2 9.6"/>',
  loads: '<path d="M7 3v11m-3-3 3 3 3-3"/><path d="M17 3v11m-3-3 3 3 3-3"/><path d="M3 19.5h18"/>',
  bolt: '<path d="M8.5 3h7l1 3h-9z"/><path d="M12 6v15"/><path d="m9.8 9.5 4.4 1.2M9.8 13l4.4 1.2M9.8 16.5l4.4 1.2"/>',
  found: '<path d="M2.5 21h19"/><rect x="4.5" y="14" width="15" height="5" rx="1"/><rect x="9" y="7" width="6" height="7" rx="1"/><path d="M12 7V3"/>',
  group: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.7"/><circle cx="16" cy="8" r="1.7"/><circle cx="8" cy="16" r="1.7"/><circle cx="16" cy="16" r="1.7"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  block: '<path d="M12 3 20 7.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/>',
  pit: '<path d="M12 3s6 6.5 6 10.5a6 6 0 0 1-12 0C6 9.5 12 3 12 3z"/><path d="M9.5 14a2.5 2.5 0 0 0 2.5 2.5"/>',
  search: '<circle cx="11" cy="11" r="6.2"/><path d="m20 20-4.6-4.6"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2.2"/><path d="M8.2 7h7.6"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01M8.5 14.5h.01M12 14.5h.01M15.5 14.5h.01M8.5 18h.01M12 18h.01M15.5 18h.01" stroke-width="2.6"/>',
  chart: '<path d="M4 4v16h16"/><path d="m7.5 15 3.8-5 3 3 4.7-6.5"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="5" cy="6" r="1.1"/><circle cx="5" cy="12" r="1.1"/><circle cx="5" cy="18" r="1.1"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.6 8.4-2.1 5.1-5.1 2.1 2.1-5.1z"/>',
  ruler: '<path d="M3 17 17 3l4 4L7 21z"/><path d="m7 13 2 2m1-5 2 2m1-5 2 2"/>',
  earth: '<path d="M2.5 7.5 21.5 16.5"/><path d="M2.5 12h19"/><path d="M5.5 9v3M8.5 10.4V12"/><path d="M15.5 12v1.7M18.5 12v3.1"/><path d="M2.5 20h19"/>',
  retwall: '<path d="M6.5 3.5h3.5v12.5h9.5v4.5h-16v-4.5h3z"/><path d="M12.5 6.5l7 0M12.5 9.5h7M12.5 12.5h7"/>',
  bund: '<ellipse cx="9" cy="5.5" rx="4" ry="1.5"/><path d="M5 5.5v8M13 5.5v8"/><ellipse cx="18" cy="8.5" rx="2.5" ry="1"/><path d="M15.5 8.5v5M20.5 8.5v5"/><path d="M2.5 20.5h19M2.5 15.5h19M2.5 15.5v5M21.5 15.5v5"/>',
  road: '<path d="M8.5 3 4 21"/><path d="M15.5 3 20 21"/><path d="M12 4v2.5M12 10v3M12 17v4"/>',
  wind: '<path d="M3 8h10a3 3 0 1 0-3-3"/><path d="M3 12h15a3 3 0 1 1-3 3"/><path d="M3 16h7"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6h.01"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  pause: '<path d="M8 5.5v13M16 5.5v13"/>',
  stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="1.5"/>',
  speaker: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  book: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3"/><path d="M9 7.5h6M9 11h4"/>',
  save: '<path d="M4 4.5A.5.5 0 0 1 4.5 4h11.8L20 7.7v11.8a.5.5 0 0 1-.5.5h-15a.5.5 0 0 1-.5-.5z"/><path d="M8 4v4.5h7V4"/><rect x="7.5" y="13" width="9" height="7" rx=".8"/>',
  download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5"/><path d="M5 19h14"/>',
  upload: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5"/><path d="M5 15v4h14v-4"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  chevR: '<path d="m9.5 6 6 6-6 6"/>',
  chevL: '<path d="m14.5 6-6 6 6 6"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10 11v5.5M14 11v5.5"/>',
  pin: '<path d="M9 3.5h6l-1 6 3.5 3.5h-11L10 9.5z"/><path d="M12 13v7.5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>',
  spark: '<path d="M12 3.5 13.8 10.2 20.5 12l-6.7 1.8L12 20.5l-1.8-6.7L3.5 12l6.7-1.8z"/>',
  open: '<path d="M13.5 4.5h6v6"/><path d="M19.5 4.5 11 13"/><path d="M17.5 14v5.5h-13v-13H10"/>',
  cabinet: '<rect x="5" y="3.5" width="14" height="17"/><path d="M5 9.2h14M5 14.8h14M10.5 6.4h3M10.5 12h3M10.5 17.6h3"/>',
  door: '<path d="M6.5 20.5v-17h11v17"/><path d="M3.5 20.5h17"/><path d="M14.5 11.5v1.5"/>',
  bulb: '<path d="M9.5 17.5h5M10.5 20.5h3"/><path d="M12 3.5a5.5 5.5 0 0 0-3.3 9.9c.6.5 1 1.2 1 2v.6h4.6v-.6c0-.8.4-1.5 1-2A5.5 5.5 0 0 0 12 3.5z"/>',
  flame: '<path d="M12 20.5a5.5 5.5 0 0 0 5.5-5.5c0-3.6-2.8-5.4-3.4-9-2 1.4-3.1 3.2-3.1 5.2-.9-.7-1.5-1.8-1.6-3-1.7 1.6-2.9 4-2.9 6.8a5.5 5.5 0 0 0 5.5 5.5z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  star: '<path d="m12 3.8 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z" fill="currentColor"/>',
  warn: '<path d="M12 4 21 19.5H3z"/><path d="M12 10v4.5M12 17h.01"/>',
  tick: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  sort: '<path d="M8 4.5v15m-3.5-3.5L8 19.5l3.5-3.5"/><path d="M16 19.5v-15M12.5 8 16 4.5 19.5 8"/>',
  merge: '<path d="M4 5.5h16M4 18.5h16"/><path d="M12 8v8m-2.5-5.5L12 8l2.5 2.5M9.5 13.5 12 16l2.5-2.5"/>',
  addmany: '<rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><path d="M17 13.5v7M13.5 17h7"/>',
  target: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3"/>',
  paste: '<rect x="5" y="5" width="14" height="16" rx="1.5"/><path d="M9 5V3.5h6V5z"/><path d="M8.5 11h7M8.5 15h7"/>',
  reset: '<path d="M5 9.5h9a5 5 0 0 1 0 10H8"/><path d="M8.5 5.5 4.5 9.5l4 4"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1"/><path d="M16.8 13.5V20M13.5 16.8H20"/>',
  rain: '<path d="M7.5 15a4 4 0 0 1-.4-8 5.2 5.2 0 0 1 10-.6A4.3 4.3 0 0 1 17 15z"/><path d="M8.5 18 7.5 20.5M12.5 18l-1 2.5M16.5 18l-1 2.5"/>',
  split: '<path d="M4 4.5h16M4 12h16M4 19.5h16" /><path d="M12 7v2.5M12 14.5V17"/>',
  undo: '<path d="M8 5 4 9l4 4"/><path d="M4.5 9H14a5.5 5.5 0 0 1 0 11H9"/>',
  history: '<path d="M4 12a8 8 0 1 0 2.6-5.9L4 8.5"/><path d="M4 4v4.5h4.5"/><path d="M12 8v4.5l3 1.8"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
  answer: '<path d="M4 6h16M4 18h10"/><rect x="3.5" y="9.5" width="17" height="5" rx="1.5"/><path d="M6.5 12h8"/>',
  sheet: '<path d="M6 3h8.5L19 7.5V21H6z"/><path d="M14.5 3v4.5H19"/><path d="M9 11h7v6.5H9zM9 14.25h7M12.5 11v6.5"/>',
  filedxf: '<path d="M6 3h8.5L19 7.5V21H6z"/><path d="M14.5 3v4.5H19"/><path d="M9 17.5V11l6.5 6.5z"/>',
  filepdf: '<path d="M6 3h8.5L19 7.5V21H6z"/><path d="M14.5 3v4.5H19"/><path d="M9 11.5h7M9 14.5h7M9 17.5h4"/>',
  print: '<path d="M7 9.5v-6h10v6"/><path d="M7 16.5H3.5v-7h17v7H17"/><path d="M7 13.5h10v7H7z"/>',
}
// emoji lama → nama ikon
const E = {
  "🏠": "home", "🛢️": "tank", "🛢": "pit", "📍": "pile", "⚗️": "vessel", "⚙️": "pump", "⚡": "trafo", "📁": "project", "🧱": "soil", "✅": "check", "⬇️": "loads",
  "🔩": "bolt", "🏗️": "found", "🏗": "found", "🧩": "group", "🔗": "link", "🧊": "block", "🔎": "search", "🧮": "calc", "📈": "chart", "🌐": "seismic", "📉": "settle",
  "📑": "report", "🧾": "report", "📋": "list", "🔬": "search", "✍️": "edit", "🧭": "compass", "📐": "ruler", "📊": "chart", "🌬️": "wind", "🏢": "building",
  "🗄️": "cabinet", "🗄": "cabinet", "🚪": "door", "💡": "bulb", "🔥": "flame", "🖨": "print", "🖨️": "print", "🔍": "search", "⚙": "pump", "⚡️": "trafo", "🌧": "rain",
}
const SVG = (n, cls) => `<svg class="ico${cls ? " " + cls : ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`
export const icoName = (x) => (P[x] ? x : E[x] || null)
export const icoHTML = (x, cls) => { const n = icoName(x); return n ? SVG(n, cls) : String(x ?? "") }
export function ico(x, cls) {
  const s = document.createElement("span")
  s.className = "icw"
  const n = icoName(x)
  if (n) s.innerHTML = SVG(n, cls)
  else s.textContent = x ?? ""
  return s
}
// tanda di awal/tengah teks antarmuka (★ ⚠︎ ✓ ✕ …) digambar sebagai ikon garis dari set yang sama; sisanya tetap teks biasa.
// Bintang dan segitiga membawa arti, jadi keduanya punya nama untuk pembaca layar.
const MARK = { "★": "star", "⚠": "warn", "✓": "tick", "✕": "close", "✎": "edit", "⧉": "copy", "⇅": "sort", "⊟": "merge", "⊞": "addmany", "◎": "target", "📋": "paste", "▸": "chevR", "↺": "reset", "＋": "plus" }
const MARK_RE = /([★⚠✓✕✎⧉⇅⊟⊞◎▸＋]|↺ (?=[A-Z])|📋)\uFE0E?\uFE0F?\s?/u
const MARK_SAY = { star: ["bintang", "star"], warn: ["perhatian", "warning"] }
export function mark(node, txt) {
  const t = String(txt)
  if (node.tagName === "OPTION" || !MARK_RE.test(t)) { node.textContent = t; return node }
  node.textContent = ""
  t.split(new RegExp(MARK_RE.source, "gu")).forEach((x, i) => {
    if (i % 2 === 0) { if (x) node.append(document.createTextNode(x)); return }
    const n = MARK[x.trim()], w = ico(n), say = MARK_SAY[n]
    w.classList.add("mk")
    if (say) { w.setAttribute("role", "img"); w.setAttribute("aria-label", say[document.documentElement.lang === "en" ? 1 : 0]) }
    node.append(w)
  })
  return node
}
export const setLabel = mark                                         // nama yang dipakai tombol berlabel simbol
// nama aksesibel (VoiceOver) untuk kontrol di tabel isian yang belum bernama: "<judul kolom> · <baris>";
// baris dikenali dari sel pertama yang berisi teks atau nilai (bukan kotak centang), cadangannya nomor urut
export function nameCells(tb, del = "Hapus") {
  const rows = [...tb.rows]
  if (rows.length < 2) return tb
  const heads = [...rows[0].cells].map((c) => c.textContent.trim())
  rows.slice(1).forEach((tr, i) => {
    let tag = ""
    for (const td of tr.cells) {
      const c = td.querySelector("input:not([type=checkbox]), select")
      tag = (c ? (c.tagName === "SELECT" ? (c.selectedOptions[0] || {}).textContent || c.value : c.value) : td.querySelector("button") ? "" : td.textContent).trim()
      if (tag) break
    }
    tag = (tag || String(i + 1)).slice(0, 40)
    ;[...tr.cells].forEach((td, j) => { if (heads[j]) td.dataset.lab = heads[j] })
    ;[...tr.cells].forEach((td, j) => td.querySelectorAll("input, select, button").forEach((c) => {
      if (c.getAttribute("aria-label")) return
      const h = heads[j] || "", own = c.labels && c.labels.length ? c.labels[0].textContent.trim() : ""
      c.setAttribute("aria-label", c.tagName === "BUTTON" && !h ? `${c.title || del} ${tag}` : `${own ? `${h} ${own}`.trim() : h || c.title || ""} · ${tag}`)
    }))
  })
  return tb
}
// ikon modul Desain (dipakai kartu, tab modul, dashboard)
export const MOD_ICO = { tiang: "pile", tangki: "tank", vessel: "vessel", dinamis: "pump", trafo: "trafo", pole: "pole", pipesup: "pipesup", gedung: "building", rangka: "frame", sambungan: "bolt", angin: "wind", galian: "earth", dinding: "retwall", tanggul: "bund", jalan: "road", drainase: "drain" }
