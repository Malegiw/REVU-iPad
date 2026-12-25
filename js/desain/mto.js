// MTO (Material Take-Off) per perhitungan desain: volume beton, berat tulangan (ikut diameter), baja struktur & pelat, tiang (pipa / bor / helical),
// baut angkur, las, grout, lantai kerja, bekisting, galian & urugan. Kuantitas BERSIH dihitung dari geometri hasil desain; faktor susut/cadangan
// (% per jenis material, dapat diubah) ditambahkan saat ditampilkan & diekspor.
// Asumsi standar (ditulis di catatan MTO): selimut telapak/pile cap 75 mm, pedestal 50 mm; kait tulangan telapak 12db di tiap ujung; tulangan pedestal
// dari dasar telapak (kait 12db) sampai puncak pedestal − 50 mm; sengkang pedestal D10 @ min(16db; 48dt; sisi terkecil; 300 mm) dengan kait 135°;
// sambungan lewatan 40db tiap 12 m batang; lantai kerja 50 mm melebar 100 mm tiap sisi; galian tegak dengan ruang kerja 0,3 m tiap sisi.
import { L, nf } from "./core.js"
import { pedArea, chord } from "./footing.js"

export const RHO_ST = 7850                                                        // kg/m³
export const barKgM = (db) => RHO_ST * Math.PI / 4 * (db / 1000) ** 2              // kg/m tulangan / batang bulat
export const pipeKgM = (D, t) => RHO_ST * Math.PI * (D - t) * t * 1e-6             // kg/m pipa (D, t mm)
export const plateKg = (a, b, t) => RHO_ST * a * b * t * 1e-9                      // kg pelat (mm)
export const W0 = { c: 5, r: 7, s: 5, b: 0, w: 10, e: 0 }                          // % susut/cadangan: beton, tulangan, baja, baut, las, tanah
export const WK = { conc: "c", lean: "c", rebar: "r", steel: "s", pile: "s", bolt: "b", weld: "w", earth: "e", form: null, arch: null, mep: null, misc: null }
export const GRP = () => ({ conc: L("Beton struktur", "Structural concrete"), lean: L("Lantai kerja & grout", "Lean concrete & grout"), rebar: L("Tulangan", "Reinforcement"), form: L("Bekisting", "Formwork"),
  steel: L("Baja struktur & pelat", "Structural steel & plates"), pile: L("Tiang", "Piles"), bolt: L("Baut angkur", "Anchor bolts"), weld: L("Las", "Welding"), earth: L("Pekerjaan tanah", "Earthwork"), arch: L("Arsitektur & finishing", "Architectural & finishes"), mep: L("ME, plambing & proteksi kebakaran", "MEP, plumbing & fire protection"), misc: L("Lain-lain", "Miscellaneous") })
export const WLAB = () => ({ c: L("Beton & grout", "Concrete & grout"), r: L("Tulangan", "Reinforcement"), s: L("Baja & tiang baja", "Steel & steel piles"), b: L("Baut angkur", "Anchor bolts"), w: L("Las", "Welding"), e: L("Tanah (galian/urugan)", "Earthwork") })
export const OPT0 = { lean: 0.05, ws: 0.3, coverF: 0.075, coverP: 0.05, hook: 12, lap: 40, tie: 10 }

// ---------------------------------------------------------------- pengumpul item
// item: { grp, item, spec, n (jumlah buah, opsional), qty (bersih), unit, wk (kunci susut) }
export function mtoBag(opt = {}) {
  const items = [], notes = [], o = { ...OPT0, ...opt }
  const add = (grp, item, spec, qty, unit, x = {}) => { if (isFinite(qty) && qty > 1e-9) items.push({ grp, item, spec: spec || "", n: x.n ?? null, qty, unit, wk: x.wk !== undefined ? x.wk : WK[grp], db: x.db, tag: x.tag || (grp === "earth" ? "exc" : "") }) }
  return { items, notes, o, add }
}
const sfx = (lab) => (lab ? ` · ${lab}` : "")

// ---------------------------------------------------------------- geometri
export const polyPerim = (p) => p.reduce((a, [x1, y1], i) => { const [x2, y2] = p[(i + 1) % p.length]; return a + Math.hypot(x2 - x1, y2 - y1) }, 0)
const polyAreaAbs = (p) => Math.abs(p.reduce((a, [x1, y1], i) => { const [x2, y2] = p[(i + 1) % p.length]; return a + x1 * y2 - x2 * y1 }, 0) / 2)
// luas poligon cembung yang dilebarkan d tiap sisi (Minkowski): A + P·d + π·d²
export const offArea = (A, P, d) => A + P * d + Math.PI * d * d
export function pedPerim(p) { return p.shape === "oct" ? 8 * (Math.SQRT2 - 1) * p.bx : p.shape === "hex" ? 2 * Math.sqrt(3) * p.bx : p.shape === "circle" ? Math.PI * p.bx : 2 * (p.bx + (p.by ?? p.bx)) }

// panjang total satu lapis tulangan sejajar sumbu ax ("x" = batang searah x, berjarak s di arah y) pada poligon p (m), selimut c (m), kait h (m) tiap ujung
export function layerLen(p, ax, s, c, h) {
  const ys = p.map((q) => q[ax === "x" ? 1 : 0]), lo = Math.min(...ys) + c, hi = Math.max(...ys) - c
  if (!(s > 0) || hi < lo) return { n: 0, len: 0 }
  const n = Math.floor((hi - lo) / s + 1e-9) + 1, off = (hi - lo - (n - 1) * s) / 2
  let len = 0, cnt = 0
  for (let i = 0; i < n; i++) { const v = lo + off + i * s, ch = chord(p, ax === "x" ? "y" : "x", v) - 2 * c; if (ch > 0) { len += ch + 2 * h; cnt++ } }
  return { n: cnt, len }
}
// sambungan lewatan: 1 lewatan 40db tiap 12 m batang
export const lapAdd = (lenEach, db, o = OPT0) => Math.max(0, Math.ceil(lenEach / 12 - 1e-9) - 1) * o.lap * db / 1000

// ---------------------------------------------------------------- telapak / pile cap + pedestal (model & hasil analyzeFooting)
// f: { lab, fc, fy, nBars, dbP, count (model identik), bolts: { n (per pedestal), d, L (m), grade }, bp: { X, Y, t (mm), grout (mm) }, pile: P (pileMto), deepCap }
export function mtoFooting(bag, m, r, f = {}) {
  const o = bag.o, lab = f.lab || m.label || "", k = f.count || 1
  const poly = r.geo.poly, A = r.geo.A, Pm = polyPerim(poly), t = m.t, cap = Array.isArray(m.piles) && m.piles.length > 0
  const nmF = f.name || (cap ? L("Pile cap", "Pile cap") : L("Telapak", "Footing"))
  const dims = m.shape === "rect" ? `${nf(m.B, 2)} × ${nf(m.L ?? m.B, 2)} × ${nf(t, 2)} m` : `${m.shape === "circle" ? "Ø" : "F"} ${nf(m.B, 2)} × ${nf(t, 2)} m`
  bag.add("conc", `${nmF} fc' ${nf(f.fc, 0)} MPa${sfx(lab)}`, dims + (k > 1 ? ` · ×${k}` : ""), A * t * k, "m³", { n: k })
  const peds = (m.peds || []).filter((p) => p.h > 1e-6)
  if (peds.length) bag.add("conc", `${f.pedName || L("Pedestal", "Pedestal")} fc' ${nf(f.fc, 0)} MPa${sfx(lab)}`, peds.map((p) => `${p.shape === "rect" ? `${nf(p.bx, 2)} × ${nf(p.by ?? p.bx, 2)}` : `${p.shape === "circle" ? "Ø" : "F"} ${nf(p.bx, 2)}`} × h ${nf(p.h, 2)} m`).filter((v, i, a) => a.indexOf(v) === i).join(" ; ") + ` · ${peds.length * k} ${L("bh", "pcs")}`, peds.reduce((a, p) => a + pedArea(p) * p.h, 0) * k, "m³", { n: peds.length * k })
  bag.add("lean", `${L("Lantai kerja", "Lean concrete")} ${nf(o.lean * 1000, 0)} mm${sfx(lab)}`, L("melebar 100 mm tiap sisi", "100 mm wider each side"), offArea(A, Pm, 0.1) * o.lean * k, "m³", { wk: "c" })
  bag.add("form", `${L("Bekisting", "Formwork")} ${nmF.toLowerCase()} & ${L("pedestal", "pedestal")}${sfx(lab)}`, L("sisi tegak", "vertical faces"), (Pm * t + peds.reduce((a, p) => a + pedPerim(p) * p.h, 0)) * k, "m²")
  // tulangan telapak / cap (bawah & atas dua arah)
  const hk = (db) => o.hook * db / 1000
  for (const ax of ["x", "y"]) {
    const rr = r.reinf && r.reinf[ax]; if (!rr) continue
    for (const [lay, b] of [[L("bawah", "bottom"), rr.bot], [L("atas", "top"), rr.top]]) {
      if (!b) continue
      const q = layerLen(poly, ax, b.s / 1000, o.coverF, hk(b.db)), each = q.n ? q.len / q.n : 0, lenT = q.len + q.n * lapAdd(each, b.db, o)
      bag.add("rebar", `${L("Tulangan", "Bars")} ${nmF.toLowerCase()} ${lay} ${L("arah", "dir.")} ${ax.toUpperCase()} D${b.db}${sfx(lab)}`, `${b.txt} · ${q.n} ${L("btg", "bars")} × ${nf(each, 2)} m`, barKgM(b.db) * lenT * k, "kg", { n: q.n * k, db: b.db })
    }
  }
  // tulangan pedestal & sengkang
  peds.forEach((p, i) => {
    const pr = r.pedRes && r.pedRes[i], n = f.nBars ?? (pr && pr.bars ? pr.bars.length : 0), db = f.dbP || 16, dt = o.tie
    if (!(n > 0)) return
    const Lb = p.h + t - o.coverF - o.coverP + hk(db), sT = Math.min(16 * db, 48 * dt, Math.min(p.bx, p.by ?? p.bx) * 1000, 300)
    const inner = { ...p, bx: p.bx - 2 * o.coverP, by: (p.by ?? p.bx) - 2 * o.coverP }, Lt = pedPerim(inner) + 2 * Math.max(6 * dt, 75) / 1000, nt = Math.ceil(p.h * 1000 / sT - 1e-9) + 1
    const pl = peds.length > 1 ? ` #${i + 1}` : ""
    bag.add("rebar", `${L("Tulangan pedestal", "Pedestal bars")}${pl} D${db}${sfx(lab)}`, `${n} ${L("btg", "bars")} × ${nf(Lb, 2)} m`, barKgM(db) * n * Lb * k, "kg", { n: n * k, db })
    bag.add("rebar", `${L("Sengkang pedestal", "Pedestal ties")}${pl} D${dt}${sfx(lab)}`, `${nt} ${L("bh", "pcs")} @ ${nf(sT, 0)} mm × ${nf(Lt, 2)} m`, barKgM(dt) * nt * Lt * k, "kg", { n: nt * k, db: dt })
  })
  // baut angkur & grout
  if (f.bolts && f.bolts.n > 0 && peds.length) {
    const b = f.bolts, nb = b.n * peds.length * k
    bag.add("bolt", `${L("Baut angkur", "Anchor bolts")} M${b.d}${b.grade ? " " + b.grade : ""}${sfx(lab)}`, `${nb} set × ${nf(b.L, 2)} m (${L("+ mur, ring", "+ nuts, washers")})`, barKgM(b.d) * b.L * nb, "kg", { n: nb })
  }
  if (f.bp && peds.length) { const g = f.bp; bag.add("lean", `${L("Grout non-susut di bawah base plate", "Non-shrink grout under base plates")}${sfx(lab)}`, `(${nf(g.X + 50, 0)} × ${nf(g.Y + 50, 0)}) × ${nf(g.grout || 25, 0)} mm × ${peds.length * k}`, (g.X + 50) * (g.Y + 50) * (g.grout || 25) * 1e-9 * peds.length * k, "m³", { wk: "c" }) }
  // galian & urugan (galian tegak + ruang kerja)
  const Df = Math.max(m.Df ?? t, 0), dEx = Df + o.lean, Aex = offArea(A, Pm, o.ws)
  const Vex = Aex * dEx, below = A * Math.min(t, Df) + peds.reduce((a, p) => a + pedArea(p) * Math.max(0, Math.min(p.h, Df - t)), 0) + offArea(A, Pm, 0.1) * o.lean
  bag.add("earth", `${L("Galian tanah", "Excavation")}${sfx(lab)}`, `${L("kedalaman", "depth")} ${nf(dEx, 2)} m · ${L("ruang kerja", "working space")} ${nf(o.ws, 2)} m`, Vex * k, "m³")
  bag.add("earth", `${L("Urugan kembali dipadatkan", "Compacted backfill")}${sfx(lab)}`, L("galian − beton di bawah muka tanah", "excavation − concrete below grade"), Math.max(Vex - below, 0) * k, "m³", { tag: "fill" })
  if (cap && f.pile) pileMto(bag, f.pile, m.piles.length * k, lab)
}

// ---------------------------------------------------------------- tiang
// P: { kind: pipe|bored|helical, D, t (mm), L (m, panjang tiang), fc, nBars, db (tulangan bor), ds, ts (shaft helical, mm), helices [mm], tH (tebal helix, mm) }
export function pileMto(bag, P, n, lab = "", nm) {
  if (!(n > 0)) return
  const o = bag.o, ttl = nm || L("Tiang", "Pile")
  if (P.kind === "bored") {
    const D = P.D / 1000
    bag.add("pile", `${ttl} ${L("bor", "bored")} Ø${nf(P.D, 0)} fc' ${nf(P.fc || 30, 0)} MPa${sfx(lab)}`, `${n} × ${nf(P.L, 2)} m`, Math.PI / 4 * D * D * P.L * n, "m³", { n, wk: "c" })
    const db = P.db || 19, nb = P.nBars || 8, Lb = P.L + 40 * db / 1000, Lbt = Lb + lapAdd(Lb, db, o)
    bag.add("rebar", `${L("Tulangan memanjang tiang bor", "Bored pile longitudinal bars")} D${db}${sfx(lab)}`, `${nb} × ${n} ${L("btg", "bars")} × ${nf(Lbt, 2)} m`, barKgM(db) * nb * n * Lbt, "kg", { n: nb * n, db })
    const Dc = Math.max(D - 2 * 0.075, 0.1), sp = 0.15, Ls = P.L / sp * Math.hypot(Math.PI * Dc, sp)
    bag.add("rebar", `${L("Spiral tiang bor", "Bored pile spiral")} D10${sfx(lab)}`, `@150 mm · Ø${nf(Dc * 1000, 0)} mm`, barKgM(10) * Ls * n, "kg", { db: 10 })
    return
  }
  if (P.kind === "helical") {
    const kgS = pipeKgM(P.ds, P.ts) * P.L * n, tH = P.tH || 12.7
    bag.add("pile", `${ttl} helical — shaft Ø${nf(P.ds, 1)} × ${nf(P.ts, 2)} mm${sfx(lab)}`, `${n} × ${nf(P.L, 2)} m`, kgS, "kg", { n })
    const kgH = (P.helices || []).reduce((a, Dh) => a + RHO_ST * Math.PI / 4 * ((Dh / 1000) ** 2 - (P.ds / 1000) ** 2) * tH / 1000, 0) * n
    bag.add("pile", `${L("Pelat helix", "Helix plates")} t ${nf(tH, 1)} mm${sfx(lab)}`, `${(P.helices || []).join("/")} mm × ${n}`, kgH, "kg", { n: (P.helices || []).length * n })
    bag.add("misc", `${L("Panjang tiang total", "Total pile length")}${sfx(lab)}`, `${ttl} helical`, P.L * n, "m")
    return
  }
  bag.add("pile", `${ttl} ${L("pipa baja", "steel pipe")} Ø${nf(P.D, 1)} × ${nf(P.t, 2)} mm${sfx(lab)}`, `${n} × ${nf(P.L, 2)} m · ${nf(pipeKgM(P.D, P.t), 1)} kg/m`, pipeKgM(P.D, P.t) * P.L * n, "kg", { n })
  bag.add("misc", `${L("Panjang tiang total", "Total pile length")}${sfx(lab)}`, `${ttl} ${L("pipa", "pipe")} Ø${nf(P.D, 1)}`, P.L * n, "m")
}
// tiang dari masukan modul pondasi dalam bersama (deep.js: pk, pD, pt, pL, pfc, pn, pdb)
export const pileOf = (I) => (I.pk === "helical" ? { kind: "helical", ds: I.pD, ts: I.pt, L: I.pL, helices: Array.isArray(I.pHel) && I.pHel.length ? I.pHel : [300, 350, 400] }
  : { kind: I.pk === "bored" ? "bored" : "pipe", D: I.pD, t: I.pt, L: I.pL, fc: I.pfc, nBars: I.pn, db: I.pdb })

// ---------------------------------------------------------------- baja struktur (panjang × berat per meter) & luas cat
export function steelMember(bag, nm, spec, kgM, len, n, perim, lab) {
  bag.add("steel", `${nm}${sfx(lab)}`, `${spec} · ${n} × ${nf(len, 2)} m · ${nf(kgM, 1)} kg/m`, kgM * len * n, "kg", { n })
  if (perim > 0) bag.add("misc", `${L("Luas cat / coating", "Paint / coating area")} — ${nm.toLowerCase()}${sfx(lab)}`, L("keliling × panjang", "perimeter × length"), perim * len * n, "m²")
}
export function weldMto(bag, nm, Lw, w, n = 1) {
  if (!(Lw > 0) || !(n > 0)) return
  bag.add("weld", `${L("Las", "Weld")} ${nm}`, `${n} × ${nf(Lw, 0)} mm${w ? ` · ${L("las sudut", "fillet")} ${nf(w, 0)} mm` : " · CJP"}`, Lw * n / 1000, "m")
  if (w) bag.add("weld", `${L("Logam las", "Weld metal")} ${nm}`, `w²/2 · L · 7850`, Lw * n * w * w / 2 * 1e-9 * RHO_ST, "kg")
}

// ---------------------------------------------------------------- tabel: rincian (bersih, susut, total) & ringkasan per material
const UN = { "m³": 3, kg: 1, m: 2, "m²": 2 }
const TAGL = () => ({ exc: L("galian", "excavation"), fill: L("urugan kembali", "backfill") })
export function mtoTotals(items, W = W0) {
  const tot = {}
  for (const it of items) {
    const w = it.wk ? (W[it.wk] ?? W0[it.wk] ?? 0) : 0, gross = it.qty * (1 + w / 100), per = it.grp === "arch" || it.grp === "mep" ? (it.per ?? it.item) : "", key = `${it.grp}|${it.unit}|${it.tag || ""}|${per}`   // arsitektur: per item (luas dinding ≠ luas cat)
    if (!tot[key]) tot[key] = { grp: it.grp, unit: it.unit, tag: it.tag || "", item: per, net: 0, gross: 0 }
    tot[key].net += it.qty; tot[key].gross += gross
  }
  return Object.values(tot)
}
// tulangan per diameter (untuk pemesanan)
export function rebarByDia(items, W = W0) {
  const m = new Map()
  for (const it of items) if (it.grp === "rebar" && it.db) { const w = W.r ?? W0.r, o = m.get(it.db) || { db: it.db, net: 0, gross: 0 }; o.net += it.qty; o.gross += it.qty * (1 + w / 100); m.set(it.db, o) }
  return [...m.values()].sort((a, b) => a.db - b.db)
}
// nama baris ringkasan per material & kuncinya (dipakai juga untuk harga satuan)
const totSub = (x) => { const TL = TAGL(); return x.item ? x.item : x.tag ? TL[x.tag] : x.grp === "weld" ? (x.unit === "kg" ? L("logam las", "weld metal") : L("panjang", "length")) : x.grp === "misc" ? ({ "m²": L("luas cat / coating", "paint / coating area"), m: L("panjang (tiang / kawat)", "length (piles / wire)"), "m³": L("timbunan / kerikil", "fill / gravel"), set: L("perlengkapan", "fittings") })[x.unit] || "" : x.grp === "pile" && x.unit === "m³" ? L("beton tiang bor", "bored pile concrete") : "" }
export const totLabel = (x) => { const s = totSub(x); return `${GRP()[x.grp]}${s ? " — " + s : ""}` }
export const totKey = (x) => `${x.grp}|${x.unit}|${x.tag || ""}|${x.item || ""}`
export function mtoTables(mto, W = W0, ttl = "", C = null) {
  if (!mto || !mto.items || !mto.items.length) return []
  const G = GRP(), TL = TAGL(), order = Object.keys(G)
  const its = [...mto.items].sort((a, b) => order.indexOf(a.grp) - order.indexOf(b.grp))
  const det = { mto: true, title: `${L("MTO — rincian material", "MTO — material breakdown")}${ttl}`, cols: ["#", L("Kelompok", "Group"), L("Item", "Item"), L("Spesifikasi / rincian", "Specification / breakdown"), L("Bersih", "Net"), L("Satuan", "Unit"), L("Susut %", "Waste %"), L("Total", "Total")],
    rows: its.map((it, i) => { const w = it.wk ? (W[it.wk] ?? W0[it.wk] ?? 0) : 0; return [i + 1, G[it.grp], it.item, it.spec, +it.qty.toFixed(UN[it.unit] ?? 2), it.unit, w, +(it.qty * (1 + w / 100)).toFixed(UN[it.unit] ?? 2)] }),
    dec: [0, null, null, null, 2, null, 0, 2], align: ["r", "l", "l", "l", "r", "l", "r", "r"], note: mto.notes && mto.notes.length ? mto.notes.join(" ") : undefined }
  const tot = mtoTotals(its, W).sort((a, b) => order.indexOf(a.grp) - order.indexOf(b.grp)), dia = rebarByDia(its, W), rows = []
  for (const x of tot) {
    const sub = totSub(x)
    rows.push([totLabel(x), x.unit, +x.net.toFixed(UN[x.unit] ?? 2), +x.gross.toFixed(UN[x.unit] ?? 2)])
    if (x.grp === "rebar" && x.unit === "kg") dia.forEach((d) => rows.push([`   · D${d.db}`, "kg", +d.net.toFixed(1), +d.gross.toFixed(1)]))
  }
  const sum = { mto: true, title: `${L("MTO — ringkasan per material", "MTO — summary by material")}${ttl}`, cols: [L("Material", "Material"), L("Satuan", "Unit"), L("Bersih", "Net"), L("Total + susut", "Total + waste")], rows, dec: [null, null, 2, 2], align: ["l", "l", "r", "r"] }
  const ct = C ? costTable(mto, W, C, ttl) : null
  return ct ? [sum, ct, det] : [sum, det]
}

// ---------------------------------------------------------------- estimasi biaya (BOQ berharga)
// harga satuan diisi pengguna per material (kunci = totKey), tanpa harga bawaan; berlaku untuk semua modul & Laporan Proyek
// jumlah = volume total (+ susut) × harga satuan; overhead & keuntungan dan PPN dalam % dari jumlah
export const C0 = () => ({ cur: "Rp", r: {}, oh: 0, ppn: 0 })
export function costRows(mto, W = W0, C = null) {
  if (!mto || !mto.items || !mto.items.length || !C || !C.r) return null
  const order = Object.keys(GRP())
  const rows = mtoTotals(mto.items, W).sort((a, b) => order.indexOf(a.grp) - order.indexOf(b.grp))
    .map((x) => { const k = totKey(x), rate = Math.max(0, +C.r[k] || 0); return { k, lab: totLabel(x), unit: x.unit, qty: x.gross, rate, amt: rate * x.gross } })
  const priced = rows.filter((r) => r.rate > 0)
  if (!priced.length) return { rows, priced, missing: rows, sub: 0, oh: 0, ppn: 0, total: 0 }
  const sub = priced.reduce((a, r) => a + r.amt, 0), oh = sub * Math.max(0, +C.oh || 0) / 100, ppn = (sub + oh) * Math.max(0, +C.ppn || 0) / 100
  return { rows, priced, missing: rows.filter((r) => !(r.rate > 0)), sub, oh, ppn, total: sub + oh + ppn }
}
export function costTable(mto, W, C, ttl = "") {
  const cr = costRows(mto, W, C)
  if (!cr || !cr.priced.length) return null
  const cur = C.cur || "Rp", pc = (x) => String(+(+x).toFixed(2)).replace(".", L(",", "."))
  const rows = cr.priced.map((r) => [r.lab, r.unit, +r.qty.toFixed(UN[r.unit] ?? 2), r.rate, Math.round(r.amt)])
  rows.push({ cells: [L("Jumlah", "Subtotal"), "", "", "", Math.round(cr.sub)], cls: "tot" })
  if (+C.oh > 0) rows.push([`${L("Overhead & keuntungan", "Overhead & profit")} ${pc(C.oh)} %`, "", "", "", Math.round(cr.oh)])
  if (+C.ppn > 0) rows.push([`PPN ${pc(C.ppn)} %`, "", "", "", Math.round(cr.ppn)])
  rows.push({ cells: [L("TOTAL ESTIMASI", "ESTIMATE TOTAL"), "", "", "", Math.round(cr.total)], cls: "tot" })
  const miss = cr.missing.map((r) => r.lab)
  return { mto: true, cost: true, title: `${L("Estimasi biaya — BOQ berharga", "Cost estimate — priced BOQ")}${ttl}`,
    cols: [L("Pekerjaan / material", "Work / material"), L("Satuan", "Unit"), L("Volume (+ susut)", "Quantity (+ waste)"), `${L("Harga satuan", "Unit rate")} (${cur})`, `${L("Jumlah", "Amount")} (${cur})`],
    rows, dec: [null, null, 2, "g0", "g0"], align: ["l", "l", "r", "r", "r"],
    note: [L("Harga satuan dari isian pengguna (bukan harga resmi). Verifikasi dengan HSPK / harga kontrak proyek.", "Unit rates are user input (not official prices). Verify against the project's rate schedule / contract prices."),
      miss.length ? `${L("Belum berharga", "Not priced")}: ${miss.join("; ")}.` : ""].filter(Boolean).join(" ") }
}
// angka utama untuk kartu ringkasan: beton m³ (+ lantai kerja, tiang bor), tulangan kg, baja + tiang baja + baut kg, las m, galian m³
export function mtoKey(mto, W = W0) {
  const t = mtoTotals(mto.items, W), g = (grp, u, tag) => t.filter((x) => grp.includes(x.grp) && x.unit === u && (tag == null || x.tag === tag)).reduce((a, x) => a + x.gross, 0)
  return { conc: g(["conc", "lean", "pile"], "m³"), rebar: g(["rebar"], "kg"), steel: g(["steel", "pile", "bolt"], "kg"), weld: g(["weld"], "m"), exc: g(["earth"], "m³", "exc") }
}
export const MTO_NOTE = () => L("Kuantitas bersih dari geometri desain; total = bersih × (1 + susut). Asumsi: selimut telapak 75 mm & pedestal 50 mm, kait 12db, lewatan 40db tiap 12 m, sengkang pedestal D10 dengan kait 135°, lantai kerja 50 mm (+100 mm tiap sisi), galian tegak + ruang kerja 0,3 m. Tidak termasuk: tulangan tambahan/khusus (stiffener, tulangan susut sisi tebal, kait atas), sisa potongan pabrik, dan pekerjaan sementara (dewatering, turap).",
  "Net quantities from the design geometry; total = net × (1 + waste). Assumptions: footing cover 75 mm & pedestal 50 mm, 12db hooks, 40db laps every 12 m, D10 pedestal ties with 135° hooks, 50 mm lean concrete (+100 mm each side), vertical excavation + 0.3 m working space. Excludes: extra/special bars (stiffeners, side skin bars, top hooks), mill offcuts and temporary works (dewatering, sheet piling).")
