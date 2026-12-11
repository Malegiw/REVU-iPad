// Modul halaman: Analisis Struktur Baja — balok menerus, kantilever, portal / bent pipe rack, atau model 2D bebas.
// Analisis kekakuan langsung orde-2 (P-Δ) dengan Metode Analisis Langsung AISC 360-22 Bab C (0,8·τb·EI, 0,8·EA, beban notional 0,002·Yi),
// cek batang AISC (E3/E4/E7, F2/F3/F7/F8, G2/G4/G5, H1 + B1 untuk P-δ), lendutan & simpangan layan, reaksi tumpuan per kasus untuk desain pondasi.
// Analisis di js/desain/frame2d.js, kekuatan di js/desain/aisc.js, gambar di js/desain/rangka_draw.js.
import { L, nf, chk, toDisp, uName } from "./core.js"
import { palette } from "./draw.js"
import { mtoBag } from "./mto.js"
import { fig3d } from "./view3d.js"
import { secOf, secOpts, STEEL, steelOpts } from "./sections.js"
import { analyze, sampleMem, forcesAt } from "./frame2d.js"
import { compression, tension, flexure, shear, h1, cbOf, E_ST } from "./aisc.js"
import { rowsEditor, num } from "./rows.js"
import { frameModel, frameDiag, frameDef, frameUR, frame3d } from "./rangka_draw.js"

export const id = "rangka"
export const icon = "frame"
export const title = () => L("Analisis Struktur Baja", "Steel Structure Analyzer")
export const blurb = () => L("Balok menerus, kantilever, portal / bent pipe rack, atau model 2D bebas: analisis orde-2 P-Δ metode analisis langsung, amplop gaya dalam, reaksi tumpuan per kasus untuk pondasi, cek batang AISC (tekan, lentur & tekuk torsi lateral, geser, interaksi), lendutan & simpangan.", "Continuous beam, cantilever, portal / pipe-rack bent or a free 2D model: second-order P-Δ direct analysis, internal force envelopes, support reactions per load case for foundation design, AISC member checks (compression, flexure & lateral-torsional buckling, shear, interaction), deflection & drift.")
export const codes = "AISC 360-22 (DAM) · SNI 1729:2020 · SNI 1727:2020 · ASCE 7-16"
export const noCombos = true

const E_KN = E_ST * 1000                     // kN/m²
const CASES = ["D", "L", "W", "E"]
const SUP = () => ({ free: L("bebas", "free"), pin: L("sendi", "pin"), fix: L("jepit", "fixed"), rolly: L("rol (↕ ditahan)", "roller (↕ held)"), rollx: L("rol (↔ ditahan)", "roller (↔ held)") })
const TYP = () => ({ beam: L("balok", "beam"), col: L("kolom", "column"), cant: L("kantilever", "cantilever"), brace: L("bresing", "brace") })
const REL = () => ({ none: L("kaku", "rigid"), i: L("sendi di i", "hinge at i"), j: L("sendi di j", "hinge at j"), both: L("sendi kedua ujung", "hinged both ends") })
const CS = () => ({ D: L("D mati", "D dead"), L: L("L hidup", "L live"), W: L("W angin", "W wind"), E: L("E gempa", "E seismic") })

export function defaults() {
  return {
    tpl: "frame",
    secB: "WF 300×150", secC: "H 250×250", secR: "Pipa 4\" Sch 40", grade: "BJ41", nbr: 1, sw: true,
    spans: [{ id: "S1", L: 6 }, { id: "S2", L: 6 }], ends: "pp", cL: 2, wD: 8, wL: 6,
    bays: [{ id: "A–B", L: 6 }],
    tiers: [{ id: "T1", h: 5, wD: 14, wL: 4, W: 20, E: 0 }, { id: "T2", h: 2.5, wD: 10, wL: 3, W: 12, E: 0 }],
    base: "fix", pipes: true, bs: 6,
    nodes: [{ id: "N1", x: 0, y: 0, sup: "pin" }, { id: "N2", x: 6, y: 0, sup: "pin" }, { id: "N3", x: 0, y: 4, sup: "free" }, { id: "N4", x: 6, y: 4, sup: "free" }],
    mems: [{ id: "K1", i: "N1", j: "N3", typ: "col", rel: "none" }, { id: "K2", i: "N2", j: "N4", typ: "col", rel: "none" }, { id: "B1.1", i: "N3", j: "N4", typ: "beam", rel: "none" }, { id: "R1", i: "N1", j: "N4", typ: "brace", rel: "both" }],
    nLoads: [{ id: "F1", c: "W", node: "N3", Fx: 20, Fy: 0, M: 0 }],
    mLoads: [{ id: "P1", c: "D", mem: "B1.1", dir: "g", w: 0, P: 20, a: 2 }],
    dl: 240, ll: 360, drift: 200, kw: 0.7, Cd: 3, Ie: 1,
  }
}

const isT = (t) => (s) => s.tpl === t
const rowsOf = (a) => (Array.isArray(a) ? a : [])
const str = (v) => String(v ?? "").trim()

// ---------------------------------------------------------------- model
const blank = () => ({ nodal: [], udl: [], pt: [] })
export function buildModel(s) {
  const nodes = [], mems = [], cases = { D: blank(), L: blank(), W: blank(), E: blank() }, warn = []
  const addN = (id, x, y, sup = "free") => { nodes.push({ id, x, y, sup }); return nodes.length - 1 }
  const addM = (id, i, j, typ, rel = "none") => { mems.push({ id, i, j, typ, rel }); return mems.length - 1 }
  const gravBeams = () => mems.forEach((m, k) => { if (m.typ === "beam" || m.typ === "cant") { if (s.wD) cases.D.udl.push({ m: k, wx: 0, wy: -s.wD }); if (s.wL) cases.L.udl.push({ m: k, wx: 0, wy: -s.wL }) } })
  if (s.tpl === "beam") {
    const sp = rowsOf(s.spans).map((r) => num(r.L)).filter((v) => v > 0)
    if (!sp.length) throw new Error(L("Belum ada bentang.", "No spans yet."))
    const e = String(s.ends || "pp")
    let x = 0
    addN("N1", 0, 0, e[0] === "f" ? "fix" : "pin")
    sp.forEach((Ls, k) => { x += Ls; addN(`N${k + 2}`, x, 0, k === sp.length - 1 && e[1] === "f" ? "fix" : "rolly"); addM(`B1.${k + 1}`, k, k + 1, "beam") })
    gravBeams()
  } else if (s.tpl === "cant") {
    if (!(s.cL > 0)) throw new Error(L("Panjang kantilever harus > 0.", "Cantilever length must be > 0."))
    addN("N1", 0, 0, "fix"); addN("N2", s.cL, 0); addM("B1.1", 0, 1, "cant")
    gravBeams()
  } else if (s.tpl === "frame") {
    const bays = rowsOf(s.bays).map((r) => num(r.L)).filter((v) => v > 0), tiers = rowsOf(s.tiers).filter((r) => num(r.h) > 0)
    if (!bays.length || !tiers.length) throw new Error(L("Isi minimal satu bentang dan satu tingkat.", "Enter at least one bay and one tier."))
    const xs = [0], ys = [0]
    bays.forEach((b) => xs.push(xs[xs.length - 1] + b)); tiers.forEach((t) => ys.push(ys[ys.length - 1] + num(t.h)))
    const nid = []
    xs.forEach((x, c) => { nid[c] = []; ys.forEach((y, t) => { nid[c][t] = addN(`N${c + 1}.${t}`, x, y, t === 0 ? (s.base === "pin" ? "pin" : "fix") : "free") }) })
    xs.forEach((_, c) => { for (let t = 1; t < ys.length; t++) addM(`K${c + 1}.${t}`, nid[c][t - 1], nid[c][t], "col") })
    for (let t = 1; t < ys.length; t++) {
      const T0 = tiers[t - 1]
      for (let b = 0; b < bays.length; b++) {
        const k = addM(`B${t}.${b + 1}`, nid[b][t], nid[b + 1][t], "beam")
        if (num(T0.wD)) cases.D.udl.push({ m: k, wx: 0, wy: -num(T0.wD) })
        if (num(T0.wL)) cases.L.udl.push({ m: k, wx: 0, wy: -num(T0.wL) })
      }
      if (num(T0.W)) cases.W.nodal.push({ n: nid[0][t], Fx: num(T0.W), Fy: 0, M: 0 })
      if (num(T0.E)) cases.E.nodal.push({ n: nid[0][t], Fx: num(T0.E), Fy: 0, M: 0 })
    }
  } else {
    const ids = new Map()
    for (const r of rowsOf(s.nodes)) {
      const id = str(r.id) || `N${nodes.length + 1}`
      if (ids.has(id)) throw new Error(`${L("Id simpul ganda:", "Duplicate node id:")} ${id}`)
      ids.set(id, addN(id, num(r.x), num(r.y), SUP()[r.sup] ? r.sup : "free"))
    }
    if (nodes.length < 2) throw new Error(L("Butuh minimal dua simpul.", "At least two nodes are needed."))
    const mids = new Set()
    for (const r of rowsOf(s.mems)) {
      const id = str(r.id) || `M${mems.length + 1}`, i = ids.get(str(r.i)), j = ids.get(str(r.j))
      if (mids.has(id)) throw new Error(`${L("Id batang ganda:", "Duplicate member id:")} ${id}`)
      if (i === undefined || j === undefined) throw new Error(`${L("Batang", "Member")} ${id}: ${L("simpul ujung tidak ditemukan", "end node not found")} (${str(r.i)} → ${str(r.j)})`)
      if (i === j) throw new Error(`${L("Batang", "Member")} ${id}: ${L("kedua ujung di simpul yang sama", "both ends at the same node")}`)
      mids.add(id); addM(id, i, j, TYP()[r.typ] ? r.typ : "beam", REL()[r.rel] ? r.rel : "none")
    }
    if (!mems.length) throw new Error(L("Belum ada batang.", "No members yet."))
    if (!nodes.some((n) => n.sup !== "free")) throw new Error(L("Belum ada tumpuan.", "No supports yet."))
    gravBeams()
    for (const r of rowsOf(s.nLoads)) {
      const n = ids.get(str(r.node)), c = CASES.includes(r.c) ? r.c : "D"
      if (!(Math.abs(num(r.Fx)) + Math.abs(num(r.Fy)) + Math.abs(num(r.M)) > 0)) continue
      if (n === undefined) { warn.push(`${L("Beban simpul", "Nodal load")} ${str(r.id)}: ${L("simpul", "node")} "${str(r.node)}" ${L("tidak ada — diabaikan", "not found — ignored")}`); continue }
      cases[c].nodal.push({ n, Fx: num(r.Fx), Fy: -num(r.Fy), M: num(r.M) })
    }
  }
  // beban batang tambahan (semua templat)
  const mIdx = new Map(mems.map((m, k) => [m.id, k]))
  for (const r of rowsOf(s.mLoads)) {
    const c = CASES.includes(r.c) ? r.c : "D", w = num(r.w), P = num(r.P)
    if (!(Math.abs(w) + Math.abs(P) > 0)) continue
    const k = mIdx.get(str(r.mem))
    if (k === undefined) { warn.push(`${L("Beban batang", "Member load")} ${str(r.id)}: ${L("batang", "member")} "${str(r.mem)}" ${L("tidak ada di model ini — diabaikan", "not in this model — ignored")}`); continue }
    const lat = r.dir === "x"
    if (w) cases[c].udl.push({ m: k, wx: lat ? w : 0, wy: lat ? 0 : -w })
    if (P) cases[c].pt.push({ m: k, a: Math.max(num(r.a), 0), Px: lat ? P : 0, Py: lat ? 0 : -P })
  }
  // geometri & penampang
  for (const m of mems) {
    const a = nodes[m.i], b = nodes[m.j], dx = b.x - a.x, dy = b.y - a.y
    m.L = Math.hypot(dx, dy); m.c = dx / m.L; m.s = dy / m.L
    if (!(m.L > 1e-6)) throw new Error(`${L("Batang", "Member")} ${m.id}: ${L("panjang nol", "zero length")}`)
    m.sec = m.typ === "col" ? s.secC : m.typ === "brace" ? s.secR : s.secB; m.S = secOf(m.sec)
  }
  for (const q of cases.W.pt.concat(cases.D.pt, cases.L.pt, cases.E.pt)) if (q.a > mems[q.m].L) warn.push(`${L("Beban titik di batang", "Point load on member")} ${mems[q.m].id}: a > L — ${L("dipindah ke ujung j", "moved to end j")}`)
  if (s.sw) mems.forEach((m, k) => cases.D.udl.push({ m: k, wx: 0, wy: -m.S.kgm * 9.81e-3, sw: true }))
  return { tpl: s.tpl, nodes, mems, cases, warn, secB: s.secB, secC: s.secC, secR: s.secR, grade: (STEEL[s.grade] || STEEL.BJ41).nm }
}
const hasCase = (ld) => ld.nodal.length + ld.udl.filter((u) => !u.sw).length + ld.pt.length > 0
const caseLoads = (M, f) => {
  const out = blank()
  for (const [c, fac] of Object.entries(f)) {
    if (!fac) continue
    const q = M.cases[c]
    q.nodal.forEach((x) => out.nodal.push({ n: x.n, Fx: x.Fx * fac, Fy: x.Fy * fac, M: x.M * fac }))
    q.udl.forEach((x) => out.udl.push({ m: x.m, wx: x.wx * fac, wy: x.wy * fac }))
    q.pt.forEach((x) => out.pt.push({ m: x.m, a: x.a, Px: x.Px * fac, Py: x.Py * fac }))
  }
  return out
}
// beban notional Ni = 0,002·Yi: Yi = beban gravitasi terfaktor yang disalurkan ke simpul (balok sederhana) pada simpul yang bebas bergoyang
function notional(M, ld, dir) {
  const Y = M.nodes.map(() => 0)
  for (const q of ld.nodal) if (q.Fy < 0) Y[q.n] -= q.Fy
  for (const u of ld.udl) if (u.wy < 0) { const m = M.mems[u.m], W = -u.wy * m.L; Y[m.i] += W / 2; Y[m.j] += W / 2 }
  for (const p of ld.pt) if (p.Py < 0) { const m = M.mems[p.m], a = Math.min(p.a, m.L); Y[m.i] += -p.Py * (m.L - a) / m.L; Y[m.j] += -p.Py * a / m.L }
  const out = []
  M.nodes.forEach((n, i) => { if ((n.sup === "free" || n.sup === "rolly") && Y[i] > 1e-9) out.push({ n: i, Fx: 0.002 * Y[i] * dir, Fy: 0, M: 0 }) })
  return out
}
// kombinasi beban LRFD (SNI 1727:2020 Ps. 2.3 / ASCE 7-16) & layan
function combos(M, sway) {
  const hw = hasCase(M.cases.W), he = hasCase(M.cases.E), net = (c) => M.cases[c].nodal.reduce((a, q) => a + q.Fx, 0) + M.cases[c].udl.reduce((a, q) => a + q.wx, 0) + M.cases[c].pt.reduce((a, q) => a + q.Px, 0)
  const sW = Math.sign(net("W")) || 1, sE = Math.sign(net("E")) || 1
  const out = []
  const add = (id, f, nd) => out.push({ id: dec(id), f, nd: sway ? nd : 0 })
  if (sway) { add("1,4D + N→", { D: 1.4 }, 1); add("1,4D + N←", { D: 1.4 }, -1); add("1,2D + 1,6L + N→", { D: 1.2, L: 1.6 }, 1); add("1,2D + 1,6L + N←", { D: 1.2, L: 1.6 }, -1) }
  else { add("1,4D", { D: 1.4 }, 0); add("1,2D + 1,6L", { D: 1.2, L: 1.6 }, 0) }
  if (hw) { add("1,2D + 1,0L + 1,0W", { D: 1.2, L: 1, W: 1 }, sW); add("1,2D + 1,0L − 1,0W", { D: 1.2, L: 1, W: -1 }, -sW); add("0,9D + 1,0W", { D: 0.9, W: 1 }, sW); add("0,9D − 1,0W", { D: 0.9, W: -1 }, -sW) }
  if (he) { add("1,2D + 1,0L + 1,0E", { D: 1.2, L: 1, E: 1 }, sE); add("1,2D + 1,0L − 1,0E", { D: 1.2, L: 1, E: -1 }, -sE); add("0,9D + 1,0E", { D: 0.9, E: 1 }, sE); add("0,9D − 1,0E", { D: 0.9, E: -1 }, -sE) }
  return { str: out, hw, he }
}
const dec = (t) => L(t, t.replace(/(\d),(\d)/g, "$1.$2"))
const fTxt = (f) => Object.entries(f).filter(([, v]) => v).map(([c, v]) => `${v < 0 ? "− " : ""}${nf(Math.abs(v), Number.isInteger(Math.round(v * 1000) / 100) ? 1 : 2).replace(".", ",")}${c}`).join(" + ").replace(/\+ − /g, "− ").replace(/(\d),(\d)/g, (_, a, b) => L(`${a},${b}`, `${a}.${b}`))

// analisis dengan pesan galat dwibahasa (mekanisme vs tekuk)
function an(nodes, mems, ld, o) {
  try { return analyze(nodes, mems, ld, o) } catch (e) {
    let mech = !o.pd
    if (o.pd) { try { analyze(nodes, mems, ld, { ...o, pd: false }) } catch { mech = true } }
    throw new Error(mech ? L("Struktur tidak stabil (mekanisme): periksa tumpuan dan sendi batang — goyangan atau rotasi bebas tidak tertahan.", "Unstable structure (mechanism): check supports and member hinges — free sway or rotation is not restrained.")
      : L("Struktur tidak stabil pada analisis orde-2: beban tekan mendekati/melampaui beban tekuk rangka. Perbesar profil kolom, jepit dasar, atau tambah bresing.", "Unstable in the second-order analysis: compression approaches/exceeds the frame buckling load. Enlarge the columns, fix the bases or add bracing."))
  }
}
// stasiun potongan per batang (grid + posisi beban titik semua kasus)
function stations(M, k, n = 24) {
  const m = M.mems[k], xs = new Set()
  for (let i = 0; i <= n; i++) xs.add(m.L * i / n)
  for (const c of CASES) for (const p of M.cases[c].pt) if (p.m === k) { const a = Math.min(Math.max(p.a, 0), m.L); xs.add(Math.max(a - 1e-9, 0)); xs.add(Math.min(a + 1e-9, m.L)) }
  return [...xs].sort((a, b) => a - b)
}

// ---------------------------------------------------------------- hitung
export function compute(s) {
  const M = buildModel(s), g = STEEL[s.grade] || STEEL.BJ41, Fy = g.Fy
  const sway = M.tpl === "frame" || M.tpl === "custom"
  const C = combos(M, sway)
  const fe = (red) => M.mems.map((m) => ({ i: m.i, j: m.j, E: E_KN * (red ? 0.8 : 1), A: m.S.A * 1e-6, I: m.S.Ix * 1e-12, rel: m.rel }))
  const FE_R = fe(true), FE_N = fe(false)
  const tauOf = (k, N) => { const Pr = Math.max(-N, 0), a = Pr / (Fy * M.mems[k].S.A / 1e3); return a <= 0.5 ? 1 : Math.max(4 * a * (1 - a), 0.05) }
  const ST = M.mems.map((_, k) => stations(M, k))
  // kapasitas tetap per batang
  const nb = Math.max(0, Math.round(num(s.nbr)))
  const CAP = M.mems.map((m) => {
    const nseg = m.typ === "beam" ? nb + 1 : 1, Lb = m.L / nseg
    const Lcx = m.L, Lcy = m.typ === "beam" ? Lb : m.L
    return { nseg, Lb, Lcx, Lcy, comp: compression(m.S, Fy, Lcx * 1000, Lcy * 1000, Lcy * 1000), ten: tension(m.S, Fy), shr: shear(m.S, Fy) }
  })
  // kombinasi kekuatan: DAM orde-2
  const SR = C.str.map((cb) => {
    const ld = caseLoads(M, cb.f)
    if (cb.nd) ld.nodal.push(...notional(M, ld, cb.nd))
    const r = an(M.nodes, FE_R, ld, { pd: true, tauB: tauOf })
    const tauF = r.N.map((N, k) => tauOf(k, N))
    let ratio = 1
    if (sway) {
      const r1 = an(M.nodes, FE_R, ld, { pd: false, tauB: (k) => tauF[k] })
      const d2 = Math.max(...M.nodes.map((_, i) => Math.abs(r.u[3 * i]))), d1 = Math.max(...M.nodes.map((_, i) => Math.abs(r1.u[3 * i])))
      ratio = d1 > 1e-9 ? d2 / d1 : 1
    }
    const F = M.mems.map((_, k) => ST[k].map((x) => forcesAt(r.mem[k], x)))
    return { cb, ld, r, tauF, ratio, F }
  })
  // pemeriksaan batang per kombinasi
  const MR = M.mems.map((m, k) => {
    const cap = CAP[k], S = m.S
    let best = null
    const byC = []
    SR.forEach((sr, ci) => {
      const F = sr.F[k], st = ST[k], rm = sr.r.mem[k]
      const Nt = Math.max(0, ...F.map((f) => f.N)), Nc = Math.max(0, ...F.map((f) => -f.N)), Vr = Math.max(...F.map((f) => Math.abs(f.V)))
      const compr = Nc >= Nt && Nc > 1e-9, Pr = compr ? Nc : Nt, Pc = compr ? cap.comp.phiPn : cap.ten.phiPn
      // B1 (P-δ) untuk batang tekan
      let B1 = 1, Cm = 1, Pe1 = Infinity
      if (compr) {
        const trans = Math.abs(rm.qy) > 1e-9 || rm.pts.some((p) => Math.abs(p.py) > 1e-9)
        const M0 = F[0].M, ML = F[F.length - 1].M, big = Math.max(Math.abs(M0), Math.abs(ML)), sm = Math.min(Math.abs(M0), Math.abs(ML))
        Cm = trans || big < 1e-9 ? 1 : 0.6 - 0.4 * (-(sm / big) * Math.sign(M0 * ML || 1))
        const EIs = 0.8 * sr.tauF[k] * E_KN * S.Ix * 1e-12
        Pe1 = Math.PI ** 2 * EIs / (cap.Lcx * cap.Lcx)
        B1 = Pr >= Pe1 ? Infinity : Math.max(Cm / (1 - Pr / Pe1), 1)
      }
      // segmen tak terkekang lateral
      let segs = []
      for (let j = 0; j < cap.nseg; j++) {
        const s0 = j * cap.Lb, s1 = (j + 1) * cap.Lb
        const vals = st.map((x, i) => (x >= s0 - 1e-9 && x <= s1 + 1e-9 ? Math.abs(F[i].M) : 0))
        const Mmax = Math.max(...vals), q = (t) => Math.abs(forcesAt(rm, s0 + (s1 - s0) * t).M)
        const Cb = m.typ === "cant" ? 1 : cbOf(Mmax, q(0.25), q(0.5), q(0.75))
        const fl = flexure(S, Fy, cap.Lb * 1000, Cb), Mr = B1 * Mmax
        const it = h1(Pr, Pc, Mr, fl.phiMn)
        segs.push({ j, s0, s1, Mmax, Cb, fl, Mr, it })
      }
      const gs = segs.reduce((a, b) => (b.it.ur > a.it.ur ? b : a), segs[0])
      const urV = Vr / cap.shr.phiVn, ur = Math.max(gs.it.ur, urV)
      const rec = { ci, cb: sr.cb, compr, Pr, Pc, Nt, Nc, Vr, B1, Cm, Pe1, segs, gs, urV, urH: gs.it.ur, ur, tau: sr.tauF[k] }
      byC[ci] = ur
      if (!best || ur > best.ur) best = rec
    })
    best.byC = byC
    return best
  })
  // layan: kekakuan nominal, orde-2
  const svc = (f) => { const ld = caseLoads(M, f); return { ld, r: an(M.nodes, FE_N, ld, { pd: true }) } }
  const SV = { DL: svc({ D: 1, L: 1 }), L: hasCase(M.cases.L) ? svc({ L: 1 }) : null, W: [] }
  const kw = num(s.kw, 0.7)
  if (C.hw) SV.W = [["D + 0,5L + " + nf(kw, 2).replace(".", ",") + "W", { D: 1, L: 0.5, W: kw }], ["D + 0,5L − " + nf(kw, 2).replace(".", ",") + "W", { D: 1, L: 0.5, W: -kw }]].map(([id, f]) => ({ id: dec(id), ...svc(f) }))
  const SE = C.he ? { ld: caseLoads(M, { E: 1 }), r: an(M.nodes, FE_N, caseLoads(M, { E: 1 }), { pd: false }) } : null
  // lendutan batang balok / kantilever
  const endFree = (m, end) => { const n = end === "i" ? m.i : m.j; return M.nodes[n].sup === "free" && M.mems.filter((x) => x.i === n || x.j === n).length === 1 }
  const deflOf = (r, k) => {
    const m = M.mems[k], rm = r.mem[k], smp = sampleMem(rm, 32), ul = rm.ul
    if (m.typ === "cant" || endFree(m, "j") || endFree(m, "i")) {
      const tipJ = endFree(m, "j") || !endFree(m, "i")
      const d = tipJ ? ul[4] - ul[1] - ul[2] * m.L : ul[1] - ul[4] + ul[5] * m.L
      return { d: Math.abs(d), at: tipJ ? m.L : 0, cant: true, smp }
    }
    let bi = 0; smp.vrel.forEach((v, i) => { if (Math.abs(v) > Math.abs(smp.vrel[bi])) bi = i })
    return { d: Math.abs(smp.vrel[bi]), at: smp.s[bi], cant: false, smp }
  }
  const DF = M.mems.map((m, k) => {
    if (m.typ !== "beam" && m.typ !== "cant") return null
    const a = deflOf(SV.DL.r, k), b = SV.L ? deflOf(SV.L.r, k) : { d: 0 }
    const Leff = a.cant ? 2 * m.L : m.L
    return { DL: a.d, L: b.d, at: a.at, cant: a.cant, limDL: Leff / num(s.dl, 240), limL: Leff / num(s.ll, 360) }
  })
  const DR = M.mems.map((m, k) => {
    if (m.typ !== "col") return null
    const h = Math.abs(M.nodes[m.j].y - M.nodes[m.i].y)
    if (h < 1e-6) return null
    let w = 0, wid = ""
    for (const x of SV.W) { const d = Math.abs(x.r.u[3 * m.j] - x.r.u[3 * m.i]); if (d >= w) { w = d; wid = x.id } }
    const e = SE ? Math.abs(SE.r.u[3 * m.j] - SE.r.u[3 * m.i]) * num(s.Cd, 3) / num(s.Ie, 1) : 0
    return { h, w, wid, lim: h / num(s.drift, 200), e, limE: 0.02 * h }
  })
  // reaksi per kasus (orde-1, tanpa faktor)
  const RC = {}
  for (const c of CASES) if (hasCase(M.cases[c]) || (c === "D" && M.cases.D.udl.length)) RC[c] = an(M.nodes, FE_N, caseLoads(M, { [c]: 1 }), { pd: false }).R
  return { M, C, CAP, SR, MR, SV, SE, DF, DR, RC, ST, Fy, g, sway }
}

// ---------------------------------------------------------------- formulir
export function form(s) {
  const P = () => palette("screen")
  const sk = (st) => frameModel(buildModel(st), P(), { small: true, W: 620 })
  const F = "F", Wk = "W", m_ = "m"
  const secAll = secOpts(), secI = secOpts((x) => x.kind === "I"), secCol = secOpts((x) => ["I", "box", "pipe"].includes(x.kind))
  return [
    { id: "tpl", icon: "building", t: L("Jenis struktur", "Structure type"), sketch: sk, fields: [
      { k: "tpl", type: "seg", wide: true, lab: L("Templat", "Template"), opts: { beam: L("Balok menerus", "Continuous beam"), cant: L("Kantilever", "Cantilever"), frame: L("Portal / pipe rack", "Portal / pipe rack"), custom: L("Model bebas", "Free model") } },
    ] },
    { id: "bm", icon: "ruler", t: L("Bentang & tumpuan balok", "Beam spans & supports"), show: isT("beam"), fields: [
      { k: "ends", type: "seg", lab: L("Tumpuan ujung (kiri–kanan)", "End supports (left–right)"), opts: { pp: L("sendi–rol", "pin–roller"), fp: L("jepit–rol", "fixed–roller"), pf: L("sendi–jepit", "pin–fixed"), ff: L("jepit–jepit", "fixed–fixed") } },
      { type: "custom", render: (st, oc) => rowsEditor(st, "spans", [{ k: "id", lab: L("Bentang", "Span"), t: "t" }, { k: "L", lab: L("Panjang", "Length"), u: m_, lo: 0.3, hi: 60, struct: true }], oc, { max: 12, note: L("Tumpuan tengah = rol (menahan vertikal). Batang dinamai B1.1, B1.2, … dari kiri.", "Interior supports are rollers (vertical restraint). Members are named B1.1, B1.2, … from the left.") }) },
    ] },
    { id: "ct", icon: "ruler", t: L("Kantilever", "Cantilever"), show: isT("cant"), fields: [
      { k: "cL", lab: L("Panjang kantilever", "Cantilever length"), u: m_, lo: 0.2, hi: 20, struct: true, help: L("Ujung kiri jepit, ujung kanan bebas. Batang B1.1.", "Left end fixed, right end free. Member B1.1.") },
    ] },
    { id: "gw", icon: "loads", t: L("Beban merata balok (kerja)", "Beam uniform loads (working)"), show: (st) => st.tpl !== "frame", fields: [
      { k: "wD", lab: L("Beban mati wD (di luar berat sendiri)", "Dead load wD (excl. self-weight)"), u: Wk, lo: 0, hi: 1e4 },
      { k: "wL", lab: L("Beban hidup wL", "Live load wL"), u: Wk, lo: 0, hi: 1e4 },
    ] },
    { id: "fr", icon: "pipesup", t: L("Geometri portal / bent pipe rack", "Portal / pipe-rack bent geometry"), show: isT("frame"), fields: [
      { k: "base", type: "seg", lab: L("Dasar kolom", "Column base"), opts: { fix: L("jepit", "fixed"), pin: L("sendi", "pinned") } },
      { type: "custom", render: (st, oc) => rowsEditor(st, "bays", [{ k: "id", lab: L("Bentang", "Bay"), t: "t" }, { k: "L", lab: L("Lebar", "Width"), u: m_, lo: 0.5, hi: 40, struct: true }], oc, { max: 8 }) },
      { type: "custom", render: (st, oc) => rowsEditor(st, "tiers", [{ k: "id", lab: L("Tingkat", "Tier"), t: "t" }, { k: "h", lab: L("Tinggi tingkat", "Tier height"), u: m_, lo: 0.5, hi: 30, struct: true }, { k: "wD", lab: L("wD balok", "Beam wD"), u: Wk, lo: 0, hi: 1e4 }, { k: "wL", lab: L("wL balok", "Beam wL"), u: Wk, lo: 0, hi: 1e4 }, { k: "W", lab: L("Angin W", "Wind W"), u: F, lo: -1e5, hi: 1e5 }, { k: "E", lab: L("Gempa E", "Seismic E"), u: F, lo: -1e5, hi: 1e5 }], oc,
        { max: 8, note: L("Tinggi = jarak dari level di bawahnya. wD/wL bekerja pada semua balok tingkat itu (pipa: beban per m² × jarak bent). W/E = gaya lateral total tingkat, dikerjakan di simpul kolom kiri (→ +). Kolom K{garis}.{tingkat}, balok B{tingkat}.{bentang}.", "Height = distance from the level below. wD/wL act on every beam of that tier (pipes: load per m² × bent spacing). W/E = total lateral tier force at the left column node (→ +). Columns K{line}.{tier}, beams B{tier}.{bay}.") }) },
      { k: "pipes", type: "chk", lab: L("Tampilkan pipa & bent berulang di 3D", "Show pipes & repeated bents in 3D") },
      { k: "bs", lab: L("Jarak antar bent (3D)", "Bent spacing (3D)"), u: m_, lo: 2, hi: 20, show: (st) => st.pipes },
    ] },
    { id: "cn", icon: "group", t: L("Simpul", "Nodes"), show: isT("custom"), fields: [
      { type: "custom", render: (st, oc) => rowsEditor(st, "nodes", [{ k: "id", lab: "Id", t: "t" }, { k: "x", lab: "x", u: m_, lo: -500, hi: 500, struct: true }, { k: "y", lab: L("y (naik +)", "y (up +)"), u: m_, lo: -500, hi: 500, struct: true }, { k: "sup", lab: L("Tumpuan", "Support"), t: "s", opts: SUP(), struct: true }], oc,
        { max: 40, min: 2, add: (rows) => ({ id: `N${rows.length + 1}`, x: 0, y: 0, sup: "free" }) }) },
    ] },
    { id: "cm", icon: "link", t: L("Batang", "Members"), show: isT("custom"), fields: [
      { type: "custom", render: (st, oc) => rowsEditor(st, "mems", [{ k: "id", lab: "Id", t: "t" }, { k: "i", lab: L("Simpul i", "Node i"), t: "t" }, { k: "j", lab: L("Simpul j", "Node j"), t: "t" }, { k: "typ", lab: L("Jenis", "Type"), t: "s", opts: TYP(), struct: true }, { k: "rel", lab: L("Ujung", "Ends"), t: "s", opts: REL(), struct: true }], oc,
        { max: 60, add: (rows) => ({ id: `M${rows.length + 1}`, i: "N1", j: "N2", typ: "beam", rel: "none" }), note: L("Jenis menentukan profil (balok/kantilever → profil balok, kolom → profil kolom, bresing → profil bresing), panjang tak terkekang dan cek layan. wD/wL di atas bekerja pada semua balok & kantilever.", "Type sets the section (beam/cantilever → beam section, column → column section, brace → brace section), unbraced length and serviceability checks. wD/wL above act on all beams & cantilevers.") }) },
    ] },
    { id: "cl", icon: "loads", t: L("Beban simpul (kerja)", "Nodal loads (working)"), show: isT("custom"), fields: [
      { type: "custom", render: (st, oc) => rowsEditor(st, "nLoads", [{ k: "id", lab: "Id", t: "t" }, { k: "c", lab: L("Kasus", "Case"), t: "s", opts: CS() }, { k: "node", lab: L("Simpul", "Node"), t: "t" }, { k: "Fx", lab: "Fx (→ +)", u: F, lo: -1e5, hi: 1e5 }, { k: "Fy", lab: L("Fy (↓ +)", "Fy (↓ +)"), u: F, lo: -1e5, hi: 1e5 }, { k: "M", lab: L("M (↺ +)", "M (↺ +)"), u: "M", lo: -1e5, hi: 1e5 }], oc, { max: 40, min: 0, add: (rows) => (rows.length ? { ...rows[rows.length - 1], id: `F${rows.length + 1}` } : { id: "F1", c: "W", node: "N1", Fx: 0, Fy: 0, M: 0 }) }) },
    ] },
    { id: "ml", icon: "loads", t: L("Beban batang tambahan (kerja)", "Additional member loads (working)"), fields: [
      { type: "custom", render: (st, oc) => rowsEditor(st, "mLoads", [{ k: "id", lab: "Id", t: "t" }, { k: "c", lab: L("Kasus", "Case"), t: "s", opts: CS() }, { k: "mem", lab: L("Batang", "Member"), t: "t" }, { k: "dir", lab: L("Arah", "Direction"), t: "s", opts: { g: L("↓ gravitasi", "↓ gravity"), x: L("→ lateral", "→ lateral") } }, { k: "w", lab: L("Merata w", "Uniform w"), u: Wk, lo: -1e4, hi: 1e4 }, { k: "P", lab: L("Titik P", "Point P"), u: F, lo: -1e5, hi: 1e5 }, { k: "a", lab: L("Jarak a dari i", "Distance a from i"), u: m_, lo: 0, hi: 500 }], oc,
        { max: 40, min: 0, add: (rows) => (rows.length ? { ...rows[rows.length - 1], id: `P${rows.length + 1}` } : { id: "P1", c: "D", mem: "B1.1", dir: "g", w: 0, P: 0, a: 0 }), note: L("Mis. pipa besar / anchor pipa sebagai beban titik, angin pada kolom sebagai merata lateral. Id batang mengikuti gambar model.", "E.g. a large pipe / pipe anchor as a point load, wind on a column as a lateral uniform load. Member ids follow the model drawing.") }) },
    ] },
    { id: "sec", icon: "design", t: L("Profil & mutu baja", "Sections & steel grade"), fields: [
      { k: "secB", type: "sel", lab: L("Profil balok", "Beam section"), opts: secI, show: (st) => st.tpl !== "custom" || rowsOf(st.mems).some((r) => r.typ === "beam" || r.typ === "cant") },
      { k: "secC", type: "sel", lab: L("Profil kolom", "Column section"), opts: secCol, show: (st) => st.tpl === "frame" || (st.tpl === "custom" && rowsOf(st.mems).some((r) => r.typ === "col")) },
      { k: "secR", type: "sel", lab: L("Profil bresing", "Brace section"), opts: secAll, show: (st) => st.tpl === "custom" && rowsOf(st.mems).some((r) => r.typ === "brace") },
      { k: "grade", type: "sel", lab: L("Mutu baja", "Steel grade"), opts: steelOpts() },
      { k: "nbr", lab: L("Pengaku lateral antara pada balok", "Intermediate lateral braces on beams"), u: "", lo: 0, hi: 9, help: L("Jumlah titik kekang sayap tekan di dalam bentang (balok anak, strut memanjang). Lb = L/(n + 1). Kolom & kantilever: Lb = panjang batang.", "Number of compression-flange brace points within the span (secondary beams, longitudinal struts). Lb = L/(n + 1). Columns & cantilevers: Lb = member length.") },
      { k: "sw", type: "chk", lab: L("Tambahkan berat sendiri profil ke beban mati", "Add member self-weight to dead load") },
    ] },
    { id: "lim", icon: "check", t: L("Batas layan", "Serviceability limits"), fields: [
      { k: "dl", lab: L("Lendutan D + L: L /", "Deflection D + L: L /"), u: "", lo: 100, hi: 1000, help: L("Kantilever memakai 2L.", "Cantilevers use 2L.") },
      { k: "ll", lab: L("Lendutan L: L /", "Deflection L: L /"), u: "", lo: 100, hi: 1000 },
      { k: "drift", lab: L("Simpangan antar tingkat angin: h /", "Wind interstory drift: h /"), u: "", lo: 50, hi: 1000, show: (st) => st.tpl === "frame" || st.tpl === "custom", help: L("Pipe rack umumnya h/200 (PIP STC01015); gedung h/400.", "Pipe racks typically h/200 (PIP STC01015); buildings h/400.") },
      { k: "kw", lab: L("Faktor angin layan", "Service wind factor"), u: "", lo: 0.3, hi: 1, show: (st) => st.tpl === "frame" || st.tpl === "custom", help: L("D + 0,5L ± 0,7W (ASCE 7 Lampiran C, periode ulang ±10 tahun).", "D + 0.5L ± 0.7W (ASCE 7 Appendix C, ~10-year return period).") },
      { k: "Cd", lab: L("Faktor pembesaran defleksi Cd (gempa)", "Deflection amplification Cd (seismic)"), u: "", lo: 1, hi: 6.5, show: (st) => st.tpl === "frame" || st.tpl === "custom" },
      { k: "Ie", lab: L("Faktor keutamaan gempa Ie", "Seismic importance factor Ie"), u: "", lo: 1, hi: 1.5, show: (st) => st.tpl === "frame" || st.tpl === "custom" },
    ] },
  ].filter((sec) => !sec.show || sec.show(s))
}

// ---------------------------------------------------------------- hasil
const uF = () => uName("F"), uM = () => uName("M"), uMM = () => uName("mm"), uLen = () => uName("m")
const dF = (v) => toDisp("F", v), dM = (v) => toDisp("M", v), dmm = (v) => toDisp("mm", v), dm = (v) => toDisp("m", v)
const ratioTxt = (d, L0) => (d > 1e-9 ? `L/${nf(L0 / d, 0)}` : "–")

export function run(s) {
  const R = compute(s), { M, C, CAP, SR, MR, SV, SE, DF, DR, RC, Fy } = R
  const P0 = (md) => palette(md), notes = [], drawings = [], steps = [], tables = [], kv = [], checks = []
  // ---- cek per batang
  const urMem = M.mems.map(() => 0)
  M.mems.forEach((m, k) => {
    const r = MR[k], cap = CAP[k], grp = `${m.id} · ${m.sec}`
    const c1 = chk(grp, `${L("Interaksi aksial–lentur", "Axial–flexure interaction")} ${r.gs.it.eq} (${r.Pr < 1e-3 ? L("lentur murni", "pure flexure") : r.compr ? L("tekan", "compression") : L("tarik", "tension")})`, `AISC 360-22 H1.1 · ${r.cb.id}`, r.urH, 1, "", { d: 3, note: `Pr/Pc ${nf(r.gs.it.p, 2)} · Mr/Mc ${nf(r.gs.it.m, 2)}${r.compr && r.B1 > 1.0001 ? ` · B1 ${nf(r.B1, 2)}` : ""}` })
    const c2 = chk(grp, L("Geser Vu ≤ φVn", "Shear Vu ≤ φVn"), "AISC 360-22 G", r.Vr, cap.shr.phiVn, "F", { d: 1 })
    checks.push(c1, c2)
    let u = Math.max(c1.ur, c2.ur)
    const kl = Math.max(cap.Lcx * 1000 / m.S.rx, cap.Lcy * 1000 / m.S.ry)
    if (r.compr || m.typ === "col" || m.typ === "brace") checks.push(chk(grp, L("Kelangsingan Lc/r ≤ 200 (batang tekan)", "Slenderness Lc/r ≤ 200 (compression member)"), L("AISC 360-22 E2 (catatan)", "AISC 360-22 E2 (user note)"), kl, 200, "", { d: 0, info: true }))
    else if (r.Nt > 1e-6) checks.push(chk(grp, L("Kelangsingan L/r ≤ 300 (batang tarik)", "Slenderness L/r ≤ 300 (tension member)"), L("AISC 360-22 D1 (catatan)", "AISC 360-22 D1 (user note)"), kl, 300, "", { d: 0, info: true }))
    const df = DF[k]
    if (df) {
      const c3 = chk(grp, `${L("Lendutan D + L", "Deflection D + L")} ≤ ${df.cant ? "2L" : "L"}/${nf(num(s.dl, 240), 0)}`, df.cant ? L("kantilever: relatif garis singgung tumpuan", "cantilever: relative to support tangent") : L("relatif garis tumpuan batang", "relative to the member chord"), df.DL * 1000, df.limDL * 1000, "mm", { d: 1, note: ratioTxt(df.DL, m.L) + (df.cant ? L(" (panjang kantilever)", " (cantilever length)") : "") })
      const c4 = chk(grp, `${L("Lendutan L", "Deflection L")} ≤ ${df.cant ? "2L" : "L"}/${nf(num(s.ll, 360), 0)}`, "SNI 1729:2020 L / IBC 1604.3", df.L * 1000, df.limL * 1000, "mm", { d: 1, note: ratioTxt(df.L, m.L) })
      checks.push(c3, c4); u = Math.max(u, c3.ur, c4.ur)
    }
    const dr = DR[k]
    if (dr && dr.w > 0) { const c5 = chk(grp, `${L("Simpangan antar tingkat (angin layan)", "Interstory drift (service wind)")} ≤ h/${nf(num(s.drift, 200), 0)}`, `ASCE 7-16 CC.1.2 · ${dr.wid}`, dr.w * 1000, dr.lim * 1000, "mm", { d: 1, note: `h/${nf(dr.h / dr.w, 0)}` }); checks.push(c5); u = Math.max(u, c5.ur) }
    if (dr && dr.e > 0) { const c6 = chk(grp, L("Simpangan gempa Cd·δe/Ie ≤ 0,020·h", "Seismic drift Cd·δe/Ie ≤ 0.020·h"), "ASCE 7-16 Tabel 12.12-1 / SNI 1726:2019", dr.e * 1000, dr.limE * 1000, "mm", { d: 1 }); checks.push(c6); u = Math.max(u, c6.ur) }
    urMem[k] = u
  })
  // ---- global
  const gG = L("Analisis global", "Global analysis")
  const maxRatio = Math.max(...SR.map((x) => x.ratio))
  if (R.sway) checks.push(chk(gG, L("Rasio simpangan orde-2/orde-1 Δ₂/Δ₁ (kekakuan DAM)", "Second-/first-order drift ratio Δ₂/Δ₁ (DAM stiffness)"), L("AISC 360-22 C2.2b(4) · Lamp. 7", "AISC 360-22 C2.2b(4) · App. 7"), maxRatio, 1.5, "", { d: 2, info: true, note: maxRatio > 1.7 ? L("> 1,7: beban notional wajib di semua kombinasi (sudah diterapkan)", "> 1.7: notional loads required in all combinations (applied)") : L("beban notional diterapkan di semua kombinasi", "notional loads applied in all combinations") }))
  // ---- governing
  let gk = 0; urMem.forEach((u, k) => { if (u > urMem[gk]) gk = k })
  const gm = M.mems[gk], gr = MR[gk], gc = CAP[gk]
  const bad = checks.filter((c) => !c.ok && !c.info).length
  // ---- berat baja
  const bySec = new Map()
  M.mems.forEach((m) => { const x = bySec.get(m.sec) || { L: 0, kgm: m.S.kgm, n: 0 }; x.L += m.L; x.n++; bySec.set(m.sec, x) })
  let kgTot = 0
  const mto = mtoBag()
  for (const [sec, x] of bySec) { const kg = x.L * x.kgm; kgTot += kg; mto.add("steel", `${L("Profil", "Section")} ${sec} — ${(STEEL[s.grade] || STEEL.BJ41).nm}`, `${x.n} ${L("batang", "members")} · Σ ${nf(x.L, 2)} m × ${nf(x.kgm, 1)} kg/m`, kg, "kg", { n: x.n }) }
  mto.add("steel", L("Pelat sambung, pengaku & baut (≈ 8 % berat profil)", "Connection plates, stiffeners & bolts (≈ 8 % of section weight)"), L("perkiraan awal", "preliminary allowance"), kgTot * 0.08, "kg")
  // ---- simpangan & lendutan maks.
  const dfs = DF.map((d, k) => (d ? { k, u: d.DL / d.limDL, r: d.DL / M.mems[k].L, cant: d.cant } : null)).filter(Boolean)
  const dfMax = dfs.reduce((a, b) => (!a || b.u > a.u ? b : a), null)
  const drs = DR.map((d, k) => (d && d.w > 0 ? { k, r: d.w / d.h } : null)).filter(Boolean)
  const drMax = drs.reduce((a, b) => (!a || b.r > a.r ? b : a), null)
  const sups = M.nodes.map((n, i) => ({ n, i })).filter((x) => x.n.sup !== "free")
  let RyMax = 0; SR.forEach((sr) => sups.forEach(({ i }) => { RyMax = Math.max(RyMax, sr.r.R[i][1]) }))
  const metrics = [
    { lab: L("UR penentu", "Governing UR"), val: urMem[gk], d: 2 },
    { lab: L("Batang penentu", "Governing member"), val: `${gm.id} · ${gm.sec}` },
    { lab: L("Lendutan D + L penentu", "Governing deflection D + L"), val: dfMax ? (dfMax.r > 1e-9 ? `L/${nf(1 / dfMax.r, 0)} · ${M.mems[dfMax.k].id}${dfMax.cant ? L(" (kantilever)", " (cantilever)") : ""}` : "–") : "–" },
    { lab: L("Simpangan angin maks.", "Max wind drift"), val: drMax ? `h/${nf(1 / drMax.r, 0)}` : "–" },
    { lab: L("Reaksi vertikal terfaktor maks.", "Max factored vertical reaction"), val: dF(RyMax), d: 1, unit: uF() },
    { lab: L("Berat profil", "Section weight"), val: `${nf(kgTot, 0)} kg` },
  ]
  const tplName = { beam: L("Balok menerus", "Continuous beam"), cant: L("Kantilever", "Cantilever"), frame: L("Portal / bent pipe rack", "Portal / pipe-rack bent"), custom: L("Model bebas", "Free model") }[M.tpl]
  const sub = `${tplName} · ${M.nodes.length} ${L("simpul", "nodes")} · ${M.mems.length} ${L("batang", "members")} · ${C.str.length} ${L("kombinasi kekuatan", "strength combinations")} · ${M.grade}`
  kv.push({ title: L("Model & analisis", "Model & analysis"), rows: [
    [L("Templat", "Template"), tplName], [L("Profil", "Sections"), [...bySec.keys()].join(" · ")], [L("Mutu baja", "Steel grade"), `${M.grade} · Fy ${nf(Fy, 0)} MPa · E ${nf(E_ST, 0)} MPa`],
    [L("Metode", "Method"), L("Analisis langsung (DAM) orde-2 P-Δ, kekakuan 0,8·τb·EI & 0,8·EA", "Direct analysis (DAM) second-order P-Δ, stiffness 0.8·τb·EI & 0.8·EA")],
    [L("Beban notional", "Notional loads"), R.sway ? "Ni = 0,002·Yi" : L("tidak perlu (balok tanpa goyangan)", "not needed (beam, no sway)")],
    [L("Pengaku lateral balok", "Beam lateral braces"), `${Math.round(num(s.nbr))} → Lb = L/${Math.round(num(s.nbr)) + 1}`],
    [L("Berat sendiri", "Self-weight"), s.sw ? L("termasuk di D", "included in D") : L("tidak", "no")]] })
  // ---- tabel kombinasi
  tables.push({ title: L("Kombinasi beban kekuatan (LRFD) & hasil analisis orde-2", "Strength load combinations (LRFD) & second-order results"), cols: [L("Kombinasi", "Combination"), L("Faktor", "Factors"), L("Notional", "Notional"), L("Iterasi P-Δ", "P-Δ iterations"), "Δ₂/Δ₁", L("UR kekuatan maks.", "Max strength UR")],
    rows: SR.map((sr, ci) => { const u = Math.max(...MR.map((r) => r.byC[ci])); const gv = MR.some((r) => r.ci === ci); return { cells: [sr.cb.id + (gv ? " ◂" : ""), fTxt(sr.cb.f), sr.cb.nd ? (sr.cb.nd > 0 ? "→" : "←") : "–", sr.r.iters, R.sway ? sr.ratio : "–", u], cls: u > 1 ? "bad" : "" } }), dec: [null, null, null, 0, 3, 2], align: ["l", "l", "c", "r", "r", "r"] })
  // ---- tabel gaya dalam amplop
  const ENV = M.mems.map((m, k) => {
    const st = R.ST[k], mx = { M: st.map(() => -Infinity), V: st.map(() => -Infinity), N: st.map(() => -Infinity) }, mn = { M: st.map(() => Infinity), V: st.map(() => Infinity), N: st.map(() => Infinity) }
    SR.forEach((sr) => sr.F[k].forEach((f, i) => { for (const key of ["M", "V", "N"]) { mx[key][i] = Math.max(mx[key][i], f[key]); mn[key][i] = Math.min(mn[key][i], f[key]) } }))
    return { s: st, mx, mn }
  })
  tables.push({ title: L("Amplop gaya dalam batang (terfaktor, orde-2)", "Member internal force envelope (factored, second-order)"), cols: [L("Batang", "Member"), L("Profil", "Section"), `L (${uLen()})`, `N ${L("tarik", "tens.")} (${uF()})`, `N ${L("tekan", "comp.")} (${uF()})`, `|V| (${uF()})`, `M+ (${uM()})`, `M− (${uM()})`],
    rows: M.mems.map((m, k) => { const e = ENV[k]; return [m.id, m.sec, dm(m.L), dF(Math.max(0, ...e.mx.N)), dF(Math.max(0, ...e.mn.N.map((v) => -v))), dF(Math.max(...e.mx.V.map(Math.abs), ...e.mn.V.map(Math.abs))), dM(Math.max(0, ...e.mx.M)), dM(Math.min(0, ...e.mn.M))] }), dec: [null, null, 2, 1, 1, 1, 1, 1], align: ["l", "l", "r", "r", "r", "r", "r", "r"] })
  // ---- tabel cek batang
  tables.push({ title: L("Pemeriksaan kekuatan batang (AISC 360-22 LRFD) — kombinasi penentu", "Member strength checks (AISC 360-22 LRFD) — governing combination"), cols: [L("Batang", "Member"), L("Kombinasi", "Combination"), `Pr (${uF()})`, `Pc (${uF()})`, `Lb (${uLen()})`, "Cb", "B1", `Mr (${uM()})`, `φMn (${uM()})`, `Vr (${uF()})`, `φVn (${uF()})`, "UR"],
    rows: M.mems.map((m, k) => { const r = MR[k]; return { cells: [m.id, r.cb.id, dF(r.compr ? -r.Pr : r.Pr), dF(r.Pc), dm(CAP[k].Lb), r.gs.Cb, r.B1, dM(r.gs.Mr), dM(r.gs.fl.phiMn), dF(r.Vr), dF(CAP[k].shr.phiVn), urMem[k]], cls: urMem[k] > 1 ? "bad" : "" } }), dec: [null, null, 1, 1, 2, 2, 2, 1, 1, 1, 1, 2], align: ["l", "l", "r", "r", "r", "r", "r", "r", "r", "r", "r", "r"] })
  // ---- reaksi
  const rcRows = []
  for (const { n, i } of sups) for (const c of CASES) if (RC[c]) { const q = RC[c][i]; rcRows.push([n.id, CS()[c], dF(q[0]), dF(q[1]), dM(q[2])]) }
  tables.push({ title: L("Reaksi tumpuan per kasus beban (tanpa faktor, orde-1) — untuk desain pondasi", "Support reactions per load case (unfactored, first-order) — for foundation design"), cols: [L("Tumpuan", "Support"), L("Kasus", "Case"), `Rx (${uF()})`, `Ry ↑ (${uF()})`, `M (${uM()})`], rows: rcRows, dec: [null, null, 1, 1, 1], align: ["l", "l", "r", "r", "r"] })
  const envR = sups.map(({ n, i }) => {
    const pick = (f, sg) => SR.reduce((a, sr) => { const v = sr.r.R[i][f]; return !a || sg * v > sg * a.v ? { v, id: sr.cb.id } : a }, null)
    return { n, ryMax: pick(1, 1), ryMin: pick(1, -1), rx: SR.reduce((a, sr) => { const v = sr.r.R[i][0]; return !a || Math.abs(v) > Math.abs(a.v) ? { v, id: sr.cb.id } : a }, null), mm: SR.reduce((a, sr) => { const v = sr.r.R[i][2]; return !a || Math.abs(v) > Math.abs(a.v) ? { v, id: sr.cb.id } : a }, null) }
  })
  tables.push({ title: L("Reaksi tumpuan terfaktor — amplop (orde-2, DAM)", "Factored support reactions — envelope (second-order, DAM)"), cols: [L("Tumpuan", "Support"), `Ry ${L("maks.", "max")} (${uF()})`, L("kombinasi", "comb."), `Ry ${L("min.", "min")} (${uF()})`, L("kombinasi", "comb."), `|Rx| ${L("maks.", "max")} (${uF()})`, `|M| ${L("maks.", "max")} (${uM()})`],
    rows: envR.map((e) => ({ cells: [e.n.id, dF(e.ryMax.v), e.ryMax.id, dF(e.ryMin.v), e.ryMin.id, dF(Math.abs(e.rx.v)), dM(Math.abs(e.mm.v))], cls: e.ryMin.v < -1e-6 ? "bad" : "" })), dec: [null, 1, null, 1, null, 1, 1], align: ["l", "r", "l", "r", "l", "r", "r"] })
  // ---- perpindahan layan
  if (M.tpl === "frame" || M.tpl === "custom") {
    const rows = M.mems.map((m, k) => (DR[k] ? { m, d: DR[k] } : null)).filter(Boolean).map(({ m, d }) => [m.id, dm(d.h), dmm(d.w * 1000), d.w > 0 ? `h/${nf(d.h / d.w, 0)}` : "–", dmm(d.lim * 1000), ...(SE ? [dmm(d.e * 1000), dmm(d.limE * 1000)] : [])])
    if (rows.length) tables.push({ title: L("Simpangan antar tingkat per kolom (layan)", "Interstory drift per column (service)"), cols: [L("Kolom", "Column"), `h (${uLen()})`, `Δ ${L("angin", "wind")} (${uMM()})`, L("rasio", "ratio"), `${L("batas", "limit")} (${uMM()})`, ...(SE ? [`Cd·δe/Ie (${uMM()})`, `0,02h (${uMM()})`] : [])], rows, dec: [null, 2, 1, null, 1, 1, 1], align: ["l", "r", "r", "r", "r", "r", "r"] })
  }
  // ---- langkah hitung batang penentu
  const S = gm.S, comp = gc.comp, fl = gr.gs.fl, sh = gc.shr
  const isI = S.kind === "I"
  steps.push({ h: `${L("Tekan (E3/E4/E7) —", "Compression (E3/E4/E7) —")} ${gm.id} · ${gm.sec}`, rows: [
    ["Lcx · Lcy", L("K = 1 (DAM) · panjang tak terkekang", "K = 1 (DAM) · unbraced length"), `${nf(gc.Lcx, 2)} · ${nf(gc.Lcy, 2)} m`, `Lc/r = ${nf(comp.lam, 1)} (${comp.mode})`],
    ["Fe", comp.mode === "z" ? "(π²·E·Cw/Lcz² + G·J)/(Ix + Iy)" : "π²·E/(Lc/r)²", `E ${nf(E_ST, 0)}`, `${nf(comp.Fe, 1)} MPa`],
    ["Fcr", "Fy/Fe ≤ 2,25 → 0,658^(Fy/Fe)·Fy ; > 2,25 → 0,877·Fe", `Fy/Fe = ${nf(Fy / comp.Fe, 3)}`, `${nf(comp.Fcr, 1)} MPa`],
    ["Ae", comp.slender ? L("lebar efektif E7", "E7 effective width") : L("tak langsing: Ae = Ag", "nonslender: Ae = Ag"), `Ag ${nf(S.A, 0)} mm²`, `${nf(comp.Ae, 0)} mm²`],
    ["φPn", "0,90·Fcr·Ae", "", `${nf(dF(comp.phiPn), 1)} ${uF()}`],
  ] })
  steps.push({ h: `${L("Lentur", "Flexure")} (${isI ? "F2/F3" : S.kind === "box" ? "F7" : "F8"}) — ${gm.id} · ${gr.cb.id}`, rows: [
    ...(isI ? [["Lp", "1,76·ry·√(E/Fy)", `ry ${nf(S.ry, 1)} mm`, `${nf(fl.Lp / 1000, 2)} m`], ["Lr", "1,95·rts·E/(0,7Fy)·√(J·c/(Sx·ho) + √(…))", `rts ${nf(S.rts, 1)} mm`, `${nf(fl.Lr / 1000, 2)} m`]] : []),
    ["Lb · Cb", "12,5·Mmax/(2,5Mmax + 3MA + 4MB + 3MC)", `${L("segmen", "segment")} ${gr.gs.j + 1}/${gc.nseg}`, `${nf(gc.Lb, 2)} m · ${nf(gr.gs.Cb, 2)}`],
    ["Mp", "Fy·Zx", `Zx ${nf(S.Zx / 1e3, 0)}·10³ mm³`, `${nf(dM(fl.Mp), 1)} ${uM()}`],
    ["φMn", `0,90·Mn (${fl.ls}, ${fl.cls})`, "", `${nf(dM(fl.phiMn), 1)} ${uM()}`],
  ] })
  steps.push({ h: `${L("Geser (G) —", "Shear (G) —")} ${gm.id}`, rows: [
    ["Aw", isI ? "d·tw" : S.kind === "box" ? "2·h·t" : "Ag/2", "", `${nf(sh.Aw ?? S.A / 2, 0)} mm²`],
    ["φVn", `φ·0,6·Fy·Aw·Cv (φ ${nf(sh.phi, 2)}, Cv ${nf(sh.Cv, 2)})`, "", `${nf(dF(sh.phiVn), 1)} ${uF()}`],
    ["Vr / φVn", "", `${nf(dF(gr.Vr), 1)} / ${nf(dF(sh.phiVn), 1)}`, nf(gr.urV, 3)],
  ] })
  steps.push({ h: `${L("Interaksi (H1) & P-δ (B1) —", "Interaction (H1) & P-δ (B1) —")} ${gm.id} · ${gr.cb.id}`, rows: [
    ...(gr.compr ? [["τb", "αPr/Pns ≤ 0,5 → 1 ; > 0,5 → 4(αPr/Pns)(1 − αPr/Pns)", `Pr ${nf(dF(gr.Pr), 1)} ${uF()}`, nf(gr.tau, 3)],
      ["Pe1", "π²·(0,8·τb·EI)/Lc1²", `Lc1 ${nf(gc.Lcx, 2)} m`, isFinite(gr.Pe1) ? `${nf(dF(gr.Pe1), 0)} ${uF()}` : "∞"],
      ["Cm · B1", "0,6 − 0,4·M1/M2 (1,0 bila ada beban melintang) · Cm/(1 − Pr/Pe1) ≥ 1", "", `${nf(gr.Cm, 2)} · ${nf(gr.B1, 3)}`]] : []),
    ["Pr / Pc", gr.compr ? "Pr/φPn" : "Pr/(0,9·Fy·Ag)", `${nf(dF(gr.Pr), 1)} / ${nf(dF(gr.Pc), 1)}`, nf(gr.gs.it.p, 3)],
    ["Mr / Mc", "B1·Mu / φMn", `${nf(dM(gr.gs.Mr), 1)} / ${nf(dM(gr.gs.fl.phiMn), 1)}`, nf(gr.gs.it.m, 3)],
    ["UR", gr.gs.it.eq === "H1-1a" ? "Pr/Pc + 8/9·Mr/Mc (Pr/Pc ≥ 0,2)" : "Pr/(2Pc) + Mr/Mc (Pr/Pc < 0,2)", "", nf(gr.gs.it.ur, 3)],
  ] })
  // ---- gambar
  const envOf = (key) => ENV.map((e) => ({ s: e.s, max: e.mx[key], min: e.mn[key] }))
  drawings.push({ make: (md) => frameModel(M, P0(md)), cap: `${L("Gambar 1 — Model rangka, tumpuan & beban kerja per kasus", "Figure 1 — Frame model, supports & working loads per case")}` })
  drawings.push({ make: (md) => frameDiag(M, envOf("M"), "M", P0(md)), cap: L("Gambar 2 — Amplop momen lentur (semua kombinasi kekuatan, orde-2)", "Figure 2 — Bending moment envelope (all strength combinations, second-order)") })
  drawings.push({ make: (md) => frameDiag(M, envOf("V"), "V", P0(md)), cap: L("Gambar 3 — Amplop gaya geser", "Figure 3 — Shear force envelope") })
  const hasN = ENV.some((e) => e.mx.N.some((v) => Math.abs(v) > 1e-6) || e.mn.N.some((v) => Math.abs(v) > 1e-6))
  let fg = 4
  if (hasN) drawings.push({ make: (md) => frameDiag(M, envOf("N"), "N", P0(md)), cap: L(`Gambar ${fg++} — Amplop gaya aksial`, `Figure ${fg - 1} — Axial force envelope`) })
  // deformasi: kombinasi angin layan bila ada, else D + L
  const dv = SV.W.length ? SV.W.reduce((a, b) => (Math.max(...M.nodes.map((_, i) => Math.abs(b.r.u[3 * i]))) > Math.max(...M.nodes.map((_, i) => Math.abs(a.r.u[3 * i]))) ? b : a)) : { id: "D + L", ...SV.DL }
  const defs = M.mems.map((_, k) => sampleMem(dv.r.mem[k], 24))
  const dk = dfMax ? dfMax.k : -1, defl = dk >= 0 && SV.W.length === 0 ? { k: dk, s: DF[dk].at, v: DF[dk].DL } : null
  drawings.push({ make: (md) => frameDef(M, defs, dv.r.u, P0(md), { combo: dv.id, defl }), cap: `${L(`Gambar ${fg} — Bentuk deformasi layan:`, `Figure ${fg} — Service deformed shape:`)} ${dv.id}` })
  drawings.push({ make: (md) => frameUR(M, urMem, P0(md)), cap: L(`Gambar ${fg + 1} — Peta rasio kapasitas batang`, `Figure ${fg + 1} — Member capacity ratio map`) })
  const nb3 = M.tpl === "frame" && s.pipes ? 3 : 1
  drawings.push(fig3d(() => frame3d(M, { urs: urMem, pipes: M.tpl === "frame" && !!s.pipes, nb: nb3, bs: num(s.bs, 6) }), `${L("Gambar", "Figure")} ${fg + 2} — ${L("Model 3D rangka baja (label: batang · UR)", "3D steel frame model (labels: member · UR)")}`, { id: "rk3d", tab: "3D" }))
  // ---- catatan
  notes.push(L("Analisis: metode kekakuan langsung 2D, orde-2 P-Δ dengan matriks kekakuan geometrik konsisten (iterasi sampai gaya aksial konvergen). Metode Analisis Langsung (AISC 360-22 Bab C): EA dan EI direduksi 0,8, EI juga dikali τb (iterasi), beban notional 0,002·Yi di setiap simpul yang bebas bergoyang dan dikerjakan di semua kombinasi; panjang tekuk dalam bidang memakai K = 1.", "Analysis: 2D direct stiffness method, second-order P-Δ with consistent geometric stiffness (iterated until axial forces converge). Direct Analysis Method (AISC 360-22 Ch. C): EA and EI reduced by 0.8, EI also multiplied by τb (iterated), notional loads 0.002·Yi at every node free to sway and applied in all combinations; in-plane buckling length uses K = 1."),
    L("Efek P-δ di dalam batang diperhitungkan dengan B1 = Cm/(1 − Pr/Pe1) pada momen hasil analisis (konservatif, karena elemen tunggal sudah memuat sebagian P-δ). Batang dianggap tertahan arah keluar bidang di kedua ujungnya; balok punya pengaku lateral antara sesuai masukan. Sambungan, pelat dasar dan angkur dihitung di modul Sambungan Baja memakai reaksi di tabel.", "P-δ within members is covered by B1 = Cm/(1 − Pr/Pe1) on the analysis moments (conservative, since the single element already carries part of P-δ). Members are assumed braced out-of-plane at both ends; beams have intermediate lateral braces as entered. Design connections, base plates and anchors in the Steel Connections module using the reactions table."),
    L("Kombinasi kekuatan SNI 1727:2020 Ps. 2.3.1 (= ASCE 7-16): 1,4D; 1,2D + 1,6L; 1,2D + 1,0L ± 1,0W; 0,9D ± 1,0W; 1,2D + 1,0L ± 1,0E; 0,9D ± 1,0E (W dan E di sini sudah tingkat kekuatan). Layan: D + L dan L untuk lendutan, D + 0,5L ± 0,7W untuk simpangan angin, Cd·δe/Ie untuk simpangan gempa.", "Strength combinations per ASCE 7-16 §2.3.1: 1.4D; 1.2D + 1.6L; 1.2D + 1.0L ± 1.0W; 0.9D ± 1.0W; 1.2D + 1.0L ± 1.0E; 0.9D ± 1.0E (W and E entered at strength level). Service: D + L and L for deflection, D + 0.5L ± 0.7W for wind drift, Cd·δe/Ie for seismic drift."))
  if (R.sway && maxRatio > 2.5) notes.push(L("Δ₂/Δ₁ > 2,5: rangka sangat fleksibel terhadap goyangan — pertimbangkan dasar jepit, profil kolom lebih kaku, atau bresing.", "Δ₂/Δ₁ > 2.5: the frame is very sway-flexible — consider fixed bases, stiffer columns or bracing."))
  for (const w of M.warn) notes.push(`⚠ ${w}`)
  return { mto, title: `${L("Analisis Struktur Baja", "Steel Structure Analysis")} — ${tplName}`, file: `Rangka_${M.tpl}`, sub: `${sub} · ${bad ? `${bad} ${L("pemeriksaan tidak OK", "checks not OK")}` : L("semua OK", "all OK")}`,
    refs: codes, metrics, checks, kv, tables, notes, drawings, cases: {}, combos: [], steps, govTxt: `${gm.id} · ${gr.cb.id}` }
}
