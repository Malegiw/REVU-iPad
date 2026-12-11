// Sambungan baja (LRFD): pelat dasar kolom (AISC Design Guide 1, 2nd ed.), baut angkur cor di tempat (ACI 318-19 Bab 17 = SNI 2847:2019 Ps. 17),
// kelompok las sudut (AISC 360-22 J2, metode elastis), kelompok baut (AISC 360-22 J3 & J4, metode elastis).
// Satuan masukan: mm, MPa, kN, kN·m. Fungsi murni, diuji di tests/suite_desain.js.
import { ANCHOR, anchorAse, nutAbrg } from "./steel.js"

const sq = Math.sqrt

// ================================================================= PELAT DASAR
// col: { kind: "I"|"pipe"|"box", d, bf, tf, tw } (pipa: d = bf = D, tf = t)
// I: { N, B, tp, Fyp, N2, B2, ha, fc, tg, mu, fric, da, grade, hef, nps, ed, eg, cracked, condA, washer }
// ld: { P (tekan +), M (≥ 0 dipakai |M|), V } kN, kN·m
export function bpGeom(I, col) {
  const f = I.N / 2 - I.ed, nps = Math.max(2, Math.round(I.nps)), sy = nps > 1 ? (I.B - 2 * I.eg) / (nps - 1) : 0
  const ys = Array.from({ length: nps }, (_, j) => -I.B / 2 + I.eg + j * sy)
  const anchors = [...ys.map((y) => ({ x: f, y, row: "T" })), ...ys.map((y) => ({ x: -f, y, row: "C" }))]
  // kantilever pelat (DG1 §3.1.2): I m = (N − 0,95d)/2, n = (B − 0,8bf)/2; pipa 0,8D; kotak 0,95
  const kN = col.kind === "pipe" ? 0.8 : 0.95, kB = col.kind === "pipe" ? 0.8 : col.kind === "box" ? 0.95 : 0.8
  const m = (I.N - kN * col.d) / 2, n = (I.B - kB * col.bf) / 2, ln = col.kind === "I" ? sq(col.d * col.bf) / 4 : 0
  // tepi pedestal dari baris tarik
  const cX = I.N2 / 2 - f, cY = I.B2 / 2 - (I.B / 2 - I.eg)
  return { f, nps, sy, ys, anchors, m, n, ln, l: Math.max(m, n, ln), cX, cY }
}
export function bpLoad(I, col, ld, G = bpGeom(I, col)) {
  const A1 = I.N * I.B, ratio = Math.min(I.N2 / I.N, I.B2 / I.B), A2 = A1 * ratio * ratio, k = Math.min(sq(A2 / A1), 2)
  const fpmax = 0.65 * 0.85 * I.fc * k, qmax = fpmax * I.B             // MPa, N/mm
  const P = ld.P * 1e3, M = Math.abs(ld.M) * 1e6, f = G.f               // N, N·mm
  let kind, Y = 0, q = 0, fp = 0, T = 0, T2 = 0, e = P > 0 ? M / P : Infinity, ecrit = P > 0 ? I.N / 2 - P / (2 * qmax) : -Infinity, disc = 0
  if (P > 0 && e <= ecrit) { kind = "small"; Y = I.N - 2 * e; q = P / Y; fp = q / I.B }
  else if (M + P * f > 0) {
    kind = "large"; disc = (f + I.N / 2) ** 2 - 2 * (M + P * f) / qmax
    if (disc >= 0) { Y = f + I.N / 2 - sq(disc); q = qmax; fp = fpmax; T = qmax * Y - P }
    else { Y = f + I.N / 2; q = qmax; fp = fpmax; T = qmax * Y - P }        // pelat terlalu kecil: tidak ada solusi kesetimbangan
  } else { kind = "tension"; T = -P / 2 + M / (2 * f); T2 = -P / 2 - M / (2 * f) }
  // tebal pelat perlu (DG1 Pers. 3.3.14–15 & 3.4.7)
  const Fy = I.Fyp, l = G.l
  let tBear = 0
  if (Y > 0) {
    tBear = Y >= l ? 1.5 * Math.max(l, 0) * sq(fp / Fy) : 2.11 * sq(fp * Y * Math.max(l - Y / 2, 0) / Fy)
  }
  const x = f - col.d / 2 + col.tf / 2
  const tTen = T > 0 && x > 0 ? 2.11 * sq(T * x / (I.B * Fy)) : 0
  const tTen2 = T2 > 0 && x > 0 ? 2.11 * sq(T2 * x / (I.B * Fy)) : 0
  // geser: gesek μ·Pu (DG1 §4.3, φ 0,75) bila diizinkan, selebihnya baut angkur
  const Vf = I.fric && P > 0 ? 0.75 * I.mu * P / 1e3 : 0, Vanch = Math.max(Math.abs(ld.V) - Vf, 0) > 1e-9 ? Math.abs(ld.V) : 0
  const Tg = (Math.max(T, 0) + Math.max(T2, 0)) / 1e3, Nmax = Math.max(T, T2, 0) / 1e3 / G.nps
  const eN = kind === "tension" && Tg > 0 ? Math.abs(T - T2) / 1e3 * f / Tg : 0
  return { ld, A1, A2, k, fpmax, qmax, kind, e, ecrit, Y, q, fp, T: T / 1e3, T2: Math.max(T2, 0) / 1e3, Tg, Nmax, eN, disc, x, tBear, tTen: Math.max(tTen, tTen2), tReq: Math.max(tBear, tTen, tTen2), Vf, Vanch }
}

// ================================================================= BAUT ANGKUR (ACI 318-19 Bab 17)
// beton jebol tarik kelompok: proyeksi persegi 1,5hef dibatasi tepi
function ncb(I, hef, xs, ys, edges, n) {
  const c = 1.5 * hef, x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const ANc = (Math.min(c, edges.xm) + (x1 - x0) + Math.min(c, edges.xp)) * (Math.min(c, edges.ym) + (y1 - y0) + Math.min(c, edges.yp))
  const ANco = 9 * hef * hef, camin = Math.min(edges.xm, edges.xp, edges.ym, edges.yp)
  const Nb = (hef >= 280 && hef <= 635 ? 3.9 * sq(I.fc) * hef ** (5 / 3) : 10 * sq(I.fc) * hef ** 1.5) / 1e3   // kN (λa = 1, beton normal)
  const psiEd = camin < c ? 0.7 + 0.3 * camin / c : 1, psiC = I.cracked ? 1 : 1.25
  return { ANc: Math.min(ANc, n * ANco), ANco, Nb, psiEd, psiC, camin, N: Math.min(ANc, n * ANco) / ANco * psiEd * psiC * Nb }
}
// hef efektif bila ≥ 3 tepi berada < 1,5hef (§17.6.2.1.2)
function hefEff(hef, edges, smax) {
  const near = Object.values(edges).filter((c) => c < 1.5 * hef)
  if (near.length < 3) return { hef, red: false }
  return { hef: Math.min(hef, Math.max(Math.max(...near) / 1.5, smax / 3)), red: true }
}
// Ttot = tarik kelompok (kN), Nmax = tarik baut terbesar (kN), Vu = geser ke angkur (kN), both = kedua baris tarik, eN = eksentrisitas resultan tarik (mm)
export function anchorGroup(I, G, Ttot, Vu, both = false, Nmax = null, eN = 0) {
  const Tu = Ttot
  const g = ANCHOR[I.grade] || ANCHOR.F1554_36, da = I.da, Ase = anchorAse(da), futa = Math.min(g.fu, 1.9 * g.fy, 860)
  const nT = both ? 2 * G.nps : G.nps, nAll = 2 * G.nps
  const phiN = I.condA ? 0.75 : 0.70, phiV = I.condA ? 0.75 : 0.70
  // baja
  const Nsa = Ase * futa / 1e3, phiNsa = 0.75 * Nsa
  const Vsa = 0.6 * Ase * futa / 1e3 * (I.tg > 0 ? 0.8 : 1), phiVsa = 0.65 * Vsa
  // jebol tarik: kelompok baris tarik (atau semua bila tarik murni)
  const xsT = both ? [-G.f, G.f] : [G.f], edT = { xp: G.cX, xm: both ? G.cX : I.N2 / 2 + G.f, yp: G.cY, ym: G.cY }
  const smaxT = Math.max(G.sy, both ? 2 * G.f : 0), hT = hefEff(I.hef, edT, smaxT)
  const brk = ncb(I, hT.hef, xsT, G.ys, edT, nT)
  brk.psiEc = 1 / (1 + Math.abs(eN) / (1.5 * hT.hef)); brk.eN = eN; brk.N *= brk.psiEc
  // pryout memakai jebol tarik seluruh kelompok
  const edAll = { xp: G.cX, xm: G.cX, yp: G.cY, ym: G.cY }, hA = hefEff(I.hef, edAll, Math.max(G.sy, 2 * G.f))
  const brkAll = ncb(I, hA.hef, [-G.f, G.f], G.ys, edAll, nAll)
  // cabut (pullout) per baut: Np = 8·Abrg·fc', ψc,P 1,4 tak retak
  const Abrg = I.washer > 0 ? Math.max(I.washer * I.washer - Math.PI / 4 * (da + 2) ** 2, nutAbrg(da)) : nutAbrg(da)
  const Npn = 8 * Abrg * I.fc / 1e3 * (I.cracked ? 1 : 1.4), phiNpn = 0.70 * Npn
  // ledak sisi (side-face blowout) bila hef > 2,5·ca1
  const ca1 = Math.min(G.cX, G.cY)
  let Nsbg = Infinity, ca2 = Math.max(G.cX, G.cY)
  if (I.hef > 2.5 * ca1) {
    let Nsb = 13 * ca1 * sq(Abrg) * sq(I.fc) / 1e3
    if (ca2 < 3 * ca1) Nsb *= (1 + ca2 / ca1) / 4
    const sAl = G.cY <= G.cX ? (both ? 2 * G.f : 0) : G.sy
    Nsbg = (sAl > 0 && sAl < 6 * ca1 ? 1 + sAl / (6 * ca1) : 1) * Nsb * (G.cY <= G.cX ? (both ? 2 : 1) : G.nps)
  }
  // jebol geser ke tepi pedestal searah gaya (baris depan menerima seluruh geser, R17.7.2.1b kasus 1)
  let c1 = G.cX
  const c2 = G.cY, haH = I.ha
  const c1x = c2 < 1.5 * c1 && haH < 1.5 * c1 ? Math.max(c2 / 1.5, haH / 1.5, G.sy / 3) : c1   // §17.7.2.1.2 komponen sempit & tipis
  c1 = Math.min(c1, c1x)
  const le = Math.min(I.hef, 8 * da)
  const Vb = Math.min(0.6 * (le / da) ** 0.2 * sq(da) * sq(I.fc) * c1 ** 1.5, 3.7 * sq(I.fc) * c1 ** 1.5) / 1e3
  const AVc = (Math.min(1.5 * c1, c2) * 2 + (G.nps - 1) * G.sy) * Math.min(1.5 * c1, haH), AVco = 4.5 * c1 * c1
  const psiEdV = c2 < 1.5 * c1 ? 0.7 + 0.3 * c2 / (1.5 * c1) : 1, psiCV = I.cracked ? (I.condA ? 1.2 : 1.0) : 1.4, psiHV = Math.max(1, sq(1.5 * c1 / haH))
  const Vcbg = Math.min(AVc, G.nps * AVco) / AVco * psiEdV * psiCV * psiHV * Vb
  const kcp = I.hef < 65 ? 1 : 2, Vcpg = kcp * brkAll.N
  // rasio
  const Nua = Nmax != null ? Nmax : Tu / nT, Vua = Vu / nAll
  const rN = { steel: Nua / phiNsa, brk: Tu / (phiN * brk.N), pull: Nua / phiNpn, sfb: isFinite(Nsbg) ? Tu / (phiN * Nsbg) : 0 }
  const rV = { steel: Vua / phiVsa, brk: Vu / (phiV * Vcbg), pry: Vu / (0.70 * Vcpg) }
  const rn = Math.max(...Object.values(rN)), rv = Math.max(...Object.values(rV))
  const inter = rn <= 0.2 ? rv : rv <= 0.2 ? rn : (rn + rv) / 1.2       // §17.8
  return { g, da, Ase, futa, nT, nAll, Nsa, phiNsa, Vsa, phiVsa, hefT: hT.hef, hefRed: hT.red, brk, brkAll, phiN, phiV, Abrg, Npn, phiNpn, ca1, ca2, Nsbg,
    c1, c1x, le, Vb, AVc, AVco, psiEdV, psiCV, psiHV, Vcbg, kcp, Vcpg, Nua, Vua, rN, rV, rn, rv, inter, Tu, Vu }
}

// ================================================================= KELOMPOK LAS SUDUT (elastis)
// bentuk: garis las [x1,y1,x2,y2] (mm) relatif titik acuan; dibagi kecil lalu diintegrasikan
export function weldLines(I) {
  const b = I.wb, h = I.wh
  switch (I.shape) {
    case "1v": return [[0, -h / 2, 0, h / 2]]
    case "2v": return [[-b / 2, -h / 2, -b / 2, h / 2], [b / 2, -h / 2, b / 2, h / 2]]
    case "2h": return [[-b / 2, -h / 2, b / 2, -h / 2], [-b / 2, h / 2, b / 2, h / 2]]
    case "c": return [[0, -h / 2, 0, h / 2], [0, h / 2, b, h / 2], [0, -h / 2, b, -h / 2]]
    case "box": return [[-b / 2, -h / 2, b / 2, -h / 2], [b / 2, -h / 2, b / 2, h / 2], [b / 2, h / 2, -b / 2, h / 2], [-b / 2, h / 2, -b / 2, -h / 2]]
    case "circ": { const r = I.wD / 2, n = 72, o = []; for (let i = 0; i < n; i++) { const a0 = 2 * Math.PI * i / n, a1 = 2 * Math.PI * (i + 1) / n; o.push([r * Math.cos(a0), r * Math.sin(a0), r * Math.cos(a1), r * Math.sin(a1)]) } return o }
    case "I": {        // sekeliling profil I: sayap luar, sayap dalam (kiri & kanan badan), badan dua sisi
      const d = I.cd, bf = I.cbf, tf = I.ctf, tw = I.ctw, yi = d / 2 - tf
      return [[-bf / 2, d / 2, bf / 2, d / 2], [-bf / 2, -d / 2, bf / 2, -d / 2], [-bf / 2, yi, -tw / 2, yi], [tw / 2, yi, bf / 2, yi], [-bf / 2, -yi, -tw / 2, -yi], [tw / 2, -yi, bf / 2, -yi], [-tw / 2, -yi, -tw / 2, yi], [tw / 2, -yi, tw / 2, yi]]
    }
    default: return [[0, -h / 2, 0, h / 2]]
  }
}
export function weldProps(lines) {
  const pts = [], ev = []
  for (const [x1, y1, x2, y2] of lines) {
    const Ls = Math.hypot(x2 - x1, y2 - y1), n = Math.max(4, Math.ceil(Ls / 4))
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; pts.push({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t, dl: Ls / n }) }
    ev.push({ x: x1, y: y1 }, { x: x2, y: y2 })
  }
  const Lw = pts.reduce((a, p) => a + p.dl, 0), xc = pts.reduce((a, p) => a + p.x * p.dl, 0) / Lw, yc = pts.reduce((a, p) => a + p.y * p.dl, 0) / Lw
  let Ix = 0, Iy = 0
  for (const p of pts) { p.x -= xc; p.y -= yc; Ix += p.y * p.y * p.dl; Iy += p.x * p.x * p.dl }
  for (const p of ev) { p.x -= xc; p.y -= yc }
  return { pts, ev: pts.concat(ev), Lw, xc, yc, Ix, Iy, Ip: Ix + Iy }
}
// gaya di titik berat las: Px, Py (bidang, kN), N (keluar bidang, tarik +, kN), Mx, My (keluar bidang, kN·m), Mz (torsi bidang, kN·m)
export function weldGroup(I, ld, W = weldProps(weldLines(I))) {
  const Px = ld.Px * 1e3, Py = ld.Py * 1e3, N = ld.N * 1e3, Mx = ld.Mx * 1e6, My = (ld.My || 0) * 1e6
  // eksentrisitas beban bidang terhadap titik berat las: ex (Py) & ey (Px) → torsi
  const Mz = (ld.Mz || 0) * 1e6 + Py * (I.ex - W.xc) - Px * (I.ey - W.yc)
  let worst = null
  for (const p of W.ev) {
    const fx = Px / W.Lw - Mz * p.y / W.Ip, fy = Py / W.Lw + Mz * p.x / W.Ip
    const fz = N / W.Lw + (W.Ix > 0 ? Mx * p.y / W.Ix : 0) + (W.Iy > 0 ? My * p.x / W.Iy : 0)
    const fr = sq(fx * fx + fy * fy + fz * fz)
    if (!worst || fr > worst.fr) worst = { x: p.x, y: p.y, fx, fy, fz, fr }
  }
  const Fexx = I.Fexx, te = 0.707 * I.w, phiRw = 0.75 * 0.6 * Fexx * te          // N/mm
  const tmin = I.tp, phiBm = Math.min(1.0 * 0.6 * I.Fy * tmin, 0.75 * 0.6 * I.Fu * tmin)
  const wMin = tmin <= 6 ? 3 : tmin <= 13 ? 5 : tmin <= 19 ? 6 : 8, wMax = tmin < 6 ? tmin : tmin - 2
  return { W, Mz, worst, te, phiRw, phiBm, wMin, wMax, ur: worst.fr / phiRw, urB: worst.fr / phiBm }
}

// ================================================================= KELOMPOK BAUT (elastis)
export const BOLT = {
  A325: { nm: "ASTM A325 / F3125 Gr. A325", Fnt: 620, FnvN: 372, FnvX: 469, Tb: { 16: 91, 20: 142, 22: 176, 24: 205, 27: 267, 30: 326, 36: 475 } },
  A490: { nm: "ASTM A490 / F3125 Gr. A490", Fnt: 780, FnvN: 457, FnvX: 579, Tb: { 16: 114, 20: 179, 22: 221, 24: 257, 27: 334, 30: 408, 36: 595 } },
  I88: { nm: "ISO 898-1 kelas 8.8", Fu: 800 }, I109: { nm: "ISO 898-1 kelas 10.9", Fu: 1000 }, A307: { nm: "ASTM A307 Gr.A", Fnt: 310, FnvN: 188, FnvX: 188 },
}
export const BOLT_D = [12, 16, 20, 22, 24, 27, 30, 36]
const AS_ISO = { 12: 84.3, 16: 157, 20: 245, 22: 303, 24: 353, 27: 459, 30: 561, 36: 817 }
export function boltGrade(k, d) {
  const g = BOLT[k] || BOLT.A325
  if (g.Fu) return { ...g, Fnt: 0.75 * g.Fu, FnvN: 0.45 * g.Fu, FnvX: 0.563 * g.Fu, TbOf: 0.7 * g.Fu * (AS_ISO[d] || 0.78 * Math.PI / 4 * d * d) / 1e3 }
  return { ...g, TbOf: (g.Tb || {})[d] || 0 }
}
export const holeStd = (d) => d + (d <= 24 ? 2 : 3)
export const edgeMin = (d) => ({ 12: 18, 16: 22, 20: 26, 22: 28, 24: 30, 27: 34, 30: 38, 36: 46 })[d] || 1.25 * d
// I: { bgrade, bd, thr ("N"|"X"), ns, slip, mu, nr, nc, p, g, Lev, Leh, tp, Fy, Fu, ex }
export function boltLayout(I) {
  const bolts = []
  for (let i = 0; i < I.nr; i++) for (let j = 0; j < I.nc; j++) bolts.push({ x: (j - (I.nc - 1) / 2) * I.g, y: ((I.nr - 1) / 2 - i) * I.p, i, j })
  const Wp = (I.nc - 1) * I.g + 2 * I.Leh, Hp = (I.nr - 1) * I.p + 2 * I.Lev
  return { bolts, Wp, Hp, x0: -Wp / 2, x1: Wp / 2, y0: -Hp / 2, y1: Hp / 2 }
}
// jarak bersih lc searah gaya: ke lubang berikut di depan (s − dh) atau ke tepi (Le − dh/2)
function clearDist(b, ux, uy, Ly, dh) {
  let best = Infinity
  for (const o of Ly.bolts) {
    if (o === b) continue
    const dx = o.x - b.x, dy = o.y - b.y, along = dx * ux + dy * uy, lat = Math.abs(-dx * uy + dy * ux)
    if (along > 1e-6 && lat < dh) best = Math.min(best, along - dh)
  }
  const tx = ux > 1e-9 ? (Ly.x1 - b.x) / ux : ux < -1e-9 ? (Ly.x0 - b.x) / ux : Infinity
  const ty = uy > 1e-9 ? (Ly.y1 - b.y) / uy : uy < -1e-9 ? (Ly.y0 - b.y) / uy : Infinity
  return Math.min(best, Math.min(tx, ty) - dh / 2)
}
export function boltGroup(I, ld, Ly = boltLayout(I)) {
  const g = boltGrade(I.bgrade, I.bd), d = I.bd, Ab = Math.PI / 4 * d * d, dh = holeStd(d), n = Ly.bolts.length
  const Fnv = I.thr === "X" ? g.FnvX : g.FnvN
  const Vx = ld.Vx * 1e3, Vy = ld.Vy * 1e3, T = Math.max(ld.T || 0, 0) * 1e3
  const Mz = Vy * I.ex + (ld.Mz || 0) * 1e6
  const J = Ly.bolts.reduce((a, b) => a + b.x * b.x + b.y * b.y, 0)
  const per = Ly.bolts.map((b) => {
    const rx = Vx / n + (J > 0 ? Mz * b.y / J : 0), ry = -Vy / n - (J > 0 ? Mz * b.x / J : 0)
    const r = Math.hypot(rx, ry), ux = r > 0 ? rx / r : 0, uy = r > 0 ? ry / r : -1
    const lc = clearDist(b, ux, uy, Ly, dh)
    const Rbr = Math.min(1.2 * lc * I.tp * I.Fu, 2.4 * d * I.tp * I.Fu)                 // J3-6a,c (deformasi diperhitungkan)
    return { ...b, rx, ry, r, lc, Rbr, phiRbr: 0.75 * Rbr }
  })
  const crit = per.reduce((a, b) => (b.r > a.r ? b : a), per[0]), critBr = per.reduce((a, b) => (b.r / b.phiRbr > a.r / a.phiRbr ? b : a), per[0])
  const phiRnv = 0.75 * Fnv * Ab * I.ns
  const tu = T / n, frv = crit.r / (Ab * I.ns)
  const Fnt2 = Math.min(g.Fnt, Math.max(1.3 * g.Fnt - g.Fnt / (0.75 * Fnv) * frv, 0)), phiRnt = 0.75 * Fnt2 * Ab
  // slip-critical J3.8: φ = 1,0 (lubang standar), Du 1,13, hf 1, ksc reduksi tarik
  const Tb = g.TbOf * 1e3, ksc = Tb > 0 ? Math.max(1 - tu / (1.13 * Tb), 0) : 0, phiRs = 1.0 * I.mu * 1.13 * 1 * Tb * I.ns * ksc
  // pelat tersambung (geser vertikal Vy): leleh geser bruto, putus geser neto, geser blok, lentur akibat eksentrisitas
  const Lp = Ly.Hp, Agv = I.tp * Lp, Anv = I.tp * (Lp - I.nr * (dh + 2))
  const phiVy = 1.0 * 0.6 * I.Fy * Agv, phiVr = 0.75 * 0.6 * I.Fu * Anv
  const Agv_b = I.tp * ((I.nr - 1) * I.p + I.Lev), Anv_b = Agv_b - I.tp * (I.nr - 0.5) * (dh + 2)
  const Ant_b = I.tp * (I.Leh + (I.nc - 1) * I.g - (I.nc - 0.5) * (dh + 2)), Ubs = I.nc > 1 ? 0.5 : 1
  const Rbs = Math.min(0.6 * I.Fu * Anv_b + Ubs * I.Fu * Ant_b, 0.6 * I.Fy * Agv_b + Ubs * I.Fu * Ant_b), phiRbs = 0.75 * Rbs
  const Zg = I.tp * Lp * Lp / 4, Zn = Zg - I.tp * (dh + 2) * Ly.bolts.filter((b) => b.j === 0).reduce((a, b) => a + Math.abs(b.y), 0)
  const Mu = Math.abs(Vy * I.ex), phiMy = 0.9 * I.Fy * Zg, phiMr = 0.75 * I.Fu * Zn
  return { g, d, Ab, dh, n, Fnv, Mz, J, per, crit, critBr, phiRnv, tu, frv, Fnt2, phiRnt, Tb, ksc, phiRs, Lp, Agv, Anv, phiVy, phiVr, Agv_b, Anv_b, Ant_b, Ubs, Rbs, phiRbs, Zg, Zn, Mu, phiMy, phiMr, Ly }
}
