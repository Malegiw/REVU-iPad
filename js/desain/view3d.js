// Model 3D ringan tanpa pustaka luar, dipakai semua modul Desain.
// Koordinat dunia dalam meter: x = memanjang (as 1, 2, 3 …), y = melintang / ke belakang (as A di depan), z = ke atas, z = 0 muka tanah.
// Primitif: muka poligon (diarsir datar dari normalnya), garis, label. Proyeksi ortografik dengan azimut (yaw) & elevasi (pitch),
// urutan pelukis per kedalaman titik berat, tiga lapis (di bawah tanah → selubung tanah → di atas tanah).
// Layar: kanvas (putar dengan seret, cubit/roda untuk zoom, dua jari untuk geser, ketuk 2× untuk reset, tombol arah pandang).
// Cetak/PDF: SVG statis dari pandangan isometri bawaan.
import { L } from "./core.js"
import { el, sv } from "./ui.js"
import { palette, root, T } from "./draw.js"

// ---------------------------------------------------------------- vektor
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const len = (a) => Math.hypot(a[0], a[1], a[2])
const nrm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const V3 = { sub, add, mul, dot, cross, len, nrm, lerp }
const D2R = Math.PI / 180

// ---------------------------------------------------------------- bahan (warna dasar; diarsir per muka)
export function mats(P) {
  const d = !!P.dark
  return {
    conc: P.conc, concL: P.concL, concD: P.concD, lean: d ? "#4E4A44" : "#B8B1A6",
    steel: d ? "#86AFC2" : "#56708A", steelL: d ? "#A9C9D6" : "#7F97AE", galv: d ? "#9AA6AE" : "#A3AEB6",
    soil: d ? "#4A3D31" : "#CDBB98", soilD: d ? "#3A3027" : "#B49F78", grass: d ? "#33402F" : "#C6CDAE", gravel: d ? "#55534E" : "#BDB8AE",
    water: d ? "#3F87C4" : "#4E95D3", liq: P.liq, glass: d ? "#5D8EAD" : "#A7CBE2", door: d ? "#8C6A4E" : "#9A6A44",
    wall: d ? "#B8AF9F" : "#EEE7DA", wallD: d ? "#8F877A" : "#D9D1C2", roof: d ? "#6F8292" : "#7F93A5", trim: d ? "#D9D4CB" : "#FBFAF7", paint: d ? "#C45A44" : "#B4452F",
    eq: P.machine, eq2: P.machine2, eqL: d ? "#7E96AD" : "#8EA2B5", acc: P.acc, bad: P.bad, ok: P.ok, reb: P.reb,
    pipe: d ? "#C9A56A" : "#B88A3E", wire: d ? "#D6D2CA" : "#3D3832", wood: d ? "#7A5C3E" : "#A27B52", ink: P.ink, mut: P.mut,
    clay: d ? "#5E4C3B" : "#C4A584", sand: d ? "#6B5F46" : "#E2D3A4", fillS: d ? "#56514A" : "#D2CABA",
  }
}
const hex2 = (h) => { h = String(h).replace("#", ""); if (h.length === 3) h = h.split("").map((c) => c + c).join(""); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
const shade = (h, k) => { const c = hex2(h); return `rgb(${c.map((v) => Math.max(0, Math.min(255, Math.round(v * k)))).join(",")})` }

// ---------------------------------------------------------------- adegan
export class Scene {
  constructor(o = {}) { this.F = []; this.Ln = []; this.Tx = []; this.title = o.title || ""; this.modes = o.modes || null; this.def = o.view || null }
  // muka poligon: m = kunci bahan, o.g = grup (untuk mode tampilan), o.op = opasitas, o.ed = tepi yang digaris (array boolean per sisi; false = tanpa tepi)
  face(p, m, o = {}) {
    if (!p || p.length < 3) return this
    this.F.push({ p, m, g: o.g || "s", op: o.op ?? 1, ed: o.ed ?? true, flat: !!o.flat, lw: o.lw, dz: o.dz })
    return this
  }
  line(a, b, m, w = 1.4, o = {}) { this.Ln.push({ a, b, m, w, g: o.g || "s", dash: o.dash || null, op: o.op ?? 1 }); return this }
  pline(pts, m, w, o) { for (let i = 1; i < pts.length; i++) this.line(pts[i - 1], pts[i], m, w, o); return this }
  // label: k = "tag" (kotak berbingkai + garis penunjuk), "lvl" (teks elevasi), "ax" (gelembung as), "txt" (teks polos)
  label(p, t, o = {}) { this.Tx.push({ p, t, g: o.g || "lab", k: o.k || "tag", c: o.c || null, dx: o.dx, dy: o.dy }); return this }

  // batang prismatik a → b; penampang lebar w (mendatar) × tinggi h (tegak lurus sumbu, di bidang tegak). o.al: "c" | "t" (sumbu di sisi atas) | "b";
  // o.off = [ds, du] geser penampang; dibagi per o.seg m (urutan gambar lebih tepat) dan dipotong di z = 0.
  bar(a, b, w, h, m, o = {}) {
    const ax = sub(b, a), Lx = len(ax); if (Lx < 1e-6) return this
    const e = mul(ax, 1 / Lx)
    let s = cross(e, [0, 0, 1]); if (len(s) < 1e-6) s = [1, 0, 0]; s = nrm(s)
    let u = nrm(cross(s, e)); if (u[2] < 0) u = mul(u, -1)
    if (Math.abs(e[2]) > 0.999) { s = [1, 0, 0]; u = [0, 1, 0] }
    const off = o.off || [0, 0], du0 = (o.al === "t" ? -h / 2 : o.al === "b" ? h / 2 : 0) + off[1]
    const c0 = add(a, add(mul(s, off[0]), mul(u, du0)))
    const corner = (t, i) => { const sx = i === 0 || i === 3 ? -w / 2 : w / 2, ux = i < 2 ? -h / 2 : h / 2; return add(add(c0, mul(e, t)), add(mul(s, sx), mul(u, ux))) }
    const cuts = cutsAlong(a, b, Lx, o.seg ?? 1.2)
    const go = { g: o.g, op: o.op, lw: o.lw, dz: o.dz }
    for (let k = 0; k < cuts.length - 1; k++) {
      const t0 = cuts[k], t1 = cuts[k + 1], first = k === 0, last = k === cuts.length - 2
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4
        this.face([corner(t0, i), corner(t1, i), corner(t1, j), corner(t0, j)], m, { ...go, ed: [true, last, true, first] })
      }
    }
    if (o.cap !== false) {
      this.face([0, 3, 2, 1].map((i) => corner(0, i)), m, go)
      this.face([0, 1, 2, 3].map((i) => corner(Lx, i)), m, go)
    }
    return this
  }
  box(x0, y0, z0, x1, y1, z1, m, o = {}) {
    const [xa, xb] = [Math.min(x0, x1), Math.max(x0, x1)], [ya, yb] = [Math.min(y0, y1), Math.max(y0, y1)], [za, zb] = [Math.min(z0, z1), Math.max(z0, z1)]
    const lx = xb - xa, ly = yb - ya, lz = zb - za
    // kotak mendatar yang menembus muka tanah: dipotong di z = 0 (bagian bawah tanah tertutup selubung tanah)
    if (za < -1e-6 && zb > 1e-6 && !(lz >= lx && lz >= ly)) { this.box(xa, ya, za, xb, yb, 0, m, o); return this.box(xa, ya, 0, xb, yb, zb, m, o) }
    // sumbu terpanjang jadi sumbu batang supaya bisa dibagi
    if (lz >= lx && lz >= ly) return this.bar([(xa + xb) / 2, (ya + yb) / 2, za], [(xa + xb) / 2, (ya + yb) / 2, zb], lx, ly, m, o)
    if (lx >= ly) return this.bar([xa, (ya + yb) / 2, (za + zb) / 2], [xb, (ya + yb) / 2, (za + zb) / 2], ly, lz, m, o)
    return this.bar([(xa + xb) / 2, ya, (za + zb) / 2], [(xa + xb) / 2, yb, (za + zb) / 2], lx, lz, m, o)
  }
  // profil I/H: sayap bf × tf, badan tw, tinggi d (mm → m dilakukan pemanggil)
  ibar(a, b, d, bf, tf, tw, m, o = {}) {
    const al = o.al === "t" ? -d / 2 : o.al === "b" ? d / 2 : 0
    this.bar(a, b, bf, tf, m, { ...o, al: "c", off: [0, al + d / 2 - tf / 2] })
    this.bar(a, b, bf, tf, m, { ...o, al: "c", off: [0, al - d / 2 + tf / 2] })
    this.bar(a, b, tw, Math.max(d - 2 * tf, 0.001), m, { ...o, al: "c", off: [0, al], cap: o.cap })
    return this
  }
  // silinder / kerucut terpancung a → b, jari-jari r0 → r1, n sisi
  cyl(a, b, r0, m, o = {}) { return this.cone(a, b, r0, o.r1 ?? r0, m, o) }
  cone(a, b, r0, r1, m, o = {}) {
    const ax = sub(b, a), Lx = len(ax); if (Lx < 1e-6) return this
    const e = mul(ax, 1 / Lx)
    let s = cross(e, [0, 0, 1]); if (len(s) < 1e-6) s = [1, 0, 0]; s = nrm(s)
    const u = nrm(cross(s, e)), n = o.n || 20, go = { g: o.g, op: o.op, lw: o.lw, dz: o.dz }
    const ring = (t, r) => Array.from({ length: n }, (_, i) => { const th = (i / n) * 2 * Math.PI; return add(lerp(a, b, t / Lx), add(mul(s, r * Math.cos(th)), mul(u, r * Math.sin(th)))) })
    const cuts = cutsAlong(a, b, Lx, o.seg ?? 2)
    let prev = ring(0, r0)
    for (let k = 1; k < cuts.length; k++) {
      const t = cuts[k], cur = ring(t, r0 + (r1 - r0) * t / Lx), first = k === 1, last = k === cuts.length - 1
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.face([prev[i], cur[i], cur[j], prev[j]], m, { ...go, ed: [false, last && o.capEdge !== false, false, first && o.capEdge !== false] }) }
      prev = cur
    }
    if (o.cap !== false) {
      if (r0 > 1e-6 && o.cap0 !== false) this.disc(a, ring(0, r0).reverse(), m, { ...go, ed: o.capEdge !== false })
      if (r1 > 1e-6 && o.cap1 !== false) this.disc(b, ring(Lx, r1), o.capM || m, { ...go, ed: o.capEdge !== false })
    }
    return this
  }
  // tutup lingkaran: kecil = satu poligon; besar = sektor & cincin supaya urutan gambar (pusat muka) tetap benar
  disc(c, rim, m, o = {}) {
    const r = len(sub(rim[0], c))
    if (r <= 1.2) return this.face(rim, m, o)
    const nb = Math.min(6, Math.ceil(r / 2.5)), n = rim.length, ed = o.ed !== false
    const pt = (i, k) => lerp(c, rim[i % n], k / nb)
    for (let i = 0; i < n; i++) for (let k = 0; k < nb; k++) {
      const outer = k === nb - 1
      if (k === 0) this.face([c, pt(i, 1), pt(i + 1, 1)], m, { ...o, ed: [false, outer && ed, false] })
      else this.face([pt(i, k), pt(i, k + 1), pt(i + 1, k + 1), pt(i + 1, k)], m, { ...o, ed: [false, outer && ed, false, false] })
    }
    return this
  }
  // prisma tegak dari poligon denah [[x, y] …] (searah jarum jam / berlawanan sama saja)
  prism(poly, z0, z1, m, o = {}) {
    const n = poly.length, go = { g: o.g, op: o.op, lw: o.lw, dz: o.dz }
    const zc = zCuts(z0, z1, o.seg ?? 99)
    for (let k = 0; k < zc.length - 1; k++) {
      const za = zc[k], zb = zc[k + 1]
      for (let i = 0; i < n; i++) { const p = poly[i], q = poly[(i + 1) % n]; this.face([[p[0], p[1], za], [q[0], q[1], za], [q[0], q[1], zb], [p[0], p[1], zb]], m, { ...go, ed: [k === 0, o.vEdge !== false, k === zc.length - 2, false] }) }
    }
    if (o.bot !== false) this.face(poly.map(([x, y]) => [x, y, z0]).reverse(), m, go)
    if (o.top !== false) this.face(poly.map(([x, y]) => [x, y, z1]), o.topM || m, go)
    return this
  }
  // ujung bejana elips 2:1 / setengah bola: pusat c, sumbu satuan e (keluar), jari-jari r, kedalaman dh
  head(c, e, r, dh, m, o = {}) {
    const nr = o.rings || 4
    for (let k = 0; k < nr; k++) {
      const t0 = k / nr, t1 = (k + 1) / nr
      const z0 = dh * Math.sin(t0 * Math.PI / 2), z1 = dh * Math.sin(t1 * Math.PI / 2), r0 = r * Math.cos(t0 * Math.PI / 2), r1 = r * Math.cos(t1 * Math.PI / 2)
      this.cone(add(c, mul(e, z0)), add(c, mul(e, z1)), r0, Math.max(r1, 1e-4), m, { ...o, cap: false, capEdge: k === 0 && o.rim !== false, seg: 99 })
    }
    return this
  }
  // bidang datar persegi (mis. muka tanah); dibagi kotak-kotak supaya urutan gambar benar
  plane(x0, y0, x1, y1, z, m, o = {}) {
    const nx = Math.max(1, Math.ceil(Math.abs(x1 - x0) / (o.cell || 3))), ny = Math.max(1, Math.ceil(Math.abs(y1 - y0) / (o.cell || 3)))
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const xa = x0 + (x1 - x0) * i / nx, xb = x0 + (x1 - x0) * (i + 1) / nx, ya = y0 + (y1 - y0) * j / ny, yb = y0 + (y1 - y0) * (j + 1) / ny
      this.face([[xa, ya, z], [xb, ya, z], [xb, yb, z], [xa, yb, z]], m, { g: o.g, op: o.op, ed: [j === 0, i === nx - 1, j === ny - 1, i === 0].map((v) => v && o.ed !== false), flat: o.flat })
    }
    return this
  }
}
// titik potong sepanjang batang: tiap ≤ seg m + tepat di z = 0
function cutsAlong(a, b, Lx, seg) {
  const n = Math.max(1, Math.ceil(Lx / Math.max(seg, 0.05))), t = Array.from({ length: n + 1 }, (_, i) => Lx * i / n)
  if ((a[2] < -1e-6 && b[2] > 1e-6) || (a[2] > 1e-6 && b[2] < -1e-6)) { const tz = Lx * a[2] / (a[2] - b[2]); if (!t.some((v) => Math.abs(v - tz) < 1e-4)) t.push(tz) }
  return t.sort((p, q) => p - q)
}
function zCuts(z0, z1, seg) {
  const n = Math.max(1, Math.ceil((z1 - z0) / seg)), t = Array.from({ length: n + 1 }, (_, i) => z0 + (z1 - z0) * i / n)
  if (z0 < -1e-6 && z1 > 1e-6 && !t.some((v) => Math.abs(v) < 1e-4)) t.push(0)
  return t.sort((p, q) => p - q)
}

// ---------------------------------------------------------------- kamera & proyeksi
export const VIEWS = () => [
  { id: "iso", lab: L("3D", "3D"), yaw: 35, pitch: 27 },
  { id: "front", lab: L("Depan", "Front"), yaw: 0, pitch: 0 },
  { id: "right", lab: L("Samping", "Side"), yaw: 90, pitch: 0 },
  { id: "back", lab: L("Belakang", "Back"), yaw: 215, pitch: 27 },
  { id: "top", lab: L("Atas", "Top"), yaw: 0, pitch: 90 },
]
function camera(v) {
  const cy = Math.cos(v.yaw * D2R), sy = Math.sin(v.yaw * D2R), cp = Math.cos(v.pitch * D2R), sp = Math.sin(v.pitch * D2R)
  const r = [cy, sy, 0], c = [sy * cp, -cy * cp, sp], f = mul(c, -1), u = cross(r, f)
  return { r, u, f, c }
}
const LIGHT = nrm([-0.38, -0.62, 0.78])
// semua titik adegan (untuk pusat & skala)
function allPts(sc, vis) {
  const out = []
  for (const F of sc.F) if (vis(F.g)) for (const p of F.p) out.push(p)
  for (const l of sc.Ln) if (vis(l.g)) out.push(l.a, l.b)
  return out
}
function visFn(sc, modeId) {
  const md = sc.modes && (sc.modes.find((m) => m.id === modeId) || sc.modes[0])
  return { md, vis: (g) => !md || !md.show || md.show.includes(g), opk: (g) => (md && md.op && md.op[g] != null ? md.op[g] : 1) }
}
// skala & pusat agar adegan pas di W × H untuk pandangan v
export function fit(sc, v, W, H, modeId) {
  const { vis } = visFn(sc, modeId), pts = allPts(sc, vis)
  if (!pts.length) return { c: [0, 0, 0], k: 1 }
  const lo = [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i]))), hi = [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i])))
  const c = lerp(lo, hi, 0.5), cam = camera(v)
  let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity
  for (const p of pts) { const q = sub(p, c), a = dot(q, cam.r), b = dot(q, cam.u); if (a < a0) a0 = a; if (a > a1) a1 = a; if (b < b0) b0 = b; if (b > b1) b1 = b }
  const k = Math.min((W * 0.9) / Math.max(a1 - a0, 1e-3), (H * 0.84) / Math.max(b1 - b0, 1e-3))
  // geser supaya kotak proyeksi di tengah
  return { c: add(c, add(mul(cam.r, (a0 + a1) / 2), mul(cam.u, (b0 + b1) / 2))), k }
}
// daftar gambar (sudah diurutkan) untuk pandangan v
export function project(sc, v, W, H, P, o = {}) {
  const { vis, opk } = visFn(sc, o.mode), M = mats(P), cam = camera(v)
  const fz = o.fit || fit(sc, v, W, H, o.mode), k = fz.k * (v.zoom || 1)
  const cx = W / 2 + (v.px || 0), cy = H / 2 + (v.py || 0)
  const pr = (p) => { const q = sub(p, fz.c); return [cx + dot(q, cam.r) * k, cy - dot(q, cam.u) * k, dot(q, cam.f)] }
  const items = []
  for (const F of sc.F) {
    if (!vis(F.g)) continue
    const op = F.op * opk(F.g); if (op <= 0.01) continue
    const q = F.p.map(pr)
    let n = [0, 0, 0]
    for (let i = 0; i < F.p.length; i++) { const a = F.p[i], b = F.p[(i + 1) % F.p.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]) }
    n = nrm(n); if (dot(n, cam.c) < 0) n = mul(n, -1)
    const kk = F.flat ? 0.96 : 0.6 + 0.42 * Math.max(0, dot(n, LIGHT))
    const base = M[F.m] || F.m || P.conc
    let zmax = -Infinity, dsum = 0
    for (const p of F.p) if (p[2] > zmax) zmax = p[2]
    for (const t of q) dsum += t[2]
    const ly = zmax <= 1e-3 ? 0 : 2
    // F.dz: geser titik urut gambar (vektor dunia, m) — muka besar yang selalu di belakang benda kecil (pelat tumpuan sambungan)
    items.push({ t: "f", ly, d: dsum / q.length + (F.dz ? dot(F.dz, cam.f) : 0), q, fill: shade(base, kk), st: shade(base, kk * 0.6), ed: F.ed, op, lw: F.lw })
  }
  for (const l of sc.Ln) {
    if (!vis(l.g)) continue
    const a = pr(l.a), b = pr(l.b), ly = Math.max(l.a[2], l.b[2]) <= 1e-3 ? 0 : 2
    items.push({ t: "l", ly, d: (a[2] + b[2]) / 2 - 0.02, a, b, c: M[l.m] || l.m || P.ink, w: l.w, dash: l.dash, op: l.op * opk(l.g) })
  }
  // selubung tanah: hanya bila ada benda di bawah tanah dan adegan meminta (sc.veil)
  if (sc.veil && items.some((i) => i.ly === 0)) {
    const vv = sc.veil, z = 0
    const q = [[vv[0], vv[1], z], [vv[2], vv[1], z], [vv[2], vv[3], z], [vv[0], vv[3], z]].map(pr)
    items.push({ t: "f", ly: 1, d: 0, q, fill: M[vv[4] || "soil"], st: shade(M[vv[4] || "soil"], 0.7), ed: true, op: (vv[5] ?? 0.45) * (o.veilK ?? 1) })
  }
  items.sort((p, q2) => p.ly - q2.ly || q2.d - p.d)
  // label (selalu di atas), tempat dicari agar tidak bertumpuk
  const labs = []
  if (o.labels !== false) {
    const occ = items.filter((i) => i.t === "f" && i.op >= 0.6 && i.ly === 2)
    for (const t of sc.Tx) {
      if (!vis(t.g)) continue
      const a = pr(t.p)
      if ((t.k === "tag" || t.k === "lvl") && hidden(a, occ)) continue          // titik label tertutup benda di depannya
      labs.push({ k: t.k, t: t.t, x: a[0], y: a[1], c: t.c ? (M[t.c] || t.c) : null, dx: t.dx, dy: t.dy })
    }
  }
  return { items, labs: placeLabels(labs, W, H), k, cam }
}
const bbox = (q) => { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const p of q) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1] } return [x0, x1, y0, y1] }
// apakah titik layar a = [x, y, kedalaman] tertutup muka (bidang muka di titik itu lebih dekat ke kamera)?
function hidden(a, faces) {
  const [x, y, d] = a
  for (const f of faces) {
    const q = f.q, bb = f.bb || (f.bb = bbox(q))
    if (x < bb[0] || x > bb[1] || y < bb[2] || y > bb[3]) continue
    let inside = false
    for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > y) !== (q[j][1] > y) && x < (q[j][0] - q[i][0]) * (y - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) inside = !inside
    if (!inside) continue
    // kedalaman bidang di (x, y) dari tiga titik pertama yang tidak segaris
    const p0 = q[0]; let dz = null
    for (let i = 1; i < q.length - 1 && dz === null; i++) {
      const p1 = q[i], p2 = q[i + 1], ux = p1[0] - p0[0], uy = p1[1] - p0[1], vx = p2[0] - p0[0], vy = p2[1] - p0[1], det = ux * vy - uy * vx
      if (Math.abs(det) < 1e-6) continue
      const s1 = ((x - p0[0]) * vy - (y - p0[1]) * vx) / det, s2 = (ux * (y - p0[1]) - uy * (x - p0[0])) / det
      dz = p0[2] + s1 * (p1[2] - p0[2]) + s2 * (p2[2] - p0[2])
    }
    if (dz !== null && dz < d - 0.12) return true
  }
  return false
}
// penempatan label rakus: kotak digeser ke atas/bawah sampai tidak tumpang tindih
const CHW = 6.3
function placeLabels(labs, W, H) {
  const boxes = [], out = []
  const hit = (b) => boxes.some((q) => b.x < q.x + q.w && b.x + b.w > q.x && b.y < q.y + q.h && b.y + b.h > q.y)
  // gelembung & elevasi dulu (posisinya tetap), lalu tag
  const narrow = W < 560                                  // layar sempit (ponsel): teks polos & tag yang tidak muat disembunyikan
  const order = labs.slice().sort((a, b) => (a.k === "tag") - (b.k === "tag"))
  for (const l of order) {
    if (narrow && l.k === "txt") continue
    if (l.k === "ax") { boxes.push({ x: l.x - 11, y: l.y - 11, w: 22, h: 22 }); out.push(l); continue }
    const w = Math.max(16, String(l.t).length * (l.k === "tag" ? CHW + 0.4 : CHW)) + (l.k === "tag" ? 12 : 4), h = l.k === "tag" ? 19 : 14
    const dx0 = l.dx ?? (l.k === "tag" ? 16 : 8), dy0 = l.dy ?? (l.k === "tag" ? -22 : 0)
    let best = null
    for (const s of [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5]) {
      for (const side of [1, -1]) {
        const bx = side > 0 ? l.x + dx0 : l.x - dx0 - w, by = l.y + dy0 + s * (h + 3) - h / 2
        const b = { x: bx, y: by, w, h }
        if (bx < 2 || bx + w > W - 2 || by < 2 || by + h > H - 2) continue
        if (!hit(b)) { best = b; break }
      }
      if (best) break
    }
    if (!best) { if (l.k !== "tag" || narrow) continue; best = { x: Math.min(Math.max(l.x + dx0, 2), W - w - 2), y: Math.min(Math.max(l.y + dy0 - h / 2, 2), H - h - 2), w, h } }
    boxes.push(best); out.push({ ...l, b: best })
  }
  return out
}

// ---------------------------------------------------------------- penggambar: kanvas & SVG
const FONT = "Helvetica, Arial, sans-serif"
function drawCanvas(ctx, W, H, dl, P, o = {}) {
  ctx.fillStyle = P.bg; ctx.fillRect(0, 0, W, H)
  ctx.lineJoin = "round"; ctx.lineCap = "round"
  for (const it of dl.items) {
    ctx.globalAlpha = it.op
    if (it.t === "f") {
      const q = it.q
      ctx.beginPath(); ctx.moveTo(q[0][0], q[0][1]); for (let i = 1; i < q.length; i++) ctx.lineTo(q[i][0], q[i][1]); ctx.closePath()
      ctx.fillStyle = it.fill; ctx.fill()
      ctx.strokeStyle = it.fill; ctx.lineWidth = 0.6; ctx.stroke()          // tutup celah antar muka
      if (it.ed) {
        ctx.beginPath()
        for (let i = 0; i < q.length; i++) { if (it.ed !== true && !it.ed[i]) continue; const a = q[i], b = q[(i + 1) % q.length]; ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]) }
        ctx.strokeStyle = it.st; ctx.lineWidth = it.lw || 0.9; ctx.stroke()
      }
    } else {
      ctx.beginPath(); ctx.moveTo(it.a[0], it.a[1]); ctx.lineTo(it.b[0], it.b[1])
      ctx.setLineDash(it.dash || []); ctx.strokeStyle = it.c; ctx.lineWidth = it.w; ctx.stroke(); ctx.setLineDash([])
    }
  }
  ctx.globalAlpha = 1
  for (const l of dl.labs) labelCanvas(ctx, l, P)
}
function labelCanvas(ctx, l, P) {
  const col = l.c || P.ink
  if (l.k === "ax") {
    ctx.beginPath(); ctx.arc(l.x, l.y, 10, 0, 2 * Math.PI); ctx.fillStyle = P.bg; ctx.fill(); ctx.strokeStyle = P.ink; ctx.lineWidth = 1.2; ctx.stroke()
    ctx.fillStyle = P.ink; ctx.font = `700 10.5px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(l.t, l.x, l.y + 0.5); return
  }
  const b = l.b
  if (l.k === "tag") {
    const ax = b.x + b.w / 2 < l.x ? b.x + b.w : b.x, ay = b.y + b.h / 2
    ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(ax, ay); ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.stroke()
    ctx.beginPath(); ctx.arc(l.x, l.y, 2.4, 0, 2 * Math.PI); ctx.fillStyle = col; ctx.fill()
    ctx.beginPath(); roundRect(ctx, b.x, b.y, b.w, b.h, 4); ctx.fillStyle = P.bg; ctx.globalAlpha = 0.92; ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.stroke()
    ctx.fillStyle = P.ink; ctx.font = `600 11px ${FONT}`; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(l.t, b.x + 6, b.y + b.h / 2 + 0.5)
    return
  }
  ctx.font = `${l.k === "lvl" ? 500 : 400} 10.5px ${FONT}`; ctx.textAlign = "left"; ctx.textBaseline = "middle"
  ctx.lineWidth = 3; ctx.strokeStyle = P.bg; ctx.strokeText(l.t, b.x + 2, b.y + b.h / 2); ctx.fillStyle = l.c || P.mut; ctx.fillText(l.t, b.x + 2, b.y + b.h / 2)
}
function roundRect(ctx, x, y, w, h, r) { ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath() }

const f1 = (v) => v.toFixed(1)
export function svg3d(sc, o = {}) {
  const P = o.P || palette("print"), W = o.W || 960, H = o.H || 560
  const v = { ...(sc.def || VIEWS()[0]), ...(o.view || {}) }
  const dl = project(sc, v, W, H - 30, P, { mode: o.mode, labels: o.labels })
  const s = root(W, H, P, sc.title || L("Model 3D", "3D model"))
  const g = sv("g", { transform: "translate(0 30)", "stroke-linejoin": "round", "stroke-linecap": "round" })
  for (const it of dl.items) {
    if (it.t === "f") {
      const pts = it.q.map((p) => `${f1(p[0])},${f1(p[1])}`).join(" ")
      g.append(sv("polygon", { points: pts, fill: it.fill, stroke: it.fill, "stroke-width": 0.6, ...(it.op < 1 ? { opacity: it.op.toFixed(2) } : {}) }))
      if (it.ed) {
        let d = ""
        for (let i = 0; i < it.q.length; i++) { if (it.ed !== true && !it.ed[i]) continue; const a = it.q[i], b = it.q[(i + 1) % it.q.length]; d += `M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}` }
        if (d) g.append(sv("path", { d, fill: "none", stroke: it.st, "stroke-width": it.lw || 0.9, ...(it.op < 1 ? { opacity: it.op.toFixed(2) } : {}) }))
      }
    } else g.append(sv("line", { x1: f1(it.a[0]), y1: f1(it.a[1]), x2: f1(it.b[0]), y2: f1(it.b[1]), stroke: it.c, "stroke-width": it.w, ...(it.dash ? { "stroke-dasharray": it.dash.join(" ") } : {}), ...(it.op < 1 ? { opacity: it.op.toFixed(2) } : {}) }))
  }
  for (const l of dl.labs) labelSvg(g, l, P)
  s.append(g)
  T(s, 16, 22, sc.title || "", { c: P.ink, fs: 12, b: true })
  if (o.note) T(s, W - 16, H - 10, o.note, { c: P.mut, fs: 9, a: "end" })
  return s
}
function labelSvg(g, l, P) {
  const col = l.c || P.ink
  if (l.k === "ax") { g.append(sv("circle", { cx: f1(l.x), cy: f1(l.y), r: 10, fill: P.bg, stroke: P.ink, "stroke-width": 1.2 })); g.append(sv("text", { x: f1(l.x), y: f1(l.y + 0.5), fill: P.ink, "font-size": 10.5, "font-weight": 700, "text-anchor": "middle", "dominant-baseline": "middle", "font-family": FONT }, l.t)); return }
  const b = l.b
  if (l.k === "tag") {
    const ax = b.x + b.w / 2 < l.x ? b.x + b.w : b.x
    g.append(sv("line", { x1: f1(l.x), y1: f1(l.y), x2: f1(ax), y2: f1(b.y + b.h / 2), stroke: col, "stroke-width": 1 }))
    g.append(sv("circle", { cx: f1(l.x), cy: f1(l.y), r: 2.4, fill: col }))
    g.append(sv("rect", { x: f1(b.x), y: f1(b.y), width: f1(b.w), height: b.h, rx: 4, fill: P.bg, "fill-opacity": 0.92, stroke: col, "stroke-width": 1 }))
    g.append(sv("text", { x: f1(b.x + 6), y: f1(b.y + b.h / 2 + 0.5), fill: P.ink, "font-size": 11, "font-weight": 600, "dominant-baseline": "middle", "font-family": FONT }, l.t))
    return
  }
  g.append(sv("text", { x: f1(b.x + 2), y: f1(b.y + b.h / 2), fill: l.c || P.mut, "font-size": 10.5, "font-weight": l.k === "lvl" ? 500 : 400, "dominant-baseline": "middle", stroke: P.bg, "stroke-width": 3, "paint-order": "stroke", "font-family": FONT }, l.t))
}

// ---------------------------------------------------------------- penampil interaktif
const VS = new Map()                                   // keadaan pandang per id (tetap saat formulir dihitung ulang)
const RM = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches
export function viewer3d(sc0, o = {}) {
  let sc = sc0
  const id = o.id || "v3d", W0 = o.W || 900, H0 = o.H || 520
  const def = { ...(sc.def || VIEWS()[0]) }
  const st = VS.get(id) || { yaw: def.yaw, pitch: def.pitch, zoom: 1, px: 0, py: 0, mode: o.mode || (sc.modes ? sc.modes[0].id : null), lab: true, fitV: null }
  if (sc.modes && !sc.modes.some((m) => m.id === st.mode)) st.mode = sc.modes[0].id
  VS.set(id, st)
  const wrap = el("div", "v3d"), bar = el("div", "v3d-bar"), stage = el("div", "v3d-stage"), cv = el("canvas", "v3d-cv")
  cv.tabIndex = 0; cv.setAttribute("role", "img")
  const hint = el("p", "v3d-hint", L("Seret untuk memutar · cubit atau roda untuk zoom · dua jari untuk menggeser · ketuk dua kali untuk kembali", "Drag to orbit · pinch or wheel to zoom · two fingers to pan · double-tap to reset"))
  let W = W0, H = H0, fz = null, raf = 0, anim = 0
  const refit = (v) => { fz = fit(sc, v || { yaw: st.yaw, pitch: st.pitch }, W, H, st.mode); st.fitV = { W, H } }
  const draw = () => {
    raf = 0
    const P = palette("screen"), dpr = Math.min(window.devicePixelRatio || 1, 2)
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr) }
    const ctx = cv.getContext("2d"); if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    if (!fz) refit()
    const dl = project(sc, st, W, H, P, { mode: st.mode, fit: fz, labels: st.lab })
    drawCanvas(ctx, W, H, dl, P)
    const vw = VIEWS().find((x) => Math.abs(norm360(x.yaw) - norm360(st.yaw)) < 0.5 && Math.abs(x.pitch - st.pitch) < 0.5)
    cv.setAttribute("aria-label", `${sc.title || L("Model 3D", "3D model")}. ${L("Pandangan", "View")}: ${vw ? vw.lab : `${L("azimut", "azimuth")} ${Math.round(norm360(st.yaw))}°, ${L("elevasi", "elevation")} ${Math.round(st.pitch)}°`}`)
    bar.querySelectorAll("[data-vw]").forEach((b) => b.setAttribute("aria-pressed", String(!!vw && b.dataset.vw === vw.id)))
  }
  const req = () => { if (!raf) raf = requestAnimationFrame(draw) }
  const go = (tgt) => {
    cancelAnimationFrame(anim)
    const a = { yaw: st.yaw, pitch: st.pitch, zoom: st.zoom, px: st.px, py: st.py }
    let dy = norm360(tgt.yaw) - norm360(a.yaw); if (dy > 180) dy -= 360; if (dy < -180) dy += 360
    const b = { yaw: a.yaw + dy, pitch: tgt.pitch, zoom: 1, px: 0, py: 0 }
    const fa = fz, fb = fit(sc, tgt, W, H, st.mode)
    if (RM()) { Object.assign(st, b); fz = fb; req(); return }
    const t0 = performance.now(), dur = 380
    const step = (t) => {
      const u = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - u, 3)
      for (const k2 of ["yaw", "pitch", "zoom", "px", "py"]) st[k2] = a[k2] + (b[k2] - a[k2]) * e
      fz = { c: lerp(fa.c, fb.c, e), k: fa.k + (fb.k - fa.k) * e }
      draw(); if (u < 1) anim = requestAnimationFrame(step)
    }
    anim = requestAnimationFrame(step)
  }
  // bilah alat: mode, arah pandang, label
  const seg = (cls) => el("div", "v3d-seg" + (cls ? " " + cls : ""))
  if (sc.modes && sc.modes.length > 1) {
    const g = seg("v3d-modes"); g.setAttribute("role", "group"); g.setAttribute("aria-label", L("Mode tampilan", "Display mode"))
    sc.modes.forEach((m) => {
      const b = el("button", "v3d-b", m.lab); b.type = "button"; b.dataset.md = m.id; b.setAttribute("aria-pressed", String(m.id === st.mode))
      b.onclick = () => { st.mode = m.id; g.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.md === st.mode))); refit(); req() }
      g.append(b)
    })
    bar.append(g)
  }
  const gv = seg(); gv.setAttribute("role", "group"); gv.setAttribute("aria-label", L("Arah pandang", "View direction"))
  VIEWS().forEach((v) => { const b = el("button", "v3d-b", v.id === "iso" && sc.def ? L("3D", "3D") : v.lab); b.type = "button"; b.dataset.vw = v.id; b.onclick = () => go(v.id === "iso" ? def : v); gv.append(b) })
  bar.append(gv)
  const gl = seg(), lb = el("button", "v3d-b", L("Label", "Labels")); lb.type = "button"; lb.setAttribute("aria-pressed", String(st.lab))
  lb.onclick = () => { st.lab = !st.lab; lb.setAttribute("aria-pressed", String(st.lab)); req() }
  gl.append(lb); bar.append(gl)
  // gestur
  const ptr = new Map(); let last = null, lastTap = 0
  const pinch = () => { const [a, b] = [...ptr.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
  cv.addEventListener("pointerdown", (e) => {
    try { cv.setPointerCapture(e.pointerId) } catch (er) { /* penunjuk sintetis */ } ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); cancelAnimationFrame(anim)
    last = ptr.size === 2 ? pinch() : { x: e.clientX, y: e.clientY }
    if (ptr.size === 1) { const t = performance.now(); if (t - lastTap < 320) { go(def); lastTap = 0 } else lastTap = t }
  })
  cv.addEventListener("pointermove", (e) => {
    if (!ptr.has(e.pointerId)) return
    ptr.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const sc2 = W / Math.max(cv.clientWidth, 1)
    if (ptr.size >= 2) {
      const p = pinch(); if (last && last.d) { st.zoom = clamp(st.zoom * p.d / last.d, 0.3, 8); st.px += (p.x - last.x) * sc2; st.py += (p.y - last.y) * sc2 }
      last = p
    } else if (last) {
      const dx = e.clientX - last.x, dy = e.clientY - last.y
      if (e.shiftKey || e.buttons === 2 || e.buttons === 4) { st.px += dx * sc2; st.py += dy * sc2 }
      else { st.yaw -= dx * 0.45; st.pitch = clamp(st.pitch + dy * 0.35, -5, 90) }
      last = { x: e.clientX, y: e.clientY }
      if (Math.abs(dx) + Math.abs(dy) > 2) lastTap = 0
    }
    req()
  })
  const up = (e) => { ptr.delete(e.pointerId); last = ptr.size === 1 ? { ...[...ptr.values()][0] } : null }
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up)
  cv.addEventListener("contextmenu", (e) => e.preventDefault())
  cv.addEventListener("wheel", (e) => { e.preventDefault(); st.zoom = clamp(st.zoom * Math.exp(-e.deltaY * 0.0015), 0.3, 8); req() }, { passive: false })
  cv.addEventListener("keydown", (e) => {
    const k2 = e.key; let used = true
    if (k2 === "ArrowLeft") st.yaw += 7.5; else if (k2 === "ArrowRight") st.yaw -= 7.5
    else if (k2 === "ArrowUp") st.pitch = clamp(st.pitch + 5, -5, 90); else if (k2 === "ArrowDown") st.pitch = clamp(st.pitch - 5, -5, 90)
    else if (k2 === "+" || k2 === "=") st.zoom = clamp(st.zoom * 1.15, 0.3, 8); else if (k2 === "-") st.zoom = clamp(st.zoom / 1.15, 0.3, 8)
    else if (k2 === "0" || k2 === "Home") go(def); else used = false
    if (used) { e.preventDefault(); req() }
  })
  // ukuran mengikuti lebar wadah
  const resize = () => {
    const cw = stage.clientWidth || W0; W = Math.max(280, Math.round(cw)); H = Math.round(W * H0 / W0)
    if (W < 560) H = Math.round(W * 0.82)
    cv.style.height = H + "px"
    if (!st.fitV || st.fitV.W !== W || st.fitV.H !== H) refit()
    draw()
  }
  if (typeof ResizeObserver === "function") { const ro = new ResizeObserver(() => { if (!wrap.isConnected) { ro.disconnect(); return } resize() }); ro.observe(stage) }
  stage.append(cv)
  wrap.append(bar, stage, hint)
  // ganti adegan tanpa membuat ulang penampil (formulir yang sedang diketik): sudut pandang & zoom tetap
  wrap.update = (sc2) => { sc = sc2; refit(); req() }
  draw()
  requestAnimationFrame(() => { if (wrap.isConnected) resize() })
  return wrap
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const norm360 = (a) => ((a % 360) + 360) % 360

// ---------------------------------------------------------------- entri gambar untuk run() modul: layar = penampil, cetak = SVG statis per mode
export function fig3d(build, cap, o = {}) {
  let sc = null
  const get = () => (sc ||= build())
  return {
    d3: true, cap, maxH: o.maxH || 420, tab: o.tab || L("3D", "3D"),
    make: (md) => {
      const s = get()
      if (md === "print") return svg3d(s, { mode: o.mode, note: o.note })
      return viewer3d(s, { id: o.id, mode: o.mode })
    },
  }
}
