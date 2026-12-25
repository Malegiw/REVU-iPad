// Penampang tanah proyek untuk Beranda: lapisan titik acuan, N-SPT / qc, muka air tanah, dan pondasi tiap kalkulator.
// Skala mendatar = skala tegak, 1 satuan gambar = 1 piksel. Semua angka berasal dari hasil kalkulator, tidak ada yang dihitung di sini.
import { sv } from "./desain/ui.js"

const NAME = { tiang: ["Tiang pipa", "Pipe pile"], tangki: ["Tangki", "Tank"], vessel: ["Vessel", "Vessel"], dinamis: ["Mesin", "Machine"], trafo: ["Trafo", "Transformer"], pole: ["Power pole", "Power pole"], pipesup: ["Pipe support", "Pipe support"], gedung: ["Gedung", "Building"] }
export const fdName = (m, en) => (NAME[m.id] ? NAME[m.id][en ? 1 : 0] : m.title.split(" (")[0])
const width = (g) => (g.kind === "deep" ? Math.max(g.B, g.D) : g.B)
const bottom = (g) => (g.kind === "deep" ? g.z0 + g.L : g.Df)
export const fmt = (x, d = 1) => Number(x).toFixed(d)

// skala (piksel per meter) terbesar yang membuat semua pondasi muat di lebar `avail`; tiap pondasi sempit tetap mendapat `min` piksel untuk namanya
export function fitScale(widths, avail, min, gap) {
  const need = (k) => widths.reduce((a, w) => a + Math.max(w * k + gap, min), 0)
  let lo = 0, hi = 200
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (need(mid) > avail) hi = mid; else lo = mid }
  return lo
}
// kedalaman yang digambar: sedikit di bawah pondasi terdalam, paling sedikit 10 m
export const drawDepth = (mods, soilDepth) => Math.max(...mods.map((m) => bottom(m.geo) + 1.5), Math.min(soilDepth || 10, 10))

/** ds = soilDS(P) · mods = kalkulator yang punya geo · W = lebar wadah (px) · T = { L, en, type(t), par(l) } */
export function soilSection(ds, mods, W, T) {
  const { L, en } = T, tight = W < 940
  const PL = 16, X0 = PL + (tight ? 88 : 112), XR = 104, XL = tight ? 100 : 136           // kolom angka kiri, tepi kanan, dan kolom nama lapisan
  const depth = drawDepth(mods, ds.depth), ws = mods.map((m) => width(m.geo)), min = tight ? 52 : 92, gap = tight ? 8 : 24
  const avail = W - X0 - XR - XL, k = Math.max(4, Math.min(fitScale(ws, avail, min, gap), 440 / depth))
  const Y0 = tight ? 92 : 68, H = Math.ceil(Y0 + depth * k + 12), y = (z) => Y0 + z * k, xe = W - XR
  const s = sv("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "group" })
  s.setAttribute("aria-label", L(`Penampang tanah ${ds.name} sampai ${fmt(depth, 0)} m dengan ${mods.length} pondasi, skala mendatar sama dengan tegak`, `Soil section ${ds.name} down to ${fmt(depth, 0)} m with ${mods.length} foundations, equal horizontal and vertical scale`))
  const txt = (x, yy, t, cls = "", anchor) => { const e = sv("text", { x, y: yy, class: "sx-t " + cls, "text-anchor": anchor || "start" }); e.textContent = t; return e }
  // arsiran per jenis tanah
  const id = "sx" + Math.random().toString(36).slice(2, 7), defs = sv("defs")
  const pat = (n, w, h, draw) => { const p = sv("pattern", { id: id + n, width: w, height: h, patternUnits: "userSpaceOnUse" }); draw(p); defs.append(p) }
  pat("clay", 14, 10, (p) => p.append(sv("path", { d: "M0 5h9", class: "sx-h" }), sv("path", { d: "M7 0h7", class: "sx-h", transform: "translate(0 .5)" })))
  pat("silt", 16, 10, (p) => p.append(sv("path", { d: "M1 3h5M9 8h4", class: "sx-h" })))
  pat("sand", 12, 12, (p) => p.append(sv("circle", { cx: 3, cy: 3, r: 0.9, class: "sx-hd" }), sv("circle", { cx: 9, cy: 8.5, r: 0.9, class: "sx-hd" })))
  pat("gravel", 18, 16, (p) => p.append(sv("circle", { cx: 5, cy: 5, r: 2.6, class: "sx-h" }), sv("circle", { cx: 13, cy: 12, r: 2, class: "sx-h" })))
  const cp = sv("clipPath", { id: id + "c" }); cp.append(sv("rect", { x: X0, y: Y0, width: xe - X0, height: depth * k })); defs.append(cp)
  s.append(defs)

  // lapisan: baris sejenis yang bersambung digabung, supaya data tiap 0,5 m tetap terbaca
  const grp = []
  for (const l of ds.layers) { const g = grp[grp.length - 1]; if (g && g.type === l.type) { g.z1 = l.z1; g.rows.push(l) } else grp.push({ type: l.type, z0: l.z0, z1: l.z1, rows: [l] }) }
  const body = sv("g", { "clip-path": `url(#${id}c)` })
  for (const g of grp) {
    if (g.z0 >= depth) break
    const h = (Math.min(g.z1, depth) - g.z0) * k
    body.append(sv("rect", { x: X0, y: y(g.z0), width: xe - X0, height: h, class: "sx-l-" + g.type }), sv("rect", { x: X0, y: y(g.z0), width: xe - X0, height: h, fill: `url(#${id}${g.type})` }))
    if (g.z0 > 0) body.append(sv("line", { x1: X0, x2: xe, y1: y(g.z0), y2: y(g.z0), class: "sx-b" }))
  }
  s.append(body)
  // sumbu kedalaman dan batang N-SPT / qc
  const cpt = ds.test === "cpt", step = depth > 16 ? 5 : 2, nx = PL + (tight ? 30 : 40), nw = X0 - nx - 30, val = (l) => (cpt ? l.qcE : l.Nf), top = Math.max(cpt ? 20 : 50, ...ds.layers.map((l) => val(l) || 0))
  s.append(txt(PL, Y0 - 10, "m", "m"), txt(nx, Y0 - 10, cpt ? "qc MPa" : "N-SPT", "m"))
  for (let z = 0; z <= depth; z += step) s.append(txt(PL, y(z) + (z ? 5 : 12), String(z), "m"), sv("line", { x1: PL + 20, x2: PL + 26, y1: y(z), y2: y(z), class: "sx-a" }))
  s.append(sv("line", { x1: PL + 26, x2: PL + 26, y1: y(0), y2: y(depth), class: "sx-a" }))
  let lastT = -99
  for (const l of ds.layers) {
    if (l.zm > depth || !(val(l) > 0)) continue
    const hb = Math.max(1, Math.min(10, l.h * k - 1)), yy = y(l.zm), wb = Math.max(1, (val(l) / top) * nw)
    s.append(sv("rect", { x: nx, y: yy - hb / 2, width: wb, height: hb, class: "sx-n" }))
    if (yy - lastT >= 16) { s.append(txt(nx + wb + 5, yy + 5, cpt ? fmt(val(l), val(l) < 10 ? 1 : 0) : fmt(val(l), 0), "")); lastT = yy }
  }
  // muka tanah dan muka air tanah
  if (ds.gwt != null && ds.gwt >= 0 && ds.gwt < depth) {
    const yw = y(ds.gwt)
    s.append(sv("line", { x1: X0, x2: xe + 6, y1: yw, y2: yw, class: "sx-w" }), sv("path", { d: `M${xe + 8} ${yw - 8}h11l-5.5 8z`, class: "sx-wt" }), txt(xe + 23, yw - 1, L("Air tanah", "Water"), "w"), txt(xe + 23, yw + 14, `${fmt(ds.gwt, 1)} m`, "w"))
  }
  s.append(sv("line", { x1: X0, x2: xe, y1: Y0, y2: Y0, class: "sx-g" }))

  // nama lapisan (di atas garis air tanah supaya tidak tercoret)
  for (const g of grp) {
    if (g.z0 >= depth) break
    const h = (Math.min(g.z1, depth) - g.z0) * k, m = y(g.z0) + h / 2, p = g.rows.length === 1 ? T.par(g.rows[0]) : ""
    if (h < 18) continue
    const two = p && h >= 38
    s.append(txt(xe - 12, m + (two ? -3 : 5), T.type(g.type), "b on-" + g.type, "end")); if (two) s.append(txt(xe - 12, m + 14, p, "on-" + g.type, "end"))
  }
  // pondasi: lebar dan kedalaman dasar sebenarnya; tautan ke kalkulatornya
  const slots = ws.map((w) => Math.max(w * k + gap, min)), free = Math.max(0, avail - slots.reduce((a, b) => a + b, 0)) / mods.length
  let x = X0
  mods.forEach((m, i) => {
    const g = m.geo, sw = slots[i] + free, cx = x + sw / 2, w = width(g) * k, yb = y(bottom(g))
    const a = sv("a", { class: "sx-f" + (m.ok ? "" : " bad"), href: "#/desain/" + m.id + (m.ok ? "" : "/gagal") })
    const st = m.ok ? `UR ${m.gov && isFinite(m.gov.ur) ? fmt(m.gov.ur, 2) : "0"}` : `${m.nBad} ${L("tidak OK", "not OK")}`
    a.setAttribute("aria-label", `${m.title}: ${m.ok ? "OK" : st}`)
    const up = tight && i % 2, ly = up ? 18 : tight ? 54 : 24
    a.append(sv("rect", { x: x + 1, y: 2, width: sw - 2, height: Math.max(yb + 8, Y0 + 44) - 2, rx: 2, class: "sx-hit" }))
    a.append(sv("line", { x1: cx, x2: cx, y1: ly + 22, y2: Y0, class: "sx-a" }))
    if (g.kind === "deep") {
      const d = Math.max(3, g.D * k), n = Math.max(1, Math.min(8, Math.round(Math.sqrt((g.n || 1) * (g.B / (g.Bs || g.B))))))
      const wv = n > 1 ? Math.max(w, n * d + (n - 1) * 2) : w, x1 = cx - wv / 2, dx = n > 1 ? (wv - d) / (n - 1) : 0
      for (let j = 0; j < n; j++) a.append(sv("rect", { x: n > 1 ? x1 + j * dx : cx - d / 2, y: y(g.z0), width: d, height: g.L * k, class: "sx-c" }))
      if (g.z0 > 0) a.append(sv("rect", { x: cx - Math.max(wv, d) / 2 - 2, y: y(0), width: Math.max(wv, d) + 4, height: Math.max(3, g.z0 * k), class: "sx-c" }))
    } else a.append(sv("rect", { x: cx - w / 2, y: g.Df > 0 ? y(0) : y(0) - 5, width: Math.max(w, 4), height: Math.max(g.Df * k, 5), class: "sx-c" }))
    a.append(txt(cx, ly, fdName(m, en), "b", "middle"), txt(cx, ly + 16, st, m.ok ? "m" : "on", "middle"))
    s.append(a); x += sw
  })
  return s
}
