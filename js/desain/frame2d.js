// Analisis rangka bidang 2D (metode kekakuan langsung) — orde-1 atau orde-2 P-Δ dengan matriks kekakuan geometrik konsisten.
// Satuan: kN, m, kN·m; E dalam kN/m², A dalam m², I dalam m⁴. Fungsi murni, diuji di tests/suite_desain.js.
//
// nodes: [{ x, y, sup }]   sup: "free" | "pin" (ux, uy) | "fix" (ux, uy, θ) | "rolly" (uy saja) | "rollx" (ux saja)
// mems:  [{ i, j, E, A, I, rel }]   rel: "none" | "i" | "j" | "both" (sendi momen di ujung)
// loads: { nodal: [{ n, Fx, Fy, M }], udl: [{ m, wx, wy }] (global, kN/m sepanjang batang), pt: [{ m, a, Px, Py }] (global, a dari ujung i, m) }
// Konvensi gaya ujung lokal (bekerja PADA batang): [Fxi, Fyi, Mi, Fxj, Fyj, Mj]; x lokal i → j, y lokal = x diputar +90°.
// Gaya dalam: N tarik +, V = Fyi + Σ beban y lokal di kiri potongan, M positif = melendut (tarik di sisi −y lokal).

const RESTR = { free: [0, 0, 0], pin: [1, 1, 0], fix: [1, 1, 1], rolly: [0, 1, 0], rollx: [1, 0, 0] }
export const supDofs = (s) => RESTR[s] || RESTR.free

// kekakuan lokal elastis + geometrik (N tarik +)
function kLocal(E, A, I, L, N = 0) {
  const a = E * A / L, b = 12 * E * I / L ** 3, c = 6 * E * I / L ** 2, d = 4 * E * I / L, e = 2 * E * I / L
  const k = [
    [a, 0, 0, -a, 0, 0], [0, b, c, 0, -b, c], [0, c, d, 0, -c, e],
    [-a, 0, 0, a, 0, 0], [0, -b, -c, 0, b, -c], [0, c, e, 0, -c, d]]
  if (N) {
    const g = N / L, G = [[6 / 5, L / 10, -6 / 5, L / 10], [L / 10, 2 * L * L / 15, -L / 10, -L * L / 30], [-6 / 5, -L / 10, 6 / 5, -L / 10], [L / 10, -L * L / 30, -L / 10, 2 * L * L / 15]]
    const ix = [1, 2, 4, 5]
    for (let p = 0; p < 4; p++) for (let q = 0; q < 4; q++) k[ix[p]][ix[q]] += g * G[p][q]
  }
  return k
}
// kondensasi statik derajat bebas yang dilepas (rotasi lokal 2 dan/atau 5)
function condense(k, f, rel) {
  const r = rel === "i" ? [2] : rel === "j" ? [5] : rel === "both" ? [2, 5] : []
  if (!r.length) return { k, f }
  const K = k.map((row) => row.slice()), F = f.slice()
  for (const q of r) {
    const kqq = K[q][q]
    if (Math.abs(kqq) < 1e-12) continue
    const row = K[q].slice(), fq = F[q]
    for (let i = 0; i < 6; i++) {
      if (i === q) continue
      const kiq = K[i][q]
      for (let j = 0; j < 6; j++) K[i][j] -= kiq * row[j] / kqq
      F[i] -= kiq * fq / kqq
    }
    for (let j = 0; j < 6; j++) { K[q][j] = 0; K[j][q] = 0 }
    F[q] = 0
  }
  return { k: K, f: F }
}
// gaya jepit lokal (reaksi pada batang) akibat beban lokal qx, qy merata & titik
function fixedEnd(L, qx, qy, pts) {
  const f = [-qx * L / 2, -qy * L / 2, -qy * L * L / 12, -qx * L / 2, -qy * L / 2, qy * L * L / 12]
  for (const p of pts) {
    const a = p.a, b = L - a
    f[0] -= p.px * b / L; f[3] -= p.px * a / L
    f[1] -= p.py * b * b * (3 * a + b) / L ** 3; f[2] -= p.py * a * b * b / L ** 2
    f[4] -= p.py * a * a * (a + 3 * b) / L ** 3; f[5] += p.py * a * a * b / L ** 2
  }
  return f
}
function solve(A, b) {                       // eliminasi Gauss dengan pivot parsial (matriks padat kecil)
  const n = b.length, M = A.map((r, i) => [...r, b[i]])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    if (Math.abs(M[p][c]) < 1e-9 * (Math.abs(M[c][c]) + 1)) throw new Error("singular")
    if (p !== c) [M[p], M[c]] = [M[c], M[p]]
    for (let r = c + 1; r < n; r++) { const f = M[r][c] / M[c][c]; if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k] }
  }
  const x = new Array(n).fill(0)
  for (let r = n - 1; r >= 0; r--) { let s = M[r][n]; for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k]; x[r] = s / M[r][r] }
  return x
}

// geometri batang + beban lokal
export function memGeom(nodes, m) {
  const a = nodes[m.i], b = nodes[m.j], dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy)
  return { L, c: dx / L, s: dy / L }
}
function localLoads(g, k, loads) {
  let qx = 0, qy = 0
  const pts = []
  for (const u of loads.udl || []) if (u.m === k) { qx += (u.wx || 0) * g.c + (u.wy || 0) * g.s; qy += -(u.wx || 0) * g.s + (u.wy || 0) * g.c }
  for (const p of loads.pt || []) if (p.m === k) pts.push({ a: Math.min(Math.max(p.a, 0), g.L), px: (p.Px || 0) * g.c + (p.Py || 0) * g.s, py: -(p.Px || 0) * g.s + (p.Py || 0) * g.c })
  return { qx, qy, pts }
}
const T6 = (c, s) => [[c, s, 0, 0, 0, 0], [-s, c, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0], [0, 0, 0, c, s, 0], [0, 0, 0, -s, c, 0], [0, 0, 0, 0, 0, 1]]
const mv = (M, v) => M.map((r) => r.reduce((a, x, i) => a + x * v[i], 0))
const mtv = (M, v) => v.map((_, j) => M.reduce((a, r, i) => a + r[j] * v[i], 0))

// opts: { pd: P-Δ (orde-2), iters, tauB: fungsi(m, N) → faktor kekakuan lentur tambahan (DAM τb) }
export function analyze(nodes, mems, loads, opts = {}) {
  const nn = nodes.length, ndof = 3 * nn
  const G = mems.map((m) => memGeom(nodes, m)), LL = mems.map((m, k) => localLoads(G[k], k, loads))
  if (G.some((g) => !(g.L > 1e-6))) throw new Error("Panjang batang nol (dua titik berimpit).")
  const fixed = []
  nodes.forEach((n, i) => supDofs(n.sup).forEach((r, d) => { if (r) fixed.push(3 * i + d) }))
  const free = [...Array(ndof).keys()].filter((d) => !fixed.includes(d)), map = new Map(free.map((d, i) => [d, i]))
  const P = new Array(ndof).fill(0)
  for (const q of loads.nodal || []) { P[3 * q.n] += q.Fx || 0; P[3 * q.n + 1] += q.Fy || 0; P[3 * q.n + 2] += q.M || 0 }
  let N = mems.map(() => 0), u = new Array(ndof).fill(0), it = 0, conv = !opts.pd
  const elem = (k, Nk) => {
    const m = mems[k], g = G[k], tb = opts.tauB ? opts.tauB(k, Nk) : 1
    const kl = kLocal(m.E, m.A, m.I * tb, g.L, opts.pd ? Nk : 0)
    return condense(kl, fixedEnd(g.L, LL[k].qx, LL[k].qy, LL[k].pts), m.rel || "none")
  }
  const maxIt = opts.pd ? (opts.iters || 30) : 1
  let ec = []
  for (it = 0; it < maxIt; it++) {
    const K = free.map(() => new Array(free.length).fill(0)), F = free.map((d) => P[d])
    ec = mems.map((m, k) => {
      const { k: kl, f } = elem(k, N[k]), T = T6(G[k].c, G[k].s)
      const kg = T[0].map((_, i) => T[0].map((__, j) => { let s = 0; for (let p = 0; p < 6; p++) for (let q = 0; q < 6; q++) s += T[p][i] * kl[p][q] * T[q][j]; return s }))
      const fg = mtv(T, f), dofs = [3 * m.i, 3 * m.i + 1, 3 * m.i + 2, 3 * m.j, 3 * m.j + 1, 3 * m.j + 2]
      dofs.forEach((di, a) => { const ia = map.get(di); if (ia === undefined) return; F[ia] -= fg[a]; dofs.forEach((dj, b) => { const jb = map.get(dj); if (jb !== undefined) K[ia][jb] += kg[a][b] }) })
      return { kl, f, T, dofs }
    })
    // rotasi simpul tanpa kekakuan (semua batang bersendi di simpul itu): kunci supaya tidak dianggap mekanisme
    const dmax = Math.max(...K.map((r, i) => Math.abs(r[i])), 1e-30)
    free.forEach((d, i) => { if (d % 3 === 2 && Math.abs(K[i][i]) < 1e-12 * dmax && K[i].every((v, j) => j === i || Math.abs(v) < 1e-12 * dmax)) { K[i][i] = dmax; F[i] = 0 } })
    let x
    try { x = solve(K, F) } catch (e) { throw new Error(opts.pd ? "Struktur tidak stabil (tekuk elastis / mekanisme): kekakuan orde-2 singular." : "Struktur tidak stabil: periksa tumpuan & sendi (mekanisme).") }
    const un = new Array(ndof).fill(0); free.forEach((d, i) => { un[d] = x[i] })
    const Nn = ec.map((e) => { const ul = mv(e.T, e.dofs.map((d) => un[d])); return mv(e.kl, ul).map((v, i) => v + e.f[i])[3] })
    const dN = Math.max(...Nn.map((v, k) => Math.abs(v - N[k])), 0), Nref = Math.max(...Nn.map(Math.abs), 1)
    u = un; N = Nn
    if (!opts.pd) { conv = true; break }
    if (un.some((v) => !isFinite(v)) || Math.max(...un.map(Math.abs)) > 1e3) throw new Error("Struktur tidak stabil (P-Δ divergen): beban tekan melampaui beban tekuk rangka.")
    if (it > 0 && dN <= 1e-6 * Nref) { conv = true; break }
  }
  if (!conv) throw new Error("Analisis P-Δ tidak konvergen — rangka mendekati beban tekuk.")
  // gaya ujung akhir (dengan N iterasi terakhir)
  const res = mems.map((m, k) => {
    const e = ec[k], g = G[k], ul = mv(e.T, e.dofs.map((d) => u[d])), f = mv(e.kl, ul).map((v, i) => v + e.f[i])
    return { k, i: m.i, j: m.j, L: g.L, c: g.c, s: g.s, f, ul, qx: LL[k].qx, qy: LL[k].qy, pts: LL[k].pts, EI: m.E * m.I * (opts.tauB ? opts.tauB(k, N[k]) : 1), rel: m.rel || "none" }
  })
  // reaksi = Σ gaya ujung batang (global) − beban titik simpul, pada dof tertahan
  const Rg = new Array(ndof).fill(0)
  res.forEach((r, k) => { const fg = mtv(ec[k].T, r.f); ec[k].dofs.forEach((d, a) => { Rg[d] += fg[a] }) })
  const R = nodes.map((n, i) => { const sd = supDofs(n.sup); return sd.map((r, d) => (r ? Rg[3 * i + d] - P[3 * i + d] : 0)) })
  return { u, R, mem: res, iters: it + 1, N }
}

// gaya dalam pada jarak s dari ujung i (lokal)
export function forcesAt(r, s) {
  const [Fxi, Fyi, Mi] = r.f
  let N = -(Fxi + r.qx * s), V = Fyi + r.qy * s, M = -Mi + Fyi * s + r.qy * s * s / 2
  for (const p of r.pts) if (p.a < s - 1e-12) { N -= p.px; V += p.py; M += p.py * (s - p.a) }
  return { N, V, M }
}
// stasiun gaya dalam & lendutan lokal (v tegak lurus batang, relatif sumbu awal); lendutan dari integrasi ganda M/EI dengan v(0), v(L) dari simpul
export function sampleMem(r, n = 24) {
  const L = r.L, xs = new Set()
  for (let k = 0; k <= n; k++) xs.add(L * k / n)
  for (const p of r.pts) { xs.add(Math.max(p.a - 1e-9, 0)); xs.add(Math.min(p.a + 1e-9, L)) }
  const s = [...xs].sort((a, b) => a - b), F = s.map((x) => forcesAt(r, x))
  // integrasi ganda kurvatur κ = M/EI
  const th = [0], w = [0]
  for (let k = 1; k < s.length; k++) {
    const h = s[k] - s[k - 1], k0 = F[k - 1].M / r.EI, k1 = F[k].M / r.EI
    th[k] = th[k - 1] + (k0 + k1) / 2 * h
    w[k] = w[k - 1] + th[k - 1] * h + (2 * k0 + k1) / 6 * h * h
  }
  const vi = r.ul[1], vj = r.ul[4], ui = r.ul[0], uj = r.ul[3], C = (vj - vi - w[w.length - 1]) / L
  const v = s.map((x, k) => vi + C * x + w[k]), ua = s.map((x) => ui + (uj - ui) * x / L)
  const vrel = v.map((vv, k) => vv - (vi + (vj - vi) * s[k] / L))
  return { s, N: F.map((f) => f.N), V: F.map((f) => f.V), M: F.map((f) => f.M), v, ua, vrel }
}
