// Lapisan arsitektur modul Gedung Control Room: jadwal bukaan, finishing (lantai, dinding, plafon, cat), atap (penutup, insulasi, nok, talang,
// lisplang), tangga + bordes beton di tiap pintu (lantai panggung), gambar denah & tampak 4 sisi, denah penyaluran beban peralatan → balok,
// dan MTO arsitektur. Kuantitas bersih dari geometri; faktor susut ditambahkan di tampilan MTO.
import { L, nf, toDisp, uName } from "./core.js"
import { sv } from "./ui.js"
import { root, T, R, path, dim, PX, lim, scaled } from "./draw.js"
import { gridL, gridN, EQ_KIND } from "./gedung.js"
import { eqCol } from "./gedung_ui.js"
import { stairGeo } from "./gedung_stair.js"
import { bpVoidLayer } from "./gedung_bp.js"

export const FLR = () => ({
  vin: { nm: L("Vinyl antistatis + screed 3 cm", "Anti-static vinyl + 30 mm screed"), q: 0.68 },
  cer: { nm: L("Keramik 60×60 + spesi 3 cm", "60×60 ceramic tiles + 30 mm bed"), q: 0.87 },
  raised: { nm: L("Raised floor (akses kabel) + screed tipis", "Raised access floor + thin screed"), q: 0.6 },
  epx: { nm: L("Epoxy self-levelling + screed 3 cm", "Self-levelling epoxy + 30 mm screed"), q: 0.68 },
})
export const FLR_OPTS = () => Object.fromEntries(Object.entries(FLR()).map(([k, v]) => [k, v.nm.split(" + ")[0]]))
export const MARK = { d2: "P1", d1: "P2", win: "J1", lv: "LV1" }
const MARK_NM = () => ({ d2: L("Pintu baja ganda (jalur masuk panel)", "Double steel door (equipment entry)"), d1: L("Pintu baja tunggal / darurat", "Single steel / emergency door"), win: L("Jendela kaca tetap, kusen aluminium", "Fixed glazed window, aluminium frame"), lv: L("Louver aluminium + kasa serangga", "Aluminium louver + insect screen") })
const ln = (s, x1, y1, x2, y2, c, w = 1.2, o = {}) => s.append(sv("line", { x1, y1, x2, y2, stroke: c, "stroke-width": w, "stroke-linecap": "round", ...o }))
const bubble = (s, x, y, t, P, r = 11) => { s.append(sv("circle", { cx: x, cy: y, r, fill: P.bg, stroke: P.ink, "stroke-width": 1.3 })); T(s, x, y + 1, t, { c: P.ink, fs: r * 0.85, b: true, a: "middle", base: "middle" }) }
const gl = (s, d, P) => path(s, d, { stroke: P.mut, "stroke-width": 0.8, "stroke-dasharray": "12 4 2 4" })
const sideOut = { S: [0, -1], N: [0, 1], W: [-1, 0], E: [1, 0] }

// ---------------------------------------------------------------- kuantitas arsitektur
export function archOf(o, s) {
  const G = o.geo, C = o.C, tw = s.tW / 1000, nx = o.nx, ny = o.ny, tn = Math.tan(G.th * Math.PI / 180)
  const wallLen = 2 * Math.max(o.Lx - (nx + 1) * C.b / 1000, 0) + 2 * Math.max(o.Ly - (ny + 1) * C.h / 1000, 0)
  const gross = wallLen * (G.Hup + G.Hsub), Aop = o.AopT, net = Math.max(gross - Aop, 0)
  const inner = (o.Lx - tw) * (o.Ly - tw) - Math.max(nx - 1, 0) * Math.max(ny - 1, 0) * C.b * C.h / 1e6
  const doorsW = o.OP.filter((q) => q.door).reduce((a, q) => a + q.n * q.w, 0)
  const skirt = Math.max(2 * (o.Lx - tw + o.Ly - tw) - doorsW, 0)
  const Lr = o.Lx + 0.3, perSide = Math.max(2, Math.ceil(Lr / 10))
  const roof = { Lr, sheet: G.Lraf * Lr, ridge: Lr, gutter: 2 * Lr, nDown: 2 * perSide, hDown: Math.max(G.hE - G.ov * tn, 1) + 0.3, fascia: 2 * Lr + 2 * G.Lraf, gable: 2 * (o.Ly / 2) * (G.zRidge - G.hE) }
  // tangga + bordes beton tiap daun pintu (lantai panggung): optrede ≤ 175 mm, antrede 280 mm, lebar ≥ 1,2 m, bordes 1,5 m
  const stairs = []
  if (s.stair !== "none" && G.hF > 0.2) o.OP.filter((q) => q.door).forEach((q) => q.at.forEach((t) => {
    const { n, R: Rr, T: Tr, w, Ld, G: Gg, Ls } = stairGeo(G.hF, s, q)
    const hc = G.hF + 0.6
    const V = Ls * w * 0.15 + n * 0.5 * Rr * Tr * w + Ld * w * 0.15 + 0.25 * 0.35 * w + 2 * 0.25 * 0.25 * hc + 0.6 * w * 0.3 + 2 * 0.8 * 0.8 * 0.3
    const Fm = (Ls + Ld) * w + n * Rr * w + 2 * (Ls * 0.15 + n * 0.5 * Rr * Tr + Ld * 0.15) + (2 * 0.35 + 0.25) * w + 2 * 4 * 0.25 * hc + 2 * (0.6 + w) * 0.3
    stairs.push({ q, t, side: q.side, n, R: Rr, T: Tr, w, Ld, G: Gg, Ls, V, Fm, rail: s.rail !== false ? 2 * (Ls + Ld) : 0 })
  }))
  const colFace = 2 * ((nx + 1) * C.b + (ny + 1) * C.h) / 1000 * 2 * (G.Hup + G.Hsub), beamFace = 2 * (o.Lx + o.Ly) * (Math.max(o.B1.h, o.B2.h) + o.RB.h) / 1000
  return { tw, wallLen, gross, Aop, net, inner, skirt, roof, stairs, paint: 2 * net + colFace + beamFace, flr: FLR()[s.flr] || FLR().vin }
}

// ---------------------------------------------------------------- tabel arsitektur & peralatan
export function archTables(o, s, A) {
  const out = [], uF = uName("F")
  const grp = new Map()
  o.OP.forEach((q) => { const k = `${q.k}|${nf(q.w, 2)}|${nf(q.h, 2)}|${nf(q.sill, 2)}`, g = grp.get(k) || { q, n: 0, at: [] }; g.n += q.n; g.at.push(`${q.side === "S" || q.side === "N" ? `${L("as", "line")} ${q.side === "S" ? gridL(0) : gridL(o.ny)} · ${gridN(q.bay)}–${gridN(q.bay + 1)}` : `${L("as", "line")} ${q.side === "W" ? gridN(0) : gridN(o.nx)} · ${gridL(q.bay)}–${gridL(q.bay + 1)}`}${q.n > 1 ? ` (×${q.n})` : ""}`); grp.set(k, g) })
  if (grp.size) out.push({ arch: true, title: L("Jadwal pintu, jendela & louver", "Door, window & louver schedule"), cols: [L("Kode", "Mark"), L("Jenis", "Type"), L("Lebar × tinggi (m)", "Width × height (m)"), L("Ambang (m)", "Sill (m)"), L("Jumlah", "Qty"), L("Letak", "Location"), L("Luas (m²)", "Area (m²)")],
    rows: [...grp.values()].map(({ q, n, at }) => [MARK[q.k] || q.k, MARK_NM()[q.k] || q.nm, `${nf(q.w, 2)} × ${nf(q.h, 2)}`, nf(q.sill, 2), n, at.join("; "), nf(n * q.w * q.h, 2)]) })
  if (o.EQ.length) {
    const K = EQ_KIND()
    out.unshift({ eq: true, title: L("Peralatan di lantai — tapak, beban & penyaluran ke balok", "Floor equipment — footprint, load & transfer to beams"), cols: [L("Peralatan", "Equipment"), L("Berat", "Weight"), L("Panel lantai", "Floor bay"), L("Tapak a × b (m)", "Footprint a × b (m)"), `q ${L("tapak", "footprint")} (${uName("Q")})`, L("Ke balok (beban mati D)", "To beams (dead load D)"), `ΔM ${L("pelat", "slab")} + / − (kN·m/m)`],
      rows: o.EQ.map((e) => [`${e.nm}${e.nm !== K[e.k] ? ` (${K[e.k] || e.k})` : ""}`, `${nf(e.kg, 0)} kg = ${nf(toDisp("F", e.W), 2)} ${uF}`, `${gridN(e.i)}–${gridN(e.i + 1)} / ${gridL(e.j)}–${gridL(e.j + 1)}`, `${nf(e.a, 2)} × ${nf(e.b, 2)}`, nf(toDisp("Q", e.q), 2),
        Object.values(e.edge || {}).sort((a, b) => b.P - a.P).map((g) => `${g.beam}: ${nf(toDisp("F", g.P), 2)}`).join("; "),
        e.slab ? `${nf(Math.max(e.slab.mxP, e.slab.myP), 2)} / ${nf(Math.min(e.slab.mxN, e.slab.myN), 2)}` : e.vo ? L(`void ${nf(e.vo.w * 1000, 0)} × ${nf(e.vo.len * 1000, 0)} · di BP`, `void ${nf(e.vo.w * 1000, 0)} × ${nf(e.vo.len * 1000, 0)} · on BP`) : "—"]) })
  }
  const st = A.stairs
  if (st.length) out.push({ arch: true, title: L("Tangga & bordes beton di pintu (lantai panggung)", "Concrete stairs & landings at doors (raised floor)"), cols: [L("Pintu", "Door"), L("Dinding", "Wall"), L("Anak tangga", "Steps"), L("Optrede × antrede (mm)", "Riser × tread (mm)"), L("Lebar × bordes (m)", "Width × landing (m)"), L("Panjang datar (m)", "Going (m)"), L("Beton (m³)", "Concrete (m³)")],
    rows: st.map((x) => [MARK[x.q.k], `${x.side === "S" ? gridL(0) : x.side === "N" ? gridL(o.ny) : x.side === "W" ? gridN(0) : gridN(o.nx)}`, `${x.n} ${L("optrede", "risers")}`, `${nf(x.R * 1000, 0)} × ${nf(x.T * 1000, 0)}`, `${nf(x.w, 2)} × ${nf(x.Ld, 2)}`, nf(x.G, 2), nf(x.V, 2)]) })
  return out
}

// ---------------------------------------------------------------- MTO arsitektur (grup "arch") + beton/tulangan/bekisting tangga
export function archMto(mto, o, s, A) {
  const r = A.roof, fl = A.flr
  mto.add("arch", `${L("Dinding bata ringan AAC", "AAC block wall")} ${nf(s.tW, 0)} mm`, L(`panjang bersih ${nf(A.wallLen, 2)} m × (${nf(o.geo.Hup, 2)} + ${nf(o.geo.Hsub, 2)}) m − bukaan ${nf(A.Aop, 2)} m²`, `net length ${nf(A.wallLen, 2)} m × (${nf(o.geo.Hup, 2)} + ${nf(o.geo.Hsub, 2)}) m − openings ${nf(A.Aop, 2)} m²`), A.net, "m²")
  mto.add("arch", L("Plester + acian dinding", "Wall plaster + skim coat"), L(`2 sisi · ${nf(s.tPl, 0)} mm`, `both faces · ${nf(s.tPl, 0)} mm`), 2 * A.net, "m²")
  if (s.paint !== false) mto.add("arch", L("Cat dinding (dalam: emulsi; luar: weathershield)", "Wall paint (inside: emulsion; outside: weathershield)"), L("dinding 2 sisi + muka kolom tepi 2 sisi + muka luar balok lantai & ring", "walls both faces + edge-column faces both sides + outer faces of floor & ring beams"), A.paint, "m²")
  mto.add("arch", `${L("Lantai", "Floor")} ${fl.nm}`, L("luas dalam bersih (dikurangi dinding & kolom dalam)", "net inside area (less walls & interior columns)"), A.inner, "m²")
  mto.add("arch", L("Plint / skirting h 10 cm", "Skirting h 100 mm"), L("keliling dalam − lebar pintu", "inside perimeter − door widths"), A.skirt, "m")
  if (s.ceil !== false) mto.add("arch", L("Plafon gypsum / kalsiboard 9 mm + rangka hollow", "9 mm gypsum / calcium-silicate ceiling + hollow-section grid"), L("luas dalam, digantung dari rafter", "inside area, hung from the rafters"), A.inner, "m²")
  const cnt = new Map(); o.OP.forEach((q) => { const k = `${q.k}|${nf(q.w, 2)}×${nf(q.h, 2)}`; cnt.set(k, { q, n: (cnt.get(k) ? cnt.get(k).n : 0) + q.n }) })
  cnt.forEach(({ q, n }) => mto.add("arch", `${MARK[q.k] || ""} ${MARK_NM()[q.k] || q.nm}`, `${nf(q.w, 2)} × ${nf(q.h, 2)} m${q.door ? L(" · kusen + daun + engsel + kunci + closer", " · frame + leaf + hinges + lock + closer") : ""}`, n, L("unit", "unit"), { n }))
  mto.add("arch", L("Penutup atap metal sheet (galvalum 0,45 mm)", "Metal roof sheeting (0.45 mm Al-Zn)"), L(`panjang rafter ${nf(o.geo.Lraf, 2)} m × ${nf(r.Lr, 2)} m`, `rafter length ${nf(o.geo.Lraf, 2)} m × ${nf(r.Lr, 2)} m`), r.sheet, "m²")
  if (s.ins !== false) mto.add("arch", L("Insulasi atap glasswool 50 mm + aluminium foil + wiremesh", "50 mm glasswool roof insulation + aluminium foil + wire mesh"), L("= luas penutup atap", "= roof sheeting area"), r.sheet, "m²")
  mto.add("arch", L("Nok / bubungan metal", "Metal ridge capping"), L("panjang bubungan", "ridge length"), r.ridge, "m")
  mto.add("arch", L("Dinding gevel metal sheet (segitiga atap)", "Metal-sheet gable cladding (roof triangle)"), L("2 ujung", "2 ends"), r.gable, "m²")
  mto.add("arch", L("Lisplang + papan list (tritisan & gevel)", "Fascia + barge boards (eaves & gables)"), L("2 × panjang tritisan + 2 × panjang rafter", "2 × eave length + 2 × rafter length"), r.fascia, "m")
  if (A.stairs.length) {
    const V = A.stairs.reduce((a, x) => a + x.V, 0), Fm = A.stairs.reduce((a, x) => a + x.Fm, 0), rl = A.stairs.reduce((a, x) => a + x.rail, 0), nT = A.stairs.length
    mto.add("conc", `${L("Tangga + bordes beton", "Concrete stairs + landings")} fc' ${nf(Math.min(s.fc, 25), 0)} MPa`, L(`${nT} buah · pelat tangga t ${A.stairs[0].tW ?? 150} & bordes t ${A.stairs[0].tL ?? 150} mm, balok bordes, 2 kolom 250×250, pondasi setempat, balok dasar`, `${nT} no. · waist t ${A.stairs[0].tW ?? 150} & landing t ${A.stairs[0].tL ?? 150} mm, landing beam, 2 columns 250×250, local footings, base beam`), V, "m³", { n: nT })
    const kg = A.stairs.reduce((a, x) => a + (x.kg ?? x.V * 100), 0), byTO = A.stairs.every((x) => x.kg != null)
    mto.add("rebar", L("Tulangan tangga & bordes", "Stair & landing rebar"), byTO ? L("takeoff daftar tulangan (D10/D13), termasuk balok, kolom & pondasi bordes", "bar-list takeoff (D10/D13), incl. landing beam, columns & footings") : L("rasio ± 100 kg/m³ (perkiraan)", "ratio ± 100 kg/m³ (estimate)"), kg, "kg", { db: 13 })
    mto.add("form", L("Bekisting tangga & bordes", "Stair & landing formwork"), L("sisi bawah, optrede, sisi tepi, balok & kolom bordes", "soffits, risers, edges, landing beam & columns"), Fm, "m²")
    if (rl > 0) mto.add("arch", L("Railing pipa baja Ø1½\" galvanis (h 1,0 m)", "Galvanised Ø1½\" steel pipe railing (h 1.0 m)"), L("2 sisi tangga + bordes", "both sides of stairs + landings"), rl, "m")
    mto.add("arch", L("Lantai tangga & bordes (keramik anti-slip / acian kasar)", "Stair & landing finish (anti-slip tiles / broom finish)"), L("tanjakan + bordes", "treads + landings"), A.stairs.reduce((a, x) => a + (x.G + x.Ld) * x.w, 0), "m²")
  }
}

// ---------------------------------------------------------------- denah arsitektur
export function archPlan(o, s, A, P) {
  const W = 980, H = 760, s0 = root(W, H, P, L("Denah arsitektur", "Architectural floor plan")), tw = A.tw, G = o.geo
  const ext = { S: 0, N: 0, W: 0, E: 0 }; A.stairs.forEach((x) => { ext[x.side] = Math.max(ext[x.side], x.Ld + x.G + tw / 2) })
  const mg = (v) => Math.max(v, G.ov) + 0.6
  const xmin = -mg(ext.W), xmax = o.Lx + mg(ext.E), ymin = -mg(ext.S), ymax = o.Ly + mg(ext.N)
  const k = Math.min((W - 200) / (xmax - xmin), (H - 220) / (ymax - ymin)), x0 = 110 + (W - 200 - (xmax - xmin) * k) / 2 - xmin * k, yb = H - 120 - (H - 220 - (ymax - ymin) * k) / 2 + ymin * k
  scaled(s0, k, { lay: { "*": "ALAT" } })
  const X = (x) => x0 + x * k, Y = (y) => yb - y * k
  T(s0, 20, 30, L(`Denah arsitektur lantai +${nf(G.hF, 2)} m — dinding, pintu, jendela, tangga & tata letak peralatan`, `Architectural floor plan +${nf(G.hF, 2)} m — walls, doors, windows, stairs & equipment layout`), { c: P.ink, fs: 14, b: true })
  // tritisan atap (garis putus)
  path(s0, `M${X(-0.15)} ${Y(-G.ov)} H${X(o.Lx + 0.15)} V${Y(o.Ly + G.ov)} H${X(-0.15)} Z`, { stroke: P.mut, "stroke-width": 0.9, "stroke-dasharray": "6 4" })
  T(s0, X(o.Lx + 0.15) - 4, Y(o.Ly + G.ov) + 13, L("garis tritisan atap", "roof eave line"), { c: P.mut, fs: 9, a: "end" })
  // lantai
  R(s0, X(0), Y(o.Ly), o.Lx * k, o.Ly * k, P.concL, "none", { op: 0.35 })
  o.X.forEach((x, i) => { gl(s0, `M${X(x)} ${Y(ymax) + 6} V${Y(ymin) - 4}`, P); bubble(s0, X(x), Y(ymax) - 8, gridN(i), P) })
  o.Y.forEach((y, j) => { gl(s0, `M${X(xmin) - 4} ${Y(y)} H${X(xmax) - 6}`, P); bubble(s0, X(xmin) - 16, Y(y), gridL(j), P) })
  // dinding dengan celah bukaan
  const gaps = { S: [], N: [], W: [], E: [] }
  o.OP.forEach((q) => q.at.forEach((t) => gaps[q.side].push([t - q.w / 2, t + q.w / 2, q])))
  const wallSeg = (side) => {
    const hz = side === "S" || side === "N", Lw = hz ? o.Lx : o.Ly, g = gaps[side].slice().sort((a, b) => a[0] - b[0]), segs = []
    let a = -tw / 2
    g.forEach(([g0, g1]) => { if (g0 > a) segs.push([a, g0]); a = Math.max(a, g1) })
    if (a < Lw + tw / 2) segs.push([a, Lw + tw / 2])
    const c = side === "S" ? 0 : side === "N" ? o.Ly : side === "W" ? 0 : o.Lx
    segs.forEach(([p, q]) => {
      const b = hz ? [X(p), Y(c + tw / 2), (q - p) * k, tw * k] : [X(c - tw / 2), Y(q), tw * k, (q - p) * k]
      R(s0, ...b, P.fill, "none"); R(s0, ...b, s0.hatch, P.ink, { sw: 1.1 })
    })
  }
  ;["S", "N", "W", "E"].forEach(wallSeg)
  // kolom
  for (const x of o.X) for (const y of o.Y) R(s0, X(x) - o.C.b / 2000 * k, Y(y) - o.C.h / 2000 * k, o.C.b / 1000 * k, o.C.h / 1000 * k, P.concD, P.ink, { sw: 1 })
  // tangga
  A.stairs.forEach((x) => {
    const hz = x.side === "S" || x.side === "N", c = x.side === "S" ? 0 : x.side === "N" ? o.Ly : x.side === "W" ? 0 : o.Lx, [ox, oy] = sideOut[x.side]
    const rect = (u0, u1, d0, d1) => { const pts = hz ? [[u0, c + oy * d0], [u1, c + oy * d1]] : [[c + ox * d0, u0], [c + ox * d1, u1]]; R(s0, X(Math.min(pts[0][0], pts[1][0])), Y(Math.max(pts[0][1], pts[1][1])), Math.abs(pts[1][0] - pts[0][0]) * k, Math.abs(pts[1][1] - pts[0][1]) * k, P.conc, P.ink, { sw: 0.9 }) }
    const d0 = tw / 2
    rect(x.t - x.w / 2, x.t + x.w / 2, d0, d0 + x.Ld)
    rect(x.t - x.w / 2, x.t + x.w / 2, d0 + x.Ld, d0 + x.Ld + x.G)
    for (let i = 1; i < x.n; i++) { const d = d0 + x.Ld + i * x.T; if (hz) ln(s0, X(x.t - x.w / 2), Y(c + oy * d), X(x.t + x.w / 2), Y(c + oy * d), P.ink, 0.7); else ln(s0, X(c + ox * d), Y(x.t - x.w / 2), X(c + ox * d), Y(x.t + x.w / 2), P.ink, 0.7) }
    const a = hz ? [X(x.t), Y(c + oy * (d0 + x.Ld + x.G - 0.15)), X(x.t), Y(c + oy * (d0 + 0.5))] : [X(c + ox * (d0 + x.Ld + x.G - 0.15)), Y(x.t), X(c + ox * (d0 + 0.5)), Y(x.t)]
    ln(s0, a[0], a[1], a[2], a[3], P.ink, 1); s0.append(sv("circle", { cx: a[0], cy: a[1], r: 2.4, fill: P.ink }))
    const ang = Math.atan2(a[3] - a[1], a[2] - a[0]); path(s0, `M${a[2]} ${a[3]} l${(-7 * Math.cos(ang - 0.45)).toFixed(PX.d)} ${(-7 * Math.sin(ang - 0.45)).toFixed(PX.d)} M${a[2]} ${a[3]} l${(-7 * Math.cos(ang + 0.45)).toFixed(PX.d)} ${(-7 * Math.sin(ang + 0.45)).toFixed(PX.d)}`, { stroke: P.ink, "stroke-width": 1 })
    const lb = hz ? [X(x.t + x.w / 2) + 4, Y(c + oy * (d0 + x.Ld + x.G / 2)) + 4] : [X(c + ox * (d0 + x.Ld + x.G / 2)) - 10, Y(x.t + x.w / 2) - 6]
    T(s0, lb[0], lb[1], L(`naik ${x.n}×${nf(x.R * 1000, 0)}`, `up ${x.n}×${nf(x.R * 1000, 0)}`), { c: P.mut, fs: 8.5 })
  })
  // pintu, jendela, louver
  o.OP.forEach((q) => q.at.forEach((t) => {
    const hz = q.side === "S" || q.side === "N", c = q.side === "S" ? 0 : q.side === "N" ? o.Ly : q.side === "W" ? 0 : o.Lx, [ox, oy] = sideOut[q.side]
    const P0 = (u, d) => (hz ? [X(u), Y(c + oy * d)] : [X(c + ox * d), Y(u)])
    if (q.door) {
      const leaves = q.k === "d2" ? [[t - q.w / 2, 1], [t + q.w / 2, -1]] : [[t - q.w / 2, 1]], lw = q.k === "d2" ? q.w / 2 : q.w
      leaves.forEach(([h, dir]) => {     // daun membuka ke luar (pintu darurat / ruang panel)
        const [hx, hy] = P0(h, tw / 2), [ex, ey] = P0(h, tw / 2 + lw), [fx, fy] = P0(h + dir * lw, tw / 2)
        ln(s0, hx, hy, ex, ey, P.acc, 2)
        const sweep = (hz ? (oy > 0 ? dir > 0 : dir < 0) : (ox > 0 ? dir < 0 : dir > 0)) ? 1 : 0
        path(s0, `M${ex} ${ey} A${lw * k} ${lw * k} 0 0 ${sweep} ${fx} ${fy}`, { stroke: P.acc, "stroke-width": 0.9, "stroke-dasharray": "4 3" })
      })
      const [mx, my] = P0(t, -tw / 2 - 0.45); T(s0, mx, my + 4, MARK[q.k], { c: P.acc, fs: 10, b: true, a: "middle" })
    } else {
      const [a0x, a0y] = P0(t - q.w / 2, -tw / 2), [a1x, a1y] = P0(t + q.w / 2, tw / 2)
      R(s0, Math.min(a0x, a1x), Math.min(a0y, a1y), Math.abs(a1x - a0x), Math.abs(a1y - a0y), P.bg, P.ink, { sw: 0.9 })
      const c2 = q.k === "lv" ? P.mut : P.wind
      if (hz) { ln(s0, a0x, Y(c), a1x, Y(c), c2, 1.6); if (q.k === "win") { ln(s0, a0x, Y(c) - 2.5, a1x, Y(c) - 2.5, c2, 0.8); ln(s0, a0x, Y(c) + 2.5, a1x, Y(c) + 2.5, c2, 0.8) } }
      else { ln(s0, X(c), a0y, X(c), a1y, c2, 1.6); if (q.k === "win") { ln(s0, X(c) - 2.5, a0y, X(c) - 2.5, a1y, c2, 0.8); ln(s0, X(c) + 2.5, a0y, X(c) + 2.5, a1y, c2, 0.8) } }
      const [mx, my] = P0(t, tw / 2 + 0.35); T(s0, mx, my + 4, MARK[q.k], { c: c2, fs: 9.5, b: true, a: "middle" })
    }
  }))
  // peralatan
  o.EQ.forEach((e) => {
    const c = eqCol(e.k, P), r = R(s0, X(e.x0), Y(e.y1), e.a * k, e.b * k, c, c, { sw: 1.1, op: 0.8 }); r.setAttribute("rx", 2)
    const tag = String(e.nm).slice(0, 18), one = `${tag} · ${nf(e.kg, 0)} kg`, cx = X((e.x0 + e.x1) / 2), cy = Y((e.y0 + e.y1) / 2)
    if (e.a * k > 44 && e.b * k >= 24) { T(s0, cx, cy + 1, tag, { c: "#fff", fs: 9, b: true, a: "middle" }); T(s0, cx, cy + 13, `${nf(e.kg, 0)} kg`, { c: "#fff", fs: 8, a: "middle" }) }
    else if (e.a * k > one.length * 5.2 && e.b * k >= 13) T(s0, cx, cy + 4, one, { c: "#fff", fs: 8.5, b: true, a: "middle" })
    else { const right = e.x1 < o.Lx * 0.6; T(s0, right ? X(e.x1) + 4 : X(e.x0) - 4, cy + 4, one, { c, fs: 8.5, b: true, a: right ? "start" : "end" }) }
  })
  // ruang
  let best = null
  for (let i = 0; i < o.nx; i++) for (let j = 0; j < o.ny; j++) {
    const cx = o.X[i] + o.sx[i] / 2, cy = o.Y[j] + o.sy[j] / 2, free = !o.EQ.some((e) => e.x1 > cx - 1.6 && e.x0 < cx + 1.6 && e.y1 > cy - 0.5 && e.y0 < cy + 0.5)
    const d = Math.hypot(cx - o.Lx / 2, cy - o.Ly / 2) + (free ? 0 : 1e3)
    if (!best || d < best.d) best = { d, cx, cy }
  }
  const lbx = X(best.cx), ly0 = Y(best.cy)
  const halo = () => { const t = s0.lastChild; t.setAttribute("stroke", P.bg); t.setAttribute("stroke-width", "4"); t.setAttribute("paint-order", "stroke"); t.setAttribute("stroke-linejoin", "round") }
  T(s0, lbx, ly0 - 6, L("RUANG KONTROL / MCC", "CONTROL / MCC ROOM"), { c: P.ink, fs: 12, b: true, a: "middle" }); halo()
  T(s0, lbx, ly0 + 10, `${nf(A.inner, 1)} m² · ${A.flr.nm.split(" + ")[0]} · +${nf(G.hF, 2)}`, { c: P.mut, fs: 9.5, a: "middle" }); halo()
  // dimensi
  const yd = Y(ymin) + 30
  o.sx.forEach((v, i) => dim(s0, X(o.X[i]), yd, X(o.X[i + 1]), yd, nf(v, 2), P))
  dim(s0, X(0), yd + 26, X(o.Lx), yd + 26, `${nf(o.Lx, 2)} m`, P)
  const xd = X(xmax) + 18
  o.sy.forEach((v, j) => { ln(s0, xd, Y(o.Y[j]), xd, Y(o.Y[j + 1]), P.mut, 1); ln(s0, xd - 5, Y(o.Y[j]), xd + 5, Y(o.Y[j]), P.mut, 1.3); T(s0, xd + 6, Y(o.Y[j] + v / 2) + 4, nf(v, 2), { c: P.mut, fs: 10.5 }) })
  ln(s0, xd - 5, Y(o.Ly), xd + 5, Y(o.Ly), P.mut, 1.3)
  // keterangan
  const yl = H - 34
  T(s0, 20, yl, L(`Dinding AAC ${nf(s.tW, 0)} mm + plester 2 sisi · P1/P2 pintu (membuka ke luar), J1 jendela, LV1 louver · tangga ${A.stairs.length ? `${A.stairs[0].n} optrede ≤ 175 mm, antrede 280 mm, bordes 1,5 m` : "—"}`,
    `${nf(s.tW, 0)} mm AAC walls + plaster both faces · P1/P2 doors (open outward), J1 windows, LV1 louvers · stairs ${A.stairs.length ? `${A.stairs[0].n} risers ≤ 175 mm, 280 mm treads, 1.5 m landing` : "—"}`), { c: P.mut, fs: 10 })
  T(s0, 20, yl + 16, L("Ruang bebas depan panel ≥ 1,0–1,5 m (operasi & penarikan breaker) — periksa terhadap NFPA 70 / PUIL; jalur masuk panel lewat P1.", "Clear working space in front of panels ≥ 1.0–1.5 m (operation & breaker withdrawal) — check against NFPA 70 / PUIL; panels enter through P1."), { c: P.mut, fs: 10 })
  return s0
}

// ---------------------------------------------------------------- tampak 4 sisi (komposit 2 × 2)
export function archElev(o, s, A, P) {
  const W = 980, H = 760, s0 = root(W, H, P, L("Tampak gedung", "Building elevations")), G = o.geo, tn = Math.tan(G.th * Math.PI / 180)
  T(s0, 20, 30, L("Tampak 4 sisi — dinding, bukaan, tangga, atap (elevasi dari muka tanah)", "Elevations, 4 sides — walls, openings, stairs, roof (levels from grade)"), { c: P.ink, fs: 14, b: true })
  const V = [
    { side: "S", t: L(`Tampak depan — as ${gridL(0)}`, `Front — line ${gridL(0)}`), Lv: o.Lx, u: (x, y) => x, gable: false, nm: (i) => gridN(i), ticks: o.X },
    { side: "N", t: L(`Tampak belakang — as ${gridL(o.ny)}`, `Rear — line ${gridL(o.ny)}`), Lv: o.Lx, u: (x, y) => o.Lx - x, gable: false, nm: (i) => gridN(o.nx - i), ticks: o.X.map((x) => o.Lx - x).reverse() },
    { side: "W", t: L(`Tampak samping kiri — as ${gridN(0)}`, `Left side — line ${gridN(0)}`), Lv: o.Ly, u: (x, y) => o.Ly - y, gable: true, nm: (j) => gridL(o.ny - j), ticks: o.Y.map((y) => o.Ly - y).reverse() },
    { side: "E", t: L(`Tampak samping kanan — as ${gridN(o.nx)}`, `Right side — line ${gridN(o.nx)}`), Lv: o.Ly, u: (x, y) => y, gable: true, nm: (j) => gridL(j), ticks: o.Y },
  ]
  const tw = A.tw, adj = { S: ["W", "E"], N: ["E", "W"], W: ["N", "S"], E: ["S", "N"] }
  const ext = (v) => { let lo = 0, hi = 0; A.stairs.filter((x) => adj[v.side].includes(x.side)).forEach((x) => { const [ox, oy] = sideOut[x.side], far = tw / 2 + x.Ld + x.G, c = x.side === "S" ? 0 : x.side === "N" ? o.Ly : x.side === "W" ? 0 : o.Lx; const p = x.side === "S" || x.side === "N" ? v.u(x.t, c + oy * far) : v.u(c + ox * far, x.t); lo = Math.min(lo, p); hi = Math.max(hi, p - v.Lv) }); return [lo, hi] }
  const pw = 470, ph = 340
  const box = (v) => { const [eLo, eHi] = ext(v), umin = Math.min(-(v.gable ? G.ov : 0.15) - 0.4, eLo - 0.3), umax = Math.max(v.Lv + (v.gable ? G.ov : 0.15) + 0.4, v.Lv + eHi + 0.3), zmin = -0.5, zmax = G.zRidge + 0.5; return { umin, umax, zmin, k: Math.min((pw - 70) / (umax - umin), (ph - 70) / (zmax - zmin)) } }
  const kAll = Math.min(...V.map((v) => box(v).k))                     // DXF: empat tampak satu skala
  if (P.cad) scaled(s0, kAll)
  V.forEach((v, ix) => {
    const ox0 = 20 + (ix % 2) * (pw + 10), oy0 = 50 + Math.floor(ix / 2) * (ph + 14)
    const { umin, umax, zmin, k: kv } = box(v), k = P.cad ? kAll : kv, U = (u) => ox0 + 14 + (u - umin) * k, Z = (z) => oy0 + ph - 34 - (z - zmin) * k
    R(s0, ox0, oy0, pw, ph, "none", P.line, { sw: 0.8, rx: 10 })
    T(s0, ox0 + 12, oy0 + 20, v.t, { c: P.ink, fs: 11, b: true })
    // tanah
    ln(s0, U(umin), Z(0), U(umax), Z(0), P.ink, 1.4)
    for (let u = umin; u < umax; u += 0.35) ln(s0, U(u), Z(0), U(u) - 5, Z(0) + 5, P.mut, 0.7)
    // dinding (dari tanah sampai bawah balok ring) + kolom + balok
    R(s0, U(0), Z(G.hE), v.Lv * k, G.hE * k, P.fill, P.ink, { sw: 1.1 })
    v.ticks.forEach((t) => R(s0, U(t) - (v.gable ? o.C.h : o.C.b) / 2000 * k, Z(G.hE), (v.gable ? o.C.h : o.C.b) / 1000 * k, G.hE * k, P.concL, P.concD, { sw: 0.7 }))
    R(s0, U(0), Z(G.hE), v.Lv * k, o.RB.h / 1000 * k, P.concL, P.concD, { sw: 0.7 })
    R(s0, U(0), Z(G.hF), v.Lv * k, (v.gable ? o.B1.h : o.B2.h) / 1000 * k, P.concL, P.concD, { sw: 0.7 })
    // atap
    const zEv = G.hE - G.ov * tn
    if (v.gable) {
      const pts = [[-G.ov, zEv], [v.Lv / 2, G.zRidge], [v.Lv + G.ov, zEv]]
      path(s0, `M${U(0)} ${Z(G.hE)} L${U(v.Lv / 2)} ${Z(G.zRidge - 0.05)} L${U(v.Lv)} ${Z(G.hE)} Z`, { fill: P.grid, stroke: P.ink, "stroke-width": 0.9 })
      for (let u = 0.25; u < v.Lv; u += 0.25) { const zt = G.hE + (v.Lv / 2 - Math.abs(u - v.Lv / 2)) * tn - 0.05; if (zt > G.hE + 0.05) ln(s0, U(u), Z(G.hE), U(u), Z(zt), P.line, 0.6) }
      path(s0, `M${U(pts[0][0])} ${Z(pts[0][1])} L${U(pts[1][0])} ${Z(pts[1][1])} L${U(pts[2][0])} ${Z(pts[2][1])}`, { stroke: P.steel, "stroke-width": 3 })
    } else {
      R(s0, U(-0.15), Z(G.zRidge), (v.Lv + 0.3) * k, (G.zRidge - zEv) * k, P.grid, P.ink, { sw: 0.9 })
      for (let u = -0.15 + 0.25; u < v.Lv + 0.15; u += 0.25) ln(s0, U(u), Z(G.zRidge), U(u), Z(zEv), P.line, 0.6)
      ln(s0, U(-0.15), Z(G.zRidge), U(v.Lv + 0.15), Z(G.zRidge), P.steel, 2.4); ln(s0, U(-0.15), Z(zEv), U(v.Lv + 0.15), Z(zEv), P.steel, 2.4)
    }
    // bukaan di sisi ini
    o.OP.filter((q) => q.side === v.side).forEach((q) => q.at.forEach((t) => {
      const uc = v.side === "S" ? t : v.side === "N" ? o.Lx - t : v.side === "W" ? o.Ly - t : t, z0 = G.hF + q.sill
      const c = q.door ? P.acc : q.k === "lv" ? P.mut : P.wind
      R(s0, U(uc - q.w / 2), Z(z0 + q.h), q.w * k, q.h * k, P.bg, c, { sw: 1.3 })
      if (q.door) { if (q.k === "d2") ln(s0, U(uc), Z(z0), U(uc), Z(z0 + q.h), c, 1); }
      else if (q.k === "win") { ln(s0, U(uc - q.w / 2), Z(z0), U(uc + q.w / 2), Z(z0 + q.h), c, 0.6); ln(s0, U(uc - q.w / 2), Z(z0 + q.h), U(uc + q.w / 2), Z(z0), c, 0.6) }
      else for (let z = z0 + 0.06; z < z0 + q.h; z += 0.08) ln(s0, U(uc - q.w / 2), Z(z), U(uc + q.w / 2), Z(z - 0.04), c, 0.7)
      T(s0, U(uc), Z(z0 + q.h) - 4, MARK[q.k], { c, fs: 8.5, b: true, a: "middle" })
    }))
    // tangga di sisi ini (tampak depan) & di sisi samping (profil)
    A.stairs.forEach((x) => {
      if (x.side === v.side) {
        const uc = v.side === "S" ? x.t : v.side === "N" ? o.Lx - x.t : v.side === "W" ? o.Ly - x.t : x.t
        R(s0, U(uc - x.w / 2), Z(G.hF), x.w * k, G.hF * k, P.conc, P.ink, { sw: 0.9 })
        for (let i = 1; i < x.n; i++) ln(s0, U(uc - x.w / 2), Z(i * x.R), U(uc + x.w / 2), Z(i * x.R), P.ink, 0.6)
        if (x.rail) for (const e of [-1, 1]) { ln(s0, U(uc + e * x.w / 2), Z(G.hF), U(uc + e * x.w / 2), Z(G.hF + 1), P.steel, 1.4) }
      } else if (adj[v.side].includes(x.side)) {
        const [ox, oy] = sideOut[x.side], c = x.side === "S" ? 0 : x.side === "N" ? o.Ly : x.side === "W" ? 0 : o.Lx
        const at = (d) => (x.side === "S" || x.side === "N" ? v.u(x.t, c + oy * d) : v.u(c + ox * d, x.t)), d0 = tw / 2
        const pts = [[at(d0), 0], [at(d0), G.hF], [at(d0 + x.Ld), G.hF]]
        for (let i = 1; i < x.n; i++) { const z = G.hF - i * x.R, d = d0 + x.Ld + (i - 1) * x.T; pts.push([at(d), z], [at(d + x.T), z]) }
        pts.push([at(d0 + x.Ld + x.G), 0])
        path(s0, "M" + pts.map(([u, z]) => `${U(u).toFixed(PX.d)} ${Z(z).toFixed(PX.d)}`).join(" L") + " Z", { fill: P.conc, stroke: P.ink, "stroke-width": 0.9 })
        if (x.rail) path(s0, `M${U(at(d0 + x.Ld + x.G))} ${Z(1)} L${U(at(d0 + x.Ld))} ${Z(G.hF + 1)} L${U(at(d0))} ${Z(G.hF + 1)}`, { stroke: P.steel, "stroke-width": 1.4 })
      }
    })
    // pipa tegak air hujan (sisi tritisan)
    if (A.mep && A.mep.dr.gut && !v.gable) A.mep.dr.dpX.forEach((x) => { const uc = v.side === "S" ? x : o.Lx - x; R(s0, U(uc) - 3, Z(zEv), 6, (zEv - 0.15) * k, P.water, P.water, { op: 0.85 }); ln(s0, U(uc) - 6, Z(0.15), U(uc) + 8, Z(0.15), P.water, 2) })
    // elevasi
    const ul = U(umax) + 2
    ;[[0, "±0,00"], [G.hF, `+${nf(G.hF, 2)}`], [G.hE, `+${nf(G.hE, 2)}`], [G.zRidge, `+${nf(G.zRidge, 2)}`]].forEach(([z, t]) => { ln(s0, ul - 8, Z(z), ul, Z(z), P.mut, 0.9); path(s0, `M${ul - 4} ${Z(z)} l-4 -5 h8 z`, { fill: P.mut }); T(s0, ul + 2, Z(z) - 2, t, { c: P.mut, fs: 8.5 }) })
    v.ticks.forEach((t, i) => bubble(s0, U(t), Z(0) + 18, v.nm(i), P, 8))
  })
  return s0
}

// ---------------------------------------------------------------- denah penyaluran beban peralatan → pelat → balok
export function eqLoadPlan(o, P) {
  const W = 980, H = 700, s0 = root(W, H, P, L("Penyaluran beban peralatan", "Equipment load transfer"))
  const k = Math.min((W - 250) / o.Lx, (H - 250) / o.Ly), x0 = 130 + (W - 250 - o.Lx * k) / 2, yb = H - 110 - (H - 250 - o.Ly * k) / 2
  const X = (x) => x0 + x * k, Y = (y) => yb - y * k, uF = uName("F")
  T(s0, 20, 30, L("Penyaluran beban peralatan: tapak → pelat panel → balok di sekelilingnya (beban mati D)", "Equipment load path: footprint → slab panel → surrounding beams (dead load D)"), { c: P.ink, fs: 14, b: true })
  for (let i = 0; i < o.nx; i++) for (let j = 0; j < o.ny; j++) R(s0, X(o.X[i]), Y(o.Y[j + 1]), o.sx[i] * k, o.sy[j] * k, P.concL, "none", { op: 0.55 })
  o.X.forEach((x, i) => { gl(s0, `M${X(x)} ${Y(o.Ly) - 30} V${Y(0) + 30}`, P); bubble(s0, X(x), Y(o.Ly) - 44, gridN(i), P) })
  o.Y.forEach((y, j) => { gl(s0, `M${X(0) - 30} ${Y(y)} H${X(o.Lx) + 30}`, P); bubble(s0, X(0) - 44, Y(y), gridL(j), P) })
  const mm = (v) => Math.max(v / 1000 * k, 3)
  o.X.forEach((x) => R(s0, X(x) - mm(o.B1.b) / 2, Y(o.Ly), mm(o.B1.b), o.Ly * k, P.conc, P.concD, { sw: 0.6 }))
  o.Y.forEach((y) => R(s0, X(0), Y(y) - mm(o.B2.b) / 2, o.Lx * k, mm(o.B2.b), P.conc, P.concD, { sw: 0.6 }))
  for (const x of o.X) for (const y of o.Y) R(s0, X(x) - mm(o.C.b) / 2, Y(y) - mm(o.C.h) / 2, mm(o.C.b), mm(o.C.h), P.concD, P.ink, { sw: 1 })
  bpVoidLayer(s0, o, P, X, Y, k, { voids: false, off: 4 })
  // gabungan per segmen balok
  const seg = new Map()
  o.EQ.forEach((e) => {
    const c = eqCol(e.k, P)
    Object.entries(e.edge || {}).forEach(([kk, g]) => {
      const hz = g.hz ?? (kk === "b" || kk === "t"), line = g.line ?? (kk === "l" ? o.X[e.i] : kk === "r" ? o.X[e.i + 1] : kk === "b" ? o.Y[e.j] : o.Y[e.j + 1]), base = g.base ?? (hz ? o.X[e.i] : o.Y[e.j])
      const a0 = base + g.t0 - 0.05, a1 = base + g.t1 + 0.05
      if (hz) { ln(s0, X(a0), Y(line), X(a1), Y(line), c, 6, { opacity: 0.85 }); ln(s0, X((a0 + a1) / 2), Y((e.y0 + e.y1) / 2), X((a0 + a1) / 2), Y(line), c, 1, { "stroke-dasharray": "3 3" }) }
      else { ln(s0, X(line), Y(a0), X(line), Y(a1), c, 6, { opacity: 0.85 }); ln(s0, X((e.x0 + e.x1) / 2), Y((a0 + a1) / 2), X(line), Y((a0 + a1) / 2), c, 1, { "stroke-dasharray": "3 3" }) }
      const key = g.beam, away = hz ? ((e.y0 + e.y1) / 2 > line ? -1 : 1) : ((e.x0 + e.x1) / 2 > line ? -1 : 1), cur = seg.get(key) || { P: 0, hz, line, mid: (a0 + a1) / 2, c, away, Wm: 0 }
      cur.P += g.P; cur.Wm = Math.max(cur.Wm, e.W); seg.set(key, cur)
    })
    R(s0, X(e.x0), Y(e.y1), e.a * k, e.b * k, c, c, { sw: 1, op: 0.75 }).setAttribute("rx", 2)
    if (e.vo) { const r = R(s0, X(e.vo.x0), Y(e.vo.y1), (e.vo.x1 - e.vo.x0) * k, (e.vo.y1 - e.vo.y0) * k, "none", "#fff", { sw: 1 }); r.setAttribute("stroke-dasharray", "3 2") }
    const tag = String(e.nm).slice(0, 14), wt = `${nf(toDisp("F", e.W), 1)} ${uF}`, tx = `${tag} · ${wt}`, cx = X((e.x0 + e.x1) / 2), cy = Y((e.y0 + e.y1) / 2)
    if (e.a * k > tx.length * 5.4 && e.b * k > 15) T(s0, cx, cy + 4, tx, { c: "#fff", fs: 9, b: true, a: "middle" })
    else if (e.a * k > 46 && e.b * k >= 26) { T(s0, cx, cy, tag, { c: "#fff", fs: 9, b: true, a: "middle" }); T(s0, cx, cy + 12, wt, { c: "#fff", fs: 8.5, a: "middle" }) }
    else { const top = e.y1 < o.Ly - 0.6, t = T(s0, cx, top ? Y(e.y1) - 6 : Y(e.y0) + 13, tx, { c, fs: 9, b: true, a: "middle" }); const n = s0.lastChild; n.setAttribute("stroke", P.bg); n.setAttribute("stroke-width", "3"); n.setAttribute("paint-order", "stroke") }
  })
  seg.forEach((g) => {
    if (g.P < 0.15 * g.Wm) return     // bagian kecil (< 15 % berat) hanya ditandai garis; angkanya di tabel
    const tx = g.hz ? X(g.mid) : X(g.line) + g.away * 9, ty = g.hz ? Y(g.line) + (g.away < 0 ? 17 : -8) : Y(g.mid) + 4
    T(s0, tx, ty, `+${nf(toDisp("F", g.P), 1)} ${uF}`, { c: g.c, fs: 10, b: true, a: g.hz ? "middle" : g.away < 0 ? "end" : "start" })
    const t = s0.lastChild; t.setAttribute("stroke", P.bg); t.setAttribute("stroke-width", "3"); t.setAttribute("paint-order", "stroke")
  })
  const yl = Y(0) + 50
  T(s0, 20, yl, L("Tiap sel tapak peralatan (± 0,1 m) dialirkan ke tepi panel terdekat (garis leleh 45°), dijumlah per balok sebagai beban garis D; balok → kolom → telapak F1.", "Each footprint cell (± 0.1 m) goes to the nearest panel edge (45° yield lines), summed per beam as a D line load; beams → columns → footing F1."), { c: P.mut, fs: 10.5 })
  T(s0, 20, yl + 17, L("Pelat panel: momen tambahan dari beban tapak (beda hingga; + = rata-rata tepi aktual & sendi, − = tepi aktual) dijumlahkan ke momen pelat;", "Slab panel: extra moments from the footprint load (finite differences; + = average of actual & pinned edges, − = actual edges) are added to the slab moments;"), { c: P.mut, fs: 10.5 })
  T(s0, 20, yl + 34, L("geser satu arah pelat di muka balok ikut memperhitungkan beban tapak di dekat tepi. Bagian < 15 % berat hanya ditandai garis (angkanya di tabel).", "one-way slab shear at the beam face includes footprint loads near the edge. Shares < 15 % of the weight are marked by a line only (values in the table)."), { c: P.mut, fs: 10.5 })
  if (o.BPL && o.BPL.lines.length) T(s0, 20, yl + 51, L("Panel ber-void (garis putus putih = void kabel): ½ berat ke tiap dudukan — balok dudukan BP (garis putus) atau balok induk; BP → balok induk sebagai beban titik.", "Panels with voids (white dashed = cable void): ½ of the weight to each seat — BP support beam (dashed) or main beam; BP → main beams as point loads."), { c: P.mut, fs: 10.5 })
  return s0
}
