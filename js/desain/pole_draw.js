// Sketsa masukan & gambar hasil modul Pondasi Power Pole: elevasi pole + kawat + guy + tiang di tanah berlapis (dengan profil defleksi & momen),
// denah lintasan (span, sudut, resultan tegangan, arah angin, guy & angkur). Warna eksplisit supaya ikut ke PDF.
import { L, nf, uName, toDisp } from "./core.js"
import { sv } from "./ui.js"
import { palette, root, T, R, path, arrow, dim, PX, scaled } from "./draw.js"
import { poleH, spans, guyGeom, wireSets } from "./pole.js"

const W = 620
const m2 = (v) => `${nf(v, 2)} m`
function dl(s, x1, y1, x2, y2, label, P, o = {}) {
  const vert = Math.abs(x2 - x1) < 1e-6, g = sv("g")
  g.append(sv("line", { x1, y1, x2, y2, stroke: P.mut, "stroke-width": 1.3 }))
  const ah = (x, y, a) => g.append(sv("polygon", { points: [[x, y], [x - 8 * Math.cos(a - 0.35), y - 8 * Math.sin(a - 0.35)], [x - 8 * Math.cos(a + 0.35), y - 8 * Math.sin(a + 0.35)]].map((p) => p.map((v) => v.toFixed(PX.d)).join(",")).join(" "), fill: P.mut }))
  const a = Math.atan2(y2 - y1, x2 - x1)
  ah(x2, y2, a); ah(x1, y1, a + Math.PI)
  s.append(g)
  if (vert) T(s, x1 + (o.left ? -8 : 8), (y1 + y2) / 2 + 5, label, { c: P.acc, fs: 11.5, b: true, a: o.left ? "end" : "start" })
  else T(s, (x1 + x2) / 2, y1 + (o.below ? 17 : -7), label, { c: P.acc, fs: 11.5, b: true, a: "middle" })
}
const base = (H, P, title) => { const s = root(W, H, P, title); T(s, 14, 22, title, { c: P.ink, fs: 12.5, b: true }); T(s, W - 14, 22, L("sketsa tidak berskala", "not to scale"), { c: P.mut, fs: 10, a: "end" }); return s }
const ground = (s, y, P, x0 = 14, x1 = W - 14) => { s.append(sv("line", { x1: x0, y1: y, x2: x1, y2: y, stroke: P.ink, "stroke-width": 2 })); for (let x = x0 + 4; x < x1; x += 16) s.append(sv("line", { x1: x, y1: y, x2: x - 8, y2: y + 8, stroke: P.mut, "stroke-width": 1 })) }
const insul = (s, x, y, P, strain) => { if (strain) { for (let i = 0; i < 3; i++) s.append(sv("ellipse", { cx: x + i * 7, cy: y, rx: 2.4, ry: 6, fill: P.acc })) } else s.append(sv("path", { d: `M${x - 5},${y} h10 l-3,-9 h-4 z`, fill: P.acc })) }

// ---------------------------------------------------------------- sketsa: tipe pole & geometri
export function skPole(st) {
  const P = palette("screen"), s = base(380, P, L("Pole, cross-arm, kawat & stub tiang", "Pole, cross-arm, wires & pile stub"))
  const H = poleH(st), gy = 320, k = 255 / Math.max(H, 1), x = 230, Y = (z) => gy - z * k
  ground(s, gy, P, 14, 470)
  R(s, x - 6, Y(st.hs), 12, st.hs * k, P.steel, null)                                   // stub
  R(s, x - 4.5, Y(H), 9, st.Lpole * k, P.steel, null)                                   // pole
  s.append(sv("line", { x1: x - 11, y1: Y(st.hs), x2: x + 11, y2: Y(st.hs), stroke: P.bad, "stroke-width": 2 }))
  T(s, x + 14, Y(st.hs) + 4, ({ cjp: L("las butt CJP", "CJP butt weld"), pjp: L("las PJP", "PJP weld"), fillet: L("las sudut", "fillet weld") })[st.wType || "cjp"], { c: P.mut, fs: 10 })
  R(s, x - 6, gy, 12, 46, P.steel, null, { op: 0.55 }); path(s, `M${x - 12},${gy + 40} l8,-5 l8,9 l8,-5`, { stroke: P.ink, "stroke-width": 1.5 })
  const strain = st.fn !== "tangent", ya = Y(st.zPh)
  s.append(sv("line", { x1: x - 62, y1: ya, x2: x + 62, y2: ya, stroke: P.steel, "stroke-width": 5, "stroke-linecap": "round" }))
  for (const dx of [-52, -20, 46]) insul(s, x + dx, ya - 4, P, strain)
  if (st.fn === "angle") { const yb = ya + 1.5 * k * 1.2; s.append(sv("line", { x1: x - 50, y1: yb, x2: x + 50, y2: yb, stroke: P.steel, "stroke-width": 4 })) }
  path(s, `M${x - 62},${ya - 10} Q${x - 120},${ya + 8} ${x - 200},${ya - 2}`, { stroke: P.ink, "stroke-width": 1.3, "stroke-dasharray": "5 4" })
  if (st.fn !== "deadend") path(s, `M${x + 62},${ya - 10} Q${x + 120},${ya + 8} ${x + 200},${ya - 2}`, { stroke: P.ink, "stroke-width": 1.3, "stroke-dasharray": "5 4" })
  if (st.sw) { const yt = Y(st.zSw); s.append(sv("circle", { cx: x, cy: yt, r: 3.5, fill: P.ink })); path(s, `M${x},${yt} Q${x - 100},${yt + 10} ${x - 200},${yt}`, { stroke: P.mut, "stroke-width": 1.1, "stroke-dasharray": "3 3" }); T(s, x - 200, yt - 6, L("static", "static"), { c: P.mut, fs: 10 }) }
  if ((st.nR || 0) > 0) { R(s, x + 7, Y(st.zR), 4, st.zR * k, P.concD, null); T(s, x + 14, Y(st.zR / 2), L(`riser ${st.nR}×`, `riser ${st.nR}×`), { c: P.mut, fs: 10 }) }
  const g = guyGeom(st)
  if (g.on) { const yg = Y(st.hG), dx = Math.min(st.hG * Math.tan(g.beta * Math.PI / 180) * k, 165); s.append(sv("line", { x1: x, y1: yg, x2: x + dx, y2: gy - 8, stroke: P.wind, "stroke-width": 2 })); R(s, x + dx - 3, gy - 12, 6, 30, P.steel, null); T(s, x + dx / 2 + 26, (yg + gy) / 2 + 52, `guy · β ${nf(g.beta, 0)}°`, { c: P.wind, fs: 11, b: true }); dl(s, x + dx + 14, yg, x + dx + 14, gy, `hG = ${m2(st.hG)}`, P, { left: true }) }
  dl(s, 104, Y(H), 104, gy, `H = ${m2(H)}`, P, { left: true })
  dl(s, 150, ya, 150, gy, `zPh = ${m2(st.zPh)}`, P, { left: true })
  dl(s, x - 26, Y(st.hs), x - 26, gy, `hs`, P, { left: true })
  T(s, 480, 70, L("Pole", "Pole"), { c: P.ink, fs: 11.5, b: true })
  T(s, 480, 88, `Ø${nf(st.Dp, 1)} × ${nf(st.tp, 2)} mm`, { c: P.acc, fs: 11.5, b: true })
  T(s, 480, 106, `${L("panjang", "length")} ${m2(st.Lpole)}`, { c: P.mut, fs: 10.5 })
  T(s, 480, 134, L("Stub / tiang", "Stub / pile"), { c: P.ink, fs: 11.5, b: true })
  T(s, 480, 152, st.type === "helical" ? `Ø${nf(st.ds, 1)} × ${nf(st.ts, 2)} mm` : `Ø${nf(st.D, 1)} × ${nf(st.t, 2)} mm`, { c: P.acc, fs: 11.5, b: true })
  T(s, 480, 170, `hs = ${m2(st.hs)}`, { c: P.mut, fs: 10.5 })
  T(s, 480, 198, L("Kepala pole", "Pole head"), { c: P.ink, fs: 11.5, b: true })
  T(s, 480, 216, `W = ${nf(toDisp("F", st.Wtop), 2)} ${uName("F")}`, { c: P.mut, fs: 10.5 })
  T(s, 480, 232, `CfA x/y = ${nf(st.CfAx, 2)}/${nf(st.CfAy, 2)} m²`, { c: P.mut, fs: 10.5 })
  return s
}

// ---------------------------------------------------------------- sketsa: denah lintasan, span & sudut
export function skSpan(st) {
  const P = palette("screen"), s = base(310, P, L("Denah lintasan: span, sudut & arah beban", "Line plan: spans, angle & load directions"))
  const cx = 300, cy = 200, sp = spans(st), th = sp.th * Math.PI / 180, r = 230
  const toS = (vx, vy, k = 1) => [cx + vy * r * k, cy - vx * r * k]                   // +Y → kanan, +X → atas (sama dengan Gambar 2)
  const d1 = [Math.sin(th / 2), Math.cos(th / 2)], d2 = [Math.sin(th / 2), -Math.cos(th / 2)]
  const line = (d, lab) => { const q = toS(...d); s.append(sv("line", { x1: cx, y1: cy, x2: q[0], y2: q[1], stroke: P.ink, "stroke-width": 2 })); const t = toS(...d, 0.72); T(s, t[0], t[1] - 10, lab, { c: P.acc, fs: 11.5, b: true, a: "middle" }) }
  line(d1, `L1 = ${nf(st.L1, 0)} m`)
  if (!sp.dead) {
    line(d2, `L2 = ${nf(st.L2, 0)} m`)
    if (sp.th > 0) { arrow(s, cx, cy, cx, cy - 60, P.arw, 3); T(s, cx + 8, cy - 50, `2T·sin(θ/2) · θ = ${nf(sp.th, 1)}°`, { c: P.arw, fs: 11, b: true }) }
  } else { const q = toS(...d1, 0.3); arrow(s, cx, cy, q[0], q[1], P.arw, 3); T(s, q[0], q[1] + 20, L("T (dead-end)", "T (dead-end)"), { c: P.arw, fs: 11, b: true, a: "middle" }) }
  const g = guyGeom(st)
  if (g.on) g.dirs.forEach((u) => { const q = toS(-u[0], -u[1], 0.42); s.append(sv("line", { x1: cx, y1: cy, x2: q[0], y2: q[1], stroke: P.wind, "stroke-width": 2, "stroke-dasharray": "6 3" })); s.append(sv("circle", { cx: q[0], cy: q[1], r: 5, fill: "none", stroke: P.wind, "stroke-width": 2 })) })
  s.append(sv("circle", { cx, cy, r: 7, fill: P.steel }))
  arrow(s, 560, 290, 560, 250, P.mut, 2); T(s, 566, 258, "+X", { c: P.mut, fs: 11, b: true })
  arrow(s, 560, 290, 600, 290, P.mut, 2); T(s, 586, 280, "+Y", { c: P.mut, fs: 11, b: true, a: "middle" })
  T(s, 14, 46, `${L("Span angin", "Wind span")} Lw = ${nf(sp.Lw, 1)} m · ${L("span berat", "weight span")} Lv = ${nf(sp.Lv, 1)} m`, { c: P.ink, fs: 11.5, b: true })
  T(s, 14, 64, sp.dead ? L("Dead-end: Lw = Lv = L1/2, tarikan penuh T arah longitudinal (+Y)", "Dead-end: Lw = Lv = L1/2, full pull T longitudinal (+Y)") : L("Lw = (L1 + L2)/2 · resultan sudut 2T·sin(θ/2) arah garis bagi (+X)", "Lw = (L1 + L2)/2 · angle resultant 2T·sin(θ/2) along the bisector (+X)"), { c: P.mut, fs: 10.5 })
  if (g.on) T(s, 14, 296, `guy: ${g.type === "angle" ? L("2 guy searah kawat", "2 in-line guys") : g.type === "dead" ? L("guy dead-end", "dead-end guy") : L("guy garis bagi", "bisector guy")} · ψ = ${nf(g.psi, 1)}°`, { c: P.wind, fs: 11, b: true })
  return s
}

// ---------------------------------------------------------------- sketsa: guy & angkur
export function skGuy(st) {
  const P = palette("screen"), s = base(300, P, L("Guy wire & tiang angkur", "Guy wire & anchor pile"))
  const gy = 200, x = 120
  ground(s, gy, P, 14, W - 14)
  R(s, x - 6, 40, 12, gy - 40, P.steel, null)
  if (!st.gType || st.gType === "none") { T(s, 250, 120, L("Tanpa guy wire (pole kantilever, mis. Type A)", "No guy wire (cantilever pole, e.g. Type A)"), { c: P.mut, fs: 12, b: true }); return s }
  const ax = 420, ay = gy - 28
  s.append(sv("line", { x1: x, y1: 60, x2: ax, y2: st.aType === "helical" ? gy : ay, stroke: P.wind, "stroke-width": 2.5 }))
  T(s, 250, 100, `${L("Guy", "Guy")} · Tpre ${nf(toDisp("F", st.Tpre), 1)} ${uName("F")}`, { c: P.wind, fs: 11.5, b: true })
  T(s, x + 14, 92, `β = ${nf(st.beta, 0)}°`, { c: P.acc, fs: 11.5, b: true })
  if (st.aType === "helical") {
    const a = Math.atan2(gy - 60, ax - x), len = 110
    s.append(sv("line", { x1: ax, y1: gy, x2: ax + Math.cos(a) * len, y2: gy + Math.sin(a) * len * 0.8, stroke: P.steel, "stroke-width": 6 }))
    ;(st.aHel || []).forEach((d, i) => { const t = len * (1 - i * 0.22), hx = ax + Math.cos(a) * t, hy = gy + Math.sin(a) * t * 0.8; s.append(sv("ellipse", { cx: hx, cy: hy, rx: Math.max(10, d / 14), ry: 4, fill: "none", stroke: P.steel, "stroke-width": 3, transform: `rotate(${(a * 180 / Math.PI + 90).toFixed(0)} ${hx} ${hy})` })) })
    T(s, 150, gy + 34, L(`Angkur helical searah guy · shaft Ø${nf(st.aDs, 0)} mm`, `Helical anchor in line with guy · shaft Ø${nf(st.aDs, 0)} mm`), { c: P.ink, fs: 11, b: true })
    T(s, 150, gy + 52, `helix ${(st.aHel || []).join("/")} mm · ${L("helix terbawah", "lead helix")} zA = ${m2(st.aZ)}`, { c: P.mut, fs: 10.5 })
  } else {
    R(s, ax - 7, gy - 40, 14, 110, P.steel, null); path(s, `M${ax - 14},${gy + 66} l8,-5 l8,9 l8,-5`, { stroke: P.ink, "stroke-width": 1.5 })
    dl(s, ax + 26, ay, ax + 26, gy, `aE = ${m2(st.aE)}`, P)
    T(s, ax + 40, gy + 40, L(`Tiang angkur pipa Ø${nf(st.aD, 1)} × ${nf(st.at, 2)} mm · L ${nf(st.aL, 2)} m`, `Anchor pipe pile Ø${nf(st.aD, 1)} × ${nf(st.at, 2)} mm · L ${nf(st.aL, 2)} m`), { c: P.ink, fs: 11, b: true, a: "middle" })
    T(s, ax + 40, gy + 58, L("cabut V = T·cosβ · lateral H = T·sinβ", "uplift V = T·cosβ · lateral H = T·sinβ"), { c: P.mut, fs: 10.5, a: "middle" })
  }
  return s
}

// ---------------------------------------------------------------- sketsa: tiang & tanah (manual / dari bank data tanah)
export function skPoleSoil(st) {
  const P = palette("screen"), s = base(320, P, L("Tiang di bawah pole & tanah", "Pile below the pole & soil"))
  const gy = 90, Lp = st.type === "helical" ? st.zTip : st.L, man = st.soilSrc === "manual"
  const tot = Math.max(Lp + 1, man ? st.layers.reduce((a, l) => a + l.h, 0) : Lp + 2), k = 200 / tot
  if (man) { let z = 0; st.layers.forEach((ly, i) => { const y0 = gy + z * k, h = Math.min(ly.h, tot - z) * k; R(s, 14, y0, 400, h, ly.type === "clay" ? P.clay : P.sand, null, { op: 0.55 }); if (h > 16) T(s, 22, y0 + 14, `${i + 1}: ${ly.type === "clay" ? "cu " + nf(toDisp("Q", ly.cu), 0) + " " + uName("Q") : "φ " + nf(ly.phi, 0) + "°"}`, { c: P.ink, fs: 10.5 }); z += ly.h }) }
  else { R(s, 14, gy, 400, tot * k, P.sand, null, { op: 0.35 }); T(s, 240, gy + 18, L("lapisan dari bank data tanah", "layers from the soil data bank"), { c: P.ink, fs: 11, b: true }) }
  ground(s, gy, P, 14, 414)
  const x = 220
  R(s, x - 7, gy - 60, 14, 60 + Lp * k, P.steel, null)
  T(s, x + 12, gy - 44, L("stub di atas tanah (hs)", "stub above grade (hs)"), { c: P.mut, fs: 10.5 })
  if (st.type === "helical") (st.helices || []).forEach((d, i) => { const z = st.zTip - i * st.ratio * d / 1000, y = gy + z * k; s.append(sv("ellipse", { cx: x, cy: y, rx: Math.max(14, d / 12), ry: 5, fill: "none", stroke: P.steel, "stroke-width": 3, transform: `rotate(-8 ${x} ${y})` })) })
  dl(s, 440, gy, 440, gy + Lp * k, `${st.type === "helical" ? "zTip" : "L"} = ${m2(Lp)}`, P)
  if (man && st.gwt < tot) { const yw = gy + st.gwt * k; s.append(sv("line", { x1: 14, y1: yw, x2: 414, y2: yw, stroke: P.water, "stroke-width": 2, "stroke-dasharray": "7 5" })); T(s, 418, yw + 4, `zw = ${m2(st.gwt)}`, { c: P.water, fs: 11, b: true }) }
  T(s, 300, gy - 12, L("z = 0 di muka tanah (puncak jalan/finish grade)", "z = 0 at grade (road centre / finish grade)"), { c: P.mut, fs: 10.5 })
  return s
}

// ---------------------------------------------------------------- gambar hasil 1: elevasi pole + tiang + guy + profil lateral
export function poleElevation(s0, out, P) {
  const { R: A, layers, gwt, Lp } = out.draw
  const Wd = 980, Hd = 780, s = root(Wd, Hd, P, L("Elevasi power pole, guy, tiang dan profil lateral", "Power pole elevation, guy, pile and lateral profiles"))
  const H = poleH(s0), g = guyGeom(s0), top = 84, depth = Math.max(Lp + 1.5, 4)
  const ky = (Hd - top - 40) / (H + depth), Y = (z) => top + (H - z) * ky
  const x0 = 20, x1 = 600, px = g.on ? 240 : 290, cad = !!P.cad
  if (cad) scaled(s, ky, { cap: L("Elevasi pole, guy, tiang & profil tanah", "Pole, guy, pile & soil profile elevation") })
  // tanah
  const bands = []
  layers.forEach((ly) => { const b = bands[bands.length - 1]; if (b && b.type === ly.type) { b.cu += ly.cu * ly.h; b.phi += ly.phi * ly.h; b.h += ly.h } else bands.push({ type: ly.type, h: ly.h, cu: ly.cu * ly.h, phi: ly.phi * ly.h }) })
  let z = 0
  for (const b of bands) {
    if (z >= depth) break
    const y0 = Y(-z), y1 = Y(-Math.min(z + b.h, depth))
    R(s, x0, y0, x1 - x0, y1 - y0, b.type === "clay" ? P.clay : P.sand, null, { op: 0.5 })
    if (y1 - y0 > 20) T(s, x0 + 8, y0 + 16, b.type === "clay" ? `${L("Lempung", "Clay")} cu ≈ ${nf(toDisp("Q", b.cu / b.h), 0)} ${uName("Q")}` : `${L("Pasir", "Sand")} φ ≈ ${nf(b.phi / b.h, 0)}°`, { c: P.ink, fs: 11, b: true })
    z += b.h
  }
  s.append(sv("line", { x1: x0, y1: Y(0), x2: x1, y2: Y(0), stroke: P.ink, "stroke-width": 2 }))
  if (gwt < depth) { const yw = Y(-gwt); s.append(sv("line", { x1: x0, y1: yw, x2: x1, y2: yw, stroke: P.water, "stroke-width": 2, "stroke-dasharray": "8 6", class: "dz-flow-line" })); T(s, x1 - 8, yw - 6, L("MAT", "GWT"), { c: P.water, fs: 11, b: true, a: "end" }) }
  // tiang & pole
  const isH = s0.type === "helical"
  const wT = cad ? (isH ? s0.ds : s0.D) / 1000 * ky : 14, wP = cad ? s0.Dp / 1000 * ky : 10
  R(s, px - wT / 2, Y(s0.hs), wT, (s0.hs + Lp) * ky, P.pile || P.steel, null, { cls: "dz-grow" })
  R(s, px - wP / 2, Y(H), wP, s0.Lpole * ky, P.steel, null)
  s.append(sv("line", { x1: px - 12, y1: Y(s0.hs), x2: px + 12, y2: Y(s0.hs), stroke: P.bad, "stroke-width": 2 }))
  if (isH) (s0.helices || []).forEach((d, i) => { const zz = s0.zTip - i * s0.ratio * d / 1000, y = Y(-zz); s.append(sv("ellipse", { cx: px, cy: y, rx: Math.max(16, d / 14), ry: 5, fill: "none", stroke: P.steel, "stroke-width": 3, transform: `rotate(-8 ${px} ${y})` })) })
  // cross-arm, isolator, kawat
  const ya = Y(s0.zPh)
  if (cad) { s.append(sv("line", { x1: px - 24, y1: ya, x2: px + 70, y2: ya, stroke: P.mut, "stroke-width": 1 })); T(s, px + 26, ya - 6, `${L("cross-arm / konduktor", "cross-arm / conductor")} +${nf(s0.zPh, 2)}`, { c: P.mut, fs: 11 }) }
  else {
  s.append(sv("line", { x1: px - 70, y1: ya, x2: px + 70, y2: ya, stroke: P.steel, "stroke-width": 6, "stroke-linecap": "round" }))
  ;[-60, -24, 54].forEach((dx) => insul(s, px + dx, ya - 5, P, s0.fn !== "tangent"))
  }
  if (s0.sw && !cad) s.append(sv("circle", { cx: px, cy: Y(s0.zSw), r: 4, fill: P.ink }))
  if ((s0.nR || 0) > 0 && !cad) R(s, px + 8, Y(s0.zR), 5, s0.zR * ky, P.concD, null)
  // guy + angkur
  const an = A.an
  if (g.on) {
    const yg = Y(s0.hG), gx = px + Math.min(s0.hG * Math.tan(g.beta * Math.PI / 180) * ky, x1 - px - 60), ya2 = Y(s0.aType === "helical" ? 0 : s0.aE)
    s.append(sv("line", { x1: px, y1: yg, x2: gx, y2: ya2, stroke: P.wind, "stroke-width": 2.5, class: "dz-draw", pathLength: 1 }))
    if (s0.aType === "helical") {
      const a = Math.atan2(ya2 - yg, gx - px), ln = s0.aZ / Math.cos(g.beta * Math.PI / 180) * ky
      s.append(sv("line", { x1: gx, y1: ya2, x2: gx + Math.cos(a) * ln, y2: ya2 + Math.sin(a) * ln, stroke: P.steel, "stroke-width": 6 }))
    } else { R(s, gx - 5, Y(s0.aE + 0.15), 10, (s0.aE + 0.15 + s0.aL) * ky, P.steel, null) }
    if (an) T(s, gx + 12, Y(s0.aE) - 10, `T ${L("maks", "max")} ${nf(toDisp("F", an.Tmax), 1)} ${uName("F")}`, { c: P.wind, fs: 12, b: true })
  }
  // beban (kombinasi ASD penentu lateral)
  const gv = A.wL || A.asd[0]
  if (gv && !cad) {
    arrow(s, px - 140, ya + 14, px - 76, ya + 14, P.arw, 3.5, "dz-bob-x"); T(s, px - 144, ya + 34, L("angin + T kawat", "wind + wire T"), { c: P.arw, fs: 11, b: true })
    T(s, x0, 52, `${L("Reaksi muka tanah", "Ground-line reactions")} ${gv.c.id}: P ${nf(toDisp("F", gv.g.P), 1)} ${uName("F")} · H ${nf(toDisp("F", gv.H), 2)} ${uName("F")} · M ${nf(toDisp("M", gv.M), 1)} ${uName("M")}`, { c: P.mut, fs: 12, b: true })
  }
  if (A.pm && A.pm.Lf) { const yf = Y(-A.pm.Lf); s.append(sv("line", { x1: px - 40, y1: yf, x2: px + 40, y2: yf, stroke: P.bad, "stroke-width": 2, "stroke-dasharray": "6 5" })); T(s, px + 46, yf + 4, `Lf = ${nf(A.pm.Lf, 2)} m`, { c: P.bad, fs: 11, b: true }) }
  dim(s, x0 + 14, Y(H), x0 + 14, Y(0), `H = ${nf(H, 2)} m`, P, 0, true)
  dim(s, x0 + 14, Y(0), x0 + 14, Y(-Lp), `${isH ? "zTip" : "L"} = ${nf(Lp, 2)} m`, P, 0, true)
  T(s, x0, 30, `${L("Power pole", "Power pole")} ${s0.ptype ? "Type " + s0.ptype : ""} · Ø${nf(s0.Dp, 1)} × ${nf(s0.tp, 2)} · ${isH ? L("tiang helical", "helical pile") + " Ø" + nf(s0.ds, 1) : L("tiang pipa", "pipe pile") + " Ø" + nf(s0.D, 1)} · ${g.on ? L("dengan guy", "guyed") : L("tanpa guy", "unguyed")}`, { c: P.ink, fs: 14, b: true })
  // profil (kanan): defleksi layan & momen LRFD di bawah muka tanah
  if (cad) return s
  const pr = out.draw.prof
  if (pr) {
    const gx0 = 630, gx1 = Wd - 16, zMax = Math.min(Lp, Math.max(5 * (A.pm.Lf || 1), 6)), kz = (Hd - top - 70) / zMax, Zr = (zz) => top + 36 + zz * kz, half = (gx1 - gx0 - 16) / 2
    const panel = (x, ttl, vals, unit, col) => {
      const mx = Math.max(...vals.map((v) => Math.abs(v)), 1e-9), kx = (half / 2 - 10) / mx, mid = x + half / 2
      R(s, x, top + 24, half, Hd - top - 56, P.fill, P.line, { rx: 10 })
      T(s, mid, top + 4, ttl, { c: P.ink, fs: 12, b: true, a: "middle" })
      s.append(sv("line", { x1: mid, y1: Zr(0), x2: mid, y2: Zr(zMax), stroke: P.line, "stroke-width": 1 }))
      for (let q = 0; q <= 4; q++) T(s, x + 4, Zr(zMax * q / 4) + 4, nf(zMax * q / 4, 1), { c: P.mut, fs: 10 })
      const pts = pr.z.map((zz, i) => [zz, vals[i]]).filter(([zz]) => zz >= -1e-9 && zz <= zMax)
      if (!pts.length) return
      const d = pts.map(([zz, v], i) => `${i ? "L" : "M"}${(mid + v * kx).toFixed(PX.d)},${Zr(zz).toFixed(PX.d)}`).join(" ")
      path(s, d + ` L${mid},${Zr(pts[pts.length - 1][0]).toFixed(PX.d)} L${mid},${Zr(pts[0][0]).toFixed(PX.d)} Z`, { fill: col, opacity: 0.16, stroke: "none", class: "dz-fade" })
      path(s, d, { stroke: col, "stroke-width": 3, "stroke-linejoin": "round", class: "dz-draw", pathLength: 1 })
      let im = 0; pts.forEach(([, v], i) => { if (Math.abs(v) > Math.abs(pts[im][1])) im = i })
      s.append(sv("circle", { cx: mid + pts[im][1] * kx, cy: Zr(pts[im][0]), r: 5, fill: col, class: "dz-pulse" }))
      T(s, mid, top + 20, `${L("maks", "max")} ${nf(Math.abs(pts[im][1]), 1)} ${unit}`, { c: col, fs: 10.5, b: true, a: "middle" })
    }
    panel(gx0, `${L("Defleksi y", "Deflection y")} · ${pr.cy}`, pr.y, "mm", P.wind)
    panel(gx0 + half + 16, `${L("Momen M", "Moment M")} · ${pr.cm}`, pr.M, uName("M"), P.arw)
    T(s, gx0, Hd - 10, L("kedalaman dari muka tanah (m) · Winkler", "depth below grade (m) · Winkler"), { c: P.mut, fs: 10.5 })
  }
  T(s, x0, Hd - 10, L("skala horizontal diperbesar", "horizontal scale exaggerated"), { c: P.mut, fs: 10.5 })
  return s
}

// ---------------------------------------------------------------- gambar hasil 2: denah lintasan, beban & guy + ringkasan reaksi
export function polePlan(s0, out, P) {
  const A = out.draw.R, Wd = 980, Hd = 560, s = root(Wd, Hd, P, L("Denah lintasan, arah beban, guy dan reaksi", "Line plan, load directions, guys and reactions"))
  const sp = spans(s0), th = sp.th * Math.PI / 180, cx = 300, cy = 290, r = 230
  T(s, 20, 30, L("Denah lintasan & guy (X = garis bagi, Y = arah kawat)", "Line plan & guys (X = bisector, Y = line direction)"), { c: P.ink, fs: 14, b: true })
  // kawat (Y vertikal di layar ke atas = +Y)
  const toS = (vx, vy) => [cx + vy * r, cy - vx * r]                 // +Y → kanan, +X → atas
  const d1 = [Math.sin(th / 2), Math.cos(th / 2)], d2 = [Math.sin(th / 2), -Math.cos(th / 2)]
  const p1 = toS(...d1), p2 = toS(...d2)
  s.append(sv("line", { x1: cx, y1: cy, x2: p1[0], y2: p1[1], stroke: P.ink, "stroke-width": 2.5 }))
  T(s, (cx + p1[0]) / 2, (cy + p1[1]) / 2 - 12, `L1 = ${nf(s0.L1, 0)} m`, { c: P.acc, fs: 12, b: true, a: "middle" })
  if (!sp.dead) { s.append(sv("line", { x1: cx, y1: cy, x2: p2[0], y2: p2[1], stroke: P.ink, "stroke-width": 2.5 })); T(s, (cx + p2[0]) / 2, (cy + p2[1]) / 2 - 12, `L2 = ${nf(s0.L2, 0)} m`, { c: P.acc, fs: 12, b: true, a: "middle" }) }
  // tarikan & resultan
  const sets = wireSets(s0), Tt = sets.reduce((a, w) => a + w.n * w.T, 0)
  arrow(s, cx, cy, cx + d1[1] * 80, cy - d1[0] * 80, P.arw, 3)
  if (!sp.dead) {
    arrow(s, cx, cy, cx + d2[1] * 80, cy - d2[0] * 80, P.arw, 3)
    if (sp.th > 0) { arrow(s, cx, cy, cx, cy - 90, P.bad, 4, "dz-bob"); T(s, cx + 8, cy - 92, `${L("resultan", "resultant")} ${nf(toDisp("F", 2 * Tt * Math.sin(th / 2)), 1)} ${uName("F")}`, { c: P.bad, fs: 12, b: true }) }
  }
  T(s, cx + d1[1] * 84, cy - d1[0] * 84 + 24, `ΣT ${nf(toDisp("F", Tt), 1)} ${uName("F")}`, { c: P.arw, fs: 11.5, b: true, a: "middle" })
  // guy
  const g = guyGeom(s0), gv = A.an ? A.rows.find((x) => x.c.kind === "ASD" && x.g.Tg >= A.an.Tmax - 1e-9) : null
  if (g.on) g.dirs.forEach((u, i) => {
    const q = toS(-u[0] * 0.62, -u[1] * 0.62)
    s.append(sv("line", { x1: cx, y1: cy, x2: q[0], y2: q[1], stroke: P.wind, "stroke-width": 2.5, "stroke-dasharray": "8 4" }))
    s.append(sv("circle", { cx: q[0], cy: q[1], r: 8, fill: "none", stroke: P.wind, "stroke-width": 2.5 }))
    const tg = gv && gv.g.guys[i] ? gv.g.guys[i].Td : 0
    T(s, q[0] + 12, q[1] + 16, `guy ${i + 1}: ${nf(toDisp("F", tg), 1)} ${uName("F")}`, { c: P.wind, fs: 11.5, b: true })
  })
  s.append(sv("circle", { cx, cy, r: 9, fill: P.steel }))
  // sumbu
  arrow(s, 60, 520, 60, 470, P.mut, 2); T(s, 68, 478, "+X", { c: P.mut, fs: 11, b: true })
  arrow(s, 60, 520, 110, 520, P.mut, 2); T(s, 114, 524, "+Y", { c: P.mut, fs: 11, b: true })
  T(s, 20, Hd - 12, `θ = ${nf(sp.th, 1)}° · Lw = ${nf(sp.Lw, 1)} m · Lv = ${nf(sp.Lv, 1)} m${g.on ? ` · ψ = ${nf(g.psi, 1)}° · β = ${nf(g.beta, 0)}°` : ""}`, { c: P.mut, fs: 11 })
  // ringkasan reaksi muka tanah per kasus dasar (kanan)
  const bx = 600, by = 60
  R(s, bx, by, Wd - bx - 20, Hd - by - 30, P.fill, P.line, { rx: 12 })
  T(s, bx + 16, by + 26, L("Beban di muka tanah per kasus (tanpa guy)", "Ground-line loads per case (without guy)"), { c: P.ink, fs: 12.5, b: true })
  const cols = [L("Kasus", "Case"), `P`, `Hx`, `Hy`, `M`], cw = [70, 62, 62, 62, 80]
  let yy = by + 52, xx = bx + 16
  cols.forEach((c, i) => { T(s, xx, yy, c, { c: P.mut, fs: 11, b: true }); xx += cw[i] })
  const C = out.draw.cases, lab = { D: "D", Do: "Do (T)", Wx: "Wx", Wy: "Wy", B: "B" }
  for (const k of ["D", "Do", "Wx", "Wy", "B"]) {
    const v = C[k]; if (!v || v.every((x) => Math.abs(x) < 1e-9)) continue
    yy += 22; xx = bx + 16
    ;[lab[k], nf(toDisp("F", v[0]), 1), nf(toDisp("F", v[1]), 2), nf(toDisp("F", v[2]), 2), nf(toDisp("M", Math.hypot(v[3], v[4])), 1)].forEach((c, i) => { T(s, xx, yy, c, { c: P.ink, fs: 11.5, b: i === 0 }); xx += cw[i] })
  }
  yy += 34
  T(s, bx + 16, yy, `${L("Satuan", "Units")}: ${uName("F")}, ${uName("M")}`, { c: P.mut, fs: 10.5 })
  const gov = [[L("Lateral penentu", "Governing lateral"), A.wL], [L("Tekan penentu", "Governing compression"), A.wP], [L("Struktur penentu", "Governing structure"), A.wS]]
  for (const [t, r] of gov) {
    if (!r) continue
    yy += 26
    T(s, bx + 16, yy, `${t}: ${r.c.id}`, { c: P.ink, fs: 11.5, b: true })
    yy += 18
    T(s, bx + 24, yy, `P ${nf(toDisp("F", r.g.P), 1)} · H ${nf(toDisp("F", r.H), 2)} · M ${nf(toDisp("M", r.M), 1)}${r.g.Tg ? ` · T guy ${nf(toDisp("F", r.g.Tg), 1)}` : ""}`, { c: P.mut, fs: 11 })
  }
  return s
}
