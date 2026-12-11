// Mesin hitung beban angin (fungsi murni) — ASCE 7-22 (bawaan) atau SNI 1727:2020 (= ASCE 7-16), Bab 26–29, ditambah praktik
// PIP STC01015 untuk rak pipa dan bejana. Semua satuan SI: m, kN, kPa. Tekanan velositas qd = qz × faktor Kd sesuai edisi
// (ASCE 7-16: Kd di dalam qz; ASCE 7-22: Kd dikalikan pada persamaan gaya/tekanan) — lihat core.js qz() dan kdF().
import { qz, kdF, interp } from "./core.js"
import { cpRoofWW, cpRoofLW, cpLee, cpPar } from "./gedung.js"

const sum = (a) => a.reduce((x, y) => x + y, 0)
// q termasuk Kd (kPa) di elevasi z dari muka tanah
export const qd = (w, z) => qz(w.V, z, w) * kdF(w)

// ---------------------------------------------------------------- Kd (Tabel 26.6-1) & Cf (Gambar 29.4-1, 29.4-2)
export const KD = { bld: 0.85, sq: 0.9, hex: 0.95, round: 1.0, sign: 0.85, open: 0.85, rack: 0.85 }
const CFR = { sq: [1.3, 1.4, 2.0], hex: [1.0, 1.2, 1.4], rs: [0.5, 0.6, 0.7], rr: [0.7, 0.8, 0.9], rv: [0.8, 1.0, 1.2], rl: [0.7, 0.8, 1.2] }
// shape "round": D√qz > 5,3 (D m, qz N/m²) memakai baris permukaan (s halus, r kasar D′/D 0,02, v sangat kasar 0,08); selain itu baris "semua permukaan"
export function cfFig(shape, hD, D = 1, q = 1, sf = "s") {
  let k = shape
  if (shape === "round") k = D * Math.sqrt(q * 1000) > 5.3 ? ({ r: "rr", v: "rv" }[sf] || "rs") : "rl"
  return { Cf: interp([1, 7, 25], CFR[k] || CFR.sq, Math.max(hD, 1)), k, Dq: D * Math.sqrt(q * 1000) }
}
// rangka terbuka satu bidang, batang bersisi datar (Gambar 29.4-2): ε = luas padat / luas bruto
export const cfOpen = (eps) => (eps < 0.1 ? 2.0 : eps < 0.3 ? 1.8 : 1.6)

// ---------------------------------------------------------------- faktor efek tiupan (§26.11): kaku 0,85 atau fleksibel Gf (n1 < 1 Hz)
// Tabel 26.11-1: ᾱ, b̄, c, ℓ (m), ε̄, zmin (m)
const GC = { B: [1 / 4.0, 0.45, 0.30, 97.54, 1 / 3.0, 9.14], C: [1 / 6.5, 0.65, 0.20, 152.4, 1 / 5.0, 4.57], D: [1 / 9.0, 0.80, 0.15, 198.12, 1 / 8.0, 2.13] }
export const meanV = (exp, V, z) => { const [ab, bb] = GC[exp] || GC.C; return bb * Math.pow(z / 10, ab) * V }
// o: { exp, V, h (tinggi struktur dari tanah), B (lebar ⟂ angin), Ld (panjang searah angin), n1 (Hz, 0 = tidak dihitung), beta }
export function gust(o) {
  const [ab, bb, c, l, eb, zmin] = GC[o.exp] || GC.C
  const zb = Math.max(0.6 * o.h, zmin), Iz = c * Math.pow(10 / zb, 1 / 6), Lz = l * Math.pow(zb / 10, eb)
  const Q = Math.sqrt(1 / (1 + 0.63 * Math.pow((o.B + o.h) / Lz, 0.63))), gQ = 3.4, gv = 3.4
  const Gr = 0.925 * (1 + 1.7 * gQ * Iz * Q) / (1 + 1.7 * gv * Iz)
  const r = { zb, Iz, Lz, Q, Gr, gQ, gv, flex: false, G: 0.85 }
  if (o.n1 > 0) {
    const Vz = bb * Math.pow(zb / 10, ab) * o.V, N1 = o.n1 * Lz / Vz, Rn = 7.47 * N1 / Math.pow(1 + 10.3 * N1, 5 / 3)
    const Rl = (e) => (e > 1e-6 ? 1 / e - (1 - Math.exp(-2 * e)) / (2 * e * e) : 1)
    const Rh = Rl(4.6 * o.n1 * o.h / Vz), RB = Rl(4.6 * o.n1 * o.B / Vz), RL = Rl(15.4 * o.n1 * o.Ld / Vz)
    const R = Math.sqrt(Rn * Rh * RB * (0.53 + 0.47 * RL) / o.beta)
    const lg = Math.sqrt(2 * Math.log(3600 * o.n1)), gR = lg + 0.577 / lg
    const Gf = 0.925 * (1 + 1.7 * Iz * Math.sqrt(gQ * gQ * Q * Q + gR * gR * R * R)) / (1 + 1.7 * gv * Iz)
    Object.assign(r, { n1: o.n1, beta: o.beta, Vz, N1, Rn, Rh, RB, RL, R, gR, Gf, flex: o.n1 < 1, G: o.n1 < 1 ? Gf : 0.85 })
  }
  return r
}

// ---------------------------------------------------------------- gedung tertutup / tertutup sebagian — SPGAU prosedur arah (Bab 27, Gambar 27.3-1)
// I: { Bx, By (m), lv [tinggi tingkat, m], roof "flat" | "gable" (bubungan sejajar X), th (°), encl "c" | "p" }; w: konteks angin (G di w.G)
export function bldWind(I, w) {
  const lv = I.lv.filter((x) => x > 0), He = sum(lv), gab = I.roof === "gable", th = gab ? I.th : 0
  const rise = gab ? I.By / 2 * Math.tan(th * Math.PI / 180) : 0, h = th >= 10 ? He + rise / 2 : He
  const G = w.G ?? 0.85, gcpi = I.encl === "p" ? 0.55 : 0.18, qh = qd(w, h)
  const zs = lv.reduce((a, x) => (a.push((a.length ? a[a.length - 1] : 0) + x), a), [])
  const band = (za, zb, B) => { let F = 0, M = 0; const n = Math.max(2, Math.ceil((zb - za) / 0.25)), dz = (zb - za) / n; for (let i = 0; i < n; i++) { const z = za + (i + 0.5) * dz, f = qd(w, z) * G * 0.8 * B * dz; F += f; M += f * z } return { F, M } }
  const dirs = [{ id: "Y", B: I.Bx, Lw: I.By, perp: gab }, { id: "X", B: I.By, Lw: I.Bx, perp: false }].map((d) => {
    const LB = d.Lw / d.B, Cl = cpLee(LB), pLee = qh * G * Cl, pSide = qh * G * -0.7, hL = h / d.Lw
    // gaya tingkat: pita tributari setengah tinggi tingkat di bawah & di atas; pita dasar langsung ke pondasi
    const lev = [], g0 = band(0, zs[0] / 2, d.B)
    const ground = { F: g0.F + Math.abs(pLee) * d.B * zs[0] / 2, z: zs[0] / 4 }
    zs.forEach((z, i) => {
      const za = (z + (i ? zs[i - 1] : 0)) / 2, zb = i < zs.length - 1 ? (z + zs[i + 1]) / 2 : He
      const ww = band(za, zb, d.B), lw = Math.abs(pLee) * d.B * (zb - za)
      lev.push({ i, z, za, zb, Fw: ww.F, Fl: lw, F: ww.F + lw, qz: qd(w, z), pw: qd(w, z) * G * 0.8 })
    })
    // atap: angin ⟂ bubungan (θ ≥ 10°) → Cp sisi angin datang (dua nilai) & sisi belakang; selain itu zona menurut jarak dari tepi
    const roof = []
    let Fr = 0, Fh = 0
    if (d.perp && th >= 10) {
      const cw = cpRoofWW(th, hL), cl = cpRoofLW(th, hL), Ah = d.B * I.By / 2
      roof.push({ nm: "ww", Cp: cw.neg, Cp2: cw.pos, A: Ah }, { nm: "lw", Cp: cl, A: Ah })
      Fh = Math.max(cw.neg - cl, cw.pos - cl) * qh * G * d.B * rise
    } else {
      const cuts = [0, h / 2, h, 2 * h, Infinity].map((x) => Math.min(x, d.Lw)).filter((x, i, a) => i === 0 || x > a[i - 1] + 1e-9)
      for (let i = 0; i < cuts.length - 1; i++) { const x = (cuts[i] + cuts[i + 1]) / 2; roof.push({ nm: "z", x0: cuts[i], x1: cuts[i + 1], Cp: cpPar(x, h, hL, false), Cp2: -0.18, A: d.B * (cuts[i + 1] - cuts[i]) }) }
    }
    roof.forEach((r) => { r.pPos = qh * G * r.Cp - qh * gcpi; r.pNeg = qh * G * r.Cp + qh * gcpi; Fr += -r.pPos * r.A })
    const V = ground.F + sum(lev.map((l) => l.F)) + Fh
    const M = ground.F * ground.z + sum(lev.map((l) => l.F * l.z)) + Fh * (He + rise / 2)
    const projRoof = d.perp ? d.B * rise : d.B * rise / 2
    const Vmin = 0.77 * d.B * He + 0.38 * projRoof, Mmin = 0.77 * d.B * He * He / 2 + 0.38 * projRoof * (He + rise / 3)
    return { ...d, LB, hL, Cl, pLee, pSide, lev, ground, roof, Fh, V, M, U: Fr, Vmin, Mmin, Vd: Math.max(V, Vmin), MT: 0.75 * V * 0.15 * d.B, minGov: Vmin > V }
  })
  return { He, rise, h, th, G, gcpi, qh, zs, dirs, w }
}

// ---------------------------------------------------------------- cerobong / bejana tegak / kolom proses (silinder bertingkat)
// I: { z0 (elev. dasar dari tanah), segs [{ id, D (m, luar shell), H (m), t (mm), sf }] dari bawah, tins (mm), dAdd (m), plats [{ id, z, A }],
//      Wop (kN), gMode "r" | "n" | "e", n1, beta, kSvc, Cfp }
export function stackN1(segs, Wop) {
  const Ht = sum(segs.map((s) => s.H)), m = Wop / 9.81 / Ht, E = 200e6
  let num = 0, den = 0, z = 0
  for (const s of segs) {
    const I = Math.PI / 8 * s.D ** 3 * s.t / 1000, n = Math.max(2, Math.ceil(s.H / 0.25)), dz = s.H / n
    for (let i = 0; i < n; i++) { const x = z + (i + 0.5) * dz, c = Math.PI / (2 * Ht), psi = 1 - Math.cos(c * x), d2 = c * c * Math.cos(c * x); num += E * I * d2 * d2 * dz; den += m * psi * psi * dz }
    z += s.H
  }
  // Rayleigh (bentuk 1 − cos) dikalibrasi ke kantilever seragam eksak 0,5596·√(EI/mH⁴)
  return 0.9597 * Math.sqrt(num / den) / (2 * Math.PI)
}
export function stackWind(I, w) {
  const segs = I.segs.filter((s) => s.H > 0 && s.D > 0)
  const Ht = sum(segs.map((s) => s.H)), hTot = I.z0 + Ht, ti = (I.tins || 0) / 1000
  const De = (s) => s.D + 2 * ti
  const Davg = sum(segs.map((s) => De(s) * s.H)) / Ht, hD = Ht / Davg
  const n1 = I.gMode === "e" ? stackN1(segs, I.Wop) : I.gMode === "n" ? I.n1 : 0
  const gs = gust({ exp: w.exp, V: w.V, h: hTot, B: Davg, Ld: Davg, n1, beta: I.beta })
  const G = gs.G, strips = [], segR = []
  let zb = 0
  for (const s of segs) {
    const n = Math.max(2, Math.ceil(s.H / 0.5)), dz = s.H / n, qm = qd(w, I.z0 + zb + s.H / 2), cf = cfFig("round", hD, De(s), qm, s.sf)
    let F = 0
    for (let i = 0; i < n; i++) { const z = zb + (i + 0.5) * dz, q = qd(w, I.z0 + z), f = q * G * cf.Cf * (De(s) + I.dAdd) * dz; strips.push({ z, dz, f, wl: f / dz, q, seg: s.id }); F += f }
    segR.push({ ...s, De: De(s), z0: zb, z1: zb + s.H, q: qm, Cf: cf.Cf, k: cf.k, Dq: cf.Dq, F })
    zb += s.H
  }
  const plats = (I.plats || []).filter((p) => p.A > 0).map((p) => { const zr = Math.min(Math.max(p.z - I.z0, 0), Ht), q = qd(w, I.z0 + zr); return { ...p, zr, q, F: q * G * I.Cfp * p.A } })
  const VM = (x) => { let V = 0, M = 0; for (const s of strips) if (s.z > x) { V += s.f; M += s.f * (s.z - x) } for (const p of plats) if (p.zr > x) { V += p.F; M += p.F * (p.zr - x) } return { V, M } }
  segR.forEach((s) => Object.assign(s, (({ V, M }) => ({ Vb: V, Mb: M }))(VM(s.z0 - 1e-9))))
  const base = VM(-1e-9)
  // diagram V & M sepanjang tinggi
  const nD = 60, diag = Array.from({ length: nD + 1 }, (_, i) => { const x = Ht * i / nD; return { x, ...VM(x - 1e-9) } })
  // defleksi puncak layan (EI shell, jepit di dasar): kSvc·M / EI diintegrasi dua kali
  const EIat = (x) => { let z = 0; for (const s of segs) { if (x <= z + s.H + 1e-9) return 200e6 * Math.PI / 8 * s.D ** 3 * s.t / 1000; z += s.H } const s = segs[segs.length - 1]; return 200e6 * Math.PI / 8 * s.D ** 3 * s.t / 1000 }
  const nI = 200, dx = Ht / nI
  let th = 0, dl = 0
  for (let i = 0; i < nI; i++) { const x = (i + 0.5) * dx, k = I.kSvc * VM(x).M / EIat(x); dl += th * dx + k * dx * dx / 2; th += k * dx }
  // pusaran (vortex): Vcr = n1·D/St, St = 0,2, dibanding kecepatan rata-rata per jam di puncak
  const Dtop = segR[segR.length - 1].De, vort = n1 > 0 ? { St: 0.2, Vcr: n1 * Dtop / 0.2, Vtop: meanV(w.exp, w.V, hTot) } : null
  return { segs: segR, strips, plats, Ht, hTot, Davg, hD, n1, gs, G, V: base.V, M: base.M, Mg: base.M + base.V * I.z0, diag, defl: dl, dLim: Ht / 200, vort }
}

// ---------------------------------------------------------------- rak pipa per bent (PIP STC01015 / ASCE 7 §29.4)
// I: { W (lebar rak), S (jarak bent), tiers [{ id, z, D (pipa terbesar + isolasi, m), tr (tinggi baki kabel, m) }], bc, db, ds (m), Cfp, Cft, Cfs }
export function rackWind(I, w) {
  const G = w.G ?? 0.85, tiers = [...I.tiers].filter((t) => t.z > 0).sort((a, b) => a.z - b.z), htop = tiers.length ? tiers[tiers.length - 1].z : 0
  const rows = tiers.map((t) => {
    const zp = t.z + t.D / 2, zt = t.z + (t.D > 0 ? t.D : 0) + t.tr / 2
    const Fp = t.D > 0 ? qd(w, zp) * G * I.Cfp * (t.D + 0.1 * I.W) * I.S : 0
    const Ft = t.tr > 0 ? qd(w, zt) * G * I.Cft * t.tr * I.S : 0
    const Fs = I.ds > 0 ? 2 * qd(w, t.z) * G * I.Cfs * I.ds * I.S : 0
    const FL = I.db > 0 ? qd(w, t.z) * G * I.Cfs * I.db * I.W : 0
    return { ...t, zp, zt, qp: qd(w, zp), Fp, Ft, Fs, F: Fp + Ft + Fs, M: Fp * zp + Ft * zt + Fs * t.z, FL, wl: (Fp + Ft + Fs) / I.S }
  })
  // kolom (2 per bent, tanpa pelindung): beban merata w(z) tiap kolom
  const n = Math.max(4, Math.ceil(htop / 0.25)), dz = htop / n
  let Fc = 0, Mc = 0, FcL = 0
  const colW = []
  for (let i = 0; i < n; i++) { const z = (i + 0.5) * dz, f = qd(w, z) * G * I.Cfs * I.bc * dz; Fc += 2 * f; Mc += 2 * f * z; FcL += 2 * f; colW.push({ z, wl: f / dz }) }
  const V = sum(rows.map((r) => r.F)) + Fc, M = sum(rows.map((r) => r.M)) + Mc, VL = sum(rows.map((r) => r.FL)) + FcL
  return { rows, htop, G, Fc, Mc, colW, V, M, VL, Vcol: V / 2, wTop: colW.length ? colW[colW.length - 1].wl : 0 }
}

// ---------------------------------------------------------------- daftar peralatan & struktur lain (§29.4)
// baris: { id, sh "cv" silinder tegak | "ch" silinder datar | "box" kotak | "lat" rangka terbuka, sf, B (D atau lebar ⟂ angin), H, L (panjang), z0, eps }
export const kdOf = (sh) => (sh === "box" ? KD.sq : sh === "lat" ? KD.open : KD.round)
export function equipWind(r, w) {
  const G = w.G ?? 0.85, strip = (z0, H, f) => { let F = 0, M = 0; const n = Math.max(2, Math.ceil(H / 0.5)), dz = H / n; for (let i = 0; i < n; i++) { const z = z0 + (i + 0.5) * dz, v = qd(w, z) * G * f(z) * dz; F += v; M += v * z } return { F, Mg: M, zc: F > 0 ? M / F : z0 + H / 2 } }
  let o
  if (r.sh === "ch") {
    const D = r.B, zc = r.z0 + D / 2, q = qd(w, zc), cf = cfFig("round", r.L / D, D, q, r.sf), Af = D * r.L
    const FT = q * G * cf.Cf * Af, FL = q * G * 0.5 * Math.PI * D * D / 4
    o = { Cf: cf.Cf, k: cf.k, CfL: 0.5, Af, AfL: Math.PI * D * D / 4, zc, q, FT, FL, Mg: FT * zc, Hgt: D }
  } else if (r.sh === "box") {
    const cf = cfFig("sq", r.H / r.B), cfL = cfFig("sq", r.H / Math.max(r.L, 1e-3))
    const t = strip(r.z0, r.H, () => cf.Cf * r.B), l = strip(r.z0, r.H, () => cfL.Cf * r.L)
    o = { Cf: cf.Cf, k: "sq", CfL: cfL.Cf, Af: r.B * r.H, AfL: r.L * r.H, zc: t.zc, q: qd(w, t.zc), FT: t.F, FL: l.F, Mg: t.Mg, Hgt: r.H }
  } else if (r.sh === "lat") {
    const e = Math.min(Math.max(r.eps, 0.01), 1), Cf = cfOpen(e)
    const t = strip(r.z0, r.H, () => Cf * e * r.B), l = strip(r.z0, r.H, () => Cf * e * r.L)
    o = { Cf, k: "open", CfL: Cf, Af: e * r.B * r.H, AfL: e * r.L * r.H, zc: t.zc, q: qd(w, t.zc), FT: t.F, FL: l.F, Mg: t.Mg, Hgt: r.H }
  } else {
    const qm = qd(w, r.z0 + r.H / 2), cf = cfFig("round", r.H / r.B, r.B, qm, r.sf), t = strip(r.z0, r.H, () => cf.Cf * r.B)
    o = { Cf: cf.Cf, k: cf.k, CfL: cf.Cf, Af: r.B * r.H, AfL: r.B * r.H, zc: t.zc, q: qd(w, t.zc), FT: t.F, FL: t.F, Mg: t.Mg, Hgt: r.H }
  }
  return { ...r, ...o, Mb: o.FT * (o.zc - r.z0) }
}

// ---------------------------------------------------------------- papan reklame / dinding pejal berdiri bebas (§29.3, Gambar 29.3-1 kasus A & B)
const SB = [0.05, 0.1, 0.2, 0.5, 1, 2, 4, 5, 10, 20, 30, 45], SH = [1, 0.9, 0.7, 0.5, 0.3, 0.2, 0.16]
const CFS = [
  [1.80, 1.70, 1.65, 1.55, 1.45, 1.40, 1.35, 1.35, 1.30, 1.30, 1.30, 1.30],
  [1.85, 1.75, 1.70, 1.60, 1.55, 1.50, 1.45, 1.45, 1.40, 1.40, 1.40, 1.40],
  [1.90, 1.85, 1.75, 1.70, 1.65, 1.60, 1.60, 1.55, 1.55, 1.55, 1.55, 1.55],
  [1.95, 1.85, 1.80, 1.75, 1.75, 1.70, 1.70, 1.70, 1.70, 1.70, 1.70, 1.75],
  [1.95, 1.90, 1.85, 1.80, 1.80, 1.80, 1.80, 1.80, 1.80, 1.80, 1.80, 1.85],
  [1.95, 1.90, 1.85, 1.80, 1.80, 1.80, 1.80, 1.80, 1.80, 1.80, 1.85, 1.90],
  [1.95, 1.90, 1.85, 1.85, 1.80, 1.80, 1.85, 1.85, 1.85, 1.85, 1.90, 1.95],
]
export function cfSign(Bs, sh) {
  const rowAt = (i) => interp(SB, CFS[i], Bs), s = Math.min(Math.max(sh, 0.16), 1)
  // baris s/h menurun: interpolasi pada sumbu s/h (dibalik agar menaik)
  return interp([...SH].reverse(), SH.map((_, i) => rowAt(i)).reverse(), s)
}
// I: { B (lebar), s (tinggi papan), h (tinggi puncak dari tanah), eps (rasio padat) }
export function signWind(I, w) {
  const G = w.G ?? 0.85, sh = I.s / I.h, Bs = I.B / I.s, qh = qd(w, I.h), e = Math.min(Math.max(I.eps, 0.01), 1)
  let Cf0, red = 1, kind = "solid"
  if (e > 0.7) { Cf0 = cfSign(Bs, sh); if (sh > 0.8) red *= 1.8 - sh; if (e < 1) red *= 1 - Math.pow(1 - e, 1.5) } else { Cf0 = cfOpen(e); kind = "open" }
  const Cf = Cf0 * red, As = kind === "open" ? e * I.B * I.s : I.B * I.s, F = qh * G * Cf * As, zc = I.h - I.s / 2
  return { sh, Bs, qh, G, Cf0, red, Cf, As, F, zc, Mg: F * zc, T: F * 0.2 * I.B, kind, caseC: Bs >= 2 }
}
