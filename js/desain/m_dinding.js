// Modul halaman: Dinding Penahan Tanah — kantilever beton bertulang atau gravitasi (pasangan batu kali / beton massa).
// Tekanan tanah Rankine (bidang semu) / Coulomb (punggung miring) / diam, beban merata, muka air, gempa Mononobe–Okabe; stabilitas guling,
// geser (gesek + adhesi + pasif + kunci geser), eksentrisitas & daya dukung dari data tanah; penulangan LRFD; ukuran otomatis.
// Perhitungan di js/desain/dinding.js, keluaran (cek, tabel, langkah, gambar, 3D, MTO) di js/desain/dinding_out.js.
import { L, nf, toDisp, uName } from "./core.js"
import { palette } from "./draw.js"
import { soilSection, qaFor, qaNote, flowStep } from "./deep.js"
import { layerAt } from "./soil.js"
import { analyzeWall, sizeCant, sizeGrav, khAuto } from "./dinding.js"
import { wallChecks, wallTables, wallSteps, wallSecDraw, wallRebarDraw, wallSketch, wall3d, wallMto } from "./dinding_out.js"
import { fig3d } from "./view3d.js"
import { mtoBag, MTO_NOTE } from "./mto.js"

export const id = "dinding"
export const icon = "retwall"
export const title = () => L("Dinding Penahan Tanah", "Retaining Wall")
export const blurb = () => L("Dinding kantilever beton bertulang atau gravitasi (pasangan batu / beton massa): tekanan tanah Rankine / Coulomb, muka air, beban merata, gempa Mononobe–Okabe; stabilitas guling, geser, eksentrisitas & daya dukung dari data tanah; penulangan LRFD; ukuran otomatis, gambar, 3D & MTO.",
  "Reinforced concrete cantilever or gravity wall (stone masonry / mass concrete): Rankine / Coulomb earth pressure, groundwater, surcharge, Mononobe–Okabe seismic; overturning, sliding, eccentricity & bearing from soil data; LRFD reinforcement; automatic sizing, drawings, 3D & MTO.")
export const codes = "SNI 8460:2017 · AASHTO LRFD §11 & A11 · SNI 1726:2019 · SNI 2847:2019 / ACI 318 · Das, Principles of Foundation Engineering §13"
export const noCombos = true

// timbunan siap pakai: γ, γsat (kN/m³), φ (°), c (kPa)
export const FILLS = { gran: [19, 20.5, 34, 0], sirtu: [20, 21, 32, 0], silt: [18, 19.5, 28, 0], clay: [18, 19, 22, 5] }
export function defaults() {
  return { soilSrc: "project", soilPt: "", soilOwn: null, qaSrc: "soil", qa: 150,
    type: "cant", dim: "auto", Hr: 3.0, Df: 1.0, hfb: 0, Lw: 20,
    B: 2.6, toe: 0.8, tb: 0.35, tt: 0.25, tbs: 0.35, hk: 0, bk: 0.35, keyAt: "stem",
    mat: "mas", gm: 22, n1: 0.1, bt: 0.4, Bg: 2.6,
    fillP: "sirtu", g: 20, gs: 21, phi: 32, c: 0, dRat: 0.67, beta: 0, q: 10, hw: 0, hwf: 0, state: "active",
    bSrc: "soil", phiB: 30, cB: 0, gB: 18, kB: 0.67, pass: "on", pIgn: 0.5, pRed: 1,
    khSrc: "auto", khF: 0.5, pga: 0, kh: 0.1, kv: 0, fqE: 0.5, fqaE: 1.33,
    fsOT: 2.0, fsSL: 1.5, fsOTe: 1.5, fsSLe: 1.1, eS: 6, eE: 4,
    fc: 28, fy: 420, cover: 50, coverB: 75, wMan: "auto", sD: 16, sS: 200, bD: 16, bS: 200, hD: 13, hS: 250,
    fa: 1.5, muJ: 0.7, weep: 2 }
}
// ukuran otomatis terakhir (untuk sketsa & disalin ke isian manual saat beralih ke Manual)
let lastAuto = null
const cantOn = (x) => x.type !== "grav", gravOn = (x) => x.type === "grav", manOn = (x) => x.dim === "man"
const BAR_OPTS = Object.fromEntries([10, 13, 16, 19, 22, 25, 29, 32].map((d) => [d, `D${d}`]))
export function geomOf(s) {
  const H = s.Hr + s.Df + s.hfb, Hb = s.Hr + s.Df
  if (s.type === "grav") return { type: "grav", H, Hb, Df: s.Df, B: s.Bg, bt: s.bt, n1: s.n1 }
  return { type: "cant", H, Hb, Df: s.Df, B: s.B, tb: s.tb, toe: s.toe, tt: s.tt, tbs: s.tbs, hk: s.hk, bk: s.bk, keyAt: s.keyAt }
}
function copyAuto(st) {
  const g = lastAuto; if (!g) return
  if (g.type === "grav") Object.assign(st, { Bg: g.B, bt: g.bt })
  else Object.assign(st, { B: g.B, toe: g.toe, tb: g.tb, tt: g.tt, tbs: g.tbs, hk: g.hk || 0, bk: g.bk || g.tbs, keyAt: g.keyAt || "stem" })
}

export function form(s) {
  const own = (x) => x.fillP === "own"
  return [
    { id: "geo", icon: "retwall", t: L("Tipe & geometri", "Type & geometry"), sketch: (st) => wallSketch(lastAuto && st.dim !== "man" && lastAuto.type === (st.type === "grav" ? "grav" : "cant") ? lastAuto : geomOf(st), palette("screen")), fields: [
      { k: "type", type: "seg", lab: L("Tipe dinding", "Wall type"), wide: true, opts: { cant: L("Kantilever beton bertulang", "RC cantilever"), grav: L("Gravitasi (pasangan batu / beton massa)", "Gravity (masonry / mass concrete)") } },
      { k: "Hr", lab: L("Tinggi tanah ditahan Hr (beda muka tanah)", "Retained height Hr (ground level difference)"), u: "m", lo: 0.3, hi: 12, struct: true },
      { k: "Df", lab: L("Kedalaman dasar dari muka tanah depan", "Base depth below front ground"), u: "m", lo: 0.3, hi: 4, struct: true },
      { k: "hfb", lab: L("Dinding di atas muka timbunan", "Wall above the backfill"), u: "m", lo: 0, hi: 2 },
      { k: "Lw", lab: L("Panjang dinding (untuk MTO)", "Wall length (for MTO)"), u: "m", lo: 1, hi: 5000 },
      { k: "dim", type: "seg", lab: L("Ukuran penampang", "Section dimensions"), wide: true, opts: { auto: L("Otomatis (stabilitas & struktur)", "Automatic (stability & structure)"), man: L("Manual", "Manual") }, on: (st, v) => { if (v === "man") copyAuto(st) } },
      { k: "B", lab: L("Lebar dasar B", "Base width B"), u: "m", lo: 0.5, hi: 15, show: (x) => cantOn(x) && manOn(x), struct: true },
      { k: "toe", lab: L("Panjang kaki (toe)", "Toe length"), u: "m", lo: 0, hi: 6, show: (x) => cantOn(x) && manOn(x), struct: true },
      { k: "tb", lab: L("Tebal telapak tb", "Base thickness tb"), u: "m", lo: 0.2, hi: 2, show: (x) => cantOn(x) && manOn(x) },
      { k: "tt", lab: L("Tebal batang atas tt", "Stem top thickness tt"), u: "m", lo: 0.15, hi: 1.5, show: (x) => cantOn(x) && manOn(x) },
      { k: "tbs", lab: L("Tebal batang bawah tbs", "Stem bottom thickness tbs"), u: "m", lo: 0.15, hi: 2, show: (x) => cantOn(x) && manOn(x) },
      { k: "hk", lab: L("Tinggi kunci geser hk (0 = tanpa)", "Shear key depth hk (0 = none)"), u: "m", lo: 0, hi: 2, show: (x) => cantOn(x) && manOn(x) },
      { k: "bk", lab: L("Lebar kunci geser bk", "Shear key width bk"), u: "m", lo: 0.15, hi: 2, show: (x) => cantOn(x) && manOn(x) && x.hk > 0 },
      { k: "keyAt", type: "sel", lab: L("Letak kunci geser", "Shear key location"), opts: { stem: L("Di bawah batang", "Under the stem"), heel: L("Ujung tumit", "Heel end"), toe: L("Ujung kaki", "Toe end") }, show: (x) => cantOn(x) && manOn(x) && x.hk > 0 },
      { k: "mat", type: "seg", lab: L("Bahan dinding gravitasi", "Gravity wall material"), opts: { mas: L("Pasangan batu kali", "Stone masonry"), conc: L("Beton massa", "Mass concrete") }, show: gravOn, on: (st, v) => { st.gm = v === "conc" ? 23 : 22 } },
      { k: "gm", lab: L("Berat isi bahan", "Material unit weight"), u: "G", lo: 15, hi: 26, show: gravOn },
      { k: "n1", lab: L("Kemiringan muka depan (h : v)", "Front face batter (h : v)"), lo: 0, hi: 0.5, show: gravOn, help: L("0 = tegak; 0,1 … 0,2 umum untuk pasangan batu", "0 = vertical; 0.1 … 0.2 common for masonry") },
      { k: "bt", lab: L("Lebar puncak bt", "Crest width bt"), u: "m", lo: 0.15, hi: 3, show: (x) => gravOn(x) && manOn(x) },
      { k: "Bg", lab: L("Lebar dasar B", "Base width B"), u: "m", lo: 0.4, hi: 15, show: (x) => gravOn(x) && manOn(x), struct: true },
    ] },
    { id: "fill", icon: "earth", t: L("Timbunan, beban & air", "Backfill, surcharge & water"), fields: [
      { k: "fillP", type: "sel", lab: L("Bahan timbunan", "Backfill material"), wide: true, opts: { gran: L("Pasir / kerikil bersih (φ 34°)", "Clean sand / gravel (φ 34°)"), sirtu: L("Sirtu dipadatkan (φ 32°)", "Compacted sand-gravel (φ 32°)"), silt: L("Tanah lanau kepasiran (φ 28°)", "Silty sand (φ 28°)"), clay: L("Lempung dipadatkan (φ 22°, c 5 kPa)", "Compacted clay (φ 22°, c 5 kPa)"), own: L("Isi sendiri", "Custom") },
        on: (st, v) => { const f = FILLS[v]; if (f) Object.assign(st, { g: f[0], gs: f[1], phi: f[2], c: f[3] }) } },
      { k: "g", lab: L("Berat isi timbunan γ", "Backfill unit weight γ"), u: "G", lo: 12, hi: 24, show: own },
      { k: "gs", lab: L("Berat isi jenuh γsat", "Saturated unit weight γsat"), u: "G", lo: 14, hi: 25, show: own },
      { k: "phi", lab: L("Sudut geser φ", "Friction angle φ"), u: "°", lo: 10, hi: 45, show: own },
      { k: "c", lab: L("Kohesi c (umumnya 0)", "Cohesion c (usually 0)"), u: "Q", lo: 0, hi: 50, show: own, help: L("Kohesi timbunan biasanya diabaikan (retak tarik, rangkak).", "Backfill cohesion is usually ignored (tension cracks, creep).") },
      { k: "dRat", lab: L("Gesek dinding δ/φ (gravitasi)", "Wall friction δ/φ (gravity)"), lo: 0, hi: 1, show: gravOn, help: L("Pasangan batu / beton kasar: 2/3", "Masonry / rough concrete: 2/3") },
      { k: "beta", lab: L("Kemiringan timbunan β", "Backfill slope β"), u: "°", lo: 0, hi: 35 },
      { k: "q", lab: L("Beban merata di atas timbunan q", "Surcharge on backfill q"), u: "Q", lo: 0, hi: 100, help: L("Lalu lintas ringan ≈ 10 kPa, alat berat / crane ≈ 15–20 kPa (beban hidup).", "Light traffic ≈ 10 kPa, heavy plant / crane ≈ 15–20 kPa (live load).") },
      { k: "hw", lab: L("Muka air di belakang dinding (tinggi dari dasar telapak)", "Water level behind wall (height above base)"), u: "m", lo: 0, hi: 12, help: L("0 = kering / terdrainase baik (lubang sulingan + filter).", "0 = dry / well drained (weep holes + filter).") },
      { k: "hwf", lab: L("Muka air di depan (tinggi dari dasar telapak)", "Water level in front (height above base)"), u: "m", lo: 0, hi: 12 },
      { k: "state", type: "seg", lab: L("Keadaan tekanan", "Pressure state"), opts: { active: L("Aktif (dinding boleh bergerak)", "Active (wall may yield)"), rest: L("Diam (kaku / tertahan)", "At rest (rigid / restrained)") }, show: cantOn },
    ] },
    soilSection(s),
    { id: "base", icon: "found", t: L("Tanah dasar: geser, pasif & daya dukung", "Foundation soil: sliding, passive & bearing"), fields: [
      { k: "bSrc", type: "seg", lab: L("Parameter tanah dasar & depan", "Foundation & front soil parameters"), wide: true, opts: { soil: L("Dari data tanah (lapis di dasar)", "From soil data (layer at base)"), man: L("Manual", "Manual") } },
      { k: "phiB", lab: L("φ tanah dasar", "Foundation soil φ"), u: "°", lo: 0, hi: 45, show: (x) => x.bSrc === "man" },
      { k: "cB", lab: L("c / cu tanah dasar", "Foundation soil c / cu"), u: "Q", lo: 0, hi: 300, show: (x) => x.bSrc === "man" },
      { k: "gB", lab: L("γ tanah depan", "Front soil γ"), u: "G", lo: 12, hi: 23, show: (x) => x.bSrc === "man" },
      { k: "kB", lab: L("Gesek dasar δb/φ (dan adhesi ca/c)", "Base friction δb/φ (and adhesion ca/c)"), lo: 0.3, hi: 1, help: L("Beton dicor di atas tanah: 2/3 … 1,0", "Concrete cast on soil: 2/3 … 1.0") },
      { k: "pass", type: "seg", lab: L("Tahanan pasif di depan", "Front passive resistance"), opts: { on: L("Diperhitungkan", "Included"), off: L("Diabaikan", "Ignored") } },
      { k: "pIgn", lab: L("Tebal teratas yang diabaikan", "Top depth ignored"), u: "m", lo: 0, hi: 3, show: (x) => x.pass === "on", help: L("Tanah depan bisa tergerus / digali: abaikan 0,5–1 m teratas.", "Front soil may be eroded / excavated: ignore the top 0.5–1 m.") },
      { k: "pRed", lab: L("Faktor pasif yang dipakai", "Passive factor used"), lo: 0.1, hi: 1, show: (x) => x.pass === "on" },
      { k: "qaSrc", type: "seg", lab: L("Daya dukung izin qa", "Allowable bearing qa"), opts: { soil: L("Data tanah (pondasi lajur)", "Soil data (strip footing)"), manual: L("Manual", "Manual") } },
      { k: "qa", lab: "qa", u: "Q", lo: 20, hi: 2000, show: (x) => x.qaSrc === "manual" },
    ] },
    { id: "seis", icon: "seismic", t: L("Gempa", "Seismic"), fields: [
      { k: "khSrc", type: "seg", lab: L("Koefisien gempa kh", "Seismic coefficient kh"), wide: true, opts: { auto: L("Otomatis dari tab Gempa", "Automatic from the Seismic tab"), man: L("Manual", "Manual"), off: L("Tanpa gempa", "No seismic") } },
      { k: "khF", lab: L("Faktor f (kh = f·PGA_M)", "Factor f (kh = f·PGA_M)"), lo: 0.3, hi: 1.5, show: (x) => x.khSrc === "auto", help: L("0,5 = dinding boleh bergeser 25–50 mm; 1,0 = kaku / tertahan (SNI 8460, AASHTO 11.6.5.2).", "0.5 = wall may move 25–50 mm; 1.0 = rigid / restrained (SNI 8460, AASHTO 11.6.5.2).") },
      { k: "pga", lab: L("PGA_M (g), 0 = ≈ SDS/2,5", "PGA_M (g), 0 = ≈ SDS/2.5"), lo: 0, hi: 1.5, show: (x) => x.khSrc === "auto" },
      { k: "kh", lab: "kh", lo: 0, hi: 0.6, show: (x) => x.khSrc === "man" },
      { k: "kv", lab: "kv", lo: 0, hi: 0.3, show: (x) => x.khSrc !== "off", help: L("Umumnya 0.", "Usually 0.") },
      { k: "fqE", lab: L("Bagian beban merata saat gempa", "Surcharge fraction during earthquake"), lo: 0, hi: 1, show: (x) => x.khSrc !== "off" },
      { k: "fqaE", lab: L("Kenaikan qa saat gempa", "qa increase during earthquake"), lo: 1, hi: 1.5, show: (x) => x.khSrc !== "off" },
    ] },
    { id: "crit", icon: "check", t: L("Kriteria stabilitas", "Stability criteria"), open: false, fields: [
      { k: "fsOT", lab: L("FS guling statis", "Static FS overturning"), lo: 1, hi: 4 }, { k: "fsSL", lab: L("FS geser statis", "Static FS sliding"), lo: 1, hi: 3 },
      { k: "fsOTe", lab: L("FS guling gempa", "Seismic FS overturning"), lo: 1, hi: 3 }, { k: "fsSLe", lab: L("FS geser gempa", "Seismic FS sliding"), lo: 1, hi: 3 },
      { k: "eS", type: "seg", lab: L("Batas e statis", "Static e limit"), opts: { 6: "B/6", 4: "B/4" } }, { k: "eE", type: "seg", lab: L("Batas e gempa", "Seismic e limit"), opts: { 6: "B/6", 4: "B/4", 3: "B/3" } },
    ] },
    { id: "rc", icon: "ruler", t: L("Beton & tulangan", "Concrete & reinforcement"), fields: [
      { k: "fc", lab: "fc'", u: "MPa", lo: 17, hi: 50, show: cantOn }, { k: "fy", lab: "fy", u: "MPa", lo: 280, hi: 550, show: cantOn },
      { k: "cover", lab: L("Selimut batang", "Stem cover"), u: "mm", lo: 25, hi: 100, show: cantOn }, { k: "coverB", lab: L("Selimut telapak (dicor di tanah)", "Base cover (cast against soil)"), u: "mm", lo: 50, hi: 100, show: cantOn },
      { k: "wMan", type: "seg", lab: L("Tulangan", "Reinforcement"), opts: { auto: L("Otomatis", "Automatic"), man: L("Manual", "Manual") }, show: cantOn, wide: true },
      { k: "sD", type: "sel", lab: L("Ø utama batang", "Stem main Ø"), opts: BAR_OPTS, show: cantOn }, { k: "sS", lab: L("Jarak utama batang", "Stem main spacing"), u: "mm", lo: 75, hi: 450, show: (x) => cantOn(x) && x.wMan === "man" },
      { k: "bD", type: "sel", lab: L("Ø telapak", "Base Ø"), opts: BAR_OPTS, show: cantOn }, { k: "bS", lab: L("Jarak telapak", "Base spacing"), u: "mm", lo: 75, hi: 450, show: (x) => cantOn(x) && x.wMan === "man" },
      { k: "hD", type: "sel", lab: L("Ø horizontal / pembagi", "Horizontal / distribution Ø"), opts: BAR_OPTS, show: cantOn }, { k: "hS", lab: L("Jarak horizontal / pembagi", "Horizontal / distribution spacing"), u: "mm", lo: 75, hi: 450, show: (x) => cantOn(x) && x.wMan === "man" },
      { k: "fa", lab: L("Tegangan tekan izin pasangan fa", "Allowable masonry compression fa"), u: "MPa", lo: 0.3, hi: 10, show: gravOn, help: L("Pasangan batu kali 1:4 ≈ 1,0–1,5 MPa; beton massa ≈ 0,3·fc'.", "Stone masonry 1:4 ≈ 1.0–1.5 MPa; mass concrete ≈ 0.3·fc'.") },
      { k: "muJ", lab: L("Koefisien gesek siar μj", "Joint friction μj"), lo: 0.3, hi: 1, show: gravOn },
      { k: "weep", lab: L("Jarak lubang sulingan", "Weep hole spacing"), u: "m", lo: 0.5, hi: 5 },
    ] },
  ]
}

// ---------------------------------------------------------------- hitung
export function wallInput(s, ctx, o = {}) {
  const cant = s.type !== "grav"
  let phiB = s.phiB, cB = s.cB, gB = s.gB, phiF = s.phiB, cF = s.cB, bTxt = L("manual", "manual")
  if (s.bSrc !== "man" && ctx && ctx.soil) {
    const lb = layerAt(ctx.soil, s.Df + 0.01), lf = layerAt(ctx.soil, Math.max(s.Df / 2, 0.01))
    phiB = lb.coh ? 0 : lb.phi; cB = lb.coh ? lb.cu : 0; phiF = lf.coh ? 0 : lf.phi; cF = lf.coh ? lf.cu : 0; gB = lf.g
    bTxt = `${lb.coh ? `cu ${nf(cB, 0)} kPa` : `φ ${nf(phiB, 1)}°`} @ ${nf(s.Df, 2)} m · ${L("depan", "front")} ${lf.coh ? `cu ${nf(cF, 0)}` : `φ ${nf(phiF, 1)}°`}`
  }
  const mu = Math.tan(s.kB * phiB * Math.PI / 180), ca = s.kB * cB
  const qaFn = (B, Df) => qaFor(s, ctx || {}, B, Math.max(20, 10 * B), Df).qa
  let seis = null
  if (s.khSrc !== "off") {
    const SDS = ctx && ctx.sp ? ctx.sp.SDS : 0
    const kh = s.khSrc === "man" ? s.kh : khAuto(SDS, s.khF, s.pga)
    if (kh > 0) seis = { kh, kv: s.kv, fqE: s.fqE, src: s.khSrc === "man" ? L("manual", "manual") : "kh = f·PGA_M", srcTxt: s.khSrc === "man" ? "" : `f ${nf(s.khF, 2)} · PGA_M ${s.pga > 0 ? nf(s.pga, 3) : `≈ SDS/2,5 = ${nf(SDS, 3)}/2,5`}` }
  }
  const ret = o.ret || { kind: "soil", g: s.g, gs: s.gs, phi: s.phi, c: s.c, d: s.dRat * s.phi, b: s.beta, q: s.q, hw: s.hw, state: cant ? s.state : "active" }
  return { g: o.g || geomOf(s), gc: cant ? 24 : s.gm, ret,
    fd: { mu, ca, gF: gB, phiF, cF, pass: s.pass === "on", pIgn: s.pIgn, pRed: s.pRed, hwf: s.hwf, qa: qaFn(cant ? s.B : s.Bg, s.Df), qaFn, fqaE: s.fqaE, bTxt, phiB, cB },
    seis, crit: { fsOT: s.fsOT, fsSL: s.fsSL, fsOTe: s.fsOTe, fsSLe: s.fsSLe, eS: +s.eS, eE: +s.eE },
    rc: cant ? { fc: s.fc, fy: s.fy, cover: s.cover, coverB: s.coverB, sD: +s.sD, sS: s.sS, bD: +s.bD, bS: s.bS, hD: +s.hD, hS: s.hS, man: s.wMan, Sd: o.Sd || 1 } : null,
    mas: cant ? null : { fa: s.fa, muJ: s.muJ } }
}
export function solveWall(s, ctx, o = {}) {
  const I = wallInput(s, ctx, o)
  if (s.dim === "man") return { R: analyzeWall(I), I, auto: null }
  const z = s.type === "grav" ? sizeGrav(I) : sizeCant(I)
  if (!z.R) throw new Error(L("Ukuran otomatis tidak menemukan penampang — periksa masukan.", "Automatic sizing found no section — check the inputs."))
  lastAuto = z.g
  return { R: z.R, I: z.R.I, auto: z }
}

export function run(s, ctx) {
  const cant = s.type !== "grav", { R, auto } = solveWall(s, ctx), G = R.G, I = R.I, cS = R.cases[0], cE = R.cases.find((c) => c.id === "E")
  const qs = qaFor(s, ctx || {}, G.B, Math.max(20, 10 * G.B), G.Df), uQ = uName("Q")
  const checks = wallChecks(R)
  const bad = checks.filter((c) => !c.ok && !c.info)
  const st = R.st
  const metrics = [
    { lab: L("FS guling statis", "Static FS overturning"), val: cS.fsOT, d: 2 }, { lab: L("FS geser statis", "Static FS sliding"), val: cS.fsSL, d: 2 },
    { lab: L("q maks / qa", "q max / qa"), val: `${nf(toDisp("Q", cS.qmax), 0)} / ${nf(toDisp("Q", cS.qa), 0)} ${uQ}` },
    { lab: L("Lebar dasar B", "Base width B"), val: G.B, d: 2, unit: "m" },
    cE ? { lab: L("FS gempa guling / geser", "Seismic FS OT / SL"), val: `${nf(cE.fsOT, 2)} / ${nf(cE.fsSL, 2)}` } : { lab: L("Gaya tanah Pa", "Earth thrust Pa"), val: toDisp("W", R.th.Ps), d: 1, unit: uName("W") },
    st ? { lab: L("Tulangan batang", "Stem bars"), val: st.stem.bars.txt } : { lab: L("σ maks penampang", "Max section stress"), val: toDisp("Q", Math.max(...R.sec.S.map((x) => x.smax))), d: 0, unit: uQ },
  ]
  const geoRows = cant
    ? [[L("Tipe", "Type"), L("kantilever beton bertulang", "RC cantilever")], ["H / Hr / Df", `${nf(G.H, 2)} / ${nf(s.Hr, 2)} / ${nf(G.Df, 2)} m`], [L("Lebar dasar B (kaki / tumit)", "Base width B (toe / heel)"), `${nf(G.B, 2)} m (${nf(G.toe, 2)} / ${nf(G.heel, 2)})`],
      [L("Telapak tb / batang tt–tbs", "Base tb / stem tt–tbs"), `${nf(G.tb * 1000, 0)} / ${nf(G.tt * 1000, 0)}–${nf(G.tbs * 1000, 0)} mm`], [L("Kunci geser", "Shear key"), G.hk ? `${nf(G.bk * 1000, 0)} × ${nf(G.hk * 1000, 0)} mm` : "–"],
      [L("Ukuran", "Dimensions"), auto ? `${L("otomatis", "automatic")} — ${auto.gov}` : L("manual", "manual")]]
    : [[L("Tipe", "Type"), s.mat === "conc" ? L("gravitasi beton massa", "mass concrete gravity") : L("gravitasi pasangan batu kali", "stone masonry gravity")], ["H / Hr / Df", `${nf(G.H, 2)} / ${nf(s.Hr, 2)} / ${nf(G.Df, 2)} m`],
      [L("Puncak / dasar", "Crest / base"), `${nf(G.bt, 2)} / ${nf(G.B, 2)} m`], [L("Kemiringan depan / punggung", "Front / back batter"), `1 : ${nf(G.n1, 2)} / 1 : ${nf(G.n2, 2)}`], [L("Berat isi bahan", "Material unit weight"), I.gc, uName("G"), 1],
      [L("Ukuran", "Dimensions"), auto ? `${L("otomatis", "automatic")} — ${auto.gov}` : L("manual", "manual")]]
  const kv = [
    { title: L("Geometri", "Geometry"), rows: geoRows },
    { title: L("Timbunan & beban", "Backfill & loads"), rows: [[L("γ / γsat", "γ / γsat"), `${nf(toDisp("G", s.g), 1)} / ${nf(toDisp("G", s.gs), 1)} ${uName("G")}`], ["φ / c", `${nf(s.phi, 1)}° / ${nf(toDisp("Q", s.c), 1)} ${uQ}`], ["β", s.beta, "°", 1], ["q", toDisp("Q", s.q), uQ, 1],
      [L("Muka air belakang / depan", "Water level back / front"), `${nf(s.hw, 2)} / ${nf(s.hwf, 2)} m`], [L("Koefisien", "Coefficient"), `${R.K.src === "rankine" ? "Ka Rankine" : R.K.src === "coulomb" ? "Ka Coulomb" : "K0"} = ${nf(R.K.K, 4)}`]] },
    { title: L("Tanah dasar", "Foundation soil"), rows: [[L("Parameter", "Parameters"), I.fd.bTxt], ["μ = tan(k·φ) / ca", `${nf(I.fd.mu, 3)} / ${nf(toDisp("Q", I.fd.ca), 1)} ${uQ}`], [L("Pasif", "Passive"), I.fd.pass ? `Kp ${nf(R.K.Kp, 2)} · ${L("abaikan", "ignore")} ${nf(s.pIgn, 2)} m · fp ${nf(s.pRed, 2)}` : L("diabaikan", "ignored")],
      ["qa", toDisp("Q", cS.qa), uQ, 1], [L("Sumber qa", "qa source"), qaNote(qs)]] },
    { title: L("Gempa", "Seismic"), rows: R.K.E ? [["SDS", ctx && ctx.sp ? ctx.sp.SDS : 0, "", 3], ["kh / kv", `${nf(R.K.E.kh, 3)} / ${nf(R.K.E.kv, 3)}`], ["KAE", R.K.E.KE, "", 4], ["ΔPAE", toDisp("W", R.K.E.dP), uName("W"), 1]] : [[L("Gempa", "Seismic"), L("tidak ditinjau", "not considered")]] },
  ]
  const notes = [
    cant ? L("Kantilever: tekanan tanah pada bidang semu vertikal di ujung tumit (Rankine, gaya sejajar lereng δ = β); tanah di atas tumit ikut menahan. Batang didesain dengan tekanan pada punggung batang.", "Cantilever: earth pressure on a vertical virtual back at the heel end (Rankine, thrust parallel to the slope δ = β); the soil over the heel acts with the wall. The stem is designed for pressure on its own back.")
      : L("Gravitasi: tekanan tanah Coulomb pada punggung sebenarnya (θ = kemiringan punggung, δ = gesek dinding). Penampang dicek di ¼, ½, ¾ tinggi dan dasar badan: tekan ≤ fa, tanpa tarik (sepertiga tengah), geser siar.", "Gravity: Coulomb earth pressure on the actual back (θ = back batter, δ = wall friction). The section is checked at ¼, ½, ¾ height and the body base: compression ≤ fa, no tension (middle third), joint sliding."),
    L("Gempa: ΔPAE Mononobe–Okabe bekerja di 0,6·H' (Seed–Whitman), ditambah inersia dinding (dan tanah di atas tumit); berat dikali (1 − kv). Timbunan jenuh memakai γ efektif rata-rata (pendekatan).", "Seismic: Mononobe–Okabe ΔPAE acts at 0.6·H' (Seed–Whitman), plus inertia of the wall (and soil over the heel); weights × (1 − kv). Saturated backfill uses an average effective γ (approximation)."),
    L("Stabilitas guling & geser memakai beban layan tanpa beban merata vertikal di atas tumit dan tanpa tanah di atas kaki (konservatif); daya dukung memakai nilai terbesar dengan & tanpa keduanya. Tahanan pasif tidak dipakai untuk guling.", "Overturning & sliding use service loads without the vertical surcharge over the heel and without the soil over the toe (conservative); bearing takes the larger of with and without them. Passive resistance is not used for overturning."),
    L("Stabilitas global (lingkaran gelincir melalui bawah dinding) dan penurunan tidak dihitung di modul ini — periksa terpisah bila tanah dasar lunak atau ada lereng di depan.", "Global stability (slip circle beneath the wall) and settlement are not computed here — check separately for soft ground or a slope in front."),
    L("Drainase: filter kerikil 300 mm berbalut geotekstil, pipa berlubang Ø100 di kaki filter, lubang sulingan Ø75 — tanpa drainase, desain harus memakai muka air penuh. Timbunan dipadatkan berlapis ≤ 200 mm; alat berat dijauhkan ≥ H/2 dari dinding.", "Drainage: 300 mm geotextile-wrapped gravel filter, Ø100 perforated pipe at its toe, Ø75 weep holes — without drainage the design must use full water pressure. Compact the backfill in ≤ 200 mm lifts; keep heavy plant ≥ H/2 from the wall."),
  ]
  if (st && (st.heel.shAs || st.toe.shAs || st.stem.shAs || G.tb > 0.13 * G.H)) notes.push(L("Geser satu arah ACI 318-19 (faktor ukuran λs dan ρw^⅓, tanpa tulangan geser) menentukan tebal telapak / tulangan; dengan ACI 318-14 (pengaturan Proyek) φVc = 0,75·0,17√fc'·b·d lebih besar.", "ACI 318-19 one-way shear (size factor λs and ρw^⅓, no shear reinforcement) governs the base thickness / bars; ACI 318-14 (Project settings) gives a larger φVc = 0.75·0.17√fc'·b·d."))
  if (R.K.E && R.K.E.lim) notes.push(L("⚠︎ φ − β − ψ < 0: Mononobe–Okabe tak punya solusi (sin dibatasi 0). Kurangi kemiringan timbunan atau pakai analisis baji coba / GLE.", "⚠︎ φ − β − ψ < 0: Mononobe–Okabe has no solution (sin limited to 0). Reduce the backfill slope or use a trial-wedge / GLE analysis."))
  const nmT = cant ? L("kantilever", "cantilever") : L("gravitasi", "gravity")
  const sub = `${nmT} · Hr ${nf(s.Hr, 2)} m · H ${nf(G.H, 2)} m · B ${nf(G.B, 2)} m${G.hk ? ` · ${L("kunci", "key")} ${nf(G.hk, 2)} m` : ""}`
  const drawings = [{ make: (m) => wallSecDraw(R, palette(m), { title: `${title()} — ${nmT}`, sub }), cap: L("Gambar 1 — Potongan dinding, diagram tekanan lateral, dan tekanan dasar", "Figure 1 — Wall section, lateral pressure diagram and base pressure") }]
  if (cant) drawings.push({ make: (m) => wallRebarDraw(R, palette(m)), cap: L("Gambar 2 — Detail penulangan dan drainase (per 1 m)", "Figure 2 — Reinforcement and drainage detail (per 1 m)") })
  drawings.push(fig3d(() => wall3d(R, { weep: s.weep }), `${L("Gambar", "Figure")} ${drawings.length + 1} — ${L("Model 3D penggalan dinding", "3D model of a wall segment")}`, { id: "dw3d", tab: "3D" }))
  const cs = { n: checks.filter((c) => !c.info).length, bad: bad.length }
  const flow = [
    { ic: "soil", t: L("Tanah dasar & daya dukung", "Foundation soil & bearing"), v: `qa ${nf(toDisp("Q", cS.qa), 0)} ${uQ}`, f: qs.src === "soil" ? qs.r.txt : L("manual", "manual"), sub: I.fd.bTxt },
    { ic: "loads", t: L("Tekanan tanah", "Earth pressure"), v: `Pa ${nf(toDisp("W", R.th.Ps + R.th.Pq), 1)} ${uName("W")}`, f: `${R.K.src === "rankine" ? "Ka Rankine" : R.K.src === "coulomb" ? "Ka Coulomb" : "K0"} ${nf(R.K.K, 3)}${R.K.E ? ` · KAE ${nf(R.K.E.KE, 3)}` : ""}`, sub: `H' ${nf(R.yTop, 2)} m${R.K.E ? ` · kh ${nf(R.K.E.kh, 3)}` : ""}` },
    { ic: "found", t: L("Ukuran dinding", "Wall dimensions"), v: `B ${nf(G.B, 2)} m`, f: auto ? auto.gov : L("manual", "manual"), sub: cant ? `tb ${nf(G.tb, 2)} · tbs ${nf(G.tbs, 2)} m${G.hk ? ` · ${L("kunci", "key")} ${nf(G.hk, 2)} m` : ""}` : `bt ${nf(G.bt, 2)} m · 1:${nf(G.n1, 2)}` },
    { ic: "check", t: L("Stabilitas", "Stability"), v: R.cases.map((c) => `${nf(c.fsOT, 2)} / ${nf(c.fsSL, 2)}`).join(" · "), f: L("FS guling / geser per kasus", "FS overturning / sliding per case"), sub: R.cases.map((c) => c.lab).join(" · "), ok: R.cases.every((c) => c.ok) },
    { ic: "ruler", t: cant ? L("Penulangan", "Reinforcement") : L("Tegangan penampang", "Section stresses"), v: cant ? `${st.stem.bars.txt} · ${st.heel.bars.txt}` : `σ ${nf(toDisp("Q", Math.max(...R.sec.S.map((x) => x.smax))), 0)} ${uQ}`, f: cant ? L("batang · telapak", "stem · base") : L("tekan maks di penampang", "max compression in the section"), sub: cant ? `Mu ${nf(toDisp("Mm", st.stem.Mu), 1)} ${uName("Mm")}` : "" },
    { ic: "check", t: L("Pemeriksaan", "Checks"), v: cs.bad ? `${cs.bad} ${L("tidak OK", "not OK")}` : `${cs.n}/${cs.n} OK`, f: L("UR = demand/kapasitas ≤ 1", "UR = demand/capacity ≤ 1"), ok: !cs.bad },
  ]
  const steps = [flowStep(flow), ...wallSteps(R)]
  const mto = mtoBag()
  wallMto(mto, R, s.Lw, { fc: s.fc, massConc: !cant && s.mat === "conc", weep: s.weep })
  mto.notes.push(MTO_NOTE(), L(`Kuantitas untuk panjang dinding ${nf(s.Lw, 1)} m dengan penampang seragam; sambungan dilatasi tiap 20–30 m dan siar susut tiap 6–9 m belum termasuk.`, `Quantities for a ${nf(s.Lw, 1)} m wall with a uniform section; expansion joints every 20–30 m and contraction joints every 6–9 m are not included.`))
  return { mto, title: title(), file: "Dinding_Penahan_Tanah", sub, refs: codes, metrics, checks, kv, tables: wallTables(R), notes, drawings, cases: {}, combos: [], steps, flow, wall: R, govTxt: R.cases.find((c) => !c.ok)?.lab || "" }
}
