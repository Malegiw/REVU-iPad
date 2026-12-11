// Modul halaman: Kalkulator Beban Angin — ASCE 7-22 / SNI 1727:2020 Bab 26–29 untuk gedung (SPGAU prosedur arah), cerobong & bejana
// tegak (Cf, Gf fleksibel, pusaran, defleksi), rak pipa (PIP STC01015), daftar peralatan (§29.4), dan papan reklame / dinding pejal (§29.3).
// Rumus di js/desain/angin.js (fungsi murni), gambar di js/desain/angin_draw.js.
import { L, nf, chk, toDisp, uName, kz, CODE } from "./core.js"
import { rowsEditor } from "./rows.js"
import { KD, qd, kdOf, bldWind, stackWind, rackWind, equipWind, signWind, gust } from "./angin.js"
import { palette } from "./draw.js"
import { fig3d } from "./view3d.js"
import { mtoBag } from "./mto.js"
import * as D from "./angin_draw.js"

export const id = "angin"
export const icon = "wind"
export const title = () => L("Beban Angin", "Wind Loads")
export const blurb = () => L("Beban angin pada gedung (SPGAU Bab 27), cerobong & bejana tegak (Cf, faktor tiupan fleksibel Gf, pusaran, defleksi), rak pipa (PIP STC01015), daftar peralatan, dan papan reklame/dinding pejal — profil qz, gaya, geser & momen dasar.",
  "Wind loads on buildings (MWFRS Ch. 27), stacks & vertical vessels (Cf, flexible gust factor Gf, vortex, deflection), pipe racks (PIP STC01015), equipment lists and solid signs/walls — qz profile, forces, base shear & moment.")
export const codes = "SNI 1727:2020 §26–29 · PIP STC01015"
export const noCombos = true

const TYP = () => ({ bld: L("Gedung", "Building"), stack: L("Cerobong / bejana tegak", "Stack / vertical vessel"), rack: L("Rak pipa", "Pipe rack"), equip: L("Daftar peralatan", "Equipment list"), sign: L("Papan / dinding", "Sign / wall") })
const SHAPE = () => ({ cv: L("Silinder tegak", "Vertical cylinder"), ch: L("Silinder datar", "Horizontal cylinder"), box: L("Kotak", "Box"), lat: L("Rangka terbuka", "Open frame") })
const SURF = () => ({ s: L("Halus", "Smooth"), r: L("Kasar", "Rough"), v: L("Sangat kasar", "Very rough") })
const KTXT = () => ({ rs: L("bulat, agak halus", "round, moderately smooth"), rr: L("bulat, kasar", "round, rough"), rv: L("bulat, sangat kasar", "round, very rough"), rl: L("bulat, D√qz ≤ 5,3", "round, D√qz ≤ 5.3"), sq: L("persegi ⟂ muka", "square, normal to face"), open: L("rangka terbuka", "open frame") })

export function defaults() {
  return {
    type: "stack", wsrc: "proj", V: 32, exp: "C", Kzt: 1, kdm: "auto", Kd: 0.95,
    Bx: 24, By: 12, lv: [4.5], roof: "gable", th: 15, encl: "c", sysB: "brc", wRoof: 0.35,
    z0: 0.3, tins: 50, dAdd: 0.3, Wop: 420, gmS: "e", n1: 1.2, beta: 0.01, kSvc: 0.6, Cfp: 2.0,
    segs: [{ id: L("Rok", "Skirt"), D: 1.8, H: 3, t: 12, sf: "s" }, { id: "Shell 1", D: 1.8, H: 15, t: 12, sf: "s" }, { id: "Shell 2", D: 1.2, H: 9, t: 10, sf: "s" }],
    plats: [{ id: "PF1", z: 15, A: 1.6 }, { id: "PF2", z: 26, A: 1.2 }],
    rW: 6, rS: 6, nb: 5, bc: 0.3, db: 0.3, ds: 0.25, Cfpp: 0.7, Cft: 2.0, Cfs: 1.8,
    tiers: [{ id: "T1", z: 5, D: 0.36, tr: 0 }, { id: "T2", z: 7.5, D: 0.27, tr: 0.15 }],
    eq: [{ id: "V-101", sh: "cv", sf: "s", B: 1.8, H: 6, L: 1.8, z0: 0.6, eps: 1 }, { id: "E-201", sh: "ch", sf: "s", B: 1.2, H: 1.2, L: 6, z0: 1.2, eps: 1 },
      { id: "TR-1", sh: "box", sf: "s", B: 3, H: 3.5, L: 2.5, z0: 0.3, eps: 1 }, { id: "SK-1", sh: "lat", sf: "s", B: 4, H: 3, L: 3, z0: 0.3, eps: 0.25 }],
    sB: 6, sS: 3, sH: 8, sEps: 1,
  }
}

// ---------------------------------------------------------------- konteks angin: data proyek (kartu Desain) atau nilai modul
function windCtx(s, ctx) {
  const b = (ctx && ctx.wind) || { V: 32, exp: "C", Kzt: 1, Kd: 0.95, G: 0.85 }, own = s.wsrc === "own"
  return { V: own ? s.V : b.V, exp: own ? s.exp : b.exp, Kzt: own ? s.Kzt : b.Kzt ?? 1, Kd: b.Kd ?? 0.95, G: 0.85, own }
}
const kdUse = (s, kd) => (s.kdm === "man" ? s.Kd : kd)
const pos = (v) => typeof v === "number" && isFinite(v) && v > 0
// frekuensi alami perkiraan gedung §26.11.3 (SI, h dalam m)
const naOf = (sys, h) => (sys === "mrfS" ? 8.58 / Math.pow(h, 0.8) : sys === "mrfC" ? 14.93 / Math.pow(h, 0.9) : 22.86 / h)

export function compute(s, ctx) {
  const w0 = windCtx(s, ctx), t = s.type
  if (t === "bld") {
    const lv = (s.lv || []).filter(pos)
    if (!lv.length) throw new Error(L("Isi tinggi tingkat gedung.", "Enter the storey heights."))
    if (!(s.Bx > 0 && s.By > 0)) throw new Error(L("Ukuran denah gedung harus > 0.", "Building plan dimensions must be > 0."))
    const w = { ...w0, Kd: kdUse(s, KD.bld) }, R = bldWind({ Bx: s.Bx, By: s.By, lv, roof: s.roof, th: s.th, encl: s.encl }, w)
    return { t, w, R, na: naOf(s.sysB, R.h) }
  }
  if (t === "stack") {
    const segs = (s.segs || []).map((g) => ({ ...g, id: String(g.id ?? "").trim() || "–" })).filter((g) => pos(g.D) && pos(g.H))
    if (!segs.length) throw new Error(L("Isi minimal satu segmen (D dan H > 0).", "Enter at least one segment (D and H > 0)."))
    if (segs.some((g) => !pos(g.t))) throw new Error(L("Tebal shell t tiap segmen harus > 0.", "Shell thickness t of every segment must be > 0."))
    if (s.gmS === "e" && !pos(s.Wop)) throw new Error(L("Isi berat operasi untuk perkiraan n1.", "Enter the operating weight for the n1 estimate."))
    const w = { ...w0, Kd: kdUse(s, KD.round) }
    const R = stackWind({ z0: s.z0, segs, tins: s.tins, dAdd: s.dAdd, plats: (s.plats || []).map((p) => ({ ...p, id: String(p.id ?? "").trim() || "–" })), Wop: s.Wop, gMode: s.gmS, n1: s.n1, beta: s.beta, kSvc: s.kSvc, Cfp: s.Cfp }, w)
    return { t, w, R }
  }
  if (t === "rack") {
    const tiers = (s.tiers || []).map((r) => ({ ...r, id: String(r.id ?? "").trim() || "–" })).filter((r) => pos(r.z))
    if (!tiers.length) throw new Error(L("Isi minimal satu tingkat rak (elevasi > 0).", "Enter at least one rack tier (elevation > 0)."))
    if (!(s.rW > 0 && s.rS > 0)) throw new Error(L("Lebar rak dan jarak bent harus > 0.", "Rack width and bent spacing must be > 0."))
    const w = { ...w0, Kd: kdUse(s, KD.rack) }
    const I = { W: s.rW, S: s.rS, nb: s.nb, tiers, bc: s.bc, db: s.db, ds: s.ds, Cfp: s.Cfpp, Cft: s.Cft, Cfs: s.Cfs }
    return { t, w, R: rackWind(I, w), I }
  }
  if (t === "equip") {
    const rows = (s.eq || []).map((r) => ({ ...r, id: String(r.id ?? "").trim() || "–" })).filter((r) => pos(r.B) && (r.sh === "ch" ? pos(r.L) : pos(r.H)))
    if (!rows.length) throw new Error(L("Isi minimal satu peralatan (ukuran > 0).", "Enter at least one equipment item (sizes > 0)."))
    const res = rows.map((r) => { const w = { ...w0, Kd: kdUse(s, kdOf(r.sh)) }; return { ...equipWind({ ...r, L: pos(r.L) ? r.L : r.B, eps: pos(r.eps) ? r.eps : 1 }, w), Kd: w.Kd } })
    return { t, w: { ...w0, Kd: kdUse(s, KD.round) }, res }
  }
  if (!(s.sB > 0 && s.sS > 0 && s.sH >= s.sS)) throw new Error(L("Papan: B, s > 0 dan h ≥ s.", "Sign: B, s > 0 and h ≥ s."))
  const w = { ...w0, Kd: kdUse(s, KD.sign) }, I = { B: s.sB, s: s.sS, h: s.sH, eps: s.sEps }
  return { t: "sign", w, R: signWind(I, w), I }
}

// ---------------------------------------------------------------- formulir
const prevW = (s) => ({ V: s.wsrc === "own" ? s.V : 32, exp: s.wsrc === "own" ? s.exp : "C", Kzt: 1, Kd: 0.9, G: 0.85 })
function sketch(s) {
  const P = palette("screen"), c = compute(s, { wind: prevW(s) }), o = { sk: true }
  if (c.t === "bld") return D.bldElev(c.R, s, c.R.dirs[0], P, o)
  if (c.t === "stack") return D.stackElev(c.R, s, P, o)
  if (c.t === "rack") return D.rackBent(c.R, c.I, P, o)
  if (c.t === "equip") return D.equipRow(c.res, P, o)
  return D.signElev(c.R, c.I, P, o)
}
export function form(s) {
  const T = s.type, is = (k) => () => T === k
  const secs = [
    { id: "typ", icon: "wind", t: L("Jenis struktur", "Structure type"), sketch, fields: [
      { k: "type", type: "seg", lab: L("Hitung beban angin untuk", "Compute wind loads for"), wide: true, struct: true, opts: TYP() },
    ] },
    { id: "wind", icon: "wind", t: L("Angin dasar & faktor", "Basic wind & factors"), fields: [
      { k: "wsrc", type: "seg", lab: L("Kecepatan & eksposur", "Speed & exposure"), opts: { proj: L("Data proyek (kartu Desain)", "Project data (Design card)"), own: L("Isi di modul ini", "Enter here") } },
      { k: "V", lab: L("Kecepatan angin dasar V (3 detik)", "Basic wind speed V (3-s gust)"), u: "m/s", lo: 10, hi: 90, show: (st) => st.wsrc === "own" },
      { k: "exp", type: "seg", lab: L("Eksposur", "Exposure"), opts: { B: "B", C: "C", D: "D" }, show: (st) => st.wsrc === "own" },
      { k: "Kzt", lab: L("Faktor topografi Kzt", "Topographic factor Kzt"), u: "", lo: 1, hi: 3, show: (st) => st.wsrc === "own" },
      { k: "kdm", type: "seg", lab: L("Faktor arah Kd", "Directionality Kd"), opts: { auto: L("Otomatis (Tabel 26.6-1)", "Auto (Table 26.6-1)"), man: L("Isi sendiri", "Manual") }, help: L("Otomatis: gedung 0,85 · silinder bulat 1,0 · kotak 0,90 · rangka terbuka, rak pipa, papan 0,85.", "Auto: buildings 0.85 · round 1.0 · square 0.90 · open frames, pipe racks, signs 0.85.") },
      { k: "Kd", lab: "Kd", u: "", lo: 0.5, hi: 1, show: (st) => st.kdm === "man" },
    ] },
  ]
  if (T === "bld") secs.push({ id: "bld", icon: "building", t: L("Gedung (tertutup / tertutup sebagian)", "Building (enclosed / partially enclosed)"), show: is("bld"), fields: [
    { k: "Bx", lab: L("Panjang denah Bx (sejajar bubungan)", "Plan length Bx (along ridge)"), u: "m", lo: 1, hi: 300, struct: true },
    { k: "By", lab: L("Lebar denah By (bentang kuda-kuda)", "Plan width By (gable span)"), u: "m", lo: 1, hi: 300, struct: true },
    { k: "lv", type: "list", lab: L("Tinggi tiap tingkat (bawah → atas)", "Storey heights (bottom → top)"), help: L("Pisahkan dengan koma, mis. 4,5; 4. Tinggi atap = jumlahnya.", "Separate with commas, e.g. 4.5, 4. Eave height = their sum.") },
    { k: "roof", type: "seg", lab: L("Atap", "Roof"), opts: { gable: L("Pelana", "Gable"), flat: L("Datar", "Flat") }, struct: true },
    { k: "th", lab: L("Kemiringan atap θ", "Roof slope θ"), u: "°", lo: 0, hi: 45, show: (st) => st.roof === "gable" },
    { k: "encl", type: "seg", lab: L("Ketertutupan", "Enclosure"), opts: { c: L("Tertutup (GCpi ±0,18)", "Enclosed (GCpi ±0.18)"), p: L("Tertutup sebagian (±0,55)", "Partially enclosed (±0.55)") } },
    { k: "sysB", type: "sel", lab: L("Sistem struktur (cek kaku n1)", "Structural system (rigidity check)"), opts: { brc: L("Rangka berpengaku / lainnya", "Braced frame / other"), mrfS: L("Rangka momen baja", "Steel moment frame"), mrfC: L("Rangka momen beton", "Concrete moment frame") } },
    { k: "wRoof", lab: L("Beban mati atap (cek angkat)", "Roof dead load (uplift check)"), u: "Q", lo: 0, hi: 20 },
  ] })
  if (T === "stack") secs.push({ id: "stk", icon: "vessel", t: L("Cerobong / bejana tegak", "Stack / vertical vessel"), show: is("stack"), fields: [
    { k: "z0", lab: L("Elevasi dasar di atas tanah", "Base elevation above grade"), u: "m", lo: 0, hi: 30, struct: true },
    { k: "tins", lab: L("Tebal isolasi", "Insulation thickness"), u: "mm", lo: 0, hi: 300 },
    { k: "dAdd", lab: L("Tambahan lebar (tangga, pipa)", "Added width (ladder, piping)"), u: "m", lo: 0, hi: 2, help: L("PIP STC01015: tangga bersangkar ±0,3 m; tambah diameter pipa terbesar yang menempel.", "PIP STC01015: caged ladder ≈ 0.3 m; add the largest attached pipe diameter.") },
    { k: "Cfp", lab: L("Cf platform", "Platform Cf"), u: "", lo: 0.5, hi: 3 },
    { k: "gmS", type: "seg", lab: L("Faktor efek tiupan", "Gust-effect factor"), wide: true, opts: { e: L("Perkiraan n1 (shell + berat)", "Estimate n1 (shell + weight)"), n: L("n1 dari vendor", "n1 from vendor"), r: L("Kaku G = 0,85", "Rigid G = 0.85") } },
    { k: "Wop", lab: L("Berat operasi total", "Total operating weight"), u: "F", lo: 1, hi: 1e6, show: (st) => st.gmS === "e" },
    { k: "n1", lab: L("Frekuensi alami n1", "Natural frequency n1"), u: "Hz", lo: 0.05, hi: 50, show: (st) => st.gmS === "n" },
    { k: "beta", lab: L("Redaman β (fraksi kritis)", "Damping β (fraction of critical)"), u: "", lo: 0.002, hi: 0.1, show: (st) => st.gmS !== "r", help: L("Cerobong baja las ±0,002–0,005; bejana berisolasi dengan platform ±0,01–0,02.", "Welded steel stack ≈ 0.002–0.005; insulated vessel with platforms ≈ 0.01–0.02.") },
    { k: "kSvc", lab: L("Faktor angin layan (defleksi)", "Service wind factor (deflection)"), u: "", lo: 0.3, hi: 1, help: L("V ASCE 7 adalah ultimit; 0,6 ≈ setara ASD. Batas defleksi h/200.", "ASCE 7 V is ultimate; 0.6 ≈ ASD equivalent. Deflection limit h/200.") },
    { type: "custom", render: (st, oc) => rowsEditor(st, "segs", [{ k: "id", lab: L("Segmen (bawah → atas)", "Segment (bottom → top)"), t: "t" }, { k: "D", lab: L("D luar shell", "Shell OD"), u: "m", lo: 0.05, hi: 30, struct: true }, { k: "H", lab: L("Tinggi", "Height"), u: "m", lo: 0.1, hi: 200, struct: true }, { k: "t", lab: L("Tebal t", "Thickness t"), u: "mm", lo: 1, hi: 100 }, { k: "sf", lab: L("Permukaan", "Surface"), t: "s", opts: SURF() }], oc, { max: 12, add: (rows) => ({ ...(rows[rows.length - 1] || { D: 1, H: 5, t: 10, sf: "s" }), id: `Shell ${rows.length}` }), note: L("Segmen disusun dari dasar ke puncak. D adalah diameter luar shell; isolasi dan tambahan lebar ditambahkan otomatis untuk luas angin.", "Segments run from base to top. D is the shell OD; insulation and added width are added automatically to the wind area.") }) },
    { type: "custom", render: (st, oc) => rowsEditor(st, "plats", [{ k: "id", lab: L("Platform", "Platform"), t: "t" }, { k: "z", lab: L("Elevasi dari tanah", "Elevation above grade"), u: "m", lo: 0, hi: 300, struct: true }, { k: "A", lab: L("Luas proyeksi", "Projected area"), u: "m²", lo: 0, hi: 100 }], oc, { min: 0, max: 20, add: (rows) => ({ id: `PF${rows.length + 1}`, z: 10, A: 1.2 }), note: L("Luas proyeksi platform (pagar, lantai kisi, tumpuan) yang menghadap angin; Cf platform bawaan 2,0.", "Projected platform area facing the wind (handrail, grating, supports); default platform Cf 2.0.") }) },
  ] })
  if (T === "rack") secs.push({ id: "rck", icon: "pipesup", t: L("Rak pipa", "Pipe rack"), show: is("rack"), fields: [
    { k: "rW", lab: L("Lebar rak (as kolom)", "Rack width (column c/c)"), u: "m", lo: 0.5, hi: 30, struct: true },
    { k: "rS", lab: L("Jarak bent", "Bent spacing"), u: "m", lo: 1, hi: 30, struct: true },
    { k: "nb", lab: L("Jumlah bent (model 3D)", "Number of bents (3D model)"), u: "", lo: 2, hi: 12 },
    { k: "bc", lab: L("Lebar kolom menghadap angin", "Column width facing wind"), u: "m", lo: 0.05, hi: 2 },
    { k: "ds", lab: L("Tinggi balok memanjang (strut)", "Longitudinal strut depth"), u: "m", lo: 0, hi: 2, help: L("0 = tanpa strut. Dua garis strut per tingkat terkena angin melintang.", "0 = no struts. Two strut lines per tier take transverse wind.") },
    { k: "db", lab: L("Tinggi balok tingkat", "Tier beam depth"), u: "m", lo: 0, hi: 2, help: L("Dipakai untuk angin memanjang pada balok tingkat (lebar rak × tinggi balok).", "Used for longitudinal wind on tier beams (rack width × beam depth).") },
    { k: "Cfpp", lab: L("Cf pipa", "Pipe Cf"), u: "", lo: 0.4, hi: 2 }, { k: "Cft", lab: L("Cf baki kabel", "Cable tray Cf"), u: "", lo: 1, hi: 3 }, { k: "Cfs", lab: L("Cf profil baja", "Steel member Cf"), u: "", lo: 1, hi: 3 },
    { type: "custom", render: (st, oc) => rowsEditor(st, "tiers", [{ k: "id", lab: L("Tingkat", "Tier"), t: "t" }, { k: "z", lab: L("Elevasi atas balok", "Top of beam el."), u: "m", lo: 0.5, hi: 60, struct: true }, { k: "D", lab: L("Pipa terbesar + isolasi", "Largest pipe + insulation"), u: "m", lo: 0, hi: 3 }, { k: "tr", lab: L("Tinggi baki kabel", "Cable tray height"), u: "m", lo: 0, hi: 1.5 }], oc, { max: 8, add: (rows) => { const l = rows[rows.length - 1] || { z: 3, D: 0.3, tr: 0 }; return { id: `T${rows.length + 1}`, z: l.z + 2.5, D: l.D, tr: 0 } }, note: L("PIP STC01015: luas pipa per tingkat = (D pipa terbesar + 10 % lebar rak) × jarak bent, Cf 0,7. Baki kabel Cf 2,0 pada tingginya. Kolom & strut Cf 1,8 tanpa pelindung.", "PIP STC01015: pipe area per tier = (largest pipe D + 10 % of rack width) × bent spacing, Cf 0.7. Cable trays Cf 2.0 on their height. Columns & struts Cf 1.8, no shielding.") }) },
  ] })
  if (T === "equip") secs.push({ id: "eqp", icon: "pump", t: L("Daftar peralatan", "Equipment list"), show: is("equip"), fields: [
    { type: "custom", render: (st, oc) => rowsEditor(st, "eq", [{ k: "id", lab: "Tag", t: "t" }, { k: "sh", lab: L("Bentuk", "Shape"), t: "s", opts: SHAPE(), struct: true }, { k: "sf", lab: L("Permukaan", "Surface"), t: "s", opts: SURF() }, { k: "B", lab: L("D / lebar ⟂ angin", "D / width ⟂ wind"), u: "m", lo: 0.05, hi: 50, struct: true }, { k: "H", lab: L("Tinggi", "Height"), u: "m", lo: 0.05, hi: 100, struct: true }, { k: "L", lab: L("Panjang / tebal", "Length / depth"), u: "m", lo: 0.05, hi: 100, struct: true }, { k: "z0", lab: L("Elevasi dasar", "Base elevation"), u: "m", lo: 0, hi: 100, struct: true }, { k: "eps", lab: L("ε padat (rangka)", "Solidity ε (frame)"), u: "", lo: 0.01, hi: 1 }], oc, { max: 40, add: (rows) => ({ ...(rows[rows.length - 1] || { sh: "cv", sf: "s", B: 1, H: 3, L: 1, z0: 0.3, eps: 1 }), id: `EQ-${rows.length + 1}` }),
      note: L("Silinder tegak: B = D, H = tinggi. Silinder datar: B = D, L = panjang, elevasi dasar = bawah bejana (H diabaikan). Kotak: B = muka menghadap angin, L = tebal searah angin. Rangka terbuka: ε = luas batang / luas bruto.", "Vertical cylinder: B = D, H = height. Horizontal cylinder: B = D, L = length, base elevation = bottom of vessel (H ignored). Box: B = face struck by wind, L = depth along wind. Open frame: ε = member area / gross area.") }) },
  ] })
  if (T === "sign") secs.push({ id: "sgn", icon: "block", t: L("Papan reklame / dinding pejal", "Sign / solid wall"), show: is("sign"), fields: [
    { k: "sB", lab: L("Lebar papan B", "Sign width B"), u: "m", lo: 0.3, hi: 200, struct: true },
    { k: "sS", lab: L("Tinggi papan s", "Sign height s"), u: "m", lo: 0.2, hi: 50, struct: true },
    { k: "sH", lab: L("Tinggi puncak dari tanah h", "Top height above grade h"), u: "m", lo: 0.2, hi: 100, struct: true, help: L("Dinding pejal di tanah: h = s.", "Solid wall at grade: h = s.") },
    { k: "sEps", lab: L("Rasio padat ε", "Solidity ratio ε"), u: "", lo: 0.05, hi: 1, help: L("1 = pejal. 0,7–1: Cf dikali 1 − (1 − ε)^1,5. ≤ 0,7: papan terbuka (Gambar 29.4-2).", "1 = solid. 0.7–1: Cf × 1 − (1 − ε)^1.5. ≤ 0.7: open sign (Figure 29.4-2).") },
  ] })
  return secs.filter((sec) => !sec.show || sec.show(s))
}

// ---------------------------------------------------------------- hasil
const Ld = (v) => toDisp("m", v), uM = () => uName("m")
// tabel profil qz pada elevasi baku sampai tinggi struktur
function qzTable(w, zmax) {
  const std = [0, 4.6, 6, 7.6, 9.1, 12.2, 15.2, 18, 21.3, 24.4, 27.4, 30.5, 36.6, 42.7, 48.8, 54.9, 61, 76.2, 91.4, 106.7, 121.9, 137.2, 152.4]
  const zs = [...new Set([...std.filter((z) => z < zmax), zmax].map((z) => +z.toFixed(2)))]
  return { title: `${L("Profil tekanan velositas", "Velocity pressure profile")} (${L("eksposur", "exposure")} ${w.exp})`, cols: [`z (${uM()})`, "Kz", `qz·Kd (${D.qU()})`],
    rows: zs.map((z) => [Ld(z), kz(z, w.exp), D.qV(qd(w, z))]), dec: [2, 3, D.qU() === "kPa" ? 3 : 1], align: ["r", "r", "r"] }
}
const windKv = (w, extra = []) => ({ title: L("Angin dasar", "Basic wind"), rows: [
  [L("Sumber V & eksposur", "V & exposure source"), w.own ? L("diisi di modul ini", "entered in this module") : L("data proyek (kartu Desain)", "project data (Design card)")],
  ["V", w.V, "m/s", 1], [L("Eksposur", "Exposure"), w.exp], ["Kzt", w.Kzt ?? 1, "", 2], ["Kd", w.Kd, "", 2], ["Ke", 1, "", 2], ...extra] })

export function run(s, ctx) {
  const c = compute(s, ctx), w = c.w, P0 = (m) => palette(m), checks = [], tables = [], steps = [], notes = [], drawings = [], kv = [], metrics = []
  let fg = 0
  const cap = (t) => `${L("Gambar", "Figure")} ${++fg} — ${t}`
  const kdNote = s.kdm === "man" ? L(`Kd diisi manual = ${nf(s.Kd, 2)}.`, `Kd entered manually = ${nf(s.Kd, 2)}.`) : L("Kd otomatis dari Tabel 26.6-1: gedung SPGAU 0,85; cerobong/tangki bulat 1,0; persegi 0,90; papan pejal, rangka terbuka & rak pipa 0,85.", "Kd automatic from Table 26.6-1: building MWFRS 0.85; round chimneys/tanks 1.0; square 0.90; solid signs, open frames & pipe racks 0.85.")
  const ed = CODE.wind === "7-16" ? L("SNI 1727:2020 (ASCE 7-16): qz = 0,613·Kz·Kzt·Kd·Ke·V²", "SNI 1727:2020 (ASCE 7-16): qz = 0.613·Kz·Kzt·Kd·Ke·V²") : L("ASCE 7-22: qz = 0,613·Kz·Kzt·Ke·V², Kd dikalikan pada persamaan gaya/tekanan", "ASCE 7-22: qz = 0.613·Kz·Kzt·Ke·V², Kd applied in the force/pressure equation")
  notes.push(L(`Kecepatan V adalah kecepatan angin ultimit 3 detik (Gambar 26.5-1); gaya angin di sini = W untuk kombinasi LRFD 1,0W dan ASD 0,6W. ${ed}. Tabel di halaman ini menampilkan qz·Kd sehingga kedua edisi bisa dibandingkan langsung.`, `V is the ultimate 3-second gust speed (Figure 26.5-1); forces here are W for LRFD 1.0W and ASD 0.6W combinations. ${ed}. Tables on this page show qz·Kd so both editions compare directly.`), kdNote,
    L("Ke (elevasi tanah) = 1 dan Kzt dari data angin. Kz memakai z ≥ 4,6 m (Tabel 26.10-1).", "Ke (ground elevation) = 1 and Kzt from the wind data. Kz uses z ≥ 4.6 m (Table 26.10-1)."))
  let zmax = 10, sub = "", file = "Angin", govTxt = ""

  if (c.t === "bld") {
    const R = c.R, [dy, dx] = R.dirs
    zmax = R.He + R.rise
    const rigid = c.na >= 1
    checks.push(chk(L("Gedung", "Building"), L("Gedung kaku: n1 perkiraan ≥ 1 Hz (G = 0,85 berlaku)", "Rigid building: approximate n1 ≥ 1 Hz (G = 0.85 valid)"), "§26.11.3", c.na, 1, "Hz", { mode: "ge", d: 2, note: rigid ? "" : L("Gedung fleksibel — hitung Gf §26.11.5.", "Flexible building — compute Gf per §26.11.5.") }))
    const Wd = (s.wRoof || 0) * s.Bx * s.By
    ;[dy, dx].forEach((d) => checks.push(chk(`${L("Angin arah", "Wind direction")} ${d.id}`, L("Angkat atap bersih: U ≤ 0,9·D atap (0,9D + 1,0W)", "Net roof uplift: U ≤ 0.9·D roof (0.9D + 1.0W)"), "§2.3", d.U, 0.9 * Wd, "F", { d: 1, info: true, note: d.U > 0.9 * Wd ? L("Atap perlu ikatan/angkur ke struktur.", "Roof needs hold-downs to the structure.") : "" })))
    const gd = [dy, dx].reduce((a, b) => (b.Vd > a.Vd ? b : a))
    govTxt = `${L("Arah", "Direction")} ${gd.id}`
    metrics.push({ lab: `V ${L("desain arah", "design dir.")} Y`, val: toDisp("F", dy.Vd), d: 1, unit: uName("F") }, { lab: `V ${L("desain arah", "design dir.")} X`, val: toDisp("F", dx.Vd), d: 1, unit: uName("F") },
      { lab: `M ${L("guling", "overturning")} Y`, val: toDisp("M", dy.M), d: 1, unit: uName("M") }, { lab: L("Angkat atap maks.", "Max roof uplift"), val: toDisp("F", Math.max(dy.U, dx.U)), d: 1, unit: uName("F") },
      { lab: "qh·Kd", val: D.qV(R.qh), d: D.qU() === "kPa" ? 3 : 1, unit: D.qU() }, { lab: L("h rata-rata atap", "Mean roof height"), val: Ld(R.h), d: 2, unit: uM() })
    sub = `${L("Gedung", "Building")} ${nf(Ld(s.Bx), 1)}×${nf(Ld(s.By), 1)} ${uM()} · h ${nf(Ld(R.h), 2)} · V Y ${D.fF(dy.Vd)} · V X ${D.fF(dx.Vd)}`
    file = "Angin_Gedung"
    kv.push(windKv(w, [["G", R.G, "", 2], ["GCpi", `±${nf(R.gcpi, 2)}`]]), { title: L("Geometri", "Geometry"), rows: [["Bx", Ld(s.Bx), uM(), 2], ["By", Ld(s.By), uM(), 2], [L("Tinggi atap (eave)", "Eave height"), Ld(R.He), uM(), 2], [L("Naik atap", "Roof rise"), Ld(R.rise), uM(), 2], [L("h rata-rata atap", "Mean roof height h"), Ld(R.h), uM(), 2], [L("n1 perkiraan", "Approximate n1"), c.na, "Hz", 2]] })
    for (const d of [dy, dx]) {
      tables.push({ title: `${L("Tekanan luar & bersih — angin arah", "External & net pressures — wind direction")} ${d.id} (${d.perp ? L("⟂ bubungan", "⟂ ridge") : L("∥ bubungan / datar", "∥ ridge / flat")}, L/B ${nf(d.LB, 2)}, h/L ${nf(d.hL, 2)})`,
        cols: [L("Permukaan", "Surface"), "Cp", `qh·G·Cp (${D.qU()})`, `p (+GCpi)`, `p (−GCpi)`, L("Luas (m²)", "Area (m²)")],
        rows: [
          [L("Dinding angin datang (di h)", "Windward wall (at h)"), 0.8, D.qV(R.qh * R.G * 0.8), D.qV(R.qh * R.G * 0.8 - R.qh * R.gcpi), D.qV(R.qh * R.G * 0.8 + R.qh * R.gcpi), d.B * R.He],
          [L("Dinding belakang", "Leeward wall"), d.Cl, D.qV(d.pLee), D.qV(d.pLee - R.qh * R.gcpi), D.qV(d.pLee + R.qh * R.gcpi), d.B * R.He],
          [L("Dinding samping", "Side walls"), -0.7, D.qV(d.pSide), D.qV(d.pSide - R.qh * R.gcpi), D.qV(d.pSide + R.qh * R.gcpi), d.Lw * R.He],
          ...d.roof.map((r) => [r.nm === "ww" ? L("Atap sisi angin datang", "Windward roof") : r.nm === "lw" ? L("Atap sisi belakang", "Leeward roof") : `${L("Atap", "Roof")} ${nf(Ld(r.x0), 1)}–${nf(Ld(r.x1), 1)} ${uM()}`, r.Cp, D.qV(R.qh * R.G * r.Cp), D.qV(r.pPos), D.qV(r.pNeg), r.A]),
        ], dec: [null, 2, 3, 3, 3, 1], align: ["l", "r", "r", "r", "r", "r"], note: L("Tanda + = menekan permukaan, − = isap. p = qh·G·Cp − qh·(±GCpi); dinding angin datang memakai qz pada tiap elevasi (tabel gaya tingkat).", "+ = toward the surface, − = suction. p = qh·G·Cp − qh·(±GCpi); the windward wall uses qz at each height (storey force table).") })
      tables.push({ title: `${L("Gaya tingkat SPGAU — angin arah", "MWFRS storey forces — wind direction")} ${d.id}`, cols: [L("Tingkat", "Level"), `z (${uM()})`, `${L("pita", "band")} (${uM()})`, `qz·Kd (${D.qU()})`, `${L("angin datang", "windward")} (${uName("F")})`, `${L("belakang", "leeward")} (${uName("F")})`, `F (${uName("F")})`],
        rows: [[L("Dasar (ke pondasi)", "Base (to foundation)"), 0, `0–${nf(Ld(R.zs[0] / 2), 2)}`, D.qV(qd(w, 0)), toDisp("F", d.ground.F - Math.abs(d.pLee) * d.B * R.zs[0] / 2), toDisp("F", Math.abs(d.pLee) * d.B * R.zs[0] / 2), toDisp("F", d.ground.F)],
          ...d.lev.map((l) => [`${L("Lantai", "Floor")} ${l.i + 1}${l.i === d.lev.length - 1 ? ` (${L("atap", "roof")})` : ""}`, Ld(l.z), `${nf(Ld(l.za), 2)}–${nf(Ld(l.zb), 2)}`, D.qV(l.qz), toDisp("F", l.Fw), toDisp("F", l.Fl), toDisp("F", l.F)]),
          ...(d.Fh ? [[L("Atap (komponen datar)", "Roof (horizontal component)"), Ld(R.He + R.rise / 2), "", "", "", "", toDisp("F", d.Fh)]] : []),
          { cells: [L("Total V", "Total V"), "", "", "", "", "", toDisp("F", d.V)], cls: "tot" }],
        dec: [null, 2, null, 3, 1, 1, 1], align: ["l", "r", "r", "r", "r", "r", "r"],
        note: L(`Beban minimum §27.1.5 (0,77 kPa dinding + 0,38 kPa atap, proyeksi tegak): ${D.fF(d.Vmin)}${d.minGov ? " — MENENTUKAN" : ""}. Torsi kasus 2 Gambar 27.3-8: MT = 0,75·V·0,15·B = ${D.fM(d.MT)}.`, `Minimum load §27.1.5 (0.77 kPa walls + 0.38 kPa roof, vertical projection): ${D.fF(d.Vmin)}${d.minGov ? " — GOVERNS" : ""}. Torsion case 2 Figure 27.3-8: MT = 0.75·V·0.15·B = ${D.fM(d.MT)}.`) })
    }
    const l0 = dy.lev[dy.lev.length - 1]
    steps.push({ h: `${L("Tekanan velositas & tekanan dinding", "Velocity pressure & wall pressures")} (${L("arah", "direction")} Y)`, rows: [
      ["Kz (h)", L("Tabel 26.10-1", "Table 26.10-1"), `z = ${nf(R.h, 2)} m, ${L("eksposur", "exposure")} ${w.exp}`, nf(kz(R.h, w.exp), 3)],
      ["qh·Kd", "0,613·Kz·Kzt·Kd·V²", `0,613·${nf(kz(R.h, w.exp), 3)}·${nf(w.Kzt ?? 1, 2)}·${nf(w.Kd, 2)}·${nf(w.V, 1)}²`, `${nf(R.qh, 3)} kPa`],
      [L("Cp belakang", "Leeward Cp"), "L/B → −0,5 / −0,3 / −0,2", `L/B = ${nf(dy.LB, 2)}`, nf(dy.Cl, 3)],
      [L("Tekanan angin datang (puncak)", "Windward pressure (top)"), "qz·Kd·G·0,8", `${nf(l0.qz, 3)}·${nf(R.G, 2)}·0,8`, `${nf(l0.qz * R.G * 0.8, 3)} kPa`],
      [L("Tekanan belakang", "Leeward pressure"), "qh·Kd·G·Cp", `${nf(R.qh, 3)}·${nf(R.G, 2)}·${nf(dy.Cl, 2)}`, `${nf(dy.pLee, 3)} kPa`],
      [L("Geser dasar", "Base shear"), "Σ (p_ww + |p_lw|)·B·Δz", `B = ${nf(dy.B, 2)} m`, `${nf(dy.V, 1)} kN`],
      [L("Beban minimum", "Minimum load"), "0,77·B·He + 0,38·B·Δh_atap", `${nf(dy.B, 2)}·${nf(R.He, 2)} + …`, `${nf(dy.Vmin, 1)} kN`],
    ] })
    notes.push(L("SPGAU prosedur arah (Bab 27) untuk gedung kaku tertutup / tertutup sebagian. Cp atap Gambar 27.3-1 dengan interpolasi pada θ dan h/L; untuk θ < 10° atau angin sejajar bubungan dipakai zona jarak dari tepi angin datang (0–h/2, h/2–h, h–2h, > 2h). Reduksi luas Cp −1,3 tidak dipakai (konservatif).", "MWFRS directional procedure (Ch. 27) for rigid enclosed / partially enclosed buildings. Roof Cp from Figure 27.3-1, interpolated on θ and h/L; for θ < 10° or wind parallel to the ridge, zones by distance from the windward edge (0–h/2, h/2–h, h–2h, > 2h). The area reduction of Cp −1.3 is not used (conservative)."),
      L("Komponen & kladding (Bab 30) — untuk penutup atap, gording, dan dinding — tidak termasuk di sini; desain gording/dinding ada di modul Gedung Control Room.", "Components & cladding (Ch. 30) — for roof sheeting, purlins and girts — are not included here; purlins/girts are designed in the Control Room Building module."))
    drawings.push({ make: (m) => D.bldElev(R, s, dy, P0(m)), cap: cap(L("Tekanan angin arah Y (tegak lurus bubungan)", "Wind pressures, direction Y (normal to ridge)")) },
      { make: (m) => D.bldElev(R, s, dx, P0(m)), cap: cap(L("Tekanan angin arah X (sejajar bubungan)", "Wind pressures, direction X (parallel to ridge)")) })
    drawings.push({ make: (m) => D.qzChart(w, zmax, [{ z: R.h, lab: `h ${D.fL(R.h)}` }], P0(m)), cap: cap(L("Profil tekanan velositas qz·Kd", "Velocity pressure profile qz·Kd")) })
    drawings.push(fig3d(() => D.bld3d(R, s), cap(L("Model 3D gedung dengan panah tekanan angin (angin arah Y)", "3D building with wind pressure arrows (wind direction Y)")), { id: "an3d", tab: "3D" }))
  }

  if (c.t === "stack") {
    const R = c.R, gs = R.gs
    zmax = R.hTot
    checks.push(chk(L("Cerobong / bejana", "Stack / vessel"), L("Defleksi puncak layan δ ≤ h/200", "Service top deflection δ ≤ h/200"), "PIP STC01015", R.defl * 1000, R.dLim * 1000, "mm", { d: 1, note: L(`angin layan ${nf(s.kSvc, 2)}·W, dasar jepit, EI shell`, `service wind ${nf(s.kSvc, 2)}·W, fixed base, shell EI`) }))
    if (R.n1 > 0) {
      checks.push(chk(L("Cerobong / bejana", "Stack / vessel"), L("Kaku bila n1 ≥ 1 Hz (selain itu Gf fleksibel)", "Rigid if n1 ≥ 1 Hz (otherwise flexible Gf)"), "§26.11.2", R.n1, 1, "Hz", { mode: "ge", d: 3, info: true, note: R.n1 < 1 ? `Gf = ${nf(gs.Gf, 3)}` : L("G = 0,85", "G = 0.85") }))
      const v = R.vort
      checks.push(chk(L("Cerobong / bejana", "Stack / vessel"), L("Pusaran (vortex): Vcr = n1·D/St ≥ kecepatan rata-rata per jam di puncak", "Vortex: Vcr = n1·D/St ≥ mean hourly speed at top"), "ASME STS-1 / CICIND", v.Vcr, v.Vtop, "m/s", { mode: "ge", d: 1, info: true, note: v.Vcr < v.Vtop ? L("Vcr di dalam rentang angin — evaluasi getaran pusaran (strake/peredam).", "Vcr within the wind range — evaluate vortex-induced vibration (strakes/damper).") : "" }))
    }
    govTxt = L("Dasar cerobong", "Stack base")
    metrics.push({ lab: L("Geser dasar V", "Base shear V"), val: toDisp("F", R.V), d: 1, unit: uName("F") }, { lab: L("Momen dasar M", "Base moment M"), val: toDisp("M", R.M), d: 1, unit: uName("M") },
      { lab: L("Faktor tiupan G", "Gust factor G"), val: R.G, d: 3 }, { lab: "n1", val: R.n1 > 0 ? R.n1 : "–", d: 3, unit: R.n1 > 0 ? "Hz" : "" },
      { lab: L("Defleksi puncak", "Top deflection"), val: toDisp("mm", R.defl * 1000), d: 1, unit: uName("mm") }, { lab: "h/D · Cf", val: `${nf(R.hD, 1)} · ${nf(R.segs[0].Cf, 2)}` })
    sub = `${L("Cerobong", "Stack")} ${nf(Ld(R.Ht), 1)} ${uM()} · D ${nf(Ld(R.Davg), 2)} · G ${nf(R.G, 3)} · V ${D.fF(R.V)} · M ${D.fM(R.M)}`
    file = "Angin_Cerobong"
    kv.push(windKv(w, [["G", R.G, "", 3], [L("Metode G", "G method"), s.gmS === "r" ? L("kaku 0,85", "rigid 0.85") : R.n1 < 1 ? L("fleksibel Gf §26.11.5", "flexible Gf §26.11.5") : L("kaku (n1 ≥ 1 Hz) → 0,85", "rigid (n1 ≥ 1 Hz) → 0.85")]]),
      { title: L("Geometri", "Geometry"), rows: [[L("Elevasi dasar", "Base elevation"), Ld(s.z0), uM(), 2], [L("Tinggi", "Height"), Ld(R.Ht), uM(), 2], [L("D efektif rata-rata (dengan isolasi)", "Average effective D (with insulation)"), Ld(R.Davg), uM(), 3], ["h/D", R.hD, "", 2], [L("Tambahan lebar", "Added width"), Ld(s.dAdd), uM(), 2], [L("M di muka tanah", "M at grade"), toDisp("M", R.Mg), uName("M"), 1]] })
    tables.push({ title: L("Gaya angin per segmen (dari bawah)", "Wind force per segment (from bottom)"), cols: [L("Segmen", "Segment"), `z (${uM()})`, `D (${uM()})`, `De (${uM()})`, `q ${L("tengah", "mid")} (${D.qU()})`, "D√qz", "Cf", L("Baris Cf", "Cf row"), `F (${uName("F")})`, `V ${L("bawah", "bottom")} (${uName("F")})`, `M ${L("bawah", "bottom")} (${uName("M")})`],
      rows: R.segs.map((g) => [g.id, `${nf(Ld(g.z0), 1)}–${nf(Ld(g.z1), 1)}`, Ld(g.D), Ld(g.De), D.qV(g.q), g.Dq, g.Cf, KTXT()[g.k] || g.k, toDisp("F", g.F), toDisp("F", g.Vb), toDisp("M", g.Mb)]),
      dec: [null, null, 3, 3, 3, 1, 3, null, 1, 1, 1], align: ["l", "r", "r", "r", "r", "r", "r", "l", "r", "r", "r"], note: L("z diukur dari dasar cerobong. Luas angin per pias = (De + tambahan lebar)·Δz, q pada titik tengah pias (pias ≤ 0,5 m).", "z measured from the stack base. Wind area per strip = (De + added width)·Δz, q at strip mid-height (strips ≤ 0.5 m).") })
    if (R.plats.length) tables.push({ title: L("Gaya angin platform", "Platform wind forces"), cols: ["Platform", `${L("elevasi", "elevation")} (${uM()})`, "A (m²)", `q (${D.qU()})`, "Cf", `F (${uName("F")})`], rows: R.plats.map((p) => [p.id, Ld(p.z), p.A, D.qV(p.q), s.Cfp, toDisp("F", p.F)]), dec: [null, 2, 2, 3, 2, 2], align: ["l", "r", "r", "r", "r", "r"] })
    const g0 = R.segs[R.segs.length - 1], zTop = s.z0 + R.Ht
    steps.push({ h: L("Koefisien gaya & faktor tiupan", "Force coefficient & gust factor"), rows: [
      ["h/D", "H / D̄e", `${nf(R.Ht, 2)} / ${nf(R.Davg, 3)}`, nf(R.hD, 2)],
      ["D√qz", L("> 5,3 → baris permukaan", "> 5.3 → surface row"), `${nf(g0.De, 3)}·√(${nf(g0.q * 1000, 0)})`, nf(g0.Dq, 1)],
      ["Cf", L("Gambar 29.4-1, interpolasi h/D", "Figure 29.4-1, interpolate h/D"), KTXT()[g0.k] || g0.k, nf(g0.Cf, 3)],
      ...(R.n1 > 0 ? [["n1", s.gmS === "e" ? L("Rayleigh, EI shell, massa merata", "Rayleigh, shell EI, uniform mass") : L("masukan", "input"), s.gmS === "e" ? `W ${nf(s.Wop, 0)} kN` : "", `${nf(R.n1, 3)} Hz`],
        ["Iz̄ · Lz̄ · Q", "c(10/z̄)^(1/6) · ℓ(z̄/10)^ε̄ · √(1/(1 + 0,63((B+h)/Lz̄)^0,63))", `z̄ = ${nf(gs.zb, 2)} m`, `${nf(gs.Iz, 3)} · ${nf(gs.Lz, 1)} m · ${nf(gs.Q, 3)}`],
        ...(R.n1 < 1 ? [["R · gR", "√(Rn·Rh·RB·(0,53 + 0,47RL)/β) · √(2ln(3600n1)) + 0,577/…", `β = ${nf(s.beta, 3)}, Vz rata-rata = ${nf(gs.Vz, 1)} m/s`, `${nf(gs.R, 3)} · ${nf(gs.gR, 3)}`],
          ["Gf", "0,925·(1 + 1,7·Iz̄·√(gQ²Q² + gR²R²))/(1 + 1,7·gv·Iz̄)", "", nf(gs.Gf, 3)]] : [])] : []),
      ["G", s.gmS === "r" ? L("kaku", "rigid") : R.n1 < 1 ? "Gf" : L("n1 ≥ 1 Hz → kaku", "n1 ≥ 1 Hz → rigid"), "", nf(R.G, 3)],
    ] }, { h: L("Gaya & momen dasar", "Base force & moment"), rows: [
      [`q ${L("puncak", "top")}`, "0,613·Kz·Kzt·Kd·V²", `z = ${nf(zTop, 2)} m, Kz ${nf(kz(zTop, w.exp), 3)}`, `${nf(qd(w, zTop), 3)} kPa`],
      [L("Beban per m di puncak", "Load per m at top"), "q·G·Cf·(De + Δ)", `${nf(qd(w, zTop), 3)}·${nf(R.G, 3)}·${nf(g0.Cf, 3)}·(${nf(g0.De, 3)} + ${nf(s.dAdd, 2)})`, `${nf(R.strips[R.strips.length - 1].wl, 3)} kN/m`],
      ["V", "Σ q·G·Cf·A + Σ F_platform", `${R.strips.length} ${L("pias", "strips")} + ${R.plats.length} platform`, `${nf(R.V, 2)} kN`],
      ["M", "Σ F·z", L("terhadap dasar cerobong", "about the stack base"), `${nf(R.M, 2)} kN·m`],
      [L("Defleksi puncak", "Top deflection"), "∬ kSvc·M(z)/EI(z)", `kSvc ${nf(s.kSvc, 2)}, E 200 GPa`, `${nf(R.defl * 1000, 1)} mm (h/200 = ${nf(R.dLim * 1000, 0)})`],
    ] })
    notes.push(L("Cerobong & bejana tegak sebagai benda bulat §29.4: Cf dari Gambar 29.4-1 dengan h/D seluruh tinggi dan D efektif rata-rata (termasuk isolasi); baris permukaan dipilih per segmen dari D√qz. Tambahan lebar mewakili tangga, pipa, dan nozzle (praktik PIP STC01015). Platform: Cf 2,0 pada luas proyeksinya.", "Stacks & vertical vessels as round structures §29.4: Cf from Figure 29.4-1 using h/D of the full height and the average effective D (with insulation); the surface row is chosen per segment from D√qz. Added width represents ladders, piping and nozzles (PIP STC01015 practice). Platforms: Cf 2.0 on projected area."),
      L("n1 perkiraan memakai metode Rayleigh (bentuk 1 − cos) dengan EI shell tiap segmen (I = π·D³·t/8) dan massa operasi merata, dikalibrasi ke kantilever seragam; dasar dianggap jepit. Bila n1 < 1 Hz, Gf §26.11.5 dipakai. Pastikan n1 dan β dengan data vendor untuk desain akhir.", "The n1 estimate uses Rayleigh's method (1 − cos shape) with each segment's shell EI (I = π·D³·t/8) and uniform operating mass, calibrated to a uniform cantilever; the base is taken as fixed. If n1 < 1 Hz, Gf §26.11.5 is used. Confirm n1 and β with vendor data for final design."),
      L("Pusaran (vortex shedding) hanya diperiksa kasar (St = 0,2, D puncak). Bila Vcr di bawah kecepatan rata-rata per jam di puncak, lakukan analisis getaran pusaran (ASME STS-1 / CICIND) atau pasang strake helikal.", "Vortex shedding is screened only (St = 0.2, top D). If Vcr is below the mean hourly speed at the top, perform a vortex-induced vibration analysis (ASME STS-1 / CICIND) or add helical strakes."))
    drawings.push({ make: (m) => D.stackElev(R, s, P0(m)), cap: cap(L("Beban angin cerobong: profil beban, diagram geser & momen", "Stack wind: load profile, shear & moment diagrams")) })
    drawings.push({ make: (m) => D.qzChart(w, zmax, [{ z: zTop, lab: `${L("puncak", "top")} ${D.fL(zTop)}` }], P0(m)), cap: cap(L("Profil tekanan velositas qz·Kd", "Velocity pressure profile qz·Kd")) })
    drawings.push(fig3d(() => D.stack3d(R, s), cap(L("Model 3D cerobong dengan panah beban angin", "3D stack with wind load arrows")), { id: "an3d", tab: "3D" }))
  }

  if (c.t === "rack") {
    const R = c.R, I = c.I
    zmax = R.htop
    govTxt = L("Bent tipikal", "Typical bent")
    metrics.push({ lab: L("Geser dasar per bent", "Base shear per bent"), val: toDisp("F", R.V), d: 1, unit: uName("F") }, { lab: L("Momen guling per bent", "Overturning per bent"), val: toDisp("M", R.M), d: 1, unit: uName("M") },
      { lab: L("Geser per kolom", "Shear per column"), val: toDisp("F", R.Vcol), d: 1, unit: uName("F") }, { lab: L("Memanjang per bent", "Longitudinal per bent"), val: toDisp("F", R.VL), d: 1, unit: uName("F") },
      { lab: L("Beban tingkat maks.", "Max tier load"), val: toDisp("W", Math.max(...R.rows.map((r) => r.wl))), d: 2, unit: uName("W") }, { lab: L("Jumlah tingkat", "Tiers"), val: String(R.rows.length) })
    sub = `${L("Rak pipa", "Pipe rack")} ${nf(Ld(I.W), 1)} ${uM()} × ${nf(Ld(I.S), 1)} ${uM()} · ${R.rows.length} ${L("tingkat", "tiers")} · V/bent ${D.fF(R.V)}`
    file = "Angin_RakPipa"
    kv.push(windKv(w, [["G", R.G, "", 2]]), { title: L("Rak pipa", "Pipe rack"), rows: [[L("Lebar", "Width"), Ld(I.W), uM(), 2], [L("Jarak bent", "Bent spacing"), Ld(I.S), uM(), 2], [L("Lebar kolom", "Column width"), Ld(I.bc), uM(), 2], ["Cf " + L("pipa · baki · baja", "pipe · tray · steel"), `${nf(I.Cfp, 2)} · ${nf(I.Cft, 2)} · ${nf(I.Cfs, 2)}`]] })
    tables.push({ title: L("Gaya angin melintang per bent", "Transverse wind force per bent"), cols: [L("Tingkat", "Tier"), `z (${uM()})`, `D ${L("pipa", "pipe")} (${uM()})`, `${L("baki", "tray")} (${uM()})`, `q (${D.qU()})`, `${L("pipa", "pipes")} (${uName("F")})`, `${L("baki", "tray")} (${uName("F")})`, `strut (${uName("F")})`, `F (${uName("F")})`, `w (${uName("W")})`],
      rows: [...R.rows.map((r) => [r.id, Ld(r.z), Ld(r.D), Ld(r.tr), D.qV(r.qp), toDisp("F", r.Fp), toDisp("F", r.Ft), toDisp("F", r.Fs), toDisp("F", r.F), toDisp("W", r.wl)]),
        [L("Kolom (2)", "Columns (2)"), `0–${nf(Ld(R.htop), 1)}`, "", "", "", "", "", "", toDisp("F", R.Fc), ""], { cells: [L("Total per bent", "Total per bent"), "", "", "", "", "", "", "", toDisp("F", R.V), ""], cls: "tot" }],
      dec: [null, 2, 3, 2, 3, 2, 2, 2, 2, 2], align: ["l", "r", "r", "r", "r", "r", "r", "r", "r", "r"], note: L("w = gaya tingkat / jarak bent: beban merata sepanjang rak yang bisa dimasukkan sebagai W pada modul Analisis Struktur Baja (titik buhul balok tingkat). Angin pada kolom w(z) per kolom.", "w = tier force / bent spacing: line load along the rack that can be entered as W in the Steel Structure Analyzer (tier beam joints). Column wind w(z) per column.") })
    const r0 = R.rows[R.rows.length - 1]
    steps.push({ h: `${L("Tingkat teratas", "Top tier")} ${r0.id}`, rows: [
      ["q", "0,613·Kz·Kzt·Kd·V²", `z = ${nf(r0.zp, 2)} m`, `${nf(r0.qp, 3)} kPa`],
      [L("Luas pipa", "Pipe area"), "(D + 0,1·W)·S", `(${nf(r0.D, 3)} + 0,1·${nf(I.W, 2)})·${nf(I.S, 2)}`, `${nf((r0.D + 0.1 * I.W) * I.S, 3)} m²`],
      [L("Gaya pipa", "Pipe force"), "q·G·Cf·Ae", `${nf(r0.qp, 3)}·${nf(R.G, 2)}·${nf(I.Cfp, 2)}·${nf((r0.D + 0.1 * I.W) * I.S, 3)}`, `${nf(r0.Fp, 2)} kN`],
      ...(r0.tr > 0 ? [[L("Gaya baki kabel", "Cable tray force"), "q·G·2,0·h·S", `h = ${nf(r0.tr, 2)} m`, `${nf(r0.Ft, 2)} kN`]] : []),
      [L("Geser dasar per bent", "Base shear per bent"), "Σ F_tingkat + F_kolom", "", `${nf(R.V, 2)} kN`],
    ] })
    notes.push(L("Rak pipa mengikuti PIP STC01015: pipa diwakili pipa terbesar ditambah 10 % lebar rak (efek pelindung pipa lain) dengan Cf 0,7; baki kabel Cf 2,0; profil baja Cf 1,8 tanpa pelindung. Gaya memanjang pada pipa (gesek, jangkar) tidak termasuk — desain dari tegangan pipa. Angin memanjang per bent: balok tingkat (tinggi × lebar rak) + dua kolom; dipikul bentang berpengaku.", "Pipe rack per PIP STC01015: pipes represented by the largest pipe plus 10 % of the rack width (shielding of other pipes) with Cf 0.7; cable trays Cf 2.0; steel shapes Cf 1.8 without shielding. Longitudinal pipe forces (friction, anchors) are not included — take them from pipe stress. Longitudinal wind per bent: tier beams (depth × rack width) + two columns; resisted by braced bays."))
    drawings.push({ make: (m) => D.rackBent(R, I, P0(m)), cap: cap(L("Gaya angin melintang per bent", "Transverse wind force per bent")) })
    drawings.push({ make: (m) => D.qzChart(w, zmax, R.rows.map((r) => ({ z: r.z, lab: r.id })), P0(m)), cap: cap(L("Profil tekanan velositas qz·Kd", "Velocity pressure profile qz·Kd")) })
    drawings.push(fig3d(() => D.rack3d(R, I), cap(L("Model 3D rak pipa dengan panah angin melintang", "3D pipe rack with transverse wind arrows")), { id: "an3d", tab: "3D" }))
  }

  if (c.t === "equip") {
    const rs = c.res
    zmax = Math.max(...rs.map((r) => r.z0 + r.Hgt))
    const g = rs.reduce((a, b) => (b.FT > a.FT ? b : a))
    govTxt = g.id
    metrics.push({ lab: L("Gaya terbesar", "Largest force"), val: toDisp("F", g.FT), d: 1, unit: uName("F") }, { lab: L("Item penentu", "Governing item"), val: g.id },
      { lab: L("Momen di tanah maks.", "Max moment at grade"), val: toDisp("M", Math.max(...rs.map((r) => r.Mg))), d: 1, unit: uName("M") }, { lab: L("Jumlah item", "Items"), val: String(rs.length) },
      { lab: L("Σ gaya melintang", "Σ transverse force"), val: toDisp("F", rs.reduce((a, r) => a + r.FT, 0)), d: 1, unit: uName("F") })
    sub = `${rs.length} ${L("peralatan", "items")} · ${L("terbesar", "largest")} ${g.id} ${D.fF(g.FT)}`
    file = "Angin_Peralatan"
    kv.push(windKv(w, [["G", 0.85, "", 2]]))
    tables.push({ title: L("Gaya angin per peralatan", "Wind force per equipment item"), cols: ["Tag", L("Bentuk", "Shape"), "Kd", "Cf", L("Baris Cf", "Cf row"), "Af (m²)", `z̄ (${uM()})`, `q (${D.qU()})`, `F ${L("melintang", "transverse")} (${uName("F")})`, `F ${L("memanjang", "longitudinal")} (${uName("F")})`, `M ${L("dasar item", "item base")} (${uName("M")})`, `M ${L("tanah", "grade")} (${uName("M")})`],
      rows: rs.map((r) => [r.id, SHAPE()[r.sh] || r.sh, r.Kd, r.Cf, KTXT()[r.k] || r.k, r.Af, Ld(r.zc), D.qV(r.q), toDisp("F", r.FT), toDisp("F", r.FL), toDisp("M", r.Mb), toDisp("M", r.Mg)]),
      dec: [null, null, 2, 3, null, 2, 2, 3, 2, 2, 2, 2], align: ["l", "l", "r", "r", "l", "r", "r", "r", "r", "r", "r", "r"],
      note: L("Melintang: angin tegak lurus muka B (silinder datar: tegak lurus sumbu). Memanjang: kotak memakai muka L·H dengan Cf dari H/L; silinder datar Cf 0,5 pada luas ujung πD²/4 (perkiraan); silinder tegak sama ke segala arah. z̄ = titik berat gaya dari tanah.", "Transverse: wind normal to face B (horizontal cylinder: normal to its axis). Longitudinal: boxes use face L·H with Cf from H/L; horizontal cylinders Cf 0.5 on the end area πD²/4 (estimate); vertical cylinders are the same in every direction. z̄ = force centroid above grade.") })
    steps.push({ h: `${L("Item penentu", "Governing item")} ${g.id}`, rows: [
      ["Cf", g.sh === "lat" ? L("Gambar 29.4-2 (ε)", "Figure 29.4-2 (ε)") : L("Gambar 29.4-1", "Figure 29.4-1"), KTXT()[g.k] || g.k, nf(g.Cf, 3)],
      ["q (z̄)", "0,613·Kz·Kzt·Kd·V²", `z̄ = ${nf(g.zc, 2)} m, Kd ${nf(g.Kd, 2)}`, `${nf(g.q, 3)} kPa`],
      ["F", "Σ q(z)·G·Cf·B·Δz", `G 0,85, Af ${nf(g.Af, 2)} m²`, `${nf(g.FT, 2)} kN`],
      [L("M di tanah", "M at grade"), "F·z̄", `${nf(g.FT, 2)}·${nf(g.zc, 2)}`, `${nf(g.Mg, 2)} kN·m`],
    ] })
    notes.push(L("Peralatan di tanah/pondasi diperlakukan sebagai struktur lain §29.4: F = qz·Kd·G·Cf·Af dengan qz pada titik berat luas (benda tinggi diintegrasi per pias 0,5 m) dan G = 0,85 (kaku). Peralatan di atap gedung memakai §29.4.1 (GCr) — tidak dicakup di sini.", "Equipment at grade/on foundations treated as other structures §29.4: F = qz·Kd·G·Cf·Af with qz at the area centroid (tall items integrated in 0.5 m strips) and G = 0.85 (rigid). Rooftop equipment uses §29.4.1 (GCr) — not covered here."))
    drawings.push({ make: (m) => D.equipRow(rs, P0(m)), cap: cap(L("Gaya angin melintang tiap peralatan", "Transverse wind force on each item")) })
    drawings.push({ make: (m) => D.qzChart(w, zmax, [], P0(m)), cap: cap(L("Profil tekanan velositas qz·Kd (Kd silinder bulat)", "Velocity pressure profile qz·Kd (round Kd)")) })
    drawings.push(fig3d(() => D.equip3d(rs), cap(L("Model 3D peralatan dengan panah angin", "3D equipment with wind arrows")), { id: "an3d", tab: "3D" }))
  }

  if (c.t === "sign") {
    const R = c.R, I = c.I
    zmax = I.h
    govTxt = L("Papan", "Sign")
    if (R.caseC) checks.push(chk(L("Papan / dinding", "Sign / wall"), L("B/s < 2 (kasus C tidak perlu; zona kasus C tidak dihitung)", "B/s < 2 (case C not needed; case C zones not computed)"), "§29.3.1", R.Bs, 2, "", { mode: "le", d: 2, info: true, ok: !R.caseC, note: L("Periksa kasus C Gambar 29.3-1 untuk tiang/sambungan dekat ujung.", "Check case C of Figure 29.3-1 for posts/connections near the ends.") }))
    metrics.push({ lab: L("Gaya F", "Force F"), val: toDisp("F", R.F), d: 1, unit: uName("F") }, { lab: L("M di tanah", "M at grade"), val: toDisp("M", R.Mg), d: 1, unit: uName("M") },
      { lab: L("Torsi kasus B", "Torsion case B"), val: toDisp("M", R.T), d: 1, unit: uName("M") }, { lab: "Cf", val: R.Cf, d: 3 }, { lab: "qh·Kd", val: D.qV(R.qh), d: D.qU() === "kPa" ? 3 : 1, unit: D.qU() })
    sub = `${L("Papan", "Sign")} ${nf(Ld(I.B), 1)}×${nf(Ld(I.s), 1)} ${uM()} · h ${nf(Ld(I.h), 1)} · F ${D.fF(R.F)} · M ${D.fM(R.Mg)}`
    file = "Angin_Papan"
    kv.push(windKv(w, [["G", R.G, "", 2]]), { title: L("Papan", "Sign"), rows: [["B", Ld(I.B), uM(), 2], ["s", Ld(I.s), uM(), 2], ["h", Ld(I.h), uM(), 2], ["s/h", R.sh, "", 3], ["B/s", R.Bs, "", 3], ["ε", I.eps, "", 2]] })
    steps.push({ h: L("Koefisien gaya & gaya total", "Force coefficient & total force"), rows: [
      ["Cf", R.kind === "open" ? L("Gambar 29.4-2 (papan terbuka)", "Figure 29.4-2 (open sign)") : L("Gambar 29.3-1 kasus A & B", "Figure 29.3-1 cases A & B"), `s/h ${nf(R.sh, 3)}, B/s ${nf(R.Bs, 2)}`, nf(R.Cf0, 3)],
      ...(R.red !== 1 ? [[L("Reduksi", "Reduction"), "(1,8 − s/h) · (1 − (1 − ε)^1,5)", `s/h ${nf(R.sh, 2)}, ε ${nf(I.eps, 2)}`, nf(R.red, 3)]] : []),
      ["qh·Kd", "0,613·Kz·Kzt·Kd·V²", `z = h = ${nf(I.h, 2)} m`, `${nf(R.qh, 3)} kPa`],
      ["F", "qh·G·Cf·As", `${nf(R.qh, 3)}·${nf(R.G, 2)}·${nf(R.Cf, 3)}·${nf(R.As, 2)}`, `${nf(R.F, 2)} kN`],
      [L("M di tanah", "M at grade"), "F·(h − s/2)", `${nf(R.F, 2)}·${nf(R.zc, 2)}`, `${nf(R.Mg, 2)} kN·m`],
      [L("Torsi kasus B", "Torsion case B"), "F·0,2·B", `${nf(R.F, 2)}·0,2·${nf(I.B, 2)}`, `${nf(R.T, 2)} kN·m`],
    ] })
    notes.push(L("Papan reklame / dinding pejal berdiri bebas §29.3: kasus A (resultan di tengah papan) dan kasus B (resultan bergeser 0,2B → torsi). Nilai Cf Gambar 29.3-1 diinterpolasi linear pada s/h dan B/s; cocokkan dengan salinan kode Anda untuk desain akhir. Kasus C (B/s ≥ 2, tekanan per zona) tidak dihitung.", "Solid freestanding signs / walls §29.3: case A (resultant at the sign centre) and case B (resultant offset 0.2B → torsion). Cf from Figure 29.3-1 interpolated linearly on s/h and B/s; verify against your copy of the standard for final design. Case C (B/s ≥ 2, zone pressures) is not computed."))
    drawings.push({ make: (m) => D.signElev(R, I, P0(m)), cap: cap(L("Papan reklame: tampak depan (kasus A & B) dan samping", "Sign: front view (cases A & B) and side view")) })
    drawings.push({ make: (m) => D.qzChart(w, zmax, [{ z: I.h, lab: `h ${D.fL(I.h)}` }], P0(m)), cap: cap(L("Profil tekanan velositas qz·Kd", "Velocity pressure profile qz·Kd")) })
    drawings.push(fig3d(() => D.sign3d(R, I), cap(L("Model 3D papan dengan panah angin", "3D sign with wind arrows")), { id: "an3d", tab: "3D" }))
  }

  tables.unshift(qzTable(w, zmax))
  return { mto: mtoBag(), title: L("Perhitungan Beban Angin", "Wind Load Calculation"), file, sub: `${TYP()[c.t]} · ${sub}`, refs: codes, metrics, checks, kv, tables, notes, drawings, cases: {}, combos: [], steps, govTxt, wctx: w }
}

// akses untuk uji: faktor tiupan dengan masukan langsung
export { gust }
