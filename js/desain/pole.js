// Pondasi power pole (tiang tunggal langsung di bawah pole, pole dilas ke stub tiang): beban kawat dari jarak span (span angin & span berat),
// sudut lintasan, dead-end, kawat putus; angin ASCE 7 pada kawat, pole, riser & peralatan; sistem guy wire (pole bersendi di dasar arah guy);
// tiang pipa baja atau helical (aksial API/SPT/CPT atau AC358, lateral Broms + Winkler: defleksi & rotasi muka tanah, struktur AISC 360);
// serta tiang angkur guy (pipa vertikal atau helical searah guy) dan kawat guy. Satuan: kN, m, kPa (penampang mm, MPa).
// Arah: X = transversal (garis bagi sudut lintasan, + ke arah resultan tegangan kawat), Y = longitudinal (+ ke arah tarikan dead-end / kawat putus).
// Vektor beban di muka tanah: [P (tekan), Hx, Hy, Mx (= ΣHy·z), My (= ΣHx·z)].
import { L, nf, GAMMA_S, rad, deg, qz, kdF, chk } from "./core.js"
import { pipeCapacity, pipeProps, h1, E_STEEL } from "./steel.js"
import { winkler, bromsGeneral, nhAuto, topZone, profile } from "./pile.js"

export const FT = 0.3048, KG = 9.80665 / 1000          // ft → m, kg → kN
export const TF = 9.80665                                // 1 tf (ton gaya) → kN

// ---------------------------------------------------------------- pustaka kawat (diameter mm, berat kg/m, kuat putus kN) — ASTM B232 (ACSR), ASTM A475 (strand baja galvanis)
export const WIRES = {
  linnet: { nm: "ACSR 336,4 kcmil 26/7 (Linnet)", d: 18.31, w: 0.6887, rts: 62.7 },
  merlin: { nm: "ACSR 336,4 kcmil 18/1 (Merlin)", d: 17.37, w: 0.5433, rts: 38.6 },
  penguin: { nm: "ACSR 4/0 6/1 (Penguin)", d: 14.30, w: 0.4332, rts: 37.1 },
  quail: { nm: "ACSR 2/0 6/1 (Quail)", d: 11.35, w: 0.2725, rts: 23.6 },
  raven: { nm: "ACSR 1/0 6/1 (Raven)", d: 10.11, w: 0.2162, rts: 19.5 },
  ehs516: { nm: "Strand baja galvanis 5/16\" EHS", d: 7.94, w: 0.305, rts: 49.8 },
  ehs38: { nm: "Strand baja galvanis 3/8\" EHS", d: 9.53, w: 0.406, rts: 68.5 },
}
export const GUY_WIRES = {
  ehs12: { nm: "1/2\" EHS (ASTM A475)", rbs: 119.7 },
  hs12: { nm: "1/2\" HS (ASTM A475)", rbs: 83.6 },
  ehs716: { nm: "7/16\" EHS (ASTM A475)", rbs: 92.5 },
  ehs38: { nm: "3/8\" EHS (ASTM A475)", rbs: 68.5 },
}
export const wireOf = (key, c = {}) => (key === "custom" ? { nm: L("Kawat lain", "Other wire"), d: c.d || 10, w: c.w || 0.3, rts: c.rts || 20, custom: true } : WIRES[key] || WIRES.linnet)
export const guyOf = (key, rbs) => (key === "custom" ? { nm: L("Kawat guy lain", "Other guy wire"), rbs: rbs || 50, custom: true } : GUY_WIRES[key] || GUY_WIRES.ehs12)

// ---------------------------------------------------------------- preset tipe pole dari gambar standar (UBI & Sikladi, 13,8 kV)
// A: tangen, 1 cross-arm pin insulator, tanpa guy (sudut ≤ 3°) · C: sudut, double cross-arm, 2 guy searah kawat
// D: dead-end, 1 cross-arm strain, 1 guy searah kawat · TP: dead-end + terminasi kabel / riser ke tanah (Type D)
const hs0 = 8.5 * FT, Lp0 = 42 * FT, H0 = hs0 + Lp0
export const POLE_TYPES = {
  A: { fn: "tangent", bwMode: "none", theta: 3, L1: 100, L2: 100, Dp: 219.1, tp: 8.18, D: 219.1, t: 8.18, zPh: H0 - 9 * FT, Wtop: 0.77, Wacc: 0.30, CfAx: 0.15, CfAy: 0.55,
    nR: 0, gType: "none", nG: 1, gOff: 0, aD: 219.1, at: 8.18 },
  C: { fn: "angle", bwMode: "all", theta: 45, L1: 100, L2: 100, Dp: 323.9, tp: 9.53, D: 323.9, t: 9.53, zPh: H0 - 11.5 * FT, Wtop: 2.9, Wacc: 0.40, CfAx: 0.8, CfAy: 0.8,
    nR: 0, gType: "angle", nG: 2, gOff: 10, aD: 219.1, at: 8.18 },
  D: { fn: "deadend", bwMode: "none", theta: 0, L1: 100, L2: 100, Dp: 323.9, tp: 9.53, D: 323.9, t: 9.53, zPh: H0 - 9 * FT, Wtop: 1.6, Wacc: 0.40, CfAx: 0.4, CfAy: 0.6,
    nR: 0, gType: "dead", nG: 1, gOff: 0, aD: 219.1, at: 8.18 },
  TP: { fn: "deadend", bwMode: "none", theta: 0, L1: 100, L2: 100, Dp: 323.9, tp: 9.53, D: 323.9, t: 9.53, zPh: H0 - 9.5 * FT, Wtop: 2.1, Wacc: 0.40, CfAx: 0.8, CfAy: 1.0,
    nR: 2, dR: 114.3, zR: H0 - 18.5 * FT, wR: 25, gType: "dead", nG: 1, gOff: 0, aD: 219.1, at: 8.18 },
}
export const PRESET_COMMON = { hs: hs0, Lpole: Lp0, L: 40 * FT, aL: 40 * FT }
export function applyPreset(st, k) {
  const p = POLE_TYPES[k]; if (!p) return st
  Object.assign(st, PRESET_COMMON, p, { ptype: k, zSw: H0, hG: p.zPh - 0.15 })
  if (st.type === "helical") st.ds = p.D
  return st
}
export const poleH = (s) => s.hs + s.Lpole

// ---------------------------------------------------------------- beban kawat
// set kawat: { n, w (objek pustaka), T (kN tegangan horizontal desain per kawat), z (m) }
export function wireSets(s) {
  const ph = wireOf(s.wPh, { d: s.phD, w: s.phW, rts: s.phR }), sw = wireOf(s.wSw, { d: s.swD, w: s.swW, rts: s.swR })
  const sets = [{ id: "ph", lab: L("Konduktor fasa", "Phase conductor"), n: Math.max(0, Math.round(s.nPh)), w: ph, pct: s.tPh, T: s.tPh / 100 * ph.rts, z: s.zPh }]
  if (s.sw) sets.push({ id: "sw", lab: L("Kawat static / tanah", "Static / ground wire"), n: 1, w: sw, pct: s.tSw, T: s.tSw / 100 * sw.rts, z: s.zSw })
  return sets.filter((x) => x.n > 0)
}
// span angin & span berat (dead-end: setengah span satu sisi); andongan f = w·L²/(8T) pada span terpanjang
export function spans(s) {
  const dead = s.fn === "deadend"
  const Lw = dead ? s.L1 / 2 : (s.L1 + s.L2) / 2
  const Lv = s.Lv > 0 ? s.Lv : Lw
  const Lmax = dead ? s.L1 : Math.max(s.L1, s.L2)
  return { dead, Lw, Lv, Lmax, th: dead ? 0 : s.theta }
}

// beban per kasus (vektor 5) + rincian per komponen untuk tabel & gambar
export function poleCases(s, w) {
  const sp = spans(s), th = rad(sp.th), H = poleH(s), G = s.Gs ?? 0.85
  const z = () => [0, 0, 0, 0, 0]
  const C = { D: z(), Do: z(), Wx: z(), Wy: z(), B: z() }
  const items = []                          // { case, lab, z, P, Hx, Hy }
  const add = (k, lab, zz, P, Hx, Hy, stub) => { const v = C[k]; v[0] += P; v[1] += Hx; v[2] += Hy; v[3] += Hy * zz; v[4] += Hx * zz; items.push({ k, lab, z: zz, P, Hx, Hy, stub: !!stub }) }
  const sets = wireSets(s)
  // --- berat sendiri (D)
  const pp = pipeProps(s.Dp, s.tp), pk = pipeProps(s.D, s.t)
  const Wpole = GAMMA_S * pp.A * 1e-6 * s.Lpole, Wstub = GAMMA_S * pk.A * 1e-6 * s.hs
  add("D", L("Pole (pipa) di atas stub", "Pole (pipe) above stub"), s.hs + s.Lpole / 2, Wpole, 0, 0)
  add("D", L("Stub tiang di atas tanah", "Pile stub above grade"), s.hs / 2, Wstub, 0, 0, true)
  if (s.Wacc > 0) add("D", L("Aksesoris pole (step, cap, klem)", "Pole accessories (steps, cap, clamps)"), H / 2, s.Wacc, 0, 0)
  if (s.Wtop > 0) add("D", L("Cross-arm, isolator & peralatan kepala", "Cross-arm, insulators & head equipment"), s.zPh, s.Wtop, 0, 0)
  const nR = Math.max(0, Math.round(s.nR || 0))
  if (nR > 0) add("D", L(`Riser kabel ${nR} × conduit`, `Cable riser ${nR} × conduit`), s.zR / 2, nR * (s.wR || 0) * KG * s.zR, 0, 0)
  for (const st of sets) add("D", `${st.lab} ${st.n} × ${L("berat", "weight")} (Lv ${sp.Lv.toFixed(1)} m)`, st.z, st.n * st.w.w * KG * sp.Lv, 0, 0)
  // --- tegangan kawat (Do): resultan sudut 2T·sin(θ/2) arah X, atau dead-end T arah Y
  for (const st of sets) {
    if (sp.dead) add("Do", `${st.lab} ${st.n} × T (dead-end)`, st.z, 0, 0, st.n * st.T)
    else if (th > 0) add("Do", `${st.lab} ${st.n} × 2T·sin(θ/2)`, st.z, 0, st.n * 2 * st.T * Math.sin(th / 2), 0)
  }
  // --- angin: kawat (qz pada tinggi tambat), pole & stub (pias), riser, peralatan
  const qw = (zz) => qz(w.V, zz, w) * kdF(w)
  for (const st of sets) {
    const fx = qw(st.z) * s.Gw * s.Cfw * st.w.d / 1000 * sp.Lw * Math.cos(th / 2)
    add("Wx", `${st.lab} ${st.n} × q·Gw·Cf·d·Lw${sp.dead ? "" : "·cos(θ/2)"}`, st.z, 0, st.n * fx, 0)
    if (!sp.dead && th > 0) add("Wy", `${st.lab} ${st.n} × q·Gw·Cf·d·Lw·sin(θ/2)`, st.z, 0, 0, st.n * qw(st.z) * s.Gw * s.Cfw * st.w.d / 1000 * sp.Lw * Math.sin(th / 2))
  }
  const body = (lab, b, z0, h, Cf, stub) => {
    if (h <= 0 || b <= 0) return
    const n = Math.max(6, Math.ceil(h / 0.5)), dz = h / n
    let F = 0, M = 0
    for (let i = 0; i < n; i++) { const zc = z0 + (i + 0.5) * dz, f = qw(zc) * G * Cf * b * dz; F += f; M += f * zc }
    add("Wx", lab, M / F, 0, F, 0, stub); add("Wy", lab, M / F, 0, 0, F, stub)
  }
  body(L("Angin pada stub tiang", "Wind on pile stub"), s.D / 1000, 0, s.hs, s.Cfp, true)
  body(L("Angin pada pole", "Wind on pole"), s.Dp / 1000, s.hs, s.Lpole, s.Cfp)
  if (nR > 0) body(L(`Angin pada riser ${nR} conduit`, `Wind on ${nR} riser conduit(s)`), nR * (s.dR || 0) / 1000, 0, s.zR, 1.2)
  const qe = qw(s.zPh) * G
  if (s.CfAx > 0) add("Wx", L("Angin pada cross-arm, isolator & peralatan", "Wind on cross-arm, insulators & equipment"), s.zPh, 0, qe * s.CfAx, 0)
  if (s.CfAy > 0) add("Wy", L("Angin pada cross-arm, isolator & peralatan", "Wind on cross-arm, insulators & equipment"), s.zPh, 0, 0, qe * s.CfAy)
  // --- kawat putus / tak seimbang (hanya tangen & sudut): "one" = satu konduktor fasa putus; "all" = semua kawat hanya di satu sisi
  // (penarikan kawat / satu lintasan putus). Tarikan satu sisi T·(sin θ/2, cos θ/2) dikurangi kasus seimbang 2T·sin(θ/2) → B = T·(−sin θ/2, cos θ/2).
  const bm = s.bwMode || "none"
  if (bm !== "none" && !sp.dead) {
    const pick = bm === "all" ? sets : sets.filter((x) => x.id === "ph").map((x) => ({ ...x, n: 1 }))
    for (const st of pick) add("B", bm === "all" ? `${st.lab} ${st.n} × ${L("tarikan satu sisi", "one-sided pull")}` : L("Satu konduktor fasa putus (T tak seimbang)", "One phase conductor broken (unbalanced T)"), st.z, 0, -st.n * st.T * Math.sin(th / 2), st.n * st.T * Math.cos(th / 2))
  }
  const Wdist = Wpole + Wstub + (s.Wacc > 0 ? s.Wacc : 0) + (nR > 0 ? nR * (s.wR || 0) * KG * s.zR : 0)
  return { C, items, sets, sp, Wpole, Wstub, Wdist, H, qe }
}

// ---------------------------------------------------------------- reaksi pole: muka tanah ↔ dasar pole (puncak stub, z = hs)
// stubCases: berat & angin stub saja (di bawah dasar pole). poleReact: reaksi kasus dasar D/Do/Wx/Wy di muka tanah atau di dasar pole
// (dasar: tanpa stub, momen dipindah M_b = M − V·hs). toGround: reaksi di dasar pole → muka tanah (M = M_b + V·hs).
const KEYS4 = ["D", "Do", "Wx", "Wy"]
export function stubCases(pc) {
  const C = Object.fromEntries(KEYS4.map((k) => [k, [0, 0, 0, 0, 0]]))
  pc.items.filter((it) => it.stub && C[it.k]).forEach((it) => { const v = C[it.k]; v[0] += it.P; v[1] += it.Hx; v[2] += it.Hy; v[3] += it.Hy * it.z; v[4] += it.Hx * it.z })
  return C
}
export function poleReact(pc, hs, ref) {
  const st = stubCases(pc), out = {}
  for (const k of KEYS4) {
    const v = pc.C[k].slice()
    if (ref === "base") { for (let i = 0; i < 5; i++) v[i] -= st[k][i]; v[3] -= v[2] * hs; v[4] -= v[1] * hs }
    out[k] = v
  }
  return out
}
export const toGround = (v, hs) => [v[0], v[1], v[2], v[3] + v[2] * hs, v[4] + v[1] * hs]

// ---------------------------------------------------------------- sistem guy wire
// gType: none | dead (guy berlawanan tarikan dead-end, arah +Y) | angle (2 guy berlawanan arah masing-masing kawat, diputar "offset" ke arah garis bagi —
// catatan gambar no. 4: 10° dari arah kawat) | bisect (guy di garis bagi sudut, menahan arah +X). Pole dianggap bersendi di dasar terhadap momen yang
// dipikul guy (RUS Bulletin 1724E-200): gaya horizontal setara di tinggi tambat F = (My, Mx)/hG dipikul guy tarik-saja (≥ 0) — sisa momen ke pondasi.
// u = arah beban yang ditahan guy (vektor satuan denah X–Y; guy menarik pole ke arah −u).
export function guyGeom(s) {
  if (!s.gType || s.gType === "none") return { on: false, guys: [] }
  const n = s.gType === "angle" ? 2 : Math.max(1, Math.round(s.nG || 1))
  const b = rad(s.beta || 45), off = s.gOff || 0
  let dirs, psi
  if (s.gType === "angle") { psi = Math.max(0, 90 - (s.theta || 0) / 2 - off); const f = rad(psi); dirs = [[Math.cos(f), Math.sin(f)], [Math.cos(f), -Math.sin(f)]] }
  else if (s.gType === "dead") { psi = off; const f = rad(off); dirs = Array.from({ length: n }, () => [-Math.sin(f), Math.cos(f)]) }
  else { psi = off; const f = rad(off); dirs = Array.from({ length: n }, (_, i) => [Math.cos(f), (i % 2 ? -1 : 1) * (n > 1 ? Math.sin(f) : 0)]) }
  return { on: true, type: s.gType, n, psi, dirs, beta: s.beta || 45, sb: Math.sin(b), cb: Math.cos(b), h: s.hG, Tpre: s.Tpre || 0 }
}
// v: vektor beban muka tanah dari pole tanpa guy → reaksi pondasi + gaya tiap guy
export function guySolve(v, g) {
  const r = { P: v[0], Hx: v[1], Hy: v[2], Mx: v[3], My: v[4], Tg: 0, Tload: 0, guys: [], slack: true, Pg: 0 }
  if (!g.on) return r
  const F = [v[4] / g.h, v[3] / g.h], U = g.dirs, n = U.length
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1]
  // kelompokkan arah yang sama (guy kembar berbagi rata)
  const grp = []
  U.forEach((u, i) => { const k = grp.find((x) => Math.abs(x.u[0] - u[0]) < 1e-9 && Math.abs(x.u[1] - u[1]) < 1e-9); if (k) k.ix.push(i); else grp.push({ u, ix: [i] }) })
  let t = grp.map(() => 0)
  if (grp.length === 1) t[0] = Math.max(dot(F, grp[0].u), 0)
  else {
    const [a, b] = [grp[0].u, grp[1].u], det = a[0] * b[1] - b[0] * a[1]
    const t1 = Math.abs(det) > 1e-9 ? (F[0] * b[1] - b[0] * F[1]) / det : -1, t2 = Math.abs(det) > 1e-9 ? (a[0] * F[1] - F[0] * a[1]) / det : -1
    if (t1 >= 0 && t2 >= 0) t = [t1, t2]
    else {
      const c1 = [Math.max(dot(F, a), 0), 0], c2 = [0, Math.max(dot(F, b), 0)]
      const res = (c) => Math.hypot(F[0] - c[0] * a[0] - c[1] * b[0], F[1] - c[0] * a[1] - c[1] * b[1])
      t = res(c1) <= res(c2) ? c1 : c2
    }
  }
  let Gx = 0, Gy = 0
  grp.forEach((q, j) => { Gx += t[j] * q.u[0]; Gy += t[j] * q.u[1]; q.ix.forEach(() => r.guys.push({ u: q.u, Th: t[j] / q.ix.length })) })
  r.guys.forEach((x) => { x.T = x.Th / g.sb; x.Td = Math.max(x.T, g.Tpre) })
  r.Tload = Math.max(...r.guys.map((x) => x.T)); r.Tg = Math.max(...r.guys.map((x) => x.Td)); r.slack = r.Tload <= 1e-9
  r.Pg = r.guys.reduce((a, x) => a + x.Td * g.cb, 0); r.P += r.Pg
  r.Hx = v[1] - Gx; r.Hy = v[2] - Gy; r.My = (F[0] - Gx) * g.h; r.Mx = (F[1] - Gy) * g.h
  return r
}

// ---------------------------------------------------------------- las sambungan pole – kepala tiang (puncak stub, z = hs) — AISC 360-16 §J2
// wType: cjp (tumpul penetrasi penuh, gambar: butt weld + RT/UT) | pjp (tumpul penetrasi sebagian, throat efektif E) | fillet (las sudut keliling pole, ukuran w;
// mis. pole di atas pelat penutup / selongsong). Gaya LRFD di sambungan: Pu, Vu, Mu (sudah termasuk B1). Tegangan pada cincin las tipis:
// A = π·Dw·te, S = π·Dw²·te/4, geser maks = 2V/A.
export const minPJP = (t) => (t <= 6 ? 3 : t <= 13 ? 5 : t <= 19 ? 6 : t <= 38 ? 8 : t <= 57 ? 10 : 13)        // AISC Tabel J2.3
export const minFillet = (t) => (t <= 6 ? 3 : t <= 13 ? 5 : t <= 19 ? 6 : 8)                                // AISC Tabel J2.4
export function weldGeom(s, Dpile, tpile) {
  const tp = Math.max(s.tp - s.ca, 0.5), tk = Math.max(tpile, 0.5), tmin = Math.min(tp, tk), D = Math.min(s.Dp, Dpile)
  const type = s.wType || "cjp", FEXX = s.FEXX || 483, Fy = s.Fy
  const base = pipeProps(D, tmin)
  let te, Dw
  if (type === "pjp") { te = Math.min(s.wE || 6, tmin); Dw = D - te }
  else if (type === "fillet") { te = 0.707 * (s.wS || 8); Dw = s.Dp + te }
  else { te = tmin; Dw = D - tmin }
  return { type, tp, tk, tmin, D, Dw, te, Aw: Math.PI * Dw * te, Sw: Math.PI * Dw * Dw * te / 4, base, FEXX, Fy, sameOD: Math.abs(s.Dp - Dpile) <= 2, dt: Math.abs(tp - tk) }
}
export function weldUR(W, Pu, Vu, Mu) {
  const P = Pu * 1000, V = Vu * 1000, M = Mu * 1e6
  if (W.type === "cjp") {                                   // J2.5: CJP = kekuatan logam dasar (pipa tertipis)
    const fn = P / W.base.A + M / W.base.S, fv = 2 * V / W.base.A, cn = 0.9 * W.Fy, cv = 1.0 * 0.6 * W.Fy
    return { fn, fv, cn, cv, ur: Math.max(fn / cn, fv / cv) }
  }
  if (W.type === "pjp") {                                   // J2.5: tarik normal φ0,80·0,6FEXX; tekan dianggap ditumpu (finished to bear); geser φ0,75·0,6FEXX
    const fn = Math.max(M / W.Sw - P / W.Aw, 0), fv = 2 * V / W.Aw, cn = 0.8 * 0.6 * W.FEXX, cv = 0.75 * 0.6 * W.FEXX
    const fb = P / W.base.A + M / W.base.S, cb = 0.9 * W.Fy
    return { fn, fv, cn, cv, fb, cb, ur: Math.max(fn / cn, fv / cv, fb / cb) }
  }
  const fn = P / W.Aw + M / W.Sw, fv = 2 * V / W.Aw, fr = Math.hypot(fn, fv), cn = 0.75 * 0.6 * W.FEXX      // J2.4 las sudut, resultan (tanpa kenaikan arah)
  return { fn, fv, fr, cn, cv: cn, ur: fr / cn }
}

// ---------------------------------------------------------------- tiang tunggal (pipa atau shaft helical) di bawah pole
// I: { Dmm, tmm (efektif), Fy, Lp, layers, gwt, fsC, fsT, fsL, tempFac, yAllow, thAllow }, ax: { Qc, Qt } kapasitas ultimit aksial
export function kOf(layers, gwt) {
  const P0 = profile(layers, gwt)
  return (z) => { const l = P0.at(z); return l.type === "clay" ? 67 * l.cu : (l.nh > 0 ? l.nh : nhAuto(l.phi, z > gwt)) * z }
}
export function pileModel(I) {
  const D = I.Dmm / 1000, sec = pipeCapacity(I.Dmm, I.tmm, I.Fy, 1000, 1000)
  const EI = E_STEEL * 1000 * sec.I * 1e-12
  const kD = kOf(I.layers, I.gwt)
  const uH = winkler(EI, 0, I.Lp, kD, "free", 1, 0), uM = winkler(EI, 0, I.Lp, kD, "free", 0, 1)
  const top = topZone(I.layers, D)
  const nhTop = top.type === "sand" ? (top.nh > 0 ? top.nh : nhAuto(top.phi, I.gwt <= 1)) : 0
  const Tch = top.type === "sand" ? Math.pow(EI / nhTop, 0.2) : 0, Rch = top.type === "clay" ? Math.pow(EI / (67 * top.cu), 0.25) : 0
  const Lf = top.type === "sand" ? 1.8 * Tch : 1.4 * Rch
  const bro = new Map()
  const broms = (e) => { const k = Math.round(Math.min(e, 200) * 100) / 100; if (!bro.has(k)) bro.set(k, bromsGeneral(I.layers, I.gwt, D, I.Lp, k, sec.Mp, 1)); return bro.get(k) }
  // respons muka tanah untuk H (kN) & M (kN·m, searah memperbesar defleksi): y (m), θ (rad), profil momen
  const resp = (H, M) => ({ y: H * uH.y0 - M * uM.y0, th: Math.abs(H * uH.th0 - M * uM.th0), Mz: uH.M.map((m, i) => H * m - M * uM.M[i]) })
  const longPile = I.Lp / (Tch || Rch || 1) >= (top.type === "sand" ? 4 : 3.5)
  return { D, sec, EI, kD, uH, uM, top, Tch, Rch, Lf, broms, resp, longPile }
}
const maxAbs = (a) => a.reduce((m, x) => (Math.abs(x) > Math.abs(m) ? x : m), 0)

// analisis lengkap: beban → kombinasi → guy → pondasi & angkur
// o: { s, combos, pm (pileModel pondasi), ax ({Qc, Qt}), I (kriteria), poleSec (pipeCapacity pole), guy, gw (kawat guy), an (model angkur) }
export function analyzePole(o) {
  const { s, combos, pm, ax, guy } = o
  const checks = [], warn = []
  const gG = L("Geoteknik tiang pole (ASD)", "Pole pile geotechnical (ASD)"), gS = L("Struktur tiang & pole (LRFD, AISC 360)", "Pile & pole structure (LRFD, AISC 360)")
  const gP = L("Syarat proyek & gambar standar", "Project & standard-drawing requirements"), gW = L("Guy wire & angkur (ASD/LRFD)", "Guy wire & anchor (ASD/LRFD)")
  const Qac = ax.Qc / s.fsC, Qat = ax.Qt / s.fsT
  const H = poleH(s)
  // ---- per kombinasi
  const rows = combos.map((c) => {
    const g = guySolve(c.vec, guy)
    const Hr = Math.hypot(g.Hx, g.Hy), Mr = Math.hypot(g.Mx, g.My)
    const rp = pm.resp(Hr, Mr)
    const fac = c.temp ? (s.tempFac ?? 1) : 1
    return { c, g, H: Hr, M: Mr, e: Hr > 1e-9 ? Mr / Hr : 200, y: rp.y * 1000, th: deg(rp.th), Mz: rp.Mz, fac }
  })
  const asd = rows.filter((r) => r.c.kind === "ASD"), lrfd = rows.filter((r) => r.c.kind === "LRFD")
  // ---- ASD: aksial, lateral Broms, defleksi & rotasi
  asd.forEach((r) => { const b = pm.broms(r.e); r.Hu = b.free; r.mode = b.modeFree; r.Ha = r.Hu / s.fsL; r.ok = r.g.P <= Qac * r.fac + 1e-9 && r.H <= r.Ha * r.fac + 1e-9 && r.y <= s.yAllow + 1e-9 && r.th <= s.thAllow + 1e-9 && r.g.P >= -Qat * r.fac - 1e-9 })
  const worst = (arr, f) => arr.reduce((a, b) => (f(b) > f(a) ? b : a), arr[0])
  const wP = worst(asd, (r) => r.g.P / r.fac), wT = worst(asd, (r) => -r.g.P / r.fac)
  const wL = worst(asd, (r) => r.H / (r.Ha * r.fac || 1e-9)), wY = worst(asd, (r) => r.y), wR = worst(asd, (r) => r.th)
  if (wP) checks.push(chk(gG, L("Tekan aksial tiang ≤ Qa tekan", "Pile axial compression ≤ Qa compression"), "SNI 8460:2017 / API RP 2GEO", wP.g.P, Qac * wP.fac, "F", { note: wP.c.id, d: 1 }))
  if (wT && wT.g.P < 0) checks.push(chk(gG, L("Tarik (cabut) tiang ≤ Qa tarik", "Pile uplift ≤ Qa tension"), "SNI 8460:2017", -wT.g.P, Qat * wT.fac, "F", { note: wT.c.id, d: 1 }))
  if (wL) checks.push(chk(gG, L(`Lateral muka tanah ≤ Hu/FS (Broms kepala bebas, e = M/H = ${wL.e >= 199 ? "∞" : wL.e.toFixed(2) + " m"})`, `Ground-line lateral ≤ Hu/FS (Broms free head, e = M/H = ${wL.e >= 199 ? "∞" : wL.e.toFixed(2) + " m"})`), "Broms (1964) / SNI 8460", wL.H, wL.Ha * wL.fac, "F", { note: wL.c.id, d: 2 }))
  if (wY) checks.push(chk(gG, L("Defleksi tiang di muka tanah (layan)", "Pile deflection at ground line (service)"), L("kriteria proyek", "project criteria"), wY.y, s.yAllow, "mm", { note: wY.c.id, d: 1 }))
  if (wR) checks.push(chk(gG, L("Rotasi tiang di muka tanah (layan)", "Pile rotation at ground line (service)"), L("kriteria proyek (pole)", "project criteria (pole)"), wR.th, s.thAllow, "°", { note: wR.c.id, d: 3 }))
  // ---- LRFD: struktur tiang di bawah tanah & pole di sambungan las stub
  const ps = o.poleSec, sp = pm.sec
  const guyed = guy.on
  const Kc = guyed ? 1.0 : 2.1, Lc = (guyed ? guy.h : H) + pm.Lf
  const EImin = Math.min(pm.EI, E_STEEL * 1000 * ps.I * 1e-12)
  const Pe = Math.PI ** 2 * EImin / (Kc * Lc) ** 2
  const capS = pipeCapacity(o.I.Dmm, o.I.tmm, o.I.Fy, Kc * Lc * 1000, Math.max(pm.Lf, 0.5) * 1000)
  const capP = pipeCapacity(s.Dp, Math.max(s.tp - s.ca, 0.5), s.Fy, Kc * Lc * 1000, Math.max(H - s.hs, 0.5) * 1000)
  let wS = null, wPw = null, wV = null, wWd = null
  const W = weldGeom(s, o.I.Dmm, o.I.tmm)
  lrfd.forEach((r) => {
    // P-Δ: berat terdistribusi sepanjang pole setara ±0,315 kali beban di puncak (kolom kantilever, Timoshenko) → Peff = Pu − 0,685·fD·Wdist
    const Pu = Math.max(r.g.P, 0), Peff = Math.max(Pu - 0.685 * (r.c.fD || 0) * (o.Wdist || 0), 0), B1 = Peff < Pe ? 1 / (1 - Peff / Pe) : Infinity
    const Mbelow = Math.abs(maxAbs(r.Mz)), Mu = Math.max(r.M, Mbelow)
    const ur = h1(Pu, capS.phiPn, B1 * Mu, capS.phiMn)
    r.Pu = Pu; r.Peff = Peff; r.B1 = B1; r.Mu = Mu; r.urS = ur
    if (!wS || ur > wS.urS) wS = r
    const Mw = Math.abs(r.M - r.H * s.hs), urw = h1(Pu, capP.phiPn, B1 * Mw, capP.phiMn)
    r.Mw = Mw; r.urW = urw
    if (!wPw || urw > wPw.urW) wPw = r
    r.weld = weldUR(W, Pu, r.H, B1 * Mw)
    if (!wWd || r.weld.ur > wWd.weld.ur) wWd = r
    if (!wV || r.H > wV.H) wV = r
  })
  checks.push(chk(gS, L(`Kelangsingan tiang D/t ≤ 0,45E/Fy (${capS.fclass})`, `Pile slenderness D/t ≤ 0.45E/Fy (${capS.fclass})`), "AISC 360-16 Tabel B4.1", capS.lam, 0.45 * E_STEEL / o.I.Fy, "", { d: 1 }))
  if (wS) checks.push(chk(gS, L("Tiang: tekan + lentur maks (H1-1, B1 P-Δ)", "Pile: compression + max flexure (H1-1, B1 P-Δ)"), "AISC 360-16 §H1, Lamp. 8", wS.urS, 1, "", { note: wS.c.id, d: 3 }))
  if (wV) checks.push(chk(gS, L("Tiang: geser Vu ≤ φVn", "Pile: shear Vu ≤ φVn"), "AISC 360-16 §G5", wV.H, capS.phiVn, "F", { note: wV.c.id, d: 2 }))
  if (wPw) checks.push(chk(gS, L(`Pole di sambungan las stub (z = ${s.hs.toFixed(2)} m): H1-1`, `Pole at stub butt weld (z = ${s.hs.toFixed(2)} m): H1-1`), "AISC 360-16 §H1", wPw.urW, 1, "", { note: wPw.c.id, d: 3 }))
  // ---- las sambungan pole – kepala tiang
  const gWd = L("Las sambungan pole – kepala tiang (LRFD, AISC 360 J2)", "Pole – pile head weld (LRFD, AISC 360 J2)")
  const WN = { cjp: L("las tumpul penetrasi penuh (CJP)", "complete-joint-penetration groove weld (CJP)"), pjp: L(`las tumpul penetrasi sebagian (PJP, E ${nf(W.te, 1)} mm)`, `partial-joint-penetration groove weld (PJP, E ${nf(W.te, 1)} mm)`), fillet: L(`las sudut keliling w ${nf(s.wS || 8, 0)} mm`, `all-round fillet weld w ${nf(s.wS || 8, 0)} mm`) }
  if (W.type === "cjp") {
    checks.push(chk(gWd, L("CJP butt: diameter luar pole = tiang (selisih ≤ 2 mm; bila beda pakai reducer / pelat + las sudut)", "CJP butt: pole OD = pile OD (≤ 2 mm difference; otherwise use a reducer / plate + fillet weld)"), "AWS D1.1 / AISC 360 J2", W.sameOD, true, "", { mode: "bool" }))
    if (W.dt > 3) checks.push(chk(gWd, L(`Beda tebal ${nf(W.dt, 1)} mm > 3 mm: buat transisi miring ≤ 1:2,5 pada pelat yang lebih tebal`, `Thickness offset ${nf(W.dt, 1)} mm > 3 mm: taper the thicker wall ≤ 1:2.5`), "AWS D1.1 §5 (transisi tebal)", W.dt, 3, "mm", { info: true, d: 1 }))
  }
  if (W.type === "pjp") checks.push(chk(gWd, L("PJP: throat efektif E ≥ minimum (tebal tertipis)", "PJP: effective throat E ≥ minimum (thinner part)"), "AISC 360-16 Tabel J2.3", W.te, minPJP(W.tmin), "mm", { mode: "ge", d: 1 }))
  if (W.type === "fillet") checks.push(chk(gWd, L("Las sudut: ukuran w ≥ minimum (tebal tertipis)", "Fillet weld: size w ≥ minimum (thinner part)"), "AISC 360-16 Tabel J2.4", s.wS || 8, minFillet(W.tmin), "mm", { mode: "ge", d: 0 }))
  const WF = { cjp: [L("Las CJP (= logam dasar, tegangan elastis): f = Pu/A + Mu/S ≤ 0,9Fy ; v = 2Vu/A ≤ 0,6Fy", "CJP weld (= base metal, elastic stress): f = Pu/A + Mu/S ≤ 0.9Fy ; v = 2Vu/A ≤ 0.6Fy")],
    pjp: [L(`Las PJP E ${nf(W.te, 1)} mm: tarik Mu/Sw − Pu/Aw ≤ 0,80·0,6FEXX ; geser ≤ 0,75·0,6FEXX ; logam dasar ≤ 0,9Fy`, `PJP weld E ${nf(W.te, 1)} mm: tension Mu/Sw − Pu/Aw ≤ 0.80·0.6FEXX ; shear ≤ 0.75·0.6FEXX ; base metal ≤ 0.9Fy`)],
    fillet: [L(`Las sudut keliling w ${nf(s.wS || 8, 0)} mm: fr = √(fn² + fv²) ≤ 0,75·0,6FEXX`, `All-round fillet weld w ${nf(s.wS || 8, 0)} mm: fr = √(fn² + fv²) ≤ 0.75·0.6FEXX`)] }
  if (wWd) checks.push(chk(gWd, WF[W.type][0], W.type === "cjp" ? "AISC 360-16 Tabel J2.5 (logam dasar, J4)" : W.type === "pjp" ? "AISC 360-16 Tabel J2.5" : "AISC 360-16 §J2.4", wWd.weld.ur, 1, "", { note: wWd.c.id, d: 3 }))

  // ---- syarat proyek (catatan gambar standar)
  if (s.minQa > 0) checks.push(chk(gP, L("Kapasitas izin tiang ≥ syarat (catatan gambar: min. 5 T)", "Allowable pile capacity ≥ requirement (drawing note: min. 5 T)"), L("Catatan gambar standar", "Standard drawing note"), Qac, s.minQa, "F", { mode: "ge", d: 1 }))
  if (s.minEmb > 0 && s.type !== "helical") checks.push(chk(gP, L("Kedalaman tertanam tiang ≥ syarat (catatan gambar: min. 40 ft)", "Pile embedment ≥ requirement (drawing note: min. 40 ft)"), L("Catatan gambar standar", "Standard drawing note"), s.L, s.minEmb, "m", { mode: "ge", d: 2 }))
  if (s.spanMax > 0) checks.push(chk(gP, L("Span kawat terpanjang ≤ span maks (rawa: 100 m darat / 50 m jalan)", "Longest span ≤ max span (swamp: 100 m ground / 50 m road)"), L("Catatan gambar standar", "Standard drawing note"), spans(s).Lmax, s.spanMax, "m", { d: 1 }))
  if (s.fn === "tangent") checks.push(chk(gP, L("Sudut lintasan pole tangen (Type A) ≤ 3°", "Line angle of tangent pole (Type A) ≤ 3°"), L("Catatan gambar Type A no. 3", "Type A drawing note 3"), s.theta, 3, "°", { d: 1 }))
  // ---- guy wire & angkur
  let an = null
  if (guyed) {
    const gw = o.gw
    const gA = worst(asd, (r) => r.g.Tg), gU = worst(lrfd, (r) => r.g.Tg)
    checks.push(chk(gW, L(`Tegangan kawat guy ≤ RBS/FS (${gw.nm})`, `Guy wire tension ≤ RBS/FS (${gw.nm})`), "NESC 2023 §261 / RUS 1724E-200", gA.g.Tg, gw.rbs / s.fsG * gA.fac, "F", { note: gA.c.id, d: 1 }))
    if (gA.g.slack && gA.g.Tload <= 0) warn.push(L("Pada semua kombinasi guy hanya memikul pre-tension: periksa arah guy terhadap arah beban.", "In all combinations the guy carries only its pre-tension: check the guy direction against the load direction."))
    an = anchorChecks(o, asd, lrfd, gA, gU, gW, checks)
  }
  if (!pm.longPile) warn.push(L("Tiang relatif pendek terhadap panjang karakteristik: Broms mode pendek menentukan; hasil Winkler perlu dicermati.", "Pile is short relative to its characteristic length: Broms short mode governs; treat Winkler results with care."))
  // defleksi puncak pole (info): rotasi + translasi muka tanah + lentur pole oleh resultan beban
  const sv = worst(asd.filter((r) => r.c.base !== "A8"), (r) => r.M)
  let top = null
  if (sv) {
    const a = Math.min(sv.e, H), EIp = E_STEEL * 1000 * ps.I * 1e-12
    const dFlex = sv.H * a * a * (3 * H - a) / (6 * EIp)
    top = { c: sv.c, y0: sv.y / 1000, th: rad(sv.th), dFlex, d: sv.y / 1000 + rad(sv.th) * H + dFlex }
    top.pct = top.d / H * 100
  }
  return { rows, asd, lrfd, Qac, Qat, capS, capP, Pe, Kc, Lc, wS, wPw, wV, wP, wL, wY, wR, checks, warn, an, top, W, wWd, WN }
}

// ---------------------------------------------------------------- angkur guy: tiang pipa vertikal (guy di atas tanah setinggi aE) atau helical searah guy
function anchorChecks(o, asd, lrfd, gA, gU, gW, checks) {
  const { s, guy, an } = o
  const b = rad(guy.beta), V = (T) => T * Math.cos(b), Hh = (T) => T * Math.sin(b)
  const res = { type: an.type, Tmax: gA.g.Tg, Tu: gU ? gU.g.Tg : 0 }
  if (an.type === "helical") {
    const Qa = an.ax.Qt / s.fsTa
    checks.push(chk(gW, L("Angkur helical: tarik searah guy ≤ Qu/FS", "Helical anchor: tension along guy ≤ Qu/FS"), "ICC-ES AC358 / Perko (2009)", gA.g.Tg, Qa * gA.fac, "F", { note: gA.c.id, d: 1 }))
    checks.push(chk(gW, L("Angkur helical: helix teratas ≥ 12D dari muka tanah (tarik)", "Helical anchor: top helix ≥ 12D below grade (tension)"), "ICC-ES AC358 (ESR)", an.ax.ztop / an.Dtop, 12, "D", { mode: "ge", d: 1 }))
    checks.push(chk(gW, L("Angkur helical: jarak helix ≥ 3D", "Helical anchor: helix spacing ≥ 3D"), "ICC-ES AC358", s.aRatio, 3, "D", { mode: "ge", d: 1 }))
    const cs = an.sec
    if (gU) checks.push(chk(gW, L("Angkur helical: kuat tarik shaft φPt ≥ Tu", "Helical anchor: shaft tensile φPt ≥ Tu"), "AISC 360-16 §D2", gU.g.Tg, cs.phiPt, "F", { note: gU.c.id, d: 1 }))
    Object.assign(res, { Qa })
    return res
  }
  // tiang pipa vertikal: cabut + lateral (Broms, e = aE) + defleksi + struktur
  const m = an.pm, e = s.aE
  const Qta = an.ax.Qt / s.fsT, bro = m.broms(e), Ha = bro.free / s.fsL
  const rp = m.resp(Hh(gA.g.Tg), Hh(gA.g.Tg) * e)
  checks.push(chk(gW, L("Tiang angkur: cabut V = T·cosβ ≤ Qt/FS", "Anchor pile: uplift V = T·cosβ ≤ Qt/FS"), "SNI 8460:2017 / API RP 2GEO", V(gA.g.Tg), Qta * gA.fac, "F", { note: gA.c.id, d: 1 }))
  checks.push(chk(gW, L(`Tiang angkur: lateral H = T·sinβ ≤ Hu/FS (Broms, e = ${e.toFixed(2)} m)`, `Anchor pile: lateral H = T·sinβ ≤ Hu/FS (Broms, e = ${e.toFixed(2)} m)`), "Broms (1964)", Hh(gA.g.Tg), Ha * gA.fac, "F", { note: gA.c.id, d: 1 }))
  checks.push(chk(gW, L("Tiang angkur: defleksi muka tanah (layan)", "Anchor pile: ground-line deflection (service)"), L("kriteria proyek", "project criteria"), rp.y * 1000, s.yAllow, "mm", { note: gA.c.id, d: 1 }))
  let urA = 0
  if (gU) {
    const Tu = gU.g.Tg, r2 = m.resp(Hh(Tu), Hh(Tu) * e), Mu = Math.max(Hh(Tu) * e, Math.abs(maxAbs(r2.Mz)))
    urA = h1(V(Tu), m.sec.phiPt, Mu, m.sec.phiMn)
    checks.push(chk(gW, L("Tiang angkur: tarik + lentur (H1-1)", "Anchor pile: tension + flexure (H1-1)"), "AISC 360-16 §H1.2", urA, 1, "", { note: gU.c.id, d: 3 }))
    res.Mu = Mu
  }
  Object.assign(res, { Qta, Hu: bro.free, Ha, mode: bro.modeFree, y: rp.y * 1000, V: V(gA.g.Tg), H: Hh(gA.g.Tg), urA, Mz: rp.Mz, z: m.uH.z })
  return res
}
