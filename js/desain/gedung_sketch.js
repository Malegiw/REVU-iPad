// Sketsa formulir Geometri gedung & grid: 5 tampilan yang langsung berubah saat diketik — Denah grid, Potongan I–I (melintang),
// Potongan II–II (memanjang), Tampak depan, dan Isometri 3D. Bentang yang sedang diketik disorot; ketuk angka bentang di gambar
// untuk langsung mengisi kotaknya. Skala proporsional terhadap ukuran sebenarnya (bukan simbol).
import { L, nf } from "./core.js"
import { el, sv } from "./ui.js"
import { palette, root, T, R, path } from "./draw.js"
import { gridN, gridL, openLayout } from "./gedung.js"
import { geomOf } from "./gedung_ui.js"
import { stairGeo } from "./gedung_stair.js"

let VIEW = "plan", FOCUS = null
const VIEWS = () => ({ plan: L("Denah grid", "Grid plan"), secY: L("Potongan I–I", "Section I–I"), secX: L("Potongan II–II", "Section II–II"), elev: L("Tampak depan", "Front elevation"), iso: L("3D", "3D") })
const W = 900, H = 470
const ln = (s, x1, y1, x2, y2, c, w = 1.2, o = {}) => s.append(sv("line", { x1, y1, x2, y2, stroke: c, "stroke-width": w, "stroke-linecap": "round", ...o }))
const gl = (s, x1, y1, x2, y2, P) => ln(s, x1, y1, x2, y2, P.mut, 0.8, { "stroke-dasharray": "12 4 2 4" })
const bubble = (s, x, y, t, P, hot) => { s.append(sv("circle", { cx: x, cy: y, r: 11, fill: hot ? P.acc : P.bg, stroke: hot ? P.acc : P.ink, "stroke-width": 1.3 })); T(s, x, y + 1, t, { c: hot ? "#fff" : P.ink, fs: 9.5, b: true, a: "middle", base: "middle" }) }
const halo = (s, P, w = 3) => { const t = s.lastChild; if (t && t.setAttribute) { t.setAttribute("stroke", P.bg); t.setAttribute("stroke-width", String(w)); t.setAttribute("paint-order", "stroke"); t.setAttribute("stroke-linejoin", "round") } }
// dimensi horizontal / vertikal; tap → isi kotak bentang (data-ax, data-i)
function dimH(s, x1, x2, y, txt, P, tap, hot) {
  const g = sv("g", tap ? { "data-ax": tap[0], "data-i": tap[1], style: "cursor:pointer" } : {})
  const c = hot ? P.acc : P.mut
  g.append(sv("line", { x1, y1: y, x2, y2: y, stroke: c, "stroke-width": hot ? 1.6 : 1 }))
  for (const x of [x1, x2]) g.append(sv("line", { x1: x - 4, y1: y + 4, x2: x + 4, y2: y - 4, stroke: c, "stroke-width": 1.4 }))
  if (tap) g.append(sv("rect", { x: Math.min(x1, x2), y: y - 16, width: Math.abs(x2 - x1), height: 22, fill: "transparent" }))
  s.append(g); T(g, (x1 + x2) / 2, y - 5, txt, { c: hot ? P.acc : tap ? P.ink : P.mut, fs: hot ? 11 : 10, b: !!(tap || hot), a: "middle" }); halo(g, P)
}
function dimV(s, x, y1, y2, txt, P, left, tap, hot, rot) {
  const g = sv("g", tap ? { "data-ax": tap[0], "data-i": tap[1], style: "cursor:pointer" } : {})
  const c = hot ? P.acc : P.mut
  g.append(sv("line", { x1: x, y1, x2: x, y2, stroke: c, "stroke-width": hot ? 1.6 : 1 }))
  for (const y of [y1, y2]) g.append(sv("line", { x1: x - 4, y1: y + 4, x2: x + 4, y2: y - 4, stroke: c, "stroke-width": 1.4 }))
  if (tap) g.append(sv("rect", { x: left ? x - 46 : x, y: Math.min(y1, y2), width: 46, height: Math.abs(y2 - y1), fill: "transparent" }))
  if (rot) { const tx = left ? x - 7 : x + 13, ty = (y1 + y2) / 2; T(g, tx, ty, txt, { c: hot ? P.acc : tap ? P.ink : P.mut, fs: hot ? 11 : 10, b: !!(tap || hot), a: "middle" }); g.lastChild.setAttribute("transform", `rotate(-90 ${tx} ${ty})`) }
  else T(g, left ? x - 6 : x + 6, (y1 + y2) / 2 + 4, txt, { c: hot ? P.acc : tap ? P.ink : P.mut, fs: hot ? 11 : 10, b: !!(tap || hot), a: left ? "end" : "start" })
  s.append(g); halo(g, P)
}
const lvl = (s, x, y, txt, P) => { path(s, `M${x} ${y} l-5 -7 h10 z`, { fill: P.mut }); T(s, x + 8, y - 1, txt, { c: P.mut, fs: 9 }) }
const isF = (ax, i) => FOCUS && FOCUS.ax === ax && FOCUS.i === i

// geometri tegak dari isian (sama dengan analyzeBuilding)
function vert(st, G) {
  const tn = Math.tan((st.th || 0) * Math.PI / 180), hF = +st.hF || 1, hE = Math.max(+st.hE || 4, hF + 2), ov = Math.max(+st.ov || 0, 0)
  const zR = hE + G.Ly / 2 * tn, zEv = hE - ov * tn, dT = Math.max(+st.dTB || 0, 0)
  const Df = Math.max(+st.Df || 1.5, dT + (st.tbh || 400) / 1000 + 0.3), Bf = +st.B || 1.6, tf = +st.t || 0.4
  return { tn, hF, hE, ov, zR, zEv, dT, Df, Bf, tf, zr: (y) => hE + (G.Ly / 2 - Math.abs(y - G.Ly / 2)) * tn }
}

// ---------------------------------------------------------------- denah grid
function plan(st, P) {
  const G = geomOf(st), V = vert(st, G), s = root(W, H, P, L("Denah grid: as, bentang, kolom & balok", "Grid plan: lines, spans, columns & beams"))
  const xa = -0.15, xb = G.Lx + 0.15, ya = -V.ov, yb = G.Ly + V.ov
  const k = Math.min((W - 250) / (xb - xa), (H - 200) / (yb - ya)), x0 = 120 + (W - 250 - (xb - xa) * k) / 2 - xa * k, y0 = H - 70 - (H - 200 - (yb - ya) * k) / 2 + ya * k
  const X = (x) => x0 + x * k, Y = (y) => y0 - y * k, mm = (v) => Math.max(v / 1000 * k, 3)
  // atap (garis tritisan) + bubungan
  path(s, `M${X(xa)} ${Y(ya)} H${X(xb)} V${Y(yb)} H${X(xa)} Z`, { stroke: P.steel, "stroke-width": 1, "stroke-dasharray": "7 4", fill: "none" })
  ln(s, X(xa), Y(G.Ly / 2), X(xb), Y(G.Ly / 2), P.steel, 1.2, { "stroke-dasharray": "14 4 2 4" })
  T(s, X(xb) - 4, Y(G.Ly / 2) - 5, L("bubungan", "ridge"), { c: P.steel, fs: 9, a: "end" }); halo(s, P)
  T(s, X(xb) - 4, Y(ya) - 5, L(`tritisan ${nf(V.ov, 2)} m`, `eave ${nf(V.ov, 2)} m`), { c: P.steel, fs: 9, a: "end" }); halo(s, P)
  // pelat per panel + sorotan
  for (let i = 0; i < G.nx; i++) for (let j = 0; j < G.ny; j++) {
    const hot = isF("sx", i) || isF("sy", j)
    R(s, X(G.X[i]), Y(G.Y[j + 1]), G.sx[i] * k, G.sy[j] * k, hot ? P.acc : P.concL, "none", { op: hot ? 0.22 : 0.55 })
    if (G.sx[i] * k > 60 && G.sy[j] * k > 34) { T(s, X(G.X[i] + G.sx[i] / 2), Y(G.Y[j] + G.sy[j] / 2) + 4, `${nf(G.sx[i], 2)} × ${nf(G.sy[j], 2)}`, { c: P.mut, fs: 9, a: "middle" }) }
  }
  // balok & kolom
  G.X.forEach((x) => R(s, X(x) - mm(G.B1.b) / 2, Y(G.Ly), mm(G.B1.b), G.Ly * k, P.conc, P.concD, { sw: 0.5 }))
  G.Y.forEach((y) => R(s, X(0), Y(y) - mm(G.B2.b) / 2, G.Lx * k, mm(G.B2.b), P.conc, P.concD, { sw: 0.5 }))
  for (const x of G.X) for (const y of G.Y) R(s, X(x) - mm(G.C.b) / 2, Y(y) - mm(G.C.h) / 2, mm(G.C.b), mm(G.C.h), P.concD, P.ink, { sw: 1 })
  // bukaan dinding tepi
  openLayout(st.open, G.nx, G.ny, G.sx, G.sy, G.Hup, []).forEach((q) => {
    const c = q.door ? P.acc : q.k === "lv" ? P.mut : P.wind
    q.at.forEach((t) => {
      if (q.side === "S" || q.side === "N") R(s, X(t - q.w / 2), (q.side === "S" ? Y(0) : Y(G.Ly)) - 3, q.w * k, 6, c, "none", { op: 0.85 })
      else R(s, (q.side === "W" ? X(0) : X(G.Lx)) - 3, Y(t + q.w / 2), 6, q.w * k, c, "none", { op: 0.85 })
    })
  })
  // label elemen
  { const bx = X(G.X[0]) + mm(G.B1.b) / 2 + 10, by = Y(G.Y[G.ny - 1] + G.sy[G.ny - 1] / 2); T(s, bx, by, `B1 ${G.B1.b}×${G.B1.h}`, { c: P.ink, fs: 8.5, b: true, a: "middle" }); s.lastChild.setAttribute("transform", `rotate(-90 ${bx} ${by})`); halo(s, P) }
  T(s, X(G.X[0] + G.sx[0] / 2), Y(G.Y[0]) + mm(G.B2.b) / 2 + 11, `B2 ${G.B2.b}×${G.B2.h}`, { c: P.ink, fs: 8.5, b: true, a: "middle" }); halo(s, P)
  T(s, X(0) - mm(G.C.b) / 2 - 3, Y(0) + mm(G.C.h) / 2 + 11, `K1 ${G.C.b}×${G.C.h}`, { c: P.ink, fs: 8.5, b: true, a: "end" }); halo(s, P)
  // as + gelembung
  const top = Y(yb), bot = Y(ya), lef = X(xa), rig = X(xb)
  G.X.forEach((x, i) => { const hot = isF("sx", i) || isF("sx", i - 1); gl(s, X(x), top - 62, X(x), bot + 14, P); bubble(s, X(x), top - 74, gridN(i), P, hot); bubble(s, X(x), bot + 26, gridN(i), P, hot) })
  G.Y.forEach((y, j) => { const hot = isF("sy", j) || isF("sy", j - 1); gl(s, lef - 62, Y(y), rig + 14, Y(y), P); bubble(s, lef - 74, Y(y), gridL(j), P, hot); bubble(s, rig + 26, Y(y), gridL(j), P, hot) })
  // rantai dimensi (ketuk = isi bentang)
  G.sx.forEach((v, i) => dimH(s, X(G.X[i]), X(G.X[i + 1]), top - 16, nf(v, 2), P, ["sx", i], isF("sx", i)))
  dimH(s, X(0), X(G.Lx), top - 40, `${nf(G.Lx, 2)} m`, P)
  G.sy.forEach((v, j) => dimV(s, lef - 16, Y(G.Y[j]), Y(G.Y[j + 1]), nf(v, 2), P, true, ["sy", j], isF("sy", j), true))
  dimV(s, lef - 40, Y(0), Y(G.Ly), `${nf(G.Ly, 2)} m`, P, true, null, false, true)
  // potongan I–I (melintang) & II–II (memanjang)
  const cx = G.sx[0] * 0.72, cy = G.sy[0] * 0.28
  const cut = (x1, y1, x2, y2, lab, dx, dy) => {
    ln(s, x1, y1, x2, y2, P.acc, 1.3, { "stroke-dasharray": "16 4 3 4" })
    for (const [x, y] of [[x1, y1], [x2, y2]]) { path(s, `M${x} ${y} l${dx * 12} ${dy * 12}`, { stroke: P.acc, "stroke-width": 2.2 }); path(s, `M${x + dx * 12} ${y + dy * 12} l${-dx * 5 + dy * 4} ${-dy * 5 + dx * 4} M${x + dx * 12} ${y + dy * 12} l${-dx * 5 - dy * 4} ${-dy * 5 - dx * 4}`, { stroke: P.acc, "stroke-width": 1.6 }); T(s, x + dx * 24, y + dy * 24 + 4, lab, { c: P.acc, fs: 10, b: true, a: "middle" }); halo(s, P) }
  }
  cut(X(cx), Y(yb) + 2, X(cx), Y(ya) - 2, "I", 1, 0)
  cut(X(xa) + 2, Y(cy), X(xb) - 2, Y(cy), "II", 0, -1)
  // arah
  const ax0 = 22, ay0 = H - 22
  ln(s, ax0, ay0, ax0 + 40, ay0, P.ink, 1.4); path(s, `M${ax0 + 40} ${ay0} l-7 -4 v8 z`, { fill: P.ink }); T(s, ax0 + 46, ay0 + 4, L("X memanjang (as 1, 2, 3 …)", "X longitudinal (lines 1, 2, 3 …)"), { c: P.mut, fs: 9 })
  ln(s, ax0, ay0, ax0, ay0 - 34, P.ink, 1.4); path(s, `M${ax0} ${ay0 - 34} l-4 7 h8 z`, { fill: P.ink }); T(s, ax0 + 6, ay0 - 28, L("Y melintang (as A, B …)", "Y transverse (lines A, B …)"), { c: P.mut, fs: 9 })
  T(s, W - 16, H - 14, L(`as ${gridL(0)} = depan · ketuk angka bentang untuk mengubah`, `line ${gridL(0)} = front · tap a span to edit`), { c: P.mut, fs: 9, a: "end" })
  return s
}

// ---------------------------------------------------------------- potongan melintang (I–I) & memanjang (II–II)
function section(st, P, across) {
  const G = geomOf(st), V = vert(st, G)
  const s = root(W, H, P, across ? L("Potongan I–I melintang", "Section I–I transverse") : L("Potongan II–II memanjang", "Section II–II longitudinal"))
  const Lh = across ? G.Ly : G.Lx, ticks = across ? G.Y : G.X, spans = across ? G.sy : G.sx, ax = across ? "sy" : "sx", nm = across ? gridL : gridN
  const cw = (across ? G.C.h : G.C.b) / 1000, bm = across ? G.B1 : G.B2, ts = (+st.ts || 150) / 1000
  const ext = across ? V.ov : 0.15
  const ua = -ext - 0.9, ub = Lh + ext + 1.3, za = -V.Df - 0.15, zb = V.zR + 0.35
  const k = Math.min((W - 220) / (ub - ua), (H - 110) / (zb - za)), u0 = 110 + (W - 220 - (ub - ua) * k) / 2 - ua * k, z0 = H - 62 - (H - 110 - (zb - za) * k) / 2 + za * k
  const U = (u) => u0 + u * k, Z = (z) => z0 - z * k
  T(s, 16, 24, across ? L("Potongan I–I — melintang (bentang rafter, as Y)", "Section I–I — transverse (rafter span, Y lines)") : L("Potongan II–II — memanjang (searah bubungan, as X)", "Section II–II — longitudinal (along the ridge, X lines)"), { c: P.ink, fs: 12, b: true })
  // sorotan bentang
  spans.forEach((v, i) => { if (isF(ax, i)) R(s, U(ticks[i]), Z(V.zR), v * k, (V.zR + V.Df) * k, P.acc, "none", { op: 0.12 }) })
  // tanah
  ln(s, U(ua), Z(0), U(ub), Z(0), P.ink, 1.5)
  for (let u = ua; u < ub; u += 0.3) ln(s, U(u), Z(0), U(u) - 6, Z(0) + 6, P.mut, 0.7)
  // telapak, kolom, sloof, balok lantai + pelat, balok ring
  ticks.forEach((t) => {
    R(s, U(t - V.Bf / 2), Z(-V.Df + V.tf), V.Bf * k, V.tf * k, P.conc, P.concD, { sw: 0.8 })
    R(s, U(t - cw / 2), Z(V.hE), cw * k, (V.hE + V.Df - V.tf) * k, P.concD, P.ink, { sw: 0.8 })
  })
  const tbh = (+st.tbh || 400) / 1000, rbh = (+st.rbh || 400) / 1000
  R(s, U(0), Z(-V.dT), Lh * k, tbh * k, P.conc, P.concD, { sw: 0.7 })
  R(s, U(-cw / 2), Z(V.hF), (Lh + cw) * k, ts * k, P.concL, P.concD, { sw: 0.7 })
  R(s, U(0), Z(V.hF - ts), Lh * k, (bm.h / 1000 - ts) * k, P.conc, P.concD, { sw: 0.7 })
  R(s, U(0), Z(V.hE), Lh * k, rbh * k, P.conc, P.concD, { sw: 0.7 })
  // atap
  if (across) {
    path(s, `M${U(-V.ov)} ${Z(V.zEv)} L${U(G.Ly / 2)} ${Z(V.zR)} L${U(G.Ly + V.ov)} ${Z(V.zEv)}`, { stroke: P.steel, "stroke-width": 4, fill: "none", "stroke-linejoin": "round" })
    for (let j = 1; j < G.ny; j++) if (V.zr(G.Y[j]) - V.hE > 0.05) ln(s, U(G.Y[j]), Z(V.hE), U(G.Y[j]), Z(V.zr(G.Y[j])), P.steel, 2.6)
    if (st.ceil !== false) ln(s, U(0), Z(V.hE - rbh - 0.05), U(G.Ly), Z(V.hE - rbh - 0.05), P.mut, 1, { "stroke-dasharray": "5 3" })
    T(s, U(G.Ly / 2) + 8, Z(V.zR) - 6, `θ ${nf(st.th, 0)}° · rafter`, { c: P.steel, fs: 9.5, b: true }); halo(s, P)
  } else {
    R(s, U(-0.15), Z(V.zR), (G.Lx + 0.3) * k, (V.zR - V.zEv) * k, P.grid, "none", { op: 0.7 })
    ln(s, U(-0.15), Z(V.zR), U(G.Lx + 0.15), Z(V.zR), P.steel, 2.4); ln(s, U(-0.15), Z(V.zEv), U(G.Lx + 0.15), Z(V.zEv), P.steel, 2.4)
    G.X.forEach((x) => ln(s, U(x), Z(V.hE), U(x), Z(V.zR), P.steel, 2.6))
    T(s, U(G.Lx / 2), Z(V.zR) - 6, L("bubungan (rafter tiap as terlihat tegak)", "ridge (rafters on each line seen upright)"), { c: P.steel, fs: 9.5, b: true, a: "middle" }); halo(s, P)
  }
  // label elemen
  const mid = ticks.length > 1 ? (ticks[0] + ticks[1]) / 2 : Lh / 2
  T(s, U(mid), Z(V.hF - bm.h / 1000) + 12, `${across ? "B1" : "B2"} ${bm.b}×${bm.h} · S1 t ${nf(ts * 1000, 0)}`, { c: P.ink, fs: 9, b: true, a: "middle" }); halo(s, P)
  T(s, U(mid), Z(V.hE - rbh) + 12, `RB ${st.rbb}×${st.rbh}`, { c: P.ink, fs: 9, b: true, a: "middle" }); halo(s, P)
  T(s, U(mid), Z(-V.dT - tbh) + 12, `TB ${st.tbb}×${st.tbh}`, { c: P.ink, fs: 9, b: true, a: "middle" }); halo(s, P)
  T(s, U(ticks[0]) + cw * k / 2 + 4, Z((V.hF + V.hE) / 2), `K1`, { c: P.ink, fs: 9, b: true }); halo(s, P)
  T(s, U(ticks[0] + V.Bf / 2) + 4, Z(-V.Df + V.tf / 2) + 4, "F1", { c: P.ink, fs: 9, b: true }); halo(s, P)
  // as + gelembung
  ticks.forEach((t, i) => { const hot = isF(ax, i) || isF(ax, i - 1); gl(s, U(t), Z(V.zR) - 6, U(t), Z(za) + 4, P); bubble(s, U(t), Z(za) + 18, nm(i), P, hot) })
  // dimensi
  const yd = Z(za) + 44
  spans.forEach((v, i) => dimH(s, U(ticks[i]), U(ticks[i + 1]), yd - 0, nf(v, 2), P, [ax, i], isF(ax, i)))
  const ur = U(ub) - 4
  dimV(s, ur - 34, Z(0), Z(V.hF), `hF ${nf(V.hF, 2)}`, P, false, null, false, true)
  dimV(s, ur - 6, Z(0), Z(V.hE), `hE ${nf(V.hE, 2)}`, P, false, null, false, true)
  const xl = U(ua) - 6
  ;[[0, "±0,00"], [V.hF, `+${nf(V.hF, 2)}`], [V.hE, `+${nf(V.hE, 2)}`], [V.zR, `+${nf(V.zR, 2)}`]].forEach(([z, t]) => { path(s, `M${xl} ${Z(z)} l-5 -7 h10 z`, { fill: P.mut }); T(s, xl - 8, Z(z) - 1, t, { c: P.mut, fs: 9, a: "end" }) })
  if (V.dT > 0.01) dimV(s, ur - 34, Z(0), Z(-V.dT), `dTB ${nf(V.dT, 2)}`, P, false)
  if (across && V.ov > 0) dimH(s, U(-V.ov), U(0), Z(V.hE + 0.45), `ov ${nf(V.ov, 2)}`, P)
  T(s, W - 16, 24, L(across ? `dilihat dari as ${gridN(0)} · ketuk angka bentang untuk mengubah` : `dilihat dari depan (as ${gridL(0)}) · ketuk angka bentang untuk mengubah`, across ? `seen from line ${gridN(0)} · tap a span to edit` : `seen from the front (line ${gridL(0)}) · tap a span to edit`), { c: P.mut, fs: 9, a: "end" })
  return s
}

// ---------------------------------------------------------------- tampak depan (as A): dinding, bukaan, tangga
function elev(st, P) {
  const G = geomOf(st), V = vert(st, G), s = root(W, H, P, L("Tampak depan", "Front elevation"))
  const ua = -1.2, ub = G.Lx + 1.2, za = -0.6, zb = V.zR + 0.4
  const k = Math.min((W - 200) / (ub - ua), (H - 100) / (zb - za)), u0 = 100 + (W - 200 - (ub - ua) * k) / 2 - ua * k, z0 = H - 60 - (H - 100 - (zb - za) * k) / 2 + za * k
  const U = (u) => u0 + u * k, Z = (z) => z0 - z * k
  T(s, 16, 24, L(`Tampak depan — dinding as ${gridL(0)} (pintu, jendela, tangga)`, `Front elevation — wall line ${gridL(0)} (doors, windows, stairs)`), { c: P.ink, fs: 12, b: true })
  G.sx.forEach((v, i) => { if (isF("sx", i)) R(s, U(G.X[i]), Z(V.zR), v * k, V.zR * k, P.acc, "none", { op: 0.12 }) })
  ln(s, U(ua), Z(0), U(ub), Z(0), P.ink, 1.5); for (let u = ua; u < ub; u += 0.3) ln(s, U(u), Z(0), U(u) - 6, Z(0) + 6, P.mut, 0.7)
  R(s, U(0), Z(V.hE), G.Lx * k, V.hE * k, P.fill, P.ink, { sw: 1 })
  G.X.forEach((x) => R(s, U(x - G.C.b / 2000), Z(V.hE), G.C.b / 1000 * k, V.hE * k, P.concL, P.concD, { sw: 0.6 }))
  R(s, U(0), Z(V.hF), G.Lx * k, G.B2.h / 1000 * k, P.concL, P.concD, { sw: 0.6 }); R(s, U(0), Z(V.hE), G.Lx * k, (+st.rbh || 400) / 1000 * k, P.concL, P.concD, { sw: 0.6 })
  R(s, U(-0.15), Z(V.zR), (G.Lx + 0.3) * k, (V.zR - V.zEv) * k, P.grid, P.ink, { sw: 0.8 })
  for (let u = 0.1; u < G.Lx + 0.15; u += 0.25) ln(s, U(u), Z(V.zR), U(u), Z(V.zEv), P.line, 0.6)
  ln(s, U(-0.15), Z(V.zEv), U(G.Lx + 0.15), Z(V.zEv), P.steel, 2.2)
  const ops = openLayout(st.open, G.nx, G.ny, G.sx, G.sy, G.Hup, []).filter((q) => q.side === "S")
  ops.forEach((q) => q.at.forEach((t) => {
    const z1 = V.hF + q.sill, c = q.door ? P.acc : q.k === "lv" ? P.mut : P.wind
    if (q.door && st.stair !== "none" && V.hF > 0.2) {
      const { w, n } = stairGeo(V.hF, st, q)
      R(s, U(t - w / 2), Z(V.hF), w * k, V.hF * k, P.conc, P.ink, { sw: 0.8 })
      for (let i = 1; i < n; i++) ln(s, U(t - w / 2), Z(i * V.hF / n), U(t + w / 2), Z(i * V.hF / n), P.ink, 0.5)
      if (st.rail !== false) for (const e of [-1, 1]) ln(s, U(t + e * w / 2), Z(V.hF), U(t + e * w / 2), Z(V.hF + 1), P.steel, 1.3)
    }
    R(s, U(t - q.w / 2), Z(z1 + q.h), q.w * k, q.h * k, P.bg, c, { sw: 1.3 })
    if (q.k === "d2") ln(s, U(t), Z(z1), U(t), Z(z1 + q.h), c, 0.9)
    T(s, U(t), Z(z1 + q.h) - 4, q.k === "d2" ? "P1" : q.k === "d1" ? "P2" : q.k === "win" ? "J1" : "LV1", { c, fs: 9, b: true, a: "middle" })
  }))
  G.X.forEach((x, i) => { const hot = isF("sx", i) || isF("sx", i - 1); gl(s, U(x), Z(V.zR) - 4, U(x), Z(za) + 4, P); bubble(s, U(x), Z(za) + 16, gridN(i), P, hot) })
  G.sx.forEach((v, i) => dimH(s, U(G.X[i]), U(G.X[i + 1]), Z(za) + 42, nf(v, 2), P, ["sx", i], isF("sx", i)))
  const ul = U(ub) - 30
  ;[[0, "±0,00"], [V.hF, `+${nf(V.hF, 2)}`], [V.hE, `+${nf(V.hE, 2)}`], [V.zR, `+${nf(V.zR, 2)}`]].forEach(([z, t]) => lvl(s, ul, Z(z), t, P))
  if (!ops.length) T(s, U(G.Lx / 2), Z(V.hF + 1.2), L("(belum ada bukaan di as depan — isi di bagian Arsitektur)", "(no openings on the front line yet — add them under Architecture)"), { c: P.mut, fs: 9.5, a: "middle" })
  return s
}

// ---------------------------------------------------------------- isometri 3D
function iso(st, P) {
  const G = geomOf(st), V = vert(st, G), s = root(W, H, P, L("Isometri rangka gedung", "Building frame isometric"))
  const c30 = Math.cos(Math.PI / 6), s30 = 0.5
  const pr = (x, y, z) => [(x + y) * c30, (x - y) * s30 - z]
  const pts = []; for (const x of [-0.15, G.Lx + 0.15 + 1.4]) for (const y of [-V.ov - 1.2, G.Ly + V.ov]) for (const z of [-V.dT - 0.5, V.zR]) pts.push(pr(x, y, z))
  const ux = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))], uy = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))]
  const k = Math.min((W - 80) / (ux[1] - ux[0]), (H - 70) / (uy[1] - uy[0])), ox = 40 + (W - 80 - (ux[1] - ux[0]) * k) / 2 - ux[0] * k, oy = 40 + (H - 70 - (uy[1] - uy[0]) * k) / 2 - uy[0] * k
  const p = (x, y, z) => { const [a, b] = pr(x, y, z); return [ox + a * k, oy + b * k] }
  const L3 = (a, b, c, w = 1.2, o = {}) => { const [x1, y1] = p(...a), [x2, y2] = p(...b); ln(s, x1, y1, x2, y2, c, w, o) }
  const poly = (arr, fill, op, stroke = "none", sw = 0.6) => s.append(sv("polygon", { points: arr.map((q) => p(...q).map((v) => v.toFixed(1)).join(",")).join(" "), fill, "fill-opacity": op, stroke, "stroke-width": sw }))
  T(s, 16, 24, L("Isometri — rangka beton, lantai panggung & atap baja (dilihat dari depan-kanan)", "Isometric — RC frame, raised floor & steel roof (seen from front-right)"), { c: P.ink, fs: 12, b: true })
  // muka tanah + as
  poly([[-0.6, -V.ov - 0.6, 0], [G.Lx + 0.6, -V.ov - 0.6, 0], [G.Lx + 0.6, G.Ly + V.ov + 0.6, 0], [-0.6, G.Ly + V.ov + 0.6, 0]], P.grid, 0.35, P.line)
  G.X.forEach((x, i) => { const hot = isF("sx", i) || isF("sx", i - 1); L3([x, -V.ov - 0.9, 0], [x, G.Ly + V.ov + 0.4, 0], P.mut, 0.8, { "stroke-dasharray": "10 4 2 4" }); const [bx, by] = p(x, -V.ov - 1.25, 0); bubble(s, bx, by, gridN(i), P, hot) })
  G.Y.forEach((y, j) => { const hot = isF("sy", j) || isF("sy", j - 1); L3([-0.4, y, 0], [G.Lx + 0.9, y, 0], P.mut, 0.8, { "stroke-dasharray": "10 4 2 4" }); const [bx, by] = p(G.Lx + 1.25, y, 0); bubble(s, bx, by, gridL(j), P, hot) })
  // sloof (di bawah tanah, putus-putus) + kolom bawah
  G.Y.forEach((y) => L3([0, y, -V.dT], [G.Lx, y, -V.dT], P.concD, 2, { "stroke-dasharray": "5 3" }))
  G.X.forEach((x) => L3([x, 0, -V.dT], [x, G.Ly, -V.dT], P.concD, 2, { "stroke-dasharray": "5 3" }))
  for (const x of G.X) for (const y of G.Y) L3([x, y, -V.dT], [x, y, V.hF], P.concD, 4)
  // pelat lantai + sorotan
  poly([[0, 0, V.hF], [G.Lx, 0, V.hF], [G.Lx, G.Ly, V.hF], [0, G.Ly, V.hF]], P.concL, 0.85, P.concD, 0.8)
  G.sx.forEach((v, i) => { if (isF("sx", i)) poly([[G.X[i], 0, V.hF], [G.X[i + 1], 0, V.hF], [G.X[i + 1], G.Ly, V.hF], [G.X[i], G.Ly, V.hF]], P.acc, 0.35) })
  G.sy.forEach((v, j) => { if (isF("sy", j)) poly([[0, G.Y[j], V.hF], [G.Lx, G.Y[j], V.hF], [G.Lx, G.Y[j + 1], V.hF], [0, G.Y[j + 1], V.hF]], P.acc, 0.35) })
  G.Y.forEach((y) => L3([0, y, V.hF], [G.Lx, y, V.hF], P.concD, 2.2)); G.X.forEach((x) => L3([x, 0, V.hF], [x, G.Ly, V.hF], P.concD, 2.2))
  // kolom atas, balok ring
  for (const x of G.X) for (const y of G.Y) L3([x, y, V.hF], [x, y, V.hE], P.concD, 4)
  G.Y.forEach((y) => L3([0, y, V.hE], [G.Lx, y, V.hE], P.concD, 2.4)); G.X.forEach((x) => L3([x, 0, V.hE], [x, G.Ly, V.hE], P.concD, 2.4))
  // atap: rafter, king post, bubungan, penutup tipis
  poly([[-0.15, -V.ov, V.zEv], [G.Lx + 0.15, -V.ov, V.zEv], [G.Lx + 0.15, G.Ly / 2, V.zR], [-0.15, G.Ly / 2, V.zR]], P.steel, 0.1)
  poly([[-0.15, G.Ly / 2, V.zR], [G.Lx + 0.15, G.Ly / 2, V.zR], [G.Lx + 0.15, G.Ly + V.ov, V.zEv], [-0.15, G.Ly + V.ov, V.zEv]], P.steel, 0.16)
  G.X.forEach((x) => { L3([x, -V.ov, V.zEv], [x, G.Ly / 2, V.zR], P.steel, 2.4); L3([x, G.Ly / 2, V.zR], [x, G.Ly + V.ov, V.zEv], P.steel, 2.4); for (let j = 1; j < G.ny; j++) if (V.zr(G.Y[j]) - V.hE > 0.05) L3([x, G.Y[j], V.hE], [x, G.Y[j], V.zr(G.Y[j])], P.steel, 1.6) })
  L3([-0.15, G.Ly / 2, V.zR], [G.Lx + 0.15, G.Ly / 2, V.zR], P.steel, 2.4)
  L3([-0.15, -V.ov, V.zEv], [G.Lx + 0.15, -V.ov, V.zEv], P.steel, 1.4); L3([-0.15, G.Ly + V.ov, V.zEv], [G.Lx + 0.15, G.Ly + V.ov, V.zEv], P.steel, 1.4)
  // tinggi
  const [fx, fy] = p(G.Lx, 0, V.hF); T(s, fx + 8, fy + 4, `+${nf(V.hF, 2)} ${L("lantai", "floor")}`, { c: P.mut, fs: 9 }); halo(s, P)
  const [ex, ey] = p(G.Lx, 0, V.hE); T(s, ex + 8, ey + 4, `+${nf(V.hE, 2)} ${L("balok ring", "ring beam")}`, { c: P.mut, fs: 9 }); halo(s, P)
  const [rx, ry] = p(G.Lx + 0.15, G.Ly / 2, V.zR); T(s, rx + 8, ry, `+${nf(V.zR, 2)} ${L("bubungan", "ridge")}`, { c: P.mut, fs: 9 }); halo(s, P)
  T(s, W - 16, H - 12, `${nf(G.Lx, 2)} × ${nf(G.Ly, 2)} m · ${G.nx}×${G.ny} ${L("bentang", "bays")} · ${(G.nx + 1) * (G.ny + 1)} ${L("kolom", "columns")}`, { c: P.mut, fs: 9, a: "end" })
  return s
}

const MAKE = { plan, secY: (st, P) => section(st, P, true), secX: (st, P) => section(st, P, false), elev, iso }

// ---------------------------------------------------------------- pembungkus: tab tampilan + gambar; __focus dipanggil editor grid
export function skGedung(st) {
  const wrap = el("div", "gd-sk"), tabs = el("div", "gd-skt"), box = el("div", "gd-skb")
  tabs.setAttribute("role", "tablist")
  const draw = () => {
    box.textContent = ""
    try { box.append(MAKE[VIEW](st, palette("screen"))) } catch (e) { console.error(e) }
    tabs.querySelectorAll("button").forEach((b) => { const on = b.dataset.v === VIEW; b.classList.toggle("on", on); b.setAttribute("aria-selected", on ? "true" : "false") })
  }
  Object.entries(VIEWS()).forEach(([v, t]) => { const b = el("button", "gd-chip", t); b.type = "button"; b.dataset.v = v; b.setAttribute("role", "tab"); b.onclick = () => { VIEW = v; draw() }; tabs.append(b) })
  box.addEventListener("click", (ev) => {
    const g = ev.target.closest && ev.target.closest("[data-ax]"); if (!g) return
    const d = wrap.closest("details"), inp = d && d.querySelector(`input[data-ax="${g.dataset.ax}"][data-i="${g.dataset.i}"]`)
    if (inp) { inp.focus(); inp.select && inp.select() }
  })
  wrap.__focus = (f) => { FOCUS = f; if (f && (VIEW === "secY" && f.ax === "sx" || (VIEW === "secX" || VIEW === "elev") && f.ax === "sy")) VIEW = f.ax === "sx" ? "secX" : "secY"; draw() }
  wrap.append(tabs, box); draw()
  return wrap
}
