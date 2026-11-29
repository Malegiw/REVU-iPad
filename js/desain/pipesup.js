// Pipe support: stanchion (kolom tunggal, kepala T/L opsional) dan goal post (2 kolom + balok, 1–2 tingkat, overhang), dengan pipa di atasnya.
// Beban pipa per tumpuan dari span (berat pipa + isolasi, isi operasi, isi uji hidro, gesek μ·W + gaya angkur/guide, angin ASCE 7, gempa Cs);
// analisis rangka 2D (bidang rangka X–Z, elemen hingga Euler–Bernoulli, sambungan balok–kolom jepit/sendi, dasar jepit/sendi) + arah Y sebagai
// kantilever; pemeriksaan AISC 360-16 (H/WF: E3, F2 LTB, F3/F6, G2, H1-1 biaksial; pipa: E3/E7, F8, G5, H1/H3), lendutan & drift; base plate & baut
// angkur (AISC DG1, ACI 318 Bab 17) untuk kolom di atas pedestal; atau kaki tiang pipa tertanam (titik jepit Davisson–Robinson, Broms, Winkler).
// Satuan: kN, m (penampang mm, MPa). Vektor gaya di dasar kolom: [P (tekan), Vx, Vy, Mx (= ΣHy·z), My (= ΣHx·z)].
import { L, nf, GAMMA_S, chk, qz, kdF, seismicCoef } from "./core.js"
import { pipeCapacity, pipeProps, h1, E_STEEL, anchorCheck, ANCHOR } from "./steel.js"

const KG = 9.80665 / 1000, E = E_STEEL

// ---------------------------------------------------------------- pustaka profil (mm): H/WF JIS G 3192 / SNI 07-7178 [d, bf, tw, tf, r]
export const HSEC = {
  "H100": [100, 100, 6, 8, 10], "H125": [125, 125, 6.5, 9, 10], "H150": [150, 150, 7, 10, 11], "H175": [175, 175, 7.5, 11, 12], "H200": [200, 200, 8, 12, 13],
  "H250": [250, 250, 9, 14, 16], "H300": [300, 300, 10, 15, 18], "WF150": [150, 75, 5, 7, 8], "WF200": [200, 100, 5.5, 8, 11], "WF250": [250, 125, 6, 9, 12],
  "WF300": [300, 150, 6.5, 9, 13], "WF350": [350, 175, 7, 11, 14], "WF400": [400, 200, 8, 13, 16],
}
export const hName = (k) => { const a = HSEC[k]; return a ? `${k.startsWith("WF") ? "WF" : "H"} ${a[0]}×${a[1]}×${a[2]}×${a[3]}` : k }
// pipa ASME B36.10: NPS → [OD, STD, XS] (mm)
export const NPS = { "1": [33.4, 3.38, 4.55], "1.5": [48.3, 3.68, 5.08], "2": [60.3, 3.91, 5.54], "3": [88.9, 5.49, 7.62], "4": [114.3, 6.02, 8.56], "6": [168.3, 7.11, 10.97],
  "8": [219.1, 8.18, 12.70], "10": [273.1, 9.27, 12.70], "12": [323.9, 9.53, 12.70], "14": [355.6, 9.53, 12.70], "16": [406.4, 9.53, 12.70], "18": [457.0, 9.53, 12.70],
  "20": [508.0, 9.53, 12.70], "24": [610.0, 9.53, 12.70] }
// pilihan profil batang: H/WF atau pipa (STD/XS) atau pipa isian sendiri
export function secOf(key, cust = {}) {
  if (HSEC[key]) { const [d, bf, tw, tf, r] = HSEC[key]; return { kind: "I", key, nm: hName(key), d, bf, tw, tf, r } }
  if (key === "pipeC") return { kind: "pipe", key, nm: `Pipa Ø${nf(cust.D || 219.1, 1)} × ${nf(cust.t || 8.18, 2)}`, D: cust.D || 219.1, t: cust.t || 8.18 }
  const m = /^P([\d.]+)(S|X)$/.exec(key || "")
  if (m && NPS[m[1]]) { const [D, s, x] = NPS[m[1]]; return { kind: "pipe", key, nm: `Pipa ${m[1]}" ${m[2] === "S" ? "STD" : "XS"} (Ø${nf(D, 1)} × ${nf(m[2] === "S" ? s : x, 2)})`, D, t: m[2] === "S" ? s : x } }
  return secOf("H150")
}
export const SEC_KEYS = [...Object.keys(HSEC), ...["4", "6", "8", "10", "12"].flatMap((n) => [`P${n}S`, `P${n}X`]), "pipeC"]

// sifat penampang (fillet diabaikan pada I, Z, S; dimasukkan pada luas & berat). ca = korosi (mm) dikurangi dari tebal
export function props(sec, ca = 0) {
  if (sec.kind === "pipe") {
    const t = Math.max(sec.t - ca, 0.5), p = pipeProps(sec.D, t)
    return { ...p, kind: "pipe", t, Ix: p.I, Iy: p.I, Zx: p.Z, Zy: p.Z, Sx: p.S, Sy: p.S, rx: p.r, ry: p.r, J: 2 * p.I, w: GAMMA_S * pipeProps(sec.D, sec.t).A * 1e-6, dX: sec.D, dY: sec.D }
  }
  const { d, bf, r } = sec, tw = Math.max(sec.tw - ca, 0.5), tf = Math.max(sec.tf - ca, 0.5), hw = d - 2 * tf
  const A = 2 * bf * tf + hw * tw + (4 - Math.PI) * r * r
  const Ix = (bf * d ** 3 - (bf - tw) * hw ** 3) / 12, Iy = (2 * tf * bf ** 3 + hw * tw ** 3) / 12
  const Zx = bf * tf * (d - tf) + tw * hw * hw / 4, Zy = tf * bf * bf / 2 + hw * tw * tw / 4
  const Sx = 2 * Ix / d, Sy = 2 * Iy / bf, J = (2 * bf * tf ** 3 + (d - tf) * tw ** 3) / 3, ho = d - tf, Cw = Iy * ho * ho / 4
  const A0 = 2 * bf * sec.tf + (d - 2 * sec.tf) * sec.tw + (4 - Math.PI) * r * r
  return { kind: "I", d, bf, tw, tf, r, h: d - 2 * tf - 2 * r, A, Ix, Iy, Zx, Zy, Sx, Sy, rx: Math.sqrt(Ix / A), ry: Math.sqrt(Iy / A), J, ho, Cw, rts: Math.sqrt(Math.sqrt(Iy * Cw) / Sx), w: GAMMA_S * A0 * 1e-6 }
}

// ---------------------------------------------------------------- kapasitas LRFD AISC 360-16 (kN, kN·m). KLx/KLy (mm) tekuk terhadap sumbu kuat/lemah, Lb (mm) tak terkekang lateral
export function memberCap(sec, p, Fy, o) {
  if (p.kind === "pipe") {
    const KL = Math.max(o.KLx, o.KLy), c = pipeCapacity(sec.D, p.t, Fy, KL, o.Lv || 1000)
    const Pe = (KL2) => Math.PI ** 2 * E * p.I / (KL2 * KL2) / 1000
    const Cr = Math.PI * (sec.D - p.t) ** 2 * p.t / 2, Fcrt = Math.min(Math.max(1.23 * E / (Math.sqrt(Math.max(o.Lv || 1000, 1) / sec.D) * Math.pow(sec.D / p.t, 1.25)), 0.6 * E / Math.pow(sec.D / p.t, 1.5)), 0.6 * Fy)
    return { kind: "pipe", phiPn: c.phiPn, phiPt: c.phiPt, phiMnx: c.phiMn, phiMny: c.phiMn, phiVx: c.phiVn, phiVy: c.phiVn, phiTn: 0.9 * Fcrt * Cr / 1e6, Pex: Pe(o.KLx), Pey: Pe(o.KLy), lam: c.lam, cls: c.fclass, okLocal: c.okLimit, Fcr: c.Fcr }
  }
  const sq = Math.sqrt(E / Fy)
  // tekan E3 (asumsi elemen tidak langsing; dicek)
  const lamF = p.bf / (2 * p.tf), lamW = p.h / p.tw, slenderC = lamF > 0.56 * sq || lamW > 1.49 * sq
  const kr = Math.max(o.KLx / p.rx, o.KLy / p.ry), Fe = Math.PI ** 2 * E / (kr * kr)
  const Fcr = Fy / Fe <= 2.25 ? Math.pow(0.658, Fy / Fe) * Fy : 0.877 * Fe
  // lentur sumbu kuat F2/F3 (Cb), sumbu lemah F6
  const Mp = Fy * p.Zx, Lp = 1.76 * p.ry * sq, jc = p.J / (p.Sx * p.ho)
  const Lr = 1.95 * p.rts * (E / (0.7 * Fy)) * Math.sqrt(jc + Math.sqrt(jc * jc + 6.76 * (0.7 * Fy / E) ** 2))
  const Lb = Math.max(o.Lb, 1), Cb = o.Cb || 1
  let Mltb = Mp
  if (Lb > Lp && Lb <= Lr) Mltb = Math.min(Mp, Cb * (Mp - (Mp - 0.7 * Fy * p.Sx) * (Lb - Lp) / (Lr - Lp)))
  else if (Lb > Lr) { const Fcrl = Cb * Math.PI ** 2 * E / (Lb / p.rts) ** 2 * Math.sqrt(1 + 0.078 * jc * (Lb / p.rts) ** 2); Mltb = Math.min(Mp, Fcrl * p.Sx) }
  const lpf = 0.38 * sq, lrf = 1.0 * sq
  const Mflb = lamF <= lpf ? Mp : Mp - (Mp - 0.7 * Fy * p.Sx) * (lamF - lpf) / (lrf - lpf)
  const Mpy = Math.min(Fy * p.Zy, 1.6 * Fy * p.Sy), Mny = lamF <= lpf ? Mpy : Mpy - (Mpy - 0.7 * Fy * p.Sy) * (lamF - lpf) / (lrf - lpf)
  // geser G2 (web, sumbu kuat), G6 (flens, sumbu lemah)
  const hw = p.h / p.tw, phiV = hw <= 2.24 * sq ? 1.0 : 0.9
  return { kind: "I", phiPn: 0.9 * Fcr * p.A / 1000, phiPt: 0.9 * Fy * p.A / 1000, phiMnx: 0.9 * Math.min(Mltb, Mflb) / 1e6, phiMny: 0.9 * Mny / 1e6,
    phiVx: phiV * 0.6 * Fy * p.d * p.tw / 1000, phiVy: 0.9 * 0.6 * Fy * 2 * p.bf * p.tf / 1000,
    Pex: Math.PI ** 2 * E * p.Ix / (o.KLx * o.KLx) / 1000, Pey: Math.PI ** 2 * E * p.Iy / (o.KLy * o.KLy) / 1000,
    Lp, Lr, Lb, Mp: Mp / 1e6, slenderC, lamF, lamW, Fcr, kr, mode: Lb <= Lp ? "Lb ≤ Lp" : Lb <= Lr ? "Lp < Lb ≤ Lr" : "Lb > Lr" }
}
// interaksi H1-1 biaksial (Pr tekan +, tarik −); Pc = φPn atau φPt
export function h1b(Pr, Pc, Mrx, Mcx, Mry, Mcy) {
  const m = Math.abs(Mrx) / Mcx + Math.abs(Mry) / Mcy, r = Math.abs(Pr) / Pc
  return r >= 0.2 ? r + 8 / 9 * m : r / 2 + m
}

// ---------------------------------------------------------------- rangka 2D (bidang X–Z), DOF per nodal ux, uz, θ; ujung elemen boleh memakai DOF rotasi terpisah (sendi)
export function frame2d(nodes, elems, supports) {
  const rot = new Map(), nT = nodes.length * 2
  let nd = nT
  const rdof = (key) => { if (!rot.has(key)) rot.set(key, nd++); return rot.get(key) }
  nodes.forEach((_, i) => rdof("n" + i))
  const ed = elems.map((e) => [2 * e.i, 2 * e.i + 1, rdof(e.ri || "n" + e.i), 2 * e.j, 2 * e.j + 1, rdof(e.rj || "n" + e.j)])
  const n = nd, K = new Float64Array(n * n), geo = []
  elems.forEach((e, q) => {
    const a = nodes[e.i], b = nodes[e.j], Le = Math.hypot(b.x - a.x, b.z - a.z), c = (b.x - a.x) / Le, s = (b.z - a.z) / Le
    const EA = e.EA / Le, k1 = 12 * e.EI / Le ** 3, k2 = 6 * e.EI / Le ** 2, k3 = 4 * e.EI / Le, k4 = 2 * e.EI / Le
    const kl = [[EA, 0, 0, -EA, 0, 0], [0, k1, k2, 0, -k1, k2], [0, k2, k3, 0, -k2, k4], [-EA, 0, 0, EA, 0, 0], [0, -k1, -k2, 0, k1, -k2], [0, k2, k4, 0, -k2, k3]]
    const T = [[c, s, 0, 0, 0, 0], [-s, c, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0], [0, 0, 0, c, s, 0], [0, 0, 0, -s, c, 0], [0, 0, 0, 0, 0, 1]]
    const kT = kl.map((row) => [0, 1, 2, 3, 4, 5].map((j) => row.reduce((acc, v, m) => acc + v * T[m][j], 0)))
    const kg = [0, 1, 2, 3, 4, 5].map((i) => [0, 1, 2, 3, 4, 5].map((j) => T.reduce((acc, row, m) => acc + row[i] * kT[m][j], 0)))
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) K[ed[q][i] * n + ed[q][j]] += kg[i][j]
    geo.push({ Le, c, s, kT })
  })
  // tumpuan: {node: [ux, uz, θ]} (true = ditahan)
  const fixed = new Set()
  for (const [ni, f] of Object.entries(supports)) { const i = Number(ni); if (f[0]) fixed.add(2 * i); if (f[1]) fixed.add(2 * i + 1); if (f[2]) fixed.add(rdof("n" + i)) }
  const free = []; for (let i = 0; i < n; i++) if (!fixed.has(i)) free.push(i)
  const m = free.length, A = new Float64Array(m * m)
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) A[i * m + j] = K[free[i] * n + free[j]]
  // Cholesky (matriks simetris definit positif)
  for (let j = 0; j < m; j++) {
    let d = A[j * m + j]
    for (let k = 0; k < j; k++) d -= A[j * m + k] ** 2
    if (!(d > 1e-12)) throw new Error(L("Rangka tidak stabil (mekanisme) — periksa jenis tumpuan & sambungan.", "Unstable frame (mechanism) — check supports & connections."))
    A[j * m + j] = Math.sqrt(d)
    for (let i = j + 1; i < m; i++) { let s = A[i * m + j]; for (let k = 0; k < j; k++) s -= A[i * m + k] * A[j * m + k]; A[i * m + j] = s / A[j * m + j] }
  }
  const solve = (F) => {
    const y = new Float64Array(m)
    for (let i = 0; i < m; i++) { let s = F[free[i]]; for (let k = 0; k < i; k++) s -= A[i * m + k] * y[k]; y[i] = s / A[i * m + i] }
    for (let i = m - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < m; k++) s -= A[k * m + i] * y[k]; y[i] = s / A[i * m + i] }
    const d = new Float64Array(n); free.forEach((g, i) => { d[g] = y[i] })
    // gaya ujung lokal [Ni, Vi, Mi, Nj, Vj, Mj] (bekerja pada elemen)
    const ef = elems.map((e, q) => { const de = ed[q].map((g) => d[g]); return geo[q].kT.map((row) => row.reduce((acc, v, j) => acc + v * de[j], 0)) })
    return { d, ef }
  }
  return { n, ed, geo, solve, nodeRot: (i) => rdof("n" + i) }
}

// ---------------------------------------------------------------- beban pipa per tumpuan
// pipa: { OD, t (mm), rho (isi operasi, kg/m³), ti (isolasi mm), rhoI (kg/m³), L (span m), x (m), tier (1/2), fy (gaya angkur/aksial arah Y, kN), fx (gaya guide arah X, kN) }
export function pipeLoads(p) {
  const Di = Math.max(p.OD - 2 * p.t, 0) / 1000, Do = p.OD / 1000, De = (p.OD + 2 * (p.ti || 0)) / 1000
  const ws = GAMMA_S * Math.PI / 4 * (Do * Do - Di * Di), wi = (p.rhoI || 0) * KG * Math.PI / 4 * (De * De - Do * Do)
  const wo = (p.rho || 0) * KG * Math.PI / 4 * Di * Di, wt = 1000 * KG * Math.PI / 4 * Di * Di
  return { ws, wi, wo, wt, De, PD: (ws + wi) * p.L, PDo: wo * p.L, PDt: wt * p.L }
}

// lengan kepala stanchion efektif menurut tipe kepala: T = dua sisi (aL, aR), L = satu sisi kanan (aR), none = pipa langsung di atas pelat kolom
export function armsOf(s) {
  if (s.kind !== "stanchion" || s.head === "none") return { aL: 0, aR: 0 }
  return s.head === "L" ? { aL: 0, aR: Math.max(s.aR || 0, 0) } : { aL: Math.max(s.aL || 0, 0), aR: Math.max(s.aR || 0, 0) }
}
// batas posisi x pipa pada balok/lengan (tingkat sama); stanchion tanpa lengan → x = 0
export function pipeRange(s) {
  if (s.kind === "goalpost") return [-s.S / 2 - (s.ov || 0), s.S / 2 + (s.ov || 0)]
  const a = armsOf(s); return [-a.aL, a.aR]
}

// ---------------------------------------------------------------- model rangka
// G: { kind: stanchion|goalpost, H, H1, tiers, S, ov, aL, aR, zb (dasar jepit; 0 atau −Lf), col: {sec, p}, beam: {sec, p}, colAxis (x|y), conn (rigid|pinned), base (fixed|pinned), pipes }
const uniqSort = (a) => [...new Set(a.map((v) => Math.round(v * 1e6) / 1e6))].sort((x, y) => x - y)
const subdiv = (pts, dmax) => { const o = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], k = Math.max(1, Math.ceil((b - a) / dmax - 1e-9)); for (let j = 0; j < k; j++) o.push(a + (b - a) * j / k) } o.push(pts[pts.length - 1]); return o }
export function buildModel(G) {
  const goal = G.kind === "goalpost", xs = goal ? [-G.S / 2, G.S / 2] : [0]
  const levels = goal && G.tiers === 2 ? [G.H, G.H1] : [G.H]          // tingkat 1 = balok atas (H), tingkat 2 = balok bawah (H1)
  const nodes = [], elems = [], key = new Map()
  const node = (x, z) => { const k = `${Math.round(x * 1e4)},${Math.round(z * 1e4)}`; if (!key.has(k)) { key.set(k, nodes.length); nodes.push({ x, z }) } return key.get(k) }
  const inPlaneI = (p) => (p.kind === "pipe" ? p.Ix : G.colAxis === "y" ? p.Iy : p.Ix)
  const cp = G.col.p, bp = G.beam.p
  // kolom
  const cols = xs.map((x, ci) => {
    const zs = subdiv(uniqSort([G.zb, 0, ...levels].filter((z) => z >= G.zb - 1e-9 && z <= G.H + 1e-9)), 0.6)
    const ids = zs.map((z) => node(x, z))
    const el = []
    for (let k = 0; k < ids.length - 1; k++) { el.push(elems.length); elems.push({ i: ids[k], j: ids[k + 1], EA: E * cp.A / 1000, EI: E * inPlaneI(cp) * 1e-9, mem: "c" + ci, z0: zs[k], z1: zs[k + 1] }) }
    return { x, ids, el, zs, base: ids[0], ground: ids[zs.findIndex((z) => Math.abs(z) < 1e-9)] }
  })
  // balok per tingkat
  const beams = levels.map((z, ti) => {
    const tier = ti + 1, top = tier === 1
    const px = G.pipes.filter((p) => levels.length === 1 || (p.tier || 1) === tier).map((p) => p.x)
    let x0, x1
    if (goal) { x0 = -G.S / 2 - (G.ov || 0); x1 = G.S / 2 + (G.ov || 0) } else { x0 = -(G.aL || 0); x1 = G.aR || 0 }
    if (x1 - x0 < 1e-6) return { tier, z, ids: [], el: [], xs: [], none: true }
    const xsB = subdiv(uniqSort([x0, x1, ...xs, ...px.map((x) => Math.min(Math.max(x, x0), x1))]), 0.5)
    const ids = xsB.map((x) => node(x, z)), el = []
    const atCol = (id) => cols.some((c) => c.ids.includes(id))
    for (let k = 0; k < ids.length - 1; k++) {
      const e = { i: ids[k], j: ids[k + 1], EA: E * bp.A / 1000, EI: E * bp.Ix * 1e-9, mem: "b" + tier, x0: xsB[k], x1: xsB[k + 1] }
      if (goal && G.conn === "pinned") { if (atCol(e.i)) e.ri = `n${e.i}b`; if (atCol(e.j)) e.rj = `n${e.j}b` }
      el.push(elems.length); elems.push(e)
    }
    return { tier, z, ids, el, xs: xsB, x0, x1, top }
  }).filter((b) => !b.none)
  const supports = {}
  cols.forEach((c) => { supports[c.base] = [true, true, G.base !== "pinned"] })
  // sambungan balok–kolom (untuk las): nodal kolom pada balok; elemen kolom di bawahnya (detail balok di atas kolom) dan elemen balok kiri/kanan (detail ujung balok di muka kolom)
  const joints = []
  beams.forEach((b) => cols.forEach((c, ci) => {
    const nid = c.ids.find((id) => b.ids.includes(id)); if (nid == null) return
    const eCol = c.el.find((q) => elems[q].j === nid), eL = b.el.find((q) => elems[q].j === nid), eR = b.el.find((q) => elems[q].i === nid)
    joints.push({ ci, tier: b.tier, nid, x: c.x, z: b.z, top: nid === c.ids[c.ids.length - 1], eCol, eL, eR })
  }))
  return { nodes, elems, cols, beams, supports, levels, xs, joints }
}

// ---------------------------------------------------------------- kasus beban → vektor (dasar kolom + gaya ujung elemen + lendutan + momen balok arah Y)
// vektor kasus: [5·nCol dasar] [6·nE gaya ujung] [2·nN ux,uz] [nCol δy puncak] [nCol torsi] [Σ nodal balok: momen arah Y] [15·nJ gaya sambungan]
const JT = 15
export function layout(M) {
  const nC = M.cols.length, nE = M.elems.length, nN = M.nodes.length, nB = M.beams.reduce((a, b) => a + b.ids.length, 0)
  const o = { base: 0, ef: 5 * nC, disp: 5 * nC + 6 * nE, dy: 5 * nC + 6 * nE + 2 * nN, tor: 5 * nC + 6 * nE + 2 * nN + nC, my: 5 * nC + 6 * nE + 2 * nN + 2 * nC }
  o.jt = o.my + nB                                        // per sambungan: atas [N, V, M, Vy, T] · kiri [N, V, M, Vy, My] · kanan [N, V, M, Vy, My]
  o.n = o.jt + JT * (M.joints || []).length
  return o
}
export function caseVectors(M, G, loads, fr) {
  const lay = layout(M), out = {}
  const colX = M.xs
  for (const [k, ld] of Object.entries(loads)) {
    const F = new Float64Array(fr.n)
    for (const q of ld.n) { const i = nearest(M, q.x, q.z); F[2 * i] += q.fx || 0; F[2 * i + 1] += q.fz || 0 }
    const { d, ef } = fr.solve(F), v = new Array(lay.n).fill(0)
    // dasar kolom: gaya ujung i elemen kolom pertama di atas penampang z = 0 → beban ke pondasi
    M.cols.forEach((c, ci) => {
      const eix = c.el.find((q) => Math.abs(M.elems[q].z0) < 1e-9), f = ef[eix]
      // elemen vertikal (c = 0, s = 1): lokal x = global z; lokal y = −global x
      const fz = f[0], fx = -f[1], fm = f[2]
      v[5 * ci] = fz; v[5 * ci + 1] = -fx; v[5 * ci + 4] = fm
    })
    ef.forEach((f, q) => { for (let j = 0; j < 6; j++) v[lay.ef + 6 * q + j] = f[j] })
    M.nodes.forEach((_, i) => { v[lay.disp + 2 * i] = d[2 * i]; v[lay.disp + 2 * i + 1] = d[2 * i + 1] })
    // arah Y: bagi beban ke kolom (aturan tuas pada goal post), kantilever dari dasar jepit zb
    const EIy = E * (G.col.p.kind === "pipe" ? G.col.p.Iy : G.colAxis === "y" ? G.col.p.Ix : G.col.p.Iy) * 1e-9, Hr = G.H - G.zb
    for (const q of ld.y) {
      const sh = colX.length === 1 ? [1] : (() => { const r = (q.x - colX[0]) / (colX[1] - colX[0]); return [1 - r, r] })()
      sh.forEach((s, ci) => {
        if (q.col != null && q.col !== ci) return
        const Fy = q.col != null ? q.fy : q.fy * s, zr = q.z - G.zb
        v[5 * ci + 2] += Fy; v[5 * ci + 3] += Fy * q.z
        v[lay.dy + ci] += Fy * zr * zr * (3 * Hr - zr) / (6 * EIy)
        if (colX.length === 1) v[lay.tor + ci] += Fy * (q.x - colX[0])
      })
      // momen balok arah Y (lentur sumbu lemah balok) di tiap nodal balok tingkat beban
      let off = lay.my
      for (const b of M.beams) {
        if (Math.abs(b.z - q.z) < 1e-6 && q.col == null) b.xs.forEach((x, k) => { v[off + k] += beamMy(colX, x, q.x, q.fy) })
        off += b.ids.length
      }
      // sambungan balok–kolom: geser arah Y, torsi kolom (stanchion), momen lemah balok di muka kolom (per sisi)
      ;(M.joints || []).forEach((jt, j) => {
        if (Math.abs(jt.z - q.z) > 1e-6 || q.col != null) return
        const o = lay.jt + JT * j, c = jt.x, F = q.fy
        if (colX.length === 1) {
          v[o + 3] += F; v[o + 4] += F * (q.x - c)
          if (q.x < c - 1e-9) { v[o + 8] += F; v[o + 9] += -F * (c - q.x) }
          if (q.x > c + 1e-9) { v[o + 13] += F; v[o + 14] += -F * (q.x - c) }
        } else {
          const r = (q.x - colX[0]) / (colX[1] - colX[0]); v[o + 3] += F * (jt.ci ? r : 1 - r)
          const my = beamMy(colX, c, q.x, F); v[o + 8] += beamVy(colX, c - 1e-9, q.x, F); v[o + 9] += my; v[o + 13] += beamVy(colX, c + 1e-9, q.x, F); v[o + 14] += my
        }
      })
    }
    // gaya bidang rangka di sambungan dari gaya ujung elemen (lokal: N, V, M)
    ;(M.joints || []).forEach((jt, j) => {
      const o = lay.jt + JT * j
      if (jt.eCol != null) for (let a = 0; a < 3; a++) v[o + a] = ef[jt.eCol][3 + a]
      if (jt.eL != null) for (let a = 0; a < 3; a++) v[o + 5 + a] = ef[jt.eL][3 + a]
      if (jt.eR != null) for (let a = 0; a < 3; a++) v[o + 10 + a] = ef[jt.eR][a]
    })
    out[k] = v
  }
  return { vec: out, lay }
}
// momen arah Y (lentur sumbu lemah balok) di titik x akibat gaya Fy di xp: goal post = balok sederhana di dua kolom + overhang (berlaku umum,
// reaksi Ra = F(b − xp)/S, Rb = F(xp − a)/S); stanchion = kantilever dari kolom
export function beamMy(colX, x, xp, F) {
  if (colX.length === 1) { const c = colX[0]; return (xp - c) * (x - c) >= 0 && Math.abs(x - c) <= Math.abs(xp - c) ? -F * (Math.abs(xp - c) - Math.abs(x - c)) : 0 }
  const [a, b] = colX, S = b - a, Ra = F * (b - xp) / S, Rb = F * (xp - a) / S
  return (x > a ? Ra * (x - a) : 0) + (x > b ? Rb * (x - b) : 0) - (x > xp ? F * (x - xp) : 0)
}
// geser arah Y balok di titik x (= dMy/dx) akibat gaya F di xp; dipakai untuk geser las ujung balok di muka kolom (x = kolom ± ε)
export function beamVy(colX, x, xp, F) {
  if (colX.length === 1) { const c = colX[0]; return (xp - c) * (x - c) > 0 && Math.abs(x - c) <= Math.abs(xp - c) ? F * Math.sign(x - c) : 0 }
  const [a, b] = colX, S = b - a, Ra = F * (b - xp) / S, Rb = F * (xp - a) / S
  return (x > a ? Ra : 0) + (x > b ? Rb : 0) - (x > xp ? F : 0)
}
function nearest(M, x, z) { let bi = 0, bd = Infinity; M.nodes.forEach((n, i) => { const dd = (n.x - x) ** 2 + (n.z - z) ** 2; if (dd < bd) { bd = dd; bi = i } }); return bi }

// ---------------------------------------------------------------- beban dasar
// I: masukan modul; w: angin; seis: { ...seisBase, R, Ie, method }
export function supportLoads(I, M, G, w, seis) {
  const L0 = { D: { n: [], y: [] }, Do: { n: [], y: [] }, Dt: { n: [], y: [] }, T: { n: [], y: [] }, Wx: { n: [], y: [] }, Wy: { n: [], y: [] }, Ex: { n: [], y: [] }, Ey: { n: [], y: [] } }
  const items = [], cs = seismicCoef(seis).Cs, qw = (z) => qz(w.V, Math.max(z, 0) + (I.zTOC || 0), w) * kdF(w), Gs = I.Gs ?? 0.85
  const add = (k, lab, x, z, fx, fz, fy, col) => { if (fx || fz) L0[k].n.push({ x, z, fx, fz }); if (fy) L0[k].y.push({ x, z, fy, col }); items.push({ k, lab, x, z, fx: fx || 0, fz: fz || 0, fy: fy || 0 }) }
  let Wmass = []                                      // massa untuk gempa: {x, z, W, col}
  // pipa
  const pls = I.pipes.map((p, i) => {
    const lv = M.levels.length === 2 && p.tier === 2 ? M.levels[1] : M.levels[0]
    const x = I.kind === "stanchion" && !(I.aL > 0 || I.aR > 0) ? 0 : p.x, pl = pipeLoads(p), nm = `${L("Pipa", "Pipe")} ${i + 1} (Ø${nf(p.OD, 1)})`
    add("D", `${nm}: ${L("pipa + isolasi", "pipe + insulation")}`, x, lv, 0, -pl.PD)
    if (pl.PDo > 0) add("Do", `${nm}: ${L("isi operasi", "operating contents")}`, x, lv, 0, -pl.PDo)
    add("Dt", `${nm}: ${L("isi air uji hidro", "hydrotest water")}`, x, lv, 0, -pl.PDt)
    const Ff = (I.mu || 0) * (pl.PD + pl.PDo) + Math.abs(p.fy || 0)
    if (Ff > 0) add("T", `${nm}: ${L("gesek μ·W + gaya aksial angkur", "friction μ·W + anchor axial force")}`, x, lv, 0, 0, Ff)
    if (p.fx) add("T", `${nm}: ${L("gaya lateral guide", "guide lateral force")}`, x, lv, p.fx, 0)
    const Fw = qw(lv + pl.De / 2) * Gs * (I.Cfp ?? 0.7) * pl.De * p.L
    add("Wx", `${nm}: ${L("angin q·G·Cf·De·L", "wind q·G·Cf·De·L")}`, x, lv + pl.De / 2, Fw, 0)
    Wmass.push({ x, z: lv, W: pl.PD + pl.PDo, lab: nm })
    return { ...pl, x, z: lv, Ff, Fw }
  })
  // struktur: kolom (di atas tanah/dasar 0) & balok — berat, angin, massa
  const cp = G.col.p, bp = G.beam.p, Cfs = I.Cfs ?? 2.0
  const wX = cp.kind === "pipe" ? cp.dX : G.colAxis === "y" ? cp.d : cp.bf, wY = cp.kind === "pipe" ? cp.dY : G.colAxis === "y" ? cp.bf : cp.d
  const CfC = cp.kind === "pipe" ? 0.7 : Cfs, CfB = bp.kind === "pipe" ? 0.7 : Cfs
  M.cols.forEach((c, ci) => c.el.forEach((q) => {
    const e = M.elems[q]; if (e.z1 <= 1e-9) return
    const z0 = Math.max(e.z0, 0), h = e.z1 - z0, zc = z0 + h / 2, W = cp.w * h
    add("D", `${L("Kolom", "Column")} ${ci + 1}`, c.x, zc, 0, -W)
    add("Wx", `${L("Angin kolom", "Column wind")} ${ci + 1}`, c.x, zc, qw(zc) * Gs * CfC * wX / 1000 * h, 0)
    add("Wy", `${L("Angin kolom", "Column wind")} ${ci + 1}`, c.x, zc, 0, 0, qw(zc) * Gs * CfC * wY / 1000 * h, ci)
    Wmass.push({ x: c.x, z: zc, W, col: ci })
  }))
  M.beams.forEach((b) => b.el.forEach((q) => {
    const e = M.elems[q], len = e.x1 - e.x0, xc = (e.x0 + e.x1) / 2, W = bp.w * len
    add("D", `${L("Balok tingkat", "Beam tier")} ${b.tier}`, xc, b.z, 0, -W)
    const dB = bp.kind === "pipe" ? bp.dY : bp.d
    add("Wy", `${L("Angin balok tingkat", "Beam wind tier")} ${b.tier}`, xc, b.z, 0, 0, qw(b.z) * Gs * CfB * dB / 1000 * len)
    Wmass.push({ x: xc, z: b.z, W })
  }))
  for (const m of Wmass) { add("Ex", `${L("Gempa", "Seismic")} Cs·W ${m.lab || ""}`.trim(), m.x, m.z, cs * m.W, 0); add("Ey", `${L("Gempa", "Seismic")} Cs·W ${m.lab || ""}`.trim(), m.x, m.z, 0, 0, cs * m.W, m.col) }
  return { loads: L0, items: groupItems(items), pls, cs, Wtot: Wmass.reduce((a, m) => a + m.W, 0) }
}
// gabungkan rincian per (kasus, label)
function groupItems(items) {
  const g = new Map()
  for (const it of items) { const k = it.k + "|" + it.lab; if (!g.has(k)) g.set(k, { k: it.k, lab: it.lab, fx: 0, fz: 0, fy: 0, zs: 0, n: 0 }); const o = g.get(k); o.fx += it.fx; o.fz += it.fz; o.fy += it.fy; o.zs += it.z; o.n++ }
  return [...g.values()].map((o) => ({ ...o, z: o.zs / o.n }))
}

// ---------------------------------------------------------------- hasil per kombinasi: gaya batang, pemeriksaan AISC, lendutan
export function memberForces(M, lay, vec, mem) {
  let N = 0, V = 0, Mm = 0, Nt = 0
  M.elems.forEach((e, q) => {
    if (e.mem !== mem || (e.z1 != null && e.z1 <= 1e-9)) return
    const f = vec.slice(lay.ef + 6 * q, lay.ef + 6 * q + 6)
    const n = -f[0]                                      // gaya dalam aksial (tarik +)
    if (-n > N) N = -n
    if (n > Nt) Nt = n
    V = Math.max(V, Math.abs(f[1]), Math.abs(f[4])); Mm = Math.max(Mm, Math.abs(f[2]), Math.abs(f[5]))
  })
  return { Pc: N, Pt: Nt, V, M: Mm }
}
// lendutan balok relatif terhadap garis kolom; drift puncak
export function serviceDefl(M, lay, vec, G) {
  const uz = (i) => vec[lay.disp + 2 * i + 1], ux = (i) => vec[lay.disp + 2 * i]
  let span = 0, cant = 0
  for (const b of M.beams) {
    const cs = M.cols.map((c) => c.ids.find((id) => b.ids.includes(id)))
    b.ids.forEach((id, k) => {
      const x = b.xs[k]
      if (M.cols.length === 2) {
        const [a, c] = cs, xa = M.nodes[a].x, xc = M.nodes[c].x
        if (x >= xa && x <= xc) { const ref = uz(a) + (uz(c) - uz(a)) * (x - xa) / (xc - xa); span = Math.max(span, Math.abs(uz(id) - ref)) }
        else cant = Math.max(cant, Math.abs(uz(id) - uz(x < xa ? a : c)))
      } else cant = Math.max(cant, Math.abs(uz(id) - uz(cs[0])))
    })
  }
  const top = M.cols.map((c) => c.ids[c.ids.length - 1])
  const dx = Math.max(...top.map((i) => Math.abs(ux(i)))), dy = Math.max(...M.cols.map((_, ci) => Math.abs(vec[lay.dy + ci])))
  return { span: span * 1000, cant: cant * 1000, dx: dx * 1000, dy: dy * 1000 }
}

// ---------------------------------------------------------------- base plate & baut angkur (kolom di atas pedestal), per kolom & kombinasi LRFD
// bp: { X, Y, t (mm), Fy, nb, bd, bg, gX, gY (mm, jarak antar baut), fc, A2 (mm², pedestal) }
export function basePlate(bp, colP, colAxis, v) {
  const P = v[0], Vx = v[1], Vy = v[2], Mx = v[3], My = v[4], n = bp.nb
  const A1 = bp.X * bp.Y
  const Tu = Math.max(Math.abs(My) * 1e3 / bp.gX / (n / 2) + Math.abs(Mx) * 1e3 / bp.gY / (n / 2) - P / n, 0)
  const Vu = Math.hypot(Vx, Vy) / n
  const fp = Math.max(P, 0) * 1000 / A1 + 6 * Math.abs(My) * 1e6 / (bp.Y * bp.X ** 2) + 6 * Math.abs(Mx) * 1e6 / (bp.X * bp.Y ** 2)
  const fpMax = 0.65 * 0.85 * bp.fc * Math.min(Math.sqrt(Math.max(bp.A2 / A1, 1)), 2)
  const dX = colP.kind === "pipe" ? colP.dX : colAxis === "y" ? colP.bf : colP.d, dY = colP.kind === "pipe" ? colP.dY : colAxis === "y" ? colP.d : colP.bf
  const m = (bp.X - (colP.kind === "pipe" ? 0.8 : 0.95) * dX) / 2, nn = (bp.Y - 0.8 * dY) / 2, l = Math.max(m, nn, 0)
  const tb = l * Math.sqrt(2 * Math.min(fp, fpMax * 1.5) / (0.9 * bp.Fy))
  const xb = Math.max((bp.gX - dX) / 2, 0), Trow = Tu * n / 2
  const tt = Math.sqrt(4 * Trow * 1000 * xb / (0.9 * bp.Fy * bp.Y))
  return { Tu, Vu, fp, fpMax, m, n: nn, l, tReq: Math.max(tb, tt), tb, tt, ac: anchorCheck(bp.bd, bp.bg, Tu, Vu, bp.fc) }
}
export { ANCHOR }

// ---------------------------------------------------------------- las sambungan — AISC 360-16 §J2, metode elastis garis las (AISC Manual Bag. 8)
// Kelompok las di ujung batang yang dipotong pada sambungan. I/WF: "all" = las sudut keliling (sayap sisi luar + sisi dalam, badan dua sisi),
// "web" = badan dua sisi saja (sambungan geser); pipa = cincin keliling. Sumbu lokal: y searah tinggi profil (momen sumbu kuat Ms → tegangan ∝ y),
// x searah lebar sayap (Mw → ∝ x). Tiap garis membawa tebal logam dasar t dan jumlah las pada pelat itu (2 = dua sisi) untuk batas pecah geser
// logam dasar (J4.2): w,ef = min(w, Fu·t/(n·0,707·FEXX)).
export const minFillet = (t) => (t <= 6 ? 3 : t <= 13 ? 5 : t <= 19 ? 6 : 8)             // AISC Tabel J2.4 (tebal bagian tertipis)
export function weldGroup(sec, p, mode = "all") {
  if (p.kind === "pipe") { const R = sec.D / 2; return { ring: true, R, t: p.t, Lw: 2 * Math.PI * R, Ix: Math.PI * R ** 3, Iy: Math.PI * R ** 3, Ip: 2 * Math.PI * R ** 3, Lweb: Math.PI * R, mode: "ring" } }
  const { d, bf } = sec, tw = p.tw, tf = p.tf, r = sec.r || 0, hw = Math.max(d - 2 * sec.tf - 2 * r, 10), li = (bf - sec.tw) / 2 - r
  const lines = []                                        // [x0, y0, x1, y1, t logam dasar, jumlah las pada pelat]
  if (mode !== "web") for (const sy of [1, -1]) {
    lines.push([-bf / 2, sy * d / 2, bf / 2, sy * d / 2, tf, 2])
    if (li > 1) for (const sx of [1, -1]) lines.push([sx * (sec.tw / 2 + r), sy * (d / 2 - sec.tf), sx * bf / 2, sy * (d / 2 - sec.tf), tf, 2])
  }
  for (const sx of [1, -1]) lines.push([sx * sec.tw / 2, -hw / 2, sx * sec.tw / 2, hw / 2, tw, 2])
  let Lw = 0, Ix = 0, Iy = 0
  for (const [x0, y0, x1, y1] of lines) { const l = Math.hypot(x1 - x0, y1 - y0), xc = (x0 + x1) / 2, yc = (y0 + y1) / 2; Lw += l; Ix += l * (yc * yc + (y1 - y0) ** 2 / 12); Iy += l * (xc * xc + (x1 - x0) ** 2 / 12) }
  return { ring: false, lines, Lw, Ix, Iy, Ip: Ix + Iy, Lweb: 2 * hw, hw, tw, tf, mode }
}
// f: { N, Vs, Vw, Ms, Mw, T } (kN, kN·m; Vs sejajar badan, Vw sejajar sayap, T torsi sumbu batang) — nilai mutlak di titik kritis (kelompok simetris ganda).
// o: { type: fillet|cjp, w (mm), FEXX, Fu, Fy, p (sifat penampang) }. Las sudut: gaya per panjang (N/mm) ≤ φ·0,6FEXX·0,707·w,ef (φ 0,75, tanpa kenaikan arah).
// CJP: kekuatan = logam dasar penampang (Tabel J2.5): normal ≤ 0,9Fy, geser ≤ 1,0·0,6Fy (badan) / 0,9·0,6Fy (sayap).
export function weldCheck(Wg, f, o) {
  const N = Math.abs(f.N) * 1e3, Vs = Math.abs(f.Vs) * 1e3, Vw = Math.abs(f.Vw) * 1e3, Ms = Math.abs(f.Ms) * 1e6, Mw = Math.abs(f.Mw) * 1e6, T = Math.abs(f.T || 0) * 1e6
  if (o.type === "cjp") {
    const p = o.p, cn = 0.9 * o.Fy, cv = 0.6 * o.Fy
    if (p.kind === "pipe") { const fn = N / p.A + Math.hypot(Ms, Mw) / p.S, fv = 2 * Math.hypot(Vs, Vw) / p.A + T / (2 * p.S); return { fn, fv, cn, cv, ur: Math.max(fn / cn, fv / cv) } }
    const fn = N / p.A + Ms / p.Sx + Mw / p.Sy, fvs = Vs / (p.d * p.tw), fvw = Vw / (2 * p.bf * p.tf) + T * p.tf / p.J
    return { fn, fv: Math.max(fvs, fvw), fvs, fvw, cn, cv, ur: Math.max(fn / cn, fvs / cv, fvw / (0.9 * cv)) }
  }
  const phiR = (t, nS) => 0.75 * 0.6 * o.FEXX * 0.707 * Math.min(o.w, o.Fu * t / (nS * 0.707 * o.FEXX)), cap0 = 0.75 * 0.6 * o.FEXX * 0.707 * o.w
  if (Wg.ring) {
    const fn = N / Wg.Lw + Math.hypot(Ms, Mw) * Wg.R / Wg.Ix, fv = Math.hypot(Vs, Vw) / (Math.PI * Wg.R) + T * Wg.R / Wg.Ip, fr = Math.hypot(fn, fv), cap = phiR(Wg.t, 1)
    return { fn, fv, fr, cap, cap0, ur: fr / cap, wEff: cap / (0.75 * 0.6 * o.FEXX * 0.707) }
  }
  let best = null
  for (const l of Wg.lines) for (const [x, y] of [[l[0], l[1]], [l[2], l[3]]]) {
    const fn = N / Wg.Lw + Ms * Math.abs(y) / Wg.Ix + Mw * Math.abs(x) / Wg.Iy, fvx = Vw / Wg.Lw + T * Math.abs(y) / Wg.Ip, fvy = Vs / Wg.Lw + T * Math.abs(x) / Wg.Ip
    const fr = Math.sqrt(fn * fn + fvx * fvx + fvy * fvy), cap = phiR(l[4], l[5]), ur = fr / cap
    if (!best || ur > best.ur) best = { fn, fv: Math.hypot(fvx, fvy), fvx, fvy, fr, cap, ur, x, y }
  }
  const fweb = Vs / Wg.Lweb, capW = phiR(Wg.tw, 2), urWeb = fweb / capW
  return { ...best, cap0, fweb, capW, urWeb, ur: Math.max(best.ur, urWeb), wEff: best.cap / (0.75 * 0.6 * o.FEXX * 0.707) }
}
// semua sambungan las (LRFD): balok–kolom per tingkat & sisi, kolom–base plate (kolom di atas pedestal). Detail: "top" = balok menerus di atas kolom, ujung kolom
// dilas keliling ke sayap bawah balok / cap plate; "side" = ujung balok dilas keliling ke muka kolom. Sambungan sendi tingkat atas → "top" (momen ujung kolom = 0).
export function analyzeWelds(I, M, G, lay, lrfd) {
  const mainT = (p) => (p.kind === "pipe" ? p.t : p.tf), cp = G.col.p, bp = G.beam.p, colIn = cp.kind === "pipe" || G.colAxis !== "y"
  const dB = bp.kind === "pipe" ? G.beam.sec.D : G.beam.sec.d
  const wo = { type: I.wType === "cjp" ? "cjp" : "fillet", w: I.wS || 6, FEXX: I.FEXX || 483, Fu: I.Fu || 410, Fy: I.Fy }
  const colF = (N, Vin, Min, Vy, Mx, T) => (colIn ? { N, Vs: Vin, Ms: Min, Vw: Vy, Mw: Mx, T } : { N, Vs: Vy, Ms: Mx, Vw: Vin, Mw: Min, T })
  const items = []
  ;(M.joints || []).forEach((jt, j) => {
    const o = lay.jt + JT * j
    const det = jt.top && jt.tier === 1 && (G.conn === "pinned" || I.jDet !== "side") ? "top" : "side"
    if (det === "top") items.push({ kind: "bc", det, tier: jt.tier, ci: jt.ci, side: 0, sec: G.col.sec, p: cp, Wg: weldGroup(G.col.sec, cp, "all"), tThin: Math.min(mainT(cp), mainT(bp)),
      f: (v) => colF(v[o], v[o + 1], v[o + 2], v[o + 3], Math.abs(v[o + 3]) * dB / 1000, v[o + 4]) })
    else for (const [side, e, a] of [[-1, jt.eL, 5], [1, jt.eR, 10]]) {
      if (e == null) continue
      const tFace = cp.kind === "pipe" ? cp.t : colIn ? cp.tf : cp.tw
      items.push({ kind: "bc", det, tier: jt.tier, ci: jt.ci, side, sec: G.beam.sec, p: bp, Wg: weldGroup(G.beam.sec, bp, G.conn === "pinned" ? "web" : "all"), tThin: Math.min(mainT(bp), tFace),
        f: (v) => ({ N: v[o + a], Vs: v[o + a + 1], Ms: v[o + a + 2], Vw: v[o + a + 3], Mw: v[o + a + 4], T: 0 }) })
    }
  })
  if (I.fdn !== "pile") M.cols.forEach((_, ci) => items.push({ kind: "bp", det: "base", tier: 0, ci, side: 0, sec: G.col.sec, p: cp, Wg: weldGroup(G.col.sec, cp, "all"), tThin: Math.min(mainT(cp), I.bpT || 20), fillet: true,
    f: (v) => colF(v[5 * ci], v[5 * ci + 1], v[5 * ci + 4], v[5 * ci + 2], v[5 * ci + 3], v[lay.tor + ci] || 0) }))
  items.forEach((it) => {
    const opt = it.kind === "bp" ? { ...wo, type: "fillet", w: I.wSb || 6 } : wo
    it.opt = opt
    lrfd.forEach((c) => { const f = it.f(c.vec), r = weldCheck(it.Wg, f, { ...opt, p: it.p }); if (!it.w || r.ur > it.w.r.ur) it.w = { c, f, r } })
  })
  return { items: items.filter((it) => it.w), wo, dB }
}

// ---------------------------------------------------------------- analisis lengkap: batang, lendutan, base plate / kaki tiang
// o: { I, M, G, lay, combos, pile? ({ pm, ax }) }
export function analyzeSupport(o) {
  const { I, M, G, lay, combos } = o
  const checks = [], warn = []
  const gM = L("Batang baja (LRFD, AISC 360)", "Steel members (LRFD, AISC 360)"), gD = L("Lendutan & drift (layan, ASD)", "Deflection & drift (service, ASD)")
  const gB = L("Base plate & baut angkur (LRFD)", "Base plate & anchor bolts (LRFD)"), gP = L("Kaki tiang pipa tertanam", "Embedded pipe-pile legs")
  const asd = combos.filter((c) => c.kind === "ASD"), lrfd = combos.filter((c) => c.kind === "LRFD")
  const goal = G.kind === "goalpost", Hc = G.H - G.zb, inStrong = G.col.p.kind === "pipe" || G.colAxis !== "y"
  const Kin = !goal ? 2.1 : G.conn === "pinned" ? 2.1 : G.base === "pinned" ? 2.0 : 1.2, Kout = 2.1
  const KLx = (inStrong ? Kin : Kout) * Hc * 1000, KLy = (inStrong ? Kout : Kin) * Hc * 1000
  const capC = memberCap(G.col.sec, G.col.p, I.Fy, { KLx, KLy, Lb: Hc * 1000, Cb: 1, Lv: Hc * 1000 })
  const hasB = M.beams.length > 0, lenOv = goal ? (G.ov || 0) : Math.max(G.aL || 0, G.aR || 0), spanB = goal ? G.S : lenOv
  const capB = hasB ? memberCap(G.beam.sec, G.beam.p, I.Fy, { KLx: Math.max(spanB, 0.3) * 1000, KLy: Math.max(spanB, 0.3) * 1000, Lb: Math.max(spanB, lenOv, 0.3) * 1000, Cb: 1, Lv: Math.max(spanB / 2, 0.3) * 1000 }) : null
  const isPipeC = G.col.p.kind === "pipe", isPipeB = hasB && G.beam.p.kind === "pipe"
  // ---- kolom (LRFD)
  const colRows = []
  let wC = null, wCV = null, wT = null
  lrfd.forEach((c) => M.cols.forEach((col, ci) => {
    const f = memberForces(M, lay, c.vec, "c" + ci), Mout = Math.abs(c.vec[5 * ci + 3]), Vout = Math.abs(c.vec[5 * ci + 2]), Tu = Math.abs(c.vec[lay.tor + ci] || 0)
    const Ms = inStrong ? f.M : Mout, Mw = inStrong ? Mout : f.M
    const B1x = f.Pc > 0 && f.Pc < capC.Pex ? 1 / (1 - f.Pc / capC.Pex) : f.Pc > 0 ? Infinity : 1
    const B1y = f.Pc > 0 && f.Pc < capC.Pey ? 1 / (1 - f.Pc / capC.Pey) : f.Pc > 0 ? Infinity : 1
    let ur
    if (isPipeC) { const Mr = Math.hypot(B1x * Ms, B1y * Mw); ur = f.Pc > 0 ? h1(f.Pc, capC.phiPn, Mr, capC.phiMnx) : h1(f.Pt, capC.phiPt, Mr, capC.phiMnx); if (Tu > 1e-9) ur = (f.Pc > 0 ? f.Pc / capC.phiPn : f.Pt / capC.phiPt) + Mr / capC.phiMnx + (Math.hypot(f.V, Vout) / capC.phiVx + Tu / capC.phiTn) ** 2 }
    else ur = f.Pc > 0 ? h1b(f.Pc, capC.phiPn, B1x * Ms, capC.phiMnx, B1y * Mw, capC.phiMny) : h1b(f.Pt, capC.phiPt, Ms, capC.phiMnx, Mw, capC.phiMny)
    const r = { c, ci, ...f, Mout, Vout, Tu, Ms, Mw, B1x, B1y, ur, Vs: inStrong ? f.V : Vout, Vw: inStrong ? Vout : f.V }
    colRows.push(r)
    if (!wC || ur > wC.ur) wC = r
    const urv = Math.max(r.Vs / capC.phiVx, r.Vw / capC.phiVy)
    if (!wCV || urv > wCV.urv) wCV = { ...r, urv }
    if (Tu > 1e-9 && (!wT || Tu > wT.Tu)) wT = r
  }))
  const cnm = G.col.sec.nm
  if (capC.slenderC) warn.push(L(`Profil kolom ${cnm} memiliki elemen langsing untuk tekan (AISC Tabel B4.1a) — kapasitas tekan E3 perlu direduksi (E7).`, `Column ${cnm} has slender compression elements (AISC Table B4.1a) — E3 capacity must be reduced (E7).`))
  if (wC) checks.push(chk(gM, L(`Kolom ${cnm}: ${isPipeC ? "tekan + lentur resultan" : "tekan + lentur biaksial"} H1-1 (B1, K ${nf(Kin, 1)} bidang / ${nf(Kout, 1)} luar bidang)${isPipeC && wC.Tu > 1e-9 ? " + torsi H3-6" : ""}`, `Column ${cnm}: ${isPipeC ? "compression + resultant flexure" : "compression + biaxial flexure"} H1-1 (B1, K ${nf(Kin, 1)} in-plane / ${nf(Kout, 1)} out-of-plane)${isPipeC && wC.Tu > 1e-9 ? " + torsion H3-6" : ""}`), "AISC 360-16 §H1, H3, Lamp. 8", wC.ur, 1, "", { note: `${wC.c.id}${M.cols.length > 1 ? " · K" + (wC.ci + 1) : ""}`, d: 3 }))
  if (wCV) checks.push(chk(gM, L(`Kolom ${cnm}: geser sumbu kuat / lemah`, `Column ${cnm}: strong / weak axis shear`), "AISC 360-16 §G2, G6", wCV.urv, 1, "", { note: wCV.c.id, d: 3 }))
  if (wT && !isPipeC) checks.push(chk(gM, L(`Torsi kolom profil terbuka Tu = ${nf(wT.Tu, 2)} kN·m dari beban arah Y di lengan (cek terpisah, AISC Design Guide 9)`, `Open-section column torsion Tu = ${nf(wT.Tu, 2)} kN·m from Y loads on the arm (check separately, AISC Design Guide 9)`), "AISC DG 9", wT.Tu, 0, "kN·m", { info: true, d: 2 }))
  if (isPipeC) checks.push(chk(gM, L("Kolom pipa: D/t ≤ 0,45E/Fy", "Pipe column: D/t ≤ 0.45E/Fy"), "AISC 360-16 Tabel B4.1", capC.lam, 0.45 * E / I.Fy, "", { d: 1 }))
  // ---- balok (LRFD)
  const beamRows = []
  let wB = null, wBV = null
  if (hasB) {
    const bnm = G.beam.sec.nm
    lrfd.forEach((c) => {
      let off = lay.my
      M.beams.forEach((b) => {
        const f = memberForces(M, lay, c.vec, "b" + b.tier)
        let My = 0; for (let k = 0; k < b.ids.length; k++) My = Math.max(My, Math.abs(c.vec[off + k]))
        off += b.ids.length
        const ur = isPipeB ? h1(Math.max(f.Pc, f.Pt), f.Pc > 0 ? capB.phiPn : capB.phiPt, Math.hypot(f.M, My), capB.phiMnx) : f.Pc > 0 ? h1b(f.Pc, capB.phiPn, f.M, capB.phiMnx, My, capB.phiMny) : h1b(f.Pt, capB.phiPt, f.M, capB.phiMnx, My, capB.phiMny)
        const r = { c, tier: b.tier, ...f, My, ur, urv: f.V / capB.phiVx }
        beamRows.push(r)
        if (!wB || ur > wB.ur) wB = r
        if (!wBV || r.urv > wBV.urv) wBV = r
      })
    })
    if (wB) checks.push(chk(gM, L(`Balok ${bnm}: lentur kuat (LTB, Lb ${nf(Math.max(spanB, lenOv), 2)} m) + lemah + aksial H1-1`, `Beam ${bnm}: strong flexure (LTB, Lb ${nf(Math.max(spanB, lenOv), 2)} m) + weak + axial H1-1`), "AISC 360-16 §F2, F6, H1", wB.ur, 1, "", { note: `${wB.c.id}${M.beams.length > 1 ? " · T" + wB.tier : ""}`, d: 3 }))
    if (wBV) checks.push(chk(gM, L(`Balok ${bnm}: geser`, `Beam ${bnm}: shear`), "AISC 360-16 §G2", wBV.V, capB.phiVx, "F", { note: wBV.c.id, d: 2 }))
  }
  // ---- lendutan & drift (ASD)
  let dmax = { span: 0, cant: 0, dx: 0, dy: 0 }, dC = {}
  asd.forEach((c) => { const d = serviceDefl(M, lay, c.vec, G); for (const k of Object.keys(dmax)) if (d[k] > dmax[k]) { dmax[k] = d[k]; dC[k] = c.id } })
  const Hd = G.H - Math.max(G.zb, 0)
  if (hasB && goal) checks.push(chk(gD, L(`Lendutan balok bentang ≤ S/${nf(I.limB, 0)}`, `Beam span deflection ≤ S/${nf(I.limB, 0)}`), L("kriteria proyek", "project criteria"), dmax.span, G.S * 1000 / I.limB, "mm", { note: dC.span || "", d: 1 }))
  if (hasB && lenOv > 0) checks.push(chk(gD, L(`Lendutan ujung kantilever / overhang ≤ 2L/${nf(I.limB, 0)}`, `Cantilever / overhang tip deflection ≤ 2L/${nf(I.limB, 0)}`), L("kriteria proyek", "project criteria"), dmax.cant, 2 * lenOv * 1000 / I.limB, "mm", { note: dC.cant || "", d: 1 }))
  checks.push(chk(gD, L(`Drift puncak arah X (bidang rangka) ≤ H/${nf(I.limD, 0)}`, `Top drift X (frame plane) ≤ H/${nf(I.limD, 0)}`), L("kriteria proyek", "project criteria"), dmax.dx, Hd * 1000 / I.limD, "mm", { note: dC.dx || "", d: 1 }))
  checks.push(chk(gD, L(`Drift puncak arah Y (sepanjang pipa, kantilever) ≤ H/${nf(I.limD, 0)}`, `Top drift Y (along pipes, cantilever) ≤ H/${nf(I.limD, 0)}`), L("kriteria proyek", "project criteria"), dmax.dy, Hd * 1000 / I.limD, "mm", { note: dC.dy || "", d: 1 }))
  // ---- las sambungan (LRFD)
  const WD = analyzeWelds(I, M, G, lay, lrfd), gW = L("Las sambungan (LRFD, AISC 360 §J2)", "Welded connections (LRFD, AISC 360 §J2)")
  const DET = { top: L("ujung kolom dilas keliling ke sayap bawah balok / cap plate", "column end welded all round to the beam bottom flange / cap plate"), side: G.conn === "pinned" ? L("badan ujung balok dilas ke muka kolom (geser)", "beam end web welded to the column face (shear)") : L("ujung balok dilas keliling ke muka kolom", "beam end welded all round to the column face"), base: L("kolom dilas keliling ke base plate", "column welded all round to the base plate") }
  const groups = new Map()
  WD.items.forEach((it) => { const k = `${it.kind}|${it.tier}|${it.det}`; if (!groups.has(k) || it.w.r.ur > groups.get(k).w.r.ur) groups.set(k, it) })
  const wTxt = (it) => (it.opt.type === "cjp" ? L("CJP = logam dasar", "CJP = base metal") : `${L("las sudut", "fillet")} w ${nf(it.opt.w, 0)} mm`)
  const minDone = new Set()
  for (const it of groups.values()) {
    const nm = it.kind === "bp" ? L("Las kolom–base plate", "Column–base plate weld") : `${L("Las balok–kolom", "Beam–column weld")}${M.beams.length > 1 ? " " + L("tingkat", "tier") + " " + it.tier : ""}`
    if (it.opt.type === "fillet" && !minDone.has(it.kind + it.opt.w + it.tThin)) {
      minDone.add(it.kind + it.opt.w + it.tThin)
      checks.push(chk(gW, L(`${nm}: ukuran las sudut w ≥ minimum (tebal tertipis ${nf(it.tThin, 1)} mm)`, `${nm}: fillet size w ≥ minimum (thinner part ${nf(it.tThin, 1)} mm)`), "AISC 360-16 Tabel J2.4", it.opt.w, minFillet(it.tThin), "mm", { mode: "ge", d: 0 }))
    }
    checks.push(chk(gW, L(`${nm} — ${DET[it.det]} (${wTxt(it)}${it.opt.type === "cjp" ? "" : ", metode elastis"})`, `${nm} — ${DET[it.det]} (${wTxt(it)}${it.opt.type === "cjp" ? "" : ", elastic method"})`), it.opt.type === "cjp" ? "AISC 360-16 Tabel J2.5" : "AISC 360-16 §J2.4, J4.2", it.w.r.ur, 1, "", { note: `${it.w.c.id}${M.cols.length > 1 ? " · K" + (it.ci + 1) : ""}`, d: 3 }))
  }
  const wW = WD.items.reduce((a, b) => (!a || b.w.r.ur > a.w.r.ur ? b : a), null)
  const res = { checks, warn, capC, capB, Kin, Kout, colRows, beamRows, wC, wCV, wB, wBV, wT, dmax, dC, Hc, welds: WD, weldGroups: [...groups.values()], wW, DET }
  // ---- base plate & baut angkur (kolom di atas pedestal)
  if (I.fdn !== "pile") {
    let w = null
    lrfd.forEach((c) => M.cols.forEach((_, ci) => { const v = c.vec.slice(5 * ci, 5 * ci + 5), b = basePlate(o.bp, G.col.p, G.colAxis, v); const sc = Math.max(b.ac.inter, b.fp / b.fpMax, b.tReq / o.bp.t); if (!w || sc > w.sc) w = { b, c, ci, sc } }))
    if (w) {
      const b = w.b, nt = `${w.c.id}${M.cols.length > 1 ? " · K" + (w.ci + 1) : ""}`, bp = o.bp, ag = ANCHOR[bp.bg] ? ANCHOR[bp.bg].nm : bp.bg
      checks.push(chk(gB, L(`Tarik baja baut ${bp.nb}×M${bp.bd} ${ag}`, `Bolt steel tension ${bp.nb}×M${bp.bd} ${ag}`), "ACI 318 §17.6.1 (SNI 2847 §17.4.1)", b.Tu, b.ac.phiNsa, "F", { note: nt, d: 2 }))
      checks.push(chk(gB, L("Cabut (pullout) kepala/mur baut", "Head/nut pull-out"), "ACI 318 §17.6.3", b.Tu, b.ac.phiNpn, "F", { note: nt, d: 2 }))
      checks.push(chk(gB, L("Geser baja baut (dengan grout, ×0,8)", "Bolt steel shear (with grout, ×0.8)"), "ACI 318 §17.7.1", b.Vu, b.ac.phiVsa, "F", { note: nt, d: 2 }))
      checks.push(chk(gB, L("Interaksi tarik–geser baut (ζ = 5/3)", "Bolt tension–shear interaction (ζ = 5/3)"), "ACI 318 R17.8", b.ac.inter, 1, "", { note: nt, d: 3 }))
      checks.push(chk(gB, L("Tumpu beton di bawah base plate fp ≤ φ0,85fc'√(A2/A1)", "Concrete bearing under base plate fp ≤ φ0.85fc'√(A2/A1)"), "AISC 360-16 §J8 / DG1", b.fp, b.fpMax, "MPa", { note: nt, d: 2 }))
      checks.push(chk(gB, L("Tebal base plate ≥ perlu (kantilever tumpu & tarik baut)", "Base plate thickness ≥ required (bearing cantilever & bolt tension)"), "AISC Design Guide 1", bp.t, b.tReq, "mm", { mode: "ge", note: nt, d: 1 }))
      const ex = (I.pbx * 1000 - bp.gX) / 2, ey = (I.pby * 1000 - bp.gY) / 2
      checks.push(chk(gB, L("Jarak tepi baut ke sisi pedestal ≥ max(4d, 100 mm)", "Bolt edge distance to pedestal face ≥ max(4d, 100 mm)"), "PIP STE05121 / ACI 318 §17.9", Math.min(ex, ey), Math.max(4 * bp.bd, 100), "mm", { mode: "ge", d: 0 }))
      checks.push(chk(gB, L("Pedestal ≥ base plate + 100 mm (50 mm tiap sisi)", "Pedestal ≥ base plate + 100 mm (50 mm each side)"), L("praktik", "practice"), Math.min(I.pbx * 1000 - bp.X, I.pby * 1000 - bp.Y), 100, "mm", { mode: "ge", d: 0 }))
      checks.push(chk(gB, L("Panjang tanam hef ≥ 12d dan ≤ hp + t − 75 mm", "Embedment hef ≥ 12d and ≤ hp + t − 75 mm"), L("praktik PIP", "PIP practice"), I.hef, 12 * bp.bd, "mm", { mode: "ge", d: 0, ok: I.hef >= 12 * bp.bd && I.hef <= (I.php + I.t) * 1000 - 75 }))
      res.bpW = w
    }
  } else if (o.pile) {
    // ---- kaki tiang pipa tertanam (tiap kolom): aksial, lateral Broms e = M/H, defleksi & rotasi muka tanah (Winkler), lentur di bawah tanah
    const { pm, ax } = o.pile, Qac = ax.Qc / I.fsC, Qat = ax.Qt / I.fsT
    const rowsP = []
    asd.forEach((c) => M.cols.forEach((_, ci) => {
      const v = c.vec.slice(5 * ci, 5 * ci + 5), Hh = Math.hypot(v[1], v[2]), Mm = Math.hypot(v[3], v[4]), e = Hh > 1e-9 ? Mm / Hh : 200
      const rp = pm.resp(Hh, Mm), b = pm.broms(e), fac = c.temp ? (I.tempFac ?? 1) : 1
      rowsP.push({ c, ci, P: v[0], H: Hh, M: Mm, e, y: rp.y * 1000, th: rp.th * 180 / Math.PI, Hu: b.free, Ha: b.free / I.fsL, fac })
    }))
    const worst = (f) => rowsP.reduce((a, r) => (!a || f(r) > f(a) ? r : a), null)
    const wPc = worst((r) => r.P / r.fac), wPt = worst((r) => -r.P / r.fac), wL = worst((r) => r.H / (r.Ha * r.fac)), wY = worst((r) => r.y), wR = worst((r) => r.th)
    const nt = (r) => `${r.c.id}${M.cols.length > 1 ? " · K" + (r.ci + 1) : ""}`
    checks.push(chk(gP, L("Tekan aksial kaki tiang ≤ Qa tekan", "Leg axial compression ≤ Qa compression"), "SNI 8460:2017 / API RP 2GEO", wPc.P, Qac * wPc.fac, "F", { note: nt(wPc), d: 1 }))
    if (wPt.P < 0) checks.push(chk(gP, L("Tarik (cabut) kaki tiang ≤ Qa tarik", "Leg uplift ≤ Qa tension"), "SNI 8460:2017", -wPt.P, Qat * wPt.fac, "F", { note: nt(wPt), d: 1 }))
    checks.push(chk(gP, L(`Lateral muka tanah ≤ Hu/FS (Broms kepala bebas, e = M/H = ${wL.e >= 199 ? "∞" : nf(wL.e, 2) + " m"})`, `Ground-line lateral ≤ Hu/FS (Broms free head, e = M/H = ${wL.e >= 199 ? "∞" : nf(wL.e, 2) + " m"})`), "Broms (1964)", wL.H, wL.Ha * wL.fac, "F", { note: nt(wL), d: 2 }))
    checks.push(chk(gP, L("Defleksi kaki tiang di muka tanah", "Leg deflection at ground line"), L("kriteria proyek", "project criteria"), wY.y, I.yAllow, "mm", { note: nt(wY), d: 1 }))
    checks.push(chk(gP, L("Rotasi kaki tiang di muka tanah", "Leg rotation at ground line"), L("kriteria proyek", "project criteria"), wR.th, I.thAllow, "°", { note: nt(wR), d: 3 }))
    let wS = null
    lrfd.forEach((c) => M.cols.forEach((_, ci) => {
      const v = c.vec.slice(5 * ci, 5 * ci + 5), Hh = Math.hypot(v[1], v[2]), Mm = Math.hypot(v[3], v[4]), rp = pm.resp(Hh, Mm)
      let mz = 0; rp.Mz.forEach((x, i) => { if (pm.uH.z[i] >= 0 && Math.abs(x) > mz) mz = Math.abs(x) })
      const ur = v[0] >= 0 ? h1(v[0], pm.sec.phiPn, Math.max(mz, Mm), pm.sec.phiMn) : h1(-v[0], pm.sec.phiPt, Math.max(mz, Mm), pm.sec.phiMn)
      if (!wS || ur > wS.ur) wS = { c, ci, ur, Mb: mz, Mg: Mm, Mz: rp.Mz }
    }))
    if (wS) checks.push(chk(gP, L("Kaki tiang di bawah tanah: H1-1 dengan momen maks Winkler", "Leg below ground: H1-1 with max Winkler moment"), "AISC 360-16 §H1", wS.ur, 1, "", { note: nt(wS), d: 3 }))
    Object.assign(res, { pileRows: rowsP, Qac, Qat, wPc, wPt, wL, wY, wR, wS })
  }
  return res
}
