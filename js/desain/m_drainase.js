// Modul halaman: Drainase permukaan — jaringan saluran terbuka (trapesium / persegi), metode rasional + Manning.
// Rumus di js/desain/drainase.js (fungsi murni). Contoh bawaan = jaringan lembar "Drainase (Tra)" pada Drainase_Calculation.xlsx.
import { L, nf, chk } from "./core.js"
import { el, sv, parseNum, fmtIn } from "./ui.js"
import { analyzeDrain, MATS, section, manning, normalDepth, sizeOptions, G } from "./drainase.js"
import { root, T, dim, path, palette, scaled } from "./draw.js"
import { mtoBag } from "./mto.js"
import { fig3d } from "./view3d.js"
import { nameCells } from "../icons.js"
import { drain3d } from "./model3d.js"

export const id = "drainase"
export const icon = "🌧"
export const title = () => L("Drainase Permukaan", "Surface Drainage")
export const blurb = () => L("Jaringan saluran terbuka trapesium/persegi: debit rasional (Kirpich, Mononobe), akumulasi debit sepanjang ruas, kapasitas Manning, kecepatan, Froude, jagaan, elevasi dasar.", "Open-channel network, trapezoid/rectangular: rational runoff (Kirpich, Mononobe), flow accumulation along segments, Manning capacity, velocity, Froude, freeboard, invert levels.")
export const codes = "Rasional · Kirpich · Mononobe · Manning · SNI 2415:2016 · Pd. T-02-2006-B"
export const noCombos = true

const MAT_LAB = () => ({ concrete: L("Beton (n 0,014)", "Concrete (n 0.014)"), rock: L("Pasangan batu (n 0,029)", "Rock lining (n 0.029)"), cmp: "CMP (n 0,025)", soil: L("Tanah (n 0,025)", "Earth (n 0.025)") })
const MAT_SHORT = () => ({ concrete: L("Beton", "Concrete"), rock: L("Ps. batu", "Rock"), cmp: "CMP", soil: L("Tanah", "Earth") })
// contoh bawaan: 21 ruas dari lembar Excel (luas tangkapan m², L lahan & beda tinggi lahan dari kolom El. Ground level)
const EX = [
  ["A1", "A3", 427.01, 50.5, 0.03, 49.3, 0.001, 0.3, 0.3, 0.5], ["A3", "A4", 0, 0, 0, 4.2, 0.001, 0.3, 0.3, 0.5], ["A2", "A4", 432.85, 50.8, 0.03, 23.1, 0.001, 0.3, 0.3, 0.5],
  ["A4", "D1", 67.91, 5, 0.02, 5.54, 0.001, 0.3, 0.3, 0.5], ["B1", "B3", 305, 25, 0.03, 14.3, 0.001, 0.3, 0.3, 0.5], ["B2", "B3", 305, 25, 0.03, 29.2, 0.001, 0.3, 0.3, 0.5],
  ["B3", "D0", 158.29, 30, 0.03, 19, 0.001, 0.3, 0.3, 0.5], ["D0", "D1", 38, 5, 0.02, 5.69, 0.0015, 0.3, 0.3, 0.5], ["C1", "C3", 467.76, 36, 0.03, 24.8, 0.0005, 0.3, 0.3, 0.5],
  ["C2", "C3", 374.2, 36.5, 0.03, 24.8, 0.0005, 0.3, 0.3, 0.5], ["C3", "D0", 165.45, 28.3, 0.03, 25.16, 0.001, 0.3, 0.3, 0.5], ["E1", "E3", 226, 17, 0.03, 30.8, 0.0005, 0.3, 0.3, 0.5],
  ["E2", "E3", 226, 17, 0.03, 30.8, 0.0005, 0.3, 0.3, 0.5], ["E3", "D5", 126, 17, 0.03, 7.3, 0.001, 0.3, 0.3, 0.5], ["D4", "D5", 843, 249, 0.05, 141.59, 0.001, 0.3, 0.3, 0.5],
  ["D1", "D2", 1369.6, 253.3, 0.05, 92.8, 0.001, 0.3, 0.8, 1], ["D2", "D3", 0, 0, 0, 18.6, 0.001, 0.3, 0.8, 1], ["D3", "D6", 1111, 249.8, 0.05, 129.06, 0.001, 0.3, 0.8, 1],
  ["D5", "D6", 432, 245, 0.05, 130.06, 0.001, 0.3, 0.8, 1], ["D6", "D7", 0, 0, 0, 7, 0.001, 0.3, 0.8, 1], ["D7", "OUT", 843.44, 230, 0.05, 141.58, 0.001, 0.3, 0.8, 1],
]
export const exampleSegs = () => EX.map(([id, to, A, Lca, dH, Ld, S, b, H, m]) => ({ id, to, A, C: A > 0 ? 0.77 : 0, Lca, dH, L: Ld, S, b, H, m, mat: "concrete", top: 0 }))
export function defaults() {
  return { soilSrc: "manual", R24: 342.7, fos: 1.25, acc: "rational", tcMin: 5, W: 0.2, vmin: 0.6, frMax: 0.55, tl: 0.15, segs: exampleSegs() }
}

// ---------------------------------------------------------------- editor jaringan ruas
const COLS = () => [
  ["id", L("Node hulu", "From node"), "t"], ["to", L("Node hilir", "To node"), "t"], ["A", L("Luas tangkapan A (m²)", "Catchment A (m²)"), 0, 1e7], ["C", L("Koef. limpasan C", "Runoff coeff. C"), 0, 1],
  ["Lca", L("L lahan (m)", "Overland L (m)"), 0, 5000], ["dH", L("Beda tinggi lahan (m)", "Overland fall (m)"), 0, 500], ["L", L("L saluran (m)", "Channel L (m)"), 0.1, 5000],
  ["S", L("Kemiringan dasar S (m/m)", "Bed slope S (m/m)"), 0.00005, 0.2], ["b", L("Lebar dasar b (m)", "Bottom width b (m)"), 0, 20], ["H", L("Tinggi saluran H (m)", "Channel depth H (m)"), 0.1, 10],
  ["m", L("Dinding 1 : m", "Side slope 1 : m"), 0, 4], ["mat", L("Bahan", "Lining"), "s"], ["top", L("El. atas hulu (m)", "Top elev. u/s (m)"), -1e4, 1e4],
]
function segEditor(st, onChange) {
  const box = el("div", "dz-tbl-wrap")
  const draw = () => {
    box.textContent = ""
    const tb = el("table", "dz-edit dz-drn"), hd = el("tr")
    ;[...COLS().map((c) => c[1]), ""].forEach((h) => hd.append(el("th", null, h)))
    tb.append(hd)
    st.segs.forEach((s, i) => {
      const tr = el("tr")
      COLS().forEach(([k, , lo, hi]) => {
        const td = el("td")
        if (lo === "s") {
          const sel = el("select"); Object.entries(MAT_SHORT()).forEach(([v, t]) => { const o = el("option", null, t); o.value = v; if (s.mat === v) o.selected = true; sel.append(o) })
          sel.onchange = () => { s.mat = sel.value; onChange(false) }
          sel.setAttribute("aria-label", `${L("Bahan ruas", "Segment lining")} ${s.id}`); td.append(sel)
        } else {
          const inp = el("input"); inp.type = "text"; inp.autocomplete = "off"
          inp.setAttribute("aria-label", `${COLS().find((c) => c[0] === k)[1]} · ${s.id || i + 1}`)
          if (lo === "t") {
            inp.value = s[k] ?? ""; inp.maxLength = 24; inp.className = "dz-idin"
            inp.oninput = () => { s[k] = inp.value.trim(); onChange(false) }
          } else {
            inp.inputMode = lo < 0 ? "text" : "decimal"; inp.value = fmtIn(s[k])
            inp.oninput = () => { const v = parseNum(inp.value), ok = !isNaN(v) && v >= lo && v <= hi; inp.classList.toggle("bad", !ok); if (ok) { s[k] = v; onChange(false) } }
            inp.onchange = () => { inp.value = fmtIn(s[k]); inp.classList.remove("bad") }
          }
          td.append(inp)
        }
        tr.append(td)
      })
      const del = el("button", "dz-x", "✕"); del.type = "button"; del.title = L("Hapus ruas", "Remove segment"); del.disabled = st.segs.length <= 1
      del.onclick = () => { st.segs.splice(i, 1); draw(); onChange(false) }
      const td = el("td"); td.append(del); tr.append(td)
      tb.append(tr)
    })
    box.append(nameCells(tb, L("Hapus", "Remove")))
    const bar = el("div", "dz-drn-bar")
    const add = el("button", "dz-add", L("＋ Tambah ruas", "＋ Add segment")); add.type = "button"; add.disabled = st.segs.length >= 200
    add.onclick = () => { const last = st.segs[st.segs.length - 1] || exampleSegs()[0]; let k = st.segs.length + 1; while (st.segs.some((x) => x.id === `N${k}`)) k++; st.segs.push({ ...last, id: `N${k}`, to: last.to }); draw(); onChange(false) }
    const ex = el("button", "dz-add", L("Muat contoh lembar Excel", "Load the spreadsheet example")); ex.type = "button"
    ex.onclick = () => { st.segs = exampleSegs(); draw(); onChange(false) }
    bar.append(add, ex)
    box.append(bar, el("p", "dz-note", L("Satu baris = satu ruas saluran dari node hulu ke node hilir. Debit ruas mengumpulkan semua ruas yang node hilirnya sama dengan node hulu ruas ini. Ruas tanpa daerah tangkapan sendiri: isi A = 0. Saluran persegi: m = 0. El. atas hulu dipakai untuk elevasi dasar (hulu = atas − H, lalu turun L·S).",
      "One row = one channel segment from an upstream node to a downstream node. A segment collects every segment whose downstream node equals its upstream node. Segments without their own catchment: A = 0. Rectangular channel: m = 0. Top elevation u/s sets the inverts (u/s = top − H, then falls L·S).")))
  }
  draw()
  return box
}

export function form(s) {
  return [
    { id: "rain", icon: "🌧", t: L("Hujan & metode debit", "Rainfall & runoff method"), fields: [
      { k: "R24", lab: L("Curah hujan harian maks. R24", "Max. daily rainfall R24"), u: "mm", lo: 10, hi: 1500, help: L("Hujan rencana 24 jam pada periode ulang yang disyaratkan (lembar Excel: Rmax 342,7 mm).", "24-hour design rainfall at the required return period (spreadsheet: Rmax 342.7 mm).") },
      { k: "fos", lab: L("Faktor keamanan debit FoS", "Flow safety factor FoS"), u: "", lo: 1, hi: 2 },
      { k: "tcMin", lab: L("Waktu konsentrasi minimum", "Minimum time of concentration"), u: L("menit", "min"), lo: 0, hi: 60, help: L("tc sangat pendek membuat intensitas Mononobe tak wajar; 5 menit umum dipakai. 0 = tanpa batas (seperti lembar Excel).", "A very short tc gives unrealistic Mononobe intensity; 5 minutes is common. 0 = no floor (as the spreadsheet).") },
      { k: "acc", type: "seg", lab: L("Akumulasi debit di jaringan", "Flow accumulation in the network"), wide: true, opts: { rational: L("Rasional ΣC·A + cek luas parsial", "Rational ΣC·A + partial-area check"), sum: L("Jumlah debit puncak (cara lembar Excel)", "Sum of peaks (spreadsheet method)") } },
    ] },
    { id: "crit", icon: "✅", t: L("Kriteria saluran", "Channel criteria"), fields: [
      { k: "W", lab: L("Tinggi jagaan (freeboard) W", "Freeboard W"), u: "m", lo: 0, hi: 2, help: L("Kapasitas dihitung pada kedalaman air y = H − W.", "Capacity is taken at water depth y = H − W.") },
      { k: "vmin", lab: L("Kecepatan minimum (swa-bersih)", "Minimum velocity (self-cleansing)"), u: "m/s", lo: 0, hi: 3 },
      { k: "frMax", lab: L("Bilangan Froude maks.", "Max. Froude number"), u: "", lo: 0.2, hi: 1.5, help: L("Lembar Excel memakai Fr ≤ 0,55. Aliran subkritis Fr < 1; hindari 0,8–1,2 (tidak stabil).", "The spreadsheet uses Fr ≤ 0.55. Subcritical flow Fr < 1; avoid 0.8–1.2 (unstable).") },
      { k: "tl", lab: L("Tebal dinding/lantai saluran (MTO)", "Lining thickness (MTO)"), u: "m", lo: 0.05, hi: 0.5 },
    ] },
    { id: "net", icon: "🧭", t: L("Jaringan ruas saluran", "Channel segment network"), fields: [{ type: "custom", render: (st, oc) => segEditor(st, oc) }] },
  ]
}

// ---------------------------------------------------------------- gambar
const okCol = (r, P) => (r.bad ? P.bad : P.ok)
// teks bertepi warna latar supaya tetap terbaca di atas garis
const halo = (s, x, y, txt, P, o = {}) => s.append(sv("text", { x, y, fill: o.c || P.ink, "font-size": ((o.fs || 10.5) * 1.18).toFixed(1), "font-weight": o.b ? 700 : 400, "text-anchor": o.a || "middle", "font-family": "Helvetica, Arial, sans-serif", stroke: P.bg, "stroke-width": 4, "stroke-linejoin": "round", "paint-order": "stroke" }, txt))
// skema jaringan: node hulu tiap ruas di kolom kedalaman (jumlah ruas dari hulu terjauh), muara di kanan
function netDraw(res, P) {
  const rows = res.rows, depth = new Array(rows.length).fill(0), yOf = new Array(rows.length).fill(0)
  for (const i of res.order) depth[i] = rows[i].ups.length ? 1 + Math.max(...rows[i].ups.map((u) => depth[u])) : 0
  let next = 0
  const place = (i) => { const u = rows[i].ups; yOf[i] = u.length ? u.map(place).reduce((a, b) => a + b, 0) / u.length : next++; return yOf[i] }
  res.outlets.forEach((o) => place(o.i))
  const nCol = Math.max(...depth) + 2, nRow = Math.max(next, 1), W = 960, H = Math.max(260, 110 + nRow * 52)
  const s = root(W, H, P, L("Skema jaringan saluran drainase", "Drainage channel network schematic"))
  const X = (d) => 50 + d * ((W - 130) / Math.max(nCol - 1, 1)), Y = (y) => 70 + y * ((H - 110) / Math.max(nRow - 1, 1))
  const qMax = Math.max(...rows.map((r) => r.Q), 1e-9)
  T(s, 24, 34, L("Skema jaringan — tebal garis ∝ debit, merah = ruas tidak memenuhi", "Network schematic — line weight ∝ flow, red = failing segment"), { c: P.ink, fs: 13, b: true })
  rows.forEach((r) => {
    const x1 = X(depth[r.i]), y1 = Y(yOf[r.i]), dn = rows.find((q) => String(q.s.id).trim() === String(r.s.to).trim())
    const x2 = dn ? X(depth[dn.i]) : X(depth[r.i] + 1), y2 = dn ? Y(yOf[dn.i]) : y1
    const g = sv("g", { class: "dz-fade" })
    g.append(sv("line", { x1, y1, x2: x2 - 9, y2, stroke: okCol(r, P), "stroke-width": (1.6 + 6 * r.Q / qMax).toFixed(1), "stroke-linecap": "round", opacity: 0.85 }))
    s.append(g)
    const lx = x1 + (x2 - x1) * 0.42, ly = y1 + (y2 - y1) * 0.42
    halo(s, lx, ly - 7, `${nf(r.Q * 1000, 0)} L/s`, P, { c: r.bad ? P.bad : P.ink, b: true })
    halo(s, lx, ly + 15, `${nf(r.s.b, 2)}×${nf(r.s.H, 2)}${r.s.m ? "" : " ▭"}`, P, { c: P.mut })
    if (!dn) { s.append(sv("rect", { x: x2 - 8, y: y2 - 8, width: 16, height: 16, fill: P.water, stroke: P.ink, "stroke-width": 1.2 })); halo(s, x2, y2 - 14, String(r.s.to), P, { c: P.ink, b: true, fs: 11.5 }) }
  })
  rows.forEach((r) => {
    const x = X(depth[r.i]), y = Y(yOf[r.i])
    s.append(sv("circle", { cx: x, cy: y, r: 7, fill: r.Aloc > 0 ? P.liqT : P.bg, stroke: okCol(r, P), "stroke-width": 2.2 }))
    halo(s, x, y - 13, String(r.s.id), P, { c: P.ink, b: true, fs: 11.5 })
  })
  return s
}
// potongan melintang ruas: dinding/lantai, muka air debit rencana, batas jagaan
function xsDraw(r, I, P) {
  const W = 960, H = 470, s = root(W, H, P, L("Potongan melintang saluran", "Channel cross-section")), sg = r.s, t = I.tl
  const Bt = sg.b + 2 * sg.m * sg.H + 2 * t, k = Math.min(400 / Math.max(Bt, 0.3), 290 / (sg.H + t)), cx = 320, yTop = 110, Y = (y) => yTop + (sg.H - y) * k, X = (x) => cx + x * k
  scaled(s, k)
  T(s, 24, 34, `${L("Ruas", "Segment")} ${sg.id} → ${sg.to} · ${MAT_SHORT()[sg.mat] || sg.mat} · n ${nf(r.n, 3)}`, { c: P.ink, fs: 13, b: true })
  const hb = sg.b / 2, top = hb + sg.m * sg.H
  // tanah & lapisan
  s.append(sv("rect", { x: 20, y: yTop, width: W - 40, height: H - yTop - 30, fill: P.fillS, opacity: 0.35 }))
  const outer = `M${X(-top - t * 1.2 - 0.4)},${Y(sg.H)} L${X(-top - t)},${Y(sg.H)} L${X(-hb - t)},${Y(-t)} L${X(hb + t)},${Y(-t)} L${X(top + t)},${Y(sg.H)} L${X(top + t * 1.2 + 0.4)},${Y(sg.H)}`
  path(s, outer, { stroke: P.ink, "stroke-width": 1.2 })
  const lin = sv("path", { d: `M${X(-top - t)},${Y(sg.H)} L${X(-hb - t)},${Y(-t)} L${X(hb + t)},${Y(-t)} L${X(top + t)},${Y(sg.H)} L${X(top)},${Y(sg.H)} L${X(hb)},${Y(0)} L${X(-hb)},${Y(0)} L${X(-top)},${Y(sg.H)} Z`, fill: s.hatch, stroke: P.ink, "stroke-width": 1.6 })
  s.append(sv("path", { d: lin.getAttribute("d"), fill: P.conc }))
  s.append(lin)
  // muka air debit puncak (yn) & kedalaman rencana (H − W)
  const yw = Math.min(r.yn, sg.H), tw = hb + sg.m * yw
  s.append(sv("path", { d: `M${X(-tw)},${Y(yw)} L${X(-hb)},${Y(0)} L${X(hb)},${Y(0)} L${X(tw)},${Y(yw)} Z`, fill: P.water, opacity: 0.45, class: "dz-fade" }))
  path(s, `M${X(-tw)},${Y(yw)} L${X(tw)},${Y(yw)}`, { stroke: P.water, "stroke-width": 2.2 })
  const yd = r.hd, td = hb + sg.m * yd
  path(s, `M${X(-td - 0.05)},${Y(yd)} L${X(td + 0.05)},${Y(yd)}`, { stroke: P.acc, "stroke-width": 1.6, "stroke-dasharray": "7 5" })
  halo(s, X(top + t) + 10, Y(yd) + 4, `${L("rencana", "design")} y = H − W = ${nf(yd, 2)} m`, P, { c: P.acc, fs: 11.5, a: "start" })
  T(s, X(-top - t), Y(sg.H) - 48, `${L("muka air", "water")} yn = ${nf(r.yn, 3)} m${r.yn > sg.H ? " — " + L("MELUAP", "OVERTOPS") : ""}`, { c: r.yn > yd ? P.bad : P.water, fs: 11.5, b: true })
  // ukuran
  dim(s, X(-hb), Y(0) + 34 + t * k, X(hb), Y(0) + 34 + t * k, `b = ${nf(sg.b, 2)} m`, P)
  dim(s, X(-top), Y(sg.H) - 22, X(top), Y(sg.H) - 22, `T = ${nf(sg.b + 2 * sg.m * sg.H, 2)} m`, P)
  dim(s, X(-top - t) - 30, Y(sg.H), X(-top - t) - 30, Y(0), "", P, 0, true)
  T(s, X(-top - t) - 40, (Y(sg.H) + Y(0)) / 2 + 4, `H = ${nf(sg.H, 2)} m`, { c: P.mut, fs: 12, a: "end" })
  if (sg.m > 0) halo(s, X((top + hb) / 2) + 18, (Y(sg.H) + Y(0)) / 2, `1 : ${nf(sg.m, 2)}`, P, { c: P.mut, fs: 12, a: "start" })
  // ringkasan
  const lines = [[L("Q puncak", "Peak Q"), `${nf(r.Q, 4)} m³/s`], ["Q·FoS", `${nf(r.Qd, 4)} m³/s`], [L("Qo (y = H − W)", "Qo (y = H − W)"), `${nf(r.Qo, 4)} m³/s`], ["UR", nf(r.ur, 3)], ["V", `${nf(r.V, 2)} m/s`], ["Fr", nf(r.Fr, 2)]]
  lines.forEach(([a, b], j) => { T(s, W - 230, 150 + j * 26, a, { c: P.mut, fs: 12 }); T(s, W - 30, 150 + j * 26, b, { c: P.ink, fs: 12, b: true, a: "end" }) })
  return s
}
// profil memanjang jalur utama: dari muara dengan debit terbesar ke hulu mengikuti tc terpanjang
function profDraw(res, P) {
  const rows = res.rows, out = res.outlets.reduce((a, b) => (b.Q > a.Q ? b : a), res.outlets[0])
  const pathR = []; let cur = out
  while (cur) { pathR.unshift(cur); const u = cur.ups.map((j) => rows[j]); cur = u.length ? u.reduce((a, b) => (b.tc > a.tc ? b : a)) : null }
  const W = 960, H = 440, s = root(W, H, P, L("Profil memanjang jalur utama", "Main line long section"))
  const Ltot = pathR.reduce((a, r) => a + r.s.L, 0), zs = pathR.flatMap((r) => [r.invUp, r.invDn, r.invUp + r.s.H, r.invDn + r.s.H])
  const z0 = Math.min(...zs), z1 = Math.max(...zs), kx = (W - 140) / Math.max(Ltot, 1), kz = (H - 170) / Math.max(z1 - z0, 0.2)
  const X = (c) => 70 + c * kx, Z = (z) => H - 70 - (z - z0) * kz
  T(s, 24, 34, `${L("Profil memanjang", "Long section")}: ${pathR.map((r) => r.s.id).join(" → ")} → ${out.s.to}`, { c: P.ink, fs: 13, b: true })
  let c = 0, lastLab = -1e9, nLab = 0
  pathR.forEach((r) => {
    const a = X(c), b = X(c + r.s.L), col = r.bad ? P.bad : P.ink
    s.append(sv("path", { d: `M${a},${Z(r.invUp)} L${b},${Z(r.invDn)} L${b},${Z(r.invDn + Math.min(r.yn, r.s.H))} L${a},${Z(r.invUp + Math.min(r.yn, r.s.H))} Z`, fill: P.water, opacity: 0.35, class: "dz-fade" }))
    path(s, `M${a},${Z(r.invUp)} L${b},${Z(r.invDn)}`, { stroke: col, "stroke-width": 2.4 })
    path(s, `M${a},${Z(r.invUp + r.s.H)} L${b},${Z(r.invDn + r.s.H)}`, { stroke: P.mut, "stroke-width": 1.2, "stroke-dasharray": "6 5" })
    s.append(sv("line", { x1: a, y1: Z(r.invUp) + 4, x2: a, y2: H - 52, stroke: P.line, "stroke-width": 1 }))
    if (a - lastLab >= 74) { T(s, a + 4, H - 38 - (nLab++ % 2) * 14, `${r.s.id} · ${nf(r.invUp, 3)}`, { c: P.mut, fs: 10.5 }); lastLab = a }
    if (b - a >= 56) halo(s, (a + b) / 2, Z(Math.max(r.invUp, r.invDn) + r.s.H) - 10, `S ${nf(r.s.S * 1000, 1)}‰`, P, { c: P.mut })
    c += r.s.L
  })
  T(s, X(Ltot), H - 38, `${out.s.to} · ${nf(out.invDn, 3)}`, { c: P.ink, fs: 10.5, a: "end", b: true })
  T(s, 70, 60, L("garis tebal = dasar saluran · putus-putus = bibir saluran · biru = muka air debit puncak · angka = elevasi dasar (m)", "thick = invert · dashed = channel top · blue = peak-flow water · numbers = invert elevation (m)"), { c: P.mut, fs: 11 })
  return s
}

// ---------------------------------------------------------------- hitung
export function run(s, ctx) {
  const I = { ...s, segs: (s.segs || []).map((x) => ({ ...x, id: String(x.id ?? "").trim(), to: String(x.to ?? "").trim() })) }
  if (!I.segs.length) throw new Error(L("Belum ada ruas saluran.", "No channel segments yet."))
  I.segs.forEach((x, i) => { if (!x.id) throw new Error(L(`Ruas baris ${i + 1}: node hulu kosong.`, `Segment row ${i + 1}: upstream node is empty.`)); if (!(x.b + x.m > 0)) throw new Error(L(`Ruas ${x.id}: b dan m tidak boleh keduanya nol.`, `Segment ${x.id}: b and m cannot both be zero.`)); if (!(x.H > I.W)) throw new Error(L(`Ruas ${x.id}: tinggi H harus lebih besar dari jagaan W.`, `Segment ${x.id}: depth H must exceed freeboard W.`)) })
  const res = analyzeDrain(I), checks = []
  for (const r of res.rows) {
    const sg = r.s, grp = `${L("Ruas", "Segment")} ${sg.id} → ${sg.to}`
    const c1 = chk(grp, L("Kapasitas Q·FoS ≤ Qo (Manning, y = H − W)", "Capacity Q·FoS ≤ Qo (Manning, y = H − W)"), "Manning", r.Qd, r.Qo, "m³/s", { d: 4 })
    const c2 = chk(grp, L("Kecepatan ≥ minimum (swa-bersih)", "Velocity ≥ minimum (self-cleansing)"), L("kriteria proyek / RTS", "project criteria / RTS"), r.V, I.vmin, "m/s", { mode: "ge", d: 2, info: !(r.Q > 0) })
    const c3 = chk(grp, `${L("Kecepatan ≤ maksimum", "Velocity ≤ maximum")} (${MAT_SHORT()[sg.mat] || sg.mat})`, L("anti-gerus bahan saluran", "lining scour limit"), r.V, r.vmax, "m/s", { d: 2 })
    const c4 = chk(grp, L("Froude Fr = V/√(g·D) ≤ Fr maks.", "Froude Fr = V/√(g·D) ≤ max Fr"), L("aliran subkritis stabil", "stable subcritical flow"), r.Fr, I.frMax, "", { d: 2 })
    checks.push(c1, c2, c3, c4)
    r.bad = [c1, c2, c3, c4].some((c) => !c.ok && !c.info); r.badCap = !c1.ok
  }
  const rows = res.rows, gov = rows.reduce((a, b) => (b.ur > a.ur ? b : a), rows[0]), outMax = res.outlets.reduce((a, b) => (b.Q > a.Q ? b : a), res.outlets[0])
  const nBad = rows.filter((r) => r.bad).length, Ltot = rows.reduce((a, r) => a + r.s.L, 0), Atot = rows.reduce((a, r) => a + r.Aloc, 0)
  const metrics = [
    { lab: L("Debit muara terbesar", "Largest outlet flow"), val: outMax.Q, d: 3, unit: "m³/s" }, { lab: L("Q·FoS di muara", "Q·FoS at outlet"), val: outMax.Qd, d: 3, unit: "m³/s" },
    { lab: L("Ruas tidak memenuhi", "Failing segments"), val: `${nBad} / ${rows.length}` }, { lab: L("UR kapasitas maks.", "Max capacity UR"), val: gov.ur, d: 2 },
    { lab: L("Panjang saluran total", "Total channel length"), val: Ltot, d: 1, unit: "m" }, { lab: L("Luas tangkapan total", "Total catchment"), val: Atot / 1e4, d: 3, unit: "ha" },
  ]
  const accTxt = I.acc === "sum" ? L("jumlah debit puncak ruas hulu + debit lokal (cara lembar Excel)", "sum of upstream peak flows + local flow (spreadsheet method)") : L("rasional ΣC·A dengan tc terpanjang + cek luas parsial", "rational ΣC·A with the longest tc + partial-area check")
  const kv = [
    { title: L("Hujan & metode", "Rainfall & method"), rows: [["R24", I.R24, "mm", 1], ["FoS", I.fos, "", 2], [L("tc minimum", "Minimum tc"), I.tcMin, L("menit", "min"), 1], [L("Akumulasi debit", "Flow accumulation"), accTxt]] },
    { title: L("Kriteria saluran", "Channel criteria"), rows: [[L("Jagaan W", "Freeboard W"), I.W, "m", 2], [L("V minimum", "Minimum V"), I.vmin, "m/s", 2], [L("V maksimum (bahan)", "Maximum V (lining)"), Object.entries(MATS).map(([k, v]) => `${MAT_SHORT()[k]} ${nf(v.vmax, 2)}`).join(" · ") + " m/s"], [L("Fr maksimum", "Maximum Fr"), I.frMax, "", 2]] },
    { title: L("Jaringan", "Network"), rows: [[L("Jumlah ruas", "Segments"), String(rows.length)], [L("Muara", "Outlets"), res.outlets.map((o) => o.s.to).join(", ")], [L("Panjang saluran total", "Total channel length"), Ltot, "m", 1], [L("Luas tangkapan total", "Total catchment"), Atot, "m²", 1]] },
  ]
  const sOrd = res.order.map((i) => rows[i])
  const tables = [
    { title: L("Hidrologi per ruas (urut hulu → hilir)", "Hydrology per segment (upstream → downstream)"), cols: [L("Ruas", "Segment"), L("Ke", "To"), "A (m²)", "C", "ΣC·A (m²)", "To (mnt)", "Td (mnt)", "tc (mnt)", "I (mm/jam)", "Q (m³/s)", "Q·FoS (m³/s)"],
      rows: sOrd.map((r) => [r.s.id, r.s.to, r.Aloc, r.Cloc, r.CA, r.To, r.Td, r.tc, r.I, r.Q, r.Qd]), dec: [null, null, 1, 2, 1, 2, 2, 2, 1, 4, 4], align: ["l", "l", "r", "r", "r", "r", "r", "r", "r", "r", "r"] },
    { title: L("Hidrolika per ruas (Manning)", "Hydraulics per segment (Manning)"), cols: [L("Ruas", "Segment"), "b (m)", "H (m)", "m", "n", "S", "Qo (m³/s)", "UR", "yn (m)", L("Jagaan (m)", "Freeboard (m)"), "V (m/s)", "Fr", "Status"],
      rows: sOrd.map((r) => ({ cells: [r.s.id, r.s.b, r.s.H, r.s.m, r.n, r.s.S, r.Qo, r.ur, r.yn, r.fb, r.V, r.Fr, r.bad ? "NOT OK" : "OK"], cls: r.bad ? "bad" : "" })), dec: [null, 2, 2, 2, 3, 4, 4, 2, 3, 3, 2, 2, null], align: ["l", "r", "r", "r", "r", "r", "r", "r", "r", "r", "r", "r", "l"] },
    { title: L("Elevasi dasar saluran", "Channel invert levels"), cols: [L("Ruas", "Segment"), "L (m)", "S", L("El. atas hulu", "Top u/s"), L("Dasar hulu", "Invert u/s"), L("Dasar hilir", "Invert d/s"), L("Kedalaman hulu", "Depth u/s")],
      rows: sOrd.map((r) => [r.s.id, r.s.L, r.s.S, r.s.top || 0, r.invUp, r.invDn, r.depthUp]), dec: [null, 2, 4, 3, 3, 3, 3], align: ["l", "r", "r", "r", "r", "r", "r"] },
  ]
  const g = gov, sg = g.s, sec = section(sg.b, sg.m, g.hd), sqS = Math.sqrt(sg.S)
  const steps = [{ h: `${L("Ruas penentu", "Governing segment")} ${sg.id} → ${sg.to}: ${L("hidrologi", "hydrology")}`, rows: [
    ...(g.Aloc > 0 ? [[L("Kemiringan lahan", "Overland slope"), "S₀ = Δh / L", `${nf(sg.dH, 3)} / ${nf(sg.Lca, 2)}`, nf(g.Sca, 5)],
      ["To (Kirpich)", "0,01947·L^0,77·S₀^−0,385", `0,01947·${nf(sg.Lca, 2)}^0,77·${nf(g.ScaUsed, 5)}^−0,385`, `${nf(g.To, 2)} ${L("menit", "min")}`]] : []),
    ["Td", "L / (60·V)", `${nf(sg.L, 2)} / (60·${nf(g.V, 3)})`, `${nf(g.Td, 2)} ${L("menit", "min")}`],
    ["tc", I.acc === "sum" ? "To + Td" : L("Ti penentu (maks. Q)", "governing Ti (max Q)"), I.tcMin > 0 ? `≥ ${nf(I.tcMin, 1)}` : "", `${nf(g.tc, 2)} ${L("menit", "min")}`],
    ["I (Mononobe)", "R24/24·(24/tc)^(2/3)", `${nf(I.R24, 1)}/24·(24/${nf(g.tc / 60, 4)})^(2/3)`, `${nf(g.I, 1)} mm/${L("jam", "h")}`],
    ...(I.acc === "sum" ? [["Q", L("Σ Q hulu + 0,278·C·I·A", "Σ Q upstream + 0.278·C·I·A"), `${nf(g.Q - g.Qloc, 4)} + ${nf(g.Qloc, 4)}`, `${nf(g.Q, 4)} m³/s`]]
      : [["Q", "0,278·I·ΣC·A_eff", `0,278·${nf(g.I, 1)}·${nf(g.CAeff, 1)}/10⁶`, `${nf(g.Q, 4)} m³/s`]]),
    ["Q·FoS", "Q·FoS", `${nf(g.Q, 4)}·${nf(I.fos, 2)}`, `${nf(g.Qd, 4)} m³/s`],
  ] }, { h: `${L("Ruas penentu", "Governing segment")} ${sg.id}: ${L("kapasitas & aliran (Manning)", "capacity & flow (Manning)")}`, rows: [
    [L("Kedalaman rencana", "Design depth"), "y = H − W", `${nf(sg.H, 2)} − ${nf(I.W, 2)}`, `${nf(g.hd, 3)} m`],
    [L("Luas basah", "Flow area"), "A = (b + m·y)·y", `(${nf(sg.b, 2)} + ${nf(sg.m, 2)}·${nf(g.hd, 3)})·${nf(g.hd, 3)}`, `${nf(sec.A, 4)} m²`],
    [L("Keliling basah", "Wetted perimeter"), "P = b + 2·y·√(1 + m²)", `${nf(sg.b, 2)} + 2·${nf(g.hd, 3)}·√(1 + ${nf(sg.m, 2)}²)`, `${nf(sec.P, 4)} m`],
    [L("Jari-jari hidrolis", "Hydraulic radius"), "R = A / P", `${nf(sec.A, 4)} / ${nf(sec.P, 4)}`, `${nf(sec.R, 4)} m`],
    ["Vo", "R^(2/3)·S^(1/2) / n", `${nf(sec.R, 4)}^(2/3)·${nf(sqS, 4)} / ${nf(g.n, 3)}`, `${nf(g.Vo, 3)} m/s`],
    ["Qo", "Vo·A", `${nf(g.Vo, 3)}·${nf(sec.A, 4)}`, `${nf(g.Qo, 4)} m³/s`],
    ["UR", "Q·FoS / Qo", `${nf(g.Qd, 4)} / ${nf(g.Qo, 4)}`, nf(g.ur, 3)],
    [L("Kedalaman normal", "Normal depth"), L("Manning(yn) = Q", "Manning(yn) = Q"), L("bagi dua", "bisection"), `${nf(g.yn, 3)} m`],
    ["V", "Q / A(yn)", `${nf(g.Q, 4)} / ${nf(g.sec.A, 4)}`, `${nf(g.V, 3)} m/s`],
    ["Froude", "V / √(g·A/T)", `${nf(g.V, 3)} / √(${nf(G, 2)}·${nf(g.sec.A, 4)}/${nf(g.sec.T, 3)})`, nf(g.Fr, 3)],
  ] }]
  const notes = [
    L("Debit rasional Q = 0,278·C·I·A (A dalam km²; luas tangkapan dimasukkan dalam m² lalu dibagi 10⁶). To Kirpich dengan panjang & beda tinggi lahan; Td = L saluran / (60·V) dengan V pada kedalaman normal (iterasi).", "Rational Q = 0.278·C·I·A (A in km²; catchment entered in m² then divided by 10⁶). Kirpich To from overland length & fall; Td = channel L / (60·V) with V at normal depth (iterated)."),
    L("Intensitas Mononobe I = R24/24·(24/tc)^(2/3), tc dalam jam. R24 adalah hujan harian maksimum pada periode ulang rencana — tetapkan sesuai RTS / analisis frekuensi hujan.", "Mononobe intensity I = R24/24·(24/tc)^(2/3), tc in hours. R24 is the maximum daily rainfall at the design return period — set it per the RTS / rainfall frequency analysis."),
    L("Penampang trapesium: A = (b + m·y)·y, P = b + 2·y·√(1 + m²), T = b + 2·m·y; saluran persegi = m 0. Kapasitas Qo diambil pada y = H − W sehingga jagaan W selalu tersisa saat debit Q·FoS.", "Trapezoid: A = (b + m·y)·y, P = b + 2·y·√(1 + m²), T = b + 2·m·y; rectangular = m 0. Capacity Qo is taken at y = H − W so freeboard W remains at Q·FoS."),
    L("Froude memakai kedalaman hidrolis D = A/T pada debit puncak. Kecepatan maksimum bawaan per bahan: beton 3,0 · pasangan batu 2,0 · CMP 2,5 · tanah 0,75 m/s — sesuaikan dengan RTS.", "Froude uses hydraulic depth D = A/T at peak flow. Default maximum velocity per lining: concrete 3.0 · rock 2.0 · CMP 2.5 · earth 0.75 m/s — adjust to the RTS."),
    I.acc === "sum" ? L("Akumulasi cara lembar Excel menjumlahkan debit puncak ruas hulu; hasilnya konservatif karena puncak dari daerah berbeda dianggap datang bersamaan.", "The spreadsheet accumulation adds the upstream peak flows; conservative because peaks from different areas are assumed to coincide.")
      : L("Akumulasi rasional: ΣC·A seluruh daerah hulu dengan tc terpanjang, ditambah cek luas parsial (waktu–luas linear) — debit hilir tidak lebih kecil dari puncak daerah hulu yang tc-nya pendek. Ruas tanpa tangkapan sendiri bisa sedikit lebih kecil dari ruas di hulunya karena tc bertambah.", "Rational accumulation: ΣC·A of the whole upstream area at the longest tc, plus a partial-area check (linear time–area) — the downstream flow is not less than the peak of a short-tc upstream area. A segment without its own catchment may be slightly lower than the one upstream because tc grows."),
    L("Elevasi dasar: hulu = El. atas − H, tidak lebih tinggi dari dasar hilir ruas yang masuk; hilir = hulu − L·S. Periksa terhadap muka tanah & elevasi muara pada gambar.", "Inverts: u/s = top elevation − H, never above the d/s invert of an incoming segment; d/s = u/s − L·S. Check against ground and outfall levels on the drawings."),
  ]
  if (rows.some((r) => r.flatCa)) notes.push(L("Beberapa ruas punya beda tinggi lahan 0 — Kirpich memakai kemiringan minimum 0,0001.", "Some segments have zero overland fall — Kirpich uses a minimum slope of 0.0001."))
  const P0 = (m) => palette(m)
  const drawings = [
    { make: (m) => netDraw(res, P0(m)), cap: L("Gambar 1 — Skema jaringan saluran (debit & ukuran tiap ruas)", "Figure 1 — Channel network schematic (flow & size per segment)") },
    { make: (m) => xsDraw(gov, I, P0(m)), cap: `${L("Gambar 2 — Potongan melintang ruas penentu", "Figure 2 — Cross-section of the governing segment")} ${sg.id} → ${sg.to}` },
    { make: (m) => profDraw(res, P0(m)), cap: L("Gambar 3 — Profil memanjang jalur utama ke muara", "Figure 3 — Main line long section to the outlet") },
  ]
  drawings.push(fig3d(() => drain3d(res, I), `${L("Gambar", "Figure")} ${drawings.length + 1} — ${L("Model 3D jaringan saluran: penampang & muka air rencana (merah = tidak memenuhi)", "3D model of the channel network: sections & design water levels (red = failing)")}`, { id: "dr3d", tab: "3D" }))
  // MTO: galian & lapisan saluran (lantai + 2 dinding miring) per bahan
  const mto = mtoBag(), t = I.tl
  let Vc = 0, Vr = 0, Lcmp = 0, Vex = 0, Af = 0
  for (const r of rows) {
    const sg2 = r.s, side = sg2.H * Math.sqrt(1 + sg2.m * sg2.m), Vl = sg2.L * t * (sg2.b + 2 * side), dEx = sg2.H + (sg2.mat === "soil" ? 0 : t)
    Vex += sg2.L * (sg2.b + 2 * (sg2.mat === "soil" ? 0 : t) + sg2.m * dEx) * dEx
    if (sg2.mat === "concrete") { Vc += Vl; Af += sg2.L * 2 * side } else if (sg2.mat === "rock") Vr += Vl; else if (sg2.mat === "cmp") Lcmp += sg2.L
  }
  mto.add("earth", L("Galian saluran", "Channel excavation"), L("penampang trapesium + tebal lapisan", "trapezoid section + lining thickness"), Vex, "m³")
  mto.add("conc", L("Beton saluran (lantai + dinding)", "Channel concrete (floor + walls)"), `${L("tebal", "thickness")} ${nf(t, 2)} m`, Vc, "m³")
  mto.add("form", L("Bekisting dinding saluran (1 muka)", "Channel wall formwork (1 face)"), "", Af, "m²")
  mto.add("misc", L("Pasangan batu saluran", "Channel rock lining"), `${L("tebal", "thickness")} ${nf(t, 2)} m`, Vr, "m³")
  mto.add("misc", L("Saluran CMP", "CMP channel"), "", Lcmp, "m")
  mto.notes.push(L("Volume lapisan = L·t·(b + 2·H·√(1 + m²)); tulangan, sambungan, dan sumuran/inlet tidak termasuk.", "Lining volume = L·t·(b + 2·H·√(1 + m²)); reinforcement, joints, manholes/inlets are excluded."))
  return { mto, title: L("Perhitungan Drainase Permukaan", "Surface Drainage Calculation"), file: "Drainase", sub: `${rows.length} ${L("ruas", "segments")} · Q ${L("muara", "outlet")} ${nf(outMax.Q, 3)} m³/s · R24 ${nf(I.R24, 1)} mm · FoS ${nf(I.fos, 2)} · ${nBad ? `${nBad} ${L("ruas tidak OK", "segments not OK")}` : L("semua ruas OK", "all segments OK")}`,
    refs: codes, metrics, checks, kv, tables, notes, drawings, cases: {}, combos: [], steps, res, govTxt: `${L("Ruas", "Segment")} ${sg.id}` }
}

// ---------------------------------------------------------------- saran: ukuran minimum yang lolos untuk ruas yang gagal
export const sugHint = () => L("mencari ukuran b × H terkecil yang lolos untuk tiap ruas yang gagal (debit dihitung ulang)", "finds the smallest passing b × H for each failing segment (flows recomputed)")
function fitSeg(r, I, keepM) {
  const sg = r.s, m = keepM ? sg.m : 0
  for (const o of sizeOptions(m)) {
    if (o.H <= I.W + 0.05 || o.b + m <= 0) continue
    const cap = manning(o.b, m, o.H - I.W, sg.S, r.n).Q, yn = normalDepth(r.Q, o.b, m, sg.S, r.n), sec = section(o.b, m, yn), V = yn > 0 ? r.Q / sec.A : 0, Fr = yn > 0 ? V / Math.sqrt(G * sec.D) : 0
    if (r.Qd <= cap && V <= r.vmax && Fr <= I.frMax) return { b: o.b, H: o.H, m }
  }
  return null
}
function sizeAll(st, keepM) {
  let segs = st.segs.map((x) => ({ ...x })), runs = 0
  for (let pass = 0; pass < 6; pass++) {
    const res = run({ ...st, segs }, null); runs++
    let changed = false
    for (const r of res.res.rows) {
      if (!r.badCap && !r.bad) continue
      const fit = fitSeg(r, st, keepM), k = segs.findIndex((x) => String(x.id).trim() === r.s.id)
      if (fit && k >= 0 && (fit.b !== segs[k].b || fit.H !== segs[k].H || fit.m !== segs[k].m)) { Object.assign(segs[k], fit); changed = true }
    }
    if (!changed) break
  }
  return { segs, runs }
}
export async function suggest(st) {
  const opts = []
  let runs = 1
  for (const keepM of [true, false]) {
    const { segs, runs: n } = sizeAll(st, keepM); runs += n
    const out = run({ ...st, segs }, null), bad = out.checks.filter((c) => !c.ok && !c.info), urMax = Math.max(...out.res.rows.map((r) => r.ur))
    const ch = segs.map((x, i) => [x, st.segs[i]]).filter(([a, b]) => a.b !== b.b || a.H !== b.H || a.m !== b.m)
    if (!ch.length && keepM) continue
    const exc = (ss) => ss.reduce((a, x) => a + x.L * (x.b + x.m * x.H) * x.H, 0)
    opts.push({ title: keepM ? L("Perbesar ruas yang gagal (kemiringan dinding tetap)", "Enlarge failing segments (same side slope)") : L("Saluran persegi (U-ditch) untuk ruas yang gagal", "Rectangular U-ditch for failing segments"),
      rows: ch.slice(0, 8).map(([a, b]) => [`${a.id}`, `${nf(b.b, 2)}×${nf(b.H, 2)}${b.m ? ` m${nf(b.m, 1)}` : ""} → ${nf(a.b, 2)}×${nf(a.H, 2)}${a.m ? ` m${nf(a.m, 1)}` : ""}`]).concat(ch.length > 8 ? [[L("dan", "and"), `${ch.length - 8} ${L("ruas lain", "more segments")}`]] : []),
      why: L(`${ch.length} ruas diubah. Ukuran dari daftar standar b & H (0,3–2,0 m), luas penampang terkecil yang memenuhi kapasitas, V maks., dan Froude. Kecepatan minimum tidak bisa diperbaiki dengan memperbesar saluran — naikkan kemiringan bila perlu.`, `${ch.length} segments changed. Sizes from standard b & H lists (0.3–2.0 m), smallest section meeting capacity, max V and Froude. Minimum velocity cannot be fixed by enlarging — increase the slope if needed.`),
      ok: !bad.length, nBad: bad.length, urMax, costTxt: `${L("galian", "excavation")} ≈ ${nf(exc(segs), 1)} m³ (${L("semula", "was")} ${nf(exc(st.segs), 1)})`, changes: { segs }, best: false })
  }
  if (opts.length) { const b = opts.reduce((a, o) => (o.nBad < a.nBad ? o : a), opts[0]); b.best = true }
  return { options: opts, runs, sortTxt: L("Opsi dengan pemeriksaan gagal paling sedikit ditandai disarankan.", "The option with the fewest failing checks is marked suggested.") }
}
