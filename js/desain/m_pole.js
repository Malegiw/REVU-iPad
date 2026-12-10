// Modul halaman: Pondasi Power Pole — tiang pipa baja atau helical langsung di bawah pole (pole dilas ke stub tiang), beban dari kawat (jarak span,
// sudut, dead-end, kawat putus/satu sisi), angin ASCE 7, guy wire (Type C/D/TP; Type A tanpa guy) dan tiang angkur guy (pipa atau helical).
import { L, nf, toDisp, uName, expandCombos, qz, kdF } from "./core.js"
import { GRADES, pipeCapacity, E_STEEL } from "./steel.js"
import { axialPipe, axialHelical } from "./pile.js"
import { pileAxial, pileLayers, AXIAL_METHOD, fillName, typeName } from "./soil.js"
import { el, layersEditor, loadsEditor, addUserLoads } from "./ui.js"
import { palette } from "./draw.js"
import { skPileSection } from "./sketch.js"
import { soilFields, soilBadge } from "./deep.js"
import { WIRES, GUY_WIRES, wireOf, guyOf, applyPreset, poleH, wireSets, spans, poleCases, guyGeom, pileModel, analyzePole, stubCases, poleReact, toGround, TF, FT, KG } from "./pole.js"
import { skPole, skSpan, skGuy, skPoleSoil, poleElevation, polePlan } from "./pole_draw.js"
import { mtoBag, pileMto, steelMember, weldMto, pipeKgM, MTO_NOTE } from "./mto.js"
import { poleSuggest } from "./saran.js"
import { fig3d } from "./view3d.js"
import { pole3d } from "./model3d.js"

export const id = "pole"
export const icon = "pole"
export const title = () => L("Pondasi Power Pole (Tiang & Guy)", "Power Pole Foundation (Pile & Guy)")
export const blurb = () => L("Pole distribusi Type A/C/D/TP: beban kawat dari jarak span, sudut & dead-end, angin, guy wire; tiang pipa baja atau helical (aksial, Broms + Winkler, AISC) dan angkur guy.", "Distribution poles Type A/C/D/TP: wire loads from spans, line angle & dead-ends, wind, guy wires; steel pipe or helical pile (axial, Broms + Winkler, AISC) and guy anchors.")
export const codes = "ASCE 7-22 · ASCE 74 · NESC 2023 · RUS 1724E-200 · SNI 8460:2017 · API RP 2GEO · ICC-ES AC358 · AISC 360-16"

export function defaults() {
  return applyPreset({
    soilSrc: "project", soilPt: "", soilOwn: null, ameth: "api",
    ptype: "A", Lv: 0, spanMax: 100, theta: 3,
    nPh: 3, wPh: "linnet", tPh: 15, phD: 18.31, phW: 0.6887, phR: 62.7, sw: true, wSw: "ehs516", tSw: 15, swD: 7.94, swW: 0.305, swR: 49.8,
    Gw: 0.9, Cfw: 1.0, Cfp: 0.9, Gs: 0.85, dR: 114.3, zR: 9.75, wR: 25,
    beta: 45, gWire: "ehs12", gRbs: 119.7, Tpre: 10, fsG: 2.0,
    aType: "pipe", aE: 1.5 * FT, aDs: 88.9, aTs: 7.6, aHel: [250, 300, 350], aZ: 6, aRatio: 3, aKt: 30, aT: 0,
    type: "pipe", grade: "A252_2", Fy: 241, ca: 1, open: true, wType: "cjp", wE: 6, wS: 8, FEXX: 483,
    ds: 219.1, ts: 8.18, helices: [350, 400, 450], zTip: 9, ratio: 3, Kt: 10, T: 0, plateCap: 0, shaft: false,
    layers: [{ h: 4, type: "clay", g: 16, cu: 15, phi: 0, nh: 0 }, { h: 8, type: "clay", g: 17, cu: 35, phi: 0, nh: 0 }, { h: 20, type: "sand", g: 19, cu: 0, phi: 32, nh: 0 }], gwt: 1,
    fsC: 2.5, fsT: 3.0, fsL: 2.5, fsTa: 2.0, yAllow: 25, thAllow: 1.0, tempFac: 1, minQa: 5 * TF, minEmb: 40 * FT,
    lsrc: "calc", rRef: "ground", loads: [],
  }, "A")
}
const gradeOpts = () => ({ ...Object.fromEntries(Object.entries(GRADES).map(([k, g]) => [k, `${g.nm} (Fy ${g.fy})`])), custom: L("Lainnya (isi Fy)", "Other (enter Fy)") })
const wireOpts = () => ({ ...Object.fromEntries(Object.entries(WIRES).map(([k, w]) => [k, `${w.nm} · Ø${nf(w.d, 1)} · RTS ${nf(toDisp("F", w.rts), 1)} ${uName("F")}`])), custom: L("Lainnya (isi d, w, RTS)", "Other (enter d, w, RTS)") })
const guyOpts = () => ({ ...Object.fromEntries(Object.entries(GUY_WIRES).map(([k, w]) => [k, `${w.nm} · RBS ${nf(toDisp("F", w.rbs), 1)} ${uName("F")}`])), custom: L("Lainnya (isi RBS)", "Other (enter RBS)") })
const POLE_LOADS = () => ({ D: L("D — berat (pole, kawat, peralatan)", "D — weight (pole, wires, equipment)"), Do: L("Do — tegangan kawat (sudut / dead-end)", "Do — wire tension (angle / dead-end)"),
  Wx: L("Wx — angin transversal (X)", "Wx — transverse wind (X)"), Wy: L("Wy — angin longitudinal (Y)", "Wy — longitudinal wind (Y)"), Ex: L("Ex — gempa arah X", "Ex — seismic X"), Ey: L("Ey — gempa arah Y", "Ey — seismic Y") })
export const PTYPES = () => ({ A: L("Type A — tangen", "Type A — tangent"), C: L("Type C — sudut, 2 cross-arm", "Type C — angle, 2 cross-arms"), D: L("Type D — dead-end", "Type D — dead-end"), TP: L("Type D + TP (terminasi)", "Type D + TP (termination)") })

// ---------------------------------------------------------------- reaksi beban: otomatis (kawat & angin) atau manual (reaksi pole)
// lastWind: data angin dari perhitungan terakhir halaman ini (untuk tombol "isi dari hasil otomatis")
let lastWind = null
const W0 = { V: 32, exp: "C", Kzt: 1, Kd: 0.95, G: 0.85 }
export const LSRC = () => ({ calc: L("Otomatis (kawat, span & angin)", "Automatic (wires, spans & wind)"), both: L("Otomatis + beban tambahan manual", "Automatic + manual additional loads"), react: L("Manual (input reaksi pole)", "Manual (pole reaction input)") })
// baris input manual dari hasil hitung otomatis (kasus D, Do, Wx, Wy) di muka tanah atau di dasar pole
export function autoRows(st, w, ref) {
  const R = poleReact(poleCases(st, w || W0), st.hs, ref)
  return ["D", "Do", "Wx", "Wy"].filter((k) => R[k].some((x) => Math.abs(x) > 1e-9)).map((k) => { const v = R[k]; return { k, ped: 0, P: v[0], Vx: v[1], Vy: v[2], Mx: v[3], My: v[4] } })
}
function copyAuto(st, oc) {
  const box = el("div", "pj-row pj-soilbar"), has = (st.loads || []).length > 0
  const lab0 = has ? L("⧉ Timpa dengan hasil hitung otomatis", "⧉ Overwrite with automatic results") : L("⧉ Isi dari hasil hitung otomatis", "⧉ Fill from automatic results")
  const b = el("button", "dz-add ghost", lab0); b.type = "button"
  let armed = 0
  b.onclick = () => {
    if (has && !armed) { armed = setTimeout(() => { armed = 0; b.classList.remove("warn"); b.textContent = lab0 }, 3500); b.classList.add("warn"); b.textContent = L("Ketuk lagi: timpa input manual", "Tap again: overwrite manual input"); return }
    clearTimeout(armed); armed = 0
    st.loads = autoRows(st, lastWind, st.rRef === "base" ? "base" : "ground"); oc(true)
  }
  box.append(b, el("span", "hint pj-soilinfo", L("Berat, tegangan kawat & angin hasil hitung app menjadi titik awal — ubah sesuai reaksi dari perhitungan pole/vendor.", "The app's weight, wire tension & wind results become the starting point — edit them to the reactions from the pole/vendor calculation.")))
  return box
}

// info tegangan & andongan kawat (diperbarui saat %RTS diubah)
function wireInfo(st) {
  const sp = spans(st), p = el("p", "dz-note")
  p.textContent = wireSets(st).map((w) => `${w.lab}: T = ${nf(w.pct, 0)}% × ${nf(toDisp("F", w.w.rts), 1)} = ${nf(toDisp("F", w.T), 2)} ${uName("F")} · ${L("andongan", "sag")} ≈ ${nf(w.w.w * KG * sp.Lmax ** 2 / (8 * w.T), 2)} m @ ${nf(sp.Lmax, 0)} m`).join(" · ")
  return p
}

export function form(s) {
  const pipe = (x) => x.type === "pipe", hel = (x) => x.type === "helical", notDead = (x) => x.fn !== "deadend"
  const guyOn = (x) => x.gType && x.gType !== "none", aPipe = (x) => guyOn(x) && x.aType !== "helical", aHel = (x) => guyOn(x) && x.aType === "helical"
  const setGrade = (st, v) => { if (GRADES[v]) st.Fy = GRADES[v].fy }
  return [
    { id: "pole", sketch: skPole, icon: "⚡", t: L("Tipe pole & geometri", "Pole type & geometry"), badge: `${s.ptype ? "TYPE " + s.ptype + " · " : ""}H ${nf(poleH(s), 2)} m`,
      note: L("Preset dari gambar standar UBI & Sikladi 13,8 kV (A: tangen tanpa guy, sudut ≤ 3° · C: sudut double cross-arm, 2 guy · D: dead-end, 1 guy · TP: dead-end + terminasi kabel & riser). Semua isian dapat diubah. z diukur dari muka tanah (as jalan / finish grade).",
        "Presets from the UBI & Sikladi 13.8 kV standard drawings (A: tangent, no guy, angle ≤ 3° · C: angle, double cross-arm, 2 guys · D: dead-end, 1 guy · TP: dead-end + cable termination & riser). All inputs can be changed. z is measured from grade (road centre / finish grade)."), fields: [
      { k: "ptype", type: "seg", lab: L("Tipe pole (isi preset gambar)", "Pole type (load drawing preset)"), opts: PTYPES(), wide: true, on: (st, v) => applyPreset(st, v) },
      { k: "fn", type: "seg", lab: L("Fungsi pole", "Pole function"), opts: { tangent: L("Tangen", "Tangent"), angle: L("Sudut", "Angle"), deadend: "Dead-end" }, wide: true },
      { k: "theta", lab: L("Sudut lintasan θ (deviasi)", "Line angle θ (deviation)"), u: "°", lo: 0, hi: 120, show: notDead, struct: true },
      { k: "hs", lab: L("Kepala tiang (stub) di atas tanah hs", "Pile head (stub) above grade hs"), u: "m", lo: 0, hi: 8, struct: true,
        help: L("Gambar: 8'-6\" = 2,59 m dari as jalan / finish grade sampai las butt. Tinggi total H = hs + panjang pole — bila hs diubah dan H tetap, sesuaikan panjang pole.", "Drawing: 8'-6\" = 2.59 m from road centre / finish grade to the butt weld. Total height H = hs + pole length — if hs changes with H kept, adjust the pole length.") },
      { k: "Lpole", lab: L("Panjang pole (di atas stub)", "Pole length (above stub)"), u: "m", lo: 3, hi: 40, struct: true },
      { k: "Dp", lab: L("Diameter luar pole Dp", "Pole outer diameter Dp"), u: "mm", lo: 60, hi: 1500 },
      { k: "tp", lab: L("Tebal pole tp", "Pole wall tp"), u: "mm", lo: 3, hi: 40 },
      { k: "zPh", lab: L("Tinggi konduktor / cross-arm zPh", "Conductor / cross-arm height zPh"), u: "m", lo: 2, hi: 60, struct: true },
      { k: "grade", type: "sel", lab: L("Mutu baja pole & tiang", "Pole & pile steel grade"), opts: gradeOpts(), on: setGrade, help: L("Catatan gambar: min. ASTM A252 atau setara.", "Drawing note: min. ASTM A252 or equivalent.") },
      { k: "Fy", lab: "Fy", u: "MPa", lo: 200, hi: 700, struct: true },
      { k: "ca", lab: L("Korosi (dikurangi dari t)", "Corrosion (deducted from t)"), u: "mm", lo: 0, hi: 6 },
      { type: "hr", lab: L("Las sambungan pole – kepala tiang", "Pole – pile head weld") },
      { k: "wType", type: "seg", lab: L("Jenis las", "Weld type"), opts: { cjp: L("Tumpul penuh CJP (butt, RT/UT)", "CJP butt (RT/UT)"), pjp: L("Tumpul sebagian PJP", "PJP groove"), fillet: L("Las sudut keliling", "All-round fillet") }, wide: true,
        help: L("Gambar: butt weld, semua las diperiksa radiografi / UT (catatan no. 22) → CJP. Las sudut untuk pole di atas pelat penutup / selongsong.", "Drawing: butt weld, all welds inspected by radiography / UT (note 22) → CJP. Fillet for a pole on a cap plate / sleeve.") },
      { k: "wE", lab: L("Throat efektif PJP E", "PJP effective throat E"), u: "mm", lo: 2, hi: 40, show: (x) => x.wType === "pjp" },
      { k: "wS", lab: L("Ukuran las sudut w", "Fillet weld size w"), u: "mm", lo: 3, hi: 30, show: (x) => x.wType === "fillet" },
      { k: "FEXX", lab: L("Kuat tarik elektroda FEXX", "Electrode strength FEXX"), u: "MPa", lo: 400, hi: 700, show: (x) => x.wType !== "cjp", help: L("E70XX = 483 MPa (E7018).", "E70XX = 483 MPa (E7018).") },
      { k: "Wtop", lab: L("Berat cross-arm, isolator & peralatan kepala", "Cross-arm, insulator & head equipment weight"), u: "F", lo: 0, hi: 200 },
      { k: "Wacc", lab: L("Berat aksesoris pole (step, cap, klem)", "Pole accessories weight (steps, cap, clamps)"), u: "F", lo: 0, hi: 50 },
      { k: "CfAx", lab: L("Cf·A peralatan kepala arah X", "Head equipment Cf·A, X direction"), u: "m²", lo: 0, hi: 20, help: L("Luas proyeksi × Cf cross-arm, isolator, cut-out, LA, terminasi.", "Projected area × Cf of cross-arm, insulators, cut-outs, LA, terminations.") },
      { k: "CfAy", lab: L("Cf·A peralatan kepala arah Y", "Head equipment Cf·A, Y direction"), u: "m²", lo: 0, hi: 20 },
      { type: "hr", lab: L("Riser kabel (pole TP)", "Cable riser (TP pole)") },
      { k: "nR", lab: L("Jumlah conduit riser (0 = tanpa)", "Riser conduits (0 = none)"), u: "", lo: 0, hi: 6, struct: true },
      { k: "dR", lab: L("Diameter conduit riser", "Riser conduit diameter"), u: "mm", lo: 20, hi: 300, show: (x) => x.nR > 0 },
      { k: "zR", lab: L("Tinggi riser dari tanah", "Riser height above grade"), u: "m", lo: 0.5, hi: 40, show: (x) => x.nR > 0 },
      { k: "wR", lab: L("Berat conduit + kabel per conduit", "Conduit + cable weight per conduit"), u: "kg/m", lo: 0, hi: 200, show: (x) => x.nR > 0 },
    ] },
    { id: "loads", icon: "⬇️", t: L("Reaksi beban pole: otomatis atau manual", "Pole load reactions: automatic or manual"), badge: s.lsrc === "react" ? "MANUAL" : s.lsrc === "both" ? L("OTOMATIS + MANUAL", "AUTO + MANUAL") : L("OTOMATIS", "AUTOMATIC"),
      note: s.lsrc === "react" ? L("<b>Manual:</b> isi reaksi pole per kasus dasar — D = berat · Do = tegangan kawat · Wx/Wy = angin (ultimit ASCE 7; kombinasi ASD memakai 0,6W) · Ex/Ey = gempa. Mx = momen dari gaya arah Y (ΣVy·z), My = dari gaya arah X. Data kawat & span di bawah tidak dipakai. Guy (bila ada) tetap dihitung dari momen yang diisi. Kasus kawat putus hanya tersedia pada mode otomatis.",
        "<b>Manual:</b> enter the pole reactions per basic case — D = weight · Do = wire tension · Wx/Wy = wind (ASCE 7 ultimate; ASD combinations use 0.6W) · Ex/Ey = seismic. Mx = moment from Y forces (ΣVy·z), My = from X forces. The wire & span data below are not used. Guys (if any) are still solved from the entered moments. The broken-wire case is only available in automatic mode.")
        : s.lsrc === "both" ? L("<b>Otomatis + tambahan:</b> beban dari kawat, span, sudut & angin dihitung app, lalu baris di bawah <i>ditambahkan</i> (mis. peralatan tambahan, kabel lain).", "<b>Automatic + additional:</b> loads from wires, spans, angle & wind are computed by the app, then the rows below are <i>added</i> (e.g. extra equipment, other cables).")
        : L("<b>Otomatis:</b> reaksi dihitung dari berat pole & peralatan, tegangan kawat (span, sudut, dead-end) dan angin — tidak perlu data reaksi. Hasil per kasus ada di tabel <i>Kasus beban dasar di muka tanah</i>. Pilih <i>Manual</i> bila punya reaksi dari perhitungan pole/vendor.", "<b>Automatic:</b> reactions are computed from pole & equipment weight, wire tension (spans, angle, dead-end) and wind — no reaction data needed. Per-case results are in the <i>Basic load cases at ground line</i> table. Choose <i>Manual</i> when you have reactions from a pole/vendor calculation."), fields: [
      { k: "lsrc", type: "seg", lab: L("Sumber reaksi beban", "Load reaction source"), opts: LSRC(), wide: true },
      { k: "rRef", type: "seg", lab: L("Titik reaksi yang diinput", "Location of entered reactions"), opts: { ground: L("Muka tanah (z = 0)", "Ground line (z = 0)"), base: L("Dasar pole / puncak stub (z = hs)", "Pole base / top of stub (z = hs)") }, wide: true, show: (x) => x.lsrc !== "calc",
        help: L("Dasar pole: app memindahkan ke muka tanah (M + V·hs) dan menambah berat & angin stub.", "Pole base: the app moves them to the ground line (M + V·hs) and adds the stub weight & wind.") },
      { type: "custom", render: (st, oc) => copyAuto(st, oc), show: (x) => x.lsrc === "react" },
      { type: "loads", render: (st, oc) => loadsEditor(st, "loads", ["Pole"], oc, { defKey: "D", labels: POLE_LOADS() }), show: (x) => x.lsrc !== "calc" },
    ] },
    { id: "span", sketch: skSpan, icon: "📐", t: L("Kawat, jarak span & angin", "Wires, spans & wind"), badge: s.lsrc === "react" ? L("TIDAK DIPAKAI (MANUAL)", "NOT USED (MANUAL)") : `Lw ${nf(spans(s).Lw, 1)} m`,
      note: L("Beban kawat dari jarak span: span angin Lw = (L1 + L2)/2 (dead-end: L1/2), span berat Lv (0 = sama dengan Lw). Tegangan horizontal desain T = %RTS × RTS — ambil dari tabel sag-tension proyek (kondisi beban maksimum). Angin: V, eksposur, Kzt, Kd di kartu <b>Data proyek</b> di atas (ASCE 7, kecepatan ultimit → ASD × 0,6).",
        "Wire loads from spans: wind span Lw = (L1 + L2)/2 (dead-end: L1/2), weight span Lv (0 = same as Lw). Design horizontal tension T = %RTS × RTS — take it from the project sag-tension table (maximum loading). Wind: V, exposure, Kzt, Kd in the <b>Project data</b> card above (ASCE 7, ultimate speed → ASD × 0.6)."), fields: [
      { k: "L1", lab: L("Span belakang L1", "Back span L1"), u: "m", lo: 5, hi: 500, struct: true },
      { k: "L2", lab: L("Span depan L2", "Ahead span L2"), u: "m", lo: 5, hi: 500, show: notDead, struct: true },
      { k: "Lv", lab: L("Span berat Lv (0 = sama dengan span angin)", "Weight span Lv (0 = same as wind span)"), u: "m", lo: 0, hi: 800, struct: true },
      { k: "spanMax", lab: L("Span maks diizinkan (0 = tidak dicek)", "Max allowed span (0 = not checked)"), u: "m", lo: 0, hi: 1000, help: L("Catatan gambar (rawa): 100 m di atas tanah, 50 m melintasi jalan.", "Drawing note (swamp): 100 m above ground, 50 m above road.") },
      { type: "hr", lab: L("Konduktor fasa", "Phase conductors") },
      { k: "nPh", lab: L("Jumlah konduktor fasa", "Number of phase conductors"), u: "", lo: 0, hi: 12, struct: true },
      { k: "wPh", type: "sel", lab: L("Jenis konduktor", "Conductor type"), opts: wireOpts(), wide: true },
      { k: "phD", lab: L("Diameter konduktor d", "Conductor diameter d"), u: "mm", lo: 3, hi: 60, show: (x) => x.wPh === "custom", struct: true },
      { k: "phW", lab: L("Berat konduktor w", "Conductor weight w"), u: "kg/m", lo: 0.02, hi: 5, show: (x) => x.wPh === "custom", struct: true },
      { k: "phR", lab: L("Kuat putus RTS", "Rated tensile strength RTS"), u: "F", lo: 1, hi: 500, show: (x) => x.wPh === "custom", struct: true },
      { k: "tPh", lab: L("Tegangan desain konduktor T", "Conductor design tension T"), u: "% RTS", lo: 1, hi: 60, struct: true },
      { type: "hr", lab: L("Kawat static / tanah", "Static / ground wire") },
      { k: "sw", type: "chk", lab: L("Ada kawat static di puncak pole", "Static wire at the pole top") },
      { k: "wSw", type: "sel", lab: L("Jenis kawat static", "Static wire type"), opts: wireOpts(), wide: true, show: (x) => x.sw },
      { k: "swD", lab: L("Diameter kawat static", "Static wire diameter"), u: "mm", lo: 3, hi: 40, show: (x) => x.sw && x.wSw === "custom", struct: true },
      { k: "swW", lab: L("Berat kawat static", "Static wire weight"), u: "kg/m", lo: 0.02, hi: 5, show: (x) => x.sw && x.wSw === "custom", struct: true },
      { k: "swR", lab: L("Kuat putus kawat static", "Static wire breaking strength"), u: "F", lo: 1, hi: 500, show: (x) => x.sw && x.wSw === "custom", struct: true },
      { k: "tSw", lab: L("Tegangan desain kawat static", "Static wire design tension"), u: "% RTS", lo: 1, hi: 60, show: (x) => x.sw, struct: true },
      { k: "zSw", lab: L("Tinggi kawat static zSw", "Static wire height zSw"), u: "m", lo: 2, hi: 60, show: (x) => x.sw, struct: true },
      { type: "custom", render: (st) => wireInfo(st) },
      { type: "hr", lab: L("Angin & kasus tak seimbang", "Wind & unbalanced cases") },
      { k: "Gw", lab: L("Faktor gust kawat Gw", "Wire gust factor Gw"), u: "", lo: 0.5, hi: 1.3, help: L("ASCE 74: bergantung span & tinggi, ±0,85–0,95 untuk span 50–150 m.", "ASCE 74: depends on span & height, ≈0.85–0.95 for 50–150 m spans.") },
      { k: "Cfw", lab: L("Cf kawat", "Wire Cf"), u: "", lo: 0.8, hi: 1.5 },
      { k: "Cfp", lab: L("Cf pole (pipa + step)", "Pole Cf (pipe + steps)"), u: "", lo: 0.5, hi: 1.5, help: L("ASCE 7 Gbr. 29.4-1: bulat agak halus 0,7 · kasar 0,8 · sangat kasar (step pole) 0,9.", "ASCE 7 Fig. 29.4-1: moderately smooth 0.7 · rough 0.8 · very rough (pole steps) 0.9.") },
      { k: "Gs", lab: L("Faktor gust struktur G", "Structure gust factor G"), u: "", lo: 0.8, hi: 1.3 },
      { k: "bwMode", type: "seg", lab: L("Kasus kawat putus / tak seimbang", "Broken / unbalanced wire case"), opts: { none: L("Tidak dicek", "Not checked"), one: L("1 fasa putus", "1 phase broken"), all: L("Semua kawat satu sisi", "All wires one side") }, wide: true, show: notDead,
        help: L("Satu sisi = tahap penarikan kawat / satu lintasan putus (pole sudut double dead-end, Type C). Tangen (Type A) umumnya tidak dicek.", "One side = stringing stage / one line broken (double dead-end angle pole, Type C). Tangent (Type A) is usually not checked.") },
    ] },
    { id: "guy", sketch: skGuy, icon: "🔗", t: L("Guy wire & tiang angkur", "Guy wire & anchor pile"), badge: guyOn(s) ? (s.gType === "angle" ? L("2 GUY", "2 GUYS") : `${s.nG} GUY`) : L("TANPA GUY", "NO GUY"),
      note: L("Pole dianggap bersendi di dasar terhadap momen yang dipikul guy (RUS 1724E-200): gaya setara di tinggi tambat F = M/hG dipikul guy tarik-saja; sisa momen (arah yang tidak tertahan guy) dipikul tiang. Catatan gambar: guy di-pretension 10 kN, guy searah kawat dipasang 10° dari arah kawat.",
        "The pole is taken as pinned at the base for the moment carried by the guys (RUS 1724E-200): the equivalent force at the attachment F = M/hG is carried by tension-only guys; the remaining moment (directions not restrained by guys) goes to the pile. Drawing notes: guys pre-tensioned to 10 kN, line guys installed 10° from the line direction."), fields: [
      { k: "gType", type: "seg", lab: L("Konfigurasi guy", "Guy configuration"), opts: { none: L("Tanpa guy", "No guy"), dead: L("Guy dead-end", "Dead-end guy"), angle: L("2 guy searah kawat", "2 line guys"), bisect: L("Guy garis bagi", "Bisector guy") }, wide: true,
        on: (st, v) => { if (v !== "none" && !(st.hG > 0)) st.hG = st.zPh - 0.15 } },
      { k: "nG", lab: L("Jumlah guy (arah sama)", "Number of guys (same direction)"), u: "", lo: 1, hi: 4, show: (x) => guyOn(x) && x.gType !== "angle", struct: true },
      { k: "gOff", lab: L("Offset guy δ", "Guy offset δ"), u: "°", lo: 0, hi: 45, show: guyOn, struct: true, help: L("2 guy searah kawat: diputar δ ke arah garis bagi (catatan gambar no. 4: 10°). Guy tunggal: penyimpangan dari sumbunya.", "2 line guys: rotated δ toward the bisector (drawing note 4: 10°). Single guy: deviation from its axis.") },
      { k: "beta", lab: L("Sudut guy terhadap pole β", "Guy angle to pole β"), u: "°", lo: 15, hi: 75, show: guyOn, struct: true },
      { k: "hG", lab: L("Tinggi tambat guy hG", "Guy attachment height hG"), u: "m", lo: 1, hi: 60, show: guyOn, struct: true },
      { k: "gWire", type: "sel", lab: L("Kawat guy", "Guy wire"), opts: guyOpts(), wide: true, show: guyOn },
      { k: "gRbs", lab: L("Kuat putus guy RBS", "Guy breaking strength RBS"), u: "F", lo: 5, hi: 1000, show: (x) => guyOn(x) && x.gWire === "custom" },
      { k: "Tpre", lab: L("Pre-tension guy", "Guy pre-tension"), u: "F", lo: 0, hi: 100, show: guyOn },
      { k: "fsG", lab: L("FS kawat guy terhadap RBS", "Guy wire FS on RBS"), u: "", lo: 1.2, hi: 4, show: guyOn },
      { type: "hr", lab: L("Angkur guy", "Guy anchor"), show: guyOn },
      { k: "aType", type: "seg", lab: L("Jenis angkur", "Anchor type"), opts: { pipe: L("Tiang pipa vertikal (Detail 11)", "Vertical pipe pile (Detail 11)"), helical: L("Helical searah guy", "Helical in line with guy") }, wide: true, show: guyOn },
      { k: "aD", lab: L("Diameter tiang angkur", "Anchor pile diameter"), u: "mm", lo: 60, hi: 1000, show: aPipe },
      { k: "at", lab: L("Tebal tiang angkur", "Anchor pile wall"), u: "mm", lo: 3, hi: 40, show: aPipe },
      { k: "aL", lab: L("Panjang tertanam angkur", "Anchor embedded length"), u: "m", lo: 1, hi: 40, show: aPipe },
      { k: "aE", lab: L("Tinggi tambat guy di atas tanah aE", "Guy attachment above grade aE"), u: "m", lo: 0, hi: 2, show: aPipe, help: L("Detail 11: stick-up 2'-0\", guy 6\" di bawah puncak → 0,46 m.", "Detail 11: 2'-0\" stick-up, guy 6\" below top → 0.46 m.") },
      { k: "aDs", lab: L("Diameter shaft helical", "Helical shaft diameter"), u: "mm", lo: 40, hi: 400, show: aHel },
      { k: "aTs", lab: L("Tebal shaft helical", "Helical shaft wall"), u: "mm", lo: 3, hi: 25, show: aHel },
      { k: "aHel", type: "list", lab: L("Diameter helix angkur dari bawah (mm, pisah koma)", "Anchor helix diameters from bottom (mm, comma-separated)"), show: aHel, wide: true },
      { k: "aZ", lab: L("Kedalaman vertikal helix terbawah", "Lead helix vertical depth"), u: "m", lo: 1, hi: 30, show: aHel, struct: true },
      { k: "aRatio", lab: L("Jarak helix s / Dh", "Helix spacing s / Dh"), u: "×D", lo: 1, hi: 6, show: aHel },
      { k: "aKt", lab: L("Faktor torsi Kt", "Torque factor Kt"), u: "1/m", lo: 3, hi: 60, show: aHel },
      { k: "aT", lab: L("Torsi instalasi (0 = abaikan)", "Installation torque (0 = ignore)"), u: "M", lo: 0, hi: 500, show: aHel },
    ] },
    { id: "pile", sketch: skPileSection, icon: "🔩", t: L("Tiang pondasi pole", "Pole foundation pile"), badge: s.type === "helical" ? "HELICAL" : L("PIPA BAJA", "STEEL PIPE"), fields: [
      { k: "type", type: "seg", lab: L("Jenis tiang", "Pile type"), opts: { pipe: L("Pipa baja (stub dilas ke pole)", "Steel pipe (stub welded to pole)"), helical: L("Helical (ulir)", "Helical (screw)") }, wide: true,
        on: (st, v) => { if (v === "helical") Object.assign(st, { ds: st.D, ts: st.t, fsC: 2, fsT: 2 }); else Object.assign(st, { fsC: 2.5, fsT: 3 }) } },
      { k: "D", lab: L("Diameter luar tiang D", "Pile outer diameter D"), u: "mm", lo: 100, hi: 2000, show: pipe },
      { k: "t", lab: L("Tebal tiang t", "Pile wall t"), u: "mm", lo: 4, hi: 50, show: pipe },
      { k: "open", type: "seg", lab: L("Ujung tiang", "Pile tip"), opts: { true: L("Terbuka (cek plug)", "Open (plug check)"), false: L("Tertutup", "Closed") }, show: pipe, on: (st, v) => { st.open = v === "true" } },
      { k: "L", lab: L("Panjang tertanam L", "Embedded length L"), u: "m", lo: 2, hi: 60, show: pipe, struct: true, help: L("Catatan gambar: min. 40 ft (12,19 m).", "Drawing note: min. 40 ft (12.19 m).") },
      { k: "ds", lab: L("Diameter shaft ds", "Shaft diameter ds"), u: "mm", lo: 60, hi: 700, show: hel },
      { k: "ts", lab: L("Tebal shaft t", "Shaft wall t"), u: "mm", lo: 3, hi: 30, show: hel },
      { k: "helices", type: "list", lab: L("Diameter helix Dh1, Dh2, … dari bawah (mm, pisah koma)", "Helix diameters Dh1, Dh2, … from bottom (mm, comma-separated)"), show: hel, wide: true },
      { k: "zTip", lab: L("Kedalaman helix terbawah zTip", "Lead helix depth zTip"), u: "m", lo: 1, hi: 40, show: hel, struct: true },
      { k: "ratio", lab: L("Jarak helix s / Dh bawah", "Helix spacing s / lower Dh"), u: "×D", lo: 1, hi: 6, show: hel },
      { k: "Kt", lab: L("Faktor torsi Kt", "Torque factor Kt"), u: "1/m", lo: 3, hi: 60, show: hel, help: L("Perko: Kt ≈ 1433/d^0,92 (d mm) → ±10 m⁻¹ untuk shaft Ø219.", "Perko: Kt ≈ 1433/d^0.92 (d mm) → ≈10 m⁻¹ for a Ø219 shaft.") },
      { k: "T", lab: L("Torsi instalasi (0 = abaikan)", "Installation torque (0 = ignore)"), u: "M", lo: 0, hi: 1000, show: hel },
      { k: "plateCap", lab: L("Kapasitas pelat helix pabrikan (0 = abaikan)", "Manufacturer helix plate capacity (0 = ignore)"), u: "F", lo: 0, hi: 5000, show: hel },
      { k: "shaft", type: "chk", lab: L("Hitung gesek shaft di atas helix teratas", "Include shaft friction above top helix"), show: hel },
    ] },
    { id: "soil", sketch: skPoleSoil, icon: "🧱", t: L("Data tanah", "Soil data"), badge: soilBadge(s),
      note: s.soilSrc === "manual" ? L("Kedalaman diukur dari muka tanah. Lempung: α (API), k = 67cu; pasir: β (API), nh Terzaghi otomatis bila 0.", "Depths from grade. Clay: α (API), k = 67cu; sand: β (API), Terzaghi nh automatic when 0.")
        : L("Profil tanah dari titik bor / sondir yang dipilih (bank data tanah, tab Tanah). Kepala tiang tertanam di muka tanah (z = 0); tiang angkur guy memakai titik yang sama.", "Soil profile from the selected borehole / CPT point (soil data bank, Soil tab). The embedded pile head is at grade (z = 0); guy anchor piles use the same point."), fields: [
      ...soilFields({ extra: { manual: L("Manual (cu, φ per lapis)", "Manual (cu, φ per layer)") } }),
      { k: "ameth", type: "seg", lab: L("Metode kapasitas aksial pipa", "Pipe axial capacity method"), opts: { api: "α/β API", spt: "N-SPT", cpt: "CPT" }, show: (x) => x.soilSrc !== "manual" },
      { k: "gwt", lab: L("Muka air tanah zw", "Groundwater zw"), u: "m", lo: 0, hi: 99, show: (x) => x.soilSrc === "manual" },
      { type: "layers", render: (st, oc) => layersEditor(st, "layers", oc), show: (x) => x.soilSrc === "manual" },
    ] },
    { id: "crit", icon: "✅", t: L("Kriteria keamanan & syarat proyek", "Safety criteria & project requirements"), open: false, fields: [
      { k: "fsC", lab: L("FS tekan", "FS compression"), u: "", lo: 1.5, hi: 4 }, { k: "fsT", lab: L("FS tarik (tiang & angkur pipa)", "FS tension (pile & pipe anchor)"), u: "", lo: 1.5, hi: 5 },
      { k: "fsL", lab: L("FS lateral (Broms)", "FS lateral (Broms)"), u: "", lo: 1.5, hi: 4 }, { k: "fsTa", lab: L("FS angkur helical", "FS helical anchor"), u: "", lo: 1.5, hi: 4 },
      { k: "yAllow", lab: L("Defleksi izin di muka tanah", "Allowable ground-line deflection"), u: "mm", lo: 3, hi: 150 },
      { k: "thAllow", lab: L("Rotasi izin di muka tanah", "Allowable ground-line rotation"), u: "°", lo: 0.1, hi: 5, help: L("Kriteria pole umum 0,5–1° (tegak pole: toleransi pemasangan 1%).", "Typical pole criterion 0.5–1° (pole plumbness: 1% erection tolerance).") },
      { k: "tempFac", lab: L("Pengali kapasitas untuk beban sementara", "Capacity multiplier for temporary loads"), u: "", lo: 1, hi: 1.5 },
      { k: "minQa", lab: L("Kapasitas izin tiang minimum (0 = tidak dicek)", "Minimum allowable pile capacity (0 = not checked)"), u: "F", lo: 0, hi: 5000, help: L("Catatan gambar: min. 5 T = 49 kN.", "Drawing note: min. 5 T = 49 kN.") },
      { k: "minEmb", lab: L("Kedalaman tertanam minimum (0 = tidak dicek)", "Minimum embedment (0 = not checked)"), u: "m", lo: 0, hi: 40 },
    ] },
  ]
}

// diameter kepala tiang di sambungan (pipa: D; helical: shaft ds)
const o2 = (R) => R.pileD
// ---------------------------------------------------------------- hitung
const F = (v, d = 1) => `${nf(toDisp("F", v), d)} ${uName("F")}`, Mo = (v, d = 1) => `${nf(toDisp("M", v), d)} ${uName("M")}`, Qk = (v, d = 1) => `${nf(toDisp("Q", v), d)} ${uName("Q")}`, m = (v, d = 2) => `${nf(v, d)} m`
// saran perbaikan (dipanggil dari halaman hasil bila ada pemeriksaan gagal): variasi profil, mutu, panjang, stub & span
export const suggest = (s, ctx, onProg) => poleSuggest(s, ctx, run, onProg)
export function run(s, ctx) {
  const w = ctx.wind, isH = s.type === "helical"
  lastWind = w
  const pc = poleCases(s, w)
  const zero = () => [0, 0, 0, 0, 0], cases = {}, react = s.lsrc === "react", atBase = s.lsrc !== "calc" && s.rRef === "base"
  // otomatis: kasus dari kawat & angin; manual: nol (+ berat & angin stub bila reaksi di dasar pole)
  const stub = stubCases(pc)
  for (const k of ["D", "Do", "Wx", "Wy"]) cases[k] = react ? (atBase ? stub[k].slice() : zero()) : pc.C[k].slice()
  // input manual / tambahan: dipindah ke muka tanah bila diinput di dasar pole (M + V·hs)
  const uc = addUserLoads({}, s.lsrc === "calc" ? [] : s.loads, 1)
  for (const [k, v] of Object.entries(uc)) { const g = atBase ? toGround(v, s.hs) : v; cases[k] = (cases[k] || zero()).map((x, i) => x + g[i]) }
  const B = react ? zero() : pc.C.B
  const combos = expandCombos(cases, 5, ctx.cmbOpts)
  const hasB = B.some((x) => Math.abs(x) > 1e-9)
  if (hasB) {
    const bn = s.bwMode === "all" ? L("Kawat satu sisi (penarikan / lintasan putus)", "Wires on one side (stringing / line broken)") : L("Satu fasa putus", "One phase broken")
    const mk = (id, kind, f, formula) => ({ id, base: id, kind, name: bn, tag: "", ref: "NESC 2023 §252 / RUS 1724E-200", temp: kind === "ASD", stab: false, acc: true, fD: f.D, ev: 0, f, formula,
      vec: cases.D.map((x, i) => f.D * x + f.Do * cases.Do[i] + f.B * B[i]) })
    combos.push(mk("AB", "ASD", { D: 1, Do: 1, B: 1 }, "D + Do + B"), mk("UB", "LRFD", { D: 1.2, Do: 1.2, B: 1.2 }, "1,2D + 1,2Do + 1,2B"))
  }
  // tanah & kapasitas aksial
  const man = s.soilSrc === "manual" || !ctx.soil, ds = man ? null : ctx.soil
  const layers = man ? s.layers : pileLayers(ds, 0), gwt = man ? s.gwt : ds.gwt
  const Dmm = isH ? s.ds : s.D, tmm = Math.max((isH ? s.ts : s.t) - s.ca, 0.5), Lp = isH ? s.zTip : s.L
  let ax, axS = null
  if (isH) ax = axialHelical({ ds: s.ds / 1000, helices: s.helices.map((d) => d / 1000), zTip: s.zTip, ratio: s.ratio, layers, gwt, Kt: s.Kt, T: s.T, plateCap: s.plateCap, shaft: s.shaft })
  else if (man) ax = axialPipe(s.D / 1000, s.t / 1000, s.L, s.open, layers, gwt)
  else { axS = pileAxial(ds, { D: s.D / 1000, t: s.t / 1000, Lp: s.L, open: s.open, method: s.ameth, kind: "pipe", z0: 0 }); ax = axS }
  const I = { Dmm, tmm, Fy: s.Fy, Lp, layers, gwt }
  const pm = pileModel(I)
  const poleSec = pipeCapacity(s.Dp, Math.max(s.tp - s.ca, 0.5), s.Fy, 1000, 1000)
  const guy = guyGeom(s), gw = guyOf(s.gWire, s.gRbs)
  let an = null
  if (guy.on) {
    if (s.aType === "helical") {
      const axA = axialHelical({ ds: s.aDs / 1000, helices: s.aHel.map((d) => d / 1000), zTip: s.aZ, ratio: s.aRatio, layers, gwt, Kt: s.aKt, T: s.aT, plateCap: 0, shaft: false })
      an = { type: "helical", ax: axA, Dtop: s.aHel[s.aHel.length - 1] / 1000, sec: pipeCapacity(s.aDs, Math.max(s.aTs - s.ca, 0.5), s.Fy, 1000, 1000) }
    } else {
      const axA = man ? axialPipe(s.aD / 1000, s.at / 1000, s.aL, true, layers, gwt) : pileAxial(ds, { D: s.aD / 1000, t: s.at / 1000, Lp: s.aL, open: true, method: s.ameth, kind: "pipe", z0: 0 })
      an = { type: "pipe", ax: axA, pm: pileModel({ Dmm: s.aD, tmm: Math.max(s.at - s.ca, 0.5), Fy: s.Fy, Lp: s.aL, layers, gwt }) }
    }
  }
  const R = analyzePole({ s, combos, pm, ax, guy, I, poleSec, gw, an, Wdist: Math.min(pc.Wdist, Math.max(cases.D[0], 0)) })
  R.pm = pm; R.pileD = Dmm
  const H = poleH(s), sp = pc.sp, sets = pc.sets, uF = uName("F"), uM = uName("M"), uQ = uName("Q")
  // profil untuk gambar: defleksi layan (penentu defleksi) & momen LRFD (penentu struktur)
  const wy = R.wY, wm = R.wS
  const prof = { z: pm.uH.z, y: wy ? pm.uH.y.map((v, i) => (wy.H * v - wy.M * pm.uM.y[i]) * 1000) : pm.uH.z.map(() => 0), M: wm ? wm.Mz.map((v) => toDisp("M", v)) : pm.uH.z.map(() => 0), cy: wy ? wy.c.id : "", cm: wm ? wm.c.id : "" }
  // ---- metrik
  const gL = R.wL
  const metrics = [
    { lab: L("Qa tekan tiang", "Pile Qa compression"), val: toDisp("F", R.Qac), d: 0, unit: uF },
    { lab: L("P maks muka tanah (ASD)", "Max ground-line P (ASD)"), val: toDisp("F", R.wP ? R.wP.g.P : 0), d: 1, unit: uF },
    { lab: L("M muka tanah penentu (ASD)", "Governing ground-line M (ASD)"), val: toDisp("M", gL ? gL.M : 0), d: 1, unit: uM, sub: gL ? gL.c.id : "" },
    { lab: L("Ha lateral (Broms)", "Ha lateral (Broms)"), val: toDisp("F", gL ? gL.Ha : 0), d: 2, unit: uF },
    { lab: L("Defleksi muka tanah", "Ground-line deflection"), val: R.wY ? R.wY.y : 0, d: 1, unit: "mm" },
    { lab: L("Rotasi muka tanah", "Ground-line rotation"), val: R.wR ? R.wR.th : 0, d: 2, unit: "°" },
  ]
  if (guy.on && R.an) metrics.push({ lab: L("Tegangan guy maks", "Max guy tension"), val: toDisp("F", R.an.Tmax), d: 1, unit: uF })
  if (R.top) metrics.push({ lab: L("Defleksi puncak pole (info)", "Pole top deflection (info)"), val: R.top.pct, d: 2, unit: "% H" })
  // ---- ringkasan masukan
  const pipeTxt = isH ? `Helical Ø${nf(s.ds, 1)} × ${nf(s.ts, 2)} mm · helix ${s.helices.join("/")} mm · zTip ${nf(s.zTip, 2)} m` : `${L("Pipa baja", "Steel pipe")} Ø${nf(s.D, 1)} × ${nf(s.t, 2)} mm · L ${nf(s.L, 2)} m · ${s.open ? L("ujung terbuka", "open end") : L("ujung tertutup", "closed end")}`
  const FN = { tangent: L("tangen", "tangent"), angle: L("sudut", "angle"), deadend: "dead-end" }
  const GT = { none: L("tanpa guy", "no guy"), dead: L("guy dead-end", "dead-end guy"), angle: L("2 guy searah kawat", "2 line guys"), bisect: L("guy garis bagi", "bisector guy") }
  const kv = [
    { title: L("Pole & geometri", "Pole & geometry"), rows: [[L("Sumber reaksi beban", "Load reaction source"), LSRC()[s.lsrc] + (s.lsrc !== "calc" ? ` · ${atBase ? L("diinput di dasar pole (z = hs)", "entered at pole base (z = hs)") : L("diinput di muka tanah", "entered at ground line")}` : "")], [L("Tipe", "Type"), `${s.ptype ? "Type " + s.ptype + " · " : ""}${FN[s.fn]}${sp.dead ? "" : ` · θ ${nf(sp.th, 1)}°`}`], [L("Tinggi di atas tanah H", "Height above grade H"), H, "m", 2],
      [L("Kepala tiang (stub) di atas tanah", "Pile head (stub) above grade"), s.hs, "m", 2], [L("Las pole – kepala tiang", "Pole – pile head weld"), R.WN[R.W.type]], [L("Pole", "Pole"), `Ø${nf(s.Dp, 1)} × ${nf(s.tp, 2)} mm · ${nf(s.Lpole, 2)} m`], [L("Konduktor / cross-arm", "Conductors / cross-arm"), s.zPh, "m", 2],
      [L("Berat kepala + aksesoris", "Head + accessories weight"), `${F(s.Wtop, 2)} + ${F(s.Wacc, 2)}`], ["Cf·A x / y", `${nf(s.CfAx, 2)} / ${nf(s.CfAy, 2)} m²`],
      ...(s.nR > 0 ? [[L("Riser kabel", "Cable riser"), `${s.nR} × Ø${nf(s.dR, 1)} mm · ${nf(s.zR, 2)} m · ${nf(s.wR, 1)} kg/m`]] : []), ["Fy · " + L("korosi", "corrosion"), `${nf(s.Fy, 0)} MPa · ${nf(s.ca, 1)} mm`]] },
    { title: L("Kawat & span", "Wires & spans"), rows: [[L("Span L1 / L2", "Span L1 / L2"), sp.dead ? `${nf(s.L1, 1)} m (${L("satu sisi", "one side")})` : `${nf(s.L1, 1)} / ${nf(s.L2, 1)} m`], [L("Span angin / berat", "Wind / weight span"), `${nf(sp.Lw, 2)} / ${nf(sp.Lv, 2)} m`],
      ...sets.map((x) => [x.lab, `${x.n} × ${x.w.nm} · T ${nf(x.pct, 0)}% RTS = ${F(x.T, 2)} · z ${nf(x.z, 2)} m`]), [L("Kasus tak seimbang", "Unbalanced case"), hasB ? (s.bwMode === "all" ? L("semua kawat satu sisi", "all wires one side") : L("1 fasa putus", "1 phase broken")) : "–"]] },
    { title: L("Angin (data lokasi Desain)", "Wind (Design site data)"), rows: [["V", w.V, "m/s", 1], [L("Eksposur / Kzt / Kd", "Exposure / Kzt / Kd"), `${w.exp} / ${nf(w.Kzt, 2)} / ${nf(w.Kd, 2)}`], [`qz (zPh = ${nf(s.zPh, 2)} m)`, toDisp("Q", qz(w.V, s.zPh, w)), uQ, 3],
      ["Gw · Cf " + L("kawat", "wire"), `${nf(s.Gw, 2)} · ${nf(s.Cfw, 2)}`], ["G · Cf " + L("pole", "pole"), `${nf(s.Gs, 2)} · ${nf(s.Cfp, 2)}`]] },
    { title: L("Guy wire & angkur", "Guy wire & anchor"), rows: guy.on ? [[L("Konfigurasi", "Configuration"), `${GT[s.gType]} · ${guy.n} guy · ψ ${nf(guy.psi, 1)}° · β ${nf(guy.beta, 0)}°`], [L("Tinggi tambat hG", "Attachment height hG"), s.hG, "m", 2],
      [L("Kawat guy", "Guy wire"), `${gw.nm} · RBS ${F(gw.rbs)} · FS ${nf(s.fsG, 2)} · pre-tension ${F(s.Tpre)}`],
      [L("Angkur", "Anchor"), s.aType === "helical" ? `Helical Ø${nf(s.aDs, 1)} × ${nf(s.aTs, 2)} · helix ${s.aHel.join("/")} mm · zA ${nf(s.aZ, 2)} m` : `${L("Pipa", "Pipe")} Ø${nf(s.aD, 1)} × ${nf(s.at, 2)} mm · L ${nf(s.aL, 2)} m · aE ${nf(s.aE, 2)} m`]] : [[L("Konfigurasi", "Configuration"), GT.none]] },
    { title: L("Tiang pondasi pole", "Pole foundation pile"), rows: [[L("Jenis", "Type"), pipeTxt], [L("Tebal efektif", "Effective thickness"), tmm, "mm", 2], ["EI", R.pm.EI, "kN·m²", 0], ["φMn", toDisp("M", pm.sec.phiMn), uM, 1], ["Mp", toDisp("M", pm.sec.Mp), uM, 1]] },
  ]
  if (man) kv.push({ title: L("Tanah (manual)", "Soil (manual)"), rows: layers.map((l, i) => [`${L("Lapis", "Layer")} ${i + 1} (${nf(l.h, 1)} m)`, l.type === "clay" ? `${L("lempung", "clay")} cu ${nf(toDisp("Q", l.cu), 0)} ${uQ}, γ ${nf(toDisp("G", l.g), 1)}` : `${L("pasir", "sand")} φ ${nf(l.phi, 0)}°, γ ${nf(toDisp("G", l.g), 1)}`]).concat([[L("Muka air tanah", "Groundwater"), gwt, "m", 1]]) })
  else kv.push({ title: L(`Tanah (titik ${ds.name || "BH"}, tab Tanah)`, `Soil (point ${ds.name || "BH"}, Soil tab)`), rows: [[L("Penyelidikan", "Investigation"), `${ds.name || "BH"} · ${ds.test === "cpt" ? "CPT" : "N-SPT"}`], [L("Muka air tanah", "Groundwater"), ds.gwt, "m", 2],
    ...(isH ? [] : [[L("Metode aksial", "Axial method"), AXIAL_METHOD()[s.ameth]]]),
    ...ds.layers.filter((l) => l.z0 < Lp + 2).map((l) => [`${nf(l.z0, 1)}–${nf(l.z1, 1)} m`, `${fillName(l)} · N60 ${nf(l.N60, 0)} · ${l.coh ? "cu " + nf(toDisp("Q", l.cu), 0) + " " + uQ : "φ " + nf(l.phi, 1) + "°"}`])] })
  kv.push({ title: L("Kriteria", "Criteria"), rows: [["FS " + L("tekan / tarik / lateral", "comp. / tension / lateral"), `${nf(s.fsC, 2)} / ${nf(s.fsT, 2)} / ${nf(s.fsL, 2)}`], [L("Defleksi / rotasi izin", "Allowable deflection / rotation"), `${nf(s.yAllow, 0)} mm / ${nf(s.thAllow, 2)}°`],
    [L("Syarat proyek", "Project requirements"), `Qa ≥ ${F(s.minQa)} · L ≥ ${nf(s.minEmb, 2)} m · span ≤ ${nf(s.spanMax, 0)} m`]] })
  // ---- tabel
  const sag = (x) => x.w.w * KG * sp.Lmax ** 2 / (8 * x.T)
  const C5 = { ...cases, B }
  const caseLab = { D: L("D — berat", "D — weight"), Do: L("Do — tegangan kawat", "Do — wire tension"), Wx: L("Wx — angin transversal", "Wx — transverse wind"), Wy: L("Wy — angin longitudinal", "Wy — longitudinal wind"), Ex: "Ex", Ey: "Ey", B: L("B — kawat putus / satu sisi", "B — broken / one-sided wire") }
  const tables = [
    { title: L("Kawat, tegangan desain & andongan", "Wires, design tension & sag"), cols: [L("Kawat", "Wire"), "n", "d (mm)", "w (kg/m)", `RTS (${uF})`, "% RTS", `T (${uF})`, "z (m)", "Lw (m)", "Lv (m)", `f (m) @ ${nf(sp.Lmax, 0)} m`],
      rows: sets.map((x) => [`${x.lab} — ${x.w.nm}`, x.n, x.w.d, x.w.w, toDisp("F", x.w.rts), x.pct, toDisp("F", x.T), x.z, sp.Lw, sp.Lv, sag(x)]), dec: [null, 0, 2, 4, 1, 0, 2, 2, 1, 1, 2], align: ["l", "r", "r", "r", "r", "r", "r", "r", "r", "r", "r"],
      note: L("Andongan f = w·g·L²/(8T) pada span terpanjang (kawat tanpa angin). Tegangan desain dari tabel sag-tension proyek.", "Sag f = w·g·L²/(8T) on the longest span (bare wire). Design tension from the project sag-tension table.") },
    { title: L("Rincian beban per komponen (muka tanah, tanpa guy)", "Load breakdown per component (ground line, without guy)"), cols: [L("Kasus", "Case"), L("Komponen", "Component"), "z (m)", `P (${uF})`, `Hx (${uF})`, `Hy (${uF})`, `M (${uM})`],
      rows: pc.items.filter((it) => !react || (atBase && it.stub)).map((it) => [it.k, it.lab, it.z, toDisp("F", it.P), toDisp("F", it.Hx), toDisp("F", it.Hy), toDisp("M", Math.hypot(it.Hx, it.Hy) * it.z)]), dec: [null, null, 2, 2, 3, 3, 2], align: ["l", "l", "r", "r", "r", "r", "r"] },
    { title: L("Kasus beban dasar di muka tanah", "Basic load cases at ground line"), cols: [L("Kasus", "Case"), `P (${uF})`, `Hx (${uF})`, `Hy (${uF})`, `Mx (${uM})`, `My (${uM})`],
      rows: Object.entries(C5).filter(([, v]) => v.some((x) => Math.abs(x) > 1e-12)).map(([k, v]) => [caseLab[k] || k, toDisp("F", v[0]), toDisp("F", v[1]), toDisp("F", v[2]), toDisp("M", v[3]), toDisp("M", v[4])]), dec: [null, 2, 2, 2, 2, 2], align: ["l", "r", "r", "r", "r", "r"],
      note: L("Mx = ΣHy·z (momen dari beban arah Y), My = ΣHx·z. Angin = ultimit ASCE 7 (kombinasi ASD memakai 0,6W).", "Mx = ΣHy·z (moment from Y loads), My = ΣHx·z. Wind = ASCE 7 ultimate (ASD combinations use 0.6W).")
        + (s.lsrc === "calc" ? "" : " " + (atBase ? L(`Input manual di dasar pole dipindah ke muka tanah: M = M_dasar + V·hs (hs = ${nf(s.hs, 2)} m), ditambah berat & angin stub.`, `Manual input at the pole base moved to the ground line: M = M_base + V·hs (hs = ${nf(s.hs, 2)} m), plus stub weight & wind.`) : L("Input manual dipakai langsung di muka tanah.", "Manual input used directly at the ground line."))) },
    { title: L("Kombinasi ASD — reaksi pondasi, guy & lateral", "ASD combinations — foundation reactions, guy & lateral"), cols: [L("Kode", "Code"), L("Rumus", "Formula"), `P (${uF})`, `H (${uF})`, `M (${uM})`, "e (m)", `Ha (${uF})`, "y (mm)", "θ (°)", `T guy (${uF})`, "Status"],
      rows: R.asd.map((r) => ({ cells: [r.c.id, r.c.formula, toDisp("F", r.g.P), toDisp("F", r.H), toDisp("M", r.M), r.e >= 199 ? "∞" : r.e, toDisp("F", r.Ha * r.fac), r.y, r.th, guy.on ? toDisp("F", r.g.Tg) : "–", r.ok ? "OK" : "NOT OK"], cls: r.ok ? "" : "bad" })),
      dec: [null, null, 1, 2, 1, 2, 2, 1, 3, 1, null], align: ["l", "l", "r", "r", "r", "r", "r", "r", "r", "r", "l"] },
    { title: L("Kombinasi LRFD — gaya desain struktur tiang & pole", "LRFD combinations — pile & pole design forces"), cols: [L("Kode", "Code"), L("Rumus", "Formula"), `Pu (${uF})`, `Hu (${uF})`, `Mu ${L("muka tanah", "ground")} (${uM})`, `Mu ${L("maks tiang", "max pile")} (${uM})`, "B1", L("UR tiang", "UR pile"), L("UR pole (las)", "UR pole (weld)"), `T guy (${uF})`],
      rows: R.lrfd.map((r) => [r.c.id, r.c.formula, toDisp("F", r.Pu), toDisp("F", r.H), toDisp("M", r.M), toDisp("M", r.Mu), r.B1, r.urS, r.urW, guy.on ? toDisp("F", r.g.Tg) : "–"]), dec: [null, null, 1, 2, 1, 1, 3, 3, 3, 1], align: ["l", "l", "r", "r", "r", "r", "r", "r", "r", "r"] },
  ]
  if (isH) tables.push({ title: L("Kapasitas helical (individual bearing, AC358)", "Helical capacity (individual bearing, AC358)"), cols: ["Helix", L("Kedalaman (m)", "Depth (m)"), L("Tanah", "Soil"), `q (${uQ})`, `Q (${uF})`],
    rows: ax.hel.map((h, i) => [`${i + 1}: Ø${nf(h.Dh * 1000, 0)}`, h.z, h.type === "clay" ? "9·cu" : "σ'v·Nq", toDisp("Q", h.q), toDisp("F", h.Q)]).concat([[L("Gesek shaft", "Shaft friction"), "", "", "", toDisp("F", ax.Qs)], [L("Total bearing", "Total bearing"), "", "", "", toDisp("F", ax.Qbear)], [L("Korelasi torsi Kt·T", "Torque correlation Kt·T"), "", "", "", isFinite(ax.Qtq) ? toDisp("F", ax.Qtq) : "–"], [`Qa = Qu/FS (${nf(s.fsC, 1)} / ${nf(s.fsT, 1)})`, "", "", "", `${nf(toDisp("F", R.Qac), 1)} / ${nf(toDisp("F", R.Qat), 1)}`]]),
    dec: [null, 2, null, 0, 1], align: ["l", "r", "l", "r", "r"] })
  else tables.push({ title: axS ? `${L("Kapasitas aksial tiang", "Pile axial capacity")} — ${AXIAL_METHOD()[s.ameth]}` : L("Kapasitas aksial tiang (API RP 2GEO)", "Pile axial capacity (API RP 2GEO)"), cols: [L("Komponen", "Component"), L("Nilai", "Value"), L("Satuan", "Unit")],
    rows: [[L("Gesek selimut luar Qs,out", "Outer shaft friction Qs,out"), toDisp("F", ax.Qso), uF], [L("Gesek dalam Qs,in", "Inner friction Qs,in"), toDisp("F", ax.Qsi), uF], [L("Tahanan ujung satuan q", "Unit end bearing q"), toDisp("Q", ax.q), uQ],
      [L("Ujung tiang", "Tip condition"), ax.plugged ? L("tersumbat (plug)", "plugged") : L("tidak tersumbat", "unplugged"), ""], [L("Qu tekan", "Qu compression"), toDisp("F", ax.Qc), uF], [L("Qu tarik (+ berat tiang)", "Qu tension (+ pile weight)"), toDisp("F", ax.Qt), uF],
      [`Qa = Qu/FS (${nf(s.fsC, 1)} / ${nf(s.fsT, 1)})`, `${nf(toDisp("F", R.Qac), 1)} / ${nf(toDisp("F", R.Qat), 1)}`, uF]], dec: [null, 2, null], align: ["l", "r", "l"] })
  tables.push({ title: L("Lateral, titik jepit & kapasitas struktur", "Lateral, fixity & structural capacity"), cols: [L("Besaran", "Quantity"), L("Nilai", "Value"), L("Keterangan", "Note")], rows: [
    [pm.Tch ? "T = (EI/nh)^(1/5)" : "R = (EI/k)^(1/4)", `${nf(pm.Tch || pm.Rch, 3)} m`, `${L("zona atas", "top zone")} ${pm.top.type === "clay" ? "cu " + nf(toDisp("Q", pm.top.cu), 0) + " " + uQ : "φ " + nf(pm.top.phi, 1) + "°"}`],
    [L("Titik jepit Davisson–Robinson Lf", "Davisson–Robinson fixity Lf"), `${nf(pm.Lf, 2)} m`, pm.Tch ? "1,8T" : "1,4R"],
    [L("Respons per 1 kN di muka tanah", "Response per 1 kN at grade"), `y ${nf(pm.uH.y0 * 1000, 4)} mm · θ ${nf(pm.uH.th0 * 180 / Math.PI, 5)}°`, "Winkler"],
    [L("Respons per 1 kN·m di muka tanah", "Response per 1 kN·m at grade"), `y ${nf(-pm.uM.y0 * 1000, 4)} mm · θ ${nf(pm.uM.th0 * 180 / Math.PI, 5)}°`, "Winkler"],
    ...(gL ? [[`Hu Broms (${gL.c.id}, e = ${gL.e >= 199 ? "∞" : nf(gL.e, 2) + " m"})`, F(gL.Hu, 2), gL.mode]] : []),
    [L("Panjang tekuk K·L", "Buckling length K·L"), `${nf(R.Kc, 1)} × ${nf(R.Lc, 2)} m`, guy.on ? L("pole ber-guy K = 1,0 (L = hG + Lf)", "guyed pole K = 1.0 (L = hG + Lf)") : L("kantilever K = 2,1 (L = H + Lf)", "cantilever K = 2.1 (L = H + Lf)")],
    ["Pe", F(R.Pe, 1), "π²EI/(KL)²"], [L("φPn / φMn tiang", "Pile φPn / φMn"), `${F(R.capS.phiPn, 0)} / ${Mo(R.capS.phiMn)}`, `AISC E3, F8 (${R.capS.fclass})`],
    [L("φPn / φMn pole", "Pole φPn / φMn"), `${F(R.capP.phiPn, 0)} / ${Mo(R.capP.phiMn)}`, `AISC E3, F8 (${R.capP.fclass})`], ["φVn " + L("tiang", "pile"), F(R.capS.phiVn, 0), "AISC G5"],
    ...(R.top ? [[L("Defleksi puncak pole (info)", "Pole top deflection (info)"), `${nf(R.top.d * 1000, 0)} mm = ${nf(R.top.pct, 2)}% H`, `${R.top.c.id}: y0 + θ·H + ${L("lentur", "bending")} ${nf(R.top.dFlex * 1000, 0)} mm`]] : []),
  ], align: ["l", "r", "l"] })
  if (R.wWd) {
    const W = R.W, x = R.wWd, wd = x.weld, MPa = (v) => `${nf(v, 1)} MPa`
    tables.push({ title: L(`Las sambungan pole – kepala tiang (z = ${nf(s.hs, 2)} m)`, `Pole – pile head weld (z = ${nf(s.hs, 2)} m)`), cols: [L("Besaran", "Quantity"), L("Nilai", "Value"), L("Keterangan", "Note")], rows: [
      [L("Jenis las", "Weld type"), R.WN[W.type], W.type === "cjp" ? L("kekuatan = logam dasar (AISC J2.5); RT/UT 100%", "strength = base metal (AISC J2.5); 100% RT/UT") : `FEXX ${nf(W.FEXX, 0)} MPa`],
      [L("Pole / tiang di sambungan", "Pole / pile at joint"), `Ø${nf(s.Dp, 1)} × ${nf(W.tp, 2)} / Ø${nf(o2(R), 1)} × ${nf(W.tk, 2)} mm`, L("tebal efektif setelah korosi", "effective thickness after corrosion")],
      [L("Gaya desain (penentu)", "Design forces (governing)"), `Pu ${F(x.Pu)} · Vu ${F(x.H, 2)} · Mu ${Mo(x.B1 * x.Mw)}`, `${x.c.id} · B1 ${nf(x.B1, 3)}`],
      ...(W.type === "cjp" ? [[L("Tegangan normal / geser", "Normal / shear stress"), `${MPa(wd.fn)} / ${MPa(wd.fv)}`, `φFn ${MPa(wd.cn)} (0,9Fy) · φFv ${MPa(wd.cv)} (0,6Fy)`]]
        : W.type === "pjp" ? [[L("Luas & modulus las", "Weld area & modulus"), `Aw ${nf(W.Aw, 0)} mm² · Sw ${nf(W.Sw / 1e3, 1)}×10³ mm³`, `Dw ${nf(W.Dw, 1)} mm`], [L("Tarik normal / geser las", "Weld normal tension / shear"), `${MPa(wd.fn)} / ${MPa(wd.fv)}`, `φ0,80·0,6FEXX ${MPa(wd.cn)} · φ0,75·0,6FEXX ${MPa(wd.cv)}`], [L("Logam dasar", "Base metal"), MPa(wd.fb), `0,9Fy ${MPa(wd.cb)}`]]
        : [[L("Luas & modulus las (throat 0,707w)", "Weld area & modulus (throat 0.707w)"), `Aw ${nf(W.Aw, 0)} mm² · Sw ${nf(W.Sw / 1e3, 1)}×10³ mm³`, `Dw ${nf(W.Dw, 1)} mm`], [L("Tegangan resultan las", "Resultant weld stress"), `√(${nf(wd.fn, 1)}² + ${nf(wd.fv, 1)}²) = ${MPa(wd.fr)}`, `φ0,75·0,6FEXX ${MPa(wd.cn)}`]]),
      ["UR", nf(wd.ur, 3), wd.ur <= 1 ? "OK" : "NOT OK"],
    ], align: ["l", "r", "l"] })
  }
  if (guy.on && R.an) {
    const a = R.an
    tables.push({ title: L("Guy wire & angkur", "Guy wire & anchor"), cols: [L("Besaran", "Quantity"), L("Nilai", "Value"), L("Keterangan", "Note")], rows: [
      [L("Tegangan guy maks (ASD)", "Max guy tension (ASD)"), F(a.Tmax), `RBS/FS = ${F(gw.rbs / s.fsG)}`], [L("Tegangan guy maks (LRFD)", "Max guy tension (LRFD)"), F(a.Tu), ""],
      ...(a.type === "helical" ? [[L("Qu angkur helical (tarik)", "Helical anchor Qu (tension)"), F(an.ax.Qt), `Qa = ${F(a.Qa)}`], [L("Helix teratas / Dtop", "Top helix / Dtop"), `${nf(an.ax.ztop, 2)} m / ${nf(an.Dtop * 1000, 0)} mm`, `${nf(an.ax.ztop / an.Dtop, 1)}D`]]
        : [[L("Cabut V = T·cosβ", "Uplift V = T·cosβ"), F(a.V), `Qt/FS = ${F(a.Qta)}`], [L("Lateral H = T·sinβ", "Lateral H = T·sinβ"), F(a.H), `Ha = ${F(a.Ha)} (${a.mode})`], [L("Defleksi angkur", "Anchor deflection"), `${nf(a.y, 1)} mm`, ""], ...(a.Mu ? [[L("Mu angkur", "Anchor Mu"), Mo(a.Mu), `UR H1 ${nf(a.urA, 3)}`]] : [])]),
    ], align: ["l", "r", "l"] })
  }
  // ---- gambar
  const draw = { R, layers, gwt, Lp, prof, cases: C5 }
  const outD = { draw }
  const drawings = [
    { make: (mode) => poleElevation(s, outD, palette(mode)), cap: L("Gambar 1 — Elevasi power pole, kawat, guy & tiang di tanah berlapis, serta defleksi & momen tiang", "Figure 1 — Power pole elevation, wires, guy & pile in layered soil, with pile deflection & moment") },
    { make: (mode) => polePlan(s, outD, palette(mode)), cap: L("Gambar 2 — Denah lintasan (span, sudut, resultan tegangan), guy & ringkasan reaksi muka tanah", "Figure 2 — Line plan (spans, angle, tension resultant), guys & ground-line reaction summary") },
  ]
  // ---- alur perhitungan
  const grpOk = (k) => { const c = R.checks.filter((x) => x.grp.startsWith(k) && !x.info); return c.length ? c.every((x) => x.ok) : null }
  const flow = [
    react ? { ic: "loads", t: L("Reaksi pole (manual)", "Pole reactions (manual)"), v: `${(s.loads || []).length} ${L("baris", "rows")}`, f: atBase ? "M = M_dasar + V·hs" : "z = 0", sub: atBase ? L("di dasar pole + stub", "at pole base + stub") : L("di muka tanah", "at ground line") }
      : { ic: "ruler", t: L("Kawat & span", "Wires & spans"), v: `Lw ${nf(sp.Lw, 1)} m`, f: "T = %RTS·RTS ; Lw = (L1 + L2)/2", sub: `${sets.length} ${L("set kawat", "wire sets")} · ΣT ${F(sets.reduce((a, x) => a + x.n * x.T, 0))}${s.lsrc === "both" ? " + " + L("tambahan", "additional") : ""}` },
    { ic: "wind", t: L("Beban muka tanah", "Ground-line loads"), v: gL ? Mo(gL.M) : "–", f: "M = Σ H·z", sub: gL ? `${gL.c.id} · H ${F(gL.H, 2)}` : "" },
    ...(guy.on && R.an ? [{ ic: "link", t: "Guy wire", v: F(R.an.Tmax), f: "F = M/hG ; T = F·u/sinβ", sub: `${guy.n} guy · ψ ${nf(guy.psi, 1)}°`, ok: R.checks.filter((c) => /guy/i.test(c.item) && /RBS/.test(c.item)).every((c) => c.ok) }] : []),
    { ic: "pile", t: L("Kapasitas aksial", "Axial capacity"), v: `Qa ${F(R.Qac, 0)}`, f: "Qa = Qu/FS", sub: R.wP ? `P ${F(R.wP.g.P)} · ${R.wP.c.id}` : "", ok: R.checks.filter((c) => /aksial|axial/i.test(c.item)).every((c) => c.ok) },
    { ic: "chart", t: L("Lateral (Broms + Winkler)", "Lateral (Broms + Winkler)"), v: R.wY ? `y ${nf(R.wY.y, 1)} mm` : "–", f: "Ha = Hu/FS ; y, θ (Winkler)", sub: R.wR ? `θ ${nf(R.wR.th, 2)}°` : "", ok: R.checks.filter((c) => /Lateral muka|Ground-line lateral|Defleksi tiang|Pile deflection|Rotasi tiang|Pile rotation/.test(c.item)).every((c) => c.ok) },
    { ic: "bolt", t: L("Struktur AISC", "AISC structure"), v: R.wS ? `UR ${nf(R.wS.urS, 2)}` : "–", f: "H1-1 · B1 P-Δ", sub: [R.wPw ? `${L("pole", "pole")} UR ${nf(R.wPw.urW, 2)}` : "", R.wWd ? `${L("las", "weld")} UR ${nf(R.wWd.weld.ur, 2)}` : ""].filter(Boolean).join(" · "), ok: grpOk(L("Struktur", "Pile & pole")) },
    ...(guy.on && R.an ? [{ ic: "found", t: L("Angkur guy", "Guy anchor"), v: R.an.type === "helical" ? "helical" : `V ${F(R.an.V)}`, f: R.an.type === "helical" ? "T ≤ Qu/FS" : "V ≤ Qt/FS ; H ≤ Hu/FS", sub: R.an.type === "helical" ? `Qa ${F(R.an.Qa)}` : `H ${F(R.an.H)}`, ok: R.checks.filter((c) => /angkur|anchor/i.test(c.item)).every((c) => c.ok) }] : []),
  ]
  // ---- catatan
  drawings.push(fig3d(() => pole3d(s, draw), `${L("Gambar", "Figure")} ${drawings.length + 1} — ${L("Model 3D power pole, konduktor, guy & tiang di tanah berlapis", "3D model of the power pole, conductors, guys & pile in layered soil")}`, { id: "po3d", tab: "3D" }))
  const notes = [
    ...(react ? [L(`Reaksi beban diisi manual (${atBase ? "di dasar pole, dipindah ke muka tanah M + V·hs, ditambah berat & angin stub" : "di muka tanah"}); data kawat & span tidak dipakai.`, `Load reactions entered manually (${atBase ? "at the pole base, moved to the ground line M + V·hs, plus stub weight & wind" : "at the ground line"}); wire & span data are not used.`)] : []),
    L("Beban kawat: berat = w·g·Lv; resultan sudut = 2T·sin(θ/2) (garis bagi); dead-end = T penuh arah kawat; angin kawat = qz·Kd·Gw·Cf·d·Lw·cos(θ/2) pada tinggi tambat (konservatif terhadap tinggi efektif kawat).", "Wire loads: weight = w·g·Lv; angle resultant = 2T·sin(θ/2) (bisector); dead-end = full T along the line; wire wind = qz·Kd·Gw·Cf·d·Lw·cos(θ/2) at the attachment height (conservative vs. the effective wire height)."),
    L("Angin pole/stub/riser: pias 0,5 m, qz(z)·Kd·G·Cf·D; peralatan kepala: qz(zPh)·G·CfA. Kecepatan V adalah ultimit (ASCE 7), kombinasi ASD memakai 0,6W, LRFD 1,0W. Tegangan kawat diperlakukan seperti beban mati (faktor sama dengan D).", "Pole/stub/riser wind: 0.5 m strips, qz(z)·Kd·G·Cf·D; head equipment: qz(zPh)·G·CfA. V is the ultimate speed (ASCE 7), ASD combinations use 0.6W, LRFD 1.0W. Wire tension is treated like dead load (same factor as D)."),
    L("Guy: pole bersendi di dasar untuk momen yang dipikul guy; guy tarik-saja diselesaikan 2 arah (denah), T ≥ pre-tension; komponen vertikal guy menambah tekan tiang. Arah yang tidak tertahan guy → momen ke tiang (kantilever).", "Guys: the pole is pinned at the base for the moment carried by guys; tension-only guys solved in 2 plan directions, T ≥ pre-tension; the guy vertical component adds pile compression. Directions not restrained by guys → moment to the pile (cantilever)."),
    L("Tiang: aksial API RP 2GEO / N-SPT / CPT (pipa) atau individual bearing AC358 (helical); lateral Broms umum kepala bebas dengan e = M/H dan Winkler linear (nh Terzaghi, k = 67cu) untuk defleksi & rotasi muka tanah; struktur AISC 360 dengan B1 = 1/(1 − Peff/Pe).", "Pile: axial API RP 2GEO / N-SPT / CPT (pipe) or AC358 individual bearing (helical); lateral generalised Broms free head with e = M/H and linear Winkler (Terzaghi nh, k = 67cu) for ground-line deflection & rotation; structure AISC 360 with B1 = 1/(1 − Peff/Pe)."),
    L("Batas: tanpa analisis sag-tension, p-y nonlinear, torsi pole, gempa (kecil untuk pole ringan), likuefaksi dan pemancangan. Defleksi puncak pole hanya informasi. Verifikasi dengan desain pole/vendor dan uji tiang sesuai SNI 8460:2017.", "Limits: no sag-tension analysis, nonlinear p-y, pole torsion, seismic (small for light poles), liquefaction or driveability. Pole top deflection is information only. Verify with the pole/vendor design and pile tests per SNI 8460:2017."),
    ...R.warn,
  ]
  // ---- MTO: pole, tiang (stub + tertanam), las, guy wire & angkur, cat
  const mto = mtoBag()
  {
    steelMember(mto, L("Pole pipa baja", "Steel pipe pole"), `Ø${nf(s.Dp, 1)} × ${nf(s.tp, 2)} mm`, pipeKgM(s.Dp, s.tp), s.Lpole, 1, Math.PI * s.Dp / 1000)
    pileMto(mto, isH ? { kind: "helical", ds: s.ds, ts: s.ts, L: s.zTip + s.hs, helices: s.helices } : { kind: "pipe", D: s.D, t: s.t, L: s.L + s.hs }, 1, "", L("Tiang pondasi (tertanam + stub)", "Foundation pile (embedded + stub)"))
    mto.add("misc", L("Luas cat / coating — stub di atas tanah", "Paint / coating area — stub above grade"), L("keliling × hs", "perimeter × hs"), Math.PI * Dmm / 1000 * s.hs, "m²")
    weldMto(mto, L("pole – kepala tiang", "pole – pile head"), Math.PI * s.Dp, s.wType === "fillet" ? s.wS : 0, 1)
    if (guy.on) {
      const n = guy.n, cb = Math.cos(guy.beta * Math.PI / 180), Lg = Math.max(s.hG - (s.aType === "helical" ? 0 : s.aE), 0.5) / Math.max(cb, 0.2) + 1.5
      mto.add("misc", `${L("Kawat guy", "Guy wire")} ${gw.nm || ""}`.trim(), `${n} × ${nf(Lg, 2)} m (${L("+ 1,5 m terminasi", "+ 1.5 m terminations")})`, n * Lg, "m", { n })
      mto.add("misc", L("Perlengkapan guy (preformed grip, thimble, shackle, guy guard)", "Guy fittings (preformed grips, thimbles, shackles, guy guard)"), L("per guy", "per guy"), n, "set", { n })
      if (s.aType === "helical") pileMto(mto, { kind: "helical", ds: s.aDs, ts: s.aTs, L: s.aZ / Math.max(cb, 0.2) + 0.5, helices: s.aHel }, n, "", L("Angkur guy", "Guy anchor"))
      else pileMto(mto, { kind: "pipe", D: s.aD, t: s.at, L: s.aL + s.aE + 0.15 }, n, "", L("Angkur guy", "Guy anchor"))
    }
    mto.notes.push(MTO_NOTE(), L("Power pole: cross-arm, isolator, kawat konduktor dan perlengkapan listrik tidak termasuk. Tiang = panjang tertanam + stub hs; angkur pipa = tertanam + aE + 0,15 m.", "Power pole: cross-arms, insulators, conductors and electrical hardware are excluded. Pile = embedded length + stub hs; pipe anchor = embedded + aE + 0.15 m."))
  }
  return { mto, nSup: 1, cmbNote: L("Gaya = reaksi kombinasi pole di acuan kepala tiang / muka tanah (sebelum pembagian ke guy); P tekan +.", "Forces = combined pole reactions at the pile-head / grade reference (before sharing to guys); P compression +."), file: "Pondasi_Power_Pole", title: L("Desain Pondasi Power Pole (Tiang & Guy Wire)", "Power Pole Foundation Design (Pile & Guy Wire)"),
    sub: `${s.ptype ? "Type " + s.ptype + " · " : ""}${FN[s.fn]} · H ${nf(H, 2)} m · ${pipeTxt}${guy.on ? " · " + GT[s.gType] : ""}`, refs: codes + " · SNI 1727:2020",
    metrics, checks: R.checks, kv, tables, notes, drawings, cases, combos, R, settle: null, fdType: "deep", flow, draw,
    steps: poleSteps(s, w, pc, R, { isH, ax, axS, guy, gw, an, tmm, Lp, Dmm }) }
}

// ---------------------------------------------------------------- lembar perhitungan langkah demi langkah
function poleSteps(s, w, pc, R, o) {
  const st = [], sp = pc.sp, sec = (h, rows) => st.push({ h, rows: rows.filter(Boolean) })
  const qw = (z) => qz(w.V, z, w) * kdF(w)
  sec(L("Kawat & jarak span", "Wires & spans"), [
    [L("Span angin", "Wind span"), sp.dead ? "Lw = L1/2" : "Lw = (L1 + L2)/2", sp.dead ? `${nf(s.L1, 1)} / 2` : `(${nf(s.L1, 1)} + ${nf(s.L2, 1)}) / 2`, m(sp.Lw)],
    [L("Span berat", "Weight span"), "Lv = Lw (atau isian)", "", m(sp.Lv)],
    ...pc.sets.map((x) => [`${x.lab} (${x.n}×)`, "T = %RTS × RTS ; f = w·g·L²/(8T)", `${nf(x.pct, 0)}% × ${F(x.w.rts)} ; w ${nf(x.w.w, 4)} kg/m`, `T ${F(x.T, 2)} · f ${m(x.w.w * KG * sp.Lmax ** 2 / (8 * x.T))}`]),
  ])
  sec(L("Beban kawat per set", "Wire loads per set"), pc.sets.flatMap((x) => {
    const th = sp.th * Math.PI / 180, q = qw(x.z), fw = q * s.Gw * s.Cfw * x.w.d / 1000 * sp.Lw * Math.cos(th / 2)
    return [
      [`${x.lab}: ${L("berat", "weight")}`, "V = n·w·g·Lv", `${x.n} × ${nf(x.w.w * KG, 5)} × ${nf(sp.Lv, 1)}`, F(x.n * x.w.w * KG * sp.Lv, 2)],
      [`${x.lab}: ${sp.dead ? L("tarikan dead-end", "dead-end pull") : L("resultan sudut", "angle resultant")}`, sp.dead ? "Hy = n·T" : "Hx = n·2T·sin(θ/2)", sp.dead ? `${x.n} × ${nf(toDisp("F", x.T), 2)}` : `${x.n} × 2 × ${nf(toDisp("F", x.T), 2)} × sin(${nf(sp.th / 2, 2)}°)`, F(sp.dead ? x.n * x.T : x.n * 2 * x.T * Math.sin(th / 2), 2)],
      [`${x.lab}: ${L("angin", "wind")}`, "Hx = n·qz·Kd·Gw·Cf·d·Lw·cos(θ/2)", `qz(${nf(x.z, 2)} m)·Kd = ${Qk(q, 3)} · d ${nf(x.w.d, 2)} mm`, F(x.n * fw, 2)],
    ]
  }))
  const wp = pc.items.filter((it) => it.k === "Wx" && /pole|stub|riser/i.test(it.lab))
  sec(L("Angin pada pole, stub, riser & peralatan", "Wind on pole, stub, riser & equipment"), [
    ...wp.map((it) => [it.lab, "F = Σ qz(z)·Kd·G·Cf·D·Δz", `G ${nf(s.Gs, 2)} · Cf ${nf(s.Cfp, 2)} · z̄ ${nf(it.z, 2)} m`, F(it.Hx, 2)]),
    [L("Peralatan kepala (X / Y)", "Head equipment (X / Y)"), "F = qz(zPh)·Kd·G·CfA", `${Qk(pc.qe, 3)} × ${nf(s.CfAx, 2)} / ${nf(s.CfAy, 2)} m²`, `${F(pc.qe * s.CfAx, 2)} / ${F(pc.qe * s.CfAy, 2)}`],
  ])
  const gv = R.wL
  if (gv) {
    const v = gv.c.vec, g = gv.g
    sec(L(`Reaksi muka tanah & guy — ${gv.c.id}`, `Ground-line reactions & guy — ${gv.c.id}`), [
      [L("Beban pole (tanpa guy)", "Pole loads (without guy)"), "P ; Hx ; Hy ; Mx = ΣHy·z ; My = ΣHx·z", gv.c.formula, `${F(v[0])} ; ${F(v[1], 2)} ; ${F(v[2], 2)} ; ${Mo(v[3])} ; ${Mo(v[4])}`],
      ...(o.guy.on ? [[L("Gaya setara di tinggi guy", "Equivalent force at guy height"), "F = (My, Mx)/hG", `hG = ${m(s.hG)}`, `${F(v[4] / s.hG, 2)} ; ${F(v[3] / s.hG, 2)}`],
        [L("Gaya guy (tarik-saja)", "Guy force (tension only)"), "Th = F·u ≥ 0 ; T = Th/sinβ ≥ Tpre", `β ${nf(o.guy.beta, 0)}° · ψ ${nf(o.guy.psi, 1)}° · Tpre ${F(s.Tpre)}`, g.guys.map((x) => F(x.Td)).join(" ; ")],
        [L("Tekan tambahan dari guy", "Added compression from guy"), "Pg = Σ T·cosβ", "", F(g.Pg)]] : []),
      [L("Reaksi pondasi", "Foundation reactions"), "H = √(Hx'² + Hy'²) ; M = √(Mx'² + My'²) ; e = M/H", "", `P ${F(g.P)} · H ${F(gv.H, 2)} · M ${Mo(gv.M)} · e ${gv.e >= 199 ? "∞" : m(gv.e)}`],
    ])
  }
  const ax = o.ax
  if (o.isH) sec(L("Kapasitas aksial helical (AC358)", "Helical axial capacity (AC358)"), [
    ...ax.hel.map((h, i) => [`Helix ${i + 1} Ø${nf(h.Dh * 1000, 0)} @ ${nf(h.z, 2)} m`, h.type === "clay" ? "Qh = Ah·9·cu" : "Qh = Ah·σ'v·Nq ; Nq = 1 + 0,56(12φ)^(φ/54)", `Ah ${nf(h.Ah, 4)} m² · q ${Qk(h.q, 0)}`, F(h.Q)]),
    [L("Kapasitas ultimit", "Ultimate capacity"), "Qu = min(ΣQh + Qs ; Kt·T)", "", F(ax.Qc)], [L("Kapasitas izin", "Allowable"), "Qa = Qu/FS", `FS ${nf(s.fsC, 2)} / ${nf(s.fsT, 2)}`, `${F(R.Qac)} / ${F(R.Qat)}`],
  ])
  else sec(L("Kapasitas aksial tiang pipa", "Pipe pile axial capacity"), [
    [L("Gesek selimut luar", "Outer shaft friction"), o.axS ? (s.ameth === "spt" ? "fs = 2·N60 ≤ 100 kPa ; α·cu" : s.ameth === "cpt" ? "fs = qc/α_LCPC ≤ fs,maks" : "fs = α·cu ; K·σ'v·tan(φ − 5°) ≤ flim") : "fs = α·cu ; K·σ'v·tan(φ − 5°) ≤ flim", `D ${nf(s.D, 1)} mm · L ${m(s.L)}`, F(ax.Qso)],
    [L("Tahanan ujung", "End bearing"), "q (lapis ujung)", ax.plugged ? L("tersumbat", "plugged") : L("tidak tersumbat", "unplugged"), Qk(ax.q, 0)],
    [L("Kapasitas ultimit tekan / tarik", "Ultimate compression / tension"), "Qu = Qs + q·A ; Qt = Qs + W'", "", `${F(ax.Qc)} / ${F(ax.Qt)}`],
    [L("Kapasitas izin", "Allowable"), "Qa = Qu/FS", `FS ${nf(s.fsC, 2)} / ${nf(s.fsT, 2)}`, `${F(R.Qac)} / ${F(R.Qat)}`],
  ])
  const pm = R.pm
  sec(L("Lateral tiang (Broms + Winkler)", "Pile lateral (Broms + Winkler)"), [
    pm.Tch ? [L("Panjang karakteristik (pasir)", "Characteristic length (sand)"), "T = (EI/nh)^(1/5)", `EI ${nf(pm.EI, 0)} kN·m²`, m(pm.Tch, 3)] : [L("Panjang karakteristik (lempung)", "Characteristic length (clay)"), "R = (EI/67cu)^(1/4)", `EI ${nf(pm.EI, 0)} kN·m²`, m(pm.Rch, 3)],
    [L("Titik jepit", "Fixity"), pm.Tch ? "Lf = 1,8T" : "Lf = 1,4R", "Davisson–Robinson", m(pm.Lf)],
    ...(gv ? [[L("Kapasitas lateral Broms (kepala bebas)", "Broms lateral capacity (free head)"), "Hu(e) ; pu = 3Kp·σ'v·D / 9cu·D", `e = M/H = ${gv.e >= 199 ? "∞" : m(gv.e)} · Mp ${Mo(pm.sec.Mp)}`, `Hu ${F(gv.Hu, 2)} · Ha ${F(gv.Ha, 2)}`]] : []),
    ...(R.wY ? [[L("Defleksi muka tanah", "Ground-line deflection"), "y = H·yH − M·yM (Winkler)", `${R.wY.c.id}: H ${F(R.wY.H, 2)}, M ${Mo(R.wY.M)}`, `${nf(R.wY.y, 1)} mm ≤ ${nf(s.yAllow, 0)} mm`]] : []),
    ...(R.wR ? [[L("Rotasi muka tanah", "Ground-line rotation"), "θ = |H·θH − M·θM|", R.wR.c.id, `${nf(R.wR.th, 3)}° ≤ ${nf(s.thAllow, 2)}°`]] : []),
  ])
  const ws = R.wS
  sec(L("Struktur tiang & pole — AISC 360-16", "Pile & pole structure — AISC 360-16"), [
    [L("Kuat lentur tiang", "Pile flexural strength"), "φMn = 0,9·Fy·Z (kompak)", `t ${L("efektif", "eff.")} ${nf(o.tmm, 2)} mm · Z ${nf(R.capS.Z / 1e3, 1)}×10³ mm³`, Mo(R.capS.phiMn)],
    [L("Beban tekuk kritis", "Elastic critical load"), "Pe = π²·EImin/(K·L)²", `K ${nf(R.Kc, 1)} · L ${m(R.Lc)}`, F(R.Pe)],
    ws ? [L("Amplifikasi P-Δ", "P-Δ amplification"), "B1 = 1/(1 − Peff/Pe) ; Peff = Pu − 0,685·fD·Wdist", `Pu ${F(ws.Pu)} · Peff ${F(ws.Peff)} · ${ws.c.id}`, nf(ws.B1, 3)] : null,
    ws ? [L("Interaksi tiang H1-1", "Pile H1-1 interaction"), "Pr/Pc + 8/9·B1·Mr/Mc ≤ 1", `Mu ${Mo(ws.Mu)} (${L("maks muka tanah / bawah tanah", "max of ground / below ground")})`, nf(ws.urS, 3)] : null,
    R.wPw ? [L("Pole di las stub", "Pole at stub weld"), "M(hs) = M − H·hs ; H1-1", `Mu ${Mo(R.wPw.Mw)} · ${R.wPw.c.id}`, nf(R.wPw.urW, 3)] : null,
  ])
  if (R.wWd) {
    const W = R.W, x = R.wWd, wd = x.weld, MPa = (v) => `${nf(v, 1)} MPa`, Mu = x.B1 * x.Mw
    sec(L(`Las sambungan pole – kepala tiang (z = hs = ${nf(s.hs, 2)} m)`, `Pole – pile head weld (z = hs = ${nf(s.hs, 2)} m)`), [
      [L("Momen di sambungan", "Moment at joint"), "Mu = B1·|M − H·hs|", `B1 ${nf(x.B1, 3)} · M ${Mo(x.M)} · H ${F(x.H, 2)} · ${x.c.id}`, Mo(Mu)],
      ...(W.type === "cjp" ? [
        [L("Penampang las = pipa tertipis", "Weld section = thinner pipe"), "A = π/4·(D² − Di²) ; S = π(D⁴ − Di⁴)/(32D)", `D ${nf(W.D, 1)} · t ${nf(W.tmin, 2)} mm`, `A ${nf(W.base.A, 0)} mm² · S ${nf(W.base.S / 1e3, 1)}×10³ mm³`],
        [L("Tegangan normal", "Normal stress"), "f = Pu/A + Mu/S ≤ 0,9·Fy", "", `${MPa(wd.fn)} ≤ ${MPa(wd.cn)}`],
        [L("Tegangan geser", "Shear stress"), "v = 2Vu/A ≤ 1,0·0,6·Fy", "", `${MPa(wd.fv)} ≤ ${MPa(wd.cv)}`]]
      : W.type === "pjp" ? [
        [L("Cincin las PJP", "PJP weld ring"), "Aw = π·Dw·E ; Sw = π·Dw²·E/4", `Dw ${nf(W.Dw, 1)} · E ${nf(W.te, 1)} mm`, `${nf(W.Aw, 0)} mm² · ${nf(W.Sw / 1e3, 1)}×10³ mm³`],
        [L("Tarik normal las (tekan ditumpu)", "Weld normal tension (compression by bearing)"), "f = Mu/Sw − Pu/Aw ≤ 0,80·0,6·FEXX", "", `${MPa(wd.fn)} ≤ ${MPa(wd.cn)}`],
        [L("Geser las", "Weld shear"), "v = 2Vu/Aw ≤ 0,75·0,6·FEXX", "", `${MPa(wd.fv)} ≤ ${MPa(wd.cv)}`]]
      : [
        [L("Cincin las sudut", "Fillet weld ring"), "te = 0,707w ; Aw = π·Dw·te ; Sw = π·Dw²·te/4", `w ${nf(s.wS, 0)} mm · Dw ${nf(W.Dw, 1)} mm`, `${nf(W.Aw, 0)} mm² · ${nf(W.Sw / 1e3, 1)}×10³ mm³`],
        [L("Tegangan resultan", "Resultant stress"), "fr = √((Pu/Aw + Mu/Sw)² + (2Vu/Aw)²) ≤ 0,75·0,6·FEXX", "", `${MPa(wd.fr)} ≤ ${MPa(wd.cn)}`]]),
      ["UR", "", "", nf(wd.ur, 3)],
    ])
  }
  if (o.guy.on && R.an) {
    const a = R.an
    if (a.type === "helical") sec(L("Angkur helical searah guy", "Helical anchor in line with guy"), [
      [L("Kapasitas tarik", "Tension capacity"), "Qu = Σ Ah·q (individual bearing) ; Qa = Qu/FS", `FS ${nf(s.fsTa, 2)}`, `${F(o.an.ax.Qt)} → ${F(a.Qa)}`],
      [L("Tegangan guy maks", "Max guy tension"), "T ≤ Qa", "", F(a.Tmax)],
      [L("Kedalaman helix teratas", "Top helix depth"), "ztop ≥ 12·Dtop", `${m(o.an.ax.ztop)} / ${nf(o.an.Dtop * 1000, 0)} mm`, `${nf(o.an.ax.ztop / o.an.Dtop, 1)}D`],
    ])
    else sec(L("Tiang angkur guy (pipa vertikal)", "Guy anchor pile (vertical pipe)"), [
      [L("Komponen guy", "Guy components"), "V = T·cosβ ; H = T·sinβ", `T ${F(a.Tmax)} · β ${nf(o.guy.beta, 0)}°`, `${F(a.V)} ; ${F(a.H)}`],
      [L("Cabut", "Uplift"), "V ≤ Qt/FS", `Qt ${F(o.an.ax.Qt)} · FS ${nf(s.fsT, 2)}`, F(a.Qta)],
      [L("Lateral Broms", "Broms lateral"), "H ≤ Hu(e)/FS", `e = aE = ${m(s.aE)}`, `Hu ${F(a.Hu)} · Ha ${F(a.Ha)}`],
      [L("Defleksi", "Deflection"), "y = H·yH − H·aE·yM", "", `${nf(a.y, 1)} mm`],
    ])
  }
  return st
}
