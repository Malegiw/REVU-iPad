// Rincian kombinasi beban & kriteria penentu. Setiap pemeriksaan diberi jenis:
//  • ASD  — TAK TERFAKTOR (beban kerja/layan): daya dukung, stabilitas guling/geser, kapasitas tiang izin, penurunan, lendutan & drift
//  • LRFD — TERFAKTOR (beban ultimit/kuat): lentur, geser, pons, P–M, baja, las, baut
//  • none — TANPA KOMBINASI: geometri, detail, syarat minimum, frekuensi dinamis
// Kombinasi penentu dibaca dari kode kombinasi di catatan pemeriksaan (mis. "A4 +x", "U5 −x · K1"); bila tidak ada, jenis disimpulkan dari
// kelompok/teks pemeriksaan (selubung semua kombinasi jenis itu). Tabel rincian: tiap kombinasi dengan rumus, faktor D (+Ev), gaya resultan,
// jumlah pemeriksaan yang ditentukannya, UR maksimum dan pemeriksaan kritisnya; ★ menandai kombinasi penentu tiap jenis.
import { L, nf, toDisp, uName, govern } from "./core.js"

export const KIND = () => ({ ASD: L("Tak terfaktor (ASD / layan)", "Unfactored (ASD / service)"), LRFD: L("Terfaktor (LRFD / kuat)", "Factored (LRFD / strength)"), none: L("Tanpa kombinasi (geometri, syarat, dinamis)", "No combination (geometry, detailing, dynamics)") })
export const KSHORT = () => ({ ASD: L("Tak terfaktor", "Unfactored"), LRFD: L("Terfaktor", "Factored"), none: L("Syarat", "Rule") })
export const KDESC = () => ({ ASD: L("beban kerja: daya dukung, stabilitas, kapasitas tiang izin, penurunan, lendutan", "working loads: bearing, stability, allowable pile capacity, settlement, deflection"),
  LRFD: L("beban ultimit: kekuatan beton, baja, las & baut", "ultimate loads: concrete, steel, weld & bolt strength"), none: L("geometri, detail, syarat minimum, dinamis", "geometry, detailing, minimum rules, dynamics") })
const urOf = (c) => (isFinite(c.ur) ? c.ur : 99)
const isAl = (ch) => /[A-Za-z0-9]/.test(ch || " ")
// kode kombinasi terpanjang yang muncul utuh di teks catatan
export function comboIn(note, ids) {
  for (const id of ids) { let i = note.indexOf(id); while (i >= 0) { if (!isAl(note[i - 1]) && !isAl(note[i + id.length])) return id; i = note.indexOf(id, i + 1) } }
  return null
}
export function tagChecks(out) {
  const combos = out.combos || [], byId = new Map(combos.map((c) => [c.id, c])), ids = [...byId.keys()].sort((a, b) => b.length - a.length)
  const a1 = combos.find((c) => c.base === "A1")
  for (const c of out.checks || []) {
    if (c.kind) continue
    const id = comboIn(String(c.note || ""), ids)
    if (id) { c.kind = byId.get(id).kind; c.combo = id; continue }
    const tx = `${c.grp} ${c.item}`
    if (/penurunan|settlement/i.test(tx)) { c.kind = "ASD"; if (a1) c.combo = a1.id; else c.env = true; continue }
    if (c.mode === "ge" || c.mode === "bool") { c.kind = "none"; continue }
    if (/layan|service/i.test(c.item)) { c.kind = "ASD"; c.env = true; continue }
    if (/LRFD/.test(c.grp)) { c.kind = "LRFD"; c.env = true; continue }
    if (/ASD|API 650/.test(c.grp)) { c.kind = "ASD"; c.env = true; continue }
    c.kind = "none"
  }
  return out
}
// penentu per jenis: { ASD: { n, bad, g, cb }, LRFD: …, none: … }
export function governBy(checks, combos = []) {
  const byId = new Map(combos.map((c) => [c.id, c])), o = {}
  for (const k of ["ASD", "LRFD", "none"]) {
    const cs = checks.filter((c) => c.kind === k), real = cs.filter((c) => !c.info), g = govern(cs)
    o[k] = { n: real.length, bad: real.filter((c) => !c.ok).length, g, cb: g && g.combo ? byId.get(g.combo) : null }
  }
  return o
}
// teks kombinasi sebuah pemeriksaan: "A4 +x (D + Do + 0,6W)" / "selubung LRFD" / ""
export function comboTxt(c, combos = [], withF = true) {
  if (c.combo) { const cb = combos.find((x) => x.id === c.combo); return `${c.combo}${withF && cb ? ` (${cb.formula})` : ""}` }
  if (c.env) return L(`selubung ${c.kind === "ASD" ? "tak terfaktor" : "terfaktor"}`, `${c.kind === "ASD" ? "unfactored" : "factored"} envelope`)
  return ""
}
export function kindNote(c) {
  const parts = [KSHORT()[c.kind || "none"]]
  if (c.combo) parts.push(c.combo); else if (c.env) parts.push(L("selubung", "envelope"))
  let rest = String(c.note || "")
  if (c.combo && rest.startsWith(c.combo)) rest = rest.slice(c.combo.length).replace(/^\s*·?\s*/, "")
  if (rest) parts.push(rest)
  return parts.join(" · ")
}
// baris ringkasan penentu (laporan & status)
export function govLines(out) {
  const G = governBy(out.checks || [], out.combos || []), K = KIND(), lines = []
  for (const k of ["ASD", "LRFD"]) {
    const x = G[k]; if (!x.g) continue
    lines.push(`${K[k]}: ${x.g.item} — UR ${isFinite(x.g.ur) ? nf(x.g.ur, 3) : "∞"}${comboTxt(x.g, out.combos) ? " · " + L("kombinasi", "combination") + " " + comboTxt(x.g, out.combos) : ""} · ${x.n - x.bad}/${x.n} OK`)
  }
  if (G.none.g) lines.push(`${K.none}: ${G.none.g.item} — UR ${isFinite(G.none.g.ur) ? nf(G.none.g.ur, 3) : "∞"} · ${G.none.n - G.none.bad}/${G.none.n} OK`)
  return lines
}
// tampilan gaya per kombinasi: out.cmbView { cols, units, f(vec) } atau out.nSup tumpuan × [P, Vx, Vy, Mx, My]
function forceView(out) {
  if (out.cmbView) return out.cmbView
  const n = out.nSup
  if (!n) return null
  return { cols: ["ΣP", "ΣVx", "ΣVy", n > 1 ? L("Mx maks", "Mx max") : "Mx", n > 1 ? L("My maks", "My max") : "My"], units: ["F", "F", "F", "M", "M"],
    f: (v) => { let P = 0, Vx = 0, Vy = 0, Mx = 0, My = 0; for (let i = 0; i < n; i++) { P += v[5 * i]; Vx += v[5 * i + 1]; Vy += v[5 * i + 2]; if (Math.abs(v[5 * i + 3]) > Math.abs(Mx)) Mx = v[5 * i + 3]; if (Math.abs(v[5 * i + 4]) > Math.abs(My)) My = v[5 * i + 4] } return [P, Vx, Vy, Mx, My] } }
}
// tabel: ringkasan kriteria penentu + rincian kombinasi tak terfaktor & terfaktor
export function comboTables(out) {
  const combos = out.combos || [], checks = out.checks || []
  if (!combos.length || !checks.length) return []
  const G = governBy(checks, combos), K = KIND(), D = KDESC(), view = forceView(out), tabs = []
  tabs.push({ cmb: true, title: L("Ringkasan kriteria penentu (tak terfaktor vs terfaktor)", "Governing criteria summary (unfactored vs factored)"),
    cols: [L("Jenis kriteria", "Criteria type"), L("Pemeriksaan OK", "Checks OK"), L("Menentukan", "Governing"), "UR", L("Kombinasi", "Combination"), L("Rumus kombinasi", "Combination formula")],
    rows: ["ASD", "LRFD", "none"].filter((k) => G[k].n).map((k) => { const x = G[k]; return { cells: [`${K[k]} — ${D[k]}`, `${x.n - x.bad}/${x.n}`, x.g ? x.g.item : "–", x.g ? x.g.ur : "–", x.g ? (x.g.combo || (x.g.env ? L("selubung", "envelope") : "–")) : "–", x.cb ? `${x.cb.name}: ${x.cb.formula}` : "–"], cls: x.bad ? "bad" : "" } }),
    dec: [null, null, null, 3, null, null], align: ["l", "r", "l", "r", "l", "l"],
    note: L("ASD (tak terfaktor) dipakai untuk kriteria geoteknik & layan; LRFD (terfaktor) untuk kekuatan struktur. UR = demand/kapasitas (untuk syarat minimum: syarat/nilai).", "ASD (unfactored) is used for geotechnical & service criteria; LRFD (factored) for structural strength. UR = demand/capacity (for minimum rules: required/provided).") })
  for (const kind of ["ASD", "LRFD"]) {
    const cs = combos.filter((c) => c.kind === kind); if (!cs.length) continue
    const g = G[kind].g
    const rows = cs.map((c) => {
      const gov = checks.filter((k) => !k.info && k.combo === c.id), w = gov.reduce((a, b) => (!a || urOf(b) > urOf(a) ? b : a), null), isG = !!(g && g.combo === c.id)
      const f = view ? view.f(c.vec).map((x, j) => toDisp(view.units[j], x)) : []
      return { cells: [c.id + (isG ? " ★" : ""), c.name, c.formula, c.fD, ...f, gov.length || "–", w ? w.ur : "–", w ? w.item : "–"], cls: isG ? "gov" : w && w.ur > 1 ? "bad" : "" }
    })
    const fc = view ? view.cols.map((h, j) => `${h} (${uName(view.units[j])})`) : []
    tabs.push({ cmb: true, kind, title: kind === "ASD" ? L("Kombinasi TAK TERFAKTOR (ASD / layan) — gaya & pemeriksaan yang ditentukan", "UNFACTORED combinations (ASD / service) — forces & checks governed") : L("Kombinasi TERFAKTOR (LRFD / kuat) — gaya & pemeriksaan yang ditentukan", "FACTORED combinations (LRFD / strength) — forces & checks governed"),
      cols: [L("Kode", "Code"), L("Kombinasi", "Combination"), L("Rumus", "Formula"), L("Faktor D (+Ev)", "D factor (+Ev)"), ...fc, L("Pemeriksaan ditentukan", "Checks governed"), L("UR maks", "Max UR"), L("Pemeriksaan kritis", "Critical check")],
      rows, dec: [null, null, null, 3, ...fc.map(() => 2), 0, 3, null], align: ["l", "l", "l", "r", ...fc.map(() => "r"), "r", "r", "l"],
      note: `${L("★ = kombinasi penentu kriteria", "★ = governing combination for")} ${kind === "ASD" ? L("tak terfaktor", "unfactored criteria") : L("terfaktor", "factored criteria")}${g ? ` (${g.item}, UR ${nf(g.ur, 3)})` : ""}. ${view ? (out.cmbNote || L("Gaya = beban kombinasi di dasar kolom/pedestal/kepala tiang (tanpa berat pondasi & urugan); P tekan +; momen maks dari tumpuan terbesar.", "Forces = combined loads at the column/pedestal/pile-head base (excluding foundation & backfill weight); P compression +; max moment over supports.")) : ""} ${L("Kombinasi tanpa pemeriksaan yang ditentukan tetap dihitung, tetapi tidak menentukan.", "Combinations governing no check are still analysed but do not govern.")}` })
  }
  return tabs
}
