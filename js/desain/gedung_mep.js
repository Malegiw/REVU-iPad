// Lapisan MEP modul Gedung Control Room: penerangan (metode lumen, tata letak armatur, lampu darurat & EXIT, saklar, stopkontak,
// panel LP, sirkit), tata udara (beban pendinginan dari panas peralatan, lampu, orang, selubung & udara segar → jumlah unit AC N+1,
// unit luar, pipa refrigeran & kondensat), drainase atap (talang, pipa tegak, saluran keliling — IPC/SNI 8153) dan proteksi kebakaran
// indikatif (detektor asap, APAR, titik panggil manual). Hasil: tabel, gambar denah ME / AC / atap & drainase, MTO grup "mep", lembar hitung.
// Tata letak & panjang kabel/pipa adalah perkiraan untuk MTO awal — gambar kerja MEP tetap oleh disiplin ME.
import { L, nf, chk } from "./core.js"
import { sv } from "./ui.js"
import { root, T, R, path, PX, lim, scaled } from "./draw.js"
import { gridL, gridN } from "./gedung.js"
import { eqCol } from "./gedung_ui.js"

export const LAMP = () => ({
  tl: { nm: L("Armatur LED batten 2×18 W IP65", "LED batten 2×18 W IP65 luminaire"), W: 36, lm: 3600, a: 1.25, b: 0.16 },
  pnl: { nm: L("Armatur LED panel 600×600 40 W", "LED panel 600×600 40 W luminaire"), W: 40, lm: 4000, a: 0.6, b: 0.6 },
  dl: { nm: L("Lampu LED downlight 18 W", "LED downlight 18 W"), W: 18, lm: 1700, a: 0.2, b: 0.2, rnd: true },
})
export const LAMP_OPTS = () => Object.fromEntries(Object.entries(LAMP()).map(([k, v]) => [k, v.nm.replace(/^Armatur |^Lampu | luminaire$/g, "")]))
export const ACU = () => ({
  w2: { nm: L("AC split dinding 2 PK", "Wall split AC 2 HP"), btu: 18000, wall: true },
  w25: { nm: L("AC split dinding 2,5 PK", "Wall split AC 2.5 HP"), btu: 22000, wall: true },
  fs5: { nm: L("AC floor standing 5 PK", "Floor-standing AC 5 HP"), btu: 45000, wall: false },
})
export const ACU_OPTS = () => Object.fromEntries(Object.entries(ACU()).map(([k, v]) => [k, `${v.nm.replace(/^AC /, "")} (${nf(v.btu, 0)} BTU/h)`]))
// panas yang dilepas peralatan ke ruangan (kW) — perkiraan awal; pakai data vendor (heat dissipation)
export const EQ_HEAT = { mcc: 1.0, swg: 0.8, ups: 1.2, bat: 0.1, dcs: 0.8, hvac: 0, oth: 0.3 }
const BTU = 0.29307107e-3           // kW per BTU/h
const COP = 3.0
// IPC 2018 Tabel 1106.2 (pipa tegak) & 1106.6 (talang ½ lingkaran, kemiringan 1/16 in/ft): luas atap (ft²) pada intensitas 1 in/jam
const LEADER = { 3: 8800, 4: 18400, 5: 34600, 6: 54000 }
const GUTTER = { 4: 1440, 5: 2500, 6: 3840, 7: 5520, 8: 7960, 10: 14400 }
const areaAt = (ft2, i) => ft2 * 0.09290304 * 25.4 / i            // m² pada i mm/jam
// faktor utilisasi tipikal armatur langsung, reflektansi plafon/dinding/lantai 70/50/20, terhadap indeks ruang K
const UF_TAB = [[0.6, 0.40], [0.8, 0.47], [1.0, 0.52], [1.25, 0.57], [1.5, 0.61], [2.0, 0.66], [2.5, 0.69], [3.0, 0.72], [4.0, 0.75], [5.0, 0.77]]
const interp = (tab, x) => { if (x <= tab[0][0]) return tab[0][1]; for (let i = 1; i < tab.length; i++) if (x <= tab[i][0]) { const [a, fa] = tab[i - 1], [b, fb] = tab[i]; return fa + (fb - fa) * (x - a) / (b - a) } return tab[tab.length - 1][1] }
const DITCH = [300, 400, 500, 600]
const ln = (s, x1, y1, x2, y2, c, w = 1.2, o = {}) => s.append(sv("line", { x1, y1, x2, y2, stroke: c, "stroke-width": w, "stroke-linecap": "round", ...o }))
const halo = (s, P, w = 3) => { const t = s.lastChild; if (t && t.setAttribute) { t.setAttribute("stroke", P.bg); t.setAttribute("stroke-width", String(w)); t.setAttribute("paint-order", "stroke"); t.setAttribute("stroke-linejoin", "round") } }
const NRM = { S: [0, -1], N: [0, 1], W: [-1, 0], E: [1, 0] }
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

// titik di muka dalam dinding (d = jarak dari as dinding ke dalam), t = posisi sepanjang dinding
function wallPt(o, side, t, d) {
  if (side === "S") return { x: t, y: d, side, t }
  if (side === "N") return { x: t, y: o.Ly - d, side, t }
  if (side === "W") return { x: d, y: t, side, t }
  return { x: o.Lx - d, y: t, side, t }
}
const wallLen = (o, side) => (side === "S" || side === "N" ? o.Lx : o.Ly)

// ================================================================ HITUNGAN MEP
export function mepOf(o, s, A) {
  const G = o.geo, tw = A.tw, Lx = Math.max(o.Lx - tw, 1), Ly = Math.max(o.Ly - tw, 1), Ain = A.inner
  const hc = s.ceil !== false ? Math.max(G.Hup - 0.1, 2.4) : Math.max(G.Hup, 2.4)     // tinggi plafon / bidang lampu dari lantai
  const doors = []; o.OP.filter((q) => q.door).forEach((q) => q.at.forEach((t) => doors.push({ q, side: q.side, t, w: q.w })))
  const opIv = { S: [], N: [], W: [], E: [] }; o.OP.forEach((q) => q.at.forEach((t) => opIv[q.side].push([t - q.w / 2, t + q.w / 2])))
  const colAt = { S: o.X, N: o.X, W: o.Y, E: o.Y }
  // kandidat titik di dinding (bebas bukaan & kolom)
  const cand = []
  for (const side of ["S", "E", "N", "W"]) {
    const Lw = wallLen(o, side), cw = (side === "S" || side === "N" ? o.C.b : o.C.h) / 2000
    for (let t = 0.5; t <= Lw - 0.5 + 1e-9; t += 0.25) {
      if (opIv[side].some(([a, b]) => t > a - 0.45 && t < b + 0.45)) continue
      if (colAt[side].some((c) => Math.abs(t - c) < cw + 0.2)) continue
      cand.push(wallPt(o, side, t, tw / 2))
    }
  }
  // titik perangkat di samping pintu (dalam), off = jarak dari tepi daun pintu (+ sisi kunci, − sisi engsel);
  // hw = setengah lebar simbol (m) — perangkat tidak saling tumpang tindih, tidak di kolom / bukaan
  const occ = { S: [], N: [], W: [], E: [] }
  const beside = (d, off, hw = 0.2) => {
    const Lw = wallLen(o, d.side), cw = (d.side === "S" || d.side === "N" ? o.C.b : o.C.h) / 2000
    const t0 = off > 0 ? d.t + d.w / 2 + off : d.t - d.w / 2 + off, t1 = off > 0 ? d.t - d.w / 2 - off : d.t + d.w / 2 - off
    const free = (t) => t >= 0.3 && t <= Lw - 0.3 && !colAt[d.side].some((c) => Math.abs(t - c) < cw + hw + 0.02)
      && !opIv[d.side].some(([a, b]) => t > a - hw && t < b + hw) && !occ[d.side].some(([u, h]) => Math.abs(t - u) < h + hw + 0.05)
    const dir0 = Math.sign(t0 - d.t) || 1
    let t = null
    for (let st = 0; st <= 3 + 1e-9 && t === null; st += 0.05) for (const c of [t0 + dir0 * st, t1 - dir0 * st]) if (t === null && free(c)) t = c
    if (t === null) t = Math.min(Math.max(t0, 0.3), Lw - 0.3)
    occ[d.side].push([t, hw])
    return wallPt(o, d.side, t, tw / 2)
  }

  // ---------------------------------------------------------------- penerangan (metode lumen)
  const lp = LAMP()[s.lamp] || LAMP().tl, E = Math.max(+s.lux || 300, 50), MF = 0.8, hm = Math.max(hc - 0.85, 1)
  const K = Lx * Ly / (hm * (Lx + Ly)), UF = interp(UF_TAB, K)
  const Nreq = Math.max(1, Math.ceil(E * Ain / (lp.lm * UF * MF) - 1e-9)), smax = 1.5 * hm
  let lay = null
  for (let nx = 1; nx <= 30; nx++) {
    if (Lx / nx > smax + 1e-9) continue
    const ny = Math.max(Math.ceil(Nreq / nx), Math.ceil(Ly / smax - 1e-9), 1), sc = nx * ny + 0.6 * Math.abs(Math.log((Lx / nx) / (Ly / ny)))
    if (!lay || sc < lay.sc) lay = { nx, ny, sc }
  }
  const lights = []
  for (let j = 0; j < lay.ny; j++) for (let i = 0; i < lay.nx; i++) lights.push({ x: tw / 2 + (i + 0.5) * Lx / lay.nx, y: tw / 2 + (j + 0.5) * Ly / lay.ny, i, j })
  const N = lights.length, Eavg = N * lp.lm * UF * MF / Ain, LPD = N * lp.W / Ain
  // lampu darurat: terdekat tiap pintu + titik terjauh, ≥ 20 % & ≥ 2
  const nE = Math.min(N, Math.max(2, Math.ceil(0.2 * N), doors.length))
  doors.forEach((d) => { const p = wallPt(o, d.side, d.t, tw / 2); const f = lights.filter((l) => !l.em).sort((a, b) => dist(a, p) - dist(b, p))[0]; if (f) f.em = true })
  while (lights.filter((l) => l.em).length < nE) { const em = lights.filter((l) => l.em); const f = lights.filter((l) => !l.em).sort((a, b) => Math.min(...em.map((e) => dist(e, b)), 1e9) - Math.min(...em.map((e) => dist(e, a)), 1e9))[0]; if (!f) break; f.em = true }
  // perangkat di pintu: saklar, EXIT, lampu luar, LP + FACP di pintu utama
  const main = doors.find((d) => d.q.k === "d2") || doors[0]
  const sw = doors.map((d) => beside(d, 0.25, 0.12)), exits = doors.map((d) => wallPt(o, d.side, d.t, tw / 2)), outL = doors.map((d) => wallPt(o, d.side, d.t, -tw / 2))
  const LP = main ? beside(main, -0.9, 0.3) : wallPt(o, "S", o.Lx / 2, tw / 2)
  // stopkontak: merata sepanjang keliling dalam
  const perim = 2 * (Lx + Ly), nS = Math.max(4, Math.ceil(perim / 6)), ordered = cand.slice()
  const arc = (p) => (p.side === "S" ? p.t : p.side === "E" ? o.Lx + p.t : p.side === "N" ? o.Lx + o.Ly + (o.Lx - p.t) : 2 * o.Lx + o.Ly + (o.Ly - p.t))
  const used = new Set(), socks = []
  for (let k = 0; k < nS && ordered.length; k++) { const target = (k + 0.5) * 2 * (o.Lx + o.Ly) / nS; let best = null; ordered.forEach((p, i) => { if (used.has(i)) return; const dd = Math.abs(arc(p) - target); if (!best || dd < best.dd) best = { i, dd } }); if (best) { used.add(best.i); socks.push(ordered[best.i]) } }
  // sirkit penerangan: ular per baris, ≤ 10 armatur per sirkit MCB 10 A
  const snake = []; for (let j = 0; j < lay.ny; j++) { const row = lights.filter((l) => l.j === j).sort((a, b) => a.x - b.x); if (j % 2) row.reverse(); snake.push(...row) }
  const nC = Math.max(1, Math.ceil(N / 10)), per = Math.ceil(N / nC), circ = []
  for (let c = 0; c < nC; c++) circ.push(snake.slice(c * per, (c + 1) * per))
  const man = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
  let cabL = 0; circ.forEach((cc) => { for (let i = 1; i < cc.length; i++) cabL += dist(cc[i - 1], cc[i]); if (cc.length) cabL += man(cc[0], LP) + hc })
  cabL += sw.reduce((a, p) => a + man(p, LP) + hc - 1.4, 0); cabL *= 1.15
  const nSC = Math.ceil(socks.length / 6); let cabS = 0
  for (let c = 0; c < nSC; c++) { const g = socks.slice(c * 6, (c + 1) * 6); for (let i = 1; i < g.length; i++) cabS += man(g[i - 1], g[i]); if (g.length) cabS += man(g[0], LP) + (hc - 0.3) * g.length }
  cabS *= 1.15
  const Wlight = N * lp.W + doors.length * (5 + 15)                 // + EXIT 5 W + lampu luar 15 W per pintu

  // ---------------------------------------------------------------- tata udara (beban pendinginan)
  const tIn = +s.tIn || 24, tOut = +s.tOut || 33, dT = Math.max(tOut - tIn, 0), nP = Math.max(+s.nPers || 0, 0)
  const eqs = (s.eq || []).filter((e) => e.kg > 0), Qeq = eqs.reduce((a, e) => a + (e.kW ?? EQ_HEAT[e.k] ?? 0.3), 0)
  const Uw = 1 / (0.17 + s.tW / 1000 / 0.16 + 2 * s.tPl / 1000 / 0.8)
  const Ur = s.ceil !== false ? (s.ins !== false ? 1 / (0.04 + 1.25 + 0.18 + 0.06 + 0.17) : 1 / (0.04 + 0.18 + 0.06 + 0.17)) : (s.ins !== false ? 1 / (0.04 + 1.25 + 0.17) : 1 / (0.04 + 0.17))
  const dTr = dT + (s.ceil !== false ? 10 : 20)                     // beda suhu ekuivalen atap (matahari pada atap logam)
  const Awin = o.OP.filter((q) => !q.door).reduce((a, q) => a + q.n * q.w * q.h, 0), Adoor = o.OP.filter((q) => q.door).reduce((a, q) => a + q.n * q.w * q.h, 0)
  const Awall = Math.max(A.wallLen * G.Hup - Awin - Adoor, 0), Vol = Ain * hc
  const Lps = Math.max((+s.ach || 0) * Vol / 3.6, 10 * nP), dw = 10                    // udara segar L/s; Δw ≈ 10 g/kg (33 °C/27 °C WB → 24 °C/50 %)
  const loads = [
    [L("Panas peralatan (MCC, SWG, UPS, DCS …)", "Equipment heat (MCC, SWG, UPS, DCS …)"), "ΣQeq", Qeq, 0],
    [L("Lampu", "Lighting"), `${N} × ${lp.W} W`, N * lp.W / 1000, 0],
    [L("Orang", "People"), `${nP} × (75 + 55) W`, nP * 0.075, nP * 0.055],
    [L("Dinding", "Walls"), `U ${nf(Uw, 2)} × ${nf(Awall, 1)} m² × ${nf(dT + 3, 0)} K`, Uw * Awall * (dT + 3) / 1000, 0],
    [L("Atap / plafon", "Roof / ceiling"), `U ${nf(Ur, 2)} × ${nf(Ain, 1)} m² × ${nf(dTr, 0)} K`, Ur * Ain * dTr / 1000, 0],
    [L("Jendela & louver (konduksi + matahari)", "Windows & louvers (conduction + solar)"), `${nf(Awin, 2)} m² × (5,8 × ${nf(dT, 0)} + 150) W/m²`, Awin * (5.8 * dT + 150) / 1000, 0],
    [L("Pintu", "Doors"), `3,0 × ${nf(Adoor, 2)} m² × ${nf(dT, 0)} K`, 3.0 * Adoor * dT / 1000, 0],
    [L("Lantai panggung (kolong terbuka)", "Raised floor (open void below)"), `2,0 × ${nf(Ain, 1)} m² × ${nf(Math.max(dT - 3, 0), 0)} K`, G.hF > 0.2 ? 2.0 * Ain * Math.max(dT - 3, 0) / 1000 : 0, 0],
    [L("Udara segar / infiltrasi", "Fresh air / infiltration"), `${nf(Lps, 0)} L/s · 1,23·ΔT · 3,01·Δw`, 1.23 * Lps * dT / 1000, 3.01 * Lps * dw / 1000],
  ]
  const Qs = loads.reduce((a, r) => a + r[2], 0), Ql = loads.reduce((a, r) => a + r[3], 0), Qt = (Qs + Ql) * 1.1
  const acu = ACU()[s.acType] || ACU().w25, Qu = acu.btu * BTU, nReq = Math.max(1, Math.ceil(Qt / Qu - 1e-9)), nAC = nReq + (s.acRed === "n" ? 0 : 1)
  // letak unit dalam: titik terjauh (sebar merata), mulai dari dinding belakang
  // jangan pasang unit dalam tepat di atas panel listrik (risiko tetesan kondensat / bocor)
  const overEq = (p) => o.EQ.some((e) => {
    const hz = p.side === "S" || p.side === "N", a0 = hz ? e.x0 : e.y0, a1 = hz ? e.x1 : e.y1
    const gap = p.side === "S" ? e.y0 - tw / 2 : p.side === "N" ? o.Ly - tw / 2 - e.y1 : p.side === "W" ? e.x0 - tw / 2 : o.Lx - tw / 2 - e.x1
    return gap < 1.2 && p.t > a0 - 0.7 && p.t < a1 + 0.7
  })
  const acs = [], pool0 = cand.filter((p) => !overEq(p)), pool = pool0.length >= 2 ? pool0 : cand.slice()
  const start = pool.filter((p) => p.side === "N").sort((a, b) => Math.abs(a.t - o.Lx / 2) - Math.abs(b.t - o.Lx / 2))[0] || pool[0]
  if (start) acs.push(start)
  while (acs.length < nAC && pool.length > acs.length) { const f = pool.filter((p) => !acs.includes(p)).sort((a, b) => Math.min(...acs.map((q) => dist(q, b))) - Math.min(...acs.map((q) => dist(q, a))))[0]; if (!f) break; acs.push(f) }
  const zIn = G.hF + (acu.wall ? hc - 0.3 : 1.0)
  const acU = acs.map((p, i) => { const [nx, ny] = NRM[p.side]; return { n: i + 1, in: p, out: { x: p.x + nx * (tw + 1.0), y: p.y + ny * (tw + 1.0) }, pipe: tw + 1.0 + Math.max(zIn - 0.3, 0) + 1.5, cond: tw + 0.5 + zIn, pow: man(p, LP) + 3 } })
  const Pin = nAC * Qu / COP

  // ---------------------------------------------------------------- drainase atap
  const i = Math.max(+s.rain || 150, 20), dD = LEADER[s.dDown] ? +s.dDown : 4, Lr = o.Lx + 0.3
  const Aside = Lr * (o.Ly / 2 + G.ov), Qside = i * Aside / 3600, Aallow = areaAt(LEADER[dD], i)
  const gut = s.gut !== false
  const nPer = gut ? Math.max(2, Math.ceil(Aside / Aallow - 1e-9), Math.ceil(Lr / 12 - 1e-9)) : 0, Aper = gut ? Aside / nPer : Aside
  const dG = +(Object.keys(GUTTER).find((d) => areaAt(GUTTER[d], i) >= Aper - 1e-9) || 10)
  let dpX = []
  if (gut) {
    if (nPer <= o.nx + 1) { for (let k = 0; k < nPer; k++) dpX.push(o.X[Math.round(k * o.nx / (nPer - 1))]) }
    else for (let k = 0; k < nPer; k++) dpX.push(k * o.Lx / (nPer - 1))
    dpX = [...new Set(dpX.map((v) => +v.toFixed(3)))]
  }
  const ext = { S: 0, N: 0, W: 0, E: 0 }; A.stairs.forEach((x) => { ext[x.side] = Math.max(ext[x.side], x.Ld + x.G) })
  const eD = G.ov + 0.4, ditchLen = 2 * (o.Lx + 2 * eD) + 2 * (o.Ly + 2 * eD), Qtot = 2 * Qside / 1000          // m³/s
  const S0 = 0.005, nMan = 0.015
  const dcap = (b) => { const h = 0.8 * b / 1000, B = b / 1000, Aw = B * h, Rh = Aw / (B + 2 * h); return Aw * Math.pow(Rh, 2 / 3) * Math.sqrt(S0) / nMan }
  const dSize = DITCH.find((b) => dcap(b) >= Qtot) || DITCH[DITCH.length - 1]
  const culv = Object.values(ext).filter((v) => v > eD - 0.4).length

  // ---------------------------------------------------------------- proteksi kebakaran (indikatif)
  const fire = s.fire !== false
  const nSx = Math.max(1, Math.ceil(Lx / 9.1 - 1e-9)), nSy = Math.max(1, Math.ceil(Ly / 9.1 - 1e-9)), sds = []
  if (fire) for (let j = 0; j < nSy; j++) for (let k = 0; k < nSx; k++) sds.push({ x: tw / 2 + (k + 0.5) * Lx / nSx, y: tw / 2 + (j + 0.5) * Ly / nSy })
  const sdUnder = fire && s.flr === "raised" ? sds.length : 0
  const apar = []
  if (fire) { doors.forEach((d) => apar.push(beside(d, 0.75, 0.22))); while (apar.length < 2 && cand.length) { const f = cand.slice().sort((a, b) => Math.min(...apar.map((q) => dist(q, b)), 1e9) - Math.min(...apar.map((q) => dist(q, a)), 1e9))[0]; apar.push(f) }
    // titik ruang ≤ 10 m dari APAR terdekat (jarak antar APAR ≤ 15 m)
    const pts = []; for (let x = tw / 2 + 0.5; x < o.Lx - tw / 2; x += 1) for (let y = tw / 2 + 0.5; y < o.Ly - tw / 2; y += 1) pts.push({ x, y })
    const far = () => pts.some((p) => Math.min(...apar.map((q) => dist(q, p))) > 10)
    for (let g = 0; g < 12 && far() && cand.length; g++) { const pf = pts.reduce((m, p) => { const d = Math.min(...apar.map((q) => dist(q, p))); return !m || d > m.d ? { p, d } : m }, null).p; apar.push(cand.slice().sort((a, b) => dist(a, pf) - dist(b, pf))[0]) } }
  const mcp = fire ? doors.map((d) => beside(d, -0.35, 0.15)) : [], facp = fire && main ? beside(main, -1.5, 0.35) : null
  let cabF = 0; if (fire) { for (let k = 1; k < sds.length; k++) cabF += man(sds[k - 1], sds[k]); cabF += (sds.length ? man(sds[0], facp || LP) : 0) + mcp.reduce((a, p) => a + man(p, facp || LP) + hc - 1.4, 0) + (sdUnder ? cabF : 0); cabF *= 1.15 }

  return { hc, tw, Lx, Ly, Ain, doors, cand,
    lit: { lp, E, MF, hm, K, UF, Nreq, N, nx: lay.nx, ny: lay.ny, sxL: Lx / lay.nx, syL: Ly / lay.ny, Eavg, LPD, nE, lights, sw, exits, outL, LP, socks, circ, nC, nSC, cabL, cabS, W: Wlight },
    ac: { tIn, tOut, dT, nP, Qeq, Uw, Ur, dTr, Awin, Adoor, Awall, Vol, Lps, loads, Qs, Ql, Qt, acu, Qu, nReq, n: nAC, units: acU, Pin, zIn },
    dr: { i, dD, Lr, Aside, Qside, Aallow, nPer, Aper, dG, dpX, gut, eD, ditchLen, Qtot, dSize, dcap: dcap(dSize), culv, S0, nMan },
    fr: { on: fire, sds, sdUnder, nSx, nSy, apar, mcp, facp, cabF } }
}

// ---------------------------------------------------------------- pemeriksaan (info — sudah dirancang memenuhi)
export function mepChecks(M) {
  const g = L("MEP (penerangan, AC, drainase)", "MEP (lighting, HVAC, drainage)"), out = []
  out.push(chk(g, L("Kuat penerangan rata-rata E ≥ target", "Average illuminance E ≥ target"), L("SNI 6197:2011 · metode lumen", "SNI 6197:2011 · lumen method"), M.lit.Eavg, M.lit.E, "lux", { mode: "ge", info: true, d: 0, note: `${M.lit.N} × ${M.lit.lp.lm} lm · UF ${nf(M.lit.UF, 2)} · MF ${M.lit.MF}` }))
  out.push(chk(g, L("Kapasitas AC (tanpa unit cadangan) ≥ beban pendinginan", "AC capacity (without standby) ≥ cooling load"), "ASHRAE Fundamentals · SNI 6390:2020", M.ac.nReq * M.ac.Qu, M.ac.Qt, "kW", { mode: "ge", info: true, d: 2, note: `${M.ac.n} × ${M.ac.acu.nm}${M.ac.n > M.ac.nReq ? " (N+1)" : ""}` }))
  if (M.dr.gut) out.push(chk(g, L("Luas atap per pipa tegak ≤ kapasitas pipa", "Roof area per downpipe ≤ pipe capacity"), L("IPC Tabel 1106.2 · SNI 8153:2015", "IPC Table 1106.2 · SNI 8153:2015"), M.dr.Aper, M.dr.Aallow, "m²", { info: true, d: 1, note: `${M.dr.nPer} × Ø${M.dr.dD}" ${L("per sisi", "per side")} · i ${nf(M.dr.i, 0)} mm/${L("jam", "h")}` }))
  out.push(chk(g, L("Debit atap ≤ kapasitas saluran keliling (Manning)", "Roof runoff ≤ perimeter drain capacity (Manning)"), "Q = A·R^⅔·S^½ / n", M.dr.Qtot * 1000, M.dr.dcap * 1000, "L/s", { info: true, d: 1, note: `U${M.dr.dSize} · S ${nf(M.dr.S0 * 100, 1)} % · n ${M.dr.nMan}` }))
  return out
}

// ---------------------------------------------------------------- tabel
export function mepTables(o, s, M) {
  const t = [], li = M.lit, ac = M.ac, dr = M.dr, fr = M.fr
  t.push({ mep: true, title: L("Penerangan — metode lumen (SNI 6197:2011)", "Lighting — lumen method (SNI 6197:2011)"), cols: [L("Besaran", "Quantity"), L("Rumus", "Formula"), L("Nilai", "Value")], rows: [
    [L("Luas dalam A · tinggi plafon", "Inside area A · ceiling height"), "", `${nf(M.Ain, 1)} m² · ${nf(M.hc, 2)} m`],
    [L("Target kuat penerangan", "Target illuminance"), "E", `${nf(li.E, 0)} lux`],
    [L("Indeks ruang", "Room index"), "K = L·W / (hm·(L + W))", `${nf(li.K, 2)} (hm ${nf(li.hm, 2)} m)`],
    [L("Faktor utilisasi · pemeliharaan", "Utilisation · maintenance factor"), "UF · MF", `${nf(li.UF, 2)} · ${nf(li.MF, 2)}`],
    [L("Jumlah armatur perlu", "Luminaires required"), "N = E·A / (Φ·UF·MF)", `${nf(li.E * M.Ain / (li.lp.lm * li.UF * li.MF), 1)} → ${li.Nreq}`],
    [L("Susunan dipasang", "Layout installed"), `${li.nx} × ${li.ny}`, `${li.N} × ${li.lp.nm} (${nf(li.lp.lm, 0)} lm) · ${L("jarak", "spacing")} ${nf(li.sxL, 2)} × ${nf(li.syL, 2)} m ≤ 1,5·hm`],
    [L("Kuat penerangan rata-rata", "Average illuminance"), "E = N·Φ·UF·MF / A", `${nf(li.Eavg, 0)} lux`],
    [L("Kepadatan daya lampu", "Lighting power density"), "LPD = N·W / A", `${nf(li.LPD, 1)} W/m²`],
    [L("Darurat · EXIT · saklar · stopkontak", "Emergency · EXIT · switches · sockets"), "", `${li.nE} · ${li.exits.length} · ${li.sw.length} · ${li.socks.length}`],
    [L("Sirkit penerangan · stopkontak", "Lighting · socket circuits"), L("≤ 10 armatur / MCB 10 A · ≤ 6 kotak kontak / MCB 16 A", "≤ 10 luminaires / 10 A MCB · ≤ 6 sockets / 16 A MCB"), `${li.nC} · ${li.nSC}`]] })
  t.push({ mep: true, title: L("Beban pendinginan & pemilihan AC", "Cooling load & AC selection"), cols: [L("Sumber panas", "Heat source"), L("Dasar hitungan", "Basis"), L("Sensibel (kW)", "Sensible (kW)"), L("Laten (kW)", "Latent (kW)")],
    rows: [...ac.loads.map((r) => [r[0], r[1], nf(r[2], 2), nf(r[3], 2)]),
      [L("Jumlah", "Total"), `ΔT ${nf(ac.dT, 0)} K (${nf(ac.tOut, 0)} → ${nf(ac.tIn, 0)} °C)`, nf(ac.Qs, 2), nf(ac.Ql, 2)],
      [L("Beban rencana (+10 %)", "Design load (+10 %)"), `= ${nf(ac.Qt / BTU / 1000, 1)} ×1000 BTU/h`, nf(ac.Qt, 2), ""],
      [L("Unit dipasang", "Units installed"), `${ac.n} × ${ac.acu.nm} = ${nf(ac.n * ac.Qu, 1)} kW`, `${L("perlu", "required")} ${ac.nReq}${ac.n > ac.nReq ? ` + 1 ${L("cadangan", "standby")}` : ""}`, `${nf(ac.Pin, 1)} kW ${L("listrik", "electric")}`]] })
  t.push({ mep: true, title: L("Drainase atap — talang, pipa tegak & saluran keliling", "Roof drainage — gutters, downpipes & perimeter drain"), cols: [L("Besaran", "Quantity"), L("Rumus / acuan", "Formula / reference"), L("Nilai", "Value")], rows: [
    [L("Intensitas hujan rencana", "Design rainfall intensity"), L("data lokal (5 menit, T = 10 th)", "local data (5 min, T = 10 yr)"), `${nf(dr.i, 0)} mm/${L("jam", "h")}`],
    [L("Luas atap per sisi (proyeksi)", "Roof area per side (plan)"), "(Lx + 0,3)·(Ly/2 + ov)", `${nf(dr.Aside, 1)} m²`],
    [L("Debit per sisi", "Flow per side"), "Q = i·A / 3600 (C = 1)", `${nf(dr.Qside, 2)} L/s`],
    ...(dr.gut ? [[L("Kapasitas pipa tegak", "Downpipe capacity"), `IPC 1106.2 · Ø${dr.dD}"`, `${nf(dr.Aallow, 0)} m² / ${L("pipa", "pipe")}`],
      [L("Pipa tegak per sisi", "Downpipes per side"), L("maks(2; A/Aizin; L/12 m)", "max(2; A/Aallow; L/12 m)"), `${dr.nPer} × Ø${dr.dD}" (${nf(dr.Aper, 1)} m² ${L("tiap pipa", "each")})`],
      [L("Talang (setara ½ lingkaran)", "Gutter (half-round equivalent)"), L("IPC 1106.6 · kemiringan 0,5 %", "IPC 1106.6 · 0.5 % fall"), `Ø${dr.dG}" (${L("lebar", "width")} ≈ ${nf(dr.dG * 25.4, 0)} mm)`]] : [[L("Talang", "Gutters"), "", L("tidak ada — air jatuh dari tritisan ke saluran", "none — water drips from the eaves into the drain")]]),
    [L("Saluran keliling (U-ditch beton)", "Perimeter drain (precast U-ditch)"), `Manning · S ${nf(dr.S0 * 100, 1)} % · n ${dr.nMan}`, `U${dr.dSize}: ${nf(dr.dcap * 1000, 0)} L/s ≥ ${nf(dr.Qtot * 1000, 1)} L/s · ${nf(dr.ditchLen, 1)} m`]] })
  if (fr.on) t.push({ mep: true, title: L("Proteksi kebakaran (indikatif)", "Fire protection (indicative)"), cols: [L("Perangkat", "Device"), L("Acuan", "Reference"), L("Jumlah", "Qty")], rows: [
    [L("Detektor asap di plafon", "Ceiling smoke detectors"), L("jarak ≤ 9,1 m, ≤ 4,55 m dari dinding (NFPA 72 / SNI 03-3985)", "spacing ≤ 9.1 m, ≤ 4.55 m from walls (NFPA 72 / SNI 03-3985)"), `${fr.sds.length} (${fr.nSx} × ${fr.nSy})`],
    ...(fr.sdUnder ? [[L("Detektor asap di bawah raised floor", "Under-floor smoke detectors"), "NFPA 72", fr.sdUnder]] : []),
    [L("APAR CO₂ 5 kg (kelas B/C)", "CO₂ 5 kg extinguishers (class B/C)"), L("jarak antar APAR ≤ 15 m (Permenaker 04/1980), di samping pintu", "≤ 15 m apart (Permenaker 04/1980), beside doors"), fr.apar.length],
    [L("Titik panggil manual · panel alarm", "Manual call points · alarm panel"), L("tiap pintu keluar · 1 FACP", "each exit door · 1 FACP"), `${fr.mcp.length} · ${fr.facp ? 1 : 0}`]] })
  return t
}

// ---------------------------------------------------------------- MTO grup "mep"
export function mepMto(mto, o, s, M) {
  const li = M.lit, ac = M.ac, dr = M.dr, fr = M.fr, nd = M.doors.length, A = "mep"
  mto.add(A, li.lp.nm, L(`${li.nx} × ${li.ny} − darurat`, `${li.nx} × ${li.ny} − emergency`), li.N - li.nE, "unit", { n: li.N - li.nE })
  mto.add(A, `${li.lp.nm} + ${L("baterai darurat 3 jam", "3 h emergency battery")}`, L("dekat pintu + tersebar", "near doors + spread"), li.nE, "unit", { n: li.nE })
  if (nd) {
    mto.add(A, L("Lampu tanda EXIT LED + baterai", "LED EXIT sign + battery"), L("di atas tiap pintu (dalam)", "above each door (inside)"), nd, "unit", { n: nd })
    mto.add(A, L("Lampu dinding luar IP65 15 W", "Outdoor wall light IP65 15 W"), L("di atas tiap pintu (luar)", "above each door (outside)"), nd, "unit", { n: nd })
    mto.add(A, L("Saklar (h 1,4 m)", "Switch (h 1.4 m)"), L("sisi kunci tiap pintu", "latch side of each door"), li.sw.length, "unit", { n: li.sw.length })
  }
  mto.add(A, L("Kotak kontak 1 fasa 16 A + arde (h 0,3 m)", "1-phase 16 A socket outlet + earth (h 0.3 m)"), L("merata di keliling dinding", "spread along the walls"), li.socks.length, "unit", { n: li.socks.length })
  mto.add(A, L("Panel penerangan & daya LP (MCB + ELCB)", "Lighting & small-power panel LP (MCB + RCCB)"), L(`${li.nC} sirkit lampu + ${li.nSC} sirkit kotak kontak + ${ac.n} sirkit AC + cadangan`, `${li.nC} lighting + ${li.nSC} socket + ${ac.n} AC circuits + spares`), 1, "unit", { n: 1 })
  mto.add(A, L("Kabel NYM 3×2,5 mm² — penerangan", "NYM 3×2.5 mm² cable — lighting"), L("jalur antar armatur + ke LP + turun saklar, +15 %", "luminaire runs + homeruns + switch drops, +15 %"), li.cabL, "m")
  mto.add(A, L("Kabel NYM 3×2,5 mm² — kotak kontak", "NYM 3×2.5 mm² cable — sockets"), L("sepanjang dinding + ke LP + turun, +15 %", "along walls + homeruns + drops, +15 %"), li.cabS, "m")
  mto.add(A, L("Pipa conduit PVC Ø20 mm + aksesori", "Ø20 mm PVC conduit + fittings"), L("= panjang kabel penerangan & kotak kontak", "= lighting & socket cable length"), li.cabL + li.cabS, "m")
  mto.add(A, `${ac.acu.nm} (${L("unit dalam + luar", "indoor + outdoor")})`, `${ac.nReq}${ac.n > ac.nReq ? " + 1 " + L("cadangan", "standby") : ""} · ${nf(ac.Qt, 1)} kW ${L("beban", "load")}`, ac.n, L("set", "set"), { n: ac.n })
  mto.add(A, L("Pipa refrigeran tembaga berinsulasi (sepasang)", "Insulated copper refrigerant pipe (pair)"), L("tembus dinding + turun ke unit luar + 1,5 m", "through wall + down to the outdoor unit + 1.5 m"), ac.units.reduce((a, u) => a + u.pipe, 0), "m")
  mto.add(A, L("Pipa kondensat PVC Ø¾\" ke saluran", "Ø¾\" PVC condensate pipe to the drain"), L("tiap unit dalam", "each indoor unit"), ac.units.reduce((a, u) => a + u.cond, 0), "m")
  mto.add(A, L("Kabel daya AC NYM 3×4 mm²", "NYM 3×4 mm² AC power cable"), L("dari LP ke tiap unit + 3 m", "from LP to each unit + 3 m"), ac.units.reduce((a, u) => a + u.pow, 0), "m")
  mto.add(A, L("Dudukan beton / bracket unit luar", "Outdoor-unit concrete pad / bracket"), "", ac.n, "unit", { n: ac.n })
  if (dr.gut) {
    mto.add(A, `${L("Talang galvalum (setara ½ lingkaran", "Al-Zn gutter (half-round equiv.")} Ø${dr.dG}")`, L("2 sisi tritisan, kemiringan 0,5 %", "both eaves, 0.5 % fall"), 2 * dr.Lr, "m")
    const nD = 2 * dr.dpX.length, hD = o.geo.hE - o.geo.ov * Math.tan(o.geo.th * Math.PI / 180) + 0.3
    mto.add(A, `${L("Pipa tegak air hujan PVC", "PVC rainwater downpipe")} Ø${dr.dD}" + ${L("klem, elbow & corong", "clamps, elbows & outlet")}`, `${nD} × ${nf(hD, 2)} m`, nD * hD, "m", { n: nD })
    mto.add(A, L("Bak kontrol / splash block kaki pipa tegak", "Inspection pit / splash block at downpipe foot"), "", nD, "unit", { n: nD })
  }
  mto.add(A, `${L("Saluran U-ditch beton pracetak", "Precast concrete U-ditch")} U${dr.dSize} + ${L("tutup di tangga", "covers at stairs")}`, L(`keliling, ${nf(dr.eD, 2)} m dari as dinding · S ${nf(dr.S0 * 100, 1)} %`, `perimeter, ${nf(dr.eD, 2)} m from wall lines · S ${nf(dr.S0 * 100, 1)} %`), dr.ditchLen, "m")
  if (fr.on) {
    mto.add(A, L("Detektor asap (smoke detector)", "Smoke detector"), fr.sdUnder ? L("plafon + bawah raised floor", "ceiling + under raised floor") : L("di plafon", "on the ceiling"), fr.sds.length + fr.sdUnder, "unit", { n: fr.sds.length + fr.sdUnder })
    mto.add(A, L("APAR CO₂ 5 kg + bracket + tanda", "CO₂ 5 kg extinguisher + bracket + sign"), "", fr.apar.length, "unit", { n: fr.apar.length })
    mto.add(A, L("Titik panggil manual (MCP) + bel/strobo", "Manual call point (MCP) + bell/strobe"), L("tiap pintu keluar", "each exit door"), fr.mcp.length, "unit", { n: fr.mcp.length })
    if (fr.facp) mto.add(A, L("Panel alarm kebakaran FACP 2 zona", "2-zone fire alarm panel (FACP)"), "", 1, "unit", { n: 1 })
    mto.add(A, L("Kabel alarm FRC 2×1,5 mm² + conduit", "FRC 2×1.5 mm² alarm cable + conduit"), L("antar detektor + MCP + ke FACP, +15 %", "detector loop + MCPs + to FACP, +15 %"), fr.cabF, "m")
  }
}

// ---------------------------------------------------------------- lembar hitung
export function mepSteps(M) {
  const li = M.lit, ac = M.ac, dr = M.dr
  return [{ h: L("MEP — penerangan, tata udara & drainase atap", "MEP — lighting, air conditioning & roof drainage"), rows: [
    [L("Indeks ruang", "Room index"), "K = L·W / (hm·(L + W))", `${nf(M.Lx, 2)} × ${nf(M.Ly, 2)} / (${nf(li.hm, 2)} × ${nf(M.Lx + M.Ly, 2)})`, nf(li.K, 2)],
    [L("Jumlah armatur", "Luminaires"), "N = E·A / (Φ·UF·MF)", `${nf(li.E, 0)} × ${nf(M.Ain, 1)} / (${nf(li.lp.lm, 0)} × ${nf(li.UF, 2)} × ${nf(li.MF, 2)})`, `${li.Nreq} → ${li.nx} × ${li.ny} = ${li.N}`],
    [L("Kuat penerangan terpasang", "Installed illuminance"), "E = N·Φ·UF·MF / A", "", `${nf(li.Eavg, 0)} lux`],
    [L("U dinding AAC + plester", "U of AAC wall + plaster"), "U = 1 / (Rs + t/λ + 2·tp/λp)", `1 / (0,17 + ${nf(M.tw, 3)}/0,16 + …)`, `${nf(ac.Uw, 2)} W/m²K`],
    [L("Udara segar", "Fresh air"), L("maks(ACH·V/3,6; 10 L/s·orang)", "max(ACH·V/3.6; 10 L/s·person)"), `V ${nf(ac.Vol, 0)} m³`, `${nf(ac.Lps, 0)} L/s`],
    [L("Beban pendinginan", "Cooling load"), "Q = 1,1·(ΣQs + ΣQl)", `1,1 × (${nf(ac.Qs, 2)} + ${nf(ac.Ql, 2)})`, `${nf(ac.Qt, 2)} kW`],
    [L("Jumlah unit AC", "AC units"), "n = ⌈Q / Qunit⌉ (+1)", `${nf(ac.Qt, 2)} / ${nf(ac.Qu, 2)}`, `${ac.n}`],
    [L("Debit atap per sisi", "Roof flow per side"), "Q = i·A / 3600", `${nf(dr.i, 0)} × ${nf(dr.Aside, 1)} / 3600`, `${nf(dr.Qside, 2)} L/s`],
    ...(dr.gut ? [[L("Pipa tegak", "Downpipes"), L("A ≤ Aizin (IPC 1106.2)", "A ≤ Aallow (IPC 1106.2)"), `${nf(dr.Aper, 1)} ≤ ${nf(dr.Aallow, 0)} m²`, `${dr.nPer} × Ø${dr.dD}" ${L("per sisi", "per side")}`]] : []),
    [L("Saluran keliling", "Perimeter drain"), "Q = A·R^⅔·S^½ / n", `U${dr.dSize}, S ${nf(dr.S0, 3)}, n ${dr.nMan}`, `${nf(dr.dcap * 1000, 0)} L/s ≥ ${nf(dr.Qtot * 1000, 1)} L/s`]] }]
}

// ================================================================ GAMBAR
// kerangka denah: lantai, dinding (celah bukaan), kolom, as; mengembalikan X, Y, k
function shell(o, A, P, title, label, opt = {}) {
  const Wd = 980, Hd = 740, s0 = root(Wd, Hd, P, label), G = o.geo, tw = A.tw
  const m = opt.margin ?? Math.max(G.ov, 1.3) + 0.6
  const xmin = -m, xmax = o.Lx + m, ymin = -m, ymax = o.Ly + m
  const k = Math.min((Wd - 180) / (xmax - xmin), (Hd - 230) / (ymax - ymin)), x0 = 100 + (Wd - 180 - (xmax - xmin) * k) / 2 - xmin * k, yb = Hd - 150 - (Hd - 230 - (ymax - ymin) * k) / 2 + ymin * k
  const X = (x) => x0 + x * k, Y = (y) => yb - y * k
  scaled(s0, k, { lay: { "*": "ME", wind: "ME", acc: "ME", ok: "ME", bad: "ME" } })
  T(s0, 20, 30, title, { c: P.ink, fs: 14, b: true })
  if (opt.floor !== false) R(s0, X(0), Y(o.Ly), o.Lx * k, o.Ly * k, P.concL, "none", { op: 0.3 })
  o.X.forEach((x, i) => { path(s0, `M${X(x)} ${Y(ymax) + 4} V${Y(ymin) - 2}`, { stroke: P.mut, "stroke-width": 0.7, "stroke-dasharray": "12 4 2 4" }); s0.append(sv("circle", { cx: X(x), cy: Y(ymax) - 8, r: 10, fill: P.bg, stroke: P.ink, "stroke-width": 1.2 })); T(s0, X(x), Y(ymax) - 7, gridN(i), { c: P.ink, fs: 9, b: true, a: "middle", base: "middle" }) })
  o.Y.forEach((y, j) => { path(s0, `M${X(xmin) - 4} ${Y(y)} H${X(xmax)}`, { stroke: P.mut, "stroke-width": 0.7, "stroke-dasharray": "12 4 2 4" }); s0.append(sv("circle", { cx: X(xmin) - 16, cy: Y(y), r: 10, fill: P.bg, stroke: P.ink, "stroke-width": 1.2 })); T(s0, X(xmin) - 16, Y(y) + 1, gridL(j), { c: P.ink, fs: 9, b: true, a: "middle", base: "middle" }) })
  if (opt.walls !== false) {
    const gaps = { S: [], N: [], W: [], E: [] }; o.OP.forEach((q) => q.at.forEach((t) => gaps[q.side].push([t - q.w / 2, t + q.w / 2])))
    for (const side of ["S", "N", "W", "E"]) {
      const hz = side === "S" || side === "N", Lw = hz ? o.Lx : o.Ly, g = gaps[side].slice().sort((a, b) => a[0] - b[0]), c = side === "S" ? 0 : side === "N" ? o.Ly : side === "W" ? 0 : o.Lx
      let a = -tw / 2; const segs = []
      g.forEach(([g0, g1]) => { if (g0 > a) segs.push([a, g0]); a = Math.max(a, g1) }); if (a < Lw + tw / 2) segs.push([a, Lw + tw / 2])
      segs.forEach(([p, q]) => R(s0, ...(hz ? [X(p), Y(c + tw / 2), (q - p) * k, tw * k] : [X(c - tw / 2), Y(q), tw * k, (q - p) * k]), P.line, P.mut, { sw: 0.6, op: 0.9 }))
      g.forEach(([g0, g1]) => { if (hz) ln(s0, X(g0), Y(c), X(g1), Y(c), P.mut, 0.8, { "stroke-dasharray": "3 2" }); else ln(s0, X(c), Y(g0), X(c), Y(g1), P.mut, 0.8, { "stroke-dasharray": "3 2" }) })
    }
    for (const x of o.X) for (const y of o.Y) R(s0, X(x) - o.C.b / 2000 * k, Y(y) - o.C.h / 2000 * k, o.C.b / 1000 * k, o.C.h / 1000 * k, P.concD, P.ink, { sw: 0.8 })
  }
  if (opt.eq) o.EQ.forEach((e) => { const c = eqCol(e.k, P); R(s0, X(e.x0), Y(e.y1), e.a * k, e.b * k, c, c, { sw: 0.8, op: 0.18 }); T(s0, X((e.x0 + e.x1) / 2), Y((e.y0 + e.y1) / 2) + 3, String(e.nm).slice(0, 12), { c, fs: 8, a: "middle" }) })
  return { s0, X, Y, k, Wd, Hd }
}
// catatan dibungkus per kata (lebar ≈ 5,2 px/karakter pada fs 9,5); mengembalikan y berikutnya
function notes(s0, P, x, y, list, maxW = 940) {
  const n = Math.floor(maxW / 5.2)
  list.forEach((txt) => {
    const words = String(txt).split(" "); let line = ""
    words.forEach((w) => { if ((line + " " + w).trim().length > n) { T(s0, x, y, line.trim(), { c: P.mut, fs: 9.5 }); y += 15; line = w } else line += " " + w })
    if (line.trim()) { T(s0, x, y, line.trim(), { c: P.mut, fs: 9.5 }); y += 17 }
  })
  return y
}
// simbol legenda
function legend(s0, P, x, y, items) {
  let cx = x
  items.forEach(([draw, txt]) => { draw(cx + 8, y - 4); T(s0, cx + 20, y, txt, { c: P.mut, fs: 9 }); cx += 30 + txt.length * 5.3 })
}

// ---------------------------------------------------------------- denah ME: penerangan, kotak kontak, proteksi kebakaran
export function mepPlan(o, s, A, M, P) {
  const li = M.lit, fr = M.fr
  const { s0, X, Y, k, Hd } = shell(o, A, P, L(`Denah ME — titik lampu, saklar, kotak kontak & proteksi kebakaran (plafon +${nf(o.geo.hF + M.hc, 2)})`, `ME plan — luminaires, switches, sockets & fire protection (ceiling +${nf(o.geo.hF + M.hc, 2)})`), L("Denah ME", "ME plan"), { eq: true })
  const Ylw = "#D9A400", red = P.bad
  // jalur sirkit (putus-putus tipis) + label
  li.circ.forEach((cc, ci) => {
    if (!cc.length) return
    path(s0, "M" + cc.map((l) => `${X(l.x).toFixed(PX.d)} ${Y(l.y).toFixed(PX.d)}`).join(" L"), { stroke: Ylw, "stroke-width": 0.8, "stroke-dasharray": "4 3", fill: "none", opacity: 0.9 })
    path(s0, `M${X(cc[0].x)} ${Y(cc[0].y)} L${X(li.LP.x)} ${Y(cc[0].y)} L${X(li.LP.x)} ${Y(li.LP.y)}`, { stroke: Ylw, "stroke-width": 0.6, "stroke-dasharray": "2 3", fill: "none", opacity: 0.7 })
    T(s0, X(cc[0].x) + 6, Y(cc[0].y) - 7, `L${ci + 1}`, { c: Ylw, fs: 8.5, b: true }); halo(s0, P)
  })
  // armatur
  const fw = lim(P, li.lp.a * k, li.lp.rnd ? 7 : 16), fh = lim(P, li.lp.b * k, li.lp.rnd ? 7 : 5)
  li.lights.forEach((l) => {
    if (li.lp.rnd) s0.append(sv("circle", { cx: X(l.x), cy: Y(l.y), r: fw / 2, fill: l.em ? Ylw : P.bg, stroke: Ylw, "stroke-width": 1.4 }))
    else R(s0, X(l.x) - fw / 2, Y(l.y) - fh / 2, fw, fh, l.em ? Ylw : P.bg, Ylw, { sw: 1.4 })
    if (l.em) { T(s0, X(l.x), Y(l.y) + fh / 2 + 9, "E", { c: Ylw, fs: 8, b: true, a: "middle" }); halo(s0, P) }
  })
  // detektor asap
  fr.sds.forEach((p) => { s0.append(sv("circle", { cx: X(p.x) + fw / 2 + 9, cy: Y(p.y), r: 5.5, fill: P.bg, stroke: red, "stroke-width": 1.3 })); T(s0, X(p.x) + fw / 2 + 9, Y(p.y) + 2.5, "S", { c: red, fs: 6.5, b: true, a: "middle" }) })
  const inward = (p, d) => { const [nx, ny] = NRM[p.side]; return [X(p.x - nx * d), Y(p.y - ny * d)] }
  // saklar, kotak kontak, LP, EXIT, lampu luar, APAR, MCP, FACP
  li.sw.forEach((p) => { const [x, y] = inward(p, 0.12); s0.append(sv("circle", { cx: x, cy: y, r: 3.2, fill: P.ink })); const [x2, y2] = inward(p, 0.45); ln(s0, x, y, x2, y2, P.ink, 1); T(s0, x2 + 3, y2 - 3, "S", { c: P.ink, fs: 8, b: true }) })
  li.socks.forEach((p) => { const [x, y] = inward(p, 0.14); s0.append(sv("circle", { cx: x, cy: y, r: 4.2, fill: P.bg, stroke: P.wind, "stroke-width": 1.3 })); ln(s0, x - 4.2, y, x + 4.2, y, P.wind, 1.1) })
  { const [x, y] = inward(li.LP, 0.18); R(s0, x - 9, y - 6, 18, 12, P.ink, P.ink); T(s0, x, y + 3.5, "LP", { c: P.bg, fs: 7.5, b: true, a: "middle" }) }
  li.exits.forEach((p) => { const [x, y] = inward(p, 0.35); R(s0, x - 11, y - 5, 22, 10, P.ok, P.ok); T(s0, x, y + 3, "EXIT", { c: "#fff", fs: 6.5, b: true, a: "middle" }) })
  li.outL.forEach((p) => { const [nx, ny] = NRM[p.side], x = X(p.x + nx * 0.2), y = Y(p.y + ny * 0.2); s0.append(sv("circle", { cx: x, cy: y, r: 4.5, fill: P.bg, stroke: Ylw, "stroke-width": 1.2 })); ln(s0, x - 3, y - 3, x + 3, y + 3, Ylw, 1); ln(s0, x - 3, y + 3, x + 3, y - 3, Ylw, 1) })
  fr.apar.forEach((p) => { const [x, y] = inward(p, 0.2); path(s0, `M${x} ${y - 6} L${x + 5.5} ${y + 4} L${x - 5.5} ${y + 4} Z`, { fill: red }); T(s0, x, y + 13, "APAR", { c: red, fs: 6.5, b: true, a: "middle" }); halo(s0, P) })
  fr.mcp.forEach((p) => { const [x, y] = inward(p, 0.14); R(s0, x - 4, y - 4, 8, 8, red, red); T(s0, x, y - 7, "MCP", { c: red, fs: 6.5, b: true, a: "middle" }); halo(s0, P) })
  if (fr.facp) { const [x, y] = inward(fr.facp, 0.18); R(s0, x - 11, y - 6, 22, 12, P.bg, red, { sw: 1.4 }); T(s0, x, y + 3.5, "FACP", { c: red, fs: 6.5, b: true, a: "middle" }) }
  // legenda + ringkasan
  const yl = Hd - 92
  legend(s0, P, 20, yl, [
    [(x, y) => R(s0, x - 8, y - 2.5, 16, 5, P.bg, Ylw, { sw: 1.3 }), L(`armatur ${li.lp.W} W (${li.N})`, `luminaire ${li.lp.W} W (${li.N})`)],
    [(x, y) => R(s0, x - 8, y - 2.5, 16, 5, Ylw, Ylw), L(`+ baterai darurat E (${li.nE})`, `+ emergency battery E (${li.nE})`)],
    [(x, y) => { s0.append(sv("circle", { cx: x, cy: y, r: 3, fill: P.ink })) }, L(`saklar S (${li.sw.length})`, `switch S (${li.sw.length})`)],
    [(x, y) => { s0.append(sv("circle", { cx: x, cy: y, r: 4, fill: P.bg, stroke: P.wind, "stroke-width": 1.2 })); ln(s0, x - 4, y, x + 4, y, P.wind, 1) }, L(`kotak kontak (${li.socks.length})`, `socket (${li.socks.length})`)],
    [(x, y) => R(s0, x - 9, y - 5, 18, 10, P.ok, P.ok), `EXIT (${li.exits.length})`],
  ])
  legend(s0, P, 20, yl + 18, [
    [(x, y) => R(s0, x - 8, y - 5, 16, 10, P.ink, P.ink), L("panel LP", "LP panel")],
    [(x, y) => { s0.append(sv("circle", { cx: x, cy: y, r: 5, fill: P.bg, stroke: red, "stroke-width": 1.2 })) }, L(`detektor asap (${fr.sds.length})`, `smoke detector (${fr.sds.length})`)],
    [(x, y) => path(s0, `M${x} ${y - 5} L${x + 5} ${y + 4} L${x - 5} ${y + 4} Z`, { fill: red }), `APAR CO₂ (${fr.apar.length})`],
    [(x, y) => R(s0, x - 4, y - 4, 8, 8, red, red), `MCP (${fr.mcp.length})`],
    [(x, y) => ln(s0, x - 9, y, x + 9, y, Ylw, 1, { "stroke-dasharray": "4 3" }), L(`sirkit L1…L${li.nC} ke LP`, `circuits L1…L${li.nC} to LP`)],
  ])
  notes(s0, P, 20, yl + 40, [L(`E rata-rata ${nf(li.Eavg, 0)} lux (target ${nf(li.E, 0)}) · ${li.nx} × ${li.ny} armatur, jarak ${nf(li.sxL, 2)} × ${nf(li.syL, 2)} m · LPD ${nf(li.LPD, 1)} W/m² · kotak kontak h 0,3 m, saklar h 1,4 m · posisi indikatif, koordinasikan dengan rak kabel & peralatan.`,
    `Average E ${nf(li.Eavg, 0)} lux (target ${nf(li.E, 0)}) · ${li.nx} × ${li.ny} luminaires at ${nf(li.sxL, 2)} × ${nf(li.syL, 2)} m · LPD ${nf(li.LPD, 1)} W/m² · sockets h 0.3 m, switches h 1.4 m · indicative positions; coordinate with cable trays & equipment.`)])
  return s0
}

// ---------------------------------------------------------------- denah tata udara (AC)
export function acPlan(o, s, A, M, P) {
  const ac = M.ac
  const { s0, X, Y, k, Hd } = shell(o, A, P, L(`Denah tata udara — ${ac.n} × ${ac.acu.nm} (${ac.nReq} bekerja${ac.n > ac.nReq ? " + 1 cadangan" : ""}), pipa refrigeran & kondensat`, `HVAC plan — ${ac.n} × ${ac.acu.nm} (${ac.nReq} duty${ac.n > ac.nReq ? " + 1 standby" : ""}), refrigerant & condensate piping`), L("Denah tata udara", "HVAC plan"), { margin: Math.max(o.geo.ov, 2.2) + 0.4 })
  const c = P.wind
  // sumber panas peralatan
  o.EQ.forEach((e) => {
    const kw = (s.eq || [])[e.n] ? ((s.eq[e.n].kW ?? EQ_HEAT[e.k] ?? 0.3)) : (EQ_HEAT[e.k] ?? 0.3), col = eqCol(e.k, P)
    R(s0, X(e.x0), Y(e.y1), e.a * k, e.b * k, col, col, { sw: 0.8, op: 0.25 })
    T(s0, X((e.x0 + e.x1) / 2), Y((e.y0 + e.y1) / 2) + 3, `${String(e.nm).slice(0, 10)} · ${nf(kw, 1)} kW`, { c: col, fs: 8, b: true, a: "middle" }); halo(s0, P)
  })
  ac.units.forEach((u) => {
    const [nx, ny] = NRM[u.in.side], hz = u.in.side === "S" || u.in.side === "N", wI = (ac.acu.wall ? 1.0 : 0.6) * k, dI = lim(P, (ac.acu.wall ? 0.25 : 0.4) * k, 6)
    const ix = X(u.in.x - nx * 0.15), iy = Y(u.in.y - ny * 0.15)
    R(s0, ...(hz ? [ix - wI / 2, iy - dI / 2, wI, dI] : [ix - dI / 2, iy - wI / 2, dI, wI]), c, c, { op: 0.9 })
    { const lx = X(u.in.x + nx * 0.55) + (hz ? wI / 2 + 4 : 0), ly = Y(u.in.y + ny * 0.55) + (hz ? 3 : -wI / 2 - 4)
      T(s0, lx, ly, `AC-${u.n}`, { c, fs: 8.5, b: true, a: hz ? "start" : nx < 0 ? "end" : "start" }); halo(s0, P) }
    // aliran udara
    for (const e of [-1, 0, 1]) { const sx = ix - nx * 10 + (hz ? e * 8 : 0), sy = iy + ny * 10 + (hz ? 0 : e * 8); ln(s0, sx, sy, sx - nx * 16, sy + ny * 16, c, 0.8, { opacity: 0.6 }) }
    // unit luar + pipa
    const ox = X(u.out.x), oy = Y(u.out.y), wO = 0.85 * k, dO = lim(P, 0.35 * k, 6)
    path(s0, `M${ix} ${iy} L${ox} ${oy}`, { stroke: c, "stroke-width": 1.1, "stroke-dasharray": "5 3" })
    R(s0, ...(hz ? [ox - wO / 2, oy - dO / 2, wO, dO] : [ox - dO / 2, oy - wO / 2, dO, wO]), P.bg, c, { sw: 1.4 })
    s0.append(sv("circle", { cx: ox, cy: oy, r: Math.min(wO, dO) * 0.32, fill: "none", stroke: c, "stroke-width": 0.9 }))
    T(s0, ox + nx * 16 + (hz ? wO / 2 + 4 : 0), oy - ny * 16 + 3, `ODU-${u.n}`, { c, fs: 8, b: true, a: hz ? "start" : "middle" }); halo(s0, P)
  })
  const yl = Hd - 92
  notes(s0, P, 20, yl, [L(`Beban: peralatan ${nf(ac.Qeq, 1)} + lampu ${nf(M.lit.N * M.lit.lp.W / 1000, 2)} + orang + selubung + udara segar ${nf(ac.Lps, 0)} L/s → ${nf(ac.Qt, 1)} kW (${nf(ac.Qt / BTU / 1000, 1)}k BTU/h, +10 %) · ruang ${nf(ac.tIn, 0)} °C, luar ${nf(ac.tOut, 0)} °C`,
    `Load: equipment ${nf(ac.Qeq, 1)} + lighting ${nf(M.lit.N * M.lit.lp.W / 1000, 2)} + people + envelope + fresh air ${nf(ac.Lps, 0)} L/s → ${nf(ac.Qt, 1)} kW (${nf(ac.Qt / BTU / 1000, 1)}k BTU/h, +10 %) · room ${nf(ac.tIn, 0)} °C, outdoor ${nf(ac.tOut, 0)} °C`),
    L(`Unit dalam h ${nf(ac.zIn - o.geo.hF, 1)} m dari lantai · unit luar di dudukan beton di tanah, ±1 m dari dinding · pipa refrigeran berinsulasi tembus dinding (sleeve) · kondensat PVC Ø¾" ke saluran keliling. Unit tidak dipasang di atas panel listrik (bebas tetesan kondensat).`,
    `Indoor units h ${nf(ac.zIn - o.geo.hF, 1)} m above the floor · outdoor units on concrete pads at grade, ±1 m from the wall · insulated refrigerant pipes through wall sleeves · Ø¾" PVC condensate to the perimeter drain. Units are kept clear of electrical panels (no condensate over switchgear).`),
    L("Ruang panel di area berbahaya umumnya bertekanan positif (udara segar tersaring, damper) — sesuaikan dengan klasifikasi area & spesifikasi HVAC proyek.", "Panel rooms in hazardous areas are usually pressurised (filtered fresh air, dampers) — align with the area classification & project HVAC specification.")])
  return s0
}

// ---------------------------------------------------------------- denah atap & drainase air hujan
export function roofDrainPlan(o, s, A, M, P) {
  const dr = M.dr, G = o.geo, c = P.water
  const { s0, X, Y, k, Hd } = shell(o, A, P, L(`Denah atap & drainase air hujan — i ${nf(dr.i, 0)} mm/jam, talang Ø${dr.dG}", ${2 * dr.dpX.length} pipa tegak Ø${dr.dD}", saluran U${dr.dSize}`, `Roof & rainwater drainage plan — i ${nf(dr.i, 0)} mm/h, Ø${dr.dG}" gutters, ${2 * dr.dpX.length} Ø${dr.dD}" downpipes, U${dr.dSize} drain`), L("Denah atap & drainase", "Roof & drainage plan"), { walls: false, floor: false, margin: G.ov + 1.4 })
  // dinding di bawah atap (putus-putus)
  path(s0, `M${X(0)} ${Y(0)} H${X(o.Lx)} V${Y(o.Ly)} H${X(0)} Z`, { stroke: P.mut, "stroke-width": 0.9, "stroke-dasharray": "4 3", fill: "none" })
  // atap
  R(s0, X(-0.15), Y(o.Ly + G.ov), (o.Lx + 0.3) * k, (o.Ly + 2 * G.ov) * k, P.grid, P.ink, { sw: 1.1, op: 0.9 })
  for (let x = 0.1; x < o.Lx + 0.15; x += 0.5) ln(s0, X(x), Y(o.Ly + G.ov), X(x), Y(-G.ov), P.line, 0.5)
  ln(s0, X(-0.15), Y(o.Ly / 2), X(o.Lx + 0.15), Y(o.Ly / 2), P.steel, 2.2)
  T(s0, X(o.Lx + 0.15) + 6, Y(o.Ly / 2) - 5, L("bubungan", "ridge"), { c: P.steel, fs: 9, b: true })
  // arah kemiringan
  for (const xx of [o.Lx * 0.25, o.Lx * 0.75]) for (const [y0, y1] of [[o.Ly / 2 - 0.3, Math.max(-G.ov + 0.4, o.Ly * 0.12)], [o.Ly / 2 + 0.3, Math.min(o.Ly + G.ov - 0.4, o.Ly * 0.88)]]) {
    ln(s0, X(xx), Y(y0), X(xx), Y(y1), P.ink, 1.2); const d = y1 < y0 ? 1 : -1; path(s0, `M${X(xx)} ${Y(y1)} l-4 ${-6 * d} h8 z`, { fill: P.ink })
    T(s0, X(xx) + 6, Y((y0 + y1) / 2) + 3, L(`turun ${nf(G.th, 0)}°`, `falls ${nf(G.th, 0)}°`), { c: P.ink, fs: 8.5 }); halo(s0, P)
  }
  // talang & pipa tegak
  if (dr.gut) for (const ye of [-G.ov, o.Ly + G.ov]) {
    ln(s0, X(-0.15), Y(ye), X(o.Lx + 0.15), Y(ye), c, 4, { opacity: 0.85 })
    dr.dpX.forEach((x) => { s0.append(sv("circle", { cx: X(x), cy: Y(ye), r: 6, fill: P.bg, stroke: c, "stroke-width": 2 })); s0.append(sv("circle", { cx: X(x), cy: Y(ye), r: 2, fill: c })) })
    // arah aliran di talang (ke pipa terdekat)
    for (let i = 0; i + 1 < dr.dpX.length; i++) { const m = (dr.dpX[i] + dr.dpX[i + 1]) / 2; for (const [a, b] of [[m - 0.2, dr.dpX[i] + 0.4], [m + 0.2, dr.dpX[i + 1] - 0.4]]) { if (Math.abs(b - a) < 0.3) continue; const yy = Y(ye) + (ye < 0 ? -12 : 12); ln(s0, X(a), yy, X(b), yy, c, 0.9); const d = b > a ? 1 : -1; path(s0, `M${X(b)} ${yy} l${-6 * d} -3 v6 z`, { fill: c }) } }
    T(s0, X(o.Lx / 2), Y(ye) + (ye < 0 ? -20 : 27), L(`talang Ø${dr.dG}" · kemiringan 0,5 % ke pipa tegak`, `Ø${dr.dG}" gutter · 0.5 % fall to downpipes`), { c, fs: 9, b: true, a: "middle" }); halo(s0, P)
  }
  // saluran keliling
  const e = dr.eD, rr = (d) => path(s0, `M${X(-d)} ${Y(-d)} H${X(o.Lx + d)} V${Y(o.Ly + d)} H${X(-d)} Z`, { stroke: c, "stroke-width": 1.2, fill: "none" })
  rr(e); rr(e + Math.max(dr.dSize / 1000, 0.12))
  T(s0, X(-e), Y(-e - Math.max(dr.dSize / 1000, 0.12)) + 14, L(`saluran U-ditch U${dr.dSize} keliling ${nf(dr.ditchLen, 1)} m · S ${nf(dr.S0 * 100, 1)} %`, `U${dr.dSize} perimeter U-ditch ${nf(dr.ditchLen, 1)} m · S ${nf(dr.S0 * 100, 1)} %`), { c, fs: 9 })
  { const ox = X(o.Lx + e + 0.15), oy = Y(-e); ln(s0, ox, oy, ox + 34, oy + 18, c, 2); path(s0, `M${ox + 34} ${oy + 18} l-9 -1 l4 -6 z`, { fill: c }); T(s0, ox + 38, oy + 26, L("ke saluran tapak / outlet", "to site drain / outfall"), { c, fs: 9, b: true }) }
  const yl = Hd - 92
  notes(s0, P, 20, yl, [L(`Per sisi atap: A = ${nf(dr.Aside, 1)} m² → Q = i·A/3600 = ${nf(dr.Qside, 2)} L/s; ${dr.gut ? `${dr.nPer} pipa tegak Ø${dr.dD}" (${nf(dr.Aper, 1)} ≤ ${nf(dr.Aallow, 0)} m² per pipa, IPC 1106.2 / SNI 8153), dipasang menempel kolom` : "tanpa talang"}.`,
    `Per roof side: A = ${nf(dr.Aside, 1)} m² → Q = i·A/3600 = ${nf(dr.Qside, 2)} L/s; ${dr.gut ? `${dr.nPer} Ø${dr.dD}" downpipes (${nf(dr.Aper, 1)} ≤ ${nf(dr.Aallow, 0)} m² each, IPC 1106.2 / SNI 8153), fixed to columns` : "no gutters"}.`),
    L(`Saluran keliling ${nf(dr.eD, 2)} m dari as dinding (di luar tritisan): kapasitas ${nf(dr.dcap * 1000, 0)} L/s ≥ ${nf(dr.Qtot * 1000, 1)} L/s (Manning, n ${dr.nMan})${dr.culv ? ` · ${dr.culv} lintasan di bawah tangga: pakai tutup beton / gorong-gorong` : ""}. Kondensat AC dibuang ke saluran ini.`,
    `Perimeter drain ${nf(dr.eD, 2)} m from wall lines (outside the eaves): capacity ${nf(dr.dcap * 1000, 0)} L/s ≥ ${nf(dr.Qtot * 1000, 1)} L/s (Manning, n ${dr.nMan})${dr.culv ? ` · ${dr.culv} crossings under stairs: use covers / culverts` : ""}. AC condensate discharges here.`),
    L("Intensitas hujan dari data stasiun terdekat (SNI 8153:2015 / kurva IDF lokal) — angka bawaan 150 mm/jam hanya perkiraan awal.", "Rainfall intensity from the nearest station (SNI 8153:2015 / local IDF curve) — the default 150 mm/h is a first estimate only.")])
  return s0
}
