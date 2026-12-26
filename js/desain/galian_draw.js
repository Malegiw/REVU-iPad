// Gambar modul Pekerjaan Tanah: peta galian/timbunan, potongan memanjang & melintang, neraca volume, kurva angkut massa,
// sketsa parameter, model 3D (tanah asli, platform rencana berwarna galian/timbunan, lereng tepi).
import { L, nf, toDisp, uName } from "./core.js"
import { sv } from "./ui.js"
import { root, T, palette, PX, scaled } from "./draw.js"
import { lineChart } from "./chart.js"
import { Scene } from "./view3d.js"

export const Ld = (v) => toDisp("m", v), uM = () => uName("m")
export const fV = (v, d = 1) => `${nf(v, d)} m³`
const fE = (v) => nf(Ld(v), uM() === "m" ? 2 : 2)
export const cutC = (P) => (P.dark ? "#E3935F" : "#B5602F")
export const fillC = (P) => (P.dark ? "#73A9DD" : "#3B76B5")
const hex = (h) => { const n = parseInt(String(h).replace("#", ""), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
export const mix = (a, b, t) => { const x = hex(a), y = hex(b); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * Math.max(0, Math.min(1, t))).toString(16).padStart(2, "0")).join("") }
const sgn = (v, d = 2) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${nf(Math.abs(Ld(v)), d)}`
const niceTicks = (lo, hi, n = 5) => {
  const span = hi - lo || 1, raw = span / n, mag = 10 ** Math.floor(Math.log10(raw)), f = raw / mag, st = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag, out = []
  for (let v = Math.ceil(lo / st) * st; v <= hi + st * 1e-6; v += st) out.push(+v.toPrecision(10))
  return out
}
const halo = (s, x, y, txt, P, o = {}) => s.append(sv("text", { x, y, fill: o.c || P.ink, "font-size": ((o.fs || 10.5) * 1.18).toFixed(1), "font-weight": o.b ? 700 : 400, "text-anchor": o.a || "middle", "font-family": "Helvetica, Arial, sans-serif", stroke: P.bg, "stroke-width": 3.5, "stroke-linejoin": "round", "paint-order": "stroke" }, txt))
const poly = (s, pts, o) => s.append(sv("polygon", { points: pts.map((p) => `${p[0].toFixed(PX.d)},${p[1].toFixed(PX.d)}`).join(" "), ...o }))
const pl = (s, pts, o) => s.append(sv("polyline", { points: pts.map((p) => `${p[0].toFixed(PX.d)},${p[1].toFixed(PX.d)}`).join(" "), fill: "none", ...o }))

// ---------------------------------------------------------------- peta galian / timbunan
export function planMap(R, P, o = {}) {
  const I = R.I, { nx, ny, dx, dy } = I, W = 960
  const k = Math.min((W - 170) / R.Lx, 470 / R.Ly), pw = R.Lx * k, ph = R.Ly * k, H = ph + 168
  const s = root(W, H, P, L("Peta kedalaman galian dan timbunan", "Cut and fill depth map"))
  const ox = 74, oy = 64, X = (x) => ox + x * k, Y = (y) => oy + ph - y * k
  T(s, 24, 32, L("Peta galian / timbunan — kedalaman di titik grid (+ galian, − timbunan)", "Cut / fill map — depth at grid nodes (+ cut, − fill)"), { c: P.ink, fs: 13, b: true })
  scaled(s, k, { cap: L("Denah grid elevasi, garis nol & garis potongan", "Level grid, zero line & section lines"), lay: { line: "GRID", acc: "ANOTASI", "*": "TANAH" } })
  const hAbs = Math.max(Math.abs(R.hMax), Math.abs(R.hMin), 0.05), cC = cutC(P), fC = fillC(P)
  for (const c of R.cells) {
    const col = c.hm >= 0 ? mix(P.bg, cC, 0.14 + 0.66 * c.hm / hAbs) : mix(P.bg, fC, 0.14 + 0.66 * -c.hm / hAbs)
    s.append(sv("rect", { x: X(c.i * dx), y: Y((c.j + 1) * dy), width: dx * k, height: dy * k, fill: P.cad ? "none" : col, stroke: P.line, "stroke-width": 0.8 }))
  }
  s.append(sv("rect", { x: ox, y: oy, width: pw, height: ph, fill: "none", stroke: P.ink, "stroke-width": 1.6 }))
  for (const g of R.zero) s.append(sv("line", { x1: X(g[0]), y1: Y(g[1]), x2: X(g[2]), y2: Y(g[3]), stroke: P.ink, "stroke-width": 2.2, "stroke-dasharray": "6 4" }))
  // garis potongan
  if (o.secJ != null) { const y = Y(o.secJ * dy); s.append(sv("line", { x1: ox - 14, y1: y, x2: ox + pw + 14, y2: y, stroke: P.acc, "stroke-width": 1.8, "stroke-dasharray": "14 4 3 4" })); halo(s, 22, y + 5, "A", P, { c: P.acc, b: true, fs: 12 }); halo(s, ox + pw + 22, y + 5, "A", P, { c: P.acc, b: true, fs: 12 }) }
  if (o.secI != null) { const x = X(o.secI * dx); s.append(sv("line", { x1: x, y1: oy - 14, x2: x, y2: oy + ph + 14, stroke: P.acc, "stroke-width": 1.8, "stroke-dasharray": "14 4 3 4" })); halo(s, x, oy - 20, "B", P, { c: P.acc, b: true, fs: 12 }); halo(s, x, oy + ph + 38, "B", P, { c: P.acc, b: true, fs: 12 }) }
  const sx = dx * k, sy = dy * k, showH = sx >= 40 && sy >= 26, showE = sx >= 86 && sy >= 52
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = X(i * dx), y = Y(j * dy), h = R.h[j][i]
    s.append(sv("circle", { cx: x, cy: y, r: 2.6, fill: P.ink }))
    if (showH) halo(s, x + 4, y - 5, sgn(h), P, { c: h >= 0 ? cC : fC, b: true, a: "start", fs: 9.5 })
    if (showE) { halo(s, x + 4, y + 12, `${L("asli", "EGL")} ${fE(I.zg[j][i])}`, P, { c: P.mut, a: "start", fs: 8.5 }); halo(s, x + 4, y + 24, `FGL ${fE(R.f[j][i])}`, P, { c: P.mut, a: "start", fs: 8.5 }) }
  }
  const stepI = sx >= 38 ? 1 : Math.ceil(38 / sx), stepJ = sy >= 22 ? 1 : Math.ceil(22 / sy)
  for (let i = 0; i < nx; i += stepI) T(s, X(i * dx), oy + ph + 18, nf(Ld(i * dx), 1), { c: P.mut, fs: 9.5, a: "middle" })
  for (let j = 0; j < ny; j += stepJ) T(s, ox - 8, Y(j * dy) + 4, nf(Ld(j * dy), 1), { c: P.mut, fs: 9.5, a: "end" })
  T(s, ox + pw + 30, oy + ph + 18, `x (${uM()})`, { c: P.ink, fs: 10.5 })
  T(s, 20, oy - 12, `y (${uM()})`, { c: P.ink, fs: 10.5 })
  // legenda
  const lx = ox, ly = H - 52
  if (!P.cad) for (let q = 0; q < 10; q++) {
    s.append(sv("rect", { x: lx + q * 14, y: ly, width: 14, height: 12, fill: mix(P.bg, fC, 0.8 - q * 0.07), stroke: "none" }))
    s.append(sv("rect", { x: lx + 160 + q * 14, y: ly, width: 14, height: 12, fill: mix(P.bg, cC, 0.17 + q * 0.07), stroke: "none" }))
  }
  T(s, lx, ly + 28, `${L("timbunan", "fill")} ${sgn(R.hMin)} ${uM()}`, { c: fC, fs: 10, b: true })
  T(s, lx + 160, ly + 28, `${L("galian", "cut")} ${sgn(R.hMax)} ${uM()}`, { c: cC, fs: 10, b: true })
  s.append(sv("line", { x1: lx + 330, y1: ly + 6, x2: lx + 370, y2: ly + 6, stroke: P.ink, "stroke-width": 2.2, "stroke-dasharray": "6 4" }))
  T(s, lx + 378, ly + 10, L("garis nol (batas galian/timbunan)", "zero line (cut/fill boundary)"), { c: P.ink, fs: 10 })
  T(s, W - 24, ly + 10, `FGL ${L("tengah", "centre")} ${fE(R.z0)} ${uM()} · Sx ${nf(I.Sx, 2)} % · Sy ${nf(I.Sy, 2)} %`, { c: P.ink, fs: 10, a: "end", b: true })
  T(s, W - 24, ly + 28, `${L("galian", "cut")} ${fV(R.VcT)} · ${L("timbunan", "fill")} ${fV(R.VfT)}`, { c: P.mut, fs: 10, a: "end" })
  return s
}

// ---------------------------------------------------------------- potongan
// profil sepanjang garis grid: ax = "x" (baris j tetap) atau "y" (kolom i tetap)
function profile(R, ax, idx) {
  const I = R.I, n = ax === "x" ? I.nx : I.ny, d = ax === "x" ? I.dx : I.dy, pts = []
  for (let t = 0; t < n; t++) {
    const [i, j] = ax === "x" ? [t, idx] : [idx, t]
    pts.push({ u: t * d, e: I.zg[j][i], s: R.s[j][i], f: R.f[j][i], g: R.g[j][i], h: R.h[j][i] })
  }
  return pts
}
function sectionPanel(s, R, P, ax, idx, oy, H, W, lab) {
  const I = R.I, pr = profile(R, ax, idx), Lr = pr[pr.length - 1].u
  const bw = (p) => (p.h > 0 ? I.mc * p.h : -I.mf * p.h)
  const ext = Math.max(bw(pr[0]), bw(pr[pr.length - 1]), 0) + Math.max(2, 0.04 * Lr)
  const u0 = -ext, u1 = Lr + ext
  let zLo = Math.min(...pr.map((p) => Math.min(p.g, p.s))), zHi = Math.max(...pr.map((p) => Math.max(p.e, p.f)))
  const pad = Math.max(0.3, (zHi - zLo) * 0.15); zLo -= pad; zHi += pad
  const m = { l: 74, r: 24, t: 34, b: 34 }, pw = W - m.l - m.r, ph = H - m.t - m.b, kx = pw / (u1 - u0)
  const veMax = (ph / (zHi - zLo)) / kx, VE = [1, 2, 2.5, 5, 10, 20, 25, 50, 100]
  let ve = 1; if (!P.cad) for (const v of VE) if (v <= veMax) ve = v
  const ky = kx * ve, zc = (zLo + zHi) / 2
  const X = (u) => m.l + (u - u0) * kx, Y = (z) => oy + m.t + ph / 2 - (z - zc) * ky
  if (P.cad) { if (s.cad) s.cad.v.push({ y0: oy - 5, u: kx, t: lab }); else scaled(s, kx, { v: [], t: lab, lay: { "*": "TANAH", acc: "MUKA", line: "GRID" } }) }
  T(s, 24, oy + 22, `${lab} — ${ax === "x" ? `y = ${nf(Ld(idx * I.dy), 1)}` : `x = ${nf(Ld(idx * I.dx), 1)}`} ${uM()}${P.cad ? "" : ` · ${L("skala tegak", "vertical scale")} ×${nf(ve, ve % 1 ? 1 : 0)}`}`, { c: P.ink, fs: 12.5, b: true })
  // grid elevasi
  for (const z of niceTicks(Y(zHi) < oy + m.t ? zc - ph / 2 / ky : zLo, zc + ph / 2 / ky, 4)) {
    const y = Y(z); if (y < oy + m.t - 2 || y > oy + m.t + ph + 2) continue
    s.append(sv("line", { x1: m.l, x2: m.l + pw, y1: y, y2: y, stroke: P.line, "stroke-width": 0.7 }))
    T(s, m.l - 6, y + 4, nf(Ld(z), 2), { c: P.mut, fs: 9, a: "end" })
  }
  T(s, m.l - 6, oy + m.t - 4, `El. (${uM()})`, { c: P.mut, fs: 9, a: "end" })
  const cC = cutC(P), fC = fillC(P)
  // isian galian / timbunan antar titik (dipecah di titik nol)
  for (let t = 0; t < pr.length - 1; t++) {
    const a = pr[t], b = pr[t + 1]
    const part = (p, q, k) => {
      const pts = [[X(p.u), Y(p.s)], [X(q.u), Y(q.s)], [X(q.u), Y(q.g)], [X(p.u), Y(p.g)]]
      poly(s, pts, { fill: k > 0 ? cC : fC, opacity: 0.32, stroke: "none" })
    }
    if (a.h * b.h >= 0) part(a, b, a.h + b.h)
    else { const r = a.h / (a.h - b.h), mid = { u: a.u + (b.u - a.u) * r, s: a.s + (b.s - a.s) * r, g: a.g + (b.g - a.g) * r }; part(a, mid, a.h); part(mid, b, b.h) }
  }
  // lapis permukaan (antara FGL & formasi)
  if (I.tSurf > 0) poly(s, [...pr.map((p) => [X(p.u), Y(p.f)]), ...pr.slice().reverse().map((p) => [X(p.u), Y(p.g)])], { fill: P.concL, stroke: P.concD, "stroke-width": 0.6, opacity: 0.9 })
  // lereng tepi & tanah di luar grid (diasumsikan datar)
  const ends = [[pr[0], -1], [pr[pr.length - 1], 1]]
  for (const [p, dir] of ends) {
    const w = bw(p), uT = p.u + dir * w
    if (Math.abs(p.h) > 1e-4) poly(s, [[X(p.u), Y(p.g)], [X(p.u), Y(p.s)], [X(uT), Y(p.s)]], { fill: p.h > 0 ? cC : fC, opacity: 0.32, stroke: "none" })
    pl(s, [[X(p.u), Y(p.g)], [X(uT), Y(p.s)]], { stroke: p.h > 0 ? cC : fC, "stroke-width": 2 })
    pl(s, [[X(p.u), Y(p.e)], [X(p.u + dir * ext), Y(p.e)]], { stroke: P.mut, "stroke-width": 1.2, "stroke-dasharray": "2 3" })
    if (Math.abs(p.h) > 1e-4) halo(s, X(p.u + dir * w / 2) + dir * 6, Y((p.g + p.s) / 2) + (p.h > 0 ? -6 : 14), `1:${nf(p.h > 0 ? I.mc : I.mf, 1)}`, P, { c: p.h > 0 ? cC : fC, fs: 9.5, b: true })
  }
  pl(s, pr.map((p) => [X(p.u), Y(p.e)]), { stroke: P.ink, "stroke-width": 1.8 })
  if (I.tTop > 0) pl(s, pr.map((p) => [X(p.u), Y(p.s)]), { stroke: P.mut, "stroke-width": 1, "stroke-dasharray": "5 3" })
  pl(s, pr.map((p) => [X(p.u), Y(p.f)]), { stroke: P.acc, "stroke-width": 2.6 })
  for (const p of pr) s.append(sv("line", { x1: X(p.u), x2: X(p.u), y1: oy + m.t + ph, y2: oy + m.t + ph + 5, stroke: P.mut }))
  const st = Math.max(1, Math.ceil(42 / ((pr[1].u - pr[0].u) * kx)))
  pr.forEach((p, t) => { if (t % st === 0 || t === pr.length - 1) T(s, X(p.u), oy + m.t + ph + 18, nf(Ld(p.u), 1), { c: P.mut, fs: 9, a: "middle" }) })
  // legenda baris
  const lg = [[P.ink, L("tanah asli", "existing ground"), ""], ...(I.tTop > 0 ? [[P.mut, L("setelah kupas tanah pucuk", "after topsoil strip"), "5 3"]] : []), [P.acc, L("muka rencana (FGL)", "finished level (FGL)"), ""]]
  let lx = W - m.r - 10
  for (const [c, t, da] of lg.reverse()) { const tw = t.length * 5.6 + 34; lx -= tw; s.append(sv("line", { x1: lx, x2: lx + 22, y1: oy + 18, y2: oy + 18, stroke: c, "stroke-width": 2.2, ...(da ? { "stroke-dasharray": da } : {}) })); T(s, lx + 27, oy + 22, t, { c: P.mut, fs: 9.5 }) }
}
export function sections(R, P, o = {}) {
  const W = 960, Hp = 280, s = root(W, Hp * 2 + 10, P, L("Potongan galian timbunan", "Cut and fill sections"))
  sectionPanel(s, R, P, "x", o.secJ ?? 0, 0, Hp, W, L("Potongan A–A (memanjang x)", "Section A–A (along x)"))
  sectionPanel(s, R, P, "y", o.secI ?? 0, Hp + 10, Hp, W, L("Potongan B–B (melintang y)", "Section B–B (along y)"))
  return s
}

// ---------------------------------------------------------------- neraca volume
export function volBars(R, P) {
  const W = 960, rows = [
    [L("Galian total (asli)", "Total cut (bank)"), R.VcT, cutC(P), L(`lepas ${nf(R.lo(R.VcT), 0)}`, `loose ${nf(R.lo(R.VcT), 0)}`)],
    [L("Galian layak dipakai", "Usable cut"), R.Bu, mix(P.bg, cutC(P), 0.6), `${nf(R.I.use, 0)} %`],
    [L("Kebutuhan timbunan (asli)", "Fill requirement (bank)"), R.Bf, fillC(P), L(`padat ${nf(R.VfT, 0)}`, `compacted ${nf(R.VfT, 0)}`)],
    [L("Impor tanah timbun (asli)", "Imported fill (bank)"), R.Bimp, P.bad, L(`lepas ${nf(R.lo(R.Bimp), 0)} · ${R.tr.imp} rit`, `loose ${nf(R.lo(R.Bimp), 0)} · ${R.tr.imp} trips`)],
    [L("Buang hasil galian (asli)", "Surplus to disposal (bank)"), R.Bexp, P.mut, L(`lepas ${nf(R.lo(R.Bexp), 0)} · ${R.tr.exp} rit`, `loose ${nf(R.lo(R.Bexp), 0)} · ${R.tr.exp} trips`)],
    [L("Tanah pucuk dikupas", "Topsoil stripped"), R.VTop, P.dark ? "#7E9A63" : "#7C8F55", L(`lepas ${nf(R.lo(R.VTop), 0)}`, `loose ${nf(R.lo(R.VTop), 0)}`)],
  ]
  const H = 70 + rows.length * 46, s = root(W, H, P, L("Neraca volume pekerjaan tanah", "Earthwork volume balance"))
  T(s, 24, 32, L("Neraca volume (m³)", "Volume balance (m³)"), { c: P.ink, fs: 13, b: true })
  const vmax = Math.max(...rows.map((r) => r[1]), 1), x0 = 290, bwMax = W - x0 - 230
  rows.forEach(([lab, v, c, sub], i) => {
    const y = 56 + i * 46
    T(s, x0 - 12, y + 17, lab, { c: P.ink, fs: 11, a: "end" })
    s.append(sv("rect", { x: x0, y: y + 4, width: Math.max(1.5, bwMax * v / vmax), height: 20, fill: c, rx: 3 }))
    T(s, x0 + Math.max(1.5, bwMax * v / vmax) + 8, y + 18, fV(v), { c: P.ink, fs: 11, b: true })
    T(s, x0 + Math.max(1.5, bwMax * v / vmax) + 8, y + 34, sub, { c: P.mut, fs: 9.5 })
  })
  return s
}

// ---------------------------------------------------------------- kurva angkut massa
export function massChart(R, P) {
  return lineChart(P, { title: L("Kurva angkut massa sepanjang x (ekuivalen padat, tanpa lereng)", "Mass haul along x (compacted equivalent, slopes excluded)"),
    xLab: `x (${uM()})`, yLab: L("volume kumulatif (m³)", "cumulative volume (m³)"),
    series: [{ pts: R.mass.map(([x, v]) => [Ld(x), v]), c: P.acc, name: L("Σ (galian·layak·(1 − susut) − timbunan)", "Σ (cut·usable·(1 − shrink) − fill)"), fill: true }],
    hlines: [{ y: 0, c: P.mut }], W: 760, H: 380 })
}

// ---------------------------------------------------------------- sketsa parameter
export function sketch(st, P) {
  const W = 640, H = 236, s = root(W, H, P, L("Sketsa parameter pekerjaan tanah", "Earthwork parameter sketch"))
  const cC = cutC(P), fC = fillC(P), yF = 120, eL = 62, eR = 178, xL = 120, xR = 520
  const eAt = (x) => eL + (eR - eL) * (x - 40) / 560
  const mc = Math.max(0.3, st.mc || 1), mf = Math.max(0.3, st.mf || 1.5)
  // galian kiri: dari formasi naik ke tanah asli
  const xCut = (() => { let x = xL; for (let k = 0; k < 60; k++) { const xn = xL - mc * (yF + 8 - eAt(x)) * 0.9; if (Math.abs(xn - x) < 0.2) break; x = xn } return x })()
  const xFill = (() => { let x = xR; for (let k = 0; k < 60; k++) { const xn = xR + mf * (eAt(x) - (yF + 8)) * 0.9; if (Math.abs(xn - x) < 0.2) break; x = xn } return x })()
  const xz = 40 + (yF + 8 - eL) / (eR - eL) * 560
  poly(s, [[xCut, eAt(xCut)], [xL, yF + 8], [Math.min(xz, xR), yF + 8], [Math.min(xz, xR), eAt(Math.min(xz, xR))]], { fill: cC, opacity: 0.3 })
  poly(s, [[Math.max(xz, xL), yF + 8], [xR, yF + 8], [xFill, eAt(xFill)], [Math.max(xz, xL), eAt(Math.max(xz, xL))]], { fill: fC, opacity: 0.3 })
  s.append(sv("rect", { x: xL, y: yF, width: xR - xL, height: 8, fill: P.concL, stroke: P.concD, "stroke-width": 0.8 }))
  pl(s, [[40, eL], [600, eR]], { stroke: P.ink, "stroke-width": 1.8 })
  pl(s, [[40, eL + 6], [600, eR + 6]], { stroke: P.mut, "stroke-width": 1, "stroke-dasharray": "5 3" })
  pl(s, [[xCut, eAt(xCut)], [xL, yF + 8]], { stroke: cC, "stroke-width": 2 })
  pl(s, [[xR, yF + 8], [xFill, eAt(xFill)]], { stroke: fC, "stroke-width": 2 })
  pl(s, [[xL, yF], [xR, yF]], { stroke: P.acc, "stroke-width": 2.4 })
  T(s, 48, eL - 10, L("tanah asli", "existing ground"), { c: P.ink, fs: 10.5 })
  T(s, 600, eR + 24, L(`kupas tanah pucuk ${nf(st.tTop ?? 0, 2)} m`, `topsoil strip ${nf(st.tTop ?? 0, 2)} m`), { c: P.mut, fs: 10, a: "end" })
  T(s, 440, yF - 10, `FGL · ${L("lapis permukaan", "surfacing")} ${nf(st.tSurf ?? 0, 2)} m`, { c: P.acc, fs: 10.5, a: "middle", b: true })
  T(s, 165, yF - 4, L("galian", "cut"), { c: cC, fs: 11, b: true, a: "middle" })
  T(s, 486, yF + 22, L("timbunan", "fill"), { c: fC, fs: 11, b: true, a: "middle" })
  halo(s, (xCut + xL) / 2 - 10, (eAt(xCut) + yF + 8) / 2 + 4, `1 : ${nf(mc, 1)}`, P, { c: cC, b: true, a: "end" })
  halo(s, (xR + xFill) / 2 + 10, (eAt(xFill) + yF + 8) / 2 + 4, `1 : ${nf(mf, 1)}`, P, { c: fC, b: true, a: "start" })
  T(s, 24, H - 14, L("Lereng 1 V : m H. Galian dihitung dari muka setelah kupas sampai muka formasi (FGL − lapis permukaan).", "Slopes 1 V : m H. Cut is measured from the stripped surface down to formation (FGL − surfacing)."), { c: P.mut, fs: 9.5 })
  return s
}

// ---------------------------------------------------------------- 3D
export function earth3d(R) {
  const I = R.I, { nx, ny, dx, dy } = I, P = palette("screen"), cC = cutC(P), fC = fillC(P)
  let zLo = Infinity, zHi = -Infinity
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { zLo = Math.min(zLo, R.s[j][i], R.g[j][i]); zHi = Math.max(zHi, I.zg[j][i], R.f[j][i]) }
  const relief = Math.max(zHi - zLo, 0.3), plan = Math.max(R.Lx, R.Ly), VE = [1, 2, 2.5, 5, 10]
  let ve = 1; for (const v of VE) if (v <= (0.22 * plan) / relief) ve = v
  zLo -= 0.4
  const Z = (z) => (z - zLo) * ve
  const S = new Scene({ title: L("Pekerjaan tanah", "Earthwork"), view: { yaw: -38, pitch: 30 }, modes: [
    { id: "cf", lab: L("Galian/timbunan + tanah asli", "Cut/fill + existing"), show: ["e", "p", "b", "lab"], op: { e: 0.38 } },
    { id: "p", lab: L("Platform rencana", "Design platform"), show: ["p", "b", "lab"] },
    { id: "e", lab: L("Tanah asli", "Existing ground"), show: ["e", "lab"] }] })
  const hAbs = Math.max(Math.abs(R.hMax), Math.abs(R.hMin), 0.05), base = P.dark ? "#55534E" : "#D9D3C7"
  for (const c of R.cells) {
    const { i, j } = c, x0 = i * dx, x1 = x0 + dx, y0 = j * dy, y1 = y0 + dy
    S.face([[x0, y0, Z(I.zg[j][i])], [x1, y0, Z(I.zg[j][i + 1])], [x1, y1, Z(I.zg[j + 1][i + 1])], [x0, y1, Z(I.zg[j + 1][i])]], "grass", { g: "e", lw: 0.6 })
    const col = c.hm >= 0 ? mix(base, cC, 0.25 + 0.65 * c.hm / hAbs) : mix(base, fC, 0.25 + 0.65 * -c.hm / hAbs)
    S.face([[x0, y0, Z(R.f[j][i])], [x1, y0, Z(R.f[j][i + 1])], [x1, y1, Z(R.f[j + 1][i + 1])], [x0, y1, Z(R.f[j + 1][i])]], col, { g: "p", lw: 0.6 })
  }
  // lereng tepi: dari tepi platform ke luar sejauh m·|h| sampai muka tanah asli
  const wOf = (h) => (h > 0 ? I.mc * h : -I.mf * h)
  const node = (i, j) => ({ x: i * dx, y: j * dy, f: R.f[j][i], s: R.s[j][i], h: R.h[j][i] })
  const sideN = (a, b) => { const ux = b.x - a.x, uy = b.y - a.y, l = Math.hypot(ux, uy) || 1; return [uy / l, -ux / l] }
  const bat = (a, b, n) => {
    const quad = (p, q) => {
      const hp = (p.h + q.h) / 2
      S.face([[p.x, p.y, Z(p.f)], [q.x, q.y, Z(q.f)], [q.x + n[0] * wOf(q.h), q.y + n[1] * wOf(q.h), Z(q.s)], [p.x + n[0] * wOf(p.h), p.y + n[1] * wOf(p.h), Z(p.s)]], hp >= 0 ? "soilD" : "fillS", { g: "b", lw: 0.6 })
    }
    if (a.h * b.h >= 0) quad(a, b)
    else { const r = a.h / (a.h - b.h), m = { x: a.x + (b.x - a.x) * r, y: a.y + (b.y - a.y) * r, f: a.f + (b.f - a.f) * r, s: a.s + (b.s - a.s) * r, h: 0 }; quad(a, m); quad(m, b) }
  }
  const segs = R.ring.map(([i1, j1, i2, j2]) => [node(i1, j1), node(i2, j2)])
  segs.forEach(([a, b]) => bat(a, b, sideN(a, b)))
  // sudut: kipas seperempat lingkaran
  for (let k = 0; k < segs.length; k++) {
    const [a, b] = segs[k], [c, d] = segs[(k + 1) % segs.length], n1 = sideN(a, b), n2 = sideN(c, d)
    if (Math.abs(n1[0] * n2[0] + n1[1] * n2[1]) > 0.99) continue
    const w = wOf(b.h); if (w < 1e-3) continue
    const t1 = Math.atan2(n1[1], n1[0]); let t2 = Math.atan2(n2[1], n2[0]); if (t2 < t1) t2 += 2 * Math.PI
    const N = 5
    for (let q = 0; q < N; q++) {
      const ta = t1 + (t2 - t1) * q / N, tb = t1 + (t2 - t1) * (q + 1) / N
      S.face([[b.x, b.y, Z(b.f)], [b.x + w * Math.cos(tb), b.y + w * Math.sin(tb), Z(b.s)], [b.x + w * Math.cos(ta), b.y + w * Math.sin(ta), Z(b.s)]], b.h >= 0 ? "soilD" : "fillS", { g: "b", lw: 0.5, ed: [false, true, false] })
    }
  }
  S.label([R.xc, R.yc, Z(R.z0)], `FGL ${fE(R.z0)} ${uM()}`, { k: "tag" })
  if (R.hMax > 0.01 && R.iMax) { const [i, j] = R.iMax; S.label([i * dx, j * dy, Z(R.f[j][i])], `${L("galian", "cut")} ${nf(Ld(R.hMax), 2)} ${uM()}`, { k: "tag" }) }
  if (R.hMin < -0.01 && R.iMin) { const [i, j] = R.iMin; S.label([i * dx, j * dy, Z(R.f[j][i])], `${L("timbunan", "fill")} ${nf(Ld(-R.hMin), 2)} ${uM()}`, { k: "tag" }) }
  S.label([0, 0, Z(R.s[0][0]) - 0.3 * ve], `${L("skala tegak", "vertical scale")} ×${nf(ve, ve % 1 ? 1 : 0)}`, { k: "txt" })
  return S
}
