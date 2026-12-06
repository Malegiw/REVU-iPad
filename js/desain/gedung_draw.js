// Gambar SVG modul Gedung Control Room: denah struktur, potongan melintang & memanjang, denah rangka atap, selubung momen, detail penampang, sketsa.
import { L, nf } from "./core.js"
import { sv } from "./ui.js"
import { palette, root, T, R, path, dim } from "./draw.js"
import { gridL, gridN, cName } from "./gedung.js"
import { secOf } from "./pipesup.js"

const pts = (a) => a.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")
const bubble = (s, x, y, t, P) => { s.append(sv("circle", { cx: x, cy: y, r: 12, fill: P.bg, stroke: P.ink, "stroke-width": 1.4 })); T(s, x, y + 1, t, { c: P.ink, fs: 10.5, b: true, a: "middle", base: "middle" }) }
const gl = (s, d, P) => path(s, d, { stroke: P.mut, "stroke-width": 0.9, "stroke-dasharray": "12 4 2 4" })
const ln = (s, x1, y1, x2, y2, c, w = 1.5, o = {}) => s.append(sv("line", { x1, y1, x2, y2, stroke: c, "stroke-width": w, "stroke-linecap": "round", ...o }))
const vdim = (s, x, y1, y2, txt, P, left = false) => { ln(s, x, y1, x, y2, P.mut, 1); ln(s, x - 5, y1, x + 5, y1, P.mut, 1.4); ln(s, x + 5, y2, x - 5, y2, P.mut, 1.4); T(s, left ? x - 8 : x + 8, (y1 + y2) / 2, txt, { c: P.mut, fs: 11, base: "middle", a: left ? "end" : "start" }); halo(s.lastChild, P) }
// latar tipis di belakang teks dimensi yang melintas arsir tanah
const halo = (t, P) => { if (t && t.setAttribute) { t.setAttribute("stroke", P.bg); t.setAttribute("stroke-width", "3"); t.setAttribute("paint-order", "stroke"); t.setAttribute("stroke-linejoin", "round") } }
const hatchGround = (s, x0, x1, y, P) => { ln(s, x0, y, x1, y, P.ink, 1.6); for (let x = x0; x < x1; x += 14) ln(s, x, y, x - 8, y + 8, P.mut, 0.9) }

// ---------------------------------------------------------------- denah struktur lantai
export function planDraw(o, P) {
  const W = 980, H = 700, s = root(W, H, P, L("Denah struktur lantai", "Floor framing plan"))
  const { X: XS, Y: YS, Lx, Ly, C, B1, B2, sx, sy } = o
  const k = Math.min((W - 250) / Lx, (H - 270) / Ly), x0 = 130 + (W - 250 - Lx * k) / 2, yb = H - 100 - (H - 270 - Ly * k) / 2
  const X = (x) => x0 + x * k, Y = (y) => yb - y * k, mm = (v) => Math.max(v / 1000 * k, 3)
  T(s, 20, 30, L(`Denah struktur lantai (+${nf(o.geo.hF, 2)} m) — kolom, balok, pelat`, `Floor framing plan (+${nf(o.geo.hF, 2)} m) — columns, beams, slab`), { c: P.ink, fs: 14, b: true })
  for (let i = 0; i < sx.length; i++) for (let j = 0; j < sy.length; j++) {
    R(s, X(XS[i]), Y(YS[j + 1]), sx[i] * k, sy[j] * k, P.concL, "none", { op: 0.75 })
    const cx = X(XS[i] + sx[i] / 2), cy = Y(YS[j] + sy[j] / 2)
    T(s, cx, cy - 6, `S${i * sy.length + j + 1}`, { c: P.ink, fs: 11, b: true, a: "middle" })
    T(s, cx, cy + 10, `t ${nf(o.tS, 0)}`, { c: P.mut, fs: 10, a: "middle" })
  }
  XS.forEach((x, i) => { gl(s, `M${X(x)} ${Y(Ly) - 34} V${Y(0) + 34}`, P); bubble(s, X(x), Y(Ly) - 48, gridN(i), P) })
  YS.forEach((y, j) => { gl(s, `M${X(0) - 34} ${Y(y)} H${X(Lx) + 34}`, P); bubble(s, X(0) - 48, Y(y), gridL(j), P) })
  XS.forEach((x) => R(s, X(x) - mm(B1.b) / 2, Y(Ly), mm(B1.b), Ly * k, P.conc, P.concD, { sw: 0.8 }))
  YS.forEach((y) => R(s, X(0), Y(y) - mm(B2.b) / 2, Lx * k, mm(B2.b), P.conc, P.concD, { sw: 0.8 }))
  for (const x of XS) for (const y of YS) R(s, X(x) - mm(C.b) / 2, Y(y) - mm(C.h) / 2, mm(C.b), mm(C.h), P.concD, P.ink, { sw: 1.2 })
  XS.forEach((x) => sy.forEach((v, j) => T(s, X(x) + mm(B1.b) / 2 + 3, Y(YS[j] + v / 2) - 12, "B1", { c: P.steel, fs: 9.5, b: true })))
  YS.forEach((y) => sx.forEach((v, i) => T(s, X(XS[i] + v / 2) + 14, Y(y) - mm(B2.b) / 2 - 3, "B2", { c: P.steel, fs: 9.5, b: true })))
  // dimensi
  const yd = Y(Ly) - 78
  sx.forEach((v, i) => dim(s, X(XS[i]), yd, X(XS[i + 1]), yd, `${nf(v, 2)}`, P))
  dim(s, X(0), yd - 22, X(Lx), yd - 22, `${nf(Lx, 2)} m`, P)
  const xd = X(0) - 82
  sy.forEach((v, j) => vdim(s, xd, Y(YS[j]), Y(YS[j + 1]), nf(v, 2), P))
  vdim(s, xd - 34, Y(0), Y(Ly), `${nf(Ly, 2)}`, P, true)
  // keterangan
  const yl = Y(0) + 54
  T(s, 20, yl, `${L("Kolom", "Column")} K1 ${C.b}×${C.h} · B1 ${B1.b}×${B1.h} · B2 ${B2.b}×${B2.h} · ${L("pelat", "slab")} ${nf(o.tS, 0)} mm`, { c: P.ink, fs: 11.5 })
  T(s, 20, yl + 18, `${L("Pelat lapangan", "Slab bottom")}: X ${o.SX.pos.b.txt} · Y ${o.SY.pos.b.txt} — ${L("tumpuan (atas)", "supports (top)")}: X ${o.SX.neg.b.txt} · Y ${o.SY.neg.b.txt} — ${L("tepi luar (atas)", "exterior edge (top)")}: X ${o.SX.ext.b.txt} · Y ${o.SY.ext.b.txt}`, { c: P.mut, fs: 10.5 })
  return s
}

// ---------------------------------------------------------------- potongan melintang (bidang Y–Z) pada as X ke-k
export function sectionT(o, P, F, fd) {
  const W = 980, H = 640, G = o.geo, s = root(W, H, P, L("Potongan melintang", "Cross-section"))
  const Df = fd ? fd.Df : 1.5, ymin = -G.ov - 1.2, ymax = o.Ly + G.ov + 1.6, zmin = -Df - 0.4, zmax = G.zRidge + 0.7
  const k = Math.min((W - 170) / (ymax - ymin), (H - 120) / (zmax - zmin)), X = (y) => 70 + (y - ymin) * k, Z = (z) => H - 50 - (z - zmin) * k, mm = (v) => Math.max(v / 1000 * k, 2.5)
  const zr = (y) => G.hE + (o.Ly / 2 - Math.abs(y - o.Ly / 2)) * Math.tan(G.th * Math.PI / 180)
  T(s, 20, 30, L(`Potongan melintang — as ${gridN(F.k)} (rangka pemikul momen arah Y + kuda-kuda baja)`, `Cross-section — line ${gridN(F.k)} (Y moment frame + steel roof)`), { c: P.ink, fs: 14, b: true })
  hatchGround(s, X(ymin), X(ymax), Z(0), P)
  T(s, X(ymax) - 4, Z(0) - 6, "±0,00", { c: P.mut, fs: 10.5, a: "end" })
  const C = o.C, cw = mm(C.h), zt = -G.dT
  o.Y.forEach((y) => {
    if (fd) { R(s, X(y) - fd.L / 2 * k, Z(-Df + fd.t), fd.L * k, fd.t * k, P.conc, P.concD, { sw: 1.2 }); R(s, X(y) - fd.L / 2 * k - 0.1 * k, Z(-Df), fd.L * k + 0.2 * k, 0.05 * k, P.concL, "none") }
    R(s, X(y) - cw / 2, Z(G.hE), cw, (G.hE - (fd ? -Df + fd.t : zt - o.TB.h / 1000)) * k, P.concD, P.ink, { sw: 1 })
  })
  for (let j = 0; j < o.ny; j++) {
    const a = X(o.Y[j]) + cw / 2, b = X(o.Y[j + 1]) - cw / 2
    R(s, a, Z(zt), b - a, mm(o.TB.h), P.conc, P.concD, { sw: 1 })
    R(s, a, Z(G.hF), b - a, mm(o.B1.h), P.conc, P.concD, { sw: 1 })
    R(s, a, Z(G.hE), b - a, mm(o.RB.h), P.conc, P.concD, { sw: 1 })
  }
  R(s, X(0) - cw / 2, Z(G.hF), o.Ly * k + cw, mm(o.tS), P.concD, "none", { op: 0.75 })
  // dinding tepi (AAC + plester)
  const tw = mm(o.inp.tW + 2 * o.inp.tPl)
  for (const y of [0, o.Ly]) {
    R(s, X(y) + (y === 0 ? -cw / 2 - tw : cw / 2), Z(G.hE - o.RB.h / 1000), tw, (G.hE - o.RB.h / 1000 - G.hF) * k, P.fillS, P.mut, { sw: 0.8, op: 0.8 })
    R(s, X(y) + (y === 0 ? -cw / 2 - tw : cw / 2), Z(G.hF - o.B1.h / 1000), tw, (G.hF - o.B1.h / 1000 - zt) * k, P.fillS, P.mut, { sw: 0.8, op: 0.8 })
  }
  // rafter, king post, gording, penutup atap
  const dR = secOf(o.inp.rafSec).d / 1000, ys = [-G.ov, o.Ly / 2, o.Ly + G.ov]
  path(s, `M${pts(ys.map((y) => [X(y), Z(zr(y) + dR / 2)]))}`, { stroke: P.steel, "stroke-width": Math.max(dR * k, 4), "stroke-linejoin": "round" })
  G.posts.forEach((j) => { const y = o.Y[j]; ln(s, X(y), Z(G.hE), X(y), Z(zr(y)), P.steel, Math.max(secOf(o.inp.kpSec).d / 1000 * k * 0.6, 3)) })
  const cs = Math.cos(G.th * Math.PI / 180), dp = 0.15, step = o.inp.pSp * cs
  for (const side of [-1, 1]) for (let y = -G.ov + 0.1; y <= o.Ly / 2 - 0.05; y += step) {
    const yy = side < 0 ? y : o.Ly - y, zz = zr(yy) + dR
    R(s, X(yy) - 3, Z(zz + dp), 6, dp * k, P.steel, "none")
  }
  path(s, `M${pts(ys.map((y) => [X(y), Z(zr(y) + dR + dp + 0.03)]))}`, { stroke: P.acc, "stroke-width": 2 })
  // dimensi
  const xr = X(o.Ly + G.ov) + 26
  vdim(s, xr, Z(0), Z(G.hF), `+${nf(G.hF, 2)}`, P); vdim(s, xr, Z(G.hF), Z(G.hE), `${nf(G.hE - G.hF, 2)}`, P); vdim(s, xr, Z(G.hE), Z(G.zRidge), `${nf(G.rise, 2)}`, P)
  vdim(s, xr + 56, Z(0), Z(G.zRidge), `+${nf(G.zRidge, 2)}`, P)
  if (fd) vdim(s, X(ymin) + 20, Z(0), Z(-Df), `Df ${nf(Df, 2)}`, P, true)
  if (G.dT > 0) vdim(s, X(ymin) + 50, Z(0), Z(zt), `dTB ${nf(G.dT, 2)}`, P, true)
  const yb = Z(zmin) + 30
  o.sy.forEach((v, j) => dim(s, X(o.Y[j]), yb, X(o.Y[j + 1]), yb, `${nf(v, 2)}`, P))
  if (G.ov > 0) { dim(s, X(-G.ov), yb, X(0), yb, nf(G.ov, 2), P); dim(s, X(o.Ly), yb, X(o.Ly + G.ov), yb, nf(G.ov, 2), P) }
  o.Y.forEach((y, j) => bubble(s, X(y), Z(zmin) + 4, gridL(j), P))
  T(s, X(o.Ly * 0.25), Z(zr(o.Ly * 0.25) + dR) - 26, `θ = ${nf(G.th, 1)}°`, { c: P.acc, fs: 12, b: true, a: "middle" })
  T(s, X(o.Ly / 2), Z(G.zRidge + dR) - 34, `${L("rafter", "rafter")} ${secOf(o.inp.rafSec).nm} · ${L("gording", "purlin")} ${cName(o.inp.pur)} @ ${nf(o.inp.pSp, 2)} m`, { c: P.steel, fs: 11, a: "middle" })
  const yb1 = (o.Y[0] + o.Y[1]) / 2
  T(s, X(yb1), Z(G.hF) + 24, `B1 ${o.B1.b}×${o.B1.h} · ${L("pelat", "slab")} ${nf(o.tS, 0)}`, { c: P.mut, fs: 10.5, a: "middle" })
  T(s, X(yb1), Z(G.hE) + 22, `${L("balok ring", "ring beam")} ${o.RB.b}×${o.RB.h}`, { c: P.mut, fs: 10.5, a: "middle" })
  T(s, X(yb1), Z(zt) + mm(o.TB.h) + 16, `${L("sloof", "tie beam")} ${o.TB.b}×${o.TB.h}`, { c: P.mut, fs: 10.5, a: "middle" })
  return s
}

// ---------------------------------------------------------------- potongan memanjang (bidang X–Z) pada as Y ke-k
export function sectionL(o, P, F, fd) {
  const W = 980, H = 560, G = o.geo, s = root(W, H, P, L("Potongan memanjang", "Longitudinal section"))
  const Df = fd ? fd.Df : 1.5, xmin = -1.2, xmax = o.Lx + 1.6, zmin = -Df - 0.4, zmax = G.zRidge + 0.6
  const k = Math.min((W - 170) / (xmax - xmin), (H - 110) / (zmax - zmin)), X = (x) => 70 + (x - xmin) * k, Z = (z) => H - 46 - (z - zmin) * k, mm = (v) => Math.max(v / 1000 * k, 2.5)
  const edge = F.k === 0 || F.k === o.ny
  T(s, 20, 30, L(`Potongan memanjang — as ${gridL(F.k)} (rangka pemikul momen arah X)`, `Longitudinal section — line ${gridL(F.k)} (X moment frame)`), { c: P.ink, fs: 14, b: true })
  hatchGround(s, X(xmin), X(xmax), Z(0), P)
  // siluet atap (bubungan) di belakang
  R(s, X(0), Z(G.zRidge), o.Lx * k, (G.zRidge - G.hE) * k, P.concL, "none", { op: 0.45 })
  ln(s, X(0), Z(G.zRidge), X(o.Lx), Z(G.zRidge), P.steel, 2, { "stroke-dasharray": "8 5" })
  T(s, X(o.Lx / 2), Z(G.zRidge) - 8, L("bubungan (di belakang)", "ridge (behind)"), { c: P.mut, fs: 10.5, a: "middle" })
  const cw = mm(o.C.b), zt = -G.dT
  o.X.forEach((x) => {
    if (fd) R(s, X(x) - fd.B / 2 * k, Z(-Df + fd.t), fd.B * k, fd.t * k, P.conc, P.concD, { sw: 1.2 })
    R(s, X(x) - cw / 2, Z(G.hE), cw, (G.hE - (fd ? -Df + fd.t : zt - o.TB.h / 1000)) * k, P.concD, P.ink, { sw: 1 })
  })
  for (let i = 0; i < o.nx; i++) {
    const a = X(o.X[i]) + cw / 2, b = X(o.X[i + 1]) - cw / 2
    R(s, a, Z(zt), b - a, mm(o.TB.h), P.conc, P.concD, { sw: 1 })
    R(s, a, Z(G.hF), b - a, mm(o.B2.h), P.conc, P.concD, { sw: 1 })
    R(s, a, Z(G.hE), b - a, mm(o.RB.h), P.conc, P.concD, { sw: 1 })
    if (edge) { R(s, a, Z(G.hE - o.RB.h / 1000), b - a, (G.hE - o.RB.h / 1000 - G.hF) * k, P.fillS, "none", { op: 0.35 }); R(s, a, Z(G.hF - o.B2.h / 1000), b - a, (G.hF - o.B2.h / 1000 - zt) * k, P.fillS, "none", { op: 0.35 }) }
  }
  R(s, X(0) - cw / 2, Z(G.hF), o.Lx * k + cw, mm(o.tS), P.concD, "none", { op: 0.75 })
  const xr = X(o.Lx) + 40
  vdim(s, xr, Z(0), Z(G.hF), `+${nf(G.hF, 2)}`, P); vdim(s, xr, Z(G.hF), Z(G.hE), nf(G.hE - G.hF, 2), P); vdim(s, xr, Z(G.hE), Z(G.zRidge), nf(G.rise, 2), P)
  const yb = Z(zmin) + 28
  o.sx.forEach((v, i) => dim(s, X(o.X[i]), yb, X(o.X[i + 1]), yb, nf(v, 2), P))
  o.X.forEach((x, i) => bubble(s, X(x), Z(zmin) + 4, gridN(i), P))
  const xb1 = (o.X[0] + o.X[1]) / 2
  T(s, X(xb1), Z(G.hF) + 22, `B2 ${o.B2.b}×${o.B2.h}`, { c: P.mut, fs: 10.5, a: "middle" })
  T(s, X(xb1), Z(G.hE) + 20, `${L("balok ring", "ring beam")} ${o.RB.b}×${o.RB.h}`, { c: P.mut, fs: 10.5, a: "middle" })
  return s
}

// ---------------------------------------------------------------- denah rangka atap
export function roofPlan(o, P) {
  const W = 980, H = 640, G = o.geo, s = root(W, H, P, L("Denah rangka atap", "Roof framing plan"))
  const y0 = -G.ov, y1 = o.Ly + G.ov, k = Math.min((W - 250) / o.Lx, (H - 210) / (y1 - y0)), x0 = 130 + (W - 250 - o.Lx * k) / 2, yb = H - 96 - (H - 210 - (y1 - y0) * k) / 2
  const X = (x) => x0 + x * k, Y = (y) => yb - (y - y0) * k, I = o.inp
  T(s, 20, 30, L("Denah rangka atap — rafter, gording, trekstang, ikatan angin", "Roof framing plan — rafters, purlins, sag rods, bracing"), { c: P.ink, fs: 14, b: true })
  R(s, X(0), Y(y1), o.Lx * k, (y1 - y0) * k, P.concL, P.line, { op: 0.45, sw: 1 })
  o.X.forEach((x, i) => { gl(s, `M${X(x)} ${Y(y1) - 30} V${Y(y0) + 30}`, P); bubble(s, X(x), Y(y1) - 44, gridN(i), P) })
  o.Y.forEach((y, j) => { gl(s, `M${X(0) - 30} ${Y(y)} H${X(o.Lx) + 30}`, P); bubble(s, X(0) - 44, Y(y), gridL(j), P) })
  // gording (jarak miring pSp → horizontal pSp·cosθ), dari tepi overhang ke bubungan, simetris
  const cs = Math.cos(G.th * Math.PI / 180), ps = []
  for (let y = y0 + 0.1; y <= o.Ly / 2 - 0.05; y += I.pSp * cs) ps.push(y)
  ps.push(o.Ly / 2 - 0.08)
  for (const y of ps) for (const yy of [y, o.Ly - y]) ln(s, X(0), Y(yy), X(o.Lx), Y(yy), P.steel, 1.4)
  // trekstang
  const nS = Math.max(0, Math.round(I.nSag))
  for (let i = 0; i < o.nx; i++) for (let m = 1; m <= nS; m++) { const x = o.X[i] + o.sx[i] * m / (nS + 1); ln(s, X(x), Y(y0 + 0.1), X(x), Y(y1 - 0.1), P.acc, 1.2, { "stroke-dasharray": "5 4" }) }
  // ikatan angin silang di bentang ujung
  const nP = Math.max(1, Math.round(I.brPan))
  for (const i of [...new Set([0, o.nx - 1])]) for (const [a, b] of [[0, o.Ly / 2], [o.Ly / 2, o.Ly]]) for (let p = 0; p < nP; p++) {
    const ya = a + (b - a) * p / nP, yb2 = a + (b - a) * (p + 1) / nP
    ln(s, X(o.X[i]), Y(ya), X(o.X[i + 1]), Y(yb2), P.bad, 1.3); ln(s, X(o.X[i]), Y(yb2), X(o.X[i + 1]), Y(ya), P.bad, 1.3)
  }
  // rafter, bubungan, king post
  o.X.forEach((x) => ln(s, X(x), Y(y0), X(x), Y(y1), P.steel, 4.5))
  ln(s, X(0), Y(o.Ly / 2), X(o.Lx), Y(o.Ly / 2), P.ink, 1.4, { "stroke-dasharray": "14 5" })
  T(s, X(o.Lx) + 8, Y(o.Ly / 2) + 4, L("bubungan", "ridge"), { c: P.mut, fs: 10.5 })
  o.X.forEach((x) => G.posts.forEach((j) => s.append(sv("circle", { cx: X(x), cy: Y(o.Y[j]), r: 5, fill: P.bg, stroke: P.steel, "stroke-width": 2 }))))
  // keterangan
  const yl = Y(y0) + 52
  T(s, 20, yl, `${L("Rafter", "Rafter")} ${secOf(I.rafSec).nm} · ${L("king post", "king post")} ${secOf(I.kpSec).nm} (○) · ${L("gording", "purlin")} ${cName(I.pur)} @ ${nf(I.pSp, 2)} m ${L("miring", "on slope")}`, { c: P.ink, fs: 11.5 })
  T(s, 20, yl + 18, `${L("Trekstang", "Sag rods")} Ø${I.dSag} — ${nS} ${L("baris per bentang", "rows per bay")} (- -) · ${L("ikatan angin", "bracing")} Ø${I.dBr} ${L("silang di bentang ujung", "X-braced in end bays")} (${nP} ${L("panel per sisi", "panels per side")}) · ${L("overhang", "overhang")} ${nf(G.ov, 2)} m`, { c: P.mut, fs: 10.5 })
  return s
}

// ---------------------------------------------------------------- selubung momen LRFD rangka (kN·m)
export function bmdDraw(o, P, F, env, title) {
  const W = 980, H = 560, s = root(W, H, P, title)
  const xs = F.nodes.map((n) => n.x), zs = F.nodes.map((n) => n.z), xmin = Math.min(...xs) - 0.6, xmax = Math.max(...xs) + 0.6, zmin = Math.min(...zs) - 0.6, zmax = Math.max(...zs) + 0.8
  const k = Math.min((W - 120) / (xmax - xmin), (H - 110) / (zmax - zmin)), X = (x) => 60 + (x - xmin) * k, Z = (z) => H - 40 - (z - zmin) * k
  T(s, 20, 30, title, { c: P.ink, fs: 14, b: true })
  let mAbs = 1e-6; env.forEach((e) => e.forEach(([a, b]) => { mAbs = Math.max(mAbs, Math.abs(a), Math.abs(b)) }))
  const sc = 0.55 / mAbs * Math.min(...o.sy.concat(o.sx)) * k * 0.5
  F.el.forEach((e, q) => { const a = F.nodes[e.i], b = F.nodes[e.j]; ln(s, X(a.x), Z(a.z), X(b.x), Z(b.z), P.ink, e.g === "raf" || e.g === "ovh" || e.g === "post" ? 2.2 : 1.6) })
  const peaks = []
  for (const [ix, col, op] of [[0, P.acc, 0.28], [1, P.wind, 0.28]]) F.el.forEach((e, q) => {
    const a = F.nodes[e.i], b = F.nodes[e.j], g = F.geo[q], n = [-g.s, g.c], poly = [[X(a.x), Z(a.z)]]
    env[q].forEach((v, t) => { const m = v[ix], px = a.x + (b.x - a.x) * t / 4, pz = a.z + (b.z - a.z) * t / 4; poly.push([X(px - n[0] * m * sc / k), Z(pz - n[1] * m * sc / k)]); if (Math.abs(m) > 0.12 * mAbs) peaks.push({ m, x: px - n[0] * m * sc / k, z: pz - n[1] * m * sc / k, g: e.g }) })
    poly.push([X(b.x), Z(b.z)])
    s.append(sv("polygon", { points: pts(poly), fill: col, "fill-opacity": op, stroke: col, "stroke-width": 1 }))
  })
  // label puncak: maks per kelompok elemen & tanda
  const best = new Map()
  for (const p of peaks) { const key = `${p.g}|${p.m > 0 ? "+" : "-"}`; const b = best.get(key); if (!b || Math.abs(p.m) > Math.abs(b.m)) best.set(key, p) }
  best.forEach((p) => T(s, X(p.x), Z(p.z) + (p.m > 0 ? 14 : -6), nf(p.m, 1), { c: p.m > 0 ? P.acc : P.wind, fs: 10.5, b: true, a: "middle" }))
  T(s, 20, H - 12, L(`Oranye: momen positif maks (sagging, digambar di sisi tarik) · biru: momen negatif · satuan kN·m · selubung semua kombinasi LRFD (pola beban hidup lantai)`, `Orange: max positive moment (sagging, drawn on tension side) · blue: negative moment · kN·m · envelope of all LRFD combinations (floor live patterns)`), { c: P.mut, fs: 10.5 })
  return s
}

// ---------------------------------------------------------------- detail penampang kolom & balok
export function secDraw(o, P, typ) {
  const items = [{ nm: L("Kolom K1", "Column K1"), b: o.C.b, h: o.C.h, col: true }, ...typ.map((t) => ({ nm: t.g, b: t.sec.b, h: t.sec.h, r: t.r, side: t.side }))]
  const W = 980, cw = W / items.length, H = 430, s = root(W, H, P, L("Detail penampang", "Section details"))
  const mx = Math.max(...items.map((i) => Math.max(i.b, i.h))), k = Math.min(150 / mx, (cw - 40) / mx)
  T(s, 20, 30, L("Detail penampang (tipikal, penentu tiap kelompok)", "Section details (typical, governing per group)"), { c: P.ink, fs: 14, b: true })
  const cov = o.inp.cov
  items.forEach((it, n) => {
    const cx = cw * n + cw / 2, cy = 70 + 150 / 2 + 20, w = it.b * k, h = it.h * k, x0 = cx - w / 2, y0 = cy - h / 2
    R(s, x0, y0, w, h, P.conc, P.ink, { sw: 1.6 })
    const ds = it.col ? o.colDes[0].st[0].ds : it.r.st.ds, c = (cov + ds / 2) * k
    R(s, x0 + c, y0 + c, w - 2 * c, h - 2 * c, "none", P.steel, { sw: 1.4, rx: 3 })
    const bar = (x, y, d) => s.append(sv("circle", { cx: x, cy: y, r: Math.max(d / 2 * k, 2.4), fill: P.reb }))
    if (it.col) {
      const dbC = o.inp.dbC
      o.bars.forEach((b) => bar(cx + b.x * k, cy - b.y * k, dbC))
      const nl = o.nfX
      for (let t = 1; t < nl - 1; t++) { const xx = x0 + c + (w - 2 * c) * t / (nl - 1), yy = y0 + c + (h - 2 * c) * t / (nl - 1); ln(s, xx, y0 + c, xx, y0 + h - c, P.steel, 1); ln(s, x0 + c, yy, x0 + w - c, yy, P.steel, 1) }
      const d0 = o.colDes.reduce((a, x) => (x.st[0].sLo < a.st[0].sLo ? x : a)).st[0], d1 = o.colDes.reduce((a, x) => (x.st[1].sLo < a.st[1].sLo ? x : a)).st[1]
      T(s, cx, y0 + h + 22, `${it.nm} ${it.b}×${it.h}`, { c: P.ink, fs: 12, b: true, a: "middle" })
      T(s, cx, y0 + h + 40, `${o.inp.nbC} D${dbC} · ρ ${nf(o.rhoC * 100, 2)} %`, { c: P.ink, fs: 11, a: "middle" })
      T(s, cx, y0 + h + 57, `${L("bawah", "lower")}: ${nl}×${nl} D${d0.ds}-${d0.sLo} (ℓo)`, { c: P.mut, fs: 10.5, a: "middle" })
      T(s, cx, y0 + h + 73, `${L("atas", "upper")}: D${d1.ds}-${d1.sLo} ℓo ${nf(d1.lo, 0)} / ${d1.sOut}`, { c: P.mut, fs: 10.5, a: "middle" })
      return
    }
    const r = it.r, rowT = y0 + c + (r.top.db / 2 + ds / 2) * k, rowB = y0 + h - c - (r.bot.db / 2 + ds / 2) * k
    const row = (n2, db, y) => { for (let q = 0; q < n2; q++) bar(x0 + c + (ds / 2 + db / 2) * k + (w - 2 * c - (ds + db) * k) * (n2 > 1 ? q / (n2 - 1) : 0.5), y, db) }
    row(r.top.n, r.top.db, rowT); row(r.bot.n, r.bot.db, rowB)
    if (it.side) for (let q = 1; q <= it.side.n; q++) { const y = rowT + (rowB - rowT) * q / (it.side.n + 1); bar(x0 + c + (ds / 2 + it.side.db / 2) * k, y, it.side.db); bar(x0 + w - c - (ds / 2 + it.side.db / 2) * k, y, it.side.db) }
    T(s, cx, y0 + h + 22, `${it.nm} ${it.b}×${it.h}`, { c: P.ink, fs: 12, b: true, a: "middle" })
    T(s, cx, y0 + h + 40, `${L("atas", "top")} ${r.top.n}D${r.top.db} · ${L("bawah", "bot.")} ${r.bot.n}D${r.bot.db}`, { c: P.ink, fs: 11, a: "middle" })
    T(s, cx, y0 + h + 57, `${r.st.nl}${L("kaki", "-leg")} D${r.st.ds}-${r.st.sH} / ${r.st.sO}`, { c: P.mut, fs: 10.5, a: "middle" })
    if (it.side) T(s, cx, y0 + h + 73, `${L("torsi", "torsion")}: 2×${it.side.n} D${it.side.db} ${L("sisi", "side")}`, { c: P.mut, fs: 10.5, a: "middle" })
  })
  T(s, 20, H - 14, L("Sengkang: jarak di daerah sendi plastis (2h dari muka kolom / ℓo) / di luarnya. Kait sengkang 135° + 6db (≥ 75 mm).", "Hoops: spacing within the plastic-hinge region (2h from column face / ℓo) / outside it. 135° hooks + 6db (≥ 75 mm)."), { c: P.mut, fs: 10.5 })
  return s
}

// ---------------------------------------------------------------- sketsa formulir (simbol dimensi)
export function skGedung(st) {
  const P = palette("screen"), W = 620, H = 300, s = root(W, H, P, L("Gedung control room: simbol dimensi", "Control room building: dimension symbols"))
  const gy = 240, x0 = 120, x1 = 470, hF = 50, hE = 160, rise = 50, ov = 34
  hatchGround(s, 40, 600, gy, P)
  for (const x of [x0, (x0 + x1) / 2, x1]) R(s, x - 7, gy - hE, 14, hE + 24, P.concD, P.ink, { sw: 1 })
  R(s, x0, gy - hF, x1 - x0, 12, P.conc, P.concD, { sw: 1 }); R(s, x0, gy - hE, x1 - x0, 10, P.conc, P.concD, { sw: 1 }); R(s, x0, gy + 12, x1 - x0, 10, P.conc, P.concD, { sw: 1 })
  path(s, `M${x0 - ov} ${gy - hE + ov * rise / ((x1 - x0) / 2)} L${(x0 + x1) / 2} ${gy - hE - rise} L${x1 + ov} ${gy - hE + ov * rise / ((x1 - x0) / 2)}`, { stroke: P.steel, "stroke-width": 4 })
  ln(s, (x0 + x1) / 2, gy - hE, (x0 + x1) / 2, gy - hE - rise, P.steel, 3)
  vdim(s, x1 + 34, gy, gy - hF, `hF ${nf(st.hF, 2)}`, P); vdim(s, x1 + 86, gy, gy - hE, `hE ${nf(st.hE, 2)}`, P)
  vdim(s, x0 - 24, gy, gy + 12, `dTB ${nf(st.dTB ?? 0, 2)}`, P, true)
  T(s, (x0 + x1) / 2 + 40, gy - hE - rise + 4, `θ ${nf(st.th, 0)}°`, { c: P.acc, fs: 12, b: true })
  dim(s, x1, gy - hE - 20, x1 + ov, gy - hE - 20, L("ov", "ov"), P)
  T(s, x0, gy + 50, L(`Bentang X: ${st.sx} · bentang Y: ${st.sy} (m)`, `X spans: ${st.sx} · Y spans: ${st.sy} (m)`), { c: P.mut, fs: 11 })
  return s
}
