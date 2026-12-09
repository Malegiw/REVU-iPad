// Kerangka app: menu (hash), bahasa Indonesia/Inggris, tema terang/gelap/otomatis, gaya tampilan (Stone & Ink / Raven & Poppy), pemasangan offline (service worker). Tiap alat dimuat saat dibuka.
import { glide } from "./fx.js"
const $ = (s) => document.querySelector(s)
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e }
const store = {
  get(k, d) { try { return localStorage.getItem(k) ?? d } catch (e) { return d } },
  set(k, v) { try { localStorage.setItem(k, v) } catch (e) { /* tanpa penyimpanan */ } },
}

// ---------------------------------------------------------------- bahasa
let lang = store.get("ymd.lang", (navigator.language || "id").startsWith("en") ? "en" : "id")
const EN = {}                                   // terjemahan antarmuka lama (alat baru memakai L(id, en) langsung di kode)
const SHELL = {
  sub: { id: "Desain pondasi & sipil migas, offline", en: "O&G foundation & civil design, offline" },
  home: { id: "Beranda", en: "Home" }, penurunan: { id: "Penurunan Pondasi", en: "Foundation Settlement" }, alur: { id: "Alur Produksi Migas", en: "Oil & Gas Production Flow" },
  desain: { id: "Desain Pondasi", en: "Foundation Design" }, tanah: { id: "Data Tanah", en: "Soil Data" }, gempa: { id: "Parameter Gempa", en: "Seismic Parameters" }, laporan: { id: "Laporan Proyek", en: "Project Report" }, rts: { id: "RTS · Rokan Technical Standard", en: "RTS · Rokan Technical Standard" },
  nHome: { id: "Beranda", en: "Home" }, nPenurunan: { id: "Penurunan", en: "Settlement" }, nAlur: { id: "Alur Migas", en: "Oil & Gas Flow" }, nDesain: { id: "Desain", en: "Design" },
  nTanah: { id: "Tanah", en: "Soil" }, nGempa: { id: "Gempa", en: "Seismic" }, nLaporan: { id: "Laporan", en: "Report" }, nRts: { id: "RTS", en: "RTS" },
  offlineOk: { id: "Siap offline", en: "Offline ready" }, newVer: { id: "Versi baru siap.", en: "A new version is ready." }, reload: { id: "Muat ulang", en: "Reload" },
  load: { id: "Memuat…", en: "Loading…" }, fail: { id: "Gagal memuat. Periksa sambungan lalu coba lagi.", en: "Could not load. Check the connection and try again." },
  themeTip: { id: "Tema: otomatis / terang / gelap", en: "Theme: auto / light / dark" },
  skinTip: { id: "Gaya tampilan: Stone & Ink / Raven & Poppy", en: "Style: Stone & Ink / Raven & Poppy" }, skinNow: { id: "Gaya tampilan: ", en: "Style: " },
  disc: { id: "Alat bantu desain & pembanding; angka bawaan hanya contoh umum. Ikuti Design Basis dan kode yang berlaku.", en: "Design aid & cross-check; default values are general examples. Follow the Design Basis and governing codes." },
}
// Tombol "kalkulator" di Alur Migas: arahkan ke modul Desain yang sesuai (indeks tahap pada data/flow_*.json)
const FLOW_CALC = { 2: "dinamis", 4: "vessel", 5: "vessel", 6: "tangki", 7: "tangki", 8: "dinamis", 9: "dinamis", 11: "trafo" }
const FLOW_LABEL = { tangki: { id: "Desain Pondasi Tangki", en: "Tank Foundation Design" }, vessel: { id: "Desain Pondasi Vessel", en: "Vessel Foundation Design" },
  dinamis: { id: "Desain Pondasi Peralatan Dinamis", en: "Dynamic Equipment Foundation Design" }, trafo: { id: "Desain Pondasi Trafo", en: "Transformer Foundation Design" } }
const S = (k) => SHELL[k][lang]
const t = (s) => (lang === "en" ? (EN[s] ?? s) : s)

// ---------------------------------------------------------------- tema (ikon garis: otomatis = lingkaran setengah, terang = matahari, gelap = bulan)
const THEME_ICO = {
  auto: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 4v16a8 8 0 0 0 0-16z" fill="currentColor" stroke="none"/></svg>',
  light: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/></svg>',
  dark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/></svg>',
}
let theme = store.get("ymd.theme", "auto")                 // auto | light | dark
// gaya tampilan (dua tema warna + huruf): stone = Stone & Ink, poppy = Raven & Poppy (Helvetica, raven / biru bedak / merah poppy)
const SKIN_NAME = { stone: "Stone & Ink", poppy: "Raven & Poppy" }
let skin = store.get("ymd.skin", "stone"); if (!SKIN_NAME[skin]) skin = "stone"
const SKIN_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="12" r="5.5"/><circle cx="15" cy="12" r="5.5" fill="currentColor"/></svg>'
const PAPER = { stone: ["#FAF9F6", "#161311"], poppy: ["#E4F0F9", "#0B0707"] }      // warna bilah status = kertas tiap tema (terang, gelap)
const dark = () => theme === "dark" || (theme === "auto" && matchMedia("(prefers-color-scheme: dark)").matches)
function applyTheme() {
  const de = document.documentElement
  de.dataset.theme = dark() ? "dark" : "light"
  if (skin === "stone") delete de.dataset.scheme; else de.dataset.scheme = skin
  const tb = $("#btnTheme"); tb.innerHTML = THEME_ICO[theme] || THEME_ICO.auto
  tb.title = S("themeTip"); tb.setAttribute("aria-label", S("themeTip") + " (" + theme + ")")
  const sb = $("#btnSkin"); sb.innerHTML = SKIN_ICO
  sb.title = S("skinTip"); sb.setAttribute("aria-label", S("skinTip") + " (" + SKIN_NAME[skin] + ")")
  const logo = $(".logo img"); if (logo) logo.src = skin === "poppy" ? "icons/logo-poppy.svg" : "icons/logo.svg"
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => { m.content = PAPER[skin][dark() ? 1 : 0] })
}
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (theme === "auto") { applyTheme(); route() } })

// ---------------------------------------------------------------- rute
const ROUTES = ["home", "alur", "tanah", "gempa", "desain", "laporan", "rts"]          // penurunan: langkah terakhir di halaman modul Desain
const PAGES = { tanah: ["./tanah_ui.js", "mountTanah"], gempa: ["./gempa_ui.js", "mountGempa"], laporan: ["./laporan_ui.js", "mountLaporan"], rts: ["./rts_ui.js", "mountRts"] }
const rawRoute = () => (location.hash.replace(/^#\/?/, "") || "home").split("/")
const current = () => { const r = rawRoute()[0]; return ROUTES.includes(r) ? r : "home" }
const subRoute = () => rawRoute()[1] || ""
let token = 0

function drawNav() {
  const nav = $("#nav"); nav.textContent = ""
  ROUTES.forEach((r) => { const a = el("a", current() === r ? "on" : "", S("n" + r[0].toUpperCase() + r.slice(1))); a.title = S(r); a.href = "#/" + (r === "home" ? "" : r); nav.append(a) })
  glide(nav, "nav")
  $("#btnLang").textContent = lang === "id" ? "ID" : "EN"
  $("#sub").textContent = S("sub")
  document.documentElement.lang = lang
}

async function route() {
  if (rawRoute()[0] === "penurunan") { location.replace("#/desain"); return }        // tab lama → penurunan kini di halaman modul Desain
  const my = ++token, r = current(), app = $("#app")
  try { if (self.speechSynthesis) speechSynthesis.cancel() } catch (e) { /* abaikan */ }
  drawNav(); applyTheme()
  document.title = (r === "home" ? "YMD-CAL" : S(r) + " · YMD-CAL")
  if (r !== "home") scrollTo(0, 0)
  app.textContent = ""
  if (r === "home") return home(app, my)
  app.append(el("p", "hint", S("load")))
  try {
    if (r === "desain") {
      const mod = await import("./desain_ui.js")
      if (my !== token) return
      app.textContent = ""
      const box = el("div")
      app.append(box)
      mod.mountDesain(box, { t, lang }, subRoute())
    } else if (PAGES[r]) {
      const [file, fn] = PAGES[r]
      const mod = await import(file)
      if (my !== token) return
      app.textContent = ""
      const box = el("div")
      app.append(box, el("p", "cap", S("disc")))
      mod[fn](box, { t, lang })
    } else if (r === "alur") {
      const data = await (await fetch(`data/flow_${lang}_${dark() ? "dark" : "cloud"}.json`)).json()
      const mod = await import("./flow.js")
      if (my !== token) return
      app.textContent = ""
      const wrap = el("div"); wrap.innerHTML = '<div class="ymd-flow"><div class="ymd-flow-root"></div></div>'
      app.append(wrap)
      data.stages.forEach((st, i) => {
        st.calc = (st.calc || []).filter((c) => c.page !== "fondasi" && c.page !== "penurunan")      // penurunan ada di akhir modul Desain
        if (FLOW_CALC[i]) st.calc.unshift({ label: FLOW_LABEL[FLOW_CALC[i]][lang], page: "desain/" + FLOW_CALC[i] })
      })
      data.lang = lang
      mod.mountFlow(wrap, data, (k, v) => { if (k === "goto" && ROUTES.includes(String(v).split("/")[0])) location.hash = "#/" + v })
    }
  } catch (e) {
    if (my === token) { app.textContent = ""; app.append(el("div", "err", S("fail") + " (" + e.message + ")")) }
  }
}

async function home(app, my) {
  try {
    const mod = await import("./home.js")
    if (my !== token) return
    app.textContent = ""
    mod.mountHome(app, { lang, dark: dark() })
  } catch (e) { if (my === token) { app.textContent = ""; app.append(el("div", "err", S("fail") + " (" + e.message + ")")) } }
}

// ---------------------------------------------------------------- tombol
$("#btnLang").onclick = () => { lang = lang === "id" ? "en" : "id"; store.set("ymd.lang", lang); route() }
$("#btnTheme").onclick = () => { theme = { auto: "light", light: "dark", dark: "auto" }[theme]; store.set("ymd.theme", theme); route() }
$("#btnSkin").onclick = () => { skin = skin === "stone" ? "poppy" : "stone"; store.set("ymd.skin", skin); route(); toast(S("skinNow") + SKIN_NAME[skin]) }
addEventListener("hashchange", route)
const setHH = () => document.documentElement.style.setProperty("--hh", ($(".top") ? $(".top").offsetHeight : 64) + "px")
if (self.ResizeObserver) new ResizeObserver(setHH).observe($(".top")); else addEventListener("resize", setHH)
setHH()

// ---------------------------------------------------------------- offline (service worker)
function toast(msg, action, fn) {
  const tt = $("#toast"); tt.textContent = msg; tt.hidden = false
  if (action) { const b = el("button", null, action); b.onclick = fn; tt.append(b) } else setTimeout(() => { tt.hidden = true }, 4000)
}
if ("serviceWorker" in navigator && location.search.includes("nosw")) {         // pengembangan: ?nosw mematikan penyimpanan offline dan menghapus yang lama
  navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister()))
  if (self.caches) caches.keys().then((ks) => ks.forEach((k) => caches.delete(k)))
} else if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  navigator.serviceWorker.register("sw.js").then((reg) => {
    const ready = () => { const c = $("#offline"); c.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>'; c.append(S("offlineOk")); c.hidden = false }
    navigator.serviceWorker.ready.then(ready)
    reg.addEventListener("updatefound", () => {
      const w = reg.installing
      w && w.addEventListener("statechange", () => {
        if (w.state === "installed" && navigator.serviceWorker.controller) {
          toast(S("newVer"), S("reload"), () => { navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true }); w.postMessage({ type: "skip" }) })
        }
      })
    })
  }).catch(() => { /* tanpa service worker: app tetap jalan saat online */ })
}

route()
