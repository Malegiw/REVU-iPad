// Figur beranda YMD-CAL: penampang tanah proyek, digambar dari data tab Tanah. Satu pojok blok dibuka supaya tiang rencana terlihat menembus lapisan.
// Kedalaman, tebal lapis, muka air tanah, kepala dan ujung tiang sesuai skala; lebar blok dan garis tengah tiang tidak berskala (tertulis di keterangan).
// Lapis di bawah jari/penunjuk menyala dan datanya tampil di keterangan; tombol panah atas/bawah berpindah lapis. Mesin: js/vendor/hairline-kernel.mjs (Hairline, MIT).
import HL from "./vendor/hairline-kernel.mjs"

const W = 60, C0 = 30, H = 118, VB = [260, 320]                       // blok 60 × 60, pojok terbuka mulai 30, tinggi gambar tetap untuk kedalaman total
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e }

/** so = data titik tanah (layers, gwt, name), pile = tiang rencana; t = { L, nf, typeName } */
export function soilFigure(so, pile, t) {
  const { L, nf, typeName } = t
  const fig = el("figure", "sf"), box = el("div", "hl-fig sf-box"), cap = el("figcaption", "sf-cap")
  fig.append(box, cap)
  let z = 0
  const lay = (so.layers || []).filter((l) => +l.h > 0).map((l) => { const a = z; z += +l.h; return { l, a, b: z } })
  if (!lay.length) { fig.hidden = true; return fig }
  const tip = pile && +pile.L > 0 ? (+pile.z0 || 0) + +pile.L : 0, deep = Math.max(z, tip * 1.04), k = H / deep
  const rest = `${so.name || "BH"}: ${lay.length} ${L("lapis", "layers")}, ${nf(z, 1)} m${tip ? `. ${L("Tiang", "Pile")} Ø${nf(pile.D, 0)} mm, L ${nf(pile.L, 1)} m` : ""}`
  const say = (i) => {
    if (i < 0) { cap.textContent = rest; return }
    const { l, a, b } = lay[i], n = l.N != null && l.N !== "" ? `, N ${l.N}` : l.qc != null && l.qc !== "" ? `, qc ${l.qc} MPa` : ""
    cap.textContent = `${typeName(l.type)}, ${nf(a, 1)}–${nf(b, 1)} m${n}`
  }
  say(-1)
  box.setAttribute("data-hairline", ""); box.setAttribute("role", "img"); box.tabIndex = 0
  box.setAttribute("aria-label", L("Penampang tanah titik acuan dan tiang rencana. ", "Soil section at the reference point with the design pile. ") + rest)
  HL.inject(document)
  const svg = HL.mk("svg", { viewBox: `0 0 ${VB[0]} ${VB[1]}`, "aria-hidden": "true" }, box)
  const cam = HL.Cam(45, 0.5, 1.92), zb = -deep * k
  HL.fit(cam, [[0, 0, 0], [W, 0, 0], [0, W, 0], [W, W, zb], [W, 0, zb], [0, W, zb]], VB[0] / 2 + 12, VB[1] / 2)
  const P = HL.proj(cam)
  // empat bidang yang terlihat: muka depan kiri & kanan, lalu dua bidang di dalam pojok yang dibuka. u berjalan sepanjang bidang.
  const FACES = [{ n: C0, p: (u, zz) => P(u, W, zz) }, { n: W - C0, p: (u, zz) => P(C0, W - u, zz) }, { n: W - C0, p: (u, zz) => P(C0 + u, C0, zz) }, { n: C0, p: (u, zz) => P(W, C0 - u, zz) }]
  const gs = lay.map(({ l, a, b }) => {
    const g = HL.mk("g", {}, svg), z0 = -a * k, z1 = -b * k, quads = []
    for (const f of FACES) { const q = [f.p(0, z0), f.p(f.n, z0), f.p(f.n, z1), f.p(0, z1)]; quads.push(q); HL.mk("path", { d: HL.poly(q), class: "sf-face" }, g) }
    // arsiran jenis tanah seperti pada gambar bor: lempung = garis putus mendatar, lanau = garis pendek selang-seling, pasir = titik, kerikil = lingkaran kecil
    let d = ""
    FACES.forEach((f, fi) => {
      let r = 0
      for (let zz = z0 - 3.2; zz > z1 + 1.6; zz -= l.type === "gravel" ? 6 : 4.4, r++) {
        const off = ((r + fi) % 2) * 3.4 + 2.4
        for (let u = off; u < f.n - 1.4; u += l.type === "clay" ? 8 : 6.8) {
          if (l.type === "clay") d += HL.seg(f.p(u, zz), f.p(Math.min(u + 5, f.n - 1), zz))
          else if (l.type === "silt") d += HL.seg(f.p(u, zz), f.p(Math.min(u + 2.2, f.n - 1), zz))
          else if (l.type === "gravel") { const c = f.p(u, zz); d += `M${HL.r2(c[0] - 2)} ${HL.r2(c[1])}a2 1.7 0 1 0 4 0a2 1.7 0 1 0-4 0` }
          else { const c = f.p(u, zz); d += `M${HL.r2(c[0])} ${HL.r2(c[1])}h0.01` }
        }
      }
    })
    HL.mk("path", { d, class: "nf sf-hatch" + (l.type === "sand" ? " sf-dots" : "") }, g)
    return { g, quads }
  })
  // muka tanah (bentuk L) dan pojok yang dibuka di dasar blok
  HL.mk("path", { d: HL.poly([P(0, 0, 0), P(W, 0, 0), P(W, C0, 0), P(C0, C0, 0), P(C0, W, 0), P(0, W, 0)]), class: "sil" }, svg)
  HL.mk("path", { d: HL.open([P(W, C0, -z * k), P(W, W, -z * k), P(C0, W, -z * k)]), class: "nf dash" }, svg)
  // muka air tanah
  const gw = +so.gwt
  if (gw > 0 && gw < z) { const zz = -gw * k; HL.mk("path", { d: FACES.map((f) => HL.seg(f.p(0, zz), f.p(f.n, zz))).join(""), class: "nf sf-gw" }, svg) }
  // tiang rencana di pojok terbuka: kepala z0 sampai ujung z0 + L
  if (tip) {
    const c = (C0 + W) / 2, rr = 3.6, ring = HL.circ(rr, 28).map((s) => ({ ...s, u: s.u + c, v: s.v + c })), za = -(+pile.z0 || 0) * k, zt = -tip * k
    HL.mk("path", { d: HL.poly(HL.hull([...HL.ringAt(P, ring, za), ...HL.ringAt(P, ring, zt)])), class: "hi" }, svg)
    HL.mk("path", { d: HL.poly(HL.ringAt(P, ring, za)), class: "hi" }, svg)
  }
  // kedalaman batas lapis di sisi kiri (label HTML supaya ukurannya tetap terbaca)
  let last = -99
  ;[0, ...lay.map((x) => x.b)].forEach((d, i, arr) => {
    const p = P(0, W, -d * k)
    if (p[1] - last < 22 && i < arr.length - 1) return
    last = p[1]
    const s = el("span", "sf-z", i === arr.length - 1 ? `${nf(d, d % 1 ? 1 : 0)} m` : nf(d, d % 1 ? 1 : 0)); s.style.left = (p[0] / VB[0]) * 100 + "%"; s.style.top = (p[1] / VB[1]) * 100 + "%"; box.append(s)
  })
  // menjawab penunjuk
  let on = -1
  const pick = (i) => { if (i === on) return; on = i; gs.forEach((x, j) => x.g.classList.toggle("on", j === i)); box.toggleAttribute("data-pick", i >= 0); say(i) }
  const inside = (p, q) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > p[1]) !== (q[j][1] > p[1]) && p[0] < ((q[j][0] - q[i][0]) * (p[1] - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c }
  const hit = (p) => gs.findIndex((x) => x.quads.some((q) => inside(p, q)))
  HL.pointer(box, { move: (p) => pick(hit(p)), down: (p) => pick(hit(p)), leave: () => pick(-1) })
  box.addEventListener("keydown", (e) => {
    const d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0
    if (!d) return
    e.preventDefault(); pick(Math.max(0, Math.min(lay.length - 1, on < 0 ? (d > 0 ? 0 : lay.length - 1) : on + d)))
  })
  box.addEventListener("blur", () => pick(-1))
  return fig
}
