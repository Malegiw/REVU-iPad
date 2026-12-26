// Tangga + bordes beton di pintu (lantai panggung) modul Gedung Control Room.
// Geometri: optrede ≤ 178 mm, antrede ≥ 279 mm, lebar, bordes, railing (IBC 1011 / 1015, kenyamanan Blondel 2R + T).
// Struktur (SNI 2847:2019 / ACI 318): pelat tangga (waist) satu arah ditumpu balok bordes (atas) & balok dasar (bawah),
// pelat bordes satu arah ditumpu balok tepi gedung & balok bordes, balok bordes di atas 2 kolom 250×250, pondasi setempat.
// Beban: berat sendiri (waist/cos α + anak tangga R/2) + finishing 1,2 kPa, hidup 4,79 kPa (SNI 1727:2020 Tabel 4.3-1 tangga & jalan keluar).
// Hasil: pemeriksaan, tabel desain, lembar hitung, MTO tulangan dari takeoff (bukan rasio kg/m³), gambar detail potongan & denah.
import { L, nf, chk, barA, GAMMA_C } from "./core.js"
import { sv } from "./ui.js"
import { root, T, R, path, PX, scaled } from "./draw.js"

const QFIN = 1.2, QLL = 4.79, COV = 40, COVB = 40, BLW = 0.25, CLW = 0.25
const ln = (s, x1, y1, x2, y2, c, w = 1.2, o = {}) => s.append(sv("line", { x1, y1, x2, y2, stroke: c, "stroke-width": w, "stroke-linecap": "round", ...o }))
const halo = (s, P, w = 3) => { const t = s.lastChild; if (t && t.setAttribute) { t.setAttribute("stroke", P.bg); t.setAttribute("stroke-width", String(w)); t.setAttribute("paint-order", "stroke"); t.setAttribute("stroke-linejoin", "round") } }
const up = (v, st) => Math.ceil(v / st - 1e-9) * st

// geometri satu tangga untuk daun pintu q pada tinggi lantai hF
export function stairGeo(hF, s, q) {
  const Rmax = Math.min(Math.max((+s.stRmax || 175) / 1000, 0.1), 0.22), Tr = Math.min(Math.max((+s.stT || 280) / 1000, 0.2), 0.4)
  const n = Math.max(1, Math.ceil(hF / Rmax - 1e-9)), Rr = hF / n, w = Math.max(+s.stW || 1.2, q.w + 0.3), Ld = Math.max(+s.stLd || 1.5, 0.6)
  const Gg = (n - 1) * Tr
  return { n, R: Rr, T: Tr, w, Ld, G: Gg, Ls: Math.hypot(Gg, hF) }
}

// pelat satu arah lebar 1 m: tebal t (mm) dinaikkan bila perlu; tulangan utama D10/D13/D16 jarak ≤ 200 mm
function slab1(Mu, tMin, fc, fy, cov = COV) {
  const m = fy / (0.85 * fc)
  for (let t = tMin; t <= 400; t += 10) {
    const AsMin = Math.max(0.0018 * 420 / fy, 0.0014) * 1000 * t, smax = Math.min(3 * t, 450, 200)
    for (const db of [10, 13, 16]) {
      const d = t - cov - db / 2, Rn = Mu * 1e6 / (0.9 * 1000 * d * d), k = 1 - 2 * m * Rn / fy
      if (k < 0) continue
      const As = Math.max((1 - Math.sqrt(k)) / m * 1000 * d, AsMin), Ab = barA(db)
      let sp = Math.min(Math.floor(1000 * Ab / As / 25) * 25, smax)
      if (sp < 100) continue
      const Asp = 1000 * Ab / sp, a = Asp * fy / (0.85 * fc * 1000), phiMn = 0.9 * Asp * fy * (d - a / 2) / 1e6
      const eps = 0.003 * (d - a / 0.85) / (a / 0.85)
      if (eps < 0.004) continue
      const AsD = Math.max(0.0018 * 420 / fy, 0.0014) * 1000 * t, sD = Math.min(Math.floor(1000 * barA(10) / AsD / 25) * 25, Math.min(5 * t, 450, 250))
      return { t, db, s: sp, d, As, AsMin, Asp, phiMn, sD, AsD, txt: `D${db}-${sp}`, dTxt: `D10-${sD}` }
    }
  }
  return null
}

// desain semua tangga (tipe terlebar menentukan, dipakai untuk semua); qa = daya dukung izin pondasi kecil (kPa)
export function stairDesign(o, s, A, qa) {
  if (!A.stairs.length) return null
  const G = o.geo, hF = G.hF, fc = Math.min(+s.fc || 25, 25), fy = +s.fy || 420, gc = GAMMA_C, x0 = A.stairs.reduce((a, x) => (x.w > a.w || (x.w === a.w && x.Ld > a.Ld) ? x : a), A.stairs[0])
  const { n, R: Rr, T: Tr, w, Ld, G: Gg } = x0, al = Math.atan2(Rr, Tr), ca = Math.cos(al)
  // ---- pelat tangga (waist): bentang datar dari as balok bordes ke tumpuan balok dasar
  const lW = Gg + BLW / 2 + 0.15, lWi = lW / ca, fyF = 0.4 + fy / 700
  const tW0 = Math.max(150, up(lWi * 1000 / 20 * fyF, 10))
  const wDW = (tW = tW0) => gc * tW / 1000 / ca + gc * Rr / 2 + QFIN, wuW = (tW) => Math.max(1.4 * wDW(tW), 1.2 * wDW(tW) + 1.6 * QLL)
  let W = null
  for (let t = tW0; t <= 400 && !W; t += 10) { const Mu = wuW(t) * lW * lW / 8, b = slab1(Mu, t, fc, fy); if (b && b.t === t) W = { ...b, Mu, wD: wDW(t), wu: wuW(t) } }
  W.Vu = W.wu * lW / 2; W.phiVc = 0.75 * 0.17 * Math.sqrt(fc) * 1000 * W.d / 1000; W.l = lW; W.li = lWi; W.tMin = lWi * 1000 / 20 * fyF
  // ---- pelat bordes: satu arah dari balok tepi gedung ke balok bordes
  const lL = Ld + A.tw / 2, tL0 = Math.max(150, up(lL * 1000 / 20 * fyF, 10))
  const wDL = (t) => gc * t / 1000 + QFIN, wuL = (t) => Math.max(1.4 * wDL(t), 1.2 * wDL(t) + 1.6 * QLL)
  let Lnd = null
  for (let t = tL0; t <= 400 && !Lnd; t += 10) { const Mu = wuL(t) * lL * lL / 8, b = slab1(Mu, t, fc, fy); if (b && b.t === t) Lnd = { ...b, Mu, wD: wDL(t), wu: wuL(t) } }
  Lnd.Vu = Lnd.wu * lL / 2; Lnd.phiVc = 0.75 * 0.17 * Math.sqrt(fc) * 1000 * Lnd.d / 1000; Lnd.l = lL; Lnd.tMin = lL * 1000 / 20 * fyF
  // ---- balok bordes 250 × h di atas 2 kolom (bentang = lebar − kolom)
  const lB = Math.max(w - CLW, 0.6), qRail = s.rail !== false ? 0.3 : 0
  const RdW = W.wD * lW / 2, RlW = QLL * lW / 2, RdL = Lnd.wD * lL / 2, RlL = QLL * lL / 2
  let B = null
  for (let h = 350; h <= 700 && !B; h += 50) {
    const sw = gc * BLW * h / 1000, wD = RdW + RdL + sw + qRail, wL = RlW + RlL, wu = Math.max(1.4 * wD, 1.2 * wD + 1.6 * wL)
    const Mu = wu * lB * lB / 8, Vu = wu * lB / 2, d = h - COVB - 10 - 13 / 2, b = BLW * 1000
    const AsMin = Math.max(0.25 * Math.sqrt(fc) / fy, 1.4 / fy) * b * d, m = fy / (0.85 * fc), Rn = Mu * 1e6 / (0.9 * b * d * d), k = 1 - 2 * m * Rn / fy
    if (k < 0) continue
    const As = Math.max((1 - Math.sqrt(k)) / m * b * d, AsMin), nb = Math.max(2, Math.ceil(As / barA(13) - 1e-9))
    if (nb > 4) continue
    const Asp = nb * barA(13), a = Asp * fy / (0.85 * fc * b), phiMn = 0.9 * Asp * fy * (d - a / 2) / 1e6
    const phiVc = 0.75 * 0.17 * Math.sqrt(fc) * b * d / 1000, ss = Math.min(Math.floor(d / 2 / 25) * 25, 200), Av = 2 * barA(10)
    const phiVn = phiVc + 0.75 * Av * Math.min(fy, 420) * d / ss / 1000
    if (phiVn < Vu || phiMn < Mu) continue
    B = { b: BLW * 1000, h, wD, wL, wu, Mu, Vu, d, As, AsMin, nb, phiMn, phiVc, phiVn, ss, l: lB, txt: `${nb}D13 / 2D13 · D10-${ss}` }
  }
  // ---- kolom bordes 250 × 250, 4D13, sengkang D10-150; pondasi setempat
  const Dfs = 0.8, tf = 0.3, hc = hF - B.h / 1000 + Dfs - tf, Ag = CLW * CLW * 1e6, Ast = 4 * barA(13)
  const PcD = B.wD * B.l / 2 + gc * CLW * CLW * hc, PcL = B.wL * B.l / 2, Pu = Math.max(1.4 * PcD, 1.2 * PcD + 1.6 * PcL)
  const phiPn = 0.65 * 0.8 * (0.85 * fc * (Ag - Ast) + fy * Ast) / 1000, klr = 2.0 * hc / (0.3 * CLW)
  const qA = Math.max(+qa || 0, 50), Bf0 = 0.8
  const Bf = Math.max(Bf0, up(Math.sqrt((PcD + PcL + gc * tf * Bf0 * Bf0 + 18 * (Dfs - tf) * Bf0 * Bf0) / qA), 0.1))
  const Ps = PcD + PcL + gc * tf * Bf * Bf + 18 * (Dfs - tf) * Bf * Bf, qF = Ps / (Bf * Bf)
  // balok dasar tangga (tumpuan bawah pelat tangga, di atas tanah): lebar dari daya dukung
  const Rbot = (W.wD + QLL) * lW / 2, hb0 = 0.4, Bs = Math.max(0.4, up((Rbot + gc * hb0 * 0.4) / qA, 0.05)), qS = (Rbot + gc * hb0 * Bs) / Bs
  // ---- takeoff tulangan (kg) per tangga: 7850 kg/m³ × As × L
  const kgOf = (db, L) => barA(db) * 1e-6 * L * 7850
  const nIn = (len, sp) => Math.ceil(len / (sp / 1000) - 1e-9) + 1, Ls = Math.hypot(Gg, hF)
  const parts = []
  parts.push([L("Pelat tangga — utama bawah", "Waist — main bottom"), W.db, nIn(w - 0.08, W.s), Ls + 0.3 + 0.3])
  parts.push([L("Pelat tangga — atas di ujung (0,3ℓ)", "Waist — top at ends (0.3ℓ)"), W.db, 2 * nIn(w - 0.08, W.s * 2), 0.3 * lWi + 0.4])
  parts.push([L("Pelat tangga — pembagi", "Waist — distribution"), 10, nIn(Ls, W.sD) + n, w - 0.08])
  parts.push([L("Bordes — utama bawah", "Landing — main bottom"), Lnd.db, nIn(w - 0.08, Lnd.s), Ld + 0.25])
  parts.push([L("Bordes — atas & stek ke balok tepi", "Landing — top & dowels to edge beam"), 10, nIn(w - 0.08, 200), 0.3 * Ld + 0.45])
  parts.push([L("Bordes — pembagi", "Landing — distribution"), 10, 2 * nIn(Ld, Lnd.sD), w - 0.08])
  parts.push([L("Balok bordes — memanjang", "Landing beam — longitudinal"), 13, B.nb + 2, w + 0.5])
  parts.push([L("Balok bordes — sengkang", "Landing beam — stirrups"), 10, nIn(w - 0.1, B.ss), 2 * (B.b + B.h) / 1000 - 0.24 + 0.2])
  parts.push([L("Kolom bordes — memanjang (2 kolom)", "Landing columns — longitudinal (2 no.)"), 13, 8, hc + 0.6])
  parts.push([L("Kolom bordes — sengkang", "Landing columns — ties"), 10, 2 * nIn(hc, 150), 4 * (CLW - 0.08) + 0.2])
  parts.push([L("Pondasi kolom — anyaman 2 arah", "Column footings — 2-way mesh"), 13, 2 * 2 * nIn(Bf - 0.15, 150), Bf - 0.1 + 0.3])
  parts.push([L("Balok dasar tangga", "Stair base beam"), 13, 4, w + 0.3])
  parts.push([L("Balok dasar tangga — sengkang", "Stair base beam — stirrups"), 10, nIn(w - 0.1, 200), 2 * (Bs + hb0) - 0.24 + 0.2])
  const bars = parts.map(([nm, db, nn, Lb]) => ({ nm, db, n: nn, L: Lb, kg: nn * kgOf(db, Lb) }))
  const kg = bars.reduce((a, b) => a + b.kg, 0)
  // ---- volume & bekisting per tangga
  const V = Ls * w * W.t / 1000 + n * 0.5 * Rr * Tr * w + Ld * w * Lnd.t / 1000 + BLW * B.h / 1000 * w + 2 * CLW * CLW * hc + Bs * hb0 * w + 2 * Bf * Bf * tf
  const Fm = Ls * w + Ld * w + n * Rr * w + 2 * (Ls * W.t / 1000 + n * 0.5 * Rr * Tr + Ld * Lnd.t / 1000) + (2 * B.h / 1000 + BLW) * w + 2 * 4 * CLW * hc + 2 * (Bs + w) * hb0 + 2 * 4 * Bf * tf
  return { x0, n, R: Rr, T: Tr, w, Ld, G: Gg, Ls, al, fc, fy, W, Lnd, B, col: { hc, Pu, phiPn, klr, Ast }, ft: { Bf, tf, Dfs, Ps, q: qF, qa: qA }, base: { Bs, hb: hb0, R: Rbot, q: qS }, bars, kg, V, Fm, hF }
}

// pemeriksaan geometri (berlaku untuk tiap tangga) + struktur (tipe penentu)
export function stairChecks(o, s, A, D) {
  if (!A.stairs.length) return []
  const gG = L("Tangga & bordes — geometri", "Stairs & landings — geometry"), gS = L("Tangga & bordes — struktur", "Stairs & landings — structure"), out = [], hF = o.geo.hF
  const x = A.stairs.reduce((a, b) => (b.R > a.R ? b : a), A.stairs[0]), xw = A.stairs.reduce((a, b) => (b.w < a.w ? b : a), A.stairs[0]), xl = A.stairs.reduce((a, b) => (b.Ld < a.Ld ? b : a), A.stairs[0])
  out.push(chk(gG, L(`Tinggi anak tangga (optrede) ${x.n} × ${nf(x.R * 1000, 0)} mm ≤ 178 mm`, `Riser height ${x.n} × ${nf(x.R * 1000, 0)} mm ≤ 178 mm`), "IBC 1011.5.2", x.R * 1000, 178, "mm", { d: 0 }))
  out.push(chk(gG, L("Lebar injakan (antrede) ≥ 279 mm", "Tread depth ≥ 279 mm"), "IBC 1011.5.2", x.T * 1000, 279, "mm", { mode: "ge", d: 0 }))
  out.push(chk(gG, L("Kenyamanan langkah 2R + T (Blondel 600–650 mm)", "Step comfort 2R + T (Blondel 600–650 mm)"), L("praktik umum", "common practice"), 2 * x.R * 1000 + x.T * 1000, 650, "mm", { info: true, d: 0, note: 2 * x.R * 1000 + x.T * 1000 < 600 ? L("< 600 mm: langkah terlalu pendek", "< 600 mm: stride too short") : "" }))
  out.push(chk(gG, L("Lebar tangga ≥ 914 mm (penghuni < 50) dan ≥ pintu + 300 mm", "Stair width ≥ 914 mm (occupants < 50) and ≥ door + 300 mm"), "IBC 1011.2", xw.w, Math.max(0.914, xw.q.w + 0.3), "m", { mode: "ge", d: 2 }))
  const LdReq = Math.max(1.118, Math.min(xl.w, 1.22))
  out.push(chk(gG, L("Kedalaman bordes di pintu ≥ maks(1,12 m; lebar tangga ≤ 1,22 m)", "Landing depth at door ≥ max(1.12 m; stair width ≤ 1.22 m)"), "IBC 1010.1.6 / 1011.6", xl.Ld, LdReq, "m", { mode: "ge", d: 2 }))
  out.push(chk(gG, L("Railing / pagar pengaman bila beda tinggi > 760 mm", "Guard / handrail where the drop exceeds 760 mm"), "IBC 1015.2 / 1014.1", s.rail !== false || hF <= 0.762, true, "", { mode: "bool", note: `hF ${nf(hF * 1000, 0)} mm` }))
  if (!D) return out
  const W = D.W, Ln = D.Lnd, B = D.B
  out.push(chk(gS, L(`Tebal pelat tangga t ≥ ℓ/20 (ℓ miring ${nf(W.li, 2)} m)`, `Waist thickness t ≥ ℓ/20 (inclined ℓ ${nf(W.li, 2)} m)`), "SNI 2847 Tabel 7.3.1.1", W.t, W.tMin, "mm", { mode: "ge", d: 0 }))
  out.push(chk(gS, L(`Lentur pelat tangga Mu ≤ φMn (${W.txt})`, `Waist flexure Mu ≤ φMn (${W.txt})`), "SNI 2847 §7.5, §22.3", W.Mu, W.phiMn, "Mm", { note: `wu ${nf(W.wu, 2)} kPa · ℓ ${nf(W.l, 2)} m`, d: 2 }))
  out.push(chk(gS, L("Geser pelat tangga Vu ≤ φVc", "Waist shear Vu ≤ φVc"), "SNI 2847 §22.5.5.1", W.Vu, W.phiVc, "W", { d: 2 }))
  out.push(chk(gS, L(`Tebal bordes t ≥ ℓ/20 (ℓ ${nf(Ln.l, 2)} m)`, `Landing thickness t ≥ ℓ/20 (ℓ ${nf(Ln.l, 2)} m)`), "SNI 2847 Tabel 7.3.1.1", Ln.t, Ln.tMin, "mm", { mode: "ge", d: 0 }))
  out.push(chk(gS, L(`Lentur bordes Mu ≤ φMn (${Ln.txt})`, `Landing flexure Mu ≤ φMn (${Ln.txt})`), "SNI 2847 §7.5", Ln.Mu, Ln.phiMn, "Mm", { d: 2 }))
  out.push(chk(gS, L(`Lentur balok bordes ${B.b}×${B.h} (${B.nb}D13)`, `Landing beam ${B.b}×${B.h} flexure (${B.nb}D13)`), "SNI 2847 §9.5", B.Mu, B.phiMn, "M", { d: 2 }))
  out.push(chk(gS, L(`Geser balok bordes (D10-${B.ss})`, `Landing beam shear (D10-${B.ss})`), "SNI 2847 §22.5", B.Vu, B.phiVn, "F", { d: 2 }))
  out.push(chk(gS, L("Aksial kolom bordes 250×250 · 4D13", "Landing column 250×250 · 4D13 axial"), "SNI 2847 §22.4.2", D.col.Pu, D.col.phiPn, "F", { d: 1, note: `kℓu/r ${nf(D.col.klr, 0)}` }))
  out.push(chk(gS, L(`Tekanan tanah pondasi kolom ${nf(D.ft.Bf, 2)} × ${nf(D.ft.Bf, 2)} m`, `Column footing ${nf(D.ft.Bf, 2)} × ${nf(D.ft.Bf, 2)} m bearing`), L("q = P/A ≤ qa", "q = P/A ≤ qa"), D.ft.q, D.ft.qa, "Q", { d: 1 }))
  out.push(chk(gS, L(`Tekanan tanah balok dasar tangga lebar ${nf(D.base.Bs, 2)} m`, `Stair base beam ${nf(D.base.Bs, 2)} m wide bearing`), L("q = R/B ≤ qa", "q = R/B ≤ qa"), D.base.q, D.ft.qa, "Q", { d: 1 }))
  return out
}

export function stairTable(D) {
  if (!D) return []
  const W = D.W, Ln = D.Lnd, B = D.B
  return [{ arch: true, title: L("Desain tangga & bordes beton (LRFD, tipe penentu)", "Concrete stair & landing design (LRFD, governing type)"), cols: [L("Elemen", "Member"), L("Bentang / ukuran", "Span / size"), "wu", "Mu", "φMn", "Vu", "φV", L("Tulangan", "Bars")],
    rows: [
      [L("Pelat tangga (waist)", "Waist slab"), `ℓ ${nf(W.l, 2)} m (${L("miring", "incl.")} ${nf(W.li, 2)}) · t ${W.t}`, `${nf(W.wu, 2)} kPa`, nf(W.Mu, 2), nf(W.phiMn, 2), nf(W.Vu, 2), nf(W.phiVc, 2), `${W.txt} · ${L("bagi", "dist.")} ${W.dTxt}`],
      [L("Pelat bordes", "Landing slab"), `ℓ ${nf(Ln.l, 2)} m · t ${Ln.t}`, `${nf(Ln.wu, 2)} kPa`, nf(Ln.Mu, 2), nf(Ln.phiMn, 2), nf(Ln.Vu, 2), nf(Ln.phiVc, 2), `${Ln.txt} · ${L("bagi", "dist.")} ${Ln.dTxt}`],
      [L("Balok bordes", "Landing beam"), `ℓ ${nf(B.l, 2)} m · ${B.b}×${B.h}`, `${nf(B.wu, 2)} kN/m`, nf(B.Mu, 2), nf(B.phiMn, 2), nf(B.Vu, 2), nf(B.phiVn, 2), B.txt],
      [L("Kolom bordes (2)", "Landing columns (2)"), `250×250 · h ${nf(D.col.hc, 2)} m`, "", "", "", `Pu ${nf(D.col.Pu, 1)}`, `φPn ${nf(D.col.phiPn, 0)}`, "4D13 · D10-150"],
      [L("Pondasi kolom (2)", "Column footings (2)"), `${nf(D.ft.Bf, 2)} × ${nf(D.ft.Bf, 2)} × ${nf(D.ft.tf, 2)} m @ −${nf(D.ft.Dfs, 2)}`, "", "", "", `q ${nf(D.ft.q, 1)} kPa`, `qa ${nf(D.ft.qa, 0)}`, "D13-150 " + L("2 arah", "2-way")],
      [L("Balok dasar tangga", "Stair base beam"), `${nf(D.base.Bs * 1000, 0)} × ${nf(D.base.hb * 1000, 0)} · ${L("lebar", "width")} ${nf(D.w, 2)} m`, "", "", "", `q ${nf(D.base.q, 1)} kPa`, `qa ${nf(D.ft.qa, 0)}`, "4D13 · D10-200"]],
    align: ["l", "l", "r", "r", "r", "r", "r", "l"],
    note: L(`Satuan: Mu, φMn pelat kN·m/m; balok kN·m; V kN/m (pelat) / kN. fc' ${nf(D.fc, 0)} MPa, fy ${nf(D.fy, 0)} MPa, selimut 40 mm (terpapar cuaca). Beban: berat sendiri + finishing ${QFIN} kPa + hidup ${QLL} kPa. Tumpuan sederhana (konservatif untuk lapangan); tulangan atas 0,3ℓ di ujung untuk retak tumpuan. Bordes distek D10-200 ke balok tepi gedung.`,
      `Units: slab Mu, φMn kN·m/m; beam kN·m; V kN/m (slabs) / kN. fc' ${nf(D.fc, 0)} MPa, fy ${nf(D.fy, 0)} MPa, 40 mm cover (exposed to weather). Loads: self-weight + ${QFIN} kPa finishes + ${QLL} kPa live. Simple spans (conservative for midspan); 0.3ℓ top bars at ends for support cracking. Landing dowelled D10-200 into the building edge beam.`) },
  { arch: true, title: L("Daftar tulangan tangga & bordes (per tangga)", "Stair & landing bar list (per stair)"), cols: [L("Elemen", "Member"), "D (mm)", L("Jumlah", "No."), L("Panjang (m)", "Length (m)"), L("Berat (kg)", "Weight (kg)")],
    rows: [...D.bars.map((b) => [b.nm, `D${b.db}`, b.n, nf(b.L, 2), nf(b.kg, 1)]), [L("Jumlah per tangga", "Total per stair"), "", "", "", nf(D.kg, 1)]], align: ["l", "r", "r", "r", "r"] }]
}

export function stairSteps(D) {
  if (!D) return []
  const W = D.W, Ln = D.Lnd, B = D.B
  return [{ h: L("Tangga & bordes beton", "Concrete stairs & landings"), rows: [
    [L("Anak tangga", "Steps"), "n = ⌈hF / Rmaks⌉ · R = hF/n", `⌈${nf(D.hF * 1000, 0)} / Rmaks⌉`, `${D.n} × ${nf(D.R * 1000, 0)} mm · T ${nf(D.T * 1000, 0)} mm`],
    [L("Sudut & panjang datar", "Pitch & going"), "α = atan(R/T) · G = (n − 1)·T", "", `${nf(D.al * 180 / Math.PI, 1)}° · ${nf(D.G, 2)} m`],
    [L("Beban mati pelat tangga (per m² datar)", "Waist dead load (per m² plan)"), "γc·t/cos α + γc·R/2 + qfin", `24 × ${nf(W.t / 1000, 2)}/${nf(Math.cos(D.al), 3)} + 24 × ${nf(D.R, 3)}/2 + ${QFIN}`, `${nf(W.wD, 2)} kPa`],
    [L("Beban terfaktor", "Factored load"), "wu = 1,2D + 1,6L", `1,2 × ${nf(W.wD, 2)} + 1,6 × ${QLL}`, `${nf(W.wu, 2)} kPa`],
    [L("Momen pelat tangga", "Waist moment"), "Mu = wu·ℓ²/8", `${nf(W.wu, 2)} × ${nf(W.l, 2)}² / 8`, `${nf(W.Mu, 2)} kN·m/m`],
    [L("Tulangan pelat tangga", "Waist bars"), "As = ρ·b·d ≥ 0,0018·b·h", `d ${nf(W.d, 0)} mm · As ${nf(W.As, 0)} mm²/m`, `${W.txt} (φMn ${nf(W.phiMn, 2)})`],
    [L("Momen bordes", "Landing moment"), "Mu = wu·ℓ²/8", `${nf(Ln.wu, 2)} × ${nf(Ln.l, 2)}² / 8`, `${nf(Ln.Mu, 2)} kN·m/m → ${Ln.txt}`],
    [L("Balok bordes", "Landing beam"), "wu = R_tangga + R_bordes + bs · Mu = wu·ℓ²/8", `${nf(B.wu, 2)} × ${nf(B.l, 2)}² / 8`, `${nf(B.Mu, 2)} kN·m → ${B.nb}D13`],
    [L("Pondasi kolom bordes", "Landing column footing"), "B = √(P/qa)", `√(${nf(D.ft.Ps, 1)} / ${nf(D.ft.qa, 0)})`, `${nf(D.ft.Bf, 2)} m`]] }]
}

// ================================================================ GAMBAR DETAIL: potongan memanjang tangga + denah
export function stairDetail(o, s, A, D, P) {
  const Wd = 980, Hd = 720, s0 = root(Wd, Hd, P, L("Detail tangga & bordes", "Stair & landing detail")), G = o.geo, hF = G.hF
  const x = D.x0, tw = A.tw, side = x.side, eb = side === "S" || side === "N" ? o.B2 : o.B1, bb = eb.b / 1000, bh = eb.h / 1000, ts = (+s.ts || 150) / 1000
  const W = D.W, Ln = D.Lnd, B = D.B, n = D.n, Rr = D.R, Tr = D.T, Gg = D.G, ca = Math.cos(D.al), tW = W.t / 1000, tL = Ln.t / 1000
  T(s0, 20, 30, L(`Detail tangga & bordes — potongan memanjang & denah (pintu ${x.q.k === "d2" ? "P1" : "P2"}, tipe penentu)`, `Stair & landing detail — longitudinal section & plan (door ${x.q.k === "d2" ? "P1" : "P2"}, governing type)`), { c: P.ink, fs: 14, b: true })
  // ---------------- potongan
  const u0 = tw / 2, u1 = u0 + D.Ld, uE = u1 + Gg, umin = -1.1, umax = uE + 0.9, zmin = -D.ft.Dfs - 0.15, zmax = hF + 1.45
  const k = Math.min(600 / (umax - umin), 420 / (zmax - zmin)), ox = 40 - umin * k, oy = 70 + zmax * k
  const U = (u) => ox + u * k, Z = (z) => oy - z * k
  const poly = (pts, fill, stroke, o2 = {}) => path(s0, "M" + pts.map(([u, z]) => `${U(u).toFixed(PX.d)} ${Z(z).toFixed(PX.d)}`).join(" L") + " Z", { fill, stroke, "stroke-width": o2.sw || 1.1, ...(o2.op != null ? { opacity: o2.op } : {}) })
  // tanah
  ln(s0, U(umin), Z(0), U(umax), Z(0), P.ink, 1.2)
  for (let u = umin + 0.1; u < umax; u += 0.18) { if (Math.abs(u - (u1 - CLW / 2)) < D.ft.Bf / 2 + 0.1 || (u > uE - D.base.Bs - 0.05 && u < uE + 0.12)) continue; ln(s0, U(u), Z(0), U(u - 0.1), Z(0) + 7, P.mut, 0.7) }
  // gedung: pelat lantai, balok tepi, dinding (terpotong di pintu → kusen)
  poly([[umin, hF], [bb / 2, hF], [bb / 2, hF - bh], [-bb / 2, hF - bh], [-bb / 2, hF - ts], [umin, hF - ts]], P.conc, P.ink)
  path(s0, `M${U(umin)} ${Z(hF + 0.1)} l6 6 l-6 6 l6 6`, { stroke: P.mut, "stroke-width": 0.8 })
  R(s0, U(-tw / 2), Z(hF + 1.3), tw * k, 1.3 * k, P.line, P.mut, { sw: 0.8, op: 0.55 })
  T(s0, U(-tw / 2) - 4, Z(hF + 1.1), L("dinding / kusen pintu", "wall / door frame"), { c: P.mut, fs: 8, a: "end" })
  // kolom bordes (di sisi tangga, di belakang bidang potong) + pondasi
  const uc = u1 - CLW / 2
  R(s0, U(uc - CLW / 2), Z(hF - B.h / 1000), CLW * k, (hF - B.h / 1000 + D.ft.Dfs - D.ft.tf) * k, P.concL, P.concD, { sw: 0.8, op: 0.95 })
  R(s0, U(uc - D.ft.Bf / 2), Z(-D.ft.Dfs + D.ft.tf), D.ft.Bf * k, D.ft.tf * k, P.conc, P.ink, { sw: 1.1 })
  R(s0, U(uc - D.ft.Bf / 2 - 0.05), Z(-D.ft.Dfs), (D.ft.Bf + 0.1) * k, 0.05 * k, P.concL, P.mut, { sw: 0.6 })
  // bordes + balok bordes
  poly([[u0, hF], [u1, hF], [u1, hF - B.h / 1000], [u1 - BLW, hF - B.h / 1000], [u1 - BLW, hF - tL], [u0, hF - tL]], P.conc, P.ink)
  // pelat tangga + anak tangga
  const zs = (u) => hF - Rr - (u - u1) * Rr / Tr - tW / ca, pts = [[u1, hF]]
  for (let i = 1; i < n; i++) pts.push([u1 + (i - 1) * Tr, hF - i * Rr], [u1 + i * Tr, hF - i * Rr])
  pts.push([uE, 0], [uE, zs(uE)], [u1, zs(u1)])
  poly(pts, P.conc, P.ink)
  // balok dasar tangga
  const Bs = D.base.Bs, hb = D.base.hb
  R(s0, U(uE - Bs + 0.1), Z(0), Bs * k, hb * k, P.conc, P.ink, { sw: 1.1 })
  R(s0, U(uE - Bs + 0.05), Z(-hb), (Bs + 0.1) * k, 0.05 * k, P.concL, P.mut, { sw: 0.6 })
  // tulangan
  const rc = P.reb, cv = 0.04
  const zb = (u) => zs(u) + cv / ca, zt = (u) => hF - Rr - (u - u1) * Rr / Tr - cv / ca
  path(s0, `M${U(u1 - 0.18)} ${Z(hF - cv)} L${U(u1 - 0.18)} ${Z(zb(u1 - 0.18))} L${U(uE - 0.12)} ${Z(zb(uE - 0.12))} l0 ${(0.2) * k}`, { stroke: rc, "stroke-width": 1.8 })
  const uT = u1 + 0.3 * W.l
  path(s0, `M${U(u1 - 0.55)} ${Z(hF - cv)} L${U(u1)} ${Z(hF - cv)} L${U(uT)} ${Z(zt(uT))}`, { stroke: rc, "stroke-width": 1.4 })
  path(s0, `M${U(uE - 0.3 * W.l)} ${Z(zt(uE - 0.3 * W.l))} L${U(uE - 0.18)} ${Z(zt(uE - 0.18))} l0 ${0.25 * k}`, { stroke: rc, "stroke-width": 1.4 })
  for (let u = u1 + 0.1; u < uE - 0.1; u += Math.max(W.sD / 1000 * ca, 0.12)) s0.append(sv("circle", { cx: U(u), cy: Z(zb(u)) - (P.cad ? 0.012 * k : 3.2), r: P.cad ? 0.005 * k : 1.7, fill: rc }))
  path(s0, `M${U(u0 - 0.12)} ${Z(hF - tL + cv)} L${U(u1 - 0.06)} ${Z(hF - tL + cv)} l0 ${-(B.h / 1000 - tL) * k * 0.6}`, { stroke: rc, "stroke-width": 1.8 })
  path(s0, `M${U(-0.25)} ${Z(hF - 0.12)} l${0.0} ${-0.0} L${U(-0.25)} ${Z(hF - cv)} L${U(u0 + 0.35 * D.Ld)} ${Z(hF - cv)}`, { stroke: rc, "stroke-width": 1.4 })
  for (let u = u0 + 0.12; u < u1 - 0.25; u += Math.max(Ln.sD / 1000, 0.15)) s0.append(sv("circle", { cx: U(u), cy: Z(hF - tL + cv) - (P.cad ? 0.012 * k : 3.2), r: P.cad ? 0.005 * k : 1.7, fill: rc }))
  { // penampang balok bordes (terpotong): sengkang + 3 bawah / 2 atas
    const x1 = U(u1 - BLW + 0.04), x2 = U(u1 - 0.04), y1 = Z(hF - 0.04), y2 = Z(hF - B.h / 1000 + 0.04), rb = P.cad ? 0.0065 * k : 2.4, ib = P.cad ? rb + 0.005 * k : 4     // D13
    path(s0, `M${x1} ${y1} H${x2} V${y2} H${x1} Z`, { stroke: rc, "stroke-width": 1.1 })
    for (let i = 0; i < Math.min(B.nb, 4); i++) s0.append(sv("circle", { cx: x1 + ib + i * (x2 - x1 - 2 * ib) / Math.max(Math.min(B.nb, 4) - 1, 1), cy: y2 - ib, r: rb, fill: rc }))
    for (const xx of [x1 + ib, x2 - ib]) s0.append(sv("circle", { cx: xx, cy: y1 + ib, r: rb, fill: rc }))
  }
  // railing
  if (s.rail !== false) {
    const zr = 1.0, rl = P.steel
    path(s0, `M${U(uE - 0.1)} ${Z(zr + 0.0)} L${U(u1 + 0.05)} ${Z(hF + zr - Rr * 0)} L${U(u0 + 0.05)} ${Z(hF + zr)}`, { stroke: rl, "stroke-width": 2 })
    for (const [u, z] of [[uE - 0.1, Rr], [u1 + 0.05, hF], [u0 + 0.05, hF], [(u0 + u1) / 2, hF]]) ln(s0, U(u), Z(z), U(u), Z(z + zr), rl, 1.4)
  }
  // label elemen (dengan garis penunjuk)
  // nomor penunjuk (callout) + keterangan di bawah gambar
  const tag = (u, z, dx, dy, nn) => { const x1 = U(u), y1 = Z(z), x2 = x1 + dx, y2 = y1 + dy; ln(s0, x1, y1, x2, y2, P.mut, 0.8); s0.append(sv("circle", { cx: x1, cy: y1, r: 2, fill: P.mut })); s0.append(sv("circle", { cx: x2, cy: y2, r: 8.5, fill: P.bg, stroke: P.ink, "stroke-width": 1.2 })); T(s0, x2, y2 + 0.5, String(nn), { c: P.ink, fs: 8, b: true, a: "middle", base: "middle" }) }
  const um = (u1 + uE) / 2, ur = u1 + (uE - u1) * 0.62
  tag(um + 0.25, zs(um + 0.25) + tW * 0.3, 26, 30, 1)
  tag(u0 + D.Ld * 0.3, hF - tL / 2, 0, -46, 2)
  tag(u1 - BLW / 2, hF - B.h / 1500, -42, 30, 3)
  tag(uc - CLW / 2, (hF - B.h / 1000) * 0.45, -30, 0, 4)
  tag(uc + D.ft.Bf / 2, -D.ft.Dfs + D.ft.tf / 2, 28, 0, 5)
  tag(uE + 0.1, -hb / 2, 28, 10, 6)
  if (s.rail !== false) tag(ur, 1.0 + hF * (1 - (ur - u1) / Math.max(uE - u1, 0.01)) * 0.98 + Rr * 0.2, 22, -18, 7)
  tag(-bb / 2, hF - bh / 2, -34, 26, 8)
  const keys = [
    L(`Pelat tangga t ${W.t} mm · ${W.txt} bawah · bagi ${W.dTxt} · atas 0,3ℓ di kedua ujung`, `Waist slab t ${W.t} mm · ${W.txt} bottom · dist. ${W.dTxt} · top 0.3ℓ at both ends`),
    L(`Bordes t ${Ln.t} mm · ${Ln.txt} · bagi ${Ln.dTxt} · stek D10-200 ke balok tepi`, `Landing t ${Ln.t} mm · ${Ln.txt} · dist. ${Ln.dTxt} · D10-200 dowels to edge beam`),
    L(`Balok bordes ${B.b}×${B.h} · ${B.nb}D13 bawah / 2D13 atas · D10-${B.ss}`, `Landing beam ${B.b}×${B.h} · ${B.nb}D13 bottom / 2D13 top · D10-${B.ss}`),
    L("Kolom bordes 250×250 · 4D13 · D10-150 (2 buah, di sisi tangga)", "Landing columns 250×250 · 4D13 · D10-150 (2 no., at stair sides)"),
    L(`Pondasi kolom ${nf(D.ft.Bf, 2)} × ${nf(D.ft.Bf, 2)} × ${nf(D.ft.tf, 2)} m @ −${nf(D.ft.Dfs, 2)} · D13-150 2 arah`, `Column footings ${nf(D.ft.Bf, 2)} × ${nf(D.ft.Bf, 2)} × ${nf(D.ft.tf, 2)} m @ −${nf(D.ft.Dfs, 2)} · D13-150 both ways`),
    L(`Balok dasar tangga ${nf(Bs * 1000, 0)}×${nf(hb * 1000, 0)} · 4D13 · D10-200`, `Stair base beam ${nf(Bs * 1000, 0)}×${nf(hb * 1000, 0)} · 4D13 · D10-200`),
    ...(s.rail !== false ? [L("Railing pipa Ø1½\" galvanis h 1,0 m, tiang tiap ≤ 1,5 m", "Ø1½\" galvanised pipe railing h 1.0 m, posts at ≤ 1.5 m")] : []),
    L(`Balok tepi gedung ${eb.b}×${eb.h} (tumpuan bordes)`, `Building edge beam ${eb.b}×${eb.h} (landing support)`)]
  const yK = Hd - 150
  T(s0, 20, yK - 16, L("KETERANGAN", "LEGEND"), { c: P.ink, fs: 9.5, b: true })
  keys.forEach((t, i) => { const nn = i < 6 || s.rail !== false ? i + 1 : 8, cx0 = i < 4 ? 30 : 500, cy0 = yK + (i % 4) * 17; s0.append(sv("circle", { cx: cx0, cy: cy0 - 4, r: 7, fill: P.bg, stroke: P.ink, "stroke-width": 1 })); T(s0, cx0, cy0 - 3.5, String(nn), { c: P.ink, fs: 7.5, b: true, a: "middle", base: "middle" }); T(s0, cx0 + 13, cy0, t, { c: P.ink, fs: 9 }) })
  // ukuran: optrede × n (kanan), antrede × (n−1) (bawah), bordes (atas), level
  const dimH = (a, b, z, txt, dy) => { const y = Z(z) + dy; ln(s0, U(a), y, U(b), y, P.mut, 0.9); for (const u of [a, b]) ln(s0, U(u) - 4, y + 4, U(u) + 4, y - 4, P.mut, 1.1); T(s0, (U(a) + U(b)) / 2, y - 4, txt, { c: P.mut, fs: 8.5, a: "middle" }); halo(s0, P) }
  const dimV = (z1, z2, u, txt, dx) => { const xx = U(u) + dx; ln(s0, xx, Z(z1), xx, Z(z2), P.mut, 0.9); for (const z of [z1, z2]) ln(s0, xx - 4, Z(z) + 4, xx + 4, Z(z) - 4, P.mut, 1.1); const tt = sv("text", { x: xx - 5, y: (Z(z1) + Z(z2)) / 2, fill: P.mut, "font-size": 10, "text-anchor": "middle", transform: `rotate(-90 ${xx - 5} ${(Z(z1) + Z(z2)) / 2})` }, txt); s0.append(tt); halo(s0, P) }
  dimH(u0, u1, hF, L(`bordes ${nf(D.Ld, 2)} m`, `landing ${nf(D.Ld, 2)} m`), -(1.0 + 0.32) * k)
  dimH(u1, uE, 0, `${n - 1} × ${nf(Tr * 1000, 0)} = ${nf(Gg * 1000, 0)}`, 22)
  dimV(0, hF, uE + 0.55, `${n} × ${nf(Rr * 1000, 1)} = ${nf(hF * 1000, 0)}`, 0)
  for (const [z, t] of [[hF, `+${nf(hF, 2)}`], [0, "±0,00"]]) { const xm = U(umin) + 22; path(s0, `M${xm} ${Z(z)} l-5 -7 h10 z`, { fill: P.ink }); T(s0, xm + 8, Z(z) - 6, t, { c: P.ink, fs: 8.5 }); halo(s0, P) }
  T(s0, U(umin) + 4, 62, L("POTONGAN A–A (sumbu tangga)", "SECTION A–A (stair centreline)"), { c: P.ink, fs: 10, b: true })
  // ---------------- denah (kanan): arah naik ke pintu, dinding di atas
  const px0 = 690, py0 = 82, pW = 260, pH = 430, mW = D.w + 0.9, mH = D.Ld + Gg + 0.9
  const k2 = Math.min(pW / mW, pH / mH)
  scaled(s0, k, { t: L("Potongan tangga & bordes", "Stair & landing section"), v: [{ x0: px0 - 30, y0: 40, y1: Hd - 170, u: k2, t: L("Denah tangga & bordes", "Stair & landing plan") }] })
  const cx = px0 + pW / 2, X2 = (v) => cx + v * k2, Y2 = (d) => py0 + 18 + (d + 0.2) * k2   // v: melintang (0 = sumbu), d: dari as dinding
  ln(s0, X2(-D.w / 2 - 0.45), Y2(0), X2(D.w / 2 + 0.45), Y2(0), P.mut, 0.7, { "stroke-dasharray": "12 4 2 4" })
  R(s0, X2(-D.w / 2 - 0.45), Y2(-tw / 2), (D.w + 0.9) * k2, tw * k2, P.line, P.mut, { sw: 0.8 })
  R(s0, X2(-x.q.w / 2), Y2(-tw / 2), x.q.w * k2, tw * k2, P.bg, "none")
  // daun pintu membuka ke luar (ke bordes)
  const leaf = x.q.w / (x.q.k === "d2" ? 2 : 1)
  for (const sg of x.q.k === "d2" ? [-1, 1] : [-1]) { const hx = sg * x.q.w / 2, ex = hx - sg * leaf; ln(s0, X2(hx), Y2(u0), X2(hx), Y2(u0 + leaf), P.ink, 1.2); path(s0, `M${X2(hx)} ${Y2(u0 + leaf)} A${leaf * k2} ${leaf * k2} 0 0 ${sg < 0 ? 0 : 1} ${X2(ex)} ${Y2(u0)}`, { stroke: P.mut, "stroke-width": 0.8, "stroke-dasharray": "3 2" }) }
  R(s0, X2(-D.w / 2), Y2(u0), D.w * k2, D.Ld * k2, P.concL, P.ink, { sw: 1.1, op: 0.9 })
  R(s0, X2(-D.w / 2), Y2(u1), D.w * k2, Gg * k2, P.concL, P.ink, { sw: 1.1, op: 0.6 })
  for (let i = 1; i < n; i++) ln(s0, X2(-D.w / 2), Y2(u1 + i * Tr), X2(D.w / 2), Y2(u1 + i * Tr), P.ink, 0.8)
  for (const sg of [-1, 1]) R(s0, X2(sg * (D.w / 2 - CLW / 2)) - CLW * k2 / 2, Y2(u1 - CLW), CLW * k2, CLW * k2, P.concD, P.ink, { sw: 0.8 })
  ln(s0, X2(-D.w / 2), Y2(u1 - BLW), X2(D.w / 2), Y2(u1 - BLW), P.mut, 0.8, { "stroke-dasharray": "4 3" })
  if (s.rail !== false) for (const sg of [-1, 1]) ln(s0, X2(sg * (D.w / 2 - 0.05)), Y2(u0 + 0.05), X2(sg * (D.w / 2 - 0.05)), Y2(uE - 0.1), P.steel, 2)
  { const ya = Y2(uE - 0.15), yb = Y2(u1 + 0.1); ln(s0, cx, ya, cx, yb, P.ink, 1.2); path(s0, `M${cx} ${yb} l-4 7 h8 z`, { fill: P.ink }); T(s0, cx + 6, (ya + yb) / 2, L("naik", "up"), { c: P.ink, fs: 9, b: true }); halo(s0, P) }
  T(s0, cx, Y2(u0 + D.Ld / 2) + 4, L("BORDES", "LANDING"), { c: P.mut, fs: 9, b: true, a: "middle" }); halo(s0, P)
  // ukuran denah
  { const y = Y2(uE) + 22; ln(s0, X2(-D.w / 2), y, X2(D.w / 2), y, P.mut, 0.9); for (const v of [-D.w / 2, D.w / 2]) ln(s0, X2(v) - 4, y + 4, X2(v) + 4, y - 4, P.mut, 1.1); T(s0, cx, y + 14, L(`lebar ${nf(D.w, 2)} m`, `width ${nf(D.w, 2)} m`), { c: P.mut, fs: 8.5, a: "middle" }) }
  { const xx = X2(D.w / 2) + 18; ln(s0, xx, Y2(u0), xx, Y2(uE), P.mut, 0.9); for (const d of [u0, u1, uE]) ln(s0, xx - 4, Y2(d) + 4, xx + 4, Y2(d) - 4, P.mut, 1.1)
    for (const [a, b, t] of [[u0, u1, nf(D.Ld, 2)], [u1, uE, nf(Gg, 2)]]) { const ym = (Y2(a) + Y2(b)) / 2; s0.append(sv("text", { x: xx + 12, y: ym, fill: P.mut, "font-size": 10, "text-anchor": "middle", transform: `rotate(-90 ${xx + 12} ${ym})` }, t)) } }
  ln(s0, X2(-D.w / 2 - 0.35), Y2(u0 + D.Ld / 2 + Gg / 2), X2(-D.w / 2 - 0.12), Y2(u0 + D.Ld / 2 + Gg / 2), P.ink, 1.6)
  T(s0, X2(-D.w / 2 - 0.4), Y2(u0 + D.Ld / 2 + Gg / 2) + 4, "A", { c: P.ink, fs: 10, b: true, a: "end" })
  T(s0, px0, py0, L("DENAH TANGGA & BORDES", "STAIR & LANDING PLAN"), { c: P.ink, fs: 10, b: true })
  // ---------------- catatan
  const yN = Hd - 48
  T(s0, 20, yN, L(`${n} optrede × ${nf(Rr * 1000, 0)} mm · antrede ${nf(Tr * 1000, 0)} mm · 2R + T = ${nf(2 * Rr * 1000 + Tr * 1000, 0)} mm · α ${nf(D.al * 180 / Math.PI, 1)}° · beton fc' ${nf(D.fc, 0)} MPa, BJTS ${nf(D.fy, 0)} · selimut 40 mm · lantai tangga & bordes keramik anti-slip / acian kasar, nosing aluminium.`,
    `${n} risers × ${nf(Rr * 1000, 0)} mm · ${nf(Tr * 1000, 0)} mm treads · 2R + T = ${nf(2 * Rr * 1000 + Tr * 1000, 0)} mm · α ${nf(D.al * 180 / Math.PI, 1)}° · concrete fc' ${nf(D.fc, 0)} MPa, rebar fy ${nf(D.fy, 0)} · 40 mm cover · anti-slip tiles / broom finish, aluminium nosings.`), { c: P.mut, fs: 9.5 })
  T(s0, 20, yN + 17, L(`Tulangan per tangga ± ${nf(D.kg, 0)} kg (daftar tulangan di tabel). Pondasi setempat di tanah asli / urug padat ≥ 95 % MDD; lantai kerja 50 mm. Dilatasi 20 mm antara tangga dan pondasi gedung.`,
    `Rebar per stair ≈ ${nf(D.kg, 0)} kg (see bar list). Local footings on natural ground / fill compacted ≥ 95 % MDD; 50 mm blinding. 20 mm joint between the stair and the building foundations.`), { c: P.mut, fs: 9.5 })
  return s0
}
