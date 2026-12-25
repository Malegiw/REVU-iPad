// Modul halaman: Pekerjaan Tanah — galian & timbunan platform (metode grid), kupas tanah pucuk, lapis permukaan, lereng tepi,
// faktor susut & kembang, kebutuhan timbunan, impor/buang, ritase truk, lapis pemadatan & uji kepadatan, elevasi seimbang.
// Rumus di js/desain/galian.js (fungsi murni), gambar di js/desain/galian_draw.js.
import { L, nf, chk, uFac } from "./core.js"
import { el, parseNum, fmtIn } from "./ui.js"
import { earthwork, exampleGrid, fitGrid, NMAX, cellVol } from "./galian.js"
import * as D from "./galian_draw.js"
import { palette } from "./draw.js"
import { mtoBag } from "./mto.js"
import { fig3d } from "./view3d.js"
import { nameCells } from "../icons.js"

export const id = "galian"
export const icon = "earth"
export const title = () => L("Galian & Timbunan", "Cut & Fill Earthwork")
export const blurb = () => L("Platform fasilitas dengan metode grid: volume galian & timbunan (sel transisi), kupas tanah pucuk, lapis permukaan, lereng tepi, susut & kembang, kebutuhan timbunan, impor/buang, ritase truk, uji kepadatan, elevasi seimbang.",
  "Facility pad by the grid method: cut & fill volumes (transition cells), topsoil strip, surfacing, edge slopes, shrink & swell, fill requirement, import/disposal, truck trips, density tests, balanced level.")
export const codes = "Metode grid · SNI 1742:2008 · SNI 2828:2011 · Spesifikasi Umum Bina Marga 2018 Div. 3"
export const noCombos = true

const MC_MIN = 1.0, MF_MIN = 1.5, BH_MAX = 3
const Ld = D.Ld, uM = D.uM
export function defaults() {
  return { nx: 9, ny: 7, dx: 10, dy: 10, zg: exampleGrid(9, 7, 10, 10), mode: "bal", z0: 100.7, Sx: -1, Sy: 0, tSurf: 0.2, tTop: 0.15, mc: 1, mf: 1.5, shr: 10, swl: 25, use: 80,
    truck: 8, lift: 0.3, comp: 95, aTest: 1000, smin: 0.5, chkF: false, hfl: 99.5, fb: 0.5, secJ: 3, secI: 4 }
}
const iN = (v, d) => Math.max(2, Math.min(NMAX, Math.round(typeof v === "number" && isFinite(v) ? v : d)))

// ---------------------------------------------------------------- hitung
function compute(s) {
  const nx = iN(s.nx, 9), ny = iN(s.ny, 7)
  if (!(s.dx > 0 && s.dy > 0)) throw new Error(L("Jarak grid dx dan dy harus > 0.", "Grid spacing dx and dy must be > 0."))
  if (!(s.shr < 60)) throw new Error(L("Susut timbunan harus < 60 %.", "Fill shrinkage must be < 60 %."))
  const R = earthwork({ nx, ny, dx: s.dx, dy: s.dy, zg: fitGrid(s.zg, nx, ny), mode: s.mode, z0: s.z0, Sx: s.Sx, Sy: s.Sy, tTop: s.tTop, tSurf: s.tSurf,
    mc: s.mc, mf: s.mf, shr: s.shr, swl: s.swl, use: s.use, truck: s.truck, lift: s.lift, aTest: s.aTest })
  return { R, secJ: Math.min(ny - 1, Math.max(0, Math.round(s.secJ ?? 0))), secI: Math.min(nx - 1, Math.max(0, Math.round(s.secI ?? 0))) }
}

// ---------------------------------------------------------------- editor grid elevasi
// tempelan dari Excel: baris = garis baru, sel = tab / titik koma / spasi; koma desimal diterima. Baris yang bukan angka dilewati.
export function parseGrid(txt) {
  const rows = String(txt || "").split(/\r?\n/).map((ln) => ln.trim()).filter(Boolean).map((ln) => (/[\t;]/.test(ln) ? ln.split(/[\t;]+/) : ln.split(/\s+/)).map((c) => parseNum(c)))
    .filter((r) => r.length && r.every((v) => isFinite(v)))
  if (rows.length < 2) return { err: L("Perlu minimal 2 baris angka.", "Need at least 2 numeric rows.") }
  const n = rows[0].length
  if (n < 2 || rows.some((r) => r.length !== n)) return { err: L("Setiap baris harus berisi jumlah angka yang sama (≥ 2).", "Every row must hold the same count of numbers (≥ 2).") }
  if (n > NMAX || rows.length > NMAX) return { err: L(`Maksimum ${NMAX} × ${NMAX} titik.`, `Maximum ${NMAX} × ${NMAX} nodes.`) }
  return { nx: n, ny: rows.length, rows }
}
function gridEditor(st, oc) {
  const box = el("div", "dz-tbl-wrap")
  const nx = iN(st.nx, 9), ny = iN(st.ny, 7), fac = uFac("m")
  st.zg = fitGrid(st.zg, nx, ny)
  const neg = st.zg.some((r) => r.some((v) => v < 0)), show = (v) => fmtIn(+(v / fac).toPrecision(6))
  const tb = el("table", "dz-edit dz-grd"), hd = el("tr")
  hd.append(el("th", null, `y ╲ x (${uM()})`))
  for (let i = 0; i < nx; i++) hd.append(el("th", null, nf(Ld(i * st.dx), 1)))
  tb.append(hd)
  for (let j = ny - 1; j >= 0; j--) {
    const tr = el("tr")
    tr.append(el("th", null, nf(Ld(j * st.dy), 1)))
    for (let i = 0; i < nx; i++) {
      const td = el("td"), inp = el("input")
      inp.type = "text"; inp.autocomplete = "off"; inp.inputMode = neg ? "text" : "decimal"; inp.value = show(st.zg[j][i])
      inp.setAttribute("aria-label", `${L("Elevasi tanah asli", "Existing elevation")} x ${nf(Ld(i * st.dx), 1)}, y ${nf(Ld(j * st.dy), 1)}`)
      inp.oninput = () => { const v = parseNum(inp.value) * fac, ok = isFinite(v) && v >= -1000 && v <= 9000; inp.classList.toggle("bad", !ok); if (ok) { st.zg[j][i] = v; oc(false) } }
      inp.onchange = () => { inp.value = show(st.zg[j][i]); inp.classList.remove("bad") }
      td.append(inp); tr.append(td)
    }
    tb.append(tr)
  }
  box.append(nameCells(tb, L("Hapus", "Remove")))
  const bar = el("div", "dz-drn-bar"), msg = el("p", "dz-note")
  const ta = el("textarea", "dz-paste"); ta.rows = 3
  ta.placeholder = L("Tempel tabel elevasi dari Excel di sini (baris atas = y terbesar, kolom kiri = x = 0)…", "Paste an elevation table from Excel here (top row = largest y, left column = x = 0)…")
  ta.setAttribute("aria-label", L("Tempel tabel elevasi", "Paste elevation table"))
  const ap = el("button", "dz-add", L("Terapkan tempelan", "Apply paste")); ap.type = "button"
  ap.onclick = () => {
    const r = parseGrid(ta.value)
    if (r.err) { msg.textContent = r.err; return }
    st.nx = r.nx; st.ny = r.ny; st.zg = r.rows.slice().reverse().map((row) => row.map((v) => v * fac)); oc(true)
  }
  const ex = el("button", "dz-add", L("Muat contoh medan", "Load example terrain")); ex.type = "button"
  ex.onclick = () => { st.nx = 9; st.ny = 7; st.dx = 10; st.dy = 10; st.zg = exampleGrid(9, 7, 10, 10); oc(true) }
  bar.append(ap, ex)
  box.append(bar, ta, msg, el("p", "dz-note", L(`Elevasi tanah asli (hasil survei) di tiap titik grid, ${uM()}. Baris atas tabel = y terbesar, seperti denah. Ubah jumlah titik di atas; baris/kolom baru disalin dari tepi terakhir.`,
    `Existing ground elevation (survey) at each grid node, ${uM()}. The top table row is the largest y, as in plan. Change the node counts above; new rows/columns copy the last edge.`)))
  return box
}

// ---------------------------------------------------------------- formulir
export function form(s) {
  const nx = iN(s.nx, 9), ny = iN(s.ny, 7), man = () => s.mode !== "bal"
  const optY = Object.fromEntries(Array.from({ length: ny }, (_, j) => [String(j), `y = ${nf(Ld(j * s.dy), 1)} ${uM()}`]))
  const optX = Object.fromEntries(Array.from({ length: nx }, (_, i) => [String(i), `x = ${nf(Ld(i * s.dx), 1)} ${uM()}`]))
  if (s.secJ >= ny) s.secJ = Math.floor((ny - 1) / 2)
  if (s.secI >= nx) s.secI = Math.floor((nx - 1) / 2)
  return [
    { id: "grid", icon: "earth", t: L("Grid survei tanah asli", "Existing ground survey grid"), sketch: (st) => D.sketch(st, palette("screen")), fields: [
      { k: "nx", lab: L("Jumlah titik arah x", "Nodes along x"), u: "", lo: 2, hi: NMAX, struct: true },
      { k: "ny", lab: L("Jumlah titik arah y", "Nodes along y"), u: "", lo: 2, hi: NMAX, struct: true },
      { k: "dx", lab: L("Jarak grid dx", "Grid spacing dx"), u: "m", lo: 0.5, hi: 200, struct: true },
      { k: "dy", lab: L("Jarak grid dy", "Grid spacing dy"), u: "m", lo: 0.5, hi: 200, struct: true },
      { type: "custom", render: (st, oc) => gridEditor(st, oc) },
    ] },
    { id: "plat", icon: "found", t: L("Platform rencana", "Design platform"), fields: [
      { k: "mode", type: "seg", lab: L("Elevasi rencana", "Design level"), wide: true, opts: { bal: L("Hitung elevasi seimbang", "Compute balanced level"), man: L("Diisi manual", "Entered manually") } },
      { k: "z0", lab: L("Elevasi rencana (FGL) di tengah platform", "Finished level (FGL) at platform centre"), u: "m", lo: -1000, hi: 9000, show: man },
      { k: "Sx", lab: L("Kemiringan arah x (+ naik ke +x)", "Slope along x (+ rises to +x)"), u: "%", lo: -10, hi: 10 },
      { k: "Sy", lab: L("Kemiringan arah y (+ naik ke +y)", "Slope along y (+ rises to +y)"), u: "%", lo: -10, hi: 10 },
      { k: "tSurf", lab: L("Tebal lapis permukaan (agregat/sirtu)", "Surfacing thickness (aggregate)"), u: "m", lo: 0, hi: 1.5, help: L("Muka formasi tanah = FGL − tebal ini; volume agregat masuk MTO.", "Earth formation = FGL − this thickness; aggregate volume goes to the MTO.") },
      { k: "chkF", type: "chk", lab: L("Periksa elevasi terhadap muka banjir (HFL)", "Check level against flood level (HFL)") },
      { k: "hfl", lab: L("Muka banjir rencana HFL", "Design flood level HFL"), u: "m", lo: -1000, hi: 9000, show: () => !!s.chkF },
      { k: "fb", lab: L("Tinggi jagaan di atas HFL", "Freeboard above HFL"), u: "m", lo: 0, hi: 5, show: () => !!s.chkF },
    ] },
    { id: "soil", icon: "soil", t: L("Tanah, lereng & faktor volume", "Soil, slopes & volume factors"), fields: [
      { k: "tTop", lab: L("Tebal kupas tanah pucuk", "Topsoil strip depth"), u: "m", lo: 0, hi: 1.5 },
      { k: "mc", lab: L("Lereng galian 1 V : m H", "Cut slope 1 V : m H"), u: "", lo: 0, hi: 5 },
      { k: "mf", lab: L("Lereng timbunan 1 V : m H", "Fill slope 1 V : m H"), u: "", lo: 0, hi: 5 },
      { k: "shr", lab: L("Susut asli → padat", "Shrinkage bank → compacted"), u: "%", lo: 0, hi: 50, help: L("1 m³ asli menjadi (1 − susut) m³ padat. Tanah dipadatkan ≥ 95 % MDD umumnya 5–15 %.", "1 m³ bank becomes (1 − shrink) m³ compacted. Soil compacted to ≥ 95 % MDD is usually 5–15 %.") },
      { k: "swl", lab: L("Kembang asli → lepas", "Swell bank → loose"), u: "%", lo: 0, hi: 100, help: L("Lempung 20–40 %, pasir/kerikil 10–15 %, batu 50–70 %. Dipakai untuk volume angkut truk.", "Clay 20–40 %, sand/gravel 10–15 %, rock 50–70 %. Used for truck haul volume.") },
      { k: "use", lab: L("Hasil galian layak untuk timbunan", "Cut suitable for fill"), u: "%", lo: 0, hi: 100 },
    ] },
    { id: "haul", icon: "ruler", t: L("Angkut, pemadatan & potongan", "Haul, compaction & sections"), fields: [
      { k: "truck", lab: L("Kapasitas bak truk (lepas)", "Truck body capacity (loose)"), u: "m³", lo: 1, hi: 40 },
      { k: "lift", lab: L("Tebal lapis padat", "Compacted lift thickness"), u: "m", lo: 0.1, hi: 0.6 },
      { k: "comp", lab: L("Pemadatan timbunan (% kepadatan kering maks.)", "Fill compaction (% max. dry density)"), u: "%", lo: 85, hi: 105, help: L("Proctor standar SNI 1742:2008; dicek terhadap nilai RTS bila ditetapkan.", "Standard Proctor SNI 1742:2008; checked against the RTS value when pinned.") },
      { k: "aTest", lab: L("Luas per satu uji kepadatan per lapis", "Area per density test per lift"), u: "m²", lo: 50, hi: 10000, help: L("Sesuaikan dengan spesifikasi proyek (uji konus pasir SNI 2828:2011).", "Match the project specification (sand cone test SNI 2828:2011).") },
      { k: "smin", lab: L("Kemiringan platform minimum (drainase)", "Minimum platform slope (drainage)"), u: "%", lo: 0, hi: 5 },
      { k: "secJ", type: "sel", lab: L("Potongan A–A (memanjang x) di", "Section A–A (along x) at"), opts: optY },
      { k: "secI", type: "sel", lab: L("Potongan B–B (melintang y) di", "Section B–B (along y) at"), opts: optX },
    ] },
  ]
}

// ---------------------------------------------------------------- hasil
export function run(s) {
  const { R, secJ, secI } = compute(s), I = R.I, P0 = (m) => palette(m)
  const checks = [], tables = [], steps = [], notes = [], drawings = [], kv = [], metrics = []
  let fg = 0
  const cap = (t) => `${L("Gambar", "Figure")} ${++fg} — ${t}`
  const vf = (v) => nf(v, 1), xy = (i, j) => `(${nf(Ld(i * I.dx), 1)}; ${nf(Ld(j * I.dy), 1)})`

  // pemeriksaan
  if (s.smin > 0) checks.push(chk(L("Drainase", "Drainage"), L("Kemiringan platform √(Sx² + Sy²) ≥ minimum", "Platform slope √(Sx² + Sy²) ≥ minimum"), L("praktik desain", "design practice"), R.slope, s.smin, "%", { mode: "ge", d: 2, note: R.slope < s.smin ? L("Beri kemiringan agar air hujan mengalir ke saluran tepi.", "Add a fall so rain drains to the edge ditch.") : "" }))
  if (R.bc > 0.01) checks.push(chk(L("Lereng", "Slopes"), L(`Lereng galian landai: m ≥ ${nf(MC_MIN, 1)} (1 V : m H)`, `Cut slope flat enough: m ≥ ${nf(MC_MIN, 1)} (1 V : m H)`), L("praktik desain (tanpa analisis stabilitas)", "design practice (no stability analysis)"), I.mc, MC_MIN, "", { mode: "ge", d: 2, note: I.mc < MC_MIN ? L("Lebih curam hanya untuk batuan/tanah sangat kaku dengan analisis stabilitas.", "Steeper only for rock / very stiff soil with a stability analysis.") : "" }))
  if (R.bf > 0.01) checks.push(chk(L("Lereng", "Slopes"), L(`Lereng timbunan landai: m ≥ ${nf(MF_MIN, 1)} (1 V : m H)`, `Fill slope flat enough: m ≥ ${nf(MF_MIN, 1)} (1 V : m H)`), L("praktik desain (tanpa analisis stabilitas)", "design practice (no stability analysis)"), I.mf, MF_MIN, "", { mode: "ge", d: 2 }))
  if (R.bc > 0.01 || R.bf > 0.01) checks.push(chk(L("Lereng", "Slopes"), L(`Tinggi lereng tepi ≤ ${BH_MAX} m (lebih tinggi: analisis stabilitas / berm)`, `Edge slope height ≤ ${BH_MAX} m (higher: stability analysis / bench)`), L("praktik desain", "design practice"), Math.max(R.bc, R.bf), BH_MAX, "m", { d: 2, info: true }))
  if (s.chkF) checks.push(chk(L("Banjir", "Flood"), L("FGL terendah ≥ HFL + jagaan", "Lowest FGL ≥ HFL + freeboard"), L("kriteria proyek", "project criteria"), R.fMin, s.hfl + s.fb, "m", { mode: "ge", d: 2, note: R.fMin < s.hfl + s.fb ? L("Naikkan elevasi rencana atau beri tanggul/saluran.", "Raise the design level or add a bund/ditch.") : "" }))

  // metrik
  const imLo = R.lo(R.Bimp), exLo = R.lo(R.Bexp)
  metrics.push({ lab: L("Galian (asli)", "Cut (bank)"), val: R.VcT, d: 1, unit: "m³" }, { lab: L("Timbunan (padat)", "Fill (compacted)"), val: R.VfT, d: 1, unit: "m³" },
    { lab: L("Kebutuhan timbunan (asli)", "Fill requirement (bank)"), val: R.Bf, d: 1, unit: "m³" }, { lab: L("Impor (lepas)", "Import (loose)"), val: imLo, d: 1, unit: "m³" },
    { lab: L("Buang (lepas)", "Disposal (loose)"), val: exLo, d: 1, unit: "m³" }, { lab: L("Ritase truk", "Truck trips"), val: R.tr.imp + R.tr.exp, d: 0, unit: L("rit", "trips") },
    { lab: L("FGL tengah", "FGL centre"), val: Ld(R.z0), d: 3, unit: uM() }, { lab: L("Luas platform", "Pad area"), val: R.Aplat, d: 0, unit: "m²" })

  // ringkasan masukan
  kv.push({ title: L("Grid & platform", "Grid & pad"), rows: [
    [L("Titik grid", "Grid nodes"), `${I.nx} × ${I.ny} = ${I.nx * I.ny}`], ["dx", Ld(I.dx), uM(), 2], ["dy", Ld(I.dy), uM(), 2],
    [L("Ukuran platform", "Pad size"), `${nf(Ld(R.Lx), 2)} × ${nf(Ld(R.Ly), 2)} ${uM()}`], [L("Luas platform", "Pad area"), R.Aplat, "m²", 1],
    [L("Elevasi tanah asli", "Existing elevation"), `${nf(Ld(R.eMin), 2)} … ${nf(Ld(R.eMax), 2)} ${uM()}`],
    [L("Elevasi rencana", "Design level"), s.mode === "bal" ? L("seimbang (dihitung)", "balanced (computed)") : L("manual", "manual")],
    [L("FGL tengah", "FGL centre"), Ld(R.z0), uM(), 3], ["Sx", I.Sx, "%", 2], ["Sy", I.Sy, "%", 2],
    [L("FGL terendah … tertinggi", "FGL lowest … highest"), `${nf(Ld(R.fMin), 2)} … ${nf(Ld(R.fMax), 2)} ${uM()}`],
    [L("Lapis permukaan", "Surfacing"), Ld(I.tSurf), uM(), 2]] },
  { title: L("Tanah & faktor", "Soil & factors"), rows: [
    [L("Kupas tanah pucuk", "Topsoil strip"), Ld(I.tTop), uM(), 2], [L("Lereng galian 1 : m", "Cut slope 1 : m"), I.mc, "", 2], [L("Lereng timbunan 1 : m", "Fill slope 1 : m"), I.mf, "", 2],
    [L("Susut asli → padat", "Shrink bank → compacted"), I.shr, "%", 1], [L("Kembang asli → lepas", "Swell bank → loose"), I.swl, "%", 1], [L("Galian layak timbunan", "Cut suitable for fill"), I.use, "%", 0],
    [L("Truk (lepas)", "Truck (loose)"), s.truck, "m³", 1], [L("Tebal lapis padat", "Compacted lift"), Ld(R.lift), uM(), 2]] })

  // tabel neraca
  tables.push({ title: L("Neraca volume pekerjaan tanah", "Earthwork volume balance"), cols: [L("Uraian", "Item"), L("Kondisi", "State"), L("Volume (m³)", "Volume (m³)"), L("Keterangan", "Notes")],
    rows: [
      [L("Kupas tanah pucuk", "Topsoil strip"), L("asli", "bank"), R.VTop, L(`(luas platform + kaki lereng ${nf(R.Abat, 0)} m²) × ${nf(I.tTop, 2)} m`, `(pad area + slope footprint ${nf(R.Abat, 0)} m²) × ${nf(I.tTop, 2)} m`)],
      [L("Galian platform", "Pad cut"), L("asli", "bank"), R.Vc, L(`${R.kinds.c} sel galian, ${R.kinds.m} sel transisi`, `${R.kinds.c} cut cells, ${R.kinds.m} transition cells`)],
      [L("Galian lereng tepi", "Edge slope cut"), L("asli", "bank"), R.Vbc, `1:${nf(I.mc, 2)}`],
      { cells: [L("Total galian", "Total cut"), L("asli", "bank"), R.VcT, ""], cls: "tot" },
      [L("Timbunan platform", "Pad fill"), L("padat", "compacted"), R.Vf, L(`${R.kinds.f} sel timbunan, ${R.kinds.m} sel transisi`, `${R.kinds.f} fill cells, ${R.kinds.m} transition cells`)],
      [L("Timbunan lereng tepi", "Edge slope fill"), L("padat", "compacted"), R.Vbf, `1:${nf(I.mf, 2)}`],
      { cells: [L("Total timbunan", "Total fill"), L("padat", "compacted"), R.VfT, ""], cls: "tot" },
      [L("Kebutuhan tanah timbun", "Fill soil required"), L("asli", "bank"), R.Bf, L(`padat ÷ (1 − ${nf(I.shr, 0)} %)`, `compacted ÷ (1 − ${nf(I.shr, 0)} %)`)],
      [L("Galian layak dipakai", "Usable cut"), L("asli", "bank"), R.Bu, `${nf(I.use, 0)} % × ${L("total galian", "total cut")}`],
      [L("Galian dipakai untuk timbunan", "Cut reused as fill"), L("asli", "bank"), R.Bused, L("min(layak, kebutuhan)", "min(usable, required)")],
      { cells: [L("Impor tanah timbun", "Imported fill"), L("asli", "bank"), R.Bimp, L(`lepas ${vf(imLo)} m³ · ${R.tr.imp} rit`, `loose ${vf(imLo)} m³ · ${R.tr.imp} trips`)], cls: R.Bimp > 0.05 ? "tot" : "" },
      { cells: [L("Buang hasil galian", "Surplus cut to disposal"), L("asli", "bank"), R.Bexp, L(`lepas ${vf(exLo)} m³ · ${R.tr.exp} rit`, `loose ${vf(exLo)} m³ · ${R.tr.exp} trips`)], cls: R.Bexp > 0.05 ? "tot" : "" },
      [L("Lapis permukaan (agregat)", "Surfacing (aggregate)"), L("padat", "compacted"), R.Vsurf, `${nf(R.Aplat, 0)} m² × ${nf(I.tSurf, 2)} m`],
    ], dec: [null, null, 1, null], align: ["l", "l", "r", "l"],
    note: L("Asli (bank) = volume di tempat sebelum digali; padat = setelah dipadatkan; lepas = di bak truk. Lepas = asli × (1 + kembang).", "Bank = in-place volume before digging; compacted = after compaction; loose = in the truck body. Loose = bank × (1 + swell).") })
  tables.push({ title: L("Angkutan & pemadatan", "Haulage & compaction"), cols: [L("Uraian", "Item"), L("Jumlah", "Quantity"), L("Satuan", "Unit")],
    rows: [
      [L("Ritase impor tanah timbun", "Imported fill trips"), R.tr.imp, L("rit", "trips")], [L("Ritase buang hasil galian", "Disposal trips"), R.tr.exp, L("rit", "trips")],
      [L("Ritase angkut dalam lokasi (galian → timbunan)", "On-site haul trips (cut → fill)"), R.tr.int, L("rit", "trips")], [L("Ritase tanah pucuk (bila dibuang)", "Topsoil trips (if hauled away)"), R.tr.top, L("rit", "trips")],
      [L("Timbunan terdalam", "Deepest fill"), Ld(Math.max(0, -R.hMin)), uM()], [L("Jumlah lapis padat", "Compacted lifts"), R.nLay, L("lapis", "lifts")],
      [L("Uji kepadatan lapangan", "Field density tests"), R.nTest, L("titik", "tests")],
    ], dec: [null, 0, null], align: ["l", "r", "l"],
    note: L(`Lapis ke-k diuji pada luas timbunan yang lebih tebal dari (k − 1) × ${nf(R.lift, 2)} m; satu uji per ${nf(s.aTest, 0)} m² per lapis.`, `Lift k is tested over the fill area thicker than (k − 1) × ${nf(R.lift, 2)} m; one test per ${nf(s.aTest, 0)} m² per lift.`) })
  // per jalur x
  let cum = 0
  const strip = R.colC.map((c, i) => { const net = c * R.us * (1 - R.sh) - R.colF[i]; cum += net; return [`${nf(Ld(i * I.dx), 1)} – ${nf(Ld((i + 1) * I.dx), 1)}`, c, R.colF[i], net, cum] })
  tables.push({ title: L("Volume per jalur sepanjang x (tanpa lereng tepi)", "Volume per strip along x (edge slopes excluded)"), cols: [`x (${uM()})`, L("Galian asli (m³)", "Cut bank (m³)"), L("Timbunan padat (m³)", "Fill compacted (m³)"), L("Bersih ekuiv. padat (m³)", "Net compacted eq. (m³)"), L("Kumulatif (m³)", "Cumulative (m³)")],
    rows: strip, dec: [null, 1, 1, 1, 1], align: ["l", "r", "r", "r", "r"], note: L("Bersih = galian × layak × (1 − susut) − timbunan. Kumulatif positif = kelebihan galian bergerak ke +x.", "Net = cut × usable × (1 − shrink) − fill. A positive cumulative = surplus cut moving toward +x.") })
  if (I.nx * I.ny <= 120) {
    const rows = []
    for (let j = 0; j < I.ny; j++) for (let i = 0; i < I.nx; i++) rows.push([nf(Ld(i * I.dx), 1), nf(Ld(j * I.dy), 1), Ld(I.zg[j][i]), Ld(R.s[j][i]), Ld(R.f[j][i]), Ld(R.g[j][i]), Ld(R.h[j][i])])
    tables.push({ title: L("Elevasi titik grid", "Grid node levels"), cols: [`x (${uM()})`, `y (${uM()})`, `${L("Tanah asli", "Existing")} (${uM()})`, `${L("Setelah kupas", "Stripped")} (${uM()})`, `FGL (${uM()})`, `${L("Formasi", "Formation")} (${uM()})`, `${L("h (+ galian)", "h (+ cut)")} (${uM()})`],
      rows, dec: [null, null, 3, 3, 3, 3, 3], align: ["r", "r", "r", "r", "r", "r", "r"] })
  }

  // langkah
  const c1 = R.cells.find((c) => c.kind === "c") || R.cells[0], cm = R.cells.find((c) => c.kind === "m")
  const hs = (c) => c.hs.map((v) => nf(v, 3)).join("; ")
  steps.push({ h: L("Muka rencana, formasi & kedalaman di titik", "Design level, formation & depth at a node"), rows: [
    ["FGL", "z0 + Sx·(x − xc) + Sy·(y − yc)", `${nf(R.z0, 3)} + ${nf(I.Sx / 100, 4)}·(0 − ${nf(R.xc, 2)}) + ${nf(I.Sy / 100, 4)}·(0 − ${nf(R.yc, 2)})`, `${nf(R.f[0][0], 3)} m`],
    [L("Formasi", "Formation"), "g = FGL − t_permukaan", `${nf(R.f[0][0], 3)} − ${nf(I.tSurf, 2)}`, `${nf(R.g[0][0], 3)} m`],
    [L("Setelah kupas", "Stripped"), "s = e − t_pucuk", `${nf(I.zg[0][0], 3)} − ${nf(I.tTop, 2)}`, `${nf(R.s[0][0], 3)} m`],
    [L("Kedalaman", "Depth"), "h = s − g", `${nf(R.s[0][0], 3)} − ${nf(R.g[0][0], 3)}`, `${nf(R.h[0][0], 3)} m`],
  ] })
  const cellRows = [[L("Luas sel", "Cell area"), "A = dx·dy", `${nf(I.dx, 2)}·${nf(I.dy, 2)}`, `${nf(R.A, 2)} m²`]]
  if (c1 && c1.kind === "c") cellRows.push([`${L("Sel galian", "Cut cell")} ${xy(c1.i, c1.j)}`, "V = A·Σh/4", `${nf(R.A, 1)}·(${hs(c1)})/4`, `${nf(c1.c, 2)} m³`])
  if (cm) {
    const sp = cm.hs.reduce((a, v) => a + Math.max(0, v), 0), sn = cm.hs.reduce((a, v) => a + Math.max(0, -v), 0), cv = cellVol(cm.hs, R.A)
    cellRows.push([`${L("Sel transisi", "Transition cell")} ${xy(cm.i, cm.j)}`, "Vc = A·(Σh⁺)²/(4·Σ|h|)", `${nf(R.A, 1)}·${nf(sp, 3)}²/(4·${nf(sp + sn, 3)})`, `${nf(cv.c, 2)} m³`],
      ["", "Vf = A·(Σh⁻)²/(4·Σ|h|)", `${nf(R.A, 1)}·${nf(sn, 3)}²/(4·${nf(sp + sn, 3)})`, `${nf(cv.f, 2)} m³`])
  }
  cellRows.push([L("Lereng tepi", "Edge slopes"), "½·m·∫h² dl + π·m²·|h|³/12 (4 sudut)", `${L("keliling", "perimeter")} ${nf(2 * (R.Lx + R.Ly), 1)} m`, `${nf(R.Vbc, 1)} / ${nf(R.Vbf, 1)} m³`])
  steps.push({ h: L("Volume sel & lereng", "Cell & slope volumes"), rows: cellRows })
  const balRows = [
    [L("Kebutuhan asli", "Bank required"), "Vf / (1 − susut)", `${nf(R.VfT, 1)} / (1 − ${nf(R.sh, 2)})`, `${nf(R.Bf, 1)} m³`],
    [L("Galian layak", "Usable cut"), "Vc · layak", `${nf(R.VcT, 1)} · ${nf(R.us, 2)}`, `${nf(R.Bu, 1)} m³`],
    [L("Impor (asli)", "Import (bank)"), L("maks(0; kebutuhan − layak)", "max(0; required − usable)"), `${nf(R.Bf, 1)} − ${nf(R.Bused, 1)}`, `${nf(R.Bimp, 1)} m³`],
    [L("Buang (asli)", "Disposal (bank)"), "Vc − dipakai", `${nf(R.VcT, 1)} − ${nf(R.Bused, 1)}`, `${nf(R.Bexp, 1)} m³`],
    [L("Ritase", "Trips"), "⌈asli·(1 + kembang) / kapasitas⌉", `${nf(R.Bimp + R.Bexp, 1)}·${nf(1 + R.sw, 2)} / ${nf(s.truck, 1)}`, `${R.tr.imp + R.tr.exp} ${L("rit", "trips")}`],
  ]
  if (R.bal) balRows.push([L("Elevasi seimbang", "Balanced level"), L("layak·Vc(z0) = Vf(z0)/(1 − susut), bagi dua", "usable·Vc(z0) = Vf(z0)/(1 − shrink), bisection"), L("termasuk lereng tepi", "includes edge slopes"), `z0 = ${nf(R.z0, 3)} m`])
  steps.push({ h: L("Neraca, impor/buang & ritase", "Balance, import/disposal & trips"), rows: balRows })

  // catatan
  notes.push(L("Metode grid persegi panjang: elevasi diinterpolasi linear antar titik; sel transisi (sebagian galian, sebagian timbunan) dihitung dengan rumus Vc = A·(Σh⁺)²/(4·Σ|h|). Ketelitian bertambah dengan grid yang lebih rapat (≤ 10 m untuk medan bergelombang).", "Rectangular grid method: levels interpolate linearly between nodes; transition cells (part cut, part fill) use Vc = A·(Σh⁺)²/(4·Σ|h|). Accuracy improves with a denser grid (≤ 10 m on rolling ground)."),
    L("Lereng tepi dihitung dengan tanah di luar grid dianggap rata setinggi titik tepi; tanah pucuk juga dikupas di bawah kaki lereng. Galian diukur dari muka setelah kupas sampai muka formasi (FGL − lapis permukaan).", "Edge slopes assume the ground outside the grid is level with the edge node; topsoil is also stripped under the slope footprint. Cut is measured from the stripped surface down to formation (FGL − surfacing)."),
    L(`Timbunan dipadatkan berlapis ≥ ${nf(s.comp ?? 95, 0)} % kepadatan kering maksimum uji Proctor standar (SNI 1742:2008), kecuali spesifikasi menetapkan lain; kepadatan lapangan diuji dengan konus pasir (SNI 2828:2011). Tanah pucuk, organik, dan lempung ekspansif tidak dipakai sebagai timbunan.`, `Fill is compacted in lifts to ≥ ${nf(s.comp ?? 95, 0)} % of standard Proctor maximum dry density (SNI 1742:2008) unless the specification says otherwise; field density by sand cone (SNI 2828:2011). Topsoil, organic soil and expansive clay are not used as fill.`))
  if (R.bal && !R.bal.ok) notes.push(L("Elevasi seimbang tidak ditemukan dalam ±15 m dari tanah asli (mis. galian layak 0 %); dipakai batas rentang.", "No balanced level within ±15 m of existing ground (e.g. 0 % usable cut); the range limit is used."))
  if (Math.max(R.bc, R.bf) > BH_MAX) notes.push(L(`Lereng tepi setinggi ${nf(Math.max(R.bc, R.bf), 2)} m > ${BH_MAX} m: perlu analisis stabilitas lereng, berm, atau dinding penahan.`, `Edge slope ${nf(Math.max(R.bc, R.bf), 2)} m high > ${BH_MAX} m: needs a slope stability analysis, a bench or a retaining wall.`))

  // gambar
  const o = { secJ, secI }
  drawings.push({ make: (m) => D.planMap(R, P0(m), o), cap: cap(L("Peta galian/timbunan dengan garis nol dan garis potongan", "Cut/fill map with zero line and section lines")) })
  drawings.push({ make: (m) => D.sections(R, P0(m), o), cap: cap(L("Potongan A–A dan B–B: tanah asli, muka rencana, galian, timbunan, lereng tepi", "Sections A–A and B–B: existing ground, finished level, cut, fill, edge slopes")) })
  drawings.push({ make: (m) => D.volBars(R, P0(m)), cap: cap(L("Neraca volume", "Volume balance")) })
  drawings.push({ make: (m) => D.massChart(R, P0(m)), cap: cap(L("Kurva angkut massa sepanjang x", "Mass haul along x")) })
  drawings.push(fig3d(() => D.earth3d(R), cap(L("Model 3D: tanah asli, platform rencana berwarna galian/timbunan, lereng tepi", "3D model: existing ground, design platform coloured by cut/fill, edge slopes")), { id: "gl3d", tab: "3D" }))

  // MTO
  const mto = mtoBag()
  mto.add("earth", L("Kupas & buang tanah pucuk", "Strip & remove topsoil"), `${nf(I.tTop, 2)} m`, R.VTop, "m³", { wk: "e" })
  mto.add("earth", L("Galian tanah", "Excavation"), L("platform + lereng tepi (asli)", "pad + edge slopes (bank)"), R.VcT, "m³", { wk: "e" })
  const fillOwn = Math.min(R.VfT, R.Bused * (1 - R.sh))
  mto.add("earth", L("Timbunan dipadatkan dari hasil galian", "Compacted fill from cut"), L("padat", "compacted"), fillOwn, "m³", { wk: "e" })
  mto.add("earth", L("Timbunan dipadatkan dari sumber luar", "Compacted fill from borrow"), L(`padat · impor lepas ${vf(imLo)} m³`, `compacted · import loose ${vf(imLo)} m³`), R.VfT - fillOwn, "m³", { wk: "e" })
  mto.add("earth", L("Buang hasil galian berlebih", "Dispose surplus cut"), L("lepas", "loose"), exLo, "m³", { wk: "e" })
  mto.add("earth", L("Lapis permukaan agregat", "Aggregate surfacing"), `${nf(I.tSurf, 2)} m · ${L("padat", "compacted")}`, R.Vsurf, "m³", { wk: "e" })

  const sub = `${I.nx}×${I.ny} ${L("titik", "nodes")} · ${nf(Ld(R.Lx), 1)}×${nf(Ld(R.Ly), 1)} ${uM()} · FGL ${nf(Ld(R.z0), 2)} · ${L("galian", "cut")} ${nf(R.VcT, 0)} · ${L("timbunan", "fill")} ${nf(R.VfT, 0)} m³`
  return { mto, title: L("Perhitungan Galian & Timbunan", "Cut & Fill Earthwork Calculation"), file: "Galian_Timbunan", sub, refs: codes, metrics, checks, kv, tables, notes, drawings, cases: {}, combos: [], steps, govTxt: L("Platform", "Pad") }
}
