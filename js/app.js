// Kerangka app: menu (hash), bahasa Indonesia/Inggris, tema terang/gelap/otomatis, empat gaya tampilan
// (css/ymd.css), merek interaktif di kepala, pemasangan offline (service worker). Tiap alat dimuat saat dibuka.
import { glide } from "./fx.js"
import { toast as stackToast, soundOn, setSound, setSoundKey } from "./bencho.js"
import { mountCalBrand, CAL_BRAND } from "./brand_cal.js"
import { mountPalette, paletteTrigger } from "./cmdk.js"
import { ico } from "./icons.js"
const $ = (s) => document.querySelector(s)
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e }
setSoundKey("ymd.sound")                          // suara antarmuka bencho: kunci YMD-CAL (YMD-RTS memakai ymdrts.sound)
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
  desain: { id: "Desain Pondasi", en: "Foundation Design" }, tanah: { id: "Data Tanah", en: "Soil Data" }, gempa: { id: "Parameter Gempa", en: "Seismic Parameters" }, laporan: { id: "Laporan Proyek", en: "Project Report" }, rts: { id: "Code Finding, Rokan Technical Standard", en: "Code Finding, Rokan Technical Standard" },
  nHome: { id: "Beranda", en: "Home" }, nPenurunan: { id: "Penurunan", en: "Settlement" }, nAlur: { id: "Alur Migas", en: "Oil & Gas Flow" }, nDesain: { id: "Desain", en: "Design" },
  nTanah: { id: "Tanah", en: "Soil" }, nGempa: { id: "Gempa", en: "Seismic" }, nLaporan: { id: "Laporan", en: "Report" }, nRts: { id: "Code Finding", en: "Code Finding" },
  offlineOk: { id: "Siap offline", en: "Offline ready" }, newVer: { id: "Versi baru siap.", en: "A new version is ready." }, reload: { id: "Muat ulang", en: "Reload" },
  load: { id: "Memuat…", en: "Loading…" }, fail: { id: "Gagal memuat. Periksa sambungan lalu coba lagi.", en: "Could not load. Check the connection and try again." },
  themeTip: { id: "Ganti tema: otomatis, terang, gelap", en: "Change theme: auto, light, dark" },
  skinTip: { id: "Ganti gaya tampilan", en: "Change style" }, skinNow: { id: "Gaya tampilan: ", en: "Style: " },
  cmd: { id: "Cari…", en: "Search…" }, cmdAria: { id: "Palet perintah: cari halaman, modul & aksi", en: "Command palette: search pages, modules & actions" },
  cmdPh: { id: "Cari halaman, modul Desain, dokumen RTS, aksi…", en: "Search pages, design modules, RTS documents, actions…" }, cmdEmpty: { id: "Tidak ada yang cocok", en: "No matches" },
  gPages: { id: "Halaman", en: "Pages" }, gRts: { id: "Code Finding", en: "Code Finding" }, gAct: { id: "Aksi", en: "Actions" }, gRecent: { id: "Terakhir dipakai", en: "Recently used" }, gDocs: { id: "Dokumen RTS", en: "RTS documents" },
  gF: { id: "Desain: pondasi", en: "Design: foundations" }, gS: { id: "Desain: struktur", en: "Design: structures" }, gC: { id: "Desain: sipil", en: "Design: civil" },
  kNav: { id: "pilih", en: "move" }, kOpen: { id: "buka", en: "open" }, kClose: { id: "tutup", en: "close" }, now: { id: "aktif", en: "current" },
  aTheme: { id: "Tema", en: "Theme" }, aSkin: { id: "Gaya tampilan", en: "Style" }, aLang: { id: "Bahasa", en: "Language" }, aPrint: { id: "Cetak halaman ini", en: "Print this page" }, aSaves: { id: "Simpanan & paket proyek", en: "Saves & project pack" },
  aSound: { id: "Suara antarmuka", en: "Interface sounds" }, on: { id: "hidup", en: "on" }, off: { id: "mati", en: "off" },
  tAuto: { id: "otomatis", en: "auto" }, tLight: { id: "terang", en: "light" }, tDark: { id: "gelap", en: "dark" }, rtsAsk: { id: "Cari di RTS", en: "Search RTS" },
  disc: { id: "Alat bantu desain & pembanding; angka bawaan hanya contoh umum. Ikuti Design Basis dan kode yang berlaku.", en: "Design aid & cross-check; default values are general examples. Follow the Design Basis and governing codes." },
}
// Tombol "kalkulator" di Alur Migas: arahkan ke modul Desain yang sesuai (indeks tahap pada data/flow_*.json)
const FLOW_CALC = { 2: "dinamis", 4: "vessel", 5: "vessel", 6: "tangki", 7: "tangki", 8: "dinamis", 9: "dinamis", 11: "trafo" }
const FLOW_LABEL = { tangki: { id: "Desain Pondasi Tangki", en: "Tank Foundation Design" }, vessel: { id: "Desain Pondasi Vessel", en: "Vessel Foundation Design" },
  dinamis: { id: "Desain Pondasi Peralatan Dinamis", en: "Dynamic Equipment Foundation Design" }, trafo: { id: "Desain Pondasi Trafo", en: "Transformer Foundation Design" } }
// modul Desain untuk palet perintah: [id, ikon, grup, judul id, judul en, kata kunci]
const DMODS = [
  ["tiang", "pile", "gF", "Tiang Pipa Baja & Helical", "Steel Pipe & Helical Piles", "pile helical api rp 2geo tiang pancang"],
  ["tangki", "tank", "gF", "Pondasi Tangki (Wash / Surge)", "Tank Foundation (Wash / Surge)", "tank api 650 ringwall mat"],
  ["vessel", "vessel", "gF", "Pondasi Gas Boot, Separator & IA Receiver", "Gas Boot, Separator & IA Receiver Foundation", "vessel saddle octagon"],
  ["dinamis", "pump", "gF", "Pondasi Peralatan Dinamis", "Dynamic Equipment Foundation", "pompa kompresor pump compressor getaran vibration"],
  ["trafo", "trafo", "gF", "Pondasi Trafo (Statis)", "Transformer Foundation (Static)", "transformer trafo"],
  ["pole", "pole", "gF", "Pondasi Power Pole (Tiang & Guy)", "Power Pole Foundation (Pile & Guy)", "tiang listrik guy anchor"],
  ["pipesup", "pipesup", "gF", "Pipe Support (Stanchion & Goal Post)", "Pipe Support (Stanchion & Goal Post)", "pipa stanchion goal post"],
  ["gedung", "building", "gS", "Gedung Control Room / MCC", "Control Room / MCC Building", "building gedung mcc control room"],
  ["rangka", "frame", "gS", "Analisis Struktur Baja", "Steel Structure Analyzer", "frame portal baja steel aisc"],
  ["sambungan", "bolt", "gS", "Sambungan Baja", "Steel Connections", "baut las bolt weld connection"],
  ["angin", "wind", "gS", "Beban Angin", "Wind Loads", "angin wind asce 7"],
  ["galian", "earth", "gC", "Galian & Timbunan", "Cut & Fill Earthwork", "cut fill earthwork tanah volume"],
  ["dinding", "retwall", "gC", "Dinding Penahan Tanah", "Retaining Wall", "retaining wall dinding penahan talud kantilever gravitasi pasangan batu mononobe"],
  ["tanggul", "bund", "gC", "Tanggul Tangki", "Tank Bund (Dike)", "tanggul bund dike nfpa 30 tangki secondary containment tumpahan"],
  ["jalan", "road", "gC", "Jalan & Perkerasan", "Road & Pavement", "jalan road pavement perkerasan cbr"],
  ["drainase", "drain", "gC", "Drainase Permukaan", "Surface Drainage", "drainase saluran culvert manning"],
]
const PAGE_ICO = { home: "home", alur: "flow", tanah: "soil", gempa: "seismic", desain: "design", laporan: "report", rts: "book" }
const S = (k) => SHELL[k][lang]
const t = (s) => (lang === "en" ? (EN[s] ?? s) : s)

// ---------------------------------------------------------------- tema (ikon garis: otomatis = lingkaran setengah, terang = matahari, gelap = bulan)
const THEME_ICO = {
  auto: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 4v16a8 8 0 0 0 0-16z" fill="currentColor" stroke="none"/></svg>',
  light: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/></svg>',
  dark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/></svg>',
}
let theme = store.get("ymd.theme", "auto")                 // auto | light | dark
// gaya tampilan (token di css/ymd.css): beton = Beton & Jingga (bawaan), stone = Kertas & Tinta, poppy = Kalkir & Sepia, matcha = Matcha & Krem
const SKINS = { beton: ["Beton & Jingga", "Concrete & Orange"], stone: ["Kertas & Tinta", "Paper & Ink"], poppy: ["Kalkir & Sepia", "Tracing & Sepia"], matcha: ["Matcha & Krem", "Matcha & Cream"] }
const skinName = (k) => SKINS[k][lang === "en" ? 1 : 0]
// pilihan lama (dihapus Des 2026) pindah ke penggantinya; hanya dibaca, tidak ditulis ulang, karena kunci ini dipakai bersama YMD-RTS di alamat yang sama
const SKIN_OLD = { coral: "beton", onyx: "matcha" }
let skin = store.get("ymd.skin", "beton"); skin = SKIN_OLD[skin] || skin; if (!Object.hasOwn(SKINS, skin)) skin = "beton"
const SKIN_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="12" r="5.5"/><circle cx="15" cy="12" r="5.5" fill="currentColor"/></svg>'
const PAPER = { beton: ["#E0DEDA", "#292A2D"], stone: ["#FCFCFC", "#100F0E"], poppy: ["#EAEBE8", "#14110E"], matcha: ["#FFFFFF", "#1A1C14"] }      // warna bilah status = --head tiap tema (terang, gelap)
const dark = () => theme === "dark" || (theme === "auto" && matchMedia("(prefers-color-scheme: dark)").matches)
function applyTheme() {
  const de = document.documentElement
  de.dataset.theme = dark() ? "dark" : "light"
  if (skin === "stone") delete de.dataset.scheme; else de.dataset.scheme = skin
  const tb = $("#btnTheme"); tb.innerHTML = THEME_ICO[theme] || THEME_ICO.auto
  tb.title = S("themeTip"); tb.setAttribute("aria-label", S("themeTip") + " (" + theme + ")")
  const sb = $("#btnSkin"); sb.innerHTML = SKIN_ICO
  sb.title = S("skinTip"); sb.setAttribute("aria-label", S("skinTip") + " (" + skinName(skin) + ")")
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => { m.content = PAPER[skin][dark() ? 1 : 0] })
  setHH()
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
  const on = nav.querySelector(".on"), edge = () => { nav.dataset.edge = nav.scrollWidth - nav.clientWidth < 4 ? "" : (nav.scrollLeft > 4 ? "l" : "") + (nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 4 ? "r" : "") }
  if (on && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = on.offsetLeft - nav.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2     // ponsel: tab aktif selalu terlihat
  nav.onscroll = edge; edge()
  $("#btnLang").textContent = lang === "id" ? "ID" : "EN"
  $("#sub").textContent = S("sub")
  const ct = $(".cmd-trig"); if (ct) { ct.querySelector("span").textContent = S("cmd"); ct.setAttribute("aria-label", S("cmdAria")) }
  document.documentElement.lang = lang
}

async function route() {
  if (rawRoute()[0] === "penurunan") { location.replace("#/desain"); return }        // tab lama → penurunan kini di halaman modul Desain
  const my = ++token, r = current(), app = $("#app")
  try { if (self.speechSynthesis) speechSynthesis.cancel() } catch (e) { /* abaikan */ }
  drawNav(); applyTheme()
  document.title = (r === "home" ? CAL_BRAND : S(r) + ", " + CAL_BRAND)
  if (r !== "home") scrollTo(0, 0)
  app.textContent = ""
  if (r === "home") return home(app, my)
  { const sk = el("div", "pm-skel"); sk.setAttribute("role", "status"); sk.setAttribute("aria-label", S("load")); sk.append(el("i"), el("i"), el("i"), el("i", "pm-skb")); app.append(sk) }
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
$("#btnSkin").onclick = () => { const ks = Object.keys(SKINS); skin = ks[(ks.indexOf(skin) + 1) % ks.length]; store.set("ymd.skin", skin); route(); toast(S("skinNow") + skinName(skin)) }
addEventListener("hashchange", route)

// ---------------------------------------------------------------- palet perintah (⌘K / Ctrl+K atau tombol cari di kepala)
const go = (h) => { if (location.hash === h || (h === "#/" && !location.hash)) route(); else location.hash = h }
function cmdItems(q) {
  const out = []
  ROUTES.forEach((r) => out.push({ id: "p:" + r, group: S("gPages"), label: S(r), hint: r === current() ? S("now") : "", icon: ico(PAGE_ICO[r]), keys: S("n" + r[0].toUpperCase() + r.slice(1)), run: () => go("#/" + (r === "home" ? "" : r)) }))
  DMODS.forEach(([id, ic, g, li, le, kw]) => out.push({ id: "d:" + id, group: S(g), label: lang === "en" ? le : li, icon: ico(ic), keys: `${li} ${le} ${kw} desain design`, run: () => go("#/desain/" + id) }))
  ;[["cari", "search", "Cari pasal", "Search clauses"], ["param", "list", "Parameter kunci", "Key parameters"], ["cek", "check", "Kepatuhan", "Compliance"], ["pustaka", "book", "Pustaka dokumen", "Document library"]]
    .forEach(([id, ic, li, le]) => out.push({ id: "r:" + id, group: S("gRts"), label: `Code Finding: ${lang === "en" ? le : li}`, icon: ico(ic), keys: "rts rokan technical standard code finding", run: () => go("#/rts/" + id) }))
  ;[["auto", "tAuto"], ["light", "tLight"], ["dark", "tDark"]].forEach(([k, n]) => out.push({ id: "t:" + k, group: S("gAct"), label: `${S("aTheme")}: ${S(n)}`, hint: theme === k ? S("now") : "", icon: ico("sun"), keys: "theme tema mode", run: () => { theme = k; store.set("ymd.theme", theme); route() } }))
  Object.keys(SKINS).forEach((k) => out.push({ id: "s:" + k, group: S("gAct"), label: `${S("aSkin")}: ${skinName(k)}`, hint: skin === k ? S("now") : "", icon: ico("edit"), keys: "skin gaya style warna color", run: () => { skin = k; store.set("ymd.skin", skin); route() } }))
  ;[["id", "Bahasa Indonesia"], ["en", "English"]].forEach(([k, n]) => out.push({ id: "l:" + k, group: S("gAct"), label: `${S("aLang")}: ${n}`, hint: lang === k ? S("now") : "", icon: ico("info"), keys: "language bahasa", run: () => { lang = k; store.set("ymd.lang", lang); route() } }))
  ;[[true, "on"], [false, "off"]].forEach(([v, n]) => out.push({ id: "snd:" + n, group: S("gAct"), label: `${S("aSound")}: ${S(n)}`, hint: soundOn() === v ? S("now") : "", icon: ico("speaker"), keys: "sound suara bunyi audio sfx", run: () => { setSound(v); toast(`${S("aSound")}: ${S(n)}`) } }))
  out.push({ id: "a:saves", group: S("gAct"), label: S("aSaves"), icon: ico("save"), keys: "simpan save paket pack bandingkan compare cadangan backup pindah perangkat", run: () => import("./desain_ui.js").then((d) => d.openSaves(lang)) })
  out.push({ id: "a:print", group: S("gAct"), label: S("aPrint"), icon: ico("print"), keys: "print cetak pdf", run: () => setTimeout(() => print(), 60) })
  RDOCS.forEach((d) => out.push({ id: "doc:" + d.id, group: S("gDocs"), label: `${d.docNo}${d.title ? ", " + d.title : ""}`, hint: d.file ? "PDF" : "", icon: ico("book"), keys: `${d.fileName} rts dokumen document`, run: () => openRtsDoc(d) }))
  if (q) out.push({ id: "", group: S("gRts"), label: `${S("rtsAsk")}: “${q}”`, icon: ico("search"), always: true, run: () => {
    try { const o = JSON.parse(localStorage.getItem("ymd.rts.v1") || "{}") || {}; o.q = q; o.tab = "cari"; localStorage.setItem("ymd.rts.v1", JSON.stringify(o)) } catch (e) { /* tanpa penyimpanan */ }
    go("#/rts/cari")
  } })
  return out
}
// dokumen RTS di perangkat (dibaca saat palet dibuka): PDF asli langsung terbuka di penampil; tanpa PDF → tab RTS Cari tersaring ke dokumen itu
let RDOCS = []
async function loadRtsDocs() {
  const st = await import("./rts_store.js"), [docs, files] = await Promise.all([st.listDocs(), st.fileIds()])
  RDOCS = docs.map((d) => ({ id: d.id, docNo: d.docNo || d.fileName || "RTS", title: d.title || "", fileName: d.fileName || "", type: d.type, file: files.has(d.id) && d.type === "pdf" })).sort((a, b) => a.docNo.localeCompare(b.docNo))
}
async function openRtsDoc(d) {
  if (d.file) {
    const [st, vw] = await Promise.all([import("./rts_store.js"), import("./rts_viewer.js")]), f = await st.getFile(d.id).catch(() => null)
    if (f) return vw.openPdf({ blob: f.blob, name: f.name || d.fileName, type: f.type || "application/pdf", title: `${d.docNo}${d.title ? ", " + d.title : ""}`, page: 1 })
  }
  try { const o = JSON.parse(localStorage.getItem("ymd.rts.v1") || "{}") || {}; o.doc = d.id; o.tab = "cari"; localStorage.setItem("ymd.rts.v1", JSON.stringify(o)) } catch (e) { /* tanpa penyimpanan */ }
  go("#/rts/cari")
}
const cmdBtn = paletteTrigger(S("cmd"), S("cmdAria"))
$(".tools").prepend(cmdBtn)
mountPalette({ trigger: cmdBtn, items: cmdItems, recentKey: "ymd.cmd.recent", labels: () => ({ ph: S("cmdPh"), empty: S("cmdEmpty"), nav: S("kNav"), open: S("kOpen"), close: S("kClose"), recent: S("gRecent") }), onOpen: loadRtsDocs })
// tinggi kepala yang tetap menempel, untuk elemen lengket di bawahnya (di layar sempit baris merek ikut tergulung: top negatif)
function setHH() { const t = $(".top"); document.documentElement.style.setProperty("--hh", (t ? t.offsetHeight + (parseFloat(getComputedStyle(t).top) || 0) : 64) + "px") }
if (self.ResizeObserver) new ResizeObserver(setHH).observe($(".top")); else addEventListener("resize", setHH)
setHH()

// ---------------------------------------------------------------- offline (service worker)
// pemberitahuan bertumpuk (bencho Toast stack, js/bencho.js); dengan aksi = tetap sampai diketuk / ditutup
function toast(msg, action, fn) { stackToast(msg, action ? { action, onAction: fn, ms: 0, sound: null } : { ms: 4000 }) }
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

// merek interaktif di kepala (lambang tetes + kepala tiang, tulisan YMD-CAL), lalu halaman pertama
mountCalBrand($(".brand"))
route()
