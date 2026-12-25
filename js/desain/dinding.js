// Mesin bersama dinding penahan tanah & tanggul tangki (per 1 m panjang dinding). Satuan: m, kN, kPa, derajat.
// Sumbu: x dari ujung kaki (toe) ke arah timbunan / isi, y dari dasar telapak ke atas.
//  • koefisien: Rankine timbunan miring, Coulomb, Mononobe–Okabe (Kramer 1996; AASHTO LRFD A11.3.1), diam (Jaky, Kézdi), pasif Rankine
//  • geometri: kantilever beton bertulang (batang, kaki, tumit, kunci geser) atau gravitasi trapesium (pasangan batu / beton massa)
//  • stabilitas: guling, geser (gesek + adhesi + pasif), eksentrisitas, daya dukung (distribusi trapesium / segitiga)
//  • gaya dalam LRFD batang, tumit & kaki dari tekanan dasar terfaktor; tegangan penampang dinding gravitasi
// Kantilever memakai bidang punggung semu (vertikal di ujung tumit, δ = β): tanah di atas tumit ikut berat dinding. Gravitasi memakai
// punggung sebenarnya (Coulomb, θ = kemiringan punggung, + bila tanah menumpang di punggung / dasar lebih lebar).
import { L, rad, deg, GAMMA_W, CODE } from "./core.js"
import { asFlex, pickBars, phiMn, rhoTS, vcOne, ldh, barsOf, lamS, sqfc } from "./rc.js"

// ---------------------------------------------------------------- koefisien tekanan tanah
// Rankine timbunan miring β (punggung vertikal); gaya sejajar lereng (Das, Principles of Foundation Engineering §13)
export function kRankine(phi, b = 0) {
  const f = rad(phi), be = rad(Math.min(Math.max(b, 0), phi)), cb = Math.cos(be), r = Math.sqrt(Math.max(cb * cb - Math.cos(f) ** 2, 0))
  return cb * (cb - r) / (cb + r)
}
export const kPassive = (phi) => Math.tan(rad(45 + phi / 2)) ** 2
// diam: Jaky 1 − sinφ, timbunan miring (1 − sinφ)(1 + sinβ) (Kézdi)
export const kRest = (phi, b = 0) => (1 - Math.sin(rad(phi))) * (1 + Math.sin(rad(Math.max(b, 0))))
export const psiOf = (kh, kv = 0) => deg(Math.atan(kh / Math.max(1 - kv, 1e-6)))
// Mononobe–Okabe (ψ = 0 → Coulomb). th = sudut punggung dari vertikal, d = sudut gesek dinding, b = kemiringan timbunan.
// Gaya P = ½·K·γ·H²·(1 − kv) (H = tinggi vertikal) bersudut (d + th) di bawah horizontal. φ − β − ψ < 0 → tak ada solusi: sin dibatasi 0 (lim = true).
export function kMO(phi, d, th, b, psi = 0) {
  const f = rad(phi), dl = rad(d), t = rad(th), be = rad(b), p = rad(psi)
  const lim = f - be - p < -1e-9
  const s = Math.sin(f + dl) * Math.max(Math.sin(f - be - p), 0)
  const r = Math.sqrt(s / (Math.cos(dl + t + p) * Math.cos(be - t)))
  return { K: Math.cos(f - t - p) ** 2 / (Math.cos(p) * Math.cos(t) ** 2 * Math.cos(dl + t + p) * (1 + r) ** 2), lim }
}
export const kCoulomb = (phi, d, th, b) => kMO(phi, d, th, b, 0).K
// koefisien gempa horizontal: kh = f·PGA_M (SNI 8460:2017 / AASHTO 11.6.5.2: f = 0,5 bila dinding boleh bergeser 25–50 mm, 1,0 bila kaku);
// PGA_M dari tab Gempa tidak tersedia → pendekatan PGA_M ≈ SDS/2,5 (SNI 1726 §6.10.4 / ASCE 7 §11.8.3: PGA_M ≈ 0,4·SDS)
export const khAuto = (SDS, f = 0.5, pga = 0) => f * (pga > 0 ? pga : SDS / 2.5)

// ---------------------------------------------------------------- poligon
export function polyProps(p) {
  let A = 0, cx = 0, cy = 0
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length], c = x1 * y2 - x2 * y1
    A += c; cx += (x1 + x2) * c; cy += (y1 + y2) * c
  }
  if (Math.abs(A) < 1e-12) return { A: 0, x: p.length ? p[0][0] : 0, y: p.length ? p[0][1] : 0 }
  return { A: Math.abs(A) / 2, x: cx / (3 * A), y: cy / (3 * A) }
}
// potong poligon dengan setengah bidang f(titik) ≥ 0 (f linear) — Sutherland–Hodgman
export function clipHalf(p, f) {
  const out = []
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], fa = f(a), fb = f(b)
    if (fa >= 0) out.push(a)
    if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]) }
  }
  return out.length >= 3 ? out : []
}
// berat potongan dengan γ di atas MAT dan γsat di bawah (tegangan total; tekanan angkat dihitung terpisah)
function weighOf(p, g, gs, hw) {
  if (!p.length) return { W: 0, x: 0, y: 0, A: 0 }
  const up = hw > -1e8 ? clipHalf(p, (q) => q[1] - hw) : p, dn = hw > -1e8 ? clipHalf(p, (q) => hw - q[1]) : []
  const a = polyProps(up), b = polyProps(dn), W = a.A * g + b.A * gs
  return W > 0 ? { W, x: (a.A * g * a.x + b.A * gs * b.x) / W, y: (a.A * g * a.y + b.A * gs * b.y) / W, A: a.A + b.A } : { W: 0, x: 0, y: 0, A: 0 }
}

// ---------------------------------------------------------------- geometri
// g: { type: "cant" | "grav", H (puncak dinding dari dasar telapak), Hb (muka timbunan / isi di punggung dari dasar telapak), Df (dasar telapak di
//      bawah muka tanah depan), cant: B, tb, toe, tt, tbs, hk, bk, keyAt ("stem" | "heel" | "toe"); grav: B, bt, n1 (kemiringan muka depan h:v) }
export function wallGeom(g) {
  const err = (id, en) => { throw new Error(L(id, en)) }
  if (!(g.H > 0.2)) err("Tinggi dinding H harus > 0,2 m.", "Wall height H must be > 0.2 m.")
  if (g.Hb > g.H + 1e-9) err("Muka timbunan/isi di punggung tidak boleh di atas puncak dinding.", "The retained level cannot be above the top of the wall.")
  if (g.type === "grav") {
    const xt0 = g.n1 * g.H, xt1 = xt0 + g.bt, n2 = (g.B - xt1) / g.H
    if (!(g.bt >= 0.15)) err("Lebar puncak dinding gravitasi minimal 0,15 m.", "Gravity wall crest width must be at least 0.15 m.")
    if (n2 < -0.3) err("Lebar dasar terlalu kecil untuk lebar puncak dan kemiringan muka depan (punggung menggantung).", "The base is too narrow for the crest width and front batter (overhanging back).")
    const body = [[0, 0], [g.B, 0], [xt1, g.H], [xt0, g.H]]
    return { type: "grav", B: g.B, H: g.H, Hb: g.Hb, Df: g.Df, n1: g.n1, n2, bt: g.bt, om: deg(Math.atan(n2)), pcs: [{ nm: "body", lab: L("Badan dinding", "Wall body"), p: body }],
      back: (y) => g.B - n2 * y, front: (y) => g.n1 * y, xTop: xt0, toe: 0, heel: 0, tb: 0 }
  }
  const x0 = g.toe, x1 = g.toe + g.tbs, heel = g.B - x1
  if (g.tb <= 0.15 || g.tb >= g.H - 0.3) err("Tebal telapak harus 0,15 m … H − 0,3 m.", "Base thickness must be 0.15 m … H − 0.3 m.")
  if (g.tt < 0.15 || g.tbs < g.tt - 1e-9) err("Tebal batang: atas ≥ 0,15 m dan bawah ≥ atas.", "Stem thickness: top ≥ 0.15 m and bottom ≥ top.")
  if (g.toe < 0 || heel < -1e-9) err("Lebar dasar B harus ≥ kaki + tebal batang bawah.", "Base width B must be ≥ toe + stem bottom thickness.")
  const back = (y) => (y <= g.tb ? x1 : x1 + (g.tt - g.tbs) * (y - g.tb) / (g.H - g.tb))
  const pcs = [{ nm: "stem", lab: L("Batang dinding", "Stem"), p: [[x0, g.tb], [x1, g.tb], [x0 + g.tt, g.H], [x0, g.H]] },
    { nm: "base", lab: L("Telapak", "Base slab"), p: [[0, 0], [g.B, 0], [g.B, g.tb], [0, g.tb]] }]
  if (g.hk > 0.01 && g.bk > 0.01) {
    const xk = g.keyAt === "heel" ? g.B - g.bk : g.keyAt === "toe" ? 0 : Math.max(x1 - g.bk, 0)
    pcs.push({ nm: "key", lab: L("Kunci geser", "Shear key"), p: [[xk, 0], [xk, -g.hk], [xk + g.bk, -g.hk], [xk + g.bk, 0]], xk })
  }
  return { type: "cant", B: g.B, H: g.H, Hb: g.Hb, Df: g.Df, tb: g.tb, toe: g.toe, tt: g.tt, tbs: g.tbs, heel, x1, back, front: () => x0, pcs, om: 0, hk: g.hk > 0.01 && g.bk > 0.01 ? g.hk : 0, bk: g.bk, keyAt: g.keyAt }
}

// ---------------------------------------------------------------- tekanan pada bidang vertikal y0 … y1 (integrasi numerik)
// tanah: γ di atas MAT hw, γ' = γsat − γw di bawah; p = K·σv' − 2c√K ≥ 0 (retak tarik); beban merata q → K·q; air: γw·(hw − y)
// hasil gaya per satuan tinggi vertikal (sepanjang arah gaya) + lengan dari dasar telapak (y = 0)
export function thrust(o) {
  const { y0, y1, K, c = 0, g, gs = g, q = 0, n = 240 } = o
  const hw = Math.min(o.hw ?? -1, y1), gp = gs - GAMMA_W, dy = (y1 - y0) / n, sk = 2 * c * Math.sqrt(K)
  const sv = (y) => (y >= hw ? g * (y1 - y) : g * (y1 - hw) + gp * (hw - y))
  const r = { Ps: 0, Ms: 0, Pq: 0, Mq: 0, Pw: 0, Mw: 0 }
  if (y1 - y0 < 1e-9) return { Ps: 0, ys: y0, Pq: 0, yq: y0, Pw: 0, yw: y0, sv0: 0, at: () => ({ ps: 0, pq: 0, pw: 0 }) }
  for (let i = 0; i < n; i++) {
    const y = y1 - (i + 0.5) * dy, s = sv(y), p0 = Math.max(K * s - sk, 0), p1 = Math.max(K * (s + q) - sk, 0), u = GAMMA_W * Math.max(hw - y, 0)
    r.Ps += p0 * dy; r.Ms += p0 * dy * y; r.Pq += (p1 - p0) * dy; r.Mq += (p1 - p0) * dy * y; r.Pw += u * dy; r.Mw += u * dy * y
  }
  return { Ps: r.Ps, ys: r.Ps > 0 ? r.Ms / r.Ps : y0 + (y1 - y0) / 3, Pq: r.Pq, yq: r.Pq > 0 ? r.Mq / r.Pq : (y0 + y1) / 2, Pw: r.Pw, yw: r.Pw > 0 ? r.Mw / r.Pw : y0, sv0: sv(y0),
    at: (y) => { const s = sv(y), p0 = Math.max(K * s - sk, 0); return { ps: p0, pq: Math.max(K * (s + q) - sk, 0) - p0, pw: GAMMA_W * Math.max(hw - y, 0) } } }
}

// ---------------------------------------------------------------- tekanan dasar dari N dan letak resultan x̄ (dari ujung kaki)
export function basePress(N, xb, B) {
  if (!(N > 0) || xb <= 0 || xb >= B) return { qmax: Infinity, qmin: 0, c: 0, e: B / 2 - xb, over: true, at: () => 0 }
  const e = B / 2 - xb
  if (Math.abs(e) <= B / 6 + 1e-12) {
    const k = 12 * N * e / B ** 3
    return { qmax: N / B * (1 + 6 * Math.abs(e) / B), qmin: N / B * (1 - 6 * Math.abs(e) / B), c: B, e, over: false, at: (x) => N / B + k * (B / 2 - x) }
  }
  if (e > 0) { const c = 3 * xb; return { qmax: 2 * N / c, qmin: 0, c, e, over: false, at: (x) => (x <= c ? 2 * N / c * (1 - x / c) : 0) } }
  const c = 3 * (B - xb)
  return { qmax: 2 * N / c, qmin: 0, c, e, over: false, at: (x) => (x >= B - c ? 2 * N / c * (1 - (B - x) / c) : 0) }
}

// ---------------------------------------------------------------- analisis lengkap
// I: { g (geometri, lihat wallGeom), gc (γ bahan dinding), ret: { kind: "soil" | "liquid", g, gs, phi, c, d (δ, gravitasi), b (β), q, hw, state
//      ("active" | "rest"), gL (cairan), yG (muka tanah di atas tumit, cairan) }, fd: { mu, ca, gF, phiF, cF, pass, pIgn, pRed, hwf, qa, fqaE },
//      seis: { kh, kv, fqE } | null, crit: { fsOT, fsSL, fsOTe, fsSLe, eS, eE }, rc: {...} | null (kantilever), mas: { fa, muJ } (gravitasi) }
export function analyzeWall(I) {
  const G = wallGeom(I.g), r = I.ret, fd = I.fd, B = G.B, liq = r.kind === "liquid", cant = G.type === "cant"
  const items = [], add = (t, lab, V, H, x, y, o = {}) => { if (Math.abs(V) > 1e-9 || Math.abs(H) > 1e-9) items.push({ t, lab, V, H, x, y, ...o }) }
  // berat dinding
  G.pcs.forEach((pc) => { const pr = polyProps(pc.p); pc.A = pr.A; pc.x = pr.x; pc.y = pr.y; pc.W = pr.A * I.gc; add("D", pc.lab, pc.W, 0, pr.x, pr.y, { pc: pc.nm }) })
  // isi di atas tumit (kantilever): tanah sampai muka timbunan miring, atau tanah penutup + cairan (tanggul)
  const fill = []
  let yTop = G.Hb, xs = 0
  if (cant) {
    xs = G.back(G.Hb)
    if (liq) {
      const yG = Math.min(Math.max(r.yG ?? G.tb, G.tb), G.Hb)
      if (yG > G.tb + 1e-6) fill.push({ nm: "soil", lab: L("Tanah di atas tumit", "Soil over heel"), p: [[G.x1, G.tb], [B, G.tb], [B, yG], [G.back(yG), yG]], g: r.g, gs: r.gs ?? r.g, t: "S" })
      fill.push({ nm: "liq", lab: L("Cairan di atas tumit", "Liquid over heel"), p: [[G.back(yG), yG], [B, yG], [B, G.Hb], [xs, G.Hb]], g: r.gL, gs: r.gL, t: "Fv" })
    } else {
      yTop = G.Hb + Math.max(B - xs, 0) * Math.tan(rad(r.b || 0))
      fill.push({ nm: "soil", lab: L("Tanah di atas tumit", "Soil over heel"), p: [[G.x1, G.tb], [B, G.tb], [B, yTop], [xs, G.Hb]], g: r.g, gs: r.gs ?? r.g, t: "S" })
    }
    fill.forEach((f) => { const w = weighOf(f.p, f.g, f.gs, liq ? -1e9 : r.hw ?? -1); Object.assign(f, w); add(f.t, f.lab, w.W, 0, w.x, w.y, { fill: f.nm }) })
  }
  // koefisien & arah gaya pada bidang punggung
  const th0 = cant ? 0 : G.om
  let K, a, src
  if (liq) { K = 1 / Math.cos(rad(th0)); a = th0; src = "liquid" }
  else if (cant && r.state === "rest") { K = kRest(r.phi, r.b); a = 0; src = "rest" }
  else if (cant) { K = kMO(r.phi, r.b, 0, r.b).K; a = r.b; src = "rankine" }
  else { K = kCoulomb(r.phi, r.d, th0, r.b); a = r.d + th0; src = "coulomb" }
  const ca = Math.cos(rad(a)), sa = Math.sin(rad(a)), xB = (y) => (cant ? B : G.back(y))
  const hw = liq ? -1 : Math.max(r.hw ?? 0, 0) > 0 ? r.hw : -1
  const th = thrust({ y0: 0, y1: yTop, K, c: liq ? 0 : r.c || 0, g: liq ? r.gL : r.g, gs: liq ? r.gL : r.gs ?? r.g, q: liq ? 0 : r.q || 0, hw })
  const T = liq ? "F" : "H"
  add(T, liq ? L("Tekanan cairan (horizontal)", "Liquid pressure (horizontal)") : L("Tekanan tanah aktif Pa·cos", "Active earth thrust Pa·cos"), 0, th.Ps * ca, xB(th.ys), th.ys, { thr: "s" })
  add(T, liq ? L("Tekanan cairan (vertikal)", "Liquid pressure (vertical)") : L("Tekanan tanah Pa·sin", "Earth thrust Pa·sin"), th.Ps * sa, 0, xB(th.ys), th.ys, { thr: "s" })
  if (th.Pq > 0) { add("L", L("Beban merata (lateral)", "Surcharge (lateral)"), 0, th.Pq * ca, xB(th.yq), th.yq, { thr: "q" }); add("L", L("Beban merata (komponen vertikal)", "Surcharge (vertical component)"), th.Pq * sa, 0, xB(th.yq), th.yq, { thr: "q" }) }
  if (th.Pw > 0) {
    add("W", L("Tekanan air (lateral)", "Water pressure (lateral)"), 0, th.Pw, xB(th.yw), th.yw)
    if (!cant && G.n2 > 0) add("W", L("Tekanan air pada punggung miring (vertikal)", "Water on battered back (vertical)"), th.Pw * G.n2, 0, xB(th.yw), th.yw)
  }
  // air depan & tekanan angkat
  const hwf = Math.max(fd.hwf || 0, 0), uh = GAMMA_W * Math.max(hw, 0), ut = GAMMA_W * hwf
  if (hwf > 0) add("W", L("Tekanan air depan (menahan)", "Front water pressure (resisting)"), 0, -0.5 * GAMMA_W * hwf * hwf, 0, hwf / 3)
  if (uh + ut > 0) add("W", L("Tekanan angkat di bawah dasar", "Uplift under the base"), -(uh + ut) / 2 * B, 0, B * (ut + 2 * uh) / (3 * (ut + uh)), 0, { up: true })
  // beban merata vertikal di atas tumit & tanah di atas kaki (daya dukung saja)
  if (cant && !liq && r.q > 0) add("Lv", L("Beban merata di atas tumit", "Surcharge over heel"), r.q * (B - xs), 0, (xs + B) / 2, yTop)
  const dCov = Math.max(G.Df - G.tb, 0)
  if (cant && dCov > 0 && G.toe > 0) add("Ts", L("Tanah di atas kaki", "Soil over toe"), fd.gF * G.toe * dCov, 0, G.toe / 2, G.tb + dCov / 2)
  if (!cant && G.n1 > 0 && G.Df > 0) add("Ts", L("Tanah di depan muka miring", "Soil against battered front"), fd.gF * 0.5 * G.n1 * G.Df ** 2, 0, G.n1 * G.Df / 3, G.Df * 2 / 3)
  // gempa (bukan untuk cairan): ΔPAE Mononobe–Okabe di 0,6·H (Seed–Whitman), inersia dinding (+ tanah di atas tumit, bidang semu)
  let E = null
  if (I.seis && I.seis.kh > 0 && !liq) {
    const { kh, kv = 0, fqE = 0.5 } = I.seis, psi = psiOf(kh, kv), mo = kMO(r.phi, cant ? r.b : r.d, th0, r.b, psi), Hp = yTop
    const KE = r.state === "rest" && cant ? Math.max(mo.K, K) : mo.K, dK = Math.max((1 - kv) * KE - K, 0), ge = th.sv0 / Math.max(Hp, 1e-9)
    const dP = 0.5 * ge * Hp * Hp * dK, yE = 0.6 * Hp
    E = { kh, kv, psi, KE, dK, dP, yE, lim: mo.lim, ge, Hp, Pqe: fqE * (r.q || 0) * Hp * (1 - kv) * KE, fqE }
    add("E", "ΔPAE·cos (Mononobe–Okabe)", 0, dP * ca, xB(yE), yE)
    add("E", "ΔPAE·sin", dP * sa, 0, xB(yE), yE)
    G.pcs.forEach((pc) => add("E", `${L("Inersia", "Inertia")} kh·W — ${pc.lab}`, 0, kh * pc.W, pc.x, pc.y, { pc: pc.nm }))
    fill.forEach((f) => add("E", `${L("Inersia", "Inertia")} kh·W — ${f.lab}`, 0, kh * f.W, f.x, f.y, { fill: f.nm }))
    if (E.Pqe > 0) { add("Le", L("Beban merata saat gempa (lateral)", "Seismic-case surcharge (lateral)"), 0, E.Pqe * ca, xB(Hp / 2), Hp / 2); add("Le", L("Beban merata saat gempa (vertikal)", "Seismic-case surcharge (vertical)"), E.Pqe * sa, 0, xB(Hp / 2), Hp / 2) }
  }
  // tahanan pasif di depan (Rankine, abaikan pIgn teratas), sampai dasar kunci geser
  const Kp = kPassive(fd.phiF || 0), dPas = G.Df + (cant ? G.hk : 0), d1 = Math.min(Math.max(fd.pIgn || 0, 0), dPas)
  const Pp = fd.pass ? (0.5 * Kp * fd.gF * (dPas ** 2 - d1 ** 2) + 2 * (fd.cF || 0) * Math.sqrt(Kp) * (dPas - d1)) * (fd.pRed ?? 1) : 0
  const cr = I.crit
  const evalCase = (id, lab, f, o = {}) => {
    let N = 0, Mr = 0, Mo = 0, Hd = 0, Hr = 0
    for (const it of items) {
      const k = f[it.t] || 0; if (!k) continue
      const V = it.V * k, H = it.H * k
      N += V; if (V >= 0) Mr += V * it.x; else Mo += -V * it.x
      if (H >= 0) { Mo += H * it.y; Hd += H } else { Mr += -H * it.y; Hr += -H }
    }
    const xb = N > 0 ? (Mr - Mo) / N : -1, pr = basePress(N, xb, B), cLen = pr.over ? 0 : pr.c
    const fr = (fd.mu || 0) * Math.max(N, 0), adh = (fd.ca || 0) * cLen, Rs = fr + adh + Pp + Hr
    return { id, lab, f, N, Mr, Mo, Hd, Hr, fsOT: Mo > 0 ? Mr / Mo : Infinity, xb, e: B / 2 - xb, pr, fsSL: Hd > 0 ? Rs / Hd : Infinity, fr, adh, Pp, Rs, ...o }
  }
  const fS = liq ? { D: 1, S: 1, F: 1, Fv: 1, W: 1 } : { D: 1, S: 1, H: 1, W: 1, L: 1 }
  const cases = [], bear = (c, f2) => { const b = evalCase(c.id + "b", c.lab, f2); c.qmax = Math.max(c.pr.qmax, b.pr.qmax); c.qb = b; return c }
  const cS = evalCase(liq ? "F" : "S", liq ? L("Cairan penuh (tumpahan)", "Full liquid (spill)") : L("Statis", "Static"), fS, { fsOTr: cr.fsOT, fsSLr: cr.fsSL, eDiv: cr.eS, fqa: 1 })
  cases.push(bear(cS, { ...fS, Lv: 1, Ts: 1 }))
  if (E) {
    const kD = 1 - E.kv, fE = { D: kD, S: kD, H: 1, W: 1, E: 1, Le: 1 }
    cases.push(bear(evalCase("E", L("Gempa", "Seismic"), fE, { fsOTr: cr.fsOTe, fsSLr: cr.fsSLe, eDiv: cr.eE, fqa: fd.fqaE || 1 }), { ...fE, Ts: 1 }))
  }
  cases.forEach((c) => { c.qa = fd.qa * c.fqa; c.okOT = c.fsOT >= c.fsOTr - 1e-9; c.okSL = c.fsSL >= c.fsSLr - 1e-9; c.okE = !c.pr.over && Math.abs(c.e) <= B / c.eDiv + 1e-9; c.okQ = !c.pr.over && c.qmax <= c.qa + 1e-9; c.ok = c.okOT && c.okSL && c.okE && c.okQ })
  const R = { G, items, fill, K: { K, a, src, Kp, E }, th, yTop, xs, Pp, dPas, d1, cases, evalCase, liq, cant, hw, hwf, I }
  if (cant && I.rc) R.st = cantStruct(R)
  if (!cant && I.mas) R.sec = gravSections(R)
  return R
}

// ---------------------------------------------------------------- struktur dinding kantilever (LRFD, per 1 m)
// kombinasi: S1 1,2D + 1,6H + 1,6L, S2 0,9D + 1,6H + 1,6L (tanpa L vertikal); gempa E1 1,2D + 1,6H + 1,0E + Le, E2 0,9D + 1,6H + 1,0E;
// cairan (tanggul) F1 1,4D + 1,4F, F2 0,9D + 1,4F (ACI 350: Mu × Sd untuk lentur). Tekanan dasar terfaktor dari resultan terfaktor.
export const COMBOS = (liq, seis) => liq
  ? [{ id: "F1", lab: "1,4D + 1,4F", f: { D: 1.4, S: 1.4, F: 1.4, Fv: 1.4, W: 1.6 } }, { id: "F2", lab: "0,9D + 1,4F", f: { D: 0.9, S: 0.9, F: 1.4, Fv: 1.4, W: 1.6 } }]
  : [{ id: "S1", lab: "1,2D + 1,6H + 1,6L", f: { D: 1.2, S: 1.2, H: 1.6, W: 1.6, L: 1.6, Lv: 1.6 } }, { id: "S2", lab: "0,9D + 1,6H + 1,6L", f: { D: 0.9, S: 0.9, H: 1.6, W: 1.6, L: 1.6 } },
    ...(seis ? [{ id: "E1", lab: "1,2D + 1,6H + 1,0E + 0,5L", f: { D: 1.2, S: 1.2, H: 1.6, W: 1.6, E: 1, Le: 1 } }, { id: "E2", lab: "0,9D + 1,6H + 1,0E", f: { D: 0.9, S: 0.9, H: 1.6, W: 1.6, E: 1 } }] : [])]
function cantStruct(R) {
  const { G, I, K, liq } = R, rc = I.rc, r = I.ret, B = G.B, tb = G.tb, xh = G.x1, ca = Math.cos(rad(K.a)), E = K.E
  const combos = COMBOS(liq, !!E)
  // tekanan pada batang (punggung batang, dari muka timbunan / cairan di punggung) di atas penampang ys
  const stemAt = (ys) => {
    const t = thrust({ y0: ys, y1: G.Hb, K: K.K, c: liq ? 0 : r.c || 0, g: liq ? r.gL : r.g, gs: liq ? r.gL : r.gs ?? r.g, q: liq ? 0 : r.q || 0, hw: R.hw, n: 160 })
    const o = { H: { V: t.Ps * ca, M: t.Ps * ca * (t.ys - ys) }, L: { V: t.Pq * ca, M: t.Pq * ca * (t.yq - ys) }, W: { V: t.Pw, M: t.Pw * (t.yw - ys) }, E: { V: 0, M: 0 }, Le: { V: 0, M: 0 } }
    if (liq) { o.F = o.H; o.H = { V: 0, M: 0 } }
    if (E) {
      const hs = Math.max(G.Hb - ys, 0), dP = 0.5 * E.ge * hs * hs * E.dK
      const stem = G.pcs.find((p) => p.nm === "stem"), up = polyProps(clipHalf(stem.p, (q) => q[1] - ys)), Wi = E.kh * up.A * I.gc
      o.E = { V: dP * ca + Wi, M: dP * ca * 0.6 * hs + Wi * (up.y - ys) }
      o.Le = { V: E.Pqe * ca * hs / Math.max(E.Hp, 1e-9), M: E.Pqe * ca * hs / Math.max(E.Hp, 1e-9) * hs / 2 }
    }
    return o
  }
  const fac = (o, f) => Object.keys(o).reduce((s, k) => ({ V: s.V + (f[k] || 0) * o[k].V, M: s.M + (f[k] || 0) * o[k].M }), { V: 0, M: 0 })
  const cover = rc.cover, db = (k) => rc.man === "man" ? rc[k + "D"] : rc[k + "D"] || 16
  const dS = G.tbs * 1000 - cover - db("s") / 2, dB = G.tb * 1000 - rc.coverB - db("b") / 2
  const s0 = stemAt(tb), s1 = stemAt(Math.min(tb + dS / 1000, G.Hb))
  const uplift = (x) => GAMMA_W * (R.hwf + (Math.max(R.hw, 0) - R.hwf) * x / B)
  const sv0 = R.cases[0].pr
  const res = combos.map((cb) => {
    const c = R.evalCase(cb.id, cb.lab, cb.f), f = cb.f
    // resultan terfaktor di luar dasar → tekanan dasar layan × 1,6 (pendekatan; stabilitas layan sudah diperiksa terpisah)
    const pr = c.pr.over ? { over: true, at: (x) => 1.6 * (sv0.over ? 0 : sv0.at(x)) } : c.pr
    const st = fac(s0, f), sv = fac(s1, f)
    // tumit: ke bawah = berat tumit + tanah/cairan di atas tumit (x ≥ xh) + beban merata + Pv di ujung; ke atas = tekanan dasar + angkat
    let Vd = 0, Md = 0
    const wH = I.gc * tb, nh = 40, dx = G.heel / nh
    Vd += (f.D || 0) * wH * G.heel; Md += (f.D || 0) * wH * G.heel * G.heel / 2
    for (const fl of R.fill) {
      const pc = clipHalf(fl.p, (q) => q[0] - xh); if (!pc.length) continue
      const w = weighOf(pc, fl.g, fl.gs, liq ? -1e9 : R.hw), k = f[fl.t] || 0
      Vd += k * w.W; Md += k * w.W * (w.x - xh)
    }
    if (!liq && r.q > 0) { const k = f.Lv || 0, a = Math.max(R.xs, xh); Vd += k * r.q * (B - a); Md += k * r.q * (B - a) * ((a + B) / 2 - xh) }
    for (const it of R.items) if (it.V > 0 && (it.thr || it.t === "E" && !it.pc && !it.fill || it.t === "Le") && Math.abs(it.x - B) < 1e-6) { const k = f[it.t] || 0; Vd += k * it.V; Md += k * it.V * (B - xh) }
    let Vu = 0, Mu = 0
    for (let i = 0; i < nh; i++) { const x = xh + (i + 0.5) * dx, q = pr.at(x) + (f.W || 0) * uplift(x); Vu += q * dx; Mu += q * dx * (x - xh) }
    const heel = { V: Vd - Vu, M: Md - Mu }
    // kaki: ke atas tekanan dasar + angkat, ke bawah berat kaki (tanah di atas kaki diabaikan — konservatif); geser di d dari muka batang
    // (ACI 318 §13.2.7.2), momen di muka batang
    let Vt = 0, Mt = 0
    const nt = 60, dxt = G.toe / nt, xv = Math.max(G.toe - dB / 1000, 0)
    for (let i = 0; i < nt; i++) { const x = (i + 0.5) * dxt, q = pr.at(x) + (f.W || 0) * uplift(x); if (x <= xv) Vt += q * dxt; Mt += q * dxt * (G.toe - x) }
    const wt = (f.D || 0) * I.gc * tb
    const toe = { V: Vt - wt * xv, M: Mt - wt * G.toe * G.toe / 2, over: !!pr.over }
    heel.over = !!pr.over
    return { ...cb, c, stem: st, stemV: sv, heel, toe }
  })
  const env = (k, fn) => res.reduce((a, x) => (Math.abs(fn(x)) > Math.abs(a.v) ? { v: fn(x), id: x.id } : a), { v: 0, id: "" })
  const Sd = liq ? rc.Sd || 1 : 1
  const mk = (nm, Mu, Vu, h, cov, key) => {
    const dbp = db(key), d = h * 1000 - cov - dbp / 2, M = Math.abs(Mu.v) * Sd
    const fl = asFlex(M, 1000, d, rc.fc, rc.fy), Amin = rhoTS(rc.fy) * 1000 * h * 1000, smax = Math.min(3 * h * 1000, 450)
    const need = Math.max(fl.As || 0, Amin), V = Math.abs(Vu.v)
    let bars = rc.man === "man" ? barsOf(rc[key + "D"], rc[key + "S"]) : pickBars(need, smax, dbp), shAs = false
    let phiVc = 0.75 * vcOne(rc.fc, 1, bars.As / (1000 * d), d) * d
    // ACI 318-19 (vc ∝ ρw^⅓): bila geser kurang, tulangan tarik ditambah dulu (sampai ρw 1 %) sebelum penampang ditebalkan
    if (rc.man !== "man" && CODE.aci !== "14" && V > phiVc && V <= 0.75 * 0.42 * sqfc(rc.fc) * d) {
      const rq = Math.pow(V / (0.75 * 0.66 * lamS(d) * sqfc(rc.fc) * d), 3)
      if (rq <= 0.01) { const b2 = pickBars(Math.max(need, rq * 1000 * d * 1.002), smax, dbp); if (b2.As > bars.As) { bars = b2; shAs = true; phiVc = 0.75 * vcOne(rc.fc, 1, bars.As / (1000 * d), d) * d } }
    }
    return { nm, Mu: M, MuRaw: Mu.v, gov: Mu.id, Vu: V, govV: Vu.id, h, d, AsReq: fl.As, ok: fl.ok, Amin, smax, bars, shAs, phiMn: phiMn(bars.As, 1000, d, rc.fc, rc.fy), phiVc }
  }
  const stem = mk(L("Batang (dasar)", "Stem (base)"), env("s", (x) => x.stem.M), env("v", (x) => x.stemV.V), G.tbs, cover, "s")
  const heel = mk(L("Tumit (muka batang)", "Heel (stem face)"), env("h", (x) => x.heel.M), env("hv", (x) => x.heel.V), tb, rc.coverB, "b")
  const toe = mk(L("Kaki (muka batang)", "Toe (stem face)"), env("t", (x) => x.toe.M), env("tv", (x) => x.toe.V), tb, rc.coverB, "b")
  heel.face = heel.MuRaw >= 0 ? "top" : "bot"; toe.face = toe.MuRaw >= 0 ? "bot" : "top"
  // tulangan horizontal batang (ACI 318 §11.6: ρt 0,0020, dua muka) & pembagi telapak (0,0018)
  const tAvg = (G.tt + G.tbs) / 2, Ah = 0.002 * 1000 * tAvg * 1000 / 2, Ab = rhoTS(rc.fy) * 1000 * tb * 1000 / 2
  const hor = rc.man === "man" ? barsOf(rc.hD, rc.hS) : pickBars(Ah, Math.min(3 * tAvg * 1000, 450), rc.hD || 13)
  const dist = rc.man === "man" ? barsOf(rc.hD, rc.hS) : pickBars(Ab, Math.min(3 * tb * 1000, 450), rc.hD || 13)
  // penyaluran kait tulangan batang ke telapak
  const ldhS = ldh(stem.bars.db, rc.fy, rc.fc), avail = tb * 1000 - rc.coverB - (heel.bars ? heel.bars.db : 16)
  return { combos: res, stem, heel, toe, hor, dist, Ah, Ab, ldh: ldhS, ldhAvail: avail, Sd, tAvg }
}

// ---------------------------------------------------------------- tegangan penampang dinding gravitasi (¼, ½, ¾ H dan dasar badan)
function gravSections(R) {
  const { G, I, K } = R, r = I.ret, ms = I.mas, liq = R.liq, ca = Math.cos(rad(K.a)), sa = Math.sin(rad(K.a)), body = G.pcs[0], E = K.E
  const lv = [0, 0.25, 0.5, 0.75].map((k) => k * G.H)
  const at = (y, seis) => {
    const pc = clipHalf(body.p, (q) => q[1] - y), pr = polyProps(pc), W = pr.A * I.gc * (seis ? 1 - E.kv : 1)
    const xf = G.front(y), xb = G.back(y), w = xb - xf, xc = (xf + xb) / 2
    const F = []
    F.push({ V: W, H: seis ? E.kh * pr.A * I.gc : 0, x: pr.x, y: pr.y })
    if (G.Hb > y + 1e-6) {
      const t = thrust({ y0: y, y1: G.Hb, K: K.K, c: liq ? 0 : r.c || 0, g: liq ? r.gL : r.g, gs: liq ? r.gL : r.gs ?? r.g, q: liq ? 0 : r.q || 0, hw: R.hw, n: 160 })
      const qf = seis ? 0 : 1
      F.push({ V: t.Ps * sa, H: t.Ps * ca, x: G.back(t.ys), y: t.ys }, { V: qf * t.Pq * sa, H: qf * t.Pq * ca, x: G.back(t.yq), y: t.yq }, { V: t.Pw * Math.max(G.n2, 0), H: t.Pw, x: G.back(t.yw), y: t.yw })
      if (seis) {
        const hs = G.Hb - y, dP = 0.5 * E.ge * hs * hs * E.dK, Pq = E.Pqe * hs / Math.max(E.Hp, 1e-9)
        F.push({ V: dP * sa, H: dP * ca, x: G.back(y + 0.6 * hs), y: y + 0.6 * hs }, { V: Pq * sa, H: Pq * ca, x: G.back(y + hs / 2), y: y + hs / 2 })
      }
    }
    let N = 0, Mv = 0, Hs = 0, Mh = 0
    for (const f of F) { N += f.V; Mv += f.V * f.x; Hs += f.H; Mh += f.H * (f.y - y) }
    const xr = N > 0 ? (Mv - Mh) / N : xf, e = xc - xr
    const ae = Math.abs(e), smax = ae <= w / 6 ? N / w * (1 + 6 * ae / w) : ae < w / 2 ? 2 * N / (3 * (w / 2 - ae)) : Infinity
    return { y, w, N, H: Hs, e, smax, smin: ae <= w / 6 ? N / w * (1 - 6 * ae / w) : 0, fsJ: Hs > 0 ? ms.muJ * N / Hs : Infinity }
  }
  return { S: lv.map((y) => at(y, false)), E: E ? lv.map((y) => at(y, true)) : null }
}

// ---------------------------------------------------------------- ukuran otomatis
// kantilever: tb ≈ H/10, batang bawah ≈ H/10 (≥ 0,25 m), atas 0,25 m (≥ 0,20), kaki ≈ B/3; B naik 0,05 m sampai guling, geser, e & q
// memenuhi semua kasus; geser belum cukup pada B ≤ 1,0·H → kunci geser di bawah batang (0,3 … 1,2 m); lalu tebal dinaikkan sampai geser
// beton & penulangan memenuhi
const up05 = (v) => +(Math.ceil(v / 0.05 - 1e-9) * 0.05).toFixed(2)
export function sizeCant(I0) {
  const H = I0.g.H, run = (g) => analyzeWall({ ...I0, g, fd: { ...I0.fd, qa: I0.fd.qaFn ? I0.fd.qaFn(g.B, g.Df) : I0.fd.qa } })
  const stab = (c) => c.okOT && c.okE && c.okQ
  // lebar dasar (dan kunci geser) untuk tebal tertentu
  const width = (th) => {
    let R = null, g = null
    for (let B = up05(Math.max(0.4 * H, th.tbs + 0.3)); B <= 2.5 * H + 1e-9; B = +(B + 0.05).toFixed(2)) {
      g = { ...I0.g, ...th, B, toe: Math.max(0.3, up05(B / 3)), hk: 0, bk: 0 }
      if (g.toe + g.tbs > g.B) continue
      try { R = run(g) } catch (e) { continue }
      if (!R.cases.every(stab)) continue
      if (R.cases.every((c) => c.okSL)) return { g, R, found: true, gov: L("stabilitas guling / eksentrisitas / daya dukung", "overturning / eccentricity / bearing") }
      if (B < 0.6 * H - 1e-9) continue
      for (let hk = 0.3; hk <= 1.2 + 1e-9; hk = +(hk + 0.1).toFixed(1)) {
        const gk = { ...g, hk, bk: g.tbs, keyAt: "stem" }
        let Rk; try { Rk = run(gk) } catch (e) { continue }
        if (Rk.cases.every((c) => c.okSL && stab(c))) return { g: gk, R: Rk, found: true, gov: L(`geser → kunci geser ${nfx(hk)} m`, `sliding → shear key ${hk.toFixed(1)} m`) }
      }
    }
    return { g, R: g ? run(g) : null, found: false, gov: L("tidak tercapai pada B ≤ 2,5H — periksa data tanah / beban", "not reached at B ≤ 2.5H — check soil / loads") }
  }
  const t0 = up05(H / 10), th = { tb: Math.max(0.3, t0), tbs: Math.max(0.25, t0), tt: Math.min(Math.max(0.2, t0), 0.25) }
  let res = null
  for (let pass = 0; pass < 40; pass++) {
    res = width(th)
    if (!res.found || !res.R.st) return res
    const st = res.R.st
    let ch = false
    if (st.stem.Vu > st.stem.phiVc || !st.stem.ok) { th.tbs = +(th.tbs + 0.05).toFixed(2); ch = true }
    if (st.heel.Vu > st.heel.phiVc || st.toe.Vu > st.toe.phiVc || !st.heel.ok || !st.toe.ok || st.ldh > st.ldhAvail) { th.tb = +(th.tb + 0.05).toFixed(2); ch = true }
    if (!ch || th.tb >= H - 0.35) return res
  }
  return res
}
const nfx = (v) => String(+v.toFixed(2)).replace(".", ",")
// gravitasi: lebar puncak ≈ 0,12H (≥ 0,30 m), muka depan sesuai masukan; B naik sampai stabilitas & tegangan penampang memenuhi
export function sizeGrav(I0) {
  const H = I0.g.H, bt = Math.max(0.3, up05(0.12 * H))
  let R = null, g = null
  for (let B = up05(Math.max(0.35 * H, bt + I0.g.n1 * H)); B <= 2.0 * H + 1e-9; B = +(B + 0.05).toFixed(2)) {
    g = { ...I0.g, bt, B }
    try { R = analyzeWall({ ...I0, g, fd: { ...I0.fd, qa: I0.fd.qaFn ? I0.fd.qaFn(g.B, g.Df) : I0.fd.qa } }) } catch (e) { continue }
    if (R.cases.every((c) => c.ok) && secOk(R)) return { g, R, gov: L("stabilitas & tegangan penampang", "stability & section stresses") }
  }
  return { g, R, gov: L("tidak tercapai pada B ≤ 2H — periksa data tanah / beban", "not reached at B ≤ 2H — check soil / loads") }
}
export function secOk(R) {
  if (!R.sec) return true
  const m = R.I.mas, cr = R.I.crit
  const ok = (s, seis) => s.smax <= m.fa * 1000 + 1e-9 && (s.y === 0 || (Math.abs(s.e) <= s.w / (seis ? cr.eE : 6) + 1e-9 && s.fsJ >= (seis ? cr.fsSLe : cr.fsSL) - 1e-9))
  return R.sec.S.every((s) => ok(s, false)) && (!R.sec.E || R.sec.E.every((s) => ok(s, true)))
}
