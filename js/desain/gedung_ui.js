// Editor formulir modul Gedung Control Room: grid (bentang per as dengan tombol ＋/−/＝ dan contoh cepat), jadwal elemen (kolom, balok, sloof,
// pelat dalam satu tabel) + ukuran awal otomatis, daftar peralatan/panel di lantai (beban terpusat per panel lantai) dan bukaan dinding
// (pintu, jendela, louver) — keduanya dengan denah mini yang langsung berubah saat diketik.
import { L, nf, uFac, uName, uDp, toDisp } from "./core.js"
import { el, sv, parseIn, uLab } from "./ui.js"
import { palette, root, T, R } from "./draw.js"
import { parseSpans, gridN, gridL, bayLab, EQ_KIND, eqLayout, OP_KIND, OP0, openLayout, hasVoid, bpLayout } from "./gedung.js"
import { icoHTML, setLabel, nameCells } from "../icons.js"

const up = (v, r) => Math.ceil(v / r - 1e-9) * r
const cum = (a) => a.reduce((o, v) => (o.push(o[o.length - 1] + v), o), [0])
const sum = (a) => a.reduce((x, v) => x + v, 0)
// angka tampil (satuan tampilan), tanpa nol di belakang
const fv = (vSI, kind, d0 = kind === "m" ? 2 : 0) => { const f = uFac(kind), v = vSI / f; return isFinite(v) ? String(+v.toFixed(d0 + uDp(kind))) : "" }
export const spansTxt = (a) => a.map((v) => String(+(+v).toFixed(3)).replace(".", L(",", "."))).join("; ")

// geometri ringkas dari isian (untuk denah mini & tabel editor) — sama dengan analyzeBuilding
export function geomOf(st) {
  const sx = parseSpans(st.sx), sy = parseSpans(st.sy)
  if (!sx.length) sx.push(4); if (!sy.length) sy.push(4)
  const X = cum(sx), Y = cum(sy), Lx = X[X.length - 1], Ly = Y[Y.length - 1]
  return { sx, sy, X, Y, Lx, Ly, nx: sx.length, ny: sy.length, B1: { b: st.b1b, h: st.b1h }, B2: { b: st.b2b, h: st.b2h }, C: { b: st.cB, h: st.cH }, Hup: Math.max(st.hE - st.hF - st.rbh / 1000, 0.5) }
}

// kotak angka bersatuan (panjang boleh diketik 6", 2'-6", 150 mm …)
function numBox(obj, k, kind, lo, hi, onInput, onCommit, d0) {
  const conv = !!kind && kind !== "kg" && kind !== "", fac = conv ? uFac(kind) : 1
  const i = el("input"); i.type = "text"; i.inputMode = kind === "mm" || kind === "m" ? "text" : "decimal"; i.autocomplete = "off"
  i.value = conv ? fv(obj[k], kind, d0) : String(+(+obj[k]).toFixed(d0 ?? 2))
  i.addEventListener("input", () => { const v = parseIn(i.value, conv ? kind : ""), ok = !isNaN(v) && v * fac >= lo - 1e-9 && v * fac <= hi + 1e-9; i.classList.toggle("bad", !ok); if (ok) { obj[k] = v * fac; if (onInput) onInput() } })
  i.addEventListener("change", () => { let v = parseIn(i.value, conv ? kind : "") * fac; if (isNaN(v)) v = obj[k]; v = Math.min(hi, Math.max(lo, v)); obj[k] = v; i.value = conv ? fv(v, kind, d0) : String(+v.toFixed(d0 ?? 2)); i.classList.remove("bad"); if (onCommit) onCommit(); else if (onInput) onInput() })
  return i
}
function selBox(opts, val, on) {
  const s = el("select")
  Object.entries(opts).forEach(([k, v]) => { const o = el("option", null, v); o.value = k; if (String(val) === k) o.selected = true; s.append(o) })
  s.onchange = () => on(s.value)
  return s
}
const td = (...c) => { const t = el("td"); t.append(...c); return t }
const xBtn = (on, dis) => { const b = setLabel(el("button", "dz-x"), "✕"); b.type = "button"; b.disabled = !!dis; b.setAttribute("aria-label", L("Hapus baris", "Delete row")); b.onclick = on; return b }

// ================================================================ GRID
const AXES = () => ({
  sx: { lab: L("Arah X — memanjang (searah bubungan)", "X direction — longitudinal (along the ridge)"), nm: gridN },
  sy: { lab: L("Arah Y — melintang (bentang rafter)", "Y direction — transverse (rafter span)"), nm: gridL },
})
const PRESETS = [["8 × 6", "4; 4", "6"], ["12 × 8", "4; 4; 4", "4; 4"], ["12,5 × 10", "4; 4; 4,5", "5; 5"], ["16 × 10", "4; 4; 4; 4", "5; 5"], ["20 × 12", "5; 5; 5; 5", "6; 6"]]
export function gridEditor(st, onChange) {
  const box = el("div", "gd-ed"), u = uName("m")
  for (const [ax, A] of Object.entries(AXES())) {
    const sp = parseSpans(st[ax]); if (!sp.length) sp.push(4)
    const wrap = el("div", "gd-ax"), hd = el("div", "gd-axh"), info = el("span", "gd-sum")
    const upd = () => { info.textContent = L(`as ${A.nm(0)} → ${A.nm(sp.length)} · ${sp.length} bentang · total ${fv(sum(sp), "m")} ${u}`, `lines ${A.nm(0)} → ${A.nm(sp.length)} · ${sp.length} spans · total ${fv(sum(sp), "m")} ${u}`) }
    upd(); hd.append(el("b", null, A.lab), info); wrap.append(hd)
    const row = el("div", "gd-row")
    sp.forEach((v, i) => {
      row.append(el("span", "gd-bub", A.nm(i)))
      const c = el("label", "gd-span")
      const obj = { v }, inp = numBox(obj, "v", "m", 1, 15, () => { sp[i] = obj.v; st[ax] = spansTxt(sp); upd(); onChange(false) })
      inp.setAttribute("aria-label", L(`Bentang ${A.nm(i)}–${A.nm(i + 1)}`, `Span ${A.nm(i)}–${A.nm(i + 1)}`))
      inp.title = L('Boleh diketik dengan satuan: 4,5 m · 15 ft · 14\'-9"', 'May be typed with units: 4.5 m · 15 ft · 14\'-9"')
      inp.dataset.ax = ax; inp.dataset.i = String(i)
      const sk = (f) => { const d = inp.closest("details"), w = d && d.querySelector(".gd-sk"); if (w && w.__focus) w.__focus(f) }
      inp.addEventListener("focus", () => sk({ ax, i }))
      inp.addEventListener("blur", () => setTimeout(() => { const a = document.activeElement; if (!(a && a.dataset && a.dataset.ax)) sk(null) }, 160))
      c.append(inp, el("i", null, u)); row.append(c)
    })
    row.append(el("span", "gd-bub", A.nm(sp.length)))
    const tools = el("div", "gd-tools")
    const btn = (t, title, dis, fn) => { const b = el("button", "gd-pm", t); b.type = "button"; b.title = title; b.setAttribute("aria-label", title); b.disabled = dis; b.onclick = () => { fn(); st[ax] = spansTxt(sp); onChange(true) }; return b }
    tools.append(
      btn("＋", L("Tambah bentang (sama dengan bentang terakhir)", "Add a span (same as the last one)"), sp.length >= 10, () => sp.push(sp[sp.length - 1])),
      btn("−", L("Hapus bentang terakhir", "Remove the last span"), sp.length <= 1, () => sp.pop()),
      btn("＝", L("Samakan semua bentang (rata-rata, kelipatan 0,05 m)", "Equalise all spans (average, 0.05 m steps)"), sp.every((x) => Math.abs(x - sp[0]) < 1e-6), () => { const m = Math.round(sum(sp) / sp.length * 20) / 20; sp.fill(m) }))
    row.append(tools)
    wrap.append(row); box.append(wrap)
  }
  const pre = el("div", "gd-pre"); pre.append(el("span", "lb", L("Contoh cepat (m):", "Quick presets (m):")))
  PRESETS.forEach(([t, a, b]) => {
    const on = parseSpans(st.sx).join() === parseSpans(a).join() && parseSpans(st.sy).join() === parseSpans(b).join()
    const c = el("button", "gd-chip" + (on ? " on" : ""), `${t} · ${parseSpans(a).length}×${parseSpans(b).length}`); c.type = "button"
    c.onclick = () => { st.sx = spansTxt(parseSpans(a)); st.sy = spansTxt(parseSpans(b)); onChange(true) }
    pre.append(c)
  })
  box.append(pre)
  return box
}

// ================================================================ JADWAL ELEMEN + UKURAN AWAL
const BARS = { 10: "D10", 13: "D13", 16: "D16", 19: "D19", 22: "D22", 25: "D25", 29: "D29", 32: "D32" }
const TIES = { 10: "D10", 13: "D13", 16: "D16" }
const MEM_KEYS = ["cB", "cH", "nbC", "dbC", "dsC", "b1b", "b1h", "b2b", "b2h", "rbb", "rbh", "tbb", "tbh", "bpb", "bph", "dbB", "dsB", "ts", "dbS"]
// Ukuran awal (pra-desain) dengan aturan praktis; hasil akhir tetap diperiksa penuh oleh analisis.
//  balok lantai h ≈ ℓ/11 (SRPMK) – ℓ/12, ≥ 400; b ≈ 0,6h ≥ 300 (SNI 2847 §18.6.2.1: b ≥ 250 & ≥ 0,3h)
//  pelat dua arah dengan balok h = ℓn(0,8 + fy/1400)/(36 + 9β) ≥ 125 (§8.3.1.2); ≥ 150 bila ada panel berat (q lokal > 7,5 kPa)
//  kolom Ag ≥ Pu/(0,3fc'), ≥ 400 (SRPMK) / 300, ≥ lebar balok + 100, ≥ 0,9·h balok (kolom kuat–balok lemah); ρ ≈ 1,3 %
export function prelimSize(st) {
  const G = geomOf(st), smf = st.sys === "smf", ch = {}
  const lx = Math.max(...G.sx), ly = Math.max(...G.sy), div = smf ? 11 : 12
  const bh = (l) => Math.max(400, up(l * 1000 / div, 50)), bb = (h) => Math.max(300, up(0.6 * h, 50))
  ch.b1h = bh(ly); ch.b1b = bb(ch.b1h); ch.b2h = bh(lx); ch.b2b = bb(ch.b2h)
  const lm = Math.max(lx, ly)
  ch.rbh = Math.max(400, up(lm * 1000 / 14, 50)); ch.rbb = 250
  ch.tbh = Math.max(400, up(lm * 1000 / 12, 50)); ch.tbb = 300
  // balok dudukan panel BP: tumpuan sederhana di balok induk, h ≈ ℓ/10 (lendutan ≤ ℓ/480 — menumpu panel), b 250–300
  const lBP = Math.max(0, ...bpLayout(st.cvOn === false ? [] : eqLayout(st.eq, G.sx, G.sy, G.X, G.Y, { b: ch.b1b }, { b: ch.b2b }, []), { ...G, B1: { b: ch.b1b }, B2: { b: ch.b2b }, BP: { b: st.bpb || 300 } }, []).lines.map((q) => q.L))
  if (lBP > 0) { ch.bph = Math.max(400, up(lBP * 1000 / 10, 50)); ch.bpb = ch.bph >= 500 ? 300 : 250 }
  let ts = 0
  for (const a of G.sx) for (const b of G.sy) { const la = Math.max(a, b) * 1000 - Math.max(ch.b1b, ch.b2b), lb = Math.min(a, b) * 1000 - Math.max(ch.b1b, ch.b2b), beta = la / Math.max(lb, 1); ts = Math.max(ts, la * (0.8 + st.fy / 1400) / (36 + 9 * beta)) }
  ts = Math.max(125, up(ts, 10))
  if ((st.eq || []).some((e) => e.kg > 0 && e.L > 0 && e.D > 0 && e.kg * 9.80665e-3 / (e.L * e.D) > 7.5)) ts = Math.max(ts, 150)
  ch.ts = ts; ch.dbS = ts >= 200 ? 13 : 10
  // kolom
  let At = 0
  for (let i = 0; i <= G.nx; i++) for (let j = 0; j <= G.ny; j++) At = Math.max(At, ((G.sx[i - 1] || 0) + (G.sx[i] || 0)) / 2 * ((G.sy[j - 1] || 0) + (G.sy[j] || 0)) / 2)
  const eqAvg = sum((st.eq || []).map((e) => (e.kg || 0) * 9.80665e-3)) / (G.Lx * G.Ly)
  const qD = 24 * ts / 1000 + (st.qFin || 0) + (st.qEq || 0) + eqAvg + 1.0, Pu = At * (1.2 * qD + 1.6 * (st.qL || 0)) + 1.2 * At * 1.0
  const c = Math.max(up(Math.sqrt(Pu * 1000 / (0.3 * st.fc)), 50), smf ? 400 : 300, Math.max(ch.b1b, ch.b2b) + 100, up(0.9 * Math.max(ch.b1h, ch.b2h), 50))
  ch.cB = c; ch.cH = c
  ch.dbC = c <= 400 ? 19 : c <= 600 ? 22 : 25
  const Ab = Math.PI / 4 * ch.dbC ** 2
  ch.nbC = Math.max(smf ? 8 : 4, up(0.013 * c * c / Ab, 4)); ch.dsC = 10
  ch.dbB = Math.max(ch.b1h, ch.b2h) >= 650 ? 19 : 16; ch.dsB = 10
  const rows = [], has = (k) => ch[k] !== st[k]
  const sec = (k1, k2, nm) => { if (has(k1) || has(k2)) rows.push([nm, `${st[k1]}×${st[k2]} → ${ch[k1]}×${ch[k2]} mm`]) }
  sec("cB", "cH", L("Kolom K1", "Column K1")); sec("b1b", "b1h", "B1"); sec("b2b", "b2h", "B2"); sec("rbb", "rbh", L("Balok ring RB", "Ring beam RB")); sec("tbb", "tbh", L("Sloof TB", "Tie beam TB")); if ("bph" in ch) sec("bpb", "bph", L("Balok dudukan panel BP", "Panel support beam BP"))
  if (has("ts")) rows.push([L("Pelat S1", "Slab S1"), `${st.ts} → ${ch.ts} mm`])
  if (has("nbC") || has("dbC")) rows.push([L("Tulangan kolom", "Column bars"), `${st.nbC} D${st.dbC} → ${ch.nbC} D${ch.dbC}`])
  if (has("dbB")) rows.push([L("Tulangan balok", "Beam bars"), `D${st.dbB} → D${ch.dbB}`])
  if (has("dbS")) rows.push([L("Tulangan pelat", "Slab bars"), `D${st.dbS} → D${ch.dbS}`])
  return { ch, rows, Pu, At }
}
let PRE = null    // ukuran awal terakhir yang diterapkan (untuk tombol "Batalkan")
export function memberEditor(st, onChange) {
  const box = el("div", "gd-mem"), wrap = el("div", "dz-tbl-wrap"), tb = el("table", "dz-edit gd-memt"), hd = el("tr")
  const G = geomOf(st), nCol = (G.nx + 1) * (G.ny + 1)
  ;[L("Kode", "Mark"), L("Elemen · letak", "Member · location"), `b (${uLab("mm")})`, `h (${uLab("mm")})`, L("Tulangan memanjang (awal)", "Longitudinal bars (start)"), L("Sengkang (awal)", "Ties (start)")].forEach((h) => hd.append(el("th", null, h)))
  tb.append(hd)
  const num = (k, lo, hi) => td(numBox(st, k, "mm", lo, hi, () => onChange(false)))
  const sel = (k, opts) => td(selBox(opts, st[k], (v) => { st[k] = Number(v); onChange(false) }))
  const mark = (t, cls) => { const c = el("td"); c.append(el("span", "gd-mark " + cls, t)); return c }
  const desc = (a, b) => { const c = el("td", "gd-desc"); c.append(el("b", null, a), el("small", null, b)); return c }
  const nb = el("td", "gd-nb"); { const i = numBox(st, "nbC", "", 4, 40, () => onChange(false), null, 0); i.classList.add("gd-n"); nb.append(i, el("span", null, "×"), selBox(BARS, st.dbC, (v) => { st.dbC = Number(v); onChange(false) })) }
  const r1 = el("tr"); r1.append(mark("K1", "k"), desc(L("Kolom", "Column"), L(`${nCol} titik as · b ∥ X, h ∥ Y`, `${nCol} grid points · b ∥ X, h ∥ Y`)), num("cB", 200, 1200), num("cH", 200, 1200), nb, sel("dsC", TIES)); tb.append(r1)
  const beams = [
    ["B1", "b", L("Balok lantai arah Y", "Floor beam, Y direction"), L(`di as ${gridN(0)}–${gridN(G.nx)} · bentang ${G.sy.map((v) => fv(v, "m")).join(" / ")} ${uName("m")}`, `on lines ${gridN(0)}–${gridN(G.nx)} · spans ${G.sy.map((v) => fv(v, "m")).join(" / ")} ${uName("m")}`), "b1b", "b1h"],
    ["B2", "b", L("Balok lantai arah X", "Floor beam, X direction"), L(`di as ${gridL(0)}–${gridL(G.ny)} · bentang ${G.sx.map((v) => fv(v, "m")).join(" / ")} ${uName("m")}`, `on lines ${gridL(0)}–${gridL(G.ny)} · spans ${G.sx.map((v) => fv(v, "m")).join(" / ")} ${uName("m")}`), "b2b", "b2h"],
    ["RB", "r", L("Balok ring (tritisan)", "Ring beam (eave)"), L(`keliling + as dalam, +${fv(st.hE, "m")} ${uName("m")}`, `perimeter + interior lines, +${fv(st.hE, "m")} ${uName("m")}`), "rbb", "rbh"],
    ["TB", "t", L("Sloof", "Tie beam"), L(`antar kolom, puncak −${fv(st.dTB, "m")} ${uName("m")}`, `between columns, top −${fv(st.dTB, "m")} ${uName("m")}`), "tbb", "tbh"],
  ]
  beams.forEach(([m, cls, a, b, kb, kh], i) => {
    const r = el("tr"); r.append(mark(m, cls), desc(a, b), num(kb, 150, 800), num(kh, 200, 1200))
    if (!i) { const c1 = sel("dbB", BARS), c2 = sel("dsB", TIES); c1.rowSpan = 4; c2.rowSpan = 4; c1.classList.add("gd-span4"); c2.classList.add("gd-span4"); c1.append(el("small", null, L("semua balok", "all beams"))); r.append(c1, c2) }
    tb.append(r)
  })
  const nBP = st.cvOn === false ? 0 : bpLayout(eqLayout(st.eq, G.sx, G.sy, G.X, G.Y, G.B1, G.B2, []), { ...G, BP: { b: st.bpb || 300 } }, []).lines.length
  if (nBP) { const r = el("tr"); r.append(mark("BP", "p"), desc(L("Balok dudukan panel (balok anak)", "Panel support beam (secondary)"), L(`${nBP} balok di bawah sisi panel ber-void · tumpuan sederhana di B1/B2`, `${nBP} beams under the edges of panels with voids · simply supported on B1/B2`)), num("bpb", 150, 500), num("bph", 250, 1000), td(el("span", "dz-zz", L("otomatis", "auto"))), td(el("span", "dz-zz", L("otomatis", "auto")))); tb.append(r) }
  const rs = el("tr"); rs.append(mark("S1", "s"), desc(L("Pelat lantai dua arah", "Two-way floor slab"), L(`${G.nx * G.ny} panel · ${fv(G.Lx, "m")} × ${fv(G.Ly, "m")} ${uName("m")}`, `${G.nx * G.ny} panels · ${fv(G.Lx, "m")} × ${fv(G.Ly, "m")} ${uName("m")}`)), td(el("span", "dz-zz", "—")), num("ts", 100, 300), sel("dbS", { 10: "D10", 13: "D13", 16: "D16" }), td(el("span", "dz-zz", "—")))
  tb.append(rs)
  wrap.append(nameCells(tb, L("Hapus", "Remove"))); box.append(wrap)
  // ukuran awal otomatis
  const bar = el("div", "gd-prebar")
  const go = el("button", "dz-add gd-auto"); go.type = "button"
  go.innerHTML = `${icoHTML("calc")}<b>${L("Ukuran awal otomatis", "Automatic preliminary sizes")}</b>`
  go.title = L("Balok ℓ/11–ℓ/12, pelat ℓn(0,8 + fy/1400)/(36 + 9β), kolom dari beban tributari & kolom kuat–balok lemah", "Beams ℓ/11–ℓ/12, slab ℓn(0.8 + fy/1400)/(36 + 9β), columns from tributary load & strong column–weak beam")
  go.onclick = () => {
    const p = prelimSize(st), prev = Object.fromEntries(MEM_KEYS.map((k) => [k, st[k]]))
    PRE = { prev, ch: p.ch, rows: p.rows, Pu: p.Pu, At: p.At }
    Object.assign(st, p.ch); onChange(true)
  }
  bar.append(go)
  const live = PRE && Object.entries(PRE.ch).every(([k, v]) => st[k] === v)
  if (live) {
    const n = el("div", "gd-prenote")
    n.append(el("b", null, PRE.rows.length ? L("Ukuran awal diterapkan:", "Preliminary sizes applied:") : L("Ukuran sekarang sudah sama dengan ukuran awal.", "Current sizes already equal the preliminary sizes.")))
    if (PRE.rows.length) { const ul = el("ul"); PRE.rows.forEach(([a, b]) => { const li = el("li"); li.append(el("span", null, a + " "), el("b", null, b)); ul.append(li) }); n.append(ul) }
    n.append(el("small", null, L(`Pu kolom ≈ ${nf(PRE.Pu, 0)} kN (tributari ${nf(PRE.At, 1)} m²). Hasil tetap diperiksa penuh di bawah; bila ada yang belum memenuhi, pakai "Saran perbaikan".`, `Column Pu ≈ ${nf(PRE.Pu, 0)} kN (tributary ${nf(PRE.At, 1)} m²). The result is still fully checked below; if anything fails, use "Fix suggestions".`)))
    if (PRE.rows.length) { const u = el("button", "gd-undo", L("↶ Batalkan", "↶ Undo")); u.type = "button"; u.onclick = () => { Object.assign(st, PRE.prev); PRE = null; onChange(true) }; n.append(u) }
    bar.append(n)
  }
  box.append(bar)
  return box
}

// ================================================================ PERALATAN (panel MCC, switchgear, UPS …)
export const EQ0 = { mcc: { kg: 2000, L: 3.2, D: 0.6, kW: 1.0 }, swg: { kg: 2000, L: 2.4, D: 1.0, kW: 0.8 }, ups: { kg: 800, L: 1.2, D: 0.8, kW: 1.2 }, bat: { kg: 1800, L: 2.0, D: 0.8, kW: 0.1 }, dcs: { kg: 900, L: 2.4, D: 0.8, kW: 0.8 }, hvac: { kg: 600, L: 1.7, D: 0.9, kW: 0 }, oth: { kg: 500, L: 1.0, D: 1.0, kW: 0.3 } }
export const eqCol = (k, P) => {
  if (P.cad) return "#010203"             // DXF: semua peralatan di satu lapis
  const dark = !!P.dark
  const C = dark ? { mcc: "#E3A857", swg: "#8FB8E0", ups: "#4cc27a", bat: "#ff8a7a", dcs: "#B79CE8", hvac: "#7CC7E8", oth: "#9FB0C0" } : { mcc: "#C2731B", swg: "#3F5A75", ups: "#1a7f37", bat: "#b42318", dcs: "#6B4FA0", hvac: "#2F7FA8", oth: "#5C6573" }
  return C[k] || C.oth
}
const posOpts = (i, j) => ({ c: L("tengah panel", "bay centre"), x0: L(`rapat as ${gridN(i)}`, `against line ${gridN(i)}`), x1: L(`rapat as ${gridN(i + 1)}`, `against line ${gridN(i + 1)}`), y0: L(`rapat as ${gridL(j)}`, `against line ${gridL(j)}`), y1: L(`rapat as ${gridL(j + 1)}`, `against line ${gridL(j + 1)}`) })
export function eqEditor(st, onChange) {
  if (!Array.isArray(st.eq)) st.eq = []
  const box = el("div", "gd-eq"), wrap = el("div", "dz-tbl-wrap"), G = geomOf(st), K = EQ_KIND()
  const bays = {}; for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) bays[`${i},${j}`] = bayLab(i, j)
  const fig = el("figure", "dz-sketch gd-prev"), info = el("p", "dz-note")
  const qCells = []
  const refresh = () => {
    const lay = eqLayout(st.eq, G.sx, G.sy, G.X, G.Y, G.B1, G.B2, [])
    qCells.forEach(([n, c]) => { const e = lay.find((x) => x.n === n); c.textContent = e ? `${nf(toDisp("Q", e.q), 1 + uDp("Q"))}` : "—" })
    const Wt = sum(lay.map((e) => e.W))
    info.textContent = L(`Total peralatan ${nf(toDisp("F", Wt), 1)} ${uName("F")} (${nf(sum(lay.map((e) => e.kg)), 0)} kg) ≈ rata-rata ${nf(toDisp("Q", Wt / (G.Lx * G.Ly)), 2 + uDp("Q"))} ${uName("Q")} di seluruh lantai. Beban tiap peralatan disalurkan dari tapaknya ke pelat panel tempatnya berdiri, lalu ke balok di sekeliling panel (sisi terdekat), ke kolom dan pondasi; masuk juga ke berat seismik W.`,
      `Total equipment ${nf(toDisp("F", Wt), 1)} ${uName("F")} (${nf(sum(lay.map((e) => e.kg)), 0)} kg) ≈ average ${nf(toDisp("Q", Wt / (G.Lx * G.Ly)), 2 + uDp("Q"))} ${uName("Q")} over the floor. Each item's weight goes from its footprint into the slab panel it stands on, then to the beams around that panel (nearest edge), to the columns and footings; it is also part of the seismic weight W.`)
    fig.textContent = ""; fig.append(floorPreview(st, "eq"))
  }
  const draw = () => {
    wrap.textContent = ""; qCells.length = 0
    const tb = el("table", "dz-edit gd-eqt"), hd = el("tr")
    ;["#", L("Jenis", "Type"), L("Nama / tag", "Name / tag"), ...(st.cvOn === false ? [] : [L("Void kabel + BP", "Cable void + BP")]), L("Berat operasi (kg)", "Operating weight (kg)"), L("Panas (kW)", "Heat (kW)"), `${L("Panjang", "Length")} (${uLab("m")})`, `${L("Dalam", "Depth")} (${uLab("m")})`, L("Panel lantai (as)", "Floor bay (lines)"), L("Arah panjang", "Long side"), L("Letak di panel", "Position in bay"), `q ${L("tapak", "footprint")} (${uLab("Q")})`, ""].forEach((h) => hd.append(el("th", null, h)))
    tb.append(hd)
    st.eq.forEach((e, n) => {
      const tr = el("tr"), [bi, bj] = String(e.bay || "0,0").split(",").map((v) => parseInt(v, 10) || 0)
      const dot = el("span", "gd-dot"); dot.style.background = eqCol(e.k, palette("screen"))
      const c0 = el("td", "dz-zz"); c0.append(dot, String(n + 1)); tr.append(c0)
      tr.append(td(selBox(K, e.k, (v) => { const d = EQ0[v] || EQ0.oth, old = K[e.k]; e.k = v; if (!e.nm || e.nm === old) e.nm = K[v]; Object.assign(e, d); onChange(true) })))
      const nm = el("input"); nm.type = "text"; nm.value = e.nm || ""; nm.placeholder = K[e.k]; nm.oninput = () => { e.nm = nm.value; refresh(); onChange(false) }; tr.append(td(nm))
      if (st.cvOn !== false) { const c = el("td", "gd-vd"), cb = el("input"); cb.type = "checkbox"; cb.checked = hasVoid(e); cb.title = L("Kabel masuk dari bawah: pelat dibuka di bawah panel, panel duduk di balok dudukan BP", "Bottom cable entry: slab opened under the panel, panel sits on BP support beams"); cb.onchange = () => { e.vd = cb.checked; onChange(true) }; c.append(cb); tr.append(c) }
      tr.append(td(numBox(e, "kg", "", 10, 50000, () => { refresh(); onChange(false) }, null, 0)))
      if (!(e.kW >= 0)) e.kW = (EQ0[e.k] || EQ0.oth).kW
      const hk = numBox(e, "kW", "", 0, 100, () => onChange(false), null, 2); hk.title = L("Panas yang dilepas ke ruangan (data vendor) — untuk beban AC", "Heat released into the room (vendor data) — for the AC load"); tr.append(td(hk))
      tr.append(td(numBox(e, "L", "m", 0.2, 15, () => { refresh(); onChange(false) })), td(numBox(e, "D", "m", 0.2, 15, () => { refresh(); onChange(false) })))
      tr.append(td(selBox(bays, `${Math.min(bi, G.nx - 1)},${Math.min(bj, G.ny - 1)}`, (v) => { e.bay = v; onChange(true) })))
      { const c = td(selBox({ x: L("sejajar X", "along X"), y: L("sejajar Y", "along Y") }, e.rot || "x", (v) => { e.rot = v; onChange(true) })); c.classList.add("gd-rot"); tr.append(c) }
      tr.append(td(selBox(posOpts(Math.min(bi, G.nx - 1), Math.min(bj, G.ny - 1)), e.pos || "c", (v) => { e.pos = v; onChange(true) })))
      const q = el("td", "dz-zz"); qCells.push([n, q]); tr.append(q)
      tr.append(td(xBtn(() => { st.eq.splice(n, 1); onChange(true) })))
      tb.append(tr)
    })
    wrap.append(nameCells(tb, L("Hapus", "Remove")))
  }
  draw()
  const add = el("button", "dz-add", L("＋ Tambah peralatan", "＋ Add equipment")); add.type = "button"; add.disabled = st.eq.length >= 24
  add.onclick = () => { const used = new Set(st.eq.map((e) => e.bay)), free = Object.keys(bays).find((b) => !used.has(b)) || "0,0"; st.eq.push({ k: "oth", nm: "", ...EQ0.oth, bay: free, rot: "x", pos: "c" }); onChange(true) }
  box.append(wrap, add, info, fig)
  refresh()
  return box
}

// ================================================================ BUKAAN DINDING
export const wallOpts = (nx, ny) => ({ S: L(`As ${gridL(0)} — depan`, `Line ${gridL(0)} — front`), N: L(`As ${gridL(ny)} — belakang`, `Line ${gridL(ny)} — rear`), W: L(`As ${gridN(0)} — samping kiri`, `Line ${gridN(0)} — left side`), E: L(`As ${gridN(nx)} — samping kanan`, `Line ${gridN(nx)} — right side`) })
const wallBays = (side, G) => { const ns = side === "S" || side === "N", n = ns ? G.nx : G.ny, nm = ns ? gridN : gridL; return Object.fromEntries(Array.from({ length: n }, (_, b) => [String(b), `${nm(b)}–${nm(b + 1)}`])) }
export function openEditor(st, onChange) {
  if (!Array.isArray(st.open)) st.open = []
  const box = el("div", "gd-op"), wrap = el("div", "dz-tbl-wrap"), G = geomOf(st), K = OP_KIND()
  const fig = el("figure", "dz-sketch gd-prev"), aCells = []
  const refresh = () => {
    const lay = openLayout(st.open, G.nx, G.ny, G.sx, G.sy, G.Hup, [])
    aCells.forEach(([n, c]) => { const q = lay.find((x) => x.idx === n); c.textContent = q ? `${nf(q.A, 2)} m²` : "—" })
    fig.textContent = ""; fig.append(floorPreview(st, "op"))
  }
  const tb = el("table", "dz-edit gd-opt"), hd = el("tr")
  ;["#", L("Jenis", "Type"), L("Dinding", "Wall"), L("Bentang", "Bay"), L("Jumlah", "Count"), `${L("Lebar", "Width")} (${uLab("m")})`, `${L("Tinggi", "Height")} (${uLab("m")})`, `${L("Ambang", "Sill")} (${uLab("m")})`, L("Luas", "Area"), ""].forEach((h) => hd.append(el("th", null, h)))
  tb.append(hd)
  st.open.forEach((q, n) => {
    const tr = el("tr"), side = ["S", "N", "W", "E"].includes(q.side) ? q.side : "S", bays = wallBays(side, G)
    tr.append(el("td", "dz-zz", String(n + 1)))
    tr.append(td(selBox(K, q.k, (v) => { q.k = v; Object.assign(q, OP0[v] || OP0.d1); onChange(true) })))
    tr.append(td(selBox(wallOpts(G.nx, G.ny), side, (v) => { q.side = v; q.bay = Math.min(q.bay || 0, Object.keys(wallBays(v, G)).length - 1); onChange(true) })))
    tr.append(td(selBox(bays, String(Math.min(Math.round(q.bay || 0), Object.keys(bays).length - 1)), (v) => { q.bay = Number(v); onChange(true) })))
    const ni = numBox(q, "n", "", 1, 6, () => { q.n = Math.round(q.n); refresh(); onChange(false) }, null, 0); ni.classList.add("gd-n"); tr.append(td(ni))
    for (const [k, lo, hi] of [["w", 0.3, 6], ["h", 0.2, 5], ["sill", 0, 4]]) tr.append(td(numBox(q, k, "m", lo, hi, () => { refresh(); onChange(false) })))
    const a = el("td", "dz-zz"); aCells.push([n, a]); tr.append(a)
    tr.append(td(xBtn(() => { st.open.splice(n, 1); onChange(true) })))
    tb.append(tr)
  })
  wrap.append(nameCells(tb, L("Hapus", "Remove")))
  const add = el("button", "dz-add", L("＋ Tambah bukaan", "＋ Add opening")); add.type = "button"; add.disabled = st.open.length >= 24
  add.onclick = () => { st.open.push({ k: "win", side: "S", bay: 0, n: 1, ...OP0.win }); onChange(true) }
  box.append(wrap, add, el("p", "dz-note", L("Bukaan mengurangi berat dinding pada balok tepi & berat seismik, dan ikut ke denah/tampak arsitektur serta MTO (kusen, daun pintu, kaca). Pintu otomatis diberi tangga + bordes beton bila lantai panggung (hF > 0,2 m).", "Openings reduce the wall weight on the edge beams & the seismic weight, and appear in the architectural plan/elevations and the MTO (frames, leaves, glazing). Doors automatically get a concrete stair + landing on a raised floor (hF > 0.2 m).")), fig)
  refresh()
  return box
}

// ================================================================ DENAH MINI (formulir): grid, balok, kolom, peralatan, bukaan
export function floorPreview(st, focus) {
  const P = palette("screen"), G = geomOf(st), W = 640
  const k = Math.min((W - 120) / G.Lx, 300 / G.Ly), H = Math.round(G.Ly * k + 96), x0 = 64 + (W - 120 - G.Lx * k) / 2, yb = H - 34
  const s = root(W, H, P, L("Denah mini lantai: peralatan & bukaan", "Mini floor plan: equipment & openings"))
  const X = (x) => x0 + x * k, Y = (y) => yb - y * k, mm = (v) => Math.max(v / 1000 * k, 2)
  R(s, X(0), Y(G.Ly), G.Lx * k, G.Ly * k, P.concL, "none", { op: 0.55 })
  G.X.forEach((x, i) => { s.append(sv("line", { x1: X(x), y1: Y(G.Ly) - 16, x2: X(x), y2: Y(0) + 10, stroke: P.mut, "stroke-width": 0.8, "stroke-dasharray": "8 3 2 3" })); s.append(sv("circle", { cx: X(x), cy: Y(G.Ly) - 26, r: 9, fill: P.bg, stroke: P.ink, "stroke-width": 1.1 })); T(s, X(x), Y(G.Ly) - 25, gridN(i), { c: P.ink, fs: 9, b: true, a: "middle", base: "middle" }) })
  G.Y.forEach((y, j) => { s.append(sv("line", { x1: X(0) - 16, y1: Y(y), x2: X(G.Lx) + 10, y2: Y(y), stroke: P.mut, "stroke-width": 0.8, "stroke-dasharray": "8 3 2 3" })); s.append(sv("circle", { cx: X(0) - 26, cy: Y(y), r: 9, fill: P.bg, stroke: P.ink, "stroke-width": 1.1 })); T(s, X(0) - 26, Y(y) + 1, gridL(j), { c: P.ink, fs: 9, b: true, a: "middle", base: "middle" }) })
  G.X.forEach((x) => R(s, X(x) - mm(G.B1.b) / 2, Y(G.Ly), mm(G.B1.b), G.Ly * k, P.conc, "none"))
  G.Y.forEach((y) => R(s, X(0), Y(y) - mm(G.B2.b) / 2, G.Lx * k, mm(G.B2.b), P.conc, "none"))
  for (const x of G.X) for (const y of G.Y) R(s, X(x) - mm(G.C.b) / 2, Y(y) - mm(G.C.h) / 2, mm(G.C.b), mm(G.C.h), P.concD, P.ink, { sw: 0.8 })
  // bukaan di dinding tepi
  const opOn = focus === "op"
  openLayout(st.open, G.nx, G.ny, G.sx, G.sy, G.Hup, []).forEach((q) => {
    const c = q.door ? P.acc : q.k === "lv" ? P.mut : P.wind, w = q.w * k, th = opOn ? 7 : 5
    q.at.forEach((t) => {
      const hz = q.side === "S" || q.side === "N", yy = q.side === "S" ? Y(0) : Y(G.Ly), xx = q.side === "W" ? X(0) : X(G.Lx)
      if (hz) R(s, X(t) - w / 2, yy - th / 2, w, th, c, "none", { op: opOn ? 1 : 0.7 })
      else R(s, xx - th / 2, Y(t) - w / 2, th, w, c, "none", { op: opOn ? 1 : 0.7 })
      if (q.door && opOn) { const out = q.side === "S" || q.side === "W" ? 1 : -1; if (hz) T(s, X(t), yy + out * 16 + 4, q.k === "d2" ? "P1" : "P2", { c, fs: 9, b: true, a: "middle" }); else T(s, xx - out * 16, Y(t) + 4, q.k === "d2" ? "P1" : "P2", { c, fs: 9, b: true, a: "middle" }) }
    })
  })
  // peralatan (+ void kabel & balok dudukan BP)
  const eqOn = focus === "eq", lay = eqLayout(st.eq, G.sx, G.sy, G.X, G.Y, G.B1, G.B2, [])
  if (st.cvOn === false) lay.forEach((e) => (e.vd = false))
  const bl = bpLayout(lay, { ...G, BP: { b: st.bpb || 300 } }, [])
  bl.lines.forEach((q) => { const w = mm(st.bpb || 300), r = q.dir === "x" ? R(s, X(q.s0), Y(q.c) - w / 2, q.L * k, w, P.conc, P.concD, { sw: 0.8 }) : R(s, X(q.c) - w / 2, Y(q.s0 + q.L), w, q.L * k, P.conc, P.concD, { sw: 0.8 }); r.setAttribute("stroke-dasharray", "4 2") })
  lay.forEach((e) => {
    const c = eqCol(e.k, P), r = R(s, X(e.x0), Y(e.y1), e.a * k, e.b * k, c, c, { sw: 1.2, op: eqOn ? 0.85 : 0.5 })
    r.setAttribute("rx", 2)
    const tag = String(e.nm || "").slice(0, 14), big = e.a * k > 46 && e.b * k > 16
    if (big) T(s, X((e.x0 + e.x1) / 2), Y((e.y0 + e.y1) / 2) + 4, tag, { c: "#fff", fs: 8.5, b: true, a: "middle" })
    else T(s, X(e.x1) + 3, Y(e.y0) - 2, tag, { c, fs: 8.5, b: true })
    if (e.vo && eqOn) { const v = R(s, X(e.vo.x0), Y(e.vo.y1), (e.vo.x1 - e.vo.x0) * k, (e.vo.y1 - e.vo.y0) * k, "none", P.ink, { sw: 1 }); v.setAttribute("stroke-dasharray", "3 2") }
  })
  bl.lines.forEach((q) => {
    const vs = bl.voids.filter((v) => v.p === q.p), away = vs.length && vs.every((v) => (q.dir === "x" ? (v.y0 + v.y1) / 2 : (v.x0 + v.x1) / 2) > q.c) ? -1 : 1, w = mm(st.bpb || 300)
    if (q.dir === "x") T(s, X(q.s0 + q.L) - 6, Y(q.c) + (away < 0 ? w / 2 + 10 : -w / 2 - 3), q.id, { c: P.mut, fs: 8, b: true, a: "end" })
    else T(s, X(q.c) + (away < 0 ? -w / 2 - 2 : w / 2 + 2), Y(q.s0 + q.L) + 16, q.id, { c: P.mut, fs: 8, b: true, a: away < 0 ? "end" : "start" })
  })
  T(s, 12, H - 10, L(`${nf(G.Lx, 2)} × ${nf(G.Ly, 2)} m · ${G.nx}×${G.ny} panel · bawah = as ${gridL(0)} (depan)`, `${nf(G.Lx, 2)} × ${nf(G.Ly, 2)} m · ${G.nx}×${G.ny} bays · bottom = line ${gridL(0)} (front)`), { c: P.mut, fs: 9.5 })
  return s
}
