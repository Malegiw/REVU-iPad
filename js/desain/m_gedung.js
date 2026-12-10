// Modul "Gedung Control Room / MCC": formulir, analisis struktur atas (gedung.js), pondasi kolom tipikal F1 (pakai ulang modul pondasi dangkal/dalam),
// MTO, tabel, gambar, lembar hitung. Contoh perhitungan acuan memuat beberapa kesalahan — modul ini TIDAK mengikutinya (lihat catatan koreksi).
import { L, nf, toDisp, uName } from "./core.js"
import { analyzeBuilding, CSEC, cName, SYS, RISK, gridN, gridL, parseSpans } from "./gedung.js"
import { HSEC, hName, secOf, props } from "./pipesup.js"
import { analyzeFooting } from "./footing.js"
import { manBars, ldh } from "./rc.js"
import { footFrom } from "./settle.js"
import { rebarFields, rbOf, DEEP0, fdSection, qaFor, qaNote, isDeep, deepBundle, shallowSettle, effPile, autoCap, autoFoot, singlePile, flowDeep, flowShallow, flowStep, maxLoad, soilSection, pileLayout } from "./deep.js"
import { palette, footingPlan, pmChart } from "./draw.js"
import { planDraw, sectionT, sectionL, roofPlan, bmdDraw, secDraw } from "./gedung_draw.js"
import { skGedung } from "./gedung_sketch.js"
import { footingSteps } from "./steps.js"
import { mtoBag, mtoFooting, pileOf, MTO_NOTE, barKgM, steelMember } from "./mto.js"
import { gridEditor, memberEditor, eqEditor, openEditor } from "./gedung_ui.js"
import { FLR, FLR_OPTS, archOf, archTables, archMto, archPlan, archElev, eqLoadPlan } from "./gedung_arch.js"
import { gedungSuggest, gedungWhy, gedungHint } from "./gedung_saran.js"
import { mepOf, mepChecks, mepTables, mepMto, mepSteps, mepPlan, acPlan, roofDrainPlan, LAMP_OPTS, ACU_OPTS } from "./gedung_mep.js"
import { stairDesign, stairChecks, stairTable, stairSteps, stairDetail } from "./gedung_stair.js"
import { bpTables, bpSteps, bpMto, bpDetail } from "./gedung_bp.js"
import { fig3d } from "./view3d.js"
import { gedung3d } from "./gedung_3d.js"

export const id = "gedung"
export const icon = "🏢"
export const title = () => L("Gedung Control Room / MCC", "Control Room / MCC Building")
export const blurb = () => L("Lantai panggung beton + atap baja pelana di atas rangka momen beton: pelat, balok, kolom, sloof, rafter, gording, trekstang, ikatan angin, simpangan, dan pondasi kolom.",
  "Raised RC floor + steel gable roof on an RC moment frame: slab, beams, columns, tie beams, rafters, purlins, sag rods, bracing, drift and column footings.")
export const codes = "SNI 1726:2019 · SNI 1727:2020 · SNI 2847:2019 (ACI 318M) · AISC 360-16 · AISI S100-16"

export function defaults() {
  return {
    ...DEEP0, gs: 18, qa: 150, muB: 0.45, fsOT: 1.5, fsSL: 1.5, tempFac: 1, minContact: 0.5, cover: 75, db: 16, B: 1.6, Lf: 1.6, t: 0.4, Df: 1.5,
    // geometri
    sx: "4; 4; 4,5", sy: "5; 5", hF: 1.3, hE: 4.8, dTB: 0.5, th: 20, ov: 1.0, conn: "pin", base: "fixed",
    // sistem & gempa
    sys: "smf", rc: "IV", rhoSel: "auto", psiE: 0, Kd: 0.85,
    // beton
    fc: 30, fy: 420, fyt: 280, cov: 40, cB: 500, cH: 500, nbC: 8, dbC: 22, dsC: 10,
    b1b: 300, b1h: 500, b2b: 300, b2h: 450, rbb: 250, rbh: 400, tbb: 300, tbh: 450, dbB: 16, dsB: 10,
    ts: 150, dbS: 10, cvS: 20, cvT: 20,
    // void kabel di bawah panel + balok dudukan panel BP
    cvOn: true, bpb: 300, bph: 500,
    // beban
    qFin: 0.68, qEq: 0, qL: 4.79, qSheet: 0.07, qMisc: 0.05, qCeil: 0.18, Lo: 0.96, gW: 6, tW: 150, gPl: 20, tPl: 15,
    // atap baja
    rafSec: "WF250", kpSec: "WF150", sFy: 250, fly: 2.4,
    pur: "C150", purFy: 240, pSp: 1.2, pCont: false, nSag: 1, dSag: 10, rFy: 240, rFu: 370, dBr: 16, brPan: 2, gcpN: -2.0, gcpP: 0.5,
    // peralatan di lantai (berat operasi, tapak L × D, panel lantai "i,j" = as i+1…i+2 / huruf j…j+1, arah panjang, letak di panel)
    eq: [
      { k: "mcc", nm: "MCC-01", kg: 2000, kW: 1.0, L: 3.2, D: 0.6, bay: "0,1", rot: "x", pos: "y1" },
      { k: "swg", nm: "SWG-01", kg: 2000, kW: 0.8, L: 2.4, D: 1.0, bay: "1,1", rot: "x", pos: "y1" },
      { k: "bat", nm: "BATT-01", kg: 1800, kW: 0.1, L: 2.0, D: 0.8, bay: "2,1", rot: "x", pos: "y1" },
      { k: "ups", nm: "UPS-01", kg: 800, kW: 1.2, L: 1.2, D: 0.8, bay: "2,0", rot: "y", pos: "x1" },
      { k: "dcs", nm: "DCS-01", kg: 900, kW: 0.8, L: 2.4, D: 0.8, bay: "0,0", rot: "y", pos: "x0" },
    ],
    // arsitektur: bukaan dinding tepi (S = as A depan, N = as terakhir, W = as 1, E = as terakhir), finishing, tangga
    open: [
      { k: "d2", side: "S", bay: 1, n: 1, w: 1.8, h: 2.4, sill: 0 },
      { k: "d1", side: "E", bay: 1, n: 1, w: 0.9, h: 2.1, sill: 0 },
      { k: "win", side: "S", bay: 0, n: 1, w: 1.2, h: 1.0, sill: 1.0 },
      { k: "win", side: "S", bay: 2, n: 1, w: 1.2, h: 1.0, sill: 1.0 },
      { k: "lv", side: "W", bay: 1, n: 2, w: 0.6, h: 0.4, sill: 2.3 },
    ],
    flr: "vin", ceil: true, paint: true, ins: true, gut: true, stair: "auto", rail: true, stRmax: 175, stT: 280, stW: 1.2, stLd: 1.5,
    // MEP: penerangan, AC, drainase atap, proteksi kebakaran
    lux: 300, lamp: "tl", nPers: 2, tIn: 24, tOut: 33, ach: 0.5, acType: "w25", acRed: "n1", rain: 150, dDown: 4, fire: true, fMin: 0,
  }
}
const BAR = { 10: "D10", 13: "D13", 16: "D16", 19: "D19", 22: "D22", 25: "D25", 29: "D29", 32: "D32" }
const TIE = { 10: "D10", 13: "D13", 16: "D16" }
const ROD = { 10: "Ø10", 12: "Ø12", 16: "Ø16", 19: "Ø19", 20: "Ø20", 22: "Ø22", 25: "Ø25" }
const WFK = Object.fromEntries(Object.keys(HSEC).map((k) => [k, hName(k)]))
export function form(s) {
  return [
    { id: "geo", sketch: skGedung, icon: "📐", t: L("Geometri gedung & grid", "Building geometry & grid"), badge: `${parseSpans(s.sx).length}×${parseSpans(s.sy).length} · ${nf(parseSpans(s.sx).reduce((a, v) => a + v, 0), 2)} × ${nf(parseSpans(s.sy).reduce((a, v) => a + v, 0), 2)} m`, note: L("Ketik tiap bentang di antara gelembung as (as X bernomor 1, 2, 3 …; as Y berhuruf A, B, C …). ＋ menambah bentang, − menghapus bentang terakhir, ＝ menyamakan semua bentang. Panjang boleh diketik dengan satuan (4,5 m · 15 ft · 14'-9\").", "Type each span between the grid bubbles (X lines numbered 1, 2, 3 …; Y lines lettered A, B, C …). ＋ adds a span, − removes the last span, ＝ equalises all spans. Lengths may be typed with units (4.5 m · 15 ft · 14'-9\")."), fields: [
      { type: "custom", render: (st, oc) => gridEditor(st, oc) },
      { k: "hF", lab: L("Elevasi lantai hF dari muka tanah", "Floor level hF above grade"), u: "m", lo: 0.3, hi: 4 }, { k: "hE", lab: L("Elevasi balok ring / tritisan hE", "Ring beam / eave level hE"), u: "m", lo: 2.5, hi: 10 },
      { k: "dTB", lab: L("Puncak sloof di bawah muka tanah dTB", "Tie-beam top below grade dTB"), u: "m", lo: 0, hi: 2, help: L("Sloof di muka tanah membuat kolom pendek (ℓu ≈ hF − tinggi balok) yang sulit memenuhi geser kapasitas SRPMK. Menurunkan sloof memperpanjang ℓu.", "A tie beam at grade creates a short column (ℓu ≈ hF − beam depth) that rarely meets SMF capacity shear. Lowering the tie beam lengthens ℓu.") },
      { k: "th", lab: L("Kemiringan atap θ", "Roof slope θ"), u: "°", lo: 0, hi: 45 }, { k: "ov", lab: L("Overhang (tritisan) horizontal", "Horizontal overhang"), u: "m", lo: 0, hi: 2.5 },
      { k: "conn", type: "seg", lab: L("Sambungan rafter–kolom", "Rafter–column connection"), opts: { pin: L("Sendi (baut angkur di balok ring)", "Pinned (anchor bolts on ring beam)"), rigid: L("Kaku (momen)", "Rigid (moment)") }, wide: true },
      { k: "base", type: "seg", lab: L("Dasar kolom", "Column base"), opts: { fixed: L("Jepit (pedestal + telapak)", "Fixed (pedestal + footing)"), pinned: L("Sendi", "Pinned") } },
    ] },
    { id: "sys", icon: "🌐", t: L("Sistem struktur, gempa & angin", "Structural system, seismic & wind"), note: L("Parameter respons spektra (SDS, SD1) dari tab Gempa; kecepatan angin dari data lokasi Desain.", "Spectral parameters (SDS, SD1) from the Seismic tab; wind speed from the Design site data."), fields: [
      { k: "sys", type: "seg", lab: L("Sistem penahan gempa", "Seismic force-resisting system"), opts: { smf: L("SRPMK (R 8)", "SMF (R 8)"), imf: L("SRPMM (R 5)", "IMF (R 5)"), omf: L("SRPMB (R 3)", "OMF (R 3)") }, wide: true },
      { k: "rc", type: "seg", lab: L("Kategori risiko", "Risk category"), opts: { II: "I / II", III: "III", IV: "IV" }, help: L("Control room / MCC fasilitas migas yang harus tetap berfungsi: umumnya IV (Ie 1,5; Δa 0,010hsx).", "Oil & gas control room / MCC that must stay operational: usually IV (Ie 1.5; Δa 0.010hsx).") },
      { k: "rhoSel", type: "seg", lab: L("Faktor redundansi ρ", "Redundancy factor ρ"), opts: { auto: L("Otomatis (KDS D–F: 1,3)", "Automatic (SDC D–F: 1.3)"), 1: "1,0", 13: "1,3" } },
      { k: "psiE", lab: L("Fraksi beban hidup lantai pada berat seismik", "Floor live-load fraction in seismic weight"), u: "", lo: 0, hi: 1, help: L("SNI 1726 §7.7.2: 0 untuk lantai umum; ≥ 0,25 untuk gudang. Berat peralatan permanen masukkan sebagai beban peralatan.", "SNI 1726 §7.7.2: 0 for ordinary floors; ≥ 0.25 for storage. Permanent equipment goes in the equipment load.") },
      { k: "Kd", lab: L("Faktor arah angin Kd (gedung)", "Wind directionality Kd (building)"), u: "", lo: 0.8, hi: 1, help: L("SNI 1727 Tabel 26.6-1: SPBAU gedung 0,85.", "SNI 1727 Table 26.6-1: building MWFRS 0.85.") },
    ] },
    { id: "rc", icon: "🧱", t: L("Beton, balok, kolom & pelat", "Concrete, beams, columns & slab"), badge: `K1 ${s.cB}×${s.cH} · B1 ${s.b1b}×${s.b1h} · B2 ${s.b2b}×${s.b2h} · S1 ${s.ts}`, note: L("Satu tabel untuk semua elemen: ubah b × h dan tulangan awal di sini. Tulangan akhir (jumlah batang, jarak sengkang) dipilih otomatis oleh desain. Tombol <b>Ukuran awal otomatis</b> mengisi ukuran pra-desain dari bentang & beban.", "One table for all members: edit b × h and starting bars here. Final reinforcement (bar count, tie spacing) is chosen by the design. <b>Automatic preliminary sizes</b> fills pre-design sizes from spans & loads."), fields: [
      { k: "fc", lab: "fc'", u: "MPa", lo: 20, hi: 50 }, { k: "fy", lab: L("fy tulangan utama", "fy main bars"), u: "MPa", lo: 280, hi: 550 }, { k: "fyt", lab: L("fyt sengkang", "fyt hoops"), u: "MPa", lo: 240, hi: 550 },
      { k: "cov", lab: L("Selimut balok & kolom (ke sengkang)", "Beam & column cover (to hoops)"), u: "mm", lo: 25, hi: 75 },
      { type: "hr", lab: L("Jadwal elemen — ukuran & tulangan awal", "Member schedule — sizes & starting bars") },
      { type: "custom", render: (st, oc) => memberEditor(st, oc) },
      { k: "cvS", lab: L("Selimut bawah pelat", "Slab bottom cover"), u: "mm", lo: 15, hi: 50 }, { k: "cvT", lab: L("Selimut atas pelat", "Slab top cover"), u: "mm", lo: 15, hi: 50 },
    ] },
    { id: "ld", icon: "⬇️", t: L("Beban", "Loads"), fields: [
      { k: "qFin", lab: L("Finishing lantai (keramik + spesi / raised floor)", "Floor finishes (tiles + screed / raised floor)"), u: "Q", lo: 0, hi: 5 }, { k: "qEq", lab: L("Beban mati tambahan merata (kabel tray, ducting)", "Extra uniform dead load (cable trays, ducting)"), u: "Q", lo: 0, hi: 20, help: L("Di luar peralatan yang didaftar di bawah — jangan dihitung dua kali.", "On top of the equipment listed below — do not count twice.") },
      { k: "qL", lab: L("Beban hidup lantai L", "Floor live load L"), u: "Q", lo: 0, hi: 20, help: L("SNI 1727 Tabel 4.3-1: ruang kontrol / komputer 4,79 kPa (100 psf). Lebih dari 4,79 kPa → faktor L pada U3/U5/U7 = 1,0.", "SNI 1727 Table 4.3-1: control / computer rooms 4.79 kPa (100 psf). Above 4.79 kPa → L factor in U3/U5/U7 = 1.0.") },
      { k: "Lo", lab: L("Beban hidup atap Lo (sebelum reduksi)", "Roof live load Lo (before reduction)"), u: "Q", lo: 0, hi: 3, help: L("SNI 1727 §4.8: 0,96 kPa, direduksi R1·R2 per luas tributari elemen (bukan luas atap total), ≥ 0,58 kPa.", "SNI 1727 §4.8: 0.96 kPa, reduced by R1·R2 per member tributary area (not the whole roof), ≥ 0.58 kPa.") },
      { k: "qSheet", lab: L("Penutup atap (metal sheet)", "Roof sheeting"), u: "Q", lo: 0, hi: 1 }, { k: "qMisc", lab: L("Atap lain-lain (MEP, baut)", "Roof misc. (MEP, bolts)"), u: "Q", lo: 0, hi: 1 }, { k: "qCeil", lab: L("Plafon + rangka (digantung di rafter)", "Ceiling + frame (hung from rafters)"), u: "Q", lo: 0, hi: 1, show: (x) => x.ceil !== false },
      { k: "gW", lab: L("Berat jenis dinding (AAC / bata ringan)", "Wall unit weight (AAC)"), u: "G", lo: 4, hi: 20 }, { k: "tW", lab: L("Tebal dinding", "Wall thickness"), u: "mm", lo: 75, hi: 300 },
      { k: "gPl", lab: L("Berat jenis plester", "Plaster unit weight"), u: "G", lo: 15, hi: 24 }, { k: "tPl", lab: L("Tebal plester tiap sisi", "Plaster thickness per face"), u: "mm", lo: 0, hi: 30 },
    ] },
    { id: "eq", icon: "🗄️", t: L("Peralatan di lantai (panel MCC, switchgear, UPS …)", "Floor equipment (MCC, switchgear, UPS panels …)"), badge: `${(s.eq || []).length} ${L("unit", "items")} · ${nf((s.eq || []).reduce((a, e) => a + (e.kg || 0), 0) / 1000, 1)} t`,
      note: L("Tiap peralatan diletakkan di panel lantai (antara as) dengan tapak & beratnya sendiri — bukan dirata-ratakan. Berat operasi = panel + busbar + kabel terpasang (lihat data vendor). Beban mengalir: tapak → pelat panel (momen & geser lokal) → balok di sekeliling panel → kolom → pondasi, dan ikut berat seismik. Panel bertanda \"Void\" (kabel masuk dari bawah): pelat di bawahnya dibuka (void kabel) dan panel duduk di balok dudukan BP di sisi depan & belakangnya.", "Each item sits in a floor bay (between grid lines) with its own footprint & weight — not smeared. Operating weight = panel + busbar + installed cables (see vendor data). Load path: footprint → slab panel (local moment & shear) → beams around the bay → columns → footings, and part of the seismic weight. Panels marked \"Void\" (bottom cable entry): the slab below is opened (cable void) and the panel sits on BP support beams along its front & rear."),
      fields: [{ type: "custom", render: (st, oc) => eqEditor(st, oc) },
        { k: "cvOn", type: "chk", lab: L("Void kabel di bawah panel + balok dudukan panel BP (kolom \"Void\" di tabel)", "Cable void under panels + BP panel support beams (\"Void\" column in the table)") },
        { k: "bpb", lab: L("Lebar balok dudukan BP", "BP support beam width"), u: "mm", lo: 150, hi: 500, show: (x) => x.cvOn !== false, help: L("Sisi panel duduk di tengah BP; void = tapak − ½ lebar BP tiap sisi. BP lebih lebar → void lebih sempit.", "The panel edge sits on the BP centreline; void = footprint − ½ BP width each side. Wider BP → narrower void.") },
        { k: "bph", lab: L("Tinggi balok dudukan BP", "BP support beam depth"), u: "mm", lo: 250, hi: 1000, show: (x) => x.cvOn !== false, help: L("Total termasuk tebal pelat. Bentang = jarak as balok induk; awal ℓ/10 (lendutan ≤ ℓ/480 karena menumpu panel).", "Overall incl. slab. Span = main-beam spacing; start at ℓ/10 (deflection ≤ ℓ/480 as it carries panels).") }] },
    { id: "arch", icon: "🚪", t: L("Arsitektur: bukaan, finishing & tangga", "Architecture: openings, finishes & stairs"), badge: `${(s.open || []).reduce((a, q) => a + (q.n || 1), 0)} ${L("bukaan", "openings")} · ${FLR_OPTS()[s.flr] || ""}`,
      note: L("Pintu, jendela & louver di dinding tepi; jenis lantai mengisi beban finishing; plafon mengisi beban plafon. Hasilnya: denah & tampak arsitektur, jadwal pintu/jendela, tangga + bordes, dan MTO arsitektur.", "Doors, windows & louvers on the perimeter walls; the floor type sets the finish load; the ceiling sets the ceiling load. Output: architectural plan & elevations, door/window schedule, stairs + landings, and the architectural MTO."), fields: [
      { type: "custom", render: (st, oc) => openEditor(st, oc) },
      { type: "hr", lab: L("Finishing & atap", "Finishes & roof") },
      { k: "flr", type: "seg", lab: L("Finishing lantai (mengisi beban finishing)", "Floor finish (sets the finish load)"), opts: FLR_OPTS(), wide: true, on: (st, v) => { if (FLR()[v]) st.qFin = FLR()[v].q } },
      { k: "ceil", type: "chk", lab: L("Plafon gypsum/kalsiboard + rangka hollow, digantung di rafter", "Gypsum/calcium-silicate ceiling + hollow grid, hung from rafters") },
      { k: "paint", type: "chk", lab: L("Cat dinding dalam & luar", "Interior & exterior wall paint") },
      { k: "ins", type: "chk", lab: L("Insulasi atap glasswool + aluminium foil", "Glasswool + aluminium-foil roof insulation") },
      { k: "gut", type: "chk", lab: L("Talang + pipa tegak air hujan", "Gutters + rainwater downpipes") },
      { k: "stair", type: "seg", lab: L("Tangga di pintu (lantai panggung)", "Stairs at doors (raised floor)"), opts: { auto: L("Tangga + bordes beton tiap pintu", "Concrete stair + landing at each door"), none: L("Tidak (oleh pihak lain / ramp)", "No (by others / ramp)") }, wide: true },
      { k: "rail", type: "chk", lab: L("Railing pipa baja di tangga & bordes", "Steel pipe railing on stairs & landings"), show: (x) => x.stair !== "none" },
      { k: "stRmax", lab: L("Optrede maksimum", "Maximum riser"), u: "mm", lo: 100, hi: 220, show: (x) => x.stair !== "none", help: L("Jumlah anak tangga n = ⌈hF / optrede maks⌉. Batas IBC 1011.5.2: 102–178 mm.", "Number of risers n = ⌈hF / max riser⌉. IBC 1011.5.2 limit: 102–178 mm.") },
      { k: "stT", lab: L("Antrede (lebar injakan)", "Tread depth"), u: "mm", lo: 200, hi: 400, show: (x) => x.stair !== "none" },
      { k: "stW", lab: L("Lebar tangga minimum", "Minimum stair width"), u: "m", lo: 0.8, hi: 3, show: (x) => x.stair !== "none", help: L("Dipakai maks(lebar ini; lebar pintu + 0,3 m).", "Uses max(this width; door width + 0.3 m).") },
      { k: "stLd", lab: L("Kedalaman bordes", "Landing depth"), u: "m", lo: 0.9, hi: 3, show: (x) => x.stair !== "none" },
    ] },
    { id: "mep", icon: "💡", t: L("MEP: lampu, AC, drainase atap & kebakaran", "MEP: lighting, AC, roof drainage & fire"), badge: `${nf(s.lux, 0)} lux · ${(ACU_OPTS()[s.acType] || "").split(" (")[0]} · ${nf(s.rain, 0)} mm/${L("jam", "h")}`,
      note: L("Jumlah & letak lampu (metode lumen), unit AC (beban pendinginan dari panas peralatan di tabel Peralatan + lampu + orang + selubung), talang & pipa tegak air hujan, saluran keliling, dan detektor/APAR dihitung otomatis — hasilnya di tabel, gambar denah ME / tata udara / atap & drainase, dan MTO grup <b>ME, plambing & proteksi kebakaran</b>.", "Luminaire count & layout (lumen method), AC units (cooling load from the equipment heat in the Equipment table + lighting + people + envelope), gutters & downpipes, perimeter drain and detectors/extinguishers are computed automatically — see the tables, the ME / HVAC / roof-drainage plans and the <b>MEP, plumbing & fire protection</b> MTO group."), fields: [
      { k: "lux", lab: L("Target kuat penerangan E", "Target illuminance E"), u: "lux", lo: 100, hi: 1000, help: L("SNI 6197:2011: ruang panel / MCC ± 200–300 lux; ruang kontrol operator ± 300–500 lux.", "SNI 6197:2011: panel / MCC rooms ± 200–300 lux; operator control rooms ± 300–500 lux.") },
      { k: "lamp", type: "sel", lab: L("Jenis armatur", "Luminaire type"), opts: LAMP_OPTS() },
      { k: "nPers", lab: L("Jumlah orang di ruang", "Occupants"), u: "", lo: 0, hi: 30 },
      { k: "tIn", lab: L("Suhu ruang rencana", "Design room temperature"), u: "°C", lo: 18, hi: 28 }, { k: "tOut", lab: L("Suhu luar rencana", "Design outdoor temperature"), u: "°C", lo: 28, hi: 42 },
      { k: "ach", lab: L("Udara segar / infiltrasi", "Fresh air / infiltration"), u: L("kali/jam", "ACH"), lo: 0, hi: 6, help: L("Ruang bertekanan positif di area berbahaya: 1–2 kali/jam udara segar tersaring.", "Pressurised rooms in hazardous areas: 1–2 ACH filtered fresh air.") },
      { k: "acType", type: "sel", lab: L("Jenis unit AC", "AC unit type"), opts: ACU_OPTS() },
      { k: "acRed", type: "seg", lab: L("Cadangan unit AC", "AC standby"), opts: { n1: L("N+1 (1 unit cadangan)", "N+1 (1 standby unit)"), n: L("N (tanpa cadangan)", "N (no standby)") } },
      { k: "rain", lab: L("Intensitas hujan rencana i", "Design rainfall intensity i"), u: L("mm/jam", "mm/h"), lo: 30, hi: 400, help: L("Dari kurva IDF stasiun terdekat (durasi 5 menit, periode ulang 10 tahun) — SNI 8153:2015.", "From the nearest station IDF curve (5-minute duration, 10-year return period) — SNI 8153:2015.") },
      { k: "dDown", type: "sel", lab: L("Diameter pipa tegak air hujan", "Rainwater downpipe diameter"), opts: { 3: 'Ø3" (80 mm)', 4: 'Ø4" (100 mm)', 5: 'Ø5" (125 mm)', 6: 'Ø6" (150 mm)' }, show: (x) => x.gut !== false },
      { k: "fire", type: "chk", lab: L("Proteksi kebakaran: detektor asap, APAR CO₂, titik panggil manual, panel alarm", "Fire protection: smoke detectors, CO₂ extinguishers, manual call points, alarm panel") },
    ] },
    { id: "roof", icon: "🏗️", t: L("Atap baja", "Steel roof"), fields: [
      { k: "rafSec", type: "sel", lab: L("Profil rafter", "Rafter section"), opts: WFK }, { k: "kpSec", type: "sel", lab: L("Profil kuda-kuda tegak / king post", "King post section"), opts: WFK },
      { k: "sFy", lab: L("Fy baja profil", "Section steel Fy"), u: "MPa", lo: 200, hi: 450 }, { k: "fly", lab: L("Jarak pengaku flens bawah (fly brace)", "Bottom-flange brace (fly brace) spacing"), u: "m", lo: 0.6, hi: 6 },
      { k: "pur", type: "sel", lab: L("Gording kanal C", "Lipped-channel purlin"), opts: Object.fromEntries(Object.keys(CSEC).map((k) => [k, cName(k)])) }, { k: "purFy", lab: L("Fy gording", "Purlin Fy"), u: "MPa", lo: 200, hi: 550 },
      { k: "pSp", lab: L("Jarak gording (miring)", "Purlin spacing (on slope)"), u: "m", lo: 0.5, hi: 2 }, { k: "pCont", type: "chk", lab: L("Gording menerus / tumpang (R = 0,60)", "Continuous / lapped purlins (R = 0.60)") },
      { k: "nSag", lab: L("Baris trekstang per bentang", "Sag-rod rows per bay"), u: "", lo: 0, hi: 3 }, { k: "dSag", type: "sel", lab: L("Diameter trekstang", "Sag-rod diameter"), opts: ROD },
      { k: "dBr", type: "sel", lab: L("Diameter ikatan angin", "Bracing rod diameter"), opts: ROD }, { k: "brPan", lab: L("Panel ikatan angin per sisi atap", "Bracing panels per roof side"), u: "", lo: 1, hi: 6 },
      { k: "rFy", lab: L("Fy batang bulat", "Rod Fy"), u: "MPa", lo: 200, hi: 450 }, { k: "rFu", lab: L("Fu batang bulat", "Rod Fu"), u: "MPa", lo: 300, hi: 600 },
      { k: "gcpN", lab: L("GCp isap gording (K&K)", "Purlin suction GCp (C&C)"), u: "", lo: -4, hi: -0.5, help: L("SNI 1727 Gambar 30.3-2 sesuai θ, zona, dan luas efektif (ℓ × ℓ/3). Periksa nilai untuk zona tepi/sudut.", "SNI 1727 Fig. 30.3-2 for θ, zone and effective area (ℓ × ℓ/3). Check edge/corner zone values.") },
      { k: "gcpP", lab: L("GCp tekan gording (K&K)", "Purlin pressure GCp (C&C)"), u: "", lo: 0, hi: 1.5 },
    ] },
    soilSection(s),
    fdSection(s, { autoShallow: true }),
    { id: "fd2", icon: "🏗️", t: L("Telapak kolom F1 & kriteria", "Column footing F1 & criteria"), note: L("Satu tipe pondasi F1 untuk semua kolom, didesain terhadap kolom & kombinasi paling kritis.", "One footing type F1 for all columns, designed for the most critical column & combination."), fields: [
      { k: "B", lab: L("Telapak arah X, B", "Footing X, B"), u: "m", lo: 0.6, hi: 6, show: (x) => !isDeep(x) && x.fSize === "manual" }, { k: "Lf", lab: L("Telapak arah Y, L", "Footing Y, L"), u: "m", lo: 0.6, hi: 6, show: (x) => !isDeep(x) && x.fSize === "manual" },
      { k: "t", lab: L("Tebal telapak t", "Footing thickness t"), u: "m", lo: 0.25, hi: 2, show: (x) => x.fSize === "manual" || (isDeep(x) && x.tAuto === false) },
      { k: "fMin", lab: L("Lebar telapak minimum (0 = dari beban)", "Minimum footing width (0 = from loads)"), u: "m", lo: 0, hi: 6, show: (x) => !isDeep(x) && x.fSize !== "manual",
        help: L("Untuk mengendalikan penurunan: telapak lebih lebar → tekanan bersih lebih kecil. Jaga jarak bersih antar telapak ≥ 0,5 m; bila telapak mendekati jarak kolom, pakai pondasi rakit atau tiang.", "To control settlement: a wider footing → lower net pressure. Keep ≥ 0.5 m clear between footings; if footings approach the column spacing, use a raft or piles.") },
      { k: "Df", lab: L("Kedalaman dasar Df", "Base depth Df"), u: "m", lo: 0.6, hi: 5 }, { k: "cover", lab: L("Selimut bawah", "Bottom cover"), u: "mm", lo: 50, hi: 100 },
      { k: "db", type: "sel", lab: L("Tulangan telapak", "Footing bars"), opts: BAR }, ...rebarFields({ lab: L("Penulangan telapak / pile cap", "Footing / pile cap reinforcement") }),
      { k: "sAllow", lab: L("Batas penurunan izin (0 = kriteria proyek)", "Allowable settlement (0 = project criteria)"), u: "mm", lo: 0, hi: 500 },
      { k: "muB", lab: L("μ dasar–tanah", "Base–soil μ"), u: "", lo: 0.2, hi: 0.8 }, { k: "gs", lab: L("γ tanah urug", "Backfill γ"), u: "G", lo: 12, hi: 23 },
      { k: "fsOT", lab: L("FS guling", "FS overturning"), u: "", lo: 1, hi: 3 }, { k: "fsSL", lab: L("FS geser", "FS sliding"), u: "", lo: 1, hi: 3 },
      { k: "tempFac", lab: L("Pengali qa beban sementara", "qa multiplier, temporary"), u: "", lo: 1, hi: 1.33, help: L("1,0 = tanpa kenaikan 33 % (dihapus sejak ASCE 7-05 / SNI 1727:2013).", "1.0 = no 33 % increase (removed since ASCE 7-05 / SNI 1727:2013).") },
      { k: "minContact", lab: L("Kontak min. beban sementara", "Min. contact, temporary"), u: "", lo: 0.3, hi: 1 },
    ] },
  ]
}

// ---------------------------------------------------------------- kombinasi untuk pondasi tipikal: (kombinasi, kolom) paling kritis
function footCombos(o) {
  const pick = new Map(), add = (c, i) => { const k = `${c.id}|${i}`; if (!pick.has(k)) pick.set(k, { c, i }) }
  for (const kind of ["ASD", "LRFD"]) {
    const met = []
    for (const c of o.combos.filter((x) => x.kind === kind)) for (let i = 0; i < o.nCol; i++) {
      const v = c.vec, P = v[5 * i], H = Math.hypot(v[5 * i + 1], v[5 * i + 2]), M = Math.hypot(v[5 * i + 3], v[5 * i + 4])
      met.push({ c, i, P, H, M })
    }
    const top = (f, n) => [...met].sort((a, b) => f(b) - f(a)).slice(0, n).forEach((x) => add(x.c, x.i))
    top((x) => x.P, 3); top((x) => -x.P, 3); top((x) => x.M, 3); top((x) => x.H, 2); top((x) => x.P + 3 * x.M, 3); top((x) => x.M / Math.max(Math.abs(x.P), 1), 3); top((x) => x.H / Math.max(x.P, 1), 2)
  }
  const a1 = o.combos.find((c) => c.base === "A1")
  if (a1) { let im = 0; for (let i = 0; i < o.nCol; i++) if (a1.vec[5 * i] > a1.vec[5 * im]) im = i; add(a1, im) }
  return [...pick.values()].map(({ c, i }) => ({ ...c, id: `${c.id} · ${o.cols[i].lab}`, col: i, vec: c.vec.slice(5 * i, 5 * i + 5) }))
}

const kgM = (wkN) => wkN / 9.81 * 1000
export function run(s, ctx) {
  const o = analyzeBuilding(s.ceil === false ? { ...s, qCeil: 0 } : s, ctx), A = archOf(o, s), M = mepOf(o, s, A)
  A.mep = M
  // tangga + bordes: desain struktur (tipe penentu) → volume, bekisting & tulangan per tangga untuk MTO
  const SD = A.stairs.length ? stairDesign(o, s, A, qaFor(s, ctx, 0.8, 0.8, 0.8).qa) : null
  if (SD) A.stairs.forEach((x) => { const f = x.w / SD.w; Object.assign(x, { V: SD.V * f, Fm: SD.Fm * f, kg: SD.kg * f, tW: SD.W.t, tL: SD.Lnd.t }) })
  o.inp = s
  let I = { ...s, crit: { fsOT: s.fsOT, fsSL: s.fsSL, fsOTs: 1.0, fsSLs: 1.0, tempFac: s.tempFac, minContact: s.minContact } }
  const deep = isDeep(s) && !!ctx.soil
  if (deep) I = effPile(I, ctx)
  else I.fdType = "shallow"
  const uF = uName("F"), uM = uName("M"), uQ = uName("Q"), F_ = (v, d = 1) => `${nf(toDisp("F", v), d)} ${uF}`, M_ = (v, d = 1) => `${nf(toDisp("M", v), d)} ${uM}`, Q_ = (v, d = 2) => `${nf(toDisp("Q", v), d)} ${uQ}`
  const C = o.C, G = o.geo, nm = L("Control Room", "Control Room")

  // ================================================================ PONDASI KOLOM TIPIKAL F1
  const fcb = footCombos(o)
  const rc = { fc: I.fc, fy: I.fy, cover: I.cover, db: I.db, man: manBars(I) }, prc = { fc: I.fc, fy: I.fy, n: Math.round(I.nbC), db: I.dbC, cover: I.cov + I.dsC, tie: I.dsC, rhoMin: 0.01 }
  const hk = ldh(I.db, I.fy, I.fc) / 1000 + 0.075, r05 = (v) => Math.ceil(v * 20 - 1e-6) / 20
  // lebar minimum: kolom + maks(300 mm; ldh + 75 mm) tiap sisi, atau batas minimum pengguna fMin (pengendali penurunan)
  const fMin = Math.max(+s.fMin || 0, 0), minB = r05(Math.max(C.b / 1000 + 0.6, C.b / 1000 + 2 * hk, fMin)), minL = r05(Math.max(C.h / 1000 + 0.6, C.h / 1000 + 2 * hk, fMin))
  const pedH = (Df, t) => Math.max(Df - t - G.dT, 0)
  const mOf = (B, Lf, t, Df) => ({ shape: "rect", B, L: Lf, t, Df, gs: I.gs, label: "F1", peds: [{ x: 0, y: 0, shape: "rect", bx: C.b / 1000, by: C.h / 1000, h: pedH(Df, t) }] })
  let auto = null, sizing = null, m = mOf(I.B, I.Lf, I.t, I.Df)
  if (deep && I.pLay !== "grid") {
    auto = autoCap({ m0: m, combos: fcb, I, ctx, crit: I.crit, rc, prc, minB, minL, tAuto: I.tAuto !== false })
    m = { ...auto.m, label: "F1" }
    Object.assign(I, { B: m.B, Lf: m.L, t: m.t, Df: m.Df, psx: auto.smin, pce: auto.ce })
  } else if (deep) {
    m.piles = pileLayout("rect", I.B, I.Lf, I.psx, I.pce); m.pileD = I.pD / 1000
  } else if (I.fSize !== "manual") {
    sizing = autoFoot({ minTxt: L("kolom + maks(300 mm; ldh + 75 mm) tiap sisi", "column + max(300 mm; ldh + 75 mm) each side"), m0: m, combos: fcb, qaFn: (B, Lx, Df) => qaFor(s, ctx, B, Lx, Df).qa, mu: I.muB, crit: I.crit, rc, prc, minB, minL, tAuto: true })
    m = { ...sizing.m, label: "F1" }
    Object.assign(I, { B: m.B, Lf: m.L, t: m.t, Df: m.Df })
  }
  m.peds = [{ ...m.peds[0], h: pedH(m.Df, m.t) }]
  const qs = deep ? null : qaFor(s, ctx, m.B, m.L, m.Df)
  if (qs) I.qa = qs.qa
  const r = analyzeFooting(m, fcb, { qa: deep ? 1 : I.qa, mu: I.muB }, I.crit, rc, prc)
  const fChecks = r.checks.map((c) => ({ ...c, grp: `${String(c.grp).replace(/^Pedestal/, L("Kolom stub (pedestal)", "Column stub (pedestal)"))} · F1` }))
  const a1 = r.asd.find((a) => a.c.base === "A1") || r.asd[0]
  let DB = null, settle, stTable = null
  if (deep) { DB = deepBundle(I, ctx, [{ m, r }], I.crit, "gedung", nm, I.sAllow || 0); fChecks.push(...DB.checks); settle = DB.settle }
  else { const sh = shallowSettle(ctx, footFrom("rect", m.B, m.L, r.geo.A, m.Df, a1.R.P / r.geo.A, "gedung", `${nm} F1`), I.sAllow || 0); settle = sh.settle; stTable = sh.table; fChecks.push(settle.check) }
  const checks = [...o.checks, ...fChecks, ...stairChecks(o, s, A, SD), ...mepChecks(M)]
  const combos = [...o.combos, ...fcb.map((c) => { const v = new Array(5 * o.nCol).fill(0); for (let k = 0; k < 5; k++) v[5 * c.col + k] = c.vec[k]; return { ...c, vec: v, name: `${c.name} — ${L("pondasi", "footing")}` } })]

  // ================================================================ ringkasan per kelompok balok (tipikal = penentu)
  const GBN = { B1: "B1", B2: "B2", RB: L("Balok ring", "Ring beam"), TB: L("Sloof", "Tie beam") }
  const typ = ["B1", "B2", "RB", "TB"].map((g) => {
    const xs = o.beams.filter((x) => x.m.g === g); if (!xs.length) return null
    const w = xs.reduce((a, b) => (b.r.top.As + b.r.bot.As > a.r.top.As + a.r.bot.As ? b : a))
    const st = xs.reduce((a, b) => (b.r.st.sH < a.r.st.sH || (b.r.st.sH === a.r.st.sH && b.r.st.ds > a.r.st.ds) ? b : a)).r.st
    const sd = xs.map((x) => x.r.tor && x.r.tor.side).filter(Boolean).reduce((a, b) => (!a || b.n * b.db > a.n * a.db ? b : a), null)
    return { g: GBN[g], key: g, sec: w.sec, r: { ...w.r, st }, side: sd, n: xs.length }
  }).filter(Boolean)

  // ================================================================ METRIK, KV
  const sumD = o.cases.D.reduce((a, v, i) => a + (i % 5 === 0 ? v : 0), 0), sumL = o.cases.L.reduce((a, v, i) => a + (i % 5 === 0 ? v : 0), 0)
  const cw = o.cw, d1 = o.drift.reduce((a, b) => (b.D / b.lim > a.D / a.lim ? b : a))
  const metrics = [
    { lab: L("Geser dasar gempa V", "Seismic base shear V"), val: toDisp("F", o.EL.V), d: 1, unit: uF },
    { lab: L("KDS · sistem", "SDC · system"), val: `${o.sdc} · R ${o.sys.R}` },
    { lab: L("Simpangan / izin", "Drift / allowable"), val: `${nf(d1.D, 1)} / ${nf(d1.lim, 1)} mm` },
    { lab: L("UR kolom P–M", "Column P–M UR"), val: cw.w.ur, d: 3 },
    { lab: L("P kolom maks (LRFD)", "Max column P (LRFD)"), val: toDisp("F", Math.max(...o.cols.map((c) => c.Pmax))), d: 0, unit: uF },
    { lab: L("Telapak F1", "Footing F1"), val: `${nf(m.B, 2)} × ${nf(m.L, 2)} × ${nf(m.t, 2)} m${deep ? ` · ${m.piles.length} ${L("tiang", "piles")}` : ""}` },
  ]
  const sysNm = o.sys.nm, lr0 = o.load.lrF[1] || o.load.lrF[0]
  const kv = [
    { title: L("Geometri", "Geometry"), rows: [
      [L("Bentang X (as 1…)", "X spans (lines 1…)"), `${o.sx.map((v) => nf(v, 2)).join(" + ")} = ${nf(o.Lx, 2)} m`], [L("Bentang Y (as A…)", "Y spans (lines A…)"), `${o.sy.map((v) => nf(v, 2)).join(" + ")} = ${nf(o.Ly, 2)} m`],
      [L("Lantai / tritisan / bubungan", "Floor / eave / ridge"), `+${nf(G.hF, 2)} / +${nf(G.hE, 2)} / +${nf(G.zRidge, 2)} m`], [L("Sloof (puncak)", "Tie beam (top)"), `−${nf(G.dT, 2)} m`],
      [L("Atap", "Roof"), `θ ${nf(G.th, 1)}° · overhang ${nf(G.ov, 2)} m · ${L("rafter–kolom", "rafter–column")} ${s.conn === "pin" ? L("sendi", "pinned") : L("kaku", "rigid")}`],
      [L("Kolom / balok", "Columns / beams"), `K1 ${C.b}×${C.h} · B1 ${o.B1.b}×${o.B1.h} · B2 ${o.B2.b}×${o.B2.h} · RB ${o.RB.b}×${o.RB.h} · TB ${o.TB.b}×${o.TB.h}`], [L("Pelat", "Slab"), o.tS, "mm", 0]] },
    { title: L("Beban", "Loads"), rows: [
      [L("Pelat + finishing + beban tambahan merata", "Slab + finishes + extra uniform load"), Q_(o.load.qFD)], ...(o.EQ.length ? [[L(`Peralatan di lantai (${o.EQ.length} unit)`, `Floor equipment (${o.EQ.length} items)`), `${F_(o.WeqT, 1)} · q ${L("tapak maks", "footprint max")} ${Q_(Math.max(...o.EQ.map((e) => e.q)), 1)}`]] : []), [L("Hidup lantai L", "Floor live L"), Q_(o.load.qFL)], [L("Dinding (AAC + plester)", "Wall (AAC + plaster)"), Q_(o.load.qWall)],
      [L("Atap mati (sheet + gording + lain)", "Roof dead (sheet + purlins + misc.)"), Q_(o.load.qRD, 3)], [L("Hidup atap Lr (rafter tengah)", "Roof live Lr (interior rafter)"), `${Q_(lr0.Lr, 3)} (R1 ${nf(lr0.R1, 3)}, R2 ${nf(lr0.R2, 3)}, At ${nf(lr0.At, 1)} m²)`],
      [L("Faktor L pada U3, U5, U7", "L factor in U3, U5, U7"), nf(o.fL, 1)], [L("ΣD / ΣL di dasar kolom", "ΣD / ΣL at column bases"), `${F_(sumD, 0)} / ${F_(sumL, 0)}`]] },
    { title: L("Gempa & angin", "Seismic & wind"), rows: [
      ["SDS / SD1", `${nf(ctx.sp.SDS, 3)} / ${nf(ctx.sp.SD1, 3)}`], [L("Kategori risiko · Ie · KDS", "Risk category · Ie · SDC"), `${s.rc} · ${nf(o.Ie, 2)} · ${o.sdc}`], [L("Sistem", "System"), `${sysNm} (R ${o.sys.R}, Ω0 ${o.sys.O}, Cd ${o.sys.Cd})`],
      ["Ta = 0,0466·hn^0,9", `${nf(o.EL.T, 3)} s`], ["Cs", `${nf(o.EL.Cs, 4)} (${o.EL.rule})`], ["W · V", `${F_(o.EL.W, 0)} · ${F_(o.EL.V, 1)}`], ["ρ", nf(o.rho, 1)],
      [L("Angin V · Kd · qh", "Wind V · Kd · qh"), `${nf(ctx.wind.V, 1)} m/s · ${nf(s.Kd, 2)} · ${Q_(o.wind.qh, 3)}`]] },
    { title: L("Pondasi F1", "Footing F1"), rows: [
      [L("Ukuran", "Size"), `${nf(m.B, 2)} × ${nf(m.L, 2)} × ${nf(m.t, 2)} m, Df ${nf(m.Df, 2)} m`], [L("Kolom stub (pedestal)", "Column stub (pedestal)"), `${C.b}×${C.h} · h ${nf(m.peds[0].h, 2)} m`],
      ...(deep ? [] : [["qa", toDisp("Q", I.qa), uQ, 1], [L("Sumber qa", "qa source"), qaNote(qs)]])] },
    ...(deep ? [DB.kv] : []),
  ]

  // ================================================================ TABEL
  const tables = []
  tables.push({ title: L("Gaya gempa lateral ekivalen per tingkat (SNI 1726 §7.8)", "Equivalent lateral seismic forces per level (SNI 1726 §7.8)"), cols: [L("Tingkat", "Level"), "z (m)", `Wx (${uF})`, "Cvx", `Fx (${uF})`, `Vx (${uF})`],
    rows: [...o.EL.F].reverse().map((f, i, a) => [f.nm, f.z, toDisp("F", f.W), f.Cvx, toDisp("F", f.F), toDisp("F", a.slice(0, i + 1).reduce((x, y) => x + y.F, 0))]), dec: [null, 2, 1, 3, 2, 2], align: ["l", "r", "r", "r", "r", "r"],
    note: L(`k = ${nf(o.EL.k, 2)} (T = ${nf(o.EL.T, 3)} s). Lantai kaku: torsi tak terduga 5 % dibagi ke rangka; atap/balok ring lentur: dibagi menurut lebar tributari.`, `k = ${nf(o.EL.k, 2)} (T = ${nf(o.EL.T, 3)} s). Rigid floor: 5 % accidental torsion distributed to frames; flexible roof/ring: by tributary width.`) })
  const W = o.wind, Gf = 0.85
  tables.push({ title: L("Tekanan angin SPBAU (SNI 1727 Bab 27, gedung tertutup)", "MWFRS wind pressures (SNI 1727 Ch. 27, enclosed)"), cols: [L("Permukaan", "Surface"), "Cp", "q (kPa)", "p = q·G·Cp (kPa)"],
    rows: [[L("Dinding angin datang (z = h)", "Windward wall (z = h)"), 0.8, W.qh, W.qh * Gf * 0.8], [L("Dinding belakang (angin Y)", "Leeward wall (Y wind)"), W.cpLy, W.qh, W.qh * Gf * W.cpLy], [L("Dinding belakang (angin X)", "Leeward wall (X wind)"), W.cpLx, W.qh, W.qh * Gf * W.cpLx],
      [L("Dinding samping", "Side wall"), -0.7, W.qh, W.qh * Gf * -0.7], [L("Atap angin datang (isap)", "Windward roof (suction)"), W.cpW.neg, W.qh, W.qh * Gf * W.cpW.neg], [L("Atap angin datang (tekan)", "Windward roof (pressure)"), W.cpW.pos, W.qh, W.qh * Gf * W.cpW.pos],
      [L("Atap belakang", "Leeward roof"), W.cpLWr, W.qh, W.qh * Gf * W.cpLWr], [L("Tekanan dalam ±GCpi", "Internal pressure ±GCpi"), "±0,18", W.qh, W.qh * 0.18]], dec: [null, 3, 3, 3], align: ["l", "r", "r", "r"],
    note: L(`h rata-rata ${nf(W.hMean, 2)} m, h/L ${nf(W.hLy, 2)} (Y) / ${nf(W.hLx, 2)} (X). Kasus Wy1–Wy4 & Wx1–Wx4 (±arah, ±GCpi, atap isap/tekan) + Wy5–Wx6 beban minimum §27.1.5 (0,77 kPa dinding, 0,38 kPa proyeksi atap). Dinding dari muka tanah dibagi ke titik kolom di lantai & tritisan menurut tinggi tributari.`, `Mean h ${nf(W.hMean, 2)} m, h/L ${nf(W.hLy, 2)} (Y) / ${nf(W.hLx, 2)} (X). Cases Wy1–Wy4 & Wx1–Wx4 (±direction, ±GCpi, roof suction/pressure) + Wy5–Wx6 minimum load §27.1.5 (0.77 kPa walls, 0.38 kPa roof projection). Walls from grade are lumped at column nodes at floor & eave by tributary height.`) })
  tables.push({ title: L("Reaksi dasar kolom per kasus beban (ke pondasi)", "Column base reactions per load case (to foundation)"), cols: [L("Kolom", "Column"), `P D`, `P L`, `P Lr`, `P Wy1`, `Vx Ex`, `Vy Ey`, `My Ex (${uM})`, `Mx Ey (${uM})`],
    rows: o.cols.map((c, i) => [c.lab, ...[o.cases.D[5 * i], o.cases.L[5 * i], o.cases.Lr[5 * i], o.cases.Wy1[5 * i], o.cases.Ex[5 * i + 1], o.cases.Ey[5 * i + 2]].map((v) => toDisp("F", v)), toDisp("M", o.cases.Ex[5 * i + 4]), toDisp("M", o.cases.Ey[5 * i + 3])]),
    dec: [null, 1, 1, 1, 1, 2, 2, 2, 2], align: ["l", "r", "r", "r", "r", "r", "r", "r", "r"], note: L(`Gaya dalam ${uF} kecuali momen. P tekan +. Gempa Ex/Ey sudah termasuk torsi tak terduga; dikalikan ρ pada kombinasi.`, `Forces in ${uF} except moments. P compression +. Ex/Ey include accidental torsion; multiplied by ρ in combinations.`) })
  tables.push(...archTables(o, s, A).filter((t) => t.eq))
  tables.push({ title: L("Pelat lantai — momen per panel (beda hingga, LRFD, kN·m/m)", "Floor slab — moments per panel (finite difference, LRFD, kN·m/m)"), cols: [L("Panel", "Panel"), "lx × ly (m)", L("Tepi (kiri/kanan/bawah/atas)", "Edges (L/R/B/T)"), "Mx+", "My+", "Mx−", "My−"],
    rows: o.PAN.map((p, k) => [`S${k + 1} (${gridN(p.i)}–${gridN(p.i + 1)} / ${gridL(p.j)}–${gridL(p.j + 1)})`, `${nf(p.lx, 2)} × ${nf(p.ly, 2)}`, `${p.ed.l}/${p.ed.r}/${p.ed.b}/${p.ed.t}`, p.mxP, p.myP, -p.mxN, -p.myN]), dec: [null, null, null, 2, 2, 2, 2], align: ["l", "r", "l", "r", "r", "r", "r"],
    note: L("C = menerus (jepit), S = tepi luar (sendi; tulangan atas tepi M+/3). Pola beban hidup: M+ = (1,2D + 0,8L)·m(tepi aktual) + 0,8L·m(semua sendi); M− = (1,2D + 1,6L)·m(tepi aktual).", "C = continuous (fixed), S = exterior (pinned; top edge bars for M+/3). Live-load pattern: M+ = (1.2D + 0.8L)·m(actual edges) + 0.8L·m(all pinned); M− = (1.2D + 1.6L)·m(actual edges).") })
  tables.push({ title: L("Balok — desain per bentang (LRFD)", "Beams — design per span (LRFD)"), cols: [L("Balok", "Beam"), "b×h", `|Mu−| (${uM})`, `Mu+ (${uM})`, L("Atas", "Top"), L("Bawah", "Bottom"), `Ve (${uF})`, L("Sengkang (2h / luar)", "Stirrups (2h / outside)"), `Tu (${uM})`, "Δ L/LT (mm)"],
    rows: o.beams.map((x) => [x.nm, `${x.sec.b}×${x.sec.h}`, toDisp("M", x.r.Mneg), toDisp("M", Math.max(x.r.Mpos, x.r.MposF)), `${x.r.top.n}D${x.r.top.db}`, `${x.r.bot.n}D${x.r.bot.db}`, toDisp("F", x.r.Ve), `${x.r.st.nl}${L("kk", "L")} D${x.r.st.ds}-${x.r.st.sH} / ${x.r.st.sO}`, x.r.tor ? toDisp("M", x.r.tor.Tu) : "–", x.r.defl ? `${nf(x.r.defl.dL, 1)} / ${nf(x.r.defl.dLT, 1)}` : "–"]),
    dec: [null, null, 1, 1, null, null, 1, null, 2, null], align: ["l", "l", "r", "r", "l", "l", "r", "l", "r", "r"] })
  tables.push(...bpTables(o))
  tables.push({ title: L("Kolom — gaya & desain (LRFD)", "Columns — forces & design (LRFD)"), cols: [L("Kolom", "Column"), `Pu maks (${uF})`, `Pu min (${uF})`, L("Penentu", "Governing"), `Mux (${uM})`, `Muy (${uM})`, "UR P–M", `Ve ${L("bawah", "lower")} (${uF})`, L("Sengkang ℓo bawah / atas", "Hoops ℓo lower / upper")],
    rows: o.cols.map((c, i) => { const d = o.colDes[i]; return { cells: [c.lab, toDisp("F", c.Pmax), toDisp("F", c.Pmin), c.w.cb, toDisp("M", c.w.Mx), toDisp("M", c.w.My), c.w.ur, toDisp("F", Math.max(d.st[0].VeY, d.st[0].VeX)), `D${d.st[0].ds}-${d.st[0].sLo} / D${d.st[1].ds}-${d.st[1].sLo}`], cls: c.w.ur > 1 ? "bad" : "" } }),
    dec: [null, 1, 1, null, 1, 1, 3, 1, null], align: ["l", "r", "r", "l", "r", "r", "r", "r", "l"], note: L(`Momen orde-2 dengan δs = 1/(1 − Q) per tingkat & arah. Q maks ${nf(Math.max(o.QS.X[0].Q, o.QS.X[1].Q, o.QS.Y[0].Q, o.QS.Y[1].Q), 4)}.`, `Second-order moments with δs = 1/(1 − Q) per storey & direction. Max Q ${nf(Math.max(o.QS.X[0].Q, o.QS.X[1].Q, o.QS.Y[0].Q, o.QS.Y[1].Q), 4)}.`) })
  tables.push({ title: L("Simpangan antar tingkat & P-Δ (SNI 1726 §7.8.6, §7.8.7, §7.12)", "Storey drift & P-Δ (SNI 1726 §7.8.6, §7.8.7, §7.12)"), cols: [L("Arah", "Dir."), L("Tingkat", "Storey"), "hsx (m)", "δe (mm)", "Δ = Cd·δe/Ie (mm)", L("Izin (mm)", "Allow. (mm)"), "θ", L("Angin 0,6W (mm)", "Wind 0.6W (mm)"), "hsx/400"],
    rows: o.drift.map((d) => [d.dir, d.st ? L("atas", "upper") : L("bawah", "lower"), d.hsx, d.de, d.D, d.lim, d.theta, d.dw, d.limW]), dec: [null, null, 2, 2, 2, 2, 4, 2, 2], align: ["l", "l", "r", "r", "r", "r", "r", "r", "r"],
    note: L(`Δa = ${nf(o.rk.da, 3)}·hsx (kategori risiko ${s.rc})${o.smf ? `, dibagi ρ = ${nf(o.rho, 1)} untuk SRPMK di KDS D–F (§12.12.1.1)` : ""}. hsx = tinggi tingkat (bukan bentang). Angin: simpangan layan 0,6W ≤ hsx/400.`, `Δa = ${nf(o.rk.da, 3)}·hsx (risk category ${s.rc})${o.smf ? `, divided by ρ = ${nf(o.rho, 1)} for SMF in SDC D–F (§12.12.1.1)` : ""}. hsx = storey height (not span). Wind: service drift 0.6W ≤ hsx/400.`) })
  const pu = o.pur
  tables.push({ title: L(`Gording ${cName(s.pur)} — kombinasi LRFD (balok sederhana ℓ ${nf(pu.Lp, 2)} m)`, `Purlin ${cName(s.pur)} — LRFD combinations (simple span ℓ ${nf(pu.Lp, 2)} m)`), cols: [L("Kombinasi", "Combination"), "wn (kN/m)", "wp (kN/m)", `Mx (${uM})`, `My (${uM})`, `Vu (${uF})`],
    rows: pu.pc.map((c) => [c.nm, c.wn, c.wp, toDisp("M", c.Mx), toDisp("M", c.My), toDisp("F", c.V)]), dec: [null, 3, 3, 3, 3, 2], align: ["l", "r", "r", "r", "r", "r"],
    note: L(`φMnx = 0,9·Se·Fy = ${nf(pu.phiMx, 2)} kN·m (Se efektif, AISI §F3.1); isap angin: R·φMnx = ${nf(pu.phiMxU, 2)} (§I6.2.1); φMny = ${nf(pu.phiMy, 2)} kN·m di bentang trekstang ℓs = ${nf(pu.Ls, 2)} m. Angin K&K: p = qh·(GCp − GCpi).`, `φMnx = 0.9·Se·Fy = ${nf(pu.phiMx, 2)} kN·m (effective Se, AISI §F3.1); wind uplift: R·φMnx = ${nf(pu.phiMxU, 2)} (§I6.2.1); φMny = ${nf(pu.phiMy, 2)} kN·m over sag-rod span ℓs = ${nf(pu.Ls, 2)} m. C&C wind: p = qh·(GCp − GCpi).`) })
  tables.push(...archTables(o, s, A).filter((t) => !t.eq), ...stairTable(SD), ...mepTables(o, s, M))
  if (!deep) tables.push({ title: L("Pondasi F1 — kombinasi ASD kritis (tekanan & stabilitas)", "Footing F1 — critical ASD combinations (pressure & stability)"), cols: [L("Kode · kolom", "Code · column"), L("Rumus", "Formula"), `P (${uF})`, "ex (m)", "ey (m)", `q ${L("maks", "max")} (${uQ})`, L("Kontak", "Contact"), "FS OT", "FS SL", "Status"],
    rows: r.asd.map((a) => ({ cells: [a.c.id, a.c.formula, toDisp("F", a.R.P), a.pr.ex, a.pr.ey, isFinite(a.pr.qmax) ? toDisp("Q", a.pr.qmax) : "∞", `${nf(a.pr.contact * 100, 0)}%`, a.fsOT, a.fsSL, a.ok ? "OK" : "NOT OK"], cls: a.ok ? "" : "bad" })), dec: [null, null, 1, 3, 3, 1, null, 2, 2, null], align: ["l", "l", "r", "r", "r", "r", "r", "r", "r", "l"] })
  tables.push({ title: deep ? L("Desain pile cap F1 (LRFD)", "Pile cap F1 design (LRFD)") : L("Desain telapak F1 (LRFD)", "Footing F1 design (LRFD)"), cols: [L("Arah", "Direction"), `Mu+ (${uName("Mm")})`, `Mu− (${uName("Mm")})`, L("Bawah", "Bottom"), L("Atas", "Top"), `Vu (${uName("W")})`, `φVc (${uName("W")})`],
    rows: ["x", "y"].map((ax) => { const q = r.reinf[ax]; return [ax.toUpperCase(), toDisp("Mm", q.Mpos), toDisp("Mm", q.Mneg), q.bot.txt, q.top ? q.top.txt : "–", toDisp("W", q.Vu), toDisp("W", q.phiVc)] }), dec: [null, 1, 1, null, null, 1, 1], align: ["l", "r", "r", "l", "l", "r", "r"] })
  if (deep) tables.push(...DB.tables)
  else if (stTable) tables.push(stTable)

  // ================================================================ GAMBAR
  const kT = o.TF.reduce((a, F) => (F.bw > a.bw ? F : a), o.TF[0]), kL = o.LF[0], fdG = { B: m.B, L: m.L, t: m.t, Df: m.Df }
  const drawings = [
    { make: (md) => planDraw(o, palette(md)), cap: L("Denah struktur lantai: kolom, balok B1/B2, pelat dan tulangannya", "Floor framing plan: columns, B1/B2 beams, slab and its bars") },
    ...(o.EQ.length ? [{ make: (md) => eqLoadPlan(o, palette(md)), cap: L("Penyaluran beban peralatan (panel) ke pelat & balok", "Equipment (panel) load transfer to slab & beams") }] : []),
    ...(o.voDes.length ? [{ make: (md) => bpDetail(o, s, palette(md)), cap: L("Detail void kabel di bawah panel & balok dudukan panel BP", "Cable void under panels & BP panel support beam detail") }] : []),
    { make: (md) => archPlan(o, s, A, palette(md)), cap: L("Denah arsitektur: dinding, pintu, jendela, tangga & tata letak peralatan", "Architectural plan: walls, doors, windows, stairs & equipment layout") },
    { make: (md) => archElev(o, s, A, palette(md)), cap: L("Tampak depan, belakang & samping", "Front, rear & side elevations") },
    ...(SD ? [{ make: (md) => stairDetail(o, s, A, SD, palette(md)), cap: L("Detail tangga & bordes: potongan, denah, tulangan, balok/kolom/pondasi bordes", "Stair & landing detail: section, plan, reinforcement, landing beam/columns/footings") }] : []),
    { make: (md) => mepPlan(o, s, A, M, palette(md)), cap: L("Denah ME: titik lampu, saklar, kotak kontak, panel LP, detektor & APAR", "ME plan: luminaires, switches, sockets, LP panel, detectors & extinguishers") },
    { make: (md) => acPlan(o, s, A, M, palette(md)), cap: L("Denah tata udara: unit AC dalam & luar, pipa refrigeran & kondensat", "HVAC plan: indoor & outdoor AC units, refrigerant & condensate piping") },
    { make: (md) => roofDrainPlan(o, s, A, M, palette(md)), cap: L("Denah atap & drainase air hujan: talang, pipa tegak, saluran keliling", "Roof & rainwater drainage plan: gutters, downpipes, perimeter drain") },
    { make: (md) => sectionT(o, palette(md), kT, fdG), cap: L(`Potongan melintang as ${gridN(kT.k)}: rangka beton, atap baja, sloof dan pondasi`, `Cross-section line ${gridN(kT.k)}: RC frame, steel roof, tie beam and footing`) },
    { make: (md) => sectionL(o, palette(md), kL, fdG), cap: L(`Potongan memanjang as ${gridL(kL.k)}`, `Longitudinal section line ${gridL(kL.k)}`), maxH: 320 },
    { make: (md) => roofPlan(o, palette(md)), cap: L("Denah rangka atap: rafter, gording, trekstang, ikatan angin", "Roof framing plan: rafters, purlins, sag rods, bracing") },
    { make: (md) => bmdDraw(o, palette(md), kT, o.envOf(kT), L(`Selubung momen LRFD — rangka melintang as ${gridN(kT.k)}`, `LRFD moment envelope — transverse frame line ${gridN(kT.k)}`)), cap: L("Diagram momen selubung (rangka melintang)", "Moment envelope (transverse frame)"), maxH: 320 },
    { make: (md) => bmdDraw(o, palette(md), kL, o.envOf(kL), L(`Selubung momen LRFD — rangka memanjang as ${gridL(kL.k)}`, `LRFD moment envelope — longitudinal frame line ${gridL(kL.k)}`)), cap: L("Diagram momen selubung (rangka memanjang)", "Moment envelope (longitudinal frame)"), maxH: 300 },
    { make: (md) => secDraw(o, palette(md), typ), cap: L("Detail penampang kolom & balok", "Column & beam section details"), maxH: 300 },
    { make: (md) => pmChart(o.curves[0], o.pmPts, palette(md), L(`Interaksi P–M kolom ${cw.lab} (biaksial → setara uniaksial)`, `Column ${cw.lab} P–M interaction (biaxial → equivalent uniaxial)`)), cap: L("Diagram interaksi kolom (kombinasi LRFD)", "Column interaction diagram (LRFD combinations)"), maxH: 260, small: true },
  ]
  if (deep) DB.drawings.forEach((d) => drawings.push(d))
  else drawings.push({ make: (md) => footingPlan(r, m, palette(md), L("Denah telapak F1 · tekanan tanah ASD penentu", "Footing F1 plan · governing ASD soil pressure")), cap: L("Denah telapak F1, kolom stub, dan peta tekanan", "Footing F1 plan, column stub and pressure map"), maxH: 300 })
  drawings.forEach((d, i) => { d.cap = `${L("Gambar", "Figure")} ${i + 1} — ${d.cap}` })
  // model 3D (tampil sebagai tab pertama di layar): struktur berlabel & arsitektur
  const g3 = () => gedung3d(s, { m, pile: deep ? { D: (I.pD || 400) / 1000, L: I.pL || 12, kind: I.pk } : null })
  drawings.push(fig3d(g3, `${L("Gambar", "Figure")} ${drawings.length + 1} — ` + L("Model 3D struktur: rangka beton, sloof, pondasi, rangka atap baja & peralatan dengan label elemen", "3D structural model: RC frame, tie beams, footings, steel roof framing & equipment with member labels"), { id: "gd-str", mode: "str", tab: L("3D struktur", "3D structure") }))
  drawings.push(fig3d(g3, `${L("Gambar", "Figure")} ${drawings.length + 1} — ` + L("Model 3D arsitektur: dinding, pintu, jendela, louver, atap metal, talang, tangga & railing", "3D architectural model: walls, doors, windows, louvers, metal roof, gutters, stairs & railing"), { id: "gd-arch", mode: "arch", tab: L("3D arsitektur", "3D architecture") }))

  // ================================================================ CATATAN (termasuk koreksi terhadap contoh)
  const notes = [
    L(`Analisis: rangka 2D per as (${o.TF.length} melintang + ${o.LF.length} memanjang), elemen hingga dengan kekakuan retak (balok 0,35Ig, kolom 0,70Ig; Ec = 4700√fc'). Beban pelat ke balok dengan garis leleh 45° (segitiga/trapesium); beban hidup lantai berpola per panel; beban hidup atap direduksi per luas tributari rafter.`, `Analysis: 2D frames per grid line (${o.TF.length} transverse + ${o.LF.length} longitudinal), finite elements with cracked stiffness (beams 0.35Ig, columns 0.70Ig; Ec = 4700√fc'). Slab loads to beams by 45° yield lines (triangle/trapezoid); patterned floor live load per panel; roof live load reduced per rafter tributary area.`),
    L(`Kombinasi SNI 1727:2020 §2.3/§2.4 dengan Lr (U2 = 1,2D + 1,6L + 0,5Lr, U3/U4 dengan 1,6Lr, A3/A4 dengan Lr); gempa E = ρ·QE ± Ev (0,2SDS·D), arah ±X, ±Y${o.ortho ? " dan 100 % + 30 % ortogonal" : ""}.`, `SNI 1727:2020 §2.3/§2.4 combinations with Lr (U2 = 1.2D + 1.6L + 0.5Lr, U3/U4 with 1.6Lr, A3/A4 with Lr); seismic E = ρ·QE ± Ev (0.2SDS·D), ±X, ±Y${o.ortho ? " and 100 % + 30 % orthogonal" : ""}.`),
    L("Koreksi terhadap contoh perhitungan acuan (tidak diikuti):", "Corrections to the reference example (not followed):"),
    L("• Sistem: R 3,5 dari tabel yang salah — di KDS D rangka beton harus SRPMK (R 8, Ω0 3, Cd 5,5), detail sendi plastis wajib; faktor redundansi ρ = 1,3 tidak boleh diabaikan; kombinasi A9 harus memuat 0,75L.", "• System: R 3.5 from the wrong table — in SDC D an RC frame must be SMF (R 8, Ω0 3, Cd 5.5) with plastic-hinge detailing; redundancy ρ = 1.3 must not be omitted; combination A9 must include 0.75L."),
    L("• Beban: reduksi Lr memakai luas tributari elemen (bukan luas atap total); faktor arah angin Kd 0,85 untuk SPBAU; kategori risiko dan Ie dipakai konsisten (Ie angin tidak ada di SNI 1727:2020); periode gempa tidak dipakai untuk cek angin.", "• Loads: Lr reduction uses the member tributary area (not the whole roof); Kd 0.85 for MWFRS; risk category and Ie applied consistently (no wind Ie in SNI 1727:2020); seismic period not used for the wind check."),
    L("• Simpangan: dihitung dengan tinggi tingkat hsx (bukan bentang) dan dicek untuk gempa (Cd·δe/Ie ≤ Δa/ρ) serta angin; batas lendutan konsisten (rafter Lr ℓ/240, D + Lr ℓ/180; balok lantai L ℓ/360, jangka panjang ℓ/480 bila menumpu dinding).", "• Drift: computed with storey height hsx (not span) and checked for seismic (Cd·δe/Ie ≤ Δa/ρ) and wind; consistent deflection limits (rafter Lr ℓ/240, D + Lr ℓ/180; floor beam L ℓ/360, long-term ℓ/480 when supporting walls)."),
    L("• Geser beton: φ = 0,75 (bukan 0,85); Av,min = maks(0,062√fc'; 0,35)·bw·s/fyt memakai bw (bukan d); batas Vs ≤ 0,66√fc'·bw·d dicek; geser kapasitas SRPMK Ve = ΣMpr/ℓn + Vg dengan Vc = 0; torsi kompatibilitas balok tepi diperhitungkan.", "• Concrete shear: φ = 0.75 (not 0.85); Av,min = max(0.062√fc'; 0.35)·bw·s/fyt uses bw (not d); Vs ≤ 0.66√fc'·bw·d checked; SMF capacity shear Ve = ΣMpr/ℓn + Vg with Vc = 0; edge-beam compatibility torsion included."),
    L("• Lentur: batas regangan εt ≥ 0,004 (bukan 0,75ρb); jarak bersih tulangan ≥ maks(25 mm; db); As,min pelat = 0,0018·b·h (pakai h); selimut pelat & kolom sesuai Tabel 20.6.1.3.1; tidak ada komponen 100×100 sebagai struktur utama; kolom kuat–balok lemah ΣMnc ≥ 1,2ΣMnb.", "• Flexure: strain limit εt ≥ 0.004 (not 0.75ρb); clear bar spacing ≥ max(25 mm; db); slab As,min = 0.0018·b·h (uses h); slab & column cover per Table 20.6.1.3.1; no 100×100 members as primary structure; strong column–weak beam ΣMnc ≥ 1.2ΣMnb."),
    L("• Kolom pendek: sloof di muka tanah membuat kolom bawah ℓu ≈ 0,8 m yang geser kapasitasnya tidak terpenuhi; sloof diturunkan (dTB) dan Ve dibatasi kuat joint (§18.7.6.1.1).", "• Short column: a tie beam at grade gives a lower column ℓu ≈ 0.8 m whose capacity shear cannot be met; the tie beam is lowered (dTB) and Ve limited by joint strength (§18.7.6.1.1)."),
    L("• Pondasi: tekanan tanah dengan eksentrisitas dua arah (rumus yang benar), tanpa kenaikan 33 % qa; momen guling termasuk H × lengan; FS guling ≥ 1,5; tidak memakai tekanan tanah aktif/pasif yang keliru; lentur dengan satuan & fc' yang benar; geser satu arah dan pons dicek; pile cap memakai beban kolom sebenarnya (bukan beban salinan) dan geometri pons yang benar; penurunan dari data tanah proyek.", "• Foundations: biaxial-eccentric soil pressure (correct formula), no 33 % qa increase; overturning includes H × lever arm; FS overturning ≥ 1.5; no incorrect active/passive pressures; flexure with correct units & fc'; one-way and punching shear checked; pile caps use the actual column loads (not copied loads) and correct punching geometry; settlement from project soil data."),
    L("• Gambar: elevasi bubungan konsisten dengan θ dan bentang (rise = Ly/2·tanθ); notasi & ukuran diambil langsung dari hasil desain.", "• Drawings: ridge level consistent with θ and span (rise = Ly/2·tanθ); notation & sizes taken directly from the design results."),
    L(`Gording: koefisien K&K GCp ${nf(s.gcpN, 2)} / +${nf(s.gcpP, 2)} adalah masukan — periksa terhadap SNI 1727 Gambar 30.3-2 untuk θ, zona, dan luas efektif. Pondasi: satu tipe F1 untuk semua kolom (kombinasi & kolom kritis ditandai "kode · kolom").`, `Purlins: C&C coefficients GCp ${nf(s.gcpN, 2)} / +${nf(s.gcpP, 2)} are inputs — verify against SNI 1727 Fig. 30.3-2 for θ, zone and effective area. Foundation: one type F1 for all columns (critical combination & column tagged "code · column").`),
    ...(o.EQ.length ? [L(`Peralatan: ${o.EQ.length} unit, total ${F_(o.WeqT, 1)}, dimodelkan di panel lantainya masing-masing (bukan beban merata): tapak → pelat panel (momen & geser lokal) → balok di sekeliling panel → kolom → pondasi; ikut berat seismik W. Pastikan berat operasi & tapak sesuai data vendor; angkur panel ke lantai (gempa Fp, SNI 1726 Bab 13) oleh disiplin listrik/instrumen.`, `Equipment: ${o.EQ.length} items, total ${F_(o.WeqT, 1)}, modelled in their own floor bays (not smeared): footprint → slab panel (local moment & shear) → beams around the bay → columns → footings; part of the seismic weight W. Confirm operating weights & footprints with vendor data; panel anchorage to the floor (seismic Fp, SNI 1726 Ch. 13) by the electrical/instrument discipline.`)] : []),
    ...o.warn,
    deep ? L("Pondasi dalam: telapak menjadi pile cap kaku; reaksi tiang Pi = P/n ± M·x/Σx².", "Deep foundation: the footing acts as a rigid pile cap; pile reactions Pi = P/n ± M·x/Σx².") : qaNote(qs),
  ]

  // ================================================================ ALUR PERHITUNGAN
  const urG = (re) => { const cs = o.checks.filter((c) => re.test(c.grp) && !c.info); const g = cs.reduce((a, b) => (!a || (isFinite(b.ur) ? b.ur : 99) > (isFinite(a.ur) ? a.ur : 99) ? b : a), null); return g ? g.ur : 0 }
  const bld = [
    { ic: "loads", t: L("Beban gravitasi & angin", "Gravity & wind loads"), v: `ΣD ${F_(sumD, 0)} · ΣL ${F_(sumL, 0)}`, f: L("pelat → balok (45°), dinding, atap; angin SNI 1727 Bab 27", "slab → beams (45°), walls, roof; wind SNI 1727 Ch. 27"), sub: `qh ${Q_(o.wind.qh, 3)} · Lr ${Q_(lr0.Lr, 3)} · ${L("dinding", "wall")} ${Q_(o.load.qWall, 2)}` },
    { ic: "seismic", t: L("Gempa ELF", "Seismic ELF"), v: `V ${F_(o.EL.V, 1)}`, f: "V = Cs·W ; Cs = SDS/(R/Ie)", sub: `${L("KDS", "SDC")} ${o.sdc} · R ${o.sys.R} · Ie ${nf(o.Ie, 2)} · T ${nf(o.EL.T, 3)} s · ρ ${nf(o.rho, 1)}` },
    { ic: "design", t: L("Analisis rangka & desain struktur atas", "Frame analysis & superstructure design"), v: `UR ${L("maks", "max")} ${nf(Math.max(urG(/Kolom|Column/), urG(/Balok|beam|Sloof/), urG(/Pelat|slab/i), urG(/Atap|roof|Gording|Purlin/)), 3)}`,
      f: L("EI retak · pola beban hidup · δs · SRPMK", "cracked EI · live patterns · δs · SMF"), sub: `${L("kolom", "column")} ${nf(urG(/Kolom|Column/), 2)} · ${L("balok", "beam")} ${nf(urG(/Balok|beam|Sloof/), 2)} · ${L("pelat", "slab")} ${nf(urG(/Pelat|slab/i), 2)} · ${L("atap", "roof")} ${nf(urG(/Atap|roof|Gording|Purlin/), 2)} · ${L("simpangan", "drift")} ${nf(d1.D / d1.lim, 2)}` },
  ]
  const ml = maxLoad(r.asd)
  const loadSub = `${L("kolom", "column")} ${fcb.find((c) => c.id === ml.cP) ? o.cols[fcb.find((c) => c.id === ml.cP).col].lab : ""}`
  const fdFlow = deep ? flowDeep({ sp1: auto ? auto.sp1 : singlePile(I, ctx.soil, I.Df), I, P: ml.P, M: ml.M, cP: ml.cP, loadSub, n: DB.gs.reduce((a, g) => a + g.n, 0), nAx: auto ? auto.nAx : ml.P / singlePile(I, ctx.soil, I.Df).Qad,
      layout: auto ? `${auto.nx} × ${auto.ny} ${L("tiang", "piles")}` : `${DB.g0.nx} × ${DB.g0.ny} grid`, auto: !!auto, gov: auto ? auto.gov : "", cap: `${nf(m.B, 2)} × ${nf(m.L, 2)} × ${nf(m.t, 2)} m ×${o.nCol}`, capSub: `s = ${nf(I.psx, 2)} m · ce = ${nf(I.pce, 2)} m`,
      rebar: `X ${r.reinf.x.bot.txt} · Y ${r.reinf.y.bot.txt}`, rebarSub: L("tulangan bawah pile cap", "pile cap bottom bars"), checks, settle })
    : flowShallow({ q: qs, P: ml.P, M: ml.M, cP: ml.cP, loadSub, A: r.geo.A, gov: sizing ? sizing.gov : "", size: `${nf(m.B, 2)} × ${nf(m.L, 2)} × ${nf(m.t, 2)} m ×${o.nCol}`, auto: !!sizing,
      rebar: `X ${r.reinf.x.bot.txt} · Y ${r.reinf.y.bot.txt}`, rebarSub: `d = ${nf(r.d, 0)} mm`, checks, settle })
  const flow = [...bld, ...fdFlow]

  // ================================================================ MTO
  const mto = mtoBag(), hookB = (db) => 12 * db / 1000, lap = (len, db) => Math.max(0, Math.ceil(len / 12 - 1e-9) - 1) * 40 * db / 1000
  const fcS = `fc' ${nf(s.fc, 0)} MPa`
  const Av = o.BPL.Avoid
  mto.add("conc", `${L("Pelat lantai", "Floor slab")} ${fcS}`, `${nf(o.Lx, 2)} × ${nf(o.Ly, 2)} × ${nf(o.tS / 1000, 3)} m${Av > 0 ? ` − void ${nf(Av, 2)} m²` : ""}`, (o.Lx * o.Ly - Av) * o.tS / 1000, "m³")
  const bmG = { B1: [L("Balok lantai B1", "Floor beam B1"), true], B2: [L("Balok lantai B2", "Floor beam B2"), true], RB: [L("Balok ring", "Ring beam"), false], TB: [L("Sloof", "Tie beam"), false] }
  for (const g of ["B1", "B2", "RB", "TB"]) {
    const xs = o.beams.filter((x) => x.m.g === g); if (!xs.length) continue
    const sec = xs[0].sec, hh = (bmG[g][1] ? sec.h - o.tS : sec.h) / 1000, cl = xs.reduce((a, x) => a + x.r.ln, 0)
    mto.add("conc", `${bmG[g][0]} ${sec.b}×${sec.h} ${fcS}`, `${xs.length} ${L("bentang", "spans")} · ℓn ${nf(cl, 2)} m${bmG[g][1] ? ` · ${L("di bawah pelat", "below slab")}` : ""}`, sec.b / 1000 * hh * cl, "m³", { n: xs.length })
    mto.add("form", `${L("Bekisting", "Formwork")} ${bmG[g][0].toLowerCase()}`, g === "TB" ? L("2 sisi", "2 sides") : L("2 sisi + alas", "2 sides + soffit"), (2 * hh + (g === "TB" ? 0 : sec.b / 1000)) * cl, "m²")
    // tulangan: memanjang (atas/bawah tiap bentang c/c + kait 12db + lewatan), sengkang (2h di kedua ujung pada sH, sisanya sO), sisi torsi
    const byDb = new Map(), put = (db, len) => byDb.set(db, (byDb.get(db) || 0) + len)
    for (const x of xs) {
      const Lb = x.m.L + 2 * hookB(x.r.top.db); put(x.r.top.db, x.r.top.n * (Lb + lap(Lb, x.r.top.db))); put(x.r.bot.db, x.r.bot.n * (Lb + lap(Lb, x.r.bot.db)))
      if (x.r.tor && x.r.tor.side) put(x.r.tor.side.db, 2 * x.r.tor.side.n * Lb)
      const st = x.r.st, h2 = Math.min(2 * sec.h / 1000, x.r.ln / 2), nH = 2 * Math.ceil(h2 / (st.sH / 1000)), nO = Math.max(0, Math.ceil((x.r.ln - 2 * h2) / (st.sO / 1000)))
      const per = (2 * (sec.b + sec.h) - 8 * o.inp.cov) / 1000 + 2 * Math.max(6 * st.ds, 75) / 1000 + (st.nl - 2) * ((sec.h - 2 * o.inp.cov) / 1000 + 0.15)
      put(st.ds, (nH + nO + 1) * per)
    }
    byDb.forEach((len, db) => mto.add("rebar", `${L("Tulangan", "Rebar")} ${bmG[g][0].toLowerCase()} D${db}`, `${nf(len, 1)} m × ${nf(barKgM(db), 3)} kg/m`, len * barKgM(db), "kg", { db }))
  }
  const hCol = G.hE + G.dT
  mto.add("conc", `${L("Kolom K1", "Column K1")} ${C.b}×${C.h} ${fcS}`, `${o.nCol} × ${nf(hCol, 2)} m (${L("puncak sloof → puncak balok ring", "tie-beam top → ring-beam top")})`, C.b * C.h / 1e6 * hCol * o.nCol, "m³", { n: o.nCol })
  mto.add("form", L("Bekisting kolom", "Column formwork"), L("keliling × tinggi", "perimeter × height"), 2 * (C.b + C.h) / 1000 * hCol * o.nCol, "m²")
  { const dbC = s.dbC, Lc = hCol + 40 * dbC / 1000 + hookB(dbC); mto.add("rebar", `${L("Tulangan kolom", "Column bars")} D${dbC}`, `${o.nCol} × ${Math.round(s.nbC)} × ${nf(Lc, 2)} m`, o.nCol * Math.round(s.nbC) * Lc * barKgM(dbC), "kg", { db: dbC })
    const per = (2 * (C.b + C.h) - 8 * o.inp.cov) / 1000 + 2 * 0.075 + 2 * (o.nfX - 2) * ((Math.max(C.b, C.h) - 2 * o.inp.cov) / 1000 + 0.15)
    const byDs = new Map()
    o.colDes.forEach((d) => d.st.forEach((x, st) => { const hgt = st ? G.hE - G.hF : G.zf, lo = Math.min(x.lo / 1000, hgt / 2), n = x.full ? Math.ceil(hgt / (x.sLo / 1000)) + 1 : 2 * Math.ceil(lo / (x.sLo / 1000)) + Math.ceil((hgt - 2 * lo) / (x.sOut / 1000)) + 1; byDs.set(x.ds, (byDs.get(x.ds) || 0) + n * per) }))
    byDs.forEach((len, ds) => mto.add("rebar", `${L("Sengkang & pengikat silang kolom", "Column hoops & crossties")} D${ds}`, `${nf(len, 1)} m`, len * barKgM(ds), "kg", { db: ds })) }
  { const lenX = (o.Ly / (o.SX.pos.b.s / 1000) + 1) * (o.Lx + 2 * hookB(o.SX.pos.b.db)), lenY = (o.Lx / (o.SY.pos.b.s / 1000) + 1) * (o.Ly + 2 * hookB(o.SY.pos.b.db))
    mto.add("rebar", `${L("Tulangan bawah pelat", "Slab bottom bars")} X ${o.SX.pos.b.txt}`, `${nf(lenX, 0)} m`, lenX * barKgM(o.SX.pos.b.db), "kg", { db: o.SX.pos.b.db })
    mto.add("rebar", `${L("Tulangan bawah pelat", "Slab bottom bars")} Y ${o.SY.pos.b.txt}`, `${nf(lenY, 0)} m`, lenY * barKgM(o.SY.pos.b.db), "kg", { db: o.SY.pos.b.db })
    const mnS = Math.min(...o.sx, ...o.sy), topLen = (b, nLines, lineLen, ext) => nLines * (lineLen / (b.s / 1000) + 1) * (ext ? 0.3 * mnS + hookB(b.db) : 0.6 * mnS + 0.3)
    const tX = topLen(o.SX.neg.b, o.nx - 1, o.Ly, false) + topLen(o.SX.ext.b, 2, o.Ly, true), tY = topLen(o.SY.neg.b, o.ny - 1, o.Lx, false) + topLen(o.SY.ext.b, 2, o.Lx, true)
    mto.add("rebar", L("Tulangan atas pelat (tumpuan & tepi)", "Slab top bars (supports & edges)"), `X ${o.SX.neg.b.txt} / ${o.SX.ext.b.txt} · Y ${o.SY.neg.b.txt} / ${o.SY.ext.b.txt} · ${L("panjang 0,3ℓn tiap sisi", "0.3ℓn each side")}`, tX * barKgM(o.SX.neg.b.db) + tY * barKgM(o.SY.neg.b.db), "kg", { db: o.SX.neg.b.db }) }
  mto.add("form", L("Bekisting alas pelat", "Slab soffit formwork"), Av > 0 ? L(`luas lantai − void ${nf(Av, 2)} m² (+ tepi void)`, `floor area − voids ${nf(Av, 2)} m² (+ void edges)`) : L("luas lantai", "floor area"), o.Lx * o.Ly - Av + o.voDes.reduce((a, x) => a + 2 * (x.v.w + x.v.len) * o.tS / 1000, 0), "m²")
  bpMto(mto, o, s)
  // baja atap
  const cs = Math.cos(G.th * Math.PI / 180), rp = props(secOf(s.rafSec)), kp = props(secOf(s.kpSec)), perimI = (p) => (2 * p.bf * 2 + 2 * p.d - 2 * p.tw) / 1000
  steelMember(mto, L("Rafter", "Rafter"), secOf(s.rafSec).nm, kgM(rp.w), G.Lraf, o.nx + 1, perimI(rp))
  if (G.posts.length) steelMember(mto, L("King post", "King post"), secOf(s.kpSec).nm, kgM(kp.w), G.posts.reduce((a, j) => a + G.rise * (1 - Math.abs(o.Y[j] - o.Ly / 2) / (o.Ly / 2)), 0), o.nx + 1, perimI(kp))
  const nPur = 2 * (Math.floor((o.Ly / 2 + G.ov) / cs / s.pSp) + 1), cp = o.cpu
  steelMember(mto, L("Gording", "Purlins"), cName(s.pur), cp.A * 7850e-6, o.Lx + 0.3, nPur, 2 * (cp.d + 2 * cp.b + 2 * cp.c) / 1000)
  const nS = Math.max(0, Math.round(s.nSag))
  if (nS) mto.add("steel", `${L("Trekstang", "Sag rods")} Ø${s.dSag}`, `${nS * o.nx * 2} × ${nf((o.Ly / 2 + G.ov) / cs, 2)} m`, nS * o.nx * 2 * (o.Ly / 2 + G.ov) / cs * barKgM(s.dSag), "kg", { n: nS * o.nx * 2 })
  { const nP = Math.max(1, Math.round(s.brPan)), pan = o.Ly / 2 / cs / nP, nb = o.nx > 1 ? 2 : 1, dl = Math.hypot(o.sx[0], pan) + 0.2
    mto.add("steel", `${L("Ikatan angin", "Bracing rods")} Ø${s.dBr} + turnbuckle`, `${nb} ${L("bentang", "bays")} × 2 ${L("sisi", "sides")} × ${nP} × 2 ${L("diagonal", "diagonals")} × ${nf(dl, 2)} m`, nb * 2 * nP * 2 * dl * barKgM(s.dBr), "kg", { n: nb * 4 * nP }) }
  archMto(mto, o, s, A)
  mepMto(mto, o, s, M)
  mtoFooting(mto, m, r, { fc: I.fc, nBars: Math.round(s.nbC), dbP: s.dbC, count: o.nCol, lab: "F1", pedName: L("Kolom stub (pedestal)", "Column stub (pedestal)"), pile: deep ? pileOf(I) : null })
  mto.notes.push(MTO_NOTE(), L("Arsitektur: dinding bersih = panjang dinding antar kolom × tinggi (di atas & di bawah lantai) − luas bukaan; plester 2 sisi; cat = dinding 2 sisi + muka kolom & balok tepi; lantai & plafon = luas dalam bersih; atap = panjang rafter × (panjang gedung + 0,3 m); tangga tiap pintu: optrede ≤ 175 mm, antrede 280 mm, pelat 150 mm, tulangan ± 100 kg/m³ (perkiraan). Merk & spesifikasi mengikuti dokumen proyek.", "Architecture: net wall = wall length between columns × height (above & below the floor) − openings; plaster both faces; paint = walls both faces + edge column & beam faces; floor & ceiling = net inside area; roof = rafter length × (building length + 0.3 m); stairs at each door: risers ≤ 175 mm, 280 mm treads, 150 mm waist, rebar ± 100 kg/m³ (estimate). Brands & specifications per project documents."), L("Gedung: tulangan balok = jumlah batang × (bentang c/c + kait 12db) + lewatan 40db tiap 12 m; sengkang di 2h dari muka kolom pada jarak sendi plastis, sisanya jarak luar; tulangan atas pelat 0,3ℓn tiap sisi tumpuan. Baja: berat profil × panjang; ikatan angin + 0,2 m untuk turnbuckle.", "Building: beam bars = bar count × (c/c span + 12db hooks) + 40db laps every 12 m; stirrups within 2h of the column face at hinge spacing, the rest at outside spacing; slab top bars 0.3ℓn each side of supports. Steel: section weight × length; bracing + 0.2 m for turnbuckles."))

  // ================================================================ LEMBAR HITUNG
  const steps = [flowStep(flow), ...bldSteps(o, s, ctx, F_, M_, Q_), ...bpSteps(o), ...stairSteps(SD), ...mepSteps(M), ...(deep ? DB.steps : [...(qs && qs.r ? [{ h: L("Daya dukung izin dari data tanah", "Allowable bearing from soil data"), rows: qs.r.rows }] : [])]), ...footingSteps(m, r, rc, prc, "F1")]

  return { mto, nSup: o.nCol, rbAuto: rbOf(r.reinf), file: "Gedung_ControlRoom", title: L("Desain Gedung Control Room / MCC", "Control Room / MCC Building Design"),
    sub: `${nf(o.Lx, 2)} × ${nf(o.Ly, 2)} m · ${o.nx}×${o.ny} ${L("bentang", "bays")} · +${nf(G.hF, 2)} / +${nf(G.hE, 2)} m · ${o.smf ? L("SRPMK", "SMF") : s.sys === "imf" ? L("SRPMM", "IMF") : L("SRPMB", "OMF")} · F1 ${nf(m.B, 2)} × ${nf(m.L, 2)} m${deep ? ` · ${m.piles.length} ${L("tiang", "piles")}` : ""}`,
    refs: codes, metrics, checks, kv, tables, notes, drawings, cases: o.cases, combos, tpls: o.tpls, out: { res: [{ m, r }], bld: o, arch: A, mep: M, stair: SD }, settle, fdType: deep ? "deep" : "shallow", flow, steps,
    cmbNote: L("Gaya = jumlah/maks seluruh kolom di dasar kolom (puncak sloof); kombinasi pondasi “kode · kolom” = gaya kolom kritis itu saja.", "Forces = sum/max over all column bases (tie-beam top); footing combinations “code · column” = that critical column only.") }
}

// ---------------------------------------------------------------- lembar hitung struktur atas
function bldSteps(o, s, ctx, F_, M_, Q_) {
  const sec = (h, rows) => ({ h, rows: rows.filter(Boolean) }), G = o.geo, ld = o.load, out = []
  const lr = ld.lrF[1] || ld.lrF[0]
  out.push(sec(L("Beban gravitasi — SNI 1727:2020", "Gravity loads — SNI 1727:2020"), [
    [L("Pelat + finishing + peralatan", "Slab + finishes + equipment"), "qD = 24·t + qfin + qeq", `24 × ${nf(o.tS / 1000, 3)} + ${nf(s.qFin, 2)} + ${nf(s.qEq, 2)}`, Q_(ld.qFD)],
    [L("Dinding AAC + plester 2 sisi", "AAC wall + plaster both faces"), "qw = γw·tw + 2·γp·tp", `${nf(s.gW, 1)} × ${nf(s.tW / 1000, 3)} + 2 × ${nf(s.gPl, 1)} × ${nf(s.tPl / 1000, 3)}`, Q_(ld.qWall)],
    [L("Dinding di balok tepi (bukaan dikurangi)", "Wall on edge beams (openings deducted)"), "w = qw·(Hup·ℓ − ΣAbukaan)/ℓ", `Hup ${nf(G.Hup, 2)} m · ${L("bukaan", "openings")} ${nf(o.AopT, 2)} m²`, ""],
    [L("Atap mati", "Roof dead"), "qRD = sheet + gording/jarak + lain", `${nf(s.qSheet, 2)} + ${nf(ld.qPur, 3)} + ${nf(s.qMisc, 2)}`, Q_(ld.qRD, 3)],
    [L("Reduksi beban hidup atap (rafter tengah)", "Roof live reduction (interior rafter)"), "Lr = Lo·R1·R2 ≥ 0,58 ; R1 = 1,2 − 0,011At ; R2 = 1,2 − 0,05F, F = 12·tanθ", `At ${nf(lr.At, 2)} m², F ${nf(lr.F, 2)} → R1 ${nf(lr.R1, 3)}, R2 ${nf(lr.R2, 3)}`, Q_(lr.Lr, 3)],
    [L("Beban pelat ke balok", "Slab load to beams"), L("w(x) = q·min(x; ℓ − x; a/2) dari panel kiri & kanan (garis leleh 45°)", "w(x) = q·min(x; ℓ − x; a/2) from panels each side (45° yield lines)"), "", L("trapesium/segitiga", "trapezoid/triangle")],
  ]))
  if (o.EQ.length) out.push(sec(L("Peralatan di lantai — beban terpusat per panel", "Floor equipment — concentrated loads per bay"), [
    [L("Berat", "Weight"), "W = m·g", L("berat operasi vendor", "vendor operating weight"), ""],
    [L("Tekanan tapak", "Footprint pressure"), "q = W/(a·b)", L("tapak dibatasi ½ lebar balok + 0,1 m dari as", "footprint kept ½ beam width + 0.1 m off the grid line"), ""],
    [L("Ke balok", "To beams"), L("tiap sel tapak → tepi panel terdekat (garis leleh 45°)", "each footprint cell → nearest panel edge (45° yield lines)"), L("beban garis D pada segmen balok", "D line load on the beam segment"), ""],
    [L("Pelat lokal", "Local slab"), "M+ = ½(M tepi aktual + M sendi) ; M− = M tepi aktual", L("pelat beda hingga dengan beban tambalan (1,2D)", "finite-difference plate with patch load (1.2D)"), ""],
    ...o.EQ.map((e) => [e.nm, `${nf(e.kg, 0)} kg · ${nf(e.a, 2)} × ${nf(e.b, 2)} m · ${gridN(e.i)}–${gridN(e.i + 1)}/${gridL(e.j)}–${gridL(e.j + 1)}`, Object.values(e.edge || {}).map((g) => `${g.beam.split(" ")[0]} ${nf(g.P, 2)}`).join(" + "), `${F_(e.W, 2)} · q ${Q_(e.q, 1)}`]),
    [L("Berat seismik peralatan", "Equipment seismic weight"), "ΣW", L("ke tingkat lantai", "to the floor level"), F_(o.WeqT, 1)],
  ]))
  const W = o.wind
  out.push(sec(L("Beban angin — SNI 1727:2020 Bab 26–27", "Wind load — SNI 1727:2020 Ch. 26–27"), [
    [L("Tinggi atap rata-rata", "Mean roof height"), "h = hE + rise/2 (θ ≥ 10°)", `${nf(G.hE, 2)} + ${nf(G.rise, 2)}/2`, `${nf(W.hMean, 2)} m`],
    [L("Tekanan velositas", "Velocity pressure"), "qh = 0,613·Kz·Kzt·Ke·Kd·V²", `V ${nf(ctx.wind.V, 1)} m/s, Kd ${nf(W.Kd, 2)}, ${L("eksposur", "exposure")} ${ctx.wind.exp}`, Q_(W.qh, 3)],
    [L("Atap angin datang", "Windward roof"), L("Cp dari Gbr. 27.3-1 (θ, h/L)", "Cp from Fig. 27.3-1 (θ, h/L)"), `θ ${nf(G.th, 1)}°, h/L ${nf(W.hLy, 2)}`, `${nf(W.cpW.neg, 3)} / ${nf(W.cpW.pos, 3)}`],
    [L("Tekanan neto permukaan", "Net surface pressure"), "p = q·G·Cp − qi·(±GCpi)", "G 0,85 · GCpi ±0,18", ""],
    [L("Beban minimum", "Minimum load"), "§27.1.5: 0,77 kPa (dinding) + 0,38 kPa (proyeksi atap)", L("kasus terpisah Wy5, Wy6, Wx5, Wx6", "separate cases Wy5, Wy6, Wx5, Wx6"), ""],
    [L("Gording (K&K)", "Purlin (C&C)"), "p = qh·(GCp − GCpi)", `${nf(s.gcpN, 2)} / +${nf(s.gcpP, 2)} ; ±0,18`, `${Q_(W.pNeg, 3)} / ${Q_(W.pPos, 3)}`],
  ]))
  const E = o.EL
  out.push(sec(L("Beban gempa — SNI 1726:2019 §7.8 (ELF)", "Seismic load — SNI 1726:2019 §7.8 (ELF)"), [
    [L("Kategori desain seismik", "Seismic design category"), L("Tabel 8 & 9 (SDS, SD1, kategori risiko)", "Tables 8 & 9 (SDS, SD1, risk category)"), `SDS ${nf(ctx.sp.SDS, 3)}, SD1 ${nf(ctx.sp.SD1, 3)}, ${s.rc}`, o.sdc],
    [L("Periode pendekatan", "Approximate period"), "Ta = Ct·hn^x = 0,0466·hn^0,9", `hn ${nf(G.hE, 2)} m`, `${nf(E.T, 3)} s`],
    [L("Koefisien respons seismik", "Seismic response coefficient"), "Cs = SDS/(R/Ie) ≤ SD1/(T·R/Ie), ≥ 0,044·SDS·Ie ≥ 0,01", `${nf(ctx.sp.SDS, 3)} / (${o.sys.R} / ${nf(o.Ie, 2)})`, `${nf(E.Cs, 4)} (${E.rule})`],
    [L("Berat seismik", "Seismic weight"), "W = Σ(D + ψ·L) " + L("di lantai & atap", "at floor & roof"), E.F.map((f) => `${f.nm} ${nf(f.W, 0)}`).join(" + "), F_(E.W, 0)],
    [L("Geser dasar", "Base shear"), "V = Cs·W", `${nf(E.Cs, 4)} × ${nf(E.W, 1)}`, F_(E.V, 2)],
    ...E.F.map((f) => [`F ${f.nm}`, "Fx = Cvx·V ; Cvx = wx·hx^k/Σ", `Cvx ${nf(f.Cvx, 3)}, k ${nf(E.k, 2)}`, F_(f.F, 2)]),
    [L("Redundansi & vertikal", "Redundancy & vertical"), "E = ρ·QE ± 0,2·SDS·D", `ρ ${nf(o.rho, 1)} · 0,2 × ${nf(ctx.sp.SDS, 3)} = ${nf(0.2 * ctx.sp.SDS, 3)}`, ""],
  ]))
  const P0 = o.PAN.reduce((a, p) => (p.mxP + p.myP > a.mxP + a.myP ? p : a))
  out.push(sec(L("Pelat lantai dua arah — SNI 2847 Bab 8", "Two-way floor slab — SNI 2847 Ch. 8"), [
    [L("Panel penentu", "Governing panel"), L("pelat beda hingga ∇⁴w = q/D (ν 0,2)", "finite-difference plate ∇⁴w = q/D (ν 0.2)"), `${nf(P0.lx, 2)} × ${nf(P0.ly, 2)} m · ${P0.ed.l}${P0.ed.r}${P0.ed.b}${P0.ed.t}`, `Mx+ ${nf(P0.mxP, 2)} · My+ ${nf(P0.myP, 2)} kN·m/m`],
    [L("Tulangan lapangan X", "Midspan bars X"), "As = 0,85fc'/fy·(1 − √(1 − 2Mu/(φ·0,85fc'·b·d²)))·b·d ≥ 0,0018·b·h", `Mu ${nf(o.SX.pos.Mu, 2)}, d ${nf(o.SX.pos.d, 0)} mm`, `${o.SX.pos.b.txt} (φMn ${nf(o.SX.pos.phiMn, 2)})`],
    [L("Tulangan lapangan Y", "Midspan bars Y"), "", `Mu ${nf(o.SY.pos.Mu, 2)}, d ${nf(o.SY.pos.d, 0)} mm`, `${o.SY.pos.b.txt} (φMn ${nf(o.SY.pos.phiMn, 2)})`],
    [L("Tulangan tumpuan (atas)", "Support bars (top)"), "", `X Mu ${nf(o.SX.neg.Mu, 2)} · Y Mu ${nf(o.SY.neg.Mu, 2)}`, `X ${o.SX.neg.b.txt} · Y ${o.SY.neg.b.txt}`],
    [L("Tebal minimum", "Minimum thickness"), "h ≥ ℓn(0,8 + fy/1400)/(36 + 5β(αfm − 0,2)) ≥ 125", `αfm ${nf(o.thk.afm, 2)}, β ${nf(o.thk.beta, 2)}`, `${nf(o.thk.h, 0)} ≤ ${nf(o.tS, 0)} mm`],
  ]))
  const bw = o.beams.reduce((a, b) => (b.m.g === "B1" && (!a || b.r.Mneg > a.r.Mneg) ? b : a), null)
  if (bw) { const r = bw.r
    out.push(sec(L(`Balok penentu ${bw.nm} ${bw.sec.b}×${bw.sec.h} — SNI 2847 §9, §18.6`, `Governing beam ${bw.nm} ${bw.sec.b}×${bw.sec.h} — SNI 2847 §9, §18.6`), [
      [L("Momen tumpuan / lapangan", "Support / midspan moment"), L("selubung LRFD di muka kolom", "LRFD envelope at column face"), `${bw.E.MnegL.c || ""} / ${bw.E.Mpos.c || ""}`, `${M_(r.Mneg)} / ${M_(Math.max(r.Mpos, r.MposF))}`],
      [L("Tulangan atas", "Top bars"), "φMn = 0,9·As·fy·(d − a/2) ≥ Mu ; εt ≥ 0,004", `${r.top.n}D${r.top.db}, d ${nf(r.dT, 0)} mm, εt ${nf(r.etT, 4)}`, M_(r.phiMnT)],
      [L("Tulangan bawah", "Bottom bars"), "Mn+ ≥ 0,5·Mn− (SRPMK)", `${r.bot.n}D${r.bot.db}`, M_(r.phiMnB)],
      ...(r.Mpr ? [[L("Geser kapasitas", "Capacity shear"), "Ve = (Mpr+ + Mpr−)/ℓn + Vg ; Mpr dengan 1,25fy, φ = 1", `ΣMpr ${nf(r.Mpr, 1)}, ℓn ${nf(r.ln, 2)} m, Vg ${nf(bw.E.Vg, 1)}`, F_(r.Ve)]] : []),
      [L("Sengkang", "Stirrups"), "s ≤ Av·fyt·d/(Ve/φ − Vc) ; Vc = 0 bila geser gempa ≥ ½Ve ; s ≤ min(d/4; 6db; 150)", `${r.st.nl} ${L("kaki", "legs")} D${r.st.ds}, d ${nf(r.st.d, 0)}`, `${r.st.sH} / ${r.st.sO} mm`],
      [L("Batas penampang", "Section limit"), "Vs ≤ 0,66·√fc'·bw·d", "", F_(r.VsMax)],
      ...(r.tor ? [[L("Torsi kompatibilitas", "Compatibility torsion"), "Tu = min(Tu; φTcr) ; φTth = 0,75·0,083√fc'·Acp²/pcp", `Tu ${nf(r.tor.Tcalc, 2)}, φTcr ${nf(r.tor.phiTcr, 2)}`, `${M_(r.tor.Tu, 2)}${r.tor.need ? ` · Al ${nf(r.tor.Al, 0)} mm²` : ""}`]] : []),
      ...(r.defl ? [[L("Lendutan", "Deflection"), "Δ = 5ℓ²/(48EcIe)·(Mm + 0,1(Ma + Mb)) ; λΔ = 2/(1 + 50ρ')", `Ie ${CODE_IE()} · λΔ ${nf(r.defl.lam, 2)}`, `${nf(r.defl.dL, 1)} / ${nf(r.defl.dLT, 1)} mm`]] : []),
    ])) }
  const cw = o.cw, cd = o.colDes[o.cols.indexOf(cw)]
  out.push(sec(L(`Kolom penentu ${cw.lab} ${o.C.b}×${o.C.h} — SNI 2847 §10, §18.7`, `Governing column ${cw.lab} ${o.C.b}×${o.C.h} — SNI 2847 §10, §18.7`), [
    [L("Gaya terfaktor", "Factored forces"), "Pu, Mux, Muy (δs = 1/(1 − Q))", cw.w.cb, `${F_(cw.w.P)} · ${M_(cw.w.Mx)} · ${M_(cw.w.My)}`],
    [L("Interaksi biaksial", "Biaxial interaction"), "UR = √(Mux² + Muy²)/φMn(Pu, θ) ; θ = atan(Muy/Mux)", `φMn ${nf(cw.w.cap, 1)} kN·m`, nf(cw.w.ur, 3)],
    [L("Rasio tulangan", "Steel ratio"), "0,01 ≤ ρ ≤ 0,06", `${Math.round(s.nbC)} D${s.dbC}`, `${nf(o.rhoC * 100, 2)} %`],
    ...(o.smf ? [[L("Geser kapasitas kolom bawah", "Lower column capacity shear"), "Ve = (Mtop + Mbot)/ℓu ≤ ...; M ≤ Mpr kolom dan ≤ bagian ΣMpr balok", `ℓu ${nf(cd.st[0].lu, 2)} m`, `${F_(Math.max(cd.st[0].VeY, cd.st[0].VeX))} ≤ φVn ${F_(Math.min(cd.st[0].phiVnY, cd.st[0].phiVnX))}`],
      [L("Pengekangan", "Confinement"), "Ash/(s·bc) ≥ maks(0,3(Ag/Ach − 1)·fc'/fyt; 0,09·fc'/fyt)", `s ${cd.st[0].sLo} mm, ℓo ${nf(cd.st[0].lo, 0)} mm`, `${nf(cd.st[0].AshY, 0)} ≥ ${nf(cd.st[0].AshReqY, 0)} mm²`]] : []),
  ]))
  const pu = o.pur
  out.push(sec(L("Atap baja — AISC 360 / AISI S100", "Steel roof — AISC 360 / AISI S100"), [
    ...(o.rw ? [[L("Rafter", "Rafter"), "Pu/φPn + 8/9·Mu/φMn ≤ 1 (H1-1)", `${o.rw.cb} · N ${nf(o.rw.N, 1)}, M ${nf(o.rw.M, 1)}`, nf(o.rw.ur, 3)]] : []),
    ...(o.pw ? [[L("King post", "King post"), "Pu/φPn (E3)", `${o.pw.cb} · KL/r ${nf(o.pw.kl, 1)}`, nf(o.pw.ur, 3)]] : []),
    [L("Gording lentur biaksial", "Purlin biaxial bending"), "Mx/φMnx + My/φMny ≤ 1", `${pu.pW.nm}`, nf(pu.pW.ur, 3)],
    [L("Trekstang", "Sag rods"), "T = n·k·wp·ℓs ≤ min(0,9FyAg; 0,75·0,75FuAg)", `n ${o.nPur}`, F_(o.Tsag, 2)],
    [L("Ikatan angin atap", "Roof bracing"), "T = V·L_diag/s", `${L("gevel", "gable")} ${nf(o.Fgw, 2)} / ${L("gempa", "seismic")} ${nf(o.FgE, 2)} kN`, F_(o.Tbr, 2)],
  ]))
  out.push(sec(L("Simpangan antar tingkat — SNI 1726 §7.8.6", "Storey drift — SNI 1726 §7.8.6"), o.drift.map((d) => [`${d.dir} · ${d.st ? L("atas", "upper") : L("bawah", "lower")}`, "Δ = Cd·δe/Ie ≤ Δa/ρ", `Cd ${o.sys.Cd}, δe ${nf(d.de, 2)} mm, hsx ${nf(d.hsx, 2)} m`, `${nf(d.D, 2)} ≤ ${nf(d.lim, 1)} mm`])))
  return out
}
const CODE_IE = () => L("Bischoff (ACI 318-19) / Branson (318-14)", "Bischoff (ACI 318-19) / Branson (318-14)")
export { SYS, RISK }
// saran perbaikan (kartu "Saran perbaikan" di hasil): penyebab per pemeriksaan + opsi inputan yang dihitung ulang
export const why = gedungWhy
export const sugHint = gedungHint
export const suggest = (st, ctx, onProg) => gedungSuggest(st, ctx, run, onProg)
