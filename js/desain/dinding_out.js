// Keluaran bersama modul Dinding Penahan Tanah & Tanggul Tangki: pemeriksaan, tabel, lembar hitung, gambar potongan dengan diagram
// tekanan, detail penulangan, model 3D, dan MTO — semuanya dari hasil analyzeWall() (js/desain/dinding.js).
import { L, nf, toDisp, uName, chk, rad, GAMMA_W } from "./core.js"
import { root, T, arrow, dim, PX, lim, scaled } from "./draw.js"
import { sv } from "./ui.js"
import { Scene } from "./view3d.js"
import { clipHalf } from "./dinding.js"
import { barKgM, lapAdd } from "./mto.js"

const Wl = (v, d = 1) => `${nf(toDisp("W", v), d)} ${uName("W")}`
const Mm = (v, d = 1) => `${nf(toDisp("Mm", v), d)} ${uName("Mm")}`
const Q = (v, d = 1) => `${nf(toDisp("Q", v), d)} ${uName("Q")}`
const Gm = (v, d = 1) => `${nf(toDisp("G", v), d)} ${uName("G")}`
const m_ = (v, d = 2) => `${nf(v, d)} m`
const sec = (h, rows) => ({ h, rows: rows.filter(Boolean) })
export const TYPE_LAB = () => ({ D: L("Berat sendiri", "Self weight"), S: L("Tanah di atas tumit", "Soil over heel"), H: L("Tekanan tanah", "Earth pressure"), W: L("Air", "Water"),
  L: L("Beban merata", "Surcharge"), Lv: L("Beban merata (daya dukung)", "Surcharge (bearing)"), Ts: L("Tanah depan (daya dukung)", "Front soil (bearing)"), E: L("Gempa", "Seismic"),
  Le: L("Beban merata saat gempa", "Seismic-case surcharge"), F: L("Cairan", "Liquid"), Fv: L("Cairan di atas tumit", "Liquid over heel") })
const REF_STAB = () => L("kriteria masukan · SNI 8460:2017", "input criteria · SNI 8460:2017")

// ---------------------------------------------------------------- pemeriksaan
export function wallChecks(R, o = {}) {
  const pre = o.pre || "", out = [], B = R.G.B, uQ = uName("Q")
  for (const c of R.cases) {
    const g = `${pre}${L("Stabilitas", "Stability")} (ASD) — ${c.lab}`
    out.push(chk(g, L("Guling: FS = ΣMr / ΣMo", "Overturning: FS = ΣMr / ΣMo"), REF_STAB(), c.fsOT, c.fsOTr, "", { mode: "ge" }))
    out.push(chk(g, L("Geser: FS = (μ·N + ca·B' + Pp) / ΣH", "Sliding: FS = (μ·N + ca·B' + Pp) / ΣH"), REF_STAB(), c.fsSL, c.fsSLr, "", { mode: "ge" }))
    out.push(chk(g, L(`Eksentrisitas |e| ≤ B/${c.eDiv}`, `Eccentricity |e| ≤ B/${c.eDiv}`), REF_STAB(), c.pr.over ? Infinity : Math.abs(c.e), B / c.eDiv, "m", { d: 3, note: c.pr.over ? L("resultan di luar dasar", "resultant outside the base") : "" }))
    out.push(chk(g, L("Daya dukung q maks ≤ qa", "Bearing q max ≤ qa") + (c.fqa !== 1 ? ` × ${nf(c.fqa, 2)}` : ""), L("qa dari data tanah / manual", "qa from soil data / manual"), toDisp("Q", c.qmax), toDisp("Q", c.qa), uQ, { d: 1 }))
  }
  if (R.K.E && R.K.E.lim) out.push(chk(`${pre}${L("Gempa", "Seismic")}`, L("Mononobe–Okabe: φ − β − ψ ≥ 0", "Mononobe–Okabe: φ − β − ψ ≥ 0"), "AASHTO A11.3.1", false, true, "", { mode: "bool", note: L("timbunan miring tidak stabil pada kh ini — pakai analisis baji / GLE", "the sloping backfill is unstable at this kh — use a wedge / GLE analysis") }))
  const st = R.st
  if (st) {
    const uM = uName("Mm"), uW = uName("W")
    for (const [k, nm] of [["stem", L("Batang dinding", "Stem")], ["heel", L("Tumit", "Heel")], ["toe", L("Kaki", "Toe")]]) {
      const x = st[k], g = `${pre}${nm} (LRFD)`, face = k === "stem" ? L("muka tanah", "soil face") : x.face === "top" ? L("atas", "top") : L("bawah", "bottom")
      out.push(chk(g, `${L("Lentur", "Flexure")} Mu ≤ φMn — ${x.bars.txt} ${face}`, "ACI 318 §7.5, §22.3", toDisp("Mm", x.Mu), toDisp("Mm", x.phiMn), uM, { d: 1, note: x.gov + (st.Sd > 1 ? ` · Sd ${nf(st.Sd, 2)}` : "") + (x.over ? L(" · resultan terfaktor di luar dasar → 1,6 × tekanan layan", " · factored resultant outside base → 1.6 × service pressure") : "") }))
      out.push(chk(g, L("Geser Vu ≤ φVc (tanpa tulangan geser)", "Shear Vu ≤ φVc (no shear reinforcement)"), "ACI 318 §22.5", toDisp("W", x.Vu), toDisp("W", x.phiVc), uW, { d: 1, note: x.govV + (k === "toe" ? L(" · di d dari muka batang", " · at d from the stem face") : "") + (x.shAs ? L(" · As ditambah agar ρw cukup untuk geser", " · As increased so ρw suffices for shear") : "") }))
      out.push(chk(g, L("As pakai ≥ As min = 0,0018·b·h", "As provided ≥ As min = 0.0018·b·h"), "ACI 318 §7.6.1, §24.4", x.bars.As, x.Amin, "mm²/m", { mode: "ge", d: 0 }))
      out.push(chk(g, L("Jarak tulangan s ≤ min(3h; 450 mm)", "Bar spacing s ≤ min(3h; 450 mm)"), "ACI 318 §7.7.2.3", x.bars.s, x.smax, "mm", { d: 0 }))
      if (!x.ok) out.push(chk(g, L("Penampang terkendali tarik (εt ≥ 0,005)", "Tension-controlled section (εt ≥ 0.005)"), "ACI 318 §21.2", false, true, "", { mode: "bool", note: L("tebalkan penampang", "increase the thickness") }))
    }
    out.push(chk(`${pre}${L("Detail", "Detailing")} (LRFD)`, L("Penyaluran kait tulangan batang: ldh ≤ tebal telapak − selimut", "Stem bar hook development: ldh ≤ base thickness − cover"), "ACI 318 §25.4.3", st.ldh, st.ldhAvail, "mm", { d: 0 }))
    out.push(chk(`${pre}${L("Detail", "Detailing")} (LRFD)`, L("Tulangan horizontal batang ≥ 0,0020·b·h (dua muka)", "Stem horizontal bars ≥ 0.0020·b·h (two faces)"), "ACI 318 §11.6.1", st.hor.As, st.Ah, "mm²/m", { mode: "ge", d: 0, note: st.hor.txt + L(" tiap muka", " each face") }))
  }
  const sc = R.sec
  if (sc) {
    const m = R.I.mas, cr = R.I.crit, uQ2 = uName("Q")
    const add = (s, seis) => {
      const g = `${pre}${L("Penampang dinding gravitasi", "Gravity wall section")} (ASD) — ${seis ? L("gempa", "seismic") : L("statis", "static")}`, lv = `y = ${nf(s.y, 2)} m`
      out.push(chk(g, `${L("Tekan", "Compression")} σ maks ≤ fa · ${lv}`, L("mutu pasangan / beton massa", "masonry / mass concrete grade"), toDisp("Q", s.smax), toDisp("Q", m.fa * 1000), uQ2, { d: 1 }))
      if (s.y > 0) {
        out.push(chk(g, `${L("Tanpa tarik", "No tension")} |e| ≤ w/${seis ? cr.eE : 6} · ${lv}`, L("resultan di sepertiga tengah", "resultant in the middle third"), Math.abs(s.e), s.w / (seis ? cr.eE : 6), "m", { d: 3 }))
        out.push(chk(g, `${L("Geser siar", "Joint sliding")} FS = μj·N/H · ${lv}`, REF_STAB(), s.fsJ, seis ? cr.fsSLe : cr.fsSL, "", { mode: "ge" }))
      }
    }
    sc.S.forEach((s) => add(s, false)); if (sc.E) sc.E.forEach((s) => add(s, true))
  }
  return out
}

// ---------------------------------------------------------------- tabel
export function wallTables(R, o = {}) {
  const tl = TYPE_LAB(), uW = uName("W"), uM = uName("Mm"), uQ = uName("Q"), out = []
  out.push({ title: L("Gaya per meter panjang dinding (layan)", "Forces per metre of wall (service)"), cols: [L("Komponen", "Component"), L("Jenis", "Type"), `V (${uW})`, `H (${uW})`, "x (m)", "y (m)", `M ${L("toe", "toe")} (${uM})`],
    rows: R.items.map((it) => [it.lab, tl[it.t] || it.t, toDisp("W", it.V), toDisp("W", it.H), it.x, it.y, toDisp("Mm", it.V !== 0 ? -it.V * it.x : it.H * it.y)]), dec: [null, null, 2, 2, 3, 3, 2], align: ["l", "l", "r", "r", "r", "r", "r"] })
  out.push({ title: L("Stabilitas per kasus (ASD)", "Stability per case (ASD)"), cols: [L("Kasus", "Case"), `N (${uW})`, `ΣH (${uW})`, `ΣMr (${uM})`, `ΣMo (${uM})`, "FS OT", "FS SL", "e (m)", `q ${L("maks", "max")} (${uQ})`, `qa (${uQ})`, "Status"],
    rows: R.cases.map((c) => ({ cells: [c.lab, toDisp("W", c.N), toDisp("W", c.Hd - c.Hr), toDisp("Mm", c.Mr), toDisp("Mm", c.Mo), c.fsOT, c.fsSL, c.e, toDisp("Q", c.qmax), toDisp("Q", c.qa), c.ok ? "OK" : "NOT OK"], cls: c.ok ? "" : "bad" })),
    dec: [null, 1, 1, 1, 1, 2, 2, 3, 1, 1, null], align: ["l", "r", "r", "r", "r", "r", "r", "r", "r", "r", "l"] })
  if (R.st) {
    const st = R.st
    out.push({ title: L("Desain beton bertulang (LRFD, per 1 m)", "Reinforced concrete design (LRFD, per 1 m)"), cols: [L("Penampang", "Section"), "h (mm)", "d (mm)", L("Kombinasi", "Combination"), `Mu (${uM})`, `φMn (${uM})`, `Vu (${uW})`, `φVc (${uW})`, "As perlu (mm²/m)", L("Tulangan", "Bars")],
      rows: ["stem", "heel", "toe"].map((k) => { const x = st[k]; return { cells: [x.nm, x.h * 1000, x.d, x.gov, toDisp("Mm", x.Mu), toDisp("Mm", x.phiMn), toDisp("W", x.Vu), toDisp("W", x.phiVc), Math.max(x.AsReq || 0, x.Amin), `${x.bars.txt} ${k === "stem" ? L("muka tanah", "soil face") : x.face === "top" ? L("atas", "top") : L("bawah", "bottom")}`], cls: x.Mu <= x.phiMn + 1e-9 && x.Vu <= x.phiVc + 1e-9 ? "" : "bad" } }),
      dec: [null, 0, 0, null, 1, 1, 1, 1, 0, null], align: ["l", "r", "r", "l", "r", "r", "r", "r", "r", "l"] })
    out.push({ title: L("Kombinasi beban struktur (LRFD)", "Structural load combinations (LRFD)"), cols: [L("Kode", "Code"), L("Rumus", "Formula"), `N (${uW})`, "e (m)", `Mu ${L("batang", "stem")} (${uM})`, `Mu ${L("tumit", "heel")} (${uM})`, `Mu ${L("kaki", "toe")} (${uM})`],
      rows: st.combos.map((c) => [c.id, c.lab, toDisp("W", c.c.N), c.c.pr.over ? "—" : c.c.e, toDisp("Mm", c.stem.M), toDisp("Mm", c.heel.M), toDisp("Mm", c.toe.M)]), dec: [null, null, 1, 3, 1, 1, 1], align: ["l", "l", "r", "r", "r", "r", "r"] })
  }
  if (R.sec) {
    const rows = []
    for (const [k, arr] of [[L("Statis", "Static"), R.sec.S], [L("Gempa", "Seismic"), R.sec.E]]) if (arr) arr.forEach((s) => rows.push([k, s.y, s.w, toDisp("W", s.N), toDisp("W", s.H), s.e, toDisp("Q", s.smax), toDisp("Q", s.smin), s.fsJ]))
    out.push({ title: L("Tegangan penampang dinding gravitasi", "Gravity wall section stresses"), cols: [L("Kasus", "Case"), "y (m)", "w (m)", `N (${uW})`, `H (${uW})`, "e (m)", `σ ${L("maks", "max")} (${uQ})`, `σ ${L("min", "min")} (${uQ})`, "FS " + L("siar", "joint")], rows, dec: [null, 2, 2, 1, 1, 3, 1, 1, 2], align: ["l", "r", "r", "r", "r", "r", "r", "r", "r"] })
  }
  return out
}

// ---------------------------------------------------------------- lembar hitung
export function wallSteps(R) {
  const I = R.I, r = I.ret, K = R.K, G = R.G, th = R.th, E = K.E, out = [], ca = Math.cos(rad(K.a)), sa = Math.sin(rad(K.a))
  const Hp = R.yTop, cant = R.cant
  const kRow = K.src === "rankine" ? [L("Ka (Rankine, timbunan miring)", "Ka (Rankine, sloping backfill)"), "cosβ·(cosβ − √(cos²β − cos²φ)) / (cosβ + √(cos²β − cos²φ))", `φ = ${nf(r.phi, 1)}°, β = ${nf(r.b || 0, 1)}°`, nf(K.K, 4)]
    : K.src === "coulomb" ? [L("Ka (Coulomb)", "Ka (Coulomb)"), "cos²(φ − θ) / [cos²θ·cos(δ + θ)·(1 + √(sin(δ + φ)·sin(φ − β) / (cos(δ + θ)·cos(β − θ))))²]", `φ ${nf(r.phi, 1)}°, δ ${nf(r.d, 1)}°, θ ${nf(G.om, 2)}°, β ${nf(r.b || 0, 1)}°`, nf(K.K, 4)]
    : K.src === "rest" ? [L("K0 (diam, Jaky–Kézdi)", "K0 (at rest, Jaky–Kézdi)"), "(1 − sinφ)·(1 + sinβ)", `φ = ${nf(r.phi, 1)}°, β = ${nf(r.b || 0, 1)}°`, nf(K.K, 4)]
    : [L("K cairan (hidrostatik)", "K liquid (hydrostatic)"), "K = 1/cosθ", `θ = ${nf(G.om, 2)}°`, nf(K.K, 4)]
  out.push(sec(L("Koefisien tekanan", "Pressure coefficients"), [kRow,
    [L("Arah gaya pada bidang punggung", "Thrust direction on the back plane"), cant ? (K.src === "rest" ? L("horizontal", "horizontal") : "δ = β (bidang semu)") : "δ + θ", "", `${nf(K.a, 2)}° ${L("di bawah horizontal", "below horizontal")}`],
    I.fd.pass ? [L("Kp (pasif depan, Rankine)", "Kp (front passive, Rankine)"), "tan²(45° + φ/2)", `φ = ${nf(I.fd.phiF, 1)}°`, nf(K.Kp, 3)] : null,
    E ? [L("Sudut seismik", "Seismic angle"), "ψ = atan(kh / (1 − kv))", `kh ${nf(E.kh, 3)}, kv ${nf(E.kv, 3)}`, `${nf(E.psi, 2)}°`] : null,
    E ? [L("KAE (Mononobe–Okabe)", "KAE (Mononobe–Okabe)"), "cos²(φ − θ − ψ) / [cosψ·cos²θ·cos(δ + θ + ψ)·(1 + √(sin(δ + φ)·sin(φ − β − ψ) / (cos(δ + θ + ψ)·cos(β − θ))))²]", `φ ${nf(r.phi, 1)}°, δ ${nf(cant ? r.b || 0 : r.d, 1)}°, θ ${nf(cant ? 0 : G.om, 2)}°, β ${nf(r.b || 0, 1)}°`, nf(E.KE, 4) + (E.lim ? " ⚠︎" : "")] : null,
  ]))
  const gT = R.liq ? r.gL : r.g
  out.push(sec(L("Gaya lateral pada bidang punggung", "Lateral forces on the back plane"), [
    [L("Tinggi bidang punggung", "Back plane height"), cant && !R.liq && (r.b || 0) > 0 ? "H' = Hb + (B − xs)·tanβ" : "H' = Hb", cant && !R.liq && (r.b || 0) > 0 ? `${nf(G.Hb, 2)} + (${nf(G.B, 2)} − ${nf(R.xs, 2)}) × tan ${nf(r.b, 1)}°` : "", m_(Hp)],
    [R.liq ? L("Gaya cairan", "Liquid thrust") : L("Gaya tanah", "Earth thrust"), R.hw > 0 ? "P = ∫ K·σv'·dy (γ di atas MAT, γsat − γw di bawah)" : (r.c > 0 ? "P = ∫ (K·γ·z − 2c√K ≥ 0)·dz" : "P = ½·K·γ·H'²"), R.hw > 0 || r.c > 0 ? `K ${nf(K.K, 4)}, γ ${Gm(gT)}` : `½ × ${nf(K.K, 4)} × ${nf(toDisp("G", gT), 2)} × ${nf(Hp, 2)}²`, `${Wl(th.Ps, 2)} @ y = ${m_(th.ys, 3)}`],
    th.Pq > 0 ? [L("Gaya beban merata", "Surcharge thrust"), "Pq = K·q·H'", `${nf(K.K, 4)} × ${Q(r.q)} × ${nf(Hp, 2)}`, `${Wl(th.Pq, 2)} @ y = ${m_(th.yq, 3)}`] : null,
    th.Pw > 0 ? [L("Gaya air", "Water thrust"), "Pw = ½·γw·hw²", `½ × ${nf(GAMMA_W, 2)} × ${nf(R.hw, 2)}²`, `${Wl(th.Pw, 2)} @ y = ${m_(th.yw, 3)}`] : null,
    [L("Komponen horizontal / vertikal", "Horizontal / vertical components"), "Ph = P·cos a ; Pv = P·sin a", `a = ${nf(K.a, 2)}°`, `${Wl((th.Ps + th.Pq) * ca, 2)} / ${Wl((th.Ps + th.Pq) * sa, 2)}`],
    I.fd.pass ? [L("Tahanan pasif depan", "Front passive resistance"), "Pp = [½·Kp·γ·(d2² − d1²) + 2c√Kp·(d2 − d1)]·fp", `d1 ${nf(R.d1, 2)}, d2 ${nf(R.dPas, 2)} m, γ ${Gm(I.fd.gF)}, fp ${nf(I.fd.pRed ?? 1, 2)}`, Wl(R.Pp, 2)] : null,
  ]))
  if (E) out.push(sec(L("Gaya gempa", "Seismic forces"), [
    [L("Koefisien gempa horizontal", "Horizontal seismic coefficient"), I.seis.src || "kh", I.seis.srcTxt || "", nf(E.kh, 3)],
    ["ΔPAE", "½·γ·H'²·[(1 − kv)·KAE − K]", `½ × ${nf(toDisp("G", E.ge), 2)} × ${nf(E.Hp, 2)}² × (${nf(1 - E.kv, 3)} × ${nf(E.KE, 4)} − ${nf(K.K, 4)})`, `${Wl(E.dP, 2)} @ 0,6·H' = ${m_(E.yE, 2)}`],
    [L("Inersia dinding (+ tanah di atas tumit)", "Wall inertia (+ soil over heel)"), "PIR = kh·ΣW", `${nf(E.kh, 3)} × ${nf(toDisp("W", G.pcs.reduce((a, p) => a + p.W, 0) + R.fill.reduce((a, f) => a + f.W, 0)), 1)}`, Wl(E.kh * (G.pcs.reduce((a, p) => a + p.W, 0) + R.fill.reduce((a, f) => a + f.W, 0)), 2)],
    E.Pqe > 0 ? [L("Beban merata saat gempa", "Seismic-case surcharge"), "fq·q·H'·(1 − kv)·KAE", `${nf(E.fqE, 2)} × ${Q(r.q)} × ${nf(E.Hp, 2)} × ${nf(1 - E.kv, 3)} × ${nf(E.KE, 4)}`, Wl(E.Pqe, 2)] : null,
  ]))
  for (const c of R.cases) {
    out.push(sec(`${L("Stabilitas", "Stability")} — ${c.lab}`, [
      [L("Gaya vertikal", "Vertical force"), "N = ΣV", "", Wl(c.N)],
      [L("Momen penahan / guling terhadap ujung kaki", "Resisting / overturning moment about toe"), "ΣMr ; ΣMo", "", `${Mm(c.Mr)} / ${Mm(c.Mo)}`],
      [L("FS guling", "FS overturning"), "ΣMr / ΣMo", `${nf(toDisp("Mm", c.Mr), 1)} / ${nf(toDisp("Mm", c.Mo), 1)}`, `${nf(c.fsOT, 2)} ${c.okOT ? "≥" : "<"} ${nf(c.fsOTr, 2)}`],
      [L("Letak resultan & eksentrisitas", "Resultant location & eccentricity"), "x̄ = (ΣMr − ΣMo)/N ; e = B/2 − x̄", `B ${nf(G.B, 2)} m`, `x̄ ${m_(c.xb, 3)} ; e ${m_(c.e, 3)} (B/${c.eDiv} = ${nf(G.B / c.eDiv, 3)})`],
      [L("Tekanan dasar", "Base pressure"), Math.abs(c.e) <= G.B / 6 ? "q = N/B·(1 ± 6e/B)" : "q maks = 2N / (3·(B/2 − |e|))", c.qb && c.qb.pr.qmax > c.pr.qmax + 1e-9 ? L("termasuk beban merata di tumit & tanah depan", "incl. heel surcharge & front soil") : "", `${Q(c.qmax)} ${c.okQ ? "≤" : ">"} qa ${Q(c.qa)}`],
      [L("Tahanan geser", "Sliding resistance"), "Rs = μ·N + ca·B' + Pp", `${nf(I.fd.mu, 3)} × ${nf(toDisp("W", c.N), 1)} + ${nf(toDisp("Q", I.fd.ca || 0), 1)} × ${nf(c.pr.c || 0, 2)} + ${nf(toDisp("W", c.Pp), 1)}`, Wl(c.Rs)],
      [L("FS geser", "FS sliding"), "Rs / ΣH", `${nf(toDisp("W", c.Rs), 1)} / ${nf(toDisp("W", c.Hd), 1)}`, `${nf(c.fsSL, 2)} ${c.okSL ? "≥" : "<"} ${nf(c.fsSLr, 2)}`],
    ]))
  }
  const st = R.st
  if (st) {
    const rc = I.rc
    out.push(sec(L("Desain penampang (LRFD)", "Section design (LRFD)"), ["stem", "heel", "toe"].flatMap((k) => {
      const x = st[k]
      return [[`${x.nm} — Mu`, L("selubung kombinasi LRFD", "LRFD combination envelope") + (st.Sd > 1 ? " × Sd" : ""), x.gov, Mm(x.Mu)],
        [`${x.nm} — As`, "Mu = φ·As·fy·(d − a/2), a = As·fy/(0,85·fc'·b) ; As ≥ 0,0018·b·h", `d ${nf(x.d, 0)} mm, fc' ${nf(rc.fc, 0)}, fy ${nf(rc.fy, 0)} MPa`, `${nf(Math.max(x.AsReq || 0, x.Amin), 0)} mm²/m → ${x.bars.txt} (${nf(x.bars.As, 0)})`],
        [`${x.nm} — ${L("geser", "shear")}`, "φVc = 0,75·vc·b·d", x.govV, `${Wl(x.phiVc)} ${x.Vu <= x.phiVc ? "≥" : "<"} Vu ${Wl(x.Vu)}`]]
    }).concat([[L("Tulangan horizontal batang", "Stem horizontal bars"), "As,h = 0,0020·b·t̄ (dua muka)", `t̄ ${nf(st.tAvg * 1000, 0)} mm`, `${nf(st.Ah, 0)} mm²/m ${L("tiap muka", "each face")} → ${st.hor.txt}`],
      [L("Tulangan pembagi telapak", "Base distribution bars"), "As = 0,0018·b·h (dua muka)", `h ${nf(G.tb * 1000, 0)} mm`, `${nf(st.Ab, 0)} mm²/m ${L("tiap muka", "each face")} → ${st.dist.txt}`],
      [L("Penyaluran kait", "Hook development"), "ldh (ACI 318 §25.4.3)", `db ${st.stem.bars.db} mm`, `${nf(st.ldh, 0)} ≤ ${nf(st.ldhAvail, 0)} mm`]])))
  }
  return out
}

// ---------------------------------------------------------------- gambar potongan + diagram tekanan
const ptsOf = (p, X, Y) => p.map(([x, y]) => `${X(x).toFixed(PX.d)},${Y(y).toFixed(PX.d)}`).join(" ")
export function wallSecDraw(R, P, o = {}) {
  const G = R.G, B = G.B, cant = R.cant, liq = R.liq, r = R.I.ret, E = R.K.E, c0 = R.cases[0]
  const beta = liq ? 0 : r.b || 0, tbt = Math.tan(rad(beta)), xs = cant ? R.xs : G.back(G.Hb)
  const ext = Math.max(1.0, 0.35 * G.H), xMin = -ext, xMax = B + ext, ySurf = (x) => G.Hb + Math.max(x - xs, 0) * tbt
  const yLo = Math.min(0, -(G.hk || 0)), yHi = Math.max(G.H, ySurf(xMax), R.yTop) + 0.25
  const W = 960, pl = 116, pr = 250, pt = 62, pb = 200
  const k = Math.min((W - pl - pr) / (xMax - xMin), 420 / (yHi - yLo))
  const Hs = Math.round((yHi - yLo) * k + pt + pb), s = root(W, Hs, P, o.title || L("Potongan dinding", "Wall section"))
  scaled(s, k, { cap: L("Potongan dinding", "Wall section") })
  const X = (x) => pl + (x - xMin) * k, Y = (y) => pt + (yHi - y) * k
  const poly = (p, fill, a = {}) => { if (!p.length) return; const e = sv("polygon", { points: ptsOf(p, X, Y), fill, stroke: a.st || "none", "stroke-width": a.sw || 1.5, ...(a.op != null ? { opacity: a.op } : {}), ...(a.dash ? { "stroke-dasharray": a.dash } : {}), ...(a.cls ? { class: a.cls } : {}) }); s.append(e) }
  const line = (x1, y1, x2, y2, c, w = 1.5, dash) => s.append(sv("line", { x1, y1, x2, y2, stroke: c, "stroke-width": w, ...(dash ? { "stroke-dasharray": dash } : {}) }))
  T(s, 24, 30, o.title || L("Potongan dinding", "Wall section"), { c: P.ink, fs: 15, b: true })
  if (o.sub) T(s, 24, 50, o.sub, { c: P.mut, fs: 11.5 })
  // tanah dasar, depan, dan timbunan / isi
  poly([[xMin, yLo - 0.25], [xMax, yLo - 0.25], [xMax, 0], [xMin, 0]], P.sand, { op: 0.32 })
  const xf = cant ? G.toe : G.front(G.Df)
  poly(cant ? [[xMin, 0], [xf, 0], [xf, G.Df], [xMin, G.Df]] : [[xMin, 0], [0, 0], [xf, G.Df], [xMin, G.Df]], P.sand, { op: 0.55 })
  line(X(xMin), Y(G.Df), X(xf), Y(G.Df), P.ink, 2)
  const backB = cant ? [[B, 0], [B, G.tb], [G.x1, G.tb]] : [[B, 0]]
  if (liq) {
    const yG = Math.min(Math.max(r.yG ?? G.Df, cant ? G.tb : 0), G.Hb)
    poly([[G.back(yG), yG], [xMax, yG], [xMax, 0], ...backB], P.sand, { op: 0.55 })
    poly([[xs, G.Hb], [xMax, G.Hb], [xMax, yG], [G.back(yG), yG]], P.liq, { op: 0.55, cls: "dz-liq" })
    line(X(G.back(yG)), Y(yG), X(xMax), Y(yG), P.ink, 1.6)
    line(X(xs), Y(G.Hb), X(xMax), Y(G.Hb), P.water, 1.6)
    T(s, X(xMax) - 6, Y(G.Hb) - 6, L(`muka cairan rencana +${nf(G.Hb - yG, 2)} m`, `design liquid level +${nf(G.Hb - yG, 2)} m`), { c: P.water, fs: 11, a: "end" })
  } else {
    poly([[xs, G.Hb], [xMax, ySurf(xMax)], [xMax, 0], ...backB], P.fillS, { op: 0.7 })
    line(X(xs), Y(G.Hb), X(xMax), Y(ySurf(xMax)), P.ink, 2)
    if (R.hw > 0) {
      const xw = cant ? (R.hw <= G.tb ? B : G.back(R.hw)) : G.back(R.hw)
      line(X(xw), Y(R.hw), X(xMax), Y(R.hw), P.water, 1.6, "6 4")
      T(s, X(xMax) - 6, Y(R.hw) - 6, `▽ MAT +${nf(R.hw, 2)} m`, { c: P.water, fs: 11, a: "end" })
    }
    if (r.q > 0) {
      const n = 6
      for (let i = 0; i < n; i++) { const x = xs + 0.15 + (xMax - xs - 0.3) * i / (n - 1), y = Y(ySurf(x)); arrow(s, X(x), y - 30, X(x), y - 3, P.arw, 1.8) }
      T(s, X((xs + xMax) / 2), Y(ySurf((xs + xMax) / 2)) - 36, `q = ${Q(r.q, 1)}`, { c: P.arw, fs: 11.5, a: "middle" })
    }
    T(s, X(xMax) - 6, Y(Math.max(G.Hb * 0.55, G.tb + 0.3)), `${L("Timbunan", "Backfill")} γ ${nf(toDisp("G", r.g), 1)} · φ ${nf(r.phi, 0)}°${r.c ? ` · c ${nf(toDisp("Q", r.c), 0)}` : ""}${beta ? ` · β ${nf(beta, 0)}°` : ""}`, { c: P.ink, fs: 11, a: "end" })
  }
  if (R.hwf > 0) { line(X(xMin), Y(R.hwf), X(cant ? 0 : G.front(R.hwf)), Y(R.hwf), P.water, 1.6, "6 4"); T(s, X(xMin) + 4, Y(R.hwf) - 6, `▽ +${nf(R.hwf, 2)} m`, { c: P.water, fs: 11 }) }
  // dinding
  for (const pc of G.pcs) { poly(pc.p, cant || R.I.gc >= 23.5 ? P.conc : P.concL, { st: P.concD }); poly(pc.p, s.hatch) }
  if (cant && !liq) line(X(B), Y(0), X(B), Y(R.yTop), P.mut, 1.2, "5 4")
  if (cant && !liq) T(s, X(B) + 4, Y(R.yTop) + 14, L("bidang semu", "virtual back"), { c: P.mut, fs: 10.5 })
  if (P.cad) {                       // DXF: bentuk & ukuran saja, tanpa diagram tekanan
    dims()
    return s
  }
  // diagram tekanan lateral statis (horizontal) di panel kanan
  const ca = Math.cos(rad(R.R0a ?? R.K.a)), x0 = X(xMax) + 30, n = 40, Hp = R.yTop
  const pAt = (y) => { const a = R.th.at(y); return { s: a.ps * ca, q: a.pq * ca, w: a.pw } }
  const pb0 = pAt(0), pmax = Math.max(pb0.s + pb0.q + pb0.w, 1e-6), kp = 150 / pmax
  const lev = Array.from({ length: n + 1 }, (_, i) => Hp * i / n)
  const band = (f0, f1, fill) => { const ptsA = lev.map((y) => [x0 + f1(pAt(y)) * kp, Y(y)]), ptsB = lev.slice().reverse().map((y) => [x0 + f0(pAt(y)) * kp, Y(y)]); s.append(sv("polygon", { points: [...ptsA, ...ptsB].map((p) => p.map((v) => v.toFixed(PX.d)).join(",")).join(" "), fill, opacity: 0.75 })) }
  band(() => 0, (p) => p.s, liq ? P.liq : P.clay)
  if (R.th.Pq > 0) band((p) => p.s, (p) => p.s + p.q, P.acc)
  if (R.th.Pw > 0) band((p) => p.s + p.q, (p) => p.s + p.q + p.w, P.water)
  line(x0, Y(0), x0, Y(Hp), P.ink, 1.6)
  line(X(cant ? B : G.back(0)), Y(0), x0, Y(0), P.mut, 1, "3 4"); line(X(cant ? B : G.back(Hp)), Y(Hp), x0, Y(Hp), P.mut, 1, "3 4")
  T(s, x0, Y(Hp) - 12, R.K.E ? L("Tekanan lateral statis", "Static lateral pressure") : L("Tekanan lateral layan", "Service lateral pressure"), { c: P.ink, fs: 11.5, b: true })
  T(s, x0 + (pb0.s + pb0.q + pb0.w) * kp + 4, Y(0) + 4, Q(pb0.s + pb0.q + pb0.w, 1), { c: P.ink, fs: 11 })
  const res = [[R.th.Ps * ca, R.th.ys, liq ? L("Pcairan", "Pliquid") : "Pa"], [R.th.Pq * ca, R.th.yq, "Pq"], [R.th.Pw, R.th.yw, "Pw"]].filter((x) => x[0] > 1e-6)
  res.forEach(([F, y, nm], i) => { const yy = Y(y); arrow(s, x0 + 175, yy, x0 + 5, yy, i === 0 ? P.arw : i === 1 ? P.acc : P.water, 2.2); T(s, x0 + 176, yy - 6, `${nm} ${Wl(F, 1)}`, { c: P.ink, fs: 11, a: "end" }) })
  if (E) T(s, x0, Y(0) + 22, `ΔPAE ${Wl(E.dP * ca, 1)} @ 0,6H' · kh ${nf(E.kh, 3)}`, { c: P.bad, fs: 11 })
  // tekanan dasar (kasus pertama, termasuk beban daya dukung bila lebih besar)
  const pr0 = c0.qb && c0.qb.pr.qmax > c0.pr.qmax ? c0.qb.pr : c0.pr, yb = Y(yLo) + 4
  if (!pr0.over) {
    const kq = 48 / Math.max(pr0.qmax, 1e-6), xsN = Array.from({ length: 31 }, (_, i) => B * i / 30)
    s.append(sv("polygon", { points: [[X(0), yb], ...xsN.map((x) => [X(x), yb + pr0.at(x) * kq]), [X(B), yb]].map((p) => p.map((v) => v.toFixed(PX.d)).join(",")).join(" "), fill: P.acc, opacity: 0.35, stroke: P.arw, "stroke-width": 1.2 }))
    T(s, X(0) - 4, yb + pr0.at(0) * kq + 4, Q(pr0.at(0), 1), { c: P.arw, fs: 11, a: "end" })
    T(s, X(B) + 4, yb + Math.max(pr0.at(B) * kq, 8), Q(pr0.at(B), 1), { c: P.arw, fs: 11 })
    T(s, X(B) + 4, yb + Math.max(pr0.at(B) * kq, 8) + 16, `${L("tekanan dasar", "base pressure")} — ${c0.lab}`, { c: P.mut, fs: 10.5 })
  }
  // ukuran
  dims()
  function dims() {
    const yd = Y(yLo) + (P.cad ? 34 : 92)
    dim(s, X(0), yd, X(B), yd, `B ${nf(B, 2)} m`, P)
    if (cant) {
      dim(s, X(0), yd + 26, X(G.toe), yd + 26, `${L("kaki", "toe")} ${nf(G.toe, 2)}`, P)
      if (G.heel > 0.01) dim(s, X(G.x1), yd + 26, X(B), yd + 26, `${L("tumit", "heel")} ${nf(G.heel, 2)}`, P)
      T(s, X(G.toe + G.tt / 2), Y(G.H) - 8, `${nf(G.tt * 1000, 0)}`, { c: P.mut, fs: 11, a: "middle" })
      T(s, X(G.toe + G.tbs / 2), Y(G.tb) + 16, `${nf(G.tbs * 1000, 0)}`, { c: P.ink, fs: 11, a: "middle" })
      T(s, X(B) - 6, Y(G.tb / 2) + 4, `tb ${nf(G.tb * 1000, 0)}`, { c: P.ink, fs: 10.5, a: "end" })
      if (G.hk) T(s, X((G.pcs[2].xk || 0) + G.bk) + 6, Y(-G.hk / 2) + 4, `${L("kunci", "key")} ${nf(G.bk * 1000, 0)} × ${nf(G.hk * 1000, 0)}`, { c: P.ink, fs: 10.5 })
    } else {
      T(s, X(G.xTop + G.bt / 2), Y(G.H) - 8, `${nf(G.bt * 1000, 0)}`, { c: P.mut, fs: 11, a: "middle" })
      if (G.n1 > 0) T(s, X(G.front(G.H * 0.6)) - 6, Y(G.H * 0.6), `1 : ${nf(G.n1, 2)}`, { c: P.mut, fs: 10.5, a: "end" })
      T(s, X(G.back(G.H * 0.5)) + 6, Y(G.H * 0.5), `1 : ${nf(G.n2, 2)}`, { c: P.mut, fs: 10.5 })
    }
    dim(s, 26, Y(0), 26, Y(G.H), `H ${nf(G.H, 2)}`, P, 0, true)
    dim(s, X(xMin) + 14, Y(0), X(xMin) + 14, Y(G.Df), `Df ${nf(G.Df, 2)}`, P, 0, true)
  }
  // ringkasan stabilitas
  const sm = R.cases.map((c) => `${c.lab}: FS ${L("guling", "OT")} ${nf(c.fsOT, 2)} · ${L("geser", "SL")} ${nf(c.fsSL, 2)} · e ${nf(c.e, 2)} m · q ${nf(toDisp("Q", c.qmax), 0)}/${nf(toDisp("Q", c.qa), 0)} ${uName("Q")}${c.ok ? "" : " ✕"}`)
  sm.forEach((t, i) => T(s, 24, Hs - 14 - (sm.length - 1 - i) * 17, t, { c: R.cases[i].ok ? P.ok : P.bad, fs: 11.5 }))
  return s
}

// ---------------------------------------------------------------- detail penulangan (kantilever)
export function wallRebarDraw(R, P, o = {}) {
  const G = R.G, st = R.st, rc = R.I.rc, B = G.B
  const yLo = -(G.hk || 0) - 0.15, yHi = G.H + 0.2, xMin = -0.35, xMax = B + 0.9
  const W = 960, pl = 60, pr = 300, pt = 56, pb = 40
  const k = Math.min((W - pl - pr) / (xMax - xMin), 480 / (yHi - yLo))
  const Hs = Math.round((yHi - yLo) * k + pt + pb), s = root(W, Hs, P, L("Detail penulangan dinding", "Wall reinforcement detail"))
  scaled(s, k)
  const X = (x) => pl + (x - xMin) * k, Y = (y) => pt + (yHi - y) * k
  T(s, 24, 30, o.title || L("Detail penulangan (per 1 m)", "Reinforcement detail (per 1 m)"), { c: P.ink, fs: 15, b: true })
  for (const pc of G.pcs) s.append(sv("polygon", { points: ptsOf(pc.p, X, Y), fill: P.concL, stroke: P.concD, "stroke-width": 1.5 }))
  const cS = rc.cover / 1000, cB = rc.coverB / 1000, cT = 0.05
  const bar = (pts, w = 2.4, c = P.reb) => s.append(sv("polyline", { points: pts.map(([x, y]) => `${X(x).toFixed(PX.d)},${Y(y).toFixed(PX.d)}`).join(" "), fill: "none", stroke: c, "stroke-width": w, "stroke-linejoin": "round", "stroke-linecap": "round" }))
  const dot = (x, y, c = P.reb) => s.append(sv("circle", { cx: X(x).toFixed(PX.d), cy: Y(y).toFixed(PX.d), r: P.cad ? st.hor.db / 2000 * k : 3, fill: c }))
  // batang: tulangan utama muka tanah (kait ke telapak), muka depan minimum, horizontal dua muka
  const db = st.stem.bars.db / 1000, hook = 12 * db
  const xb = (y) => G.back(y) - cS
  bar([[xb(G.H - 0.05), G.H - 0.05], [xb(G.tb), G.tb], [G.x1 - cS, cB + db], [Math.min(G.x1 - cS + hook + 0.1, B - cB), cB + db]])
  bar([[G.toe + cS, G.H - 0.05], [G.toe + cS, cB + db], [Math.max(G.toe + cS - hook - 0.1, cB), cB + db]], 1.8)
  const sh = st.hor.s / 1000, nh = Math.max(2, Math.floor((G.H - G.tb - 0.1) / sh))
  for (let i = 0; i <= nh; i++) { const y = G.tb + 0.05 + i * (G.H - G.tb - 0.1) / nh; dot(xb(y) - 0.02, y); dot(G.toe + cS + 0.02, y) }
  // telapak: atas & bawah, pembagi
  bar([[cB, G.tb - cT - 0.1], [cB, G.tb - cT], [B - cB, G.tb - cT], [B - cB, G.tb - cT - 0.1]])
  bar([[cB, cB + 0.1], [cB, cB], [B - cB, cB], [B - cB, cB + 0.1]])
  const sd = st.dist.s / 1000, nd = Math.max(2, Math.floor((B - 2 * cB) / sd))
  for (let i = 0; i <= nd; i++) { const x = cB + 0.03 + i * (B - 2 * cB - 0.06) / nd; dot(x, G.tb - cT - 0.025); dot(x, cB + 0.025) }
  if (G.hk) { const kp = G.pcs[2], xk = kp.xk || 0; bar([[xk + 0.06, cB + 0.3], [xk + 0.06, -G.hk + 0.06], [xk + G.bk - 0.06, -G.hk + 0.06], [xk + G.bk - 0.06, cB + 0.3]], 2) }
  // drainase: filter kerikil + pipa berlubang + lubang sulingan
  const yD0 = G.tb, yD1 = Math.max(G.Hb - 0.4, G.tb + 0.4)
  if (!R.liq) {
    const fp = [[G.back(yD0), yD0], [G.back(yD0) + 0.3, yD0], [G.back(yD1) + 0.3, yD1], [G.back(yD1), yD1]]
    s.append(sv("polygon", { points: ptsOf(fp, X, Y), fill: P.concD, opacity: 0.22, stroke: P.mut, "stroke-dasharray": "3 3" }))
    s.append(sv("circle", { cx: X(G.back(yD0) + 0.15).toFixed(PX.d), cy: Y(yD0 + 0.1).toFixed(PX.d), r: lim(P, 0.05 * k, 4), fill: "none", stroke: P.ink, "stroke-width": 1.4 }))
    const yw = Math.max(G.Df + 0.15, G.tb + 0.15)
    s.append(sv("line", { x1: X(G.toe) - 6, y1: Y(yw), x2: X(G.x1) + 4, y2: Y(yw - 0.04), stroke: P.water, "stroke-width": 3 }))
  }
  // label
  const lx = X(xMax) + 10, labs = [
    [P.reb, `${st.stem.bars.txt} — ${L("utama batang, muka tanah, kait 90° ke telapak", "stem main bars, soil face, 90° hook into base")}`],
    [P.reb, `${st.hor.txt} — ${L("horizontal, dua muka", "horizontal, both faces")}`],
    [P.reb, `${st.hor.txt} — ${L("vertikal muka depan (minimum)", "front face vertical (minimum)")}`],
    [P.reb, `${st.heel.bars.txt} — ${L("telapak atas (tumit)", "base top (heel)")}`],
    [P.reb, `${st.toe.bars.txt} — ${L("telapak bawah (kaki)", "base bottom (toe)")}`],
    [P.reb, `${st.dist.txt} — ${L("pembagi telapak, dua muka", "base distribution, both faces")}`],
    [P.mut, L(`Selimut: batang ${rc.cover} mm, telapak ${rc.coverB} mm`, `Cover: stem ${rc.cover} mm, base ${rc.coverB} mm`)],
    [P.mut, `ldh ${nf(st.ldh, 0)} mm ≤ ${nf(st.ldhAvail, 0)} mm`],
    ...(R.liq ? [] : [[P.water, L("Lubang sulingan Ø75 PVC", "Ø75 PVC weep holes")], [P.water, L("Filter kerikil 300 mm berbalut geotekstil", "300 mm gravel filter wrapped in geotextile")], [P.water, L("Pipa drainase berlubang Ø100 di kaki filter", "Ø100 perforated drain pipe at the filter toe")]]),
  ]
  labs.forEach(([c, t], i) => T(s, lx, pt + 18 + i * 22, t, { c, fs: 11 }))
  return s
}

// ---------------------------------------------------------------- sketsa formulir (lambang ukuran)
export function wallSketch(g, P) {
  const W = 520, Hs = 300, s = root(W, Hs, P, L("Sketsa dinding", "Wall sketch"))
  const cant = g.type !== "grav", B = Math.max(g.B, 0.5), H = Math.max(g.H, 0.5)
  const k = Math.min(300 / (B + 1.6), 230 / (H + (g.hk || 0) + 0.4)), x0 = 110, y0 = 255
  const X = (x) => x0 + x * k, Y = (y) => y0 - y * k
  const fillP = (p, f, o = {}) => s.append(sv("polygon", { points: p.map(([x, y]) => `${X(x).toFixed(PX.d)},${Y(y).toFixed(PX.d)}`).join(" "), fill: f, stroke: o.st || "none", "stroke-width": 1.4, ...(o.op != null ? { opacity: o.op } : {}) }))
  const xT = cant ? 0 : g.n1 * H + g.bt, xb = cant ? (y) => g.toe + g.tbs + (g.tt - g.tbs) * (y - g.tb) / Math.max(H - g.tb, 1e-6) : (y) => B + (xT - B) * y / H
  fillP(cant ? [[xb(g.Hb), g.Hb], [B + 1.2, g.Hb], [B + 1.2, 0], [B, 0], [B, g.tb], [g.toe + g.tbs, g.tb]] : [[xb(g.Hb), g.Hb], [B + 1.2, g.Hb], [B + 1.2, 0], [B, 0]], P.fillS, { op: 0.7 })
  fillP([[-0.8, 0], [cant ? g.toe : g.n1 * g.Df, 0], [cant ? g.toe : g.n1 * g.Df, g.Df], [-0.8, g.Df]], P.sand, { op: 0.6 })
  if (cant) {
    fillP([[0, 0], [B, 0], [B, g.tb], [0, g.tb]], P.conc, { st: P.concD })
    fillP([[g.toe, g.tb], [g.toe + g.tbs, g.tb], [g.toe + g.tt, H], [g.toe, H]], P.conc, { st: P.concD })
    if (g.hk > 0.01) { const xk = g.keyAt === "heel" ? B - g.bk : g.keyAt === "toe" ? 0 : g.toe + g.tbs - g.bk; fillP([[xk, 0], [xk + g.bk, 0], [xk + g.bk, -g.hk], [xk, -g.hk]], P.conc, { st: P.concD }) }
    T(s, X(g.toe / 2), Y(-0.05) + 14, L("kaki", "toe"), { c: P.mut, fs: 10.5, a: "middle" })
    T(s, X(g.toe + g.tt / 2), Y(H) - 6, "tt", { c: P.ink, fs: 11, a: "middle" })
    T(s, X(g.toe + g.tbs) + 4, Y(g.tb) - 6, "tbs", { c: P.ink, fs: 11 })
    T(s, X(B) + 4, Y(g.tb / 2) + 4, "tb", { c: P.ink, fs: 11 })
    if (g.hk > 0.01) T(s, X(g.toe + g.tbs) + 4, Y(-g.hk / 2) + 4, "hk × bk", { c: P.ink, fs: 10.5 })
  } else {
    fillP([[0, 0], [B, 0], [g.n1 * H + g.bt, H], [g.n1 * H, H]], P.concL, { st: P.concD })
    T(s, X(g.n1 * H + g.bt / 2), Y(H) - 6, "bt", { c: P.ink, fs: 11, a: "middle" })
    T(s, X(g.n1 * H * 0.5) - 6, Y(H * 0.5), "1 : n1", { c: P.ink, fs: 10.5, a: "end" })
  }
  dim(s, X(0), Y(-(g.hk || 0)) + 30, X(B), Y(-(g.hk || 0)) + 30, "B", P)
  dim(s, 40, Y(0), 40, Y(H), "H", P, 0, true)
  dim(s, X(-0.8) + 8, Y(0), X(-0.8) + 8, Y(g.Df), "Df", P, 0, true)
  dim(s, X(B + 1.2) - 6, Y(g.Df), X(B + 1.2) - 6, Y(g.Hb), "Hr", P, -36, true)
  return s
}

// ---------------------------------------------------------------- model 3D (penggalan dinding sepanjang Lv)
// ekstrusi poligon potongan (x, y) sepanjang sumbu dunia y ∈ [0, Lv]; z = y − Df (muka tanah depan = 0); dipotong di z = 0
function extrude(S, p, Lv, zOf, m, o = {}) {
  const parts = [clipHalf(p, (q) => -zOf(q[1])), clipHalf(p, (q) => zOf(q[1]))].filter((x) => x.length)
  for (const pp of parts) {
    const P3 = (q, y) => [q[0], y, zOf(q[1])]
    S.face(pp.map((q) => P3(q, 0)), m, o); S.face(pp.map((q) => P3(q, Lv)).reverse(), m, o)
    for (let i = 0; i < pp.length; i++) { const a = pp[i], b = pp[(i + 1) % pp.length]; S.face([P3(a, 0), P3(b, 0), P3(b, Lv), P3(a, Lv)], m, { ...o, ed: [true, true, true, true] }) }
  }
}
export function wall3d(R, o = {}) {
  const G = R.G, B = G.B, cant = R.cant, liq = R.liq, r = R.I.ret, Lv = o.Lv || Math.min(Math.max(2.5 * G.H, 4), 8), zOf = (y) => y - G.Df
  const all = ["wall", "soil", "lab"]
  const S = new Scene({ title: o.title || L(`Dinding ${cant ? "kantilever" : "gravitasi"} H ${nf(G.H, 2)} m · B ${nf(B, 2)} m — penggalan ${nf(Lv, 1)} m`, `${cant ? "Cantilever" : "Gravity"} wall H ${nf(G.H, 2)} m · B ${nf(B, 2)} m — ${nf(Lv, 1)} m segment`),
    view: { yaw: 38, pitch: 22 }, modes: [{ id: "all", lab: L("Dengan timbunan", "With backfill"), show: all }, { id: "wall", lab: L("Dinding saja", "Wall only"), show: ["wall", "lab"] }] })
  const xMin = -Math.max(1.5, 0.4 * G.H), xMax = B + Math.max(2, 0.6 * G.H)
  S.veil = [xMin, 0, xMax, Lv, "soil", 0.25]
  for (const pc of G.pcs) extrude(S, pc.p, Lv, zOf, cant || R.I.gc >= 23.5 ? "conc" : "concL", { g: "wall" })
  const xs = cant ? R.xs : G.back(G.Hb), tbt = Math.tan(rad(liq ? 0 : r.b || 0)), backB = cant ? [[B, 0], [B, G.tb], [G.x1, G.tb]] : [[B, 0]]
  if (liq) {
    const yG = Math.min(Math.max(r.yG ?? G.Df, cant ? G.tb : 0), G.Hb)
    extrude(S, [[G.back(yG), yG], [xMax, yG], [xMax, 0], ...backB], Lv, zOf, "soil", { g: "soil", op: 0.6 })
    extrude(S, [[xs, G.Hb], [xMax, G.Hb], [xMax, yG], [G.back(yG), yG]], Lv, zOf, "water", { g: "soil", op: 0.55 })
  } else extrude(S, [[xs, G.Hb], [xMax, G.Hb + (xMax - xs) * tbt], [xMax, 0], ...backB], Lv, zOf, "soilD", { g: "soil", op: 0.55 })
  S.plane(xMin, 0, cant ? G.toe : G.front(G.Df), Lv, 0, "grass", { g: "soil", ed: false, op: 0.7 })
  // lubang sulingan
  if (!liq && G.Hb - G.Df > 0.6) {
    const yw = Math.max(G.Df + 0.15, (cant ? G.tb : 0) + 0.15), sp = o.weep || 2
    for (let y = sp / 2; y < Lv; y += sp) S.cyl([cant ? G.toe - 0.02 : G.front(yw) - 0.02, y, zOf(yw)], [cant ? G.x1 + 0.02 : G.back(yw) + 0.02, y, zOf(yw)], 0.0375, "pipe", { g: "wall", n: 10 })
  }
  S.label([cant ? G.toe : G.front(G.H), 0, zOf(G.H)], cant ? L(`Batang ${nf(G.tt * 1000, 0)}–${nf(G.tbs * 1000, 0)} mm`, `Stem ${nf(G.tt * 1000, 0)}–${nf(G.tbs * 1000, 0)} mm`) : L(`Puncak ${nf(G.bt, 2)} m`, `Crest ${nf(G.bt, 2)} m`), { g: "lab" })
  S.label([B, 0, zOf(0)], `B ${nf(B, 2)} m${cant ? ` · tb ${nf(G.tb, 2)} m` : ""}${G.hk ? ` · ${L("kunci", "key")} ${nf(G.hk, 2)} m` : ""}`, { g: "lab" })
  S.label([xMax, Lv, zOf(G.Hb)], liq ? L("Cairan (tumpahan)", "Liquid (spill)") : L("Timbunan", "Backfill"), { g: "lab", k: "txt" })
  S.label([xMin, 0, 0], "±0,00", { k: "lvl", g: "lab" })
  return S
}

// ---------------------------------------------------------------- MTO (sepanjang Lw)
export function wallMto(bag, R, Lw, o = {}) {
  const G = R.G, cant = R.cant, B = G.B, sfx = o.lab ? ` · ${o.lab}` : "", ws = bag.o.ws ?? 0.3
  const conc = G.pcs.reduce((a, p) => a + p.A, 0) * Lw
  if (cant || o.massConc) bag.add("conc", `${L("Beton dinding", "Wall concrete")} fc' ${nf(o.fc || 28, 0)} MPa${sfx}`, cant ? L("batang + telapak", "stem + base") + (G.hk ? L(" + kunci geser", " + shear key") : "") : L("beton massa", "mass concrete"), conc, "m³")
  else bag.add("misc", `${L("Pasangan batu kali 1 PC : 4 PS", "Stone masonry 1 PC : 4 sand")}${sfx}`, L(`puncak ${nf(G.bt, 2)} m, dasar ${nf(B, 2)} m`, `crest ${nf(G.bt, 2)} m, base ${nf(B, 2)} m`), conc, "m³")
  bag.add("lean", `${L("Lantai kerja", "Lean concrete")} 50 mm${sfx}`, L("melebar 100 mm tiap sisi", "100 mm wider each side"), (B + 0.2) * 0.05 * Lw, "m³", { wk: "c" })
  if (cant && R.st) {
    const st = R.st, cB = R.I.rc.coverB / 1000, n = (s) => Math.ceil(Lw * 1000 / s) + 1
    const kg = (db, len, cnt) => barKgM(db) * len * cnt
    const sm = st.stem.bars, hs = G.H - G.tb
    const lStem = hs - 0.05 + G.tb - cB + 12 * sm.db / 1000
    bag.add("rebar", `${L("Tulangan utama batang", "Stem main bars")} ${sm.txt}${sfx}`, L("muka tanah, kait ke telapak", "soil face, hooked into base"), kg(sm.db, lStem, n(sm.s)), "kg", { db: sm.db })
    const hb = st.hor
    bag.add("rebar", `${L("Tulangan vertikal muka depan", "Front face vertical bars")} ${hb.txt}${sfx}`, L("minimum", "minimum"), kg(hb.db, lStem, n(hb.s)), "kg", { db: hb.db })
    const nH = 2 * (Math.ceil(hs * 1000 / hb.s) + 1), lH = Lw + lapAdd(Lw, hb.db, bag.o)
    bag.add("rebar", `${L("Tulangan horizontal batang", "Stem horizontal bars")} ${hb.txt}${sfx}`, L("dua muka + lewatan", "both faces + laps"), kg(hb.db, lH, nH), "kg", { db: hb.db })
    const lB = B - 2 * cB + 2 * 0.1
    bag.add("rebar", `${L("Tulangan telapak atas", "Base top bars")} ${st.heel.bars.txt}${sfx}`, L("melintang", "transverse"), kg(st.heel.bars.db, lB, n(st.heel.bars.s)), "kg", { db: st.heel.bars.db })
    bag.add("rebar", `${L("Tulangan telapak bawah", "Base bottom bars")} ${st.toe.bars.txt}${sfx}`, L("melintang", "transverse"), kg(st.toe.bars.db, lB, n(st.toe.bars.s)), "kg", { db: st.toe.bars.db })
    const dd = st.dist, nD = 2 * (Math.ceil((B - 2 * cB) * 1000 / dd.s) + 1)
    bag.add("rebar", `${L("Tulangan pembagi telapak", "Base distribution bars")} ${dd.txt}${sfx}`, L("memanjang, dua muka + lewatan", "longitudinal, both faces + laps"), kg(dd.db, Lw + lapAdd(Lw, dd.db, bag.o), nD), "kg", { db: dd.db })
    if (G.hk) bag.add("rebar", `${L("Tulangan kunci geser", "Shear key bars")} ${sm.txt}${sfx}`, L("U, 2 kaki", "U-bars, 2 legs"), kg(sm.db, 2 * (G.hk + 0.3) + G.bk, n(sm.s)), "kg", { db: sm.db })
    bag.add("form", `${L("Bekisting batang (2 muka)", "Stem formwork (2 faces)")}${sfx}`, "", 2 * hs * Lw, "m²")
    bag.add("form", `${L("Bekisting tepi telapak", "Base edge formwork")}${sfx}`, "", 2 * G.tb * Lw + 2 * B * G.tb, "m²")
  } else if (!cant) {
    const sl = Math.hypot(G.H, G.n1 * G.H) + Math.hypot(G.H, G.n2 * G.H)
    bag.add("form", `${L("Bekisting / acuan muka dinding", "Wall face formwork")}${sfx}`, L("dua muka miring", "two battered faces"), o.massConc ? sl * Lw : 0, "m²")
    if (!o.massConc) bag.add("misc", `${L("Siaran / plesteran muka depan", "Front face pointing / plaster")}${sfx}`, "", Math.hypot(G.H - G.Df, G.n1 * (G.H - G.Df)) * Lw, "m²")
  }
  const dEx = G.Df + 0.05, Vex = (B + 2 * ws) * dEx * Lw + (G.hk ? G.bk * G.hk * Lw : 0)
  bag.add("earth", `${L("Galian tanah", "Excavation")}${sfx}`, `${L("kedalaman", "depth")} ${nf(dEx, 2)} m · ${L("ruang kerja", "working space")} ${nf(ws, 2)} m`, Vex, "m³")
  if (!R.liq) {
    const back = cant ? R.fill.reduce((a, f) => a + (f.A || 0), 0) : Math.max(G.n2, 0) * G.Hb * G.Hb / 2
    bag.add("earth", `${L("Timbunan granular di belakang dinding (dipadatkan)", "Granular backfill behind wall (compacted)")}${sfx}`, L("di atas tumit + ruang kerja", "over the heel + working space"), (back + ws * Math.max(G.Hb - (cant ? G.tb : 0), 0)) * Lw, "m³", { tag: "fill" })
    const hD = Math.max(G.Hb - (cant ? G.tb : 0) - 0.3, 0.3)
    bag.add("misc", `${L("Filter kerikil di belakang dinding", "Gravel filter behind wall")}${sfx}`, "300 mm", 0.3 * hD * Lw, "m³")
    bag.add("misc", `${L("Geotekstil pembungkus filter", "Filter-wrapping geotextile")}${sfx}`, L("non-woven", "non-woven"), (2 * hD + 0.6) * Lw, "m²")
    bag.add("misc", `${L("Pipa drainase berlubang Ø100", "Ø100 perforated drain pipe")}${sfx}`, L("di kaki filter, ke saluran", "at the filter toe, to the drain"), Lw, "m")
    const sp = o.weep || 2, rows = Math.max(1, Math.ceil((G.Hb - G.Df) / 1.5))
    bag.add("misc", `${L("Lubang sulingan Ø75 PVC", "Ø75 PVC weep holes")}${sfx}`, L(`@ ${nf(sp, 1)} m, ${rows} baris`, `@ ${nf(sp, 1)} m, ${rows} row(s)`), Math.ceil(Lw / sp) * rows, L("bh", "pcs"))
  }
  return bag
}
