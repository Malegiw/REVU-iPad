// Modul halaman: Sambungan Baja — pelat dasar & baut angkur, kelompok las sudut, kelompok baut (LRFD, beban terfaktor per kombinasi).
// Rumus di js/desain/conn.js (fungsi murni); gambar & 3D di js/desain/conn_draw.js.
import { L, nf, chk, toDisp, uName } from "./core.js"
import { palette } from "./draw.js"
import { mtoBag, barKgM } from "./mto.js"
import { fig3d } from "./view3d.js"
import { ANCHOR, ANCHOR_D, anchorAse } from "./steel.js"
import { SECTIONS, secOf, secOpts, STEEL, steelOpts } from "./sections.js"
import { bpGeom, bpLoad, anchorGroup, weldLines, weldProps, weldGroup, BOLT, BOLT_D, boltGrade, boltLayout, boltGroup, holeStd, edgeMin } from "./conn.js"
import { bpPlan, bpElev, weldDraw, boltDraw, bp3d, weld3d, bolt3d } from "./conn_draw.js"
import { rowsEditor, num } from "./rows.js"

export const id = "sambungan"
export const icon = "bolt"
export const title = () => L("Sambungan Baja", "Steel Connections")
export const blurb = () => L("Pelat dasar kolom & baut angkur (tumpu, tebal pelat, jebol beton, cabut, geser, pryout), kelompok las sudut, dan kelompok baut (geser, tumpu/sobek, slip, geser blok) per kombinasi beban terfaktor.", "Column base plate & anchor bolts (bearing, plate thickness, concrete breakout, pullout, shear, pryout), fillet weld groups and bolt groups (shear, bearing/tearout, slip, block shear) per factored load combination.")
export const codes = "AISC 360-22 · AISC DG1 · ACI 318-19 Bab 17 · SNI 1729:2020 · SNI 2847:2019"
export const noCombos = true

const COLS = () => secOpts((x) => ["I", "pipe", "box"].includes(x.kind))
const ISECS = () => secOpts((x) => x.kind === "I")
export function defaults() {
  return {
    ctype: "base",
    col: "H 300×300", N: 500, B: 500, tp: 30, pg: "BJ41", tg: 30, N2: 800, B2: 800, ha: 900, fc: 25, cracked: true, condA: false,
    da: 24, agrade: "F1554_36", hef: 400, nps: 2, ed: 50, eg: 50, washer: 0, fric: true, mu: 0.55,
    bpLoads: [{ id: "LC1 tekan maks", P: 800, M: 20, V: 50 }, { id: "LC2 momen", P: 400, M: 60, V: 60 }, { id: "LC3 angkat", P: -80, M: 10, V: 20 }],
    wshape: "2v", wb: 120, wh: 250, wD: 168.3, wsec: "WF 300×150", w: 6, Fexx: 482, wtp: 10, wpg: "BJ41", ex: 150, ey: 0,
    wLoads: [{ id: "LC1", Px: 0, Py: 120, N: 0, Mx: 0 }, { id: "LC2", Px: 20, Py: 80, N: 15, Mx: 2 }],
    bgrade: "A325", bd: 20, thr: "N", ns: 1, slip: false, sclass: "A", nr: 3, nc: 1, p: 75, g: 75, Lev: 40, Leh: 40, btp: 10, bpg: "BJ41", bex: 60,
    bLoads: [{ id: "LC1", Vy: 110, Vx: 0, T: 0 }, { id: "LC2", Vy: 70, Vx: 20, T: 10 }],
  }
}
const isB = (s) => s.ctype === "base", isW = (s) => s.ctype === "weld", isBo = (s) => s.ctype === "bolt"
const colOf = (s) => { const c = secOf(s.col); return c.kind === "pipe" ? { ...c, d: c.D, bf: c.D, tf: c.t, tw: c.t } : c.kind === "box" ? { ...c, tf: c.t, tw: c.t } : c }
const bpIn = (s) => ({ N: s.N, B: s.B, tp: s.tp, Fyp: (STEEL[s.pg] || STEEL.BJ41).Fy, N2: s.N2, B2: s.B2, ha: s.ha, fc: s.fc, tg: s.tg, mu: s.mu, fric: !!s.fric, da: s.da, grade: s.agrade, hef: s.hef, nps: s.nps, ed: s.ed, eg: s.eg, cracked: !!s.cracked, condA: !!s.condA, washer: s.washer })
const wIn = (s) => { const c = secOf(s.wsec), g = STEEL[s.wpg] || STEEL.BJ41; return { shape: s.wshape, wb: s.wb, wh: s.wh, wD: s.wD, cd: c.d, cbf: c.bf, ctf: c.tf, ctw: c.tw, ex: s.ex, ey: s.ey, w: s.w, Fexx: s.Fexx, tp: s.wtp, Fy: g.Fy, Fu: g.Fu } }
const bIn = (s) => { const g = STEEL[s.bpg] || STEEL.BJ41; return { bgrade: s.bgrade, bd: s.bd, thr: s.thr, ns: s.ns, slip: !!s.slip, mu: s.sclass === "B" ? 0.5 : 0.3, nr: Math.max(1, Math.round(s.nr)), nc: Math.max(1, Math.round(s.nc)), p: s.p, g: s.g, Lev: s.Lev, Leh: s.Leh, tp: s.btp, Fy: g.Fy, Fu: g.Fu, ex: s.bex } }

export function form(s) {
  const P = () => palette("screen")
  const skBP = (st) => { const c = colOf(st), I = bpIn(st), G = bpGeom(I, c); return bpPlan(I, c, G, null, null, P(), { small: true, W: 620, H: 330 }) }
  const skW = (st) => { const I = wIn(st); return weldDraw(I, weldLines(I), null, P(), { small: true, W: 620, H: 300 }) }
  const skBo = (st) => { const I = bIn(st); return boltDraw(I, boltLayout(I), null, P(), { small: true, W: 620, H: 300 }) }
  const F = "F", M = "M"
  return [
    { id: "type", icon: "bolt", t: L("Jenis sambungan", "Connection type"), fields: [
      { k: "ctype", type: "seg", wide: true, lab: L("Hitung", "Design"), opts: { base: L("Pelat dasar & baut angkur", "Base plate & anchor bolts"), weld: L("Kelompok las sudut", "Fillet weld group"), bolt: L("Kelompok baut", "Bolt group") } },
    ] },
    // ---------------- pelat dasar
    { id: "bp", icon: "found", t: L("Kolom & pelat dasar", "Column & base plate"), sketch: skBP, show: isB, fields: [
      { k: "col", type: "sel", lab: L("Profil kolom", "Column section"), opts: COLS(), wide: true },
      { k: "N", lab: L("Panjang pelat N (arah momen)", "Plate length N (moment direction)"), u: "mm", lo: 100, hi: 3000, struct: true },
      { k: "B", lab: L("Lebar pelat B", "Plate width B"), u: "mm", lo: 100, hi: 3000, struct: true },
      { k: "tp", lab: L("Tebal pelat tp", "Plate thickness tp"), u: "mm", lo: 6, hi: 150 },
      { k: "pg", type: "sel", lab: L("Mutu pelat", "Plate grade"), opts: steelOpts() },
      { k: "tg", lab: L("Tebal grout (0 = tanpa)", "Grout thickness (0 = none)"), u: "mm", lo: 0, hi: 100, help: L("Grout di bawah pelat: kekuatan geser baja angkur ×0,8 (§17.7.1.2.1).", "Grout pad under the plate: anchor steel shear ×0.8 (§17.7.1.2.1).") },
    ] },
    { id: "ped", icon: "block", t: L("Pedestal beton", "Concrete pedestal"), show: isB, fields: [
      { k: "N2", lab: L("Pedestal N₂ (arah momen)", "Pedestal N₂ (moment direction)"), u: "mm", lo: 100, hi: 5000, struct: true },
      { k: "B2", lab: L("Pedestal B₂", "Pedestal B₂"), u: "mm", lo: 100, hi: 5000, struct: true },
      { k: "ha", lab: L("Tinggi/tebal beton ha", "Concrete depth ha"), u: "mm", lo: 150, hi: 5000 },
      { k: "fc", lab: "fc'", u: "MPa", lo: 17, hi: 60 },
      { k: "cracked", type: "chk", lab: L("Beton dianggap retak (ψc = 1,0)", "Concrete assumed cracked (ψc = 1.0)") },
      { k: "condA", type: "chk", lab: L("Ada tulangan tambahan (kondisi A, φ 0,75)", "Supplementary reinforcement (condition A, φ 0.75)") },
    ] },
    { id: "anc", icon: "pin", t: L("Baut angkur", "Anchor bolts"), show: isB, fields: [
      { k: "da", type: "sel", lab: L("Diameter angkur", "Anchor diameter"), opts: Object.fromEntries(ANCHOR_D.map((d) => [String(d), `M${d}`])) },
      { k: "agrade", type: "sel", lab: L("Mutu angkur", "Anchor grade"), opts: Object.fromEntries(Object.entries(ANCHOR).map(([k, v]) => [k, v.nm])) },
      { k: "hef", lab: L("Kedalaman tanam efektif hef", "Effective embedment hef"), u: "mm", lo: 50, hi: 2000 },
      { k: "nps", type: "seg", lab: L("Angkur per sisi", "Anchors per side"), opts: { 2: "2", 3: "3", 4: "4" } },
      { k: "ed", lab: L("Jarak angkur ke tepi pelat (arah N)", "Anchor to plate edge (N direction)"), u: "mm", lo: 20, hi: 500, struct: true },
      { k: "eg", lab: L("Jarak angkur ke tepi pelat (arah B)", "Anchor to plate edge (B direction)"), u: "mm", lo: 20, hi: 500, struct: true },
      { k: "washer", lab: L("Pelat tumpu kepala (sisi, 0 = mur saja)", "Head bearing plate (side, 0 = nut only)"), u: "mm", lo: 0, hi: 200, help: L("Memperbesar Abrg → kuat cabut Npn = 8·Abrg·fc'.", "Increases Abrg → pullout Npn = 8·Abrg·fc'.") },
      { k: "fric", type: "chk", lab: L("Geser dipikul gesekan μ·Pu dulu", "Shear resisted by friction μ·Pu first") },
      { k: "mu", lab: L("Koefisien gesek μ", "Friction coefficient μ"), u: "", lo: 0.2, hi: 0.9, show: (st) => st.fric, help: L("DG1: 0,55 baja di atas grout; 0,7 baja di atas beton.", "DG1: 0.55 steel on grout; 0.7 steel on concrete.") },
    ] },
    { id: "bpl", icon: "loads", t: L("Beban terfaktor (LRFD) di dasar kolom", "Factored loads (LRFD) at the column base"), show: isB, fields: [{ type: "custom", render: (st, oc) => rowsEditor(st, "bpLoads", [{ k: "id", lab: L("Kombinasi", "Combination"), t: "t" }, { k: "P", lab: L("Pu (tekan +)", "Pu (compression +)"), u: F, lo: -1e5, hi: 1e5 }, { k: "M", lab: "Mu", u: M, lo: -1e5, hi: 1e5 }, { k: "V", lab: "Vu", u: F, lo: -1e5, hi: 1e5 }], oc,
      { note: L("Satu baris = satu kombinasi terfaktor dari analisis struktur (mis. tekan maks, momen maks, angkat). Pu negatif = tarik/angkat. Momen bekerja di arah N.", "One row = one factored combination from the structural analysis (e.g. max compression, max moment, uplift). Negative Pu = tension/uplift. The moment acts in the N direction.") }) }] },
    // ---------------- las
    { id: "wg", icon: "link", t: L("Bentuk & ukuran las", "Weld shape & size"), sketch: skW, show: isW, fields: [
      { k: "wshape", type: "sel", lab: L("Konfigurasi las", "Weld configuration"), wide: true, opts: { "1v": L("1 garis tegak", "1 vertical line"), "2v": L("2 garis tegak (pelat siku/bracket)", "2 vertical lines (bracket)"), "2h": L("2 garis datar", "2 horizontal lines"), c: L("Bentuk C (3 sisi)", "C-shape (3 sides)"), box: L("Keliling persegi (HSS)", "All-around rectangle (HSS)"), circ: L("Keliling lingkaran (pipa)", "All-around circle (pipe)"), I: L("Keliling profil I (WF)", "All-around I-section (WF)") } },
      { k: "wb", lab: L("Lebar b", "Width b"), u: "mm", lo: 10, hi: 2000, show: (st) => !["circ", "I", "1v"].includes(st.wshape), struct: true },
      { k: "wh", lab: L("Tinggi h", "Height h"), u: "mm", lo: 10, hi: 2000, show: (st) => !["circ", "I"].includes(st.wshape), struct: true },
      { k: "wD", lab: L("Diameter pipa D", "Pipe diameter D"), u: "mm", lo: 20, hi: 2000, show: (st) => st.wshape === "circ", struct: true },
      { k: "wsec", type: "sel", lab: L("Profil I", "I-section"), opts: ISECS(), show: (st) => st.wshape === "I" },
      { k: "w", lab: L("Ukuran kaki las w", "Weld leg size w"), u: "mm", lo: 3, hi: 25 },
      { k: "Fexx", type: "seg", lab: L("Elektroda", "Electrode"), opts: { 413: "E60XX", 482: "E70XX", 551: "E80XX" } },
      { k: "ex", lab: L("Eksentrisitas beban Py, ex", "Load eccentricity of Py, ex"), u: "mm", lo: -3000, hi: 3000, struct: true, help: L("Diukur dari titik acuan gambar (tengah garis las tegak pertama untuk bentuk C).", "Measured from the drawing origin (centre of the first vertical line for the C-shape).") },
      { k: "ey", lab: L("Eksentrisitas beban Px, ey", "Load eccentricity of Px, ey"), u: "mm", lo: -3000, hi: 3000 },
    ] },
    { id: "wb", icon: "ruler", t: L("Logam dasar", "Base metal"), show: isW, fields: [
      { k: "wtp", lab: L("Tebal bagian tertipis t", "Thinner part thickness t"), u: "mm", lo: 3, hi: 100 },
      { k: "wpg", type: "sel", lab: L("Mutu baja", "Steel grade"), opts: steelOpts() },
    ] },
    { id: "wl", icon: "loads", t: L("Beban terfaktor (LRFD) pada kelompok las", "Factored loads (LRFD) on the weld group"), show: isW, fields: [{ type: "custom", render: (st, oc) => rowsEditor(st, "wLoads", [{ k: "id", lab: L("Kombinasi", "Combination"), t: "t" }, { k: "Px", lab: L("Px (bidang, →)", "Px (in-plane, →)"), u: F, lo: -1e5, hi: 1e5 }, { k: "Py", lab: L("Py (bidang, ↑)", "Py (in-plane, ↑)"), u: F, lo: -1e5, hi: 1e5 }, { k: "N", lab: L("N (keluar bidang, tarik +)", "N (out-of-plane, tension +)"), u: F, lo: -1e5, hi: 1e5 }, { k: "Mx", lab: L("Mx (keluar bidang)", "Mx (out-of-plane)"), u: M, lo: -1e5, hi: 1e5 }], oc,
      { note: L("Py bekerja pada jarak ex, Px pada jarak ey → torsi bidang terhadap titik berat las dihitung otomatis. Mx menimbulkan tegangan keluar bidang ∝ y.", "Py acts at ex and Px at ey → in-plane torsion about the weld centroid is computed. Mx gives out-of-plane stress ∝ y.") }) }] },
    // ---------------- baut
    { id: "bt", icon: "bolt", t: L("Baut", "Bolts"), show: isBo, fields: [
      { k: "bgrade", type: "sel", lab: L("Mutu baut", "Bolt grade"), opts: Object.fromEntries(Object.entries(BOLT).map(([k, v]) => [k, v.nm])) },
      { k: "bd", type: "sel", lab: L("Diameter baut", "Bolt diameter"), opts: Object.fromEntries(BOLT_D.map((d) => [String(d), `M${d}`])) },
      { k: "thr", type: "seg", lab: L("Ulir pada bidang geser", "Threads in shear plane"), opts: { N: L("termasuk (N)", "included (N)"), X: L("tidak (X)", "excluded (X)") } },
      { k: "ns", type: "seg", lab: L("Bidang geser", "Shear planes"), opts: { 1: "1", 2: "2" } },
      { k: "slip", type: "chk", lab: L("Slip-critical (pratarik)", "Slip-critical (pretensioned)") },
      { k: "sclass", type: "seg", lab: L("Permukaan", "Faying surface"), opts: { A: "A (μ 0,30)", B: "B (μ 0,50)" }, show: (st) => st.slip },
    ] },
    { id: "bp2", icon: "group", t: L("Pola baut & pelat tersambung", "Bolt pattern & connected plate"), sketch: skBo, show: isBo, fields: [
      { k: "nr", lab: L("Jumlah baris (tegak)", "Rows (vertical)"), u: "", lo: 1, hi: 12, struct: true },
      { k: "nc", lab: L("Jumlah kolom (datar)", "Columns (horizontal)"), u: "", lo: 1, hi: 6, struct: true },
      { k: "p", lab: L("Jarak baris p", "Pitch p"), u: "mm", lo: 20, hi: 300, struct: true },
      { k: "g", lab: L("Jarak kolom g", "Gauge g"), u: "mm", lo: 20, hi: 300, struct: true, show: (st) => st.nc > 1 },
      { k: "Lev", lab: L("Jarak tepi tegak Lev", "Vertical edge Lev"), u: "mm", lo: 10, hi: 200, struct: true },
      { k: "Leh", lab: L("Jarak tepi datar Leh", "Horizontal edge Leh"), u: "mm", lo: 10, hi: 200, struct: true },
      { k: "btp", lab: L("Tebal pelat tersambung t", "Connected plate thickness t"), u: "mm", lo: 4, hi: 80 },
      { k: "bpg", type: "sel", lab: L("Mutu pelat", "Plate grade"), opts: steelOpts() },
      { k: "bex", lab: L("Eksentrisitas Vy terhadap pusat baut, ex", "Eccentricity of Vy to the bolt centroid, ex"), u: "mm", lo: -2000, hi: 2000, struct: true, help: L("Shear tab: jarak garis baut ke muka tumpuan / garis las.", "Shear tab: distance from the bolt line to the support face / weld line.") },
    ] },
    { id: "bl", icon: "loads", t: L("Beban terfaktor (LRFD) pada kelompok baut", "Factored loads (LRFD) on the bolt group"), show: isBo, fields: [{ type: "custom", render: (st, oc) => rowsEditor(st, "bLoads", [{ k: "id", lab: L("Kombinasi", "Combination"), t: "t" }, { k: "Vy", lab: L("Vy (ke bawah +)", "Vy (downward +)"), u: F, lo: -1e5, hi: 1e5 }, { k: "Vx", lab: L("Vx (→ +)", "Vx (→ +)"), u: F, lo: -1e5, hi: 1e5 }, { k: "T", lab: L("Tarik T", "Tension T"), u: F, lo: 0, hi: 1e5 }], oc,
      { note: L("Vy bekerja pada eksentrisitas ex → torsi Vy·ex dibagi elastis ke baut (r·M/Σr²). T dibagi rata ke semua baut (tanpa prying).", "Vy acts at eccentricity ex → torsion Vy·ex shared elastically (r·M/Σr²). T is shared equally (no prying).") }) }] },
  ].filter((sec) => !sec.show || sec.show(s))
}

// ---------------------------------------------------------------- hitung
const uF = () => uName("F"), uM = () => uName("M"), uMM = () => uName("mm")
const dF = (v) => toDisp("F", v), dM = (v) => toDisp("M", v), dmm = (v) => toDisp("mm", v)
const rowsOf = (arr) => (Array.isArray(arr) && arr.length ? arr : null)

function runBase(s) {
  const col = colOf(s), I = bpIn(s), G = bpGeom(I, col), loads = rowsOf(s.bpLoads)
  if (!loads) throw new Error(L("Belum ada baris beban.", "No load rows yet."))
  if (I.N <= col.d || I.B <= col.bf) throw new Error(L("Pelat dasar harus lebih besar dari penampang kolom.", "The base plate must be larger than the column section."))
  if (G.f <= col.d / 2) throw new Error(L("Baut angkur jatuh di dalam penampang kolom — perbesar N atau kurangi ed.", "Anchors fall inside the column footprint — increase N or reduce ed."))
  const checks = [], res = []
  for (const ld0 of loads) {
    const ld = { id: String(ld0.id || "").trim() || "LC", P: num(ld0.P), M: num(ld0.M), V: num(ld0.V) }
    const r = bpLoad(I, col, ld, G), both = r.kind === "tension"
    const a = anchorGroup(I, G, r.Tg, r.Vanch, both, r.Nmax, r.eN)
    const grp = ld.id
    const cs = []
    if (r.kind === "small") cs.push(chk(grp, L("Tumpu beton fp ≤ φ·0,85·fc'·√(A2/A1)", "Concrete bearing fp ≤ φ·0.85·fc'·√(A2/A1)"), "AISC J8 / DG1 §3.1", r.fp, r.fpmax, "MPa", { d: 2 }))
    else if (r.kind === "large") cs.push(chk(grp, L("Ukuran pelat cukup (kesetimbangan blok tekan Y berakar real)", "Plate size adequate (bearing block Y has a real root)"), "DG1 Pers. 3.4.4", r.disc >= 0, 0, "", { mode: "bool", note: `Y = ${nf(r.Y, 1)} mm` }))
    cs.push(chk(grp, L("Tebal pelat tp ≥ tp,perlu (tumpu & tarik angkur)", "Plate thickness tp ≥ tp,req (bearing & anchor tension)"), "DG1 Pers. 3.3.14–15, 3.4.7", I.tp, r.tReq, "mm", { mode: "ge", d: 1, note: r.tTen > r.tBear ? L("tarik angkur menentukan", "anchor tension governs") : L("tumpu menentukan", "bearing governs") }))
    if (r.Tg > 1e-9) {
      cs.push(chk(grp, L(`Baja angkur tarik Nua ≤ φNsa (baut terbesar)`, `Anchor steel tension Nua ≤ φNsa (largest bolt)`), "ACI 318-19 §17.6.1", a.Nua, a.phiNsa, "F", { d: 1 }))
      cs.push(chk(grp, L(`Jebol beton tarik kelompok (${a.nT} angkur) ≤ φNcbg`, `Group concrete breakout in tension (${a.nT} anchors) ≤ φNcbg`), "ACI 318-19 §17.6.2", a.Tu, a.phiN * a.brk.N, "F", { d: 1, note: a.hefRed ? `hef' = ${nf(a.hefT, 0)} mm (§17.6.2.1.2)` : "" }))
      cs.push(chk(grp, L("Cabut (pullout) angkur Nua ≤ φNpn", "Anchor pullout Nua ≤ φNpn"), "ACI 318-19 §17.6.3", a.Nua, a.phiNpn, "F", { d: 1 }))
      if (isFinite(a.Nsbg)) cs.push(chk(grp, L("Ledak sisi (side-face blowout) ≤ φNsbg", "Side-face blowout ≤ φNsbg"), "ACI 318-19 §17.6.4", a.Tu, a.phiN * a.Nsbg, "F", { d: 1 }))
    }
    const V = Math.abs(ld.V)
    if (V > 1e-9 && r.Vanch <= 1e-9) cs.push(chk(grp, L("Geser dipikul gesekan Vu ≤ φ·μ·Pu", "Shear by friction Vu ≤ φ·μ·Pu"), "AISC DG1 §4.3 (φ 0,75)", V, r.Vf, "F", { d: 1 }))
    if (r.Vanch > 1e-9) {
      cs.push(chk(grp, L(`Baja angkur geser Vua ≤ φVsa (${a.nAll} angkur${I.tg > 0 ? ", grout ×0,8" : ""})`, `Anchor steel shear Vua ≤ φVsa (${a.nAll} anchors${I.tg > 0 ? ", grout ×0.8" : ""})`), "ACI 318-19 §17.7.1", a.Vua, a.phiVsa, "F", { d: 1 }))
      cs.push(chk(grp, L("Jebol beton geser ke tepi (baris depan) ≤ φVcbg", "Concrete breakout in shear to the edge (front row) ≤ φVcbg"), "ACI 318-19 §17.7.2", V, a.phiV * a.Vcbg, "F", { d: 1 }))
      cs.push(chk(grp, L("Pryout beton ≤ φVcpg", "Concrete pryout ≤ φVcpg"), "ACI 318-19 §17.7.3", V, 0.70 * a.Vcpg, "F", { d: 1 }))
    }
    if (r.Tg > 1e-9 && r.Vanch > 1e-9) cs.push(chk(grp, L("Interaksi tarik–geser angkur", "Anchor tension–shear interaction"), "ACI 318-19 §17.8", a.inter, 1, "", { d: 3, note: `N/φN ${nf(a.rn, 2)} · V/φV ${nf(a.rv, 2)}` }))
    checks.push(...cs)
    res.push({ ld, r, a, ur: Math.max(...cs.filter((c) => !c.info).map((c) => (isFinite(c.ur) ? c.ur : 9))) })
  }
  // geometri (sekali)
  const gG = L("Geometri & detail", "Geometry & detailing")
  checks.push(chk(gG, L("Jarak antar angkur ≥ 4·da", "Anchor spacing ≥ 4·da"), "ACI 318-19 §17.9.2", Math.min(G.sy || 1e9, 2 * G.f), 4 * I.da, "mm", { mode: "ge", d: 0 }))
  checks.push(chk(gG, L("Jarak tepi angkur ke tepi pedestal ≥ 6·da (angkur dikencangkan)", "Anchor edge distance to pedestal edge ≥ 6·da (torqued anchors)"), "ACI 318-19 §17.9.2", Math.min(G.cX, G.cY), 6 * I.da, "mm", { mode: "ge", d: 0 }))
  checks.push(chk(gG, L("Tebal beton ha ≥ hef + 100 mm", "Concrete depth ha ≥ hef + 100 mm"), L("praktik detail (selimut di bawah kepala angkur)", "detailing practice (cover below anchor head)"), I.ha, I.hef + 100, "mm", { mode: "ge", d: 0 }))
  checks.push(chk(gG, L("Pedestal lebih besar dari pelat (N₂ ≥ N + 100, B₂ ≥ B + 100)", "Pedestal larger than plate (N₂ ≥ N + 100, B₂ ≥ B + 100)"), "PIP STE05121", Math.min(I.N2 - I.N, I.B2 - I.B), 100, "mm", { mode: "ge", d: 0 }))
  const gov = res.reduce((x, y) => (y.ur > x.ur ? y : x), res[0])
  return { col, I, G, res, gov, checks }
}
function runWeld(s) {
  const I = wIn(s), lines = weldLines(I), W = weldProps(lines), loads = rowsOf(s.wLoads)
  if (!loads) throw new Error(L("Belum ada baris beban.", "No load rows yet."))
  const checks = [], res = []
  for (const ld0 of loads) {
    const ld = { id: String(ld0.id || "").trim() || "LC", Px: num(ld0.Px), Py: num(ld0.Py), N: num(ld0.N), Mx: num(ld0.Mx) }
    const r = weldGroup(I, ld, W); r.ld = ld
    const c1 = chk(ld.id, L("Las sudut: resultan f ≤ φ·0,6·FEXX·0,707w", "Fillet weld: resultant f ≤ φ·0.6·FEXX·0.707w"), "AISC 360-22 J2.4 (φ 0,75)", r.worst.fr, r.phiRw, "N/mm", { d: 0 })
    const c2 = chk(ld.id, L("Logam dasar geser f ≤ min(1,0·0,6Fy·t, 0,75·0,6Fu·t)", "Base metal shear f ≤ min(1.0·0.6Fy·t, 0.75·0.6Fu·t)"), "AISC 360-22 J4.2", r.worst.fr, r.phiBm, "N/mm", { d: 0 })
    checks.push(c1, c2); res.push({ ld, r, ur: Math.max(c1.ur, c2.ur) })
  }
  const g0 = res[0].r, gG = L("Detail las", "Weld detailing")
  checks.push(chk(gG, L("Ukuran las ≥ minimum Tabel J2.4", "Weld size ≥ Table J2.4 minimum"), "AISC 360-22 J2.2b", I.w, g0.wMin, "mm", { mode: "ge", d: 0 }))
  checks.push(chk(gG, L("Ukuran las ≤ maksimum di tepi (t − 2 mm)", "Weld size ≤ maximum along edge (t − 2 mm)"), "AISC 360-22 J2.2b", I.w, g0.wMax, "mm", { d: 0 }))
  const gov = res.reduce((x, y) => (y.ur > x.ur ? y : x), res[0])
  return { I, lines, W, res, gov, checks }
}
function runBolt(s) {
  const I = bIn(s), Ly = boltLayout(I), loads = rowsOf(s.bLoads)
  if (!loads) throw new Error(L("Belum ada baris beban.", "No load rows yet."))
  const g = boltGrade(I.bgrade, I.bd)
  if (I.slip && !(g.TbOf > 0)) throw new Error(L("Mutu baut ini tidak punya pratarik minimum (slip-critical tidak berlaku).", "This bolt grade has no minimum pretension (slip-critical not applicable)."))
  const checks = [], res = []
  for (const ld0 of loads) {
    const ld = { id: String(ld0.id || "").trim() || "LC", Vy: num(ld0.Vy), Vx: num(ld0.Vx), T: num(ld0.T) }
    const r = boltGroup(I, ld, Ly); r.ld = ld
    const cs = [chk(ld.id, L("Geser baut kritis rv ≤ φ·Fnv·Ab·ns", "Critical bolt shear rv ≤ φ·Fnv·Ab·ns"), "AISC 360-22 J3.7 (φ 0,75)", r.crit.r / 1e3, r.phiRnv / 1e3, "F", { d: 1 }),
      chk(ld.id, L("Tumpu / sobek lubang ≤ φ·min(1,2·lc·t·Fu, 2,4·d·t·Fu)", "Bearing / tearout ≤ φ·min(1.2·lc·t·Fu, 2.4·d·t·Fu)"), "AISC 360-22 J3.11 (φ 0,75)", r.critBr.r / 1e3, r.critBr.phiRbr / 1e3, "F", { d: 1, note: `lc = ${nf(r.critBr.lc, 1)} mm` })]
    if (r.tu > 1e-9) cs.push(chk(ld.id, L("Tarik baut dengan geser rt ≤ φ·F'nt·Ab", "Bolt tension with shear rt ≤ φ·F'nt·Ab"), "AISC 360-22 J3.9 (Pers. J3-3a)", r.tu / 1e3, r.phiRnt / 1e3, "F", { d: 1, note: `F'nt = ${nf(r.Fnt2, 0)} MPa` }))
    if (I.slip) cs.push(chk(ld.id, L("Slip-critical rv ≤ φ·μ·Du·hf·Tb·ns·ksc", "Slip-critical rv ≤ φ·μ·Du·hf·Tb·ns·ksc"), "AISC 360-22 J3.9", r.crit.r / 1e3, r.phiRs / 1e3, "F", { d: 1, note: `Tb ${nf(r.Tb / 1e3, 0)} kN · ksc ${nf(r.ksc, 2)}` }))
    const Vy = Math.abs(ld.Vy)
    if (Vy > 1e-9) cs.push(
      chk(ld.id, L("Pelat: leleh geser bruto Vy ≤ 1,0·0,6·Fy·Agv", "Plate: gross shear yielding Vy ≤ 1.0·0.6·Fy·Agv"), "AISC 360-22 J4.2a", Vy, r.phiVy / 1e3, "F", { d: 1 }),
      chk(ld.id, L("Pelat: putus geser neto Vy ≤ 0,75·0,6·Fu·Anv", "Plate: net shear rupture Vy ≤ 0.75·0.6·Fu·Anv"), "AISC 360-22 J4.2b", Vy, r.phiVr / 1e3, "F", { d: 1 }),
      chk(ld.id, L("Pelat: geser blok ≤ φRn", "Plate: block shear ≤ φRn"), "AISC 360-22 J4.3", Vy, r.phiRbs / 1e3, "F", { d: 1, note: `Ubs ${nf(r.Ubs, 1)}` }))
    if (r.Mu > 1e-9) cs.push(chk(ld.id, L("Pelat: lentur Vy·ex ≤ min(0,9·Fy·Z, 0,75·Fu·Znet)", "Plate: flexure Vy·ex ≤ min(0.9·Fy·Z, 0.75·Fu·Znet)"), "AISC 360-22 F11 / Manual Bag. 10", r.Mu / 1e6, Math.min(r.phiMy, r.phiMr) / 1e6, "M", { d: 2 }))
    checks.push(...cs); res.push({ ld, r, ur: Math.max(...cs.map((c) => (isFinite(c.ur) ? c.ur : 9))) })
  }
  const gG = L("Jarak & tepi baut", "Bolt spacing & edges"), d = I.bd
  if (I.nr > 1) checks.push(chk(gG, L("Jarak baris p ≥ 2⅔·d (disarankan 3d)", "Pitch p ≥ 2⅔·d (3d preferred)"), "AISC 360-22 J3.3", I.p, 2.667 * d, "mm", { mode: "ge", d: 0 }))
  if (I.nc > 1) checks.push(chk(gG, L("Jarak kolom g ≥ 2⅔·d", "Gauge g ≥ 2⅔·d"), "AISC 360-22 J3.3", I.g, 2.667 * d, "mm", { mode: "ge", d: 0 }))
  checks.push(chk(gG, L("Jarak tepi ≥ minimum Tabel J3.4M", "Edge distance ≥ Table J3.4M minimum"), "AISC 360-22 J3.4", Math.min(I.Lev, I.Leh), edgeMin(d), "mm", { mode: "ge", d: 0 }))
  const gov = res.reduce((x, y) => (y.ur > x.ur ? y : x), res[0])
  return { I, Ly, res, gov, checks, g }
}

export function run(s) {
  const P0 = (md) => palette(md), notes = [], drawings = [], steps = [], tables = [], kv = []
  let checks, metrics, sub, mto = mtoBag(), govTxt
  const F = (v, d = 1) => `${nf(dF(v), d)} ${uF()}`, Mm = (v, d = 2) => `${nf(dM(v), d)} ${uM()}`, MM = (v, d = 0) => `${nf(dmm(v), uMM() === "mm" ? d : 2)} ${uMM()}`
  if (isB(s)) {
    const R = runBase(s), { col, I, G, gov } = R, r = gov.r, a = gov.a
    checks = R.checks; govTxt = gov.ld.id
    metrics = [
      { lab: L("Pelat dasar", "Base plate"), val: `${nf(dmm(I.N), 0)} × ${nf(dmm(I.B), 0)} × ${nf(dmm(I.tp), uMM() === "mm" ? 0 : 2)} ${uMM()}` },
      { lab: L("tp perlu (maks.)", "Required tp (max)"), val: dmm(Math.max(...R.res.map((x) => x.r.tReq))), d: uMM() === "mm" ? 1 : 2, unit: uMM() },
      { lab: L("Tarik angkur maks. per baut", "Max anchor tension per bolt"), val: dF(Math.max(...R.res.map((x) => x.r.Nmax))), d: 1, unit: uF() },
      { lab: L("Tumpu fp maks. / φfp", "Max bearing fp / φfp"), val: `${nf(Math.max(...R.res.map((x) => x.r.fp)), 2)} / ${nf(r.fpmax, 2)} MPa` },
      { lab: L("Angkur", "Anchors"), val: `${G.anchors.length} × M${I.da} · hef ${nf(dmm(I.hef), 0)}` },
      { lab: L("UR penentu", "Governing UR"), val: gov.ur, d: 2 },
    ]
    sub = `${col.name} · ${L("pelat", "plate")} ${nf(I.N, 0)}×${nf(I.B, 0)}×${nf(I.tp, 0)} mm · ${G.anchors.length}×M${I.da} ${(ANCHOR[I.grade] || {}).nm || ""} · ${R.res.length} ${L("kombinasi", "combinations")}`
    kv.push({ title: L("Kolom & pelat", "Column & plate"), rows: [[L("Profil kolom", "Column"), col.name], [L("Pelat N × B × tp", "Plate N × B × tp"), `${MM(I.N)} × ${MM(I.B)} × ${MM(I.tp)}`], [L("Mutu pelat", "Plate grade"), (STEEL[s.pg] || STEEL.BJ41).nm], [L("Grout", "Grout"), MM(I.tg)], ["m · n · λn'", `${nf(G.m, 1)} · ${nf(G.n, 1)} · ${nf(G.ln, 1)} mm`]] },
      { title: L("Pedestal & angkur", "Pedestal & anchors"), rows: [[L("Pedestal N₂ × B₂ × ha", "Pedestal N₂ × B₂ × ha"), `${MM(I.N2)} × ${MM(I.B2)} × ${MM(I.ha)}`], ["fc'", I.fc, "MPa", 0], [L("Beton", "Concrete"), `${I.cracked ? L("retak", "cracked") : L("tak retak", "uncracked")} · ${I.condA ? L("kondisi A", "condition A") : L("kondisi B", "condition B")}`],
        [L("Angkur", "Anchors"), `${G.anchors.length} × M${I.da} ${(ANCHOR[I.grade] || {}).nm || ""}`], ["hef", MM(I.hef)], [L("Jarak ke tepi pedestal (N · B)", "Edge distance to pedestal (N · B)"), `${MM(G.cX)} · ${MM(G.cY)}`], [L("Geser", "Shear"), I.fric ? `${L("gesek", "friction")} μ ${nf(I.mu, 2)} → ${L("angkur", "anchors")}` : L("angkur saja", "anchors only")]] })
    tables.push({ title: L("Ringkasan per kombinasi — pelat dasar & angkur", "Summary per combination — base plate & anchors"), cols: [L("Kombinasi", "Combination"), `Pu (${uF()})`, `Mu (${uM()})`, `Vu (${uF()})`, L("Kasus", "Case"), "Y (mm)", "fp (MPa)", `Tu (${uF()})`, `tp,req (mm)`, "N/φN", "V/φV", "UR"],
      rows: R.res.map((x) => ({ cells: [x.ld.id, dF(x.ld.P), dM(x.ld.M), dF(x.ld.V), { small: L("kecil", "small"), large: L("besar", "large"), tension: L("tarik", "tension") }[x.r.kind], x.r.Y, x.r.fp, dF(x.r.Tg), x.r.tReq, x.a.rn, x.a.rv, x.ur], cls: x.ur > 1 ? "bad" : "" })), dec: [null, 1, 1, 1, null, 1, 2, 1, 1, 2, 2, 2], align: ["l", "r", "r", "r", "l", "r", "r", "r", "r", "r", "r", "r"] })
    tables.push({ title: `${L("Kapasitas baut angkur (ACI 318-19 Bab 17) —", "Anchor capacities (ACI 318-19 Ch. 17) —")} ${gov.ld.id}`, cols: [L("Mode", "Mode"), L("Rumus", "Formula"), "φ", `φRn (${uF()})`],
      rows: [[L("Baja tarik (per baut)", "Steel tension (per bolt)"), "Ase·futa", "0,75", dF(a.phiNsa)], [L(`Jebol tarik (${a.nT} angkur)`, `Breakout tension (${a.nT} anchors)`), "A_Nc/A_Nco·ψec·ψed·ψc·Nb", nf(a.phiN, 2), dF(a.phiN * a.brk.N)], [L("Cabut (per baut)", "Pullout (per bolt)"), "8·Abrg·fc'·ψc,P", "0,70", dF(a.phiNpn)],
        [L("Ledak sisi", "Side-face blowout"), "13·ca1·√Abrg·√fc'", nf(a.phiN, 2), isFinite(a.Nsbg) ? dF(a.phiN * a.Nsbg) : "–"], [L("Baja geser (per baut)", "Steel shear (per bolt)"), `0,6·Ase·futa${I.tg > 0 ? "·0,8" : ""}`, "0,65", dF(a.phiVsa)], [L("Jebol geser (baris depan)", "Breakout shear (front row)"), "A_Vc/A_Vco·ψed·ψc·ψh·Vb", nf(a.phiV, 2), dF(a.phiV * a.Vcbg)], ["Pryout", "kcp·Ncpg", "0,70", dF(0.70 * a.Vcpg)]], dec: [null, null, null, 1], align: ["l", "l", "r", "r"] })
    const sk = (v) => nf(v, 2)
    steps.push({ h: `${L("Tumpu & tebal pelat —", "Bearing & plate thickness —")} ${gov.ld.id}`, rows: [
      ["A1 · A2", "N·B · (geometris serupa)", `${nf(I.N * I.B, 0)} · ${nf(r.A2, 0)} mm²`, `√(A2/A1) = ${sk(r.k)}`],
      ["φfp,maks", "0,65·0,85·fc'·√(A2/A1) ≤ 0,65·1,7·fc'", `0,65·0,85·${nf(I.fc, 0)}·${sk(r.k)}`, `${sk(r.fpmax)} MPa`],
      ["qmaks", "φfp,maks·B", `${sk(r.fpmax)}·${nf(I.B, 0)}`, `${nf(r.qmax, 1)} N/mm`],
      ["e · e_crit", "Mu/Pu · N/2 − Pu/(2·qmaks)", "", `${isFinite(r.e) ? nf(r.e, 1) : "∞"} · ${isFinite(r.ecrit) ? nf(r.ecrit, 1) : "–"} mm`],
      ...(r.kind === "small" ? [["Y", "N − 2e", `${nf(I.N, 0)} − 2·${nf(r.e, 1)}`, `${nf(r.Y, 1)} mm`], ["fp", "Pu/(Y·B)", `${nf(gov.ld.P * 1e3, 0)}/(${nf(r.Y, 1)}·${nf(I.B, 0)})`, `${sk(r.fp)} MPa`]]
        : r.kind === "large" ? [["Y", "(f + N/2) − √((f + N/2)² − 2·Pu·(e + f)/qmaks)", `f = ${nf(G.f, 1)} mm`, `${nf(r.Y, 1)} mm`], ["Tu", "qmaks·Y − Pu", `${nf(r.qmax, 1)}·${nf(r.Y, 1)} − ${nf(gov.ld.P * 1e3, 0)}`, F(r.T)]]
          : [["T₁ · T₂", "−Pu/2 ± Mu/(2f)", `f = ${nf(G.f, 1)} mm`, `${F(r.T)} · ${F(r.T2)}`]]),
      ["l", "maks(m, n, λn')", `${nf(G.m, 1)} · ${nf(G.n, 1)} · ${nf(G.ln, 1)}`, `${nf(G.l, 1)} mm`],
      ...(r.Y > 0 ? [["tp (tumpu)", r.Y >= G.l ? "1,5·l·√(fp/Fy)" : "2,11·√(fp·Y·(l − Y/2)/Fy)", `fp ${sk(r.fp)} · Fy ${nf(I.Fyp, 0)}`, `${nf(r.tBear, 1)} mm`]] : []),
      ...(r.Tg > 0 ? [["tp (tarik)", "2,11·√(Tu·x/(B·Fy))", `x = f − d/2 + tf/2 = ${nf(r.x, 1)} mm`, `${nf(r.tTen, 1)} mm`]] : []),
    ] })
    steps.push({ h: `${L("Baut angkur —", "Anchor bolts —")} ${gov.ld.id}`, rows: [
      ["Ase · futa", "π/4·(da − 0,9382·p)² · min(fu, 1,9fy, 860)", `M${I.da}`, `${nf(a.Ase, 0)} mm² · ${nf(a.futa, 0)} MPa`],
      ["φNsa", "0,75·Ase·futa", "", F(a.phiNsa)],
      ["hef", a.hefRed ? L("≥ 3 tepi < 1,5hef → maks(ca,maks/1,5, s/3)", "≥ 3 edges < 1.5hef → max(ca,max/1.5, s/3)") : L("tanpa reduksi", "no reduction"), `${nf(I.hef, 0)} mm`, `${nf(a.hefT, 0)} mm`],
      ["Nb", a.hefT >= 280 ? "3,9·λ·√fc'·hef^(5/3)" : "10·λ·√fc'·hef^1,5", "", F(a.brk.Nb)],
      ["A_Nc / A_Nco", "(1,5hef dibatasi tepi) / 9·hef²", `${nf(a.brk.ANc, 0)} / ${nf(a.brk.ANco, 0)}`, nf(a.brk.ANc / a.brk.ANco, 3)],
      ["ψec · ψed · ψc", "1/(1 + e'N/1,5hef) · 0,7 + 0,3·ca,min/1,5hef · 1,0/1,25", `ca,min ${nf(a.brk.camin, 0)} mm`, `${sk(a.brk.psiEc ?? 1)} · ${sk(a.brk.psiEd)} · ${sk(a.brk.psiC)}`],
      ["φNcbg", "φ·A_Nc/A_Nco·ψ·Nb", `φ ${nf(a.phiN, 2)}`, F(a.phiN * a.brk.N)],
      ["φNpn", "0,70·8·Abrg·fc'·ψc,P", `Abrg ${nf(a.Abrg, 0)} mm²`, F(a.phiNpn)],
      ["φVsa", `0,65·0,6·Ase·futa${I.tg > 0 ? "·0,8" : ""}`, "", F(a.phiVsa)],
      ["Vb", "min(0,6·(le/da)^0,2·√da·√fc'·ca1^1,5, 3,7·√fc'·ca1^1,5)", `ca1 ${nf(a.c1, 0)} · le ${nf(a.le, 0)}`, F(a.Vb)],
      ["φVcbg", "φ·A_Vc/A_Vco·ψed·ψc·ψh·Vb", `${nf(a.AVc, 0)}/${nf(a.AVco, 0)} · ${sk(a.psiEdV)} · ${sk(a.psiCV)} · ${sk(a.psiHV)}`, F(a.phiV * a.Vcbg)],
      ["φVcpg", "0,70·kcp·Ncpg", `kcp ${a.kcp}`, F(0.70 * a.Vcpg)],
      [L("Interaksi", "Interaction"), "N/φN + V/φV ≤ 1,2", `${sk(a.rn)} + ${sk(a.rv)}`, nf(a.inter, 3)],
    ] })
    drawings.push({ make: (md) => bpPlan(I, col, G, r, a, P0(md)), cap: `${L("Gambar 1 — Denah pelat dasar, angkur & proyeksi jebol beton —", "Figure 1 — Base plate plan, anchors & breakout projection —")} ${gov.ld.id}` })
    drawings.push({ make: (md) => bpElev(I, col, G, r, P0(md)), cap: `${L("Gambar 2 — Tampak: tekanan tumpu Y & tarik angkur —", "Figure 2 — Elevation: bearing Y & anchor tension —")} ${gov.ld.id}` })
    drawings.push(fig3d(() => bp3d(I, col, G), `${L("Gambar", "Figure")} 3 — ${L("Model 3D pelat dasar, kolom, grout, pedestal & baut angkur", "3D model of base plate, column, grout, pedestal & anchor bolts")}`, { id: "bp3d", tab: "3D" }))
    notes.push(L("Pelat dasar mengikuti AISC Design Guide 1 (2nd ed.) LRFD: eksentrisitas kecil (e ≤ e_crit) → tekanan merata pada Y = N − 2e tanpa tarik angkur; eksentrisitas besar → blok tekan Y pada φfp,maks dan tarik angkur Tu = qmaks·Y − Pu. Tebal pelat dari kantilever l = maks(m, n, λn') dengan λ = 1 (konservatif).", "Base plate per AISC Design Guide 1 (2nd ed.) LRFD: small eccentricity (e ≤ e_crit) → uniform bearing over Y = N − 2e with no anchor tension; large eccentricity → bearing block Y at φfp,max and anchor tension Tu = qmax·Y − Pu. Plate thickness from cantilever l = max(m, n, λn') with λ = 1 (conservative)."),
      L("Baut angkur cor di tempat ACI 318-19 Bab 17 (= SNI 2847:2019 Ps. 17): baja daktail φ 0,75/0,65, beton kondisi B φ 0,70 (A: 0,75). Jebol geser memakai baris depan menerima seluruh geser (lubang pelat dasar biasanya diperbesar — R17.7.2.1b kasus 1); geser baja dibagi ke semua angkur dengan ring pelat yang dilas. Pryout dari jebol tarik seluruh kelompok.", "Cast-in anchors per ACI 318-19 Ch. 17: ductile steel φ 0.75/0.65, concrete condition B φ 0.70 (A: 0.75). Shear breakout assumes the front row takes all shear (oversized base-plate holes — R17.7.2.1b case 1); steel shear is shared by all anchors with welded plate washers. Pryout uses the whole-group tension breakout."),
      L("Tulangan angkur (anchor reinforcement) yang dapat menggantikan kuat jebol beton tidak dihitung di sini; bila dipakai, rencanakan sesuai §17.5.2.1. Las kolom ke pelat dasar dihitung di jenis 'Kelompok las sudut'.", "Anchor reinforcement that may replace concrete breakout strength is not computed here; if used, design it per §17.5.2.1. Design the column-to-plate weld with the 'Fillet weld group' type."))
    const kgP = I.N * I.B * I.tp * 7.85e-6, Lr = (I.hef + I.tg + I.tp + 2.5 * I.da + 50) / 1000
    mto.add("steel", `${L("Pelat dasar", "Base plate")} ${(STEEL[s.pg] || STEEL.BJ41).nm}`, `${nf(I.N, 0)} × ${nf(I.B, 0)} × ${nf(I.tp, 0)} mm`, kgP, "kg", { n: 1 })
    mto.add("bolt", `${L("Baut angkur", "Anchor bolts")} M${I.da} ${(ANCHOR[I.grade] || {}).nm || ""}`, `${G.anchors.length} set × ${nf(Lr, 2)} m (${L("+ mur, ring", "+ nuts, washers")})`, barKgM(I.da) * Lr * G.anchors.length, "kg", { n: G.anchors.length })
    if (I.tg > 0) mto.add("lean", L("Grout non-susut", "Non-shrink grout"), `(${nf(I.N + 50, 0)} × ${nf(I.B + 50, 0)}) × ${nf(I.tg, 0)} mm`, (I.N + 50) * (I.B + 50) * I.tg / 1e9, "m³")
  } else if (isW(s)) {
    const R = runWeld(s), { I, lines, W, gov } = R, r = gov.r
    checks = R.checks; govTxt = gov.ld.id
    metrics = [
      { lab: L("Panjang las Lw", "Weld length Lw"), val: dmm(W.Lw), d: uMM() === "mm" ? 0 : 1, unit: uMM() },
      { lab: L("Las sudut w / te", "Fillet w / te"), val: `${nf(I.w, 0)} / ${nf(r.te, 2)} mm` },
      { lab: L("Resultan f maks.", "Max resultant f"), val: Math.max(...R.res.map((x) => x.r.worst.fr)), d: 0, unit: "N/mm" },
      { lab: "φRw", val: r.phiRw, d: 0, unit: "N/mm" },
      { lab: L("Torsi bidang Mz (penentu)", "In-plane torsion Mz (governing)"), val: dM(r.Mz / 1e6), d: 2, unit: uM() },
      { lab: L("UR penentu", "Governing UR"), val: gov.ur, d: 2 },
    ]
    sub = `${L("Las sudut", "Fillet weld")} ${nf(I.w, 0)} mm · E${Math.round(I.Fexx / 6.895)}XX · Lw ${nf(W.Lw, 0)} mm · ${R.res.length} ${L("kombinasi", "combinations")}`
    kv.push({ title: L("Kelompok las", "Weld group"), rows: [[L("Konfigurasi", "Configuration"), s.wshape], [L("Panjang Lw", "Length Lw"), MM(W.Lw)], [L("Titik berat (xc, yc)", "Centroid (xc, yc)"), `${nf(W.xc, 1)}, ${nf(W.yc, 1)} mm`], ["Ix · Iy · Ip (mm³)", `${nf(W.Ix, 0)} · ${nf(W.Iy, 0)} · ${nf(W.Ip, 0)}`], [L("Logam dasar", "Base metal"), `t ${MM(I.tp)} · Fy ${nf(I.Fy, 0)} · Fu ${nf(I.Fu, 0)} MPa`]] })
    tables.push({ title: L("Ringkasan per kombinasi — kelompok las", "Summary per combination — weld group"), cols: [L("Kombinasi", "Combination"), `Px (${uF()})`, `Py (${uF()})`, `N (${uF()})`, `Mx (${uM()})`, `Mz (${uM()})`, "fx", "fy", "fz", "f (N/mm)", "φRw", "UR"],
      rows: R.res.map((x) => ({ cells: [x.ld.id, dF(x.ld.Px), dF(x.ld.Py), dF(x.ld.N), dM(x.ld.Mx), dM(x.r.Mz / 1e6), x.r.worst.fx, x.r.worst.fy, x.r.worst.fz, x.r.worst.fr, x.r.phiRw, x.ur], cls: x.ur > 1 ? "bad" : "" })), dec: [null, 1, 1, 1, 2, 2, 0, 0, 0, 0, 0, 2], align: ["l", "r", "r", "r", "r", "r", "r", "r", "r", "r", "r", "r"] })
    const wv = r.worst
    steps.push({ h: `${L("Kelompok las (garis, metode elastis) —", "Weld group (lines, elastic method) —")} ${gov.ld.id}`, rows: [
      ["Lw", "Σ L", "", `${nf(W.Lw, 1)} mm`], [L("Titik berat", "Centroid"), "Σ x·dL / Lw", "", `(${nf(W.xc, 1)}, ${nf(W.yc, 1)}) mm`],
      ["Ip", "Ix + Iy = Σ(y² + x²)·dL", `${nf(W.Ix, 0)} + ${nf(W.Iy, 0)}`, `${nf(W.Ip, 0)} mm³`],
      ["Mz", "Py·(ex − xc) − Px·(ey − yc)", `${nf(gov.ld.Py, 1)}·(${nf(I.ex, 0)} − ${nf(W.xc, 1)}) − ${nf(gov.ld.Px, 1)}·(${nf(I.ey, 0)} − ${nf(W.yc, 1)})`, Mm(r.Mz / 1e6)],
      ["fx", "Px/Lw − Mz·y/Ip", `y = ${nf(wv.y, 1)} mm`, `${nf(wv.fx, 1)} N/mm`], ["fy", "Py/Lw + Mz·x/Ip", `x = ${nf(wv.x, 1)} mm`, `${nf(wv.fy, 1)} N/mm`],
      ["fz", "N/Lw + Mx·y/Ix", "", `${nf(wv.fz, 1)} N/mm`], ["f", "√(fx² + fy² + fz²)", "", `${nf(wv.fr, 1)} N/mm`],
      ["φRw", "0,75·0,6·FEXX·0,707·w", `0,75·0,6·${nf(I.Fexx, 0)}·0,707·${nf(I.w, 0)}`, `${nf(r.phiRw, 1)} N/mm`],
      ["φRbm", "min(1,0·0,6·Fy·t, 0,75·0,6·Fu·t)", `t ${nf(I.tp, 0)} mm`, `${nf(r.phiBm, 1)} N/mm`],
    ] })
    drawings.push({ make: (md) => weldDraw(I, lines, r, P0(md)), cap: `${L("Gambar 1 — Kelompok las: titik berat, beban & titik kritis —", "Figure 1 — Weld group: centroid, load & critical point —")} ${gov.ld.id}` })
    drawings.push(fig3d(() => weld3d(I, lines), `${L("Gambar", "Figure")} 2 — ${L("Model 3D sambungan las", "3D model of the welded connection")}`, { id: "wd3d", tab: "3D" }))
    notes.push(L("Metode elastis (AISC Manual Bag. 8): las dianggap garis dengan tebal satuan; gaya per satuan panjang dari geser langsung + torsi bidang (Mz·r/Ip) + gaya keluar bidang (N/Lw + Mx·y/Ix). Kekuatan arah (1 + 0,5·sin^1,5 θ) tidak dipakai — konservatif.", "Elastic method (AISC Manual Part 8): welds treated as lines of unit width; force per unit length from direct shear + in-plane torsion (Mz·r/Ip) + out-of-plane force (N/Lw + Mx·y/Ix). The directional strength increase (1 + 0.5·sin^1.5 θ) is not used — conservative."),
      L("Logam dasar diperiksa per satuan panjang las pada bagian tertipis t; untuk las dua sisi pada satu pelat, gaya kedua las bekerja pada pelat yang sama — periksa juga pelat itu sendiri.", "Base metal is checked per unit weld length on the thinner part t; for welds on both faces of one plate both welds load the same plate — check the plate itself too."))
    mto.add("weld", `${L("Las sudut", "Fillet weld")} ${nf(I.w, 0)} mm E${Math.round(I.Fexx / 6.895)}XX`, L("panjang total", "total length"), W.Lw / 1000, "m")
  } else {
    const R = runBolt(s), { I, Ly, gov } = R, r = gov.r
    checks = R.checks; govTxt = gov.ld.id
    metrics = [
      { lab: L("Baut", "Bolts"), val: `${Ly.bolts.length} × M${I.bd} (${I.nr}×${I.nc})` },
      { lab: L("Gaya baut kritis", "Critical bolt force"), val: dF(Math.max(...R.res.map((x) => x.r.crit.r)) / 1e3), d: 1, unit: uF() },
      { lab: "φRnv", val: dF(r.phiRnv / 1e3), d: 1, unit: uF() },
      { lab: L("Tumpu φRn (kritis)", "Bearing φRn (critical)"), val: dF(r.critBr.phiRbr / 1e3), d: 1, unit: uF() },
      { lab: L("Pelat", "Plate"), val: `${nf(dmm(Ly.Wp), 0)} × ${nf(dmm(Ly.Hp), 0)} × ${nf(dmm(I.tp), uMM() === "mm" ? 0 : 2)} ${uMM()}` },
      { lab: L("UR penentu", "Governing UR"), val: gov.ur, d: 2 },
    ]
    sub = `${Ly.bolts.length} × M${I.bd} ${R.g.nm} (${I.thr}) · ${I.slip ? "slip-critical" : L("tumpu", "bearing-type")} · ${L("pelat", "plate")} t ${nf(I.tp, 0)} mm · ${R.res.length} ${L("kombinasi", "combinations")}`
    kv.push({ title: L("Baut & pelat", "Bolts & plate"), rows: [[L("Mutu baut", "Bolt grade"), R.g.nm], ["Fnt · Fnv", `${nf(R.g.Fnt, 0)} · ${nf(I.thr === "X" ? R.g.FnvX : R.g.FnvN, 0)} MPa`], [L("Lubang standar", "Standard hole"), `${nf(holeStd(I.bd), 0)} mm`], [L("Pola", "Pattern"), `${I.nr} × ${I.nc} · p ${MM(I.p)} · g ${MM(I.g)}`], [L("Tepi Lev · Leh", "Edges Lev · Leh"), `${MM(I.Lev)} · ${MM(I.Leh)}`], [L("Pelat", "Plate"), `t ${MM(I.tp)} · Fy ${nf(I.Fy, 0)} · Fu ${nf(I.Fu, 0)} MPa`], ["ex", MM(I.ex)]] })
    tables.push({ title: L("Ringkasan per kombinasi — kelompok baut", "Summary per combination — bolt group"), cols: [L("Kombinasi", "Combination"), `Vy (${uF()})`, `Vx (${uF()})`, `T (${uF()})`, `rv ${L("kritis", "crit.")} (${uF()})`, `φRnv (${uF()})`, `${L("tumpu", "bearing")} φRn (${uF()})`, `rt (${uF()})`, "UR"],
      rows: R.res.map((x) => ({ cells: [x.ld.id, dF(x.ld.Vy), dF(x.ld.Vx), dF(x.ld.T), dF(x.r.crit.r / 1e3), dF(x.r.phiRnv / 1e3), dF(x.r.critBr.phiRbr / 1e3), dF(x.r.tu / 1e3), x.ur], cls: x.ur > 1 ? "bad" : "" })), dec: [null, 1, 1, 1, 2, 2, 2, 2, 2], align: ["l", "r", "r", "r", "r", "r", "r", "r", "r"] })
    tables.push({ title: `${L("Gaya per baut —", "Force per bolt —")} ${gov.ld.id}`, cols: [L("Baut", "Bolt"), "x (mm)", "y (mm)", `rx (${uF()})`, `ry (${uF()})`, `r (${uF()})`, "lc (mm)", `φRn ${L("tumpu", "bearing")} (${uF()})`],
      rows: r.per.map((b) => ({ cells: [`B${b.i + 1}.${b.j + 1}`, b.x, b.y, dF(b.rx / 1e3), dF(b.ry / 1e3), dF(b.r / 1e3), b.lc, dF(b.phiRbr / 1e3)], cls: b === r.crit ? "bad" : "" })), dec: [null, 1, 1, 2, 2, 2, 1, 1], align: ["l", "r", "r", "r", "r", "r", "r", "r"] })
    const c = r.crit
    steps.push({ h: `${L("Kelompok baut (elastis) —", "Bolt group (elastic) —")} ${gov.ld.id}`, rows: [
      ["Σr²", "Σ(x² + y²)", `${Ly.bolts.length} ${L("baut", "bolts")}`, `${nf(r.J, 0)} mm²`], ["Mz", "Vy·ex", `${nf(gov.ld.Vy, 1)}·${nf(I.ex, 0)}`, Mm(r.Mz / 1e6)],
      ["rx", "Vx/n + Mz·y/Σr²", `y = ${nf(c.y, 1)} mm`, F(c.rx / 1e3, 2)], ["ry", "−Vy/n − Mz·x/Σr²", `x = ${nf(c.x, 1)} mm`, F(c.ry / 1e3, 2)], ["rv", "√(rx² + ry²)", "", F(c.r / 1e3, 2)],
      ["φRnv", "0,75·Fnv·Ab·ns", `0,75·${nf(r.Fnv, 0)}·${nf(r.Ab, 0)}·${I.ns}`, F(r.phiRnv / 1e3, 2)],
      ["lc", L("jarak bersih searah gaya ke lubang/tepi", "clear distance along the force to hole/edge"), `dh ${nf(r.dh, 0)} mm`, `${nf(r.critBr.lc, 1)} mm`],
      [L("φRn tumpu", "φRn bearing"), "0,75·min(1,2·lc·t·Fu, 2,4·d·t·Fu)", `t ${nf(I.tp, 0)} · Fu ${nf(I.Fu, 0)}`, F(r.critBr.phiRbr / 1e3, 2)],
      ...(r.tu > 0 ? [["F'nt", "1,3·Fnt − Fnt/(φ·Fnv)·frv ≤ Fnt", `frv = ${nf(r.frv, 1)} MPa`, `${nf(r.Fnt2, 0)} MPa`]] : []),
      ...(I.slip ? [["φRn slip", "1,0·μ·1,13·hf·Tb·ns·ksc", `μ ${nf(I.mu, 2)} · Tb ${nf(r.Tb / 1e3, 0)} kN`, F(r.phiRs / 1e3, 2)]] : []),
      [L("Geser blok", "Block shear"), "0,75·min(0,6Fu·Anv + Ubs·Fu·Ant, 0,6Fy·Agv + Ubs·Fu·Ant)", `Agv ${nf(r.Agv_b, 0)} · Anv ${nf(r.Anv_b, 0)} · Ant ${nf(r.Ant_b, 0)}`, F(r.phiRbs / 1e3, 1)],
    ] })
    drawings.push({ make: (md) => boltDraw(I, Ly, r, P0(md)), cap: `${L("Gambar 1 — Kelompok baut: gaya tiap baut & jalur geser blok —", "Figure 1 — Bolt group: force per bolt & block-shear path —")} ${gov.ld.id}` })
    drawings.push(fig3d(() => bolt3d(I, Ly), `${L("Gambar", "Figure")} 2 — ${L("Model 3D sambungan baut", "3D model of the bolted connection")}`, { id: "bt3d", tab: "3D" }))
    notes.push(L("Metode elastis (AISC Manual Bag. 7) — konservatif dibanding metode pusat rotasi sesaat (IC). Tumpu memakai deformasi lubang diperhitungkan (1,2·lc·t·Fu ≤ 2,4·d·t·Fu) dengan lc searah gaya baut kritis. Gaya ungkit (prying) pada sambungan tarik tidak dihitung.", "Elastic method (AISC Manual Part 7) — conservative versus the instantaneous centre (IC) method. Bearing considers hole deformation (1.2·lc·t·Fu ≤ 2.4·d·t·Fu) with lc along the critical bolt force. Prying in tension connections is not computed."),
      L("Pelat tersambung: leleh/putus geser, geser blok (bidang geser sepanjang kolom baut tepi, bidang tarik ke tepi datar), dan lentur akibat eksentrisitas Vy·ex. Periksa juga elemen tumpuan (badan balok/gusset) dengan cara yang sama.", "Connected plate: shear yield/rupture, block shear (shear plane along the edge bolt column, tension plane to the horizontal edge) and flexure from Vy·ex. Check the supporting element (beam web/gusset) the same way."))
    mto.add("bolt", `${L("Baut", "Bolts")} M${I.bd} ${R.g.nm}`, `${Ly.bolts.length} set (${L("baut + mur + ring", "bolt + nut + washer")})`, Ly.bolts.length, L("set", "sets"), { n: Ly.bolts.length })
    mto.add("steel", `${L("Pelat sambung", "Connection plate")} ${(STEEL[s.bpg] || STEEL.BJ41).nm}`, `${nf(Ly.Wp, 0)} × ${nf(Ly.Hp, 0)} × ${nf(I.tp, 0)} mm`, Ly.Wp * Ly.Hp * I.tp * 7.85e-6, "kg", { n: 1 })
  }
  const bad = checks.filter((c) => !c.ok && !c.info).length
  const ttl = { base: L("Pelat Dasar & Baut Angkur", "Base Plate & Anchor Bolts"), weld: L("Kelompok Las Sudut", "Fillet Weld Group"), bolt: L("Kelompok Baut", "Bolt Group") }[s.ctype] || ""
  return { mto, title: `${L("Sambungan Baja", "Steel Connection")} — ${ttl}`, file: `Sambungan_${s.ctype}`, sub: `${sub} · ${bad ? `${bad} ${L("pemeriksaan tidak OK", "checks not OK")}` : L("semua OK", "all OK")}`,
    refs: codes, metrics, checks, kv, tables, notes, drawings, cases: {}, combos: [], steps, govTxt }
}
