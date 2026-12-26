// Tanggul tangki (tank bund / dike): tata letak tangki di dalam tanggul, kapasitas tampung bersih (NFPA 30 §22.11.2), tinggi dinding,
// geometri tanggul tanah, gambar denah / potongan / kurva kapasitas, dan model 3D. Satuan: m, m³. Fungsi murni (tanpa DOM kecuali gambar).
import { L, nf, rad } from "./core.js"
import { root, T, dim, PX, scaled } from "./draw.js"
import { sv } from "./ui.js"
import { Scene } from "./view3d.js"
import { clipHalf, polyProps } from "./dinding.js"

export const vTank = (t) => Math.PI / 4 * t.D * t.D * t.HL
export const TANK0 = () => [{ id: "T-101", D: 15, Hs: 12.2, HL: 11.0, hp: 0.6 }, { id: "T-102", D: 15, Hs: 12.2, HL: 11.0, hp: 0.6 }, { id: "T-103", D: 10, Hs: 9.8, HL: 9.0, hp: 0.5 }]
const okT = (t) => t && t.D > 0 && t.HL > 0
// jarak antar dinding tangki: NFPA 30 Tabel 22.4.2.1 — ⅙ jumlah diameter tangki bersebelahan (atap terapung / atap tetap D ≤ 45 m), ≥ 0,9 m
export const spNfpa = (D1, D2) => Math.max((D1 + D2) / 6, 0.9)

// ---------------------------------------------------------------- tata letak: tangki dalam baris, ukuran dalam tanggul L × W (di kaki dalam / muka dalam dinding)
export function layoutBund(s) {
  const tk = (s.tanks || []).filter(okT), n = tk.length, c = s.c
  if (!n) throw new Error(L("Isi minimal satu tangki (D dan tinggi cairan > 0).", "Enter at least one tank (D and liquid height > 0)."))
  const spOf = (a, b) => (s.spR === "man" ? Math.max(s.sp, 0) : spNfpa(a.D, b.D))
  const plan = (nr) => {
    const k = Math.ceil(n / nr), rows = []
    for (let j = 0; j < nr; j++) { const r = tk.slice(j * k, (j + 1) * k); if (r.length) rows.push(r) }
    const len = rows.map((r) => r.reduce((a, t, i) => a + t.D + (i ? spOf(r[i - 1], t) : 0), 0)), dep = rows.map((r) => Math.max(...r.map((t) => t.D)))
    const gap = rows.slice(1).map((r, j) => spOf({ D: dep[j] }, { D: dep[j + 1] }))
    return { rows, len, dep, gap, Lr: Math.max(...len) + 2 * c, Wr: dep.reduce((a, b) => a + b, 0) + gap.reduce((a, b) => a + b, 0) + 2 * c }
  }
  let best = null
  if (s.nr > 0) best = plan(Math.min(Math.round(s.nr), n))
  else for (let nr = 1; nr <= n; nr++) { const p = plan(nr); if (!best || p.Lr + p.Wr < best.Lr + best.Wr - 1e-9) best = p }
  const Lb = s.lay === "man" ? Math.max(s.Lm, 1) : best.Lr, Wb = s.lay === "man" ? Math.max(s.Wm, 1) : best.Wr
  const pos = [], ox = (Lb - best.Lr) / 2, oy = (Wb - best.Wr) / 2
  let y = c + oy
  best.rows.forEach((r, j) => {
    let x = c + ox + (best.Lr - 2 * c - best.len[j]) / 2
    r.forEach((t, i) => { if (i) x += spOf(r[i - 1], t); pos.push({ ...t, x: x + t.D / 2, y: y + best.dep[j] / 2, row: j }); x += t.D })
    y += best.dep[j] + (best.gap[j] || 0)
  })
  // jarak antar tangki aktual vs perlu (semua pasangan, tepi ke tepi)
  let spMin = Infinity, spGov = null
  for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) {
    const a = pos[i], b = pos[j], d = Math.hypot(a.x - b.x, a.y - b.y) - (a.D + b.D) / 2, need = spNfpa(a.D, b.D)
    if (d - need < spMin) { spMin = d - need; spGov = { a: a.id, b: b.id, d, need } }
  }
  // jarak bebas dinding tangki ke kaki dalam tanggul
  const clr = Math.min(...pos.map((t) => Math.min(t.x - t.D / 2, Lb - t.x - t.D / 2, t.y - t.D / 2, Wb - t.y - t.D / 2)))
  return { tanks: pos, L: Lb, W: Wb, Lreq: best.Lr, Wreq: best.Wr, nr: best.rows.length, spGov, clr }
}

// ---------------------------------------------------------------- kapasitas: volume kotor (kemiringan dalam m) − pindahan pad & tangki lain di bawah tinggi h
export function capOf(lay, s, m) {
  const Lb = lay.L, Wb = lay.W, tk = lay.tanks
  const big = tk.reduce((a, t) => (vTank(t) > vTank(a) ? t : a), tk[0])
  const padA = (t) => Math.PI / 4 * (t.D + 2 * s.padX) ** 2
  const gross = (h) => Lb * Wb * h + (Lb + Wb) * m * h * h + 4 / 3 * m * m * h ** 3
  const dispOf = (t, h) => padA(t) * Math.min(t.hp, h) + (t === big ? 0 : Math.PI / 4 * t.D * t.D * Math.max(h - t.hp, 0))
  const disp = (h) => tk.reduce((a, t) => a + dispOf(t, h), 0)
  const net = (h) => gross(h) - disp(h)
  const Vbig = vTank(big), Vall = tk.reduce((a, t) => a + vTank(t), 0)
  const Vreq = s.basis === "nfpa" ? Vbig : s.basis === "uk" ? Math.max(1.1 * Vbig, 0.25 * Vall) : 1.1 * Vbig
  let lo = 0, hi = 1
  while (net(hi) < Vreq && hi < 40) hi *= 2
  for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (net(mid) < Vreq) lo = mid; else hi = mid }
  const hReq = hi
  const Hw = s.hMode === "man" ? s.Hw : +(Math.ceil((hReq + s.rain / 1000 + s.fb) / 0.05 - 1e-9) * 0.05).toFixed(2)
  const hUse = Math.max(Hw - s.rain / 1000 - s.fb, 0)
  return { big, Vbig, Vall, Vreq, gross, disp, dispOf, net, hReq, Hw, hUse, Vnet: net(hUse), m, padA, basisTxt: s.basis === "nfpa" ? L("100 % tangki terbesar (NFPA 30 §22.11.2.1)", "100 % of the largest tank (NFPA 30 §22.11.2.1)") : s.basis === "uk" ? L("maks(110 % terbesar; 25 % total)", "max(110 % largest; 25 % total)") : L("110 % tangki terbesar", "110 % of the largest tank") }
}

// ---------------------------------------------------------------- tanggul tanah: potongan (x keluar dari kaki dalam), luas, keliling titik berat, kaki luar
export function earthDike(lay, Hw, s) {
  const m = s.m, mo = s.mo, cw = s.cw, p = [[0, 0], [m * Hw, Hw], [m * Hw + cw, Hw], [m * Hw + cw + mo * Hw, 0]]
  const pp = polyProps(p), xo = m * Hw + cw + mo * Hw
  return { p, A: pp.A, xc: pp.x, base: xo, per: 2 * (lay.L + lay.W) + 8 * pp.x, perIn: 2 * (lay.L + lay.W), Lout: lay.L + 2 * xo, Wout: lay.W + 2 * xo,
    slopeLen: Hw * Math.hypot(1, m), perSlope: 2 * (lay.L + lay.W) + 8 * m * Hw / 2 }
}

// ---------------------------------------------------------------- gambar: denah tanggul
export function bundPlan(B, P, o = {}) {
  const lay = B.lay, cap = B.cap, wall = B.wallW || 0.3, out = B.dike ? B.dike.base : wall
  const W = o.mini ? 520 : 960, pl = o.mini ? 26 : 40, pr = o.mini ? 26 : 130, top = o.mini ? 16 : 70, bot = o.mini ? 24 : 70
  const Lx = lay.L + 2 * out + 4, Wy = lay.W + 2 * out + 4
  const k = Math.min((W - pl - pr) / Lx, (o.mini ? 300 : 560) / Wy), Hs = Math.round(Wy * k + top + bot)
  const s = root(W, Hs, P, L("Denah tanggul", "Bund plan"))
  const X = (x) => pl + (W - pl - pr - Lx * k) / 2 + (x + out + 2) * k, Y = (y) => top + (y + out + 2) * k
  scaled(s, k)
  const rect = (o2, a) => s.append(sv("rect", { x: X(-o2), y: Y(-o2), width: (lay.L + 2 * o2) * k, height: (lay.W + 2 * o2) * k, ...a }))
  if (!o.mini) { T(s, 24, 30, o.title || L("Denah tanggul tangki", "Tank bund plan"), { c: P.ink, fs: 15, b: true }); if (o.sub) T(s, 24, 50, o.sub, { c: P.mut, fs: 11.5 }) }
  // lantai & tanggul
  if (B.dike) {
    const d = B.dike, Hw = cap.Hw
    rect(d.base, { fill: P.sand, opacity: 0.5, stroke: P.mut, "stroke-dasharray": "5 4" })
    rect(B.s.m * Hw + B.s.cw, { fill: P.fillS, stroke: P.concD })
    rect(B.s.m * Hw, { fill: P.fillS, stroke: P.concD })
    rect(0, { fill: P.liq, opacity: 0.18, stroke: P.ink, "stroke-width": 1.4 })
  } else {
    rect(out, { fill: B.wt === "mas" ? P.concL : P.conc, stroke: P.concD })
    rect(0, { fill: P.liq, opacity: 0.18, stroke: P.ink, "stroke-width": 1.4 })
  }
  // tangki
  for (const t of lay.tanks) {
    const cx = X(t.x), cy = Y(t.y)
    s.append(sv("circle", { cx, cy, r: (t.D / 2 + B.padX) * k, fill: P.concL, stroke: P.concD, "stroke-dasharray": "3 3" }))
    s.append(sv("circle", { cx, cy, r: t.D / 2 * k, fill: t === cap.big && !P.cad ? P.acc : P.steel, opacity: t === cap.big ? 0.35 : 0.28, stroke: P.ink, "stroke-width": 1.6 }))
    const fs = o.mini ? 10 : Math.max(10, Math.min(13, t.D * k / 6))
    T(s, cx, cy - (o.mini ? 0 : fs * 0.4), t.id || "", { c: P.ink, fs, b: true, a: "middle" })
    if (!o.mini) T(s, cx, cy + fs, `Ø${nf(t.D, 1)} · ${nf(vTank(t), 0)} m³`, { c: P.mut, fs: fs - 1.5, a: "middle" })
  }
  if (o.mini) return s
  // sump & katup drainase (sudut), tangga lintas
  const sx = X(0.8), sy = Y(lay.W - 0.8)
  s.append(sv("rect", { x: sx - 5, y: sy - 5, width: 10, height: 10, fill: P.water, opacity: 0.6, stroke: P.ink }))
  T(s, sx + 9, sy - 8, L("sump + katup (normal tertutup, di luar)", "sump + valve (normally closed, outside)"), { c: P.water, fs: 10.5 })
  const nSt = Math.max(0, Math.round(B.stairs || 0))
  for (let i = 0; i < nSt; i++) {
    const sideTop = i % 2 === 0, xs = lay.L * (i + 1) / (nSt + 1), y0 = sideTop ? -out : lay.W, y1 = sideTop ? 0 : lay.W + out
    s.append(sv("rect", { x: X(xs) - 0.6 * k, y: Y(y0) - 4, width: 1.2 * k, height: (y1 - y0) * k + 8, fill: "none", stroke: P.ink, "stroke-width": 1.2 }))
    for (let j = 1; j < 5; j++) { const yy = Y(y0) - 4 + ((y1 - y0) * k + 8) * j / 5; s.append(sv("line", { x1: X(xs) - 0.6 * k, x2: X(xs) + 0.6 * k, y1: yy, y2: yy, stroke: P.ink, "stroke-width": 0.8 })) }
  }
  if (nSt) T(s, X(lay.L / (nSt + 1)) + 0.8 * k + 4, Y(-out) - 6, L("tangga lintas", "crossover stair"), { c: P.mut, fs: 10.5 })
  // ukuran
  dim(s, X(0), Y(lay.W + out) + 30, X(lay.L), Y(lay.W + out) + 30, `L ${nf(lay.L, 2)} m`, P)
  dim(s, X(lay.L + out) + 30, Y(0), X(lay.L + out) + 30, Y(lay.W), `W ${nf(lay.W, 2)} m`, P, 0, true)
  const t0 = lay.tanks[0]
  dim(s, X(0), Y(t0.y) + 0, X(t0.x - t0.D / 2), Y(t0.y), `${nf(t0.x - t0.D / 2, 2)}`, P, -10)
  const g = lay.spGov
  if (g) { const a = lay.tanks.find((t) => t.id === g.a), b = lay.tanks.find((t) => t.id === g.b); if (a && b) { const ux = (b.x - a.x), uy = (b.y - a.y), ln = Math.hypot(ux, uy) || 1, p1 = [a.x + ux / ln * a.D / 2, a.y + uy / ln * a.D / 2], p2 = [b.x - ux / ln * b.D / 2, b.y - uy / ln * b.D / 2]; s.append(sv("line", { x1: X(p1[0]), y1: Y(p1[1]), x2: X(p2[0]), y2: Y(p2[1]), stroke: P.arw, "stroke-width": 1.4, "stroke-dasharray": "4 3" })); T(s, (X(p1[0]) + X(p2[0])) / 2, (Y(p1[1]) + Y(p2[1])) / 2 - 6, `${nf(g.d, 2)} m`, { c: P.arw, fs: 11, a: "middle" }) } }
  const txt = `${L("Tampung bersih", "Net capacity")} ${nf(cap.Vnet, 0)} m³ ≥ ${nf(cap.Vreq, 0)} m³ · ${L("tinggi dinding", "wall height")} ${nf(cap.Hw, 2)} m · ${L("muka tumpahan", "spill level")} ${nf(cap.hReq, 2)} m`
  T(s, 24, Hs - 16, txt, { c: cap.Vnet >= cap.Vreq - 1e-6 ? P.ok : P.bad, fs: 11.5 })
  return s
}

// ---------------------------------------------------------------- gambar: potongan skematis tanggul (tingkat muka cairan)
export function bundSection(B, P, o = {}) {
  const cap = B.cap, Hw = cap.Hw, lay = B.lay, t = lay.tanks.reduce((a, b) => (b.D > a.D ? b : a), lay.tanks[0])
  const W = 960, Hs = 430, s = root(W, Hs, P, L("Potongan tanggul", "Bund section"))
  T(s, 24, 30, o.title || L("Potongan A–A (skematis, skala tegak dibesarkan)", "Section A–A (schematic, vertical scale exaggerated)"), { c: P.ink, fs: 15, b: true })
  const kz = Math.min(190 / Math.max(Hw, 0.5), 160), y0 = 330, Z = (z) => y0 - z * kz
  const kx = B.dike ? Math.min(kz, 190 / Math.max(B.dike.base, 0.1)) : kz, xw = B.dike ? 40 + B.dike.base * kx : 150
  // tanah
  s.append(sv("rect", { x: 20, y: y0, width: W - 40, height: 60, fill: P.sand, opacity: 0.45 }))
  s.append(sv("line", { x1: 20, y1: y0, x2: W - 20, y2: y0, stroke: P.ink, "stroke-width": 2 }))
  // dinding (kiri) — tanah: trapesium; beton / batu: bentuk sederhana
  if (B.dike) {
    const d = B.dike
    const pts = d.p.map(([x, z]) => [xw - x * kx, Z(z)])
    s.append(sv("polygon", { points: pts.map((q) => q.map((v) => v.toFixed(PX.d)).join(",")).join(" "), fill: P.fillS, stroke: P.concD, "stroke-width": 1.5 }))
    T(s, xw - d.p[2][0] * kx / 2 - d.p[1][0] * kx / 2, Z(Hw) - 10, L(`puncak ${nf(B.s.cw, 2)} m`, `crest ${nf(B.s.cw, 2)} m`), { c: P.mut, fs: 10.5, a: "middle" })
    T(s, xw - 4, Z(Hw * 0.4), `1:${nf(B.s.m, 1)}`, { c: P.mut, fs: 10.5, a: "end" })
  } else {
    s.append(sv("rect", { x: xw - 26, y: Z(Hw), width: 26, height: Hw * kz + 26, fill: B.wt === "mas" ? P.concL : P.conc, stroke: P.concD, "stroke-width": 1.5 }))
    s.append(sv("rect", { x: xw - 70, y: y0 + 26, width: 110, height: 22, fill: B.wt === "mas" ? P.concL : P.conc, stroke: P.concD, "stroke-width": 1.5 }))
  }
  // cairan tumpahan, hujan, jagaan
  const xL = xw + 2, xR = W - 250
  s.append(sv("rect", { x: xL, y: Z(cap.hReq), width: xR - xL, height: cap.hReq * kz, fill: P.liq, opacity: 0.5 }))
  const rainZ = cap.hReq + B.s.rain / 1000
  s.append(sv("rect", { x: xL, y: Z(rainZ), width: xR - xL, height: (rainZ - cap.hReq) * kz, fill: P.water, opacity: 0.35 }))
  // tangki di atas pad (terpotong)
  const tx = Math.min(Math.max(xw + 120, xL + lay.clr * kx), xR - 260), tw = Math.max(Math.min(220, xR - tx - 30), 120), padH = t.hp * kz, tH = Math.max(y0 - padH - 92, 40)
  const tPath = `M${tx},${y0 - padH} V${y0 - padH - tH} l${tw * 0.25},-8 l${tw * 0.25},8 l${tw * 0.25},-8 l${tw * 0.25},8 V${y0 - padH} Z`
  s.append(sv("path", { d: tPath, fill: P.bg }))
  s.append(sv("path", { d: tPath, fill: P.steel, opacity: 0.3, stroke: P.ink, "stroke-width": 1.5 }))
  s.append(sv("rect", { x: tx - 14, y: y0 - padH, width: tw + 28, height: padH, fill: P.concL, stroke: P.concD }))
  T(s, tx + tw / 2, y0 - padH - tH + 30, `${t.id} Ø${nf(t.D, 1)} m · H ${nf(t.Hs, 1)} m`, { c: P.ink, fs: 11.5, a: "middle", b: true })
  T(s, tx + tw / 2, y0 - padH - tH + 46, L(`(terpotong) · pad ${nf(t.hp, 2)} m`, `(broken) · pad ${nf(t.hp, 2)} m`), { c: P.mut, fs: 10.5, a: "middle" })
  dim(s, xw, y0 + 34, tx, y0 + 34, `${L("jarak bebas", "clearance")} ${nf(lay.clr, 2)} m`, P)
  // garis muka & mistar elevasi
  const lv = [[Hw, L("Puncak dinding", "Top of wall"), P.ink], [rainZ, L("+ hujan", "+ rain"), P.water], [cap.hReq, L("Muka tumpahan rencana", "Design spill level"), P.liq], [0, L("Lantai tanggul", "Bund floor"), P.ink]]
  let lastY = -99
  lv.forEach(([z, t2, c]) => { const yy = Z(z); s.append(sv("line", { x1: xL, y1: yy, x2: xR + 40, y2: yy, stroke: c, "stroke-width": 1, "stroke-dasharray": "5 4" })); const ty = Math.max(yy - 4, lastY + 14); T(s, xR + 46, ty, `${t2} +${nf(z, 2)} m`, { c, fs: 11 }); lastY = ty })
  T(s, 24, Hs - 14, `${L("jagaan", "freeboard")} ${nf(B.s.fb, 2)} m · ${L("hujan", "rain")} ${nf(B.s.rain, 0)} mm · ${cap.basisTxt}`, { c: P.mut, fs: 11 })
  return s
}

// ---------------------------------------------------------------- gambar: kurva kapasitas bersih vs tinggi
export function capCurve(B, P) {
  const cap = B.cap, hMax = Math.max(cap.Hw * 1.15, cap.hReq * 1.3, 0.5), W = 960, Hs = 380, pl = 90, pr = 40, pt = 50, pb = 56
  const s = root(W, Hs, P, L("Kurva kapasitas", "Capacity curve"))
  T(s, 24, 30, L("Kurva kapasitas tampung bersih", "Net containment capacity curve"), { c: P.ink, fs: 15, b: true })
  const vMax = Math.max(cap.net(hMax), cap.Vreq) * 1.08
  const X = (h) => pl + h / hMax * (W - pl - pr), Y = (v) => Hs - pb - v / vMax * (Hs - pt - pb)
  for (let i = 0; i <= 5; i++) { const v = vMax * i / 5, y = Y(v); s.append(sv("line", { x1: pl, x2: W - pr, y1: y, y2: y, stroke: P.line, "stroke-width": 0.6 })); T(s, pl - 8, y + 4, nf(v, 0), { c: P.mut, fs: 10.5, a: "end" }) }
  const nt = 6; for (let i = 0; i <= nt; i++) { const h = hMax * i / nt; T(s, X(h), Hs - pb + 18, nf(h, 2), { c: P.mut, fs: 10.5, a: "middle" }) }
  T(s, (pl + W - pr) / 2, Hs - 14, L("tinggi muka cairan dari lantai h (m)", "liquid height above floor h (m)"), { c: P.mut, fs: 11, a: "middle" })
  T(s, 20, pt - 12, "m³", { c: P.mut, fs: 11 })
  const pts = (fn) => Array.from({ length: 61 }, (_, i) => { const h = hMax * i / 60; return `${X(h).toFixed(PX.d)},${Y(fn(h)).toFixed(PX.d)}` }).join(" ")
  s.append(sv("polyline", { points: pts(cap.gross), fill: "none", stroke: P.mut, "stroke-width": 1.4, "stroke-dasharray": "5 4" }))
  s.append(sv("polyline", { points: pts(cap.net), fill: "none", stroke: P.liq, "stroke-width": 2.4 }))
  s.append(sv("line", { x1: pl, x2: W - pr, y1: Y(cap.Vreq), y2: Y(cap.Vreq), stroke: P.bad, "stroke-width": 1.4 }))
  T(s, W - pr - 4, Y(cap.Vreq) - 6, `${L("perlu", "required")} ${nf(cap.Vreq, 0)} m³`, { c: P.bad, fs: 11, a: "end" })
  s.append(sv("line", { x1: X(cap.hReq), x2: X(cap.hReq), y1: Y(0), y2: Y(cap.Vreq), stroke: P.liq, "stroke-width": 1.2, "stroke-dasharray": "3 3" }))
  T(s, X(cap.hReq) + 5, Y(0) - 8, `h = ${nf(cap.hReq, 3)} m`, { c: P.liq, fs: 11 })
  s.append(sv("line", { x1: X(cap.Hw), x2: X(cap.Hw), y1: Y(0), y2: pt, stroke: P.ink, "stroke-width": 1.2 }))
  T(s, X(cap.Hw) + 5, pt + 12, `${L("puncak dinding", "top of wall")} ${nf(cap.Hw, 2)} m`, { c: P.ink, fs: 11 })
  T(s, pl + 8, pt + 12, L("— bersih (setelah pindahan pad & tangki lain)   - - kotor", "— net (after pads & other tanks)   - - gross"), { c: P.mut, fs: 11 })
  return s
}

// ---------------------------------------------------------------- model 3D
// cincin: tiap ruas poligon potongan (o = ofset keluar dari L × W, z) menjadi 4 bidang di sekeliling persegi panjang
function ring(S, p, Lb, Wb, m, o) {
  const R = (off, z) => [[-off, -off, z], [Lb + off, -off, z], [Lb + off, Wb + off, z], [-off, Wb + off, z]]
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], A = R(a[0], a[1]), Bq = R(b[0], b[1])
    for (let j = 0; j < 4; j++) S.face([A[j], A[(j + 1) % 4], Bq[(j + 1) % 4], Bq[j]], m, o)
  }
}
export function bund3d(B, o = {}) {
  const lay = B.lay, cap = B.cap, Lb = lay.L, Wb = lay.W
  const S = new Scene({ title: L(`Tanggul ${nf(Lb, 1)} × ${nf(Wb, 1)} m · tinggi ${nf(cap.Hw, 2)} m`, `Bund ${nf(Lb, 1)} × ${nf(Wb, 1)} m · height ${nf(cap.Hw, 2)} m`), view: { yaw: 30, pitch: 28 },
    modes: [{ id: "all", lab: L("Tanggul & tangki", "Bund & tanks"), show: ["wall", "tank", "grd", "lab"] }, { id: "spill", lab: L("Tumpahan rencana", "Design spill"), show: ["wall", "tank", "grd", "liq", "lab"] }, { id: "wall", lab: L("Tanggul saja", "Bund only"), show: ["wall", "grd", "lab"] }] })
  const out = B.dike ? B.dike.base : 1.5, ex = Math.max(4, 0.12 * Math.max(Lb, Wb))
  S.veil = [-out - ex, -out - ex, Lb + out + ex, Wb + out + ex, "soil", 0.25]
  S.plane(-out - ex, -out - ex, Lb + out + ex, Wb + out + ex, 0, "grass", { g: "grd", ed: false, op: 0.5 })
  S.plane(0, 0, Lb, Wb, 0.001, B.s.floor === "conc" ? "concL" : "gravel", { g: "grd", ed: false, op: 0.8 })
  if (B.dike) ring(S, B.dike.p, Lb, Wb, "soilD", { g: "wall" })
  else if (B.R) {
    const G = B.R.G, xr = G.back(G.H), Df = G.Df, mat = B.wt === "mas" ? "concL" : "conc"
    for (const pc of G.pcs) for (const half of [clipHalf(pc.p, (q) => Df - q[1]), clipHalf(pc.p, (q) => q[1] - Df)]) {
      if (half.length >= 3) ring(S, half.map(([x, y]) => [xr - x, y - Df]), Lb, Wb, mat, { g: "wall" })
    }
  }
  // tangki + pad
  for (const t of lay.tanks) {
    S.cyl([t.x, t.y, 0], [t.x, t.y, t.hp], t.D / 2 + B.padX, "concL", { g: "tank", n: 40 })
    S.cyl([t.x, t.y, t.hp], [t.x, t.y, t.hp + t.Hs], t.D / 2, "steel", { g: "tank", n: 48 })
    S.cone([t.x, t.y, t.hp + t.Hs], [t.x, t.y, t.hp + t.Hs + t.D * 0.06], t.D / 2, 0.01, "steelL", { g: "tank", n: 48 })
    S.label([t.x, t.y, t.hp + t.Hs + t.D * 0.06], `${t.id} Ø${nf(t.D, 1)}`, { g: "lab" })
  }
  S.plane(0, 0, Lb, Wb, cap.hReq, "liq", { g: "liq", ed: false, op: 0.45 })
  S.label([Lb, 0, cap.Hw], L(`Tanggul ${nf(cap.Hw, 2)} m`, `Bund ${nf(cap.Hw, 2)} m`), { g: "lab" })
  S.label([0, Wb, cap.hReq], L(`Muka tumpahan ${nf(cap.hReq, 2)} m`, `Spill level ${nf(cap.hReq, 2)} m`), { g: "lab", k: "lvl" })
  return S
}
export { rad }
