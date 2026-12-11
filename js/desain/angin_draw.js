// Gambar modul Beban Angin: profil tekanan velositas, tampak/potongan dengan panah tekanan per jenis struktur, diagram V & M
// cerobong, bent rak pipa, deret peralatan, papan reklame, dan model 3D (angin bertiup ke arah +X).
import { L, nf, toDisp, uName, units } from "./core.js"
import { sv } from "./ui.js"
import { root, T, arrow, dim } from "./draw.js"
import { lineChart } from "./chart.js"
import { Scene } from "./view3d.js"
import { qd } from "./angin.js"

const FONT = "Helvetica, Arial, sans-serif"
const halo = (s, x, y, txt, P, o = {}) => s.append(sv("text", { x: (+x).toFixed(1), y: (+y).toFixed(1), fill: o.c || P.ink, "font-size": ((o.fs || 11) * 1.18).toFixed(1), "font-weight": o.b ? 700 : 400, "text-anchor": o.a || "middle", "font-family": FONT, stroke: P.bg, "stroke-width": 4, "stroke-linejoin": "round", "paint-order": "stroke" }, txt))
const ln = (s, x1, y1, x2, y2, c, w = 1.2, o = {}) => s.append(sv("line", { x1: (+x1).toFixed(1), y1: (+y1).toFixed(1), x2: (+x2).toFixed(1), y2: (+y2).toFixed(1), stroke: c, "stroke-width": w, "stroke-linecap": "round", ...(o.dash ? { "stroke-dasharray": o.dash } : {}), ...(o.op != null ? { opacity: o.op } : {}) }))
const poly = (s, pts, o) => s.append(sv("polygon", { points: pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" "), ...o }))
const rect = (s, x, y, w, h, o) => s.append(sv("rect", { x: Math.min(x, x + w).toFixed(1), y: Math.min(y, y + h).toFixed(1), width: Math.abs(w).toFixed(1), height: Math.abs(h).toFixed(1), ...o }))
export const fF = (v, d = 1) => `${nf(toDisp("F", v), d)} ${uName("F")}`
export const fM = (v, d = 1) => `${nf(toDisp("M", v), d)} ${uName("M")}`
export const fW = (v, d = 2) => `${nf(toDisp("W", v), d)} ${uName("W")}`
export const fL = (v) => `${nf(toDisp("m", v), uName("m") === "m" ? 2 : 1)} ${uName("m")}`
// tekanan angin: kPa (SI), kg/m² (ton), psf (US) — ksf terlalu kasar untuk angin
export const qU = () => (units.sys === "us" ? "psf" : units.sys === "t" ? "kg/m²" : "kPa")
export const qV = (v) => (units.sys === "us" ? v * 20.8854 : units.sys === "t" ? v * 101.972 : v)
export const qTxt = (v, d) => `${nf(qV(v), d ?? (units.sys === "si" ? 3 : 1))} ${qU()}`

// ---------------------------------------------------------------- profil qz·Kd terhadap tinggi (eksposur aktif tebal, lainnya putus-putus)
export function qzChart(w, zmax, marks, P) {
  const zt = Math.max(zmax * 1.08, 10), n = 90
  const pts = (ex) => Array.from({ length: n + 1 }, (_, i) => { const z = zt * i / n; return [qV(qd({ ...w, exp: ex }, z)), toDisp("m", z)] })
  const others = ["B", "C", "D"].filter((e) => e !== w.exp).map((e) => ({ pts: pts(e), c: P.mut, w: 1.4, dash: "6 5", name: `${L("Eksposur", "Exposure")} ${e}` }))
  return lineChart(P, {
    title: `${L("Profil tekanan velositas", "Velocity pressure profile")} qz·Kd — V ${nf(w.V, 1)} m/s, ${L("eksposur", "exposure")} ${w.exp}, Kzt ${nf(w.Kzt ?? 1, 2)}, Kd ${nf(w.Kd, 2)}`,
    xLab: `qz·Kd (${qU()})`, yLab: `z (${uName("m")})`, xMin: 0, yMin: 0, W: 960, H: 460,
    series: [...others, { pts: pts(w.exp), c: P.wind, w: 3, name: `${L("Eksposur", "Exposure")} ${w.exp} (${L("dipakai", "used")})` }],
    hlines: marks.map((m) => ({ y: toDisp("m", m.z), label: m.lab, c: m.c || P.acc })),
  })
}

// ---------------------------------------------------------------- gedung: potongan searah angin dengan tekanan luar qh·G·Cp
export function bldElev(R, I, d, P, o = {}) {
  const W = 960, H = 520, s = root(W, H, P, L("Tekanan angin pada gedung", "Wind pressures on the building"))
  const gab = d.perp && R.th >= 10, top = R.He + (d.perp ? R.rise : 0), Lw = d.Lw
  const k = Math.min(380 / Lw, (H - 190) / Math.max(top, R.He + R.rise, 1)), x0 = 300, yG = H - 70
  const X = (x) => x0 + x * k, Y = (z) => yG - z * k
  T(s, 20, 30, `${L("Angin arah", "Wind direction")} ${d.id} — ${d.perp ? L("tegak lurus bubungan", "normal to ridge") : L("sejajar bubungan / atap datar", "parallel to ridge / flat roof")} · B = ${fL(d.B)} · L = ${fL(Lw)}`, { c: P.ink, fs: 13, b: true })
  ln(s, 30, yG, W - 30, yG, P.ink, 1.4)
  // garis bangunan
  const out = gab ? [[X(0), Y(0)], [X(0), Y(R.He)], [X(Lw / 2), Y(R.He + R.rise)], [X(Lw), Y(R.He)], [X(Lw), Y(0)]] : [[X(0), Y(0)], [X(0), Y(R.He)], [X(Lw), Y(R.He)], [X(Lw), Y(0)]]
  poly(s, out, { fill: P.concL, stroke: P.ink, "stroke-width": 1.8, opacity: 0.9 })
  if (!d.perp && R.rise > 0) { ln(s, X(0), Y(R.He + R.rise), X(Lw), Y(R.He + R.rise), P.mut, 1.2, { dash: "6 5" }); halo(s, X(Lw / 2), Y(R.He + R.rise) - 6, L("bubungan", "ridge"), P, { c: P.mut, fs: 10 }) }
  R.zs.slice(0, -1).forEach((z) => ln(s, X(0), Y(z), X(Lw), Y(z), P.mut, 1, { dash: "4 4" }))
  // skala panah: tekanan maks
  const pw = (z) => qd(R.w, z) * R.G * 0.8
  const pMax = Math.max(pw(R.He), Math.abs(d.pLee), ...d.roof.map((r) => Math.abs(R.qh * R.G * r.Cp)), 1e-6), sc = 105 / pMax
  // sisi angin datang: profil tekanan
  const nz = 14, prof = Array.from({ length: nz + 1 }, (_, i) => { const z = R.He * i / nz; return [X(0) - 8 - pw(z) * sc, Y(z)] })
  poly(s, [[X(0) - 8, Y(0)], ...prof, [X(0) - 8, Y(R.He)]], { fill: P.wind, opacity: 0.16, stroke: "none" })
  s.append(sv("polyline", { points: prof.map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" "), fill: "none", stroke: P.wind, "stroke-width": 1.6 }))
  for (let i = 0; i <= 5; i++) { const z = R.He * (0.06 + 0.88 * i / 5); arrow(s, X(0) - 8 - pw(z) * sc, Y(z), X(0) - 6, Y(z), P.wind, 2) }
  // sisi belakang: isap merata (panah menjauhi dinding = searah angin)
  const la = Math.abs(d.pLee) * sc
  for (let i = 0; i <= 4; i++) { const z = R.He * (0.1 + 0.8 * i / 4); arrow(s, X(Lw) + 6, Y(z), X(Lw) + 6 + la, Y(z), P.wind, 2) }
  // atap: panah tegak lurus permukaan, isap = menjauhi
  const roofArrow = (xa, za, xb, zb, Cp, i = 0) => {
    const p = R.qh * R.G * Cp, mx = (X(xa) + X(xb)) / 2, my = (Y(za) + Y(zb)) / 2, dx = X(xb) - X(xa), dy = Y(zb) - Y(za), Ls = Math.hypot(dx, dy) || 1
    const nx = dy / Ls, ny = -dx / Ls, lenA = Math.max(Math.abs(p) * sc, 14), cnt = Math.max(1, Math.min(4, Math.round(Ls / 70)))
    for (let i = 0; i < cnt; i++) {
      const t = (i + 0.5) / cnt, px = X(xa) + dx * t, py = Y(za) + dy * t
      if (p < 0) arrow(s, px + nx * 4, py + ny * 4, px + nx * (4 + lenA), py + ny * (4 + lenA), P.arw, 1.8)
      else arrow(s, px + nx * (4 + lenA), py + ny * (4 + lenA), px + nx * 3, py + ny * 3, P.arw, 1.8)
    }
    const off = lenA + 16 + (i % 2) * 17
    if (!o.sk) halo(s, mx + nx * off, my + ny * off, Ls < 120 ? `Cp ${nf(Cp, 2)}` : `Cp ${nf(Cp, 2)} · ${qTxt(p)}`, P, { c: P.arw, fs: 10.5, b: true })
  }
  if (gab) { roofArrow(0, R.He, Lw / 2, R.He + R.rise, d.roof[0].Cp); roofArrow(Lw / 2, R.He + R.rise, Lw, R.He, d.roof[1].Cp) }
  else d.roof.forEach((r, i) => roofArrow(r.x0, R.He, r.x1, R.He, r.Cp, i))
  // ukuran & label
  dim(s, X(0), yG + 30, X(Lw), yG + 30, `L = ${fL(Lw)}`, P)
  dim(s, X(0) - 178, Y(0), X(0) - 178, Y(R.He), "", P, 0, true)
  T(s, X(0) - 186, (Y(0) + Y(R.He)) / 2 + 4, `${L("tinggi atap", "eave")} ${fL(R.He)}`, { c: P.mut, fs: 11, a: "end" })
  halo(s, X(0) - 70, Y(R.He) - 12, L("angin →", "wind →"), P, { c: P.wind, b: true, fs: 12 })
  if (!o.sk) {
    halo(s, X(0) - 16 - pw(R.He) * sc, Y(R.He) + 18, `${qTxt(pw(R.He))}`, P, { c: P.wind, a: "end", fs: 10.5, b: true })
    if (R.He > 7) halo(s, X(0) - 16 - pw(4.6) * sc, Y(4.6) + 4, `${qTxt(pw(4.6))}`, P, { c: P.wind, a: "end", fs: 10.5 })
    halo(s, X(Lw) + 14 + la, Y(R.He * 0.5) - 8, `Cp ${nf(d.Cl, 2)} · ${qTxt(d.pLee)}`, P, { c: P.wind, a: "start", fs: 10.5, b: true })
    const tx = W - 250, rows = [[L("h rata-rata atap", "mean roof height"), fL(R.h)], ["qh·Kd", qTxt(R.qh)], ["G · GCpi", `${nf(R.G, 2)} · ±${nf(R.gcpi, 2)}`], [L("Cp samping", "Cp side"), `${nf(-0.7, 2)} · ${qTxt(d.pSide)}`], [L("Geser dasar V", "Base shear V"), fF(d.V)], ["M", fM(d.M)], [L("V minimum §27.1.5", "Minimum V §27.1.5"), fF(d.Vmin)], [L("Angkat atap (+GCpi)", "Roof uplift (+GCpi)"), fF(d.U)]]
    rows.forEach(([a, b], i) => { T(s, tx, 66 + i * 21, a, { c: P.mut, fs: 10.5 }); T(s, W - 22, 66 + i * 21, b, { c: P.ink, fs: 10.5, b: true, a: "end" }) })
  }
  return s
}

// ---------------------------------------------------------------- cerobong / bejana tegak: tampak + profil beban + diagram V & M
export function stackElev(R, I, P, o = {}) {
  const W = 960, H = 620, s = root(W, H, P, L("Beban angin cerobong / bejana tegak", "Wind on stack / vertical vessel"))
  const yG = H - 60, k = (H - 130) / Math.max(R.hTot, 1), Y = (zr) => yG - (I.z0 + zr) * k
  const Dmax = Math.max(...R.segs.map((g) => g.De)), ex = Math.min(8, Math.max(1, 34 / (Dmax * k))), cx = o.sk ? 470 : 250
  T(s, 20, 30, `${L("Cerobong / bejana tegak", "Stack / vertical vessel")} — ${L("tinggi", "height")} ${fL(R.Ht)} · h/D ${nf(R.hD, 1)} · G ${nf(R.G, 3)}${ex > 1.05 ? ` · ${L("lebar digambar", "width drawn")} ×${nf(ex, 1)}` : ""}`, { c: P.ink, fs: 13, b: true })
  ln(s, 20, yG, o.sk ? W - 20 : 430, yG, P.ink, 1.4)
  // pondasi / pedestal
  const wP = Dmax * k * ex + 30
  rect(s, cx - wP / 2, Y(0), wP, Math.max(I.z0 * k, 4) + 16, { fill: P.conc, stroke: P.ink, "stroke-width": 1.2 })
  R.segs.forEach((g, i) => {
    const hw = g.D * k * ex / 2, hi = g.De * k * ex / 2
    rect(s, cx - hi, Y(g.z1), 2 * hi, (g.z1 - g.z0) * k, { fill: P.concL, stroke: P.mut, "stroke-width": 1, opacity: 0.8 })
    rect(s, cx - hw, Y(g.z1), 2 * hw, (g.z1 - g.z0) * k, { fill: i === 0 ? P.machine2 : P.machine, stroke: P.ink, "stroke-width": 1.4, opacity: 0.9 })
    halo(s, cx + hi + 10, (Y(g.z0) + Y(g.z1)) / 2 + 4, `${g.id} · Ø${nf(toDisp("m", g.D), 2)}${!o.sk ? ` · Cf ${nf(g.Cf, 2)}` : ""}`, P, { a: "start", fs: 10.5, c: P.ink })
  })
  for (const p of R.plats) { const zr = p.zr, wpx = Dmax * k * ex / 2 + 22; ln(s, cx - wpx, Y(zr), cx + wpx, Y(zr), P.acc, 3); if (!o.sk) halo(s, cx - wpx - 6, Y(zr) - 6, `${p.id}`, P, { a: "end", fs: 10, c: P.acc }) }
  // profil beban w(z) di kiri
  const wMax = Math.max(...R.strips.map((t) => t.wl), 1e-6), sw = 95 / wMax, xL = cx - Dmax * k * ex / 2 - 14
  const prof = R.strips.map((t) => [xL - t.wl * sw, Y(t.z)])
  poly(s, [[xL, Y(0)], [prof[0][0], Y(0)], ...prof, [prof[prof.length - 1][0], Y(R.Ht)], [xL, Y(R.Ht)]], { fill: P.wind, opacity: 0.18, stroke: P.wind, "stroke-width": 1.2 })
  const na = Math.min(9, Math.max(4, Math.round(R.Ht / 4)))
  for (let i = 0; i < na; i++) { const zr = R.Ht * (i + 0.5) / na, t = R.strips.reduce((a, b) => (Math.abs(b.z - zr) < Math.abs(a.z - zr) ? b : a)); arrow(s, xL - t.wl * sw, Y(zr), xL - 2, Y(zr), P.wind, 1.8) }
  if (!o.sk) {
    halo(s, xL - wMax * sw, Y(R.Ht) - 10, `w ${fW(R.strips[R.strips.length - 1].wl)}`, P, { c: P.wind, fs: 10.5, b: true, a: "start" })
    halo(s, cx, yG + 36, `V ${fF(R.V)} · M ${fM(R.M)} ${L("di dasar", "at base")}`, P, { c: P.ink, fs: 11.5, b: true })
  }
  dim(s, 40, Y(0), 40, Y(R.Ht), "", P, 0, true)
  T(s, 48, (Y(0) + Y(R.Ht)) / 2, fL(R.Ht), { c: P.mut, fs: 11 })
  if (o.sk) return s
  // diagram V & M
  const panel = (x0, w0, key, lab, fmt) => {
    const vmax = Math.max(...R.diag.map((d) => d[key]), 1e-9), X = (v) => x0 + v / vmax * w0
    ln(s, x0, Y(0), x0, Y(R.Ht), P.ink, 1.2)
    const pts = R.diag.map((d) => [X(d[key]), Y(d.x)])
    poly(s, [[x0, Y(R.Ht)], ...pts.slice().reverse(), [x0, Y(0)]], { fill: key === "V" ? P.wind : P.arw, opacity: 0.2, stroke: "none" })
    s.append(sv("polyline", { points: pts.map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" "), fill: "none", stroke: key === "V" ? P.wind : P.arw, "stroke-width": 2 }))
    T(s, x0, 62, lab, { c: P.ink, fs: 12, b: true })
    halo(s, X(R.diag[0][key]), Y(0) + 18, fmt(R.diag[0][key]), P, { c: P.ink, fs: 10.5, b: true, a: "end" })
    R.segs.slice(1).forEach((g) => { const d = R.diag.reduce((a, b) => (Math.abs(b.x - g.z0) < Math.abs(a.x - g.z0) ? b : a)); ln(s, x0, Y(g.z0), X(d[key]), Y(g.z0), P.mut, 1, { dash: "3 3" }); halo(s, X(d[key]) + 4, Y(g.z0) - 4, fmt(d[key]), P, { c: P.mut, fs: 9.5, a: "start" }) })
  }
  panel(480, 190, "V", L("Geser V(z)", "Shear V(z)"), (v) => fF(v))
  panel(730, 190, "M", L("Momen M(z)", "Moment M(z)"), (v) => fM(v))
  return s
}

// ---------------------------------------------------------------- rak pipa: bent dengan gaya per tingkat
export function rackBent(R, I, P, o = {}) {
  const W = 960, H = 540, s = root(W, H, P, L("Beban angin rak pipa per bent", "Pipe rack wind per bent"))
  const yG = H - 64, top = Math.max(R.htop + 1, 3), k = Math.min(300 / I.W, (H - 150) / top), cx = 470
  const X = (x) => cx + (x - I.W / 2) * k, Y = (z) => yG - z * k
  T(s, 20, 30, `${L("Bent rak pipa", "Pipe rack bent")} — ${L("lebar", "width")} ${fL(I.W)} · ${L("jarak bent", "bent spacing")} ${fL(I.S)} · ${L("angin melintang", "transverse wind")}`, { c: P.ink, fs: 13, b: true })
  ln(s, 30, yG, W - 30, yG, P.ink, 1.4)
  const cw = Math.max(I.bc * k, 6)
  ;[0, I.W].forEach((x) => { rect(s, X(x) - cw / 2, Y(R.htop), cw, R.htop * k, { fill: P.steel, stroke: P.ink, "stroke-width": 1 }); rect(s, X(x) - cw, yG, cw * 2, 14, { fill: P.conc, stroke: P.ink, "stroke-width": 1 }) })
  const Fmax = Math.max(...R.rows.map((r) => r.F), 1e-6)
  R.rows.forEach((r) => {
    const bh = Math.max(I.db * k, 5)
    rect(s, X(0), Y(r.z), I.W * k, bh, { fill: P.steel, stroke: P.ink, "stroke-width": 1 })
    // pipa: yang terbesar di sisi angin datang lalu beberapa lebih kecil
    if (r.D > 0) { let x = 0.25; const ds = [r.D, r.D * 0.7, r.D * 0.85, r.D * 0.55, r.D * 0.75]; for (let i = 0; x + ds[i % 5] < I.W - 0.15 && i < 12; i++) { const D = ds[i % 5]; s.append(sv("circle", { cx: X(x + D / 2).toFixed(1), cy: (Y(r.z) - D * k / 2).toFixed(1), r: Math.max(D * k / 2, 2).toFixed(1), fill: P.liqT, stroke: P.ink, "stroke-width": 1 })); x += D + 0.15 } }
    if (r.tr > 0) rect(s, X(0.2), Y(r.z + (r.D > 0 ? r.D : 0) + r.tr), (I.W - 0.4) * k, r.tr * k, { fill: "none", stroke: P.acc, "stroke-width": 1.8 })
    const zc = r.z + (r.D > 0 ? r.D / 2 : r.tr / 2), al = 30 + 90 * r.F / Fmax
    arrow(s, X(0) - cw - 12 - al, Y(zc), X(0) - cw - 10, Y(zc), P.wind, 2.4)
    if (!o.sk) halo(s, X(0) - cw - 14 - al, Y(zc) - 8, `${r.id}: ${fF(r.F)}`, P, { c: P.wind, a: "start", fs: 10.5, b: true })
    halo(s, X(I.W) + cw + 12, Y(r.z) + 4, `${r.id} · ${L("el.", "el.")} ${fL(r.z)}`, P, { c: P.mut, a: "start", fs: 10.5 })
  })
  dim(s, X(0), yG + 34, X(I.W), yG + 34, `${fL(I.W)}`, P)
  if (!o.sk) {
    // reaksi kolom
    ;[0, I.W].forEach((x) => { arrow(s, X(x) + 40, yG - 6, X(x) + 4, yG - 6, P.arw, 2); halo(s, X(x) + 44, yG - 12, `${fF(R.Vcol)}`, P, { c: P.arw, a: "start", fs: 10 }) })
    const tx = W - 290, rows = [[L("Geser dasar per bent", "Base shear per bent"), fF(R.V)], [L("Momen guling per bent", "Overturning per bent"), fM(R.M)], [L("Angin kolom (puncak)", "Column wind (top)"), fW(R.wTop)], [L("Memanjang per bent", "Longitudinal per bent"), fF(R.VL)]]
    rows.forEach(([a, b], i) => { T(s, tx, 62 + i * 20, a, { c: P.mut, fs: 10.5 }); T(s, W - 24, 62 + i * 20, b, { c: P.ink, fs: 10.5, b: true, a: "end" }) })
  }
  return s
}

// ---------------------------------------------------------------- deret peralatan (muka yang terkena angin melintang)
export function equipRow(rows, P, o = {}) {
  const W = 960, H = 470, s = root(W, H, P, L("Beban angin peralatan", "Wind on equipment"))
  const yG = H - 70, wOf = (r) => (r.sh === "ch" ? r.L : r.B), hOf = (r) => r.z0 + (r.sh === "ch" ? r.B : r.H)
  const gap = 2, tw = rows.reduce((a, r) => a + wOf(r), 0) + gap * (rows.length + 1), th = Math.max(...rows.map(hOf), 1)
  const k = Math.min((W - 80) / tw, (H - 170) / th), Y = (z) => yG - z * k
  T(s, 20, 30, L("Peralatan — tampak muka yang terkena angin (angin dari kiri)", "Equipment — faces struck by wind (wind from the left)"), { c: P.ink, fs: 13, b: true })
  ln(s, 20, yG, W - 20, yG, P.ink, 1.4)
  let x = 40 + gap * k
  const Fm = Math.max(...rows.map((r) => r.FT || 0), 1e-6)
  rows.forEach((r) => {
    const w0 = wOf(r) * k, hh = (r.sh === "ch" ? r.B : r.H) * k, yb = Y(r.z0)
    if (r.z0 > 0) rect(s, x + w0 * 0.1, yb, w0 * 0.8, r.z0 * k, { fill: P.conc, stroke: P.ink, "stroke-width": 1 })
    if (r.sh === "ch") { rect(s, x, yb - hh, w0, hh, { fill: P.machine, stroke: P.ink, "stroke-width": 1.4, rx: (hh / 2).toFixed(1) }) }
    else if (r.sh === "lat") {
      rect(s, x, yb - hh, w0, hh, { fill: "none", stroke: P.steel, "stroke-width": 2 })
      ln(s, x, yb, x + w0, yb - hh, P.steel, 1.4); ln(s, x, yb - hh, x + w0, yb, P.steel, 1.4)
    } else rect(s, x, yb - hh, w0, hh, { fill: r.sh === "box" ? P.machine2 : P.machine, stroke: P.ink, "stroke-width": 1.4, rx: r.sh === "cv" ? 3 : 0 })
    const zc = r.zc ?? r.z0 + hh / k / 2, al = Math.min(22 + 60 * (r.FT || 0) / Fm, gap * k - 12)
    arrow(s, x - 4 - al, Y(zc), x - 3, Y(zc), P.wind, 2.2)
    halo(s, x + w0 / 2, yG + 18, r.id || "–", P, { b: true, fs: 11 })
    if (!o.sk && r.FT != null) halo(s, x + w0 / 2, yb - hh - 10, fF(r.FT), P, { c: P.wind, b: true, fs: 10.5 })
    x += w0 + gap * k
  })
  return s
}

// ---------------------------------------------------------------- papan reklame / dinding pejal
export function signElev(R, I, P, o = {}) {
  const W = 960, H = 460, s = root(W, H, P, L("Beban angin papan reklame / dinding", "Wind on sign / wall"))
  const yG = H - 60, k = Math.min(520 / I.B, (H - 140) / I.h), x0 = 60, Y = (z) => yG - z * k
  T(s, 20, 30, `${L("Papan / dinding pejal", "Solid sign / wall")} — B ${fL(I.B)} · s ${fL(I.s)} · h ${fL(I.h)}`, { c: P.ink, fs: 13, b: true })
  ln(s, 20, yG, W - 20, yG, P.ink, 1.4)
  // tampak depan
  rect(s, x0, Y(I.h), I.B * k, I.s * k, { fill: R.kind === "open" ? "none" : P.concL, stroke: P.ink, "stroke-width": 1.8 })
  if (R.kind === "open") for (let i = 1; i < 8; i++) ln(s, x0 + I.B * k * i / 8, Y(I.h), x0 + I.B * k * i / 8, Y(I.h - I.s), P.steel, 1.2)
  const pw = Math.max(0.25 * k, 6)
  if (I.h - I.s > 0.01) [0.2, 0.8].forEach((f) => rect(s, x0 + I.B * k * f - pw / 2, Y(I.h - I.s), pw, (I.h - I.s) * k, { fill: P.steel, stroke: P.ink, "stroke-width": 1 }))
  const cxA = x0 + I.B * k / 2, cxB = x0 + I.B * k * 0.7, yc = Y(R.zc)
  s.append(sv("circle", { cx: cxA.toFixed(1), cy: yc.toFixed(1), r: 7, fill: P.arw })); halo(s, cxA, yc - 12, L("kasus A", "case A"), P, { c: P.arw, fs: 10.5, b: true })
  s.append(sv("circle", { cx: cxB.toFixed(1), cy: yc.toFixed(1), r: 7, fill: "none", stroke: P.arw, "stroke-width": 2 })); halo(s, cxB, yc + 22, L("kasus B (0,2B)", "case B (0.2B)"), P, { c: P.arw, fs: 10.5 })
  dim(s, x0, yG + 26, x0 + I.B * k, yG + 26, `B = ${fL(I.B)}`, P)
  // tampak samping
  const xs = x0 + I.B * k + 170
  rect(s, xs, Y(I.h), 10, I.s * k, { fill: P.concL, stroke: P.ink, "stroke-width": 1.6 })
  if (I.h - I.s > 0.01) rect(s, xs + 2, Y(I.h - I.s), 6, (I.h - I.s) * k, { fill: P.steel, stroke: P.ink })
  arrow(s, xs - 110, yc, xs - 4, yc, P.wind, 3)
  if (!o.sk) halo(s, xs - 112, yc - 10, `F ${fF(R.F)}`, P, { c: P.wind, a: "start", b: true, fs: 11.5 })
  dim(s, xs + 40, Y(0), xs + 40, Y(I.h), "", P, 0, true); T(s, xs + 48, (Y(0) + Y(I.h)) / 2, `h ${fL(I.h)}`, { c: P.mut, fs: 11 })
  dim(s, xs - 40, Y(I.h - I.s), xs - 40, Y(I.h), "", P, 0, true); T(s, xs - 48, (Y(I.h - I.s) + Y(I.h)) / 2 + 18, `s ${fL(I.s)}`, { c: P.mut, fs: 11, a: "end" })
  if (!o.sk) [[L("Cf (kasus A & B)", "Cf (cases A & B)"), nf(R.Cf, 3)], ["qh·Kd", qTxt(R.qh)], ["F", fF(R.F)], [L("M di tanah", "M at grade"), fM(R.Mg)], [L("Torsi kasus B", "Torsion case B"), fM(R.T)]].forEach(([a, b], i) => { T(s, W - 260, 64 + i * 20, a, { c: P.mut, fs: 10.5 }); T(s, W - 24, 64 + i * 20, b, { c: P.ink, fs: 10.5, b: true, a: "end" }) })
  return s
}

// ---------------------------------------------------------------- 3D (angin ke arah +X)
const MODES = () => [{ id: "w", lab: L("Struktur + angin", "Structure + wind"), show: ["s", "f", "p", "w", "lab"] }, { id: "s", lab: L("Struktur", "Structure"), show: ["s", "f", "p", "lab"] }]
function arrow3(S, a, b, r = 0.12) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L0 = Math.hypot(...d) || 1, hl = Math.min(r * 3.2, L0 * 0.45), c = d.map((v, i) => b[i] - v / L0 * hl)
  S.line(a, c, "acc", 2.2, { g: "w" })
  S.cone(c, b, r, 0.002, "acc", { n: 10, g: "w", cap1: false })
}
// kamera dari sisi angin datang (−X, −Y) supaya panah tekanan terlihat
const scene = (t) => new Scene({ title: t, modes: MODES(), view: { yaw: -38, pitch: 22 } })

export function bld3d(R, I) {
  const S = scene(L("Gedung — angin tegak lurus bubungan", "Building — wind normal to ridge")), Lx = I.By, Ly = I.Bx, He = R.He, rise = R.rise
  S.box(-0.3, -0.3, -0.3, Lx + 0.3, Ly + 0.3, 0, "conc", { g: "f" })
  S.prism([[0, 0], [Lx, 0], [Lx, Ly], [0, Ly]], 0, He, "wall", { g: "s", top: rise <= 0.01, topM: "roof" })
  if (rise > 0.01) {
    S.face([[0, 0, He], [Lx / 2, 0, He + rise], [Lx / 2, Ly, He + rise], [0, Ly, He]], "roof", { g: "s" })
    S.face([[Lx, 0, He], [Lx, Ly, He], [Lx / 2, Ly, He + rise], [Lx / 2, 0, He + rise]], "roof", { g: "s" })
    S.face([[0, 0, He], [Lx, 0, He], [Lx / 2, 0, He + rise]], "wallD", { g: "s" })
    S.face([[Lx, Ly, He], [0, Ly, He], [Lx / 2, Ly, He + rise]], "wallD", { g: "s" })
  }
  const d = R.dirs[0], pMax = Math.max(qd(R.w, He) * R.G * 0.8, 1e-6), sc = Math.min(Lx, He) * 0.45 / pMax
  for (const y of [Ly * 0.2, Ly * 0.5, Ly * 0.8]) for (const f of [0.15, 0.45, 0.8]) { const z = He * f, p = qd(R.w, z) * R.G * 0.8; arrow3(S, [-0.2 - p * sc, y, z], [-0.15, y, z], 0.14) }
  for (const y of [Ly * 0.3, Ly * 0.7]) { const p = Math.abs(d.pLee); arrow3(S, [Lx + 0.15, y, He * 0.5], [Lx + 0.15 + p * sc, y, He * 0.5], 0.14) }
  for (const y of [Ly * 0.3, Ly * 0.7]) { const p = Math.abs(R.qh * R.G * d.roof[0].Cp); arrow3(S, [Lx * 0.25, y, He + rise / 2 + 0.2], [Lx * 0.25, y, He + rise / 2 + 0.2 + p * sc], 0.14) }
  S.label([-0.6 - pMax * sc, Ly * 0.5, He * 0.85], L("angin", "wind"), { k: "txt" })
  S.label([Lx / 2, Ly, He + rise], `${fL(I.Bx)} × ${fL(I.By)} · h ${fL(R.h)}`, { k: "tag" })
  S.label([0, Ly * 0.15, He * 0.5], `V ${fF(d.Vd)}`, { k: "tag" })
  return S
}
export function stack3d(R, I) {
  const S = scene(L("Cerobong / bejana tegak", "Stack / vertical vessel")), Dm = Math.max(...R.segs.map((g) => g.De))
  S.box(-Dm * 0.8, -Dm * 0.8, -0.5, Dm * 0.8, Dm * 0.8, I.z0, "conc", { g: "f" })
  R.segs.forEach((g, i) => S.cyl([0, 0, I.z0 + g.z0], [0, 0, I.z0 + g.z1], g.De / 2, i === 0 ? "steelL" : "steel", { n: 24, g: "s", seg: 3 }))
  for (const p of R.plats) S.cyl([0, 0, I.z0 + p.zr - 0.05], [0, 0, I.z0 + p.zr], Dm / 2 + 0.9, "galv", { n: 24, g: "p", op: 0.85 })
  const wMax = Math.max(...R.strips.map((t) => t.wl), 1e-6), sc = Math.max(R.Ht * 0.18, 2) / wMax, na = Math.min(10, Math.max(4, Math.round(R.Ht / 3)))
  for (let i = 0; i < na; i++) {
    const zr = R.Ht * (i + 0.5) / na, t = R.strips.reduce((a, b) => (Math.abs(b.z - zr) < Math.abs(a.z - zr) ? b : a)), g = R.segs.find((q) => zr >= q.z0 && zr <= q.z1) || R.segs[0]
    arrow3(S, [-g.De / 2 - 0.15 - t.wl * sc, 0, I.z0 + zr], [-g.De / 2 - 0.1, 0, I.z0 + zr], Math.max(0.1, Dm * 0.06))
  }
  S.label([0, 0, I.z0 + R.Ht + 0.6], `${fL(R.Ht)} · V ${fF(R.V)}`, { k: "tag" })
  return S
}
export function rack3d(R, I) {
  const S = scene(L("Rak pipa", "Pipe rack")), nb = Math.max(2, Math.min(12, Math.round(I.nb || 4))), ys = Array.from({ length: nb }, (_, i) => i * I.S)
  const top = R.htop, bc = Math.max(I.bc, 0.15), db = Math.max(I.db, 0.15)
  for (const y of ys) {
    for (const x of [0, I.W]) { S.ibar([x, y, 0], [x, y, top], bc, bc, 0.012, 0.008, "steel", { g: "s" }); S.box(x - 0.35, y - 0.35, -0.6, x + 0.35, y + 0.35, 0.15, "conc", { g: "f" }) }
    for (const r of R.rows) S.ibar([0, y, r.z - db / 2], [I.W, y, r.z - db / 2], db, db * 0.5, 0.01, 0.007, "steel", { g: "s" })
  }
  for (const r of R.rows) {
    for (const x of [0, I.W]) S.ibar([x, ys[0], r.z - db / 2], [x, ys[nb - 1], r.z - db / 2], Math.max(I.ds, 0.15), Math.max(I.ds, 0.15) * 0.5, 0.008, 0.006, "steelL", { g: "s" })
    if (r.D > 0) { let x = 0.25; const ds = [r.D, r.D * 0.7, r.D * 0.85, r.D * 0.55, r.D * 0.75]; for (let i = 0; i < 10 && x + ds[i % 5] < I.W - 0.15; i++) { const D = ds[i % 5]; S.cyl([x + D / 2, -I.S * 0.4, r.z + D / 2], [x + D / 2, ys[nb - 1] + I.S * 0.4, r.z + D / 2], D / 2, "pipe", { n: 12, g: "p" }); x += D + 0.15 } }
    if (r.tr > 0) { const z0 = r.z + (r.D > 0 ? r.D + 0.1 : 0), tw = Math.min(0.6, I.W / 3); S.box(I.W - 0.2 - tw, -I.S * 0.4, z0, I.W - 0.2, ys[nb - 1] + I.S * 0.4, z0 + r.tr, "galv", { g: "p" }) }
  }
  const Fm = Math.max(...R.rows.map((r) => r.F), 1e-6)
  for (const y of ys) for (const r of R.rows) { const zc = r.z + (r.D > 0 ? r.D / 2 : r.tr / 2), al = 0.8 + 2.4 * r.F / Fm; arrow3(S, [-0.4 - al, y, zc], [-0.35, y, zc], 0.13) }
  R.rows.forEach((r, i) => S.label([-0.3, ys[Math.min(i, ys.length - 1)] - 0.3, r.z], `${r.id} · ${fF(r.F)}`, { k: "tag" }))
  return S
}
export function equip3d(rows) {
  const S = scene(L("Peralatan", "Equipment"))
  let y = 0
  for (const r of rows) {
    const w = r.sh === "ch" ? r.L : r.B, d = r.sh === "ch" ? r.B : r.sh === "box" || r.sh === "lat" ? Math.max(r.L, 0.3) : r.B, yc = y + w / 2
    if (r.z0 > 0) S.box(-d / 2 - 0.15, y - 0.1, -0.3, d / 2 + 0.15, y + w + 0.1, r.z0, "conc", { g: "f" })
    if (r.sh === "cv") S.cyl([0, yc, r.z0], [0, yc, r.z0 + r.H], r.B / 2, "eq", { n: 22, g: "s" })
    else if (r.sh === "ch") S.cyl([0, y, r.z0 + r.B / 2], [0, y + r.L, r.z0 + r.B / 2], r.B / 2, "eq", { n: 22, g: "s" })
    else if (r.sh === "box") S.box(-d / 2, y, r.z0, d / 2, y + w, r.z0 + r.H, "eq2", { g: "s" })
    else {
      const z1 = r.z0 + r.H
      for (const [a, b] of [[-d / 2, y], [d / 2, y], [-d / 2, y + w], [d / 2, y + w]]) S.bar([a, b, r.z0], [a, b, z1], 0.15, 0.15, "steel", { g: "s" })
      for (const z of [r.z0 + 0.1, z1]) { S.bar([-d / 2, y, z], [d / 2, y, z], 0.15, 0.15, "steel", { g: "s" }); S.bar([-d / 2, y + w, z], [d / 2, y + w, z], 0.15, 0.15, "steel", { g: "s" }); S.bar([-d / 2, y, z], [-d / 2, y + w, z], 0.15, 0.15, "steel", { g: "s" }); S.bar([d / 2, y, z], [d / 2, y + w, z], 0.15, 0.15, "steel", { g: "s" }) }
    }
    const zc = r.zc ?? r.z0 + r.H / 2
    arrow3(S, [-d / 2 - 2.2, yc, zc], [-d / 2 - 0.15, yc, zc], 0.14)
    S.label([0, yc, r.z0 + (r.sh === "ch" ? r.B : r.H) + 0.4], `${r.id} · ${fF(r.FT)}`, { k: "tag" })
    y += w + 1.5
  }
  return S
}
export function sign3d(R, I) {
  const S = scene(L("Papan reklame / dinding", "Sign / wall")), zb = I.h - I.s
  for (const f of [0.2, 0.8]) { const y = I.B * f; if (zb > 0.01) S.bar([0, y, 0], [0, y, zb + I.s * 0.5], 0.25, 0.25, "steel", { g: "s" }); S.box(-0.5, y - 0.5, -0.8, 0.5, y + 0.5, 0.1, "conc", { g: "f" }) }
  S.box(0.13, 0, zb, 0.33, I.B, I.h, R.kind === "open" ? "steelL" : "wall", { g: "s", op: R.kind === "open" ? 0.5 : 1 })
  for (const f of [0.2, 0.5, 0.8]) arrow3(S, [-2.4, I.B * f, R.zc], [-0.2, I.B * f, R.zc], 0.15)
  S.label([0.3, I.B / 2, I.h + 0.4], `F ${fF(R.F)}`, { k: "tag" })
  return S
}
