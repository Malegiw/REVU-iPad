// Pekerjaan tanah platform (fungsi murni, satuan m / m³): metode grid persegi panjang.
// Titik grid (i, j): x = i·dx, y = j·dy; zg[j][i] = elevasi tanah asli (j = 0 di y = 0).
// Muka rencana (finish) planar: f = z0 + Sx·(x − xc) + Sy·(y − yc) (Sx, Sy dalam %); muka formasi g = f − tebal lapis permukaan.
// Tanah asli dikupas tanah pucuk dulu: s = e − tTop. Kedalaman h = s − g (+ galian, − timbunan).
// Sel penuh galian/timbunan: V = A·rata-rata h (prisma 4 titik). Sel campuran (transisi): Vc = A·(Σh⁺)²/(4·Σ|h|), Vf = A·(Σh⁻)²/(4·Σ|h|).
// Lereng tepi (batter) 1V : m H di keliling platform: V = ½·m·∫h² dl tiap sisi + ¼ kerucut di sudut (π·m²·|h|³/12).

export const NMAX = 30
const pos = (v, d) => (typeof v === "number" && isFinite(v) ? v : d)

// pastikan zg berukuran ny × nx (baris/kolom baru disalin dari tetangga terakhir)
export function fitGrid(zg, nx, ny, z0 = 100) {
  const src = Array.isArray(zg) && zg.length ? zg : [[z0]]
  const out = []
  for (let j = 0; j < ny; j++) {
    const r = src[Math.min(j, src.length - 1)] || [z0]
    out.push(Array.from({ length: nx }, (_, i) => pos(r[Math.min(i, r.length - 1)], z0)))
  }
  return out
}

// contoh medan: miring turun ke +x dengan sedikit gelombang (elevasi ±100 m)
export function exampleGrid(nx = 9, ny = 7, dx = 10, dy = 10) {
  return Array.from({ length: ny }, (_, j) => Array.from({ length: nx }, (_, i) => {
    const x = i * dx, y = j * dy
    return Math.round((101.6 - 0.03 * x + 0.012 * y + 0.35 * Math.sin(x / 14) * Math.cos(y / 11)) * 100) / 100
  }))
}

// volume satu sel dari 4 kedalaman sudut
export function cellVol(hs, A) {
  let sp = 0, sn = 0
  for (const h of hs) { if (h > 0) sp += h; else sn -= h }
  const sa = sp + sn
  if (sa < 1e-12) return { c: 0, f: 0, ac: 0, af: 0, kind: "0" }
  if (sn < 1e-12) return { c: A * sp / 4, f: 0, ac: A, af: 0, kind: "c" }
  if (sp < 1e-12) return { c: 0, f: A * sn / 4, ac: 0, af: A, kind: "f" }
  return { c: A * sp * sp / (4 * sa), f: A * sn * sn / (4 * sa), ac: A * sp / sa, af: A * sn / sa, kind: "m" }
}

// ∫ h⁺² dl dan ∫ h⁻² dl pada ruas linear sepanjang l dari ha ke hb (dipecah di titik nol)
function segSq(ha, hb, l) {
  if (ha * hb >= 0) {
    const q = (ha * ha + ha * hb + hb * hb) / 3 * l
    return ha + hb >= 0 ? { p: q, n: 0, ap: (Math.abs(ha) + Math.abs(hb)) / 2 * l, an: 0 } : { p: 0, n: q, ap: 0, an: (Math.abs(ha) + Math.abs(hb)) / 2 * l }
  }
  const la = l * Math.abs(ha) / (Math.abs(ha) + Math.abs(hb)), lb = l - la
  const qa = ha * ha * la / 3, qb = hb * hb * lb / 3
  return ha > 0 ? { p: qa, n: qb, ap: ha * la / 2, an: -hb * lb / 2 } : { p: qb, n: qa, ap: hb * lb / 2, an: -ha * la / 2 }
}

// geometri & volume untuk elevasi tengah z0 tertentu
function evalAt(I, z0) {
  const { nx, ny, dx, dy } = I, Lx = (nx - 1) * dx, Ly = (ny - 1) * dy, xc = Lx / 2, yc = Ly / 2, A = dx * dy
  const sx = I.Sx / 100, sy = I.Sy / 100
  const F = (x, y) => z0 + sx * (x - xc) + sy * (y - yc)
  const e = I.zg, s = [], f = [], g = [], h = []
  for (let j = 0; j < ny; j++) {
    s.push([]); f.push([]); g.push([]); h.push([])
    for (let i = 0; i < nx; i++) {
      const sv = e[j][i] - I.tTop, fv = F(i * dx, j * dy), gv = fv - I.tSurf
      s[j].push(sv); f[j].push(fv); g[j].push(gv); h[j].push(sv - gv)
    }
  }
  let Vc = 0, Vf = 0, Ac = 0, Af = 0
  const cells = [], colC = new Array(nx - 1).fill(0), colF = new Array(nx - 1).fill(0)
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const hs = [h[j][i], h[j][i + 1], h[j + 1][i + 1], h[j + 1][i]], cv = cellVol(hs, A)
    Vc += cv.c; Vf += cv.f; Ac += cv.ac; Af += cv.af; colC[i] += cv.c; colF[i] += cv.f
    cells.push({ i, j, hs, hm: (hs[0] + hs[1] + hs[2] + hs[3]) / 4, ...cv })
  }
  // keliling berlawanan arah jarum jam: bawah (j = 0), kanan, atas, kiri
  const ring = []
  for (let i = 0; i < nx - 1; i++) ring.push([i, 0, i + 1, 0])
  for (let j = 0; j < ny - 1; j++) ring.push([nx - 1, j, nx - 1, j + 1])
  for (let i = nx - 1; i > 0; i--) ring.push([i, ny - 1, i - 1, ny - 1])
  for (let j = ny - 1; j > 0; j--) ring.push([0, j, 0, j - 1])
  let Ip = 0, In = 0, Bp = 0, Bn = 0
  for (const [i1, j1, i2, j2] of ring) {
    const l = Math.hypot((i2 - i1) * dx, (j2 - j1) * dy), q = segSq(h[j1][i1], h[j2][i2], l)
    Ip += q.p; In += q.n; Bp += q.ap; Bn += q.an
  }
  const corners = [[0, 0], [nx - 1, 0], [nx - 1, ny - 1], [0, ny - 1]].map(([i, j]) => h[j][i])
  const kC = corners.reduce((a, v) => a + (v > 0 ? v ** 3 : 0), 0), kF = corners.reduce((a, v) => a + (v < 0 ? (-v) ** 3 : 0), 0)
  const kC2 = corners.reduce((a, v) => a + (v > 0 ? v * v : 0), 0), kF2 = corners.reduce((a, v) => a + (v < 0 ? v * v : 0), 0)
  const Vbc = 0.5 * I.mc * Ip + Math.PI * I.mc * I.mc * kC / 12
  const Vbf = 0.5 * I.mf * In + Math.PI * I.mf * I.mf * kF / 12
  const Abat = I.mc * Bp + I.mf * Bn + Math.PI * (I.mc * I.mc * kC2 + I.mf * I.mf * kF2) / 4
  return { z0, Lx, Ly, xc, yc, A, s, f, g, h, cells, Vc, Vf, Ac, Af, Vbc, Vbf, Abat, colC, colF, ring }
}

// neraca: galian (asli/bank), timbunan (padat), kebutuhan asli = padat / (1 − susut), impor & buang, volume lepas = asli·(1 + kembang)
function balance(I, G) {
  const sh = I.shr / 100, sw = I.swl / 100, us = I.use / 100
  const VcT = G.Vc + G.Vbc, VfT = G.Vf + G.Vbf
  const Bf = VfT / (1 - sh), Bu = VcT * us, Bused = Math.min(Bu, Bf)
  const Bimp = Bf - Bused, Bexp = VcT - Bused
  return { VcT, VfT, Bf, Bu, Bused, Bimp, Bexp, net: Bu - Bf, sh, sw, us }
}

// elevasi tengah seimbang: galian layak pakai = kebutuhan timbunan (asli). Fungsi turun monoton terhadap z0 → bagi dua.
export function balanceLevel(I) {
  let lo = Infinity, hi = -Infinity
  for (const r of I.zg) for (const v of r) { if (v < lo) lo = v; if (v > hi) hi = v }
  lo -= 15; hi += 15
  const fn = (z) => balance(I, evalAt(I, z)).net
  if (fn(lo) < 0) return { z: lo, ok: false }
  if (fn(hi) > 0) return { z: hi, ok: false }
  for (let k = 0; k < 70; k++) { const m = (lo + hi) / 2; if (fn(m) > 0) lo = m; else hi = m }
  return { z: (lo + hi) / 2, ok: true }
}

// garis nol galian/timbunan (marching squares; segmen [x1, y1, x2, y2] dalam m)
export function zeroLine(h, dx, dy) {
  const ny = h.length, nx = h[0].length, segs = []
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], v = c.map(([a, b]) => h[b][a]), pts = []
    for (let k = 0; k < 4; k++) {
      const a = v[k], b = v[(k + 1) % 4]
      if ((a > 0) !== (b > 0) && Math.abs(a - b) > 1e-12) {
        const t = a / (a - b), [x1, y1] = c[k], [x2, y2] = c[(k + 1) % 4]
        pts.push([(x1 + (x2 - x1) * t) * dx, (y1 + (y2 - y1) * t) * dy])
      }
    }
    for (let k = 0; k + 1 < pts.length; k += 2) segs.push([...pts[k], ...pts[k + 1]])
  }
  return segs
}

// analisis lengkap. I: { nx, ny, dx, dy, zg, mode: "man" | "bal", z0, Sx, Sy, tTop, tSurf, mc, mf, shr, swl, use, truck, lift, aTest }
export function earthwork(I0) {
  const nx = Math.round(I0.nx), ny = Math.round(I0.ny)
  if (!(nx >= 2 && ny >= 2 && nx <= NMAX && ny <= NMAX)) throw new Error("grid")
  if (!(I0.dx > 0 && I0.dy > 0)) throw new Error("spacing")
  const I = { ...I0, nx, ny, zg: fitGrid(I0.zg, nx, ny), Sx: pos(I0.Sx, 0), Sy: pos(I0.Sy, 0), tTop: Math.max(0, pos(I0.tTop, 0)), tSurf: Math.max(0, pos(I0.tSurf, 0)),
    mc: Math.max(0, pos(I0.mc, 1)), mf: Math.max(0, pos(I0.mf, 1.5)), shr: Math.min(60, Math.max(0, pos(I0.shr, 10))), swl: Math.max(0, pos(I0.swl, 25)), use: Math.min(100, Math.max(0, pos(I0.use, 100))) }
  const bal = I.mode === "bal" ? balanceLevel(I) : null
  const z0 = bal ? bal.z : pos(I.z0, 100)
  const G = evalAt(I, z0), B = balance(I, G)
  const Aplat = G.Lx * G.Ly, VTop = (Aplat + G.Abat) * I.tTop, Vsurf = Aplat * I.tSurf
  const lo = (v) => v * (1 + B.sw), trips = (v) => (I.truck > 0 && v > 1e-6 ? Math.ceil(lo(v) / I.truck - 1e-9) : 0)
  // nilai ekstrem titik
  let hMax = -Infinity, hMin = Infinity, iMax = null, iMin = null, fMin = Infinity, fMax = -Infinity, eMin = Infinity, eMax = -Infinity
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v = G.h[j][i]
    if (v > hMax) { hMax = v; iMax = [i, j] }
    if (v < hMin) { hMin = v; iMin = [i, j] }
    fMin = Math.min(fMin, G.f[j][i]); fMax = Math.max(fMax, G.f[j][i]); eMin = Math.min(eMin, I.zg[j][i]); eMax = Math.max(eMax, I.zg[j][i])
  }
  // tinggi lereng terbesar di keliling
  let bc = 0, bf = 0
  for (const [i1, j1] of G.ring) { const v = G.h[j1][i1]; if (v > bc) bc = v; if (-v > bf) bf = -v }
  // lapis pemadatan & uji kepadatan: luas timbunan yang lebih tebal dari (k − 1)·lift
  const fillDepth = Math.max(0, -hMin), lift = I.lift > 0 ? I.lift : 0.3, nLay = fillDepth > 1e-6 ? Math.ceil(fillDepth / lift - 1e-9) : 0
  let nTest = 0
  const layA = []
  for (let k = 0; k < nLay; k++) {
    let a = 0
    for (const c of G.cells) if (c.af > 0) { const dAvg = c.f / c.af; if (dAvg > k * lift - 1e-9) a += c.af }
    layA.push(a); if (I.aTest > 0 && a > 1e-6) nTest += Math.ceil(a / I.aTest - 1e-9)
  }
  // kurva angkut massa sepanjang x (ekuivalen padat, tanpa lereng)
  const mass = [[0, 0]]
  let cum = 0
  for (let i = 0; i < nx - 1; i++) { cum += G.colC[i] * B.us * (1 - B.sh) - G.colF[i]; mass.push([(i + 1) * I.dx, cum]) }
  return {
    I, z0, bal, ...G, ...B, Aplat, VTop, Vsurf, lo, trips,
    tr: { imp: trips(B.Bimp), exp: trips(B.Bexp), top: trips(VTop), int: trips(B.Bused) },
    hMax, hMin, iMax, iMin, fMin, fMax, eMin, eMax, bc, bf, nLay, nTest, layA, lift, mass,
    slope: Math.hypot(I.Sx, I.Sy), zero: zeroLine(G.h, I.dx, I.dy),
    kinds: { c: G.cells.filter((c) => c.kind === "c").length, f: G.cells.filter((c) => c.kind === "f").length, m: G.cells.filter((c) => c.kind === "m").length },
  }
}
