// Ekspor DXF (R12 ASCII) untuk drafter: gambar modul yang berskala pasti ditulis 1:1, 1 satuan = 1 mm, sumbu y ke atas.
// Sumbernya SVG yang sama dengan layar, dibuat dengan palette("cad"); fungsi gambar menandai skalanya lewat scaled() di draw.js.
// Garis yang di layar tertutup bidang lain dipotong, warna palet diterjemahkan ke lapis, dan diagram / skema / model 3D dilewati.
import { L, nf } from "./core.js"
import { palette, PX } from "./draw.js"

// lapis: [nama Indonesia, nama Inggris, warna ACI]
const LAYER = {
  GARIS: ["GARIS", "OUTLINE", 7], BETON: ["BETON", "CONCRETE", 3], TULANGAN: ["TULANGAN", "REBAR", 1], BAJA: ["BAJA", "STEEL", 4], TIANG: ["TIANG", "PILES", 6],
  TANAH: ["TANAH", "SOIL", 33], AIR: ["AIR", "WATER", 150], AS: ["AS", "GRIDLINES", 30], GRID: ["GRID", "GRID", 9], UKURAN: ["UKURAN", "DIMENSIONS", 8], TEKS: ["TEKS", "TEXT", 7],
  ANOTASI: ["ANOTASI", "NOTES", 140], BEBAN: ["BEBAN", "LOADS", 200], ALAT: ["PERALATAN", "EQUIPMENT", 94], ME: ["ME", "MEP", 214], LAPIS: ["LAPIS", "PAVEMENT", 43], LAS: ["LAS", "WELDS", 20],
  MUKA: ["MUKA_RENCANA", "DESIGN_LEVEL", 5], KOP: ["KOP", "TITLE", 7],
}
const ROLE = {
  ink: "GARIS", fill: "GARIS", bg: "GARIS", conc: "BETON", concD: "BETON", concL: "BETON", steel: "BAJA", machine: "ALAT", machine2: "ALAT", pile: "TIANG", reb: "TULANGAN",
  clay: "TANAH", sand: "TANAH", fillS: "TANAH", water: "AIR", liq: "AIR", liqT: "AIR", mut: "UKURAN", line: "GRID", grid: "GRID", acc: "ANOTASI", ok: "ANOTASI", bad: "ANOTASI", arw: "BEBAN", wind: "BEBAN",
}
// isian yang menentukan lapis garis tepinya (bidang bahan); isian lain memakai lapis garisnya
const MATERIAL = new Set(["conc", "concD", "concL", "steel", "machine", "machine2", "pile", "reb", "clay", "sand", "fillS", "water", "liq", "liqT", "*"])
const CAP = 0.716, SCALES = [1, 2, 5, 10, 20, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000, 1500, 2000, 2500, 5000, 10000]
const A3 = [390, 262]                                                     // bidang gambar A3 mendatar di dalam garis tepi (mm)

// ---------------------------------------------------------------- SVG → bentuk (koordinat gambar, piksel)
const I = [1, 0, 0, 1, 0, 0]
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]
const ap = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
function trOf(str) {
  let m = I
  for (const [, fn, arg] of String(str || "").matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const v = arg.split(/[\s,]+/).filter(Boolean).map(Number)
    if (fn === "translate") m = mul(m, [1, 0, 0, 1, v[0], v[1] || 0])
    else if (fn === "scale") m = mul(m, [v[0], 0, 0, v[1] ?? v[0], 0, 0])
    else if (fn === "matrix") m = mul(m, v)
    else if (fn === "rotate") { const a = v[0] * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), [x, y] = [v[1] || 0, v[2] || 0]; m = mul(m, [c, s, -s, c, x - c * x + s * y, y - s * x - c * y]) }
  }
  return m
}
const ring = (cx, cy, rx, ry, n = 96) => Array.from({ length: n }, (_, i) => [cx + rx * Math.cos(2 * Math.PI * i / n), cy + ry * Math.sin(2 * Math.PI * i / n)])
// busur SVG (A) → titik; sesuai lampiran F.6 spesifikasi SVG
function arcPts(x1, y1, rx, ry, phi, fa, fs, x2, y2) {
  if (!rx || !ry) return [[x2, y2]]
  const c = Math.cos(phi), s = Math.sin(phi), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, xp = c * dx + s * dy, yp = -s * dx + c * dy
  rx = Math.abs(rx); ry = Math.abs(ry)
  const lam = xp * xp / (rx * rx) + yp * yp / (ry * ry); if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam) }
  const q = Math.max(0, (rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp) / (rx * rx * yp * yp + ry * ry * xp * xp || 1)), w = (fa === fs ? -1 : 1) * Math.sqrt(q)
  const cxp = w * rx * yp / ry, cyp = -w * ry * xp / rx, cx = c * cxp - s * cyp + (x1 + x2) / 2, cy = s * cxp + c * cyp + (y1 + y2) / 2
  const a0 = Math.atan2((yp - cyp) / ry, (xp - cxp) / rx); let da = Math.atan2((-yp - cyp) / ry, (-xp - cxp) / rx) - a0
  if (fs && da < 0) da += 2 * Math.PI; if (!fs && da > 0) da -= 2 * Math.PI
  const n = Math.max(2, Math.ceil(Math.abs(da) / (Math.PI / 36)))
  return Array.from({ length: n }, (_, i) => { if (i === n - 1) return [x2, y2]; const a = a0 + da * (i + 1) / n; return [cx + rx * Math.cos(a) * c - ry * Math.sin(a) * s, cy + rx * Math.cos(a) * s + ry * Math.sin(a) * c] })
}
export function pathSubs(d) {
  const tok = String(d || "").match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || []
  const subs = []; let i = 0, cmd = "", x = 0, y = 0, sx = 0, sy = 0, cur = null
  const num = () => Number(tok[i++]), start = () => { if (!cur) { cur = { p: [[x, y]], c: false }; subs.push(cur) } }
  while (i < tok.length) {
    if (/[a-zA-Z]/.test(tok[i])) cmd = tok[i++]
    else if (cmd === "M") cmd = "L"; else if (cmd === "m") cmd = "l"; else if (/[zZ]/.test(cmd) || !cmd) break
    const rel = cmd === cmd.toLowerCase(), ox = rel ? x : 0, oy = rel ? y : 0, to = (a, b) => { start(); x = a; y = b; cur.p.push([x, y]) }
    switch (cmd.toUpperCase()) {
      case "M": x = ox + num(); y = oy + num(); sx = x; sy = y; cur = null; break
      case "L": { const a = ox + num(), b = oy + num(); to(a, b); break }
      case "H": to(ox + num(), y); break
      case "V": to(x, oy + num()); break
      case "Q": { const a = ox + num(), b = oy + num(), e = ox + num(), f = oy + num(), x0 = x, y0 = y; for (let t = 1; t <= 12; t++) { const u = t / 12, v = 1 - u; to(v * v * x0 + 2 * u * v * a + u * u * e, v * v * y0 + 2 * u * v * b + u * u * f) } break }
      case "C": { const a = ox + num(), b = oy + num(), c = ox + num(), g = oy + num(), e = ox + num(), f = oy + num(), x0 = x, y0 = y; for (let t = 1; t <= 16; t++) { const u = t / 16, v = 1 - u; to(v ** 3 * x0 + 3 * v * v * u * a + 3 * v * u * u * c + u ** 3 * e, v ** 3 * y0 + 3 * v * v * u * b + 3 * v * u * u * g + u ** 3 * f) } break }
      case "A": { const rx = num(), ry = num(), ph = num() * Math.PI / 180, fa = num(), fs = num(), e = ox + num(), f = oy + num(); start(); for (const p of arcPts(x, y, rx, ry, ph, fa, fs, e, f)) cur.p.push(p); x = e; y = f; break }
      case "Z": if (cur) cur.c = true; x = sx; y = sy; cur = null; break
      default: throw new Error(`perintah path ${cmd}`)
    }
  }
  for (const s of subs) if (s.c && s.p.length > 2) { const a = s.p[0], b = s.p[s.p.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9) s.p.pop() }
  return subs
}
// garis tebal yang mewakili lebar batang sebenarnya (data-w) → bidang tepi kiri & kanan, sudut disambung runcing
export function strip(p, w) {
  const n = p.length, h = w / 2, dir = p.slice(1).map((q, i) => { const l = Math.hypot(q[0] - p[i][0], q[1] - p[i][1]) || 1; return [(q[0] - p[i][0]) / l, (q[1] - p[i][1]) / l] })
  const off = (sg) => p.map((q, i) => {
    const a = dir[Math.max(i - 1, 0)], b = dir[Math.min(i, n - 2)], nx = -(a[1] + b[1]), ny = a[0] + b[0], l = Math.hypot(nx, ny) || 1, m = h / Math.max((nx * -b[1] + ny * b[0]) / l, 0.2)
    return [q[0] + sg * nx / l * m, q[1] + sg * ny / l * m]
  })
  return [...off(1), ...off(-1).reverse()]
}

function collect(svg, roles) {
  const out = [], roleOf = (c) => { if (!c || c === "none" || c === "transparent") return null; if (c.startsWith("url")) return "url"; return roles.get(c.toUpperCase()) || "*" }
  const val = (e, k, d) => { const v = e.getAttribute(k); return v == null ? d : v }
  const go = (e, st) => {
    const tag = e.tagName
    if (tag === "defs" || tag === "title" || tag === "desc" || tag === "style") return
    const s = { m: e.getAttribute("transform") ? mul(st.m, trOf(e.getAttribute("transform"))) : st.m, fill: val(e, "fill", st.fill), stroke: val(e, "stroke", st.stroke), sw: Number(val(e, "stroke-width", st.sw)), dash: val(e, "stroke-dasharray", st.dash), op: st.op * Number(val(e, "opacity", 1)), fs: Number(val(e, "font-size", st.fs)), anchor: val(e, "text-anchor", st.anchor) }
    if (tag === "g" || tag === "svg") { [...e.children].forEach((c, i) => { if (!(tag === "svg" && i === 0 && c.tagName === "rect")) go(c, s) }); return }   // anak pertama = latar lembar
    const N = (k) => Number(e.getAttribute(k) || 0)
    if (tag === "text") {
      const t = (e.textContent || "").trim(); if (!t || !s.op) return
      const [x, y] = ap(s.m, N("x"), N("y")), base = e.getAttribute("dominant-baseline")
      out.push({ t: "text", x, y, s: t, h: s.fs, rot: -Math.atan2(s.m[1], s.m[0]) * 180 / Math.PI, a: s.anchor === "middle" ? 1 : s.anchor === "end" ? 2 : 0, mid: base === "middle" || base === "central", role: roleOf(s.fill) })
      return
    }
    let subs = [], circ = null
    if (tag === "rect") { const x = N("x"), y = N("y"), w = N("width"), h = N("height"); if (!(w > 0 && h > 0)) return; subs = [{ p: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], c: true }] }
    else if (tag === "line") subs = [{ p: [[N("x1"), N("y1")], [N("x2"), N("y2")]], c: false }]
    else if (tag === "circle") { if (!(N("r") > 0)) return; circ = [N("cx"), N("cy"), N("r")]; subs = [{ p: ring(...circ, circ[2]), c: true }] }
    else if (tag === "ellipse") subs = [{ p: ring(N("cx"), N("cy"), N("rx"), N("ry"), 72), c: true }]
    else if (tag === "polygon" || tag === "polyline") { const v = (e.getAttribute("points") || "").split(/[\s,]+/).filter(Boolean).map(Number), p = []; for (let i = 0; i + 1 < v.length; i += 2) p.push([v[i], v[i + 1]]); subs = [{ p, c: tag === "polygon" }] }
    else if (tag === "path") subs = pathSubs(e.getAttribute("d"))
    else return
    subs = subs.filter((u) => u.p.length > 1 && u.p.every((q) => isFinite(q[0]) && isFinite(q[1]))).map((u) => ({ c: u.c, p: u.p.map((q) => ap(s.m, q[0], q[1])) }))
    if (!subs.length || !s.op) return
    if (circ) { const c = ap(s.m, circ[0], circ[1]); circ = [c[0], c[1], circ[2] * Math.hypot(s.m[0], s.m[1])] }
    let fill = tag === "line" ? null : roleOf(s.fill), stroke = s.sw > 0 ? roleOf(s.stroke) : null, op = s.op * Number(val(e, "fill-opacity", 1)), dash = s.dash && s.dash !== "none" ? s.dash.split(/[\s,]+/).map(Number) : null
    if (fill === "url") fill = null
    if (!fill && !stroke) return
    if (e.getAttribute("data-w") && stroke) { subs = subs.map((u) => ({ c: true, p: strip(u.p, s.sw) })); fill = stroke; stroke = null; dash = null; op = 1; circ = null }
    out.push({ t: "shape", subs, circ, fill, stroke, dash, cover: !!fill && op >= 0.9 && subs.every((u) => u.p.length > 2) })
  }
  go(svg, { m: I, fill: "#000", stroke: "none", sw: 1, dash: null, op: 1, fs: 12, anchor: "start" })
  return out
}

// ---------------------------------------------------------------- garis tersembunyi: bagian yang tertutup bidang sesudahnya dibuang
const EPS = 1e-3
const boxOf = (pts) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of pts) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y } return [a, b, c, d] }
const hit = (a, b) => a[0] <= b[2] + EPS && a[2] >= b[0] - EPS && a[1] <= b[3] + EPS && a[3] >= b[1] - EPS
const edges = (subs) => subs.flatMap((s) => s.p.map((p, i) => [p, s.p[(i + 1) % s.p.length]]))
function inside(E, x, y) { let c = false; for (const [p, q] of E) if ((p[1] > y) !== (q[1] > y) && x < (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0]) c = !c; return c }
const onEdge = (E, x, y) => E.some(([p, q]) => { const dx = q[0] - p[0], dy = q[1] - p[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / l2)); return Math.hypot(p[0] + t * dx - x, p[1] + t * dy - y) < EPS })
// bagian ruas a–b yang masih terlihat: [[t0, t1], …]
export function visible(a, b, covers) {
  let vis = [[0, 1]]
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy); if (len < 1e-9) return []
  const bx = boxOf([a, b])
  for (const c of covers) {
    if (!vis.length) break
    if (!hit(bx, c.box)) continue
    const ts = [0, 1]
    for (const [p, q] of c.E) {
      const ex = q[0] - p[0], ey = q[1] - p[1], den = dx * ey - dy * ex, wx = p[0] - a[0], wy = p[1] - a[1]
      if (Math.abs(den) > 1e-9 * len * (Math.hypot(ex, ey) || 1)) { const t = (wx * ey - wy * ex) / den, u = (wx * dy - wy * dx) / den; if (t > 0 && t < 1 && u >= -1e-6 && u <= 1 + 1e-6) ts.push(t) }
      else if (Math.abs(wx * dy - wy * dx) / len < EPS) for (const g of [p, q]) { const t = ((g[0] - a[0]) * dx + (g[1] - a[1]) * dy) / (len * len); if (t > 0 && t < 1) ts.push(t) }
    }
    ts.sort((x, y) => x - y)
    const hid = []
    for (let i = 0; i + 1 < ts.length; i++) {
      const t0 = ts[i], t1 = ts[i + 1]; if ((t1 - t0) * len < 1e-7) continue
      const tm = (t0 + t1) / 2, x = a[0] + dx * tm, y = a[1] + dy * tm
      if (onEdge(c.E, x, y) ? c.drawn : inside(c.E, x, y)) hid.push([t0, t1])                 // berimpit dengan tepi bidang yang bergaris: cukup satu garis
    }
    for (const [h0, h1] of hid) vis = vis.flatMap(([v0, v1]) => (h1 <= v0 || h0 >= v1 ? [[v0, v1]] : [[v0, h0], [h1, v1]].filter(([p, q]) => (q - p) * len > 1e-6)))
  }
  return vis
}
function hidden(items) {
  const cov = items.map((it) => (it.t === "shape" && it.cover ? { E: edges(it.subs), box: boxOf(it.subs.flatMap((s) => s.p)), drawn: !(it.fill === "bg" && !it.stroke) } : null))
  const later = []; let acc = []
  for (let i = items.length - 1; i >= 0; i--) { later[i] = acc; if (cov[i]) acc = [cov[i], ...acc] }
  const out = []
  items.forEach((it, i) => {
    if (it.t === "text") { out.push(it); return }
    if (it.fill === "bg" && !it.stroke) return                                                 // penutup latar saja
    const pts = it.subs.flatMap((s) => s.p), bx = boxOf(pts), near = later[i].filter((c) => hit(bx, c.box))
    const p0 = it.subs[0].p
    if (it.subs.length === 1 && it.subs[0].c && p0.length === 3 && !it.stroke && (bx[2] - bx[0]) * (bx[3] - bx[1]) < 900) { out.push({ ...it, solid: p0 }); return }   // kepala panah
    const pls = []; let cut = false
    for (const s of it.subs) {
      const n = s.p.length, m = s.c ? n : n - 1, runs = []; let cur = null
      for (let q = 0; q < m; q++) {
        const a = s.p[q], b = s.p[(q + 1) % n], vis = near.length ? visible(a, b, near) : [[0, 1]]
        if (vis.length !== 1 || vis[0][0] > 0 || vis[0][1] < 1) cut = true
        for (const [t0, t1] of vis) {
          const A = [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0], B = [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1], z = cur && cur[cur.length - 1]
          if (z && Math.hypot(z[0] - A[0], z[1] - A[1]) < 1e-6) cur.push(B); else { cur = [A, B]; runs.push(cur) }
        }
      }
      if (s.c && runs.length === 1 && !cut && runs[0].length === n + 1) pls.push({ p: s.p, c: true })
      else {
        if (runs.length > 1) { const f = runs[0], z = runs[runs.length - 1], e = z[z.length - 1]; if (s.c && Math.hypot(f[0][0] - e[0], f[0][1] - e[1]) < 1e-6) { runs.pop(); runs[0] = [...z, ...f.slice(1)] } }
        for (const r of runs) pls.push({ p: r, c: false })
      }
    }
    if (pls.length) out.push({ ...it, pls, circ: cut ? null : it.circ })
  })
  return out
}

// ---------------------------------------------------------------- DXF
const num = (v) => { const s = (Math.abs(v) < 5e-4 ? 0 : v).toFixed(3); return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, ".0") : s }
// teks DXF: simbol umum ditulis dengan padanan ASCII (terbaca di semua program CAD), Ø ° ± memakai kode %%, sisanya (huruf Yunani) \U+XXXX
const ASCII = { "×": "x", "·": ".", "—": "-", "–": "-", "−": "-", "≥": ">=", "≤": "<=", "≈": "~", "→": "->", "½": "1/2", "¼": "1/4", "¾": "3/4", "¹": "1", "²": "2", "³": "3", "⁶": "6", "₁": "1", "₂": "2", "“": '"', "”": '"', "‘": "'", "’": "'", "…": "...", "▽": "", "○": "o", "✕": "x", "\u00a0": " ", "\u202f": " ", "Ø": "%%c", "°": "%%d", "±": "%%p" }
export const dxfText = (t) => [...String(t).replace(/[\r\n]+/g, " ").replace(/ · /g, " - ")].map((c) => { const n = c.codePointAt(0); return c in ASCII ? ASCII[c] : n >= 32 && n < 127 ? c : n > 0xffff ? "?" : `\\U+${n.toString(16).toUpperCase().padStart(4, "0")}` }).join("").trim()
const layName = (k) => { const x = LAYER[k] || LAYER.GARIS; return L(x[0], x[1]) }

function writer() {
  const E = [], used = new Set(["KOP"]), lt = new Map(), seen = new Set()
  const ltOf = (dash, f) => {
    if (!dash || !dash.length || dash.some((v) => !(v >= 0)) || !dash.some((v) => v > 0)) return null
    const d = (dash.length % 2 ? [...dash, ...dash] : dash).map((v) => Math.max(v * f, 0.01)), key = d.map((v) => v.toFixed(2)).join(" ")
    if (!lt.has(key)) lt.set(key, { nm: `${L("PUTUS", "DASH")}${lt.size + 1}`, d })
    return lt.get(key).nm
  }
  const head = (typ, lay, l) => { used.add(lay); return `0\n${typ}\n8\n${layName(lay)}\n${l ? `6\n${l}\n` : ""}` }
  const pt = (c, p) => `1${c}\n${num(p[0])}\n2${c}\n${num(p[1])}\n3${c}\n0.0\n`
  return {
    E, used, lt, ltOf,
    line(p, closed, lay, l) {
      const key = `${lay}|${closed}|` + (p.length === 2 ? [p[0], p[1]].map((q) => `${num(q[0])},${num(q[1])}`).sort() : p.map((q) => `${num(q[0])},${num(q[1])}`)).join(" ")
      if (seen.has(key)) return; seen.add(key)
      if (p.length === 2) E.push(head("LINE", lay, l) + pt(0, p[0]) + pt(1, p[1]))
      else E.push(head("POLYLINE", lay, l) + `66\n1\n10\n0.0\n20\n0.0\n30\n0.0\n70\n${closed ? 1 : 0}\n` + p.map((q) => head("VERTEX", lay) + pt(0, q)).join("") + head("SEQEND", lay))
    },
    circle(x, y, r, lay, l) { E.push(head("CIRCLE", lay, l) + pt(0, [x, y]) + `40\n${num(r)}\n`) },
    solid(p, lay) { E.push(head("SOLID", lay) + pt(0, p[0]) + pt(1, p[1]) + pt(2, p[2]) + pt(3, p[2])) },
    text(x, y, h, s, lay, o = {}) {
      const al = o.a || o.mid
      E.push(head("TEXT", lay) + pt(0, [x, y]) + `40\n${num(h)}\n1\n${dxfText(s)}\n${o.rot ? `50\n${num(o.rot)}\n` : ""}7\nYMD\n` + (al ? `72\n${o.a || 0}\n${pt(1, [x, y])}73\n${o.mid ? 2 : 0}\n` : ""))
    },
  }
}
function file(w, ext) {
  const t = (nm, rows) => `0\nTABLE\n2\n${nm}\n70\n${rows.length}\n${rows.join("")}0\nENDTAB\n`
  const lts = [`0\nLTYPE\n2\nCONTINUOUS\n70\n0\n3\nSolid line\n72\n65\n73\n0\n40\n0.0\n`, ...[...w.lt.values()].map(({ nm, d }) => `0\nLTYPE\n2\n${nm}\n70\n0\n3\n${d.map((v, i) => (i % 2 ? " " : "_")).join("")}\n72\n65\n73\n${d.length}\n40\n${num(d.reduce((a, b) => a + b, 0))}\n${d.map((v, i) => `49\n${num(i % 2 ? -v : v)}\n`).join("")}`)]
  const lay = [`0\nLAYER\n2\n0\n70\n0\n62\n7\n6\nCONTINUOUS\n`, ...Object.keys(LAYER).filter((k) => w.used.has(k)).map((k) => `0\nLAYER\n2\n${layName(k)}\n70\n0\n62\n${LAYER[k][2]}\n6\nCONTINUOUS\n`)]
  const sty = ["STANDARD", "YMD"].map((n) => `0\nSTYLE\n2\n${n}\n70\n0\n40\n0.0\n41\n1.0\n50\n0.0\n71\n0\n42\n2.5\n3\n${n === "YMD" ? "arial.ttf" : "txt"}\n4\n\n`)
  const v3 = (n, x, y) => `9\n${n}\n10\n${num(x)}\n20\n${num(y)}\n30\n0.0\n`
  const s = `0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n9\n$DWGCODEPAGE\n3\nANSI_1252\n${v3("$EXTMIN", ext[0], ext[1])}${v3("$EXTMAX", ext[2], ext[3])}9\n$LTSCALE\n40\n1.0\n9\n$LUNITS\n70\n2\n9\n$TEXTSTYLE\n7\nYMD\n0\nENDSEC\n`
    + `0\nSECTION\n2\nTABLES\n${t("LTYPE", lts)}${t("LAYER", lay)}${t("STYLE", sty)}0\nENDSEC\n0\nSECTION\n2\nBLOCKS\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${w.E.join("")}0\nENDSEC\n0\nEOF\n`
  return s.replace(/\n/g, "\r\n")
}

// gambar bertanda skala dari satu hasil modul; koordinat dibuat teliti supaya ukuran 1:1 tidak terbulatkan
function make(d) { const d0 = PX.d; PX.d = 7; try { const s = d.make("cad"); return s && s.cad ? s : null } finally { PX.d = d0 } }
const chapters = (o) => (o && o.chapters ? o.chapters.map((c) => c.out || c) : [o]).filter((x) => x && Array.isArray(x.drawings))
export const hasDxf = (o) => { try { return chapters(o).some((c) => c.drawings.some((d) => !d.d3 && make(d))) } catch { return false } }

// satu gambar → lembar-lembar (satu per skala): { cap, u, items }
export function sheetsOf(d) {
  const s = make(d); if (!s) return []
  const P = palette("cad"), roles = new Map(); for (const k of Object.keys(ROLE)) if (typeof P[k] === "string" && P[k][0] === "#" && !roles.has(P[k].toUpperCase())) roles.set(P[k].toUpperCase(), k)
  if (P.fill === P.bg) roles.set(P.bg.toUpperCase(), "bg")
  const c = s.cad, no = (d.cap.match(/^(?:Gambar|Figure) \d+(?::| —) /) || [""])[0], cap = c.cap ? no + c.cap : d.cap, views = [{ u: c.u, t: c.t, items: [] }, ...(c.v || []).map((v) => ({ ...v, items: [] }))]
  for (const it of hidden(collect(s, roles))) {
    let x, y
    if (it.t === "text") { x = it.x; y = it.y } else { const b = boxOf(it.subs.flatMap((q) => q.p)); x = (b[0] + b[2]) / 2; y = (b[1] + b[3]) / 2 }
    const v = views.slice(1).find((q) => x >= (q.x0 ?? -Infinity) && x <= (q.x1 ?? Infinity) && y >= (q.y0 ?? -Infinity) && y <= (q.y1 ?? Infinity)) || views[0]
    v.items.push(it)
  }
  return views.filter((v) => v.items.some((i) => i.t === "shape")).map((v) => ({ cap: views.length > 1 && v.t ? no + v.t : cap, u: v.u, lay: c.lay || {}, items: v.items }))
}
const layerOf = (it, lay) => {
  const of = (r) => lay[r] || (r === "*" ? "GARIS" : ROLE[r]) || "GARIS"
  if (it.t === "text") return it.role === "mut" ? "UKURAN" : "TEKS"
  if (it.fill && (MATERIAL.has(it.fill) || !it.stroke)) return of(it.fill)
  if (it.dash && it.stroke === "mut" && it.dash.length >= 4) return "AS"
  return of(it.stroke)
}
// out: hasil modul (atau laporan gabungan dengan chapters) → { text, n: jumlah lembar, skip: gambar yang tidak ikut }
export function dxfFrom(out, meta = "") {
  const w = writer(); let n = 0, skip = 0, yTop = 0, ext = [0, 0, 1, 1], first = true
  for (const ch of chapters(out)) {
    let x0 = 0, low = yTop
    for (const d of ch.drawings) {
      const sh = d.d3 ? [] : sheetsOf(d); if (!sh.length) { skip++; continue }
      for (const v of sh) {
        const f = 1000 / v.u, all = []
        for (const it of v.items) {
          if (it.t === "text") { const b = it.h * 0.55 * it.s.length, r = Math.abs(it.rot) > 45, a = it.a * b / 2; all.push(...(r ? [[it.x - it.h, it.y - b / 2], [it.x + it.h / 2, it.y + b / 2]] : [[it.x - a, it.y - it.h], [it.x - a + b, it.y + it.h / 3]])) }
          else for (const s of it.solid ? [{ p: it.solid }] : it.pls) all.push(...s.p)
        }
        const b = boxOf(all), bw = (b[2] - b[0]) * f, bh = (b[3] - b[1]) * f, N = SCALES.find((q) => bw / q <= A3[0] && bh / q <= A3[1]) || Math.ceil(Math.max(bw / A3[0], bh / A3[1]) / 1000) * 1000
        const pad = 5 * N, Fw = Math.max(bw + 2 * pad, 120 * N), Fh = bh + 2 * pad, X = (x) => x0 + (Fw - bw) / 2 + (x - b[0]) * f, Y = (y) => yTop - pad - (y - b[1]) * f, at = (p) => [X(p[0]), Y(p[1])]
        for (const it of v.items) {
          const lay = layerOf(it, v.lay), l = it.dash ? w.ltOf(it.dash, f) : null
          if (it.t === "text") w.text(X(it.x), Y(it.y), it.h * CAP * f, it.s, lay, it)
          else if (it.solid) w.solid(it.solid.map(at), lay)
          else if (it.circ) w.circle(X(it.circ[0]), Y(it.circ[1]), it.circ[2] * f, lay, l)
          else for (const s of it.pls) w.line(s.p.map(at), s.c, lay, l)
        }
        const yb = yTop - Fh, h = Math.min(4 * N, Fw / Math.max(v.cap.length, 1) / 0.62)
        w.line([[x0, yTop], [x0 + Fw, yTop], [x0 + Fw, yb], [x0, yb]], true, "KOP")
        w.text(x0, yb - 3 * N - h, h, v.cap, "KOP")
        const sub = `${L("Skala", "Scale")} 1:${nf(N, 0)} (A3) · ${L("satuan", "units")} mm${meta ? ` · ${meta}` : ""}`, h2 = Math.min(2.5 * N, Fw / sub.length / 0.62)
        w.text(x0, yb - 6 * N - h - h2, h2, sub, "KOP")
        const yl = yb - 10 * N - h - h2; low = Math.min(low, yl)
        ext = first ? [x0, yl, x0 + Fw, yTop] : [Math.min(ext[0], x0), Math.min(ext[1], yl), Math.max(ext[2], x0 + Fw), Math.max(ext[3], yTop)]; first = false
        x0 += Fw + 25 * N; n++
      }
    }
    yTop = low - Math.abs(low - yTop) * 0.1
  }
  return { text: n ? file(w, ext) : "", n, skip }
}
