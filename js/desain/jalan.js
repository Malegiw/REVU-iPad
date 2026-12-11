// Jalan akses & perkerasan (fungsi murni). Satuan masukan: kN, mm, MPa, %; persamaan AASHTO 1993 bekerja dalam psi / inci.
// Lalu lintas: angka ekivalen sumbu (pangkat 4) terhadap beban sumbu standar Bina Marga (Pd T-05-2005-B / MDP 2017):
//   STRT 5,40 t · STRG 8,16 t · STdRG 13,76 t · STrRG 18,45 t.
// W18 = Σ(LHR·VDF) · 365 · DD · DL · ((1 + i)^n − 1)/i.
// Lentur: AASHTO 1993 persamaan SN + desain berlapis (SN1 di atas pondasi atas, SN2 di atas pondasi bawah, SN3 di atas tanah dasar).
// Kaku: AASHTO 1993 persamaan tebal pelat D (JPCP), k dari CBR (korelasi grafik PCA) atau manual.
// Kerikil (tanpa penutup): persamaan CBR Corps of Engineers t = (0,23·log C + 0,15)·√(P/(8,1·CBR) − A/π) (t inci, P lb, A in²).

export const G0 = 9.80665
export const STD = { STRT: 5.4 * G0, STRG: 8.16 * G0, STdRG: 13.76 * G0, STrRG: 18.45 * G0 }    // kN
export const PSI = 145.0377, IN = 25.4, LB = 224.809                                              // MPa→psi, mm/in, kN→lb
export const lef = (type, P) => (STD[type] && P > 0 ? (P / STD[type]) ** 4 : 0)
const lg = Math.log10

// ZR dari keandalan R (%) — AASHTO 1993 Tabel 4.1 (interpolasi linear)
const ZT = [[50, 0], [60, -0.253], [70, -0.524], [75, -0.674], [80, -0.841], [85, -1.037], [90, -1.282], [91, -1.34], [92, -1.405], [93, -1.476], [94, -1.555], [95, -1.645], [96, -1.751], [97, -1.881], [98, -2.054], [99, -2.327], [99.9, -3.09]]
export function zr(R) {
  if (R <= ZT[0][0]) return 0
  for (let k = 1; k < ZT.length; k++) if (R <= ZT[k][0]) { const [r0, z0] = ZT[k - 1], [r1, z1] = ZT[k]; return z0 + (z1 - z0) * (R - r0) / (r1 - r0) }
  return ZT[ZT.length - 1][1]
}

// ---------------------------------------------------------------- lalu lintas
// veh: [{ id, adt, ax: [[type, P kN], …] }]
export function traffic(veh, o) {
  const i = o.i / 100, n = o.n, Rg = i > 1e-9 ? ((1 + i) ** n - 1) / i : n
  const rows = veh.map((v) => { const vdf = v.ax.reduce((a, [t, P]) => a + lef(t, P), 0); return { ...v, vdf, esd: v.adt * vdf } })
  const day = rows.reduce((a, r) => a + r.esd, 0), f = 365 * o.DD * o.DL
  const W18 = day * f * Rg
  const years = Array.from({ length: Math.max(1, Math.round(n)) + 1 }, (_, y) => [y, day * f * (i > 1e-9 ? ((1 + i) ** y - 1) / i : y)])
  return { rows, day, Rg, W18, years }
}

// ---------------------------------------------------------------- AASHTO 1993 lentur
export function logW18flex(SN, ZR, S0, dPSI, MR) {
  return ZR * S0 + 9.36 * lg(SN + 1) - 0.2 + lg(dPSI / 2.7) / (0.4 + 1094 / (SN + 1) ** 5.19) + 2.32 * lg(MR) - 8.07
}
export function snReq(W18, ZR, S0, dPSI, MR) {
  const t = lg(Math.max(W18, 1))
  let lo = 0.01, hi = 25
  if (logW18flex(lo, ZR, S0, dPSI, MR) >= t) return lo
  for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2; if (logW18flex(m, ZR, S0, dPSI, MR) < t) lo = m; else hi = m }
  return (lo + hi) / 2
}
export const E2of = (a2) => 10 ** ((a2 + 0.977) / 0.249)              // psi, AASHTO pondasi atas granular
export const E3of = (a3) => 10 ** ((a3 + 0.839) / 0.227)              // psi, AASHTO pondasi bawah granular
export const mrOf = (cbr) => 1500 * cbr                                // psi, AASHTO (Heukelom & Klomp)
// tebal minimum AASHTO 1993 (beton aspal, pondasi agregat) menurut W18 — mm
export function minFlex(W18) {
  const T = [[5e4, 25, 100], [1.5e5, 50, 100], [5e5, 65, 100], [2e6, 75, 150], [7e6, 90, 150], [Infinity, 100, 150]]
  const r = T.find((x) => W18 <= x[0]); return { ac: r[1], base: r[2] }
}
const up = (v, s) => Math.ceil(v / s - 1e-9) * s

// I: { W18, R, S0, p0, pt, cbr, a1, a2, a3, m2, m3, man, D1, D2, D3 (mm) }
export function flexDesign(I) {
  const ZR = zr(I.R), dPSI = I.p0 - I.pt, MR = mrOf(I.cbr), E2 = E2of(I.a2), E3 = E3of(I.a3)
  const SN3 = snReq(I.W18, ZR, I.S0, dPSI, MR), SN1 = snReq(I.W18, ZR, I.S0, dPSI, E2), SN2 = E3 > MR ? snReq(I.W18, ZR, I.S0, dPSI, E3) : SN3
  const mn = minFlex(I.W18)
  let D1, D2, D3
  if (I.man) { D1 = I.D1; D2 = I.D2; D3 = I.D3 }
  else {
    D1 = Math.max(mn.ac, up(SN1 / I.a1 * IN, 10))
    const s1 = I.a1 * D1 / IN
    D2 = Math.max(mn.base, up(Math.max(0, SN2 - s1) / (I.a2 * I.m2) * IN, 50))
    const s2 = I.a2 * I.m2 * D2 / IN, r3 = SN3 - s1 - s2
    D3 = r3 > 1e-9 ? Math.max(100, up(r3 / (I.a3 * I.m3) * IN, 50)) : 0
  }
  const sn1 = I.a1 * D1 / IN, sn2 = I.a2 * I.m2 * D2 / IN, sn3 = I.a3 * I.m3 * D3 / IN
  return { ZR, dPSI, MR, E2, E3, SN1, SN2, SN3, mn, D1, D2, D3, sn1, sn2, sn3, SNp: sn1 + sn2 + sn3, Dt: D1 + D2 + D3 }
}

// ---------------------------------------------------------------- AASHTO 1993 kaku
export function logW18rigid(D, ZR, S0, dPSI, pt, Sc, Cd, J, Ec, k) {
  const a = D ** 0.75, den = 215.63 * J * (a - 18.42 / (Ec / k) ** 0.25)
  if (den <= 0) return -Infinity
  return ZR * S0 + 7.35 * lg(D + 1) - 0.06 + lg(dPSI / 3) / (1 + 1.624e7 / (D + 1) ** 8.46) + (4.22 - 0.32 * pt) * lg(Sc * Cd * (a - 1.132) / den)
}
export function dReq(W18, ZR, S0, dPSI, pt, Sc, Cd, J, Ec, k) {
  const t = lg(Math.max(W18, 1))
  let lo = 3, hi = 30
  for (let k2 = 0; k2 < 80; k2++) { const m = (lo + hi) / 2; if (logW18rigid(m, ZR, S0, dPSI, pt, Sc, Cd, J, Ec, k) < t) lo = m; else hi = m }
  return (lo + hi) / 2
}
// k (MPa/m) dari CBR tanah dasar — korelasi yang mengikuti grafik PCA
export const kOfCbr = (cbr) => (cbr <= 10 ? 2.55 + 52.5 * lg(Math.max(cbr, 1)) : 46 + 9.08 * lg(cbr) ** 4.34)
export const PCI = 3.6839                                              // MPa/m → pci
const DOW = [25, 32, 38]
// I: { W18, R, S0, p0, pt, cbr, kMode, k, fc, Sc (MPa), J, Cd, man, D (mm), Ljt (m), wl (m) }
export function rigidDesign(I) {
  const ZR = zr(I.R), dPSI = I.p0 - I.pt, k = I.kMode === "man" ? I.k : kOfCbr(I.cbr), kp = k * PCI
  const Ec = 57000 * Math.sqrt(I.fc * PSI), Sc = I.Sc * PSI
  const Din = dReq(I.W18, ZR, I.S0, dPSI, I.pt, Sc, I.Cd, I.J, Ec, kp)
  const D = I.man ? I.D : Math.max(150, up(Din * IN, 10))
  const dd = DOW.find((d) => d >= D / 8) || 38
  const Lmax = Math.min(24 * D / 1000, 4.5)
  return { ZR, dPSI, k, kp, Ec, Sc, Din, Dreq: Din * IN, D, dowel: { d: dd, L: 450, s: 300 }, tie: { d: 16, L: 700, s: 750 }, Lmax, ar: I.Ljt / I.wl }
}

// ---------------------------------------------------------------- jalan kerikil (metode CBR)
export function cbrThick(C, P, p, cbr) {
  const Plb = P * LB, ppsi = p / 1000 * PSI, A = Plb / ppsi, arg = Plb / (8.1 * cbr) - A / Math.PI
  return arg > 0 ? (0.23 * lg(Math.max(C, 1)) + 0.15) * Math.sqrt(arg) * IN : 0
}
// I: { W18, P (kN, satu roda/roda ganda), p (kPa), cbr, cbrSb, cbrWc, man, Twc, Tsb (mm) }
export function gravelDesign(I) {
  const Ttot = cbrThick(I.W18, I.P, I.p, I.cbr), Twr = cbrThick(I.W18, I.P, I.p, I.cbrSb)
  let Twc, Tsb
  if (I.man) { Twc = I.Twc; Tsb = I.Tsb }
  else { Twc = Math.max(150, up(Twr, 50)); Tsb = Math.max(0, up(Ttot - Twc, 50)) }
  return { Ttot, Twr, Twc, Tsb, Tp: Twc + Tsb, A: I.P * LB / (I.p / 1000 * PSI) }
}
