// Model 3D modul Desain selain gedung (gedung_3d.js): tangki, vessel, peralatan dinamis, trafo, kelompok tiang, pipe support,
// power pole dan drainase. Ukuran dari masukan & hasil run() modul; z = 0 muka tanah, x/y denah. Ditampilkan lewat fig3d (view3d.js).
import { L, nf } from "./core.js"
import { Scene, V3 } from "./view3d.js"
import { planPoly, pedPoly } from "./footing.js"
import { guyGeom } from "./pole.js"

const D2R = Math.PI / 180
const lvl = (S, p, z, t) => S.label([p[0], p[1], z], t ?? (Math.abs(z) < 1e-6 ? "±0,00" : `${z > 0 ? "+" : "−"}${nf(Math.abs(z), 2)}`), { k: "lvl", g: "lab" })

// ---------------------------------------------------------------- pembantu umum
// cincin beton (ringwall) r0..r1, z0..z1; dipotong di z = 0 supaya lapis bawah/atas tanah benar
function annulus(S, r0, r1, z0, z1, m, o = {}) {
  if (z0 < -1e-6 && z1 > 1e-6) { annulus(S, r0, r1, z0, 0, m, { ...o, top: false }); annulus(S, r0, r1, 0, z1, m, { ...o, bot: false }); return }
  const n = o.n || 48, P = (r, a, z) => [r * Math.cos(a), r * Math.sin(a), z], g = o.g
  for (let i = 0; i < n; i++) {
    const a0 = 2 * Math.PI * i / n, a1 = 2 * Math.PI * (i + 1) / n
    S.face([P(r1, a0, z0), P(r1, a1, z0), P(r1, a1, z1), P(r1, a0, z1)], m, { g, ed: [true, false, true, false] })
    if (r0 > 1e-6) S.face([P(r0, a0, z0), P(r0, a1, z0), P(r0, a1, z1), P(r0, a0, z1)], m, { g, ed: [true, false, true, false] })
    if (o.top !== false) S.face([P(r0, a0, z1), P(r1, a0, z1), P(r1, a1, z1), P(r0, a1, z1)], m, { g, ed: [false, true, false, true] })
    if (o.bot !== false) S.face([P(r0, a0, z0), P(r1, a0, z0), P(r1, a1, z0), P(r0, a1, z0)], m, { g, ed: [false, true, false, true] })
  }
}
// tiang (pipa baja / bor) dari kepala zt ke bawah sepanjang Ls
function pileCyl(S, x, y, zt, Ls, D, kind, o = {}) {
  S.cyl([x, y, zt], [x, y, zt - Ls], D / 2, kind === "bored" ? "conc" : "steel", { g: o.g || "fdn", n: o.n || 14, seg: 99, cap0: false })
  // tiang helical: pelat helix dari bawah, jarak 3 × diameter helix di bawahnya
  if (kind === "helical" && o.hel) { let z = zt - Ls + 0.25; o.hel.forEach((Dh) => { if (z < zt - 0.3) S.cyl([x, y, z - 0.02], [x, y, z + 0.02], Dh / 2, "galv", { g: o.g || "fdn", n: o.n || 14, seg: 99 }); z += 3 * Dh }) }
}
// telapak/pile cap + lantai kerja + pedestal + tiang dari model pondasi m (footing.js); (ox, oy) = pusat telapak di dunia
function fdnM(S, m, o = {}) {
  const ox = o.ox || 0, oy = o.oy || 0, Df = m.Df, t = m.t, g = "fdn"
  const poly = planPoly(m.shape || "rect", m.B, m.L ?? m.B).map(([x, y]) => [ox + x, oy + y])
  S.prism(poly, -Df, -Df + t, "conc", { g })
  const lean = planPoly(m.shape || "rect", m.B + 0.1, (m.L ?? m.B) + 0.1).map(([x, y]) => [ox + x, oy + y])
  S.prism(lean, -Df - 0.05, -Df, "lean", { g, top: false })
  if (o.peds !== false) for (const p of m.peds || []) {
    const z0 = -Df + t, z1 = z0 + (p.h || 0); if (z1 - z0 < 0.01) continue
    if (p.shape === "circle") S.cyl([ox + p.x, oy + p.y, z0], [ox + p.x, oy + p.y, z1], p.bx / 2, "conc", { g, n: 28, seg: 99 })
    else S.prism(pedPoly(p).map(([x, y]) => [ox + x, oy + y]), z0, z1, "conc", { g })
  }
  const piles = Array.isArray(m.piles) ? m.piles : []
  if (piles.length) {
    const D = m.pileD || o.pD || 0.4, Lp = o.pL || 12, Ls = Math.min(Lp, o.pShow ?? 4)
    piles.forEach((p) => pileCyl(S, ox + p.x, oy + p.y, -Df, Ls, D, o.pk, { n: piles.length > 120 ? 8 : 14 }))
    if (o.lab !== false) S.label([ox + piles[0].x, oy + piles[0].y, -Df - Ls * 0.7], `${piles.length} ${L("tiang", "piles")} Ø${nf(D * 1000, 0)} L ${nf(Lp, 1)} m${Lp > Ls + 0.01 ? L(" (dipotong)", " (cut)") : ""}`, { g: "lab" })
  }
  if (o.lab !== false) {
    const cnr = poly.reduce((a, p) => (p[0] - p[1] > a[0] - a[1] ? p : a), poly[0])
    S.label([cnr[0], cnr[1], -Df + t], `${o.name || (piles.length ? "Pile cap" : L("Telapak", "Footing"))} ${nf(m.B, 2)}×${nf(m.L ?? m.B, 2)}×${nf(t, 2)} m`, { g: "lab" })
    const p0 = o.peds !== false && (m.peds || [])[0]
    if (p0 && p0.h > 0.05) S.label([ox + p0.x + p0.bx / 2, oy + p0.y, -Df + t + p0.h * 0.6], `Pedestal ${nf(p0.bx, 2)}${p0.shape === "rect" ? "×" + nf(p0.by ?? p0.bx, 2) : ""} m`, { g: "lab" })
  }
}
// lapisan tanah sebagai dua dinding potongan di sisi belakang (y = y1 dan x = x0); z0 = elevasi atas lapis pertama
function strata(S, layers, z0, depth, box, gwt) {
  const [x0, x1, y0, y1] = box
  let z = 0
  for (const ly of layers || []) {
    if (z >= depth) break
    const zb = Math.min(z + ly.h, depth), m = ly.fill ? "fillS" : ly.type === "clay" ? "clay" : "sand", za = z0 - z, zc = z0 - zb
    S.face([[x0, y1, za], [x1, y1, za], [x1, y1, zc], [x0, y1, zc]], m, { g: "soil", op: 0.5, ed: [true, false, true, false] })
    S.face([[x0, y0, za], [x0, y1, za], [x0, y1, zc], [x0, y0, zc]], m, { g: "soil", op: 0.5, ed: [true, false, true, false] })
    if (zb - z > 0.8) S.label([x0, y0 + 0.08 * (y1 - y0), (za + zc) / 2], ly.type === "clay" ? `${L("Lempung", "Clay")} cu ${nf(ly.cu, 0)} kPa` : `${L("Pasir", "Sand")} φ ${nf(ly.phi, 0)}°`, { k: "txt", g: "lab", c: "ink" })
    z = zb
  }
  if (gwt != null && isFinite(gwt) && gwt < depth) {
    S.plane(x0, y0, x1, y1, z0 - gwt, "water", { g: "soil", op: 0.14, ed: false, cell: 3 })
    S.label([x1, y0, z0 - gwt], L(`MAT −${nf(gwt - z0, 2)}`, `GWT −${nf(gwt - z0, 2)}`), { k: "lvl", g: "lab", c: "water" })
  }
}
// garis dibagi per ≤ step m supaya urutan gambar terhadap bidang (cangkang bejana) benar
function sline(S, a, b, m, w, o = {}, step = 0.5) {
  const n = Math.max(1, Math.ceil(V3.len(V3.sub(b, a)) / step))
  for (let i = 0; i < n; i++) S.line(V3.lerp(a, b, i / n), V3.lerp(a, b, (i + 1) / n), m, w, o)
}
// cincin sebagian (platform / bordes): jari-jari r0..r1, sudut a0..a1 (rad), z0..z1
function sector(S, r0, r1, a0, a1, z0, z1, m, o = {}) {
  const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 0.14)), P = (r, a, z) => [r * Math.cos(a), r * Math.sin(a), z], g = o.g
  for (let i = 0; i < n; i++) {
    const p = a0 + (a1 - a0) * i / n, q = a0 + (a1 - a0) * (i + 1) / n
    S.face([P(r0, p, z1), P(r1, p, z1), P(r1, q, z1), P(r0, q, z1)], m, { g, ed: [false, true, false, true] })
    S.face([P(r0, p, z0), P(r1, p, z0), P(r1, q, z0), P(r0, q, z0)], m, { g, ed: false })
    S.face([P(r1, p, z0), P(r1, q, z0), P(r1, q, z1), P(r1, p, z1)], m, { g, ed: [true, false, true, false] })
  }
  for (const a of [a0, a1]) S.face([P(r0, a, z0), P(r1, a, z0), P(r1, a, z1), P(r0, a, z1)], m, { g })
}
// pagar pengaman di tepi busur jari-jari r, sudut a0..a1: tiang tiap ≤ 1,5 m, sandaran 1,07 m & tengah 0,55 m (OSHA 1910.29)
function railArc(S, r, a0, a1, z, m, o = {}) {
  const arc = Math.abs(a1 - a0) * r, n = Math.max(2, Math.ceil(arc / 0.4)), np = Math.max(1, Math.ceil(arc / 1.5))
  const P = (a, dz) => [r * Math.cos(a), r * Math.sin(a), z + dz]
  for (const h of [1.07, 0.55]) S.pline(Array.from({ length: n + 1 }, (_, i) => P(a0 + (a1 - a0) * i / n, h)), m, h > 1 ? 1.6 : 1.1, o)
  for (let i = 0; i <= np; i++) { const a = a0 + (a1 - a0) * i / np; sline(S, P(a, 0), P(a, 1.07), m, 1.4, o) }
}
// jalur pipa lewat titik-titik; belokan dibulatkan (Bezier, ≈ elbow jari-jari rb); flens di ujung bila o.fl
function pipeRun(S, pts, r, m, o = {}) {
  const rb = o.rb ?? 3 * r, out = [pts[0]]
  for (let i = 1; i < pts.length - 1; i++) {
    const A = pts[i - 1], B = pts[i], C = pts[i + 1], li = V3.len(V3.sub(B, A)), lo = V3.len(V3.sub(C, B))
    const t = Math.min(rb, li / 2, lo / 2), p = V3.lerp(B, A, t / li), q = V3.lerp(B, C, t / lo)
    for (let k = 0; k <= 6; k++) { const u = k / 6; out.push(V3.add(V3.add(V3.mul(p, (1 - u) * (1 - u)), V3.mul(B, 2 * u * (1 - u))), V3.mul(q, u * u))) }
  }
  out.push(pts[pts.length - 1])
  for (let i = 1; i < out.length; i++) if (V3.len(V3.sub(out[i], out[i - 1])) > 1e-4) S.cyl(out[i - 1], out[i], r, m, { g: o.g, n: o.n || 12, seg: 1.2, cap: false, capEdge: false })
  if (o.fl) for (const [a, b] of [[pts[0], pts[1]], [pts[pts.length - 1], pts[pts.length - 2]]]) { const e = V3.nrm(V3.sub(b, a)); S.cyl(V3.add(a, V3.mul(e, 0.02)), V3.add(a, V3.mul(e, 0.07)), r * 1.7, "galv", { g: o.g, n: o.n || 12 }) }
}

// profil I vertikal dengan badan searah x (sumbu kuat di bidang x–z); d, bf, tf, tw dalam m
function ibarX(S, a, b, d, bf, tf, tw, m, o = {}) {
  for (const sg of [-1, 1]) S.bar(a, b, tf, bf, m, { ...o, off: [sg * (d / 2 - tf / 2), 0] })
  S.bar(a, b, Math.max(d - 2 * tf, 0.001), tw, m, o)
}

// ---------------------------------------------------------------- tangki timbun
// geometri tangga putar tangki: naik ≤ 200 mm (jumlah anak tangga dibulatkan ke atas), injak 250 mm di garis jalan, lebar 800 mm
export function stairGeom(Hs, R0) {
  const nT = Math.max(4, Math.ceil(Hs / 0.2 - 1e-9)), hR = Hs / nT, run = 0.25, rI = R0 + 0.08, rO = rI + 0.8, rW = (rI + rO) / 2
  return { nT, hR, run, rI, rO, rW, sweep: nT * run / rW, deg: Math.atan(hR / run) / D2R, blondel: 2 * hR + run }
}
export function tank3d(I, out) {
  const pring = out.type === "pring", ring = out.type === "ring" || pring, piled = out.type === "piled", Rr = out.R || {}
  const hel = I.pk === "helical" ? (Array.isArray(I.pHel) && I.pHel.length ? I.pHel : [300, 350, 400]).map((v) => v / 1000) : null
  const base = I.z0 ?? 0.3, Hs = I.Hs, hr = out.T ? out.T.hr : I.D / 2 * Math.tan((I.slope || 9.5) * D2R), R0 = I.D / 2
  const nm = I.preset === "wash" ? "Wash Tank" : I.preset === "surge" ? "Surge Tank" : L("Tangki", "Tank")
  const all = ["fdn", "shell", "roof", "acc", "lab"]
  const S = new Scene({ title: `${nm} Ø${nf(I.D, 2)} × ${nf(Hs, 2)} m · ${pring ? L("ringwall di atas tiang", "ringwall on piles") : ring ? "Ringwall" : piled ? L("pelat di atas tiang", "slab on piles") : L("pelat penuh", "full slab")}`, view: { yaw: 30, pitch: 20 },
    modes: [{ id: "ext", lab: L("Tampak", "Exterior"), show: all }, { id: "cut", lab: L("Isi cairan", "Liquid"), show: [...all, "liq"], op: { shell: 0.18, roof: 0.18, acc: 0.5 } }] })
  const rb = pring ? Rr.b : I.rb
  const Rs = ring ? R0 + Math.max(pring ? 0 : I.rbf || 0, rb) / 2 : (Rr.Ds || I.D + 2 * (I.proj || 0)) / 2, rG = Rs + 1.5
  S.veil = [-rG, -rG, rG, rG, "soil", 0.3]
  if (ring) {
    const zb = base - I.rh
    annulus(S, R0 - rb / 2, R0 + rb / 2, zb, base, "conc", { g: "fdn" })
    if (!pring && (I.rbf || 0) > rb) annulus(S, R0 - I.rbf / 2, R0 + I.rbf / 2, zb, zb + (I.rtf || 0.4), "conc", { g: "fdn" })
    S.cyl([0, 0, base - Math.min(I.hpad || 0.6, I.rh)], [0, 0, base - 0.02], R0 - rb / 2, "gravel", { g: "fdn", n: 48, seg: 99, cap: false })
    S.label([R0 + rb / 2, 0, base - I.rh * 0.4], `Ringwall ${nf(rb, 2)} × ${nf(I.rh, 2)} m${!pring && I.rbf > rb ? ` · ${L("telapak", "footing")} ${nf(I.rbf, 2)} m` : ""}`, { g: "lab" })
    if (pring && Rr.m && Rr.m.piles) {
      const D = Rr.D || (I.pD || 400) / 1000, Lp = I.pL || 18, Ls = Math.min(Lp, Math.max(Hs * 0.6, 4)), np = Rr.m.piles.length
      Rr.m.piles.forEach((p) => pileCyl(S, p.x, p.y, zb, Ls, D, I.pk, { n: np > 120 ? 8 : 12, hel }))
      const p0 = Rr.m.piles.reduce((a, p) => (p.x - p.y > a.x - a.y ? p : a), Rr.m.piles[0])
      S.label([p0.x, p0.y, zb - Ls * 0.6], `${np} ${L("tiang", "piles")}${hel ? " helical" : ""} Ø${nf(D * 1000, 0)} L ${nf(Lp, 1)} m · ${Rr.nRows} ${L("baris", "row")}${Lp > Ls ? L(" (dipotong)", " (cut)") : ""}`, { g: "lab" })
    }
  } else {
    S.cyl([0, 0, base - I.sh], [0, 0, base], Rs, "conc", { g: "fdn", n: 48, seg: 99 })
    S.label([Rs * 0.7, -Rs * 0.7, base], `${L("Pelat", "Slab")} Ø${nf(2 * Rs, 2)} × ${nf(I.sh, 2)} m`, { g: "lab" })
    if (piled && Rr.m && Rr.m.piles) {
      const D = Rr.D || (I.pD || 400) / 1000, Lp = I.pL || 18, Ls = Math.min(Lp, Math.max(Hs * 0.6, 4)), np = Rr.m.piles.length
      Rr.m.piles.forEach((p) => pileCyl(S, p.x, p.y, base - I.sh, Ls, D, I.pk, { n: np > 120 ? 8 : 12, hel }))
      const p0 = Rr.m.piles.reduce((a, p) => (p.x - p.y > a.x - a.y ? p : a), Rr.m.piles[0])
      S.label([p0.x, p0.y, base - I.sh - Ls * 0.6], `${np} ${L("tiang", "piles")}${hel ? " helical" : ""} Ø${nf(D * 1000, 0)} L ${nf(Lp, 1)} m${Lp > Ls ? L(" (dipotong)", " (cut)") : ""}`, { g: "lab" })
    }
  }
  // shell, sambungan pelat tiap 2,44 m, atap kerucut, bibir atap
  S.cyl([0, 0, base], [0, 0, base + Hs], R0, "trim", { g: "shell", n: 48, seg: 1.6, cap: false })
  for (let z = base + 2.44; z < base + Hs - 0.2; z += 2.44) S.cyl([0, 0, z - 0.012], [0, 0, z + 0.012], R0 + 0.006, "galv", { g: "shell", n: 48, cap: false, capEdge: false })
  S.cone([0, 0, base + Hs], [0, 0, base + Hs + hr], R0 + 0.05, 0.02, "galv", { g: "roof", n: 48, seg: hr / Math.max(2, Math.ceil(R0 / 3)), cap: false })
  S.cyl([0, 0, base + Hs - 0.06], [0, 0, base + Hs + 0.04], R0 + 0.07, "galv", { g: "roof", n: 48, cap: false })
  if (I.roof === "col" && (I.nCol || 0) > 0) {
    const nc = I.nCol, pos = nc === 1 ? [[0, 0]] : [[0, 0], ...Array.from({ length: nc - 1 }, (_, k) => [R0 * 0.5 * Math.cos(2 * Math.PI * k / (nc - 1)), R0 * 0.5 * Math.sin(2 * Math.PI * k / (nc - 1))])]
    pos.forEach(([x, y]) => S.cyl([x, y, base], [x, y, base + Hs + hr * (1 - Math.hypot(x, y) / R0)], 0.11, "steel", { g: "liq", n: 12, seg: 99 }))
  }
  // tangga putar (API 650 Tabel 5.19: sudut ≤ 50°, lebar ≥ 710 mm, 2·naik + injak 610–660 mm): naik ≤ 200 mm, injak 250 mm di garis jalan → ±39°.
  // Anak tangga grating tanpa tegak, ibu tangga dalam (dekat shell, celah 80 mm ≤ 200 mm → sandaran cukup di sisi luar) & luar, bordes atas + pagar tepi atap.
  const sw = stairGeom(Hs, R0), { nT, hR, run, rI, rO, rW, sweep } = sw, aS = -1.05 + Math.min(sweep, 2.6) / 2   // tangga melintang di muka depan pandangan awal
  const ak = (k) => aS - sweep * k / nT, Pz = (r, a, z) => [r * Math.cos(a), r * Math.sin(a), z]
  const at = (r, k, dz = 0) => Pz(r, ak(k), base + hR * k + dz)
  for (let k = 1; k < nT; k++) { const a = ak(k - 0.5), z = base + hR * k; S.bar(Pz(rI, a, z), Pz(rO, a, z), run * 1.02, 0.035, "galv", { g: "acc", seg: 9 }) }
  for (const r of [rI - 0.012, rO + 0.012]) for (let k = 1; k <= nT; k++) S.bar(at(r, k - 1, -0.09), at(r, k, -0.09), 0.012, 0.2, "steel", { g: "acc", seg: 9, cap: false })
  const rH = rO + 0.03
  S.pline(Array.from({ length: nT + 1 }, (_, k) => at(rH, k, 0.95)), "steel", 1.6, { g: "acc" })
  S.pline(Array.from({ length: nT + 1 }, (_, k) => at(rH, k, 0.5)), "steel", 1.1, { g: "acc" })
  for (let k = 0; k <= nT; k += Math.max(1, Math.round(1.5 / run))) sline(S, at(rH, k), at(rH, k, 0.95), "steel", 1.4, { g: "acc" })
  // bordes atas (± 1,2 m) di puncak shell + pagar luar & ujung; pagar tepi atap 120° dari bordes
  const zL = base + Hs, aL0 = ak(nT), aL1 = aL0 - 1.2 / rW
  sector(S, rI, rO, aL1, aL0, zL - 0.05, zL, "galv", { g: "acc" })
  railArc(S, rH, aL1, aL0, zL, "steel", { g: "acc" })
  sline(S, Pz(rI, aL1, zL + 1.07), Pz(rH, aL1, zL + 1.07), "steel", 1.6, { g: "acc" })
  railArc(S, R0 - 0.06, aL1, aL1 - 2 * Math.PI / 3, zL, "steel", { g: "acc" })
  S.label(at(rO, Math.round(nT * 0.35)), `${L("Tangga putar", "Spiral stair")} ${nf(sw.deg, 0)}° · ${L("naik", "rise")} ${nf(hR * 1000, 0)} / ${L("injak", "run")} ${nf(run * 1000, 0)} mm`, { g: "lab" })
  S.cyl([0, 0, base + 0.01], [0, 0, base + I.H], R0 * 0.992, "liq", { g: "liq", n: 48, seg: 1.6, op: 0.85 })
  S.label([R0 * Math.cos(-0.3), R0 * Math.sin(-0.3), base + I.H], `${L("Muka cairan", "Liquid level")} H ${nf(I.H, 2)} m`, { g: "lab" })
  S.label([R0 * Math.cos(-0.55), R0 * Math.sin(-0.55), base + Hs * 0.55], `Shell Ø${nf(I.D, 2)} m, t ${nf(I.tShell, 0)} mm`, { g: "lab" })
  S.label([0, 0, base + Hs + hr], `${L("Atap kerucut", "Cone roof")} ${nf(I.slope || 9.5, 1)}°${I.roof === "col" ? ` · ${L("kolom atap", "roof columns")} ×${I.nCol}` : ""}`, { g: "lab" })
  lvl(S, [rG, 0], 0); lvl(S, [rG, 0], base + Hs)
  return S
}

// ---------------------------------------------------------------- vessel tegak / separator horizontal
export function vessel3d(I, out) {
  const vert = I.kind === "v", res = out.res || []
  const foots = res.length > 1 ? [-I.Ls / 2, I.Ls / 2] : [0]
  const nm = vert ? (I.preset === "gasboot" ? "Gas Boot" : I.preset === "iar" ? "Instrument Air Receiver" : L("Vessel tegak", "Vertical vessel")) : "Separator"
  const S = new Scene({ title: vert ? `${nm} Ø${nf(I.D, 2)} × ${nf(I.H, 2)} m` : `${nm} Ø${nf(I.D, 2)} × ${nf(I.Ltt, 2)} m T/T · Ls ${nf(I.Ls, 2)} m`, view: { yaw: 32, pitch: 20 } })
  res.forEach(({ m }, i) => fdnM(S, m, { ox: foots[i] ?? 0, pD: (I.pD || 400) / 1000, pL: I.pL, pk: I.pk, lab: i === 0 }))
  const z0 = I.t + I.hp - I.Df
  const rG = Math.max(I.B || 3, (I.Ls || 0) + (I.B || 0), I.Ltt || 0) / 2 + 1.2
  S.veil = [-rG, -rG, rG, rG, "soil", 0.3]
  if (vert) {
    const gb = I.preset === "gasboot", Rr = I.D / 2, zTop = z0 + I.H, zT = zTop - I.D / 4, zg = Math.max(z0, 0)
    const hsk = Math.min(Math.max(I.hsk ?? Math.min(I.H * 0.12, 1.2), 0.2), I.H * 0.45), zs = z0 + hsk
    const shM = gb ? "paint" : "trim", G = { g: "eq" }
    // titik di sudut a, jari-jari r, geser menyamping s (tegak lurus jari-jari), elevasi z
    const P = (a, r, s, z) => [r * Math.cos(a) - s * Math.sin(a), r * Math.sin(a) + s * Math.cos(a), z]
    const zHead = (r) => zT + I.D / 4 * Math.sqrt(Math.max(0, 1 - (r / Rr) ** 2))
    // sudut denah: muka depan pandangan awal ≈ −60°
    const aA = -60 * D2R, aLad = -105 * D2R, aP = 25 * D2R, aO = -140 * D2R, aM = -172 * D2R
    // skirt: base ring, kursi baut angkur (pelat atas + 2 gusset), bukaan akses, lubang ven, garis singgung bawah; lalu shell & kepala elips 2:1
    const nb = Math.max(2, Math.round(I.nb || 8)), rb = (I.BCD || I.D + 0.2) / 2, rbo = Math.max(rb + 0.1, Rr + 0.12), zb = z0 + 0.03, hc = Math.min(0.3, hsk * 0.35)
    annulus(S, Rr - 0.08, rbo, z0, zb, "galv", { g: "eq", n: 32 })
    S.cyl([0, 0, zb], [0, 0, zs], Rr, shM, { g: "eq", n: 32, seg: 1.5, cap: false })
    S.cyl([0, 0, zs - 0.02], [0, 0, zs + 0.02], Rr + 0.008, "galv", { g: "eq", n: 32, cap: false })
    S.cyl([0, 0, zs], [0, 0, zT], Rr, shM, { g: "eq", n: 32, seg: 1.5, cap: false })
    for (let z = zs + 2.44; z < zT - 0.3; z += 2.44) S.cyl([0, 0, z - 0.012], [0, 0, z + 0.012], Rr + 0.006, shM, { g: "eq", n: 32, cap: false })
    S.head([0, 0, zT], [0, 0, 1], Rr, I.D / 4, shM, { g: "eq", n: 32 })
    for (let k = 0; k < nb; k++) {
      const a = 2 * Math.PI * (k + 0.5) / nb, rd = (I.bd || 24) / 2000
      S.bar(P(a, Rr, 0, zb + hc), P(a, rbo, 0, zb + hc), 0.18, 0.025, "galv", { g: "eq" })
      for (const sd of [-0.07, 0.07]) S.bar(P(a, Rr, sd, zb + hc / 2), P(a, rbo, sd, zb + hc / 2), 0.014, hc, "galv", { g: "eq" })
      S.cyl(P(a, rb, 0, zb), P(a, rb, 0, zb + hc + 0.09), rd, "steel", { g: "eq", n: 6 })
      S.cyl(P(a, rb, 0, zb + hc + 0.012), P(a, rb, 0, zb + hc + 0.05), rd * 1.7, "steel", { g: "eq", n: 6 })
    }
    if (hsk >= 0.9) {
      const ra = hsk >= 1.4 ? 0.25 : 0.2, zA = Math.min(Math.max(zb + hc + ra + 0.12, z0 + hsk * 0.42), zs - ra - 0.15)
      const dz = P(aA, 0.35, 0, 0)                                          // urutan gambar: bukaan selalu di depan dinding skirt di sisinya
      S.cyl(P(aA, Rr + 0.003, 0, zA), P(aA, Rr + 0.006, 0, zA), ra, "eq2", { g: "eq", n: 20, dz })
      S.cyl(P(aA, Rr - 0.01, 0, zA), P(aA, Rr + 0.07, 0, zA), ra + 0.04, "galv", { g: "eq", n: 20, cap: false, dz })
      S.label(P(aA, Rr + 0.07, 0, zA - ra), `Skirt h ${nf(hsk, 2)} m · ${L("bukaan akses", "access opening")} Ø${nf(ra * 2000, 0)}`, { g: "lab" })
    }
    for (let k = 0; k < 4; k++) { const a = aA + Math.PI / 4 + k * Math.PI / 2; S.cyl(P(a, Rr + 0.002, 0, zs - 0.18), P(a, Rr + 0.006, 0, zs - 0.18), 0.03, "eq2", { g: "eq", n: 8 }) }
    // manhole 24" di shell bawah (Ø ≥ 0,9 m) atau lubang tangan, dengan flens buta
    { const rm = I.D >= 0.9 ? 0.305 : 0.15, zm = zs + 0.25 + rm
      S.cyl(P(aM, Rr * 0.9, 0, zm), P(aM, Rr + 0.25, 0, zm), rm, shM, { g: "eq", n: 16, cap: false })
      S.cyl(P(aM, Rr + 0.25, 0, zm), P(aM, Rr + 0.33, 0, zm), rm + 0.07, "galv", { g: "eq", n: 16 }) }
    // platform baca level: sektor ±80° di sisi gelas penduga, lantai ±1,5 m di bawah mata gelas; tangga monyet samping dari tanah
    const zp = I.zpl > 0 ? Math.min(Math.max(I.zpl, zg + 0.6), zT - 0.5) : 0, rl = Rr + 0.25
    const pa0 = aLad + 0.36 / rl, pa1 = pa0 + 80 * D2R, aG = zp ? (pa0 + pa1) / 2 + 8 * D2R : aA + 40 * D2R
    // gelas penduga (bridle Ø2") dengan dua sambungan ke shell; tengah gelas setinggi mata di atas platform (bukan receiver udara)
    if (I.preset !== "iar") { const zc = zp ? zp + 1.5 : z0 + I.H * 0.4, zA = Math.max(zc - 0.7, zs + 0.2), zB = Math.min(zc + 0.7, zT - 0.15), rg = Rr + 0.28
      S.cyl(P(aG, rg, 0, zA - 0.15), P(aG, rg, 0, zB + 0.15), 0.03, "galv", { g: "eq", n: 8, seg: 1.2 })
      for (const z of [zA, zB]) S.cyl(P(aG, Rr * 0.97, 0, z), P(aG, rg, 0, z), 0.03, "galv", { g: "eq", n: 8 })
      S.bar(P(aG, rg + 0.05, 0, zA + 0.08), P(aG, rg + 0.05, 0, zB - 0.08), 0.05, 0.03, "glass", { g: "eq", seg: 1.2 })
      S.label(P(aG, rg + 0.05, 0, zB), L("Gelas penduga level (LG)", "Level gauge (LG)"), { g: "lab" }) }
    if (zp) {
      const ro = Rr + 0.95
      sector(S, Rr + 0.03, ro, pa0, pa1, zp - 0.05, zp, "galv", { g: "eq" })
      sector(S, ro - 0.012, ro, pa0, pa1, zp, zp + 0.1, "galv", { g: "eq" })
      railArc(S, ro - 0.02, pa0, pa1, zp, "galv", G)
      for (const h of [1.07, 0.55]) sline(S, P(pa1, Rr + 0.05, 0, zp + h), P(pa1, ro - 0.02, 0, zp + h), "galv", h > 1 ? 1.6 : 1.1, G)
      sline(S, P(pa1, Rr + 0.05, 0, zp), P(pa1, Rr + 0.05, 0, zp + 1.07), "galv", 1.4, G)
      for (const a of [pa0 + 0.12, pa1 - 0.12]) S.bar(P(a, Rr, 0, zp - 0.75), P(a, ro - 0.1, 0, zp - 0.06), 0.05, 0.05, "galv", { g: "eq" })
      S.label(P((pa0 + pa1) / 2, ro, 0, zp), `${L("Platform baca level", "Level-reading platform")} +${nf(zp, 2)}`, { g: "lab" })
      // tangga monyet: rel ±230 mm, anak tangga tiap 300 mm, 250 mm dari shell; kurungan bila > 6,1 m (PIP STF05501), simpai mulai 2,2 m tiap 0,9 m
      for (const sd of [-0.23, 0.23]) sline(S, P(aLad, rl, sd, zg + 0.05), P(aLad, rl, sd, zp + 1.07), "galv", 1.8, G)
      for (let z = zg + 0.3; z <= zp + 1e-6; z += 0.3) S.line(P(aLad, rl, -0.23, z), P(aLad, rl, 0.23, z), "galv", 1.1, G)
      S.bar(P(aLad, Rr, 0, zp - 0.3), P(aLad, rl, 0, zp - 0.3), 0.04, 0.04, "galv", { g: "eq" })
      const caged = zp - zg > 6.1
      if (caged) {
        const hoop = (z) => [P(aLad, rl, 0.23, z), P(aLad, rl + 0.25, 0.36, z), ...Array.from({ length: 11 }, (_, k) => { const q = Math.PI * k / 10; return P(aLad, rl + 0.38 + 0.36 * Math.sin(q), 0.36 * Math.cos(q), z) }), P(aLad, rl + 0.25, -0.36, z), P(aLad, rl, -0.23, z)]
        const hz = []; for (let z = zg + 2.2; z <= zp + 1.07 + 1e-6; z += 0.9) hz.push(z)
        hz.forEach((z) => S.pline(hoop(z), "galv", 1.3, G))
        if (hz.length > 1) for (const q of [0, Math.PI / 4, Math.PI / 2, 3 * Math.PI / 4, Math.PI]) sline(S, P(aLad, rl + 0.38 + 0.36 * Math.sin(q), 0.36 * Math.cos(q), hz[0]), P(aLad, rl + 0.38 + 0.36 * Math.sin(q), 0.36 * Math.cos(q), hz[hz.length - 1]), "galv", 1.1, G)
      }
      S.label(P(aLad, rl, -0.23, zg + (zp - zg) * 0.4), caged ? L("Tangga monyet berkurungan", "Caged ladder") : L("Tangga monyet", "Fixed ladder"), { g: "lab" })
    }
    if (gb) {
      // pipa inlet: datang mendatar di +0,7 m, naik di sisi shell (klem tiap ±3 m), gooseneck masuk nosel atas
      const dp = Math.min(0.273, Math.max(0.114, I.D * 0.14)), rp = dp / 2, rr = Rr + 0.3 + rp, zIn = zg + 0.7, zG = zTop + 0.6
      pipeRun(S, [P(aP, rr + 2.6, 0, zIn), P(aP, rr, 0, zIn), P(aP, rr, 0, zG), [0, 0, zG], [0, 0, zTop + 0.2]], rp, "trim", { g: "eq", rb: 1.5 * dp, n: 14 })
      S.cyl([0, 0, zTop - 0.05], [0, 0, zTop + 0.14], rp * 1.08, shM, { g: "eq", n: 14, cap: false })
      S.cyl([0, 0, zTop + 0.14], [0, 0, zTop + 0.2], rp * 1.75, "galv", { g: "eq", n: 14 })
      for (let z = zIn + 1.6; z < zT - 0.4; z += 3) S.bar(P(aP, Rr, 0, z), P(aP, rr - rp, 0, z), 0.08, 0.06, "galv", { g: "eq" })
      S.bar(P(aP, rr + 1.9, 0, zg), P(aP, rr + 1.9, 0, zIn - rp), 0.1, 0.1, "galv", { g: "eq" })
      S.bar(P(aP, rr + 1.9, -0.2, zIn - rp - 0.03), P(aP, rr + 1.9, 0.2, zIn - rp - 0.03), 0.08, 0.06, "galv", { g: "eq" })
      // ven gas di kepala atas: pipa naik lalu leher angsa (penutup hujan)
      const dv = Math.max(0.089, dp * 0.75), rv = dv / 2, av = aP + Math.PI, xv = Rr * 0.48, zv0 = zHead(xv), zv1 = zTop + 1.35
      pipeRun(S, [P(av, xv, 0, zv0 - 0.05), P(av, xv, 0, zv1), P(av, xv + 0.34, 0, zv1), P(av, xv + 0.34, 0, zv1 - 0.32)], rv, "trim", { g: "eq", rb: 0.13, n: 12 })
      S.cyl(P(av, xv, 0, zv0 + 0.12), P(av, xv, 0, zv0 + 0.17), rv * 1.75, "galv", { g: "eq", n: 12 })
      // outlet cairan: dari kepala bawah keluar lewat selongsong di skirt (skirt ≥ 0,9 m) atau nosel shell bawah → wash tank; katup gerbang + penyangga
      const ro2 = rp * 1.15, viaSk = hsk >= 0.9, zo = viaSk ? Math.max(zs - 0.45, zb + hc + ro2 + 0.15) : zs + 0.35, xe = Rr + 2.7
      pipeRun(S, [P(aO, Rr * (viaSk ? 0.6 : 0.95), 0, zo), P(aO, xe, 0, zo)], ro2, "trim", { g: "eq", n: 14 })
      S.cyl(P(aO, Rr - 0.01, 0, zo), P(aO, Rr + 0.08, 0, zo), ro2 * (viaSk ? 1.45 : 1.75), "galv", { g: "eq", n: 14 })
      const xvv = Rr + 0.75
      S.cyl(P(aO, xvv - 0.17, 0, zo), P(aO, xvv + 0.17, 0, zo), ro2 * 1.5, "steel", { g: "eq", n: 12 })
      sline(S, P(aO, xvv, 0, zo + ro2 * 1.5), P(aO, xvv, 0, zo + ro2 * 1.5 + 0.32), "steel", 1.6, G)
      S.pline(Array.from({ length: 17 }, (_, k) => { const q = 2 * Math.PI * k / 16; return P(aO, xvv + 0.14 * Math.cos(q), 0.14 * Math.sin(q), zo + ro2 * 1.5 + 0.32) }), "steel", 1.6, G)
      S.bar(P(aO, xe - 0.4, 0, zg), P(aO, xe - 0.4, 0, zo - ro2), 0.1, 0.1, "galv", { g: "eq" })
      S.label(P(aP, rr, 0, zT * 0.62 + zIn * 0.38), L("Pipa inlet + gooseneck", "Inlet pipe + gooseneck"), { g: "lab" })
      S.label(P(av, xv + 0.34, 0, zv1), L("Ven gas", "Gas vent"), { g: "lab" })
      S.label(P(aO, xe, 0, zo), L("Outlet cairan → wash tank", "Liquid outlet → wash tank"), { g: "lab" })
    } else {
      for (const [zz, a] of [[0.55, aP], [0.75, aP + 0.6]]) S.cyl(P(a, Rr * 0.95, 0, z0 + I.H * zz), P(a, Rr + 0.3, 0, z0 + I.H * zz), 0.08, "galv", { g: "eq", n: 10 })
    }
    S.label(P(aA + 0.35, Rr, 0, zs + (zT - zs) * 0.62), `${nm} Ø${nf(I.D, 2)} × ${nf(I.H, 2)} m`, { g: "lab" })
    S.label(P(-aA, rb, 0, zb + hc + 0.09), `${nb} ${L("baut angkur", "anchor bolts")} M${I.bd || 24} · BCD ${nf(I.BCD || 0, 2)} m`, { g: "lab" })
  } else {
    const Rr = I.D / 2, zc = z0 + I.hc, Lt = I.Ltt
    for (const x of [-I.Ls / 2, I.Ls / 2]) {
      S.box(x - I.bx / 2 + 0.05, -I.by / 2 + 0.05, z0, x + I.bx / 2 - 0.05, I.by / 2 - 0.05, z0 + 0.025, "galv", { g: "eq" })
      S.box(x - 0.012, -Math.min(I.by / 2, Rr) + 0.05, z0 + 0.025, x + 0.012, Math.min(I.by / 2, Rr) - 0.05, zc - Rr * 0.55, "galv", { g: "eq" })
    }
    S.cyl([-Lt / 2, 0, zc], [Lt / 2, 0, zc], Rr, "trim", { g: "eq", n: 32, seg: 1.5, cap: false })
    S.head([Lt / 2, 0, zc], [1, 0, 0], Rr, I.D / 4, "trim", { g: "eq", n: 32 })
    S.head([-Lt / 2, 0, zc], [-1, 0, 0], Rr, I.D / 4, "trim", { g: "eq", n: 32 })
    for (const x of [-Lt * 0.3, 0, Lt * 0.3]) S.cyl([x, 0, zc + Rr * 0.95], [x, 0, zc + Rr + 0.3], 0.08, "galv", { g: "eq", n: 10 })
    S.label([0, -Rr, zc], `Separator Ø${nf(I.D, 2)} × ${nf(Lt, 2)} m T/T`, { g: "lab" })
    S.label([-I.Ls / 2, -Rr * 0.6, z0 + 0.3], L("Saddle tetap", "Fixed saddle"), { g: "lab" })
    S.label([I.Ls / 2, -Rr * 0.6, z0 + 0.3], L("Saddle geser", "Sliding saddle"), { g: "lab" })
  }
  lvl(S, [rG, 0], 0); lvl(S, [rG, 0], z0)
  return S
}

// ---------------------------------------------------------------- peralatan dinamis (blok mesin + skid + penggerak + pompa/kompresor)
export function dyn3d(I, out, nm) {
  const top = I.H - I.emb, bot = -I.emb, rec = I.type === "rec"
  const S = new Scene({ title: `${nm || L("Mesin", "Machine")} · ${nf(I.rpm, 0)} rpm · ${L("blok", "block")} ${nf(I.Bx, 2)} × ${nf(I.By, 2)} × ${nf(I.H, 2)} m`, view: { yaw: 34, pitch: 22 } })
  const rG = Math.max(I.Bx, I.By) / 2 + 1.5
  S.veil = [-rG, -rG, rG, rG, "soil", 0.3]
  S.box(-I.Bx / 2, -I.By / 2, bot, I.Bx / 2, I.By / 2, top, "conc", { g: "fdn", seg: 1.2 })
  S.box(-I.Bx / 2 - 0.05, -I.By / 2 - 0.05, bot - 0.05, I.Bx / 2 + 0.05, I.By / 2 + 0.05, bot, "lean", { g: "fdn" })
  const piles = out.m && Array.isArray(out.m.piles) ? out.m.piles : []
  if (piles.length) {
    const D = out.m.pileD || (I.pD || 400) / 1000, Lp = I.pL || 12, Ls = Math.min(Lp, 4)
    piles.forEach((p) => pileCyl(S, p.x, p.y, bot, Ls, D, I.pk, { n: 12 }))
    S.label([piles[0].x, piles[0].y, bot - Ls * 0.6], `${piles.length} ${L("tiang", "piles")} Ø${nf(D * 1000, 0)} L ${nf(Lp, 1)} m${Lp > Ls ? L(" (dipotong)", " (cut)") : ""}`, { g: "lab" })
  }
  const Lb = Math.min(I.Lb || 3, I.Bx), Bb = Math.min(I.Bb || 1.2, I.By), hs = Math.max(I.hs || 0.8, 0.3), z1 = top + 0.14
  S.box(-Lb / 2, -Bb / 2, top, Lb / 2, Bb / 2, z1, "eq2", { g: "eq" })
  const rM = Math.min(Bb * 0.36, hs * 0.85), rP = Math.min(Bb * 0.42, hs * 0.9), xm0 = -Lb / 2 + 0.08, xm1 = -Lb * 0.06, xp0 = Lb * 0.06, xp1 = Lb / 2 - 0.08
  S.box(xm0 + 0.05, -rM * 0.8, z1, xm1 - 0.05, rM * 0.8, top + hs - rM * 0.6, "eq2", { g: "eq" })
  S.cyl([xm0, 0, top + hs], [xm1, 0, top + hs], rM, "eq", { g: "eq", n: 22, seg: 99 })
  S.cyl([xm1, 0, top + hs], [xp0, 0, top + hs], Math.min(0.1, rM * 0.4), "acc", { g: "eq", n: 12 })
  if (rec) {
    S.box(xp0, -rP, z1, xp1, rP, top + hs + rP * 0.4, "eqL", { g: "eq" })
    for (const sg of [-1, 1]) S.cyl([(xp0 + xp1) / 2, sg * rP, top + hs], [(xp0 + xp1) / 2, sg * (rP + Bb * 0.35), top + hs], rP * 0.45, "eqL", { g: "eq", n: 16 })
  } else {
    S.box(xp0 + 0.05, -rP * 0.7, z1, xp1 - 0.05, rP * 0.7, top + hs - rP * 0.6, "eqL", { g: "eq" })
    S.cyl([xp0, 0, top + hs], [xp1, 0, top + hs], rP, "eqL", { g: "eq", n: 22, seg: 99 })
    S.cyl([(xp0 + xp1) / 2, 0, top + hs + rP], [(xp0 + xp1) / 2, 0, top + hs + rP + 0.3], Math.min(0.12, rP * 0.5), "galv", { g: "eq", n: 12 })
    S.cyl([xp1, 0, top + hs], [xp1 + 0.35, 0, top + hs], Math.min(0.1, rP * 0.45), "galv", { g: "eq", n: 12 })
  }
  S.label([(xm0 + xm1) / 2, -rM, top + hs], L("Motor penggerak", "Driver motor"), { g: "lab" })
  S.label([(xp0 + xp1) / 2, -rP, top + hs], rec ? L("Kompresor torak", "Reciprocating compressor") : nm || L("Pompa", "Pump"), { g: "lab" })
  S.label([(xm1 + xp0) / 2, 0, top + hs + 0.1], `${L("Kopling", "Coupling")} · Fo ${nf(out.Dy ? out.Dy.Fo : 0, 2)} kN`, { g: "lab" })
  S.label([I.Bx / 2, -I.By / 2, (top + bot) / 2], `${L("Blok beton", "Concrete block")} ${nf(I.Bx, 2)}×${nf(I.By, 2)}×${nf(I.H, 2)} m`, { g: "lab" })
  lvl(S, [rG, 0], 0); lvl(S, [rG, 0], top)
  return S
}

// ---------------------------------------------------------------- trafo daya: telapak, bak oli + kerikil, plinth, badan, radiator, konservator, bushing
export function trafo3d(I, out) {
  const m = out.m || { shape: "rect", B: I.Lf, L: I.B, t: I.t, Df: I.Df, peds: [] }
  const S = new Scene({ title: `${L("Trafo daya", "Power transformer")} ${nf(I.mva, 0)} MVA · ${m.piles && m.piles.length ? "pile cap" : L("telapak", "footing")} ${nf(m.B, 2)} × ${nf(m.L, 2)} m`, view: { yaw: 32, pitch: 24 } })
  const ft = -m.Df + m.t, rG = Math.max(m.B, m.L) / 2 + 1.2
  S.veil = [-rG, -rG, rG, rG, "soil", 0.3]
  fdnM(S, m, { pD: (I.pD || 400) / 1000, pL: I.pL, pk: I.pk, peds: false })
  const c = 0.2, a = I.Lpit / 2, b = I.Bpit / 2, zp = ft + I.hpit
  S.box(-a - c, -b - c, ft, a + c, -b, zp, "conc", { g: "fdn" }); S.box(-a - c, b, ft, a + c, b + c, zp, "conc", { g: "fdn" })
  S.box(-a - c, -b, ft, -a, b, zp, "conc", { g: "fdn" }); S.box(a, -b, ft, a + c, b, zp, "conc", { g: "fdn" })
  S.box(-a, -b, ft, a, b, ft + I.hg, "gravel", { g: "fdn", seg: 2 })
  const zt = ft + I.hp, Lt = I.Lt, Bt = I.Bt, Ht = I.Ht
  S.box(-I.Lp / 2, -I.Bp / 2, ft, I.Lp / 2, I.Bp / 2, zt, "conc", { g: "fdn" })
  S.box(-Lt / 2, -Bt / 2, zt, Lt / 2, Bt / 2, zt + Ht * 0.7, "eq", { g: "eq" })
  S.box(-Lt / 2 - 0.05, -Bt / 2 - 0.05, zt + Ht * 0.7, Lt / 2 + 0.05, Bt / 2 + 0.05, zt + Ht * 0.74, "eq2", { g: "eq" })
  const nr = Math.max(3, Math.round((Lt - 0.6) / 0.35))
  for (const sg of [-1, 1]) for (let i = 0; i < nr; i++) {
    const x = -Lt / 2 + 0.3 + i * (Lt - 0.6) / (nr - 1)
    S.box(x - 0.03, sg * Bt / 2, zt + 0.25, x + 0.03, sg * (Bt / 2 + 0.42), zt + Ht * 0.62, "eqL", { g: "eq" })
  }
  const zc = zt + Ht * 0.88
  S.cyl([-Lt * 0.42, Bt * 0.3, zc], [-Lt * 0.05, Bt * 0.3, zc], Math.min(0.28, Ht * 0.08), "eq2", { g: "eq", n: 18 })
  S.line([-Lt * 0.25, Bt * 0.3, zt + Ht * 0.74], [-Lt * 0.25, Bt * 0.3, zc - 0.2], "galv", 2.2, { g: "eq" })
  for (let i = 0; i < 3; i++) S.cone([Lt * (0.05 + 0.13 * i), -Bt * 0.18, zt + Ht * 0.74], [Lt * (0.05 + 0.13 * i), -Bt * 0.18, zt + Ht], 0.09, 0.05, "trim", { g: "eq", n: 12 })
  for (let i = 0; i < 3; i++) S.cone([Lt * (0.05 + 0.13 * i), Bt * 0.18, zt + Ht * 0.74], [Lt * (0.05 + 0.13 * i), Bt * 0.18, zt + Ht * 0.9], 0.07, 0.04, "trim", { g: "eq", n: 12 })
  S.label([Lt / 2, -Bt / 2, zt + Ht * 0.4], `${L("Trafo", "Transformer")} ${nf(I.mva, 0)} MVA · ${nf(Lt, 1)}×${nf(Bt, 1)}×${nf(Ht, 1)} m`, { g: "lab" })
  S.label([-Lt * 0.24, Bt * 0.3, zc + 0.2], L("Konservator", "Conservator"), { g: "lab" })
  S.label([Lt * 0.18, -Bt * 0.18, zt + Ht], L("Bushing HV/LV", "HV/LV bushings"), { g: "lab" })
  S.label([-Lt / 2 + 0.3, -Bt / 2 - 0.42, zt + Ht * 0.3], L("Radiator", "Radiators"), { g: "lab" })
  S.label([a + c, -b - c, zp], `${L("Bak oli", "Oil pit")} ${nf(I.Lpit, 1)}×${nf(I.Bpit, 1)} m · ${L("kerikil", "gravel")} ${nf(I.hg, 2)} m`, { g: "lab" })
  S.label([I.Lp / 2, -I.Bp / 2, zt], `Plinth ${nf(I.Lp, 1)}×${nf(I.Bp, 1)}×${nf(I.hp, 2)} m`, { g: "lab" })
  lvl(S, [rG, 0], 0); lvl(S, [rG, 0], zt)
  return S
}

// ---------------------------------------------------------------- kelompok tiang + pile cap (modul Tiang), lapisan tanah dari kepala tiang
export function pile3d(I) {
  const hel = I.type === "helical", nx = Math.max(1, I.nx || 1), ny = Math.max(1, I.ny || 1)
  const D = (hel ? I.ds || 141 : I.D || 406) / 1000, Lp = hel ? I.zTip || 9 : I.L || 20
  const sx = I.sx || 1.25, sy = I.sy || sx, ce = I.ce || 0.5, hc = I.hc || 1
  const Bc = (nx - 1) * sx + 2 * ce, Lc = (ny - 1) * sy + 2 * ce, zb = -Math.max(I.zHead ?? (I.hs || 0) + hc, hc), zt = zb + hc
  const S = new Scene({ title: `${L("Kelompok tiang", "Pile group")} ${nx}×${ny} · ${hel ? `Helical Ø${nf(I.ds, 1)}` : `${L("pipa baja", "steel pipe")} Ø${nf(I.D, 1)} × ${nf(I.t, 1)}`} · L ${nf(Lp, 1)} m`, view: { yaw: 32, pitch: 14 } })
  const w = Math.max(Math.max(Bc, Lc) / 2 + 1.5, Lp * 0.16), box = [-w, w, -w, w]
  S.veil = [-w, -w, w, w, "soil", 0.22]
  if (zb < -0.05) for (const q of [[[-w, w, 0], [w, w, 0], [w, w, zb], [-w, w, zb]], [[-w, -w, 0], [-w, w, 0], [-w, w, zb], [-w, -w, zb]]]) S.face(q, "fillS", { g: "soil", op: 0.5, ed: [true, false, false, false] })
  strata(S, I.layers, zb, Lp + 1, box, I.gwt)
  S.box(-Bc / 2, -Lc / 2, zb, Bc / 2, Lc / 2, zt, "conc", { g: "fdn" })
  const cx = I.cx || 0.8, cy = I.cy || cx, zc = Math.max(0.6, zt + 0.6)
  S.box(-cx / 2, -cy / 2, zt, cx / 2, cy / 2, zc, "conc", { g: "fdn" })
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const x = (i - (nx - 1) / 2) * sx, y = (j - (ny - 1) / 2) * sy
    pileCyl(S, x, y, zb, Lp, D, "pipe", { n: 14 })
    if (hel) (I.helices || []).forEach((d, k, arr) => { const zz = zb - Lp + arr.slice(0, k).reduce((a, q) => a + (I.ratio || 3) * q / 1000, 0); S.cyl([x, y, zz], [x, y, zz + 0.02], d / 2000, "galv", { g: "fdn", n: 20 }) })
  }
  S.label([Bc / 2, -Lc / 2, (zt + zb) / 2], `Pile cap ${nf(Bc, 2)}×${nf(Lc, 2)}×${nf(hc, 2)} m`, { g: "lab" })
  S.label([((nx - 1) / 2) * sx, -((ny - 1) / 2) * sy - D / 2, zb - Lp * 0.5], `${nx * ny} ${L("tiang", "piles")} Ø${nf(D * 1000, 1)} L ${nf(Lp, 1)} m${hel && I.helices ? ` · helix ${I.helices.join("/")}` : ""}`, { g: "lab" })
  S.label([cx / 2, -cy / 2, zc - 0.15], `${L("Kolom/pedestal", "Column/pedestal")} ${nf(cx, 2)}×${nf(cy, 2)} m`, { g: "lab" })
  lvl(S, [w, 0], 0); lvl(S, [w, 0], zb, L(`Kepala tiang −${nf(-zb, 2)}`, `Pile head −${nf(-zb, 2)}`))
  return S
}

// ---------------------------------------------------------------- pipe support (stanchion / goal post) + pipa + base plate/pondasi atau kaki tiang
export function pipesup3d(s, D) {
  const { M, G } = D, pile = D.pile, cs = G.col.sec, bs = G.beam.sec, models = D.models || []
  const S = new Scene({ title: `${G.kind === "goalpost" ? "Goal post" : "Stanchion"} H ${nf(G.H, 2)} m${G.kind === "goalpost" ? ` · S ${nf(G.S, 2)} m` : ""} · ${cs.nm}`, view: { yaw: 38, pitch: 20 } })
  const m0 = models[0], p0 = m0 && (m0.peds || [])[0], zB = pile ? -pile.Lp : m0 && p0 ? -m0.Df + m0.t + (p0.h || 0) : 0
  const col = (x) => {
    const a = [x, 0, zB], b = [x, 0, G.H]
    if (cs.kind === "pipe") S.cyl(a, b, cs.D / 2000, "steel", { g: "str", n: 16, seg: 1.2 })
    else if (G.colAxis === "y") S.ibar(a, b, cs.d / 1000, cs.bf / 1000, cs.tf / 1000, cs.tw / 1000, "steel", { g: "str", seg: 1.2 })
    else ibarX(S, a, b, cs.d / 1000, cs.bf / 1000, cs.tf / 1000, cs.tw / 1000, "steel", { g: "str", seg: 1.2 })
  }
  M.cols.forEach((c) => col(c.x))
  const beams = M.beams.filter((b) => !b.none && b.xs && b.xs.length > 1)
  beams.forEach((b) => {
    const x0 = b.xs[0], x1 = b.xs[b.xs.length - 1]
    if (bs.kind === "pipe") S.cyl([x0, 0, b.z - bs.D / 2000], [x1, 0, b.z - bs.D / 2000], bs.D / 2000, "steel", { g: "str", n: 16, seg: 1.2 })
    else S.ibar([x0, 0, b.z], [x1, 0, b.z], bs.d / 1000, bs.bf / 1000, bs.tf / 1000, bs.tw / 1000, "steel", { g: "str", al: "t", seg: 1.2 })
  })
  if (!beams.length) S.box(-0.15, -0.15, G.H, 0.15, 0.15, G.H + 0.016, "galv", { g: "str" })
  // pipa di atas balok, arah y (panjang tampilan 2 × 2,5 m), sepatu pipa
  const half = 2.5
  ;(G.pipes || []).forEach((p) => {
    const bm = beams.find((b) => b.tier === (p.tier || 1)) || beams[0], z0 = bm ? bm.z : G.H + 0.016
    const r = (p.OD || 168.3) / 2000, zc = z0 + 0.1 + r
    S.cyl([p.x, -half, zc], [p.x, half, zc], r, "pipe", { g: "eq", n: 20, seg: 1.25 })
    S.box(p.x - 0.05, -0.15, z0, p.x + 0.05, 0.15, z0 + 0.1, "galv", { g: "eq" })
  })
  const span = Math.max((G.S || 0) + (G.ov || 0) * 2, (G.aL || 0) + (G.aR || 0), m0 ? Math.max(...models.map((m) => Math.abs(m.cx || 0) + m.B / 2)) * 2 : 2, 2.4)
  const w = span / 2 + 1.2
  if (pile) {
    S.veil = [-w, -w, w, w, "soil", 0.22]
    strata(S, pile.layers, 0, pile.Lp + 0.5, [-w, w, -w, w], pile.gwt)
    S.label([M.cols[0].x, 0, -pile.Lp * 0.55], `${L("Kaki tiang", "Pile leg")} ${cs.nm} · L ${nf(pile.Lp, 1)} m`, { g: "lab" })
  } else {
    models.forEach((m, i) => fdnM(S, m, { ox: m.cx || 0, pD: (s.pD || 400) / 1000, pL: s.pL, pk: s.pk, lab: i === 0 }))
    const bx = (s.bpX || 300) / 1000, by = (s.bpY || 300) / 1000, bt = (s.bpT || 20) / 1000, gx = (s.gX || 200) / 2000, gy = (s.gY || 200) / 2000
    M.cols.forEach((c) => {
      S.box(c.x - bx / 2, -by / 2, zB - bt, c.x + bx / 2, by / 2, zB, "galv", { g: "str" })
      for (const [dx, dy] of [[-gx, -gy], [gx, -gy], [gx, gy], [-gx, gy]]) S.cyl([c.x + dx, dy, zB], [c.x + dx, dy, zB + 0.07], (s.bd || 20) / 2000, "steel", { g: "str", n: 6 })
    })
    S.veil = [-w, -w * 0.8, w, w * 0.8, "soil", 0.3]
    S.label([M.cols[0].x + bx / 2, -by / 2, zB], `Base plate ${s.bpX}×${s.bpY}×${s.bpT} · ${s.nb || 4} ${L("baut", "bolts")} M${s.bd || 20}`, { g: "lab" })
  }
  const cL = M.cols[M.cols.length - 1]
  S.label([cL.x, 0, (Math.max(zB, 0) + G.H) * 0.5], `${L("Kolom", "Column")} ${cs.nm}`, { g: "lab" })
  if (beams.length) { const b = beams[0]; S.label([(b.xs[0] + b.xs[b.xs.length - 1]) / 2 + 0.15, 0, b.z], `${L("Balok", "Beam")} ${bs.nm}`, { g: "lab", dy: 26 }) }
  const pp = (G.pipes || [])[0]
  if (pp) S.label([pp.x, -half * 0.8, (beams[0] ? beams[0].z : G.H) + 0.1 + (pp.OD || 168) / 1000], `${L("Pipa", "Pipe")} ${pp.nps ? pp.nps + '"' : ""} Ø${nf(pp.OD || 168, 1)}`, { g: "lab" })
  lvl(S, [w, 0], 0); lvl(S, [w, 0], G.H)
  return S
}

// ---------------------------------------------------------------- power pole + konduktor + guy + angkur + tiang (lintasan sepanjang y, sisi dalam sudut di −x)
export function pole3d(s, D) {
  const H = s.hs + s.Lpole, Dp = (s.Dp || 219) / 1000, hel = s.type === "helical", Lp = D.Lp || (hel ? s.zTip : s.L) || 6
  const Dpile = (hel ? s.ds || 219 : s.D || 273) / 1000, dead = s.fn === "deadend", th = (s.theta || 0) * D2R
  const S = new Scene({ title: `Power pole ${s.ptype ? "type " + s.ptype : ""} · H ${nf(H, 2)} m · ${hel ? L("tiang helical", "helical pile") : L("tiang pipa", "pipe pile")} L ${nf(Lp, 1)} m`, view: { yaw: 52, pitch: 14 } })
  const g = guyGeom(s), dist = g.on ? Math.max(s.hG - (s.aType === "helical" ? 0 : s.aE || 0), 0.5) * Math.tan((g.beta || 45) * D2R) : 0
  const w = Math.max(3, dist + 1.5)
  S.veil = [-w, -w, w, w, "soil", 0.22]
  strata(S, D.layers || s.layers, 0, Lp + 0.8, [-w, w, -w, w], D.gwt ?? s.gwt)
  // tiang + stub sampai hs, pole di atasnya, las sambungan
  S.cyl([0, 0, s.hs], [0, 0, -Lp], Dpile / 2, "steel", { g: "fdn", n: hel ? 12 : 16, seg: 99 })
  if (hel) (s.helices || []).forEach((d, k, arr) => { const zz = -Lp + arr.slice(0, k).reduce((a, q) => a + (s.ratio || 3) * q / 1000, 0); S.cyl([0, 0, zz], [0, 0, zz + 0.02], d / 2000, "galv", { g: "fdn", n: 20 }) })
  S.cyl([0, 0, s.hs], [0, 0, H], Dp / 2, "galv", { g: "str", n: 16, seg: 99 })
  S.cyl([0, 0, s.hs - 0.015], [0, 0, s.hs + 0.015], Math.max(Dpile, Dp) / 2 + 0.02, "acc", { g: "str", n: 16 })
  // cross-arm tegak lurus kawat (sudut: 2 cross-arm bertingkat, satu per arah kawat), isolator, konduktor (andongan ringan), kawat static
  const zA = s.zPh || H - 0.4, armL = 1.25, angle = s.fn === "angle"
  const nPh = Math.max(1, Math.round(s.nPh || 3)), offs = nPh === 3 ? [-1.1, -0.4, 1.1] : Array.from({ length: nPh }, (_, i) => (nPh === 1 ? 0 : -1.1 + 2.2 * i / (nPh - 1)))
  const wires = dead ? [[0, -1]] : [[-Math.sin(th / 2), -Math.cos(th / 2)], [-Math.sin(th / 2), Math.cos(th / 2)]], span = Math.max(w, 6)
  const sag = (p0, d) => Array.from({ length: 7 }, (_, k) => { const t = k / 6; return [p0[0] + d[0] * span * t, p0[1] + d[1] * span * t, p0[2] - 0.6 * Math.sin(Math.PI * t / 2)] })
  const arms = angle ? wires.map((d, i) => ({ ax: [-d[1], d[0]], z: zA - 0.45 * i, ws: [d] })) : [{ ax: [1, 0], z: zA, ws: wires }]
  arms.forEach(({ ax, z, ws }) => {
    S.bar([-ax[0] * armL, -ax[1] * armL, z], [ax[0] * armL, ax[1] * armL, z], 0.09, 0.09, "galv", { g: "str" })
    offs.forEach((u) => {
      const q = [ax[0] * u, ax[1] * u]
      S.cyl([q[0], q[1], z + 0.045], [q[0], q[1], z + 0.3], 0.055, "trim", { g: "str", n: 10 })
      ws.forEach((d) => S.pline(sag([q[0], q[1], z + 0.3], d), "wire", 1.3, { g: "str" }))
    })
  })
  if (s.sw) { const zs = s.zSw || H; wires.forEach((d) => S.pline(sag([0, 0, zs], d), "wire", 1, { g: "str" })) }
  if ((s.nR || 0) > 0) S.cyl([Dp / 2 + 0.09, 0, 0], [Dp / 2 + 0.09, 0, s.zR || H * 0.8], (s.dR || 114) / 2000, "concD", { g: "str", n: 10 })
  // guy + angkur (pipa vertikal atau helical searah guy)
  if (g.on) g.dirs.forEach((d, k) => {
    const ax = d[0] * dist, ay = d[1] * dist, zE = s.aType === "helical" ? 0 : s.aE || 0.45
    S.line([0, 0, s.hG], [ax, ay, zE], "steel", 1.8, { g: "str" })
    if (s.aType === "helical") { const zl = s.aZ || 6, r = zl * Math.tan((g.beta || 45) * D2R); S.cyl([ax, ay, 0.1], [ax + d[0] * r, ay + d[1] * r, -zl], (s.aDs || 89) / 2000, "steel", { g: "fdn", n: 8, seg: 99 }) }
    else S.cyl([ax, ay, zE + 0.1], [ax, ay, -(s.aL || 3)], (s.aD || 168) / 2000, "steel", { g: "fdn", n: 10, seg: 99 })
    if (k === 0) S.label([ax * 0.5, ay * 0.5, (s.hG + zE) * 0.5], `Guy β ${nf(g.beta, 0)}° · ${s.aType === "helical" ? L("angkur helical", "helical anchor") : L("angkur pipa", "pipe anchor")}`, { g: "lab" })
  })
  S.label([0, 0, (s.hs + zA) / 2], `Pole Ø${nf(s.Dp || 219, 1)} × ${nf(s.tp || 6, 2)}`, { g: "lab" })
  S.label([arms[0].ax[0] * armL, arms[0].ax[1] * armL, zA], `${arms.length > 1 ? "2 cross-arm" : "Cross-arm"} · ${nPh} ${L("fasa", "phases")}${s.sw ? L(" + kawat static", " + static wire") : ""}`, { g: "lab" })
  S.label([0, 0, -Lp * 0.55], `${hel ? L("Tiang helical", "Helical pile") : L("Tiang pipa", "Pipe pile")} Ø${nf(Dpile * 1000, 1)} · L ${nf(Lp, 1)} m`, { g: "lab" })
  S.label([0, 0, s.hs], L(`Las pole–tiang +${nf(s.hs, 2)}`, `Pole–pile weld +${nf(s.hs, 2)}`), { g: "lab", dy: 24 })
  lvl(S, [w, 0], 0); lvl(S, [w, 0], H)
  return S
}

// ---------------------------------------------------------------- drainase: jaringan saluran (tata letak skematik, penampang & muka air rencana sebenarnya)
export function drain3d(res, I) {
  const rows = res.rows, depth = new Array(rows.length).fill(0), yOf = new Array(rows.length).fill(0)
  for (const i of res.order) depth[i] = rows[i].ups.length ? 1 + Math.max(...rows[i].ups.map((u) => depth[u])) : 0
  let next = 0
  const seen = new Set()
  const place = (i) => { if (seen.has(i)) return yOf[i]; seen.add(i); const u = rows[i].ups; yOf[i] = u.length ? u.map(place).reduce((a, b) => a + b, 0) / u.length : next++; return yOf[i] }
  res.outlets.forEach((o) => place(o.i))
  const maxT = Math.max(...rows.map((r) => r.s.b + 2 * (r.s.m || 0) * r.s.H), 0.5)
  const sp = Math.max(5.5, maxT * 3), sy = Math.max(3.2, maxT * 2.2), X = (d) => d * sp, Y = (y) => -y * sy
  const S = new Scene({ title: L(`Jaringan drainase ${rows.length} ruas — tata letak skematik, penampang & muka air rencana sebenarnya`, `Drainage network, ${rows.length} segments — schematic layout, true sections & design water levels`), view: { yaw: 28, pitch: 38 } })
  const xs = rows.map((r) => X(depth[r.i])), ys = rows.map((r) => Y(yOf[r.i]))
  const x0 = Math.min(...xs) - 2, x1 = Math.max(...xs) + sp + 2, y0 = Math.min(...ys) - 2, y1 = Math.max(...ys) + 2
  S.plane(x0, y0, x1, y1, 0, "grass", { g: "ground", cell: 4, ed: false, op: 0.5 })
  const tl = I.tl || 0.15, MAT = { concrete: "conc", rock: "gravel", cmp: "galv", soil: "soilD" }
  rows.forEach((r) => {
    const dn = rows.find((q) => String(q.s.id).trim() === String(r.s.to).trim())
    const a = [X(depth[r.i]), Y(yOf[r.i])], b = dn ? [X(depth[dn.i]), Y(yOf[dn.i])] : [X(depth[r.i] + 1), Y(yOf[r.i])]
    const ln = Math.hypot(b[0] - a[0], b[1] - a[1]); if (ln < 1e-6) return
    const e = [(b[0] - a[0]) / ln, (b[1] - a[1]) / ln], n = [-e[1], e[0]]
    const bw = r.s.b, H = r.s.H, m = r.s.m || 0, T = bw + 2 * m * H, mat = MAT[r.s.mat] || "conc"
    const t0 = 0.45, t1 = ln - 0.45, P = (t, u, z) => [a[0] + e[0] * t + n[0] * u, a[1] + e[1] * t + n[1] * u, z], ed4 = [true, false, true, false]
    S.face([P(t0, -bw / 2, -H), P(t1, -bw / 2, -H), P(t1, bw / 2, -H), P(t0, bw / 2, -H)], mat, { g: "ch", ed: ed4 })
    for (const sg of [-1, 1]) {
      S.face([P(t0, sg * bw / 2, -H), P(t1, sg * bw / 2, -H), P(t1, sg * T / 2, 0), P(t0, sg * T / 2, 0)], mat, { g: "ch" })
      if (mat !== "soilD") S.face([P(t0, sg * T / 2, 0), P(t1, sg * T / 2, 0), P(t1, sg * (T / 2 + tl), 0), P(t0, sg * (T / 2 + tl), 0)], mat, { g: "ch", ed: ed4 })
    }
    const yn = Math.min(r.ynd ?? r.yn ?? 0, H), Tw = bw + 2 * m * yn
    if (yn > 0.005) {
      const wm = r.bad ? "bad" : "water", zw = -H + yn
      S.face([P(t0, -Tw / 2, zw), P(t1, -Tw / 2, zw), P(t1, Tw / 2, zw), P(t0, Tw / 2, zw)], wm, { g: "ch", op: 0.8, flat: true, ed: false })
      S.face([P(t1, -bw / 2, -H), P(t1, bw / 2, -H), P(t1, Tw / 2, zw), P(t1, -Tw / 2, zw)], wm, { g: "ch", op: 0.8, ed: false })
    }
    S.label(P(ln * 0.5, T / 2 + tl, 0), `${r.s.id} ${nf(bw, 2)}×${nf(H, 2)}${m ? ` m${nf(m, 1)}` : ""}${r.bad ? " ✕" : ""}`, { g: "lab", k: r.bad ? "tag" : "txt", c: r.bad ? "bad" : "ink" })
    if (!dn) {
      S.box(b[0] - 0.6, b[1] - 0.6, -H - 0.3, b[0] + 0.6, b[1] + 0.6, 0.05, "concL", { g: "ch" })
      S.label([b[0], b[1], 0.05], `${L("Muara", "Outlet")} ${r.s.to}`, { g: "lab" })
    }
  })
  rows.forEach((r) => S.cyl([X(depth[r.i]), Y(yOf[r.i]), -Math.max(r.s.H, 0.3) - 0.1], [X(depth[r.i]), Y(yOf[r.i]), 0.04], 0.4, "concL", { g: "ch", n: 14, seg: 99 }))
  return S
}
