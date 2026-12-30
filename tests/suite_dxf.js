// Kelompok uji ekspor DXF (js/desain/dxf.js): berkas dibaca lagi dengan pembaca kecil di sini, lalu ukuran masukan (mm) dicari pada lapisnya.
// Memakai masukan bawaan modul, bukan pekerjaan tersimpan; bahasa dan satuan dikembalikan, localStorage tidak disentuh.
import * as D from "../js/desain_ui.js"
import { lang, units, setUnits } from "../js/desain/core.js"
import { palette, PX } from "../js/desain/draw.js"
import { sv } from "../js/desain/ui.js"
import { pathSubs, strip, visible, dxfText, hasDxf, sheetsOf, dxfFrom } from "../js/desain/dxf.js"
import { projDefaults } from "../js/project.js"

// pasangan kode/nilai → tabel & entitas; bentuk tertutup diberi kotak batas (w, h)
function read(txt) {
  const l = txt.split("\r\n"), g = []; for (let i = 0; i + 1 < l.length; i += 2) g.push([Number(l[i]), l[i + 1]])
  const ents = [], layers = [], ltypes = [], styles = []; let sec = "", cur = null, open = 0, bad = l.length % 2 === 0 || g.some(([c]) => !Number.isInteger(c))
  for (let i = 0; i < g.length; i++) {
    const [c, v] = g[i]
    if (c === 0) {
      if (v === "SECTION") { sec = g[i + 1][1]; open++; cur = null; continue }
      if (v === "ENDSEC") { open--; sec = ""; cur = null; continue }
      if (sec === "ENTITIES") {
        if (v === "VERTEX") { cur = { t: v }; ents[ents.length - 1].v.push(cur) } else if (v === "SEQEND") cur = {}
        else { cur = { t: v, v: [] }; ents.push(cur) }
      } else { cur = { t: v }; if (v === "LAYER") layers.push(cur); if (v === "LTYPE") ltypes.push(cur); if (v === "STYLE") styles.push(cur) }
    } else if (cur) { if (cur[c] === undefined) cur[c] = v }
  }
  for (const e of ents) {
    const p = e.t === "LINE" ? [[+e[10], +e[20]], [+e[11], +e[21]]] : e.t === "SOLID" ? [[+e[10], +e[20]], [+e[11], +e[21]], [+e[12], +e[22]]] : e.v.map((q) => [+q[10], +q[20]])
    e.p = p; if (p.length) { const x = p.map((q) => q[0]), y = p.map((q) => q[1]); e.w = Math.max(...x) - Math.min(...x); e.h = Math.max(...y) - Math.min(...y) }
  }
  return { ok: !bad && open === 0 && g[g.length - 1][1] === "EOF", ents, layers: layers.map((x) => x[2]), ltypes: ltypes.map((x) => x[2]), styles: styles.map((x) => x[2]), acad: (g[g.findIndex(([, v]) => v === "$ACADVER") + 1] || [])[1], num: ents.every((e) => e.p.every((q) => q.every(Number.isFinite)) && (e.t !== "CIRCLE" || +e[40] > 0)) }
}
const near = (a, b, t = 0.05) => Math.abs(a - b) <= t

export async function run({ check }) {
  const truthy = (name, cond, msg) => check(name, cond ? [] : [msg || "gagal"])
  const lang0 = lang.cur, units0 = units.sys, S = D.designFrom({}), P = projDefaults()
  const out = (id, o = {}) => { const m = D.MODS.find((x) => x.id === id), st = { ...structuredClone(S.m[id]), ...o }, c = D.designCtx(S, P, S.cmb[id], st); c.rtsPins = null; return D.runMod(m, st, c) }
  const file = (id, o) => { const r = dxfFrom(out(id, o), "Uji"); return { ...r, ...read(r.text) } }
  // ada bentuk pada lapis lay dengan lebar w dan/atau tinggi h (mm)
  const has = (f, lay, w, h) => f.ents.some((e) => e[8] === lay && e.p.length > 1 && (w == null || near(e.w, w)) && (h == null || near(e.h, h)))
  const circ = (f, lay, dia) => f.ents.filter((e) => e.t === "CIRCLE" && e[8] === lay && near(+e[40] * 2, dia)).length
  const list = (f, lay) => f.ents.filter((e) => e[8] === lay).map((e) => (e.t === "CIRCLE" ? `Ø${e[40] * 2}` : `${e.w}×${e.h}`)).slice(0, 12).join(" ")
  try {
    lang.cur = "id"; setUnits("mt")

    // ---- fungsi dasar
    truthy("path: perintah relatif, H/V, dan Z", JSON.stringify(pathSubs("m10,10 h20 v5 H10 z")) === JSON.stringify([{ p: [[10, 10], [30, 10], [30, 15], [10, 15]], c: true }]), JSON.stringify(pathSubs("m10,10 h20 v5 H10 z")))
    const arc = pathSubs("M10,0 A10,10 0 0 1 0,10")[0].p
    truthy("path: busur seperempat lingkaran tetap di jari-jari 10 dan berakhir tepat", arc.every((p) => near(Math.hypot(p[0], p[1]), 10, 1e-6)) && arc[arc.length - 1][0] === 0 && arc[arc.length - 1][1] === 10, JSON.stringify(arc.slice(-2)))
    truthy("path: dua bagian menjadi dua garis terpisah", pathSubs("M0,0 L5,0 M0,5 L5,5").length === 2)
    truthy("batang selebar w: persegi panjang; siku 90° disambung runcing", JSON.stringify(strip([[0, 0], [10, 0]], 2).map((p) => p.map((v) => v + 0))) === JSON.stringify([[0, 1], [10, 1], [10, -1], [0, -1]]) && strip([[0, 0], [10, 0], [10, 10]], 2).some((p) => near(p[0], 11, 1e-9) && near(p[1], -1, 1e-9)))
    const box = { E: [[[4, -5], [6, -5]], [[6, -5], [6, 5]], [[6, 5], [4, 5]], [[4, 5], [4, -5]]], box: [4, -5, 6, 5], drawn: true }
    truthy("garis tersembunyi: bagian di balik bidang dibuang, sisanya utuh", JSON.stringify(visible([0, 0], [10, 0], [box]).map((r) => r.map((v) => Math.round(v * 1e6) / 1e6))) === "[[0,0.4],[0.6,1]]" && visible([4.5, 0], [5.5, 0], [box]).length === 0 && visible([0, 9], [10, 9], [box]).length === 1)
    truthy("teks: simbol umum jadi ASCII, Ø ° ± kode %%, huruf Yunani \\U+", dxfText("Ø16 × 2 · 30° ± 5 m³ — φ") === "%%c16 x 2 - 30%%d %%p 5 m3 - \\U+03C6", dxfText("Ø16 × 2 · 30° ± 5 m³ — φ"))
    truthy("teks: seluruhnya ASCII dan satu baris", /^[\x20-\x7e]*$/.test(dxfText("≥ ≤ “a”\n漢 😀 γ")))

    // ---- tiap modul: berkas sah, tanpa angka kosong, satuan & ketelitian kembali
    const S0 = {}, noDxf = []
    for (const m of D.MODS) {
      const o = out(m.id); if (!hasDxf(o)) { noDxf.push(m.id); truthy(`${m.id}: tanpa gambar berskala → berkas kosong`, dxfFrom(o).n === 0 && dxfFrom(o).text === ""); continue }
      const r = dxfFrom(o, "Uji"), f = { ...r, ...read(r.text) }; S0[m.id] = f
      const lay = new Set(f.ents.map((e) => e[8])), lt = new Set(f.ents.map((e) => e[6]).filter(Boolean))
      truthy(`${m.id}: DXF R12 utuh, semua lapis & jenis garis terdaftar`, f.ok && f.acad === "AC1009" && f.num && [...lay].every((x) => f.layers.includes(x)) && [...lt].every((x) => f.ltypes.includes(x)) && f.styles.includes("YMD"), `${f.ok} ${f.acad} ${f.num} ${[...lay].filter((x) => !f.layers.includes(x))} ${[...lt].filter((x) => !f.ltypes.includes(x))} ${f.styles}`)
      truthy(`${m.id}: jumlah lembar + yang dilewati = jumlah gambar`, f.n >= 1 && o.drawings.filter((d) => d.d3 || !sheetsOf(d).length).length === f.skip && f.ents.filter((e) => e[8] === "KOP" && e.t === "POLYLINE").length === f.n, `${f.n} ${f.skip}`)
      truthy(`${m.id}: berkas hanya ASCII tanpa NaN; gambar tidak menulis angka kosong`, /^[\x09\x0a\x0d\x20-\x7e]*$/.test(r.text) && !/NaN|Infinity|undefined/.test(r.text) && o.drawings.every((d) => d.d3 || !/NaN|undefined/.test(d.make("cad").outerHTML)))
    }
    truthy("hanya modul Angin yang tidak punya DXF", noDxf.join() === "angin", noDxf.join())
    truthy("ketelitian koordinat kembali ke 1 desimal", PX.d === 1)
    truthy("hasil kosong atau rusak tidak menampilkan tombol", !hasDxf(null) && !hasDxf({}) && !hasDxf({ drawings: [{ make: () => { throw new Error("x") } }] }) && PX.d === 1)

    // ---- ukuran 1:1 dalam milimeter
    const T = S.m.tiang, f1 = S0.tiang, cw = (T.nx - 1) * T.sx + 2 * T.ce, cl = (T.ny - 1) * T.sy + 2 * T.ce
    truthy("tiang: denah cap, Ø tiang, dan pedestal sesuai masukan", has(f1, "BETON", cw * 1000, cl * 1000) && has(f1, "BETON", T.cx * 1000, T.cy * 1000) && circ(f1, "TIANG", T.D) === T.nx * T.ny, `${cw} ${list(f1, "BETON")} | ${list(f1, "TIANG")}`)
    const G = S.m.sambungan, f2 = S0.sambungan
    truthy("sambungan: pelat dasar, pedestal, dan jarak angkur", has(f2, "BAJA", G.N, G.B) && has(f2, "BETON", G.N2, G.B2) && (() => { const c = f2.ents.filter((e) => e.t === "CIRCLE" && e[8] === "BAJA" && near(+e[40] * 2, G.da)).map((e) => +e[10]); return c.length === 4 && near(Math.max(...c) - Math.min(...c), G.N - 2 * G.ed) })(), list(f2, "BAJA"))
    const W = S.m.dinding, o3 = out("dinding"), f3 = S0.dinding
    const xs3 = f3.ents.filter((e) => e[8] === "BETON" && e.p.length > 1)
    truthy("dinding: tinggi total H = Hr + Df", W.type === "cant" && f3.ents.some((e) => e.t === "LINE" && e[8] === "UKURAN" && near(e.h, (W.Hr + W.Df) * 1000)), list(f3, "UKURAN") + xs3.length + o3.title)
    const Q = S.m.pipesup, f4 = S0.pipesup
    truthy("pipe support: jarak kolom S dan tinggi profil balok H150", f4.ents.some((e) => e.t === "LINE" && e[8] === "UKURAN" && near(e.w, Q.S * 1000)) && has(f4, "BAJA", null, 150), list(f4, "UKURAN"))
    const f5 = file("pipesup", { fdn: "pile" }), f5a = file("pipesup", { colSec: "P8S" })
    truthy("pipe support di atas tiang: kolom pipa & tiang tergambar selebar Ø219,1", f5.ents.some((e) => e[8] === "TIANG" && near(e.w, 219.1)) && has(f5, "BAJA", 219.1) && has(f5a, "BAJA", 219.1), list(f5, "TIANG") + " | " + list(f5a, "BAJA"))
    truthy("pipe support: kolom sumbu lemah digambar selebar sayap", (() => { const f = file("pipesup", { colSec: "WF200", colAxis: "y" }), g = file("pipesup", { colSec: "WF200", colAxis: "x" }); return has(f, "BAJA", 100) && has(g, "BAJA", 200) })())
    const Y = S.m.dinamis, f6 = S0.dinamis
    truthy("mesin: blok Bx × H", has(f6, "BETON", Y.Bx * 1000, Y.H * 1000), list(f6, "BETON"))
    const J = S.m.jalan, f7 = S0.jalan
    truthy("jalan: lebar perkerasan = lajur × lebar lajur", has(f7, "LAPIS", J.lanes * J.wl * 1000), list(f7, "LAPIS"))
    const f8 = S0.gedung, col = f8.ents.filter((e) => e[8] === "BETON" && near(e.w, 500) && near(e.h, 500)).length
    truthy("gedung: kolom 500 × 500 di denah, garis as putus-titik, tulangan di detail penampang", col >= 12 && f8.ents.some((e) => e[8] === "AS" && e[6]) && f8.ents.some((e) => e.t === "CIRCLE" && e[8] === "TULANGAN"), String(col))
    const f9 = file("tangki", { fdType: "deep" })
    truthy("tangki di atas pelat bertiang: Ø tiang dan nomor tiang P1", f9.ents.some((e) => e.t === "CIRCLE" && e[8] === "TIANG") && f9.ents.some((e) => e.t === "TEXT" && e[1] === "P1"))
    truthy("denah tidak memuat reaksi atau tekanan: yang ditulis ukuran, bukan hasil", !Object.values(S0).some((f) => f.ents.some((e) => e.t === "TEXT" && /ASD penentu|q maks|reaksi/.test(e[1]))), Object.entries(S0).filter(([, f]) => f.ents.some((e) => e.t === "TEXT" && /ASD penentu|q maks|reaksi/.test(e[1]))).map(([k]) => k).join())

    // ---- satu gambar buatan: posisi, arah y, garis tersembunyi, judul
    const dw = { cap: "Gambar 1: Uji", make: (m) => { const Pc = palette(m), s = sv("svg", { viewBox: "0 0 200 200" }); s.append(sv("rect", { width: 200, height: 200, fill: Pc.bg }), sv("line", { x1: 0, y1: 50, x2: 100, y2: 50, stroke: Pc.ink }), sv("rect", { x: 40, y: 40, width: 20, height: 40, fill: Pc.conc, stroke: Pc.concD }), sv("circle", { cx: 50, cy: 100, r: 5, fill: Pc.steel })); if (m === "cad") s.cad = { u: 50 }; return s } }
    const t1 = read(dxfFrom({ drawings: [dw] }).text), ln = t1.ents.filter((e) => e.t === "LINE" && e[8] === "GARIS"), re = t1.ents.find((e) => e[8] === "BETON"), ci = t1.ents.find((e) => e.t === "CIRCLE")
    truthy("50 px per meter → 1 px = 20 mm: garis terpotong 800 + 800, kotak 400 × 800, lingkaran r 100", ln.length === 2 && ln.every((e) => near(e.w, 800)) && near(re.w, 400) && near(re.h, 800) && near(+ci[40], 100), JSON.stringify(ln.map((e) => e.w)))
    truthy("sumbu y ke atas: lingkaran di bawah kotak, tepat 60 px × 20 mm dari puncaknya", near(Math.max(...re.p.map((q) => q[1])) - +ci[20], 1200) && near(+ci[10] - Math.min(...re.p.map((q) => q[0])), 200))
    truthy("kop: judul gambar & skala A3", t1.ents.some((e) => e.t === "TEXT" && e[1] === "Gambar 1: Uji") && t1.ents.some((e) => e.t === "TEXT" && /^Skala 1:\d+ \(A3\)/.test(e[1])))
    truthy("kop: nomor gambar tetap ada bila gambar punya judul lembar sendiri", ["Gambar 1: Uji", "Figure 1: Uji", "Gambar 1 — Uji"].every((cap) => read(dxfFrom({ drawings: [{ cap, make: (m) => { const s = dw.make(m); if (s.cad) s.cad.cap = "Denah"; return s } }] }).text).ents.some((e) => e.t === "TEXT" && /^(Gambar|Figure) 1(:| -) Denah$/.test(e[1]))))
    truthy("gambar tanpa penanda skala dilewati", (() => { const r = dxfFrom({ drawings: [{ cap: "x", make: () => sv("svg", {}) }] }); return r.n === 0 && r.skip === 1 && r.text === "" })())
    const two = dxfFrom({ chapters: [{ out: { drawings: [dw] } }, { out: { drawings: [dw, dw] } }] })
    truthy("laporan gabungan: tiap bab satu baris lembar", two.n === 3 && (() => { const k = read(two.text).ents.filter((e) => e[8] === "KOP" && e.t === "POLYLINE").map((e) => Math.max(...e.p.map((q) => q[1]))); return k[1] === k[2] && k[0] > k[1] })())

    // ---- bahasa Inggris
    lang.cur = "en"
    const en = read(dxfFrom(out("tiang"), "Test").text)
    truthy("bahasa Inggris: nama lapis dan kop ikut bahasa", en.layers.includes("CONCRETE") && en.layers.includes("PILES") && !en.layers.includes("BETON") && en.ents.some((e) => e.t === "TEXT" && /^Scale 1:/.test(e[1])) && en.ents.length === S0.tiang.ents.length, `${en.layers.join()} ${en.ents.length}/${S0.tiang.ents.length}`)
  } finally { lang.cur = lang0; setUnits(units0); PX.d = 1 }
}
