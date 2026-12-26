// Gambar modul Jalan & Perkerasan: potongan melintang tipikal (lajur, bahu, saluran tepi, lapis perkerasan, kemiringan melintang),
// kolom susunan lapis, kurva ESAL kumulatif, denah sambungan perkerasan kaku, model 3D ruas jalan dengan potongan bertangga.
import { L, nf, toDisp, uName } from "./core.js"
import { sv } from "./ui.js"
import { root, T, palette, PX, scaled } from "./draw.js"
import { lineChart } from "./chart.js"
import { Scene } from "./view3d.js"

const Lm = (v) => toDisp("m", v), Lmm = (v) => toDisp("mm", v), uM = () => uName("m"), uMM = () => uName("mm")
export const fT = (mm) => `${nf(Lmm(mm), uMM() === "mm" ? 0 : 1)} ${uMM()}`
const fLm = (m) => `${nf(Lm(m), 2)} ${uM()}`
const poly = (s, pts, o) => s.append(sv("polygon", { points: pts.map((p) => `${p[0].toFixed(PX.d)},${p[1].toFixed(PX.d)}`).join(" "), ...o }))
const halo = (s, x, y, txt, P, o = {}) => s.append(sv("text", { x, y, fill: o.c || P.ink, "font-size": ((o.fs || 10.5) * 1.18).toFixed(1), "font-weight": o.b ? 700 : 400, "text-anchor": o.a || "middle", "font-family": "Helvetica, Arial, sans-serif", stroke: P.bg, "stroke-width": 3.5, "stroke-linejoin": "round", "paint-order": "stroke" }, txt))

// warna lapis (2D & 3D)
export function layerCols(P) {
  const d = !!P.dark
  return { ac: d ? "#5A5753" : "#3F3C39", base: d ? "#8A8070" : "#B7AC95", sub: d ? "#7A725F" : "#D3C6A5", slab: d ? "#9AA1A8" : "#C9C6C0", wc: d ? "#8C7B5C" : "#C6AF84", sel: d ? "#776B55" : "#DCCDA8", sh: d ? "#6F685C" : "#BEB4A1", sg: d ? "#5E4C3B" : "#C9A586", grass: d ? "#3E4A36" : "#B9C29A" }
}
// susunan lapis jalur lalu lintas dari atas: [{ k, nm, t (mm), c }]
export function layers(pv, R, I, C) {
  if (pv === "flex") return [
    { k: "ac", nm: L("Beton aspal AC-WC + AC-BC", "Asphalt concrete AC-WC + AC-BC"), t: R.D1, c: C.ac },
    { k: "base", nm: L("Pondasi atas agregat kelas A", "Base: class A crushed aggregate"), t: R.D2, c: C.base },
    ...(R.D3 > 0 ? [{ k: "sub", nm: L("Pondasi bawah agregat kelas B", "Subbase: class B aggregate"), t: R.D3, c: C.sub }] : [])]
  if (pv === "rigid") return [
    { k: "slab", nm: L(`Pelat beton fc' ${nf(I.fc, 0)} MPa`, `Concrete slab fc' ${nf(I.fc, 0)} MPa`), t: R.D, c: C.slab },
    ...(I.tSb > 0 ? [{ k: "sub", nm: L("Pondasi agregat kelas A / LMC", "Subbase: class A aggregate / lean concrete"), t: I.tSb, c: C.base }] : [])]
  return [
    { k: "wc", nm: L("Lapis aus kerikil (CBR ≥ 30 %)", "Gravel wearing course (CBR ≥ 30 %)"), t: R.Twc, c: C.wc },
    ...(R.Tsb > 0 ? [{ k: "sel", nm: L(`Timbunan pilihan / sirtu (CBR ≥ ${nf(I.cbrSb, 0)} %)`, `Selected fill (CBR ≥ ${nf(I.cbrSb, 0)} %)`), t: R.Tsb, c: C.sel }] : [])]
}

// geometri potongan (m, z ke atas, 0 = puncak perkerasan di sumbu jalan)
export function xsGeom(I, Lys) {
  const hc = I.lanes * I.wl / 2, cf = I.cf / 100, cs = I.cs / 100, ws = I.ws, m = I.dm
  const Tt = Lys.reduce((a, l) => a + l.t, 0) / 1000
  const ze = -cf * hc, xs = hc + ws, zs = ze - cs * ws
  const dd = Math.max(I.dd, Tt + 0.15), db = I.db, zb = zs - dd, Xo = xs + 2 * m * dd + db + 1.2, zBot = zb - 0.5
  const top = (x) => -cf * Math.abs(x)
  let acc = 0
  const lay = Lys.map((l) => {
    const t0 = acc, t1 = acc + l.t / 1000; acc = t1
    return { ...l, pts: [[-hc, top(-hc) - t0], [0, -t0], [hc, top(hc) - t0], [hc, top(hc) - t1], [0, -t1], [-hc, top(-hc) - t1]] }
  })
  const sh = (s) => [[s * hc, ze], [s * xs, zs], [s * (xs + m * Tt), zs - Tt], [s * hc, ze - Tt]]
  const side = (s) => [[s * hc, ze - Tt], [s * (xs + m * Tt), zs - Tt], [s * (xs + m * dd), zb], [s * (xs + m * dd + db), zb], [s * (xs + 2 * m * dd + db), zs], [s * Xo, zs]]
  const sg = [...side(-1).reverse(), [0, -Tt], ...side(1), [Xo, zBot], [-Xo, zBot]]
  return { hc, xs, zs, ze, Tt, dd, db, zb, Xo, zBot, lay, shL: sh(-1), shR: sh(1), sg }
}

// ---------------------------------------------------------------- potongan melintang
export function xsec(R, I, Lys, P, o = {}) {
  const C = layerCols(P), G = xsGeom(I, Lys), W = 960, ve = P.cad ? 1 : 3
  const kx = (W - 60) / (2 * G.Xo), ky = kx * ve, H = Math.round(70 + (0.25 - G.zBot) * ky + (o.sk ? 20 : 70))
  const s = root(W, H, P, L("Potongan melintang tipikal jalan", "Typical road cross-section"))
  const X = (x) => W / 2 + x * kx, Y = (z) => 64 - z * ky
  if (P.cad) scaled(s, kx, { lay: { "*": "LAPIS" } })
  const pp = (pts) => pts.map(([x, z]) => [X(x), Y(z)])
  T(s, 24, 30, `${L("Potongan melintang tipikal", "Typical cross-section")}${P.cad ? "" : ` · ${L("skala tegak", "vertical scale")} ×${ve}`}`, { c: P.ink, fs: 13, b: true })
  poly(s, pp(G.sg), { fill: C.sg, stroke: P.concD, "stroke-width": 0.8 })
  poly(s, pp(G.sg), { fill: s.hatch, stroke: "none", opacity: 0.6 })
  // rumput di tanah asli luar
  for (const sgn of [-1, 1]) s.append(sv("line", { x1: X(sgn * (G.xs + 2 * I.dm * G.dd + G.db)), y1: Y(G.zs), x2: X(sgn * G.Xo), y2: Y(G.zs), stroke: C.grass, "stroke-width": 4 }))
  poly(s, pp(G.shL), { fill: C.sh, stroke: P.concD, "stroke-width": 0.8 }); poly(s, pp(G.shR), { fill: C.sh, stroke: P.concD, "stroke-width": 0.8 })
  for (const l of G.lay) poly(s, pp(l.pts), { fill: l.c, stroke: P.concD, "stroke-width": 0.8 })
  // marka & sambungan memanjang
  if (I.lanes === 2) {
    if (I.pv === "rigid") { s.append(sv("line", { x1: X(0), y1: Y(0), x2: X(0), y2: Y(-G.lay[0].t / 1000), stroke: P.ink, "stroke-width": 1.2, "stroke-dasharray": "3 2" })); s.append(sv("line", { x1: X(-0.35), y1: Y(-G.lay[0].t / 2000), x2: X(0.35), y2: Y(-G.lay[0].t / 2000), stroke: P.reb || P.bad, "stroke-width": 2.4 })) }
    else if (I.pv === "flex") s.append(sv("rect", { x: X(-0.06), y: Y(0) - 3, width: 0.12 * kx, height: 3, fill: P.bg }))
  }
  // kemiringan melintang
  const cfTxt = `${nf(I.cf, 1)} %`, csTxt = `${nf(I.cs, 1)} %`
  for (const sgn of [-1, 1]) {
    const xm = sgn * G.hc / 2, zm = -I.cf / 100 * G.hc / 2
    halo(s, X(xm), Y(zm) - 12, cfTxt, P, { c: P.acc, b: true })
    s.append(sv("line", { x1: X(xm - 0.6), y1: Y(zm) - 4 + (sgn < 0 ? 1 : -1) * 0, x2: X(xm + 0.6), y2: Y(zm) - 4, stroke: P.acc, "stroke-width": 1.4 }))
    if (I.ws > 0.05) halo(s, X(sgn * (G.hc + I.ws / 2)), Y(G.ze - I.cs / 100 * I.ws / 2) - 10, csTxt, P, { c: P.mut, fs: 9.5 })
  }
  if (!o.sk) {
    // ukuran lebar di atas
    const yD = 46
    const dimH = (x1, x2, t) => { s.append(sv("line", { x1: X(x1), y1: yD, x2: X(x2), y2: yD, stroke: P.mut, "stroke-width": 1 })); for (const x of [x1, x2]) s.append(sv("line", { x1: X(x), y1: yD - 4, x2: X(x), y2: yD + 4, stroke: P.mut })); halo(s, (X(x1) + X(x2)) / 2, yD - 4, t, P, { c: P.ink, fs: 9.5 }) }
    if (I.lanes === 2) { dimH(-G.hc, 0, `${L("lajur", "lane")} ${fLm(I.wl)}`); dimH(0, G.hc, `${L("lajur", "lane")} ${fLm(I.wl)}`) } else dimH(-G.hc, G.hc, `${L("lajur", "lane")} ${fLm(I.wl)}`)
    if (I.ws > 0.05) { dimH(-G.xs, -G.hc, `${L("bahu", "shoulder")} ${fLm(I.ws)}`); dimH(G.hc, G.xs, `${L("bahu", "shoulder")} ${fLm(I.ws)}`) }
    // keterangan lapis di kanan (garis penunjuk)
    // geser ke kiri bila teks terpanjang melewati tepi kanan gambar
    const yl = Y(G.zb) + 26, txt = G.lay.map((l) => `${l.nm} — ${fT(l.t)}`), wTx = Math.max(...txt.map((t) => t.length)) * 5.8
    const xa = Math.max(X(0.15), Math.min(X(G.hc * 0.72), W - 24 - 52 - wTx)), xw = (xa - W / 2) / kx
    G.lay.forEach((l, i) => {
      const yy = yl + i * 18
      s.append(sv("line", { x1: xa, y1: Y((l.pts[1][1] + l.pts[4][1]) / 2 - I.cf / 100 * xw), x2: xa + 30, y2: yy - 4, stroke: P.mut, "stroke-width": 0.9 }))
      s.append(sv("rect", { x: xa + 34, y: yy - 13, width: 12, height: 12, fill: l.c, stroke: P.concD }))
      T(s, xa + 52, yy - 3, txt[i], { c: P.ink, fs: 10 })
    })
    T(s, X(-G.Xo) + 4, Y(G.zb) + 26, `${L("saluran tepi", "side ditch")} ${fLm(G.dd)} × ${fLm(G.db)} · 1:${nf(I.dm, 1)}`, { c: P.mut, fs: 9.5 })
    T(s, X(-G.Xo) + 4, Y(G.zb) + 44, `${L("tanah dasar", "subgrade")} CBR ${nf(I.cbr, 1)} %`, { c: P.mut, fs: 9.5 })
  }
  return s
}

// ---------------------------------------------------------------- kolom susunan lapis
export function layerCol(R, I, Lys, P) {
  const C = layerCols(P), W = 960, tot = Lys.reduce((a, l) => a + l.t, 0), k = Math.min(1.1, 330 / Math.max(tot, 1)), H = Math.max(240, tot * k + 120)
  const s = root(W, H, P, L("Susunan lapis perkerasan", "Pavement layer structure"))
  T(s, 24, 30, L("Susunan lapis perkerasan (skala tebal)", "Pavement layer structure (to scale)"), { c: P.ink, fs: 13, b: true })
  const x0 = 60, wC = 150, y0 = 56
  let y = y0
  Lys.forEach((l) => {
    const h = l.t * k
    s.append(sv("rect", { x: x0, y, width: wC, height: h, fill: l.c, stroke: P.concD }))
    s.append(sv("line", { x1: x0 + wC, y1: y + h / 2, x2: x0 + wC + 40, y2: y + h / 2, stroke: P.mut }))
    T(s, x0 + wC + 46, y + h / 2 + 4, `${l.nm}`, { c: P.ink, fs: 11, b: true })
    T(s, x0 + wC + 46, y + h / 2 + 20, `${fT(l.t)}${l.k === "ac" ? ` · a1 ${nf(I.a1, 2)} · SN ${nf(R.sn1, 2)}` : l.k === "base" && I.pv === "flex" ? ` · a2 ${nf(I.a2, 2)} · m2 ${nf(I.m2, 2)} · SN ${nf(R.sn2, 2)}` : l.k === "sub" && I.pv === "flex" ? ` · a3 ${nf(I.a3, 2)} · m3 ${nf(I.m3, 2)} · SN ${nf(R.sn3, 2)}` : ""}`, { c: P.mut, fs: 10 })
    y += h
  })
  s.append(sv("rect", { x: x0, y, width: wC, height: 36, fill: C.sg, stroke: P.concD })); s.append(sv("rect", { x: x0, y, width: wC, height: 36, fill: s.hatch, stroke: "none" }))
  T(s, x0 + wC + 46, y + 22, `${L("Tanah dasar", "Subgrade")} CBR ${nf(I.cbr, 1)} %${I.pv === "rigid" ? ` · k ${nf(R.k, 1)} MPa/m` : I.pv === "flex" ? ` · MR ${nf(R.MR / 145.0377, 1)} MPa` : ""}`, { c: P.ink, fs: 11, b: true })
  // ringkas kebutuhan vs terpasang
  const xs = 640, rows = I.pv === "flex" ? [["SN " + L("perlu", "required"), nf(R.SN3, 2)], ["SN " + L("terpasang", "provided"), nf(R.SNp, 2)], [L("Tebal total", "Total thickness"), fT(R.Dt)]]
    : I.pv === "rigid" ? [[L("D perlu", "D required"), fT(R.Dreq)], [L("D terpasang", "D provided"), fT(R.D)], [L("Dowel", "Dowels"), `Ø${R.dowel.d} × ${R.dowel.L} @ ${R.dowel.s}`], [L("Tie bar", "Tie bars"), `D${R.tie.d} × ${R.tie.L} @ ${R.tie.s}`]]
      : [[L("Tebal total perlu", "Total required"), fT(R.Ttot)], [L("Tebal terpasang", "Provided"), fT(R.Tp)], [L("Lapis aus perlu", "Wearing course req."), fT(R.Twr)]]
  rows.forEach(([a, b], i) => { T(s, xs, 72 + i * 24, a, { c: P.mut, fs: 10.5 }); T(s, W - 30, 72 + i * 24, b, { c: P.ink, fs: 11, b: true, a: "end" }) })
  return s
}

// ---------------------------------------------------------------- ESAL kumulatif
export function esalChart(Tr, P) {
  return lineChart(P, { title: L("ESAL kumulatif lajur rencana", "Cumulative ESAL in the design lane"), xLab: L("tahun", "year"), yLab: "ESAL (×10³)",
    series: [{ pts: Tr.years.map(([y, w]) => [y, w / 1000]), c: P.acc, name: `W18 = ${nf(Tr.W18 / 1e6, 3)} × 10⁶`, fill: true }], W: 760, H: 360 })
}

// ---------------------------------------------------------------- denah sambungan (kaku)
export function jointPlan(R, I, P) {
  const W = 960, nS = 5, Ls = nS * I.Ljt, Bw = I.lanes * I.wl, k = Math.min((W - 140) / Ls, 220 / Bw), H = Bw * k + 130
  const s = root(W, H, P, L("Denah sambungan perkerasan kaku", "Rigid pavement joint layout"))
  scaled(s, k, { lay: { "*": "LAPIS", steel: "TULANGAN", bad: "TULANGAN" } })
  const ox = 70, oy = 60, X = (x) => ox + x * k, Y = (y) => oy + y * k
  T(s, 24, 30, L("Denah sambungan: melintang dengan dowel, memanjang dengan tie bar", "Joint layout: transverse with dowels, longitudinal with tie bars"), { c: P.ink, fs: 13, b: true })
  s.append(sv("rect", { x: X(0), y: Y(0), width: Ls * k, height: Bw * k, fill: layerCols(P).slab, stroke: P.ink, "stroke-width": 1.4 }))
  for (let j = 1; j < nS; j++) {
    const x = X(j * I.Ljt)
    s.append(sv("line", { x1: x, y1: Y(0), x2: x, y2: Y(Bw), stroke: P.ink, "stroke-width": 1.2 }))
    for (let y = 0.15; y < Bw; y += R.dowel.s / 1000) s.append(sv("line", { x1: x - R.dowel.L / 2000 * k, y1: Y(y), x2: x + R.dowel.L / 2000 * k, y2: Y(y), stroke: P.steel, "stroke-width": 1.6 }))
  }
  for (let ln = 1; ln < I.lanes; ln++) {
    const y = Y(ln * I.wl)
    s.append(sv("line", { x1: X(0), y1: y, x2: X(Ls), y2: y, stroke: P.ink, "stroke-width": 1.2, "stroke-dasharray": "8 4" }))
    for (let x = 0.4; x < Ls; x += R.tie.s / 1000) s.append(sv("line", { x1: X(x), y1: y - R.tie.L / 2000 * k, x2: X(x), y2: y + R.tie.L / 2000 * k, stroke: P.bad, "stroke-width": 1.6 }))
  }
  const yD = Y(Bw) + 22
  s.append(sv("line", { x1: X(0), y1: yD, x2: X(I.Ljt), y2: yD, stroke: P.mut })); halo(s, (X(0) + X(I.Ljt)) / 2, yD - 4, `${L("jarak sambungan", "joint spacing")} ${fLm(I.Ljt)}`, P, { fs: 9.5 })
  T(s, X(0), yD + 26, `${L("Dowel polos", "Plain dowels")} Ø${R.dowel.d} mm × ${R.dowel.L} @ ${R.dowel.s} · ${L("tie bar ulir", "deformed tie bars")} D${R.tie.d} × ${R.tie.L} @ ${R.tie.s} · ${L("pelat", "slab")} ${fT(R.D)}`, { c: P.ink, fs: 10 })
  T(s, X(Ls) + 8, Y(Bw / 2) + 4, `${fLm(Bw)}`, { c: P.mut, fs: 10 })
  return s
}

// ---------------------------------------------------------------- 3D
// muka memanjang dipotong per segmen YB agar urutan gambar (rata-rata kedalaman) benar;
// cov[i] = y mulai sisi ke-i tertutup lapisan lain (tidak digambar sesudahnya)
function extrude(S, pts, y0, y1, m, g, YB = [], cov = {}) {
  const n = pts.length, at = (y) => pts.map(([x, z]) => [x, y, z])
  S.face(at(y0).reverse(), m, { g, lw: 0.6 }); S.face(at(y1), m, { g, lw: 0.6 })
  const ys = [y0, ...YB.filter((y) => y > y0 + 1e-6 && y < y1 - 1e-6), y1]
  for (let k = 0; k + 1 < ys.length; k++) {
    const A = at(ys[k]), B = at(ys[k + 1]), on = pts.map((_, i) => ys[k] < (cov[i] ?? Infinity) - 1e-6)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      if (on[i]) S.face([A[i], A[j], B[j], B[i]], m, { g, lw: 0.6, ed: [false, true, false, true] })
    }
  }
}
export function road3d(R, I, Lys) {
  const P = palette("screen"), C = layerCols(P), G = xsGeom(I, Lys), Ls = I.pv === "rigid" ? 4 * I.Ljt : 24, st = 0.9
  const z0 = -G.zBot + 0.01, Z = (pts) => pts.map(([x, z]) => [x, z + z0])
  const S = new Scene({ title: L("Ruas jalan", "Road section"), view: { yaw: -40, pitch: 24 }, modes: [{ id: "all", lab: L("Struktur jalan", "Road structure"), show: ["s", "lab"] }] })
  // potongan bertangga: lapisan terdalam paling menjorok ke depan, lapis aus paling belakang
  const nL = G.lay.length, yS = st * nL, y0i = (i) => st * (nL - i), YB = []
  for (let i = 1; i <= nL; i++) YB.push(st * i)
  for (let y = yS + 1.5; y < Ls; y += 1.5) YB.push(y)
  extrude(S, Z(G.sg), 0, Ls, C.sg, "s", YB, { 4: yS, 5: st, 6: st, 7: yS, [G.sg.length - 2]: 0 })
  for (const sh of [G.shL, G.shR]) extrude(S, Z(sh), yS, Ls, C.sh, "s", YB, { 2: 0, 3: 0 })
  G.lay.forEach((l, i) => extrude(S, Z(l.pts), y0i(i), Ls, l.c, "s", YB, { 0: i ? y0i(i - 1) : Infinity, 1: i ? y0i(i - 1) : Infinity, 2: yS, 3: 0, 4: 0, 5: yS }))
  // marka
  const yA = st * nL, zt = (x) => -I.cf / 100 * Math.abs(x) + z0 + 0.004
  if (I.pv !== "gravel") {
    for (const sg of [-1, 1]) { const x = sg * (G.hc - 0.15); S.face([[x - 0.06, yA, zt(x)], [x + 0.06, yA, zt(x)], [x + 0.06, Ls, zt(x)], [x - 0.06, Ls, zt(x)]], "trim", { g: "s", ed: false, flat: true }) }
    if (I.lanes === 2 && I.pv === "flex") for (let y = yA + 0.5; y + 3 < Ls; y += 8) S.face([[-0.06, y, zt(0)], [0.06, y, zt(0)], [0.06, y + 3, zt(0)], [-0.06, y + 3, zt(0)]], "trim", { g: "s", ed: false, flat: true })
  }
  if (I.pv === "rigid") {
    for (let y = I.Ljt; y < Ls - 1e-6; y += I.Ljt) S.line([-G.hc, y, zt(G.hc)], [0, y, zt(0)], "ink", 1.2).line([0, y, zt(0)], [G.hc, y, zt(G.hc)], "ink", 1.2)
    if (I.lanes === 2) S.line([0, yA, zt(0)], [0, Ls, zt(0)], "ink", 1.2, { dash: [6, 4] })
  }
  let tz = 0
  G.lay.forEach((l, i) => { const x = G.hc * 0.5; S.label([x, y0i(i) + st * 0.5, -I.cf / 100 * x - tz + z0 + 0.01], `${l.nm.replace(/\s*\(.*?\)/g, "").split(" ").slice(0, 3).join(" ")} ${fT(l.t)}`, { k: "tag" }); tz += l.t / 1000 })
  S.label([-G.xs - I.dm * G.dd, Ls * 0.6, G.zb + z0], L("saluran tepi", "side ditch"), { k: "tag" })
  return S
}
