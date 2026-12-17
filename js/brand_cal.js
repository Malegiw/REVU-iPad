// Merek YMD-CAL di kepala app: lambang + tulisan yang interaktif (vanilla JS). Gaya di css/brand_cal.css; warna dari token tema (--yc-*,
// --wm-*), jadi ikut keempat gaya tampilan. Satu keluarga dengan merek Code Finding (js/brand.js) di tab RTS.
//  · Lambang: motif ikon app — tetes minyak di atas kepala tiang, tiga tiang menembus lapisan tanah. Tetes mengikuti penunjuk (mouse/pena).
//  · Ketuk / klik / saat app dibuka: tetes jatuh ke kepala tiang, memipih lalu meresap; kepala tiang turun sedikit (penurunan), ujung tiang
//    menyala dan "bola tekanan" di bawahnya berdenyut (beban diteruskan ke tanah); tetes baru lalu terbentuk lagi di atas.
//  · Tulisan: "YMD-" huruf mono (huruf terangkat di dekat penunjuk) + "CAL" dengan kilau logam khas YMD-CAL yang mengikuti penunjuk, dan
//    garis ukur (dimension string, tanda tangan desain app) yang tergambar di bawahnya setelah tetes mendarat.
//  prefers-reduced-motion: tanpa animasi; lambang & tulisan langsung di keadaan akhir.
import { reduced } from "./fx.js"

export const CAL_BRAND = "YMD-CAL"
const NS = "http://www.w3.org/2000/svg"
const sv = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs || {}) e.setAttribute(k, attrs[k]); return e }
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e }
export const PILES = [21, 30.5, 40]           // x kiri tiap tiang (lebar 3)
const DROP = { x: 32, y: 15, land: 27.7 }     // posisi diam tetes & posisi saat dasarnya menyentuh kepala tiang (y = 36; dasar tetes = y + 8,32)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const lerp = (a, b, k) => a + (b - a) * k
let uid = 0

export function calEmblem() {
  const id = "yc" + ++uid
  const svg = sv("svg", { class: "yc-mark", viewBox: "0 0 64 64", "aria-hidden": "true", focusable: "false" })
  const defs = sv("defs")
  const tg = sv("linearGradient", { id: id + "t", x1: "0", y1: "0", x2: "1", y2: "1" }); tg.append(sv("stop", { offset: "0", class: "yc-t1" }), sv("stop", { offset: "1", class: "yc-t2" }))
  const dg = sv("linearGradient", { id: id + "d", x1: "0.2", y1: "0", x2: "0.8", y2: "1" }); dg.append(sv("stop", { offset: "0", class: "yc-d1" }), sv("stop", { offset: "1", class: "yc-d2" }))
  const clip = sv("clipPath", { id: id + "c" }); clip.append(sv("rect", { width: 64, height: 64, rx: 15 }))
  defs.append(tg, dg, clip); svg.append(defs)
  svg.append(sv("rect", { class: "yc-tile", width: 64, height: 64, rx: 15, fill: `url(#${id}t)` }))
  const body = sv("g", { "clip-path": `url(#${id}c)` })
  body.append(sv("rect", { class: "yc-soil", x: 0, y: 44, width: 64, height: 20 }), sv("line", { class: "yc-layer", x1: 0, y1: 53.5, x2: 64, y2: 53.5 }))
  const bulbs = sv("g", { class: "yc-bulbs" })
  PILES.forEach((x) => bulbs.append(sv("path", { class: "yc-bulb", d: `M${x - 3} 58 A4.5 4.5 0 0 0 ${x + 6} 58` })))
  body.append(bulbs)
  const found = sv("g", { class: "yc-found" })           // kepala tiang + tiang: turun bersama saat menerima beban
  PILES.forEach((x) => found.append(sv("rect", { class: "yc-pile", x, y: 43, width: 3, height: 15, rx: 1 }), sv("rect", { class: "yc-tip", x, y: 56, width: 3, height: 2.4, rx: 1 })))
  found.append(sv("rect", { class: "yc-cap", x: 15, y: 36, width: 34, height: 8, rx: 2 }))
  body.append(found, sv("line", { class: "yc-ground", x1: 4, y1: 44, x2: 60, y2: 44 }))
  const drop = sv("g", { class: "yc-drop" })
  drop.append(sv("path", { d: "M0 -9.5 C3.6 -4.6 7 -0.6 7 3.4 A7 7 0 0 1 -7 3.4 C-7 -0.6 -3.6 -4.6 0 -9.5 Z", fill: `url(#${id}d)` }), sv("ellipse", { class: "yc-glint", cx: -2.6, cy: 2.2, rx: 1.6, ry: 2.6, transform: "rotate(25 -2.6 2.2)" }))
  body.append(drop); svg.append(body)
  // posisi tetes (x, y), pipih (sx, sy, asal di dasar tetes), keburaman; penurunan kepala tiang (dy)
  const D = { x: DROP.x, y: DROP.y, sx: 1, sy: 1, o: 1, dy: 0 }
  const draw = () => {
    drop.setAttribute("transform", `translate(${D.x.toFixed(2)} ${D.y.toFixed(2)}) translate(0 8.32) scale(${D.sx.toFixed(3)} ${D.sy.toFixed(3)}) translate(0 -8.32) scale(0.8)`)
    drop.setAttribute("opacity", D.o.toFixed(3))
    found.setAttribute("transform", `translate(0 ${D.dy.toFixed(2)})`)
  }
  draw()
  return { svg, D, draw, ok: (on) => svg.classList.toggle("yc-ok", on) }
}

function wordmark() {
  const b = el("b", "yc-wm"); b.setAttribute("aria-hidden", "true")
  const ymd = el("span", "yc-ymd"); [..."YMD-"].forEach((c) => ymd.append(el("span", "yc-ch", c)))
  const calw = el("span", "yc-calw"), cal = el("span", "yc-cal", "CAL"), dim = el("i", "yc-dim")
  calw.append(cal, dim); b.append(ymd, calw)
  return b
}

// pasang di <a class="brand"> kepala app; <small> keterangan dipertahankan
export function mountCalBrand(a) {
  if (!a || a._yc) return
  a._yc = true
  const logo = a.querySelector(".logo"), bt = a.querySelector(".bt"), sub = bt && bt.querySelector("small")
  const E = calEmblem()
  logo.textContent = ""; logo.append(E.svg); logo.classList.add("yc-logo")
  const wm = wordmark(), cal = wm.querySelector(".yc-cal")
  if (bt) { bt.textContent = ""; bt.append(wm); if (sub) bt.append(sub) }
  a.classList.add("yc-brand"); a.setAttribute("aria-label", CAL_BRAND)
  const chars = [...wm.querySelectorAll(".yc-ch")]
  let busy = false, tx = DROP.x, raf = 0

  // penunjuk: tetes mengikuti x, kilau "CAL" mengikuti posisi, huruf "YMD-" di dekatnya terangkat
  const follow = () => { raf = 0; if (busy) return; E.D.x = lerp(E.D.x, tx, 0.25); E.draw(); if (Math.abs(E.D.x - tx) > 0.05) raf = requestAnimationFrame(follow) }
  a.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return
    const r = a.getBoundingClientRect(), kx = clamp((e.clientX - r.left) / r.width, 0, 1)
    cal.classList.add("yc-live"); cal.style.setProperty("--shine", (kx * 100).toFixed(1) + "%")
    if (reduced()) return
    tx = lerp(22, 42, kx); if (!raf) raf = requestAnimationFrame(follow)
    for (const c of chars) { const b = c.getBoundingClientRect(), d = Math.abs(e.clientX - (b.left + b.width / 2)); c.style.setProperty("--p", Math.max(0, 1 - d / 30).toFixed(3)) }
  })
  a.addEventListener("pointerleave", () => { cal.classList.remove("yc-live"); chars.forEach((c) => c.style.setProperty("--p", "0")); tx = DROP.x; if (!raf && !busy) raf = requestAnimationFrame(follow) })

  // tetes jatuh → mendarat → meresap; kepala tiang turun & kembali; tetes baru terbentuk
  function drop() {
    if (reduced()) { E.ok(true); wm.classList.add("yc-on"); return }
    if (busy) return
    busy = true; E.ok(false); wm.classList.remove("yc-on")
    const D = E.D, y0 = D.y, t0 = performance.now()
    const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1)
    const step = (now) => {
      const t = now - t0
      const fall = seg(t, 0, 320), squash = seg(t, 320, 440), settle = seg(t, 320, 520), back = seg(t, 900, 1300), grow = seg(t, 760, 1080)
      D.y = t < 320 ? lerp(y0, DROP.land, fall * fall) : t < 760 ? DROP.land : lerp(DROP.y - 4, DROP.y, 1 - Math.pow(1 - grow, 3))
      if (t < 760) { D.sy = 1 - 0.45 * squash; D.sx = 1 + 0.4 * squash; D.o = 1 - squash }
      else { D.sx = D.sy = 0.4 + 0.6 * grow; D.o = grow; D.x = lerp(D.x, DROP.x, 0.2) }
      D.dy = t < 900 ? 1.4 * (1 - Math.pow(1 - settle, 3)) : 1.4 * (1 - back)
      if (t >= 330 && !E.svg.classList.contains("yc-ok")) { E.ok(true); void wm.offsetWidth; wm.classList.add("yc-on") }
      E.draw()
      if (t < 1300) requestAnimationFrame(step); else { busy = false; D.sx = D.sy = D.o = 1; D.dy = 0; D.y = DROP.y; E.draw() }
    }
    requestAnimationFrame(step)
  }
  a.addEventListener("click", drop)
  a.drop = drop
  setTimeout(drop, 450)
  return a
}
