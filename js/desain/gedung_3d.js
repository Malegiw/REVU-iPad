// Model 3D gedung control room / MCC dari isian formulir: mode Struktur (rangka beton, sloof, telapak, rangka atap baja, peralatan,
// label elemen K1, B1, B2, S1, RB1, TB1, F1, R1, KP1, G1, TR1, IA1) dan mode Arsitektur (dinding + plester, pintu, jendela, louver,
// penutup atap metal, talang & pipa tegak, tangga + railing, muka tanah). Dipakai di sketsa formulir (tab 3D) dan di hasil (gambar 3D).
import { L, nf } from "./core.js"
import { Scene } from "./view3d.js"
import { gridN, gridL, openLayout, eqLayout, CSEC, cName } from "./gedung.js"
import { HSEC, hName } from "./pipesup.js"
import { planPoly } from "./footing.js"
import { geomOf } from "./gedung_ui.js"
import { stairGeo } from "./gedung_stair.js"

const EQ_H = { mcc: 2.3, swg: 2.4, bat: 1.7, ups: 2.0, dcs: 2.2, hvac: 1.9, oth: 2.0 }
const mm = (v) => (+v || 0) / 1000

export function gedung3d(st, o = {}) {
  const G = geomOf(st), { X, Y, sx, sy, Lx, Ly, nx, ny } = G
  const th = +st.th || 0, tn = Math.tan(th * Math.PI / 180), cs = Math.cos(th * Math.PI / 180), sn = Math.sin(th * Math.PI / 180)
  const hF = +st.hF || 1, hE = Math.max(+st.hE || 4, hF + 2), ov = Math.max(+st.ov || 0, 0), dT = Math.max(+st.dTB || 0, 0)
  const zR = hE + Ly / 2 * tn, zEv = hE - ov * tn
  const m = o.m || null, Bf = m ? m.B : +st.B || 1.6, Lf = m ? m.L : +st.Lf || Bf, tf = m ? m.t : +st.t || 0.4
  const Df = Math.max(m ? m.Df : +st.Df || 1.5, dT + mm(st.tbh || 400) + 0.3)
  const cB = mm(st.cB || 500), cH = mm(st.cH || 500), ts = mm(st.ts || 150), tw = mm(st.tW || 150)
  const b1 = [mm(st.b1b), mm(st.b1h)], b2 = [mm(st.b2b), mm(st.b2h)], rb = [mm(st.rbb), mm(st.rbh)], tb = [mm(st.tbb), mm(st.tbh)]
  const rs = HSEC[st.rafSec] || HSEC.WF250, ks = HSEC[st.kpSec] || HSEC.WF150, cp = CSEC[st.pur] || CSEC.C150
  const rd = mm(rs[0]), pd = mm(cp[0]), zSkin = rd + pd + 0.01
  const zr = (y) => hE + (Ly / 2 - Math.abs(y - Ly / 2)) * tn
  const Hup = Math.max(hE - hF - rb[1], 0.5), Hsub = Math.max(hF - Math.max(b1[1], b2[1]), 0)
  const S = new Scene({
    title: L(`Gedung ${nf(Lx, 2)} × ${nf(Ly, 2)} m · ${nx}×${ny} bentang · atap pelana ${nf(th, 0)}°`, `Building ${nf(Lx, 2)} × ${nf(Ly, 2)} m · ${nx}×${ny} bays · ${nf(th, 0)}° gable roof`),
    view: { yaw: 35, pitch: 24 },
    modes: [
      { id: "str", lab: L("Struktur", "Structure"), show: ["grid", "fdn", "str", "slab", "roof", "skin", "eq", "stair", "lab-s", "lab-eq", "lvl"], op: { skin: 0.1 } },
      { id: "arch", lab: L("Arsitektur", "Architecture"), show: ["ground", "str", "slab", "skin", "rib", "arch", "stair", "lab-a", "lvl"] },
    ],
  })
  S.veil = [-ov - 1.2, -ov - 2.2, Lx + ov + 1.2, Ly + ov + 1.2, "soil", 0.32]
  const fo = o.focus
  // ---------------------------------------------------------------- muka tanah & as
  S.plane(-2.5, -4.5, Lx + 2.5, Ly + 2.5, 0, "grass", { g: "ground", cell: 2.5, ed: false })
  X.forEach((x, i) => { S.line([x, -ov - 1.4, 0], [x, Ly + ov + 0.6, 0], "mut", 0.8, { g: "grid", dash: [10, 4, 2, 4] }); S.label([x, -ov - 1.8, 0], gridN(i), { k: "ax", g: "grid" }) })
  Y.forEach((y, j) => { S.line([-0.6, y, 0], [Lx + ov + 1.0, y, 0], "mut", 0.8, { g: "grid", dash: [10, 4, 2, 4] }); S.label([Lx + ov + 1.4, y, 0], gridL(j), { k: "ax", g: "grid" }) })
  // ---------------------------------------------------------------- pondasi F1, sloof TB1, kolom K1
  const fpoly = planPoly(m ? m.shape : "rect", Bf, Lf)
  const piles = m && Array.isArray(m.piles) ? m.piles : []
  const pD = o.pile ? o.pile.D : 0.4, pShow = o.pile ? Math.min(o.pile.L, 3) : 3
  for (const x of X) for (const y of Y) {
    S.prism(fpoly.map(([a, b]) => [x + a, y + b]), -Df, -Df + tf, "conc", { g: "fdn" })
    S.prism(fpoly.map(([a, b]) => [x + a * 1.06 + Math.sign(a) * 0.05, y + b * 1.06 + Math.sign(b) * 0.05]), -Df - 0.05, -Df, "lean", { g: "fdn", top: false })
    piles.forEach((p) => S.cyl([x + p.x, y + p.y, -Df], [x + p.x, y + p.y, -Df - pShow], pD / 2, o.pile && o.pile.kind === "pipe" ? "steel" : "conc", { g: "fdn", n: 12, seg: 99 }))
    S.bar([x, y, -Df + tf], [x, y, hE], cB, cH, "concD", { g: "str", seg: 1.4 })
  }
  for (const y of Y) S.bar([X[0], y, -dT], [X[nx], y, -dT], tb[0], tb[1], "conc", { g: "fdn", al: "t", seg: 1.5 })
  for (const x of X) S.bar([x, Y[0], -dT], [x, Y[ny], -dT], tb[0], tb[1], "conc", { g: "fdn", al: "t", seg: 1.5 })
  // ---------------------------------------------------------------- lantai: balok B1 (arah Y), B2 (arah X), pelat S1 per panel
  for (const x of X) S.bar([x, Y[0], hF], [x, Y[ny], hF], b1[0], b1[1], "conc", { g: "str", al: "t", seg: 1.5 })
  for (const y of Y) S.bar([X[0], y, hF], [X[nx], y, hF], b2[0], b2[1], "conc", { g: "str", al: "t", seg: 1.5 })
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const hot = fo && ((fo.ax === "sx" && fo.i === i) || (fo.ax === "sy" && fo.i === j))
    S.box(X[i], Y[j], hF - ts, X[i + 1], Y[j + 1], hF, hot ? "acc" : "concL", { g: "slab", seg: 1.6 })
  }
  // ---------------------------------------------------------------- balok ring RB1
  for (const x of X) S.bar([x, Y[0], hE], [x, Y[ny], hE], rb[0], rb[1], "conc", { g: "str", al: "t", seg: 1.5 })
  for (const y of Y) S.bar([X[0], y, hE], [X[nx], y, hE], rb[0], rb[1], "conc", { g: "str", al: "t", seg: 1.5 })
  // ---------------------------------------------------------------- rangka atap: rafter R1, king post KP1, gording G1, trekstang TR1, ikatan angin IA1
  const ib = (a, b, sct, al) => S.ibar(a, b, mm(sct[0]), mm(sct[1]), mm(sct[3]), mm(sct[2]), "steel", { g: "roof", al, seg: 1.6 })
  for (const x of X) {
    ib([x, -ov, zEv], [x, Ly / 2, zR], rs, "b"); ib([x, Ly / 2, zR], [x, Ly + ov, zEv], rs, "b")
    for (let j = 1; j < ny; j++) if (zr(Y[j]) - hE > 0.05) ib([x, Y[j], hE], [x, Y[j], zr(Y[j])], ks, "c")
  }
  const Lraf = (Ly / 2 + ov) / cs, nP = Math.max(2, Math.ceil(Lraf / Math.max(+st.pSp || 1.2, 0.3)) + 1)
  const sPos = Array.from({ length: nP }, (_, i) => Math.min(0.1 + (Lraf - 0.2) * i / (nP - 1), Lraf))
  const onSlope = (side, s, x, dz = 0) => side < 0 ? [x, -ov + s * cs, zEv + s * sn + dz] : [x, Ly + ov - s * cs, zEv + s * sn + dz]
  for (const side of [-1, 1]) {
    for (const s of sPos) S.bar(onSlope(side, s, -0.15, rd), onSlope(side, s, Lx + 0.15, rd), mm(cp[1]), pd, "steelL", { g: "roof", al: "b", seg: 2.2 })
    // trekstang di tengah tiap bentang (nSag buah)
    const nS = Math.max(0, Math.round(+st.nSag || 0))
    for (let i = 0; i < nx; i++) for (let q = 1; q <= nS; q++) {
      const x = X[i] + sx[i] * q / (nS + 1)
      S.line(onSlope(side, sPos[0], x, rd + pd / 2), onSlope(side, sPos[nP - 1], x, rd + pd / 2), "steel", 1, { g: "roof" })
    }
    // ikatan angin silang di bentang ujung
    const nb = Math.max(1, Math.round(+st.brPan || 2)), bays = nx > 1 ? [0, nx - 1] : [0]
    for (const i of bays) for (let p = 0; p < nb; p++) {
      const s0 = Lraf * p / nb, s1 = Lraf * (p + 1) / nb
      S.line(onSlope(side, s0, X[i], rd), onSlope(side, s1, X[i + 1], rd), "acc", 1.3, { g: "roof" })
      S.line(onSlope(side, s0, X[i + 1], rd), onSlope(side, s1, X[i], rd), "acc", 1.3, { g: "roof" })
    }
  }
  // ---------------------------------------------------------------- penutup atap metal (mode struktur: transparan)
  const roofSkin = (side) => {
    const nS = Math.max(1, Math.ceil(Lraf / 1.4)), xs = [-0.25, ...X.slice(1, nx), Lx + 0.25]
    for (let i = 0; i < xs.length - 1; i++) for (let k = 0; k < nS; k++) {
      const s0 = Lraf * k / nS, s1 = Lraf * (k + 1) / nS, xa = xs[i], xb = xs[i + 1]
      S.face([onSlope(side, s0, xa, zSkin), onSlope(side, s0, xb, zSkin), onSlope(side, s1, xb, zSkin), onSlope(side, s1, xa, zSkin)], "roof", { g: "skin", ed: [k === 0, i === xs.length - 2, k === nS - 1, i === 0] })
    }
    for (let x = -0.25; x <= Lx + 0.26; x += 0.5) S.line(onSlope(side, 0, x, zSkin + 0.012), onSlope(side, Lraf, x, zSkin + 0.012), "steel", 0.6, { g: "rib", op: 0.55 })
  }
  roofSkin(-1); roofSkin(1)
  S.bar([-0.3, Ly / 2, zR + zSkin + 0.02], [Lx + 0.3, Ly / 2, zR + zSkin + 0.02], 0.36, 0.06, "galv", { g: "arch", seg: 2.5 })
  // ---------------------------------------------------------------- arsitektur: dinding + bukaan, gable, talang & pipa tegak
  const OP = openLayout(st.open, nx, ny, sx, sy, Hup)
  const sides = [
    { sd: "S", fix: 0, alongX: true, ends: X, half: cB / 2 }, { sd: "N", fix: Ly, alongX: true, ends: X, half: cB / 2 },
    { sd: "W", fix: 0, alongX: false, ends: Y, half: cH / 2 }, { sd: "E", fix: Lx, alongX: false, ends: Y, half: cH / 2 },
  ]
  const P3 = (w, u, z) => (w.alongX ? [u, w.fix, z] : [w.fix, u, z])
  const wallBox = (w, u0, u1, z0, z1, mat = "wall") => {
    if (u1 - u0 < 0.02 || z1 - z0 < 0.02) return
    const a = P3(w, u0, z0), b = P3(w, u1, z1)
    if (w.alongX) S.box(a[0], w.fix - tw / 2, a[2], b[0], w.fix + tw / 2, b[2], mat, { g: "arch", seg: 1.6 })
    else S.box(w.fix - tw / 2, a[1], a[2], w.fix + tw / 2, b[1], b[2], mat, { g: "arch", seg: 1.6 })
  }
  const out = { S: -1, N: 1, W: -1, E: 1 }
  const seen = {}
  for (const w of sides) {
    const ops = OP.filter((q) => q.side === w.sd).flatMap((q) => q.at.map((t) => ({ q, t })))
    const ofs = out[w.sd] * (tw / 2 + 0.005)
    const face = (u, z) => (w.alongX ? [u, w.fix + ofs, z] : [w.fix + ofs, u, z])
    for (let i = 0; i < w.ends.length - 1; i++) {
      const u0 = w.ends[i] + w.half, u1 = w.ends[i + 1] - w.half
      // dinding bawah lantai (di bawah balok lantai)
      if (Hsub > 0.05) wallBox(w, u0, u1, 0, Hsub, "wallD")
      // dinding atas lantai dengan bukaan
      const zb = hF, zt = hF + Hup
      const here = ops.filter(({ t }) => t > u0 && t < u1).map(({ q, t }) => ({ q, a: Math.max(t - q.w / 2, u0), b: Math.min(t + q.w / 2, u1), z0: hF + q.sill, z1: Math.min(hF + q.sill + q.h, zt) })).sort((p, q2) => p.a - q2.a)
      let u = u0
      for (const h of here) {
        wallBox(w, u, h.a, zb, zt)
        wallBox(w, h.a, h.b, zb, h.z0); wallBox(w, h.a, h.b, h.z1, zt)
        u = Math.max(u, h.b)
        // isi bukaan
        const k = h.q.k, mat = h.q.door ? "door" : k === "lv" ? "galv" : "glass"
        const fr = 0.05
        S.face([face(h.a, h.z0), face(h.b, h.z0), face(h.b, h.z1), face(h.a, h.z1)], mat, { g: "arch", op: k === "win" ? 0.72 : 1 })
        for (const [p, q2] of [[[h.a, h.z0], [h.b, h.z0]], [[h.b, h.z0], [h.b, h.z1]], [[h.b, h.z1], [h.a, h.z1]], [[h.a, h.z1], [h.a, h.z0]]]) S.line(face(p[0], p[1]), face(q2[0], q2[1]), "trim", 2.2, { g: "arch" })
        if (k === "d2") S.line(face((h.a + h.b) / 2, h.z0), face((h.a + h.b) / 2, h.z1), "trim", 1.4, { g: "arch" })
        if (k === "win" && h.b - h.a > 0.9) S.line(face((h.a + h.b) / 2, h.z0), face((h.a + h.b) / 2, h.z1), "trim", 1.4, { g: "arch" })
        if (k === "lv") for (let z = h.z0 + 0.07; z < h.z1 - 0.03; z += 0.07) S.line(face(h.a + fr, z), face(h.b - fr, z), "steel", 0.8, { g: "arch" })
        if (h.q.door) { const hx = h.q.k === "d2" ? [(h.a + h.b) / 2 - 0.08, (h.a + h.b) / 2 + 0.08] : [h.b - 0.1]; hx.forEach((x) => S.line(face(x, h.z0 + 1.0), face(x, h.z0 + 1.12), "trim", 2.4, { g: "arch" })) }
        const tag = k === "d2" ? "P1" : k === "d1" ? "P2" : k === "win" ? "J1" : "LV1"
        if (!seen[tag]) {
          seen[tag] = 1
          const nm = { P1: L("P1 pintu baja ganda", "P1 double steel door"), P2: L("P2 pintu baja", "P2 steel door"), J1: L("J1 jendela kaca", "J1 glazed window"), LV1: L("LV1 louver", "LV1 louver") }[tag]
          S.label(face((h.a + h.b) / 2, (h.z0 + h.z1) / 2), nm, { g: "lab-a" })
        }
      }
      wallBox(w, u, u1, zb, zt)
    }
  }
  // gable (segitiga di atas balok ring, as 1 & as terakhir)
  for (const x of [0, Lx]) {
    const xo = x === 0 ? -tw / 2 : tw / 2
    const nG = 6
    for (let k = 0; k < nG; k++) {
      const y0 = Ly * k / nG, y1 = Ly * (k + 1) / nG
      S.face([[x + xo, y0, hE], [x + xo, y1, hE], [x + xo, y1, zr(y1)], [x + xo, y0, zr(y0)]], "wall", { g: "arch", ed: [true, false, true, false] })
    }
  }
  // talang & pipa tegak di as kolom
  if (st.gut !== false) {
    const per = Math.max(2, Math.ceil((Lx + 0.3) / 10))
    for (const side of [-1, 1]) {
      const yg = side < 0 ? -ov - 0.08 : Ly + ov + 0.08, yw = side < 0 ? -tw / 2 - 0.09 : Ly + tw / 2 + 0.09
      S.bar([-0.25, yg, zEv + 0.05], [Lx + 0.25, yg, zEv + 0.05], 0.15, 0.14, "galv", { g: "arch", al: "t", seg: 2.5 })
      const idx = [...new Set(Array.from({ length: per }, (_, k) => Math.round(k * nx / (per - 1))))]
      idx.forEach((i) => {
        const x = X[i] + (i === nx ? -0.25 : 0.25), zt = zEv - 0.1
        S.cyl([x, yg, zt], [x, yw, zt - 0.5], 0.05, "galv", { g: "arch", n: 8, cap: false })
        S.cyl([x, yw, zt - 0.5], [x, yw, 0.15], 0.05, "galv", { g: "arch", n: 8, seg: 99 })
      })
      if (side < 0) S.label([X[idx[1] ?? 0] + 0.25, yw, hF + 1.2], L("Pipa tegak", "Downpipe"), { g: "lab-a" })
    }
    S.label([Lx * 0.3, -ov - 0.08, zEv + 0.05], L("Talang", "Gutter"), { g: "lab-a", dy: 22 })
  }
  // ---------------------------------------------------------------- peralatan di lantai
  eqLayout(st.eq, sx, sy, X, Y, { b: st.b1b }, { b: st.b2b }).forEach((e) => {
    const h = EQ_H[e.k] || 2
    S.box(e.x0, e.y0, hF, e.x1, e.y1, hF + h, e.k === "bat" ? "eqL" : "eq", { g: "eq", seg: 1.2 })
    S.box(e.x0, e.y0, hF + h, e.x1, e.y1, hF + h + 0.06, "eq2", { g: "eq", seg: 2 })
    S.label([(e.x0 + e.x1) / 2, (e.y0 + e.y1) / 2, hF + h + 0.06], e.nm, { g: "lab-eq", c: "mut" })
  })
  // ---------------------------------------------------------------- tangga + bordes + railing di pintu
  const stairs = []
  if (st.stair !== "none" && hF > 0.2) OP.filter((q) => q.door).forEach((q) => q.at.forEach((t) => {
    const g = stairGeo(hF, st, q), dir = out[q.side], d0 = tw / 2
    const P = (u, d, z) => (q.side === "S" || q.side === "N" ? [u, (q.side === "S" ? 0 : Ly) + dir * d, z] : [(q.side === "W" ? 0 : Lx) + dir * d, u, z])
    const blk = (d1, d2, z1, z0 = 0, u0 = t - g.w / 2, u1 = t + g.w / 2) => { const a = P(u0, d1, z0), b = P(u1, d2, z1); S.box(a[0], a[1], a[2], b[0], b[1], b[2], "conc", { g: "stair", seg: 1.6 }) }
    blk(d0, d0 + g.Ld, hF, hF - 0.15)                                                      // bordes + 2 kolom 250×250
    for (const e of [-1, 1]) blk(d0 + g.Ld - 0.25, d0 + g.Ld, hF - 0.15, 0, t + e * g.w / 2 - (e > 0 ? 0.25 : 0), t + e * g.w / 2 + (e < 0 ? 0.25 : 0))
    for (let i = 1; i < g.n; i++) blk(d0 + g.Ld + (i - 1) * g.T, d0 + g.Ld + i * g.T, hF - i * g.R)
    if (st.rail !== false) for (const e of [-1, 1]) {
      const u = t + e * (g.w / 2 - 0.05), pts = [P(u, d0 + 0.05, hF + 1), P(u, d0 + g.Ld, hF + 1), P(u, d0 + g.Ld + g.G, hF - (g.n - 1) * g.R + 1)]
      S.pline(pts, "galv", 2.2, { g: "stair" })
      const post = (d, z) => S.line(P(u, d, z), P(u, d, z + 1), "galv", 1.8, { g: "stair" })
      post(d0 + 0.05, hF); post(d0 + g.Ld, hF); post(d0 + g.Ld + g.G, hF - (g.n - 1) * g.R)
      S.pline([P(u, d0 + 0.05, hF + 0.5), P(u, d0 + g.Ld, hF + 0.5), P(u, d0 + g.Ld + g.G, hF - (g.n - 1) * g.R + 0.5)], "galv", 1, { g: "stair" })
    }
    stairs.push({ q, t, g, P })
  }))
  // ---------------------------------------------------------------- label elemen (struktur)
  const xR = X[nx], yF = Y[0], i0 = Math.max(nx - 1, 0)
  S.label([xR, yF, (hF + hE) / 2], `K1 ${st.cB}×${st.cH}`, { g: "lab-s" })
  S.label([xR, (Y[0] + Y[1]) / 2, hF - b1[1] / 2], `B1 ${st.b1b}×${st.b1h}`, { g: "lab-s" })
  S.label([(X[i0] + X[i0 + 1]) / 2, yF, hF - b2[1] / 2], `B2 ${st.b2b}×${st.b2h}`, { g: "lab-s" })
  S.label([(X[0] + X[1]) / 2, (Y[0] + Y[1]) / 2, hF], `S1 ${L("pelat", "slab")} t ${st.ts}`, { g: "lab-s" })
  S.label([(X[0] + X[1]) / 2, yF, hE - rb[1] / 2], `RB1 ${L("balok ring", "ring beam")} ${st.rbb}×${st.rbh}`, { g: "lab-s" })
  S.label([(X[i0] + X[i0 + 1]) / 2, yF, -dT - tb[1] / 2], `TB1 ${L("sloof", "tie beam")} ${st.tbb}×${st.tbh}`, { g: "lab-s" })
  S.label([xR + Bf / 2, yF - Lf / 2, -Df + tf], `F1 ${nf(Bf, 2)}×${nf(Lf, 2)}×${nf(tf, 2)} m${piles.length ? ` + ${piles.length} ${L("tiang", "piles")}` : ""}`, { g: "lab-s" })
  S.label([xR, Ly / 4 - ov / 2, (zEv + zR) / 2 + rd], `R1 rafter ${hName(st.rafSec || "WF250")}`, { g: "lab-s" })
  if (ny > 1 && zr(Y[1]) - hE > 0.05) S.label([xR, Y[1], (hE + zr(Y[1])) / 2], `KP1 king post ${hName(st.kpSec || "WF150")}`, { g: "lab-s" })
  S.label(onSlope(1, sPos[Math.floor(nP / 2)], Lx * 0.55, rd + pd), `G1 ${L("gording", "purlin")} ${cName(st.pur || "C150")} @${nf(+st.pSp || 1.2, 2)}`, { g: "lab-s" })
  if ((+st.nSag || 0) > 0) S.label(onSlope(-1, Lraf * 0.5, X[0] + sx[0] / ((+st.nSag || 1) + 1), rd + pd / 2), `TR1 ${L("trekstang", "sag rod")} Ø${st.dSag || 10}`, { g: "lab-s" })
  S.label(onSlope(-1, Lraf * 0.25, (X[nx - 1] + X[nx]) / 2, rd), `IA1 ${L("ikatan angin", "bracing")} Ø${st.dBr || 16}`, { g: "lab-s" })
  if (stairs.length) { const s0 = stairs[0]; S.label(s0.P(s0.t, tw / 2 + s0.g.Ld + s0.g.G / 2, hF / 2), `${L("Tangga beton", "Concrete stair")} ${s0.g.n}×${nf(s0.g.R * 1000, 0)}`, { g: "lab-s" }) }
  // ---------------------------------------------------------------- label arsitektur
  S.label([Lx * 0.7, -tw / 2, hF + Hup * 0.75], L(`Dinding AAC ${st.tW || 150} + plester`, `AAC wall ${st.tW || 150} + plaster`), { g: "lab-a" })
  S.label(onSlope(-1, Lraf * 0.55, Lx * 0.45, zSkin), L("Atap metal sheet", "Metal sheet roof"), { g: "lab-a" })
  if (stairs.length) { const s0 = stairs[0]; S.label(s0.P(s0.t + s0.g.w / 2, tw / 2 + s0.g.Ld + s0.g.G * 0.6, hF / 2 + 0.6), L("Tangga + railing", "Stair + railing"), { g: "lab-a" }) }
  S.label([0, Ly / 2, (hE + zR) / 2], L("Dinding gable", "Gable wall"), { g: "lab-a" })
  // ---------------------------------------------------------------- elevasi
  const xl = Lx + ov + 0.4, yl = -ov - 0.3
  ;[[0, "±0,00"], [hF, `+${nf(hF, 2)} ${L("lantai", "floor")}`], [hE, `+${nf(hE, 2)} ${L("balok ring", "ring beam")}`], [zR, `+${nf(zR, 2)} ${L("bubungan", "ridge")}`]].forEach(([z, t]) => S.label([xl, yl, z], t, { k: "lvl", g: "lvl" }))
  return S
}
