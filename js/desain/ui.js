// Kerangka antarmuka modul Desain: penyimpanan, formulir berbasis skema (dengan konversi satuan kN ↔ tf), editor beban pengguna & lapisan,
// editor kombinasi beban, tampilan hasil (status, metrik hitung-naik, batang rasio beranimasi, tabel), dan ekspor Excel/PDF dengan hak cipta.
import { L, lang, units, UNITS, uName, uFac, uDp, nf, grp0, toDisp, COMBOS, comboName, comboFormula, LOAD_KEYS, copyright, stamp, AUTHOR, govern, seismicParams, SITES, safeNote } from "./core.js"
import { glide, badge, rollKey } from "../fx.js"
import { buildXlsx, ST } from "./xlsx.js"
import { reportPdf } from "./pdf.js"
import { mtoTables } from "./mto.js"
import { KSHORT, kindNote, comboTables, governBy, govLines, comboTxt } from "./kombinasi.js"
import { ico, icoHTML, mark, setLabel, nameCells } from "../icons.js"
import { toast } from "../bencho.js"

export const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) mark(e, txt); return e }
const svgNS = "http://www.w3.org/2000/svg"
export const sv = (tag, attrs, txt) => { const e = document.createElementNS(svgNS, tag); for (const k in attrs || {}) e.setAttribute(k, attrs[k]); if (txt != null) mark(e, txt); return e }
export const parseNum = (s) => { const v = parseFloat(String(s).trim().replace(",", ".")); return isFinite(v) ? v : NaN }
export const fmtIn = (v) => (isFinite(v) ? String(+(+v).toPrecision(6)) : "")
// masukan panjang boleh bersatuan, apa pun sistem satuannya: 6", 6 in, 6-5/8", 2'-6", 2 ft, 150 mm, 15 cm, 0,5 m → nilai dalam satuan tampilan kolom
const LEN_MM = { mm: 1, cm: 10, m: 1000, in: 25.4, inch: 25.4, '"': 25.4, "″": 25.4, ft: 304.8, "'": 304.8, "′": 304.8 }
const frac = (a, b, c) => parseFloat(a || 0) + (b && c ? parseFloat(b) / parseFloat(c) : 0)
export function lenMM(txt) {
  const t = String(txt).trim().replace(/,/g, ".").replace(/\s+/g, " ")
  let m = /^(\d+(?:\.\d+)?)\s*(?:'|′|ft)\s*-?\s*(?:(\d+(?:\.\d+)?)(?:[ -](\d+)\/(\d+))?\s*(?:"|″|in(?:ch)?)?)?$/i.exec(t)
  if (m) return frac(m[1]) * 304.8 + (m[2] ? frac(m[2], m[3], m[4]) * 25.4 : 0)
  m = /^(?:(\d+(?:\.\d+)?)(?:[ -](\d+)\/(\d+))?|(\d+)\/(\d+))\s*("|″|in(?:ch)?)$/i.exec(t)
  if (m) return (m[1] ? frac(m[1], m[2], m[3]) : frac(0, m[4], m[5])) * 25.4
  m = /^(-?\d+(?:\.\d+)?)\s*(mm|cm|m)$/i.exec(t)
  return m ? parseFloat(m[1]) * LEN_MM[m[2].toLowerCase()] : NaN
}
export const parseIn = (txt, kind) => {
  if ((kind === "mm" || kind === "m") && /[a-z"'″′]/i.test(String(txt))) { const mm = lenMM(txt); return isFinite(mm) ? (kind === "mm" ? mm : mm / 1000) / uFac(kind) : NaN }
  return parseNum(txt)
}
export const isConv = (k) => !!UNITS.si[k]
export const uLab = (k) => (isConv(k) ? uName(k) : k)

// ---------------------------------------------------------------- penyimpanan
const KEY = "ymd.desain.v1"
export const rawState = () => { try { return JSON.parse(localStorage.getItem(KEY) || "null") } catch (e) { return null } }
// s: isi tersimpan (bawaan: pekerjaan saat ini); simpanan lain memakai fungsi yang sama untuk dihitung ulang
export function loadState(defaults, s = rawState()) {
  const d = defaults()
  if (!s || typeof s !== "object") return d
  const out = { ...d, ...s, project: { ...d.project, ...(s.project || {}) }, site: { ...d.site, ...(s.site || {}) }, m: { ...d.m }, cmb: { ...d.cmb, ...(s.cmb || {}) } }
  for (const k of Object.keys(d.m)) out.m[k] = { ...d.m[k], ...((s.m || {})[k] || {}) }
  return out
}
export const saveState = (S) => { try { localStorage.setItem(KEY, JSON.stringify(S)) } catch (e) { /* tanpa penyimpanan */ } }

// ---------------------------------------------------------------- data lokasi → parameter angin & gempa
export function siteCtx(site) {
  const sp = seismicParams(site.Ss, site.S1, site.cls)
  return { wind: { V: site.V, exp: site.exp, Kzt: site.Kzt, Kd: site.Kd, G: 0.85 }, sp, seisBase: { SDS: sp.SDS, SD1: sp.SD1, S1: site.S1, TL: site.TL } }
}

// ---------------------------------------------------------------- formulir
// Field: { k, lab, u (satuan/kind), lo, hi, help, type: num|seg|sel|chk|txt|list|layers|loads, opts, show(s), struct, w }
export function renderForm(box, sections, st, onChange) {
  box.textContent = ""
  const refresh = []
  box.__refresh = () => refresh.forEach((f) => f())
  sections.forEach((sec, si) => {
    const d = el("details", "dz-sec dz-in"); d.style.setProperty("--i", si)
    d.open = sec.open !== false && (st.__open ? st.__open[sec.id] !== false : true)
    d.addEventListener("toggle", () => { st.__open = st.__open || {}; st.__open[sec.id] = d.open })
    const sm = el("summary"); const ic = el("span", "dz-ico"); ic.append(ico(sec.icon || "•")); sm.append(ic, el("span", "dz-st", sec.t))
    if (sec.badge) sm.append(el("span", "dz-badge", sec.badge))
    d.append(sm)
    if (sec.note) { const p = el("p", "dz-note"); p.innerHTML = safeNote(sec.note); d.append(p) }
    if (sec.sketch) {
      const sk = el("figure", "dz-sketch")
      const draw = () => { sk.textContent = ""; try { sk.append(sec.sketch(st)) } catch (e) { console.error(e) } }
      draw(); refresh.push(draw); d.append(sk)
    }
    let g = el("div", "dz-grid")
    for (const f of sec.fields) {
      if (f.show && !f.show(st)) continue
      if (f.type === "layers" || f.type === "loads" || f.type === "custom") { if (g.childNodes.length) { d.append(g); g = el("div", "dz-grid") } d.append(f.render(st, onChange)); continue }
      if (f.type === "hr") { if (g.childNodes.length) d.append(g); g = el("div", "dz-grid"); d.append(el("div", "dz-sub", f.lab)); continue }
      g.append(field(f, st, onChange))
    }
    if (g.childNodes.length) d.append(g)
    box.append(d)
  })
}
export function field(f, st, onChange) {
  const obj = f.obj || st
  const t = f.type || "num"
  const w = el(t === "chk" ? "label" : "div", "dz-f" + (t === "seg" ? " isseg" : "") + (f.wide ? " wide" : t === "seg" && Object.values(f.opts).join("").length > 20 ? " w2" : ""))     // w2: label pilihan panjang memakai dua kolom
  if (t === "chk") {
    const c = el("input"); c.type = "checkbox"; c.checked = !!obj[f.k]
    c.onchange = () => { obj[f.k] = c.checked; onChange(true) }
    w.classList.add("chk"); w.append(c, el("span", "lb", f.lab)); if (f.help) w.title = f.help
    return w
  }
  const lb = el("span", "lb", f.lab); w.append(lb)
  if (t === "seg") {
    const g = el("div", "dz-seg"); g.setAttribute("role", "group"); g.setAttribute("aria-label", f.lab)
    Object.entries(f.opts).forEach(([k, v]) => {
      const b = el("button", "dz-segb" + (String(obj[f.k]) === k ? " on" : ""), v); b.type = "button"
      b.onclick = () => { obj[f.k] = typeof obj[f.k] === "number" ? Number(k) : k; if (f.on) f.on(st, k); onChange(true) }
      g.append(b)
    })
    w.append(g)
    glide(g, "seg|" + f.k + "|" + f.lab)
  } else if (t === "sel") {
    const s = el("select"); s.setAttribute("aria-label", f.lab)
    Object.entries(f.opts).forEach(([k, v]) => { const o = el("option", null, v); o.value = k; if (String(obj[f.k]) === k) o.selected = true; s.append(o) })
    s.onchange = () => { obj[f.k] = typeof obj[f.k] === "number" ? Number(s.value) : s.value; if (f.on) f.on(st, s.value); onChange(true) }
    w.append(s)
  } else if (t === "txt" || t === "list") {
    const i = el("input"); i.type = "text"; i.setAttribute("aria-label", f.lab); i.value = t === "list" ? (obj[f.k] || []).join(", ") : obj[f.k] ?? ""
    i.oninput = () => {
      if (t === "list") { const arr = i.value.split(/[;,\s]+/).map(parseNum).filter((x) => x > 0); i.classList.toggle("bad", !arr.length); if (arr.length) { obj[f.k] = arr; onChange(false) } }
      else { obj[f.k] = i.value; onChange(false) }
    }
    w.append(i)
  } else {
    const kind = f.u || "", fac = isConv(kind) ? uFac(kind) : 1
    const row = el("div", "dz-in-row")
    const i = el("input"); i.type = "text"; i.inputMode = (f.lo ?? 0) < 0 ? "text" : "decimal"; i.autocomplete = "off"; i.setAttribute("aria-label", kind ? `${f.lab} (${uLab(kind)})` : f.lab)
    const show = (v) => (fac !== 1 && isFinite(v) ? String(+(+v).toPrecision(4)) : fmtIn(v))     // satuan non-SI: 4 angka penting (4,265 ft; 0,7874 in)
    i.value = show(obj[f.k] / fac)
    const lo = (f.lo ?? 0) / fac, hi = (f.hi ?? 1e9) / fac
    i.addEventListener("input", () => { const v = parseIn(i.value, kind), ok = !isNaN(v) && v >= lo && v <= hi; i.classList.toggle("bad", !ok); if (ok) { obj[f.k] = v * fac; onChange(false) } })
    i.addEventListener("change", () => { let v = parseIn(i.value, kind); if (isNaN(v)) v = obj[f.k] / fac; v = Math.min(hi, Math.max(lo, v)); i.value = show(v); i.classList.remove("bad"); obj[f.k] = v * fac; onChange(!!f.struct) })
    row.append(i)
    if (kind) row.append(el("span", "dz-unit", uLab(kind)))
    if (kind === "mm" || kind === "m") { i.inputMode = "text"; i.title = L('Boleh diketik dengan satuan: 6", 2\'-6", 150 mm, 0,5 m', 'May be typed with units: 6", 2\'-6", 150 mm, 0.5 m') }
    w.append(row)
  }
  if (f.help) w.append(el("span", "hp", f.help))
  return w
}

// Editor lapisan tanah (tiang): kolom tebal, jenis, γ, cu, φ, nh
export function layersEditor(st, key, onChange) {
  const box = el("div", "dz-tbl-wrap")
  const draw = () => {
    box.textContent = ""
    const tb = el("table", "dz-edit")
    const hd = el("tr"); [L("Lapis", "Layer"), L("Tebal (m)", "Thickness (m)"), L("Jenis", "Type"), `γ (${uLab("G")})`, `cu (${uLab("Q")})`, "φ (°)", `nh (${uLab("G")}, 0 = auto)`, ""].forEach((h) => hd.append(el("th", null, h)))
    tb.append(hd)
    let z = 0
    st[key].forEach((ly, i) => {
      const tr = el("tr")
      tr.append(el("td", "dz-zz", `${nf(z, 1)}–${nf(z + ly.h, 1)} m`)); z += ly.h
      const num = (k, kind, lo, hi, dis) => { const td = el("td"); const inp = el("input"); inp.type = "text"; inp.inputMode = "decimal"; const fac = isConv(kind) ? uFac(kind) : 1; inp.value = fmtIn(ly[k] / fac); inp.disabled = !!dis
        inp.oninput = () => { const v = parseNum(inp.value); const ok = !isNaN(v) && v >= lo / fac && v <= hi / fac; inp.classList.toggle("bad", !ok); if (ok) { ly[k] = v * fac; onChange(false) } }
        inp.onchange = () => { draw(); onChange(false) }
        td.append(inp); return td }
      tr.append(num("h", "m", 0.2, 60))
      const tdT = el("td"), sel = el("select")
      ;[["clay", L("Lempung (cu)", "Clay (cu)")], ["sand", L("Pasir (φ)", "Sand (φ)")]].forEach(([k, v]) => { const o = el("option", null, v); o.value = k; if (ly.type === k) o.selected = true; sel.append(o) })
      sel.onchange = () => { ly.type = sel.value; draw(); onChange(false) }
      tdT.append(sel); tr.append(tdT)
      tr.append(num("g", "G", 12, 23), num("cu", "Q", 0, 1000, ly.type !== "clay"), num("phi", "°", 0, 45, ly.type !== "sand"), num("nh", "G", 0, 1e5, ly.type !== "sand"))
      const del = setLabel(el("button", "dz-x"), "✕"); del.type = "button"; del.title = L("Hapus lapis", "Remove layer"); del.disabled = st[key].length <= 1
      del.onclick = () => { st[key].splice(i, 1); draw(); onChange(false) }
      const td = el("td"); td.append(del); tr.append(td)
      tb.append(tr)
    })
    box.append(nameCells(tb, L("Hapus", "Remove")))
    const add = el("button", "dz-add", L("＋ Tambah lapis", "＋ Add layer")); add.type = "button"; add.disabled = st[key].length >= 40
    add.onclick = () => { const last = st[key][st[key].length - 1]; st[key].push({ ...last }); draw(); onChange(false) }
    box.append(add)
  }
  draw()
  return box
}

// Editor beban pengguna: baris {k, ped, P, Vx, Vy, Mx, My} di puncak pedestal / pile cap
export const LOAD_LABEL = () => ({ D: L("D: mati (struktur/peralatan kosong)", "D: dead (structure/empty equipment)"), Do: L("Do: isi operasi", "Do: operating contents"), Dt: L("Dt: isi uji hidrostatik", "Dt: hydrotest contents"),
  L: L("L: hidup/platform", "L: live/platform"), T: L("T: termal/gesek pipa", "T: thermal/pipe friction"), Wx: L("Wx: angin arah X", "Wx: wind X"), Wy: L("Wy: angin arah Y", "Wy: wind Y"),
  Ex: L("Ex: gempa arah X", "Ex: seismic X"), Ey: L("Ey: gempa arah Y", "Ey: seismic Y") })
export function loadsEditor(st, key, peds, onChange, opts = {}) {
  const box = el("div", "dz-tbl-wrap")
  const draw = () => {
    box.textContent = ""
    const tb = el("table", "dz-edit")
    const hd = el("tr")
    const cols = [L("Kasus", "Case"), ...(peds.length > 1 ? [L("Titik", "Point")] : []), `P (${uLab("F")})`, `Vx (${uLab("F")})`, `Vy (${uLab("F")})`, `Mx (${uLab("M")})`, `My (${uLab("M")})`, ""]
    cols.forEach((h) => hd.append(el("th", null, h))); tb.append(hd)
    st[key].forEach((r, i) => {
      const tr = el("tr")
      const tdK = el("td"), sel = el("select")
      Object.entries(opts.labels || LOAD_LABEL()).forEach(([k, v]) => { const o = el("option", null, v); o.value = k; if (r.k === k) o.selected = true; sel.append(o) })
      sel.onchange = () => { r.k = sel.value; onChange(false) }
      tdK.append(sel); tr.append(tdK)
      if (peds.length > 1) { const td = el("td"), s2 = el("select"); peds.forEach((p, j) => { const o = el("option", null, p); o.value = j; if ((r.ped || 0) === j) o.selected = true; s2.append(o) }); s2.onchange = () => { r.ped = Number(s2.value); onChange(false) }; td.append(s2); tr.append(td) }
      for (const [k, kind] of [["P", "F"], ["Vx", "F"], ["Vy", "F"], ["Mx", "M"], ["My", "M"]]) {
        const td = el("td"), inp = el("input"); inp.type = "text"; inp.inputMode = "text"; inp.value = fmtIn((r[k] || 0) / uFac(kind))
        inp.oninput = () => { const v = parseNum(inp.value); inp.classList.toggle("bad", isNaN(v)); if (!isNaN(v)) { r[k] = v * uFac(kind); onChange(false) } }
        td.append(inp); tr.append(td)
      }
      const del = setLabel(el("button", "dz-x"), "✕"); del.type = "button"; del.onclick = () => { st[key].splice(i, 1); draw(); onChange(false) }
      const td = el("td"); td.append(del); tr.append(td)
      tb.append(tr)
    })
    box.append(nameCells(tb, L("Hapus", "Remove")))
    const add = el("button", "dz-add", L("＋ Tambah beban", "＋ Add load")); add.type = "button"
    add.onclick = () => { st[key].push({ k: opts.defKey || "L", ped: 0, P: 0, Vx: 0, Vy: 0, Mx: 0, My: 0 }); draw(); onChange(false) }
    box.append(add)
    if (opts.note) box.append(el("p", "dz-note", opts.note))
  }
  draw()
  return box
}
// tambahkan beban pengguna ke kasus (vektor per pedestal [P, Vx, Vy, Mx, My])
export function addUserLoads(cases, rows, nPed) {
  for (const r of rows || []) {
    const k = r.k, j = Math.min(r.ped || 0, nPed - 1)
    if (!cases[k]) cases[k] = new Array(5 * nPed).fill(0)
    const v = [r.P || 0, r.Vx || 0, r.Vy || 0, r.Mx || 0, r.My || 0]
    v.forEach((x, q) => { cases[k][5 * j + q] += x })
  }
  for (const k of ["Wx", "Wy", "Ex", "Ey"]) if (!cases[k]) cases[k] = new Array(5 * nPed).fill(0)
  return cases
}

// ---------------------------------------------------------------- kombinasi beban
export function comboEditor(box, cmb, cases, out, onChange, opts = {}) {
  box.textContent = ""
  const cnt = { ASD: 0, LRFD: 0 }; out.forEach((c) => cnt[c.kind]++)
  const head = el("div", "dz-cmb-head")
  head.append(el("div", "dz-pill ok", `${out.length} ${L("kombinasi aktif", "active combinations")}`), el("div", "dz-pill", `ASD ${cnt.ASD}`), el("div", "dz-pill", `LRFD ${cnt.LRFD}`))
  box.append(head)
  const g = el("div", "dz-grid")
  g.append(field({ k: "ortho", type: "chk", lab: L("Gempa ortogonal 100%–30% (SNI 1726 §7.5.3)", "Orthogonal seismic 100%–30% (SNI 1726 §7.5.3)") }, cmb, onChange))
  if (!opts.tpls) g.append(field({ k: "wp", lab: L("Fraksi angin saat uji (Wp/W)", "Wind fraction during test (Wp/W)"), u: "", lo: 0, hi: 1, help: L("PIP STC01015: angin parsial selama uji hidrostatik.", "PIP STC01015: partial wind during hydrotest.") }, cmb, onChange))
  box.append(g)
  const tw = el("div", "dz-tw"), tb = el("table", "dz-cmb")
  const hd = el("tr"); [L("Aktif", "On"), L("Kode", "Code"), L("Jenis", "Type"), L("Kombinasi", "Combination"), L("Faktor (dapat diubah)", "Factors (editable)"), L("Acuan", "Ref."), L("Varian", "Variants"), L("Menentukan", "Governs")].forEach((h) => hd.append(el("th", null, h)))
  tb.append(hd)
  // kasus beban: W → semua kasus angin (Wx, Wy, Wx1…, Wy6), E → Ex/Ey, Dyn → Dyn1/Dyn2; modul boleh membawa templat kombinasinya sendiri (opts.tpls)
  const keysOf = (k) => (k === "W" || k === "Wp" ? Object.keys(cases).filter((q) => /^W[xy]\d*$/.test(q)) : k === "E" ? ["Ex", "Ey"] : k === "Dyn" ? ["Dyn1", "Dyn2"] : [k])
  const has = (k) => keysOf(k).some((q) => cases[q] && cases[q].some((x) => Math.abs(x) > 1e-12))
  for (const tpl of opts.tpls || COMBOS) {
    if (opts.hide && opts.hide.includes(tpl.id)) continue
    const relevant = tpl.need.every(has)
    const tr = el("tr", relevant ? "" : "dim")
    const td0 = el("td"), c = el("input"); c.type = "checkbox"; c.checked = cmb.en[tpl.id] !== false
    c.onchange = () => { cmb.en[tpl.id] = c.checked; onChange(true) }
    td0.append(c); tr.append(td0)
    const tdK = el("td"); tdK.append(el("span", "dz-kind k-" + tpl.kind, tpl.kind === "ASD" ? L("tak terfaktor", "unfactored") : L("terfaktor", "factored")))
    tr.append(el("td", "dz-code", tpl.id), tdK, el("td", null, comboName(tpl)))
    const tdF = el("td", "dz-fac")
    const f = { ...tpl.f, ...(cmb.fx[tpl.id] || {}) }
    for (const k of LOAD_KEYS) {
      if (!(k in tpl.f)) continue
      const lab = el("label", "dz-fi"), inp = el("input"); inp.type = "text"; inp.inputMode = "decimal"; inp.value = fmtIn(f[k])
      inp.onchange = () => { const v = parseNum(inp.value); if (!isNaN(v) && v >= 0 && v <= 3) { cmb.fx[tpl.id] = { ...(cmb.fx[tpl.id] || {}), [k]: v }; onChange(true) } else inp.value = fmtIn(f[k]) }
      lab.append(inp, el("span", null, k)); tdF.append(lab)
    }
    if (tpl.ev) tdF.append(el("span", "dz-ev", `${tpl.ev > 0 ? "+" : "−"}${nf(Math.abs(tpl.ev), 3)}SDS·D`))
    const gv = el("td", "dz-gv"); gv.dataset.base = tpl.id
    tr.append(tdF, el("td", "dz-ref", tpl.ref), el("td", "dz-n", String(out.filter((o) => o.base === tpl.id).length)), gv)
    tb.append(tr)
  }
  tw.append(nameCells(tb, L("Hapus", "Remove"))); box.append(tw)
  const rs = setLabel(el("button", "dz-add"), L("↺ Kembalikan faktor bawaan", "↺ Reset default factors")); rs.type = "button"
  rs.onclick = () => { cmb.en = {}; cmb.fx = {}; onChange(true) }
  box.append(rs)
}

// kolom "Menentukan" editor kombinasi: jumlah pemeriksaan yang ditentukan varian kombinasi ini, UR maks, ★ = penentu jenisnya (ASD / LRFD)
export function comboGovMark(box, res) {
  if (!box || !res) return
  const G = governBy(res.checks || [], res.combos || []), base = new Map((res.combos || []).map((c) => [c.id, c.base]))
  box.querySelectorAll("td.dz-gv").forEach((td) => {
    const b = td.dataset.base, cs = (res.checks || []).filter((c) => !c.info && c.combo && base.get(c.combo) === b)
    const w = cs.reduce((a, c) => (!a || (isFinite(c.ur) ? c.ur : 99) > (isFinite(a.ur) ? a.ur : 99) ? c : a), null)
    const star = ["ASD", "LRFD"].filter((k) => G[k].g && G[k].g.combo && base.get(G[k].g.combo) === b)
    mark(td, cs.length ? `${star.length ? "★ " : ""}${cs.length} ${L("cek", "chk")}, UR ${nf(w.ur, 2)}` : "–")
    td.title = w ? `${w.item} (${w.combo})` : ""
    td.className = "dz-gv" + (star.length ? " " + urClass(w.ur) : "")
  })
}

// ---------------------------------------------------------------- tampilan hasil
const prevUR = new Map(), prevVal = new Map()
export function urClass(ur) { return !isFinite(ur) || ur > 1.0001 ? "ubad" : ur > 0.9 ? "uwarn" : "uok" }
export function fmtCheck(c) {
  const conv = isConv(c.unit)
  const v = (x) => (typeof x === "number" ? nf(conv ? toDisp(c.unit, x) : x, (c.d ?? 2) + (conv ? uDp(c.unit) : 0)) : String(x))
  const unit = conv ? uName(c.unit) : c.unit
  return { dem: c.mode === "bool" ? (c.ok ? "✓" : "✗") : v(c.dem), cap: c.mode === "bool" ? "" : v(c.cap), unit, urTxt: c.info ? "–" : isFinite(c.ur) ? nf(c.ur, 3) : "∞" }
}
// kelompok yang dibuka/ditutup pengguna diingat selama halaman hidup; bawaan: kelompok bermasalah terbuka dan di depan, yang lolos terlipat
const GOPEN = new Map()
// Daftar pemeriksaan: satu kolom ke bawah, dikelompokkan; tiap baris = status | pemeriksaan (+ acuan, kombinasi) | demand / kapasitas | UR + batang
export function checksView(checks, key, onlyBad, kindF) {
  const box = el("div", "dz-checks")
  const real = checks.filter((c) => !c.info), nBad = real.filter((c) => !c.ok).length
  const sum = el("div", "dz-csum dz-in")
  ;[[L("Pemeriksaan", "Checks"), String(real.length), ""], [L("Memenuhi", "Passing"), String(real.length - nBad), "ok"], [L("Tidak memenuhi", "Failing"), String(nBad), nBad ? "bad" : ""], [L("Info", "Info"), String(checks.length - real.length), ""]]
    .forEach(([k, v, c]) => { const d = el("div", "dz-csum-i " + c); d.append(el("b", null, v), el("span", null, k)); sum.append(d) })
  box.append(sum)
  const groups = []
  for (const c of checks) { let g = groups.find((x) => x.n === c.grp); if (!g) groups.push(g = { n: c.grp, items: [] }); g.items.push(c) }
  let nn = 0
  groups.forEach((g) => { g.no = nn; nn += g.items.length; g.bad = g.items.filter((c) => !c.ok && !c.info).length })
  ;[...groups.filter((g) => g.bad), ...groups.filter((g) => !g.bad)].forEach((g, gi) => {
    const no = g.no
    const items = g.items.filter((c) => (!onlyBad || (!c.ok && !c.info)) && (!kindF || kindF === "all" || (c.kind || "none") === kindF))
    if (!items.length) return
    const sec = el("details", "dz-cgrp dz-in"); sec.style.setProperty("--i", gi)
    const bad = g.bad, gk = `${key}|${g.n}`
    sec.open = bad > 0 || (kindF && kindF !== "all") || GOPEN.get(gk) === true
    const worst = g.items.filter((c) => !c.info).reduce((a, b) => (!a || (isFinite(b.ur) ? b.ur : 99) > (isFinite(a.ur) ? a.ur : 99) ? b : a), null)
    const h = el("summary", "dz-cgh"); h.addEventListener("click", () => GOPEN.set(gk, !sec.open))
    h.append(el("b", null, g.n), el("span", "dz-cgn", `${g.items.length} ${L("pemeriksaan", "checks")}`))
    if (worst) h.append(el("span", "dz-ur " + urClass(worst.ur), `UR ${L("maks", "max")} ${fmtCheck(worst).urTxt}`))
    h.append(badge(el("span", "dz-pill"), bad ? "bad" : "ok", bad ? `${bad} ${L("tidak OK", "not OK")}` : L("semua OK", "all OK")))
    sec.append(h)
    const head = el("div", "dz-chk dz-chk-h")
    ;["#", L("Pemeriksaan", "Check"), L("Demand / kapasitas", "Demand / capacity"), L("Rasio UR", "Ratio UR"), "Status"].forEach((t) => head.append(el("span", null, t)))
    sec.append(head)
    items.forEach((c, i) => {
      const f = fmtCheck(c), id = `${key}|${c.grp}|${c.item}`
      const row = el("div", "dz-chk " + (c.info ? "info" : c.ok ? "ok" : "bad"))
      row.append(el("span", "dz-no", String(no + g.items.indexOf(c) + 1)))
      const it = el("div", "dz-it")
      it.append(el("span", "dz-item", c.item))
      const sub = el("span", "dz-sub2")
      if (c.kind) sub.append(el("span", "dz-kind k-" + c.kind, `${KSHORT()[c.kind]}${c.combo ? ", " + c.combo : c.env ? ", " + L("selubung", "envelope") : ""}`))
      if (c.ref) sub.append(el("span", "dz-ref", c.ref))
      if (c.note && c.note !== c.combo) sub.append(el("span", "dz-tag", c.combo && c.note.startsWith(c.combo) ? c.note.slice(c.combo.length).replace(/^\s*·?\s*/, "") || c.note : c.note))
      it.append(sub)
      row.append(it, el("span", "dz-num", c.mode === "bool" ? f.dem : `${f.dem} / ${f.cap} ${f.unit}`))
      const urc = el("div", "dz-urc")
      if (!c.info) {
        const bar = el("div", "dz-bar"), fill = el("i", urClass(c.ur)), mark = el("b")
        const target = Math.min(isFinite(c.ur) ? c.ur : 1.2, 1.2) / 1.2
        const from = prevUR.has(id) ? prevUR.get(id) : 0
        fill.style.transform = `scaleX(${from})`; mark.style.left = `${100 / 1.2}%`
        bar.append(fill, mark)
        urc.append(el("span", "dz-ur " + urClass(c.ur), f.urTxt), bar)
        requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.transform = `scaleX(${target})` }))
        prevUR.set(id, target)
      } else urc.append(el("span", "dz-ur", "–"))
      row.append(urc, el("span", "dz-stat " + (c.info ? "info" : c.ok ? "ok" : "bad"), c.info ? "Info" : c.ok ? "OK" : L("Tidak OK", "Not OK")))
      row.style.setProperty("--j", i)
      sec.append(row)
    })
    box.append(sec)
  })
  return box
}
export function metricsView(metrics, key) {
  const m = el("div", "dz-metrics")
  metrics.forEach((x, i) => {
    const c = el("div", "dz-metric dz-in fx-edge" + (x.cls ? " " + x.cls : "")); c.style.setProperty("--i", i)
    const v = el("div", "mv")
    c.append(el("div", "ml", x.lab), v)
    if (x.sub) c.append(el("div", "ms", x.sub))
    m.append(c)
    const id = key + "|" + x.lab
    if (typeof x.val === "number" && isFinite(x.val)) countUp(v, prevVal.has(id) ? prevVal.get(id) : 0, x.val, x.d ?? 1, x.unit || "")
    else if (typeof x.val === "string" && /\d/.test(x.val)) rollKey(v, x.val + (x.unit ? " " + x.unit : ""), id)
    else v.textContent = (typeof x.val === "number" ? nf(x.val, x.d ?? 1) : x.val) + (x.unit ? " " + x.unit : "")
    prevVal.set(id, x.val)
  })
  return m
}
function countUp(node, a, b, d, unit) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches
  if (reduce || a === b) { node.textContent = nf(b, d) + (unit ? " " + unit : ""); return }
  const t0 = performance.now(), dur = 650
  const step = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); node.textContent = nf(a + (b - a) * e, d) + (unit ? " " + unit : ""); if (k < 1) requestAnimationFrame(step) }
  requestAnimationFrame(step)
}
export function tableView(t) {
  const w = el("div", "dz-tw dz-in")
  if (t.title) w.append(el("div", "dz-tt", t.title))
  const tb = el("table", "dz-res"), hr = el("tr")
  t.cols.forEach((c, j) => { const th = el("th", t.align && t.align[j] === "r" ? "r" : "", c); hr.append(th) })
  tb.append(hr)
  t.rows.forEach((r) => {
    const tr = el("tr", r.cls || "")
    ;(r.cells || r).forEach((c, j) => { const td = el("td", t.align && t.align[j] === "r" ? "r" : ""); td.textContent = cellStr(c, t.dec && t.dec[j]); tr.append(td) })
    tb.append(tr)
  })
  w.append(tb)
  if (t.note) w.append(el("p", "dz-note", t.note))
  return w
}
export const cellStr = (c, d) => (c == null ? "" : typeof c === "number" ? (d === "g0" ? grp0(c) : nf(c, d ?? 2)) : String(c))

// ---------------------------------------------------------------- ekspor
function dl(name, bytes, mime) {
  const a = el("a"); a.href = URL.createObjectURL(new Blob([bytes], { type: mime })); a.download = name
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove() }, 1500)
}
async function svgToJpeg(svg, scale = 2) {
  const vb = (svg.getAttribute("viewBox") || "0 0 800 500").split(/\s+/).map(Number)
  const w = Math.round(vb[2] * scale), h = Math.round(vb[3] * scale)
  const s = svg.cloneNode(true); s.setAttribute("width", w); s.setAttribute("height", h); s.setAttribute("xmlns", svgNS)
  s.querySelectorAll("[class]").forEach((n) => n.removeAttribute("class"))
  const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(s))
  const img = new Image()
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url })
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h
  const g = cv.getContext("2d"); g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h)
  const blob = await new Promise((res) => cv.toBlob(res, "image/jpeg", 0.9))
  return { bytes: new Uint8Array(await blob.arrayBuffer()), w, h }
}
const fileStamp = (d) => { const p = (x) => String(x).padStart(2, "0"); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}` }
// riwayat revisi dokumen untuk PDF/Excel: kolom & baris (baris terbaru di bawah, seperti blok revisi gambar)
const REV_COLS = () => ["Rev.", L("Tanggal", "Date"), L("Uraian", "Description"), L("Dibuat", "Prepared"), L("Diperiksa", "Checked"), L("Disetujui", "Approved")]
export const revRows = (P) => (Array.isArray(P && P.revs) ? P.revs : []).filter((r) => r && Object.values(r).some((v) => String(v || "").trim())).map((r) => [r.rev, r.date, r.desc, r.by, r.chk, r.app].map((v) => String(v ?? "") || "–"))
const LBL = () => ({ suite: L("DESAIN PONDASI", "FOUNDATION DESIGN"), project: L("Proyek", "Project"), client: L("Klien", "Client"), doc: L("No. dokumen", "Document no."), rev: "Rev.", eng: L("Dihitung", "Prepared"),
  chk: L("Diperiksa", "Checked"), app: L("Disetujui", "Approved"), loc: L("Lokasi", "Location"), date: L("Tanggal", "Date"), units: L("Satuan", "Units"), codes: L("Acuan", "Codes"), allOk: L("SEMUA PEMERIKSAAN OK", "ALL CHECKS OK"), notOk: L("ADA PEMERIKSAAN YANG TIDAK MEMENUHI", "SOME CHECKS NOT SATISFIED"),
  param: L("Parameter", "Parameter"), value: L("Nilai", "Value"), check: L("Pemeriksaan", "Check"), ref: L("Acuan", "Reference"), dem: "Demand", cap: L("Kapasitas", "Capacity"), unit: L("Satuan", "Unit"), status: "Status",
  combo: L("Kombinasi", "Combination"), foot: L("YMD-CAL, kalkulator desain offline", "YMD-CAL, offline design calculator"), page: L("Hal.", "Page") })

// out: hasil modul (title, sub, refs, metrics, kv, tables, checks, notes, drawings), S: state global
export function buildReport(out, S, now) {
  const g = govern(out.checks)
  const ok = out.checks.every((c) => c.ok || c.info)
  const unitsTxt = units.sys === "si" ? "SI (kN, kN·m, kPa, MPa)" : units.sys === "us" ? L("US (kip, kip·ft, ksf, in, ft, ksi; gambar & lembar hitung dalam SI)", "US (kip, kip·ft, ksf, in, ft, ksi; drawings & calc sheets in SI)") : L("Metrik-ton (tf, tf·m, t/m², MPa)", "Metric-ton (tf, tf·m, t/m², MPa)")
  const metrics = out.metrics.map((m) => [m.lab, (typeof m.val === "number" ? nf(m.val, m.d ?? 1) : m.val) + (m.unit ? " " + m.unit : "")])
  const gf = g ? fmtCheck(g) : null
  return { title: out.title, sub: out.sub, refs: out.refs, project: S.project, stamp: stamp(now), copy: copyright(now), author: AUTHOR, units: unitsTxt, ok,
    banner: out.checks.length ? null : (out.banner || L("RINGKASAN DATA PROYEK", "PROJECT DATA SUMMARY")),
    gov: g ? `${L("Menentukan", "Governing")}: ${g.item}, UR ${gf.urTxt}${g.kind ? ", " + KSHORT()[g.kind] + (comboTxt(g, out.combos) ? " " + comboTxt(g, out.combos) : "") : g.note ? " (" + g.note + ")" : ""}` : (out.govTxt || ""), govLines: out.checks.length ? govLines(out) : [], metrics, g }
}
export function exportBar(box, getOut, S) {
  box.textContent = ""
  const h = el("div", "dz-exp-h"), hint = el("span", "hint", L("Excel (.xlsx) dan PDF dengan hak cipta & cap waktu.", "Excel (.xlsx) and PDF with copyright & timestamp.")); h.append(el("b", null, L("Ekspor laporan hitungan", "Export calculation report")), hint)
  const g = el("div", "dz-exp")
  const bx = el("button", "dz-btn xl"), bp = el("button", "dz-btn pdf"), bpr = el("button", "dz-btn ghost")
  bx.innerHTML = `<span class="ic">${icoHTML("sheet")}</span><span><b>Excel</b><small>.xlsx</small></span>`; bp.innerHTML = `<span class="ic">${icoHTML("filepdf")}</span><span><b>PDF</b><small>${L("lembar hitungan", "calc sheet")}</small></span>`
  bpr.innerHTML = `<span class="ic">${icoHTML("print")}</span><span><b>${L("Cetak", "Print")}</b><small>${L("dari peramban", "from browser")}</small></span>`
  ;[bx, bp, bpr].forEach((b) => { b.type = "button" })
  const fname = (o, now, ext) => `YMD_${o.file}_${(S.project.doc || "calc").replace(/[^\w-]+/g, "_")}_${fileStamp(now)}.${ext}`
  const busy = (b, on) => { b.disabled = on; b.classList.toggle("busy", on) }
  bx.onclick = () => { busy(bx, true); try { const o = getOut(); const now = new Date(); dl(fname(o, now, "xlsx"), xlsxFrom(o, S, now), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") } finally { busy(bx, false) } }
  bp.onclick = async () => {
    busy(bp, true)
    try {
      const o = getOut(), now = new Date(), rep = buildReport(o, S, now)
      const shoot = async (o2) => { const imgs = []; for (const d of o2.drawings || []) { try { imgs.push({ ...(await svgToJpeg(d.make("print"))), cap: d.cap, maxH: d.maxH }) } catch (e) { /* gambar dilewati */ } } return imgs }
      if (o.chapters) {
        rep.sections = []
        for (let i = 0; i < o.chapters.length; i++) {
          const ch = o.chapters[i], letter = i < 26 ? String.fromCharCode(65 + i) : `Z${i - 25}`
          rep.sections.push({ h: `${letter}. ${ch.title}`, text: ch.sub ? [ch.sub] : undefined })
          rep.sections.push(...pdfSections(ch.out, ch.noImg ? [] : await shoot(ch.out), letter + "."))
        }
        if (o.notes && o.notes.length) rep.sections.push({ h: L("Catatan umum", "General notes"), text: o.notes })
      } else rep.sections = pdfSections(o, await shoot(o))
      const rv = revRows(S.project)
      if (rv.length) rep.sections.unshift({ h: L("Riwayat revisi", "Revision history"), table: { cols: REV_COLS(), rows: rv, w: [7, 13, 38, 14, 14, 14], fs: 7.2 } })
      dl(fname(o, now, "pdf"), reportPdf(rep, { ...LBL(), ...(o.suite ? { suite: o.suite } : {}) }), "application/pdf")
    } finally { busy(bp, false) }
  }
  bpr.onclick = () => window.print()
  g.append(bx, bp, bpr)
  // DXF: tombol hanya muncul bila hasil ini punya gambar berskala; diperiksa sesudah layar tergambar
  setTimeout(async () => {
    const o0 = getOut(); if (!o0 || !(o0.drawings || o0.chapters)) return
    let X; try { X = await import("./dxf.js") } catch { return }
    if (!g.isConnected || !X.hasDxf(o0)) return
    const bd = el("button", "dz-btn ghost dxf"); bd.type = "button"
    bd.innerHTML = `<span class="ic">${icoHTML("filedxf")}</span><span><b>DXF</b><small>${L("skala 1:1, mm", "1:1 scale, mm")}</small></span>`
    bd.onclick = () => {
      busy(bd, true)
      try {
        const o = getOut(), now = new Date(), r = X.dxfFrom(o, [S.project.name, S.project.doc, stamp(now)].filter(Boolean).join(" · "))
        if (!r.n) { toast(L("Tidak ada gambar berskala untuk DXF.", "No drawing to scale for DXF."), { ms: 5000 }); return }
        dl(fname(o, now, "dxf"), r.text, "application/dxf")
        toast(L(`DXF berisi ${r.n} gambar berskala.`, `DXF holds ${r.n} ${r.n === 1 ? "drawing" : "drawings"} to scale.`) + (r.skip ? " " + L(`${r.skip} diagram atau skema tidak ikut.`, `${r.skip} ${r.skip === 1 ? "diagram or schematic" : "diagrams or schematics"} left out.`) : ""), { ms: 6000 })
      } catch (e) { toast(L("DXF gagal dibuat. Pakai PDF untuk sementara.", "DXF could not be made. Use the PDF for now."), { ms: 6000 }) } finally { busy(bd, false) }
    }
    bpr.before(bd); g.classList.add("n4")
    hint.textContent = L("Excel dan PDF untuk laporan dengan cap waktu, DXF untuk drafter: gambar berskala penuh dengan lapis bernama.", "Excel and PDF for the timestamped report, DXF for the drafter: full-scale drawings on named layers.")
  }, 0)
  box.append(h, g, el("p", "dz-copy", `© ${AUTHOR}, ${L("cap waktu ditambahkan saat ekspor", "timestamp added on export")} (DD/MM/YYYY - HH:MM)`))
}
function kvRows(kv) { return kv.map(([a, b, u, d]) => [a, typeof b === "number" ? nf(b, d ?? 3) : String(b ?? ""), u || ""]) }
// lebar kolom (%) tabel kombinasi PDF: kode, nama, rumus, faktor D, [gaya…], jumlah cek, UR, pemeriksaan kritis
const cmbW = (n) => { const fx = [8, 12, 19, 6], tl = [6, 6, 15], nF = n - 7, rem = 100 - 72; return nF > 0 ? [...fx, ...Array(nF).fill(rem / nF), ...tl] : [...fx, ...tl].map((x) => x * 100 / 72) }
export function pdfSections(o, imgs, prefix = "") {
  const sec = []
  let n = 1
  const H = (t) => `${prefix}${n++}. ${t}`
  for (const blk of o.kv) sec.push({ h: H(blk.title), kv: kvRows(blk.rows) })
  imgs.forEach((im, i) => sec.push({ h: i === 0 ? H(L("Gambar", "Drawings")) : "", img: im }))
  ;(o.steps || []).forEach((st, i) => sec.push({ h: i === 0 ? H(L("Lembar perhitungan", "Calculation sheet")) : "", note: st.h, table: { cols: [L("Besaran", "Quantity"), L("Rumus", "Formula"), L("Substitusi", "Substitution"), L("Hasil", "Result")], rows: st.rows, w: [24, 32, 28, 16], align: ["l", "l", "l", "r"], fs: 6.9 } }))
  for (const t of o.tables) sec.push({ h: H(t.title), note: t.note, table: { cols: t.cols, rows: t.rows.map((r) => (r.cells || r).map((c, j) => cellStr(c, t.dec && t.dec[j]))), align: t.align ? t.align.map((a) => (a === "r" ? "r" : "l")) : undefined } })
  ;(o.mtoExtra || []).concat(mtoTables(o.mto, o.mtoW, "", o.mtoC)).forEach((t) => sec.push({ h: H(t.title), note: t.note, table: { cols: t.cols, rows: t.rows.map((r) => (r.cells || r).map((c, j) => cellStr(c, t.dec && t.dec[j]))), align: t.align, w: t.cols.length === 8 ? [4, 12, 28, 26, 8, 7, 7, 8] : undefined, fs: t.cols.length === 8 ? 6.6 : undefined } }))
  ;(o.cmbTables || []).forEach((t, i) => sec.push({ h: H(t.title), note: t.note, table: { cols: t.cols, rows: t.rows.map((r) => (r.cells || r).map((c, j) => cellStr(c, t.dec && t.dec[j]))), align: t.align, fs: i ? 6.0 : 6.9, w: t.kind ? cmbW(t.cols.length) : [22, 7, 28, 6, 11, 26] } }))
  if (o.checks.length) sec.push({ h: H(L("Pemeriksaan (rasio pemanfaatan UR = demand/kapasitas)", "Checks (utilisation ratio UR = demand/capacity)")), checks: o.checks.map((c) => ({ ...c, ...fmtCheck(c), item: `${c.item}`, note: c.kind ? kindNote(c) : c.note, ref: c.ref })) })
  if (o.notes && o.notes.length) sec.push({ h: H(L("Catatan & batasan", "Notes & limitations")), text: o.notes })
  return sec.filter((s) => s.h || s.img || s.table || s.kv || s.checks || s.text)      // bagian lanjutan tanpa judul (langkah ke-2 dst.) tetap ikut
}
// gaya angka Excel menurut desimal kolom ("g0" = ribuan tanpa desimal, mis. Rupiah)
const nSt = (d) => (d === "g0" ? ST.g0 : d === 0 ? ST.n0 : d === 1 ? ST.n1 : d >= 3 ? ST.n3 : ST.n2)
function xlsxFrom(o, S, now) {
  const rep = buildReport(o, S, now), head = `&L&"Calibri,Bold"YMD-CAL, ${o.title}&R${S.project.doc || ""}`, foot = `&L${copyright(now)}&C${L("Hal.", "Page")} &P / &N&R${AUTHOR}`
  const cp = [{ v: copyright(now), s: ST.copy }]
  const sum = [[{ v: o.title, s: ST.title }], [{ v: o.sub, s: ST.sub }], [{ v: `${L("Acuan", "Codes")}: ${o.refs}`, s: ST.sub }], []]
  const P = S.project
  ;[[L("Proyek", "Project"), P.name], [L("Klien", "Client"), P.client], ...(P.loc ? [[L("Lokasi", "Location"), P.loc]] : []), [L("No. dokumen", "Document no."), P.doc], ["Rev.", P.rev], [L("Dihitung", "Prepared"), P.eng], [L("Diperiksa", "Checked"), P.chk], [L("Disetujui", "Approved"), P.app], [L("Tanggal", "Date"), stamp(now)], [L("Satuan", "Units"), rep.units]]
    .forEach(([a, b]) => sum.push([{ v: a, s: ST.lab }, { v: b || "–", s: ST.text }]))
  const rv = revRows(P)
  if (rv.length) { sum.push([], [{ v: L("Riwayat revisi", "Revision history"), s: ST.sec }], REV_COLS().map((v) => ({ v, s: ST.head }))); rv.forEach((r) => sum.push(r.map((v) => ({ v, s: ST.text })))) }
  sum.push([], [{ v: rep.banner || (rep.ok ? L("SEMUA PEMERIKSAAN OK", "ALL CHECKS OK") : L("ADA PEMERIKSAAN YANG TIDAK MEMENUHI", "SOME CHECKS NOT SATISFIED")), s: rep.banner ? ST.sec : rep.ok ? ST.ok : ST.bad }], [{ v: rep.gov, s: ST.text }], ...(rep.govLines || []).map((t) => [{ v: "• " + t, s: ST.text }]), [])
  sum.push([{ v: L("Ringkasan", "Summary"), s: ST.head }, { v: L("Nilai", "Value"), s: ST.head }])
  rep.metrics.forEach(([a, b]) => sum.push([{ v: a, s: ST.text }, { v: b, s: ST.text }]))
  sum.push([], cp)
  const kvS = [[{ v: L("Data masukan", "Input data"), s: ST.title }], []]
  for (const blk of o.kv) { kvS.push([{ v: blk.title, s: ST.sec }, { v: "", s: ST.sec }, { v: "", s: ST.sec }]); kvS.push([{ v: L("Parameter", "Parameter"), s: ST.head }, { v: L("Nilai", "Value"), s: ST.head }, { v: L("Satuan", "Unit"), s: ST.head }]); blk.rows.forEach(([a, b, u, d]) => kvS.push([{ v: a, s: ST.text }, { v: b, s: typeof b === "number" ? (d === 0 ? ST.n0 : d === 1 ? ST.n1 : d >= 3 ? ST.n3 : ST.n2) : ST.text }, { v: u || "", s: ST.text }])); kvS.push([]) }
  kvS.push(cp)
  const tabS = [[{ v: L("Beban, kombinasi & hasil", "Loads, combinations & results"), s: ST.title }], []]
  for (const t of o.tables) {
    tabS.push([{ v: t.title, s: ST.sec }, ...t.cols.slice(1).map(() => ({ v: "", s: ST.sec }))])
    tabS.push(t.cols.map((c) => ({ v: c, s: ST.head })))
    t.rows.forEach((r) => tabS.push((r.cells || r).map((c, j) => (typeof c === "number" ? { v: c, s: nSt(t.dec && t.dec[j]) } : { v: c ?? "", s: ST.text }))))
    if (t.note) tabS.push([{ v: t.note, s: ST.sub }])
    tabS.push([])
  }
  tabS.push(cp)
  const ck = [[{ v: L("Pemeriksaan desain", "Design checks"), s: ST.title }], [{ v: L("UR = demand / kapasitas (untuk syarat minimum: syarat / nilai). UR ≤ 1,0 memenuhi.", "UR = demand / capacity (for minimum requirements: required / provided). UR ≤ 1.0 passes."), s: ST.sub }], [],
    ["#", L("Kelompok", "Group"), L("Pemeriksaan", "Check"), L("Acuan", "Reference"), "Demand", L("Kapasitas", "Capacity"), L("Satuan", "Unit"), "UR", "Status", L("Jenis", "Type"), L("Kombinasi", "Combination"), L("Catatan", "Note")].map((v) => ({ v, s: ST.head }))]
  o.checks.forEach((c, i) => {
    const conv = isConv(c.unit), num = (x) => (typeof x === "number" ? { v: conv ? toDisp(c.unit, x) : x, s: c.d === 0 ? ST.n0 : c.d === 1 ? ST.n1 : c.d >= 3 ? ST.n3 : ST.n2 } : { v: String(x), s: ST.text })
    ck.push([{ v: i + 1, s: ST.n0 }, { v: c.grp, s: ST.text }, { v: c.item, s: ST.text }, { v: c.ref, s: ST.text }, c.mode === "bool" ? { v: c.ok ? "✓" : "✗", s: ST.text } : num(c.dem), c.mode === "bool" ? { v: "", s: ST.text } : num(c.cap),
      { v: conv ? uName(c.unit) : c.unit, s: ST.text }, c.info ? { v: "–", s: ST.info } : { v: isFinite(c.ur) ? c.ur : "∞", s: ST.n3 }, { v: c.info ? "Info" : c.ok ? "OK" : L("Tidak OK", "Not OK"), s: c.info ? ST.info : c.ok ? ST.ok : ST.bad },
      { v: c.kind ? KSHORT()[c.kind] : "", s: ST.text }, { v: c.kind ? comboTxt(c, o.combos) : "", s: ST.text }, { v: c.note && c.note !== c.combo ? c.note : "", s: ST.text }])
  })
  ck.push([], cp)
  if (o.notes && o.notes.length) { ck.push([], [{ v: L("Catatan & batasan", "Notes & limitations"), s: ST.sec }]); o.notes.forEach((t) => ck.push([{ v: "• " + t, s: ST.sub }])) }
  const stS = [[{ v: L("Lembar perhitungan langkah demi langkah", "Step-by-step calculation sheet"), s: ST.title }], []]
  for (const st of o.steps || []) {
    stS.push([{ v: st.h, s: ST.sec }, { v: "", s: ST.sec }, { v: "", s: ST.sec }, { v: "", s: ST.sec }])
    stS.push([L("Besaran", "Quantity"), L("Rumus", "Formula"), L("Substitusi", "Substitution"), L("Hasil", "Result")].map((v) => ({ v, s: ST.head })))
    st.rows.forEach((r) => stS.push(r.map((v, j) => ({ v: v ?? "", s: j === 0 ? ST.lab : ST.text }))))
    stS.push([])
  }
  stS.push(cp)
  const cmbT = o.cmbTables || [], cmbS = [[{ v: L("Kombinasi beban: tak terfaktor (ASD) & terfaktor (LRFD)", "Load combinations: unfactored (ASD) & factored (LRFD)"), s: ST.title }], []]
  for (const t of cmbT) {
    cmbS.push([{ v: t.title, s: ST.sec }, ...t.cols.slice(1).map(() => ({ v: "", s: ST.sec }))])
    cmbS.push(t.cols.map((c) => ({ v: c, s: ST.head })))
    t.rows.forEach((r) => cmbS.push((r.cells || r).map((c, j) => (typeof c === "number" ? { v: c, s: (t.dec && t.dec[j]) === 0 ? ST.n0 : (t.dec && t.dec[j]) >= 3 ? ST.n3 : ST.n2 } : { v: c ?? "", s: (r.cls === "gov" && j === 0) ? ST.ok : ST.text }))))
    if (t.note) cmbS.push([{ v: t.note, s: ST.sub }])
    cmbS.push([])
  }
  cmbS.push(cp)
  const mtT = [...(o.mtoExtra || []), ...mtoTables(o.mto, o.mtoW, "", o.mtoC)]
  const mtoSheet = (ts, title) => {
    const rows = [[{ v: title, s: ST.title }], [{ v: L("Kuantitas bersih dari geometri desain; total = bersih × (1 + susut %).", "Net quantities from the design geometry; total = net × (1 + waste %)."), s: ST.sub }], []]
    for (const t of ts) {
      rows.push([{ v: t.title, s: ST.sec }, ...t.cols.slice(1).map(() => ({ v: "", s: ST.sec }))])
      rows.push(t.cols.map((c) => ({ v: c, s: ST.head })))
      t.rows.forEach((r) => rows.push((r.cells || r).map((c, j) => (typeof c === "number" ? { v: c, s: nSt(t.dec && t.dec[j]) } : { v: c ?? "", s: ST.text }))))
      if (t.note) rows.push([{ v: t.note, s: ST.sub }])
      rows.push([])
    }
    rows.push(cp)
    return rows
  }
  const mtSum = mtT.filter((t) => t.cols.length !== 8), mtDet = mtT.filter((t) => t.cols.length === 8)
  const wTab = Math.max(...o.tables.map((t) => t.cols.length), 3)
  return buildXlsx([
    { name: L("Ringkasan", "Summary"), rows: sum, widths: [34, 44], merges: ["A1:B1", "A2:B2", "A3:B3"], head, foot },
    { name: L("Masukan", "Inputs"), rows: kvS, widths: [46, 18, 14], head, foot },
    { name: L("Langkah perhitungan", "Calculation steps"), rows: stS, widths: [34, 46, 46, 22], head, foot },
    { name: L("Beban & hasil", "Loads & results"), rows: tabS, widths: Array.from({ length: wTab }, (_, i) => (i === 0 ? 16 : i === 1 ? 30 : 13)), head, foot },
    { name: L("Pemeriksaan", "Checks"), rows: ck, widths: [5, 22, 56, 22, 12, 12, 9, 9, 10, 14, 34, 20], head, foot },
    ...(cmbT.length ? [{ name: L("Kombinasi", "Combinations"), rows: cmbS, widths: [16, 30, 40, 12, 12, 12, 12, 12, 12, 12, 10, 44], head, foot }] : []),
    ...(mtSum.length ? [{ name: L("MTO ringkasan", "MTO summary"), rows: mtoSheet(mtSum, L("Material Take-Off (MTO): ringkasan", "Material Take-Off (MTO): summary")), widths: [40, 14, 14, 16, 12, 12], head, foot }] : []),
    ...(mtDet.length ? [{ name: L("MTO rincian", "MTO detail"), rows: mtoSheet(mtDet, L("Material Take-Off (MTO): rincian", "Material Take-Off (MTO): breakdown")), widths: [6, 22, 52, 44, 12, 8, 9, 12], head, foot }] : []),
  ], { title: o.title, author: AUTHOR, rights: copyright(now) })
}

// ---------------------------------------------------------------- gerak: kartu muncul saat terlihat
let io = null
export function reveal(root) {
  if (!("IntersectionObserver" in self)) { root.querySelectorAll(".dz-in").forEach((n) => n.classList.add("on")); return }
  io = io || new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("on"); io.unobserve(e.target) } }), { rootMargin: "0px 0px -6% 0px" })
  root.querySelectorAll(".dz-in:not(.on)").forEach((n) => io.observe(n))
}
export const SITE_OPTS = () => ({ cls: Object.fromEntries(SITES.map((s) => [s, s])) })
export { lang }
