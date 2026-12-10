// Pondasi tangki timbun dasar datar (Wash Tank / Surge Tank): berat tangki, angin (SNI 1727:2020 Bab 29 + stabilitas API 650 §5.11.2),
// gempa API 650 Annex E (massa impulsif/konvektif, Mrw, Ms, rasio angkur J, geser, sloshing), lalu pondasi:
// - Ringwall (PIP STE03020): tekanan di bawah ringwall, tarik melingkar (hoop) dan tulangannya, telapak ringwall (opsional), pad kolom atap (pons).
// - Pelat penuh: pelat lingkaran kaku (tekanan tanpa tarik), lentur kantilever dan interior (Timoshenko: pelat lingkaran sendi), geser satu arah, pons kolom atap.
// Gaya API 650 Annex E bertaraf ASD; kasus E disimpan sebagai E = gaya API / 0,7 supaya kombinasi 0,7E mengembalikan nilai API.
import { L, nf, chk, GAMMA_W, GAMMA_C, GAMMA_S, windOnBody, cfRound, qz, kdF, rad } from "./core.js"
import { asFlex, pickBars, phiMn, rhoTS, vcOne, vcTwo, manBars, manChecks, sqfc } from "./rc.js"
import { makeGeo, planPoly, pressure, contactChecks } from "./footing.js"
import { piledSlab, deepFooting, singlePile, spacing, isHel } from "./deep.js"

export const PRESETS = {
  wash: { D: 10.0, Hs: 9.76, H: 8.5, SG: 1.0, Ht: 9.5, tShell: 7, tBot: 8, tRoof: 6, slope: 9.5, roof: "col", nCol: 1, colB: 0.45, colFrac: 0.45, Wacc: 60, Lr: 1.0 },
  surge: { D: 6.0, Hs: 7.32, H: 6.2, SG: 0.9, Ht: 7.0, tShell: 6, tBot: 6, tRoof: 5, slope: 9.5, roof: "self", nCol: 0, colB: 0.4, colFrac: 0, Wacc: 30, Lr: 1.0 },
}

export function tankLoads(I) {
  const A = Math.PI * I.D * I.D / 4
  const Ws = Math.PI * I.D * I.Hs * I.tShell / 1000 * GAMMA_S
  const Wb = A * I.tBot / 1000 * GAMMA_S
  const hr = I.D / 2 * Math.tan(rad(I.slope))
  const Wr = A / Math.cos(rad(I.slope)) * I.tRoof / 1000 * GAMMA_S * (I.roof === "col" ? 1.25 : 1.10)
  const LrT = I.Lr * A
  const cf = I.roof === "col" && I.nCol > 0 ? I.colFrac : 0
  const wD = (Ws + I.Wacc + Wr * (1 - cf)) / (Math.PI * I.D), wL = LrT * (1 - cf) / (Math.PI * I.D)
  const PcD = cf ? Wr * cf / I.nCol : 0, PcL = cf ? LrT * cf / I.nCol : 0
  const Wp = GAMMA_W * I.SG * A * I.H, Wt = GAMMA_W * A * I.Ht
  const pOp = GAMMA_W * I.SG * I.H, pTest = GAMMA_W * I.Ht
  // angin
  const w = I.wind
  const Cf = cfRound(I.Hs / I.D)
  const sh = windOnBody(w, I.D, I.z0, I.Hs, Cf)
  const qTop = qz(w.V, I.z0 + I.Hs + hr, w)
  const Fr = qTop * kdF(w) * (w.G ?? 0.85) * Cf * I.D * hr / 2
  const Fw = sh.F + Fr, Mw = sh.M + Fr * (I.Hs + hr / 3)
  const MDL = (Ws + I.Wacc) * I.D / 2, MDLR = Wr * (1 - cf) * I.D / 2
  const urWind = 0.6 * Mw / (MDL / 1.5 + MDLR)
  // gempa API 650 Annex E
  const s = seismicAPI(I, Ws, Wr, Wb, Wp, hr)
  return { A, Ws, Wb, Wr, hr, LrT, cf, wD, wL, PcD, PcL, Wp, Wt, pOp, pTest, Cf, Fw, Mw, MDL, MDLR, urWind, s }
}

export function seismicAPI(I, Ws, Wr, Wb, Wp, hr) {
  const D = I.D, H = I.H, DH = D / H, S = I.seis
  if (!(S.SDS > 0)) return null
  const Wi = DH >= 1.333 ? Math.tanh(0.866 * DH) / (0.866 * DH) * Wp : (1 - 0.218 * DH) * Wp
  const Wc = 0.230 * DH * Math.tanh(3.67 / DH) * Wp
  const Xi = DH >= 1.333 ? 0.375 * H : (0.5 - 0.094 * DH) * H
  const a = 3.67 / DH
  const Xc = (1 - (Math.cosh(a) - 1) / (a * Math.sinh(a))) * H
  const Xis = DH >= 1.333 ? 0.375 * (1 + 1.333 * (0.866 * DH / Math.tanh(0.866 * DH) - 1)) * H : (0.5 + 0.06 * DH) * H
  const Xcs = (1 - (Math.cosh(a) - 1.937) / (a * Math.sinh(a))) * H
  const Ks = 0.578 / Math.sqrt(Math.tanh(3.68 * H / D)), Tc = 1.8 * Ks * Math.sqrt(D)
  const Rwi = S.anchored ? 4.0 : 3.5, Rwc = 2.0, Ie = S.Ie, K = 1.5
  let Ai = Math.max(S.SDS * Ie / Rwi, 0.007)
  if (S.S1 >= 0.6) Ai = Math.max(Ai, 0.5 * S.S1 * Ie / Rwi)
  let Ac = Tc <= S.TL ? K * S.SD1 / Tc * Ie / Rwc : K * S.SD1 * S.TL / (Tc * Tc) * Ie / Rwc
  Ac = Math.min(Ac, Ai)
  const Xs = I.Hs / 2, Xr = I.Hs + hr / 3
  const Vi = Ai * (Ws + Wr + Wb + Wi), Vc = Ac * Wc, V = Math.hypot(Vi, Vc)
  const Mrw = Math.hypot(Ai * (Wi * Xi + Ws * Xs + Wr * Xr), Ac * Wc * Xc)
  const Ms = Math.hypot(Ai * (Wi * Xis + Ws * Xs + Wr * Xr), Ac * Wc * Xcs)
  const Av = 0.14 * S.SDS
  // rasio angkur J (§E.6.2.1.1): satuan N, m
  const Ge = I.SG * (1 - 0.4 * Av)
  const wa = Math.min(99 * I.tBot * Math.sqrt(250 * H * Ge), 201.1 * H * D * Ge)
  const wt = (Ws * 1000) / (Math.PI * D) + (Wr * 1000) / (Math.PI * D)
  const J = Mrw * 1000 / (D * D * (wt * (1 - 0.4 * Av) + wa))
  const slideR = 0.4 * (Ws + Wr + Wb + Wp) * (1 - 0.4 * Av)
  const Af = Tc <= 4 ? K * S.SD1 * Ie / Tc : K * S.SD1 * 4 * Ie / (Tc * Tc)
  const slosh = 0.42 * D * Af
  return { DH, Wi, Wc, Xi, Xc, Xis, Xcs, Ks, Tc, Rwi, Rwc, Ai, Ac, Vi, Vc, V, Mrw, Ms, Av, J, wa, wt, slideR, Af, slosh }
}

// Vektor kasus tangki: [w garis shell (kN/m), Mring (kN·m), Mslab (kN·m), V (kN), p cairan (kPa), P kolom atap (kN)]
export function tankCases(I, T) {
  const z = [0, 0, 0, 0, 0, 0]
  const c = { D: [T.wD, 0, 0, 0, 0, T.PcD], Do: [0, 0, 0, 0, T.pOp, 0], Dt: [0, 0, 0, 0, T.pTest, 0], L: [T.wL, 0, 0, 0, 0, T.PcL], Wx: [0, T.Mw, T.Mw, T.Fw, 0, 0], Wy: z }
  if (T.s) { c.Ex = [0, T.s.Mrw / 0.7, T.s.Ms / 0.7, T.s.V / 0.7, 0, 0]; c.Ey = z }
  return c
}

export function analyzeTank(I, combos) {
  const T = tankLoads(I)
  const checks = []
  const gT = L("Tangki (API 650)", "Tank (API 650)"), gG = L("Geoteknik & stabilitas (ASD)", "Geotechnical & stability (ASD)"), gR = L("Beton pondasi (LRFD)", "Foundation concrete (LRFD)")
  // sistem pondasi: pelat penuh / ringwall (dangkal) · pelat di atas tiang / ringwall di atas tiang (dalam)
  const deep = I.fdType === "deep" && I.soilDS, ch = I.found === "auto" ? (deep ? "slab" : I.D <= I.dLim ? "slab" : "ring") : I.found
  const type = deep ? (ch === "ring" ? "pring" : "piled") : ch
  checks.push(chk(gT, L("Stabilitas angin tangki kosong tanpa angkur: 0,6Mw ≤ MDL/1,5 + MDLR", "Wind stability, unanchored empty tank: 0.6Mw ≤ MDL/1.5 + MDLR"), "API 650 §5.11.2 (a)", T.urWind, 1, "", { d: 3 }))
  if (T.s) {
    const s = T.s
    checks.push(chk(gT, L(`Rasio angkur J (${s.J <= 0.785 ? "tanpa angkat" : s.J <= 1.54 ? "angkat, swa-angkur boleh" : "perlu angkur"})`, `Anchorage ratio J (${s.J <= 0.785 ? "no uplift" : s.J <= 1.54 ? "uplift, self-anchored OK" : "anchors required"})`), "API 650 §E.6.2.1.1", s.J, I.seis.anchored ? 99 : 1.54, "", { d: 3 }))
    checks.push(chk(gT, L("Geser dasar gempa ≤ tahanan gesek (μ = 0,4)", "Seismic base shear ≤ friction resistance (μ = 0.4)"), "API 650 §E.7.6", s.V, s.slideR, "F", { d: 1 }))
    checks.push(chk(gT, L("Tinggi gelombang sloshing ≤ ruang bebas (Hs − H)", "Sloshing wave height ≤ freeboard (Hs − H)"), "API 650 §E.7.2", s.slosh, I.Hs - I.H, "m", { d: 2 }))
  }
  const R = type === "piled" ? piledTank(I, T, combos) : type === "pring" ? piledRing(I, T, combos) : type === "ring" ? ringwall(I, T, combos) : slab(I, T, combos)
  for (const c of R.checks) checks.push({ ...c, grp: c.grp === "G" ? gG : c.grp === "S" ? gR : c.grp })
  return { T, type, R, checks }
}

const asdOf = (combos) => combos.filter((c) => c.kind === "ASD")
const lrfdOf = (combos) => combos.filter((c) => c.kind === "LRFD")
// ---------------------------------------------------------------- geser dua arah (pons) beban terpusat: penampang kritis persegi a = c + d pada d/2 dari muka,
// dipotong tepi bila jarak pusat ke tepi e < a/2 (eIn/eOut = arah melintang; eL = arah memanjang, Infinity = menerus).
// vc = min(0,33λs√fc ; 0,17(1 + 2/β)λs√fc ; 0,083(2 + αs·d/b0)λs√fc) (SNI 2847 §22.6.5), φ = 0,75. c = sisi persegi ekuivalen.
export function punch(Pu, c, dmm, fc, e = {}) {
  const a = c + dmm / 1000, h = a / 2, eIn = e.eIn ?? Infinity, eOut = e.eOut ?? Infinity, eL = e.eL ?? Infinity
  const across = Math.min(h, eIn) + Math.min(h, eOut), along = 2 * Math.min(h, eL)
  const fIn = eIn > h, fOut = eOut > h, fA = eL > h
  const b0 = (2 * across * (fA ? 1 : 0.5) + (fIn ? along : 0) + (fOut ? along : 0)) * 1000
  const nFull = (fIn ? 1 : 0) + (fOut ? 1 : 0) + (fA ? 2 : 0), aS = nFull >= 4 ? 40 : nFull === 3 ? 30 : 20
  const vu = Pu * 1000 / Math.max(b0 * dmm, 1), phiVc = 0.75 * vcTwo(fc, 1, aS, b0, dmm)
  return { Pu, c, a, d: dmm, b0, aS, vu, phiVc, ur: vu / Math.max(phiVc, 1e-9), full: nFull >= 4, cut: nFull < 4 }
}
const punchTxt = (p) => (p.full ? L("penuh 4 sisi", "full 4 sides") : L(`terpotong tepi (αs ${p.aS})`, `edge-truncated (αs ${p.aS})`))

// ---------------------------------------------------------------- ringwall
function ringwall(I, T, combos) {
  const out = [], D = I.D, b = I.rb, hr = I.rh, bf = Math.max(I.rbf || 0, b), tf = bf > b ? I.rtf : 0
  const wrw = b * hr * GAMMA_C + (bf - b) * tf * GAMMA_C
  const q4 = (M) => 4 * M / (Math.PI * D * D)
  const asd = asdOf(combos).map((c) => {
    const [w, Mr, , V, p] = c.vec
    const lineMax = w + q4(Mr), lineMin = w - q4(Mr)
    const q = (lineMax + p * b / 2 + c.fD * wrw) / bf
    const qa = I.qa * (c.temp ? (I.tempFac ?? 1) : 1)
    const qin = p + c.fD * T.Wb / T.A + I.hpad * I.gpad
    return { c, q, qa, lineMax, lineMin, qin, V, ok: q <= qa + 1e-9 }
  })
  const wq = asd.reduce((a, r) => (r.q / r.qa > a.q / a.qa ? r : a), asd[0])
  out.push(chk("G", L("Tekanan di bawah ringwall ≤ daya dukung izin", "Pressure under ringwall ≤ allowable bearing"), "PIP STE03020 / SNI 8460", wq.q, wq.qa, "Q", { note: wq.c.id, d: 1 }))
  const op = asd.find((r) => r.c.base === "A1") || asd[0]
  const ratio = op.q / Math.max(op.qin, 1e-6)
  out.push(chk("G", L("Keserasian tekanan ringwall/area dalam (operasi) ≈ 1 (beda penurunan)", "Ringwall/interior pressure compatibility (operating) ≈ 1 (differential settlement)"), "PIP STE03020 §4", Math.abs(ratio - 1), 0.5, "", { d: 2, info: true, note: `q_rw/q_in = ${ratio.toFixed(2)}` }))
  const noE = asd.filter((r) => !r.c.f.E)
  const upl = noE.reduce((a, r) => (r.lineMin < a.lineMin ? r : a), noE[0])
  out.push(chk("G", L("Beban garis shell minimum (non-gempa) ≥ 0 — gempa dicek dengan rasio J", "Minimum shell line load (non-seismic) ≥ 0 — seismic checked by ratio J"), "API 650 §5.12", upl.lineMin, 0, "W", { mode: "ge", note: upl.c.id, d: 2 }))
  out.push(chk("G", L("Lebar ringwall ≥ 300 mm", "Ringwall width ≥ 300 mm"), "PIP STE03020", b * 1000, 300, "mm", { mode: "ge", d: 0 }))
  // tarik melingkar: T = K(γ h²/2 + p h)·D/2, Tu = 1,6 T
  const pMax = Math.max(T.pOp, T.pTest)
  const Th = I.K0 * (I.gpad * hr * hr / 2 + pMax * hr) * D / 2
  const Tu = 1.6 * Th
  const AsH = Tu * 1000 / (0.9 * I.fy), AsHmin = 0.0025 * b * hr * 1e6
  const AsUse = Math.max(AsH, AsHmin)
  const nb = Math.max(2, Math.ceil(AsUse / (2 * Math.PI * I.dbH ** 2 / 4))) * 2
  const AsP = nb * Math.PI * I.dbH ** 2 / 4
  out.push(chk("S", L(`Tulangan hoop: As perlu ≤ As pasang (${nb} D${I.dbH}, separuh tiap muka)`, `Hoop steel: As req. ≤ As provided (${nb} D${I.dbH}, half per face)`), "PIP STE03020 / SNI 2847 §22.4", AsUse, AsP, "mm²", { d: 0, note: `Tu = ${Tu.toFixed(1)} kN` }))
  const fsServ = Th * 1000 / AsP
  out.push(chk("S", L("Tegangan baja hoop layan ≤ 0,4fy (kendali retak)", "Service hoop steel stress ≤ 0.4fy (crack control)"), "ACI 350 (praktik)", fsServ, 0.4 * I.fy, "MPa", { d: 0 }))
  // telapak ringwall (T terbalik)
  let foot = null
  if (bf > b) {
    const d = tf * 1000 - I.cover - I.db, proj = (bf - b) / 2
    let Mu = 0, Vu = 0, cm = ""
    for (const c of lrfdOf(combos)) {
      const [w, Mr, , , p] = c.vec
      const qu = (w + q4(Mr) + p * b / 2 + c.fD * wrw) / bf - c.fD * tf * GAMMA_C
      const m = qu * proj * proj / 2, v = qu * Math.max(proj - d / 1000, 0)
      if (m > Mu) { Mu = m; Vu = v; cm = c.id }
    }
    const f = asFlex(Mu, 1000, d, I.fc, I.fy), mbR = manBars(I), bars = (mbR && mbR.x.bot) || pickBars(Math.max(f.As || 0, rhoTS(I.fy) * 1000 * tf * 1000), Math.min(3 * tf * 1000, 450), I.db)
    out.push(...manChecks("S", L("Tulangan telapak ringwall", "Ringwall footing bars"), bars, rhoTS(I.fy) * 1000 * tf * 1000, Math.min(3 * tf * 1000, 450)))
    foot = { d, proj, Mu, Vu, bars }
    out.push(chk("S", L(`Lentur telapak ringwall (${bars.txt})`, `Ringwall footing flexure (${bars.txt})`), "SNI 2847 §13.2.7", Mu, phiMn(bars.As, 1000, d, I.fc, I.fy), "Mm", { note: cm, d: 1 }))
    out.push(chk("S", L("Geser satu arah telapak ringwall", "Ringwall footing one-way shear"), "SNI 2847 §22.5", Vu, 0.75 * vcOne(I.fc, 1, bars.As / (1000 * d), d) * d, "W", { note: cm, d: 1 }))
  } else out.push(chk("S", L("Geser satu arah: ringwall persegi tanpa telapak (tidak menentukan)", "One-way shear: rectangular ringwall without footing (not governing)"), "—", 0, 1, "", { info: true }))
  // tulangan vertikal/sengkang minimum
  const AsV = rhoTS(I.fy) * b * 1000 * 1000
  out.push(chk("S", L(`Sengkang/vertikal min ρ = ${rhoTS(I.fy)} (per meter keliling)`, `Min. vertical/stirrups ρ = ${rhoTS(I.fy)} (per metre)`), "SNI 2847 §24.4", AsV, AsV, "mm²", { info: true, d: 0, note: pickBars(AsV / 2, 300, 13).txt + " " + L("tiap muka", "each face") }))
  // pad kolom atap (pons)
  const pad = T.PcD > 0 ? columnPad(I, T, combos, out) : null
  return { checks: out, kind: "ring", asd, wq, Th, Tu, AsH, AsHmin, nb, AsP, foot, pad, wrw, bf }
}
function columnPad(I, T, combos, out) {
  const B = I.padB, t = I.padT, c = I.colB, d = t * 1000 - I.cover - I.db
  let qs = 0, cq = "", Pu = 0, cp = ""
  for (const k of asdOf(combos)) { const q = k.vec[5] / (B * B) + t * GAMMA_C + k.vec[4]; if (q > qs) { qs = q; cq = k.id } }
  for (const k of lrfdOf(combos)) if (k.vec[5] > Pu) { Pu = k.vec[5]; cp = k.id }
  out.push(chk("G", L("Tekanan di bawah pad kolom atap ≤ izin", "Pressure under roof-column pad ≤ allowable"), "SNI 8460", qs, I.qa, "Q", { note: cq, d: 1 }))
  const qu = Pu / (B * B)
  const Vp = Pu - qu * (c + d / 1000) ** 2, pc = { ...punch(Vp, c, d, I.fc), Pcol: Pu, combo: cp, lab: L("Pad kolom atap", "Roof-column pad") }
  out.push(chk("S", L(`Geser dua arah (pons) pad kolom atap (b0 = ${nf(pc.b0, 0)} mm)`, `Two-way (punching) shear of roof-column pad (b0 = ${nf(pc.b0, 0)} mm)`), "SNI 2847 §22.6", pc.vu, pc.phiVc, "MPa", { note: cp, d: 3 }))
  const proj = (B - c) / 2, Mu = qu * proj * proj / 2 / 1, Vu = qu * Math.max(proj - d / 1000, 0)
  const bars = pickBars(Math.max(asFlex(Mu, 1000, d, I.fc, I.fy).As || 0, rhoTS(I.fy) * 1000 * t * 1000), Math.min(3 * t * 1000, 450), I.db)
  out.push(chk("S", L(`Lentur pad kolom (${bars.txt})`, `Column pad flexure (${bars.txt})`), "SNI 2847 §13.2.7", Mu, phiMn(bars.As, 1000, d, I.fc, I.fy), "Mm", { note: cp, d: 1 }))
  out.push(chk("S", L("Geser satu arah pad kolom", "Column pad one-way shear"), "SNI 2847 §22.5", Vu, 0.75 * vcOne(I.fc, 1, bars.As / (1000 * d), d) * d, "W", { note: cp, d: 1 }))
  return { B, t, d, Pu, bars, punch: pc }
}

// ---------------------------------------------------------------- pelat penuh di atas tiang (pondasi dalam)
function piledTank(I, T, combos) {
  const Ds = I.D + 2 * I.proj
  const run = (J) => piledSlab(J, T, combos, (c) => { const [w, , Ms, V, p, Pc] = c.vec; const Ws = Math.PI * Ds * Ds / 4 * J.sh * GAMMA_C; return { P: w * Math.PI * I.D + p * T.A + c.fD * (Ws + T.Wb) + Pc * (I.nCol || 0), M: Ms + V * J.sh, V } }, { soil: I.soilDS, settle: I.settleOpt, pile: I.pileCtx })
  // tebal pelat otomatis: naik 50 mm sampai lentur, geser & pons (pelat dan tiang) memenuhi
  let sh = I.tAuto !== false ? Math.max(0.4, Math.round((I.pD / 1000 + 0.15) * 20) / 20) : I.sh, R = null
  for (let k = 0; k < 50; k++) {
    R = run({ ...I, sh })
    const conc = R.checks.filter((c) => /Pelat di atas tiang|Slab on piles|pons|punching/i.test(c.grp + c.item))
    if (I.tAuto === false || conc.every((c) => c.ok || c.info)) break
    sh = Math.round((sh + 0.05) * 100) / 100
  }
  R.sh = sh
  R.checks = R.checks.map((c) => ({ ...c, grp: /LRFD/.test(c.grp) && !/Tiang|Piles/.test(c.grp) ? "S" : c.grp }))
  // pons tiang (dari deepFooting) & pons kolom atap pada pelat di atas tiang
  const dP = sh * 1000 - I.cover - I.db
  let Pcu = 0, cPc = ""
  for (const c of lrfdOf(combos)) if (c.vec[5] > Pcu) { Pcu = c.vec[5]; cPc = c.id }
  if (Pcu > 0) {
    const pc = punch(Pcu, I.colB, dP, I.fc)
    R.checks.push(chk("S", L(`Geser dua arah (pons) kolom atap pada pelat (b0 = ${nf(pc.b0, 0)} mm, ${punchTxt(pc)})`, `Two-way (punching) shear of roof column on slab (b0 = ${nf(pc.b0, 0)} mm, ${punchTxt(pc)})`), "SNI 2847 §22.6", pc.vu, pc.phiVc, "MPa", { note: cPc, d: 3 }))
    R.punchCol = { ...pc, combo: cPc, lab: L("Kolom atap", "Roof column") }
  } else R.checks.push(chk("S", L("Pons kolom atap: atap swa-dukung, tanpa beban terpusat", "Roof-column punching: self-supported roof, no point load"), "—", 0, 1, "", { info: true }))
  if (R.wP) R.punchPile = { Pu: R.wP.R, b0: R.wP.b0, d: dP, vu: R.wP.v, phiVc: R.wP.cap, ur: R.wP.ur, aS: R.wP.edge ? 20 : 40, full: !R.wP.edge, combo: R.wP.combo, c: (R.pp && R.pp.Dhead) || I.pD / 1000, circ: true, lab: L("Tiang", "Pile") }
  R.wq = null
  return R
}

// ---------------------------------------------------------------- RINGWALL DI ATAS TIANG (pondasi dalam): ringwall = balok cincin (pile cap menerus)
// di atas 1 atau 2 baris tiang pada keliling shell; lantai dalam di atas urugan pad (didukung tanah).
// Beban garis per kombinasi: w shell + berat ringwall + cairan di atas b/2 dalam → P = Σw·πD; M = Mrw + V·h; Pi = P/n ± M·x/Σx².
// Balok cincin (LRFD): wu = Ru,maks/s (s = jarak busur), M− = wu·ln²/11 (atas, di atas tiang), M+ = wu·ln²/16 (bawah), Vu pada d dari muka tiang,
// tarik hoop dari tekanan lateral urugan + cairan (PIP STE03020), pons tiang dengan keliling terpotong lebar balok.
function piledRing(I, T, combos) {
  const out = [], D = I.D, R0 = D / 2, ctx = { soil: I.soilDS, settle: I.settleOpt, pile: I.pileCtx }
  const zp = Math.max(I.rh - (I.z0 || 0), 0.3), sp = spacing(I), sp1 = singlePile(I, I.soilDS, zp), pp = sp1.pp, Dh = pp.Dhead || pp.D
  const ce = Math.max(Dh / 2 + 0.15, I.pLay === "grid" ? I.pce : sp.ce * 0.5)
  const asdC = asdOf(combos), lrC = lrfdOf(combos), tf = I.tempFac ?? 1, q4 = (M) => 4 * M / (Math.PI * D * D)
  // tata letak: jarak busur s (otomatis: terbesar yang memenuhi; 1 baris dulu, lalu 2 baris zig-zag)
  const lay = (rows, s) => {
    // 2 baris zig-zag: n sama per baris, baris luar digeser π/n; g dinaikkan sampai jarak diagonal ≥ s_min; tali busur ≥ s_min
    const nMx = (R) => Math.floor(Math.PI / Math.asin(Math.min(1, sp.s / (2 * R))) + 1e-9)
    const build = (g) => {
      const rr = rows === 2 ? [R0 - g / 2, R0 + g / 2] : [R0], nMax = nMx(rr[0]), n = Math.max(Math.min(6, nMax), Math.min(Math.ceil(2 * Math.PI * R0 / s - 1e-9), nMax)), piles = []
      rr.forEach((R, k) => { const off = k ? Math.PI / n : 0; for (let j = 0; j < n; j++) { const a = off + 2 * Math.PI * j / n; piles.push({ x: R * Math.cos(a), y: R * Math.sin(a), row: k }) } })
      let dMin = 99; for (let i = 0; i < piles.length; i++) for (let j = i + 1; j < piles.length; j++) dMin = Math.min(dMin, Math.hypot(piles[i].x - piles[j].x, piles[i].y - piles[j].y))
      return { piles, dMin }
    }
    let g = rows === 2 ? Math.max(sp.s * 0.87, 2.5 * sp.D) : 0, B = build(g)
    for (let k = 0; rows === 2 && B.dMin < sp.s - 1e-6 && k < 60; k++) { g = Math.round((g + 0.05) * 100) / 100; B = build(g) }
    const b = Math.max(I.rb, g + 2 * ce), piles = B.piles, dMin = B.dMin
    return { rows, g, b, piles, s, n: piles.length, sArc: 2 * Math.PI * R0 / (piles.length / rows), dMin }
  }
  const tot = (c, L0) => { const [w, Mr, , V, p] = c.vec, wrw = L0.b * I.rh * GAMMA_C; return { P: (w + c.fD * wrw + p * L0.b / 2) * Math.PI * D, M: Mr + V * I.rh, V, wl: w + c.fD * wrw + p * L0.b / 2 } }
  const react = (L0, t) => { const Sx2 = L0.piles.reduce((a, q) => a + q.x * q.x, 0), n = L0.n, Pi = L0.piles.map((q) => t.P / n + (Sx2 > 0 ? t.M * q.x / Sx2 : 0)); return { Pi, max: Math.max(...Pi), min: Math.min(...Pi), H: t.V / n, P: t.P } }
  const worstOf = (L0) => { const k = L0.piles.length / L0.rows, Eg = pp.helical ? 1 : 1 - Math.atan(sp.D / Math.max(L0.sArc, 1e-6)) * 180 / Math.PI * ((L0.rows - 1) * k + (k - 1) * L0.rows) / (90 * L0.rows * k)
    let w = 0; for (const c of asdC) { const pk = react(L0, tot(c, L0)), f = c.temp ? tf : 1; w = Math.max(w, pk.max / (sp1.Qad * Eg * f), -pk.min / (sp1.Qat * f)) } return w }
  let L0 = null
  if (I.pLay === "grid") L0 = lay(I.pRows === 2 ? 2 : 1, Math.max(I.psx, 0.5))
  else {
    const rowsTry = I.pRows === 2 ? [2] : I.pRows === 1 ? [1] : [1, 2], sMax = Math.max(Math.min(8 * sp.D, 3.0), sp.s)
    for (const rows of rowsTry) {
      for (let sv = sMax; sv >= sp.s - 1e-9; sv = Math.round((sv - 0.05) * 100) / 100) { L0 = lay(rows, sv); if (worstOf(L0) <= 1) break }
      if (worstOf(L0) <= 1) break
    }
  }
  const b = L0.b, n = L0.n, wrw = b * I.rh * GAMMA_C
  const m = { shape: "circle", B: D + b, L: D + b, Df: zp, t: I.rh, piles: L0.piles, eqGrid: [Math.round(n / L0.rows), L0.rows], ring: true, ringIn: R0 - b / 2 }
  const asd = asdC.map((c) => { const t = tot(c, L0); return { c, R: { P: t.P, Mx: 0, My: t.M, H: t.V }, pk: react(L0, t), wl: t.wl } })
  const lrfd = lrC.map((c) => { const t = tot(c, L0); return { c, R: { P: t.P, Mx: 0, My: t.M, H: t.V }, pk: react(L0, t), wl: t.wl } })
  const dbS = 13, d = I.rh * 1000 - I.cover - dbS - I.dbH / 2
  const I2 = { ...I, psx: Math.min(L0.dMin, L0.sArc), pce: ce }
  const gF = deepFooting(I2, { ...ctx, capFc: I.fc }, m, { asd, lrfd, d }, { tempFac: I.tempFac })
  // tepi & pons dihitung ulang untuk balok cincin (dua tepi: dalam & luar)
  const gC = L("Ringwall di atas tiang (LRFD)", "Ringwall on piles (LRFD)")
  out.push(...gF.checks.filter((c) => !/Pile cap|pons tiang|Tepi cap|Cap edge/i.test(c.grp + " " + c.item)))
  const eMin = Math.min(...L0.piles.map((q) => { const r = Math.hypot(q.x, q.y); return Math.min(r - (R0 - b / 2), R0 + b / 2 - r) }))
  out.push(chk("G", isHel(I) ? L("Tepi ringwall dari sisi pelat bracket ≥ 150 mm", "Ringwall edge beyond bracket plate ≥ 150 mm") : L("Tepi ringwall dari sisi tiang ≥ 150 mm", "Ringwall edge beyond pile face ≥ 150 mm"), "PIP STC01015 / IBC 1810", (eMin - Dh / 2) * 1000, 150, "mm", { mode: "ge", d: 0 }))
  out.push(chk("G", L("Lebar ringwall ≥ 300 mm", "Ringwall width ≥ 300 mm"), "PIP STE03020", b * 1000, 300, "mm", { mode: "ge", d: 0, note: b > I.rb + 1e-6 ? L(`dinaikkan dari ${nf(I.rb, 2)} m agar muat ${L0.rows} baris tiang`, `widened from ${nf(I.rb, 2)} m to fit ${L0.rows} pile rows`) : "" }))
  // balok cincin: lentur & geser dari reaksi tiang terbesar
  let Ru = 0, cR = ""
  for (const r of lrfd) if (r.pk.max > Ru) { Ru = r.pk.max; cR = r.c.id }
  const sB = L0.sArc, wu = Ru * L0.rows / sB, ln = Math.max(sB - 0.89 * Dh, 0.3)
  const Mneg = wu * ln * ln / 11, Mpos = wu * ln * ln / 16, bmm = b * 1000
  const AsMin = Math.max(0.25 * sqfc(I.fc) / I.fy, 1.4 / I.fy) * bmm * d
  const nOf = (As) => Math.max(2, Math.ceil(As / (Math.PI * I.dbH ** 2 / 4)))
  const fT = asFlex(Mneg, bmm, d, I.fc, I.fy), fB = asFlex(Mpos, bmm, d, I.fc, I.fy)
  const AsOf = (f) => (isFinite(f.As) ? f.As : 0.025 * bmm * d)        // penampang tidak cukup: batas atas tulangan, pemeriksaan akan gagal
  const nTop = nOf(Math.max(AsOf(fT), AsMin)), nBot = nOf(Math.max(AsOf(fB), AsMin)), Ab = Math.PI * I.dbH ** 2 / 4
  out.push(chk(gC, L(`Lentur negatif di atas tiang (atas, ${nTop} D${I.dbH})`, `Negative moment over piles (top, ${nTop} D${I.dbH})`), "SNI 2847 §9.5; koef. ACI wu·ln²/11", Mneg, phiMn(nTop * Ab, bmm, d, I.fc, I.fy), "M", { note: cR, d: 1 }))
  out.push(chk(gC, L(`Lentur positif lapangan (bawah, ${nBot} D${I.dbH})`, `Positive span moment (bottom, ${nBot} D${I.dbH})`), "SNI 2847 §9.5; koef. ACI wu·ln²/16", Mpos, phiMn(nBot * Ab, bmm, d, I.fc, I.fy), "M", { note: cR, d: 1 }))
  // geser balok: Vc = 0,17λ√fc'·b·d (dengan sengkang minimum), Vs dari sengkang D13 2 kaki
  const Vu = wu * Math.max(sB / 2 - Dh / 2 - d / 1000, 0), Vc = 0.17 * sqfc(I.fc) * bmm * d / 1000, Av = 2 * Math.PI * dbS ** 2 / 4
  const AvsMin = Math.max(0.062 * sqfc(I.fc), 0.35) * bmm / I.fy, AvsReq = Math.max((Vu / 0.75 - Vc) * 1000 / (I.fy * d), Vu > 0.375 * Vc ? AvsMin : 0)
  const sSt = Math.max(75, Math.min(Math.floor((AvsReq > 0 ? Av / AvsReq : 1e9) / 25) * 25, Math.floor(d / 2 / 25) * 25, 600)), Vs = Av * I.fy * d / sSt / 1000
  out.push(chk(gC, L(`Geser balok cincin pada d dari muka tiang (sengkang D${dbS}-${sSt})`, `Ring beam shear at d from pile face (D${dbS}-${sSt} stirrups)`), "SNI 2847 §22.5, §9.6.3", Vu, 0.75 * (Vc + Vs), "F", { note: cR, d: 1 }))
  // pons tiang menembus balok cincin (keliling terpotong tepi dalam/luar)
  const c0 = 0.886 * Dh
  let wP = null
  for (const r of lrfd) L0.piles.forEach((q, j) => { const Rj = r.pk.Pi[j]; if (Rj <= 0) return; const rad = Math.hypot(q.x, q.y), pc = punch(Rj, c0, d, I.fc, { eIn: rad - (R0 - b / 2), eOut: R0 + b / 2 - rad }); if (!wP || pc.ur > wP.ur) wP = { ...pc, combo: r.c.id } })
  if (wP) out.push(chk(gC, L(`Pons tiang menembus ringwall (b0 = ${nf(wP.b0, 0)} mm, ${punchTxt(wP)})`, `Pile punching through ringwall (b0 = ${nf(wP.b0, 0)} mm, ${punchTxt(wP)})`), "SNI 2847 §22.6, §13.4.2", wP.vu, wP.phiVc, "MPa", { note: wP.combo, d: 3 }))
  // tarik hoop (tekanan lateral urugan pad + cairan)
  const pMax = Math.max(T.pOp, T.pTest), Th = I.K0 * (I.gpad * I.rh * I.rh / 2 + pMax * I.rh) * D / 2, Tu = 1.6 * Th
  const AsH = Math.max(Tu * 1000 / (0.9 * I.fy), 0.0025 * b * I.rh * 1e6), nb = Math.max(2, Math.ceil(AsH / (2 * Ab))) * 2, AsP = nb * Ab
  out.push(chk(gC, L(`Tulangan hoop (sisi): As perlu ≤ As pasang (${nb} D${I.dbH}, di luar tulangan lentur)`, `Hoop steel (side faces): As req. ≤ As provided (${nb} D${I.dbH}, in addition to flexural bars)`), "PIP STE03020 / SNI 2847 §22.4", AsH, AsP, "mm²", { d: 0, note: `Tu = ${nf(Tu, 1)} kN` }))
  out.push(chk(gC, L("Tegangan baja hoop layan ≤ 0,4fy (kendali retak)", "Service hoop steel stress ≤ 0.4fy (crack control)"), "ACI 350 (praktik)", Th * 1000 / AsP, 0.4 * I.fy, "MPa", { d: 0 }))
  out.push(chk("G", L("Lantai dalam di atas urugan pad (didukung tanah): penurunan tengah tangki dicek terpisah", "Interior floor on pad fill (soil-supported): tank centre settlement checked separately"), "API 653 Annex B", 0, 1, "", { info: true }))
  const pad = T.PcD > 0 ? columnPad(I, T, combos, out) : null
  const wC = gF.wC
  return { ...gF, checks: out, kind: "pring", m, asd, lrfd, d, n, nRows: L0.rows, gRow: L0.g, sArc: sB, b, zp, wrw, wu, ln, Mneg, Mpos, Vu, Vc, Vs, sSt, nTop, nBot, Th, Tu, AsH, nb, AsP, punchPile: wP ? { ...wP, lab: L("Tiang", "Pile") } : null, pad, sp1, Ru, cR, ce,
    D: pp.D, Dh, wq: null, Qac: gF.Qac, wCmax: wC ? wC.a.pk.max : 0, autoOk: worstOf(L0) <= 1, sUse: sB, nAx: (asd.reduce((a, r) => Math.max(a, r.R.P), 0)) / sp1.Qad }
}

// ---------------------------------------------------------------- pelat penuh
function slab(I, T, combos) {
  const out = [], a = I.D / 2, Ds = I.D + 2 * I.proj, R = Ds / 2, h = I.sh, nu = 0.2
  const geo = makeGeo(planPoly("circle", Ds), 64)
  const As_ = geo.A, Wsl = As_ * h * GAMMA_C
  const tot = (c) => {
    const [w, , Ms, V, p, Pc] = c.vec
    const P = w * Math.PI * I.D + p * T.A + c.fD * (Wsl + T.Wb) + Pc * (I.nCol || 0)
    return { P, M: Ms + V * h, V }
  }
  const asd = asdOf(combos).map((c) => {
    const t = tot(c), pr = pressure(geo, t.P, 0, t.M)
    const qa = I.qa * (c.temp ? (I.tempFac ?? 1) : 1)
    const e = t.M / t.P, fsOT = e > 1e-9 ? R / e : Infinity, fsSL = t.V > 1e-9 ? I.muB * t.P / t.V : Infinity
    return { c, ...t, pr, qa, fsOT, fsSL, reqOT: c.stab ? 1.0 : 1.5, reqSL: c.stab ? 1.0 : 1.5, reqC: c.temp ? (I.minContact ?? 0.5) : 1 }
  })
  const W = (arr, f) => arr.reduce((x, y) => (f(y) > f(x) ? y : x), arr[0])
  const wq = W(asd, (r) => r.pr.qmax / r.qa)
  out.push(chk("G", L("Tekanan tanah maks ≤ daya dukung izin", "Max soil pressure ≤ allowable bearing"), "SNI 8460:2017", wq.pr.qmax, wq.qa, "Q", { note: wq.c.id, d: 1 }))
  out.push(...contactChecks(asd, "G", { minContact: I.minContact }))
  const wo = W(asd, (r) => r.reqOT / Math.max(r.fsOT, 1e-9))
  out.push(chk("G", L("Faktor aman guling", "Overturning safety factor"), "PIP STC01015", wo.fsOT, wo.reqOT, "", { mode: "ge", note: wo.c.id }))
  const ws = W(asd, (r) => r.reqSL / Math.max(r.fsSL, 1e-9))
  out.push(chk("G", L("Faktor aman geser", "Sliding safety factor"), "PIP STC01015", ws.fsSL, ws.reqSL, "", { mode: "ge", note: ws.c.id }))
  out.push(chk("G", L("Tonjolan pelat di luar shell ≥ 300 mm", "Slab projection beyond shell ≥ 300 mm"), "PIP STE03020", I.proj * 1000, 300, "mm", { mode: "ge", d: 0 }))
  // LRFD: pelat kaku → q = q0 + g·x
  const d = h * 1000 - I.cover - I.db, dm = d / 1000
  let Mc = 0, Mbi = 0, Mt = 0, Vc = 0, Vi = 0, cMc = "", cMt = "", cVc = "", cVi = "", Pcu = 0, cPc = ""
  for (const c of lrfdOf(combos)) {
    const t = tot(c), pr = pressure(geo, t.P, 0, t.M)
    if (!(pr.mode === "full" || pr.mode === "partial")) continue
    const wu = c.fD * (h * GAMMA_C + T.Wb / T.A)
    const qEdge = pr.q0 + Math.abs(pr.gx) * R, q0 = t.P / As_
    const mc = (qEdge - wu) * I.proj * I.proj / 2, vc = (qEdge - wu) * Math.max(I.proj - dm, 0)
    const win = q0 - c.vec[4] - wu
    const q1 = Math.abs(pr.gx) * a
    const mCenter = (3 + nu) * win * a * a / 16, mLin = (5 + nu) * q1 * a * a * 0.3849 / 48
    const mt = Math.max(0, mCenter) + mLin, mb = Math.max(0, -mCenter) + mLin
    const vi = Math.abs(win) * Math.max(a - dm, 0) / 2 + q1 * a / 3
    if (Math.max(mc, mb) > Math.max(Mc, Mbi)) { Mc = mc; Mbi = mb; cMc = c.id }
    if (mt > Mt) { Mt = mt; cMt = c.id }
    if (vc > Vc) { Vc = vc; cVc = c.id }
    if (vi > Vi) { Vi = vi; cVi = c.id }
    if (c.vec[5] > Pcu) { Pcu = c.vec[5]; cPc = c.id }
  }
  const smax = Math.min(3 * h * 1000, 450), half = 0.5 * rhoTS(I.fy) * 1000 * h * 1000
  const Mb = Math.max(Mc, Mbi)
  const mbS = manBars(I)
  const bot = (mbS && mbS.x.bot) || pickBars(Math.max(asFlex(Mb, 1000, d, I.fc, I.fy).As || 0, half), smax, I.db)
  const top = (mbS && mbS.x.top) || pickBars(Math.max(asFlex(Mt, 1000, d, I.fc, I.fy).As || 0, half), smax, I.db)
  out.push(...manChecks("S", L("Tulangan bawah pelat (dua arah)", "Slab bottom bars (both ways)"), bot, half, smax), ...manChecks("S", L("Tulangan atas pelat (dua arah)", "Slab top bars (both ways)"), top, half, smax))
  out.push(chk("S", L(`Lentur bawah (kantilever di luar shell & interior) (${bot.txt} dua arah)`, `Bottom flexure (cantilever outside shell & interior) (${bot.txt} both ways)`), "SNI 2847 §22.3; Timoshenko", Mb, phiMn(bot.As, 1000, d, I.fc, I.fy), "Mm", { note: cMc, d: 1 }))
  out.push(chk("S", L(`Lentur atas interior (${top.txt} dua arah)`, `Top flexure, interior (${top.txt} both ways)`), "SNI 2847 §22.3; Timoshenko", Mt, phiMn(top.As, 1000, d, I.fc, I.fy), "Mm", { note: cMt, d: 1 }))
  out.push(chk("S", L("Geser satu arah pada d di luar shell (kantilever)", "One-way shear at d outside shell (cantilever)"), "SNI 2847 §22.5", Vc, 0.75 * vcOne(I.fc, 1, bot.As / (1000 * d), d) * d, "W", { note: cVc, d: 1 }))
  out.push(chk("S", L("Geser satu arah pada d di dalam shell", "One-way shear at d inside shell"), "SNI 2847 §22.5", Vi, 0.75 * vcOne(I.fc, 1, Math.min(bot.As, top.As) / (1000 * d), d) * d, "W", { note: cVi, d: 1 }))
  let punchCol = null
  if (Pcu > 0) {
    // reaksi tanah di dalam penampang kritis mengurangi Vu (q rata-rata LRFD), konservatif diabaikan
    punchCol = { ...punch(Pcu, I.colB, d, I.fc), combo: cPc, lab: L("Kolom atap", "Roof column") }
    out.push(chk("S", L(`Geser dua arah (pons) kolom atap pada pelat (b0 = ${nf(punchCol.b0, 0)} mm)`, `Two-way (punching) shear of roof column on slab (b0 = ${nf(punchCol.b0, 0)} mm)`), "SNI 2847 §22.6", punchCol.vu, punchCol.phiVc, "MPa", { note: cPc, d: 3 }))
  } else out.push(chk("S", L("Pons kolom atap: atap swa-dukung, tanpa beban terpusat kolom", "Roof-column punching: self-supported roof, no column point load"), "—", 0, 1, "", { info: true }))
  out.push(chk("S", L("Tebal pelat ≥ 150 mm di atas tulangan bawah", "Slab depth ≥ 150 mm above bottom bars"), "SNI 2847 §13.3.1.2", d, 150, "mm", { mode: "ge", d: 0 }))
  return { checks: out, kind: "slab", asd, wq, geo, Ds, d, Mc, Mbi, Mt, Vc, Vi, bot, top, Wsl, punchCol }
}
