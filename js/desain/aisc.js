// Kekuatan batang baja AISC 360-22 (= SNI 1729:2020) LRFD untuk profil I/H, pipa bulat, dan HSS persegi dari js/desain/sections.js.
// Satuan: mm, MPa, N, N·mm → hasil kN & kN·m. Fungsi murni, diuji di tests/suite_desain.js.
export const E_ST = 200000, G_ST = 77200
const sq = Math.sqrt

// elemen penampang untuk kelangsingan (Tabel B4.1a/b)
function elems(S) {
  if (S.kind === "pipe") return { Dt: S.D / S.t }
  if (S.kind === "box") return { bf: (S.bf - 3 * S.t) / S.t, hw: (S.d - 3 * S.t) / S.t, b: S.bf - 3 * S.t, h: S.d - 3 * S.t, t: S.t }
  const h = S.d - 2 * S.tf - 2 * (S.r || 0)
  return { bf: S.bf / (2 * S.tf), hw: h / S.tw, b: S.bf / 2, h, tf: S.tf, tw: S.tw }
}

// ---------------------------------------------------------------- tekan (E3, E4, E7)
// Lcx, Lcy, Lcz: panjang tekuk efektif sumbu kuat, lemah, torsi (mm)
export function compression(S, Fy, Lcx, Lcy, Lcz = Lcy, E = E_ST) {
  const lx = Lcx / S.rx, ly = Lcy / S.ry, lam = Math.max(lx, ly)
  let Fe = Math.PI ** 2 * E / (lam * lam), mode = lx >= ly ? "x" : "y"
  if (S.kind === "I" && S.Cw > 0) {             // E4-2 torsi (simetris ganda)
    const Fet = (Math.PI ** 2 * E * S.Cw / (Lcz * Lcz) + G_ST * S.J) / (S.Ix + S.Iy)
    if (Fet < Fe) { Fe = Fet; mode = "z" }
  }
  const Fcr = Fy / Fe <= 2.25 ? 0.658 ** (Fy / Fe) * Fy : 0.877 * Fe
  // E7 elemen langsing: lebar efektif
  const el = elems(S), k = sq(E / Fy)
  let Ae = S.A, slender = false
  const eff = (b, t, lam0, lr, c1, c2) => {
    if (lam0 <= lr * sq(Fy / Fcr)) return 0
    const Fel = (c2 * lr / lam0) ** 2 * Fy, be = Math.min(b, b * (1 - c1 * sq(Fel / Fcr)) * sq(Fel / Fcr))
    slender = true; return (b - be) * t
  }
  if (S.kind === "I") { Ae -= 4 * eff(el.b, el.tf, el.bf, 0.56 * k, 0.22, 1.49); Ae -= eff(el.h, el.tw, el.hw, 1.49 * k, 0.18, 1.31) }
  else if (S.kind === "box") { Ae -= 2 * eff(el.b, el.t, el.bf, 1.40 * k, 0.20, 1.38); Ae -= 2 * eff(el.h, el.t, el.hw, 1.40 * k, 0.20, 1.38) }
  else if (S.kind === "pipe" && el.Dt > 0.11 * E / Fy) { slender = true; Ae = S.A * Math.min(1, 0.038 * E / (Fy * el.Dt) + 2 / 3) }
  const Pn = Fcr * Ae
  return { lx, ly, lam, Fe, Fcr, Ae, slender, mode, Pn: Pn / 1e3, phiPn: 0.9 * Pn / 1e3 }
}
export const tension = (S, Fy) => ({ Pn: Fy * S.A / 1e3, phiPn: 0.9 * Fy * S.A / 1e3 })

// ---------------------------------------------------------------- lentur sumbu kuat (F2, F3, F7, F8)
export function flexure(S, Fy, Lb, Cb = 1, E = E_ST) {
  const Mp = Fy * S.Zx, el = elems(S), k = sq(E / Fy)
  if (S.kind === "pipe") {
    const Dt = el.Dt, lp = 0.07 * E / Fy, lr = 0.31 * E / Fy
    const Mn = Dt <= lp ? Mp : Dt <= lr ? (0.021 * E / Dt + Fy) * S.Sx : 0.33 * E / Dt * S.Sx
    return { Mp: Mp / 1e6, Mn: Mn / 1e6, phiMn: 0.9 * Mn / 1e6, ls: Dt <= lp ? "Mp" : Dt <= lr ? "FLB-nk" : "FLB-l", cls: Dt <= lp ? "kompak" : Dt <= lr ? "nonkompak" : "langsing" }
  }
  if (S.kind === "box") {
    let Mn = Mp, ls = "Mp"
    if (el.bf > 1.12 * k) { Mn = Math.min(Mn, Mp - (Mp - Fy * S.Sx) * (3.57 * el.bf / k - 4.0)); ls = "FLB" }
    if (el.hw > 2.42 * k) { Mn = Math.min(Mn, Mp - (Mp - Fy * S.Sx) * (0.305 * el.hw / k - 0.738)); ls = "WLB" }
    Mn = Math.min(Mn, Mp)
    return { Mp: Mp / 1e6, Mn: Mn / 1e6, phiMn: 0.9 * Mn / 1e6, ls, cls: ls === "Mp" ? "kompak" : "nonkompak" }
  }
  // profil I simetris ganda, badan kompak
  const Sx = S.Sx, ry = S.ry, rts = S.rts, J = S.J, ho = S.ho, c = 1
  const Lp = 1.76 * ry * k, jc = J * c / (Sx * ho)
  const Lr = 1.95 * rts * E / (0.7 * Fy) * sq(jc + sq(jc * jc + 6.76 * (0.7 * Fy / E) ** 2))
  let Mltb, ls
  if (Lb <= Lp) { Mltb = Mp; ls = "Mp" }
  else if (Lb <= Lr) { Mltb = Math.min(Cb * (Mp - (Mp - 0.7 * Fy * Sx) * (Lb - Lp) / (Lr - Lp)), Mp); ls = "LTB-inelastis" }
  else { const Fcr = Cb * Math.PI ** 2 * E / (Lb / rts) ** 2 * sq(1 + 0.078 * jc * (Lb / rts) ** 2); Mltb = Math.min(Fcr * Sx, Mp); ls = "LTB-elastis" }
  const lpf = 0.38 * k, lrf = 1.0 * k
  let Mflb = Mp
  if (el.bf > lpf) Mflb = el.bf <= lrf ? Mp - (Mp - 0.7 * Fy * Sx) * (el.bf - lpf) / (lrf - lpf) : 0.9 * E * Math.min(Math.max(4 / sq(el.hw), 0.35), 0.76) * Sx / (el.bf * el.bf)
  const Mn = Math.min(Mltb, Mflb)
  return { Mp: Mp / 1e6, Mn: Mn / 1e6, phiMn: 0.9 * Mn / 1e6, Lp, Lr, ls: Mflb < Mltb ? "FLB" : ls, cls: el.bf <= lpf ? "kompak" : el.bf <= lrf ? "nonkompak" : "langsing", webOK: el.hw <= 3.76 * k }
}
// Cb (F1-1) dari momen |Mmax|, |MA|, |MB|, |MC| segmen tak terkekang
export const cbOf = (Mmax, MA, MB, MC) => (Mmax > 1e-12 ? Math.min(12.5 * Mmax / (2.5 * Mmax + 3 * MA + 4 * MB + 3 * MC), 3) : 1)

// ---------------------------------------------------------------- geser (G2, G4, G5)
export function shear(S, Fy, E = E_ST) {
  const el = elems(S)
  if (S.kind === "pipe") { const Fcr = Math.min(0.78 * E / el.Dt ** 1.5, 0.6 * Fy); return { Vn: Fcr * S.A / 2 / 1e3, phi: 0.9, phiVn: 0.9 * Fcr * S.A / 2 / 1e3, Cv: 1 } }
  const kv = 5.34, lim = 1.10 * sq(kv * E / Fy)
  if (S.kind === "box") { const h = S.d - 3 * S.t, Aw = 2 * h * S.t, lw = h / S.t, Cv = lw <= lim ? 1 : lim / lw; return { Vn: 0.6 * Fy * Aw * Cv / 1e3, phi: 0.9, phiVn: 0.54 * Fy * Aw * Cv / 1e3, Cv, Aw } }
  const Aw = S.d * S.tw, hw = el.hw
  const rolled = hw <= 2.24 * sq(E / Fy), Cv = rolled || hw <= lim ? 1 : lim / hw, phi = rolled ? 1.0 : 0.9
  return { Vn: 0.6 * Fy * Aw * Cv / 1e3, phi, phiVn: phi * 0.6 * Fy * Aw * Cv / 1e3, Cv, Aw }
}

// ---------------------------------------------------------------- interaksi (H1-1) & B1 (Lampiran 8)
export function h1(Pr, Pc, Mr, Mc) {
  const p = Pc > 0 ? Pr / Pc : 0, mm = Mc > 0 ? Mr / Mc : 0
  return p >= 0.2 ? { ur: p + 8 / 9 * mm, eq: "H1-1a", p, m: mm } : { ur: p / 2 + mm, eq: "H1-1b", p, m: mm }
}
// Pr tekan (kN), EIs (kN·m², sudah direduksi DAM), L (m), Cm
export const b1 = (Pr, EIs, L, Cm = 1) => { if (!(Pr > 0)) return 1; const Pe1 = Math.PI ** 2 * EIs / (L * L); return Pr >= Pe1 ? Infinity : Math.max(Cm / (1 - Pr / Pe1), 1) }
