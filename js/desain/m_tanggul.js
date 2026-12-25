// Modul halaman: Tanggul Tangki (tank bund / dike) — tata letak tangki & jarak antar tangki (NFPA 30), kapasitas tampung bersih
// (tangki terbesar + pindahan pad & tangki lain di bawah tinggi tanggul), hujan & jagaan, tinggi dinding; dinding tanah (lereng, lebar puncak),
// dinding kantilever beton (tekanan cairan, ACI 350 Sd) atau pasangan batu gravitasi — stabilitas & struktur memakai mesin dinding bersama.
// Perhitungan di js/desain/tanggul.js & js/desain/dinding.js, keluaran dinding di js/desain/dinding_out.js.
import { L, nf, chk, toDisp, uName } from "./core.js"
import { palette } from "./draw.js"
import { soilSection, qaFor, qaNote, flowStep } from "./deep.js"
import { rowsEditor } from "./rows.js"
import { fig3d } from "./view3d.js"
import { mtoBag, MTO_NOTE } from "./mto.js"
import { form as wallForm, solveWall, defaults as wallDefaults } from "./m_dinding.js"
import { wallChecks, wallTables, wallSteps, wallSecDraw, wallRebarDraw, wallMto } from "./dinding_out.js"
import { layoutBund, capOf, earthDike, bundPlan, bundSection, capCurve, bund3d, vTank, TANK0, spNfpa } from "./tanggul.js"

export const id = "tanggul"
export const icon = "bund"
export const title = () => L("Tanggul Tangki", "Tank Bund (Dike)")
export const blurb = () => L("Tanggul penampung tumpahan tangki timbun: tata letak & jarak antar tangki NFPA 30, kapasitas tampung bersih (tangki terbesar + pindahan pad & tangki lain), hujan & jagaan, tinggi dinding; tanggul tanah, dinding beton kantilever (tekanan cairan, ACI 350) atau pasangan batu — stabilitas, penulangan, gambar, 3D & MTO.",
  "Secondary containment dike for storage tanks: NFPA 30 tank layout & spacing, net containment (largest tank + displacement of pads & other tanks), rain & freeboard, wall height; earthen dike, RC cantilever wall (liquid pressure, ACI 350) or masonry — stability, reinforcement, drawings, 3D & MTO.")
export const codes = "NFPA 30:2024 §22.4 & §22.11 · API 2610 · SNI 8460:2017 · ACI 350-06 / ACI 318 · Das, Principles of Foundation Engineering §13"
export const noCombos = true

export function defaults() {
  const w = wallDefaults()
  return { ...w, tanks: TANK0(), basis: "p110", rain: 100, fb: 0.2, padX: 0.5, hMode: "auto", Hw: 1.5,
    lay: "auto", nr: 0, spR: "nfpa", sp: 3, c: 6, Lm: 65, Wm: 30,
    wt: "earth", type: "cant", m: 1.5, mo: 1.5, cw: 0.6, liner: "clay", floor: "soil", stairs: 2,
    gL: 9.81, gIn: 18, Df: 0.6, exp: "normal", fsOT: 1.5, fsSL: 1.5, khSrc: "off", q: 0, hw: 0, hwf: 0, beta: 0, hfb: 0, Lw: 0 }
}

// ---------------------------------------------------------------- formulir
export function form(s) {
  const wallOn = s.wt !== "earth"
  const tankRows = { type: "custom", render: (st, oc) => rowsEditor(st, "tanks", [
    { k: "id", lab: L("Tag tangki", "Tank tag"), t: "t" }, { k: "D", lab: L("Diameter D", "Diameter D"), u: "m", lo: 1, hi: 120, struct: true },
    { k: "Hs", lab: L("Tinggi dinding Hs", "Shell height Hs"), u: "m", lo: 1, hi: 40, struct: true }, { k: "HL", lab: L("Tinggi cairan maks", "Max liquid height"), u: "m", lo: 0.5, hi: 40, struct: true },
    { k: "hp", lab: L("Tinggi pad di atas lantai", "Pad height above floor"), u: "m", lo: 0, hi: 3, struct: true }], oc,
    { max: 16, add: (rows) => ({ ...(rows[rows.length - 1] || { D: 15, Hs: 12, HL: 11, hp: 0.6 }), id: `T-${101 + rows.length}` }),
      note: L("Kapasitas tangki = π/4·D²·tinggi cairan maks (isi penuh). Pad = pondasi cincin / tanah di bawah tangki, lebih lebar dari tangki sebesar ‘tonjolan pad’ di tiap sisi.", "Tank capacity = π/4·D²·max liquid height (full). Pad = ring wall / earth pad under the tank, wider than the tank by the ‘pad projection’ on each side.") }) }
  const secs = [
    { id: "tanks", icon: "tank", t: L("Tangki di dalam tanggul", "Tanks inside the bund"), sketch: (st) => { try { const lay = layoutBund(st); return bundPlan({ lay, cap: capOf(lay, st, 0), padX: st.padX, s: st, wt: st.wt }, palette("screen"), { mini: true }) } catch (e) { return document.createElement("div") } }, fields: [tankRows,
      { k: "padX", lab: L("Tonjolan pad dari dinding tangki", "Pad projection beyond shell"), u: "m", lo: 0, hi: 3 }] },
    { id: "lay", icon: "grid", t: L("Tata letak & jarak", "Layout & spacing"), fields: [
      { k: "lay", type: "seg", lab: L("Ukuran dalam tanggul", "Bund inside dimensions"), wide: true, opts: { auto: L("Otomatis dari tangki & jarak", "Automatic from tanks & spacing"), man: L("Manual (L × W)", "Manual (L × W)") } },
      { k: "Lm", lab: L("Panjang dalam L", "Inside length L"), u: "m", lo: 3, hi: 1000, show: (x) => x.lay === "man", struct: true },
      { k: "Wm", lab: L("Lebar dalam W", "Inside width W"), u: "m", lo: 3, hi: 1000, show: (x) => x.lay === "man", struct: true },
      { k: "nr", type: "sel", lab: L("Jumlah baris tangki", "Number of tank rows"), opts: { 0: L("Otomatis (keliling terkecil)", "Automatic (least perimeter)"), 1: "1", 2: "2", 3: "3", 4: "4" } },
      { k: "spR", type: "seg", lab: L("Jarak antar dinding tangki", "Shell-to-shell spacing"), opts: { nfpa: L("NFPA 30: ⅙(D1 + D2) ≥ 0,9 m", "NFPA 30: ⅙(D1 + D2) ≥ 0.9 m"), man: L("Manual", "Manual") } },
      { k: "sp", lab: L("Jarak antar tangki", "Tank spacing"), u: "m", lo: 0.9, hi: 60, show: (x) => x.spR === "man" },
      { k: "c", lab: L("Jarak dinding tangki ke kaki dalam tanggul", "Shell to inner toe of bund"), u: "m", lo: 0.5, hi: 30, help: L("Ikuti RTS / spesifikasi proyek; banyak standar perusahaan memakai ≥ ½ tinggi tangki atau ≥ 1,5 m.", "Follow the project RTS / specification; many company standards use ≥ ½ tank height or ≥ 1.5 m.") },
    ] },
    { id: "cap", icon: "drain", t: L("Kapasitas & tinggi tanggul", "Capacity & bund height"), fields: [
      { k: "basis", type: "sel", lab: L("Dasar kapasitas tampung", "Containment basis"), wide: true, opts: { p110: L("110 % tangki terbesar (umum di spesifikasi perusahaan)", "110 % of the largest tank (common company spec)"), nfpa: L("100 % tangki terbesar penuh (NFPA 30 §22.11.2.1)", "100 % of the largest full tank (NFPA 30 §22.11.2.1)"), uk: L("maks(110 % terbesar; 25 % total) — EI / CIRIA C736", "max(110 % largest; 25 % total) — EI / CIRIA C736") } },
      { k: "rain", lab: L("Tambahan air hujan", "Rainwater allowance"), u: "mm", lo: 0, hi: 500, help: L("Curah hujan rencana yang ikut tertampung (mis. hujan 24 jam kala ulang proyek).", "Design rainfall held in the bund (e.g. project 24 h storm).") },
      { k: "fb", lab: L("Tinggi jagaan", "Freeboard"), u: "m", lo: 0, hi: 1 },
      { k: "hMode", type: "seg", lab: L("Tinggi dinding", "Wall height"), opts: { auto: L("Otomatis (dibulatkan 50 mm)", "Automatic (rounded to 50 mm)"), man: L("Manual", "Manual") } },
      { k: "Hw", lab: L("Tinggi dinding di atas lantai", "Wall height above floor"), u: "m", lo: 0.3, hi: 6, show: (x) => x.hMode === "man", struct: true },
      { k: "stairs", lab: L("Tangga lintas tanggul", "Crossover stairs"), u: L("bh", "pcs"), lo: 0, hi: 12 },
      { k: "floor", type: "seg", lab: L("Lantai tanggul", "Bund floor"), opts: { soil: L("Tanah dipadatkan", "Compacted soil"), gravel: L("Kerikil 100 mm", "Gravel 100 mm"), conc: L("Beton 100 mm + wiremesh", "100 mm concrete + mesh") } },
      { k: "liner", type: "seg", lab: L("Lapisan kedap", "Impermeable lining"), opts: { clay: L("Lempung 300 mm", "Clay 300 mm"), hdpe: "HDPE 1,5 mm", none: L("Tanpa", "None") } },
    ] },
    { id: "wall", icon: "retwall", t: L("Jenis dinding tanggul", "Bund wall type"), fields: [
      { k: "wt", type: "seg", lab: L("Jenis dinding", "Wall type"), wide: true, opts: { earth: L("Tanggul tanah", "Earthen dike"), conc: L("Beton bertulang kantilever", "RC cantilever"), mas: L("Pasangan batu (gravitasi)", "Masonry (gravity)") }, on: (st, v) => { st.type = v === "mas" ? "grav" : "cant"; if (v === "mas") st.mat = "mas" } },
      { k: "m", lab: L("Kemiringan lereng dalam (h : v)", "Inner slope (h : v)"), lo: 1, hi: 4, show: (x) => x.wt === "earth" },
      { k: "mo", lab: L("Kemiringan lereng luar (h : v)", "Outer slope (h : v)"), lo: 1, hi: 4, show: (x) => x.wt === "earth" },
      { k: "cw", lab: L("Lebar puncak", "Crest width"), u: "m", lo: 0.3, hi: 6, show: (x) => x.wt === "earth", help: L("NFPA 30: tanggul tanah ≥ 0,9 m wajib puncak datar ≥ 0,6 m.", "NFPA 30: earthen dikes ≥ 0.9 m need a flat top ≥ 0.6 m.") },
      { k: "gL", lab: L("Berat isi cairan untuk desain dinding", "Liquid unit weight for wall design"), u: "G", lo: 6, hi: 13, show: () => wallOn, help: L("9,81 = air (uji hidrostatik / hujan) — konservatif untuk hidrokarbon.", "9.81 = water (hydrotest / rain) — conservative for hydrocarbons.") },
      { k: "Df", lab: L("Kedalaman dasar dinding dari lantai", "Wall base depth below floor"), u: "m", lo: 0.3, hi: 3, show: () => wallOn, struct: true },
      { k: "exp", type: "seg", lab: L("Lentur dinding beton", "Concrete wall flexure"), opts: { normal: L("ACI 350 Sd (paparan normal, fs 138 MPa)", "ACI 350 Sd (normal exposure, fs 138 MPa)"), severe: L("ACI 350 Sd (paparan berat, fs 117 MPa)", "ACI 350 Sd (severe exposure, fs 117 MPa)"), off: L("ACI 318 (tanpa Sd)", "ACI 318 (no Sd)") }, show: (x) => x.wt === "conc", wide: true },
    ] },
  ]
  if (!wallOn) return [...secs, soilSection(s), { id: "base", icon: "found", t: L("Daya dukung tanah dasar", "Foundation bearing"), fields: [
    { k: "qaSrc", type: "seg", lab: L("Daya dukung izin qa", "Allowable bearing qa"), opts: { soil: L("Data tanah (pondasi lajur)", "Soil data (strip footing)"), manual: L("Manual", "Manual") } },
    { k: "qa", lab: "qa", u: "Q", lo: 20, hi: 2000, show: (x) => x.qaSrc === "manual" }] }]
  // bagian dinding dari modul Dinding Penahan Tanah: ukuran, tanah dasar, kriteria, beton & tulangan
  const wf = wallForm({ ...s, type: s.wt === "mas" ? "grav" : "cant" })
  const geo = wf.find((x) => x.id === "geo"), keep = new Set(["dim", "B", "toe", "tb", "tt", "tbs", "hk", "bk", "keyAt", "mat", "gm", "n1", "bt", "Bg"])
  const dimSec = { ...geo, id: "wdim", t: L("Ukuran penampang dinding", "Wall section dimensions"), sketch: undefined, fields: geo.fields.filter((f) => keep.has(f.k)) }
  const crit = wf.find((x) => x.id === "crit"), rc = wf.find((x) => x.id === "rc")
  return [...secs, dimSec, soilSection(s), wf.find((x) => x.id === "base"), { ...crit, fields: crit.fields.filter((f) => !/e$|^eE$/.test(f.k)) }, { ...rc, fields: rc.fields.filter((f) => f.k !== "weep") }]
}

// ---------------------------------------------------------------- hitung
export function solveBund(s, ctx) {
  const lay = layoutBund(s)
  const cap = capOf(lay, s, s.wt === "earth" ? s.m : 0)
  const B = { lay, cap, s, padX: s.padX, wt: s.wt, stairs: s.stairs }
  if (s.wt === "earth") { B.dike = earthDike(lay, cap.Hw, s); return B }
  const Sd = s.wt === "conc" && s.exp !== "off" ? Math.max(1, 0.9 * s.fy / (1.4 * (s.exp === "severe" ? 117 : 138))) : 1
  const sW = { ...s, type: s.wt === "mas" ? "grav" : "cant", Hr: cap.Hw, hfb: 0, khSrc: "off", hw: 0, hwf: 0, q: 0, beta: 0, mat: s.wt === "mas" ? s.mat : "conc" }
  const ret = { kind: "liquid", gL: s.gL, g: s.gIn, gs: s.gIn + 1, yG: s.Df, phi: 30, c: 0, b: 0, q: 0, hw: 0 }
  const { R, auto } = solveWall(sW, ctx, { ret, Sd })
  Object.assign(B, { R, auto, Sd, sW, wallW: R.G.B })
  return B
}

export function run(s, ctx) {
  const B = solveBund(s, ctx), { lay, cap } = B, wallOn = s.wt !== "earth", R = B.R, uQ = uName("Q")
  const checks = []
  const g0 = L("Tanggul — kapasitas & tata letak (NFPA 30)", "Bund — capacity & layout (NFPA 30)")
  checks.push(chk(g0, L("Kapasitas tampung bersih ≥ perlu", "Net containment ≥ required") + ` (${cap.basisTxt})`, "NFPA 30 §22.11.2.1", cap.Vnet, cap.Vreq, "m³", { mode: "ge", d: 0 }))
  checks.push(chk(g0, L(`Jarak antar tangki ${lay.spGov ? `${lay.spGov.a}–${lay.spGov.b}` : ""} ≥ ⅙(D1 + D2) ≥ 0,9 m`, `Tank spacing ${lay.spGov ? `${lay.spGov.a}–${lay.spGov.b}` : ""} ≥ ⅙(D1 + D2) ≥ 0.9 m`), "NFPA 30 Tabel 22.4.2.1", lay.spGov ? lay.spGov.d : 99, lay.spGov ? lay.spGov.need : 0, "m", { mode: "ge", d: 2, info: lay.tanks.length < 2 }))
  checks.push(chk(g0, L("Jarak bebas dinding tangki ke kaki dalam tanggul", "Shell clearance to inner toe of bund"), L("RTS / spesifikasi proyek", "project RTS / specification"), lay.clr, s.c, "m", { mode: "ge", d: 2 }))
  if (s.lay === "man") {
    checks.push(chk(g0, L("Panjang dalam L cukup untuk tangki + jarak", "Inside length L fits tanks + spacing"), "NFPA 30 §22.4", lay.L, lay.Lreq, "m", { mode: "ge", d: 2 }))
    checks.push(chk(g0, L("Lebar dalam W cukup untuk tangki + jarak", "Inside width W fits tanks + spacing"), "NFPA 30 §22.4", lay.W, lay.Wreq, "m", { mode: "ge", d: 2 }))
  }
  checks.push(chk(g0, L("Tinggi rata-rata dinding ≤ 1,8 m (di atasnya wajib akses normal & darurat)", "Average wall height ≤ 1.8 m (above it, normal & emergency access is required)"), "NFPA 30 §22.11.2.8", cap.Hw, 1.8, "m", { d: 2, info: true, note: cap.Hw > 1.8 ? L("sediakan tangga lintas & akses ke katup / tangki", "provide crossover stairs & access to valves / tanks") : "" }))
  if (s.wt === "earth" && cap.Hw >= 0.9) checks.push(chk(g0, L("Tanggul tanah ≥ 0,9 m: lebar puncak datar ≥ 0,6 m", "Earthen dike ≥ 0.9 m: flat top width ≥ 0.6 m"), "NFPA 30 §22.11.2.4", s.cw, 0.6, "m", { mode: "ge", d: 2 }))
  if (s.wt === "earth") checks.push(chk(g0, L("Lereng tanggul tanah ≥ 1,5H : 1V (stabil tanpa analisis khusus)", "Earth dike slopes ≥ 1.5H : 1V (stable without special analysis)"), L("praktik umum — periksa stabilitas lereng bila lebih curam", "common practice — check slope stability if steeper"), Math.min(s.m, s.mo), 1.5, "", { mode: "ge", d: 2, info: true }))
  if (wallOn) checks.push(...wallChecks(R, { pre: L("Dinding tanggul · ", "Bund wall · ") }))
  else {
    const qd = qaFor(s, ctx || {}, B.dike.base, Math.max(20, 10 * B.dike.base), 0.3), q = s.g * cap.Hw
    checks.push(chk(L("Tanggul tanah — tanah dasar", "Earthen dike — foundation"), L("Tekanan dasar di bawah puncak γ·H ≤ qa", "Base pressure under the crest γ·H ≤ qa"), qd.src === "soil" ? L("qa dari data tanah", "qa from soil data") : L("qa manual", "manual qa"), toDisp("Q", q), toDisp("Q", qd.qa), uQ, { d: 1 }))
  }
  const bad = checks.filter((c) => !c.ok && !c.info)

  // ringkasan
  const nmW = s.wt === "earth" ? L("tanggul tanah", "earthen dike") : s.wt === "conc" ? L("dinding beton kantilever", "RC cantilever wall") : L("pasangan batu gravitasi", "masonry gravity wall")
  const sub = `${lay.tanks.length} ${L("tangki", "tanks")} · ${nf(lay.L, 1)} × ${nf(lay.W, 1)} m · ${L("tinggi", "height")} ${nf(cap.Hw, 2)} m · ${nmW}`
  const metrics = [
    { lab: L("Kapasitas perlu", "Required capacity"), val: cap.Vreq, d: 0, unit: "m³" }, { lab: L("Tampung bersih", "Net containment"), val: cap.Vnet, d: 0, unit: "m³" },
    { lab: L("Tinggi dinding", "Wall height"), val: cap.Hw, d: 2, unit: "m" }, { lab: L("Ukuran dalam", "Inside size"), val: `${nf(lay.L, 1)} × ${nf(lay.W, 1)} m` },
    { lab: L("Muka tumpahan", "Spill level"), val: cap.hReq, d: 3, unit: "m" },
    wallOn ? { lab: L("Lebar dasar dinding", "Wall base width"), val: R.G.B, d: 2, unit: "m" } : { lab: L("Volume tanggul tanah", "Earth dike volume"), val: B.dike.A * B.dike.per, d: 0, unit: "m³" },
  ]
  const kv = [
    { title: L("Tangki terbesar & kapasitas", "Largest tank & capacity"), rows: [[L("Tangki terbesar", "Largest tank"), `${cap.big.id} Ø${nf(cap.big.D, 1)} m × ${nf(cap.big.HL, 2)} m`], [L("Volume tangki terbesar", "Largest tank volume"), cap.Vbig, "m³", 0], [L("Volume semua tangki", "All tanks volume"), cap.Vall, "m³", 0], [L("Dasar", "Basis"), cap.basisTxt], [L("Kapasitas perlu", "Required capacity"), cap.Vreq, "m³", 0]] },
    { title: L("Tinggi tanggul", "Bund height"), rows: [[L("Muka tumpahan h (bersih = perlu)", "Spill level h (net = required)"), cap.hReq, "m", 3], [L("Hujan", "Rain"), s.rain, "mm", 0], [L("Jagaan", "Freeboard"), s.fb, "m", 2], [L("Tinggi dinding", "Wall height"), `${nf(cap.Hw, 2)} m${s.hMode === "man" ? L(" (manual)", " (manual)") : ""}`], [L("Tampung bersih di (Hw − hujan − jagaan)", "Net containment at (Hw − rain − freeboard)"), cap.Vnet, "m³", 0]] },
    { title: L("Tata letak", "Layout"), rows: [[L("Ukuran dalam L × W", "Inside size L × W"), `${nf(lay.L, 2)} × ${nf(lay.W, 2)} m${s.lay === "man" ? L(" (manual)", " (manual)") : ""}`], [L("Baris tangki", "Tank rows"), String(lay.nr)], [L("Jarak antar tangki minimum", "Minimum tank spacing"), lay.spGov ? `${nf(lay.spGov.d, 2)} m (${L("perlu", "required")} ${nf(lay.spGov.need, 2)})` : "–"], [L("Jarak bebas ke kaki dalam", "Clearance to inner toe"), lay.clr, "m", 2]] },
  ]
  if (s.wt === "earth") kv.push({ title: L("Tanggul tanah", "Earthen dike"), rows: [[L("Lereng dalam / luar", "Inner / outer slope"), `1 : ${nf(s.m, 2)} / 1 : ${nf(s.mo, 2)}`], [L("Lebar puncak / dasar", "Crest / base width"), `${nf(s.cw, 2)} / ${nf(B.dike.base, 2)} m`], [L("Luas penampang", "Section area"), B.dike.A, "m²", 2], [L("Keliling titik berat", "Centroid perimeter"), B.dike.per, "m", 1], [L("Ukuran luar (kaki)", "Outside size (toe)"), `${nf(B.dike.Lout, 1)} × ${nf(B.dike.Wout, 1)} m`]] })
  else {
    const G = R.G, cS = R.cases[0], qs = qaFor(B.sW, ctx || {}, G.B, Math.max(20, 10 * G.B), G.Df)
    kv.push({ title: L("Dinding tanggul", "Bund wall"), rows: [[L("Tipe", "Type"), nmW], ["H / Df", `${nf(G.H, 2)} / ${nf(G.Df, 2)} m`], [L("Lebar dasar B", "Base width B"), G.B, "m", 2],
      s.wt === "conc" ? [L("Telapak tb / batang tt–tbs", "Base tb / stem tt–tbs"), `${nf(G.tb * 1000, 0)} / ${nf(G.tt * 1000, 0)}–${nf(G.tbs * 1000, 0)} mm`] : [L("Puncak / kemiringan", "Crest / batter"), `${nf(G.bt, 2)} m · 1:${nf(G.n1, 2)} / 1:${nf(G.n2, 2)}`],
      [L("Ukuran", "Dimensions"), B.auto ? `${L("otomatis", "automatic")} — ${B.auto.gov}` : L("manual", "manual")], ["γ " + L("cairan", "liquid"), toDisp("G", s.gL), uName("G"), 2],
      ...(s.wt === "conc" ? [["Sd (ACI 350)", B.Sd, "", 2]] : []), ["qa", toDisp("Q", cS.qa), uQ, 1], [L("Sumber qa", "qa source"), qaNote(qs)]] })
  }

  // tabel
  const tables = [
    { title: L("Tangki & pindahan di muka tumpahan", "Tanks & displacement at the spill level"), cols: [L("Tag", "Tag"), "D (m)", "Hs (m)", L("Cairan (m)", "Liquid (m)"), "Pad (m)", "x (m)", "y (m)", L("Volume (m³)", "Volume (m³)"), L("Pindahan (m³)", "Displacement (m³)")],
      rows: lay.tanks.map((t) => ({ cells: [t.id + (t === cap.big ? L(" (terbesar)", " (largest)") : ""), t.D, t.Hs, t.HL, t.hp, t.x, t.y, vTank(t), cap.dispOf(t, cap.hReq)], cls: t === cap.big ? "gov" : "" })),
      dec: [null, 2, 2, 2, 2, 2, 2, 0, 1], align: ["l", "r", "r", "r", "r", "r", "r", "r", "r"] },
    { title: L("Kapasitas terhadap tinggi", "Capacity vs height"), cols: ["h (m)", L("Kotor (m³)", "Gross (m³)"), L("Pindahan (m³)", "Displacement (m³)"), L("Bersih (m³)", "Net (m³)"), L("Bersih / perlu", "Net / required")],
      rows: [...new Set([0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3].filter((h) => h < cap.Hw * 1.2).concat([+cap.hReq.toFixed(3), cap.Hw]))].sort((a, b) => a - b).map((h) => ({ cells: [h, cap.gross(h), cap.disp(h), cap.net(h), cap.net(h) / cap.Vreq], cls: Math.abs(h - cap.hReq) < 1e-3 ? "gov" : "" })),
      dec: [3, 0, 0, 0, 3], align: ["r", "r", "r", "r", "r"] },
  ]
  if (wallOn) tables.push(...wallTables(R))

  // gambar
  const plan = { make: (m) => bundPlan(B, palette(m), { title: `${title()} — ${L("denah", "plan")}`, sub }), cap: L("Gambar 1 — Denah tanggul, tangki, pad, sump & tangga lintas", "Figure 1 — Bund plan, tanks, pads, sump & crossover stairs") }
  const drawings = [plan, { make: (m) => bundSection(B, palette(m)), cap: L("Gambar 2 — Potongan skematis: muka tumpahan, hujan, jagaan", "Figure 2 — Schematic section: spill level, rain, freeboard") },
    { make: (m) => capCurve(B, palette(m)), cap: L("Gambar 3 — Kurva kapasitas tampung bersih", "Figure 3 — Net containment capacity curve") }]
  if (wallOn) {
    drawings.push({ make: (m) => wallSecDraw(R, palette(m), { title: L(`Dinding tanggul — ${nmW}`, `Bund wall — ${nmW}`), sub: L(`cairan γ ${nf(toDisp("G", s.gL), 2)} ${uName("G")} sampai puncak dinding`, `liquid γ ${nf(toDisp("G", s.gL), 2)} ${uName("G")} to the top of wall`) }), cap: L(`Gambar ${drawings.length + 1} — Potongan dinding & tekanan cairan`, `Figure ${drawings.length + 1} — Wall section & liquid pressure`) })
    if (s.wt === "conc") drawings.push({ make: (m) => wallRebarDraw(R, palette(m)), cap: L(`Gambar ${drawings.length + 1} — Detail penulangan dinding tanggul`, `Figure ${drawings.length + 1} — Bund wall reinforcement detail`) })
  }
  drawings.push(fig3d(() => bund3d(B), `${L("Gambar", "Figure")} ${drawings.length + 1} — ${L("Model 3D tanggul & tangki", "3D model of bund & tanks")}`, { id: "bund3d", tab: "3D" }))

  // catatan
  const notes = [
    L("Kapasitas bersih = volume tanggul di bawah muka tumpahan − pindahan pad semua tangki − pindahan tangki lain (bukan tangki terbesar) di bawah muka tersebut (NFPA 30 §22.11.2.1: tangki terbesar dianggap penuh). Dinding beton / batu dianggap tegak di sisi dalam (konservatif); tanggul tanah memakai lereng dalam.", "Net capacity = bund volume below the spill level − displacement of all tank pads − displacement of other tanks (not the largest) below that level (NFPA 30 §22.11.2.1: the largest tank is assumed full). Concrete / masonry walls are taken vertical on the inside (conservative); the earthen dike uses its inner slope."),
    L("Dinding harus kedap cairan dan tahan tekanan hidrostatik penuh; lantai miring ke sump, katup drainase di luar tanggul normal tertutup (NFPA 30 §22.11 / API 2610). Pipa menembus dinding memakai selongsong + puddle flange; sambungan dilatasi memakai waterstop.", "Walls must be liquid-tight and withstand full hydrostatic head; floor sloped to a sump, drain valve outside the dike normally closed (NFPA 30 §22.11 / API 2610). Pipe penetrations use sleeves + puddle flanges; joints use waterstops."),
    L("Tangki > 45 m dalam satu tanggul bersama atau cairan kelas I memerlukan tanggul antara (intermediate curb) — periksa NFPA 30 §22.11.2.6 dan RTS proyek. Jarak tanggul ke batas lahan ≥ 3 m (§22.11.2.2).", "Tanks > 45 m in a common dike or Class I liquids need intermediate curbs — check NFPA 30 §22.11.2.6 and the project RTS. Outside toe to property line ≥ 3 m (§22.11.2.2)."),
  ]
  if (s.wt === "earth") notes.push(L("Tanggul tanah: timbunan dipadatkan berlapis ≤ 200 mm (≥ 95 % kepadatan kering maks), lempung inti / lapisan kedap pada lereng dalam & lantai; stabilitas lereng saat penuh & surut cepat diperiksa terpisah bila lereng < 1,5H : 1V atau tanah dasar lunak.", "Earthen dike: fill compacted in ≤ 200 mm lifts (≥ 95 % max dry density), clay core / liner on the inner slope & floor; slope stability when full and on rapid drawdown is checked separately for slopes < 1.5H : 1V or soft ground."))
  else notes.push(L(`Dinding didesain untuk cairan γ ${nf(s.gL, 2)} kN/m³ sampai puncak dinding (bukan hanya muka tumpahan), tanpa gempa bersamaan (tumpahan adalah kejadian luar biasa). Kombinasi F1 1,4D + 1,4F, F2 0,9D + 1,4F${s.wt === "conc" && B.Sd > 1 ? `; lentur × Sd ${nf(B.Sd, 2)} (ACI 350-06 §9.2.6)` : ""}.`, `Wall designed for liquid γ ${nf(s.gL, 2)} kN/m³ to the top of wall (not just the spill level), without concurrent earthquake (a spill is an extraordinary event). Combinations F1 1.4D + 1.4F, F2 0.9D + 1.4F${s.wt === "conc" && B.Sd > 1 ? `; flexure × Sd ${nf(B.Sd, 2)} (ACI 350-06 §9.2.6)` : ""}.`))

  // langkah
  const cs = { n: checks.filter((c) => !c.info).length, bad: bad.length }
  const flow = [
    { ic: "tank", t: L("Tangki terbesar", "Largest tank"), v: `${nf(cap.Vbig, 0)} m³`, f: `${cap.big.id} Ø${nf(cap.big.D, 1)} × ${nf(cap.big.HL, 2)} m`, sub: `${L("perlu", "required")} ${nf(cap.Vreq, 0)} m³` },
    { ic: "grid", t: L("Tata letak", "Layout"), v: `${nf(lay.L, 1)} × ${nf(lay.W, 1)} m`, f: `${lay.tanks.length} ${L("tangki", "tanks")} · ${lay.nr} ${L("baris", "rows")}`, sub: lay.spGov ? `${L("jarak min", "min spacing")} ${nf(lay.spGov.d, 2)} m` : "" },
    { ic: "drain", t: L("Muka tumpahan", "Spill level"), v: `${nf(cap.hReq, 3)} m`, f: L("bersih = perlu (bisection)", "net = required (bisection)"), sub: `+ ${nf(s.rain, 0)} mm + ${nf(s.fb, 2)} m` },
    { ic: "retwall", t: L("Dinding tanggul", "Bund wall"), v: `H ${nf(cap.Hw, 2)} m`, f: nmW, sub: wallOn ? `B ${nf(R.G.B, 2)} m` : `${L("puncak", "crest")} ${nf(s.cw, 2)} m · 1:${nf(s.m, 1)}` },
    ...(wallOn ? [{ ic: "check", t: L("Stabilitas dinding", "Wall stability"), v: `${nf(R.cases[0].fsOT, 2)} / ${nf(R.cases[0].fsSL, 2)}`, f: L("FS guling / geser (cairan penuh)", "FS overturning / sliding (full liquid)"), ok: R.cases.every((c) => c.ok) }] : []),
    { ic: "check", t: L("Pemeriksaan", "Checks"), v: cs.bad ? `${cs.bad} ${L("tidak OK", "not OK")}` : `${cs.n}/${cs.n} OK`, f: L("UR = demand/kapasitas ≤ 1", "UR = demand/capacity ≤ 1"), ok: !cs.bad },
  ]
  const big = cap.big
  const steps = [flowStep(flow), { h: L("Kapasitas tanggul (NFPA 30 §22.11.2)", "Bund capacity (NFPA 30 §22.11.2)"), rows: [
    [L("Volume tangki terbesar", "Largest tank volume"), "V = π/4·D²·HL", `π/4 × ${nf(big.D, 2)}² × ${nf(big.HL, 2)}`, `${nf(cap.Vbig, 1)} m³`],
    [L("Kapasitas perlu", "Required capacity"), cap.basisTxt, s.basis === "uk" ? `maks(1,1 × ${nf(cap.Vbig, 0)}; 0,25 × ${nf(cap.Vall, 0)})` : `${s.basis === "nfpa" ? "1,0" : "1,1"} × ${nf(cap.Vbig, 0)}`, `${nf(cap.Vreq, 1)} m³`],
    [L("Volume kotor", "Gross volume"), cap.m > 0 ? "V(h) = L·W·h + (L + W)·m·h² + 4/3·m²·h³" : "V(h) = L·W·h", `L ${nf(lay.L, 2)}, W ${nf(lay.W, 2)}${cap.m > 0 ? `, m ${nf(cap.m, 2)}` : ""}, h ${nf(cap.hReq, 3)}`, `${nf(cap.gross(cap.hReq), 1)} m³`],
    [L("Pindahan pad", "Pad displacement"), "Σ π/4·(D + 2a)²·min(hp, h)", `a = ${nf(s.padX, 2)} m`, `${nf(lay.tanks.reduce((a, t) => a + cap.padA(t) * Math.min(t.hp, cap.hReq), 0), 1)} m³`],
    [L("Pindahan tangki lain", "Other tanks displacement"), "Σ π/4·D²·max(h − hp, 0) (tanpa tangki terbesar)", "", `${nf(lay.tanks.reduce((a, t) => a + (t === big ? 0 : Math.PI / 4 * t.D * t.D * Math.max(cap.hReq - t.hp, 0)), 0), 1)} m³`],
    [L("Muka tumpahan", "Spill level"), "V(h) − pindahan(h) = V perlu", L("dicari dengan bagi dua", "solved by bisection"), `h = ${nf(cap.hReq, 3)} m`],
    [L("Tinggi dinding", "Wall height"), "Hw = h + hujan + jagaan (↑ 50 mm)", `${nf(cap.hReq, 3)} + ${nf(s.rain / 1000, 3)} + ${nf(s.fb, 2)}`, `${nf(cap.Hw, 2)} m`],
  ] }, { h: L("Tata letak", "Layout"), rows: [
    [L("Jarak antar tangki", "Tank spacing"), s.spR === "man" ? L("manual", "manual") : "s = maks(⅙·(D1 + D2); 0,9 m)", lay.spGov ? `${lay.spGov.a}–${lay.spGov.b}` : "", lay.spGov ? `${nf(lay.spGov.d, 2)} ≥ ${nf(lay.spGov.need, 2)} m` : "–"],
    [L("Ukuran dalam", "Inside size"), "L = Σ D + Σ s + 2c ; W = Σ D baris + Σ s + 2c", `c ${nf(s.c, 2)} m · ${lay.nr} ${L("baris", "rows")}`, `${nf(lay.Lreq, 2)} × ${nf(lay.Wreq, 2)} m`],
    s.wt === "earth" ? [L("Volume tanggul tanah", "Earth dike volume"), "V = A·keliling titik berat ; A = H·(b + (m + mo)·H/2)", `A ${nf(B.dike.A, 3)} m², ${nf(B.dike.per, 1)} m`, `${nf(B.dike.A * B.dike.per, 1)} m³`] : null,
  ].filter(Boolean) }]
  if (wallOn) steps.push(...wallSteps(R))

  // MTO
  const mto = mtoBag(), per = 2 * (lay.L + lay.W)
  if (s.wt === "earth") {
    const d = B.dike, Vd = d.A * d.per
    mto.add("earth", L("Kupas tanah pucuk 200 mm di bawah tanggul", "Strip 200 mm topsoil under the dike"), L(`dasar ${nf(d.base, 2)} m`, `base ${nf(d.base, 2)} m`), d.base * (per + 4 * d.base) * 0.2, "m³")
    mto.add("earth", L("Timbunan tanggul tanah dipadatkan", "Compacted earthen dike fill"), L(`lereng 1:${nf(s.m, 1)} / 1:${nf(s.mo, 1)}, puncak ${nf(s.cw, 2)} m`, `slopes 1:${nf(s.m, 1)} / 1:${nf(s.mo, 1)}, crest ${nf(s.cw, 2)} m`), Vd, "m³", { tag: "fill" })
    mto.add("misc", L("Kerikil pengeras puncak tanggul 100 mm", "100 mm crest gravel surfacing"), "", s.cw * d.per * 0.1, "m³")
  } else wallMto(mto, R, per + 4 * (R.G.B / 2), { lab: L("dinding tanggul", "bund wall"), fc: s.fc, massConc: s.wt === "mas" && s.mat === "conc", weep: 0 })
  const Af = lay.L * lay.W, inSlope = s.wt === "earth" ? B.dike.slopeLen * B.dike.perSlope : 0
  if (s.floor === "conc") { mto.add("conc", L("Lantai beton tanggul 100 mm fc' 20 MPa", "100 mm bund floor concrete fc' 20 MPa"), L("miring 1 % ke sump", "1 % fall to sump"), Af * 0.1, "m³"); mto.add("rebar", L("Wiremesh M8-150 lantai", "M8-150 floor mesh"), L("termasuk lewatan 10 %", "incl. 10 % laps"), Af * 5.27 * 1.1, "kg", { db: 8 }) }
  else if (s.floor === "gravel") mto.add("misc", L("Kerikil lantai tanggul 100 mm", "100 mm bund floor gravel"), "", Af * 0.1, "m³")
  else mto.add("earth", L("Perataan & pemadatan lantai tanggul", "Bund floor grading & compaction"), L("miring 1 % ke sump", "1 % fall to sump"), Af * 0.15, "m³", { tag: "fill" })
  if (s.liner === "clay") mto.add("earth", L("Lapisan lempung kedap 300 mm", "300 mm clay liner"), s.wt === "earth" ? L("lantai + lereng dalam", "floor + inner slope") : L("lantai", "floor"), (Af + inSlope) * 0.3, "m³", { tag: "fill" })
  else if (s.liner === "hdpe") { mto.add("misc", L("Geomembran HDPE 1,5 mm", "1.5 mm HDPE geomembrane"), L("+ 10 % lewatan & angkur", "+ 10 % laps & anchor"), (Af + inSlope) * 1.1, "m²"); mto.add("misc", L("Geotekstil pelindung non-woven", "Non-woven protective geotextile"), "", (Af + inSlope) * 1.1, "m²") }
  mto.add("misc", L("Sump + katup drainase (normal tertutup) + selongsong", "Sump + drain valve (normally closed) + sleeve"), L("katup di luar tanggul", "valve outside the dike"), 1, "set")
  if (s.stairs > 0) mto.add("misc", L("Tangga lintas tanggul (baja galvanis)", "Crossover stair (galvanised steel)"), L(`tinggi ${nf(cap.Hw, 2)} m, 2 sisi`, `height ${nf(cap.Hw, 2)} m, both sides`), Math.round(s.stairs), "set")
  mto.notes.push(MTO_NOTE(), L(`Kuantitas untuk tanggul ${nf(lay.L, 1)} × ${nf(lay.W, 1)} m (keliling dalam ${nf(per, 1)} m); pondasi tangki & pipa tidak termasuk.`, `Quantities for a ${nf(lay.L, 1)} × ${nf(lay.W, 1)} m bund (inside perimeter ${nf(per, 1)} m); tank foundations & piping excluded.`))

  return { mto, title: title(), file: "Tanggul_Tangki", sub, refs: codes, metrics, checks, kv, tables, notes, drawings, cases: {}, combos: [], steps, flow, govTxt: "" }
}
export { spNfpa }
