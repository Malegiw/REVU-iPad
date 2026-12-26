// Gambar 2D & model 3D modul Analisis Struktur Baja: model & beban, diagram gaya dalam (amplop terfaktor),
// bentuk deformasi (layan), peta rasio kapasitas, dan model 3D (rangka di bidang x–z, profil I sumbu kuat di bidang rangka).
import { L, nf, toDisp, uName } from "./core.js"
import { sv } from "./ui.js"
import { root, T, dim, arrow, PX, scaled } from "./draw.js"
import { Scene } from "./view3d.js"

const FONT = "Helvetica, Arial, sans-serif"
const halo = (s, x, y, txt, P, o = {}) => s.append(sv("text", { x: x.toFixed(PX.d), y: y.toFixed(PX.d), fill: o.c || P.ink, "font-size": ((o.fs || 11) * 1.18).toFixed(1), "font-weight": o.b ? 700 : 400, "text-anchor": o.a || "middle", "dominant-baseline": o.base || "auto", "font-family": FONT, stroke: P.bg, "stroke-width": 4, "stroke-linejoin": "round", "paint-order": "stroke" }, txt))
const ln = (s, x1, y1, x2, y2, c, w = 1.2, o = {}) => s.append(sv("line", { x1: x1.toFixed(PX.d), y1: y1.toFixed(PX.d), x2: x2.toFixed(PX.d), y2: y2.toFixed(PX.d), stroke: c, "stroke-width": w, "stroke-linecap": "round", ...(o.dash ? { "stroke-dasharray": o.dash } : {}), ...(o.op != null ? { opacity: o.op } : {}) }))
const poly = (s, pts, o) => s.append(sv("polygon", { points: pts.map((p) => `${p[0].toFixed(PX.d)},${p[1].toFixed(PX.d)}`).join(" "), ...o }))
const pl = (s, pts, o) => s.append(sv("polyline", { points: pts.map((p) => `${p[0].toFixed(PX.d)},${p[1].toFixed(PX.d)}`).join(" "), fill: "none", "stroke-linejoin": "round", ...o }))
const fF = (v, d = 1) => nf(toDisp("F", v), d), fM = (v, d = 1) => nf(toDisp("M", v), d), fW = (v, d = 1) => nf(toDisp("W", v), d)
const lenTxt = (v) => `${nf(toDisp("m", v), uName("m") === "m" ? 2 : 1)} ${uName("m")}`

// transformasi dunia (m) → layar, rangka di tengah area gambar
function xform(nodes, W, pad, Hmin = 380, Hmax = 720) {
  const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const dx = Math.max(x1 - x0, 1e-6), dy = y1 - y0
  const kx = (W - pad.l - pad.r) / dx
  const H = Math.round(Math.min(Math.max(pad.t + pad.b + dy * kx, Hmin), Hmax))
  const k = Math.min(kx, dy > 1e-6 ? (H - pad.t - pad.b) / dy : kx)
  const cx = pad.l + (W - pad.l - pad.r - dx * k) / 2, avail = H - pad.t - pad.b
  return { H, k, x0, x1, y0, y1, X: (x) => cx + (x - x0) * k, Y: (y) => pad.t + (avail + dy * k) / 2 - (y - y0) * k }
}
// vektor layar batang: e (searah batang), n (sumbu y lokal di layar)
const scrDir = (m) => ({ ex: m.c, ey: -m.s, nx: -m.s, ny: -m.c })

// simbol tumpuan di layar
function support(s, n, x, y, P, side) {
  const st = { fill: "none", stroke: P.ink, "stroke-width": 1.4 }
  const hatch = (x0, y0, x1, y1, dx, dy) => { const L0 = Math.hypot(x1 - x0, y1 - y0), m = Math.max(2, Math.round(L0 / 8)); for (let i = 0; i <= m; i++) { const px = x0 + (x1 - x0) * i / m, py = y0 + (y1 - y0) * i / m; ln(s, px, py, px + dx, py + dy, P.mut, 1) } }
  if (n.sup === "fix") {
    if (side === "l" || side === "r") { const sg = side === "l" ? -1 : 1; ln(s, x, y - 22, x, y + 22, P.ink, 2.4); hatch(x, y - 22, x, y + 22, sg * 8, 6) }
    else { ln(s, x - 22, y, x + 22, y, P.ink, 2.4); hatch(x - 22, y, x + 22, y, -6, 8) }
    return
  }
  if (n.sup === "pin" || n.sup === "rolly") {
    poly(s, [[x, y], [x - 11, y + 17], [x + 11, y + 17]], { ...st, fill: P.bg })
    const yb = n.sup === "rolly" ? y + 25 : y + 17
    if (n.sup === "rolly") { s.append(sv("circle", { cx: x - 5.5, cy: y + 21, r: 3.5, ...st })); s.append(sv("circle", { cx: x + 5.5, cy: y + 21, r: 3.5, ...st })) }
    ln(s, x - 17, yb, x + 17, yb, P.ink, 1.6); hatch(x - 15, yb, x + 15, yb, -5, 6)
    return
  }
  if (n.sup === "rollx") {
    poly(s, [[x, y], [x - 17, y - 11], [x - 17, y + 11]], { ...st, fill: P.bg })
    s.append(sv("circle", { cx: x - 21, cy: y - 5.5, r: 3.5, ...st })); s.append(sv("circle", { cx: x - 21, cy: y + 5.5, r: 3.5, ...st }))
    ln(s, x - 25, y - 17, x - 25, y + 17, P.ink, 1.6)
  }
}
// sisi tumpuan jepit: dinding samping bila semua batang yang tersambung mendatar
function supSide(M, idx) {
  const ms = M.mems.filter((m) => m.i === idx || m.j === idx)
  if (!ms.length || ms.some((m) => Math.abs(m.s) > 0.2)) return "b"
  const other = ms[0].i === idx ? M.nodes[ms[0].j] : M.nodes[ms[0].i]
  return other.x > M.nodes[idx].x ? "l" : "r"
}
// rangka dasar: batang, sendi, tumpuan, label
function frameBase(s, M, X, Y, P, o = {}) {
  for (const m of M.mems) {
    const a = M.nodes[m.i], b = M.nodes[m.j], col = o.colOf ? o.colOf(m) : P.steel
    ln(s, X(a.x), Y(a.y), X(b.x), Y(b.y), col, o.w || (m.typ === "brace" ? 2.6 : 4), { op: o.op })
  }
  M.nodes.forEach((n, i) => {
    const conn = M.mems.filter((m) => m.i === i || m.j === i)
    if (n.sup !== "free") support(s, n, X(n.x), Y(n.y), P, supSide(M, i))
    else if (conn.length > 1 && !o.small) s.append(sv("circle", { cx: X(n.x), cy: Y(n.y), r: 2.6, fill: P.ink }))
  })
  for (const m of M.mems) {
    const a = M.nodes[m.i], b = M.nodes[m.j], d = scrDir(m)
    const hinge = (x, y, sg) => s.append(sv("circle", { cx: (x + sg * d.ex * 9).toFixed(PX.d), cy: (y + sg * d.ey * 9).toFixed(PX.d), r: 4.2, fill: P.bg, stroke: P.ink, "stroke-width": 1.4 }))
    if (m.rel === "i" || m.rel === "both") hinge(X(a.x), Y(a.y), 1)
    if (m.rel === "j" || m.rel === "both") hinge(X(b.x), Y(b.y), -1)
  }
}
// rantai ukuran di bawah (x) dan kiri (y)
function dims(s, M, X, Y, P, yb, xl) {
  const ux = [...new Set(M.nodes.map((n) => +n.x.toFixed(4)))].sort((a, b) => a - b)
  const uy = [...new Set(M.nodes.map((n) => +n.y.toFixed(4)))].sort((a, b) => a - b)
  const chain = (u) => (u.length > 9 ? [u[0], u[u.length - 1]] : u)
  const cx = chain(ux), cy = chain(uy)
  for (let i = 1; i < cx.length; i++) if (cx[i] - cx[i - 1] > 1e-6) dim(s, X(cx[i - 1]), yb, X(cx[i]), yb, lenTxt(cx[i] - cx[i - 1]), P, 0)
  for (let i = 1; i < cy.length; i++) if (cy[i] - cy[i - 1] > 1e-6) {
    const ym = ((Y(cy[i - 1]) + Y(cy[i])) / 2).toFixed(PX.d), xt = (xl + 16).toFixed(PX.d)
    dim(s, xl, Y(cy[i - 1]), xl, Y(cy[i]), "", P, 0, true)
    s.append(sv("text", { x: xt, y: ym, fill: P.mut, "font-size": "13.0", "text-anchor": "middle", "font-family": FONT, transform: `rotate(-90 ${xt} ${ym})` }, lenTxt(cy[i] - cy[i - 1])))
  }
}
// posisi label batang: tegak → kiri, mendatar → bawah/atas, miring → tegak lurus ke atas
function memLab(M, m, X, Y, below) {
  const a = M.nodes[m.i], b = M.nodes[m.j], xm = (X(a.x) + X(b.x)) / 2, ym = (Y(a.y) + Y(b.y)) / 2
  if (Math.abs(m.s) > 0.9) return { x: xm - 10, y: ym + 4, a: "end" }
  if (Math.abs(m.s) < 0.1) return { x: xm, y: below ? ym + 20 : ym - 10, a: "middle" }
  const d = scrDir(m), sg = d.ny < 0 ? 1 : -1
  return { x: xm + sg * d.nx * 14, y: ym + sg * d.ny * 14 + 4, a: sg * d.nx < 0 ? "end" : "start" }
}
const CASE_C = (P) => ({ D: P.ink, L: P.wind, W: P.arw, E: P.bad })

// ================================================================= model & beban
export function frameModel(M, P, o = {}) {
  const W = o.W || 900, small = !!o.small
  const pad = small ? { l: 40, r: 40, t: 34, b: 40 } : { l: 110, r: 80, t: 120, b: 120 }
  const tf = xform(M.nodes, W, pad, small ? 240 : 400, small ? 420 : 720), { H, X, Y } = tf
  const s = root(W, H, P, L("Model rangka & beban", "Frame model & loads"))
  if (!small) T(s, 20, 30, P.cad ? L("Rangka: garis as batang, simpul & tumpuan", "Frame: member centrelines, nodes & supports") : L("Model rangka & beban kerja (tanpa faktor)", "Frame model & working loads (unfactored)"), { c: P.ink, fs: 14, b: true })
  const CC = CASE_C(P)
  if (P.cad) scaled(s, tf.k, { cap: L("Garis as rangka baja & tumpuan", "Steel frame centrelines & supports") })
  // beban merata (dikelompokkan per batang & arah)
  if (!small && !P.cad) {
    const byM = new Map()
    for (const [cs, ld] of Object.entries(M.cases)) for (const u of ld.udl || []) {
      if (u.sw) continue
      const key = `${u.m}|${Math.abs(u.wx || 0) > 1e-9 ? "x" : "g"}`
      if (!byM.has(key)) byM.set(key, [])
      byM.get(key).push({ cs, w: Math.abs(u.wx || 0) > 1e-9 ? u.wx : -(u.wy || 0) })
    }
    for (const [key, arr] of byM) {
      const [mk, dir] = key.split("|"), m = M.mems[+mk], a = M.nodes[m.i], b = M.nodes[m.j]
      const sum = new Map(); arr.forEach((q) => sum.set(q.cs, (sum.get(q.cs) || 0) + q.w))
      const items = [...sum].filter(([, w]) => Math.abs(w) > 1e-9)
      if (!items.length) continue
      const xa = X(a.x), ya = Y(a.y), xb = X(b.x), yb = Y(b.y), Ls = Math.hypot(xb - xa, yb - ya), na = Math.max(3, Math.round(Ls / 38))
      const col = CC[items[0][0]] || P.ink, txt = items.map(([c, w]) => `${c} ${fW(w)}`).join(" · ") + ` ${uName("W")}`
      if (dir === "g") {
        const off = 34
        ln(s, xa, ya - off, xb, yb - off, col, 1.2)
        for (let i = 0; i <= na; i++) { const t = i / na, px = xa + (xb - xa) * t, py = ya + (yb - ya) * t; arrow(s, px, py - off, px, py - 5, col, 1.2) }
        halo(s, Math.min(xa, xb) + 4, (xa < xb ? ya : yb) - off - 8, txt, P, { c: col, fs: 11, a: "start" })
      } else {
        const off = 34
        ln(s, xa - off, ya, xb - off, yb, col, 1.2)
        for (let i = 0; i <= na; i++) { const t = i / na, px = xa + (xb - xa) * t, py = ya + (yb - ya) * t; arrow(s, px - off, py, px - 5, py, col, 1.2) }
        halo(s, Math.min(xa, xb) - off - 6, (ya + yb) / 2, txt, P, { c: col, fs: 11, a: "end" })
      }
    }
    // beban titik pada batang
    const ptAt = new Map()
    for (const [cs, ld] of Object.entries(M.cases)) for (const p of ld.pt || []) {
      const m = M.mems[p.m], a = M.nodes[m.i], t = p.a / m.L, x = a.x + m.c * p.a, y = a.y + m.s * p.a, key = `${p.m}|${t.toFixed(3)}`
      if (!ptAt.has(key)) ptAt.set(key, { x, y, g: [], h: [] })
      if (Math.abs(p.Py || 0) > 1e-9) ptAt.get(key).g.push([cs, -p.Py]); if (Math.abs(p.Px || 0) > 1e-9) ptAt.get(key).h.push([cs, p.Px])
    }
    for (const q of ptAt.values()) {
      if (q.g.length) { const col = CC[q.g[0][0]]; arrow(s, X(q.x), Y(q.y) - 62, X(q.x), Y(q.y) - 5, col, 2); halo(s, X(q.x) + 6, Y(q.y) - 66, q.g.map(([c, v]) => `${c} ${fF(v)}`).join(" · ") + ` ${uName("F")}`, P, { c: col, a: "start" }) }
      if (q.h.length) { const col = CC[q.h[0][0]], sg = q.h[0][1] >= 0 ? 1 : -1; arrow(s, X(q.x) - sg * 58, Y(q.y), X(q.x) - sg * 5, Y(q.y), col, 2); halo(s, X(q.x) - sg * 60, Y(q.y) - 8, q.h.map(([c, v]) => `${c} ${fF(v)}`).join(" · ") + ` ${uName("F")}`, P, { c: col, a: sg > 0 ? "start" : "end" }) }
    }
    // beban simpul
    const nAt = new Map()
    for (const [cs, ld] of Object.entries(M.cases)) for (const q of ld.nodal || []) {
      if (!nAt.has(q.n)) nAt.set(q.n, { x: [], y: [], m: [] })
      const z = nAt.get(q.n)
      if (Math.abs(q.Fx || 0) > 1e-9) z.x.push([cs, q.Fx]); if (Math.abs(q.Fy || 0) > 1e-9) z.y.push([cs, -q.Fy]); if (Math.abs(q.M || 0) > 1e-9) z.m.push([cs, q.M])
    }
    for (const [ni, z] of nAt) {
      const n = M.nodes[ni], x = X(n.x), y = Y(n.y)
      if (z.x.length) { const sg = z.x[0][1] >= 0 ? 1 : -1, col = CC[z.x[0][0]]; arrow(s, x - sg * 66, y, x - sg * 6, y, col, 2.4); z.x.forEach(([c, v], i) => halo(s, x - sg * 66, y - 8 - i * 15, `${c} ${fF(v)} ${uName("F")}`, P, { c: CC[c], a: sg > 0 ? "start" : "end", fs: 11 })) }
      if (z.y.length) { const col = CC[z.y[0][0]]; arrow(s, x, y - 64, x, y - 6, col, 2.2); halo(s, x + 6, y - 68, z.y.map(([c, v]) => `${c} ${fF(v)}`).join(" · ") + ` ${uName("F")}`, P, { c: col, a: "start" }) }
      if (z.m.length) halo(s, x + 10, y + 16, z.m.map(([c, v]) => `${c} M ${fM(v)}`).join(" · ") + ` ${uName("M")}`, P, { c: CC[z.m[0][0]], a: "start" })
    }
  }
  frameBase(s, M, X, Y, P, { small, colOf: (m) => (m.typ === "col" ? P.steel : m.typ === "brace" ? P.mut : P.steel) })
  // label batang & simpul
  for (const m of M.mems) { const q = memLab(M, m, X, Y, true); halo(s, q.x, q.y, m.id, P, { c: P.ink, fs: small ? 10 : 11, b: true, a: q.a }) }
  if (!small) M.nodes.forEach((n) => halo(s, X(n.x) + 7, Y(n.y) - 7, n.id, P, { c: P.mut, fs: 10, a: "start" }))
  if (!small) {
    dims(s, M, X, Y, P, tf.Y(tf.y0) + 58, X(tf.x1) + 48)
    const secs = [[L("Balok", "Beams"), M.secB, M.mems.some((m) => m.typ === "beam" || m.typ === "cant")], [L("Kolom", "Columns"), M.secC, M.mems.some((m) => m.typ === "col")], [L("Bresing", "Braces"), M.secR, M.mems.some((m) => m.typ === "brace")]].filter((x) => x[2])
    T(s, 20, H - 34, secs.map(([a, b]) => `${a}: ${b}`).join("   ·   ") + `   ·   ${M.grade}`, { c: P.ink, fs: 12, b: true })
    if (!P.cad) T(s, 20, H - 15, L("Beban kerja per kasus: D mati · L hidup · W angin · E gempa (berat sendiri profil ditambahkan otomatis ke D)", "Working loads per case: D dead · L live · W wind · E seismic (member self-weight added to D automatically)"), { c: P.mut, fs: 11 })
  }
  return s
}

// ================================================================= diagram gaya dalam (amplop)
// env[k] = { s: [m], max: [], min: [] }; key: "M" | "V" | "N"
export function frameDiag(M, env, key, P, o = {}) {
  const W = o.W || 900, pad = { l: 100, r: 100, t: 100, b: 74 }
  const tf = xform(M.nodes, W, pad, 400, 720), { H, X, Y } = tf
  const ttl = { M: L("Amplop momen lentur Mu (digambar di sisi tarik)", "Bending moment envelope Mu (drawn on the tension side)"), V: L("Amplop gaya geser Vu", "Shear force envelope Vu"), N: L("Amplop gaya aksial Nu (tarik +, tekan −)", "Axial force envelope Nu (tension +, compression −)") }[key]
  const s = root(W, H, P, ttl)
  T(s, 20, 30, ttl, { c: P.ink, fs: 14, b: true })
  const conv = key === "M" ? (v) => toDisp("M", v) : (v) => toDisp("F", v), un = key === "M" ? uName("M") : uName("F")
  let g = 0
  env.forEach((e) => { for (const v of e.max) g = Math.max(g, Math.abs(v)); for (const v of e.min) g = Math.max(g, Math.abs(v)) })
  frameBase(s, M, X, Y, P, { w: 2.2, colOf: () => P.mut })
  if (g < 1e-9) { halo(s, W / 2, 64, L("nol di semua batang", "zero in all members"), P, { c: P.mut, fs: 12 }); return s }
  const span = Math.min(...M.mems.map((m) => m.L)) * tf.k, kk = Math.min(70, Math.max(34, span * 0.32)) / g
  const sg = key === "M" ? -1 : 1, cP = P.bad, cN = P.wind
  const labs = []
  M.mems.forEach((m, k) => {
    const e = env[k], a = M.nodes[m.i], d = scrDir(m), x0 = X(a.x), y0 = Y(a.y), sc = tf.k
    const pt = (s0, v) => [x0 + d.ex * s0 * sc + sg * d.nx * v * kk, y0 + d.ey * s0 * sc + sg * d.ny * v * kk]
    const base = (s0) => [x0 + d.ex * s0 * sc, y0 + d.ey * s0 * sc]
    for (const [arr, c] of [[e.max, cP], [e.min, cN]]) {
      if (!arr.some((v) => Math.abs(v) > g * 1e-4)) continue
      const curve = e.s.map((s0, i) => pt(s0, arr[i]))
      poly(s, [base(e.s[0]), ...curve, base(e.s[e.s.length - 1])], { fill: c, opacity: 0.16, stroke: "none", class: "dz-fade" })
      pl(s, curve, { stroke: c, "stroke-width": 1.6 })
    }
    // label nilai ekstrem per batang
    const ext = (arr, pick) => { let bi = 0; arr.forEach((v, i) => { if (pick(v, arr[bi])) bi = i }); return bi }
    const iMx = ext(e.max, (v, b) => v > b), iMn = ext(e.min, (v, b) => v < b)
    const cand = [[iMx, e.max[iMx], cP], [iMn, e.min[iMn], cN]].filter(([, v]) => Math.abs(v) > g * 0.04)
    if (cand.length === 2 && Math.abs(cand[0][1] - cand[1][1]) < g * 0.02) cand.pop()
    for (const [i, v, c] of cand) {
      const [px, py] = pt(e.s[i], v), dx = sg * d.nx * Math.sign(v), dy = sg * d.ny * Math.sign(v)
      labs.push({ x: px + dx * 12, y: py + dy * 12 + 4, t: nf(conv(v), 1), c, a: Math.abs(dx) > 0.5 ? (dx > 0 ? "start" : "end") : "middle" })
    }
  })
  // hindari label bertumpuk (geser vertikal sederhana)
  for (let i = labs.length - 1; i > 0; i--) if (labs.slice(0, i).some((q) => q.t === labs[i].t && Math.hypot(q.x - labs[i].x, q.y - labs[i].y) < 40)) labs.splice(i, 1)
  labs.sort((a, b) => a.y - b.y)
  for (let i = 0; i < labs.length; i++) for (let j = 0; j < i; j++) if (Math.abs(labs[i].x - labs[j].x) < 46 && Math.abs(labs[i].y - labs[j].y) < 14) labs[i].y = labs[j].y + 14
  labs.forEach((q) => halo(s, q.x, q.y, q.t, P, { c: q.c, a: q.a, fs: 11, b: true }))
  T(s, 20, H - 34, `${L("Satuan", "Units")}: ${un} · ${L("merah = nilai maks. amplop, biru = nilai min. amplop dari semua kombinasi kekuatan", "red = envelope maximum, blue = envelope minimum over all strength combinations")}`, { c: P.ink, fs: 12 })
  T(s, 20, H - 15, key === "M" ? L("Momen positif = melendut (tarik serat bawah balok / sisi kanan kolom yang naik)", "Positive moment = sagging (tension on the beam bottom / right face of an upward column)") : key === "N" ? L("Diagram digambar ke sisi +y lokal untuk nilai positif", "Diagram drawn toward local +y for positive values") : L("Geser positif mengikuti sumbu y lokal batang (i → j)", "Positive shear follows the member local y axis (i → j)"), { c: P.mut, fs: 11 })
  return s
}

// ================================================================= bentuk deformasi (layan)
// def[k] = { s, ua, v } (m) dari sampleMem; u = perpindahan simpul global (m, rad)
export function frameDef(M, def, u, P, o = {}) {
  const W = o.W || 900, pad = { l: 100, r: 100, t: 90, b: 74 }
  const tf = xform(M.nodes, W, pad, 380, 720), { H, X, Y } = tf
  const s = root(W, H, P, L("Bentuk deformasi", "Deformed shape"))
  T(s, 20, 30, `${L("Bentuk deformasi —", "Deformed shape —")} ${o.combo || ""}`, { c: P.ink, fs: 14, b: true })
  frameBase(s, M, X, Y, P, { w: 1.6, colOf: () => P.line })
  let dmax = 0
  def.forEach((d) => { d.v.forEach((v, i) => { dmax = Math.max(dmax, Math.hypot(v, d.ua[i])) }) })
  const size = Math.max(tf.x1 - tf.x0, tf.y1 - tf.y0, 1)
  const mag = dmax > 1e-12 ? 0.09 * size / dmax : 1
  M.mems.forEach((m, k) => {
    const d = def[k], a = M.nodes[m.i], nx = -m.s, ny = m.c
    const pts = d.s.map((s0, i) => [X(a.x + m.c * (s0 + d.ua[i] * mag) + nx * d.v[i] * mag), Y(a.y + m.s * (s0 + d.ua[i] * mag) + ny * d.v[i] * mag)])
    pl(s, pts, { stroke: P.acc, "stroke-width": 3 })
  })
  // perpindahan simpul
  let iux = -1, ux = 0
  M.nodes.forEach((n, i) => { if (Math.abs(u[3 * i]) > Math.abs(ux)) { ux = u[3 * i]; iux = i } })
  const mmT = (v) => `${nf(toDisp("mm", v * 1000), uName("mm") === "mm" ? 1 : 2)} ${uName("mm")}`
  if (iux >= 0 && Math.abs(ux) > 1e-7) { const n = M.nodes[iux]; halo(s, X(n.x + ux * mag) + (ux > 0 ? 10 : -10), Y(n.y) - 10, `Δx ${mmT(ux)}`, P, { c: P.acc, a: ux > 0 ? "start" : "end", b: true }) }
  if (o.defl) { const { k, s: s0, v } = o.defl, m = M.mems[k], a = M.nodes[m.i]; halo(s, X(a.x + m.c * s0) , Y(a.y + m.s * s0) + 22, `δ ${mmT(v)}`, P, { c: P.acc, b: true }) }
  T(s, 20, H - 34, `${L("Skala perpindahan ×", "Displacement scale ×")}${nf(mag, 0)} · ${L("abu-abu = posisi awal", "grey = undeformed")}`, { c: P.ink, fs: 12 })
  T(s, 20, H - 15, L("Kekakuan nominal (tanpa reduksi DAM), orde-2 P-Δ, beban layan", "Nominal stiffness (no DAM reduction), second-order P-Δ, service loads"), { c: P.mut, fs: 11 })
  return s
}

// ================================================================= peta rasio kapasitas
export function frameUR(M, urs, P, o = {}) {
  const W = o.W || 900, pad = { l: 100, r: 100, t: 80, b: 74 }
  const tf = xform(M.nodes, W, pad, 380, 720), { H, X, Y } = tf
  const s = root(W, H, P, L("Peta rasio kapasitas batang", "Member capacity ratio map"))
  T(s, 20, 30, L("Rasio kapasitas batang (UR penentu: kekuatan & kemampuan layan)", "Member capacity ratio (governing UR: strength & serviceability)"), { c: P.ink, fs: 14, b: true })
  const colOf = (m) => { const u = urs[M.mems.indexOf(m)]; return !(u <= 1) ? P.bad : u > 0.85 ? P.acc : P.ok }
  frameBase(s, M, X, Y, P, { w: 6, colOf })
  M.mems.forEach((m, k) => { const q = memLab(M, m, X, Y, false); halo(s, q.x, q.y, `${m.id}  ${isFinite(urs[k]) ? nf(urs[k], 2) : "> 9"}`, P, { c: colOf(m), b: true, fs: 12, a: q.a }) })
  T(s, 20, H - 34, L("hijau ≤ 0,85 · oranye 0,85–1,00 · merah > 1,00 (tidak memenuhi)", "green ≤ 0.85 · orange 0.85–1.00 · red > 1.00 (fails)"), { c: P.ink, fs: 12 })
  T(s, 20, H - 15, L("UR = maks(interaksi H1, geser, lendutan, simpangan) per batang", "UR = max(H1 interaction, shear, deflection, drift) per member"), { c: P.mut, fs: 11 })
  return s
}

// ================================================================= 3D
// profil di bidang rangka x–z: kolom tegak → sayap dipisah arah x (sumbu kuat di bidang rangka)
function member3d(sc, a, b, S, m, o = {}) {
  const d = S.d / 1000, bf = S.bf / 1000
  if (S.kind === "pipe") return sc.cyl(a, b, S.D / 2000, m, { n: 16, ...o })
  const vert = Math.abs(b[2] - a[2]) / Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) > 0.999
  if (S.kind === "box") return vert ? sc.bar(a, b, d, bf, m, o) : sc.bar(a, b, bf, d, m, o)
  const tf = S.tf / 1000, tw = S.tw / 1000
  if (vert) {
    sc.bar(a, b, tf, bf, m, { ...o, off: [d / 2 - tf / 2, 0] })
    sc.bar(a, b, tf, bf, m, { ...o, off: [-d / 2 + tf / 2, 0] })
    return sc.bar(a, b, Math.max(d - 2 * tf, 0.001), tw, m, o)
  }
  return sc.ibar(a, b, d, bf, tf, tw, m, o)
}
// M: model; o: { urs, pipes, nb (jumlah bent), bs (jarak bent, m) }
export function frame3d(M, o = {}) {
  const sc = new Scene({ title: L("Rangka baja 3D", "3D steel frame") })
  const zo = 0.3 - Math.min(...M.nodes.map((n) => n.y)), nb = Math.max(1, o.nb || 1), bs = o.bs || 6
  const P3 = (n, y) => [n.x, y, n.y + zo]
  const ys = Array.from({ length: nb }, (_, i) => (i - (nb - 1) / 2) * bs)
  const urM = (k) => { const u = o.urs ? o.urs[k] : null; return u == null ? "steel" : !(u <= 1) ? "bad" : "steel" }
  for (const y of ys) {
    M.mems.forEach((m, k) => {
      const a = M.nodes[m.i], b = M.nodes[m.j]
      member3d(sc, P3(a, y), P3(b, y), m.S, urM(k), { g: "s" })
    })
  }
  // tumpuan: pelat dasar + pedestal
  const sups = M.nodes.filter((n) => n.sup !== "free")
  for (const y of ys) for (const n of sups) {
    const conn = M.mems.filter((m) => M.nodes[m.i] === n || M.nodes[m.j] === n)
    const S = conn.length ? conn[0].S : { d: 300, bf: 300 }, w = Math.max(S.d, S.bf) / 1000 + 0.2
    const z = n.y + zo
    sc.box(n.x - w / 2, y - w / 2, z - 0.025, n.x + w / 2, y + w / 2, z, "steel", { g: "s" })
    sc.box(n.x - w / 2 - 0.15, y - w / 2 - 0.15, Math.min(z - 0.025 - 0.9, -0.6), n.x + w / 2 + 0.15, y + w / 2 + 0.15, z - 0.025, "conc", { g: "f" })
  }
  // balok memanjang antar bent & pipa di atas balok tingkat
  if (nb > 1) {
    const lev = [...new Set(M.mems.filter((m) => m.typ === "beam").map((m) => M.nodes[m.i].y))]
    const colX = [...new Set(M.mems.filter((m) => m.typ === "col").map((m) => M.nodes[m.i].x))]
    for (const yl of lev) for (const x of colX) for (let i = 1; i < nb; i++) sc.ibar([x, ys[i - 1], yl + zo], [x, ys[i], yl + zo], 0.2, 0.1, 0.008, 0.0055, "steelL", { g: "s" })
    if (o.pipes) {
      const L0 = ys[0] - bs * 0.45, L1 = ys[nb - 1] + bs * 0.45, DS = [0.32, 0.22, 0.27, 0.17, 0.22, 0.14, 0.27]
      for (const m of M.mems) {
        if (m.typ !== "beam" || Math.abs(m.s) > 0.05) continue
        const a = M.nodes[m.i], top = a.y + zo + m.S.d / 2000, x0 = Math.min(a.x, M.nodes[m.j].x), Lb = m.L
        const n = Math.max(1, Math.floor((Lb - 0.4) / 0.62))
        for (let i = 0; i < n; i++) { const r = DS[i % DS.length] / 2, x = x0 + 0.35 + (Lb - 0.7) * (n === 1 ? 0.5 : i / (n - 1)); sc.cyl([x, L0, top + r], [x, L1, top + r], r, "pipe", { n: 14, g: "p" }) }
      }
    }
  }
  // label batang (bent depan)
  const yF = ys[0]
  M.mems.forEach((m, k) => {
    const a = M.nodes[m.i], b = M.nodes[m.j]
    const t = o.urs && isFinite(o.urs[k]) ? `${m.id} · ${nf(o.urs[k], 2)}` : m.id
    sc.label([(a.x + b.x) / 2, yF, (a.y + b.y) / 2 + zo], t, { k: "tag" })
  })
  return sc
}
