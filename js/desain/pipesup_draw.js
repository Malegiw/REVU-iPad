// Sketsa masukan & gambar hasil modul Pipe Support: elevasi rangka (stanchion / goal post) dengan pipa, diagram momen LRFD penentu, pondasi
// (pedestal + telapak atau kaki tiang tertanam), tampak samping arah pipa, dan profil lateral kaki tiang. Warna eksplisit supaya ikut ke PDF.
import { L, nf, uName, toDisp } from "./core.js"
import { sv } from "./ui.js"
import { palette, root, T, R, path, arrow, dim, PX, lim, scaled } from "./draw.js"
import { secOf, NPS, armsOf, weldGroup, props } from "./pipesup.js"

const W = 620, m2 = (v) => `${nf(v, 2)} m`
function dl(s, x1, y1, x2, y2, label, P, o = {}) {
  const vert = Math.abs(x2 - x1) < 1e-6, g = sv("g")
  g.append(sv("line", { x1, y1, x2, y2, stroke: P.mut, "stroke-width": 1.3 }))
  const ah = (x, y, a) => g.append(sv("polygon", { points: [[x, y], [x - 8 * Math.cos(a - 0.35), y - 8 * Math.sin(a - 0.35)], [x - 8 * Math.cos(a + 0.35), y - 8 * Math.sin(a + 0.35)]].map((p) => p.map((v) => v.toFixed(PX.d)).join(",")).join(" "), fill: P.mut }))
  const a = Math.atan2(y2 - y1, x2 - x1); ah(x2, y2, a); ah(x1, y1, a + Math.PI); s.append(g)
  if (vert) T(s, x1 + (o.left ? -8 : 8), (y1 + y2) / 2 + 5, label, { c: P.acc, fs: 11.5, b: true, a: o.left ? "end" : "start" })
  else T(s, (x1 + x2) / 2, y1 + (o.below ? 17 : -7), label, { c: P.acc, fs: 11.5, b: true, a: "middle" })
}
const base = (H, P, title) => { const s = root(W, H, P, title); T(s, 14, 22, title, { c: P.ink, fs: 12.5, b: true }); T(s, W - 14, 22, L("sketsa tidak berskala", "not to scale"), { c: P.mut, fs: 10, a: "end" }); return s }
const ground = (s, y, P, x0 = 14, x1 = W - 14) => { s.append(sv("line", { x1: x0, y1: y, x2: x1, y2: y, stroke: P.ink, "stroke-width": 2 })); for (let x = x0 + 4; x < x1; x += 16) s.append(sv("line", { x1: x, y1: y, x2: x - 8, y2: y + 8, stroke: P.mut, "stroke-width": 1 })) }
const conc = (s, x, y, w, h, P) => { R(s, x, y, w, h, P.conc, P.concD); R(s, x, y, w, h, s.hatch, null) }
const pipeR = (p) => (p.OD + 2 * (p.ti || 0)) / 2000
function pipeGlyph(s, cx, cy, rOut, rIn, P) { if (rOut > rIn + 0.5) s.append(sv("circle", { cx, cy, r: rOut, fill: P.fillS, stroke: P.mut, "stroke-width": 1 })); s.append(sv("circle", { cx, cy, r: rIn, fill: P.steel, stroke: P.ink, "stroke-width": 1 })); s.append(sv("circle", { cx, cy, r: Math.max(rIn - 3, 1), fill: P.liqT, opacity: 0.7 })) }

// ---------------------------------------------------------------- sketsa: geometri rangka & pipa
export function skSupport(st0) {
  const st = { ...st0, ...armsOf(st0) }
  const P = palette("screen"), s = base(380, P, st.kind === "stanchion" ? L("Stanchion: kolom, balok kepala & pipa", "Stanchion: column, head beam & pipes") : L("Goal post: kolom, balok & pipa", "Goal post: columns, beam & pipes"))
  const goal = st.kind === "goalpost", gy = 300, Hm = Math.max(st.H, 0.5), span = goal ? st.S + 2 * (st.ov || 0) : Math.max((st.aL || 0) + (st.aR || 0), 1)
  const k = Math.min(210 / Hm, 330 / Math.max(span, 0.8)), cx = 270, X = (x) => cx + x * k, Y = (z) => gy - z * k
  ground(s, gy, P, 40, 500)
  const pile = st.fdn === "pile"
  const xs = goal ? [-st.S / 2, st.S / 2] : [0]
  xs.forEach((x) => { R(s, X(x) - 5, Y(st.H), 10, st.H * k, P.steel, null); if (pile) R(s, X(x) - 5, gy, 10, 46, P.steel, null, { op: 0.55 }); else conc(s, X(x) - 18, gy - 4, 36, 30, P) })
  const levels = goal && st.tiers === 2 ? [st.H, st.H1] : [st.H]
  levels.forEach((z) => { const x0 = goal ? -st.S / 2 - (st.ov || 0) : -(st.aL || 0), x1 = goal ? st.S / 2 + (st.ov || 0) : st.aR || 0; if (x1 - x0 > 1e-6) R(s, X(x0), Y(z) - 4, (x1 - x0) * k, 8, P.steel, null) })
  ;(st.pipes || []).forEach((p, i) => { const z = levels.length === 2 && p.tier === 2 ? levels[1] : levels[0], x = !goal && !(st.aL > 0 || st.aR > 0) ? 0 : p.x, r = Math.max(pipeR(p) * k, 6); pipeGlyph(s, X(x), Y(z) - 4 - r, r, Math.max(p.OD / 2000 * k, 5), P); T(s, X(x), Y(z) - 8 - 2 * r, `${i + 1}`, { c: P.ink, fs: 10.5, b: true, a: "middle" }) })
  dl(s, 70, Y(st.H), 70, gy, `H = ${m2(st.H)}`, P)
  if (goal) { dl(s, X(-st.S / 2), gy + 22, X(st.S / 2), gy + 22, `S = ${m2(st.S)}`, P, { below: true }); if (st.tiers === 2) dl(s, 120, Y(st.H1), 120, gy, `H1 = ${m2(st.H1)}`, P); if (st.ov > 0) dl(s, X(st.S / 2), Y(st.H) - 34, X(st.S / 2 + st.ov), Y(st.H) - 34, "ov", P) }
  else {
    const yd = Y(st.H) + 20
    if (st.aL > 0) { dl(s, X(-st.aL), yd, X(0), yd, "", P); T(s, X(-st.aL) - 8, yd + 5, `aL = ${m2(st.aL)}`, { c: P.acc, fs: 11.5, b: true, a: "end" }) }
    if (st.aR > 0) { dl(s, X(0), yd, X(st.aR), yd, "", P); T(s, X(st.aR) + 8, yd + 5, `${st0.head === "L" ? "a" : "aR"} = ${m2(st.aR)}`, { c: P.acc, fs: 11.5, b: true }) }
  }
  T(s, 510, 70, L("Kolom", "Column"), { c: P.ink, fs: 11.5, b: true }); T(s, 510, 88, secOf(st.colSec, { D: st.cD, t: st.cT }).nm, { c: P.acc, fs: 10.5, b: true })
  const hasB = goal || st.aL > 0 || st.aR > 0
  T(s, 510, 112, L("Balok", "Beam"), { c: P.ink, fs: 11.5, b: true }); T(s, 510, 130, hasB ? secOf(st.beamSec, { D: st.bD, t: st.bT }).nm : L("– (tanpa balok)", "– (no beam)"), { c: P.acc, fs: 10.5, b: true })
  T(s, 510, 154, pile ? L("kaki = tiang pipa", "legs = pipe piles") : L("di atas pedestal", "on pedestals"), { c: P.mut, fs: 10.5 })
  T(s, 40, gy + 66, L("x pipa diukur dari sumbu rangka (kiri −, kanan +); tingkat 1 = balok atas", "pipe x measured from the frame centreline (left −, right +); tier 1 = top beam"), { c: P.mut, fs: 10.5 })
  return s
}
// sketsa detail las balok–kolom: (a) balok menerus di atas kolom, ujung kolom dilas ke sayap bawah balok; (b) ujung balok dilas ke muka kolom; + kelompok las
const fw = (s, pts, P) => s.append(sv("polygon", { points: pts.map((p) => p.map((v) => v.toFixed(PX.d)).join(",")).join(" "), fill: P.bad }))
export function skWeld(st) {
  const P = palette("screen"), s = base(330, P, L("Las sambungan balok–kolom & kolom–base plate", "Beam–column & column–base plate welds"))
  const goal = st.kind === "goalpost", a = armsOf(st), hasB = goal || a.aL > 0 || a.aR > 0, det = goal && st.conn === "pinned" ? "top" : st.jDet === "side" ? "side" : "top"
  const panel = (x0, ttl, on) => { R(s, x0, 40, 200, 250, on ? P.fill : "none", on ? P.acc : P.line, { rx: 10, sw: on ? 2.5 : 1 }); T(s, x0 + 100, 62, ttl, { c: on ? P.acc : P.mut, fs: 11, b: true, a: "middle" }) }
  // (a) top
  panel(14, L("(a) balok di atas kolom", "(a) beam on top of column"), hasB && det === "top")
  R(s, 34, 100, 160, 22, P.steel, null); R(s, 99, 122, 30, 110, P.steel, null, { op: 0.85 })
  fw(s, [[99, 122], [91, 122], [99, 130]], P); fw(s, [[129, 122], [137, 122], [129, 130]], P)
  T(s, 114, 116, L("balok", "beam"), { c: P.fill, fs: 10, a: "middle" })
  T(s, 114, 252, L("las keliling", "all-round weld"), { c: P.bad, fs: 10.5, b: true, a: "middle" }); T(s, 114, 268, L("ujung kolom", "column end"), { c: P.bad, fs: 10.5, b: true, a: "middle" })
  // (b) side
  panel(224, L("(b) ujung balok di muka kolom", "(b) beam end at column face"), hasB && det === "side")
  R(s, 244, 80, 30, 192, P.steel, null, { op: 0.85 }); R(s, 274, 110, 130, 22, P.steel, null)
  fw(s, [[274, 110], [274, 102], [282, 110]], P); fw(s, [[274, 132], [274, 140], [282, 132]], P)
  T(s, 340, 126, L("balok", "beam"), { c: P.fill, fs: 10, a: "middle" })
  T(s, 290, 166, st.conn === "pinned" && goal ? L("badan saja (geser)", "web only (shear)") : L("las keliling", "all-round"), { c: P.bad, fs: 10.5, b: true }); T(s, 290, 180, L("ujung balok", "beam end"), { c: P.bad, fs: 10.5, b: true })
  // kelompok las penampang yang dipotong
  const top = det === "top" || !hasB, key = top ? st.colSec : st.beamSec, sec = secOf(key, top ? { D: st.cD, t: st.cT } : { D: st.bD, t: st.bT }), Wg = weldGroup(sec, props(sec), !top && goal && st.conn === "pinned" ? "web" : "all")
  const cx = 530, cy = 165, k = 150 / Math.max(sec.kind === "pipe" ? sec.D : Math.max(sec.d, sec.bf), 1)
  T(s, cx, 62, L("kelompok las", "weld group"), { c: P.ink, fs: 11.5, b: true, a: "middle" }); T(s, cx, 80, sec.nm, { c: P.mut, fs: 10, a: "middle" })
  if (Wg.ring) { s.append(sv("circle", { cx, cy, r: Wg.R * k, fill: "none", stroke: P.steel, "stroke-width": Math.max(sec.t * k, 2) })); s.append(sv("circle", { cx, cy, r: Wg.R * k + 3, fill: "none", stroke: P.bad, "stroke-width": 3 })) }
  else {
    R(s, cx - sec.bf * k / 2, cy - sec.d * k / 2, sec.bf * k, sec.tf * k, P.steel, null, { op: 0.45 }); R(s, cx - sec.bf * k / 2, cy + sec.d * k / 2 - sec.tf * k, sec.bf * k, sec.tf * k, P.steel, null, { op: 0.45 })
    R(s, cx - sec.tw * k / 2, cy - sec.d * k / 2, sec.tw * k, sec.d * k, P.steel, null, { op: 0.45 })
    Wg.lines.forEach(([x0, y0, x1, y1]) => s.append(sv("line", { x1: cx + x0 * k, y1: cy - y0 * k, x2: cx + x1 * k, y2: cy - y1 * k, stroke: P.bad, "stroke-width": 3, "stroke-linecap": "round" })))
  }
  T(s, cx, 268, `Lw ${nf(Wg.Lw, 0)} mm · Ix ${nf(Wg.Ix / 1e6, 2)}×10⁶ mm³`, { c: P.acc, fs: 10.5, b: true, a: "middle" })
  T(s, 14, 314, st.wType === "cjp" ? L("CJP: kekuatan = logam dasar (Tabel J2.5); base plate tetap las sudut", "CJP: strength = base metal (Table J2.5); base plate still fillet-welded") : L(`las sudut w ${nf(st.wS, 0)} mm, E${Math.round((st.FEXX || 483) / 6.895)}XX — metode elastis AISC Manual Bag. 8`, `fillet w ${nf(st.wS, 0)} mm, E${Math.round((st.FEXX || 483) / 6.895)}XX — AISC Manual Part 8 elastic method`), { c: P.mut, fs: 10.5 })
  return s
}
export function skPipes(st) {
  const P = palette("screen"), s = base(250, P, L("Pipa di atas support: penampang & span", "Pipes on the support: section & span"))
  const p = (st.pipes || [])[0]
  if (!p) { T(s, 20, 120, L("Belum ada pipa", "No pipes yet"), { c: P.mut, fs: 12 }); return s }
  const cx = 120, cy = 135, ro = 70, ri = ro * p.OD / (p.OD + 2 * (p.ti || 0))
  pipeGlyph(s, cx, cy, ro, ri, P)
  dl(s, cx - ri, cy + ro + 16, cx + ri, cy + ro + 16, `OD ${nf(p.OD, 1)}`, P, { below: true })
  T(s, cx + ro + 10, cy - 30, `t = ${nf(p.t, 2)} mm`, { c: P.acc, fs: 11.5, b: true }); if (p.ti > 0) T(s, cx + ro + 10, cy - 12, `${L("isolasi", "insulation")} ${nf(p.ti, 0)} mm`, { c: P.acc, fs: 11.5, b: true })
  T(s, cx + ro + 10, cy + 6, `${L("isi", "contents")} ρ ${nf(p.rho, 0)} kg/m³`, { c: P.acc, fs: 11.5, b: true })
  // denah span
  const x0 = 330, x1 = 590, y = 150
  s.append(sv("line", { x1: x0 - 10, y1: y, x2: x1 + 10, y2: y, stroke: P.steel, "stroke-width": 8 }))
  ;[x0, (x0 + x1) / 2, x1].forEach((x) => R(s, x - 6, y + 6, 12, 26, P.concD, null))
  dl(s, x0, y - 22, (x0 + x1) / 2, y - 22, `L = ${m2(p.L)}`, P)
  arrow(s, (x0 + x1) / 2, y + 48, (x0 + x1) / 2 + 50, y + 48, P.arw, 2.5); T(s, (x0 + x1) / 2 + 56, y + 52, `μ·W (${nf(st.mu, 2)})`, { c: P.arw, fs: 11, b: true })
  T(s, x0 - 10, y - 50, L("beban per tumpuan = w·L (span tumpuan)", "load per support = w·L (support span)"), { c: P.mut, fs: 10.5 })
  return s
}
export function skBase(st) {
  const P = palette("screen"), s = base(300, P, L("Base plate, baut angkur, pedestal & telapak", "Base plate, anchor bolts, pedestal & footing"))
  // denah base plate
  const cx = 130, cy = 150, k = 0.36
  R(s, cx - st.pbx * 1000 * k / 2, cy - st.pby * 1000 * k / 2, st.pbx * 1000 * k, st.pby * 1000 * k, P.concL, P.concD)
  R(s, cx - st.bpX * k / 2, cy - st.bpY * k / 2, st.bpX * k, st.bpY * k, P.steel, null, { op: 0.35 })
  const sec = secOf(st.colSec, { D: st.cD, t: st.cT })
  if (sec.kind === "pipe") s.append(sv("circle", { cx, cy, r: sec.D * k / 2, fill: "none", stroke: P.steel, "stroke-width": 4 }))
  else { const d = (st.colAxis === "y" ? sec.bf : sec.d) * k, b = (st.colAxis === "y" ? sec.d : sec.bf) * k; path(s, st.colAxis === "y" ? `M${cx - d / 2},${cy - b / 2} V${cy + b / 2} M${cx + d / 2},${cy - b / 2} V${cy + b / 2} M${cx - d / 2},${cy} H${cx + d / 2}` : `M${cx - d / 2},${cy - b / 2} H${cx - d / 2} M${cx - d / 2},${cy - b / 2} V${cy + b / 2} M${cx + d / 2},${cy - b / 2} V${cy + b / 2} M${cx - d / 2},${cy} H${cx + d / 2}`, { stroke: P.steel, "stroke-width": 4 }) }
  const nb = Math.max(2, Math.round(st.nb)), perSide = Math.max(1, Math.round(nb / 2))
  for (const sx of [-1, 1]) for (let i = 0; i < perSide; i++) { const y = perSide === 1 ? 0 : -st.gY / 2 + st.gY * i / (perSide - 1); s.append(sv("circle", { cx: cx + sx * st.gX * k / 2, cy: cy + y * k, r: 5, fill: P.bad })) }
  dl(s, cx - st.gX * k / 2, cy + st.bpY * k / 2 + 18, cx + st.gX * k / 2, cy + st.bpY * k / 2 + 18, `gX ${nf(st.gX, 0)}`, P, { below: true })
  dl(s, cx + st.bpX * k / 2 + 16, cy - st.gY * k / 2, cx + st.bpX * k / 2 + 16, cy + st.gY * k / 2, `gY ${nf(st.gY, 0)}`, P)
  T(s, 30, 60, `${L("Pelat", "Plate")} ${nf(st.bpX, 0)} × ${nf(st.bpY, 0)} × ${nf(st.bpT, 0)} mm`, { c: P.acc, fs: 11, b: true })
  T(s, 30, 270, `${nb} × M${st.bd} · hef ${nf(st.hef, 0)} mm`, { c: P.acc, fs: 11, b: true })
  // potongan pedestal + telapak
  const x0 = 350, gy = 120
  ground(s, gy, P, x0 - 20, W - 20)
  const kk = 90 / Math.max(st.Df + st.hp, 1)
  const ft = gy + (st.Df - st.t) * kk
  conc(s, x0, ft, 180, st.t * kk, P)
  conc(s, x0 + 90 - st.pbx * kk / 2, ft - st.hp * kk, st.pbx * kk, st.hp * kk, P)
  R(s, x0 + 90 - 4, ft - st.hp * kk - 46, 8, 46, P.steel, null)
  dl(s, x0 + 192, ft, x0 + 192, ft + st.t * kk, `t ${m2(st.t)}`, P)
  dl(s, x0 - 12, gy, x0 - 12, ft + st.t * kk, `Df ${m2(st.Df)}`, P, { left: true })
  T(s, x0, ft + st.t * kk + 22, `${L("Pedestal", "Pedestal")} ${nf(st.pbx, 2)} × ${nf(st.pby, 2)} × hp ${nf(st.hp, 2)} m`, { c: P.mut, fs: 10.5 })
  return s
}

// ---------------------------------------------------------------- gambar hasil 1: elevasi rangka + diagram momen + pondasi
export function supportElev(st, out, P) {
  const { M, G, gov, pile, lay } = out.draw
  const Wd = 980, Hd = 640, s = root(Wd, Hd, P, L("Elevasi pipe support, diagram momen dan pondasi", "Pipe support elevation, moment diagram and foundation"))
  const goal = G.kind === "goalpost", xs = M.nodes.map((n) => n.x), xmin = Math.min(...xs) - 0.6, xmax = Math.max(...xs) + 0.6
  const below = pile ? Math.min(pile.Lp, Math.max(2.5, 2 * pile.Lf)) + 0.3 : st.hp + st.t + 0.4, above = G.H + 0.9
  const k = Math.min((Wd - 120) / (xmax - xmin), (Hd - 120) / (above + below))
  const X = (x) => 60 + (x - xmin) * k, Y = (z) => 70 + (above - z) * k, cad = !!P.cad
  // lebar batang yang terlihat di bidang elevasi (m)
  const seen = (g, col) => (g.sec.kind === "pipe" ? g.sec.D : col && G.colAxis === "y" ? g.sec.bf : g.sec.d) / 1000
  if (cad) scaled(s, k, { cap: L("Elevasi pipe support, pipa & pondasi", "Pipe support elevation, pipes & foundation") })
  T(s, 20, 30, `${goal ? "Goal post" : "Stanchion"} · ${L("kolom", "column")} ${G.col.sec.nm}${M.beams.length ? " · " + L("balok", "beam") + " " + G.beam.sec.nm : ""}`, { c: P.ink, fs: 14, b: true })
  if (gov && !cad) T(s, 20, 50, `${L("Diagram momen bidang rangka", "In-plane moment diagram")} — ${gov.c.id} (LRFD)`, { c: P.mut, fs: 12, b: true })
  // tanah / pondasi
  if (pile) {
    let z = 0
    pile.layers.forEach((ly) => { if (z >= below) return; const h = Math.min(ly.h, below - z); R(s, X(xmin), Y(-z), (xmax - xmin) * k, h * k, ly.type === "clay" ? P.clay : P.sand, null, { op: 0.45 }); z += ly.h })
    s.append(sv("line", { x1: X(xmin), y1: Y(0), x2: X(xmax), y2: Y(0), stroke: P.ink, "stroke-width": 2 }))
    M.cols.forEach((c) => { const wl = cad ? seen(G.col, true) * k : 10; R(s, X(c.x) - wl / 2, Y(0), wl, Math.min(pile.Lp, below) * k, P.pile || P.steel, null); s.append(sv("line", { x1: X(c.x) - 26, y1: Y(-pile.Lf), x2: X(c.x) + 26, y2: Y(-pile.Lf), stroke: P.bad, "stroke-width": 2, "stroke-dasharray": "5 4" })) })
    T(s, X(M.cols[M.cols.length - 1].x) + 30, Y(-pile.Lf) + 4, `${L("titik jepit", "fixity")} Lf = ${nf(pile.Lf, 2)} m`, { c: P.bad, fs: 11.5, b: true })
  } else {
    const zg = -(st.hp + st.t - st.Df)                                      // muka tanah (TOC = z 0)
    R(s, X(xmin), Y(zg), (xmax - xmin) * k, (below + zg) * k, P.sand, null, { op: 0.3 })
    s.append(sv("line", { x1: X(xmin), y1: Y(zg), x2: X(xmax), y2: Y(zg), stroke: P.ink, "stroke-width": 2 }))
    ;(out.draw.models || []).forEach((m) => { const cxm = m.cx || 0; conc(s, X(cxm - m.B / 2), Y(-st.hp), m.B * k, m.t * k, P); m.peds.forEach((p) => conc(s, X(cxm + p.x - st.pbx / 2), Y(0), st.pbx * k, st.hp * k, P)) })
  }
  // batang; DXF: satu bidang per batang selebar tinggi profil, layar: garis tebal per elemen
  if (cad) {
    const mem = new Map()
    M.elems.forEach((e) => { if (e.z1 != null && e.z1 <= 1e-9 && pile) return; const a = M.nodes[e.i], b = M.nodes[e.j]; if (!mem.has(e.mem)) mem.set(e.mem, [a]); mem.get(e.mem).push(b) })
    for (const [id, p] of mem) s.append(sv("line", { x1: X(p[0].x), y1: Y(p[0].z), x2: X(p[p.length - 1].x), y2: Y(p[p.length - 1].z), stroke: P.steel, "stroke-width": (id.startsWith("c") ? seen(G.col, true) : seen(G.beam)) * k, "data-w": 1 }))
  } else M.elems.forEach((e) => { const a = M.nodes[e.i], b = M.nodes[e.j]; if (e.z1 != null && e.z1 <= 1e-9 && pile) return; s.append(sv("line", { x1: X(a.x), y1: Y(a.z), x2: X(b.x), y2: Y(b.z), stroke: P.steel, "stroke-width": e.mem.startsWith("c") ? 7 : 6, "stroke-linecap": "round" })) })
  // diagram momen (gaya ujung lokal → momen dalam, digambar tegak lurus batang)
  if (gov && !cad) {
    let mx = 1e-9
    M.elems.forEach((e, q) => { const f = gov.c.vec.slice(lay.ef + 6 * q, lay.ef + 6 * q + 6); mx = Math.max(mx, Math.abs(f[2]), Math.abs(f[5])) })
    const sc = 0.55 * k / mx
    M.elems.forEach((e, q) => {
      if (e.z1 != null && e.z1 <= 1e-9 && pile) return
      const f = gov.c.vec.slice(lay.ef + 6 * q, lay.ef + 6 * q + 6), a = M.nodes[e.i], b = M.nodes[e.j], Le = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / Le, nz = (b.x - a.x) / Le
      const mi = -f[2], mj = f[5]
      const pts = [[X(a.x), Y(a.z)], [X(a.x) + nx * mi * sc, Y(a.z) - nz * mi * sc], [X(b.x) + nx * mj * sc, Y(b.z) - nz * mj * sc], [X(b.x), Y(b.z)]]
      path(s, "M" + pts.map((p) => p.map((v) => v.toFixed(PX.d)).join(",")).join(" L") + " Z", { fill: P.arw, opacity: 0.22, stroke: P.arw, "stroke-width": 1.2, class: "dz-fade" })
    })
    let best = null
    M.elems.forEach((e, q) => { const f = gov.c.vec.slice(lay.ef + 6 * q, lay.ef + 6 * q + 6); for (const [m, n] of [[Math.abs(f[2]), e.i], [Math.abs(f[5]), e.j]]) if (!best || m > best.m) best = { m, n } })
    if (best) { const nd = M.nodes[best.n]; s.append(sv("circle", { cx: X(nd.x), cy: Y(nd.z), r: 5, fill: P.arw, class: "dz-pulse" })); T(s, X(nd.x) + 10, Y(nd.z) + 22, `M ${L("maks", "max")} ${nf(toDisp("M", best.m), 2)} ${uName("M")}`, { c: P.arw, fs: 12, b: true }) }
  }
  // pipa
  const levels = M.levels
  ;(st.pipes || []).forEach((p, i) => { const z = levels.length === 2 && p.tier === 2 ? levels[1] : levels[0], x = !goal && !(G.aL > 0 || G.aR > 0) ? 0 : p.x, up = cad ? (M.beams.length ? seen(G.beam) / 2 * k : 0) : 4, r = lim(P, pipeR(p) * k, 7); pipeGlyph(s, X(x), Y(z) - up - r, r, lim(P, p.OD / 2000 * k, 6), P); T(s, X(x), Y(z) - 10 - 2 * r, `${i + 1}`, { c: P.ink, fs: 11, b: true, a: "middle" }) })
  // penanda las sambungan
  const wl = cad ? [] : out.draw.welds || []
  wl.forEach((it) => {
    const c = M.cols[it.ci], z = it.kind === "bp" ? 0 : it.tier === 2 && M.levels.length === 2 ? M.levels[1] : M.levels[0], x = X(c.x), y = Y(z)
    const tri = (cx, cy, dx, dy) => fw(s, [[cx, cy], [cx + dx, cy], [cx, cy + dy]], P)
    if (it.kind === "bp") { tri(x - 5, y, -8, -8); tri(x + 5, y, 8, -8) }
    else if (it.det === "top") { tri(x - 5, y + 4, -8, 8); tri(x + 5, y + 4, 8, 8) }
    else { const sx = it.side || 1; tri(x + sx * 5, y - 4, sx * 8, -8); tri(x + sx * 5, y + 4, sx * 8, 8) }
  })
  if (wl.length) { fw(s, [[Wd - 250, Hd - 20], [Wd - 240, Hd - 20], [Wd - 250, Hd - 30]], P); T(s, Wd - 234, Hd - 17, L("las sambungan (lihat tabel Las)", "welded joints (see Welds table)"), { c: P.bad, fs: 11, b: true }) }
  dim(s, 30, Y(G.H), 30, Y(0), `H = ${nf(G.H, 2)} m`, P, 0, true)
  if (goal) dim(s, X(-G.S / 2), Y(-0.05) + (pile ? 0 : 0), X(G.S / 2), Y(-0.05), `S = ${nf(G.S, 2)} m`, P, 18)
  T(s, 20, Hd - 12, pile ? L("kaki tiang diteruskan ke titik jepit Lf (Davisson–Robinson) dalam model rangka", "pile legs extended to the fixity depth Lf (Davisson–Robinson) in the frame model") : L("dasar kolom di puncak pedestal (z = 0)", "column base at pedestal top (z = 0)"), { c: P.mut, fs: 11 })
  return s
}

// ---------------------------------------------------------------- gambar hasil 2: tampak samping (arah pipa, Y–Z)
export function supportSide(st, out, P) {
  const { G, sl, govY } = out.draw
  const Wd = 980, Hd = 420, s = root(Wd, Hd, P, L("Tampak samping arah pipa", "Side view along the pipes"))
  T(s, 20, 30, L("Tampak samping (arah Y, sepanjang pipa): kolom sebagai kantilever", "Side view (Y direction, along the pipes): column as a cantilever"), { c: P.ink, fs: 14, b: true })
  const gy = 340, k = 230 / Math.max(G.H, 0.5), cx = 300
  s.append(sv("line", { x1: 60, y1: gy, x2: 560, y2: gy, stroke: P.ink, "stroke-width": 2 }))
  R(s, cx - 6, gy - G.H * k, 12, G.H * k, P.steel, null)
  s.append(sv("line", { x1: 80, y1: gy - G.H * k - 10, x2: 540, y2: gy - G.H * k - 10, stroke: P.steel, "stroke-width": 10, "stroke-linecap": "round" }))
  arrow(s, cx + 30, gy - G.H * k - 30, cx + 120, gy - G.H * k - 30, P.arw, 3); T(s, cx + 30, gy - G.H * k - 42, L("gesek μW · angkur · angin Y · gempa Y", "friction μW · anchor · wind Y · seismic Y"), { c: P.arw, fs: 11.5, b: true })
  dim(s, 120, gy - G.H * k, 120, gy, `H = ${nf(G.H, 2)} m`, P, 0, true)
  if (govY) {
    const v = govY.v
    T(s, 650, 140, `${L("Dasar kolom penentu arah Y", "Governing column base, Y")} — ${govY.c.id}`, { c: P.ink, fs: 12.5, b: true })
    ;[[`Vy`, `${nf(toDisp("F", Math.abs(v[2])), 2)} ${uName("F")}`], [`Mx`, `${nf(toDisp("M", Math.abs(v[3])), 2)} ${uName("M")}`], [`P`, `${nf(toDisp("F", v[0]), 2)} ${uName("F")}`]].forEach(([a, b], i) => T(s, 660, 170 + i * 24, `${a} = ${b}`, { c: P.mut, fs: 12 }))
  }
  if (sl) T(s, 650, 262, `${L("Gesek total μ·W", "Total friction μ·W")}: ${nf(toDisp("F", sl.pls.reduce((a, p) => a + p.Ff, 0)), 2)} ${uName("F")}`, { c: P.mut, fs: 12 })
  T(s, 60, Hd - 14, L("Arah Y tidak ditahan bracing: tiap kolom kantilever dari dasar jepit; gesek pipa tidak digabung dengan angin/gempa (PIP STC01015).", "Y direction not braced: each column cantilevers from a fixed base; pipe friction is not combined with wind/seismic (PIP STC01015)."), { c: P.mut, fs: 11 })
  return s
}

// ---------------------------------------------------------------- gambar hasil 3: profil lateral kaki tiang (Winkler)
export function legProfile(out, P) {
  const { pile } = out.draw, A = pile.res
  const Wd = 980, Hd = 520, s = root(Wd, Hd, P, L("Profil lateral kaki tiang", "Pile-leg lateral profile"))
  T(s, 20, 30, `${L("Kaki tiang penentu", "Governing leg")} — ${A.wS ? A.wS.c.id : ""} · Lf ${nf(pile.Lf, 2)} m`, { c: P.ink, fs: 14, b: true })
  const pm = pile.pm, zMax = Math.min(pile.Lp, Math.max(5 * pile.Lf, 6)), top = 70, kz = (Hd - top - 50) / zMax, Zr = (z) => top + z * kz
  const panel = (x0, w, ttl, vals, unit, col) => {
    const mx = Math.max(...vals.map((v) => Math.abs(v)), 1e-9), kx = (w / 2 - 12) / mx, mid = x0 + w / 2
    R(s, x0, top - 10, w, Hd - top - 30, P.fill, P.line, { rx: 10 }); T(s, mid, top - 18, ttl, { c: P.ink, fs: 12.5, b: true, a: "middle" })
    s.append(sv("line", { x1: mid, y1: Zr(0), x2: mid, y2: Zr(zMax), stroke: P.line, "stroke-width": 1 }))
    for (let q = 0; q <= 4; q++) T(s, x0 + 6, Zr(zMax * q / 4) + 4, nf(zMax * q / 4, 1), { c: P.mut, fs: 10 })
    const pts = pm.uH.z.map((z, i) => [z, vals[i]]).filter(([z]) => z >= 0 && z <= zMax)
    path(s, pts.map(([z, v], i) => `${i ? "L" : "M"}${(mid + v * kx).toFixed(PX.d)},${Zr(z).toFixed(PX.d)}`).join(" "), { stroke: col, "stroke-width": 3, class: "dz-draw", pathLength: 1 })
    let im = 0; pts.forEach(([, v], i) => { if (Math.abs(v) > Math.abs(pts[im][1])) im = i })
    T(s, mid, top + 6, `${L("maks", "max")} ${nf(Math.abs(pts[im][1]), 1)} ${unit}`, { c: col, fs: 11, b: true, a: "middle" })
  }
  const wy = A.wY, wm = A.wS
  if (wy) { const r = pm.resp(wy.H, wy.M); panel(40, 440, `${L("Defleksi y", "Deflection y")} · ${wy.c.id}`, pm.uH.y.map((v, i) => (wy.H * v - wy.M * pm.uM.y[i]) * 1000), "mm", P.wind); void r }
  if (wm) panel(500, 440, `${L("Momen M", "Moment M")} · ${wm.c.id}`, wm.Mz.map((v) => toDisp("M", v)), uName("M"), P.arw)
  T(s, 40, Hd - 8, L("kedalaman dari muka tanah (m) · Winkler (nh Terzaghi / 67cu)", "depth below grade (m) · Winkler (Terzaghi nh / 67cu)"), { c: P.mut, fs: 10.5 })
  return s
}
export { NPS }
