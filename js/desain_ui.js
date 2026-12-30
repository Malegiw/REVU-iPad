// Halaman "Desain": hub kalkulator + halaman modul (formulir, beban, kombinasi, hasil beranimasi, ekspor Excel/PDF).
// Rumus ada di js/desain/*.js (fungsi murni, diuji di tests/suite_desain.js). Teks dua bahasa lewat L(id, en).
import { L, lang, units, nf, grp0, AUTHOR, govern, uName, setCode, relabel, edLabel, windCode, aciCode, setUnits, SYS_NAMES } from "./desain/core.js"
import { el, loadState, rawState, saveState, siteCtx, renderForm, comboEditor, comboGovMark, checksView, metricsView, tableView, exportBar, reveal, field, fmtCheck, urClass, parseNum } from "./desain/ui.js"
import { tagChecks, comboTables, governBy, KIND, KSHORT, KDESC, comboTxt } from "./desain/kombinasi.js"
import { glide, badge } from "./fx.js"
import { revEditor } from "./desain/rows.js"
import * as tiang from "./desain/m_tiang.js"
import * as tangki from "./desain/m_tangki.js"
import * as vessel from "./desain/m_vessel.js"
import * as dinamis from "./desain/m_dinamis.js"
import * as trafo from "./desain/m_trafo.js"
import * as pole from "./desain/m_pole.js"
import * as pipesup from "./desain/m_pipesup.js"
import * as gedung from "./desain/m_gedung.js"
import * as drainase from "./desain/m_drainase.js"
import * as sambungan from "./desain/m_sambungan.js"
import * as rangka from "./desain/m_rangka.js"
import * as angin from "./desain/m_angin.js"
import * as galian from "./desain/m_galian.js"
import * as jalan from "./desain/m_jalan.js"
import * as dinding from "./desain/m_dinding.js"
import * as tanggul from "./desain/m_tanggul.js"
import { projLoad, projSave, soilDS, soilDSOf, seisSite, stepper, modSoil } from "./project.js"
import { ico, icoHTML, mark, setLabel, MOD_ICO } from "./icons.js"
import { QA_METHOD } from "./desain/soil.js"
import { saveButton, openPanel } from "./simpan.js"
import { W0, WLAB, mtoTables, mtoKey, C0, costRows } from "./desain/mto.js"
import { whyOf } from "./desain/saran.js"
import { asCase, settleDetail } from "./desain/settle_view.js"
import { critFields, CRIT_NOTE, settleBody, mountManualSettle } from "./penurunan_ui.js"
import { loadPins, hasPins, reqRows, rtsChecks, applyRows, seedModule, valTxt as rtsVal, limTxt as rtsLim, applyTxt as rtsApplyTxt } from "./desain/rtsreq.js"

export const MODS = [tiang, tangki, vessel, dinamis, trafo, pole, pipesup, gedung, rangka, sambungan, angin, galian, dinding, tanggul, jalan, drainase]
const CMB0 = () => ({ en: {}, fx: {}, ortho: false, wp: 0.5 })
function defaults() {
  return {
    units: "si", project: { name: "", client: "", doc: "", rev: "0", eng: AUTHOR, chk: "" },
    site: { V: 32, exp: "C", Kzt: 1, Kd: 0.95, Ss: 0.8, S1: 0.35, cls: "SD", TL: 8 },
    m: Object.fromEntries(MODS.map((m) => [m.id, m.defaults()])), cmb: Object.fromEntries(MODS.map((m) => [m.id, CMB0()])), mto: { ...W0 }, cost: C0(),
  }
}

// konteks hitung bersama: angin dari data lokasi Desain, gempa & tanah & kriteria penurunan dari data proyek (tab Gempa / Tanah / Penurunan)
// st: masukan modul — sumber data tanah (modSoil): titik acuan proyek ★, titik lain dari bank data tanah (st.soilPt), atau data modul
// (st.soilSrc = "own", st.soilOwn). Titik/data itu dipakai untuk qa, tiang, penurunan, dan kelas situs otomatis modul.
export const ownSoil = (st) => !!(st && st.soilSrc === "own" && st.soilOwn && Array.isArray(st.soilOwn.layers) && st.soilOwn.layers.length)
export function designCtx(S, P, cmb, st) {
  setCode(P.codes)
  const ms = modSoil(st, P), soil = ms.kind === "ref" ? soilDS(P) : soilDSOf(ms.so, P)
  const ss = seisSite(P, ms.kind === "ref" ? null : soil)
  const sc = siteCtx({ ...S.site, Ss: ss.Ss, S1: ss.S1, cls: ss.cls, TL: ss.TL })
  return { ...sc, ss, soil, soilOwn: ms.kind === "own", soilPt: ms, mtoW: { ...W0, ...((S && S.mto) || {}) }, mtoC: costOk(S && S.cost), bear: P.bear, settle: P.settle, pile: P.pile, rtsPins: loadPins(), cmbOpts: { SDS: sc.sp.SDS, wpFrac: cmb.wp, ortho: cmb.ortho, enabled: cmb.en, factors: cmb.fx } }
}
// teks sumber data tanah modul (ringkasan masukan, penurunan, laporan)
export function soilSrcTxt(ms) {
  if (!ms || ms.kind === "own") return L("diisi di modul ini", "entered in this module")
  const nm = ms.so.name || "–", tp = ms.so.tpl ? L(", ⚠︎ data contoh, belum diisi", ", ⚠︎ sample data, not entered yet") : ""
  if (ms.kind === "pt") return L(`titik ${nm} (bank data tanah, tab Tanah)${tp}`, `point ${nm} (soil data bank, Soil tab)${tp}`)
  return (ms.lost ? L("titik yang dipilih sudah dihapus → ", "selected point was deleted → ") : "") + L(`titik acuan proyek ★ ${nm} (tab Tanah)${tp}`, `project reference point ★ ${nm} (Soil tab)${tp}`)
}
// ringkasan sumber data tanah di bagian "Ringkasan data masukan" (ikut lembar hitung, PDF & Excel)
function withSoil(m, out, st, c) {
  if (!c.soil || st.soilSrc === "manual") return out
  const ds = c.soil, f = ds.fill, so = c.soilPt && c.soilPt.so
  const loc = so && (so.x != null || so.y != null || so.elev != null) ? [[L("Lokasi titik", "Point location"), [so.x != null ? `X ${nf(so.x, 2)}` : "", so.y != null ? `Y ${nf(so.y, 2)}` : "", so.elev != null ? `${L("elev.", "elev.")} ${nf(so.elev, 2)} m` : ""].filter(Boolean).join(", ")]] : []
  out.kv = [{ title: L("Data tanah", "Soil data"), rows: [
    [L("Sumber data tanah", "Soil data source"), soilSrcTxt(c.soilPt)],
    [L("Titik penyelidikan", "Investigation point"), `${ds.name || "–"}, ${ds.test === "cpt" ? "CPT" : "N-SPT"}, ${ds.layers.length} ${L("baris", "rows")}, ${nf(ds.depth, 1)} m`], ...loc,
    [L("Muka air tanah", "Groundwater"), ds.gwt, "m", 2],
    [L("Kelas situs (gempa)", "Site class (seismic)"), `${c.ss.cls}${c.ss.auto ? `, ${L("otomatis dari data tanah ini", "automatic from this soil data")}, N̄ ${nf(c.ss.sc.Nbar, 1)}` : `, ${L("manual (tab Gempa)", "manual (Seismic tab)")}`}`],
    ...(f ? [[L("Timbunan / penurunan MAT", "Fill / groundwater lowering"), `H ${nf(f.H, 2)} m, ΔMAT ${nf(f.dGwt, 2)} m, ${f.meth === "conv" ? L("konvensional", "conventional") : L("terpadu Fellenius", "Fellenius unified")}`]] : [])] }, ...(out.kv || [])]
  return out
}
// harga satuan tersimpan: mata uang ≤ 8 huruf, harga ≥ 0 (maks. 200 kunci), overhead & PPN 0–100 %
export function costOk(c) {
  const d = C0(), o = c && typeof c === "object" ? c : {}, n = (v, hi) => (typeof v === "number" && isFinite(v) ? Math.min(hi, Math.max(0, v)) : 0)
  const r = {}
  if (o.r && typeof o.r === "object") for (const [k, v] of Object.entries(o.r).slice(0, 200)) if (typeof k === "string" && k.length <= 160 && n(v, 1e12) > 0) r[k] = n(v, 1e12)
  return { cur: typeof o.cur === "string" && o.cur.trim() ? o.cur.trim().slice(0, 8) : d.cur, r, oh: n(o.oh, 100), ppn: n(o.ppn, 100) }
}
export const runMod = (m, st, c) => {
  const out = withSoil(m, relabel(m.run(st, c)), st, c)
  if (out && out.mto) { out.mtoW = c.mtoW || { ...W0 }; out.mtoC = c.mtoC || null }
  // persyaratan RTS (nilai yang ditetapkan di tab RTS → Parameter): ikut daftar cek, status, lembar hitung, PDF & Excel
  if (out && out.checks && hasPins(c.rtsPins)) { out.rts = reqRows(m.id, st, out, c, c.rtsPins); out.checks.push(...rtsChecks(out.rts)) }
  if (out && out.checks) { tagChecks(out); out.cmbTables = comboTables(out) }
  // penurunan = langkah terakhir perhitungan: rincian (tabel, gambar, langkah) ikut lembar hitung, PDF, Excel & laporan
  const sc = out && out.settle ? asCase(out.settle) : null
  if (sc) {
    out.settleCase = sc
    const d = settleDetail(sc, c.soil, c.settle || {}, out.title, soilSrcTxt(c.soilPt)), n0 = out.drawings.length
    out.tables.push(...d.tables.map((t) => ({ ...t, settle: true, title: `${L("Penurunan", "Settlement")}: ${t.title}` })))
    out.drawings.push(...d.drawings.map((x, i) => ({ ...x, settle: true, cap: `${L("Gambar", "Figure")} ${n0 + i + 1}: ${x.cap}` })))
    out.steps.push(...d.steps.map((x) => ({ ...x, settle: true, h: `${L("Langkah akhir", "Final step")}, ${x.h}` })))
  }
  return out
}
export function loadDesign() {
  const S = designFrom(rawState())
  setUnits(S.units)
  return S
}
// masukan Desain lengkap dari isi tersimpan raw (pekerjaan saat ini atau sebuah simpanan)
export function designFrom(raw) {
  const S = loadState(defaults, raw)
  for (const m of MODS) S.cmb[m.id] = { ...CMB0(), ...(S.cmb[m.id] || {}) }
  S.mto = { ...W0, ...(S.mto || {}) }
  S.cost = costOk(S.cost)
  // masukan lama (sebelum ada tab Tanah): pertahankan qa & lapisan manual yang sudah diisi pengguna
  for (const m of MODS) {
    const o = raw && raw.m && raw.m[m.id]
    if (!o) continue
    if (m.id === "pole" || m.id === "pipesup" || m.id === "gedung") continue
    if (o.qaSrc === undefined && o.qa !== undefined && m.id !== "tiang") S.m[m.id].qaSrc = "manual"
    if (m.id === "tiang" && o.soilSrc === undefined && o.layers) S.m[m.id].soilSrc = "manual"
    // sebelum tulangan pedestal otomatis (ρmin·Ag): pertahankan jumlah tulangan pedestal yang sudah diisi pengguna
    if (m.id === "vessel" && o.pBar === undefined && o.nBars !== undefined) S.m[m.id].pBar = "manual"
    // sebelum alur desain otomatis: pertahankan ukuran telapak & tiang yang sudah diisi pengguna
    if (m.id !== "tiang" && o.fSize === undefined && (o.B !== undefined || o.D !== undefined)) S.m[m.id].fSize = "manual"
    if (m.id !== "tiang" && o.fdType === "deep" && o.pSrc === undefined) Object.assign(S.m[m.id], { pSrc: "own", pLay: "grid", tAuto: false })
  }
  // modul yang belum pernah diisi: masukan awal (fc', fy, selimut, mutu baja/baut/las, pemadatan …) diambil dari nilai RTS
  const pins = loadPins()
  if (hasPins(pins)) for (const m of MODS) if (!(raw && raw.m && raw.m[m.id])) seedModule(m.id, S.m[m.id], pins)
  return S
}
// Jalankan semua modul dengan masukan tersimpan (dashboard beranda, kasus penurunan, laporan proyek)
export function runAll(lng, opts = {}) {
  if (lng) lang.cur = lng
  const S = loadDesign(), P = opts.P || projLoad()
  const mods = MODS.map((m) => {
    try {
      const c = designCtx(S, P, S.cmb[m.id], S.m[m.id]); if (opts.pins) c.rtsPins = opts.pins
      const out = runMod(m, S.m[m.id], c)
      return { m, out }
    } catch (e) { console.error(e); return { m, error: e.message } }
  })
  return { S, P, mods }
}
// ukuran pondasi untuk penampang tanah di Beranda (m, dari muka tanah): dangkal { B, Df }; dalam { B, Bs, D, L, z0, n }
function foundGeo(m, out, st) {
  const s = out.settle, f = s && s.foot, g = s && s.group
  if (g && g.Lp > 0) return { kind: "deep", B: Math.max(g.Bg, g.Lg), Bs: Math.min(g.Bg, g.Lg), D: g.D, L: g.Lp, z0: g.z0 || 0, n: g.n }
  if (f && f.B > 0) return { kind: "shallow", B: Math.max(f.B, f.L || 0), Df: f.Df || 0 }
  if (m.id === "pole" && st.D > 0 && st.L > 0) return { kind: "deep", B: st.D / 1000, Bs: st.D / 1000, D: st.D / 1000, L: st.L, z0: 0, n: 1 }
  return null
}
export function dashboard(lng) {
  const { S, P, mods } = runAll(lng)
  const sc = designCtx(S, P, CMB0())
  return { project: P.info, site: S.site, sp: sc.sp, ss: sc.ss, units: units.sys, codes: `${windCode().replace("SNI 1727:2020 ", "")}, ${aciCode().replace("SNI 2847:2019 ", "")}, AISC 360-22`, mods: mods.map(({ m, out, error }) => {
    if (error) return { id: m.id, icon: m.icon, title: m.title(), error }
    const g = govern(out.checks), bad = out.checks.filter((c) => !c.ok && !c.info)
    const st = out.settle && out.settle.s != null ? { s: out.settle.s, allow: out.settle.allow, kind: out.settle.kind } : null
    return { id: m.id, icon: m.icon, title: m.title(), sub: out.sub, nChk: out.checks.filter((c) => !c.info).length, nBad: bad.length, gov: g, ok: !bad.length, settle: st, nCmb: out.combos.length, fdType: out.fdType, geo: foundGeo(m, out, S.m[m.id]) }
  }) }
}

// tombol Simpan (salinan bernama + file .json): judul pendek modul untuk nama awal & daftar simpanan
const shortName = (m, st) => (m.id === "vessel" && st ? (st.preset === "gasboot" ? "Gas Boot" : st.preset === "iar" ? "IA Receiver" : "Separator") : m.title().split(" (")[0].replace("Pondasi ", "").replace(" Foundation", ""))
const modTitle = (id, e) => { const m = MODS.find((x) => x.id === id); return m ? shortName(m, e && e.S && e.S.m ? e.S.m[id] : null) : L("Desain", "Design") }
const saveOpts = (S, P, mod) => {
  const snap = () => { saveState(S); projSave(P); return { P, S } }
  return { mod: mod ? mod.id : "", modTitle, snap,
    defName: () => [P.info.name, mod ? shortName(mod, S.m[mod.id]) : L("Desain", "Design")].filter(Boolean).join(" – "),
    compare: (id) => import("./banding.js").then((b) => b.openCompare({ a: id, b: "now", snap })),
    onOpen: (e) => { const h = "#/desain" + (e.mod ? "/" + e.mod : ""); if (location.hash === h) dispatchEvent(new HashChangeEvent("hashchange")); else location.hash = h } }
}
const saveBtn = (S, mod) => saveButton(saveOpts(S, PJ, mod))
// panel simpanan & paket proyek dari luar halaman Desain (⌘K, tab Laporan): memakai isi yang tersimpan otomatis
export function openSaves(lng) {
  if (lng) lang.cur = lng
  const mod = MODS.find((m) => m.id === location.hash.split("/")[2])
  openPanel(saveOpts(loadDesign(), projLoad(), location.hash.startsWith("#/desain/") ? mod : null))
}

let PJ = null
export function mountDesain(root, ctx, sub) {
  lang.cur = ctx.lang
  const S = loadDesign()
  PJ = projLoad()
  const mod = MODS.find((m) => m.id === sub)
  root.textContent = ""
  if (!mod) hub(root, S)
  else { root.append(stepper("desain", PJ)); page(root, S, mod, location.hash.split("/")[3] === "gagal") }
  reveal(root)
}

// ---------------------------------------------------------------- bagian bersama: satuan, proyek, lokasi
function unitsToggle(S, onChange) {
  const g = el("div", "dz-units")
  g.append(el("span", "lb", L("Satuan", "Units")))
  Object.entries(SYS_NAMES()).forEach(([k, v]) => {
    const b = el("button", "dz-ub" + (units.sys === k ? " on" : ""), v); b.type = "button"
    b.onclick = () => {
      S.units = k; setUnits(k); saveState(S)
      g.querySelectorAll(".dz-ub").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b ? "true" : "false") })
      onChange()
    }
    b.setAttribute("aria-pressed", units.sys === k ? "true" : "false")
    g.append(b)
  })
  return g
}
let projOpen = false
function projectCard(S, onChange) {
  const d = el("details", "dz-sec dz-in on"); d.open = projOpen
  d.addEventListener("toggle", () => { projOpen = d.open })
  setCode(PJ.codes)
  const sm = el("summary"); const icP = el("span", "dz-ico"); icP.append(ico("project")); sm.append(icP, el("span", "dz-st", L("Data proyek, edisi kode, angin, gempa & tanah", "Project, code edition, wind, seismic & soil data")))
  const ss = seisSite(PJ), sp = ss.sp
  sm.append(el("span", "dz-badge", `${windCode().replace("SNI 1727:2020 ", "")}, ${aciCode().replace("SNI 2847:2019 ", "")}, V ${nf(S.site.V, 0)} m/s, SDS ${nf(sp.SDS, 3)}`))
  d.append(sm)
  const P = PJ.info, g1 = el("div", "dz-grid"), savePJ = () => { projSave(PJ); onChange(false) }
  let fRev = null
  ;[["name", L("Nama proyek", "Project name")], ["client", L("Klien", "Client")], ["doc", L("No. dokumen", "Document no.")], ["rev", "Rev."], ["eng", L("Dihitung oleh", "Prepared by")], ["chk", L("Diperiksa oleh", "Checked by")], ["app", L("Disetujui oleh", "Approved by")]]
    .forEach(([k, lab]) => { const f = field({ k, lab, type: "txt", obj: P }, S, savePJ); if (k === "rev") fRev = f; g1.append(f) })
  d.append(el("div", "dz-sub", L("Proyek (muncul di kepala laporan Excel/PDF)", "Project (shown in the Excel/PDF report header)")), g1,
    el("div", "dz-sub", L("Riwayat revisi", "Revision history")), revEditor(P, () => projSave(PJ), (r) => { const i = fRev && fRev.querySelector("input"); if (i) i.value = r }))
  const st = S.site, g2 = el("div", "dz-grid"), oc = (x) => onChange(x)
  g2.append(field({ k: "V", lab: L("Kecepatan angin dasar V (3 detik)", "Basic wind speed V (3-s gust)"), u: "m/s", lo: 10, hi: 90, obj: st, help: L("SNI 1727:2020 Gambar 26.5-1 / data meteorologi lokasi.", "SNI 1727:2020 Fig. 26.5-1 / site meteorological data.") }, S, oc))
  g2.append(field({ k: "exp", type: "seg", lab: L("Kategori eksposur", "Exposure category"), opts: { B: "B", C: "C", D: "D" }, obj: st }, S, oc))
  g2.append(field({ k: "Kzt", lab: "Kzt", u: "", lo: 1, hi: 3, obj: st }, S, oc), field({ k: "Kd", lab: "Kd", u: "", lo: 0.85, hi: 1, obj: st, help: L("0,95 tangki/silinder; 0,85 struktur lain.", "0.95 tanks/cylinders; 0.85 other structures.") }, S, oc))
  const cd = PJ.codes, gC = el("div", "dz-grid"), ocC = () => { projSave(PJ); onChange(true) }
  gC.append(field({ k: "wind", type: "seg", lab: L("Kode angin & kombinasi beban", "Wind & load combination code"), opts: { "7-22": L("ASCE 7-22 (terbaru)", "ASCE 7-22 (latest)"), "7-16": "SNI 1727:2020 / ASCE 7-16" }, obj: cd, wide: true }, cd, ocC),
    field({ k: "aci", type: "seg", lab: L("Kode beton", "Concrete code"), opts: { "19": L("ACI 318-19 (terbaru)", "ACI 318-19 (latest)"), "14": "SNI 2847:2019 / ACI 318-14" }, obj: cd, wide: true }, cd, ocC))
  d.append(el("div", "dz-sub", L("Edisi kode desain", "Design code edition")), gC,
    el("p", "dz-note", L("Baja: AISC 360-22 (rumus pipa bulat sama dengan SNI 1729:2020). Gempa: SNI 1726:2019 (tab Gempa). ACI 318-19 memakai faktor ukuran λs dan ρw pada geser satu arah telapak, jadi kapasitas geser telapak tebal bisa jauh lebih kecil dibanding ACI 318-14.", "Steel: AISC 360-22 (round HSS equations same as SNI 1729:2020). Seismic: SNI 1726:2019 (Seismic tab). ACI 318-19 applies the size factor λs and ρw to one-way shear of footings, so thick footings can have much lower shear capacity than under ACI 318-14.")))
  d.append(el("div", "dz-sub", L(`Angin: ${windCode()}`, `Wind: ${windCode()}`)), g2)
  const link = (href, ic, b, t) => { const a = el("a", "pj-link"); a.href = href; { const w = el("span", "pj-link-ic"); w.append(ico(ic)); a.append(w) } const x = el("span"); x.append(el("b", null, b), el("small", null, t)); { const go = el("span", "pj-go"); go.append(ico("chevR")); a.append(x, go) } return a }
  const ds = soilDS(PJ), lk = el("div", "pj-links")
  lk.append(link("#/gempa", "seismic", L("Gempa: tab Gempa (SNI 1726:2019)", "Seismic: Seismic tab (SNI 1726:2019)"), `Ss ${nf(ss.Ss, 3)}, S1 ${nf(ss.S1, 3)}, ${L("kelas", "class")} ${ss.cls}${ss.auto ? " (" + L("otomatis", "auto") + ")" : ""}, SDS ${nf(sp.SDS, 3)}, SD1 ${nf(sp.SD1, 3)}, KDS ${ss.SDC}`),
    link("#/tanah", "soil", L("Tanah: tab Tanah (bank data tanah)", "Soil: Soil tab (soil data bank)"), `${PJ.soils.length > 1 ? `${PJ.soils.length} ${L("titik", "points")}, ★ ` : ""}${PJ.soil.name}, ${PJ.soil.test === "cpt" ? "CPT" : "N-SPT"}, ${ds.layers.length} ${L("lapis", "layers")}, MAT ${nf(ds.gwt, 1)} m, qa: ${QA_METHOD()[PJ.bear.method]}`))
  d.append(el("div", "dz-sub", L("Gempa & tanah (dari tab Gempa / Tanah, ubah di sana)", "Seismic & soil (from the Seismic / Soil tabs, edit there)")), lk)
  return d
}

// ---------------------------------------------------------------- hub
function hub(root, S) {
  const hero = el("section", "dz-hero dz-in"), h = el("div", "dz-hero-tx")
  h.append(el("h1", null, L("Desain", "Design")), el("p", null, L(`${MODS.length} kalkulator. Daya dukung dari tab Tanah, gempa dari tab Gempa, penurunan di langkah terakhir tiap modul.`, `${MODS.length} calculators. Bearing capacity comes from the Soil tab, seismic from the Seismic tab, and settlement is each module's last step.`)))
  hero.append(h)
  const bar = el("div", "dz-hub-bar"); bar.append(saveBtn(S, null), unitsToggle(S, () => { root.textContent = ""; hub(root, S); reveal(root) }))
  // tiga kelompok; tiap baris = kalkulator, ukuran desain terakhir, dan statusnya (diisi setelah halaman tampil)
  const grid = el("div", "dz-hub"), right = el("div", "dz-hcol"), rows = {}
  SIDE_GRP().forEach(([g, ids], k) => {
    const c = el("section", "dz-hgrp dz-in"), ul = el("ul"); c.append(el("h2", null, g), ul)
    ids.forEach((id) => {
      const m = MODS.find((x) => x.id === id); if (!m) return
      const li = el("li"), a = el("a", "dz-card"), ic = el("span", "dz-card-ic"), tx = el("span", "dz-card-tx"), sub = el("small", null, L("menghitung", "calculating")), pill = el("span", "dz-pill")
      a.href = "#/desain/" + id; a.title = m.blurb(); ic.append(ico(MOD_ICO[id])); tx.append(el("b", null, m.title()), sub); pill.hidden = true
      a.append(ic, tx, pill); li.append(a); ul.append(li); rows[id] = { a, sub, pill }
    })
    if (k) right.append(c); else grid.append(c)
  })
  grid.append(right)
  setTimeout(() => {
    if (!grid.isConnected) return
    dashboard(lang.cur).mods.forEach((m) => {
      const r = rows[m.id]; if (!r) return
      r.sub.textContent = String(m.error || m.sub || "").replace(/ · /g, ", ")
      badge(r.pill, m.ok ? "ok" : "bad", m.error ? L("Gagal dihitung", "Failed") : m.ok ? "OK" : `${m.nBad} ${L("tidak OK", "not OK")}`, "hub|" + m.id); r.pill.hidden = false; if (!m.ok) r.a.href = "#/desain/" + m.id + "/gagal"
    })
  }, 60)
  const save = (x) => { saveState(S); if (x) { root.textContent = ""; hub(root, S); reveal(root) } }
  const manSet = el("div", "dz-in")
  root.append(stepper("desain", PJ), hero, bar, grid, projectCard(S, save), manSet, footer())
  mountManualSettle(manSet, { lang: lang.cur })
}
// alur perhitungan: kartu bernomor berurutan (kapasitas → beban → ukuran → tulangan → pemeriksaan → penurunan)
function flowView(flow) {
  const box = el("section", "dz-cflow dz-in")
  const h = el("div", "dz-cflow-h"); h.append(el("b", null, L("Alur perhitungan", "Calculation flow")), el("span", "hint", L("urutan desain dari data tanah sampai penurunan", "design sequence from soil data to settlement")))
  const row = el("ol", "dz-cflow-row")
  flow.forEach((f, i) => {
    const li = el("li", "dz-fstep" + (f.ok === false ? " bad" : f.ok === true ? " ok" : "")); li.style.setProperty("--i", i)
    const ic = el("span", "dz-fic"); ic.append(ico(f.ic)); const no = el("span", "dz-fno", String(i + 1))
    const tx = el("div", "dz-ftx"); tx.append(el("span", "dz-fti", f.t), el("b", "dz-fv", f.v), el("small", "dz-ff", f.f || ""), el("small", "dz-fs", f.sub || ""))
    li.append(no, ic, tx); row.append(li)
  })
  box.append(h, row)
  return box
}
// kartu kriteria penentu: tak terfaktor (ASD/layan) vs terfaktor (LRFD/kuat) vs tanpa kombinasi — pemeriksaan penentu, UR & kombinasinya
function govCard(out, onPick) {
  const G = governBy(out.checks, out.combos), K = KIND(), D = KDESC(), box = el("div", "dz-govk dz-in")
  for (const k of ["ASD", "LRFD", "none"]) {
    const x = G[k]; if (!x.n) continue
    const c = el("button", `dz-gk ${k.toLowerCase()}${x.bad ? " bad" : ""}`); c.type = "button"; c.onclick = () => onPick(k)
    const h = el("div", "dz-gk-h"); h.append(el("b", null, K[k]), el("small", null, `${x.n - x.bad}/${x.n} OK`)); c.append(h, el("span", "dz-gk-d", D[k]))
    if (x.g) {
      const f = fmtCheck(x.g), r = el("div", "dz-gk-row"); r.append(el("span", "dz-gk-it", x.g.item), el("span", "dz-ur " + urClass(x.g.ur), f.urTxt)); c.append(r)
      if (k !== "none") { const cc = el("div", "dz-gk-c"); const code = el("code", null, x.g.combo || L("selubung", "envelope")); cc.append(L("Kombinasi ", "Combination "), code, document.createTextNode(x.cb ? ` ${x.cb.name}: ${x.cb.formula}` : "")); c.append(cc) }
    }
    box.append(c)
  }
  return box
}
// kartu MTO: angka utama, faktor susut (berlaku untuk semua modul), ringkasan per material & rincian item
let mtoWOpen = false
function mtoCard(out, S, onW) {
  const box = el("section", "dz-settle dz-mto dz-in")
  const h = el("div", "dz-settle-h"); { const w = el("span", "dz-settle-ic"); w.append(ico("calc")); h.append(w) }
  const tx = el("div"); tx.append(el("b", null, "MTO: Material Take-Off"), el("span", "hint", L("Kuantitas dari geometri desain + susut, ikut ekspor PDF/Excel & Laporan Proyek", "Quantities from the design geometry + waste, included in PDF/Excel exports & the Project Report")))
  h.append(tx); box.append(h)
  const k = mtoKey(out.mto, out.mtoW), g = el("div", "dz-settle-g")
  ;[[L("Beton (+ lantai kerja)", "Concrete (+ lean)"), k.conc, "m³", 2], [L("Tulangan", "Rebar"), k.rebar, "kg", 0], [L("Baja, tiang baja & baut", "Steel, steel piles & bolts"), k.steel, "kg", 0], [L("Las", "Welds"), k.weld, "m", 1], [L("Galian", "Excavation"), k.exc, "m³", 1]]
    .filter(([, v]) => v > 1e-9).forEach(([a, v, u, d]) => { const m = el("div", "dz-sm"); m.append(el("span", null, a), el("b", null, `${nf(v, d)} ${u}`)); if (u === "kg" && v >= 1000) m.append(el("small", "hint", `≈ ${nf(v / 1000, 2)} ton`)); g.append(m) })
  const C = S.cost, cr = costRows(out.mto, out.mtoW, C)
  if (cr && cr.total > 0) { const m = el("div", "dz-sm"); m.append(el("span", null, L("Estimasi biaya", "Cost estimate")), el("b", null, `${C.cur} ${grp0(cr.total)}`)); if (cr.missing.length) m.append(el("small", "hint", `${cr.missing.length} ${L("item belum berharga", cr.missing.length === 1 ? "item not priced" : "items not priced")}`)); g.append(m) }
  box.append(g)
  const ws = el("details", "dz-tdet"); ws.open = mtoWOpen; ws.addEventListener("toggle", () => { mtoWOpen = ws.open })
  ws.append(el("summary", null, L("Faktor susut / cadangan (%), berlaku untuk semua modul", "Waste / contingency factors (%), applies to all modules")))
  const gw = el("div", "dz-grid")
  Object.entries(WLAB()).forEach(([kk, lab]) => gw.append(field({ k: kk, lab, u: "%", lo: 0, hi: 50, struct: true, obj: S.mto }, S.mto, (x) => onW(x))))
  ws.append(gw); box.append(ws)
  if (cr) box.append(costEditor(cr, C, onW))
  mtoTables(out.mto, out.mtoW, "", out.mtoC).forEach((t, i) => { const d = el("details", "dz-tdet"); d.open = i === 0; const sm = el("summary", null, t.title); sm.append(el("span", "dz-badge", `${t.rows.length}`)); d.append(sm, tableView({ ...t, title: "" })); box.append(d) })
  return box
}
// harga satuan per material (dipakai semua modul & Laporan Proyek): isian pengguna, tanpa harga bawaan
// angka uang boleh bertitik/koma ribuan: 1.650.000 · 1,650,000.50 · 1.650.000,50
export const parseMoney = (x) => { let t = String(x).trim().replace(/\s/g, ""); const m = t.match(/^\d{1,3}([.,])\d{3}(\1\d{3})*([.,]\d+)?$/); if (m) t = t.split(m[1]).join(""); return parseNum(t) }
let costOpen = false
function costEditor(cr, C, onW) {
  const d = el("details", "dz-tdet dz-cost"); d.open = costOpen; d.addEventListener("toggle", () => { costOpen = d.open })
  const sm = el("summary", null, L("Harga satuan & estimasi biaya (BOQ berharga)", "Unit rates & cost estimate (priced BOQ)"))
  sm.append(el("span", "dz-badge", `${cr.priced.length}/${cr.rows.length}`)); d.append(sm)
  const g = el("div", "dz-grid")
  g.append(field({ k: "cur", type: "txt", lab: L("Mata uang", "Currency"), obj: C }, C, () => onW(true)),
    field({ k: "oh", lab: L("Overhead & keuntungan", "Overhead & profit"), u: "%", lo: 0, hi: 100, struct: true, obj: C }, C, (x) => onW(x)),
    field({ k: "ppn", lab: L("PPN", "VAT"), u: "%", lo: 0, hi: 100, struct: true, obj: C }, C, (x) => onW(x)))
  d.append(g)
  const tw = el("div", "dz-tbl-wrap"), tb = el("table", "dz-edit dz-costt"), hd = el("tr")
  ;[L("Pekerjaan / material", "Work / material"), L("Satuan", "Unit"), L("Volume (+ susut)", "Quantity (+ waste)"), `${L("Harga satuan", "Unit rate")} (${C.cur})`, `${L("Jumlah", "Amount")} (${C.cur})`].forEach((h) => hd.append(el("th", null, h)))
  tb.append(hd)
  for (const r of cr.rows) {
    const tr = el("tr"), inp = el("input"); inp.type = "text"; inp.inputMode = "decimal"; inp.autocomplete = "off"; inp.value = r.rate > 0 ? grp0(r.rate) + (r.rate % 1 ? L(",", ".") + String(Math.round(r.rate % 1 * 100)).padStart(2, "0") : "") : ""; inp.placeholder = "0"
    inp.setAttribute("aria-label", `${L("Harga satuan", "Unit rate")} ${r.lab} (${C.cur}/${r.unit})`)
    inp.oninput = () => { const v = parseMoney(inp.value); inp.classList.toggle("bad", inp.value.trim() !== "" && !(v >= 0)) }
    inp.onchange = () => { const v = parseMoney(inp.value); if (v > 0) C.r[r.k] = v; else delete C.r[r.k]; onW(true) }
    const td = el("td"); td.append(inp)
    const cells = [el("td", null, r.lab), el("td", null, r.unit), el("td", "r", nf(r.qty, r.unit === "kg" ? 0 : 2)), td, el("td", "r", r.rate > 0 ? grp0(r.amt) : "–")]
    cells.forEach((c, j) => { const h = hd.cells[j]; if (j && h) c.dataset.lab = h.textContent })
    tr.append(...cells)
    tb.append(tr)
  }
  tw.append(tb); d.append(tw)
  const bar = el("div", "dz-drn-bar"), clr = setLabel(el("button", "dz-add"), L("✕ Kosongkan harga modul ini", "✕ Clear this module's rates")); clr.type = "button"; clr.disabled = !cr.priced.length
  clr.onclick = () => { cr.rows.forEach((r) => delete C.r[r.k]); onW(true) }
  bar.append(clr); d.append(bar)
  d.append(el("p", "dz-note", L("Harga satuan berlaku per material untuk semua modul dan Laporan Proyek, tersimpan di iPad ini. Isi dari HSPK atau harga kontrak proyek; app tidak membawa harga bawaan. Jumlah = volume total (+ susut) × harga satuan.",
    "Unit rates apply per material to every module and the Project Report, stored on this device. Fill them from the project's rate schedule or contract prices; the app ships no default prices. Amount = total quantity (+ waste) × unit rate.")))
  return d
}
const footer = () => el("p", "dz-foot", `© ${AUTHOR}. YMD-CAL ${L("adalah pembanding desain; ikuti Design Basis dan kode yang berlaku.", "is a design cross-check; follow the Design Basis and governing codes.")}`)

// ---------------------------------------------------------------- sidebar modul (gaya NavList GitHub + pola bencho.dev "collapsing sidebar")
const SIDE_KEY = "ymd.dz.side"
const sideMini = () => { try { return localStorage.getItem(SIDE_KEY) === "mini" } catch (e) { return false } }
const SIDE_GRP = () => [[L("Pondasi", "Foundations"), ["tiang", "tangki", "vessel", "dinamis", "trafo", "pole", "pipesup"]], [L("Struktur", "Structures"), ["gedung", "rangka", "sambungan", "angin"]], [L("Sipil", "Civil"), ["galian", "dinding", "tanggul", "jalan", "drainase"]]]
function sideNav(mod, lay) {
  const side = el("nav", "dz-side"); side.setAttribute("aria-label", L("Modul Desain", "Design modules"))
  const top = el("div", "dz-side-top")
  const hub = el("a"); hub.href = "#/desain"; hub.title = L("Semua kalkulator", "All calculators"); hub.append(ico("design"), el("span", null, L("Semua kalkulator", "All calculators")))
  const fold = el("button"); fold.type = "button"
  const paint = () => { const m = lay.classList.contains("mini"); fold.replaceChildren(ico(m ? "chevR" : "chevL")); fold.title = m ? L("Bentangkan daftar modul", "Expand module list") : L("Lipat jadi ikon", "Collapse to icons"); fold.setAttribute("aria-label", fold.title); fold.setAttribute("aria-expanded", String(!m)) }
  fold.onclick = () => { lay.classList.toggle("mini"); try { localStorage.setItem(SIDE_KEY, lay.classList.contains("mini") ? "mini" : "full") } catch (e) { /* tanpa penyimpanan */ } paint() }
  paint(); top.append(hub, fold); side.append(top)
  for (const [g, ids] of SIDE_GRP()) {
    side.append(el("h2", null, g)); const ul = el("ul")
    for (const id of ids) {
      const m = MODS.find((x) => x.id === id); if (!m) continue
      const li = el("li"), a = el("a", "dz-side-it" + (m === mod ? " on" : "")); a.href = "#/desain/" + id
      const nm = m.title().split(" (")[0].replace("Pondasi ", "").replace(" Foundation", ""); a.title = m.title()
      if (m === mod) a.setAttribute("aria-current", "page")
      a.append(ico(MOD_ICO[id]), el("span", null, nm)); li.append(a); ul.append(li)
    }
    side.append(ul)
  }
  return side
}

// ---------------------------------------------------------------- halaman modul
function page(root, S, mod, toFails) {
  const st = S.m[mod.id], cmb = S.cmb[mod.id]
  // kepala
  const head = el("div", "dz-head dz-in")
  const crumbs = el("div", "dz-crumb"); const back = el("a"); back.append(ico("chevL"), document.createTextNode(L("Desain", "Design"))); back.href = "#/desain"; crumbs.append(back)
  const sw = el("div", "dz-switch")
  MODS.forEach((m) => { const a = el("a", "dz-sw" + (m === mod ? " on" : "")); a.append(ico(MOD_ICO[m.id]), document.createTextNode(m.title().split(" (")[0].replace("Pondasi ", "").replace(" Foundation", ""))); a.href = "#/desain/" + m.id; sw.append(a) })
  crumbs.append(sw)
  const ttl = el("div", "dz-ttl"); { const w = el("span", "dz-ttl-ic"); w.append(ico(MOD_ICO[mod.id])); ttl.append(w) } const tt = el("div"); const codesTx = () => edLabel(mod.codes).replace(/ · /g, ", "), codesEl = el("p", "dz-codes", codesTx()); tt.append(el("h1", null, mod.title()), el("p", "dz-blurb", mod.blurb()), codesEl); ttl.append(tt)
  head.append(crumbs, ttl)
  const status = el("a", "dz-status"); status.href = "#"
  status.onclick = (e) => { e.preventDefault(); if (status.classList.contains("bad") && last) goFails("smooth"); else resBox.scrollIntoView({ behavior: "smooth", block: "start" }) }
  // ada yang gagal: saran perbaikan bila modulnya punya, bila tidak daftar pemeriksaan yang disaring ke yang gagal
  const goFails = (behavior) => { onlyBad = true; kindF = "all"; renderResults(last); reveal(root); const n = resBox.querySelector(".dz-sug") || resBox.querySelector(".dz-chkhead"); if (n) n.scrollIntoView({ behavior, block: "start" }) }
  const nav = el("div", "dz-jump")
  const tools = el("div", "dz-tools")
  const projBox = el("div"), formBox = el("div", "dz-form"), cmbWrap = el("details", "dz-sec dz-in"), resBox = el("div", "dz-res"), expBox = el("div", "dz-expbox dz-in")
  const cmbSum = el("summary"); { const w = el("span", "dz-ico"); w.append(ico("calc")); cmbSum.append(w, el("span", "dz-st", edLabel(L("Kombinasi beban (SNI 1727:2020 / ASCE 7-16 + PIP STC01015)", "Load combinations (SNI 1727:2020 / ASCE 7-16 + PIP STC01015)")))) }
  const cmbCount = el("span", "dz-badge"); cmbSum.append(cmbCount)
  const cmbBox = el("div"); cmbWrap.append(cmbSum, cmbBox)
  // modul tanpa kombinasi beban (drainase): panel kombinasi disembunyikan
  if (mod.noCombos) cmbWrap.hidden = true
  ;[[L("Masukan", "Input"), formBox], ...(mod.noCombos ? [] : [[L("Kombinasi", "Combinations"), cmbWrap]]), [L("Hasil", "Results"), resBox], ["MTO", null], [L("Ekspor", "Export"), expBox]].forEach(([t, target0]) => {
    const target = target0 || { scrollIntoView: (o) => { const n = resBox.querySelector(".dz-mto"); (n || resBox).scrollIntoView(o) } }
    const b = el("button", "dz-jb", t); b.type = "button"; b.onclick = () => target.scrollIntoView({ behavior: "smooth", block: "start" }); nav.append(b)
  })
  const tr = el("div", "dz-tools-r"); tr.append(saveBtn(S, mod), unitsToggle(S, () => { drawForm(); compute(true) }))
  tools.append(nav, tr)
  // layar lebar (iPad mendatar): daftar modul di sidebar kiri, bisa dilipat jadi ikon; layar sempit: strip modul di kepala
  const lay = el("div", "dz-layout" + (sideMini() ? " mini" : "")), main = el("div", "dz-main")
  main.append(head, status, tools, projBox, formBox, cmbWrap, resBox, expBox, footer())
  lay.append(sideNav(mod, lay), main); root.append(lay)

  let last = null, timer = 0, onlyBad = false, drawIx = 0, kindF = "all", cmbOpen = false, sugRes = null, sugBusy = false, setCritOpen = false, rtsUndo = null
  const ctx = () => designCtx(S, PJ, cmb, st)
  const changed = (structural) => {
    saveState(S); sugRes = null; rtsUndo = null
    if (structural) drawForm()
    clearTimeout(timer); timer = setTimeout(() => compute(structural), structural ? 0 : 160)
  }
  function drawForm() {
    projBox.textContent = ""; projBox.append(projectCard(S, (x) => { saveState(S); if (x) { drawForm() } clearTimeout(timer); timer = setTimeout(() => compute(true), 120) }))
    renderForm(formBox, mod.form(st, changed), st, changed)
    reveal(root)
  }
  function compute(redrawCmb) {
    if (formBox.__refresh) formBox.__refresh()
    let out
    try { out = runMod(mod, st, ctx()); codesEl.textContent = codesTx() } catch (e) {
      console.error(e)
      resBox.textContent = ""; resBox.append(el("div", "err", L("Perhitungan gagal: ", "Calculation failed: ") + e.message))
      status.className = "dz-status bad"; setLabel(status, "⚠︎ " + e.message)
      return
    }
    last = out
    if (out.rbAuto && st.rbMan !== "man") st.rbAuto = out.rbAuto
    const cnt = { ASD: 0, LRFD: 0 }; out.combos.forEach((c) => cnt[c.kind]++)
    cmbCount.textContent = `${out.combos.length}, ASD ${cnt.ASD}, LRFD ${cnt.LRFD}`
    if (!mod.noCombos && (redrawCmb || !cmbBox.childNodes.length)) comboEditor(cmbBox, cmb, out.cases, out.combos, (x) => { saveState(S); clearTimeout(timer); timer = setTimeout(() => compute(true), 80) }, { tpls: out.tpls })
    renderResults(out)
    if (!mod.noCombos) comboGovMark(cmbBox, out)
    reveal(root)
  }
  // saran perbaikan (modul dengan mod.suggest): penyebab tiap pemeriksaan gagal + opsi inputan yang dicari otomatis, bisa langsung diterapkan
  function suggestCard(out) {
    const bad = out.checks.filter((c) => !c.ok && !c.info), box = el("section", "dz-settle dz-sug dz-in")
    const h = el("div", "dz-settle-h"); { const w = el("span", "dz-settle-ic"); w.append(ico("bulb")); h.append(w) }
    const tx = el("div"); tx.append(el("b", null, L(`Saran perbaikan: ${bad.length} pemeriksaan tidak memenuhi`, `Fix suggestions: ${bad.length} checks not satisfied`)), el("span", "hint", L(" Penyebab dan masukan yang disarankan", " Causes and suggested inputs")))
    h.append(tx); box.append(h)
    const ul = el("ul", "dz-sug-why")
    // pemeriksaan yang sama pada banyak elemen (mis. 16 ruas saluran) ditulis sekali: jumlahnya dan UR terbesar beserta letaknya
    const same = new Map(); bad.forEach((c) => { if (!same.has(c.item)) same.set(c.item, []); same.get(c.item).push(c) })
    const top = (a) => a.reduce((x, y) => (y.ur > x.ur ? y : x))
    ;[...same.values()].sort((a, b) => top(b).ur - top(a).ur).forEach((a) => {
      const c = top(a), li = el("li"), many = a.length > 1 && new Set(a.map((x) => x.grp)).size > 1
      li.append(el("b", null, a.length > 1 ? `${c.item}: ${a.length} ${L("tidak OK, UR terbesar", "not OK, highest UR")} ${fmtCheck(c).urTxt}${many ? ` (${c.grp})` : ""}` : `${c.item}: UR ${fmtCheck(c).urTxt}`))
      const w = (mod.why || whyOf)(c); if (w) li.append(el("span", null, w)); ul.append(li)
    })
    box.append(ul)
    if (!sugRes) {
      const b = el("button", "dz-btn dz-sug-go"); b.type = "button"
      b.innerHTML = `<span class="ic">${icoHTML("search")}</span><span><b>${L("Cari saran inputan", "Find suggested inputs")}</b><small>${mod.sugHint ? mod.sugHint() : L("menghitung ulang variasi profil, mutu, panjang, stub & span", "re-runs variations of section, grade, length, stub & span")}</small></span>`
      const pg = el("p", "dz-note")
      b.disabled = sugBusy
      b.onclick = async () => {
        sugBusy = true; b.disabled = true; pg.textContent = L("Menghitung…", "Computing…")
        try { sugRes = await mod.suggest(st, ctx(), (n) => { pg.textContent = L(`Menghitung variasi ke-${n}…`, `Computing variant ${n}…`) }) } catch (e) { console.error(e); pg.textContent = e.message } finally { sugBusy = false }
        if (sugRes && last) { renderResults(last); reveal(root); const n = resBox.querySelector(".dz-sug"); if (n) n.scrollIntoView({ behavior: "smooth", block: "start" }) }
      }
      box.append(b, pg)
      return box
    }
    const list = el("div", "dz-sug-list")
    if (!sugRes.options.length) list.append(el("p", "dz-note", L("Tidak ditemukan opsi otomatis; lihat penyebab di atas.", "No automatic option found; see the causes above.")))
    sugRes.options.forEach((o) => {
      const c = el("div", "dz-sugopt" + (o.ok ? " ok" : " part") + (o.best ? " best" : ""))
      const l = el("div", "dz-sugl"), t = el("div", "dz-sugt"); t.append(el("b", null, o.title)); if (o.best) t.append(setLabel(el("span", "dz-pill ok"), L("★ disarankan", "★ suggested"))); l.append(t)
      const rl = el("div", "dz-sugch"); o.rows.forEach(([a, v]) => { const r = el("div"); r.append(el("span", null, a), el("b", null, v)); rl.append(r) }); l.append(rl, el("small", "dz-gk-d", o.why))
      const r = el("div", "dz-sugr")
      r.append(setLabel(el("span", "dz-pill " + (o.ok ? "ok" : "bad")), o.ok ? L("✓ semua OK", "✓ all OK") : L(`✕ masih ${o.nBad} gagal`, `✕ ${o.nBad} still fail`)), el("small", null, `UR ${L("maks", "max")} ${nf(o.urMax, 3)}`), el("small", null, o.costTxt || `${L("baja", "steel")} ≈ ${nf(o.kg, 0)} kg${Math.abs(o.dKg) >= 0.5 ? ` (${o.dKg > 0 ? "+" : ""}${nf(o.dKg, 0)})` : ""}`))
      const ap = el("button", "dz-btn" + (o.ok ? "" : " ghost"), o.ok ? L("Terapkan", "Apply") : L("Coba", "Try")); ap.type = "button"
      ap.onclick = () => { Object.assign(st, o.changes); saveState(S); sugRes = null; drawForm(); compute(true); status.scrollIntoView({ behavior: "smooth", block: "start" }) }
      r.append(ap); c.append(l, r); list.append(c)
    })
    box.append(list)
    ;(sugRes.notes || []).forEach((n) => box.append(el("p", "dz-note", n)))
    box.append(el("p", "dz-note", `${L(`${sugRes.runs} variasi dihitung ulang.`, `${sugRes.runs} variants re-computed.`)} ${sugRes.sortTxt || L("Opsi diurutkan: lulus semua dulu, lalu berat baja terkecil.", "Options sorted: all-pass first, then least steel weight.")} ${L("Setelah diterapkan, semua nilai tetap bisa diubah di formulir.", "After applying, every value can still be edited in the form.")}`))
    return box
  }
  // PERSYARATAN RTS — masukan modul dibandingkan dengan nilai yang ditetapkan di tab RTS → Parameter; tombol terapkan + urungkan
  function rtsCard(out) {
    const rows = out.rts || [], box = el("section", "dz-settle dz-rts dz-in")
    const h = el("div", "dz-settle-h"); { const w = el("span", "dz-settle-ic"); w.append(ico("book")); h.append(w) }
    const nBad = rows.filter((r) => r.ok === false).length, nMan = rows.filter((r) => r.ok == null).length
    const tx = el("div"); tx.append(el("b", null, L(`Persyaratan RTS: ${rows.length} dicek, ${nBad} tidak sesuai`, `RTS requirements: ${rows.length} checked, ${nBad} not met`)), el("span", "hint", L("Nilai dari tab RTS → Parameter", "Values from the RTS tab → Parameters")))
    h.append(tx); box.append(h)
    if (!rows.length) { box.append(el("p", "dz-note", L("Tidak ada parameter RTS yang ditetapkan yang berlaku untuk modul ini.", "No pinned RTS parameter applies to this module."))); return box }
    if (nBad) box.classList.add("bad")
    const tw = el("div", "dz-tw"), tb = el("table", "dz-res dz-rtst"), th = el("thead"), hr = el("tr")
    ;[L("Parameter", "Parameter"), L("Masukan", "Input"), L("Nilai desain", "Design value"), L("Syarat RTS", "RTS requirement"), "Status"].forEach((t, i) => hr.append(el("th", i === 2 || i === 3 ? "r" : null, t)))
    th.append(hr); tb.append(th)
    const bd = el("tbody")
    rows.forEach((r) => {
      const tr = el("tr", r.ok === false ? "bad" : null)
      const src = el("td", "r"); src.append(el("b", null, rtsLim(r))); if (r.src) src.append(el("small", "dz-rts-src", r.src))
      const stc = el("td"); stc.append(setLabel(el("span", "dz-pill " + (r.ok === true ? "ok" : r.ok === false ? "bad" : "")), r.ok === true ? L("✓ sesuai", "✓ met") : r.ok === false ? L("✕ tidak sesuai", "✕ not met") : L("periksa manual", "check manually")))
      tr.append(el("td", null, r.plab), el("td", null, r.lab + (r.tgt === "proj" || r.tgt === "site" ? " ¹" : "")), el("td", "r", rtsVal(r)), src, stc)
      bd.append(tr)
    })
    tb.append(bd); tw.append(tb); box.append(tw)
    if (rows.some((r) => r.tgt === "proj" || r.tgt === "site")) box.append(el("p", "dz-note", L("¹ data proyek (kartu Desain / tab Tanah / kriteria penurunan), berlaku untuk semua modul.", "¹ project data (Design card / Soil tab / settlement criteria), applies to all modules.")))
    if (nMan) box.append(el("p", "dz-note", L("\"Periksa manual\": teks RTS tidak bisa dibandingkan otomatis (bukan angka, mutu tak dikenal) atau kriterianya khusus (mis. penurunan tangki API 653). Baca klausul sumbernya.", "\"Check manually\": the RTS text cannot be compared automatically (not a number, unknown grade) or the criterion is special (e.g. API 653 tank settlement). Read the source clause.")))
    const fix = rows.filter((r) => r.ok === false && r.apply)
    if (rtsUndo) {
      const u = el("div", "dz-rts-done"); u.append(el("b", null, L(`${rtsUndo.list.length} nilai RTS diterapkan:`, `${rtsUndo.list.length} RTS values applied:`)))
      const ul = el("ul"); rtsUndo.list.forEach((t) => ul.append(el("li", null, t))); u.append(ul)
      const ub = el("button", "dz-btn ghost", L("Urungkan", "Undo")); ub.type = "button"
      ub.onclick = () => { const o = rtsUndo.snap; for (const k of Object.keys(st)) delete st[k]; Object.assign(st, o.st); for (const k of ["bear", "pile", "settle"]) if (o[k] && PJ[k]) { for (const x of Object.keys(PJ[k])) delete PJ[k][x]; Object.assign(PJ[k], o[k]) } Object.assign(S.site, o.site); rtsUndo = null; saveState(S); projSave(PJ); drawForm(); compute(true) }
      u.append(ub); box.append(u)
    }
    if (fix.length) {
      const b = el("button", "dz-btn dz-rts-go"); b.type = "button"
      b.innerHTML = `<span class="ic">${icoHTML("check")}</span><span><b>${L(`Terapkan nilai RTS ke masukan (${fix.length})`, `Apply RTS values to inputs (${fix.length})`)}</b><small></small></span>`
      b.querySelector("small").textContent = fix.map((r) => `${r.plab}: ${rtsApplyTxt(r)}`).join(", ")
      b.onclick = () => {
        const cp = (x) => JSON.parse(JSON.stringify(x ?? null))
        const snap = { st: cp(st), bear: cp(PJ.bear), pile: cp(PJ.pile), settle: cp(PJ.settle), site: cp(S.site) }
        const list = applyRows(rows, { st, P: PJ, site: S.site })
        rtsUndo = { snap, list }; sugRes = null
        saveState(S); projSave(PJ); drawForm(); compute(true)
        const n = resBox.querySelector(".dz-rts"); if (n) n.scrollIntoView({ behavior: "smooth", block: "start" })
      }
      box.append(b)
    } else if (nBad) box.append(el("p", "dz-note", L("Nilai yang tidak sesuai di atas tidak bisa diterapkan otomatis; ubah masukan atau desainnya secara manual.", "The unmet values above cannot be applied automatically; change the input or the design manually.")))
    return box
  }
  // PENURUNAN — langkah terakhir perhitungan modul: status vs izin, kriteria proyek (berlaku semua modul), angka utama, kurva, tabel & langkah
  function settleSection(out) {
    const sb = out.settle, o = PJ.settle, r = out.settleCase, c0 = ctx()
    const sec = el("section", "dz-settle dz-setfull dz-in")
    const h = el("div", "dz-settle-h"); { const w = el("span", "dz-settle-ic"); w.append(ico("settle")); h.append(w) }
    const tx = el("div"); tx.append(el("b", null, `${L("Penurunan pondasi", "Foundation settlement")}: ${sb.kind === "deep" ? L("kelompok tiang", "pile group") : L("pondasi dangkal", "shallow foundation")}`), el("span", "hint", L("Langkah terakhir perhitungan, profil tanah modul & kriteria proyek", "Final calculation step, module soil profile & project criteria")))
    h.append(tx); sec.append(h)
    if (!sb.error) {
      const ur = sb.s / sb.allow, g = el("div", "dz-settle-g")
      ;[[sb.kind === "deep" ? L("Segera + elastis", "Immediate + elastic") : L("Segera si", "Immediate si"), sb.si], [L("Konsolidasi sc", "Consolidation sc"), sb.sc], [L(`Total ${nf(sb.life, 0)} th`, `Total ${nf(sb.life, 0)} yr`), sb.s], [L("Izin", "Allowable"), sb.allow]]
        .forEach(([k, v]) => { const m = el("div", "dz-sm"); m.append(el("span", null, k), el("b", null, `${nf(v, 1)} mm`)); g.append(m) })
      const st0 = el("div", "dz-sm " + (ur <= 1 ? "uok" : "ubad")); st0.append(el("span", null, "Status"), el("b", null, ur <= 1 ? `✓ OK, UR ${nf(ur, 3)}` : `✕ ${L("tidak OK", "not OK")}, UR ${nf(ur, 3)}`)); g.append(st0)
      sec.append(g)
      const bar = el("div", "dz-bar"), fill = el("i", urClass(ur)), mk = el("b"); mk.style.left = `${100 / 1.2}%`
      fill.style.transform = "scaleX(0)"; bar.append(fill, mk); sec.append(bar)
      requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.transform = `scaleX(${Math.min(ur, 1.2) / 1.2})` }))
    }
    const cd = el("details", "dz-tdet"); cd.open = setCritOpen; cd.addEventListener("toggle", () => { setCritOpen = cd.open })
    const cs = el("summary", null, L("Kriteria penurunan: umur rencana, batas izin, metode (berlaku untuk semua modul)", "Settlement criteria: design life, limits, method (apply to all modules)")); cs.append(el("span", "dz-badge", `${nf(o.life, 0)} ${L("th", "yr")}, ${nf(o.allow, 0)} / ${nf(o.allowDeep, 0)} mm`)); cd.append(cs)
    const g2 = el("div", "dz-grid"); g2.append(...critFields(o, (x) => { projSave(PJ); if (x) { clearTimeout(timer); timer = setTimeout(() => compute(false), 60) } })); cd.append(g2, el("p", "dz-note", CRIT_NOTE()))
    if (st.sAllow > 0) cd.append(el("p", "dz-note", L(`Modul ini memakai batas khusus ${nf(st.sAllow, 0)} mm (isian "Batas penurunan izin" di formulir modul).`, `This module uses its own limit of ${nf(st.sAllow, 0)} mm (the "Allowable settlement" field in the module form).`)))
    sec.append(cd)
    if (sb.error) sec.append(el("p", "dz-note", sb.error))
    else if (r) sec.append(...settleBody(r, c0.soil, o, out.title, soilSrcTxt(c0.soilPt), { kpi: false }))
    return sec
  }
  function renderResults(out) {
    resBox.textContent = ""
    const ok = out.checks.every((c) => c.ok || c.info), g = govern(out.checks), gf = g ? fmtCheck(g) : null
    const nBad = out.checks.filter((c) => !c.ok && !c.info).length
    status.className = "dz-status " + (ok ? "ok" : "bad")
    status.textContent = ""
    const pill = badge(el("span", "dz-pill"), ok ? "ok" : "bad", ok ? L("Semua OK", "All OK") : `${nBad} ${L("tidak OK", "not OK")}`, "st|" + mod.id)
    const txt = el("span", "dz-gov", g ? `${L("Menentukan", "Governing")}: ${g.item}${g.kind ? ` (${KSHORT()[g.kind]}${g.combo ? " " + g.combo : g.env ? ", " + L("selubung", "envelope") : ""})` : g.note ? ` (${g.note})` : ""}` : "")
    const ur = el("span", "dz-ur " + (g ? urClass(g.ur) : "uok"), g ? "UR " + gf.urTxt : "")
    status.append(pill, txt, ur)
    status.classList.remove("flash"); void status.offsetWidth; status.classList.add("flash")
    resBox.append(el("h2", "dz-h2", L("Hasil desain", "Design results")))
    if (out.flow && out.flow.length) resBox.append(flowView(out.flow))
    if (out.rts) resBox.append(rtsCard(out))
    else if (!hasPins(loadPins())) { const p = el("p", "dz-note dz-rts-hint"); const a = el("a", null, L("tab RTS → Parameter", "RTS tab → Parameters")); a.href = "#/rts"; p.append(L("Persyaratan RTS belum ditetapkan; tetapkan nilainya di ", "No RTS requirements pinned yet; pin values in the "), a, L(" agar masukan modul ini dicek terhadap RTS.", " to check this module's inputs against the RTS.")); resBox.append(p) }
    if (mod.suggest && out.checks.some((c) => !c.ok && !c.info)) resBox.append(suggestCard(out))
    if (out.checks.length && out.combos && out.combos.length) resBox.append(govCard(out, (k) => { kindF = k; renderResults(out); reveal(root); const n = resBox.querySelector(".dz-chkhead"); if (n) n.scrollIntoView({ behavior: "smooth", block: "start" }) }))
    // gambar + metrik
    const hero = el("div", "dz-hero2 dz-in")
    const figBox = el("div", "dz-fig")
    const tabs = el("div", "dz-figtabs")
    // model 3D di depan (tab pertama), gambar lain tetap bernomor sesuai keterangannya
    const figs0 = out.drawings.filter((d) => !d.settle), figs = [...figs0.filter((d) => d.d3), ...figs0.filter((d) => !d.d3)]
    const show = (i) => {
      drawIx = i
      ;[...tabs.querySelectorAll(":scope > .dz-ft")].forEach((b, j) => b.classList.toggle("on", j === i))
      if (figs.length > 1) glide(tabs, "fig|" + mod.id)
      figBox.querySelectorAll(".dz-figwrap").forEach((n) => n.remove())
      const w = el("div", "dz-figwrap" + (figs[i].small ? " small" : ""))
      try { w.append(figs[i].make("screen")) } catch (e) { console.error(e); w.append(el("div", "err", e.message)) }
      w.append(el("p", "dz-cap", figs[i].cap))
      figBox.append(w)
    }
    if (figs.length > 1) { let n = 0; figs.forEach((d, i) => { const b = el("button", "dz-ft" + (d.d3 ? " d3" : ""), d.d3 ? d.tab : `${L("Gambar", "Figure")} ${++n}`); b.type = "button"; b.onclick = () => show(i); tabs.append(b) }) }
    figBox.append(tabs)
    hero.append(metricsView(out.metrics, mod.id), figBox)
    resBox.append(hero)
    show(Math.min(drawIx, figs.length - 1))
    // pemeriksaan
    const ch = el("div", "dz-chkhead")
    ch.append(el("h3", null, L("Pemeriksaan desain", "Design checks")))
    const fb = el("button", "dz-filter" + (onlyBad ? " on" : ""), onlyBad ? L("Tampilkan semua", "Show all") : L("Hanya yang tidak OK", "Only failures")); fb.type = "button"
    fb.onclick = () => { onlyBad = !onlyBad; renderResults(out); reveal(root) }
    ch.append(fb)
    resBox.append(ch)
    const ks = el("div", "dz-kseg"), cntK = (k) => out.checks.filter((c) => !c.info && (k === "all" || (c.kind || "none") === k)).length
    ;[["all", L("Semua", "All")], ["ASD", KSHORT().ASD + " (ASD)"], ["LRFD", KSHORT().LRFD + " (LRFD)"], ["none", L("Tanpa kombinasi", "No combination")]].forEach(([k, t]) => {
      const n = cntK(k); if (k !== "all" && !n) return
      const b = el("button", kindF === k ? "on" : "", `${t}, ${n}`); b.type = "button"; b.onclick = () => { kindF = k; renderResults(out); reveal(root) }; ks.append(b)
    })
    resBox.append(ks)
    const cv = checksView(out.checks, mod.id, onlyBad, kindF)
    if (onlyBad && !cv.childNodes.length) cv.append(el("p", "dz-note", L("Tidak ada pemeriksaan yang gagal.", "No failing checks.")))
    resBox.append(cv)
    // rincian kombinasi: ringkasan kriteria penentu + tabel kombinasi tak terfaktor & terfaktor
    if (out.cmbTables && out.cmbTables.length) {
      const cd = el("details", "dz-steps dz-in dz-cmbres"); cd.open = cmbOpen; cd.addEventListener("toggle", () => { cmbOpen = cd.open })
      const cs = el("summary"); const icC = el("span", "dz-ico"); icC.append(ico("calc")); cs.append(icC, el("span", null, L("Rincian kombinasi beban: tak terfaktor (ASD) & terfaktor (LRFD)", "Load combination breakdown: unfactored (ASD) & factored (LRFD)")), el("span", "dz-badge", `${out.combos.length}`))
      cd.append(cs)
      out.cmbTables.forEach((t, i) => { const d = el("details", "dz-tdet"); d.open = i === 0; const sm = el("summary", null, t.title); sm.append(el("span", "dz-badge", `${t.rows.length}`)); d.append(sm, tableView({ ...t, title: "" })); cd.append(d) })
      resBox.append(cd)
    }
    // PENURUNAN — langkah terakhir perhitungan
    if (out.settle) resBox.append(settleSection(out))
    // MTO
    if (out.mto && out.mto.items.length) resBox.append(mtoCard(out, S, (x) => { saveState(S); if (x) { clearTimeout(timer); timer = setTimeout(() => compute(false), 60) } }))
    // tabel
    resBox.append(el("h3", "dz-h3", L("Rincian beban, kombinasi & perhitungan", "Load, combination & calculation details")))
    out.tables.filter((t) => !t.settle).forEach((t, i) => {
      const d = el("details", "dz-tdet dz-in"); d.open = i < 1 || t.rows.length <= 6; d.style.setProperty("--i", i)
      const sm = el("summary", null, t.title); sm.append(el("span", "dz-badge", `${t.rows.length}`)); d.append(sm)
      d.append(tableView({ ...t, title: "" }))
      resBox.append(d)
    })
    const stepsV = (out.steps || []).filter((x) => !x.settle)       // langkah penurunan tampil di bagian Penurunan
    if (stepsV.length) {
      const sd = el("details", "dz-steps dz-in")
      const ss = el("summary"); const icS = el("span", "dz-ico"); icS.append(ico("ruler")); ss.append(icS, el("span", null, L("Lembar perhitungan langkah demi langkah", "Step-by-step calculation sheet")), el("span", "dz-badge", `${stepsV.length} ${L("bagian", "parts")}`))
      sd.append(ss)
      stepsV.forEach((st, i) => {
        const w = el("div", "dz-step"); w.style.setProperty("--i", i)
        w.append(el("div", "dz-step-h", st.h))
        const tb = el("table", "dz-res dz-steptbl"), hr = el("tr")
        ;[L("Besaran", "Quantity"), L("Rumus", "Formula"), L("Substitusi", "Substitution"), L("Hasil", "Result")].forEach((h) => hr.append(el("th", null, h)))
        tb.append(hr)
        st.rows.forEach((r) => { const tr = el("tr"); r.forEach((c, j) => tr.append(el("td", j === 1 ? "f" : j === 3 ? "r" : "", c))); tb.append(tr) })
        const tw = el("div", "dz-tw"); tw.append(tb); w.append(tw)
        sd.append(w)
      })
      resBox.append(sd)
    }
    const kvd = el("details", "dz-tdet dz-in"); kvd.append(el("summary", null, L("Ringkasan data masukan", "Input summary")))
    out.kv.forEach((b) => kvd.append(tableView({ title: b.title, cols: [L("Parameter", "Parameter"), L("Nilai", "Value"), L("Satuan", "Unit")], rows: b.rows.map(([a, v, u, d]) => [a, typeof v === "number" ? nf(v, d ?? 3) : v, u || ""]), align: ["l", "r", "l"] })))
    resBox.append(kvd)
    const nt = el("div", "dz-notes dz-in"); nt.append(el("b", null, L("Dasar perhitungan & batasan", "Basis & limitations"))); const ul = el("ul"); out.notes.forEach((n) => ul.append(el("li", null, n))); nt.append(ul)
    resBox.append(nt)
    exportBar(expBox, () => last, { ...S, project: PJ.info })
  }
  drawForm(); compute(true)
  if (toFails) {
    try { history.replaceState(null, "", "#/desain/" + mod.id) } catch (e) { /* abaikan */ }
    if (last && status.classList.contains("bad")) requestAnimationFrame(() => goFails("auto"))
  }
}
