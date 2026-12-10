// Drainase permukaan (fungsi murni, diuji di tests/suite_desain.js).
// Hidrologi: metode rasional Q = 0,278·C·I·A (A km²) · waktu konsentrasi tc = To + Td, To Kirpich (lahan), Td = L/(60·V) (saluran)
// · intensitas Mononobe I = R24/24·(24/tc)^(2/3) (tc jam). Hidrolika: Manning V = R^(2/3)·S^(1/2)/n pada penampang trapesium
// (persegi = kemiringan dinding m = 0), kedalaman normal untuk Q, Froude Fr = V/√(g·D) dengan D = A/T.
// Jaringan: ruas = node hulu → node hilir; debit ruas hilir mengumpulkan semua ruas yang bermuara ke node hulunya.
export const G = 9.81
// bahan saluran: n Manning (sama dengan lembar Excel) & kecepatan maksimum izin bawaan (anti-gerus)
export const MATS = {
  concrete: { n: 0.014, vmax: 3.0 },
  rock: { n: 0.029, vmax: 2.0 },
  cmp: { n: 0.025, vmax: 2.5 },
  soil: { n: 0.025, vmax: 0.75 },
}

// waktu aliran di lahan (menit) — Kirpich: To = 0,01947·L^0,77·S^−0,385 (L m, S m/m)
export const kirpich = (L, S) => (L > 0 ? 0.01947 * L ** 0.77 * Math.max(S, 1e-4) ** -0.385 : 0)
// intensitas hujan (mm/jam) — Mononobe, tc menit
export const mononobe = (R24, tc) => (R24 / 24) * (24 / (Math.max(tc, 1e-6) / 60)) ** (2 / 3)
// debit puncak (m³/s) — rasional, CA = Σ C·A (m²)
export const rational = (CA, I) => (0.278 * I * CA) / 1e6

// penampang trapesium: lebar dasar b, kemiringan dinding 1 : m (horizontal : vertikal), kedalaman air y
export function section(b, m, y) {
  const A = (b + m * y) * y, P = b + 2 * y * Math.sqrt(1 + m * m), T = b + 2 * m * y
  return { A, P, T, R: P > 0 ? A / P : 0, D: T > 0 ? A / T : 0 }
}
export function manning(b, m, y, S, n) {
  const s = section(b, m, y), V = s.R > 0 && S > 0 ? (s.R ** (2 / 3) * Math.sqrt(S)) / n : 0
  return { ...s, V, Q: V * s.A }
}
// kedalaman normal untuk debit Q (bisa melebihi tinggi saluran = meluap)
export function normalDepth(Q, b, m, S, n) {
  if (!(Q > 0) || !(S > 0)) return 0
  let lo = 0, hi = 0.05
  while (manning(b, m, hi, S, n).Q < Q && hi < 100) hi *= 2
  for (let i = 0; i < 80; i++) { const y = (lo + hi) / 2; if (manning(b, m, y, S, n).Q < Q) lo = y; else hi = y }
  return (lo + hi) / 2
}

// urutan hulu → hilir; ruas dikenali dari node hulunya (harus unik); ruas hulu = ruas yang bermuara ke node hulu ruas ini
export function network(segs) {
  const ids = segs.map((s) => String(s.id).trim())
  const dup = ids.find((x, i) => ids.indexOf(x) !== i)
  if (dup) throw new Error(`Node hulu "${dup}" dipakai lebih dari satu ruas — tiap ruas harus punya node hulu sendiri / upstream node "${dup}" is used by more than one segment`)
  const ups = segs.map((s) => segs.map((u, j) => (String(u.to).trim() === String(s.id).trim() ? j : -1)).filter((j) => j >= 0))
  const order = [], mark = new Array(segs.length).fill(0)
  const visit = (i) => {
    if (mark[i] === 2) return
    if (mark[i] === 1) throw new Error(`Jaringan berputar di node "${ids[i]}" / the network loops at node "${ids[i]}"`)
    mark[i] = 1; ups[i].forEach(visit); mark[i] = 2; order.push(i)
  }
  segs.forEach((_, i) => visit(i))
  return { order, ups }
}

// I: { segs, R24, fos, acc ("rational" | "sum"), tcMin, W (jagaan m), vmin, frMax, vmaxOf? }
// seg: { id, to, A (m²), C, Lca (m), dH (m), L (m), S (m/m), b, H, m, mat, top (elev. atas saluran di hulu, m) }
export function analyzeDrain(I) {
  const segs = I.segs || [], { order, ups } = network(segs), res = new Array(segs.length)
  const fos = I.fos || 1, W = I.W || 0, tcMin = I.tcMin || 0
  for (const i of order) {
    const s = segs[i], mat = MATS[s.mat] || MATS.concrete, n = s.n > 0 ? s.n : mat.n, U = ups[i].map((j) => res[j])
    const Aloc = s.A > 0 ? s.A : 0, Cloc = Aloc > 0 ? s.C : 0, Sca = s.Lca > 0 ? Math.max((s.dH || 0) / s.Lca, 0) : 0
    const To = Aloc > 0 ? kirpich(s.Lca, Sca) : 0, ScaUsed = Math.max(Sca, 1e-4)
    const CAup = U.reduce((a, u) => a + u.CA, 0), CA = CAup + Cloc * Aloc
    const tUp = U.reduce((a, u) => Math.max(a, u.tc), 0)
    // debit bergantung waktu alir di saluran (Td), Td bergantung kecepatan (V dari kedalaman normal) → iterasi titik tetap
    let V = 1, Td = 0, tc = 0, Iint = 0, Q = 0, Qloc = 0, Iloc = 0, tcLoc = 0, yn = 0, subs = [], CAeff = CA
    for (let k = 0; k < 60; k++) {
      Td = s.L > 0 ? s.L / (60 * Math.max(V, 0.05)) : 0
      if (I.acc === "sum") {
        // cara lembar Excel: debit puncak tiap ruas hulu dijumlahkan + debit lokal (tc lokal)
        tcLoc = Math.max(To + Td, tcMin); Iloc = Aloc > 0 ? mononobe(I.R24, tcLoc) : 0; Qloc = rational(Cloc * Aloc, Iloc)
        Q = U.reduce((a, u) => a + u.Q, 0) + Qloc; tc = Math.max(tUp + Td, tcLoc); Iint = Iloc; subs = [...U.flatMap((u) => u.subs.map((x) => ({ CA: x.CA, T: x.T + Td }))), ...(Cloc * Aloc > 0 ? [{ CA: Cloc * Aloc, T: To + Td }] : [])]
      } else {
        // rasional jaringan + cek luas parsial (waktu–luas linear): tiap daerah tangkapan i tiba di hilir ruas ini setelah Ti
        // (To lahan + waktu alir semua ruas yang dilewati). Untuk durasi t, daerah i menyumbang C·A·min(1, t/Ti). Debit puncak = maks
        // terhadap t ∈ {Ti}; t = Ti terpanjang = rasional biasa (ΣC·A, tc terpanjang). Dengan begini debit hilir tidak lebih kecil
        // dari debit daerah hulu yang tc-nya pendek tetapi intensitasnya tinggi.
        subs = [...U.flatMap((u) => u.subs.map((x) => ({ CA: x.CA, T: x.T + Td }))), ...(Cloc * Aloc > 0 ? [{ CA: Cloc * Aloc, T: To + Td }] : [])]
        Q = 0; tc = Math.max(tcMin, tUp + Td); Iint = 0
        for (const c of subs) {
          const t = Math.max(c.T, tcMin), ca = subs.reduce((a, x) => a + x.CA * Math.min(1, t / Math.max(x.T, 1e-9)), 0), it = mononobe(I.R24, t), q = rational(ca, it)
          if (q > Q + 1e-12) { Q = q; tc = t; Iint = it; CAeff = ca }
        }
      }
      yn = normalDepth(Q, s.b, s.m, s.S, n)
      const Vn = yn > 0 ? Q / section(s.b, s.m, yn).A : 0
      if (Math.abs(Vn - V) < 1e-7) { V = Vn; break }
      V = k < 20 ? Vn : (V + Vn) / 2
    }
    const Qd = Q * fos, hd = Math.max(s.H - W, 0), cap = manning(s.b, s.m, hd, s.S, n), full = manning(s.b, s.m, s.H, s.S, n)
    const ynd = normalDepth(Qd, s.b, s.m, s.S, n), sec = section(s.b, s.m, yn), Fr = yn > 0 ? V / Math.sqrt(G * sec.D) : 0
    // elevasi dasar saluran: hulu = atas − H, tidak lebih tinggi dari dasar hilir ruas yang masuk; hilir = hulu − L·S
    const invTop = (s.top || 0) - s.H, invUp = U.length ? Math.min(invTop, ...U.map((u) => u.invDn)) : invTop, invDn = invUp - s.L * s.S
    res[i] = { i, s, n, mat, To, Td, tc, I: Iint, Q, Qd, CA, CAeff, subs, partial: CAeff < CA - 1e-6, Aloc, Cloc, Sca, ScaUsed, flatCa: Aloc > 0 && Sca < 1e-4, ups: ups[i], Qloc, tcLoc,
      yn, ynd, V, Fr, sec, hd, Qo: cap.Q, Vo: cap.V, Qfull: full.Q, ur: cap.Q > 0 ? Qd / cap.Q : Infinity, fb: s.H - ynd,
      Ttop: s.b + 2 * s.m * s.H, invTop, invUp, invDn, depthUp: (s.top || 0) - invUp, vmax: s.vmax > 0 ? s.vmax : mat.vmax }
  }
  const outlets = res.filter((r) => !segs.some((u) => String(u.id).trim() === String(r.s.to).trim()))
  return { rows: res, order, outlets }
}

// ukuran minimum yang lolos untuk satu ruas (dipakai saran): b & H dari daftar standar, luas galian terkecil dulu
export const B_STD = [0.3, 0.4, 0.5, 0.6, 0.8, 1.0, 1.2, 1.5, 2.0]
export const H_STD = [0.3, 0.4, 0.5, 0.6, 0.8, 1.0, 1.2, 1.5, 2.0]
export function sizeOptions(m) {
  const o = []
  for (const b of B_STD) for (const H of H_STD) o.push({ b, H, area: (b + m * H) * H })
  return o.sort((a, b) => a.area - b.area || a.H - b.H)
}
