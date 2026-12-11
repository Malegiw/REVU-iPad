// Modul halaman: Jalan & Perkerasan — jalan akses fasilitas migas. Lalu lintas (ESAL dari beban sumbu), perkerasan lentur AASHTO 1993 (SN berlapis),
// perkerasan kaku AASHTO 1993 (tebal pelat, dowel, tie bar, jarak sambungan), jalan kerikil metode CBR; potongan melintang, 3D, MTO per panjang ruas.
// Rumus di js/desain/jalan.js (fungsi murni), gambar di js/desain/jalan_draw.js.
import { L, nf, chk, toDisp, uName } from "./core.js"
import { STD, G0, IN, traffic, flexDesign, rigidDesign, gravelDesign, lef, logW18flex, kOfCbr, zr, cbrThick } from "./jalan.js"
import * as D from "./jalan_draw.js"
import { rowsEditor } from "./rows.js"
import { palette } from "./draw.js"
import { mtoBag, barKgM } from "./mto.js"
import { fig3d } from "./view3d.js"

export const id = "jalan"
export const icon = "road"
export const title = () => L("Jalan & Perkerasan", "Road & Pavement")
export const blurb = () => L("Jalan akses fasilitas migas: ESAL dari beban sumbu kendaraan (rig, truk tangki), perkerasan lentur AASHTO 1993 (SN berlapis), perkerasan kaku (tebal pelat, dowel, tie bar), jalan kerikil metode CBR, potongan melintang, 3D, MTO.",
  "Oil & gas facility access roads: ESAL from vehicle axle loads (rigs, tankers), AASHTO 1993 flexible (layered SN), rigid (slab thickness, dowels, tie bars), gravel road by CBR, cross-section, 3D, MTO.")
export const codes = "AASHTO 1993 · MDP 2017 Bina Marga · Pd T-05-2005-B · CBR (USACE)"
export const noCombos = true

const t2k = (t) => Math.round(t * G0 * 10) / 10
export function defaults() {
  return {
    pv: "flex", Lr: 500, lanes: 2, wl: 3.5, ws: 1.0, cf: 2, cs: 4, dd: 0.6, db: 0.5, dm: 1,
    n: 20, i: 4, DD: 0.5, DL: 1, R: 90, cbr: 5, comp: 100,
    veh: [
      { id: L("Kendaraan ringan (pick-up)", "Light vehicle (pick-up)"), adt: 150, a1: "STRT", p1: t2k(1), a2: "STRT", p2: t2k(1.5), a3: "", p3: 0 },
      { id: L("Bus pekerja", "Crew bus"), adt: 12, a1: "STRT", p1: t2k(3), a2: "STRG", p2: t2k(5), a3: "", p3: 0 },
      { id: L("Truk 2 sumbu logistik", "2-axle supply truck"), adt: 25, a1: "STRT", p1: t2k(4.5), a2: "STRG", p2: t2k(9), a3: "", p3: 0 },
      { id: L("Truk tangki 3 sumbu (air/minyak)", "3-axle tanker (water/oil)"), adt: 20, a1: "STRT", p1: t2k(6), a2: "STdRG", p2: t2k(18), a3: "", p3: 0 },
      { id: L("Trailer rig / crane", "Rig / crane trailer"), adt: 1, a1: "STRT", p1: t2k(7), a2: "STdRG", p2: t2k(20), a3: "STrRG", p3: t2k(25) },
    ],
    a1: 0.4, a2: 0.14, a3: 0.11, m2: 1, m3: 1, S0f: 0.45, p0f: 4.2, ptf: 2.0, manF: false, D1: 100, D2: 200, D3: 150,
    fc: 30, Sc: 4.5, J: 3.2, Cd: 1, S0r: 0.35, p0r: 4.5, ptr: 2.0, kMode: "cbr", k: 40, manR: false, Dslab: 200, tSb: 150, Ljt: 4,
    Pw: 40, pt: 550, cbrSb: 20, manG: false, Twc: 200, Tsb: 300,
  }
}
const AX = () => ({ "": "–", STRT: L("STRT tunggal", "STRT single"), STRG: L("STRG ganda", "STRG dual"), STdRG: L("STdRG tandem", "STdRG tandem"), STrRG: L("STrRG tridem", "STrRG tridem") })
const PV = () => ({ flex: L("Lentur (aspal)", "Flexible (asphalt)"), rigid: L("Kaku (beton)", "Rigid (concrete)"), gravel: L("Kerikil tanpa penutup", "Unsealed gravel") })

// ---------------------------------------------------------------- hitung
function vehOf(s) {
  return (s.veh || []).map((v) => ({ id: String(v.id ?? "").trim() || "–", adt: Math.max(0, +v.adt || 0), ax: [[v.a1, v.p1], [v.a2, v.p2], [v.a3, v.p3]].filter(([t, P]) => STD[t] && P > 0) })).filter((v) => v.adt > 0 && v.ax.length)
}
function compute(s) {
  const veh = vehOf(s)
  if (!veh.length) throw new Error(L("Isi minimal satu kendaraan dengan LHR > 0 dan satu sumbu berbeban.", "Enter at least one vehicle with ADT > 0 and one loaded axle."))
  if (!(s.cbr > 0)) throw new Error(L("CBR tanah dasar harus > 0.", "Subgrade CBR must be > 0."))
  const Tr = traffic(veh, { n: s.n, i: s.i, DD: s.DD, DL: s.DL })
  const I = { pv: s.pv, lanes: s.lanes === 1 ? 1 : 2, wl: s.wl, ws: s.ws, cf: s.cf, cs: s.cs, dd: s.dd, db: s.db, dm: s.dm, cbr: s.cbr, fc: s.fc, tSb: s.tSb, Ljt: s.Ljt, cbrSb: s.cbrSb, a1: s.a1, a2: s.a2, a3: s.a3, m2: s.m2, m3: s.m3 }
  let R
  if (s.pv === "rigid") R = rigidDesign({ W18: Tr.W18, R: s.R, S0: s.S0r, p0: s.p0r, pt: s.ptr, cbr: s.cbr, kMode: s.kMode, k: s.k, fc: s.fc, Sc: s.Sc, J: s.J, Cd: s.Cd, man: !!s.manR, D: s.Dslab, Ljt: s.Ljt, wl: s.wl })
  else if (s.pv === "gravel") R = gravelDesign({ W18: Tr.W18, P: s.Pw, p: s.pt, cbr: s.cbr, cbrSb: Math.max(s.cbrSb, s.cbr), man: !!s.manG, Twc: s.Twc, Tsb: s.Tsb })
  else {
    if (s.ptf >= s.p0f) throw new Error(L("pt harus < p0.", "pt must be < p0."))
    R = flexDesign({ W18: Tr.W18, R: s.R, S0: s.S0f, p0: s.p0f, pt: s.ptf, cbr: s.cbr, a1: s.a1, a2: s.a2, a3: s.a3, m2: s.m2, m3: s.m3, man: !!s.manF, D1: s.D1, D2: s.D2, D3: s.D3 })
  }
  const Lys = D.layers(s.pv, R, I, D.layerCols(palette("screen")))
  return { Tr, R, I, Lys, veh }
}

// ---------------------------------------------------------------- formulir
function sketch(s) {
  try { const c = compute(s); return D.xsec(c.R, c.I, c.Lys, palette("screen"), { sk: true }) } catch (e) { const c = compute(defaults()); return D.xsec(c.R, c.I, c.Lys, palette("screen"), { sk: true }) }
}
export function form(s) {
  const is = (k) => () => s.pv === k
  const secs = [
    { id: "typ", icon: "road", t: L("Jenis perkerasan & potongan", "Pavement type & cross-section"), sketch, fields: [
      { k: "pv", type: "seg", lab: L("Jenis perkerasan", "Pavement type"), wide: true, opts: PV(), on: (st, v) => { if (v === "gravel") { st.cf = Math.max(st.cf, 4); st.cs = Math.max(st.cs, st.cf) } } },
      { k: "lanes", type: "seg", lab: L("Jumlah lajur", "Lanes"), opts: { 1: L("1 lajur", "1 lane"), 2: L("2 lajur", "2 lanes") } },
      { k: "wl", lab: L("Lebar lajur", "Lane width"), u: "m", lo: 2.5, hi: 5, struct: true },
      { k: "ws", lab: L("Lebar bahu", "Shoulder width"), u: "m", lo: 0, hi: 3, struct: true },
      { k: "cf", lab: L("Kemiringan melintang lajur", "Lane crossfall"), u: "%", lo: 0, hi: 8 },
      { k: "cs", lab: L("Kemiringan bahu", "Shoulder crossfall"), u: "%", lo: 0, hi: 10 },
      { k: "dd", lab: L("Dalam saluran tepi", "Side ditch depth"), u: "m", lo: 0.2, hi: 2 },
      { k: "db", lab: L("Lebar dasar saluran", "Ditch bottom width"), u: "m", lo: 0.2, hi: 3 },
      { k: "dm", lab: L("Lereng saluran 1 V : m H", "Ditch slope 1 V : m H"), u: "", lo: 0.5, hi: 4 },
      { k: "Lr", lab: L("Panjang ruas (untuk MTO)", "Road length (for MTO)"), u: "m", lo: 10, hi: 1e5 },
    ] },
    { id: "trf", icon: "chart", t: L("Lalu lintas rencana", "Design traffic"), fields: [
      { k: "n", lab: L("Umur rencana", "Design life"), u: L("tahun", "years"), lo: 1, hi: 50 },
      { k: "i", lab: L("Pertumbuhan lalu lintas", "Traffic growth"), u: L("%/tahun", "%/year"), lo: 0, hi: 15 },
      { k: "DD", lab: L("Faktor distribusi arah DD", "Directional factor DD"), u: "", lo: 0.3, hi: 1 },
      { k: "DL", lab: L("Faktor distribusi lajur DL", "Lane factor DL"), u: "", lo: 0.5, hi: 1 },
      { k: "R", type: "sel", lab: L("Keandalan R", "Reliability R"), opts: { 50: "50 %", 75: "75 %", 80: "80 %", 85: "85 %", 90: "90 %", 95: "95 %", 99: "99 %" } },
      { type: "custom", render: (st, oc) => rowsEditor(st, "veh", [
        { k: "id", lab: L("Kendaraan", "Vehicle"), t: "t" }, { k: "adt", lab: L("LHR 2 arah (kend/hari)", "ADT both ways (veh/day)"), lo: 0, hi: 1e5 },
        { k: "a1", lab: L("Sumbu 1", "Axle 1"), t: "s", opts: AX() }, { k: "p1", lab: L("Beban 1", "Load 1"), u: "F", lo: 0, hi: 600 },
        { k: "a2", lab: L("Sumbu 2", "Axle 2"), t: "s", opts: AX() }, { k: "p2", lab: L("Beban 2", "Load 2"), u: "F", lo: 0, hi: 600 },
        { k: "a3", lab: L("Sumbu 3", "Axle 3"), t: "s", opts: AX() }, { k: "p3", lab: L("Beban 3", "Load 3"), u: "F", lo: 0, hi: 600 }], oc,
      { max: 20, cls: "dz-veh", add: (rows) => ({ id: `${L("Kendaraan", "Vehicle")} ${rows.length + 1}`, adt: 10, a1: "STRT", p1: t2k(4), a2: "STRG", p2: t2k(8), a3: "", p3: 0 }),
        note: L("STRT sumbu tunggal roda tunggal, STRG sumbu tunggal roda ganda, STdRG tandem roda ganda, STrRG tridem roda ganda. Beban per kelompok sumbu (kendaraan bermuatan). Angka ekivalen = (P / P standar)⁴ dengan P standar STRT 5,40 t · STRG 8,16 t · STdRG 13,76 t · STrRG 18,45 t (Bina Marga). Masukkan beban berlebih (overload) bila ada — pengaruhnya pangkat empat.",
          "STRT single axle single tyre, STRG single axle dual tyre, STdRG tandem dual tyre, STrRG tridem dual tyre. Load per axle group (laden vehicle). Equivalence = (P / P standard)⁴ with standard STRT 5.40 t · STRG 8.16 t · STdRG 13.76 t · STrRG 18.45 t (Bina Marga). Enter overloads where they occur — the effect is to the fourth power.") }) },
    ] },
    { id: "sg", icon: "soil", t: L("Tanah dasar", "Subgrade"), fields: [
      { k: "cbr", lab: L("CBR tanah dasar rencana", "Design subgrade CBR"), u: "%", lo: 1, hi: 100, help: L("CBR rendaman (soaked) 4 hari dari uji laboratorium/DCP, nilai mewakili segmen.", "4-day soaked CBR from laboratory/DCP tests, representative of the segment.") },
      { k: "comp", lab: L("Pemadatan tanah dasar (% kepadatan kering maks.)", "Subgrade compaction (% max. dry density)"), u: "%", lo: 85, hi: 105, help: L("300 mm teratas, SNI 1742:2008; dicek terhadap nilai RTS bila ditetapkan.", "Top 300 mm, SNI 1742:2008; checked against the RTS value when pinned.") },
      { k: "kMode", type: "seg", lab: L("Modulus reaksi tanah dasar k", "Modulus of subgrade reaction k"), show: is("rigid"), opts: { cbr: L("Dari CBR", "From CBR"), man: L("Manual (uji pelat)", "Manual (plate test)") } },
      { k: "k", lab: "k", u: "MPa/m", lo: 10, hi: 300, show: () => s.pv === "rigid" && s.kMode === "man" },
    ] },
  ]
  if (s.pv === "flex") secs.push({ id: "flex", icon: "found", t: L("Perkerasan lentur — AASHTO 1993", "Flexible pavement — AASHTO 1993"), fields: [
    { k: "a1", lab: L("Koefisien lapis aspal a1", "Asphalt layer coefficient a1"), u: "", lo: 0.2, hi: 0.5 },
    { k: "a2", lab: L("Koefisien pondasi atas a2", "Base coefficient a2"), u: "", lo: 0.05, hi: 0.3, help: L("Agregat kelas A (CBR ≥ 90 %) ≈ 0,14.", "Class A aggregate (CBR ≥ 90 %) ≈ 0.14.") },
    { k: "a3", lab: L("Koefisien pondasi bawah a3", "Subbase coefficient a3"), u: "", lo: 0.05, hi: 0.2, help: L("Agregat kelas B (CBR ≥ 60 %) ≈ 0,12; sirtu ≈ 0,11.", "Class B aggregate (CBR ≥ 60 %) ≈ 0.12; pit-run ≈ 0.11.") },
    { k: "m2", lab: L("Koefisien drainase m2", "Drainage coefficient m2"), u: "", lo: 0.4, hi: 1.4 },
    { k: "m3", lab: L("Koefisien drainase m3", "Drainage coefficient m3"), u: "", lo: 0.4, hi: 1.4 },
    { k: "S0f", lab: L("Simpangan baku keseluruhan S0", "Overall standard deviation S0"), u: "", lo: 0.3, hi: 0.6 },
    { k: "p0f", lab: L("Indeks permukaan awal p0", "Initial serviceability p0"), u: "", lo: 3.5, hi: 5 },
    { k: "ptf", lab: L("Indeks permukaan akhir pt", "Terminal serviceability pt"), u: "", lo: 1.5, hi: 3 },
    { k: "manF", type: "chk", lab: L("Tebal lapis diisi manual (cek)", "Enter layer thicknesses manually (check)") },
    { k: "D1", lab: L("Tebal aspal D1", "Asphalt D1"), u: "mm", lo: 25, hi: 400, show: () => !!s.manF },
    { k: "D2", lab: L("Tebal pondasi atas D2", "Base D2"), u: "mm", lo: 0, hi: 800, show: () => !!s.manF },
    { k: "D3", lab: L("Tebal pondasi bawah D3", "Subbase D3"), u: "mm", lo: 0, hi: 1000, show: () => !!s.manF },
  ] })
  if (s.pv === "rigid") secs.push({ id: "rigid", icon: "found", t: L("Perkerasan kaku — AASHTO 1993", "Rigid pavement — AASHTO 1993"), fields: [
    { k: "fc", lab: "fc'", u: "MPa", lo: 20, hi: 50 },
    { k: "Sc", lab: L("Kuat lentur beton Sc (MR)", "Concrete flexural strength Sc (MR)"), u: "MPa", lo: 3, hi: 7, help: L("Umumnya 4,0–5,0 MPa pada 28 hari.", "Usually 4.0–5.0 MPa at 28 days.") },
    { k: "J", lab: L("Koefisien transfer beban J", "Load transfer coefficient J"), u: "", lo: 2.2, hi: 4.4, help: L("Dowel + bahu aspal 3,2; dowel + bahu beton terikat 2,5–3,1; tanpa dowel 3,8–4,4.", "Dowels + asphalt shoulder 3.2; dowels + tied concrete shoulder 2.5–3.1; no dowels 3.8–4.4.") },
    { k: "Cd", lab: L("Koefisien drainase Cd", "Drainage coefficient Cd"), u: "", lo: 0.7, hi: 1.25 },
    { k: "S0r", lab: L("Simpangan baku keseluruhan S0", "Overall standard deviation S0"), u: "", lo: 0.25, hi: 0.5 },
    { k: "p0r", lab: L("Indeks permukaan awal p0", "Initial serviceability p0"), u: "", lo: 3.5, hi: 5 },
    { k: "ptr", lab: L("Indeks permukaan akhir pt", "Terminal serviceability pt"), u: "", lo: 1.5, hi: 3 },
    { k: "tSb", lab: L("Tebal pondasi di bawah pelat", "Subbase under slab"), u: "mm", lo: 0, hi: 400 },
    { k: "Ljt", lab: L("Jarak sambungan melintang", "Transverse joint spacing"), u: "m", lo: 2, hi: 8 },
    { k: "manR", type: "chk", lab: L("Tebal pelat diisi manual (cek)", "Enter slab thickness manually (check)") },
    { k: "Dslab", lab: L("Tebal pelat D", "Slab thickness D"), u: "mm", lo: 120, hi: 450, show: () => !!s.manR },
  ] })
  if (s.pv === "gravel") secs.push({ id: "gravel", icon: "found", t: L("Jalan kerikil — metode CBR", "Gravel road — CBR method"), fields: [
    { k: "Pw", lab: L("Beban roda rencana (roda ganda)", "Design wheel load (dual set)"), u: "F", lo: 10, hi: 200, help: L("Setengah sumbu standar 80 kN = 40 kN.", "Half the 80 kN standard axle = 40 kN.") },
    { k: "pt", lab: L("Tekanan ban", "Tyre pressure"), u: "kPa", lo: 300, hi: 1000 },
    { k: "cbrSb", lab: L("CBR timbunan pilihan di bawah lapis aus", "CBR of selected fill under wearing course"), u: "%", lo: 5, hi: 80 },
    { k: "manG", type: "chk", lab: L("Tebal lapis diisi manual (cek)", "Enter layer thicknesses manually (check)") },
    { k: "Twc", lab: L("Tebal lapis aus kerikil", "Gravel wearing course"), u: "mm", lo: 100, hi: 600, show: () => !!s.manG },
    { k: "Tsb", lab: L("Tebal timbunan pilihan", "Selected fill"), u: "mm", lo: 0, hi: 1200, show: () => !!s.manG },
  ] })
  return secs
}

// ---------------------------------------------------------------- hasil
export function run(s) {
  const c = compute(s), { Tr, R, I, Lys } = c, P0 = (m) => palette(m)
  const checks = [], tables = [], steps = [], notes = [], drawings = [], kv = [], metrics = []
  let fg = 0
  const cap = (t) => `${L("Gambar", "Figure")} ${++fg} — ${t}`
  const wc = I.lanes * I.wl, wt = wc + 2 * I.ws, Lr = s.Lr, fT = D.fT
  const g = L("Perkerasan", "Pavement")

  // pemeriksaan umum
  checks.push(chk(L("Tanah dasar", "Subgrade"), L("CBR tanah dasar ≥ 6 % (tanpa lapis penopang)", "Subgrade CBR ≥ 6 % (no capping layer)"), "MDP 2017", s.cbr, 6, "%", { mode: "ge", d: 1, info: true, note: s.cbr < 6 ? L("Perlu lapis penopang / perbaikan tanah dasar (stabilisasi, timbunan pilihan) sesuai MDP 2017.", "Needs a capping layer / subgrade improvement (stabilisation, selected fill) per MDP 2017.") : "" }))
  const cfMin = s.pv === "gravel" ? 4 : 2
  checks.push(chk(L("Drainase", "Drainage"), L(`Kemiringan melintang lajur ≥ ${cfMin} %`, `Lane crossfall ≥ ${cfMin} %`), L("praktik desain", "design practice"), s.cf, cfMin, "%", { mode: "ge", d: 1 }))
  if (s.ws > 0.05) checks.push(chk(L("Drainase", "Drainage"), L("Kemiringan bahu ≥ kemiringan lajur", "Shoulder crossfall ≥ lane crossfall"), L("praktik desain", "design practice"), s.cs, s.cf, "%", { mode: "ge", d: 1 }))

  let sub = "", file = "Jalan"
  if (s.pv === "flex") {
    checks.push(chk(g, L("SN terpasang ≥ SN perlu di atas tanah dasar", "Provided SN ≥ required SN over subgrade"), "AASHTO 1993 §3.1", R.SNp, R.SN3, "", { mode: "ge", d: 2 }))
    checks.push(chk(g, L("SN aspal ≥ SN1 perlu di atas pondasi atas", "Asphalt SN ≥ required SN1 over base"), "AASHTO 1993 §3.1.5", R.sn1, R.SN1, "", { mode: "ge", d: 2 }))
    checks.push(chk(g, L("SN aspal + pondasi atas ≥ SN2 perlu di atas pondasi bawah", "Asphalt + base SN ≥ required SN2 over subbase"), "AASHTO 1993 §3.1.5", R.sn1 + R.sn2, R.SN2, "", { mode: "ge", d: 2 }))
    checks.push(chk(g, L("Tebal aspal ≥ minimum menurut W18", "Asphalt thickness ≥ minimum for W18"), L("AASHTO 1993 §3.1.5 — tebal minimum", "AASHTO 1993 §3.1.5 minimum thickness"), R.D1, R.mn.ac, "mm", { mode: "ge", d: 0 }))
    checks.push(chk(g, L("Tebal pondasi atas ≥ minimum menurut W18", "Base thickness ≥ minimum for W18"), L("AASHTO 1993 §3.1.5 — tebal minimum", "AASHTO 1993 §3.1.5 minimum thickness"), R.D2, R.mn.base, "mm", { mode: "ge", d: 0 }))
    metrics.push({ lab: "W18", val: Tr.W18 / 1e6, d: 3, unit: "×10⁶ ESAL" }, { lab: L("SN perlu", "SN required"), val: R.SN3, d: 2 }, { lab: L("SN terpasang", "SN provided"), val: R.SNp, d: 2 },
      { lab: L("Aspal", "Asphalt"), val: Lmm(R.D1), d: 0, unit: uMM() }, { lab: L("Pondasi atas", "Base"), val: Lmm(R.D2), d: 0, unit: uMM() }, { lab: L("Pondasi bawah", "Subbase"), val: Lmm(R.D3), d: 0, unit: uMM() })
    sub = `${L("Lentur", "Flexible")} · W18 ${nf(Tr.W18 / 1e6, 2)}×10⁶ · SN ${nf(R.SN3, 2)} · AC ${fT(R.D1)} + ${fT(R.D2)} + ${fT(R.D3)}`
    file = "Jalan_Lentur"
    kv.push({ title: L("Parameter AASHTO 1993 lentur", "AASHTO 1993 flexible parameters"), rows: [["R", s.R, "%", 0], ["ZR", R.ZR, "", 3], ["S0", s.S0f, "", 2], ["p0", s.p0f, "", 1], ["pt", s.ptf, "", 1], ["ΔPSI", R.dPSI, "", 2],
      ["MR " + L("tanah dasar", "subgrade"), R.MR / 145.0377, "MPa", 1], ["E " + L("pondasi atas", "base"), R.E2 / 145.0377, "MPa", 0], ["E " + L("pondasi bawah", "subbase"), R.E3 / 145.0377, "MPa", 0], ["a1 / a2 / a3", `${nf(s.a1, 2)} / ${nf(s.a2, 2)} / ${nf(s.a3, 2)}`], ["m2 / m3", `${nf(s.m2, 2)} / ${nf(s.m3, 2)}`]] })
    tables.push({ title: L("Desain berlapis AASHTO 1993", "AASHTO 1993 layered design"), cols: [L("Lapis", "Layer"), L("Modulus di bawahnya (MPa)", "Modulus below (MPa)"), L("SN perlu di atasnya", "SN required above"), L("Tebal (mm)", "Thickness (mm)"), "a·m", L("SN lapis", "Layer SN"), L("SN kumulatif", "Cumulative SN")],
      rows: [[L("Beton aspal", "Asphalt concrete"), R.E2 / 145.0377, R.SN1, R.D1, s.a1, R.sn1, R.sn1], [L("Pondasi atas", "Base"), R.E3 / 145.0377, R.SN2, R.D2, s.a2 * s.m2, R.sn2, R.sn1 + R.sn2], [L("Pondasi bawah", "Subbase"), R.MR / 145.0377, R.SN3, R.D3, s.a3 * s.m3, R.sn3, R.SNp]],
      dec: [null, 0, 2, 0, 3, 2, 2], align: ["l", "r", "r", "r", "r", "r", "r"], note: L(`SN = Σ aᵢ·Dᵢ·mᵢ (D dalam inci). Tebal dibulatkan ke atas 10 mm (aspal) dan 50 mm (agregat), minimum aspal ${R.mn.ac} mm & pondasi atas ${R.mn.base} mm untuk W18 ini; pondasi bawah ≥ 100 mm bila diperlukan.`, `SN = Σ aᵢ·Dᵢ·mᵢ (D in inches). Thicknesses rounded up to 10 mm (asphalt) and 50 mm (aggregate); minimum asphalt ${R.mn.ac} mm & base ${R.mn.base} mm for this W18; subbase ≥ 100 mm where needed.`) })
    const lhs = logW18flex(R.SN3, R.ZR, s.S0f, R.dPSI, R.MR)
    steps.push({ h: L("Persamaan AASHTO 1993 lentur", "AASHTO 1993 flexible equation"), rows: [
      ["MR", "1500·CBR (psi)", `1500·${nf(s.cbr, 1)}`, `${nf(R.MR, 0)} psi = ${nf(R.MR / 145.0377, 1)} MPa`],
      ["ZR", L("Tabel 4.1, R", "Table 4.1, R"), `R = ${s.R} %`, nf(R.ZR, 3)],
      ["SN3", "log W18 = ZR·S0 + 9,36·log(SN+1) − 0,20 + log(ΔPSI/2,7)/(0,40 + 1094/(SN+1)^5,19) + 2,32·log MR − 8,07", `log ${nf(Tr.W18, 0)} = ${nf(Math.log10(Tr.W18), 3)}`, `SN = ${nf(R.SN3, 3)} (${L("ruas kanan", "RHS")} ${nf(lhs, 3)})`],
      ["E2, E3", "a2 = 0,249·log E2 − 0,977; a3 = 0,227·log E3 − 0,839", `a2 ${nf(s.a2, 2)}, a3 ${nf(s.a3, 2)}`, `${nf(R.E2, 0)} / ${nf(R.E3, 0)} psi`],
      ["D1", "SN1 / a1", `${nf(R.SN1, 3)} / ${nf(s.a1, 2)} = ${nf(R.SN1 / s.a1 * IN, 0)} mm`, fT(R.D1)],
      ["D2", "(SN2 − a1·D1) / (a2·m2)", `(${nf(R.SN2, 3)} − ${nf(R.sn1, 3)}) / ${nf(s.a2 * s.m2, 3)}`, fT(R.D2)],
      ["D3", "(SN3 − SN1* − SN2*) / (a3·m3)", `(${nf(R.SN3, 3)} − ${nf(R.sn1 + R.sn2, 3)}) / ${nf(s.a3 * s.m3, 3)}`, fT(R.D3)],
    ] })
  } else if (s.pv === "rigid") {
    checks.push(chk(g, L("Tebal pelat ≥ tebal perlu", "Slab thickness ≥ required"), "AASHTO 1993 §3.2", R.D, R.Dreq, "mm", { mode: "ge", d: 0 }))
    checks.push(chk(g, L("Jarak sambungan ≤ min(24·D; 4,5 m)", "Joint spacing ≤ min(24·D; 4.5 m)"), L("ACI 330R / praktik", "ACI 330R / practice"), s.Ljt, R.Lmax, "m", { d: 2 }))
    checks.push(chk(g, L("Rasio panjang/lebar pelat ≤ 1,25", "Slab length/width ratio ≤ 1.25"), L("praktik desain", "design practice"), R.ar, 1.25, "", { d: 2, info: true }))
    metrics.push({ lab: "W18", val: Tr.W18 / 1e6, d: 3, unit: "×10⁶ ESAL" }, { lab: L("D perlu", "D required"), val: Lmm(R.Dreq), d: 0, unit: uMM() }, { lab: L("D pelat", "Slab D"), val: Lmm(R.D), d: 0, unit: uMM() },
      { lab: "k", val: R.k, d: 1, unit: "MPa/m" }, { lab: L("Dowel", "Dowel"), val: R.dowel.d, d: 0, unit: "mm" }, { lab: L("Sambungan maks.", "Max joint spacing"), val: Lm(R.Lmax), d: 2, unit: uM() })
    sub = `${L("Kaku", "Rigid")} · W18 ${nf(Tr.W18 / 1e6, 2)}×10⁶ · D ${fT(R.D)} · ${L("sambungan", "joints")} ${nf(Lm(s.Ljt), 2)} ${uM()}`
    file = "Jalan_Kaku"
    kv.push({ title: L("Parameter AASHTO 1993 kaku", "AASHTO 1993 rigid parameters"), rows: [["R", s.R, "%", 0], ["ZR", R.ZR, "", 3], ["S0", s.S0r, "", 2], ["p0", s.p0r, "", 1], ["pt", s.ptr, "", 1], ["ΔPSI", R.dPSI, "", 2],
      ["fc'", s.fc, "MPa", 1], ["Ec", R.Ec / 145.0377, "MPa", 0], ["Sc", s.Sc, "MPa", 2], ["J", s.J, "", 2], ["Cd", s.Cd, "", 2], ["k", R.k, "MPa/m", 1], [L("k (pci)", "k (pci)"), R.kp, "pci", 0]] })
    steps.push({ h: L("Persamaan AASHTO 1993 kaku", "AASHTO 1993 rigid equation"), rows: [
      ["k", s.kMode === "man" ? L("manual", "manual") : L("CBR ≤ 10: 2,55 + 52,5·log CBR; > 10: 46 + 9,08·(log CBR)^4,34", "CBR ≤ 10: 2.55 + 52.5·log CBR; > 10: 46 + 9.08·(log CBR)^4.34"), `CBR ${nf(s.cbr, 1)} %`, `${nf(R.k, 1)} MPa/m = ${nf(R.kp, 0)} pci`],
      ["Ec", "57000·√fc' (psi)", `fc' ${nf(s.fc * 145.0377, 0)} psi`, `${nf(R.Ec, 0)} psi`],
      ["D", "log W18 = ZR·S0 + 7,35·log(D+1) − 0,06 + log(ΔPSI/3)/(1 + 1,624·10⁷/(D+1)^8,46) + (4,22 − 0,32·pt)·log[Sc·Cd·(D^0,75 − 1,132) / (215,63·J·(D^0,75 − 18,42/(Ec/k)^0,25))]", `W18 ${nf(Tr.W18, 0)}, Sc ${nf(R.Sc, 0)} psi, J ${nf(s.J, 2)}`, `${nf(R.Din, 2)} in = ${fT(R.Dreq)}`],
      [L("Dowel", "Dowel"), "Ø ≈ D/8", `${fT(R.D)} / 8`, `Ø${R.dowel.d} × ${R.dowel.L} @ ${R.dowel.s} mm`],
    ] })
    drawings.push({ make: (m) => D.jointPlan(R, I, P0(m)), t: L("Denah sambungan: dowel & tie bar", "Joint layout: dowels & tie bars") })
  } else {
    checks.push(chk(g, L("Tebal total ≥ perlu di atas tanah dasar", "Total thickness ≥ required over subgrade"), L("metode CBR (USACE)", "CBR method (USACE)"), R.Tp, R.Ttot, "mm", { mode: "ge", d: 0 }))
    checks.push(chk(g, L("Tebal lapis aus ≥ perlu di atas timbunan pilihan", "Wearing course ≥ required over selected fill"), L("metode CBR (USACE)", "CBR method (USACE)"), R.Twc, Math.max(R.Twr, 150), "mm", { mode: "ge", d: 0 }))
    metrics.push({ lab: "W18", val: Tr.W18 / 1e6, d: 3, unit: "×10⁶ ESAL" }, { lab: L("Tebal perlu", "Required"), val: Lmm(R.Ttot), d: 0, unit: uMM() }, { lab: L("Lapis aus", "Wearing course"), val: Lmm(R.Twc), d: 0, unit: uMM() }, { lab: L("Timbunan pilihan", "Selected fill"), val: Lmm(R.Tsb), d: 0, unit: uMM() })
    sub = `${L("Kerikil", "Gravel")} · W18 ${nf(Tr.W18 / 1e6, 2)}×10⁶ · ${fT(R.Twc)} + ${fT(R.Tsb)}`
    file = "Jalan_Kerikil"
    steps.push({ h: L("Metode CBR (Corps of Engineers)", "CBR method (Corps of Engineers)"), rows: [
      ["A", "P / p", `${nf(s.Pw * 224.809, 0)} lb / ${nf(s.pt * 0.1450377, 1)} psi`, `${nf(R.A, 1)} in²`],
      [L("Tebal total", "Total"), "(0,23·log C + 0,15)·√(P/(8,1·CBR) − A/π)", `C = ${nf(Tr.W18, 0)}, CBR ${nf(s.cbr, 1)}`, fT(R.Ttot)],
      [L("Lapis aus", "Wearing course"), L("idem, CBR timbunan pilihan", "same, selected fill CBR"), `CBR ${nf(Math.max(s.cbrSb, s.cbr), 1)}`, `${fT(R.Twr)} → ${fT(R.Twc)}`],
      [L("Timbunan pilihan", "Selected fill"), L("total − lapis aus", "total − wearing course"), `${fT(R.Ttot)} − ${fT(R.Twc)}`, fT(R.Tsb)],
    ] })
    notes.push(L("Jalan kerikil: persamaan CBR Corps of Engineers untuk perkerasan tanpa penutup; C = jumlah lintasan beban standar (ESAL) di lajur rencana. Bandingkan dengan Bagan Desain perkerasan berbutir MDP 2017 untuk lalu lintas rendah. Lapis aus bergradasi baik dengan PI 4–12 agar terikat; perlu pemeliharaan (perataan ulang, penambahan kerikil) berkala.",
      "Gravel road: Corps of Engineers CBR equation for unsurfaced pavements; C = standard load passes (ESAL) in the design lane. Compare with the MDP 2017 granular pavement design chart for low traffic. Well-graded wearing course with PI 4–12 for binding; needs periodic maintenance (regrading, regravelling)."))
  }

  // lalu lintas
  kv.unshift({ title: L("Lalu lintas", "Traffic"), rows: [[L("Umur rencana", "Design life"), s.n, L("tahun", "years"), 0], [L("Pertumbuhan", "Growth"), s.i, "%", 1], ["DD", s.DD, "", 2], ["DL", s.DL, "", 2],
    [L("Faktor pertumbuhan kumulatif", "Cumulative growth factor"), Tr.Rg, "", 2], [L("ESAL per hari (2 arah)", "ESAL per day (both ways)"), Tr.day, "", 1], ["W18", Tr.W18, "ESAL", 0]] },
  { title: L("Geometri", "Geometry"), rows: [[L("Lajur", "Lanes"), `${I.lanes} × ${nf(Lm(s.wl), 2)} ${uM()}`], [L("Bahu", "Shoulders"), Lm(s.ws), uM(), 2], [L("Lebar total", "Total width"), Lm(wt), uM(), 2], [L("Kemiringan lajur / bahu", "Lane / shoulder crossfall"), `${nf(s.cf, 1)} / ${nf(s.cs, 1)} %`], [L("Panjang ruas", "Length"), Lm(Lr), uM(), 0]] })
  tables.unshift({ title: L("Angka ekivalen beban sumbu & ESAL", "Axle load equivalence & ESAL"), cols: [L("Kendaraan", "Vehicle"), L("LHR (kend/hari)", "ADT (veh/day)"), L("Sumbu: beban", "Axles: load"), "VDF", L("ESAL/hari", "ESAL/day"), L("Porsi", "Share")],
    rows: [...c.veh.map((v) => { const vdf = v.ax.reduce((a, [t, P]) => a + lef(t, P), 0); return [v.id, v.adt, v.ax.map(([t, P]) => `${t} ${nf(toDisp("F", P), 1)}`).join(" + "), vdf, v.adt * vdf, `${nf(100 * v.adt * vdf / Tr.day, 1)} %`] }),
      { cells: [L("Total", "Total"), c.veh.reduce((a, v) => a + v.adt, 0), "", "", Tr.day, "100 %"], cls: "tot" }],
    dec: [null, 0, null, 3, 2, null], align: ["l", "r", "l", "r", "r", "r"], note: L(`Beban dalam ${uName("F")}. W18 = ESAL/hari × 365 × DD × DL × ((1 + i)ⁿ − 1)/i = ${nf(Tr.day, 1)} × 365 × ${nf(s.DD, 2)} × ${nf(s.DL, 2)} × ${nf(Tr.Rg, 2)} = ${nf(Tr.W18, 0)}.`, `Loads in ${uName("F")}. W18 = ESAL/day × 365 × DD × DL × ((1 + i)ⁿ − 1)/i = ${nf(Tr.day, 1)} × 365 × ${nf(s.DD, 2)} × ${nf(s.DL, 2)} × ${nf(Tr.Rg, 2)} = ${nf(Tr.W18, 0)}.`) })
  const top = c.veh.reduce((a, v) => (v.ax.reduce((q, [t, P]) => q + lef(t, P), 0) > a.ax.reduce((q, [t, P]) => q + lef(t, P), 0) ? v : a))
  steps.unshift({ h: L("Lalu lintas rencana", "Design traffic"), rows: [
    ...top.ax.map(([t, P]) => [`${top.id} · ${t}`, `(P / ${nf(STD[t] / G0, 2)} t)⁴`, `(${nf(P / G0, 2)} / ${nf(STD[t] / G0, 2)})⁴`, nf(lef(t, P), 3)]),
    [L("Faktor pertumbuhan", "Growth factor"), "((1 + i)ⁿ − 1) / i", `((1 + ${nf(s.i / 100, 3)})^${s.n} − 1) / ${nf(s.i / 100, 3)}`, nf(Tr.Rg, 2)],
    ["W18", "ESAL/hari·365·DD·DL·R", `${nf(Tr.day, 1)}·365·${nf(s.DD, 2)}·${nf(s.DL, 2)}·${nf(Tr.Rg, 2)}`, nf(Tr.W18, 0)],
  ] })
  notes.unshift(L("Perkerasan dirancang dengan AASHTO Guide for Design of Pavement Structures 1993 (dasar Manual Desain Perkerasan Jalan Bina Marga 2017). Angka ekivalen sumbu memakai pangkat 4 terhadap beban sumbu standar Bina Marga. Untuk jalan akses migas, kendaraan berat jarang (rig, crane) sering menentukan — masukkan beban sumbu sebenarnya dari data mobilisasi.",
    "Pavements are designed with the AASHTO Guide for Design of Pavement Structures 1993 (the basis of the Bina Marga 2017 pavement manual). Axle equivalence uses the fourth power of the Bina Marga standard axle loads. On oil & gas access roads, infrequent heavy vehicles (rigs, cranes) often govern — enter the actual axle loads from the mobilisation data."),
  L(`Material: lapis pondasi agregat kelas A/B sesuai Spesifikasi Umum Bina Marga 2018 Divisi 5; beton aspal AC-WC/AC-BC Divisi 6; perkerasan beton semen Divisi 5. Tanah dasar dipadatkan ≥ ${nf(s.comp ?? 100, 0)} % kepadatan kering maksimum (SNI 1742:2008) pada 300 mm teratas.`, `Materials: class A/B aggregate base per Bina Marga 2018 General Specification Division 5; AC-WC/AC-BC asphalt Division 6; cement concrete pavement Division 5. Subgrade compacted to ≥ ${nf(s.comp ?? 100, 0)} % of maximum dry density (SNI 1742:2008) in the top 300 mm.`))

  // gambar
  // nomor gambar mengikuti urutan akhir
  drawings.unshift({ make: (m) => D.xsec(R, I, Lys, P0(m)), t: L("Potongan melintang tipikal", "Typical cross-section") }, { make: (m) => D.layerCol(R, { ...I, a1: s.a1, a2: s.a2, a3: s.a3, m2: s.m2, m3: s.m3 }, Lys, P0(m)), t: L("Susunan lapis perkerasan", "Pavement layer structure") })
  drawings.push({ make: (m) => D.esalChart(Tr, P0(m)), t: L("ESAL kumulatif", "Cumulative ESAL") })
  for (const d of drawings) { d.cap = cap(d.t); delete d.t }
  drawings.push(fig3d(() => D.road3d(R, I, Lys), cap(L("Model 3D ruas jalan dengan potongan lapis bertangga", "3D road section with stepped layer cut-away")), { id: "jl3d", tab: "3D" }))

  // MTO per panjang ruas
  const mto = mtoBag(), G = D.xsGeom(I, Lys)
  mto.add("earth", L("Penyiapan & pemadatan tanah dasar", "Subgrade preparation & compaction"), `${nf(wt, 2)} m × ${nf(Lr, 0)} m`, wt * Lr, "m²")
  mto.add("earth", L("Galian saluran tepi (2 sisi)", "Side ditch excavation (2 sides)"), `${nf(G.dd, 2)} × (${nf(s.db, 2)} + ${nf(s.dm, 1)}·${nf(G.dd, 2)}) m`, 2 * G.dd * (s.db + s.dm * G.dd) * Lr, "m³")
  if (s.ws > 0.05) mto.add("earth", L("Bahu agregat (2 sisi)", "Aggregate shoulders (2 sides)"), `${nf(s.ws, 2)} m × ${fT(G.Tt * 1000)}`, 2 * s.ws * G.Tt * Lr, "m³")
  for (const l of Lys) {
    const v = wc * l.t / 1000 * Lr
    if (l.k === "ac") { mto.add("misc", l.nm, `${fT(l.t)} · ${nf(v * 2.32, 0)} t (${L("berat isi", "density")} 2,32 t/m³)`, v, "m³"); mto.add("misc", L("Lapis resap pengikat (prime coat)", "Prime coat"), `${nf(wc, 2)} m`, wc * Lr, "m²"); mto.add("misc", L("Lapis perekat (tack coat) AC-WC/AC-BC", "Tack coat AC-WC/AC-BC"), `${nf(wc, 2)} m`, wc * Lr, "m²") }
    else if (l.k === "slab") mto.add("conc", l.nm, `${fT(l.t)} × ${nf(wc, 2)} m`, v, "m³")
    else mto.add("earth", l.nm, `${fT(l.t)} × ${nf(wc, 2)} m`, v, "m³")
  }
  if (s.pv === "rigid") {
    const nJ = Math.max(0, Math.floor(Lr / s.Ljt - 1e-9)), nD = Math.floor((wc - 0.3) / (R.dowel.s / 1000)) + 1, nT = (I.lanes - 1) * Math.floor(Lr / (R.tie.s / 1000))
    mto.add("rebar", L(`Dowel polos Ø${R.dowel.d} × ${R.dowel.L} mm`, `Plain dowels Ø${R.dowel.d} × ${R.dowel.L} mm`), `${nJ} ${L("sambungan", "joints")} × ${nD}`, nJ * nD * barKgM(R.dowel.d) * R.dowel.L / 1000, "kg", { n: nJ * nD })
    if (nT > 0) mto.add("rebar", L(`Tie bar ulir D${R.tie.d} × ${R.tie.L} mm`, `Deformed tie bars D${R.tie.d} × ${R.tie.L} mm`), `@ ${R.tie.s} mm`, nT * barKgM(R.tie.d) * R.tie.L / 1000, "kg", { n: nT })
    mto.add("misc", L("Penutup sambungan (sealant)", "Joint sealant"), L("melintang + memanjang", "transverse + longitudinal"), nJ * wc + (I.lanes - 1) * Lr, "m")
  }

  return { mto, title: L("Perhitungan Jalan & Perkerasan", "Road & Pavement Calculation"), file, sub: `${PV()[s.pv]} · ${sub}`, refs: codes, metrics, checks, kv, tables, notes, drawings, cases: {}, combos: [], steps, govTxt: L("Lajur rencana", "Design lane") }
}
const Lmm = (v) => toDisp("mm", v), uMM = () => uName("mm"), Lm = (v) => toDisp("m", v), uM = () => uName("m")
// akses uji
export { zr, kOfCbr, cbrThick }
