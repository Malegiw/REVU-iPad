// Kelompok uji figur Hairline (js/figure.js + js/vendor/hairline.mjs; YMD-RTS memakai berkas yang sama kecuali alamat lembar gayanya):
// pemasangan, label dua bahasa, peran ARIA, palet dari token, interaksi pointer, dan pembersihan figur yang lepas dari halaman.
// Elemen uji dibuang lagi; bahasa <html> dikembalikan. Tidak menyentuh localStorage.
import { figure, FIGURES, sweepFigures, liveFigures } from "../js/figure.js"

const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

export async function run({ check }) {
  const truthy = (name, cond, msg) => check(name, cond ? [] : [msg || "gagal"])
  const stage = document.createElement("div")
  // token tema contoh (halaman uji tidak memuat lembar token aplikasi)
  stage.style.cssText = "position:fixed;left:0;top:0;width:320px;opacity:0;pointer-events:none;--color-paper:#faf8f4;--color-ink:#24211d"
  document.body.append(stage)
  const langWas = document.documentElement.lang
  // lembar gaya figur (halaman uji tidak memuatnya), dibuang lagi di akhir
  const css = document.createElement("link"); css.rel = "stylesheet"; css.href = "../css/ymd.css"
  await new Promise((r) => { css.onload = css.onerror = r; document.head.append(css) })
  try {
    truthy("tiga figur tersedia: loupe, riffle, terrain", ["loupe", "riffle", "terrain"].every((k) => typeof FIGURES[k]?.make === "function"))

    for (const k of ["loupe", "riffle", "terrain"]) {
      const f = figure(k, "uji"); stage.append(f); await frame()
      const svg = f.querySelector("svg")
      truthy(`${k}: kelas hl-fig + kelas tambahan, data-hairline=${k}`, f.classList.contains("hl-fig") && f.classList.contains("uji") && f.dataset.hairline === k, f.outerHTML.slice(0, 120))
      truthy(`${k}: menggambar SVG viewBox 400×320 berisi garis`, svg && svg.getAttribute("viewBox") === "0 0 400 320" && svg.querySelectorAll("*").length > 10, svg ? String(svg.querySelectorAll("*").length) : "tanpa svg")
      truthy(`${k}: rasio 5:4 dari lebar wadah`, Math.abs(f.getBoundingClientRect().height - 256) < 2, String(f.getBoundingClientRect().height))
      truthy(`${k}: berlabel (aria-label) dan perannya benar`, (f.getAttribute("aria-label") || "").length > 20 && f.getAttribute("role") === (k === "riffle" ? "group" : "img"), f.getAttribute("role"))
      f.remove()
    }

    // label mengikuti bahasa <html>
    document.documentElement.lang = "en"
    const en = figure("loupe"); stage.append(en)
    document.documentElement.lang = "id"
    const id = figure("loupe"); stage.append(id)
    truthy("label figur dua bahasa (EN/ID)", /^A loupe/.test(en.getAttribute("aria-label")) && /^Kaca pembesar/.test(id.getAttribute("aria-label")), en.getAttribute("aria-label") + " | " + id.getAttribute("aria-label"))

    // palet dari token: --hairline-* terdefinisi di .hl-fig (css/ymd.css), garis yang menyala = warna teks
    const cs = getComputedStyle(id)
    truthy("palet figur dari token tema (--hairline-plate / -hi / -edge)", cs.getPropertyValue("--hairline-plate").trim() !== "" && cs.getPropertyValue("--hairline-hi").trim() === "currentColor" && /color-mix/.test(cs.getPropertyValue("--hairline-edge")), cs.getPropertyValue("--hairline-plate"))

    // riffle bisa difokus dan menjawab tombol panah
    const rf = figure("riffle"); stage.append(rf); await frame()
    let reads = 0
    const live = rf.querySelector("[data-hairline-live]")
    truthy("riffle: bisa difokus (tabindex 0) dengan wilayah aria-live", rf.tabIndex === 0 && live && live.getAttribute("aria-live") === "polite")
    rf.focus(); const before = live?.textContent
    rf.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); await wait(30)
    reads = live?.textContent !== before ? 1 : 0
    truthy("riffle: tombol panah memindah berkas (bacaan berubah)", reads === 1, `${before} → ${live?.textContent}`)

    // nama tak dikenal → div kosong tanpa figur
    const none = figure("tidak-ada")
    truthy("nama figur tak dikenal: div kosong, tanpa svg", none.classList.contains("hl-fig") && !none.querySelector("svg") && !none.dataset.hairline)

    // pembersihan: figur yang sudah lepas dari halaman dihancurkan pada pemasangan berikutnya
    const n0 = liveFigures()
    stage.replaceChildren(); sweepFigures()
    truthy("figur yang lepas dari halaman dibereskan (sweepFigures)", liveFigures() === 0 && n0 > 0, `${n0} → ${liveFigures()}`)
    truthy("figur yang dibereskan melepas svg-nya", !en.querySelector("svg") && !en.hasAttribute("data-hairline"))
  } finally {
    document.documentElement.lang = langWas
    stage.remove(); sweepFigures(); css.remove()
  }
}
