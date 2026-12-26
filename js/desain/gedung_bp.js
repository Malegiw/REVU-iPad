// Void kabel di bawah panel & balok dudukan panel (BP) — tabel desain, langkah hitung, MTO, lapisan denah dan gambar detail.
// Analisis & desain ada di gedung.js (bpLayout → penyaluran beban sel 0,1 m → BP tumpuan sederhana → reaksi ke balok induk).
import { L, nf, barA } from "./core.js"
import { sv } from "./ui.js"
import { root, T, R, path, PX, lim, scaled } from "./draw.js"
import { gridL, gridN, bayLab } from "./gedung.js"
import { eqCol } from "./gedung_ui.js"
import { barKgM } from "./mto.js"

const ln = (s, x1, y1, x2, y2, c, w = 1.5, o = {}) => s.append(sv("line", { x1, y1, x2, y2, stroke: c, "stroke-width": w, "stroke-linecap": "round", ...o }))
const halo = (s, P) => { const t = s.lastChild; if (t && t.setAttribute) { t.setAttribute("stroke", P.bg); t.setAttribute("stroke-width", "3"); t.setAttribute("paint-order", "stroke"); t.setAttribute("stroke-linejoin", "round") } }
const KG_L50 = 3.77     // kg/m siku L50.50.5
const ANG = "L50.50.5"

// ---------------------------------------------------------------- lapisan denah: BP (garis putus = di bawah pelat) + void (silang)
export function bpVoidLayer(s, o, P, X, Y, k, opt = {}) {
  if (!o.BPL || (!o.BPL.lines.length && !o.BPL.voids.length)) return
  const w = lim(P, o.BP.b / 1000 * k, 3)
  o.BPL.lines.forEach((q) => {
    const r = q.dir === "x" ? R(s, X(q.s0), Y(q.c) - w / 2, q.L * k, w, P.conc, P.concD, { sw: 0.9 }) : R(s, X(q.c) - w / 2, Y(q.s0 + q.L), w, q.L * k, P.conc, P.concD, { sw: 0.9 })
    r.setAttribute("stroke-dasharray", "5 3")
    if (opt.lab !== false) {
      // label di sisi yang jauh dari void/panel: arah X → dekat ujung kanan, arah Y → dekat ujung atas
      const vs = o.BPL.voids.filter((v) => v.p === q.p), away = vs.length && vs.every((v) => (q.dir === "x" ? (v.y0 + v.y1) / 2 : (v.x0 + v.x1) / 2) > q.c) ? -1 : 1
      if (q.dir === "x") T(s, X(q.s0 + q.L) - (opt.off ?? 14), Y(q.c) + (away < 0 ? w / 2 + 12 : -w / 2 - 4), q.id, { c: P.steel, fs: 9, b: true, a: "end" })
      else T(s, X(q.c) + (away < 0 ? -w / 2 - 3 : w / 2 + 3), Y(q.s0 + q.L) + (opt.off ?? 14) + 8, q.id, { c: P.steel, fs: 9, b: true, a: away < 0 ? "end" : "start" })
      halo(s, P)
    }
  })
  if (opt.voids === false) return
  o.BPL.voids.forEach((v) => {
    const x1 = X(v.x0), y1 = Y(v.y1), ww = (v.x1 - v.x0) * k, hh = (v.y1 - v.y0) * k
    R(s, x1, y1, ww, hh, opt.over ? "none" : P.bg, P.ink, { sw: 1 })
    ln(s, x1, y1, x1 + ww, y1 + hh, P.ink, 0.6); ln(s, x1, y1 + hh, x1 + ww, y1, P.ink, 0.6)
    if (opt.vlab !== false && Math.max(ww, hh) > 34) {
      const big = ww >= hh, cx = x1 + ww / 2, cy = y1 + hh / 2
      const t = sv("text", { x: cx, y: cy + 3, fill: P.ink, "font-size": 9, "font-weight": 700, "text-anchor": "middle", "font-family": "Helvetica, Arial, sans-serif", ...(big ? {} : { transform: `rotate(-90 ${cx} ${cy})` }) }, "VOID")
      s.append(t); halo(s, P)
    }
  })
}

// ---------------------------------------------------------------- tabel
export function bpTables(o) {
  if (!o.bpDes || (!o.bpDes.length && !o.voDes.length)) return []
  const out = [], eqN = (n) => (o.EQ.find((e) => e.n === n) || {}).nm || "—"
  if (o.bpDes.length) out.push({ title: L(`Balok dudukan panel BP ${o.BP.b}×${o.BP.h} — desain (LRFD, tumpuan sederhana di balok induk)`, `Panel support beams BP ${o.BP.b}×${o.BP.h} — design (LRFD, simply supported on main beams)`),
    cols: [L("Balok", "Beam"), L("Letak", "Location"), "ℓ (m)", L("Panel", "Panels"), "ΣD / ΣL (kN)", "Mu / φMn", "Vu / φVn", L("Tulangan", "Bars"), "Δ LT / ℓ/480 (mm)", L("Reaksi layan D / L (kN) → balok induk", "Service reaction D / L (kN) → main beam")],
    rows: o.bpDes.map((r) => [r.id, r.q.at, nf(r.L, 2), r.q.eq.map(eqN).join(", ") || "—", `${nf(r.PDt, 1)} / ${nf(r.PLt, 1)}`, `${nf(r.Mu, 1)} / ${nf(r.phiMnB, 1)}`, `${nf(r.Vu, 1)} / ${nf(r.phiVn, 1)}`,
      `${r.bot.n}D${r.bot.db} ${L("bwh", "bot")} · ${r.top.n}D${r.top.db} ${L("ats", "top")} · D${r.st.ds}-${r.st.s}`, `${nf(r.defl.dLT, 1)} / ${nf(r.defl.limLT, 1)}`, `${nf(r.R.D[0], 1)} / ${nf(r.R.L[0], 1)} → ${r.sup[0]}; ${nf(r.R.D[1], 1)} / ${nf(r.R.L[1], 1)} → ${r.sup[1]}`]),
    align: ["l", "l", "r", "l", "r", "r", "r", "l", "r", "l"],
    note: L(`ΣD = pelat (sel 0,1 m ke tumpuan terdekat, tanpa luas void) + ½ berat panel di atasnya + berat sendiri ${nf(o.wtBP, 2)} kN/m; ΣL = beban hidup ${nf(o.load.qFL, 2)} kPa pada luas tributari (pola per panel lantai). Mu, Vu dari 1,4D atau 1,2D + 1,6L; tulangan atas untuk momen jepit sebagian Mu/3 (monolit). Reaksi BP masuk ke balok induk sebagai beban titik di simpulnya, lalu ikut analisis rangka.`,
      `ΣD = slab (0.1 m cells to the nearest support, void area excluded) + ½ of the panel weight above + self-weight ${nf(o.wtBP, 2)} kN/m; ΣL = ${nf(o.load.qFL, 2)} kPa live load on the tributary area (pattern per floor bay). Mu, Vu from 1.4D or 1.2D + 1.6L; top bars for partial fixity Mu/3 (monolithic). BP reactions go into the main beams as point loads at their nodes and into the frame analysis.`) })
  if (o.voDes.length) out.push({ title: L("Void kabel di bawah panel — ukuran & tulangan tepi bukaan", "Cable voids under panels — sizes & opening edge bars"),
    cols: [L("Panel", "Panel"), L("Panel lantai", "Floor bay"), L("Void bersih (mm)", "Clear void (mm)"), L("Dudukan panel", "Panel seats"), L("Tulangan ujung void (×2)", "Void end bars (×2)"), L("Tulangan sisi tanpa BP", "Side bars without BP"), L("Diagonal sudut", "Corner diagonals")],
    rows: o.voDes.map((x) => { const e = o.EQ.find((q) => q.n === x.v.n) || {}; return [x.v.nm, bayLab(x.v.i, x.v.j), `${nf(x.v.w * 1000, 0)} × ${nf(x.v.len * 1000, 0)}`,
      (e.sup || []).map((sp) => (sp.kind === "bp" ? sp.ln.id : L("balok induk", "main beam"))).join(" + "), `${x.nEnd}D${x.db} · ℓ ${nf(x.Lend, 2)} m`, x.free ? `${x.free} × ${x.nSide}D${x.db} · ℓ ${nf(x.Lside, 2)} m` : L("— (dibingkai BP)", "— (framed by BP)"), `4 × 2D13 · ℓ 1,2 m`] }),
    align: ["l", "l", "r", "l", "l", "l", "l"],
    note: L(`Void = tapak panel − dudukan (½ lebar BP, atau 100 mm di tepian balok induk) − 50 mm di tiap ujung, sehingga panel menutup void. Tulangan pelat yang terputus ditambahkan ½ di tiap sisi bukaan (SNI 2847 §8.5.4.2); sisi panjang yang dibingkai BP sudah tertumpu balok. Bingkai siku ${ANG} galvanis, tutup firestop setelah kabel ditarik. Momen pelat panel tetap dihitung untuk panel penuh (konservatif).`,
      `Void = panel footprint − seats (½ BP width, or 100 mm on a main-beam ledge) − 50 mm at each end, so the panel covers the void. Interrupted slab bars are added ½ on each side of the opening (ACI 318 §8.5.4.2); long sides framed by BPs are beam-supported. Galvanised ${ANG} edge frame, firestop seal after cable pulling. Slab panel moments are still computed for the full bay (conservative).`) })
  return out
}

// ---------------------------------------------------------------- langkah hitung (BP penentu)
export function bpSteps(o) {
  if (!o.bpDes || !o.bpDes.length) return []
  const r = o.bpDes.reduce((a, b) => (b.Mu / b.phiMnB > a.Mu / a.phiMnB ? b : a)), q = r.q, eqN = q.eq.map((n) => (o.EQ.find((e) => e.n === n) || {}).nm).filter(Boolean).join(", ")
  return [{ h: L(`Balok dudukan panel ${r.id} (penentu) — ${q.at}`, `Panel support beam ${r.id} (governing) — ${q.at}`), rows: [
    [L("Bentang & tumpuan", "Span & supports"), L("tumpuan sederhana di balok induk", "simply supported on main beams"), `${r.sup[0]} — ${r.sup[1]}`, `ℓ = ${nf(r.L, 2)} m`],
    [L("Beban mati", "Dead load"), L("pelat tributari + ½ panel + berat sendiri", "tributary slab + ½ panel + self-weight"), `${nf(r.PDt - r.PEt - r.wsw * r.L, 1)} + ${nf(r.PEt, 1)} (${eqN || "—"}) + ${nf(r.wsw, 2)} × ${nf(r.L, 2)}`, `ΣD = ${nf(r.PDt, 1)} kN`],
    [L("Beban hidup", "Live load"), "qL · A trib", `${nf(o.load.qFL, 2)} × ${nf(r.PLt / Math.max(o.load.qFL, 1e-9), 2)} m²`, `ΣL = ${nf(r.PLt, 1)} kN`],
    [L("Momen terfaktor", "Factored moment"), "Mu = maks(1,4MD; 1,2MD + 1,6ML)", `MD ${nf(r.MDm, 1)} · ML ${nf(r.MLm, 1)} kN·m`, `${nf(r.Mu, 1)} kN·m (${r.gov})`],
    [L("Tulangan bawah", "Bottom bars"), "As ≥ maks(As perlu; 0,25√fc'·b·d/fy)", `d ${nf(r.d, 0)} mm · As ${nf(r.reqB.As || 0, 0)} / ${L("min", "min")} ${nf(r.AsMin, 0)} mm²`, `${r.bot.n}D${r.bot.db} (φMn ${nf(r.phiMnB, 1)})`],
    [L("Tulangan atas (jepit sebagian)", "Top bars (partial fixity)"), "Mu− = Mu/3", `${nf(r.MnegU, 1)} kN·m`, `${r.top.n}D${r.top.db} (φMn ${nf(r.phiMnT, 1)})`],
    [L("Geser di muka balok induk", "Shear at main-beam face"), "φVn = 0,75(0,17√fc'·b·d + Av·fyt·d/s)", `Vu ${nf(r.Vu, 1)} · Vc ${nf(r.Vc, 1)} kN`, `D${r.st.ds}-${r.st.s} (φVn ${nf(r.phiVn, 1)})`],
    [L("Lendutan jangka panjang", "Long-term deflection"), "λΔD + ΔL ≤ ℓ/480 · λ = 2/(1 + 50ρ')", `ΔD ${nf(r.defl.dD, 2)} · ΔL ${nf(r.defl.dL, 2)} · λ ${nf(r.defl.lam, 2)}`, `${nf(r.defl.dLT, 2)} ≤ ${nf(r.defl.limLT, 1)} mm`],
    [L("Reaksi ke balok induk (layan)", "Reaction to main beams (service)"), "R = Σ P·(1 − t/ℓ) / Σ P·t/ℓ", `D ${nf(r.R.D[0], 1)} / ${nf(r.R.D[1], 1)} · L ${nf(r.R.L[0], 1)} / ${nf(r.R.L[1], 1)}`, L("beban titik di simpul balok induk", "point loads at main-beam nodes")]] }]
}

// ---------------------------------------------------------------- MTO
export function bpMto(mto, o, s) {
  if (!o.bpDes) return
  const fcS = `fc' ${nf(s.fc, 0)} MPa`, hook = (db) => 12 * db / 1000, cov = o.inp.cov
  if (o.bpDes.length) {
    const hh = Math.max(o.BP.h - o.tS, 0) / 1000, cl = o.bpDes.reduce((a, r) => a + Math.max(r.L - 2 * r.face, 0.3), 0)
    mto.add("conc", `${L("Balok dudukan panel BP", "Panel support beam BP")} ${o.BP.b}×${o.BP.h} ${fcS}`, `${o.bpDes.length} ${L("balok", "beams")} · ℓn ${nf(cl, 2)} m · ${L("di bawah pelat", "below slab")}`, o.BP.b / 1000 * hh * cl, "m³", { n: o.bpDes.length })
    mto.add("form", `${L("Bekisting", "Formwork")} ${L("balok dudukan panel BP", "panel support beams BP")}`, L("2 sisi + alas", "2 sides + soffit"), (2 * hh + o.BP.b / 1000) * cl, "m²")
    const byDb = new Map(), put = (db, len) => byDb.set(db, (byDb.get(db) || 0) + len)
    for (const r of o.bpDes) {
      const Lb = r.L + 2 * hook(Math.max(r.bot.db, r.top.db)); put(r.bot.db, r.bot.n * Lb); put(r.top.db, r.top.n * Lb)
      const ln0 = Math.max(r.L - 2 * r.face, 0.3), n = Math.ceil(ln0 / (r.st.s / 1000)) + 1, per = (2 * (r.b + r.h) - 8 * cov) / 1000 + 2 * Math.max(6 * r.st.ds, 75) / 1000
      put(r.st.ds, n * per)
    }
    byDb.forEach((len, db) => mto.add("rebar", `${L("Tulangan balok dudukan panel BP", "Panel support beam BP bars")} D${db}`, `${nf(len, 1)} m × ${nf(barKgM(db), 3)} kg/m`, len * barKgM(db), "kg", { db }))
  }
  if (o.voDes.length) {
    const db = o.voDes[0].db, lenT = o.voDes.reduce((a, x) => a + 2 * x.nEnd * x.Lend + x.free * x.nSide * x.Lside, 0), nV = o.voDes.length, dg = 4 * 2 * 1.2 * nV
    mto.add("rebar", `${L("Tulangan tambahan tepi void", "Void edge trimmer bars")} D${db}`, `${nf(lenT, 1)} m`, lenT * barKgM(db), "kg", { db })
    mto.add("rebar", `${L("Tulangan diagonal sudut void", "Void corner diagonal bars")} D13`, `${nV} void × 4 ${L("sudut", "corners")} × 2 × 1,2 m`, dg * barKgM(13), "kg", { db: 13, n: nV * 8 })
    const per = o.voDes.reduce((a, x) => a + 2 * (x.v.w + x.v.len), 0)
    mto.add("steel", `${L("Siku bingkai void", "Void edge angle")} ${ANG} ${L("galvanis + angkur", "galvanised + anchors")}`, `${L("keliling", "perimeter")} ${nf(per, 2)} m × ${KG_L50} kg/m`, per * KG_L50, "kg", { n: nV })
    mto.add("mep", L("Penutup void kabel firestop (board tahan api + sealant intumesen)", "Cable void firestop seal (fire board + intumescent sealant)"), L(`${nV} void · dipasang setelah penarikan kabel`, `${nV} voids · installed after cable pulling`), o.BPL.Avoid, "m²", { n: nV })
  }
}

// ---------------------------------------------------------------- gambar detail: potongan melintang panel (void + BP) & denah void
export function bpDetail(o, s, P) {
  const v0 = o.voDes.reduce((a, b) => { const ea = o.EQ.find((e) => e.n === a.v.n), eb = o.EQ.find((e) => e.n === b.v.n); return eb.W > ea.W ? b : a })
  const v = v0.v, e = o.EQ.find((x) => x.n === v.n), dx = v.dir === "x", sup = e.sup, ts = o.tS / 1000, BP = o.BP, bw = BP.b / 1000, bh = BP.h / 1000
  const MB = dx ? o.B2 : o.B1, mbw = MB.b / 1000, mbh = MB.h / 1000
  const ed = dx ? [e.y0, e.y1] : [e.x0, e.x1], vl = dx ? [v.y0, v.y1] : [v.x0, v.x1], ll = dx ? [v.x0, v.x1] : [v.y0, v.y1], pl = dx ? [e.x0, e.x1] : [e.y0, e.y1]
  const Wd = 980, Hd = 770, s0 = root(Wd, Hd, P, L("Detail void kabel & balok dudukan panel", "Cable void & panel support beam detail"))
  const c = eqCol(e.k, P), rc = P.reb, bpR = o.bpDes.find((r) => sup.some((sp) => sp.kind === "bp" && sp.ln.id === r.id)) || o.bpDes[0]
  T(s0, 20, 30, L(`Detail void kabel & balok dudukan panel — potongan melintang & denah (${e.nm}, ${bayLab(e.i, e.j)})`, `Cable void & panel support beam detail — cross-section & plan (${e.nm}, ${bayLab(e.i, e.j)})`), { c: P.ink, fs: 14, b: true })
  // ---------------- potongan (u = arah tegak lurus BP, z = 0 di muka atas pelat)
  const webs = sup.map((sp) => (sp.kind === "bp" ? { c: sp.c, w: bw, h: bh, bp: true } : { c: sp.c, w: mbw, h: mbh, bp: false }))
  const umin = Math.min(webs[0].c - webs[0].w / 2 - 0.55, vl[0] - 0.9), umax = Math.max(webs[1].c + webs[1].w / 2 + 0.55, vl[1] + 0.9)
  const hMax = Math.max(...webs.map((w) => w.h)), zTray = -hMax - 0.42, zmin = zTray - 0.2, zmax = 1.35
  const k = Math.min(600 / (umax - umin), 440 / (zmax - zmin)), ox = 40 - umin * k + (600 - (umax - umin) * k) / 2, oy = 72 + zmax * k
  const U = (u) => ox + u * k, Z = (z) => oy - z * k
  const rb = (db, r) => (P.cad ? db / 2000 * k : r), ri = (r) => (P.cad ? r + 0.004 * k : 4)   // jari-jari & letak batang: sebenarnya di DXF
  const poly = (pts, fill, stroke, sw = 1.1) => path(s0, "M" + pts.map(([u, z]) => `${U(u).toFixed(PX.d)} ${Z(z).toFixed(PX.d)}`).join(" L") + " Z", { fill, stroke, "stroke-width": sw })
  // pelat + badan balok (dua potong, dipisah void)
  const piece = (a, b) => {
    const pts = [[a, 0], [b, 0]], inW = webs.filter((w) => w.c > a - 1e-6 && w.c < b + 1e-6).sort((p, q) => q.c - p.c)
    pts.push([b, -ts])
    for (const w of inW) pts.push([Math.min(w.c + w.w / 2, b), -ts], [Math.min(w.c + w.w / 2, b), -w.h], [Math.max(w.c - w.w / 2, a), -w.h], [Math.max(w.c - w.w / 2, a), -ts])
    pts.push([a, -ts]); poly(pts, P.conc, P.ink)
  }
  piece(umin, vl[0]); piece(vl[1], umax)
  for (const u of [umin, umax]) path(s0, `M${U(u)} ${Z(0.08)} l${u === umin ? -5 : 5} 5 l${u === umin ? 5 : -5} 5 l${u === umin ? -5 : 5} 5`, { stroke: P.mut, "stroke-width": 0.8 })
  // tulangan: pelat atas & bawah (kait ke bawah di tepi void), sengkang + batang BP / balok induk
  const cv = 0.025
  for (const [a, b, sg] of [[umin + 0.05, vl[0] - cv, 1], [vl[1] + cv, umax - 0.05, -1]]) {
    const end = sg > 0 ? b : a
    path(s0, `M${U(sg > 0 ? a : b)} ${Z(-cv)} L${U(end)} ${Z(-cv)} L${U(end)} ${Z(-ts + cv)} L${U(sg > 0 ? a : b)} ${Z(-ts + cv)}`, { stroke: rc, "stroke-width": 1.4 })
  }
  for (const w of webs) {
    const x1 = U(w.c - w.w / 2 + 0.04), x2 = U(w.c + w.w / 2 - 0.04), y1 = Z(-0.04), y2 = Z(-w.h + 0.04)
    path(s0, `M${x1} ${y1} H${x2} V${y2} H${x1} Z`, { stroke: rc, "stroke-width": 1.1 })
    const r = w.bp ? bpR : null, nb = r ? Math.min(r.bot.n, 5) : 3, nt = r ? Math.min(r.top.n, 4) : 2
    const rB = rb(r ? r.bot.db : 16, 2.6), rT = rb(r ? r.top.db : 16, 2.6), iB = ri(rB), iT = ri(rT)
    for (let i = 0; i < nb; i++) s0.append(sv("circle", { cx: x1 + iB + i * (x2 - x1 - 2 * iB) / Math.max(nb - 1, 1), cy: y2 - iB, r: rB, fill: rc }))
    for (let i = 0; i < nt; i++) s0.append(sv("circle", { cx: x1 + iT + i * (x2 - x1 - 2 * iT) / Math.max(nt - 1, 1), cy: y1 + iT, r: rT, fill: rc }))
  }
  // tulangan tepi (sisi tanpa BP): titik di pelat dekat tepi void
  sup.forEach((sp, i) => { if (sp.kind === "bp") return; const u = i ? vl[1] + 0.06 : vl[0] - 0.06; for (const z of [-cv - 0.012, -ts + cv + 0.012]) s0.append(sv("circle", { cx: U(u), cy: Z(z), r: rb(12, 2.4), fill: rc })) })
  // siku bingkai void
  for (const [u, sg] of [[vl[0], 1], [vl[1], -1]]) path(s0, `M${U(u) - sg * 0.05 * k} ${Z(0)} H${U(u)} V${Z(-0.05)}`, { stroke: P.steel, "stroke-width": 2.4 })
  // panel: rangka dasar (kanal) + badan (dipotong)
  const hB = 0.1, hP = 1.05
  R(s0, U(ed[0]), Z(hB), (ed[1] - ed[0]) * k, hB * k, P.steel, P.ink, { sw: 0.8 })
  R(s0, U(ed[0]), Z(hP), (ed[1] - ed[0]) * k, (hP - hB) * k, c, c, { sw: 1, op: 0.22 })
  path(s0, `M${U(ed[0])} ${Z(hP)} V${Z(hB)} M${U(ed[1])} ${Z(hB)} V${Z(hP)}`, { stroke: c, "stroke-width": 1.6 })
  path(s0, `M${U(ed[0]) - 6} ${Z(hP)} l${(ed[1] - ed[0]) * k * 0.3 + 6} 0 l6 -8 l6 16 l6 -8 L${U(ed[1]) + 6} ${Z(hP)}`, { stroke: P.mut, "stroke-width": 1 })
  T(s0, U((ed[0] + ed[1]) / 2), Z(hP * 0.62), String(e.nm), { c, fs: 10, b: true, a: "middle" }); halo(s0, P)
  // angkur panel
  for (const u of [ed[0] + 0.05, ed[1] - 0.05]) ln(s0, U(u), Z(hB + 0.03), U(u), Z(-0.12), P.ink, 1.4)
  // rak kabel + penggantung, kabel turun lewat void
  const uc = (vl[0] + vl[1]) / 2, tw = Math.max(0.6, vl[1] - vl[0] + 0.2), tu0 = uc - tw / 2, tu1 = uc + tw / 2
  path(s0, `M${U(tu0)} ${Z(zTray + 0.1)} V${Z(zTray)} H${U(tu1)} V${Z(zTray + 0.1)}`, { stroke: P.steel, "stroke-width": 2 })
  const hang = [Math.min(tu0 - 0.05, webs[0].c - webs[0].w / 2 - 0.08), Math.max(tu1 + 0.05, webs[1].c + webs[1].w / 2 + 0.08)]
  for (const u of hang) { ln(s0, U(u), Z(-ts), U(u), Z(zTray - 0.03), P.steel, 1, { "stroke-dasharray": "4 2" }); ln(s0, U(u), Z(zTray - 0.03), U(u < uc ? tu0 : tu1), Z(zTray - 0.03), P.steel, 1.4) }
  const nCab = 4
  for (let i = 0; i < nCab; i++) {
    const uu = vl[0] + (vl[1] - vl[0]) * (i + 0.5) / nCab, ut = tu0 + 0.08 + (tw - 0.16) * (i + 0.5) / nCab
    path(s0, `M${U(uu)} ${Z(0.55)} L${U(uu)} ${Z(-ts - 0.05)} Q${U(uu)} ${Z(zTray + 0.06)} ${U(ut + (i % 2 ? 0.25 : -0.25) * 0.4)} ${Z(zTray + 0.035)} L${U(i % 2 ? tu1 - 0.05 : tu0 + 0.05)} ${Z(zTray + 0.035)}`, { stroke: P.ink, "stroke-width": 2.2, opacity: 0.75 })
  }
  // firestop di muka bawah pelat (setelah kabel ditarik)
  R(s0, U(vl[0]), Z(-ts + 0.045), (vl[1] - vl[0]) * k, 0.045 * k, P.acc, P.acc, { sw: 0.6, op: 0.55 })
  // ukuran: tebal panel (atas), void bersih & BP (bawah), tinggi BP
  const dimH = (a, b, y, txt) => { ln(s0, U(a), y, U(b), y, P.mut, 0.9); for (const u of [a, b]) ln(s0, U(u) - 4, y + 4, U(u) + 4, y - 4, P.mut, 1.1); T(s0, (U(a) + U(b)) / 2, y - 4, txt, { c: P.mut, fs: 8.5, a: "middle" }); halo(s0, P) }
  dimH(ed[0], ed[1], Z(hP) - 18, L(`tapak panel ${nf((ed[1] - ed[0]) * 1000, 0)}`, `panel depth ${nf((ed[1] - ed[0]) * 1000, 0)}`))
  dimH(vl[0], vl[1], Z(-hMax) + 16, L(`void ${nf((vl[1] - vl[0]) * 1000, 0)}`, `void ${nf((vl[1] - vl[0]) * 1000, 0)}`))
  const wb = webs.find((w) => w.bp)
  if (wb) {
    const xx = U(wb.c > uc ? wb.c + wb.w / 2 : wb.c - wb.w / 2) + (wb.c > uc ? 16 : -16)
    ln(s0, xx, Z(0), xx, Z(-wb.h), P.mut, 0.9); for (const z of [0, -wb.h]) ln(s0, xx - 4, Z(z) + 4, xx + 4, Z(z) - 4, P.mut, 1.1)
    const ym = (Z(0) + Z(-wb.h)) / 2, t = sv("text", { x: xx + (wb.c > uc ? 11 : -5), y: ym, fill: P.mut, "font-size": 10, "text-anchor": "middle", transform: `rotate(-90 ${xx + (wb.c > uc ? 11 : -5)} ${ym})` }, `h ${BP.h}`)
    s0.append(t); halo(s0, P)
  }
  { const xm = U(umin) + 18; path(s0, `M${xm} ${Z(0)} l-5 -7 h10 z`, { fill: P.ink }); T(s0, xm + 8, Z(0) - 6, `+${nf(o.geo.hF, 2)}`, { c: P.ink, fs: 8.5 }); halo(s0, P) }
  T(s0, U(umin) + 4, 62, L("POTONGAN B–B (melintang panel)", "SECTION B–B (across the panel)"), { c: P.ink, fs: 10, b: true })
  // nomor penunjuk
  const tag = (u, z, ddx, ddy, nn) => { const x1 = U(u), y1 = Z(z), x2 = x1 + ddx, y2 = y1 + ddy; ln(s0, x1, y1, x2, y2, P.mut, 0.8); s0.append(sv("circle", { cx: x1, cy: y1, r: 2, fill: P.mut })); s0.append(sv("circle", { cx: x2, cy: y2, r: 8.5, fill: P.bg, stroke: P.ink, "stroke-width": 1.2 })); T(s0, x2, y2 + 0.5, String(nn), { c: P.ink, fs: 8, b: true, a: "middle", base: "middle" }) }
  const keys = []
  const addK = (txt, at) => { keys.push(txt); if (at) tag(...at, keys.length) }
  const wBP = webs.filter((w) => w.bp), wM = webs.filter((w) => !w.bp)
  addK(bpR ? L(`Balok dudukan ${bpR.id} ${BP.b}×${BP.h} · ${bpR.bot.n}D${bpR.bot.db} bawah / ${bpR.top.n}D${bpR.top.db} atas · D${bpR.st.ds}-${bpR.st.s} · tumpuan di balok induk`, `Support beam ${bpR.id} ${BP.b}×${BP.h} · ${bpR.bot.n}D${bpR.bot.db} bottom / ${bpR.top.n}D${bpR.top.db} top · D${bpR.st.ds}-${bpR.st.s} · seated on main beams`) : "BP",
    wBP.length ? [wBP[0].c, -bh * 0.7, wBP[0].c < uc ? -38 : 38, 26] : null)
  addK(L(`Pelat t ${o.tS} mm · bawah X ${o.SX.pos.b.txt} / Y ${o.SY.pos.b.txt} · kait 90° di tepi void`, `Slab t ${o.tS} mm · bottom X ${o.SX.pos.b.txt} / Y ${o.SY.pos.b.txt} · 90° hooks at void edge`), [umin + 0.3, -ts / 2, 0, -44])
  addK(L(`Void kabel bersih ${nf(v.w * 1000, 0)} × ${nf(v.len * 1000, 0)} mm (tertutup tapak panel)`, `Clear cable void ${nf(v.w * 1000, 0)} × ${nf(v.len * 1000, 0)} mm (covered by the panel footprint)`), [uc + (vl[1] - vl[0]) * 0.3, -ts / 2, 46, -16])
  addK(L("Rangka dasar panel (kanal) + angkur ke BP / balok — gaya gempa Fp (SNI 1726 Bab 13) dari vendor", "Panel base frame (channel) + anchors into BP / beam — seismic Fp (SNI 1726 Ch. 13) per vendor"), [ed[1] - 0.02, hB / 2, 44, -46])
  addK(L(`Siku ${ANG} galvanis bingkai tepi void + angkur`, `Galvanised ${ANG} void edge frame + anchors`), [vl[0], -0.02, -48, -22])
  addK(L("Firestop: board tahan api + sealant intumesen di sekeliling kabel (setelah kabel ditarik)", "Firestop: fire board + intumescent sealant around cables (after cable pulling)"), [uc - (vl[1] - vl[0]) * 0.3, -ts + 0.02, -44, 24])
  addK(L("Rak kabel (ladder tray) digantung batang ulir dari pelat; kabel naik lewat void ke panel", "Cable ladder tray hung on threaded rods from the slab; cables rise through the void into the panel"), [tu1 - 0.05, zTray + 0.05, 30, 14])
  if (wM.length) addK(L(`Balok induk ${dx ? "B2" : "B1"} ${MB.b}×${MB.h} (panel duduk di tepiannya)`, `Main beam ${dx ? "B2" : "B1"} ${MB.b}×${MB.h} (panel seats on its ledge)`), [wM[0].c, -mbh * 0.6, wM[0].c < uc ? -34 : 34, 22])
  if (v0.free) addK(L(`Tulangan tepi sisi tanpa BP ${v0.nSide}D${v0.db} atas & bawah`, `Edge bars on side without BP ${v0.nSide}D${v0.db} top & bottom`), [sup[0].kind === "bp" ? vl[1] + 0.06 : vl[0] - 0.06, -ts + 0.03, sup[0].kind === "bp" ? 26 : -26, 30])
  const yK = Hd - 212
  T(s0, 20, yK - 16, L("KETERANGAN", "LEGEND"), { c: P.ink, fs: 9.5, b: true })
  keys.forEach((t, i) => { const cx0 = 30, cy0 = yK + i * 16; s0.append(sv("circle", { cx: cx0, cy: cy0 - 4, r: 7, fill: P.bg, stroke: P.ink, "stroke-width": 1 })); T(s0, cx0, cy0 - 3.5, String(i + 1), { c: P.ink, fs: 7.5, b: true, a: "middle", base: "middle" }); T(s0, cx0 + 13, cy0, t, { c: P.ink, fs: 8.8 }) })
  // ---------------- denah void (kanan): arah panjang void vertikal
  const px0 = 680, py0 = 82, pW = 280, pH = 380
  const a0 = Math.min(webs[0].c - webs[0].w / 2, ed[0]) - 0.35, a1 = Math.max(webs[1].c + webs[1].w / 2, ed[1]) + 0.35, b0 = pl[0] - 0.75, b1 = pl[1] + 0.75
  const k2 = Math.min(pW / (a1 - a0), pH / (b1 - b0))
  scaled(s0, k, { t: L("Potongan void kabel & balok dudukan panel", "Section: cable void & panel support beam"), v: [{ x0: px0 - 30, y0: 40, y1: py0 + pH + 60, u: k2, t: L("Denah void & tulangan tepi", "Void plan & edge bars") }] })
  const cx = px0 + pW / 2, X2 = (u) => cx + (u - (a0 + a1) / 2) * k2, Y2 = (l) => py0 + 20 + (b1 - l) * k2
  R(s0, X2(a0), Y2(b1), (a1 - a0) * k2, (b1 - b0) * k2, P.concL, "none", { op: 0.8 })
  for (const w of webs) { const r = R(s0, X2(w.c - w.w / 2), Y2(b1), w.w * k2, (b1 - b0) * k2, P.conc, P.concD, { sw: 0.9 }); r.setAttribute("stroke-dasharray", "5 3") }
  // panel (garis titik), void, siku
  { const r = R(s0, X2(ed[0]), Y2(pl[1]), (ed[1] - ed[0]) * k2, (pl[1] - pl[0]) * k2, "none", c, { sw: 1.4 }); r.setAttribute("stroke-dasharray", "10 3 2 3") }
  R(s0, X2(vl[0]), Y2(ll[1]), (vl[1] - vl[0]) * k2, (ll[1] - ll[0]) * k2, P.bg, P.steel, { sw: 2.2 })
  ln(s0, X2(vl[0]), Y2(ll[1]), X2(vl[1]), Y2(ll[0]), P.ink, 0.6); ln(s0, X2(vl[0]), Y2(ll[0]), X2(vl[1]), Y2(ll[1]), P.ink, 0.6)
  { const cy = (Y2(ll[0]) + Y2(ll[1])) / 2, xx = (X2(vl[0]) + X2(vl[1])) / 2, t = sv("text", { x: xx, y: cy + 3, fill: P.ink, "font-size": 10, "font-weight": 700, "text-anchor": "middle", transform: `rotate(-90 ${xx} ${cy})` }, "VOID"); s0.append(t); halo(s0, P) }
  // tulangan ujung void (sejajar u) & sisi tanpa BP (sejajar l) & diagonal sudut
  const ldS = v0.ld, g = 0.05
  for (const [l, sg] of [[ll[0], -1], [ll[1], 1]]) for (let i = 0; i < Math.min(v0.nEnd, 4); i++) { const yy = Y2(l + sg * (g + i * 0.05)); ln(s0, X2(Math.max(vl[0] - ldS, a0 + 0.02)), yy, X2(Math.min(vl[1] + ldS, a1 - 0.02)), yy, rc, 1.3) }
  sup.forEach((sp, i) => { if (sp.kind === "bp") return; for (let n = 0; n < Math.min(v0.nSide, 3); n++) { const xx = X2(i ? vl[1] + g + n * 0.05 : vl[0] - g - n * 0.05); ln(s0, xx, Y2(Math.min(ll[1] + ldS, b1 - 0.02)), xx, Y2(Math.max(ll[0] - ldS, b0 + 0.02)), rc, 1.3) } })
  const dl = 0.6 / Math.SQRT2
  for (const [u, l, su, sl] of [[vl[0], ll[0], -1, -1], [vl[1], ll[0], 1, -1], [vl[0], ll[1], -1, 1], [vl[1], ll[1], 1, 1]]) ln(s0, X2(u + su * 0.08 - su * dl * 0.5), Y2(l + sl * 0.08 + sl * dl * 0.5), X2(u + su * 0.08 + su * dl * 0.5), Y2(l + sl * 0.08 - sl * dl * 0.5), rc, 1.6)
  // label & ukuran denah
  webs.forEach((w) => { const t = sv("text", { x: X2(w.c) + 3, y: Y2(b1) + 30, fill: P.steel, "font-size": 9.5, "font-weight": 700, "text-anchor": "start", transform: `rotate(-90 ${X2(w.c) + 3} ${Y2(b1) + 30})` }, w.bp ? (sup.find((sp) => sp.kind === "bp" && Math.abs(sp.c - w.c) < 1e-9) || { ln: { id: "BP" } }).ln.id : (dx ? "B2" : "B1")); s0.append(t); halo(s0, P) })
  { const y = Y2(b0) + 16; ln(s0, X2(vl[0]), y, X2(vl[1]), y, P.mut, 0.9); for (const u of vl) ln(s0, X2(u) - 4, y + 4, X2(u) + 4, y - 4, P.mut, 1.1); T(s0, (X2(vl[0]) + X2(vl[1])) / 2, y + 13, nf(v.w * 1000, 0), { c: P.mut, fs: 8.5, a: "middle" }) }
  { const xx = X2(a1) + 14; ln(s0, xx, Y2(ll[0]), xx, Y2(ll[1]), P.mut, 0.9); for (const l of ll) ln(s0, xx - 4, Y2(l) + 4, xx + 4, Y2(l) - 4, P.mut, 1.1); const ym = (Y2(ll[0]) + Y2(ll[1])) / 2; s0.append(sv("text", { x: xx + 11, y: ym, fill: P.mut, "font-size": 10, "text-anchor": "middle", transform: `rotate(-90 ${xx + 11} ${ym})` }, nf(v.len * 1000, 0))) }
  ln(s0, X2(a0) - 14, Y2((ll[0] + ll[1]) / 2), X2(a0) + 6, Y2((ll[0] + ll[1]) / 2), P.ink, 1.6)
  T(s0, X2(a0) - 16, Y2((ll[0] + ll[1]) / 2) + 4, "B", { c: P.ink, fs: 10, b: true, a: "end" })
  T(s0, px0, py0, L("DENAH VOID & TULANGAN TEPI", "VOID PLAN & EDGE BARS"), { c: P.ink, fs: 10, b: true })
  T(s0, px0, Y2(b0) + 44, L(`tepi void: ${v0.nEnd}D${v0.db} tiap ujung · diagonal 2D13 × 1,2 m tiap sudut`, `void edges: ${v0.nEnd}D${v0.db} each end · 2D13 × 1.2 m diagonals each corner`), { c: P.mut, fs: 8.5 })
  T(s0, px0, Y2(b0) + 58, L("garis putus = balok di bawah pelat · garis titik = tapak panel", "dashed = beam below slab · dash-dot = panel footprint"), { c: P.mut, fs: 8.5 })
  // ---------------- catatan
  const yN = Hd - 34
  T(s0, 20, yN - 8, L(`${o.BPL.voids.length} void (${nf(o.BPL.Avoid, 2)} m²) · ${o.BPL.lines.length} BP ${BP.b}×${BP.h} dicor monolit dengan pelat, tulangan atas BP diangkur ldh ke balok induk.`,
    `${o.BPL.voids.length} voids (${nf(o.BPL.Avoid, 2)} m²) · ${o.BPL.lines.length} BP ${BP.b}×${BP.h} cast monolithic with the slab, BP top bars anchored ldh into the main beams.`), { c: P.mut, fs: 9.2 })
  T(s0, 20, yN + 8, L("Ukuran void final mengikuti gambar vendor panel (gland plate / cable entry); bila panel ditambah/diperpanjang, void & BP ikut diperpanjang sebelum pengecoran.", "Final void size per panel vendor drawings (gland plate / cable entry); if panels are added/extended, extend the voids & BPs before casting."), { c: P.mut, fs: 9.2 })
  return s0
}
