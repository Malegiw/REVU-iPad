// Kelompok uji merek YMD-CAL: lambang interaktif di kepala app (js/brand_cal.js) dan merek Code Finding di tab RTS (js/brand.js).
import { soilFigure } from "../js/figure_soil.js"
import { setLabel } from "../js/icons.js"
import { calEmblem, mountCalBrand, CAL_BRAND, PILES } from "../js/brand_cal.js"
import { palette } from "../js/desain/draw.js"
import { emblem, mountBrand, BRAND, LINES } from "../js/brand.js"

export async function run({ check }) {
  const truthy = (name, cond, msg) => check(name, cond ? [] : [msg || "gagal"])
  // lambang YMD-CAL: tetes, kepala tiang, tiga tiang dengan ujung & bola tekanan
  const E = calEmblem()
  truthy("lambang YMD-CAL: tetes, kepala tiang, tiang + ujung + bola tekanan per tiang", !!E.svg.querySelector(".yc-drop") && !!E.svg.querySelector(".yc-cap") && E.svg.querySelectorAll(".yc-pile").length === PILES.length && E.svg.querySelectorAll(".yc-tip").length === PILES.length && E.svg.querySelectorAll(".yc-bulb").length === PILES.length)
  E.D.x = 25; E.D.y = 20; E.D.dy = 1.4; E.draw()
  truthy("lambang YMD-CAL: tetes pindah ke (x, y), kepala tiang turun (penurunan)", /^translate\(25\.00 20\.00\)/.test(E.svg.querySelector(".yc-drop").getAttribute("transform")) && E.svg.querySelector(".yc-found").getAttribute("transform") === "translate(0 1.40)")
  E.ok(true)
  truthy("lambang YMD-CAL: ok(true) menandai beban diteruskan ke tanah", E.svg.classList.contains("yc-ok"))
  // pasang di kepala: tulisan YMD- (mono, per huruf) + CAL (kilau logam) + garis ukur, keterangan tetap
  const a = document.createElement("a"); a.className = "brand"; a.innerHTML = '<span class="logo"><img alt=""></span><span class="bt"><b class="wm">YMD-CAL</b><small id="subUjiCal">sub</small></span>'
  mountCalBrand(a)
  const wm = a.querySelector(".yc-wm")
  truthy("merek YMD-CAL: lambang SVG, tulisan YMD-CAL, garis ukur, keterangan & label aksesibel", !a.querySelector("img") && !!a.querySelector("svg.yc-mark") && wm.textContent === "YMD-CAL" && a.querySelectorAll(".yc-ch").length === 4 && !!a.querySelector(".yc-dim") && !!a.querySelector("#subUjiCal") && a.getAttribute("aria-label") === CAL_BRAND && CAL_BRAND === "YMD-CAL")
  // Code Finding di tab RTS: blok merek yang sama dengan app YMD-RTS
  const cf = document.createElement("div"); cf.className = "brand cf-hero"; cf.innerHTML = '<span class="logo"></span><span class="bt"><b></b><small>RTS</small></span>'
  mountBrand(cf)
  truthy("Code Finding di tab RTS: lambang baris kode + lensa, tulisan Code Finding by YMD", BRAND === "Code Finding" && cf.querySelectorAll(".cf-lines rect").length === LINES.length && cf.querySelector(".cf-wm").textContent === "CodeFindingby YMD" && cf.getAttribute("aria-label") === "Code Finding by YMD" && !!emblem().svg)
  // figur beranda: penampang tanah dari data proyek, kedalaman sesuai skala
  const t = { L: (id) => id, nf: (x, d) => Number(x).toFixed(d), typeName: (k) => k }
  const so = { name: "BH-9", gwt: 2, layers: [{ h: 5, type: "clay", N: 4 }, { h: 15, type: "sand", N: 30 }] }
  const f = soilFigure(so, { D: 400, L: 12, z0: 1 }, t), bx = f.querySelector(".sf-box")
  const ys = [...f.querySelectorAll(".sf-z")].map((n) => parseFloat(n.style.top))
  truthy("penampang tanah: satu kelompok per lapis, keterangan & label kedalaman", f.querySelectorAll("svg > g").length === 2 && f.querySelector(".sf-cap").textContent === "BH-9: 2 lapis, 20.0 m. Tiang Ø400 mm, L 12.0 m" && [...f.querySelectorAll(".sf-z")].map((n) => n.textContent).join() === "0,5,20 m")
  truthy("penampang tanah: jarak label = tebal lapis (5 m : 15 m)", Math.abs((ys[2] - ys[1]) / (ys[1] - ys[0]) - 3) < 1e-3, String(ys))
  bx.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })); bx.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }))
  truthy("penampang tanah: panah bawah → data lapis ke-2", f.querySelector(".sf-cap").textContent === "sand, 5.0–20.0 m, N 30" && f.querySelectorAll("g.on").length === 1)
  truthy("penampang tanah: tanpa lapisan → disembunyikan", soilFigure({ layers: [] }, null, t).hidden)
  const lb = setLabel(document.createElement("button"), "📋 Tempel dari Excel")
  truthy("label tombol: simbol di depan → ikon, teks tetap", !!lb.querySelector("svg.ico") && lb.textContent === "Tempel dari Excel" && setLabel(document.createElement("i"), "Biasa").innerHTML === "Biasa")
  // gaya tampilan: latar gambar = warna kartu gaya itu di css/ymd.css (terang & gelap), jadi gambar menyatu dengan kartunya
  const de = document.documentElement, bak = [de.dataset.scheme, de.dataset.theme], css = await (await fetch("../css/ymd.css")).text()
  const cx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })
  const px = (c) => { cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); return [...cx.getImageData(0, 0, 1, 1).data].slice(0, 3) }
  for (const sk of ["beton", "stone", "poppy", "matcha"]) {
    const dif = []
    for (const th of ["light", "dark"]) {
      const sel = ":root" + (sk === "stone" ? "" : `[data-scheme="${sk}"]`) + (th === "dark" ? '[data-theme="dark"]' : "") + " {\n  --page:", at = css.indexOf(sel) >= 0 ? css.indexOf(sel) : css.indexOf(sel.replace("  --page:", ""))
      const want = (css.slice(at).match(/--card: (oklch\([^)]*\))/) || [])[1]
      de.dataset.scheme = sk; de.dataset.theme = th
      const got = palette().bg; if (at < 0 || !want || px(got).some((v, i) => Math.abs(v - px(want)[i]) > 1)) dif.push(`${th}: gambar ${got} ≠ CSS ${want}`)
    }
    check(`gaya ${sk}: latar gambar sama dengan warna kartu`, dif)
  }
  ;["scheme", "theme"].forEach((k, i) => { if (bak[i] === undefined) delete de.dataset[k]; else de.dataset[k] = bak[i] })
}
