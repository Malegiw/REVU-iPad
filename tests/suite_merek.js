// Kelompok uji merek YMD-CAL: lambang interaktif di kepala app (js/brand_cal.js) dan merek Code Finding di tab RTS (js/brand.js).
import { calEmblem, mountCalBrand, CAL_BRAND, PILES } from "../js/brand_cal.js"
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
}
