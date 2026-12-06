// Gedung CONTROL ROOM / MCC: lantai panggung beton bertulang (pelat dua arah di atas balok) + atap baja pelana (rafter WF, kuda-kuda tegak
// / king post, gording kanal C, trekstang, ikatan angin) di atas rangka pemikul momen beton (SRPMK / SRPMM / SRPMB) dan balok sloof (tie beam).
// Analisis: rangka 2D per as (melintang = bidang Y–Z, memanjang = bidang X–Z), elemen hingga Euler–Bernoulli, kekakuan retak
// (SNI 2847 §6.6.3.1.1: balok 0,35Ig, kolom 0,70Ig), beban pelat ke balok dengan garis leleh 45° (segitiga/trapesium), beban hidup lantai
// berpola (selubung per panel), beban hidup atap tereduksi per luas tributari elemen (SNI 1727 §4.8.2), angin SNI 1727 Bab 27 (prosedur
// arah, gedung tertutup, ±GCpi, beban minimum §27.1.5), gempa SNI 1726 ELF (§7.8: Ta = Ct·hn^x, Cs, distribusi k, torsi tak terduga 5 %,
// ρ, Ev, ortogonal 100/30), kombinasi SNI 1727 §2.3/§2.4 dengan Lr. Satuan internal: kN, m, kPa; penampang mm, MPa.
import { L, nf, chk, qz, kdF, rad, interp, barA, CODE, clamp, BARS } from "./core.js"
import { asFlex, phiMn, beta1, rhoTS, sqfc, vcOne, pmCurve, barsRect, rectPoly, pickBars, ldh } from "./rc.js"
import { secOf, props, memberCap, h1b, frame2d } from "./pipesup.js"
import { E_STEEL } from "./steel.js"

const ES = 200000, GC = 24
export const gridL = (j) => String.fromCharCode(65 + j)
export const gridN = (i) => String(i + 1)
const fl25 = (v) => Math.floor(v / 25 + 1e-9) * 25

// ---------------------------------------------------------------- daftar bentang: "4; 4; 4,5", "4 4 4.5", "3x4", "4, 4, 4.5"
export function parseSpans(t) {
  const out = [], num = (v) => parseFloat(String(v).replace(",", "."))
  String(t ?? "").replace(/,\s+/g, ";").split(/[;\s]+/).forEach((tok) => {
    if (!tok) return
    const m = /^(\d+)\s*[x×*]\s*([\d.,]+)$/i.exec(tok)
    if (m) { const n = parseInt(m[1], 10), v = num(m[2]); if (n > 0 && n <= 12 && v > 0) for (let k = 0; k < n; k++) out.push(v); return }
    if ((tok.match(/,/g) || []).length > 1 || (tok.includes(",") && tok.includes("."))) { tok.split(",").forEach((v) => { const x = num(v); if (x > 0) out.push(x) }); return }
    const x = num(tok); if (isFinite(x) && x > 0) out.push(x)
  })
  return out.filter((v) => v >= 1 && v <= 15).slice(0, 10)
}

// ---------------------------------------------------------------- peralatan di lantai (panel MCC, switchgear, UPS, baterai …)
// e: { k jenis, nm, kg (berat operasi total), L panjang, D dalam (m), bay "i,j" (panel lantai), rot "x"|"y" (arah panjang), pos "c" | "x0" | "x1" | "y0" | "y1" (rapat as) }
export const EQ_KIND = () => ({ mcc: "MCC", swg: L("Switchgear / panel TR", "Switchgear / LV panel"), ups: "UPS", bat: L("Rak baterai", "Battery rack"), dcs: L("Panel DCS / kontrol", "DCS / control cabinet"), hvac: L("AC presisi / HVAC", "Precision AC / HVAC"), oth: L("Lainnya", "Other") })
export const bayLab = (i, j) => `${gridN(i)}–${gridN(i + 1)} / ${gridL(j)}–${gridL(j + 1)}`
export function eqLayout(list, sx, sy, X, Y, B1, B2, warn = []) {
  const out = [], K = EQ_KIND()
  ;(list || []).forEach((e, n) => {
    if (!(e.kg > 0) || !(e.L > 0) || !(e.D > 0)) return
    const [bi, bj] = String(e.bay || "0,0").split(",").map((v) => parseInt(v, 10) || 0), i = clamp(bi, 0, sx.length - 1), j = clamp(bj, 0, sy.length - 1)
    const nm = e.nm || K[e.k] || L("Peralatan", "Equipment")
    if (i !== bi || j !== bj) warn.push(L(`Peralatan "${nm}": panel lantai di luar grid — dipindah ke ${bayLab(i, j)}.`, `Equipment "${nm}": floor bay outside the grid — moved to ${bayLab(i, j)}.`))
    const gx = B1.b / 2000 + 0.1, gy = B2.b / 2000 + 0.1, rx = e.rot === "y"
    let a = rx ? e.D : e.L, b = rx ? e.L : e.D
    const aMax = Math.max(sx[i] - 2 * gx, 0.2), bMax = Math.max(sy[j] - 2 * gy, 0.2)
    if (a > aMax + 1e-9 || b > bMax + 1e-9) { warn.push(L(`Peralatan "${nm}" (${nf(a, 2)} × ${nf(b, 2)} m) lebih besar dari ruang bebas panel ${bayLab(i, j)} — tapak dibatasi ${nf(Math.min(a, aMax), 2)} × ${nf(Math.min(b, bMax), 2)} m; bagi menjadi beberapa baris atau putar arahnya.`, `Equipment "${nm}" (${nf(a, 2)} × ${nf(b, 2)} m) exceeds the clear area of bay ${bayLab(i, j)} — footprint limited to ${nf(Math.min(a, aMax), 2)} × ${nf(Math.min(b, bMax), 2)} m; split into rows or rotate it.`)); a = Math.min(a, aMax); b = Math.min(b, bMax) }
    const pos = e.pos || "c"
    const x0 = pos === "x0" ? X[i] + gx : pos === "x1" ? X[i + 1] - gx - a : X[i] + (sx[i] - a) / 2
    const y0 = pos === "y0" ? Y[j] + gy : pos === "y1" ? Y[j + 1] - gy - b : Y[j] + (sy[j] - b) / 2
    const W = e.kg * 9.80665 / 1000
    out.push({ n, k: e.k, nm, kg: e.kg, W, a, b, i, j, p: i * sy.length + j, x0, x1: x0 + a, y0, y1: y0 + b, pos, q: W / (a * b), qBay: W / (sx[i] * sy[j]), vd: hasVoid(e) })
  })
  return out
}
// ---------------------------------------------------------------- void kabel di bawah panel + balok dudukan panel (BP)
// Panel listrik (MCC, switchgear, UPS, DCS) kabelnya masuk dari bawah: pelat diberi void di bawah panel, panel duduk di atas dua balok anak
// (BP) di sisi depan & belakangnya; BP menumpu sederhana di balok induk (B1 bila BP arah X, B2 bila arah Y). Sisi panel yang dekat as balok
// induk (≤ (b balok + b BP)/2 + 50 mm) langsung duduk di balok induk (tanpa BP). Void = tapak panel − dudukan (½ lebar BP atau 100 mm
// di tepi balok induk) − 50 mm di kedua ujung. Satu arah BP per panel lantai (mengikuti panel terberat).
export const VOID_DEF = { mcc: true, swg: true, ups: true, dcs: true, bat: false, hvac: false, oth: false }
export const hasVoid = (e) => (typeof e.vd === "boolean" ? e.vd : !!VOID_DEF[e.k])
export function bpLayout(EQ, g, warn = []) {
  const { sx, sy, X, Y, B1, B2, BP } = g, bw = BP.b / 1000, lines = [], voids = [], bays = new Map(), ny = sy.length
  EQ.forEach((e) => { e.sup = null; e.vo = null; if (!e.vd) return; if (!bays.has(e.p)) bays.set(e.p, []); bays.get(e.p).push(e) })
  bays.forEach((list, p) => {
    const { i, j } = list[0], hv = list.reduce((a, b) => (b.W > a.W ? b : a)), dir = hv.a >= hv.b ? "x" : "y"
    const lo = dir === "x" ? Y[j] : X[i], hi = dir === "x" ? Y[j + 1] : X[i + 1], mb = (dir === "x" ? B2.b : B1.b) / 1000, near = (mb + bw) / 2 + 0.05
    for (const e of list) {
      const ed = dir === "x" ? [e.y0, e.y1] : [e.x0, e.x1], dep = ed[1] - ed[0]
      if (dep < bw + 0.15 - 1e-9) { e.vd = false; warn.push(L(`Panel "${e.nm}": tebal tapak ${nf(dep, 2)} m terlalu kecil untuk void di antara dua balok dudukan (perlu ≥ b BP + 150 mm) — panel dianggap duduk di pelat tanpa void; pakai kotak kabel / trench.`, `Panel "${e.nm}": footprint depth ${nf(dep, 2)} m is too small for a void between two support beams (needs ≥ BP width + 150 mm) — panel treated as sitting on the slab without a void; use a cable box / trench.`)); continue }
      if ((e.a >= e.b ? "x" : "y") !== dir) warn.push(L(`Panel "${e.nm}" melintang terhadap arah BP di panel lantai ${bayLab(i, j)} (BP mengikuti panel terberat) — panel duduk di BP pada sisi pendeknya.`, `Panel "${e.nm}" lies across the BP direction in bay ${bayLab(i, j)} (BPs follow the heaviest panel) — the panel sits on BPs at its short sides.`))
      e.dir = dir
      e.sup = ed.map((c) => {
        if (c - lo <= near) return { kind: "main", side: dir === "x" ? "b" : "l", c: lo }
        if (hi - c <= near) return { kind: "main", side: dir === "x" ? "t" : "r", c: hi }
        let ln = lines.find((q) => q.p === p && Math.abs(q.c - c) <= bw / 2 + 1e-9)
        if (!ln) { ln = { p, i, j, dir, c, s0: dir === "x" ? X[i] : Y[j], L: dir === "x" ? sx[i] : sy[j], eq: [] }; lines.push(ln) }
        if (!ln.eq.includes(e.n)) ln.eq.push(e.n)
        return { kind: "bp", ln, c: ln.c }
      })
      const v0 = e.sup[0].kind === "bp" ? e.sup[0].c + bw / 2 : ed[0] + 0.1, v1 = e.sup[1].kind === "bp" ? e.sup[1].c - bw / 2 : ed[1] - 0.1
      const l0 = (dir === "x" ? e.x0 : e.y0) + 0.05, l1 = (dir === "x" ? e.x1 : e.y1) - 0.05
      const vo = dir === "x" ? { x0: l0, x1: l1, y0: v0, y1: v1 } : { x0: v0, x1: v1, y0: l0, y1: l1 }
      Object.assign(vo, { p, i, j, dir, n: e.n, nm: e.nm, w: v1 - v0, len: l1 - l0, fr: e.sup.map((x) => x.kind === "bp") })
      e.vo = vo; voids.push(vo)
    }
  })
  // nama BP (urut panel lantai, lalu koordinat) & titik tumpu pada balok induk
  lines.sort((a, b) => a.i - b.i || a.j - b.j || a.c - b.c).forEach((q, k) => {
    q.id = `BP-${k + 1}`
    q.at = q.dir === "x" ? L(`as ${gridN(q.i)}–${gridN(q.i + 1)} · ${nf(q.c - Y[q.j], 2)} m dari as ${gridL(q.j)}`, `lines ${gridN(q.i)}–${gridN(q.i + 1)} · ${nf(q.c - Y[q.j], 2)} m from line ${gridL(q.j)}`) : L(`as ${gridL(q.j)}–${gridL(q.j + 1)} · ${nf(q.c - X[q.i], 2)} m dari as ${gridN(q.i)}`, `lines ${gridL(q.j)}–${gridL(q.j + 1)} · ${nf(q.c - X[q.i], 2)} m from line ${gridN(q.i)}`)
  })
  voids.forEach((v) => { for (const q of lines) if (q.p === v.p && q.dir === v.dir && q.c > (v.dir === "x" ? v.y0 : v.x0) - bw / 2 + 1e-6 && q.c < (v.dir === "x" ? v.y1 : v.x1) + bw / 2 - 1e-6 && !q.eq.includes(v.n))
    warn.push(L(`${q.id} memotong void panel "${v.nm}" — atur ulang letak panel di ${bayLab(v.i, v.j)}.`, `${q.id} cuts through the void of panel "${v.nm}" — rearrange the panels in ${bayLab(v.i, v.j)}.`)) })
  const pts = { T: X.map(() => sy.map(() => [])), G: Y.map(() => sx.map(() => [])) }
  lines.forEach((q) => { if (q.dir === "x") { pts.T[q.i][q.j].push(q.c - Y[q.j]); pts.T[q.i + 1][q.j].push(q.c - Y[q.j]) } else { pts.G[q.j][q.i].push(q.c - X[q.i]); pts.G[q.j + 1][q.i].push(q.c - X[q.i]) } })
  const cellBays = new Set([...lines.map((q) => q.p), ...voids.map((v) => v.p)])
  return { lines, voids, pts, cellBays, Avoid: voids.reduce((a, v) => a + v.w * v.len, 0), ny }
}
// ---------------------------------------------------------------- bukaan dinding tepi: sisi S (as A), N (as terakhir), W (as 1), E (as terakhir); bay = bentang ke-… di dinding itu
export const OP_KIND = () => ({ d2: L("Pintu ganda baja (masuk panel)", "Double steel door (equipment entry)"), d1: L("Pintu tunggal / darurat", "Single / emergency door"), win: L("Jendela kaca tetap", "Fixed glazed window"), lv: L("Louver / ventilasi", "Louver / vent") })
export const OP0 = { d2: { w: 1.8, h: 2.4, sill: 0 }, d1: { w: 0.9, h: 2.1, sill: 0 }, win: { w: 1.2, h: 1.0, sill: 1.0 }, lv: { w: 0.6, h: 0.4, sill: 2.3 } }
export const sideLab = (side, nx, ny) => `${L("dinding as", "wall line")} ${side === "S" ? gridL(0) : side === "N" ? gridL(ny) : side === "W" ? gridN(0) : gridN(nx)}`
export function openLayout(list, nx, ny, sx, sy, Hup, warn = []) {
  const out = [], K = OP_KIND()
  ;(list || []).forEach((q, idx) => {
    const side = ["S", "N", "W", "E"].includes(q.side) ? q.side : "S", spans = side === "S" || side === "N" ? sx : sy, n = Math.max(1, Math.round(q.n || 1))
    const bay = clamp(Math.round(q.bay || 0), 0, spans.length - 1), Ls = spans[bay], d0 = OP0[q.k] || OP0.d1
    let w = q.w > 0 ? q.w : d0.w, h = q.h > 0 ? q.h : d0.h
    const sill = Math.max(q.sill ?? d0.sill, 0), clear = Ls - 0.6
    if (n * w > clear + 1e-9) { warn.push(L(`Bukaan ${K[q.k] || ""} di ${sideLab(side, nx, ny)}: ${n} × ${nf(w, 2)} m melebihi bentang bersih ${nf(clear, 2)} m — lebar dibatasi.`, `Opening ${K[q.k] || ""} on ${sideLab(side, nx, ny)}: ${n} × ${nf(w, 2)} m exceeds the clear span ${nf(clear, 2)} m — width limited.`)); w = clear / n }
    if (sill + h > Hup + 1e-9) { warn.push(L(`Bukaan ${K[q.k] || ""} di ${sideLab(side, nx, ny)}: ambang + tinggi ${nf(sill + h, 2)} m melebihi tinggi dinding bersih ${nf(Hup, 2)} m — tinggi dibatasi.`, `Opening ${K[q.k] || ""} on ${sideLab(side, nx, ny)}: sill + height ${nf(sill + h, 2)} m exceeds the clear wall height ${nf(Hup, 2)} m — height limited.`)); h = Math.max(Hup - sill, 0.2) }
    const s0 = (side === "S" || side === "N" ? sx : sy).slice(0, bay).reduce((a, v) => a + v, 0), pitch = Ls / n
    const at = Array.from({ length: n }, (_, k) => s0 + pitch * (k + 0.5))
    out.push({ idx, k: q.k, nm: K[q.k] || q.k, side, bay, n, w, h, sill, A: n * w * h, at, door: q.k === "d1" || q.k === "d2" })
  })
  return out
}

// ---------------------------------------------------------------- gording kanal C berbibir (lipped channel) [d, b, c, t] mm — model garis tengah
export const CSEC = { C100: [100, 50, 20, 2.3], C125: [125, 50, 20, 2.3], C150a: [150, 50, 20, 2.3], C150: [150, 65, 20, 2.3], C150t: [150, 65, 20, 3.2], C200: [200, 75, 20, 2.3], C200t: [200, 75, 20, 3.2] }
export const cName = (k) => { const a = CSEC[k] || CSEC.C150; return `C ${a[0]}×${a[1]}×${a[2]}×${nf(a[3], 1)}` }
export function cProps(k, Fy) {
  const [d, b, c, t] = CSEC[k] || CSEC.C150
  const hw = d - t, bf = b - t, cl = c - t / 2, A = t * (hw + 2 * bf + 2 * cl)
  const Ix = t * hw ** 3 / 12 + 2 * bf * t * (hw / 2) ** 2 + 2 * (t * cl ** 3 / 12 + t * cl * (hw / 2 - cl / 2) ** 2)
  const xb = (bf * t * bf + 2 * cl * t * bf) / A
  const Iy = hw * t * xb * xb + 2 * (t * bf ** 3 / 12 + bf * t * (bf / 2 - xb) ** 2) + 2 * cl * t * (bf - xb) ** 2
  const Sx = Ix / (d / 2), Sy = Iy / (bf - xb + t / 2)
  // lebar efektif flens tekan (Winter, AISI S100 §1.1, k = 4 — bibir dianggap cukup kaku) pada f = Fy
  const w = b - 2 * t, lam = 1.052 / 2 * (w / t) * Math.sqrt(Fy / ES), rho = lam <= 0.673 ? 1 : (1 - 0.22 / lam) / lam
  const rem = (1 - rho) * w, Ae = A - rem * t, yn = -(rem * t * hw / 2) / Ae
  const Ie = Ix - rem * t * (hw / 2) ** 2 - Ae * yn * yn, Se = Ie / (d / 2 - yn)
  const ww = d - 2 * t, lamW = 1.052 / Math.sqrt(24) * (ww / t) * Math.sqrt(Fy / ES)
  return { d, b, c, t, A, Ix, Iy, Sx, Sy, Se, rho, lam, lamW, hw: ww, w: A * 77e-6 }
}

// ---------------------------------------------------------------- gempa: kategori risiko, sistem, KDS, ELF
export const RISK = { I: { Ie: 1.0, da: 0.020 }, II: { Ie: 1.0, da: 0.020 }, III: { Ie: 1.25, da: 0.015 }, IV: { Ie: 1.5, da: 0.010 } }
export const SYS = () => ({
  smf: { R: 8, O: 3, Cd: 5.5, max: "F", nm: L("SRPMK — rangka beton pemikul momen khusus", "Special RC moment frame (SMF)"), tbl: "C.5" },
  imf: { R: 5, O: 3, Cd: 4.5, max: "C", nm: L("SRPMM — rangka beton pemikul momen menengah", "Intermediate RC moment frame (IMF)"), tbl: "C.6" },
  omf: { R: 3, O: 3, Cd: 2.5, max: "B", nm: L("SRPMB — rangka beton pemikul momen biasa", "Ordinary RC moment frame (OMF)"), tbl: "C.7" } })
export function sdcOf(SDS, SD1, S1, rc) {
  const iv = rc === "IV"
  if (S1 >= 0.75) return iv ? "F" : "E"
  const a = SDS < 0.167 ? "A" : SDS < 0.33 ? (iv ? "C" : "B") : SDS < 0.5 ? (iv ? "D" : "C") : "D"
  const b = SD1 < 0.067 ? "A" : SD1 < 0.133 ? (iv ? "C" : "B") : SD1 < 0.2 ? (iv ? "D" : "C") : "D"
  return a > b ? a : b
}
// ELF SNI 1726 §7.8: Ta = 0,0466·hn^0,9 (rangka momen beton), Cs dengan batas, Fx = Cvx·V (k dari T)
export function elf(o) {
  const Ta = 0.0466 * Math.pow(o.hn, 0.9), Cu = interp([0.1, 0.15, 0.2, 0.3, 0.4], [1.7, 1.6, 1.5, 1.4, 1.4], o.SD1), T = Ta
  let Cs = o.SDS / (o.R / o.Ie), rule = "SDS/(R/Ie)"
  const cmax = T <= (o.TL || 8) ? o.SD1 / (T * o.R / o.Ie) : o.SD1 * o.TL / (T * T * o.R / o.Ie)
  if (Cs > cmax) { Cs = cmax; rule = "SD1/(T·R/Ie)" }
  let cmin = Math.max(0.044 * o.SDS * o.Ie, 0.01); if (o.S1 >= 0.6) cmin = Math.max(cmin, 0.5 * o.S1 / (o.R / o.Ie))
  if (Cs < cmin) { Cs = cmin; rule = "Cs min" }
  const W = o.levels.reduce((a, l) => a + l.W, 0), V = Cs * W, k = T <= 0.5 ? 1 : T >= 2.5 ? 2 : 1 + (T - 0.5) / 2
  const sw = o.levels.reduce((a, l) => a + l.W * l.z ** k, 0)
  return { Ta, Cu, T, Cs, rule, cmax, cmin, W, V, k, F: o.levels.map((l) => ({ ...l, Cvx: l.W * l.z ** k / sw, F: V * l.W * l.z ** k / sw })) }
}
// reduksi beban hidup atap SNI 1727 §4.8.2 (At luas tributari elemen, m²; θ sudut atap)
export function lrRed(Lo, At, th) {
  const R1 = At <= 18.58 ? 1 : At >= 55.74 ? 0.6 : 1.2 - 0.011 * At
  const F = 12 * Math.tan(th), R2 = F <= 4 ? 1 : F >= 12 ? 0.6 : 1.2 - 0.05 * F
  return { R1, R2, F, At, Lr: Math.min(Lo, Math.max(0.58, Lo * R1 * R2)) }
}

// ---------------------------------------------------------------- angin SNI 1727 Gambar 27.3-1 (gedung tertutup, prosedur arah)
const TH = [10, 15, 20, 25, 30, 35, 45, 60]
const WWN = { 0.25: [-0.7, -0.5, -0.3, -0.2, -0.2, 0, 0.4, 0.6], 0.5: [-0.9, -0.7, -0.4, -0.3, -0.2, -0.2, 0, 0.6], 1: [-1.3, -1.0, -0.7, -0.5, -0.3, -0.2, 0, 0.6] }
const WWP = { 0.25: [-0.18, 0, 0.2, 0.3, 0.3, 0.4, 0.4, 0.6], 0.5: [-0.18, -0.18, 0, 0.2, 0.2, 0.3, 0.4, 0.6], 1: [-0.18, -0.18, -0.18, 0, 0.2, 0.2, 0.3, 0.6] }
const LWT = [10, 15, 20], LWV = { 0.25: [-0.3, -0.5, -0.6], 0.5: [-0.5, -0.5, -0.6], 1: [-0.7, -0.6, -0.6] }
const byHL = (tab, xs, x, hL) => { const r = (k) => interp(xs, tab[k], x); return interp([0.25, 0.5, 1], [r(0.25), r(0.5), r(1)], hL) }
export const cpRoofWW = (thDeg, hL) => ({ neg: byHL(WWN, TH, thDeg, hL), pos: byHL(WWP, TH, thDeg, hL) })
export const cpRoofLW = (thDeg, hL) => byHL(LWV, LWT, thDeg, hL)
export const cpLee = (LB) => interp([1, 2, 4], [-0.5, -0.3, -0.2], LB)
// atap: angin sejajar bubungan (dan θ < 10°): Cp menurut jarak x dari tepi sisi angin datang; second = nilai kedua (−0,18)
export function cpPar(x, h, hL, second) {
  if (second) return -0.18
  const a = x <= h ? -0.9 : x <= 2 * h ? -0.5 : -0.3, b = x <= h / 2 ? -1.3 : -0.7
  return interp([0.5, 1], [a, b], hL)
}

// ---------------------------------------------------------------- pelat dua arah: beda hingga ∇⁴w = q/D (D = 1, q = 1), tepi "C" jepit / "S" sendi
function gauss(A, b, n) {
  const M = Float64Array.from(A), x = Float64Array.from(b)
  for (let k = 0; k < n; k++) {
    const p = M[k * n + k]
    for (let i = k + 1; i < n; i++) { const f = M[i * n + k] / p; if (!f) continue; for (let j = k; j < n; j++) M[i * n + j] -= f * M[k * n + j]; x[i] -= f * x[k] }
  }
  for (let i = n - 1; i >= 0; i--) { let s = x[i]; for (let j = i + 1; j < n; j++) s -= M[i * n + j] * x[j]; x[i] = s / M[i * n + i] }
  return x
}
const PLATE = new Map()
// patch (opsional): beban merata hanya pada tapak { x0, x1, y0, y1 } (m dari sudut panel); q = 1 per luas simpul tapak → hasil per satuan q,
// nIn = jumlah simpul terbebani (gaya total = q·nIn·dx·dy)
export function plate(lx, ly, ed, nu = 0.2, n = 12, patch = null) {
  const key = `${lx.toFixed(3)}|${ly.toFixed(3)}|${ed.l}${ed.r}${ed.b}${ed.t}|${nu}|${n}|${patch ? [patch.x0, patch.x1, patch.y0, patch.y1].map((v) => v.toFixed(2)).join(",") : ""}`
  if (PLATE.has(key)) return PLATE.get(key)
  const dx = lx / n, dy = ly / n, m = n - 1, N = m * m, A = new Float64Array(N * N), rhs = new Float64Array(N).fill(patch ? 0 : 1)
  let nIn = N
  if (patch) {
    nIn = 0
    for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) if (i * dx >= patch.x0 - 1e-9 && i * dx <= patch.x1 + 1e-9 && j * dy >= patch.y0 - 1e-9 && j * dy <= patch.y1 + 1e-9) { rhs[(j - 1) * m + (i - 1)] = 1; nIn++ }
    if (!nIn) { const i = clamp(Math.round((patch.x0 + patch.x1) / 2 / dx), 1, n - 1), j = clamp(Math.round((patch.y0 + patch.y1) / 2 / dy), 1, n - 1); rhs[(j - 1) * m + (i - 1)] = 1; nIn = 1 }
  }
  const id = (i, j) => (j - 1) * m + (i - 1), sg = (e) => (e === "C" ? 1 : -1)
  const put = (r, i, j, c) => {
    if (i === -1) return put(r, 1, j, sg(ed.l) * c)
    if (i === n + 1) return put(r, n - 1, j, sg(ed.r) * c)
    if (j === -1) return put(r, i, 1, sg(ed.b) * c)
    if (j === n + 1) return put(r, i, n - 1, sg(ed.t) * c)
    if (i <= 0 || i >= n || j <= 0 || j >= n) return
    A[r * N + id(i, j)] += c
  }
  const a = 1 / dx ** 4, b = 1 / dy ** 4, g = 2 / (dx * dx * dy * dy)
  for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) {
    const r = id(i, j)
    put(r, i - 2, j, a); put(r, i - 1, j, -4 * a); put(r, i, j, 6 * a); put(r, i + 1, j, -4 * a); put(r, i + 2, j, a)
    put(r, i, j - 2, b); put(r, i, j - 1, -4 * b); put(r, i, j, 6 * b); put(r, i, j + 1, -4 * b); put(r, i, j + 2, b)
    put(r, i, j, 4 * g); for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(r, i + p, j + q, -2 * g)
    for (const [p, q] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) put(r, i + p, j + q, g)
  }
  const w = gauss(A, rhs, N)
  const W = (i, j) => {
    if (i === -1) return sg(ed.l) * W(1, j); if (i === n + 1) return sg(ed.r) * W(n - 1, j)
    if (j === -1) return sg(ed.b) * W(i, 1); if (j === n + 1) return sg(ed.t) * W(i, n - 1)
    if (i <= 0 || i >= n || j <= 0 || j >= n) return 0
    return w[id(i, j)]
  }
  const wxx = (i, j) => (W(i + 1, j) - 2 * W(i, j) + W(i - 1, j)) / (dx * dx), wyy = (i, j) => (W(i, j + 1) - 2 * W(i, j) + W(i, j - 1)) / (dy * dy)
  let mx = 0, my = 0, wm = 0, mxL = 0, mxR = 0, myB = 0, myT = 0
  for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) {
    const a1 = wxx(i, j), b1 = wyy(i, j)
    mx = Math.max(mx, -(a1 + nu * b1)); my = Math.max(my, -(b1 + nu * a1)); wm = Math.max(wm, W(i, j))
  }
  for (let j = 1; j < n; j++) { mxL = Math.min(mxL, -wxx(0, j)); mxR = Math.min(mxR, -wxx(n, j)) }
  for (let i = 1; i < n; i++) { myB = Math.min(myB, -wyy(i, 0)); myT = Math.min(myT, -wyy(i, n)) }
  const res = { mx, my, mxL, mxR, myB, myT, w: wm, nIn, cell: dx * dy }
  PLATE.set(key, res)
  return res
}

// ---------------------------------------------------------------- kombinasi beban gedung (SNI 1727:2020 §2.3 / §2.4; ASCE 7-16)
// fL = 0,5 bila beban hidup lantai ≤ 4,79 kPa (pengecualian 1 §2.3.1), selain itu 1,0. E = ρ·QE (horizontal), Ev = koef·SDS·D.
export function bldTpls(fL) {
  const T = (id, kind, nm, f, o = {}) => ({ id, kind, nm, f, ev: o.ev || 0, stab: !!o.stab, temp: !!o.temp, acc: false, need: o.need || [], ref: o.ref || "" })
  return [
    T("A1", "ASD", ["Mati", "Dead"], { D: 1 }, { ref: "SNI 1727:2020 §2.4.1 (1)" }),
    T("A2", "ASD", ["Mati + hidup", "Dead + live"], { D: 1, L: 1 }, { need: ["L"], ref: "§2.4.1 (2)" }),
    T("A3", "ASD", ["Mati + hidup atap", "Dead + roof live"], { D: 1, Lr: 1 }, { need: ["Lr"], ref: "§2.4.1 (3)" }),
    T("A4", "ASD", ["Mati + hidup + hidup atap", "Dead + live + roof live"], { D: 1, L: 0.75, Lr: 0.75 }, { need: ["L", "Lr"], ref: "§2.4.1 (4)" }),
    T("A5", "ASD", ["Mati + angin", "Dead + wind"], { D: 1, W: 0.6 }, { temp: true, need: ["W"], ref: "§2.4.1 (5)" }),
    T("A6", "ASD", ["Mati + hidup + angin + hidup atap", "Dead + live + wind + roof live"], { D: 1, L: 0.75, Lr: 0.75, W: 0.45 }, { temp: true, need: ["W"], ref: "§2.4.1 (6a)" }),
    T("A7", "ASD", ["0,6 mati + angin (stabilitas)", "0.6 dead + wind (stability)"], { D: 0.6, W: 0.6 }, { stab: true, temp: true, need: ["W"], ref: "§2.4.1 (7)" }),
    T("A8", "ASD", ["Mati + gempa", "Dead + seismic"], { D: 1, E: 0.7 }, { ev: 0.14, temp: true, need: ["E"], ref: "§2.4.5 (8)" }),
    T("A9", "ASD", ["Mati + hidup + gempa", "Dead + live + seismic"], { D: 1, L: 0.75, E: 0.525 }, { ev: 0.105, temp: true, need: ["E"], ref: "§2.4.5 (9)" }),
    T("A10", "ASD", ["0,6 mati + gempa (stabilitas)", "0.6 dead + seismic (stability)"], { D: 0.6, E: 0.7 }, { ev: -0.14, stab: true, temp: true, need: ["E"], ref: "§2.4.5 (10)" }),
    T("U1", "LRFD", ["1,4D", "1.4D"], { D: 1.4 }, { ref: "SNI 1727:2020 §2.3.1 (1)" }),
    T("U2", "LRFD", ["1,2D + 1,6L + 0,5Lr", "1.2D + 1.6L + 0.5Lr"], { D: 1.2, L: 1.6, Lr: 0.5 }, { ref: "§2.3.1 (2)" }),
    T("U3", "LRFD", ["1,2D + 1,6Lr + L", "1.2D + 1.6Lr + L"], { D: 1.2, Lr: 1.6, L: fL }, { ref: "§2.3.1 (3)" }),
    T("U4", "LRFD", ["1,2D + 1,6Lr + 0,5W", "1.2D + 1.6Lr + 0.5W"], { D: 1.2, Lr: 1.6, W: 0.5 }, { temp: true, need: ["W"], ref: "§2.3.1 (3)" }),
    T("U5", "LRFD", ["1,2D + 1,0W + L + 0,5Lr", "1.2D + 1.0W + L + 0.5Lr"], { D: 1.2, W: 1.0, L: fL, Lr: 0.5 }, { temp: true, need: ["W"], ref: "§2.3.1 (4)" }),
    T("U6", "LRFD", ["0,9D + 1,0W", "0.9D + 1.0W"], { D: 0.9, W: 1.0 }, { stab: true, temp: true, need: ["W"], ref: "§2.3.1 (5)" }),
    T("U7", "LRFD", ["1,2D + Ev + Eh + L", "1.2D + Ev + Eh + L"], { D: 1.2, E: 1.0, L: fL }, { ev: 0.2, temp: true, need: ["E"], ref: "§2.3.6 (6)" }),
    T("U8", "LRFD", ["0,9D − Ev + Eh", "0.9D − Ev + Eh"], { D: 0.9, E: 1.0 }, { ev: -0.2, stab: true, temp: true, need: ["E"], ref: "§2.3.6 (7)" }),
  ]
}
const f2 = (x) => nf(x, Math.abs(x * 100 - Math.round(x * 100)) < 1e-9 ? (Math.abs(x * 10 - Math.round(x * 10)) < 1e-9 ? 1 : 2) : 3)
export function bldFormula(f, ev, rho) {
  const s = (x) => (Math.abs(x - 1) < 1e-12 ? "" : f2(x)), parts = []
  if (f.D) parts.push(ev ? `(${f2(f.D)} ${ev > 0 ? "+" : "−"} ${f2(Math.abs(ev))}SDS)D` : `${s(f.D)}D`)
  if (f.L) parts.push(`${s(f.L)}L`); if (f.Lr) parts.push(`${s(f.Lr)}Lr`); if (f.W) parts.push(`${s(f.W)}W`)
  if (f.E) parts.push(`${s(f.E)}ρQE${rho ? ` (ρ = ${f2(rho)})` : ""}`)
  return parts.join(" + ")
}
// varian: angin = tiap kasus angin (arah & tekanan dalam); gempa = ±X, ±Y (+ 100/30 bila ortho)
export function expandBld(tpls, keysW, o) {
  const out = []
  for (const t of tpls) {
    if (o.enabled && o.enabled[t.id] === false) continue
    const f = { ...t.f, ...((o.factors || {})[t.id] || {}) }
    const ev = t.ev * o.SDS, fD = f.D ? f.D + ev : 0
    let vars = [{ tag: "", w: {} }]
    if (f.W) vars = keysW.map((k) => ({ tag: k, w: { [k]: f.W } }))
    else if (f.E) {
      const r = o.rho * f.E, v = [["+X", r, 0], ["−X", -r, 0], ["+Y", 0, r], ["−Y", 0, -r]]
      if (o.ortho) for (const a of [1, -1]) for (const b of [1, -1]) v.push([`${a > 0 ? "+" : "−"}X${b > 0 ? "+" : "−"}0,3Y`, a * r, 0.3 * b * r], [`${a > 0 ? "+" : "−"}Y${b > 0 ? "+" : "−"}0,3X`, 0.3 * b * r, a * r])
      vars = v.map(([tag, ex, ey]) => ({ tag, w: { Ex: ex, Ey: ey } }))
    }
    for (const v of vars) {
      const w = { D: fD, Lr: f.Lr || 0, ...v.w }
      out.push({ id: t.id + (v.tag ? " " + v.tag : ""), base: t.id, kind: t.kind, name: L(t.nm[0], t.nm[1]), tag: v.tag, ref: t.ref, temp: t.temp, stab: t.stab, acc: false,
        fD, ev, f, formula: bldFormula(f, t.ev, f.E ? o.rho : 0), w, wL: f.L || 0 })
    }
  }
  return out
}

// ---------------------------------------------------------------- penampang persegi: Mn nominal pada gaya aksial Pn (kN, tekan +), kesetimbangan regangan
// lapis: [{ y (mm dari serat atas), A }], blok Whitney. Hasil kN·m terhadap titik berat.
export function secMn(b, h, lay, fc, fyv, Pn) {
  const b1 = beta1(fc)
  const F = (c) => {
    const a = Math.min(b1 * c, h); let P = 0.85 * fc * a * b, M = 0.85 * fc * a * b * (h / 2 - a / 2)
    for (const l of lay) { let fs = Math.max(-fyv, Math.min(fyv, ES * 0.003 * (c - l.y) / c)); if (l.y <= a) fs -= 0.85 * fc; P += fs * l.A; M += fs * l.A * (h / 2 - l.y) }
    return { P: P / 1000, M: M / 1e6 }
  }
  let lo = 1e-3 * h, hi = 20 * h
  if (F(hi).P < Pn) return 0
  if (F(lo).P > Pn) return Math.max(0, F(lo).M)
  for (let k = 0; k < 70; k++) { const mid = (lo + hi) / 2; if (F(mid).P > Pn) hi = mid; else lo = mid }
  return Math.max(0, F((lo + hi) / 2).M)
}
// tinggi garis netral & regangan tarik balok bertulangan tunggal
const etOf = (As, b, d, fc, fy) => { const c = As * fy / (0.85 * fc * b) / beta1(fc); return 0.003 * (d - c) / c }
const mprOf = (As, b, d, fc, fy) => { const a = As * 1.25 * fy / (0.85 * fc * b); return As * 1.25 * fy * (d - a / 2) / 1e6 }

// ================================================================ ANALISIS & DESAIN GEDUNG
export function analyzeBuilding(s, ctx) {
  const warn = [], checks = [], steps = []
  // ---- geometri
  const sx = parseSpans(s.sx), sy = parseSpans(s.sy)
  if (!sx.length) { sx.push(4); warn.push(L("Bentang arah X tidak terbaca — dipakai 4 m.", "X spans not readable — 4 m used.")) }
  if (!sy.length) { sy.push(5); warn.push(L("Bentang arah Y tidak terbaca — dipakai 5 m.", "Y spans not readable — 5 m used.")) }
  const nx = sx.length, ny = sy.length, X = [0], Y = [0]
  sx.forEach((v) => X.push(X[X.length - 1] + v)); sy.forEach((v) => Y.push(Y[Y.length - 1] + v))
  const Lx = X[nx], Ly = Y[ny], nCol = (nx + 1) * (ny + 1)
  const thD = clamp(s.th, 0, 45), th = rad(thD), tn = Math.tan(th), cs = Math.cos(th), sn = Math.sin(th)
  const hF = s.hF, hE = Math.max(s.hE, hF + 2), rise = Ly / 2 * tn, zRidge = hE + rise, ov = Math.max(s.ov || 0, 0)
  // model: z = 0 di puncak sloof (dTB di bawah muka tanah) = dasar kolom terjepit di pedestal; tinggi lain diukur dari muka tanah
  const dT = Math.max(s.dTB ?? 0, 0), zf = hF + dT, ze = hE + dT
  const zr = (y) => hE + (Ly / 2 - Math.abs(y - Ly / 2)) * tn
  const trib = (A, sp) => A.map((_, i) => ((i > 0 ? sp[i - 1] : 0) + (i < sp.length ? sp[i] : 0)) / 2)
  const bX = trib(X, sx), bY = trib(Y, sy)
  const colLab = (i, j) => `${gridL(j)}${gridN(i)}`, cIdx = (i, j) => i * (ny + 1) + j
  // ---- bahan & penampang (mm)
  const fc = s.fc, fy = s.fy, fyt = s.fyt, Ec = 4700 * Math.sqrt(fc) * 1000, cov = s.cov
  const C = { b: s.cB, h: s.cH }, B1 = { b: s.b1b, h: s.b1h }, B2 = { b: s.b2b, h: s.b2h }, RB = { b: s.rbb, h: s.rbh }, TB = { b: s.tbb, h: s.tbh }
  const tS = s.ts, sys = SYS()[s.sys] || SYS().smf, smf = s.sys === "smf"
  // ---- beban area (kPa) & garis (kN/m)
  const qSlab = GC * tS / 1000, qFD = qSlab + s.qFin + s.qEq, qFL = s.qL
  const cpu = cProps(s.pur, s.purFy), qPur = cpu.w / s.pSp, qRD = s.qSheet + qPur + s.qMisc
  const qWall = s.gW * s.tW / 1000 + 2 * s.gPl * s.tPl / 1000          // plester di kedua sisi
  const Hup = Math.max(hE - hF - RB.h / 1000, 0)
  // ---- peralatan (panel MCC, switchgear, UPS, baterai …): tapak pada panel lantai, beban mati D (pelat → balok → kolom → pondasi + berat seismik)
  const EQ = eqLayout(s.eq, sx, sy, X, Y, B1, B2, warn), eqW = new Array(nx * ny).fill(0)
  EQ.forEach((e) => { eqW[e.p] += e.W; if (s.cvOn === false) e.vd = false })
  // ---- void kabel di bawah panel & balok dudukan panel BP (balok anak, menumpu sederhana di balok induk)
  const BP = { b: s.bpb || 250, h: s.bph || 450 }, BPL = bpLayout(EQ, { sx, sy, X, Y, B1, B2, BP }, warn)
  const wtBP = GC * BP.b * Math.max(BP.h - tS, 0) / 1e6, lenBP = BPL.lines.reduce((a, q) => a + q.L, 0)
  const WeqT = EQ.reduce((a, e) => a + e.W, 0)
  // ---- bukaan dinding tepi (pintu, jendela, louver): mengurangi beban dinding pada balok tepi & berat seismik dinding
  const OP = openLayout(s.open, nx, ny, sx, sy, Hup, warn), AopT = OP.reduce((a, q) => a + q.A, 0)
  const opA = (side, bay) => OP.filter((q) => q.side === side && q.bay === bay).reduce((a, q) => a + q.A, 0)
  const rp = props(secOf(s.rafSec)), kp = props(secOf(s.kpSec))
  const fL = qFL <= 4.79 + 1e-9 ? 0.5 : 1.0
  const lrF = X.map((_, k) => lrRed(s.Lo, bX[k] * (Ly / 2 + ov), th))
  // ---- kegempaan
  const sp = ctx.sp, SDS = sp.SDS, SD1 = sp.SD1, S1 = ctx.ss ? ctx.ss.S1 : s.S1 || 0.3
  const rk = RISK[s.rc] || RISK.IV, Ie = rk.Ie, sdc = sdcOf(SDS, SD1, S1, s.rc)
  const rho = s.rhoSel === "1" ? 1.0 : s.rhoSel === "13" ? 1.3 : (sdc >= "D" ? 1.3 : 1.0)
  const ortho = !!(ctx.cmbOpts && ctx.cmbOpts.ortho) || sdc >= "D"
  // berat seismik per lantai (kN)
  const Lcol = (nx + 1) * (ny + 1), wC = GC * C.b * C.h / 1e6, perim = 2 * (Lx + Ly)
  const lenB1 = Ly * (nx + 1), lenB2 = Lx * (ny + 1), lenRB = lenB1 + lenB2
  const wtB1 = GC * B1.b * (B1.h - tS) / 1e6, wtB2 = GC * B2.b * (B2.h - tS) / 1e6, wtRB = GC * RB.b * RB.h / 1e6, wtTB = GC * TB.b * TB.h / 1e6
  const Hlow = Math.max(hF - Math.max(B1.h, B2.h) / 1000, 0), Hsub = Math.max(zf - Math.max(B1.h, B2.h) / 1000, 0)
  const Lraf = (Ly + 2 * ov) / cs, posts = []
  for (let j = 1; j < ny; j++) if (zr(Y[j]) - hE > 0.05) posts.push(j)
  const wRoof = (qRD * Lraf * Lx) + rp.w * Lraf * (nx + 1) + posts.reduce((a, j) => a + kp.w * (zr(Y[j]) - hE), 0) * (nx + 1) + s.qCeil * Lx * Ly
  const WF = { slab: qFD * (Lx * Ly - BPL.Avoid), eq: WeqT, live: (s.psiE || 0) * qFL * (Lx * Ly - BPL.Avoid), beams: wtB1 * lenB1 + wtB2 * lenB2 + wtBP * lenBP, cols: wC * hE / 2 * Lcol, walls: qWall * (perim * (Hup / 2 + Hlow / 2) - AopT / 2) }
  const WE = { roof: wRoof, ring: wtRB * lenRB, cols: wC * (hE - hF) / 2 * Lcol, walls: qWall * (perim * Hup / 2 - AopT / 2) }
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0)
  const EL = elf({ SDS, SD1, S1, TL: ctx.ss ? ctx.ss.TL : 8, R: sys.R, Ie, hn: hE, levels: [{ z: hF, W: sum(WF), nm: L("Lantai", "Floor") }, { z: hE, W: sum(WE), nm: L("Atap / balok ring", "Roof / ring beam") }] })
  const FF = EL.F[0].F, FE = EL.F[1].F
  // ---- angin
  const w0 = { ...ctx.wind, Kd: s.Kd }, Gf = 0.85, gcpi = 0.18
  const qAt = (z) => qz(w0.V, z, w0) * kdF(w0)
  const hMean = thD >= 10 ? hE + rise / 2 : hE, qh = qAt(hMean), hLy = hMean / Ly, hLx = hMean / Lx
  const cpW = cpRoofWW(thD, hLy), cpLWr = cpRoofLW(thD, hLy), cpLy = cpLee(Ly / Lx), cpLx = cpLee(Lx / Ly)
  const WK = ["Wy1", "Wy2", "Wy3", "Wy4", "Wx1", "Wx2", "Wx3", "Wx4", "Wy5", "Wy6", "Wx5", "Wx6"]
  const WDEF = { Wy1: ["Y", 1, "a"], Wy2: ["Y", 1, "b"], Wy3: ["Y", -1, "a"], Wy4: ["Y", -1, "b"], Wx1: ["X", 1, "a"], Wx2: ["X", 1, "b"], Wx3: ["X", -1, "a"], Wx4: ["X", -1, "b"], Wy5: ["Y", 1, "m"], Wy6: ["Y", -1, "m"], Wx5: ["X", 1, "m"], Wx6: ["X", -1, "m"] }
  const WNM = () => ({ a: L("atap isap, +GCpi", "roof suction, +GCpi"), b: L("atap tekan, −GCpi", "roof pressure, −GCpi"), m: L("beban minimum §27.1.5", "minimum load §27.1.5") })
  const panels = []; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) panels.push({ i, j })
  const LK = panels.map((_, p) => "L" + p), KEYS = ["D", "Lr", ...WK, "Ex", "Ey"], KI = Object.fromEntries(KEYS.map((k, i) => [k, i]))

  // ================================================================ rangka 2D
  const EAc = (b, h) => Ec * b * h / 1e6, EIr = (b, h, f) => Ec * f * b * h ** 3 / 12 / 1e12
  function frame(kind, k) {
    const T_ = kind === "T", pos = T_ ? Y : X, nodes = [], el = [], sup = {}, mem = []
    const nd = (x, z) => { nodes.push({ x, z }); return nodes.length - 1 }
    const add = (i, j, EA, EI, g, o = {}) => { el.push({ i, j, EA, EI, g, ...o }); return el.length - 1 }
    const cols = pos.map((x) => ({ x, b: nd(x, 0), f: nd(x, zf), e: nd(x, ze) }))
    const cd = T_ ? C.h : C.b, cw = T_ ? C.b : C.h
    cols.forEach((c, j) => {
      const lo = add(c.b, c.f, EAc(cw, cd), EIr(cw, cd, 0.7), "col"), up = add(c.f, c.e, EAc(cw, cd), EIr(cw, cd, 0.7), "col")
      mem.push({ g: "col", j, st: 0, els: [lo], L: zf }, { g: "col", j, st: 1, els: [up], L: hE - hF })
      sup[c.b] = s.base === "pinned" ? [1, 1, 0] : [1, 1, 1]
    })
    const span = (g, sec, z, lev) => { for (let j = 0; j < pos.length - 1; j++) {
      const a = cols[j][lev], b = cols[j + 1][lev], xa = pos[j], xb = pos[j + 1], n = 6, ids = [a], els = [], pt = []
      // titik tumpu BP pada balok induk jadi simpul (menggantikan simpul bagi-6 terdekat bila ≤ 0,1 m)
      const ex = g === "B1" || g === "B2" ? [...new Set((T_ ? BPL.pts.T[k][j] : BPL.pts.G[k][j]) || [])] : [], ts = []
      for (let q = 1; q < n; q++) ts.push((xb - xa) * q / n)
      for (const t of ex) { const q = ts.findIndex((u) => Math.abs(u - t) <= 0.1 && !ex.includes(u)); if (q >= 0) ts[q] = t; else ts.push(t) }
      ts.sort((u, v) => u - v).forEach((t) => { const id = nd(xa + t, z); ids.push(id); if (ex.includes(t)) pt.push({ t, node: id }) })
      ids.push(b)
      for (let q = 0; q < ids.length - 1; q++) els.push(add(ids[q], ids[q + 1], EAc(sec.b, sec.h), EIr(sec.b, sec.h, 0.35), g))
      mem.push({ g, j, els, L: xb - xa, x0: xa, lev, pt })
    } }
    span(T_ ? "B1" : "B2", T_ ? B1 : B2, zf, "f"); span("RB", RB, ze, "e"); span("TB", TB, 0, "b")
    const F = { kind, k, T: T_, pos, nodes, el, sup, mem, cols, at: T_ ? X[k] : Y[k], bw: T_ ? bX[k] : bY[k] }
    if (T_) F.roof = roofOf(F, nd, add)
    return F
  }
  function roofOf(F, nd, add) {
    const cols = F.cols, near = (a, b) => Math.abs(a - b) < 1e-6
    const ys = []; const push = (y) => { if (!ys.some((v) => near(v, y))) ys.push(y) }
    push(0); push(Ly); push(Ly / 2); if (ov > 0.01) { push(-ov); push(Ly + ov) }
    posts.forEach((j) => push(Y[j])); ys.sort((a, b) => a - b)
    const EA = E_STEEL * rp.A / 1000, EI = E_STEEL * rp.Ix * 1e-9, hinge = s.conn === "pin"
    const kN = ys.map((y) => (near(y, 0) ? cols[0].e : near(y, Ly) ? cols[ny].e : nd(y, zr(y) + dT)))
    const rkey = (n) => (hinge && n === cols[0].e ? "reL" : hinge && n === cols[ny].e ? "reR" : undefined)
    const segs = []
    for (let q = 0; q < ys.length - 1; q++) {
      const ya = ys[q], yb = ys[q + 1], len = Math.hypot(yb - ya, zr(yb) - zr(ya)), n = Math.max(2, Math.min(8, Math.ceil(len / 0.6))), ids = [kN[q]], els = []
      for (let t = 1; t < n; t++) { const y = ya + (yb - ya) * t / n; ids.push(nd(y, zr(y) + dT)) }
      ids.push(kN[q + 1])
      const ovh = ya < -1e-9 || yb > Ly + 1e-9
      for (let t = 0; t < n; t++) els.push(add(ids[t], ids[t + 1], EA, EI, ovh ? "ovh" : "raf", { ri: rkey(ids[t]), rj: rkey(ids[t + 1]) }))
      segs.push({ ya, yb, els, ids, ovh })
    }
    const sup = [0, Ly, ...posts.map((j) => Y[j])].sort((a, b) => a - b), bnd = [...(ov > 0.01 ? [-ov] : []), ...sup, ...(ov > 0.01 ? [Ly + ov] : [])]
    for (let q = 0; q < bnd.length - 1; q++) {
      const a = bnd[q], b = bnd[q + 1], sg = segs.filter((g) => g.ya >= a - 1e-9 && g.yb <= b + 1e-9), els = sg.flatMap((g) => g.els)
      const len = sg.reduce((acc, g) => acc + Math.hypot(g.yb - g.ya, zr(g.yb) - zr(g.ya)), 0), cant = a < -1e-9 || b > Ly + 1e-9
      F.mem.push({ g: cant ? "ovh" : "raf", els, L: len, ya: a, yb: b, cant, n0: sg[0].ids[0], n1: sg[sg.length - 1].ids[sg[sg.length - 1].ids.length - 1], tipLeft: cant && a < 0 })
    }
    const EAp = E_STEEL * kp.A / 1000, EIp = E_STEEL * kp.Ix * 1e-9
    posts.forEach((j) => { const top = kN[ys.findIndex((y) => near(y, Y[j]))], e = add(cols[j].e, top, EAp, EIp, "post", { ri: "pb" + j, rj: "pt" + j }); F.mem.push({ g: "post", j, els: [e], L: zr(Y[j]) - hE }) })
    return { ys, segs, kN }
  }
  const TF = X.map((_, k) => frame("T", k)), LF = Y.map((_, k) => frame("Lg", k)), FR = [...TF, ...LF]
  FR.forEach((F) => { F.geo = F.el.map((e) => { const a = F.nodes[e.i], b = F.nodes[e.j], l = Math.hypot(b.x - a.x, b.z - a.z); return { l, c: (b.x - a.x) / l, s: (b.z - a.z) / l } }) })

  // ================================================================ beban per kasus
  const mk = (F) => ({ n: new Float64Array(F.nodes.length * 3), w: new Array(F.el.length).fill(null), any: false })
  FR.forEach((F) => { F.cases = Object.fromEntries([...KEYS, ...LK].map((k) => [k, mk(F)])) })
  const addN = (Cs, node, fx, fz) => { Cs.n[3 * node] += fx; Cs.n[3 * node + 1] += fz; Cs.any = true }
  const addW = (Cs, q, wx, wz) => { const w = Cs.w[q] || (Cs.w[q] = [0, 0]); w[0] += wx; w[1] += wz; Cs.any = true }
  const midX = (F, q) => (F.nodes[F.el[q].i].x + F.nodes[F.el[q].j].x) / 2
  const sideOf = (F) => (F.T ? (F.k === 0 ? "W" : "E") : (F.k === 0 ? "S" : "N"))
  for (const F of FR) {
    const D = F.cases.D, edge = F.k === 0 || F.k === (F.T ? nx : ny), oSp = F.T ? sx : sy, pSp = F.T ? sy : sx
    // pelat → balok lantai (garis leleh 45°): w(t) = q·min(t, ℓ − t, a/2) dari panel di kedua sisi
    F.mem.filter((m) => m.g === "B1" || m.g === "B2").forEach((m) => {
      const sides = []
      if (F.k > 0) sides.push({ a: oSp[F.k - 1], p: F.T ? (F.k - 1) * ny + m.j : m.j * ny + (F.k - 1) })
      if (F.k < oSp.length) sides.push({ a: oSp[F.k], p: F.T ? F.k * ny + m.j : m.j * ny + F.k })
      for (const q of m.els) {
        const ls = pSp[m.j], ta = Math.min(F.nodes[F.el[q].i].x, F.nodes[F.el[q].j].x) - m.x0, tb = ta + F.geo[q].l
        // rata-rata ordinat segitiga/trapesium 45° pada panjang elemen (integrasi 12 titik)
        for (const sd of sides) { if (BPL.cellBays.has(sd.p)) continue; let f = 0; for (let k = 0; k < 12; k++) { const t = ta + (tb - ta) * (k + 0.5) / 12; f += Math.min(t, ls - t, sd.a / 2) / 12 } addW(D, q, 0, -qFD * f); addW(F.cases["L" + sd.p], q, 0, -qFL * f) }
        const sec = F.T ? B1 : B2
        addW(D, q, 0, -GC * sec.b * Math.max(sec.h - tS, 0) / 1e6)
        if (edge) addW(D, q, 0, -qWall * Math.max(Hup * m.L - opA(sideOf(F), m.j), 0) / m.L)
      }
    })
    F.mem.filter((m) => m.g === "RB").forEach((m) => m.els.forEach((q) => addW(D, q, 0, -wtRB)))
    F.mem.filter((m) => m.g === "TB").forEach((m) => m.els.forEach((q) => { addW(D, q, 0, -wtTB); if (edge) addW(D, q, 0, -qWall * Math.max(zf - (F.T ? B1.h : B2.h) / 1000, 0)) }))
    if (F.T) {
      // kolom (berat sendiri hanya di rangka melintang supaya tidak dihitung dua kali)
      F.cols.forEach((c) => { const w1 = wC * zf / 2, w2 = wC * (hE - hF) / 2; addN(D, c.b, 0, -w1); addN(D, c.f, 0, -w1 - w2); addN(D, c.e, 0, -w2) })
      const bw = F.bw, Lr = lrF[F.k].Lr
      F.el.forEach((e, q) => {
        if (e.g !== "raf" && e.g !== "ovh") return
        addW(D, q, 0, -(qRD * bw + rp.w))
        const g = F.geo[q]
        if (e.g === "raf") addW(D, q, 0, -s.qCeil * bw * Math.abs(g.c))
        addW(F.cases.Lr, q, 0, -Lr * bw * Math.abs(g.c))
        if (e.g === "post") return
      })
      F.mem.filter((m) => m.g === "post").forEach((m) => { const e = F.el[m.els[0]]; addN(D, e.i, 0, -kp.w * m.L / 2); addN(D, e.j, 0, -kp.w * m.L / 2) })
    }
  }
  // ---- helper: balok induk di tepi panel lantai (l/r = B1 as i / i+1, b/t = B2 as j / j+1) & elemen pada posisi t
  const memAt = (F, span) => F.mem.find((x) => (x.g === "B1" || x.g === "B2") && x.j === span)
  const edgeMem = (i, j, k) => { const F = k === "l" ? TF[i] : k === "r" ? TF[i + 1] : k === "b" ? LF[j] : LF[j + 1], span = k === "l" || k === "r" ? j : i; return { F, m: memAt(F, span), span } }
  const elAt = (F, m, t) => { for (const q of m.els) { const xa = Math.min(F.nodes[F.el[q].i].x, F.nodes[F.el[q].j].x) - m.x0; if (t >= xa - 1e-9 && t <= xa + F.geo[q].l + 1e-9) return q } return m.els[m.els.length - 1] }
  const beamNm = (F, m, span) => `${m.g} ${F.T ? `${L("as", "line")} ${gridN(F.k)} · ${gridL(span)}–${gridL(span + 1)}` : `${L("as", "line")} ${gridL(F.k)} · ${gridN(span)}–${gridN(span + 1)}`}`
  // beban garis pada balok induk dari kumpulan (t, P): dijumlah per elemen lalu dibagi panjang elemen
  const lineToMem = (F, m, list, Cs) => { const sumE = new Map(); for (const [t, P] of list) { const q = elAt(F, m, t); sumE.set(q, (sumE.get(q) || 0) + P) } sumE.forEach((v, q) => addW(Cs, q, 0, -v / F.geo[q].l)) }
  BPL.lines.forEach((q) => { const nb = Math.max(10, Math.round(q.L / 0.1)); q.nb = nb; q.binD = new Float64Array(nb); q.binL = new Float64Array(nb); q.binE = new Float64Array(nb) })
  const binOf = (q, t) => clamp(Math.floor(t / q.L * q.nb), 0, q.nb - 1)
  // ---- panel lantai dengan void / BP: pelat dibagi sel 0,1 m; tiap sel (bukan void) ke tumpuan terdekat (tepi balok induk atau garis BP) — garis leleh 45° panel-anak
  BPL.cellBays.forEach((p) => {
    const i = Math.floor(p / ny), j = p % ny, lx = sx[i], ly = sy[j], nxC = Math.max(8, Math.round(lx / 0.1)), nyC = Math.max(8, Math.round(ly / 0.1)), dA = (lx / nxC) * (ly / nyC)
    const lns = BPL.lines.filter((q) => q.p === p), vos = BPL.voids.filter((v) => v.p === p), acc = { l: [], r: [], b: [], t: [] }
    for (let a = 0; a < nxC; a++) for (let b = 0; b < nyC; b++) {
      const u = (a + 0.5) * lx / nxC, v = (b + 0.5) * ly / nyC, gx = X[i] + u, gy = Y[j] + v, hx = lx / nxC / 2, hy = ly / nyC / 2
      // bagian sel yang bukan void (irisan persegi sel dengan persegi void) → luas pelat tepat
      const fr = 1 - vos.reduce((acc, o) => acc + Math.max(0, Math.min(gx + hx, o.x1) - Math.max(gx - hx, o.x0)) * Math.max(0, Math.min(gy + hy, o.y1) - Math.max(gy - hy, o.y0)), 0) / dA
      if (fr <= 1e-9) continue
      const d = { l: u, r: lx - u, b: v, t: ly - v }
      let k = Object.keys(d).reduce((p0, q0) => (d[q0] < d[p0] - 1e-9 ? q0 : p0)), dm = d[k], bl = null
      for (const q of lns) { const dd = Math.abs((q.dir === "x" ? gy : gx) - q.c); if (dd < dm - 1e-9) { dm = dd; bl = q } }
      if (bl) { const n0 = binOf(bl, (bl.dir === "x" ? gx : gy) - bl.s0); bl.binD[n0] += qFD * dA * fr; bl.binL[n0] += qFL * dA * fr }
      else acc[k].push([k === "l" || k === "r" ? v : u, dA * fr])
    }
    for (const [k, ts] of Object.entries(acc)) {
      if (!ts.length) continue
      const { F, m } = edgeMem(i, j, k)
      lineToMem(F, m, ts.map(([t, A]) => [t, qFD * A]), F.cases.D); lineToMem(F, m, ts.map(([t, A]) => [t, qFL * A]), F.cases["L" + p])
    }
  })
  // ---- peralatan → balok lantai: tiap sel tapak (± 0,1 m) ke tepi panel terdekat (garis leleh 45°), dijumlah per elemen balok sebagai beban garis
  //      panel di atas void: setengah berat ke tiap dudukannya (BP atau balok induk) sebagai beban garis sepanjang panel
  EQ.forEach((e) => {
    e.edge = {}
    if (e.vd && e.sup) {
      e.slab = null
      e.sup.forEach((sp, sI) => {
        const P = e.W / 2, r0 = e.dir === "x" ? e.x0 : e.y0, r1 = e.dir === "x" ? e.x1 : e.y1, nC = Math.max(2, Math.ceil((r1 - r0) / 0.1)), hz = e.dir === "x"
        if (sp.kind === "bp") {
          const q = sp.ln
          for (let c = 0; c < nC; c++) { const n0 = binOf(q, r0 + (c + 0.5) * (r1 - r0) / nC - q.s0); q.binD[n0] += P / nC; q.binE[n0] += P / nC }
          e.edge["bp" + sI] = { P, t0: r0 - q.s0, t1: r1 - q.s0, beam: `${q.id} (${L("balok dudukan", "support beam")})`, bp: q.id, hz, line: q.c, base: q.s0 }
        } else {
          const { F, m, span } = edgeMem(e.i, e.j, sp.side), base = hz ? X[e.i] : Y[e.j]
          lineToMem(F, m, Array.from({ length: nC }, (_, c) => [r0 + (c + 0.5) * (r1 - r0) / nC - base, P / nC]), F.cases.D)
          e.edge[sp.side] = { P, t0: r0 - base, t1: r1 - base, beam: beamNm(F, m, span), hz, line: sp.c, base }
        }
      })
      return
    }
    const nxC = Math.max(2, Math.ceil(e.a / 0.1)), nyC = Math.max(2, Math.ceil(e.b / 0.1)), w = e.W / (nxC * nyC), lx = sx[e.i], ly = sy[e.j]
    const acc = { l: [], r: [], b: [], t: [] }
    for (let a = 0; a < nxC; a++) for (let b = 0; b < nyC; b++) {
      const u = e.x0 - X[e.i] + (a + 0.5) * e.a / nxC, v = e.y0 - Y[e.j] + (b + 0.5) * e.b / nyC
      const d = { l: u, r: lx - u, b: v, t: ly - v }, k = Object.keys(d).reduce((p, q) => (d[q] < d[p] - 1e-9 ? q : p))
      acc[k].push(k === "l" || k === "r" ? v : u)
    }
    for (const [k, ts] of Object.entries(acc)) {
      if (!ts.length) continue
      const { F, m, span } = edgeMem(e.i, e.j, k), hz = k === "b" || k === "t"
      e.edge[k] = { P: ts.length * w, t0: Math.min(...ts), t1: Math.max(...ts), beam: beamNm(F, m, span), hz, line: k === "l" ? X[e.i] : k === "r" ? X[e.i + 1] : k === "b" ? Y[e.j] : Y[e.j + 1], base: hz ? X[e.i] : Y[e.j] }
      lineToMem(F, m, ts.map((t) => [t, w]), F.cases.D)
    }
  })
  // ---- BP → balok induk: reaksi tumpuan sederhana (D: pelat + panel + berat sendiri; L: pola hidup panel lantainya) sebagai beban titik di simpul
  BPL.lines.forEach((q) => {
    const dt = q.L / q.nb
    let D0 = wtBP * q.L / 2, D1 = D0, L0 = 0, L1 = 0
    for (let k = 0; k < q.nb; k++) { const f = (k + 0.5) * dt / q.L; D0 += q.binD[k] * (1 - f); D1 += q.binD[k] * f; L0 += q.binL[k] * (1 - f); L1 += q.binL[k] * f }
    q.R = { D: [D0, D1], L: [L0, L1] }
    const t = q.dir === "x" ? q.c - Y[q.j] : q.c - X[q.i], ends = q.dir === "x" ? [[TF[q.i], q.j], [TF[q.i + 1], q.j]] : [[LF[q.j], q.i], [LF[q.j + 1], q.i]]
    q.sup = ends.map(([F, span], sI) => {
      const m = memAt(F, span), pt = m.pt.reduce((a, u) => (!a || Math.abs(u.t - t) < Math.abs(a.t - t) ? u : a), null)
      addN(F.cases.D, pt.node, 0, -q.R.D[sI]); addN(F.cases["L" + q.p], pt.node, 0, -q.R.L[sI])
      return beamNm(F, m, span)
    })
  })
  // ---- angin: dinding (beban titik di kolom tepi per tributari) & atap (beban garis normal permukaan)
  const gableArea = (y0, y1) => { let a = 0; const n = 24; for (let t = 0; t < n; t++) { const y = y0 + (y1 - y0) * (t + 0.5) / n; a += Math.max(zr(y) - hE, 0) * (y1 - y0) / n } return a }
  const zF = (hF / 2 + hE / 2) / 2, zE = ((hF + hE) / 2 + hE) / 2, aF = hE / 2, aE = (hE - hF) / 2
  const wallLoad = (F, Cs, col, pFn, nOut, gab) => {
    // pFn(z) = tekanan neto (kPa, + menuju permukaan) termasuk tekanan dalam; nOut = normal luar dinding (±1 di sumbu rangka)
    const c = F.cols[col], b = F.bw
    addN(Cs, c.b, -pFn(hF / 4) * b * (hF / 2) * nOut, 0)
    addN(Cs, c.f, -pFn(zF) * b * aF * nOut, 0)
    addN(Cs, c.e, -(pFn(zE) * b * aE + (gab ? gab.p * gab.A : 0)) * nOut, 0)
  }
  const roofLoad = (F, Cs, pTop, pSoffit, inner) => {
    // pTop(y) tekanan neto permukaan atas (kPa, + menuju permukaan) termasuk −pi di dalam gedung; pSoffit(y) tekanan bawah overhang
    F.el.forEach((e, q) => {
      if (e.g !== "raf" && e.g !== "ovh") return
      const y = midX(F, q), left = y < Ly / 2, nY = left ? -sn : sn, nZ = cs, b = F.bw
      const p = e.g === "ovh" ? pTop(y) - pSoffit(y) : pTop(y)
      addW(Cs, q, -p * b * nY, -p * b * nZ)
      if (inner) inner(q, y)
    })
  }
  const GCpiOf = (v) => (v === "a" ? gcpi : v === "b" ? -gcpi : 0)
  for (const key of WK) {
    const [dir, sg, v] = WDEF[key], pi = qh * GCpiOf(v), mn = v === "m"
    for (const F of TF) {
      const Cs = F.cases[key], bw = F.bw
      if (dir === "Y") {
        const jw = sg > 0 ? 0 : ny, jl = sg > 0 ? ny : 0
        if (mn) {
          wallLoad(F, Cs, jw, () => 0.77, -sg)
          F.el.forEach((e, q) => { if (e.g !== "raf") return; const y = midX(F, q), wind = sg > 0 ? y < Ly / 2 : y > Ly / 2; if (wind) addW(Cs, q, 0.38 * bw * Math.abs(F.geo[q].s) * sg, 0) })
          continue
        }
        wallLoad(F, Cs, jw, (z) => qAt(z) * Gf * 0.8 - pi, -sg)
        wallLoad(F, Cs, jl, () => qh * Gf * cpLy - pi, sg)
        const ww = (y) => (sg > 0 ? y < Ly / 2 : y > Ly / 2)
        const cpTop = (y) => (thD < 10 ? cpPar(sg > 0 ? Math.max(y, 0) : Math.max(Ly - y, 0), hMean, hLy, v === "b") : ww(y) ? (v === "a" ? cpW.neg : cpW.pos) : cpLWr)
        roofLoad(F, Cs, (y) => qh * Gf * cpTop(y) - (y >= 0 && y <= Ly ? pi : 0), (y) => (ww(y) ? qAt(hE) * Gf * 0.8 : qh * Gf * cpLy))
      } else {
        if (mn) continue
        // dinding samping (memanjang) Cp −0,7 di kedua sisi; atap sejajar bubungan Cp(x) rata-rata pada lebar tributari rangka
        wallLoad(F, Cs, 0, () => qh * Gf * -0.7 - pi, -1); wallLoad(F, Cs, ny, () => qh * Gf * -0.7 - pi, 1)
        const x0 = Math.max(F.at - (F.k > 0 ? sx[F.k - 1] : 0) / 2, 0), x1 = Math.min(F.at + (F.k < nx ? sx[F.k] : 0) / 2, Lx)
        let cpm = 0; const n = 20; for (let t = 0; t < n; t++) { const x = x0 + (x1 - x0) * (t + 0.5) / n; cpm += cpPar(sg > 0 ? x : Lx - x, hMean, hLx, v === "b") / n }
        roofLoad(F, Cs, (y) => qh * Gf * cpm - (y >= 0 && y <= Ly ? pi : 0), () => qh * Gf * -0.7)
      }
    }
    for (const F of LF) {
      const Cs = F.cases[key], y0 = Math.max(F.at - (F.k > 0 ? sy[F.k - 1] : 0) / 2, 0), y1 = Math.min(F.at + (F.k < ny ? sy[F.k] : 0) / 2, Ly), Ag = gableArea(y0, y1)
      const zg = hE + Ag / Math.max(y1 - y0, 1e-6) / 2
      if (dir === "X") {
        const iw = sg > 0 ? 0 : nx, il = sg > 0 ? nx : 0
        if (mn) { wallLoad(F, Cs, iw, () => 0.77, -sg, { p: 0.77, A: Ag }); continue }
        wallLoad(F, Cs, iw, (z) => qAt(z) * Gf * 0.8 - pi, -sg, { p: qAt(zg) * Gf * 0.8 - pi, A: Ag })
        wallLoad(F, Cs, il, () => qh * Gf * cpLx - pi, sg, { p: qh * Gf * cpLx - pi, A: Ag })
      } else {
        if (mn) continue
        wallLoad(F, Cs, 0, () => qh * Gf * -0.7 - pi, -1, { p: qh * Gf * -0.7 - pi, A: Ag }); wallLoad(F, Cs, nx, () => qh * Gf * -0.7 - pi, 1, { p: qh * Gf * -0.7 - pi, A: Ag })
      }
    }
  }
  // ---- gempa: lantai kaku (torsi tak terduga 5 %), atap/balok ring lentur (tributari)
  const tors = (pos, Lt, d0) => { const c = Lt / 2, sd2 = pos.reduce((a, x) => a + (x - c) ** 2, 0); return (x) => 1 / pos.length + (sd2 > 0 ? 0.05 * Lt * Math.abs(x - c) / sd2 : 0) * d0 }
  const tY = tors(X, Lx, 1), tX = tors(Y, Ly, 1)
  for (const F of FR) {
    const Cs = F.cases[F.T ? "Ey" : "Ex"], ff = F.T ? tY(F.at) : tX(F.at), fe = F.bw / (F.T ? Lx : Ly), bw2 = F.T ? bY : bX, Lt = F.T ? Ly : Lx
    F.cols.forEach((c, j) => { addN(Cs, c.f, FF * ff * bw2[j] / Lt, 0); addN(Cs, c.e, FE * fe * bw2[j] / Lt, 0) })
    F.eqF = FF * ff; F.eqE = FE * fe
  }

  // ================================================================ solusi
  for (const F of FR) {
    F.fr = frame2d(F.nodes, F.el, F.sup); F.res = {}
    for (const [key, Cs] of Object.entries(F.cases)) {
      if (!Cs.any) { F.res[key] = null; continue }
      const fr = F.fr, Fv = new Float64Array(fr.n), feq = []
      F.nodes.forEach((_, i) => { Fv[2 * i] += Cs.n[3 * i]; Fv[2 * i + 1] += Cs.n[3 * i + 1] })
      F.el.forEach((e, q) => {
        const w = Cs.w[q]; if (!w) { feq.push(null); return }
        const { l, c, s: sg } = F.geo[q], p = w[0] * c + w[1] * sg, qq = -w[0] * sg + w[1] * c
        const fl = [p * l / 2, qq * l / 2, qq * l * l / 12, p * l / 2, qq * l / 2, -qq * l * l / 12], g = fr.ed[q]
        Fv[g[0]] += fl[0] * c - fl[1] * sg; Fv[g[1]] += fl[0] * sg + fl[1] * c; Fv[g[2]] += fl[2]
        Fv[g[3]] += fl[3] * c - fl[4] * sg; Fv[g[4]] += fl[3] * sg + fl[4] * c; Fv[g[5]] += fl[5]
        feq.push({ p, q: qq, fl })
      })
      const { d, ef } = fr.solve(Fv)
      F.res[key] = { d, fe: ef.map((f, q) => (feq[q] ? f.map((v, t) => v - feq[q].fl[t]) : f)), pq: feq.map((x) => (x ? [x.p, x.q] : [0, 0])) }
    }
  }
  const Z3 = [0, 0, 0]
  const fAt = (F, key, q, x) => { const r = F.res[key]; if (!r) return Z3; const f = r.fe[q], [p, w] = r.pq[q]; return [f[0] + p * x, f[1] + w * x, -f[2] + f[1] * x + w * x * x / 2] }
  const stA = (F, q, x) => ({ A: KEYS.map((k) => fAt(F, k, q, x)), LA: LK.map((k) => fAt(F, k, q, x)) })
  const dispX = (F, key, node) => (F.res[key] ? F.res[key].d[2 * node] : 0), dispZ = (F, key, node) => (F.res[key] ? F.res[key].d[2 * node + 1] : 0)
  // ---- reaksi dasar kolom → vektor kasus [P, Vx, Vy, Mx, My] per kolom (konvensi modul pondasi)
  const react = (F, key, node) => {
    const r = F.res[key]; if (!r) return { P: 0, H: 0, M: 0 }
    let Rx = 0, Rz = 0, Rm = 0
    F.el.forEach((e, q) => {
      const end = e.i === node ? 0 : e.j === node ? 3 : -1; if (end < 0) return
      const f = r.fe[q], { c, s: sg } = F.geo[q]
      Rx += f[end] * c - f[end + 1] * sg; Rz += f[end] * sg + f[end + 1] * c; Rm += f[end + 2]
    })
    const Cs = F.cases[key]; Rx -= Cs.n[3 * node]; Rz -= Cs.n[3 * node + 1]
    return { P: Rz, H: -Rx, M: Rm }
  }
  const cases = {}
  for (const key of [...KEYS, "L"]) {
    const v = new Array(5 * nCol).fill(0)
    for (const F of FR) F.cols.forEach((c, j) => {
      const ks = key === "L" ? LK : [key], ci = F.T ? cIdx(F.k, j) : cIdx(j, F.k)
      for (const kk of ks) { const R = react(F, kk, c.b); v[5 * ci] += R.P; if (F.T) { v[5 * ci + 2] += R.H; v[5 * ci + 3] += R.M } else { v[5 * ci + 1] += R.H; v[5 * ci + 4] += R.M } }
    })
    cases[key] = v
  }
  // ---- kombinasi
  const tpls = bldTpls(fL)
  const combos = expandBld(tpls, WK, { SDS, rho, ortho, enabled: ctx.cmbOpts && ctx.cmbOpts.enabled, factors: ctx.cmbOpts && ctx.cmbOpts.factors })
  combos.forEach((c) => {
    c.ti = Object.entries(c.w).filter(([k, f]) => f && k in KI).map(([k, f]) => [KI[k], f])
    c.lat = c.ti.filter(([ki]) => /^[WE]/.test(KEYS[ki])); c.grv = c.ti.filter(([ki]) => !/^[WE]/.test(KEYS[ki]))
    c.vec = new Array(5 * nCol).fill(0)
    for (const [k, f] of Object.entries(c.w)) if (f && cases[k]) for (let i = 0; i < c.vec.length; i++) c.vec[i] += f * cases[k][i]
    if (c.wL) for (let i = 0; i < c.vec.length; i++) c.vec[i] += c.wL * cases.L[i]
  })
  const CU = combos.filter((c) => c.kind === "LRFD"), CA = combos.filter((c) => c.kind === "ASD")
  // nilai kombinasi pada stasiun: comp 0 N, 1 V, 2 M; mode 0 penuh, +1 / −1 pola hidup lantai (jumlah kontribusi bertanda sama)
  const comb = (cb, S, comp, mode = 0, ds = 1) => {
    let v = 0
    for (const [ki, f] of cb.grv) v += f * S.A[ki][comp]
    for (const [ki, f] of cb.lat) v += f * ds * S.A[ki][comp]
    if (cb.wL) { let t = 0; for (const a of S.LA) { const x = a[comp]; t += mode > 0 ? Math.max(x, 0) : mode < 0 ? Math.min(x, 0) : x } v += cb.wL * t }
    return v
  }

  // ================================================================ PELAT LANTAI (beda hingga, beban berpola: jepit D + L/2 & sendi ±L/2)
  const quD = 1.2 * qFD, quL = 1.6 * qFL
  const SSSS = { l: "S", r: "S", b: "S", t: "S" }
  const PAN = panels.map(({ i, j }, p) => {
    const lx = sx[i], ly = sy[j], ed = { l: i === 0 ? "S" : "C", r: i === nx - 1 ? "S" : "C", b: j === 0 ? "S" : "C", t: j === ny - 1 ? "S" : "C" }
    const P1 = plate(lx, ly, ed), P0 = plate(lx, ly, SSSS), qa = quD + quL / 2, qb = quL / 2, qt = quD + quL
    // peralatan: beban tapak (beda hingga, 16 × 16) — lapangan: rata-rata tepi aktual & sendi (panel tetangga tanpa alat); tumpuan: tepi aktual
    const ex = { mxP: 0, myP: 0, mxN: 0, myN: 0 }
    for (const e of EQ.filter((x) => x.p === p && !(x.vd && x.sup))) {
      const pt = { x0: e.x0 - X[i], x1: e.x1 - X[i], y0: e.y0 - Y[j], y1: e.y1 - Y[j] }, Q1 = plate(lx, ly, ed, 0.2, 16, pt), Q0 = plate(lx, ly, SSSS, 0.2, 16, pt)
      const q1 = 1.2 * e.W / (Q1.nIn * Q1.cell), q0 = 1.2 * e.W / (Q0.nIn * Q0.cell)
      e.slab = { mxP: 0.5 * (q1 * Q1.mx + q0 * Q0.mx), myP: 0.5 * (q1 * Q1.my + q0 * Q0.my), mxN: q1 * Math.min(Q1.mxL, Q1.mxR), myN: q1 * Math.min(Q1.myB, Q1.myT) }
      ex.mxP += e.slab.mxP; ex.myP += e.slab.myP; ex.mxN += e.slab.mxN; ex.myN += e.slab.myN
    }
    return { i, j, lx, ly, ed, mxP: qa * P1.mx + qb * P0.mx + ex.mxP, myP: qa * P1.my + qb * P0.my + ex.myP, mxN: qt * Math.min(P1.mxL, P1.mxR) + ex.mxN, myN: qt * Math.min(P1.myB, P1.myT) + ex.myN,
      ext: { x: (i === 0 || i === nx - 1), y: (j === 0 || j === ny - 1) }, w: P1.w, eqW: eqW[p], ex }
  })
  const dbS = s.dbS, tsm = tS, outerX = Math.max(...PAN.map((p) => p.mxP)) >= Math.max(...PAN.map((p) => p.myP))
  const dOut = tsm - s.cvS - dbS / 2, dIn = dOut - dbS, dTop = tsm - s.cvT - dbS / 2 - dbS / 2
  const AsMinS = rhoTS(fy) * 1000 * tsm, smaxS = Math.min(2 * tsm, 450)
  const slabDir = (ax) => {
    const dP = (ax === "x") === outerX ? dOut : dIn, mP = Math.max(...PAN.map((p) => (ax === "x" ? p.mxP : p.myP)))
    const mN = Math.max(0, ...PAN.map((p) => -(ax === "x" ? p.mxN : p.myN))), mE = mP / 3
    const des = (Mu, d) => { const r = asFlex(Mu, 1000, d, fc, fy), b = pickBars(Math.max(r.As || 0, AsMinS), smaxS, dbS); return { Mu, d, req: r.As, b, phiMn: phiMn(b.As, 1000, d, fc, fy), et: b.As > 0 ? etOf(b.As, 1000, d, fc, fy) : 1 } }
    return { ax, pos: des(mP, dP), neg: des(mN, dTop), ext: des(mE, dTop) }
  }
  const SX = slabDir("x"), SY = slabDir("y")
  const gS = L("Pelat lantai dua arah (LRFD)", "Two-way floor slab (LRFD)")
  for (const D of [SX, SY]) {
    const A = D.ax.toUpperCase()
    checks.push(chk(gS, L(`Lentur lapangan arah ${A}: Mu+ ≤ φMn (${D.pos.b.txt})`, `Midspan flexure ${A}: Mu+ ≤ φMn (${D.pos.b.txt})`), "SNI 2847 §8.5, §22.3", D.pos.Mu, D.pos.phiMn, "Mm", { note: "U2 · " + L("pola hidup", "live pattern"), d: 2 }))
    if (D.neg.Mu > 0) checks.push(chk(gS, L(`Lentur tumpuan menerus arah ${A}: |Mu−| ≤ φMn (atas ${D.neg.b.txt})`, `Continuous support flexure ${A}: |Mu−| ≤ φMn (top ${D.neg.b.txt})`), "SNI 2847 §8.5", D.neg.Mu, D.neg.phiMn, "Mm", { note: "U2", d: 2 }))
    checks.push(chk(gS, L(`Tulangan atas tepi luar arah ${A} (M = M+/3, balok tepi monolit): φMn (${D.ext.b.txt})`, `Top bars at exterior edge ${A} (M = M+/3, monolithic edge beam): φMn (${D.ext.b.txt})`), "SNI 2847 §8.10.4 / §8.7", D.ext.Mu, D.ext.phiMn, "Mm", { note: "U2", d: 2 }))
  }
  checks.push(chk(gS, L(`As,min pelat = 0,0018·b·h = ${nf(AsMinS, 0)} mm²/m (pakai tebal h, bukan d)`, `Slab As,min = 0.0018·b·h = ${nf(AsMinS, 0)} mm²/m (uses thickness h, not d)`), "SNI 2847 §8.6.1.1 / §24.4.3.2", Math.min(SX.pos.b.As, SY.pos.b.As), AsMinS, "mm²/m", { mode: "ge", d: 0 }))
  checks.push(chk(gS, L("Jarak tulangan pelat ≤ min(2h; 450 mm)", "Slab bar spacing ≤ min(2h; 450 mm)"), "SNI 2847 §8.7.2.2", Math.max(SX.pos.b.s, SY.pos.b.s, SX.neg.b.s, SY.neg.b.s), smaxS, "mm", { d: 0 }))
  const lS = Math.min(...PAN.map((p) => Math.min(p.lx, p.ly))), lSmax = Math.max(...PAN.map((p) => Math.min(p.lx, p.ly)))
  // geser satu arah: merata (bentang pendek terbesar) atau merata panel + beban alat yang jatuh ke satu tepi dibagi lebar (rentang tapak + 2d)
  const VuEq = Math.max(0, ...EQ.filter((e) => !(e.vd && e.sup)).flatMap((e) => Object.values(e.edge || {}).map((g) => (quD + quL) * Math.min(sx[e.i], sy[e.j]) / 2 + 1.2 * g.P / (g.t1 - g.t0 + 0.1 + 2 * dIn / 1000))))
  const VuS = Math.max((quD + quL) * lSmax / 2, VuEq), phiVcS = 0.75 * vcOne(fc, 1, SX.pos.b.As / (1000 * dIn), dIn) * dIn
  checks.push(chk(gS, L("Geser satu arah pelat di muka balok", "Slab one-way shear at beam face"), "SNI 2847 §22.5", VuS, phiVcS, "W", { note: "U2", d: 1 }))
  // tebal minimum §8.3.1.2 (αfm dari balok persegi — konservatif)
  const Is = (l2) => l2 * 1000 * tsm ** 3 / 12, Ib = (b) => b.b * b.h ** 3 / 12
  const thk = PAN.map((p) => {
    const aX = Ib(B2) / Is(p.lx), aY = Ib(B1) / Is(p.ly), afm = (2 * aX + 2 * aY) / 4
    const lnL = Math.max(p.lx - B1.b / 1000, p.ly - B2.b / 1000), lnS = Math.min(p.lx - B1.b / 1000, p.ly - B2.b / 1000), beta = lnL / lnS
    let h = afm <= 0.2 ? lnL * 1000 / 30 : afm <= 2 ? Math.max(lnL * 1000 * (0.8 + fy / 1400) / (36 + 5 * beta * (afm - 0.2)), 125) : Math.max(lnL * 1000 * (0.8 + fy / 1400) / (36 + 9 * beta), 90)
    const extEdge = p.ext.x || p.ext.y, aEdge = Math.min(aX, aY)
    if (extEdge && aEdge < 0.8) h *= 1.1
    return { p, afm, beta, lnL, h, aEdge }
  })
  const tk = thk.reduce((a, b) => (b.h > a.h ? b : a))
  checks.push(chk(gS, L(`Tebal pelat h ≥ h min (αfm ${nf(tk.afm, 2)}, β ${nf(tk.beta, 2)}, ℓn ${nf(tk.lnL, 2)} m)`, `Slab thickness h ≥ h min (αfm ${nf(tk.afm, 2)}, β ${nf(tk.beta, 2)}, ℓn ${nf(tk.lnL, 2)} m)`), "SNI 2847 §8.3.1.2", tsm, tk.h, "mm", { mode: "ge", d: 0 }))

  // ================================================================ BALOK BETON (SRPMK: B1, B2, balok ring; sloof)
  const BAR_OK = BARS.filter((d) => d <= 25)
  const fitBars = (As, b, db0, ds) => {
    for (const db of BAR_OK.filter((x) => x >= db0)) {
      const n = Math.max(2, Math.ceil(As / barA(db) - 1e-9)), cl = (b - 2 * cov - 2 * ds - n * db) / (n - 1)
      if (cl >= Math.max(25, db) - 1e-9) return { n, db, As: n * barA(db), cl, fit: true }
    }
    const db = db0, n = Math.max(2, Math.ceil(As / barA(db) - 1e-9))
    return { n, db, As: n * barA(db), cl: (b - 2 * cov - 2 * ds - n * db) / (n - 1), fit: false }
  }
  const locate = (F, m, x) => { let acc = 0; for (const q of m.els) { const l = F.geo[q].l; if (x <= acc + l + 1e-9) return [q, Math.max(x - acc, 0)]; acc += l } const q = m.els[m.els.length - 1]; return [q, F.geo[q].l] }
  const memName = (F, m) => (F.T ? `${L("as", "line")} ${gridN(F.k)} · ${gridL(m.j)}–${gridL(m.j + 1)}` : `${L("as", "line")} ${gridL(F.k)} · ${gridN(m.j)}–${gridN(m.j + 1)}`)
  const PuMaxCol = { v: 0 }
  function beamEnv(F, m, face) {
    const fa = Math.min(face, m.L / 2 - 0.05), xs = []
    let x0 = 0; for (const q of m.els) { const l = F.geo[q].l; xs.push(x0, x0 + l / 2); x0 += l }
    xs.push(m.L, fa, m.L - fa)
    const st = xs.map((x) => { const [q, xl] = locate(F, m, x); return { x, ...stA(F, q, xl) } })
    const E = { Mpos: { v: 0 }, MnegL: { v: 0 }, MnegR: { v: 0 }, MposF: { v: 0 }, Vu: { v: 0 }, fa }
    const upd = (o, v, c, x, cmp) => { if (cmp(v, o.v)) { o.v = v; o.c = c; o.x = x } }
    for (const S of st) {
      const inSpan = S.x >= fa - 1e-6 && S.x <= m.L - fa + 1e-6, atL = Math.abs(S.x - fa) < 1e-6, atR = Math.abs(S.x - (m.L - fa)) < 1e-6
      if (!inSpan) continue
      for (const cb of CU) {
        const Mx = comb(cb, S, 2, 1), Mn = comb(cb, S, 2, -1)
        upd(E.Mpos, Mx, cb.id, S.x, (a, b) => a > b)
        if (atL) { upd(E.MnegL, Mn, cb.id, S.x, (a, b) => a < b); upd(E.MposF, Mx, cb.id, S.x, (a, b) => a > b) }
        if (atR) { upd(E.MnegR, Mn, cb.id, S.x, (a, b) => a < b); upd(E.MposF, Mx, cb.id, S.x, (a, b) => a > b) }
        if (atL || atR) { const v = Math.max(Math.abs(comb(cb, S, 1, 1)), Math.abs(comb(cb, S, 1, -1))); upd(E.Vu, v, cb.id, S.x, (a, b) => a > b) }
      }
    }
    // gravitasi untuk Ve (SRPMK): (1,2 + 0,2SDS)D + fL·L pada muka; layan D dan L di tengah & muka
    const g = (S, comp) => (1.2 + 0.2 * SDS) * S.A[KI.D][comp] + fL * S.LA.reduce((a, v) => a + v[comp], 0)
    const sL = st.find((S) => Math.abs(S.x - fa) < 1e-6), sR = st.find((S) => Math.abs(S.x - (m.L - fa)) < 1e-6)
    const [qm, xm] = locate(F, m, m.L / 2), sm = stA(F, qm, xm)
    E.Vg = Math.max(Math.abs(g(sL, 1)), Math.abs(g(sR, 1)))
    E.svc = { D: [sL.A[KI.D][2], sm.A[KI.D][2], sR.A[KI.D][2]], L: [sL, sm, sR].map((S) => S.LA.reduce((a, v) => a + v[2], 0)) }
    return E
  }
  function designBeam(nm, sec, E, o) {
    const b = sec.b, h = sec.h, ds0 = o.ds, db0 = o.db, ln = Math.max(o.L - 2 * E.fa, 0.5), res = { nm, sec, E, o, ln }
    const dOf = (db, ds) => h - cov - ds - db / 2
    let d = dOf(db0, ds0), Al = 0, tor = null
    // torsi kompatibilitas (balok tepi lantai): Tu = min(Tu hitung; φTcr), SNI 2847 §22.7.3.2
    if (o.Tu > 0) {
      const Acp = b * h, pcp = 2 * (b + h), x1 = b - 2 * cov - ds0, y1 = h - 2 * cov - ds0, Aoh = x1 * y1, ph = 2 * (x1 + y1), Ao = 0.85 * Aoh
      const phiTth = 0.75 * 0.083 * sqfc(fc) * Acp ** 2 / pcp / 1e6, phiTcr = 4 * phiTth, Tu = Math.min(o.Tu, phiTcr)
      tor = { Acp, pcp, Aoh, ph, Ao, phiTth, phiTcr, Tcalc: o.Tu, Tu, need: Tu > phiTth }
      if (tor.need) {
        tor.Ats = Tu * 1e6 / (0.75 * 2 * Ao * fyt)
        const AlMin = 0.42 * sqfc(fc) * Acp / fy - Math.max(tor.Ats, 0.175 * b / fyt) * ph * fyt / fy
        Al = Math.max(tor.Ats * ph * fyt / fy, AlMin, 0); tor.Al = Al
        const nSide = Math.max(1, Math.ceil((h - 2 * cov - 2 * ds0) / 300) - 1), dbs = Math.max(12, Math.min(16, db0)), sideA = Math.max(Al / 2, 0) / 2
        tor.side = { n: Math.max(nSide, Math.ceil(sideA / barA(dbs) - 1e-9)), db: dbs }
      }
    }
    const Mneg = Math.max(-E.MnegL.v, -E.MnegR.v, 0), MposF = Math.max(E.MposF.v, 0), Mpos = Math.max(E.Mpos.v, 0)
    const AsMin = Math.max(0.25 * sqfc(fc), 1.4) / fy * b * d
    const tieA = o.tie ? o.tie * 1000 / (2 * 0.9 * fy) : 0
    const reqT = asFlex(Mneg, b, d, fc, fy), top = fitBars(Math.max(reqT.As || 1e9, AsMin) + Al / 4 + tieA, b, db0, ds0)
    const reqB = asFlex(Math.max(Mpos, MposF), b, d, fc, fy)
    let AsB = Math.max(reqB.As || 1e9, AsMin) + Al / 4 + tieA
    if (o.smf) AsB = Math.max(AsB, 0.5 * top.As)
    const bot = fitBars(AsB, b, db0, ds0)
    const dT = dOf(top.db, ds0), dB = dOf(bot.db, ds0)
    Object.assign(res, { d, AsMin, top, bot, dT, dB, Mneg, Mpos, MposF, tor, reqT, reqB,
      phiMnT: phiMn(top.As, b, dT, fc, fy), phiMnB: phiMn(bot.As, b, dB, fc, fy), MnT: phiMn(top.As, b, dT, fc, fy) / 0.9, MnB: phiMn(bot.As, b, dB, fc, fy) / 0.9,
      etT: etOf(top.As, b, dT, fc, fy), etB: etOf(bot.As, b, dB, fc, fy), rho: Math.max(top.As / (b * dT), bot.As / (b * dB)) })
    // geser: SRPMK Ve = (Mpr+ + Mpr−)/ℓn + Vg (§18.6.5.1), Vc = 0 di daerah sendi plastis bila geser gempa ≥ ½Ve (§18.6.5.2)
    const VcF = 0.17 * sqfc(fc) * b * d / 1000
    let Ve = E.Vu.v, Vc0 = VcF, Ve_cap = 0
    if (o.smf) {
      const Mpr = mprOf(top.As, b, dT, fc, fy) + mprOf(bot.As, b, dB, fc, fy)
      Ve_cap = Mpr / ln + E.Vg; Ve = Math.max(Ve_cap, E.Vu.v); Vc0 = Mpr / ln >= 0.5 * Ve ? 0 : VcF
      Object.assign(res, { Mpr, Ve_cap })
    }
    const Ats2 = tor && tor.need ? 2 * tor.Ats : 0
    let pick = null
    stp: for (const ds of [ds0, 13, 16].filter((v, i, a) => v >= ds0 && a.indexOf(v) === i)) for (const nl of [2, 3, 4]) {
      if (nl > 2 && b < 250) continue
      const Av = nl * barA(ds), dd = dOf(Math.max(top.db, bot.db), ds)
      const avsH = Math.max((Ve / 0.75 - Vc0) * 1000 / (fyt * dd), 0) + Ats2, avsO = Math.max((E.Vu.v / 0.75 - VcF) * 1000 / (fyt * dd), Math.max(0.062 * sqfc(fc), 0.35) * b / fyt) + Ats2
      const sH0 = o.smf ? Math.min(dd / 4, 6 * Math.min(top.db, bot.db), 150) : Math.min(dd / 2, 600, o.tie ? Math.min(b / 2, 300) : 600)
      const sO0 = Math.min(dd / 2, o.tie ? Math.min(b / 2, 300) : 600, tor && tor.need ? Math.min(tor.ph / 8, 300) : 1e9)
      const sH = fl25(Math.min(Av / Math.max(avsH, 1e-9), sH0)), sO = fl25(Math.min(Av / Math.max(avsO, 1e-9), sO0))
      if (sH >= 75 || (ds === 16 && nl === 4)) { pick = { ds, nl, Av, sH, sO, sH0, sO0, avsH, avsO, d: dd }; break stp }
    }
    const Vs = pick.Av * fyt * pick.d / Math.max(pick.sH, 1) / 1000, VsMax = 0.66 * sqfc(fc) * b * pick.d / 1000
    Object.assign(res, { Ve, Vc0, VcF, st: pick, Vs, VsMax, phiVn: 0.75 * (Vc0 + Math.min(Vs, VsMax)) })
    if (tor && tor.need) {
      const v1 = E.Vu.v * 1000 / (b * pick.d), v2 = tor.Tu * 1e6 * tor.ph / (1.7 * tor.Aoh ** 2)
      tor.vComb = Math.hypot(v1, v2); tor.vLim = 0.75 * (0.17 * sqfc(fc) + 0.66 * sqfc(fc))
    }
    // lendutan layan (lantai): Δ = 5ℓ²/(48EcIe)·(Mm + 0,1(Ma + Mb)); Ie ACI 318-19 (Bischoff) / 318-14 (Branson)
    if (o.defl) {
      const EcM = 4700 * Math.sqrt(fc), n = ES / EcM, Ig = b * h ** 3 / 12, Mcr = 0.62 * sqfc(fc) * Ig / (h / 2) / 1e6
      const nA = n * bot.As, xk = (-nA + Math.sqrt(nA * nA + 2 * b * nA * dB)) / b, Icr = b * xk ** 3 / 3 + nA * (dB - xk) ** 2
      const Ie = (Ma) => { Ma = Math.abs(Ma); if (Ma <= 1e-9) return Ig; if (CODE.aci === "14") { const r = Math.min(Mcr / Ma, 1) ** 3; return Math.min(Ig, r * Ig + (1 - r) * Icr) } return Ma <= 2 / 3 * Mcr ? Ig : Math.min(Ig, Icr / (1 - (2 / 3 * Mcr / Ma) ** 2 * (1 - Icr / Ig))) }
      const lmm = o.L * 1000, dlt = (Ms, Iee) => 5 * lmm * lmm / (48 * EcM * Iee) * (Ms[1] + 0.1 * (Ms[0] + Ms[2])) * 1e6
      const MD = E.svc.D, MDL = MD.map((v, i) => v + E.svc.L[i]), dD = Math.max(dlt(MD, Ie(MD[1])), 0), dDL = Math.max(dlt(MDL, Ie(MDL[1])), 0), dL = Math.max(dDL - dD, 0)
      const rp2 = 2 * barA(top.db) / (b * dT), lam = 2 / (1 + 50 * rp2), dLT = lam * dD + dL
      res.defl = { Mcr, Icr, Ig, dD, dDL, dL, lam, dLT, limL: lmm / 360, limLT: lmm / (o.wall ? 480 : 240), wall: o.wall }
    }
    return res
  }
  const AGG = new Map()
  const agg = (c, key) => { const k = key || `${c.grp}|${c.item}`, a = AGG.get(k); if (!a || (isFinite(c.ur) ? c.ur : 99) > (isFinite(a.ur) ? a.ur : 99)) AGG.set(k, c) }
  const beams = []
  const edgeT = (F, m) => {
    // torsi dari momen tepi pelat (M+/3 arah tegak lurus balok) sepanjang balok tepi: Tu = m·ℓn/2
    const ax = m.g === "B1" ? SX : SY
    return ax.ext.Mu * (m.L - (m.g === "B1" ? C.h : C.b) / 1000) / 2
  }
  const slabTopFor = (g) => (g === "B1" ? SY : SX)
  for (const F of FR) for (const m of F.mem) {
    if (!["B1", "B2", "RB", "TB"].includes(m.g)) continue
    const sec = m.g === "B1" ? B1 : m.g === "B2" ? B2 : m.g === "RB" ? RB : TB, face = (F.T ? C.h : C.b) / 2000
    const edge = F.k === 0 || F.k === (F.T ? nx : ny), isFloor = m.g === "B1" || m.g === "B2"
    const E = beamEnv(F, m, face)
    const o = { L: m.L, ds: s.dsB, db: s.dbB, smf: smf && m.g !== "TB", Tu: isFloor && edge ? edgeT(F, m) : 0, defl: isFloor, wall: edge, tie: 0 }
    beams.push({ F, m, sec, E, o, nm: `${m.g} ${memName(F, m)}`, edge, isFloor })
  }
  // gaya ikat sloof: ±0,1·SDS·Pu kolom terbesar (D + L terfaktor) — SNI 2847 §18.13.3.1
  const colPu = (cb) => { let mx = 0; for (let c = 0; c < nCol; c++) mx = Math.max(mx, cb.vec[5 * c]); return mx }
  const PuDL = Math.max(...CU.filter((c) => !c.lat.length).map(colPu), 0), Ttie = sdc >= "D" ? 0.1 * SDS * PuDL : 0
  beams.forEach((x) => { if (x.m.g === "TB") x.o.tie = Ttie; x.r = designBeam(x.nm, x.sec, x.E, x.o) })
  const GBN = () => ({ B1: L("Balok lantai B1 (arah Y)", "Floor beam B1 (Y-dir.)"), B2: L("Balok lantai B2 (arah X)", "Floor beam B2 (X-dir.)"), RB: L("Balok ring (puncak kolom)", "Ring beam (column top)"), TB: L("Sloof / tie beam", "Tie beam") })
  for (const x of beams) {
    const r = x.r, g = `${GBN()[x.m.g]} ${x.sec.b}×${x.sec.h} (LRFD)`, loc = x.nm.replace(/^\S+ /, ""), at = (c) => `${loc} · ${c || ""}`
    agg(chk(g, L(`Lentur tumpuan (atas ${r.top.n}D${r.top.db}): |Mu−| ≤ φMn`, `Support flexure (top ${r.top.n}D${r.top.db}): |Mu−| ≤ φMn`), "SNI 2847 §9.5, §22.3", r.Mneg, r.phiMnT, "M", { note: at(-x.E.MnegL.v > -x.E.MnegR.v ? x.E.MnegL.c : x.E.MnegR.c), d: 1 }), `${g}|flexT`)
    agg(chk(g, L(`Lentur lapangan (bawah ${r.bot.n}D${r.bot.db}): Mu+ ≤ φMn`, `Midspan flexure (bottom ${r.bot.n}D${r.bot.db}): Mu+ ≤ φMn`), "SNI 2847 §9.5, §22.3", Math.max(r.Mpos, r.MposF), r.phiMnB, "M", { note: at(r.MposF > r.Mpos ? x.E.MposF.c : x.E.Mpos.c), d: 1 }), `${g}|flexB`)
    agg(chk(g, L("Regangan tarik εt ≥ 0,004 (komponen lentur)", "Tensile strain εt ≥ 0.004 (flexural member)"), "SNI 2847 §9.3.3.1", Math.min(r.etT, r.etB), 0.004, "", { mode: "ge", d: 4, note: loc }), `${g}|et`)
    agg(chk(g, L("Jarak bersih tulangan satu lapis ≥ maks(25 mm; db)", "Clear bar spacing, one layer ≥ max(25 mm; db)"), "SNI 2847 §25.2.1", Math.min(r.top.cl, r.bot.cl), Math.max(25, r.top.db, r.bot.db), "mm", { mode: "ge", d: 0, note: loc }), `${g}|cl`)
    if (x.o.smf) {
      agg(chk(g, L("ρ ≤ 0,025 (SRPMK)", "ρ ≤ 0.025 (SMF)"), "SNI 2847 §18.6.3.1", r.rho, 0.025, "", { d: 4, note: loc }), `${g}|rho`)
      agg(chk(g, L("Mn+ di muka joint ≥ 0,5·Mn−", "Mn+ at joint face ≥ 0.5·Mn−"), "SNI 2847 §18.6.3.2", r.MnB, 0.5 * r.MnT, "M", { mode: "ge", d: 1, note: loc }), `${g}|mnr`)
      agg(chk(g, L("Lebar balok bw ≥ min(0,3h; 250 mm)", "Beam width bw ≥ min(0.3h; 250 mm)"), "SNI 2847 §18.6.2.1(b)", x.sec.b, Math.min(0.3 * x.sec.h, 250), "mm", { mode: "ge", d: 0 }), `${g}|bw`)
      agg(chk(g, L("Bentang bersih ℓn ≥ 4d", "Clear span ℓn ≥ 4d"), "SNI 2847 §18.6.2.1(a)", r.ln * 1000, 4 * r.d, "mm", { mode: "ge", d: 0, note: loc }), `${g}|ln`)
      agg(chk(g, L(`Geser kapasitas Ve = ΣMpr/ℓn + Vg ≤ φVn (sengkang ${r.st.nl}kaki D${r.st.ds}-${r.st.sH}, Vc ${r.Vc0 > 0 ? "diperhitungkan" : "= 0"})`, `Capacity shear Ve = ΣMpr/ℓn + Vg ≤ φVn (hoops ${r.st.nl}-leg D${r.st.ds}-${r.st.sH}, Vc ${r.Vc0 > 0 ? "included" : "= 0"})`), "SNI 2847 §18.6.5", r.Ve, r.phiVn, "F", { note: loc, d: 1 }), `${g}|ve`)
      agg(chk(g, L("Spasi sengkang di 2h dari muka ≤ min(d/4; 6db; 150 mm)", "Hoop spacing within 2h of face ≤ min(d/4; 6db; 150 mm)"), "SNI 2847 §18.6.4.4", r.st.sH, r.st.sH0, "mm", { d: 0, note: loc }), `${g}|sh`)
    } else {
      agg(chk(g, L(`Geser Vu ≤ φVn (sengkang ${r.st.nl}kaki D${r.st.ds}-${r.st.sO})`, `Shear Vu ≤ φVn (stirrups ${r.st.nl}-leg D${r.st.ds}-${r.st.sO})`), "SNI 2847 §22.5", x.E.Vu.v, 0.75 * (r.VcF + r.st.Av * fyt * r.st.d / r.st.sO / 1000), "F", { note: at(x.E.Vu.c), d: 1 }), `${g}|v`)
    }
    agg(chk(g, L("Vs ≤ 0,66√fc'·bw·d (penampang cukup)", "Vs ≤ 0.66√fc'·bw·d (section adequate)"), "SNI 2847 §22.5.1.2", Math.max((r.Ve / 0.75 - r.Vc0), 0), r.VsMax, "F", { d: 1, note: loc }), `${g}|vsmax`)
    if (r.tor) {
      if (r.tor.need) {
        agg(chk(g, L(`Torsi kompatibilitas Tu = min(Tu hitung; φTcr) — tulangan torsi At/s + Al (${nf(r.tor.Al, 0)} mm²)`, `Compatibility torsion Tu = min(Tu calc; φTcr) — torsion steel At/s + Al (${nf(r.tor.Al, 0)} mm²)`), "SNI 2847 §22.7.3.2, §22.7.6", r.tor.Tu, r.tor.phiTcr, "M", { d: 2, note: loc }), `${g}|tor`)
        agg(chk(g, L("Penampang geser + torsi √(v² + vt²) ≤ φ(vc + 0,66√fc')", "Shear + torsion section √(v² + vt²) ≤ φ(vc + 0.66√fc')"), "SNI 2847 §22.7.7.1", r.tor.vComb, r.tor.vLim, "MPa", { d: 3, note: loc }), `${g}|torsec`)
      } else agg(chk(g, L("Torsi Tu ≤ φTth — boleh diabaikan", "Torsion Tu ≤ φTth — may be neglected"), "SNI 2847 §22.7.1.1", r.tor.Tu, r.tor.phiTth, "M", { d: 2, note: loc }), `${g}|tor`)
    }
    if (r.defl) {
      agg(chk(g, L("Lendutan seketika beban hidup ≤ ℓ/360", "Immediate live-load deflection ≤ ℓ/360"), "SNI 2847 Tabel 24.2.2", r.defl.dL, r.defl.limL, "mm", { d: 1, note: loc + " · " + L("layan", "service") }), `${g}|dl`)
      agg(chk(g, r.defl.wall ? L("Lendutan jangka panjang ≤ ℓ/480 (menumpu dinding bata/AAC)", "Long-term deflection ≤ ℓ/480 (supports masonry/AAC wall)") : L("Lendutan jangka panjang ≤ ℓ/240", "Long-term deflection ≤ ℓ/240"), "SNI 2847 Tabel 24.2.2, §24.2.4", r.defl.dLT, r.defl.limLT, "mm", { d: 1, note: loc + " · " + L("layan", "service") }), `${g}|dlt${r.defl.wall ? "w" : ""}`)
    }
    if (x.m.g === "TB") {
      const lnT = r.ln * 1000
      agg(chk(g, L("Dimensi sloof terkecil ≥ min(ℓn/20; 450 mm)", "Smallest tie-beam dimension ≥ min(ℓn/20; 450 mm)"), "SNI 2847 §18.13.3.2", Math.min(x.sec.b, x.sec.h), Math.min(lnT / 20, 450), "mm", { mode: "ge", d: 0, note: loc }), `${g}|dim`)
      if (Ttie > 0) {
        const Ag = x.sec.b * x.sec.h, Ast = r.top.As + r.bot.As, phiPn = 0.65 * 0.8 * (0.85 * fc * (Ag - Ast) + fy * Ast) / 1000
        agg(chk(g, L(`Gaya ikat tekan 0,1·SDS·Pu = ${nf(Ttie, 1)} kN ≤ φPn`, `Tie compression 0.1·SDS·Pu = ${nf(Ttie, 1)} kN ≤ φPn`), "SNI 2847 §18.13.3.1", Ttie, phiPn, "F", { d: 1 }), `${g}|tieC`)
      }
    }
  }

  // ================================================================ BALOK DUDUKAN PANEL (BP) — tumpuan sederhana di balok induk, LRFD 1,4D & 1,2D + 1,6L
  // momen tumpuan (jepit sebagian, monolit) diambil Mu+/3 untuk tulangan atas; lendutan: integrasi M·m̄ dengan Ie (Bischoff/Branson)
  const bpDes = BPL.lines.map((q) => {
    const b = BP.b, h = BP.h, Lm = q.L, nb2 = q.nb, dt = Lm / nb2, ts = Array.from({ length: nb2 }, (_, k) => (k + 0.5) * dt)
    const PD = Array.from(q.binD, (v) => v + wtBP * dt), PL = Array.from(q.binL), face = (q.dir === "x" ? B1.b : B2.b) / 2000
    const xs = Array.from({ length: nb2 + 1 }, (_, k) => k * dt)
    const mom = (P) => { const R0 = P.reduce((a, v, k) => a + v * (1 - ts[k] / Lm), 0); return xs.map((x) => { let M = R0 * x; for (let k = 0; k < nb2 && ts[k] < x; k++) M -= P[k] * (x - ts[k]); return M }) }
    const shear = (P) => { const tot = P.reduce((a, v) => a + v, 0), R0 = P.reduce((a, v, k) => a + v * (1 - ts[k] / Lm), 0), R1 = tot - R0
      let vl = R0, vr = R1; for (let k = 0; k < nb2; k++) { if (ts[k] < face) vl -= P[k]; if (ts[k] > Lm - face) vr -= P[k] } return Math.max(Math.abs(vl), Math.abs(vr)) }
    const MD = mom(PD), ML = mom(PL), PU1 = PD.map((v) => 1.4 * v), PU2 = PD.map((v, k) => 1.2 * v + 1.6 * PL[k])
    const MU = MD.map((v, k) => Math.max(1.4 * v, 1.2 * v + 1.6 * ML[k])), Mu = Math.max(...MU), Vu = Math.max(shear(PU1), shear(PU2))
    const kM = MU.indexOf(Mu), gov = 1.4 * MD[kM] >= 1.2 * MD[kM] + 1.6 * ML[kM] ? "1,4D" : "1,2D + 1,6L"
    const ds = 10, d0 = h - cov - ds - 16 / 2, AsMin = Math.max(0.25 * sqfc(fc), 1.4) / fy * b * d0
    const reqB = asFlex(Mu, b, d0, fc, fy), bot = fitBars(Math.max(reqB.As || 1e9, AsMin), b, 13, ds), MnegU = Mu / 3
    const reqT = asFlex(MnegU, b, d0, fc, fy), top = fitBars(Math.max(reqT.As || 1e9, AsMin), b, 13, ds)
    const dB = h - cov - ds - bot.db / 2, dT = h - cov - ds - top.db / 2
    const phiMnB = phiMn(bot.As, b, dB, fc, fy), phiMnT = phiMn(top.As, b, dT, fc, fy), etB = etOf(bot.As, b, dB, fc, fy)
    // geser (§22.5, §9.7.6.2.2): Av/s ≥ (Vu/φ − Vc)/(fyt·d) dan ≥ Av,min/s bila Vu > ½φVc
    const Vc = 0.17 * sqfc(fc) * b * dB / 1000, Vs0 = Math.max(Vu / 0.75 - Vc, 0)
    let st = null
    for (const dv of [10, 13]) {
      const Av = 2 * barA(dv), avs = Math.max(Vs0 * 1000 / (fyt * dB), Vu > 0.5 * 0.75 * Vc ? Math.max(0.062 * sqfc(fc), 0.35) * b / fyt : 0)
      const smax = Vs0 > 0.33 * sqfc(fc) * b * dB / 1000 ? Math.min(dB / 4, 300) : Math.min(dB / 2, 600), sv = fl25(Math.min(avs > 0 ? Av / avs : 1e9, smax))
      st = { ds: dv, Av, avs, smax, s: sv }; if (sv >= 100) break
    }
    const Vs = st.Av * fyt * dB / st.s / 1000, VsMax = 0.66 * sqfc(fc) * b * dB / 1000, phiVn = 0.75 * (Vc + Math.min(Vs, VsMax))
    // lendutan layan di tengah bentang
    const EcM = 4700 * Math.sqrt(fc), nE = ES / EcM, Ig = b * h ** 3 / 12, Mcr = 0.62 * sqfc(fc) * Ig / (h / 2) / 1e6
    const nA = nE * bot.As, xk = (-nA + Math.sqrt(nA * nA + 2 * b * nA * dB)) / b, Icr = b * xk ** 3 / 3 + nA * (dB - xk) ** 2
    const Ie = (Ma) => { Ma = Math.abs(Ma); if (Ma <= 1e-9) return Ig; if (CODE.aci === "14") { const r = Math.min(Mcr / Ma, 1) ** 3; return Math.min(Ig, r * Ig + (1 - r) * Icr) } return Ma <= 2 / 3 * Mcr ? Ig : Math.min(Ig, Icr / (1 - (2 / 3 * Mcr / Ma) ** 2 * (1 - Icr / Ig))) }
    const dlt = (M, I) => { let a = 0; for (let k = 0; k < xs.length; k++) { const w = k === 0 || k === xs.length - 1 ? 0.5 : 1, mb = Math.min(xs[k], Lm - xs[k]) / 2; a += w * M[k] * mb * dt } return a / (EcM * 1000 * I * 1e-12) * 1000 }
    const MDL = MD.map((v, k) => v + ML[k]), MDm = Math.max(...MD), MDLm = Math.max(...MDL)
    const dD = dlt(MD, Ie(MDm)), dDL = dlt(MDL, Ie(MDLm)), dL = Math.max(dDL - dD, 0), lam = 2 / (1 + 50 * top.As / (b * dT)), dLT = lam * dD + dL
    const hmin = Lm * 1000 / 16 * (0.4 + fy / 700)
    const PDt = PD.reduce((a, v) => a + v, 0), PLt = PL.reduce((a, v) => a + v, 0), PEt = q.binE.reduce((a, v) => a + v, 0)
    return { q, id: q.id, b, h, L: Lm, face, Mu, Vu, gov, MDm, MLm: Math.max(...ML), MnegU, d: dB, dT, AsMin, reqB, bot, top, phiMnB, phiMnT, etB, Vc, st, Vs, VsMax, phiVn,
      defl: { Ig, Icr, Mcr, dD, dDL, dL, lam, dLT, limL: Lm * 1000 / 360, limLT: Lm * 1000 / 480 }, hmin, PDt, PLt, PEt, wsw: wtBP, R: q.R, sup: q.sup, Ru: [1.2 * q.R.D[0] + 1.6 * q.R.L[0], 1.2 * q.R.D[1] + 1.6 * q.R.L[1]],
      M: { D: MD, L: ML, U: MU, x: xs } }
  })
  const gBP = L(`Balok dudukan panel BP ${BP.b}×${BP.h} (LRFD)`, `Panel support beam BP ${BP.b}×${BP.h} (LRFD)`)
  for (const r of bpDes) {
    const loc = `${r.id} · ${r.q.at}`
    agg(chk(gBP, L(`Lentur lapangan (bawah ${r.bot.n}D${r.bot.db}): Mu+ ≤ φMn`, `Midspan flexure (bottom ${r.bot.n}D${r.bot.db}): Mu+ ≤ φMn`), "SNI 2847 §9.5, §22.3", r.Mu, r.phiMnB, "M", { note: `${loc} · ${r.gov}`, d: 1 }), `${gBP}|flexB`)
    agg(chk(gBP, L(`Lentur tumpuan monolit (atas ${r.top.n}D${r.top.db}): Mu+/3 ≤ φMn`, `Monolithic support flexure (top ${r.top.n}D${r.top.db}): Mu+/3 ≤ φMn`), "SNI 2847 §9.5, §6.5.2", r.MnegU, r.phiMnT, "M", { note: loc, d: 1 }), `${gBP}|flexT`)
    agg(chk(gBP, L("Regangan tarik εt ≥ 0,004 (komponen lentur)", "Tensile strain εt ≥ 0.004 (flexural member)"), "SNI 2847 §9.3.3.1", r.etB, 0.004, "", { mode: "ge", d: 4, note: loc }), `${gBP}|et`)
    agg(chk(gBP, L("As ≥ As,min = maks(0,25√fc'; 1,4)·b·d/fy", "As ≥ As,min = max(0.25√fc'; 1.4)·b·d/fy"), "SNI 2847 §9.6.1.2", r.bot.As, r.AsMin, "mm²", { mode: "ge", d: 0, note: loc }), `${gBP}|asmin`)
    agg(chk(gBP, L("Jarak bersih tulangan satu lapis ≥ maks(25 mm; db)", "Clear bar spacing, one layer ≥ max(25 mm; db)"), "SNI 2847 §25.2.1", Math.min(r.top.cl, r.bot.cl), Math.max(25, r.top.db, r.bot.db), "mm", { mode: "ge", d: 0, note: loc }), `${gBP}|cl`)
    agg(chk(gBP, L(`Geser di muka balok induk Vu ≤ φVn (sengkang 2kaki D${r.st.ds}-${r.st.s})`, `Shear at main-beam face Vu ≤ φVn (2-leg D${r.st.ds}-${r.st.s} stirrups)`), "SNI 2847 §22.5, §9.7.6.2", r.Vu, r.phiVn, "F", { note: loc, d: 1 }), `${gBP}|v`)
    agg(chk(gBP, L("Spasi sengkang ≤ d/2 (≤ d/4 bila Vs > 0,33√fc'·b·d)", "Stirrup spacing ≤ d/2 (≤ d/4 if Vs > 0.33√fc'·b·d)"), "SNI 2847 §9.7.6.2.2", r.st.s, r.st.smax, "mm", { d: 0, note: loc }), `${gBP}|s`)
    agg(chk(gBP, L("Vs ≤ 0,66√fc'·b·d (penampang cukup)", "Vs ≤ 0.66√fc'·b·d (section adequate)"), "SNI 2847 §22.5.1.2", Math.max(r.Vu / 0.75 - r.Vc, 0), r.VsMax, "F", { d: 1, note: loc }), `${gBP}|vsmax`)
    agg(chk(gBP, L("Lendutan seketika beban hidup ≤ ℓ/360", "Immediate live-load deflection ≤ ℓ/360"), "SNI 2847 Tabel 24.2.2", r.defl.dL, r.defl.limL, "mm", { d: 2, note: loc + " · " + L("layan", "service") }), `${gBP}|dl`)
    agg(chk(gBP, L("Lendutan jangka panjang λΔD + ΔL ≤ ℓ/480 (menumpu panel — pintu & busbar sejajar)", "Long-term deflection λΔD + ΔL ≤ ℓ/480 (supports panels — doors & busbars aligned)"), "SNI 2847 Tabel 24.2.2, §24.2.4", r.defl.dLT, r.defl.limLT, "mm", { d: 2, note: loc + " · " + L("layan", "service") }), `${gBP}|dlt`)
    agg(chk(gBP, L("Tinggi h ≥ ℓ/16·(0,4 + fy/700) (tumpuan sederhana; bila kurang, lendutan dihitung di atas)", "Depth h ≥ ℓ/16·(0.4 + fy/700) (simply supported; if less, deflection is computed above)"), "SNI 2847 Tabel 9.3.1.1", BP.h, r.hmin, "mm", { mode: "ge", d: 0, note: loc, info: BP.h < r.hmin }), `${gBP}|hmin`)
  }
  // ---- void kabel: lebar bersih & tulangan tambahan tepi bukaan (tulangan terputus ditambahkan di sisi bukaan, ½ tiap sisi — SNI 2847 §8.5.4.2)
  const gVO = L("Void kabel di bawah panel (bukaan pelat)", "Cable voids under panels (slab openings)")
  const dbT = Math.max(s.dbS, 13), voDes = BPL.voids.map((v) => {
    const Ax = SX.pos.b.As, Ay = SY.pos.b.As, alongX = v.dir === "x"
    // sisi pendek (ujung void) bebas: tulangan tegak lurus sisi panjang yang terputus sepanjang void → ½ di tiap ujung
    const AsEnd = (alongX ? Ay : Ax) * v.len / 2, nEnd = Math.max(2, Math.ceil(AsEnd / barA(dbT) - 1e-9))
    // sisi panjang yang tidak dibingkai BP (dudukan di balok induk): tulangan sejajar sisi panjang yang terputus selebar void → ½
    const AsSide = (alongX ? Ax : Ay) * v.w / 2, nSide = Math.max(2, Math.ceil(AsSide / barA(dbT) - 1e-9))
    const ld = Math.max(300, Math.ceil(40 * dbT / 50) * 50) / 1000
    return { v, AsEnd, nEnd, AsSide, nSide, db: dbT, ld, Lend: v.w + 2 * ld, Lside: v.len + 2 * ld, free: v.fr.filter((f) => !f).length }
  })
  if (voDes.length) {
    const vmin = voDes.reduce((a, b) => (b.v.w < a.v.w ? b : a))
    checks.push(chk(gVO, L("Lebar bersih void untuk kabel masuk dari bawah ≥ 150 mm", "Clear void width for bottom cable entry ≥ 150 mm"), L("praktik desain (radius tekuk kabel daya)", "design practice (power cable bend radius)"), vmin.v.w * 1000, 150, "mm", { mode: "ge", d: 0, note: `${vmin.v.nm} · ${nf(vmin.v.w * 1000, 0)} × ${nf(vmin.v.len * 1000, 0)} mm` }))
    const te = voDes.reduce((a, b) => (b.AsEnd > a.AsEnd ? b : a))
    checks.push(chk(gVO, L(`Tulangan tambahan ujung void ${te.nEnd}D${te.db} ≥ ½ tulangan pelat terputus`, `Extra bars at void ends ${te.nEnd}D${te.db} ≥ ½ of interrupted slab bars`), "SNI 2847 §8.5.4.2", te.nEnd * barA(te.db), te.AsEnd, "mm²", { mode: "ge", d: 0, note: `${te.v.nm} · ${L("panjang", "length")} ${nf(te.Lend, 2)} m` }))
    const ts2 = voDes.filter((x) => x.free)
    if (ts2.length) { const t2 = ts2.reduce((a, b) => (b.AsSide > a.AsSide ? b : a)); checks.push(chk(gVO, L(`Tulangan tambahan sisi panjang tanpa BP ${t2.nSide}D${t2.db} ≥ ½ tulangan pelat terputus`, `Extra bars along long side without BP ${t2.nSide}D${t2.db} ≥ ½ of interrupted slab bars`), "SNI 2847 §8.5.4.2", t2.nSide * barA(t2.db), t2.AsSide, "mm²", { mode: "ge", d: 0, note: t2.v.nm })) }
    checks.push(chk(gVO, L(`Luas void total ${nf(BPL.Avoid, 2)} m² ≤ 10 % luas lantai (pelat tetap bekerja dua arah)`, `Total void area ${nf(BPL.Avoid, 2)} m² ≤ 10 % of floor area (slab still acts two-way)`), L("praktik desain", "design practice"), BPL.Avoid, 0.1 * Lx * Ly, "m²", { d: 2, info: true }))
  }

  // ================================================================ KOLOM
  const nb = Math.max(4, Math.round(s.nbC)), dbC = s.dbC, poly = rectPoly(C.b, C.h)
  const ccC = cov + s.dsC + dbC / 2, bars = barsRect(C.b, C.h, nb, ccC, barA(dbC)), AstC = nb * barA(dbC), AgC = C.b * C.h, rhoC = AstC / AgC
  const thG = [0, 15, 30, 45, 60, 75, 90].map(rad), curves = thG.map((t) => pmCurve(poly, bars, fc, fy, t, false, 48))
  const mAt = (cv, P) => { for (let k = 1; k < cv.length; k++) { const [m0, p0] = cv[k - 1], [m1, p1] = cv[k]; if ((P - p0) * (P - p1) <= 0 && Math.abs(p1 - p0) > 1e-9) return m0 + (m1 - m0) * (P - p0) / (p1 - p0) } return 0 }
  const phiPmaxC = curves[0][curves[0].length - 1][1], phiPtC = curves[0][0][1]
  const phiMnC = (P, t) => { const u = clamp(t / (Math.PI / 2), 0, 1) * 6, k = Math.min(5, Math.floor(u)), f = u - k; return (1 - f) * mAt(curves[k], P) + f * mAt(curves[k + 1], P) }
  // lapis tulangan untuk lentur sumbu x (tinggi C.h) & y (tinggi C.b)
  const layOf = (ax) => { const mp = new Map(); for (const b of bars) { const yv = Math.round(ax === "x" ? C.h / 2 - b.y : C.b / 2 - b.x); mp.set(yv, (mp.get(yv) || 0) + b.A) } return [...mp].map(([y, A]) => ({ y, A })) }
  const LAYX = layOf("x"), LAYY = layOf("y")
  const MnCol = (ax, P, fyv = fy) => (ax === "x" ? secMn(C.b, C.h, LAYX, fc, fyv, P) : secMn(C.h, C.b, LAYY, fc, fyv, P))
  // indeks stabilitas Q per tingkat & arah (SNI 2847 §6.6.4.4.1), δs = 1/(1 − Q)
  const storyQ = (dir, st) => {
    const Fs = dir === "Y" ? TF : LF, key = dir === "Y" ? "Ey" : "Ex"
    let K = 0
    for (const F of Fs) {
      const Vf = F.cols.reduce((a, c) => a + F.cases[key].n[3 * c.e] + (st === 0 ? F.cases[key].n[3 * c.f] : 0), 0)
      const dr = F.cols.reduce((a, c) => a + (st === 0 ? dispX(F, key, c.f) - dispX(F, key, c.b) : dispX(F, key, c.e) - dispX(F, key, c.f)), 0) / F.cols.length
      if (Math.abs(dr) > 1e-12) K += Vf / dr
    }
    let Pu = 0
    const ucb = { grv: [[KI.D, 1.2 + 0.2 * SDS]], lat: [], wL: fL }
    for (const F of TF) F.mem.filter((m) => m.g === "col" && m.st === st).forEach((m) => { Pu += comb(ucb, stA(F, m.els[0], 0), 0) })
    for (const F of LF) F.mem.filter((m) => m.g === "col" && m.st === st).forEach((m) => { Pu += comb(ucb, stA(F, m.els[0], 0), 0) })
    const lc = st === 0 ? zf : hE - hF, Q = K > 0 ? Pu / (K * lc) : 0
    return { Q, ds: Q <= 0.05 ? 1 : 1 / Math.max(1 - Q, 0.05), Pu, K, lc }
  }
  const QS = { Y: [storyQ("Y", 0), storyQ("Y", 1)], X: [storyQ("X", 0), storyQ("X", 1)] }
  const memCol = (F, j, st) => F.mem.find((m) => m.g === "col" && m.j === j && m.st === st)
  const cols = []
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
    const FT = TF[i], FL = LF[j], res = { i, j, lab: colLab(i, j), ends: [] }
    for (const st of [0, 1]) for (const end of [0, 1]) {
      const mT = memCol(FT, j, st), mL = memCol(FL, i, st), qT = mT.els[0], qL = mL.els[0], xT = end ? FT.geo[qT].l : 0, xL = end ? FL.geo[qL].l : 0
      res.ends.push({ st, end, ST: stA(FT, qT, xT), SL: stA(FL, qL, xL) })
    }
    let w = null, Pmax = -1e9, Pmin = 1e9, PminE = 1e9, PmaxE = -1e9, Vy = 0, Vx = 0
    for (const e of res.ends) {
      const dY = QS.Y[e.st].ds, dX = QS.X[e.st].ds
      for (const cb of CU) {
        const P = comb(cb, e.ST, 0) + comb(cb, e.SL, 0), Mx = comb(cb, e.ST, 2, 0, dY), My = comb(cb, e.SL, 2, 0, dX)
        const Mr = Math.hypot(Mx, My), t = Math.atan2(Math.abs(My), Math.abs(Mx)), cap = P > phiPmaxC || P < phiPtC ? 0 : phiMnC(P, t)
        const ur = cap > 1e-6 ? Mr / cap : Math.max(P / phiPmaxC, 9.99)
        if (!w || ur > w.ur) w = { ur, P, Mx, My, Mr, cap, cb: cb.id, st: e.st, end: e.end }
        Pmax = Math.max(Pmax, P); Pmin = Math.min(Pmin, P)
        if (/^U[78]/.test(cb.base)) { PminE = Math.min(PminE, P); PmaxE = Math.max(PmaxE, P) }
        Vy = Math.max(Vy, Math.abs(comb(cb, e.ST, 1, 0, dY))); Vx = Math.max(Vx, Math.abs(comb(cb, e.SL, 1, 0, dX)))
      }
    }
    Object.assign(res, { w, Pmax, Pmin, PminE: isFinite(PminE) ? PminE : Pmin, PmaxE: isFinite(PmaxE) ? PmaxE : Pmax, Vy, Vx })
    PuMaxCol.v = Math.max(PuMaxCol.v, Pmax)
    cols.push(res)
  }
  // geser kapasitas & pengekangan (SRPMK §18.7.5, §18.7.6)
  const bcX = C.b - 2 * cov, bcY = C.h - 2 * cov, Ach = bcX * bcY, nfX = Math.round(nb / 4) + 1, nfY = nfX
  const hx = Math.max((C.b - 2 * ccC) / (nfX - 1), (C.h - 2 * ccC) / (nfY - 1)), s0 = clamp(100 + (350 - hx) / 3, 100, 150)
  const AshS = (bc) => Math.max(0.3 * (AgC / Ach - 1) * fc / fyt, 0.09 * fc / fyt) * bc
  const storyLu = [zf - Math.max(B1.h, B2.h) / 1000, hE - hF - RB.h / 1000]
  // balok di joint (kolom kuat – balok lemah §18.7.3.2 & batas geser kolom dari kuat joint §18.7.6.1.1)
  const beamAt = (g, F, j) => beams.find((x) => x.F === F && x.m.g === g && x.m.j === j)
  const slabFl = (x) => { const tb = slabTopFor(x.m.g).neg.b, hs = tsm, sw = (x.m.g === "B1" ? Math.min(...sx) : Math.min(...sy)) * 1000 - x.sec.b
    const ov1 = Math.min(8 * hs, sw / 2, x.r.ln * 1000 / 8), ext = x.edge ? Math.min(6 * hs, sw / 2, x.r.ln * 1000 / 12) : 2 * ov1
    return tb.As * ext / 1000 }
  const MnNeg = (x) => phiMn(x.r.top.As + slabFl(x), x.sec.b, x.r.dT, fc, fy) / 0.9
  const mprJ = (c, dir, lev) => {
    const [Fr, g, idx] = dir === "Y" ? [TF[c.i], lev === "f" ? "B1" : "RB", c.j] : [LF[c.j], lev === "f" ? "B2" : "RB", c.i]
    const bl = beamAt(g, Fr, idx - 1), br = beamAt(g, Fr, idx)
    const mp = (x) => [mprOf(x.r.top.As + (lev === "f" ? slabFl(x) : 0), x.sec.b, x.r.dT, fc, fy), mprOf(x.r.bot.As, x.sec.b, x.r.dB, fc, fy)]
    const a = bl ? mp(bl) : null, b = br ? mp(br) : null
    return a && b ? Math.max(a[0] + b[1], a[1] + b[0]) : Math.max(...(a || b || [0, 0]))
  }
  const kLo = 1 / zf, kUp = 1 / (hE - hF), dfLo = kLo / (kLo + kUp), dfUp = kUp / (kLo + kUp)
  const colDes = cols.map((c) => {
    const out = { lab: c.lab, st: [] }
    for (const st of [0, 1]) {
      const lu = Math.max(storyLu[st], 0.3), Ps = [c.PminE, c.PmaxE, 0.5 * (c.PminE + c.PmaxE)]
      const mpr = (ax) => Math.max(...Ps.map((P) => MnCol(ax, P, 1.25 * fy)))
      // Ve = (Mtop + Mbot)/ℓu; M ujung = Mpr kolom, tetapi tidak perlu melebihi bagian kolom dari ΣMpr balok di joint (dibagi menurut kekakuan kolom)
      const ve = (ax, dir, Vu) => {
        const Mc = mpr(ax), Mf = mprJ(c, dir, "f"), Me = mprJ(c, dir, "e")
        const top = st === 0 ? Math.min(Mc, dfLo * Mf) : Math.min(Mc, Me), bot = st === 0 ? (s.base === "pinned" ? 0 : Mc) : Math.min(Mc, dfUp * Mf)
        return { Ve: Math.max((top + bot) / lu, Vu), Mc, top, bot, Vcol: 2 * Mc / lu, lim: top + bot < 2 * Mc - 1e-6 }
      }
      const eY = ve("x", "Y", c.Vy), eX = ve("y", "X", c.Vx), VeY = eY.Ve, VeX = eX.Ve
      const Vc0 = c.PminE < AgC * fc / 20 / 1000 ? 0 : 0.17 * sqfc(fc) * Math.min(C.b, C.h) * (Math.max(C.b, C.h) - ccC) / 1000
      let pick = null
      for (const ds of [s.dsC, 13, 16].filter((v, i, a) => v >= s.dsC && a.indexOf(v) === i)) {
        const Ab = barA(ds), dY = C.h - cov - ds - dbC / 2, dX = C.b - cov - ds - dbC / 2
        const sV = Math.min(nfX * Ab * fyt * dY / Math.max((VeY / 0.75 - Vc0) * 1000, 1), nfY * Ab * fyt * dX / Math.max((VeX / 0.75 - Vc0) * 1000, 1))
        const sA = Math.min(nfX * Ab / AshS(bcY), nfY * Ab / AshS(bcX))
        const sLim = smf ? Math.min(Math.min(C.b, C.h) / 4, 6 * dbC, s0) : Math.min(8 * dbC, 24 * ds, Math.min(C.b, C.h) / 2, 300)
        const sLo = fl25(Math.min(sV, smf ? sA : 1e9, sLim)), sOut = fl25(Math.min(smf ? Math.min(6 * dbC, 150) : Math.min(16 * dbC, 48 * ds, Math.min(C.b, C.h)), sV * 1.0))
        pick = { ds, Ab, dY, dX, sV, sA, sLim, sLo, sOut }
        if (sLo >= Math.min(100, fl25(sLim))) break
      }
      const lo = Math.max(Math.max(C.b, C.h), lu * 1000 / 6, 450), full = lo >= lu * 1000 / 2
      const VsMaxY = 0.66 * sqfc(fc) * C.b * pick.dY / 1000, VsMaxX = 0.66 * sqfc(fc) * C.h * pick.dX / 1000
      const VnY = Vc0 + Math.min(nfX * pick.Ab * fyt * pick.dY / Math.max(pick.sLo, 1) / 1000, VsMaxY), VnX = Vc0 + Math.min(nfY * pick.Ab * fyt * pick.dX / Math.max(pick.sLo, 1) / 1000, VsMaxX)
      out.st.push({ st, lu, VeY, VeX, eY, eX, Vc0, ...pick, lo, full, phiVnY: 0.75 * VnY, phiVnX: 0.75 * VnX, VsMaxY, VsMaxX, AshY: nfX * pick.Ab, AshReqY: AshS(bcY) * pick.sLo, AshX: nfY * pick.Ab, AshReqX: AshS(bcX) * pick.sLo })
    }
    return out
  })
  const scwb = []
  for (const c of cols) for (const [dir, Fr, g, gR, idx, ax] of [["Y", TF[c.i], "B1", "RB", c.j, "x"], ["X", LF[c.j], "B2", "RB", c.i, "y"]]) for (const lev of ["f", "e"]) {
    const gg = lev === "f" ? g : gR, bl = beamAt(gg, Fr, idx - 1), br = beamAt(gg, Fr, idx)
    const MnbL = bl ? [MnNeg(bl), bl.r.MnB] : null, MnbR = br ? [MnNeg(br), br.r.MnB] : null
    const sumB = MnbL && MnbR ? Math.max(MnbL[0] + MnbR[1], MnbL[1] + MnbR[0]) : Math.max(...(MnbL || MnbR || [0, 0]))
    const Pl = [c.PminE, c.PmaxE], mnc = Math.min(...Pl.map((P) => MnCol(ax, Math.max(P, 0))))
    const sumC = lev === "f" ? 2 * mnc : mnc, exempt = lev === "e" && c.PmaxE < AgC * fc / 10 / 1000
    scwb.push({ c: c.lab, dir, lev, sumB, sumC, exempt, ratio: sumC / Math.max(1.2 * sumB, 1e-9) })
  }
  const gC = L(`Kolom ${C.b}×${C.h} — ${nb} D${dbC} (LRFD)`, `Column ${C.b}×${C.h} — ${nb} D${dbC} (LRFD)`)
  const cw = cols.reduce((a, b) => (b.w.ur > a.w.ur ? b : a))
  checks.push(chk(gC, L(`Interaksi P–Mx–My (biaksial, δs ${nf(Math.max(QS.Y[0].ds, QS.Y[1].ds, QS.X[0].ds, QS.X[1].ds), 3)}): M/φMn(P, θ) ≤ 1`, `P–Mx–My interaction (biaxial, δs ${nf(Math.max(QS.Y[0].ds, QS.Y[1].ds, QS.X[0].ds, QS.X[1].ds), 3)}): M/φMn(P, θ) ≤ 1`), "SNI 2847 §22.4, §6.6.4.6", cw.w.ur, 1, "", { note: `${cw.lab} · ${cw.w.st ? L("tingkat atas", "upper storey") : L("tingkat bawah", "lower storey")} · ${cw.w.cb}`, d: 3 }))
  checks.push(chk(gC, L(`Rasio tulangan ρ ≥ 1 % (${nf(rhoC * 100, 2)} %)`, `Steel ratio ρ ≥ 1 % (${nf(rhoC * 100, 2)} %)`), "SNI 2847 §10.6.1.1 / §18.7.4.1", rhoC, 0.01, "", { mode: "ge", d: 4 }))
  checks.push(chk(gC, L(`Rasio tulangan ρ ≤ ${smf ? 6 : 8} %`, `Steel ratio ρ ≤ ${smf ? 6 : 8} %`), "SNI 2847 §10.6.1.1 / §18.7.4.1", rhoC, smf ? 0.06 : 0.08, "", { d: 4 }))
  const QmaxAll = Math.max(QS.Y[0].Q, QS.Y[1].Q, QS.X[0].Q, QS.X[1].Q)
  checks.push(chk(gC, L("Indeks stabilitas Q → δs ≤ 1,5 (bila lebih: analisis orde-2)", "Stability index Q → δs ≤ 1.5 (else second-order analysis)"), "SNI 2847 §6.6.4.6.2", Math.max(QS.Y[0].ds, QS.Y[1].ds, QS.X[0].ds, QS.X[1].ds), 1.5, "", { d: 3, note: `Q ${L("maks", "max")} ${nf(QmaxAll, 4)}` }))
  if (smf) {
    checks.push(chk(gC, L("Dimensi kolom terkecil ≥ 300 mm", "Smallest column dimension ≥ 300 mm"), "SNI 2847 §18.7.2.1(a)", Math.min(C.b, C.h), 300, "mm", { mode: "ge", d: 0 }))
    checks.push(chk(gC, L("Rasio sisi kolom ≥ 0,4", "Column aspect ratio ≥ 0.4"), "SNI 2847 §18.7.2.1(b)", Math.min(C.b, C.h) / Math.max(C.b, C.h), 0.4, "", { mode: "ge", d: 3 }))
    const sw2 = scwb.filter((x) => !x.exempt).reduce((a, b) => (!a || b.ratio < a.ratio ? b : a), null)
    if (sw2) checks.push(chk(gC, L("Kolom kuat – balok lemah ΣMnc ≥ 1,2·ΣMnb (termasuk tulangan pelat dalam be)", "Strong column – weak beam ΣMnc ≥ 1.2·ΣMnb (incl. slab bars within be)"), "SNI 2847 §18.7.3.2", sw2.sumC, 1.2 * sw2.sumB, "M", { mode: "ge", d: 1, note: `${sw2.c} · ${sw2.dir} · ${sw2.lev === "f" ? L("joint lantai", "floor joint") : L("joint ring", "ring joint")}` }))
    const ex = scwb.filter((x) => x.exempt)
    if (ex.length) checks.push(chk(gC, L("Joint puncak (kolom tidak menerus) Pu < Ag·fc'/10 — dikecualikan dari ΣMnc ≥ 1,2ΣMnb", "Top joint (discontinuous column) Pu < Ag·fc'/10 — exempt from ΣMnc ≥ 1.2ΣMnb"), "SNI 2847 §18.7.3.2", Math.max(...cols.map((c) => c.PmaxE)), AgC * fc / 10 / 1000, "F", { d: 1, info: true }))
    for (const st of [0, 1]) {
      const wv = colDes.map((c) => ({ c, x: c.st[st] })).reduce((a, b) => (Math.max(b.x.VeY / b.x.phiVnY, b.x.VeX / b.x.phiVnX) > Math.max(a.x.VeY / a.x.phiVnY, a.x.VeX / a.x.phiVnX) ? b : a))
      const x = wv.x, yG = x.VeY / x.phiVnY >= x.VeX / x.phiVnX
      const sn2 = st ? L("tingkat atas", "upper storey") : L("tingkat bawah (kolom pendek)", "lower storey (short column)")
      const e = yG ? x.eY : x.eX
      checks.push(chk(gC, L(`Geser kapasitas Ve = (Mpr,a + Mpr,b)/ℓu, ${sn2} ℓu ${nf(x.lu, 2)} m — sengkang ${nfX}kaki D${x.ds}-${x.sLo}`, `Capacity shear Ve = (Mpr,t + Mpr,b)/ℓu, ${sn2} ℓu ${nf(x.lu, 2)} m — hoops ${nfX}-leg D${x.ds}-${x.sLo}`), "SNI 2847 §18.7.6.1", yG ? x.VeY : x.VeX, yG ? x.phiVnY : x.phiVnX, "F",
        { d: 1, note: `${wv.c.lab} · ${yG ? "Y" : "X"} · Mpr,c ${nf(e.Mc, 0)} · M ${L("atas", "top")} ${nf(e.top, 0)} / ${L("bawah", "bot.")} ${nf(e.bot, 0)} kN·m${e.lim ? L(" (dibatasi ΣMpr balok di joint §18.7.6.1.1)", " (limited by ΣMpr of beams at joint §18.7.6.1.1)") : ""}${x.Vc0 > 0 ? "" : " · Vc = 0"}` }))
      checks.push(chk(gC, L(`Vs ≤ 0,66√fc'·b·d (${sn2})`, `Vs ≤ 0.66√fc'·b·d (${sn2})`), "SNI 2847 §22.5.1.2", Math.max(x.VeY / 0.75 - x.Vc0, x.VeX / 0.75 - x.Vc0), Math.min(x.VsMaxY, x.VsMaxX), "F", { d: 1, note: wv.c.lab }))
      checks.push(chk(gC, L(`Kekangan Ash ≥ maks(0,3(Ag/Ach−1); 0,09)·s·bc·fc'/fyt (${sn2})`, `Confinement Ash ≥ max(0.3(Ag/Ach−1); 0.09)·s·bc·fc'/fyt (${sn2})`), "SNI 2847 §18.7.5.4", Math.min(x.AshY / x.AshReqY, x.AshX / x.AshReqX), 1, "", { mode: "ge", d: 3, note: `s ${x.sLo} mm · ℓo ${x.full ? L("seluruh tinggi", "full height") : nf(x.lo, 0) + " mm"}` }))
      checks.push(chk(gC, L(`Spasi sengkang di ℓo ≤ min(b/4; 6db; so = ${nf(s0, 0)}) (${sn2})`, `Hoop spacing within ℓo ≤ min(b/4; 6db; so = ${nf(s0, 0)}) (${sn2})`), "SNI 2847 §18.7.5.3", x.sLo, x.sLim, "mm", { d: 0 }))
    }
    checks.push(chk(gC, L("Jarak tulangan tertahan hx ≤ 350 mm", "Spacing of supported bars hx ≤ 350 mm"), "SNI 2847 §18.7.5.2(e)", hx, 350, "mm", { d: 0 }))
    const pmx = Math.max(...cols.map((c) => c.PmaxE))
    checks.push(chk(gC, L("Pu ≤ 0,3·Ag·fc' (bila lebih: semua tulangan ditahan, hx ≤ 200 mm, Ash Pers. (c))", "Pu ≤ 0.3·Ag·fc' (else all bars supported, hx ≤ 200 mm, Ash Eq. (c))"), "SNI 2847 §18.7.5.2(f), Tabel 18.7.5.4", pmx, 0.3 * AgC * fc / 1000, "F", { d: 1 }))
    // penyaluran tulangan balok di joint tepi (kait) — ldh ≤ dimensi kolom − selimut
    const ldhB = ldh(s.dbB, fy, fc)
    checks.push(chk(gC, L(`Kait tulangan balok di joint tepi: ldh (D${s.dbB}) ≤ tebal kolom − selimut`, `Beam bar hook at exterior joint: ldh (D${s.dbB}) ≤ column depth − cover`), "SNI 2847 §18.8.5.1", ldhB, Math.min(C.b, C.h) - cov, "mm", { d: 0 }))
    checks.push(chk(gC, L(`Joint: dimensi kolom ≥ 20·db tulangan balok menerus (D${s.dbB})`, `Joint: column dimension ≥ 20·db of continuous beam bars (D${s.dbB})`), "SNI 2847 §18.8.2.3", Math.min(C.b, C.h), 20 * s.dbB, "mm", { mode: "ge", d: 0 }))
  }

  // ================================================================ ATAP BAJA
  const gR = L(`Atap baja — rafter ${secOf(s.rafSec).nm} (AISC 360 LRFD)`, `Steel roof — rafter ${secOf(s.rafSec).nm} (AISC 360 LRFD)`)
  const rafSec = secOf(s.rafSec), kpSec = secOf(s.kpSec), Fy = s.sFy
  let rw = null, pw = null, rdef = null
  for (const F of TF) for (const m of F.mem) {
    if (m.g === "raf" || m.g === "ovh") {
      const KLx = m.L * 1000, lbS = s.pSp * 1000, lbH = m.cant ? m.L * 1000 : Math.max(s.fly, s.pSp) * 1000
      const cS = memberCap(rafSec, rp, Fy, { KLx, KLy: lbS, Lb: lbS, Cb: 1 }), cH = memberCap(rafSec, rp, Fy, { KLx, KLy: lbS, Lb: lbH, Cb: m.cant ? 1 : 1.0 })
      for (const q of m.els) for (const xl of [0, F.geo[q].l / 2, F.geo[q].l]) {
        const S = stA(F, q, xl)
        for (const cb of CU) {
          const N = comb(cb, S, 0), V = comb(cb, S, 1), M = comb(cb, S, 2), cap = M >= 0 ? cS : cH
          const ur = Math.max(h1b(N, N > 0 ? cap.phiPn : cap.phiPt, M, cap.phiMnx, 0, 1), Math.abs(V) / cap.phiVx)
          if (!rw || ur > rw.ur) rw = { ur, N, M, V, cb: cb.id, F, m, cap, hog: M < 0, cS, cH }
        }
      }
      // lendutan relatif tali busur di antara tumpuan (Lr ≤ L/240; D + Lr ≤ L/180), kantilever: 2Lc
      const ids = [...new Set(m.els.flatMap((q) => [F.el[q].i, F.el[q].j]))], a = F.nodes[m.n0], b = F.nodes[m.n1]
      const ch = { c: (b.x - a.x) / Math.hypot(b.x - a.x, b.z - a.z), s: (b.z - a.z) / Math.hypot(b.x - a.x, b.z - a.z) }
      for (const [keys, lim, nmL] of [[["Lr"], 240, "Lr"], [["D", "Lr"], 180, "D + Lr"]]) {
        let mx = 0
        const perp = (n) => keys.reduce((acc, k) => acc + (-dispX(F, k, n) * ch.s + dispZ(F, k, n) * ch.c), 0)
        const p0 = perp(m.n0), p1 = perp(m.n1), Lc = Math.hypot(b.x - a.x, b.z - a.z)
        for (const n of ids) {
          const P = F.nodes[n], t = ((P.x - a.x) * ch.c + (P.z - a.z) * ch.s) / Lc
          const rel = m.cant ? perp(n) - (m.tipLeft ? p1 : p0) : perp(n) - (p0 + (p1 - p0) * t)
          mx = Math.max(mx, Math.abs(rel))
        }
        const Lref = (m.cant ? 2 * m.L : m.L) * 1000, val = mx * 1000, lm = Lref / lim
        if (!rdef || val / lm > rdef.val / rdef.lim) rdef = { val, lim: lm, nm: nmL, div: lim, F, m }
      }
    } else if (m.g === "post") {
      const q = m.els[0], Lp = m.L * 1000, cap = memberCap(kpSec, kp, Fy, { KLx: Lp, KLy: Lp, Lb: Lp, Cb: 1 })
      for (const xl of [0, F.geo[q].l]) { const S = stA(F, q, xl); for (const cb of CU) { const N = comb(cb, S, 0), M = comb(cb, S, 2), ur = h1b(N, N > 0 ? cap.phiPn : cap.phiPt, M, cap.phiMnx, 0, 1); if (!pw || ur > pw.ur) pw = { ur, N, M, cb: cb.id, F, m, cap, kl: Lp / Math.min(kp.rx, kp.ry) } } }
    }
  }
  if (rw) {
    checks.push(chk(gR, L(`Rafter: interaksi H1-1 (${rw.hog ? "momen negatif — flens bawah tekan, Lb = jarak pengaku/fly brace" : "momen positif — flens atas tertahan gording"})`, `Rafter: H1-1 interaction (${rw.hog ? "negative moment — bottom flange in compression, Lb = fly-brace spacing" : "positive moment — top flange braced by purlins"})`), "AISC 360 H1, E3, F2, G2", rw.ur, 1, "", { note: `${L("as", "line")} ${gridN(rw.F.k)} · ${rw.cb}`, d: 3 }))
    if (rdef) checks.push(chk(gR, L(`Lendutan rafter (${rdef.nm}) ≤ ℓ/${rdef.div}${rdef.m.cant ? L(" (kantilever: ℓ = 2Lc)", " (cantilever: ℓ = 2Lc)") : ""}`, `Rafter deflection (${rdef.nm}) ≤ ℓ/${rdef.div}${rdef.m.cant ? " (cantilever: ℓ = 2Lc)" : ""}`), "SNI 1727 Lamp. C / IBC Tabel 1604.3", rdef.val, rdef.lim, "mm", { d: 1, note: `${L("as", "line")} ${gridN(rdef.F.k)} · ${L("layan", "service")}` }))
    checks.push(chk(gR, L("Kelangsingan rafter KL/r ≤ 200", "Rafter slenderness KL/r ≤ 200"), "AISC 360 E2", Math.max(...TF[0].mem.filter((m) => m.g === "raf").map((m) => m.L * 1000)) / rp.rx, 200, "", { d: 1 }))
  }
  if (pw) {
    checks.push(chk(gR, L(`Kuda-kuda tegak / king post ${kpSec.nm}: Pu ≤ φPn (sendi–sendi, KL = tinggi)`, `King post ${kpSec.nm}: Pu ≤ φPn (pinned–pinned, KL = height)`), "AISC 360 E3, H1", pw.ur, 1, "", { note: `${L("as", "line")} ${gridN(pw.F.k)} · ${pw.cb}`, d: 3 }))
    checks.push(chk(gR, L("Kelangsingan king post KL/r ≤ 200", "King post slenderness KL/r ≤ 200"), "AISC 360 E2", pw.kl, 200, "", { d: 1 }))
  }
  // ---- gording (kanal C) — balok sederhana antar rafter, beban K&K untuk angin
  const Lp = Math.max(...sx), At = Lp * Math.max(s.pSp, Lp / 3), lrP = lrRed(s.Lo, Lp * s.pSp * cs, th)
  const pNeg = qh * (s.gcpN - gcpi), pPos = qh * (s.gcpP + gcpi)
  const wD = (s.qSheet + s.qMisc) * s.pSp + cpu.w, wLr = lrP.Lr * s.pSp * cs
  const nS = Math.max(0, Math.round(s.nSag)), Ls = Lp / (nS + 1)
  const pc = [
    ["1,4D", 1.4, 0, 0], ["1,2D + 1,6Lr", 1.2, 1.6, 0], ["1,2D + 1,6Lr + 0,5W+", 1.2, 1.6, 0.5], ["1,2D + 1,0W+ + 0,5Lr", 1.2, 0.5, 1.0], ["0,9D + 1,0W−", 0.9, 0, -1.0],
  ].map(([nm, fD, fLr, fW]) => {
    const wn = (fD * wD + fLr * wLr) * cs + (fW > 0 ? fW * pPos * s.pSp : fW < 0 ? fW * Math.abs(pNeg) * s.pSp : 0)
    const wp = (fD * wD + fLr * wLr) * sn
    return { nm, wn, wp, Mx: wn * Lp * Lp / 8, My: wp * Ls * Ls / 8, V: Math.abs(wn) * Lp / 2 }
  })
  const Rf = s.pCont ? 0.6 : 0.4
  const phiMx = 0.9 * cpu.Se * s.purFy / 1e6, phiMxU = Rf * phiMx, phiMy = 0.9 * cpu.Sy * s.purFy / 1e6
  const kv = 5.34, hwt = cpu.hw / cpu.t, lmV = Math.sqrt(ES * kv / s.purFy)
  const Vn = hwt <= lmV ? 0.6 * s.purFy * cpu.hw * cpu.t : hwt <= 1.51 * lmV ? 0.6 * Math.sqrt(ES * kv * s.purFy) * cpu.t ** 2 : 0.904 * ES * kv * cpu.t ** 3 / cpu.hw
  const pW = pc.reduce((a, c) => { const ur = Math.abs(c.Mx) / (c.Mx >= 0 ? phiMx : phiMxU) + Math.abs(c.My) / phiMy; return !a || ur > a.ur ? { ...c, ur } : a }, null)
  const pV = pc.reduce((a, c) => (c.V > a.V ? c : a))
  const dPur = (w) => 5 * w * (Lp * 1000) ** 4 / (384 * ES * cpu.Ix)
  const gP = L(`Gording ${cName(s.pur)} @ ${nf(s.pSp, 2)} m, ℓ ${nf(Lp, 2)} m (AISI S100 LRFD)`, `Purlin ${cName(s.pur)} @ ${nf(s.pSp, 2)} m, ℓ ${nf(Lp, 2)} m (AISI S100 LRFD)`)
  checks.push(chk(gP, L(`Lentur biaksial Mx/φMnx + My/φMny ≤ 1 (isap angin: R = ${nf(Rf, 2)}·Se·Fy, trekstang ${nS} baris)`, `Biaxial bending Mx/φMnx + My/φMny ≤ 1 (wind uplift: R = ${nf(Rf, 2)}·Se·Fy, ${nS} sag-rod rows)`), "AISI S100 §F3.1, §I6.2.1, §H1.2", pW.ur, 1, "", { note: pW.nm, d: 3 }))
  checks.push(chk(gP, L("Geser badan Vu ≤ φVn", "Web shear Vu ≤ φVn"), "AISI S100 §G2.1", pV.V, 0.95 * Vn / 1000, "F", { note: pV.nm, d: 2 }))
  checks.push(chk(gP, L("Lendutan Lr ≤ ℓ/180 (tidak menumpu plafon)", "Lr deflection ≤ ℓ/180 (no ceiling supported)"), "IBC Tabel 1604.3", dPur(wLr * cs / 1000 * 1000), Lp * 1000 / 180, "mm", { d: 1, note: L("layan", "service") }))
  checks.push(chk(gP, L("Lendutan D + Lr ≤ ℓ/120", "D + Lr deflection ≤ ℓ/120"), "IBC Tabel 1604.3", dPur((wD + wLr) * cs), Lp * 1000 / 120, "mm", { d: 1, note: L("layan", "service") }))
  checks.push(chk(gP, L(`Flens tekan efektif penuh (λ = ${nf(cpu.lam, 3)} ≤ 0,673) / badan (λ = ${nf(cpu.lamW, 3)})`, `Compression flange fully effective (λ = ${nf(cpu.lam, 3)} ≤ 0.673) / web (λ = ${nf(cpu.lamW, 3)})`), "AISI S100 §1.1", Math.max(cpu.lam * Math.max(cpu.rho, 0), cpu.lamW), 0.673, "", { d: 3, info: cpu.lam > 0.673 }))
  // trekstang: reaksi tumpuan tengah balok menerus di atas trekstang, dikumpulkan dari semua gording satu sisi atap
  const nPur = Math.ceil((Ly / 2 + ov) / cs / s.pSp) + 1, kR = nS <= 1 ? 1.25 : 1.1
  const wpu = Math.max(...pc.map((c) => c.wp)), Tsag = nPur * kR * wpu * Ls
  const sagCap = (d) => Math.min(0.9 * s.rFy * barA(d), 0.75 * 0.75 * s.rFu * barA(d)) / 1000
  if (nS > 0) checks.push(chk(gP, L(`Trekstang Ø${s.dSag}: T = ${nPur} gording × ${nf(kR, 2)}·wp·ℓs ≤ φRn`, `Sag rod Ø${s.dSag}: T = ${nPur} purlins × ${nf(kR, 2)}·wp·ℓs ≤ φRn`), "AISC 360 D2, J3.6", Tsag, sagCap(s.dSag), "F", { d: 2 }))
  // ikatan angin atap (bracing) di bentang ujung: angin gevel (sepertiga atas → bubungan) & gempa massa atap arah X
  const gabA = Ly * rise / 2, Fgw = Math.max((qAt(hE + rise / 3) * Gf * 0.8 + qh * Gf * Math.abs(cpLx)) * gabA / 2, 0.77 * gabA / 2), FgE = rho * EL.Cs * wRoof / 2
  const Vbr = Math.max(Fgw, FgE) / 2, pan = (Ly / 2 / cs) / Math.max(1, Math.round(s.brPan)), sB = sx[0], Tbr = Vbr * Math.hypot(sB, pan) / sB
  checks.push(chk(gP, L(`Ikatan angin atap Ø${s.dBr} (bentang ujung, ${Math.round(s.brPan)} panel/sisi): T ≤ φRn`, `Roof bracing Ø${s.dBr} (end bay, ${Math.round(s.brPan)} panels/side): T ≤ φRn`), "AISC 360 D2, J3.6", Tbr, sagCap(s.dBr), "F", { d: 2, note: Fgw >= FgE ? L("angin gevel", "gable wind") : L("gempa atap", "roof seismic") }))

  // ================================================================ SIMPANGAN (drift) & P-Δ
  const drift = []
  for (const [dir, Fs, key] of [["X", LF, "Ex"], ["Y", TF, "Ey"]]) for (const st of [0, 1]) {
    let de = 0
    for (const F of Fs) for (const c of F.cols) { const d0 = st ? dispX(F, key, c.f) : dispX(F, key, c.b), d1 = st ? dispX(F, key, c.e) : dispX(F, key, c.f); de = Math.max(de, Math.abs(d1 - d0)) }
    const hsx = st ? hE - hF : zf, D = sys.Cd * de / Ie * 1000, lim = rk.da * hsx * 1000 / (smf ? rho : 1)
    const Vx = st ? FE : FF + FE, Px = (st ? sum(WE) : sum(WF) + sum(WE)) + (st ? 0 : qFL * Lx * Ly), thv = Px * (D / 1000) * Ie / (Vx * hsx * sys.Cd)
    let dw = 0
    for (const k of WK.filter((k) => k[1] === dir.toLowerCase())) for (const F of Fs) for (const c of F.cols) { const d0 = st ? dispX(F, k, c.f) : dispX(F, k, c.b), d1 = st ? dispX(F, k, c.e) : dispX(F, k, c.f); dw = Math.max(dw, Math.abs(d1 - d0) * 0.6 * 1000) }
    drift.push({ dir, st, hsx, de: de * 1000, D, lim, theta: thv, thMax: Math.min(0.5 / sys.Cd, 0.25), dw, limW: hsx * 1000 / 400 })
  }
  const gD = L("Simpangan antar tingkat & stabilitas", "Storey drift & stability")
  const dw1 = drift.reduce((a, b) => (b.D / b.lim > a.D / a.lim ? b : a))
  checks.push(chk(gD, L(`Simpangan gempa Δ = Cd·δe/Ie ≤ Δa${smf ? "/ρ" : ""} (Δa = ${nf(rk.da, 3)}·hsx, kategori risiko ${s.rc})`, `Seismic drift Δ = Cd·δe/Ie ≤ Δa${smf ? "/ρ" : ""} (Δa = ${nf(rk.da, 3)}·hsx, risk category ${s.rc})`), "SNI 1726 §7.8.6, §7.12.1.1, Tabel 20", dw1.D, dw1.lim, "mm", { d: 2, note: `${dw1.dir} · ${dw1.st ? L("tingkat atas", "upper storey") : L("tingkat bawah", "lower storey")}`, kind: "ASD" }))
  const pd = drift.reduce((a, b) => (b.theta > a.theta ? b : a))
  checks.push(chk(gD, L("Koefisien stabilitas P-Δ θ ≤ θmax", "P-Δ stability coefficient θ ≤ θmax"), "SNI 1726 §7.8.7", pd.theta, pd.thMax, "", { d: 4, note: `${pd.dir} · ${pd.st ? L("atas", "upper") : L("bawah", "lower")}`, kind: "ASD" }))
  const ww = drift.reduce((a, b) => (b.dw / b.limW > a.dw / a.limW ? b : a))
  checks.push(chk(gD, L("Simpangan angin layan (0,6W) ≤ hsx/400", "Service wind drift (0.6W) ≤ hsx/400"), "SNI 1727 Lamp. CC.2.2", ww.dw, ww.limW, "mm", { d: 2, note: `${ww.dir} · ${ww.st ? L("atas", "upper") : L("bawah", "lower")}`, kind: "ASD" }))
  // sistem & KDS
  const gS2 = L("Sistem penahan gempa", "Seismic force-resisting system")
  checks.push(chk(gS2, L(`${sys.nm} diizinkan untuk KDS ${sdc} (Tabel 12 ${sys.tbl})`, `${sys.nm} permitted for SDC ${sdc} (Table 12.2-1 ${sys.tbl})`), "SNI 1726 Tabel 12", sdc <= sys.max, true, "", { mode: "bool", note: `R ${sys.R} · Ω0 ${sys.O} · Cd ${sys.Cd}` }))
  // gabungkan pemeriksaan balok per kelompok (urutan kelompok sesuai kemunculan pertama)
  const gOrd = []; AGG.forEach((c) => { if (!gOrd.includes(c.grp)) gOrd.push(c.grp) })
  gOrd.forEach((g) => AGG.forEach((c) => { if (c.grp === g) checks.push(c) }))
  // simpangan & lendutan rangka: kriteria layan/deformasi (bukan kekuatan)
  checks.forEach((c) => { if (c.grp === gD) { c.kind = "ASD"; c.env = true } })
  // selubung momen LRFD per elemen (5 titik), untuk gambar diagram momen
  const envOf = (F) => F.el.map((e, q) => [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const S = stA(F, q, t * F.geo[q].l); let mx = -1e9, mn = 1e9
    for (const cb of CU) { const a = comb(cb, S, 2, 1), b = comb(cb, S, 2, -1); if (a > mx) mx = a; if (b > mx) mx = b; if (a < mn) mn = a; if (b < mn) mn = b }
    return [mx, mn]
  }))
  // titik P–M kolom penentu (M setara uniaksial: Mr·φMn(P, 0)/φMn(P, θ))
  const pmPts = []
  for (const e of cw.ends) for (const cb of CU) {
    const P = comb(cb, e.ST, 0) + comb(cb, e.SL, 0), Mx = comb(cb, e.ST, 2, 0, QS.Y[e.st].ds), My = comb(cb, e.SL, 2, 0, QS.X[e.st].ds)
    const Mr = Math.hypot(Mx, My), t = Math.atan2(Math.abs(My), Math.abs(Mx)), c0 = phiMnC(P, 0), ct = phiMnC(P, t)
    pmPts.push([ct > 1e-6 ? Mr * c0 / ct : Mr, P, ct > 1e-6 && Mr <= ct + 1e-9])
  }
  return {
    warn, checks, steps, cases, combos, tpls, KEYS, WK, WDEF, WNM, LK, TF, LF, FR, X, Y, sx, sy, Lx, Ly, nx, ny, nCol, colLab, cIdx, EQ, eqW, WeqT, OP, AopT, VuS, phiVcS,
    geo: { th: thD, rise, zRidge, hF, hE, ov, posts, hMean, Lraf, dT, zf, ze, Hup, Hsub }, C, B1, B2, RB, TB, tS, rp, kp, cpu, sys, smf, sdc, rho, ortho, Ie, rk, fL,
    load: { qSlab, qFD, qFL, qPur, qRD, qWall, Hup, Hlow, lrF, lrP, fL }, EL, WF, WE, wind: { qh, hMean, cpW, cpLWr, cpLy, cpLx, hLy, hLx, pNeg, pPos, Kd: s.Kd },
    PAN, SX, SY, AsMinS, thk: tk, beams, cols, colDes, scwb, QS, curves, phiPmaxC, bars, rhoC, AstC, hx, s0, nfX,
    envOf, pmPts, cw, gD, gR, gP, gC, gS,
    BP, BPL, bpDes, voDes, gBP, gVO, wtBP,
    rw, pw, rdef, pur: { pc, pW, pV, phiMx, phiMxU, phiMy, Vn, Lp, Ls, Rf, At, lrP, wD, wLr }, Tsag, nPur, Tbr, Fgw, FgE, Vbr, drift, Ttie, PuDL,
  }
}
