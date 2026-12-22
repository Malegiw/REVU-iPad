// Tab "RTS" (Rokan Technical Standard): pustaka dokumen standar di perangkat, pencarian bebas Indonesia/Inggris dengan sorotan & nilai teknis,
// parameter kunci desain (mutu beton, selimut, tulangan, grout, baut angkur, galvanis, pemadatan …) yang bisa ditetapkan dari pasal RTS,
// dan cek kepatuhan masukan modul Desain terhadap nilai RTS tersebut. Mesin: js/rts.js; penyimpanan & impor: js/rts_store.js.
// Tata letak: ringkasan bento (dokumen, parameter, saran, kepatuhan) → tab bersegmen Cari · Parameter · Kepatuhan · Pustaka (satu bagian tampil
// sekaligus) → panel geser bawah untuk pasal lengkap & detail parameter. Pintasan: "/" atau ⌘K = cari, ↑/↓ = pindah hasil, Esc = tutup/hapus.
// Interaksi mikro (pola bencho.dev): jelly tabs, rolling counter, edge light, inline confirm + urungkan, copy field, upload dropzone (seret berkas),
// progress ticks (satu garis per parameter), shimmer text saat memuat.
// Pembagian pustaka: Disiplin (Civil, …) → Jenis dokumen (Specification / Procedure / Lainnya). Dua baris pilihan di bawah tab menyaring Cari, Parameter, dan
// Pustaka. Disiplin & jenis dikenali otomatis dari nomor dokumen (CIV / CI, SP / PRC), judul, atau nama berkas dan bisa diatur manual (Ubah judul / jenis).
// Disiplin baru ditambah pengguna di Pustaka → Disiplin (nama + kode pada nomor dokumen). Daftar bawaan: DISCS dan CATS di js/rts.js.
import { L, lang, nf } from "./desain/core.js"
import { el, sv, exportBar, reveal } from "./desain/ui.js"
import { projLoad } from "./project.js"
import { initUnits, footer } from "./pj_ui.js"
import { ico } from "./icons.js"
import { reduced, roll, jelly } from "./fx.js"
import { buildIndex, search, findParam, PARAMS, PARAM_GROUPS, extractValues, parseQuery, termSpans, pinNumber, fold, isBoilerplate, detectDocMeta, CATS, CAT_OTHER, catLab, detectCategory, DISC_OTHER, discLab, detectDiscipline, normDiscCodes, discSlug } from "./rts.js"
import * as store from "./rts_store.js"
import { openPdf, shareFile } from "./rts_viewer.js"
import { toast as stackToast, armSlide, storageMeter, stackedBars, play } from "./bencho.js"
import { mountBrand } from "./brand.js"
import { figure } from "./figure.js"

const KEY = "ymd.rts.v1"
const APPN = "YMD-CAL"                                             // nama app di paket sinkron
const DEF = () => ({ pins: {}, recent: [], q: "", doc: "", tab: "cari", pf: "all", view: "rel", cat: "all", disc: "all" })
const loadSt = () => { try { const o = JSON.parse(localStorage.getItem(KEY) || "null"); return { ...DEF(), ...(o || {}) } } catch (e) { return DEF() } }
const saveSt = (S) => { try { localStorage.setItem(KEY, JSON.stringify(S)) } catch (e) { /* tanpa penyimpanan */ } }
export const rtsPins = () => loadSt().pins

let DOCS = null                // cache selama app terbuka
const IXS = new Map()          // indeks pencarian per jenis dokumen ("all", "spec", "proc", …)
let SCOPE = "all", SCOPE_D = "all", MULTI_D = false   // jenis & disiplin terpilih; MULTI_D = ada lebih dari satu disiplin berisi dokumen (dipakai docLine untuk penanda)
let FILES = new Set()          // id dokumen yang berkas aslinya tersimpan
const fileCache = new Map()    // berkas asli yang sudah dibaca (agar Bagikan bisa langsung dari ketukan)
let keyHandler = null          // pintasan papan ketik (dilepas saat tab dipasang ulang)
const kb = (n) => (n > 1048576 ? `${nf(n / 1048576, 1)} MB` : `${nf(n / 1024, 0)} kB`)
const refOf = (doc, sec) => `${doc.docNo}${doc.rev ? " Rev." + doc.rev : ""}${sec ? ` · ${sec.no ? "§" + sec.no + " " : ""}${sec.title || ""}${sec.page ? ` · ${L("hal.", "p.")} ${sec.page}` : ""}` : ""}`.trim()
// judul dokumen untuk tampilan: teks klasifikasi/kop ("Intended for internal use …") atau nomor dokumen diganti nama berkas
const docTitle = (doc) => { const t = String(doc.title || "").trim(); if (t && t !== doc.docNo && !isBoilerplate(t)) return t; const f = String(doc.fileName || "").replace(/\.[^.]+$/, "").replace(/_/g, " ").trim(); return f && f !== doc.docNo ? f : "" }
const catId = (d) => d.cat || CAT_OTHER
const discId = (d) => d.disc || DISC_OTHER
// warna disiplin: urutan pada daftar (Civil = 0); "Lainnya" abu-abu
const hueOf = (id) => { const i = store.allDiscs().findIndex((d) => d.id === id); return i < 0 ? "x" : i % 6 }
function discChip(id, always) {
  if (!always && id === DISC_OTHER) return null
  const c = el("span", "rt-dsc dh" + hueOf(id)); c.textContent = L(...discLab(id, store.allDiscs())); return c
}
// penanda jenis dokumen; "Lainnya" tidak diberi penanda kecuali diminta (always)
function catChip(id, always) {
  if (!always && id !== "spec" && id !== "proc") return null
  const c = el("span", "rt-cat c-" + (id || CAT_OTHER)); c.textContent = L(...catLab(id)); return c
}
// baris dokumen sumber: nomor RTS + jenis + judul dokumen + revisi (supaya jelas pasal ini dari dokumen apa)
function docLine(doc, cls = "rt-docl") {
  const d = el("span", cls)
  d.append(el("span", "rt-badge", doc.docNo))
  if (MULTI_D && SCOPE_D === "all") { const c = discChip(discId(doc)); if (c) d.append(c) }
  if (SCOPE === "all") { const c = catChip(catId(doc)); if (c) d.append(c) }
  if (docTitle(doc)) d.append(el("span", "rt-docl-t", docTitle(doc)))
  if (doc.rev) d.append(el("small", null, "Rev." + doc.rev))
  d.title = `${doc.docNo}${doc.rev ? " Rev." + doc.rev : ""}, ${docTitle(doc)}`
  return d
}
const btn = (cls, label, icon) => { const b = el("button", cls); b.type = "button"; if (icon) b.append(ico(icon)); if (label != null) b.append(el("span", null, label)); return b }
// rolling counter, jelly, edge light: modul bersama js/fx.js
// tombol yang menjadi konfirmasinya sendiri: ketuk sekali → "ketuk lagi", ketuk kedua dalam 3 detik → jalankan
function inlineConfirm(b, armLabel, run) {
  let t = 0
  const lab = b.lastChild, orig = lab.textContent
  b.onclick = async () => {
    if (!b.classList.contains("arm")) { b.classList.add("arm"); lab.textContent = armLabel; clearTimeout(t); t = setTimeout(() => { b.classList.remove("arm"); lab.textContent = orig }, 3000); return }
    clearTimeout(t); b.classList.remove("arm"); b.disabled = true; lab.textContent = orig
    try { await run() } finally { b.disabled = false }
  }
}
// copy field: ikon salin berubah jadi centang sebentar
async function copyTo(b, text) {
  const ic = b.firstChild, lab = b.lastChild && b.lastChild !== ic ? b.lastChild : null, orig = lab ? lab.textContent : ""
  try { await navigator.clipboard.writeText(text); b.classList.add("done"); ic.replaceWith(ico("check")); if (lab) lab.textContent = L("Tersalin", "Copied") } catch (e) { if (lab) lab.textContent = L("Gagal menyalin", "Copy failed"); return }
  setTimeout(() => { if (!b.isConnected) return; b.classList.remove("done"); b.firstChild.replaceWith(ico("copy")); if (lab) lab.textContent = orig }, 1800)
}

export function mountRts(box, ctx) {
  lang.cur = ctx.lang
  initUnits()
  const S = loadSt()
  SCOPE = S.cat; SCOPE_D = S.disc
  box.textContent = ""
  box.classList.add("rt-page")

  const TABS = [
    { id: "cari", ic: "search", lab: () => L("Cari", "Search") },
    { id: "param", ic: "list", lab: () => L("Parameter", "Parameters") },
    { id: "cek", ic: "check", lab: () => L("Kepatuhan", "Compliance") },
    { id: "pustaka", ic: "book", lab: () => L("Pustaka", "Library") },
  ]
  const hashTab = (location.hash.split("/")[2] || "").trim()
  let tab = TABS.some((t) => t.id === hashTab) ? hashTab : TABS.some((t) => t.id === S.tab) ? S.tab : "cari"

  // ---------------------------------------------------------------- kerangka: bento ringkasan + tab + panel
  const bento = el("section", "rt-bento")
  const heroT = el("div", "rt-hero")
  const hx = el("div", "rt-hero-tx")
  const qSlot = el("div", "rt-qslot")                                 // kotak cari (diisi drawSearch): selalu tepat di bawah judul
  // merek Code Finding (js/brand.js, sama dengan app YMD-RTS): lambang & tulisan interaktif di kepala tab; ketuk = pindai lagi
  const cf = el("div", "brand cf-hero"); cf.setAttribute("role", "img")
  const cfT = el("span", "bt"); cfT.append(el("b"), el("small", null, L("Pembaca Rokan Technical Standard", "Rokan Technical Standard reader")))
  cf.append(el("span", "logo"), cfT); mountBrand(cf)
  hx.append(cf, el("h1", null, L("Cari persyaratan code", "Find code requirements")), qSlot,
    el("p", null, L("Tanya dalam bahasa Indonesia atau Inggris. Jawabannya menunjuk dokumen, pasal, dan halaman; semuanya dibaca di perangkat ini, tanpa internet.",
      "Ask in Indonesian or English. Answers point to the document, clause and page; everything is read on this device, offline.")))
  // figur Hairline (js/figure.js): kaca pembesar di atas lembar bergaris, menjawab jari/pointer
  heroT.classList.add("has-fig"); heroT.append(hx, figure("loupe"))
  const tiles = {}
  const mkTile = (id, icon, label, go) => {
    const t = btn("rt-tile fx-edge"); t.dataset.k = id
    const top = el("span", "rt-tile-top"); top.append(ico(icon), el("span", null, label))
    const v = el("b", "rt-tile-v fx-roll", "–"), s = el("small", "rt-tile-s", "")
    t.append(top, v, s)
    t.onclick = go
    tiles[id] = { t, v, s }
    return t
  }
  bento.append(heroT,
    mkTile("docs", "book", L("Dokumen", "Documents"), () => setTab("pustaka", true)),
    mkTile("pins", "pin", L("Parameter ditetapkan", "Pinned parameters"), () => { S.pf = "pinned"; saveSt(S); drawParams(); setTab("param", true) }),
    mkTile("sugg", "bulb", L("Saran otomatis", "Auto suggestions"), () => { S.pf = "sugg"; saveSt(S); drawParams(); setTab("param", true) }),
    mkTile("cmp", "check", L("Kepatuhan Desain", "Design compliance"), () => setTab("cek", true)))
  // cincin kemajuan pada ubin parameter
  const ring = sv("svg", { class: "rt-ring", viewBox: "0 0 36 36", "aria-hidden": "true" })
  ring.append(sv("circle", { cx: 18, cy: 18, r: 15, class: "rt-ring-bg" }), sv("circle", { cx: 18, cy: 18, r: 15, class: "rt-ring-fg", "stroke-dasharray": "0 100", pathLength: 100 }))
  tiles.pins.t.append(ring)

  const tabBar = el("div", "rt-tabs"); tabBar.setAttribute("role", "tablist"); tabBar.setAttribute("aria-label", L("Bagian RTS", "RTS sections"))
  const ind = el("span", "rt-tab-ind"); ind.setAttribute("aria-hidden", "true")
  const tabWrap = el("div", "rt-tabs-wrap"); tabWrap.append(tabBar)
  tabBar.append(ind)
  const tabBtn = {}, tabBadge = {}, panels = {}
  for (const t of TABS) {
    const b = el("button", "rt-tab"); b.type = "button"; b.id = "rt-tab-" + t.id
    b.setAttribute("role", "tab"); b.setAttribute("aria-controls", "rt-pane-" + t.id)
    const bd = el("span", "rt-tab-n")
    b.append(ico(t.ic), el("span", "rt-tab-l", t.lab()), bd)
    b.onclick = () => setTab(t.id, true)
    tabBtn[t.id] = b; tabBadge[t.id] = bd
    tabBar.append(b)
    const p = el("div", "rt-pane"); p.id = "rt-pane-" + t.id; p.setAttribute("role", "tabpanel"); p.setAttribute("aria-labelledby", b.id)
    panels[t.id] = p
  }
  tabBar.onkeydown = (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return
    const i = TABS.findIndex((t) => t.id === tab), j = (i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length
    setTab(TABS[j].id, true); tabBtn[TABS[j].id].focus(); e.preventDefault()
  }
  const searchBox = panels.cari, paramBox = el("div"), cmpBox = el("div"), libBox = panels.pustaka
  panels.param.append(paramBox); panels.cek.append(cmpBox)
  const expBox = el("div", "dz-expbox rt-exp")
  const scopeBox = el("div", "rt-scope"); scopeBox.hidden = true
  const srH = el("h1", "visually-hidden", "Code Finding")
  // tab di paling atas (tidak bergeser saat pindah tab); kepala cari hanya di tab Cari
  box.append(tabWrap, srH, bento, scopeBox, ...Object.values(panels), footer())

  // seret berkas dari Files/Finder ke mana saja di halaman → kotak impor menyala
  let dragN = 0
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes("Files")
  box.addEventListener("dragenter", (e) => { if (!hasFiles(e)) return; dragN++; box.classList.add("rt-dragging") })
  box.addEventListener("dragleave", () => { if (--dragN <= 0) { dragN = 0; box.classList.remove("rt-dragging") } })
  box.addEventListener("drop", () => { dragN = 0; box.classList.remove("rt-dragging") })
  box.addEventListener("dragover", (e) => { if (hasFiles(e) && !e.target.closest(".rt-drop")) e.preventDefault() })
  function moveInd() {
    const b = tabBtn[tab]; if (!b || !b.offsetWidth) return
    ind.style.width = b.offsetWidth + "px"; ind.style.transform = `translateX(${b.offsetLeft}px)`
  }
  if (self.ResizeObserver) new ResizeObserver(moveInd).observe(tabBar)
  function setTab(id, user) {
    if (user && id !== tab) jelly(ind)
    tab = id; S.tab = id; saveSt(S)
    for (const t of TABS) { const on = t.id === id; tabBtn[t.id].classList.toggle("on", on); tabBtn[t.id].setAttribute("aria-selected", on); tabBtn[t.id].tabIndex = on ? 0 : -1; panels[t.id].hidden = !on }
    bento.hidden = id !== "cari"; srH.hidden = id === "cari"
    moveInd()
    placeExp()
    syncScope()
    try { history.replaceState(null, "", `#/rts/${id}`) } catch (e) { /* abaikan */ }
    if (user) {
      if (scrollY > 0) scrollTo({ top: 0, behavior: "auto" })
      reveal(panels[id])
    }
  }
  // ekspor (parameter + kepatuhan) tampil di bawah tab Parameter & Kepatuhan
  function placeExp() { if (tab === "param") panels.param.append(expBox); else if (tab === "cek") panels.cek.append(expBox) }

  // ---------------------------------------------------------------- pustaka
  async function loadDocs(force) {
    if (DOCS && !force) return DOCS
    try { DOCS = (await store.listDocs()).sort((a, b) => fold(a.docNo).localeCompare(fold(b.docNo))) } catch (e) { DOCS = []; DOCS.err = e.message }
    try { FILES = await store.fileIds() } catch (e) { FILES = new Set() }
    // jenis & disiplin dikenali otomatis (nomor dokumen / judul / nama berkas) untuk dokumen yang tidak diatur manual; perubahan disimpan
    const dl = store.allDiscs(), dirty = []
    for (const d of DOCS) {
      let ch = false
      if (!d.catManual) { const c = detectCategory(d.docNo, d.title, d.fileName); if (c !== d.cat) { d.cat = c; ch = true } }
      if (!d.discManual) { const v = detectDiscipline(d.docNo, d.title, d.fileName, dl); if (v !== d.disc) { d.disc = v; ch = true } }
      else if (d.disc !== DISC_OTHER && !dl.some((x) => x.id === d.disc)) { d.disc = DISC_OTHER; delete d.discManual; ch = true }    // disiplin manualnya sudah dihapus
      if (ch) dirty.push(d)
    }
    await Promise.all(dirty.map((d) => store.putDoc(d).catch(() => null)))
    IXS.clear()
    normScope()
    return DOCS
  }
  // ---------------------------------------------------------------- disiplin & jenis dokumen (ruang lingkup Cari / Parameter / Pustaka)
  const inDisc = (d) => S.disc === "all" || discId(d) === S.disc
  const inCat = (d) => S.cat === "all" || catId(d) === S.cat
  const scopeDocs = () => (DOCS || []).filter((d) => inDisc(d) && inCat(d))
  // jumlah dokumen per disiplin / jenis; cross = hanya yang lolos pilihan lainnya (jumlah mengikuti baris pilihan di sebelahnya)
  function tally(key, filter) { const c = { all: 0 }; for (const d of DOCS || []) if (filter(d)) { c.all++; const k = key(d); c[k] = (c[k] || 0) + 1 } return c }
  const catCounts = (cross = true) => tally(catId, cross ? inDisc : () => true)
  const discCounts = (cross = true) => tally(discId, cross ? inCat : () => true)
  const scoped = () => S.disc !== "all" || S.cat !== "all"
  const scopeLabel = () => [S.disc === "all" ? "" : L(...discLab(S.disc, store.allDiscs())), S.cat === "all" ? "" : L(...catLab(S.cat))].filter(Boolean).join(" · ")
  // pilihan harus punya dokumen; dokumen terpilih harus berada di ruang lingkup
  function normScope() {
    const all = DOCS || []
    if (S.disc !== "all" && !all.some((d) => discId(d) === S.disc)) S.disc = "all"
    if (S.cat !== "all" && !all.some((d) => catId(d) === S.cat)) S.cat = "all"
    if (!scopeDocs().length) { S.cat = "all"; if (!scopeDocs().length) S.disc = "all" }               // kombinasi disiplin + jenis tanpa dokumen
    SCOPE = S.cat; SCOPE_D = S.disc; MULTI_D = new Set(all.map(discId)).size > 1
    if (S.doc && !scopeDocs().some((d) => d.id === S.doc)) S.doc = ""
    saveSt(S)
  }
  function syncScope() { scopeBox.hidden = !(DOCS && DOCS.length) || tab === "cek" }
  function drawScope() {
    scopeBox.textContent = ""
    syncScope()
    const dt = discCounts(false)
    if (!dt.all) return
    const ct = catCounts(false), dc = discCounts(), cc = catCounts(), dl = store.allDiscs()
    const row = (label, items, cur, cnt, tot, pick, none) => {
      const r = el("div", "rt-scope-r"), seg = el("div", "rt-seg"); seg.setAttribute("role", "group"); seg.setAttribute("aria-label", label)
      items.forEach(([id, lab, dot]) => {
        const b = btn("rt-segb" + (cur === id ? " on" : ""), null)
        if (dot) b.append(el("span", "rt-dotc " + dot))
        b.append(el("span", null, lab), el("i", null, String(cnt[id] ?? 0)))
        b.setAttribute("aria-pressed", cur === id)
        b.disabled = id !== "all" && !tot[id]
        if (b.disabled) b.title = none
        b.onclick = () => pick(id)
        seg.append(b)
      })
      r.append(el("small", null, label), seg); scopeBox.append(r)
    }
    row(L("Disiplin", "Discipline"), [["all", L("Semua", "All")], ...dl.map((d) => [d.id, L(...d.lab), "dh" + hueOf(d.id)]), ...(dt[DISC_OTHER] ? [[DISC_OTHER, L("Lainnya", "Other"), "dhx"]] : [])], S.disc, dc, dt, setDisc, L("Belum ada dokumen disiplin ini", "No documents in this discipline yet"))
    row(L("Jenis", "Type"), [["all", L("Semua", "All")], ...CATS.map((c) => [c.id, L(...c.lab), "c-" + c.id]), ...(ct[CAT_OTHER] ? [[CAT_OTHER, L("Lainnya", "Other"), "c-other"]] : [])], S.cat, cc, ct, setCat, L("Belum ada dokumen jenis ini", "No documents of this type yet"))
  }
  function applyScope(rowIx) {
    normScope(); shown = PAGE
    drawScope(); drawSearch(); drawParams(); drawLib(); drawStats()
    jelly(scopeBox.querySelectorAll(".rt-scope-r")[rowIx]?.querySelector(".rt-segb.on")); reveal(box)
  }
  function setDisc(id) { if (S.disc === id) return; S.disc = id; if (!scopeDocs().length) S.cat = "all"; applyScope(0) }
  function setCat(id) { if (S.cat === id) return; S.cat = id; if (!scopeDocs().length) S.disc = "all"; applyScope(1) }
  // judul kelompok (Pustaka & hasil "Per dokumen"): disiplin dan/atau jenis
  function groupHead(dId, cId, text) {
    const c = cId && CATS.find((x) => x.id === cId), h = el("div", "rt-cgrp-h")
    if (dId) h.append(discChip(dId, true))
    if (cId) h.append(catChip(cId, true))
    h.append(el("span", "rt-cgrp-t", c ? L(...c.sub) : cId ? L("Belum dikelompokkan · atur lewat Ubah judul / jenis", "Not classified yet · set it via Edit title / type") : ""), el("i", null, text))
    return h
  }
  const catHead = (id, text) => groupHead(null, id, text)
  // judul disiplin di Pustaka; "Lainnya" diberi tombol untuk menetapkan semuanya sekaligus ke satu disiplin
  function discHead(id, n, group) {
    const w = el("div", "rt-disc-w"), h = el("div", "rt-disc-h"), d = store.allDiscs().find((x) => x.id === id)
    h.append(discChip(id, true), el("span", "rt-cgrp-t", d ? L(...d.sub) : L("Belum dikelompokkan", "Not classified yet")), el("i", null, `${n} ${L("dokumen", n === 1 ? "document" : "documents")}`))
    w.append(h)
    if (id === DISC_OTHER) {
      const f = el("div", "rt-bulk"), sel = el("select"); sel.setAttribute("aria-label", L("Disiplin tujuan", "Target discipline"))
      store.allDiscs().forEach((x) => sel.append(new Option(L(...x.lab), x.id)))
      const go = btn("rt-btn", L("Tetapkan semua", "Assign all"), "check")
      go.onclick = async () => {
        const target = sel.value, prev = group.map((g) => [g, g.disc, !!g.discManual])
        for (const g of group) { g.disc = target; g.discManual = true; g.upd = Date.now(); await store.putDoc(g) }
        IXS.clear(); await loadDocs(true); drawAll()
        toast(`✓ ${group.length} ${L("dokumen", "documents")} → ${L(...discLab(target, store.allDiscs()))}`, async () => { for (const [g, pd, pm] of prev) { g.disc = pd; if (pm) g.discManual = true; else delete g.discManual; g.upd = Date.now(); await store.putDoc(g) } IXS.clear(); await loadDocs(true); drawAll() })
      }
      f.append(el("small", null, L("Nomor dokumennya tidak memuat kode disiplin. Tetapkan semuanya ke:", "Their numbers carry no discipline code. Assign them all to:")), sel, go)
      w.append(f)
    }
    return w
  }
  // kelola disiplin: daftar (bawaan + tambahan) dan formulir tambah (nama + kode pada nomor dokumen)
  function discMgr() {
    const dl = store.allDiscs(), cnt = discCounts(false), wrap = el("section", "rt-dmgr")
    const hd = el("div", "rt-ph"); hd.append(el("h2", null, L("Disiplin", "Disciplines")), el("small", null, L("tambah disiplin baru di sini", "add new disciplines here")))
    const grp = el("div", "rt-group")
    dl.forEach((d) => {
      const r = el("div", "rt-drow")
      r.append(el("span", "rt-dotc dh" + hueOf(d.id)), el("b", null, L(...d.lab)), el("span", "rt-dcodes", d.codes.length ? d.codes.map((c) => c.toUpperCase()).join(" · ") : L("tanpa kode", "no code")), el("small", null, `${cnt[d.id] || 0} ${L("dokumen", "docs")}`))
      if (d.custom) {
        const del = btn("rt-link danger", L("hapus", "remove"), "trash")
        inlineConfirm(del, L("ketuk lagi", "tap again"), async () => {
          const manual = (DOCS || []).filter((x) => discId(x) === d.id && x.discManual).map((x) => x.id)
          store.saveCustomDiscs(store.customDiscs().filter((x) => x.id !== d.id))
          IXS.clear(); await loadDocs(true); drawAll()
          toast(`${L("Disiplin dihapus", "Discipline removed")}: ${L(...d.lab)}`, async () => {
            store.saveCustomDiscs([...store.customDiscs(), { id: d.id, name: d.lab[0], codes: d.codes }])
            IXS.clear(); await loadDocs(true)
            for (const id of manual) { const x = (DOCS || []).find((y) => y.id === id); if (x) { x.disc = d.id; x.discManual = true; x.upd = Date.now(); await store.putDoc(x) } }
            IXS.clear(); await loadDocs(true); drawAll()
          })
        })
        r.append(del)
      } else r.append(el("small", "rt-dbuilt", L("bawaan", "built-in")))
      grp.append(r)
    })
    const f = el("form", "rt-dadd")
    const ni = el("input"); ni.type = "text"; ni.maxLength = 30; ni.placeholder = L("Nama disiplin, mis. Mechanical", "Discipline name, e.g. Mechanical"); ni.setAttribute("aria-label", L("Nama disiplin", "Discipline name"))
    const ci = el("input"); ci.type = "text"; ci.placeholder = L("Kode pada nomor dokumen, mis. MEC, ME", "Code in the document number, e.g. MEC, ME"); ci.setAttribute("aria-label", L("Kode disiplin", "Discipline code"))
    const add = btn("rt-btn pri", L("Tambah disiplin", "Add discipline"), "check"); add.type = "submit"
    f.append(ni, ci, add)
    f.onsubmit = async (e) => {
      e.preventDefault()
      const name = ni.value.trim(), id = "d-" + discSlug(name)
      if (!name || id === "d-") { ni.focus(); return }
      if (dl.some((x) => x.id === id || fold(x.lab[0]) === fold(name))) { toast(L("Disiplin itu sudah ada.", "That discipline already exists.")); return }
      const { codes, skipped } = normDiscCodes(ci.value)
      store.saveCustomDiscs([...store.customDiscs(), { id, name, codes }])
      IXS.clear(); await loadDocs(true); drawAll()
      const n = (DOCS || []).filter((x) => discId(x) === id).length
      toast(`✓ ${name}${codes.length ? " (" + codes.map((c) => c.toUpperCase()).join(", ") + ")" : ""}: ${n} ${L("dokumen cocok", "documents matched")}${skipped.length ? ` · ${L("dilewati", "skipped")}: ${skipped.join(", ")}` : ""}`)
    }
    wrap.append(hd, grp, f, el("p", "dz-note", L("Kode dibaca dari nomor dokumen, mis. CIV pada PHR-CIV-PRC-104841. Dokumen yang cocok masuk ke disiplin ini otomatis; kode SP / PRC dipakai untuk jenis dokumen sehingga tidak bisa jadi kode disiplin. Disiplin tersimpan di perangkat ini dan ikut paket .zip/.json.", "Codes are read from the document number, e.g. CIV in PHR-CIV-PRC-104841. Matching documents join the discipline automatically; SP / PRC are used for document types and cannot be discipline codes. Disciplines are stored on this device and travel with the .zip/.json pack.")))
    return wrap
  }
  // berkas asli: dibaca lebih dulu (saat baris/pasal dibuka) supaya Bagikan dipanggil langsung dari ketukan
  function prefetch(id) {
    if (!FILES.has(id) || fileCache.has(id)) return
    store.getFile(id).then((f) => { if (!f) return; fileCache.set(id, f); if (fileCache.size > 6) fileCache.delete(fileCache.keys().next().value) }).catch(() => null)
  }
  async function openOriginal(doc, sec, groups) {
    const f = fileCache.get(doc.id) || (FILES.has(doc.id) ? await store.getFile(doc.id).catch(() => null) : null)
    if (!f) { toast(L("Berkas asli dokumen ini tidak tersimpan (mis. diimpor dari paket .json). Impor PDF yang sama di Pustaka: berkasnya dilampirkan ke dokumen ini.", "This document's original file is not stored (e.g. imported from a .json pack). Import the same PDF in the Library to attach it.")); return }
    if (doc.type === "pdf") openPdf({ blob: f.blob, name: f.name || doc.fileName, type: f.type || "application/pdf", title: `${doc.docNo}${docTitle(doc) ? " · " + docTitle(doc) : ""}`, page: sec ? sec.page : 1, groups: groups || null, heading: sec ? sec.title : "" })
    else shareFile(f.blob, f.name || doc.fileName, f.type)
  }
  function origBtn(doc, sec, groups) {
    if (!FILES.has(doc.id)) return null
    const pdf = doc.type === "pdf"
    const b = btn("rt-btn", pdf ? (sec ? L(`Lihat PDF asli (hal. ${sec.page})`, `View original PDF (p. ${sec.page})`) : L("Lihat PDF asli", "View original PDF")) : L("Bagikan / simpan berkas asli", "Share / save original"), pdf ? "book" : "upload")
    b.onclick = () => openOriginal(doc, sec, groups)
    prefetch(doc.id)
    return b
  }
  // perbaiki judul dokumen lama yang terbaca dari teks klasifikasi/kop: baca ulang 3 halaman pertama PDF asli dengan deteksi baru
  let repairing = false
  async function repairTitles() {
    if (repairing) return
    const docs = DOCS || [], same = new Map()
    docs.forEach((d) => { const k = fold(d.title || ""); same.set(k, (same.get(k) || 0) + 1) })
    const todo = docs.filter((d) => d.type === "pdf" && !d.titleManual && !d.titleFix && FILES.has(d.id) && (!d.title || d.title === d.docNo || isBoilerplate(d.title) || same.get(fold(d.title)) >= 3))
    if (!todo.length) return
    repairing = true
    let n = 0
    for (const d of todo) {
      if (!box.isConnected) break
      try {
        const f = await store.getFile(d.id); if (!f) continue
        const m = detectDocMeta(await store.pdfHeadPages(f.blob, 3), d.fileName)
        d.titleFix = 1
        if (m.title && m.title !== d.docNo && !isBoilerplate(m.title) && m.title !== d.title) { d.title = m.title; n++ }
        if (!d.catManual) d.cat = detectCategory(d.docNo, d.title, d.fileName)
        if (!d.discManual) d.disc = detectDiscipline(d.docNo, d.title, d.fileName, store.allDiscs())
        await store.putDoc(d)
      } catch (e) { /* lewati dokumen ini */ }
    }
    repairing = false
    if (n && box.isConnected) { IXS.clear(); normScope(); drawAll(); toast(`✓ ${L("Judul dokumen diperbaiki", "Document titles fixed")}: ${n}`) }
  }
  const index = () => { const k = `${S.disc}|${S.cat}`; let ix = IXS.get(k); if (!ix) { ix = buildIndex(scopeDocs()); IXS.set(k, ix) } return ix }
  const candsOf = (p) => { const ix = scopeDocs().length ? index() : null; if (!ix) return []; if (!ix.pc) ix.pc = {}; return (ix.pc[p.id] ||= findParam(ix, p, 3)) }

  let importMsg = "", importList = []
  // kotak impor (dipakai di Pustaka dan di keadaan kosong): ketuk untuk memilih, atau seret berkas ke kotak
  function makeDrop(big) {
    const wrap = el("div", "rt-dropw")
    const drop = el("label", "rt-drop" + (big ? " big" : ""))
    const inp = el("input"); inp.type = "file"; inp.multiple = true; inp.accept = store.ACCEPT
    const icD = el("span", "rt-drop-ic"); icD.append(ico("upload"))
    const dt = el("span", "rt-drop-tx")
    dt.append(el("b", null, L("Impor dokumen RTS", "Import RTS documents")), el("small", null, L("Ketuk untuk memilih, atau seret berkas ke sini. PDF, DOCX, XLSX, TXT (boleh banyak sekaligus), atau paket .zip/.json dari perangkat lain.", "Tap to choose, or drag files here. PDF, DOCX, XLSX, TXT (many at once), or a .zip/.json pack from another device.")))
    drop.append(inp, icD, dt, el("span", "rt-drop-go", L("Pilih berkas", "Choose files")))
    const prog = el("div", "rt-prog"); prog.hidden = !importMsg
    const bar = el("i"), ptx = el("span", null, importMsg); prog.append(bar, ptx)
    prog.setAttribute("role", "status")
    if (importMsg) bar.style.width = "100%"
    const chips = el("div", "rt-fchips")
    importList.forEach((f) => chips.append(fileChip(f)))
    const doImport = async (files) => {
      files = files.filter((f) => f && f.name); if (!files.length) return
      prog.hidden = false; drop.classList.add("busy"); ptx.classList.add("rt-shimmer"); chips.textContent = ""
      store.persist()
      const r = await store.importFiles(files, (i, n, fr, note, name) => { bar.style.width = `${Math.round(((i - 1 + fr) / n) * 100)}%`; ptx.textContent = `${L("Membaca", "Reading")} ${i}/${n} · ${name}${note ? " · " + L("hal.", "p.") + " " + note : ""}` })
      drop.classList.remove("busy"); inp.value = ""; ptx.classList.remove("rt-shimmer")
      await loadDocs(true)
      // gabung keadaan pengguna dari paket sinkron (parameter, pasal tersimpan, catatan, data proyek): per butir, yang lebih baru menang
      const sn = { pins: 0, unpins: 0, saved: 0, unsaved: 0, notes: 0, proj: 0 }
      for (const inc of r.syncs) { const m = store.mergeState(S, inc); Object.assign(S, m.state); for (const k in sn) sn[k] += m.n[k] }
      if (r.syncs.length) { S.sync = { ...(S.sync || {}), in: Date.now(), inFrom: String(r.syncs[r.syncs.length - 1].app || "").slice(0, 24) }; saveSt(S) }
      const scan = r.done.filter((d) => d.warn === "scan"), nAtt = r.att.length, isSync = r.syncs.length > 0 || r.upd.length > 0 || r.same.length > 0
      importList = [...r.done.map((d) => ({ name: d.fileName || d.docNo, type: d.type, ok: d.warn !== "scan", note: d.warn === "scan" ? L("scan tanpa teks", "scan, no text") : d.docNo })), ...r.upd.map((d) => ({ name: d.fileName || d.docNo, type: d.type, ok: true, note: L("diperbarui", "updated") })), ...r.att.map((d) => ({ name: d.fileName || d.docNo, type: d.type, ok: true, note: L("berkas asli dilampirkan", "original attached") })), ...r.errs.map((e) => ({ name: e.name, type: (e.name.match(/\.(\w+)$/) || [])[1] || "?", ok: false, note: e.msg }))]
      const P = []
      if (r.done.length || (!nAtt && !isSync)) P.push(`${r.done.length} ${isSync ? L("dokumen baru", "new documents") : L("dokumen", "documents")}`)
      if (r.upd.length) P.push(`${r.upd.length} ${L("diperbarui", "updated")}`)
      if (r.same.length) P.push(`${r.same.length} ${L("sudah sama", "unchanged")}`)
      if (r.files) P.push(`${r.files} PDF`)
      if (nAtt) P.push(`${nAtt} ${L("berkas asli dilampirkan", "originals attached")}`)
      if (r.gone.length) P.push(`${r.gone.length} ${L("dihapus", "deleted")}`)
      if (r.skip.length) P.push(`${r.skip.length} ${L("tetap terhapus", "kept deleted")}`)
      if (sn.pins) P.push(`${sn.pins} ${L("parameter diperbarui", "parameters updated")}`)
      if (sn.unpins) P.push(`${sn.unpins} ${L("parameter dilepas", "parameters unpinned")}`)
      if (sn.saved) P.push(`${sn.saved} ${L("pasal tersimpan baru", "new saved clauses")}`)
      if (sn.unsaved) P.push(`${sn.unsaved} ${L("pasal tersimpan dihapus", "saved clauses removed")}`)
      if (sn.notes) P.push(`${sn.notes} ${L("catatan diperbarui", "notes updated")}`)
      if (sn.proj) P.push(L("data proyek diperbarui", "project data updated"))
      importMsg = ptx.textContent = `✓ ${isSync ? L("Sinkron", "Synced") : L("Selesai", "Done")}: ${P.join(" · ")}${r.errs.length ? ` · ${r.errs.length} ${L("gagal", "failed")}` : ""}${scan.length ? ` · ⚠︎ ${scan.length} ${L("PDF hasil scan tanpa teks (perlu OCR di komputer dulu)", "scanned PDFs without text (OCR them on a computer first)")}` : ""}`
      play(r.errs.length && !r.done.length && !r.upd.length && !nAtt && !isSync ? "buzz" : "landed")
      if (r.gone.length) toast(`${r.gone.length} ${L("dokumen dihapus mengikuti paket", "documents deleted to match the pack")}`, async () => { for (const [d, f] of r.gone) { d.upd = Date.now(); await store.putDoc(d); if (f) await store.putFile(d.id, f.blob, f.name, f.type).catch(() => null) } IXS.clear(); await loadDocs(true); drawAll() })
      bar.style.width = "100%"
      drawAll(); repairTitles()
    }
    inp.onchange = () => doImport([...inp.files])
    drop.addEventListener("dragover", (e) => { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; drop.classList.add("over") })
    drop.addEventListener("dragleave", (e) => { if (!drop.contains(e.relatedTarget)) drop.classList.remove("over") })
    drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); doImport([...(e.dataTransfer?.files || [])]) })
    wrap.append(drop, prog, chips)
    return wrap
  }
  function fileChip(f) {
    const c = el("span", "rt-fchip" + (f.ok ? "" : " bad")); c.title = f.note || ""
    c.append(el("i", "t-" + String(f.type).toLowerCase(), String(f.type).toUpperCase()), el("span", null, f.name), el("b", null, f.ok ? "✓" : "!"))
    return c
  }
  const openDocs = new Set()
  const loc = (v, d) => v.toLocaleString(L("id-ID", "en-GB"), { minimumFractionDigits: d, maximumFractionDigits: d })
    const kbg = (n) => (n >= 1073741824 ? `${loc(n / 1073741824, 1)} GB` : n >= 1048576 ? `${loc(n / 1048576, 1)} MB` : `${loc(n / 1024, 0)} kB`)
  async function drawMeter(slot, all) {
    const pz = async () => { try { return navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null } catch (e) { return null } }
    const [u, fi, kept] = await Promise.all([store.usage(), store.fileInfo().catch(() => new Map()), pz()])
    if (!slot.isConnected) return
    let fB = 0; for (const v of fi.values()) fB += v.size
    // teks pasal: perkiraan dari jumlah karakter (IndexedDB tidak melaporkan ukuran per catatan)
    const tB = all.reduce((a, d) => a + (d.secs || []).reduce((b, x) => b + String(x.text || "").length + String(x.title || "").length + String(x.no || "").length + 24, 0), 0)
    if (!(u && u.usage != null) && !fB && !tB) return
    const used = u && u.usage != null ? Math.max(u.usage, fB + tB) : fB + tB
    let act = null
    if (kept !== null) {
      act = el("button", "ctx-act"); act.type = "button"
      const paint = (on) => { act.textContent = on ? `✓ ${L("Data dijaga", "Data kept")}` : L("Jaga data", "Keep data"); act.toggleAttribute("data-quiet", on); act.title = on ? L("Peramban tidak akan membersihkan pustaka ini saat ruang penyimpanan menipis.", "The browser will not clear this library when storage runs low.") : L("Minta peramban agar tidak membersihkan pustaka ini saat ruang penyimpanan menipis.", "Ask the browser not to clear this library when storage runs low.") }
      paint(kept)
      act.onclick = async () => { if (act.hasAttribute("data-quiet")) return; const ok = await store.persist(); paint(ok); toast(ok ? `✓ ${L("Pustaka dijaga: tidak dibersihkan peramban saat ruang menipis.", "Library kept: the browser will not clear it when space runs low.")}` : `⚠︎ ${L("Peramban menolak. Di iPad, buka app dari ikon Layar Utama agar data lebih awet, dan simpan paket sinkron .zip sebagai cadangan.", "The browser declined. On iPad, open the app from its Home Screen icon to keep data longer, and keep a .zip sync pack as backup.")}`) }
    }
    slot.replaceWith(storageMeter({
      title: L("Penyimpanan di perangkat", "On-device storage"), total: used, quota: u && u.quota, fmt: kbg, action: act,
      kinds: [
        { id: "file", name: L("Berkas asli", "Original files"), bytes: fB, note: L("PDF, DOCX & XLSX asli yang diimpor", "Imported original PDF, DOCX & XLSX") },
        { id: "text", name: L("Teks & pasal", "Text & clauses"), bytes: tB, note: L("Perkiraan dari jumlah karakter", "Estimated from character count") },
        { id: "app", name: L("App offline & lainnya", "Offline app & other"), bytes: Math.max(0, used - fB - tB), note: L("Berkas app untuk offline, indeks peramban, dan sisa lainnya", "Offline app files, browser indexes and the rest") },
      ],
    }))
  }
  // grafik komposisi pustaka (bencho Stacked bars): kolom = disiplin, tumpukan = jenis dokumen; ketuk kolom = saring disiplin itu
  let chartMode = "docs", chartGrown = false
  function libChart(all) {
    const dl = store.allDiscs()
    const ids = [...dl.map((d) => d.id), ...(all.some((d) => discId(d) === DISC_OTHER) ? [DISC_OTHER] : [])]
    const cats = [...CATS.map((c) => c.id), ...(all.some((d) => catId(d) === CAT_OTHER) ? [CAT_OTHER] : [])]
    const ch = stackedBars({
      title: L("Komposisi pustaka", "Library makeup"),
      modes: [{ id: "docs", label: L("Dokumen", "Documents"), unit: L("dokumen", "documents") }, { id: "secs", label: L("Pasal", "Clauses"), unit: L("pasal", "clauses") }],
      mode: chartMode, onMode: (m) => { chartMode = m }, grow: !chartGrown, sel: S.disc === "all" ? null : S.disc,
      pickHint: S.disc === "all" ? L("Ketuk untuk menyaring disiplin ini", "Tap to filter to this discipline") : L("Ketuk untuk menyaring / kembali ke semua", "Tap to filter / back to all"),
      data: (m) => ({
        cats: cats.map((c) => ({ id: c, name: L(...catLab(c)) })),
        cols: ids.map((id) => ({ id, label: L(...discLab(id, dl)), vals: cats.map((c) => all.reduce((a, d) => a + (discId(d) === id && catId(d) === c ? (m === "docs" ? 1 : d.secs.length) : 0), 0)) })),
      }),
      onPick: (c) => { if (!c.vals.some(Boolean)) { toast(L("Belum ada dokumen disiplin ini", "No documents in this discipline yet")); return } setDisc(S.disc === c.id ? "all" : c.id) },
    })
    chartGrown = true
    return ch
  }
  function drawLib() {
    libBox.textContent = ""
    const all = DOCS || [], docs = scopeDocs(), nSec = docs.reduce((a, d) => a + d.secs.length, 0)
    const head = el("div", "rt-ph")
    head.append(el("h2", null, L("Pustaka dokumen", "Document library")), el("small", null, docs.length ? `${docs.length} ${L("dokumen", docs.length === 1 ? "document" : "documents")} · ${nSec} ${L("pasal", nSec === 1 ? "clause" : "clauses")}` : L("belum ada dokumen", "no documents yet")))
    libBox.append(head, makeDrop(!all.length))
    // meter penyimpanan (bencho Context meter): berkas asli · teks & pasal · app offline & lainnya; dihitung async lalu menggantikan slot
    const lk = el("small", "rt-lockn"); lk.append(ico("lock"), el("span", null, L("Disimpan hanya di perangkat ini (IndexedDB), tidak diunggah. Repo app publik, jadi isi RTS sengaja tidak dibundel.", "Stored only on this device (IndexedDB), never uploaded. The app repo is public, so RTS content is deliberately not bundled.")))
    const slot = el("div", "rt-meter-slot")
    libBox.append(slot, lk)
    drawMeter(slot, all)
    if (DOCS && DOCS.err) libBox.append(el("div", "err", DOCS.err))
    if (!all.length) { libBox.append(discMgr()); return }
    libBox.append(libChart(all))
    // dikelompokkan per disiplin (Civil, …, Lainnya), di dalamnya per jenis (Specification, Procedure, Lainnya), lalu urut nomor dokumen
    const dorder = [...store.allDiscs().map((x) => x.id), DISC_OTHER], corder = [...CATS.map((c) => c.id), CAT_OTHER]
    const ox = (arr, v) => { const k = arr.indexOf(v); return k < 0 ? arr.length : k }
    const nD = {}, nDC = {}; docs.forEach((d) => { nD[discId(d)] = (nD[discId(d)] || 0) + 1; const k = discId(d) + "|" + catId(d); nDC[k] = (nDC[k] || 0) + 1 })
    let curD = null, curC = null, list = null
    docs.slice().sort((a, b) => ox(dorder, discId(a)) - ox(dorder, discId(b)) || ox(corder, catId(a)) - ox(corder, catId(b)) || fold(a.docNo).localeCompare(fold(b.docNo))).forEach((d) => {
      if (discId(d) !== curD) { curD = discId(d); curC = null; libBox.append(discHead(curD, nD[curD], docs.filter((x) => discId(x) === curD))) }
      if (catId(d) !== curC) { curC = catId(d); const n = nDC[curD + "|" + curC]; libBox.append(catHead(curC, `${n} ${L("dokumen", n === 1 ? "document" : "documents")}`)); list = el("div", "rt-docs"); libBox.append(list) }
      const row = el("details", "rt-doc"); row.open = openDocs.has(d.id)
      row.addEventListener("toggle", () => { if (row.open) { openDocs.add(d.id); prefetch(d.id) } else openDocs.delete(d.id) })
      const sm = el("summary")
      const tx = el("span", "rt-doc-tx")
      tx.append(el("b", null, d.docNo + (d.rev ? ` · Rev.${d.rev}` : "")), el("span", null, docTitle(d) || d.fileName || "–"), el("small", null, `${d.pages} ${L("hal.", "pp.")} · ${d.secs.length} ${L("pasal", "clauses")}${d.size ? " · " + kb(d.size) : ""}${FILES.has(d.id) || !["pdf", "docx", "xlsx"].includes(d.type) ? "" : " · " + L("tanpa berkas asli", "no original file")}${d.warn === "scan" ? " · ⚠︎ " + L("scan, teks kosong", "scanned, no text") : ""}`))
      const chev = el("span", "rt-chev"); chev.append(ico("chevR"))
      sm.append(el("span", "rt-type t-" + d.type, d.type.toUpperCase()), tx, chev)
      row.append(sm)
      const acts = el("div", "rt-acts")
      const bFind = btn("rt-btn pri", L("Cari di dokumen ini", "Search this document"), "search")
      bFind.onclick = () => { S.doc = d.id; saveSt(S); drawSearch(); setTab("cari", true); if (qInput) qInput.focus() }
      const bOpen = origBtn(d, null, null)
      // ubah judul / jenis dokumen (bila deteksi otomatis keliru)
      const bRen = btn("rt-btn", L("Ubah judul / jenis", "Edit title / type"), "edit")
      const ren = el("form", "rt-ren"); ren.hidden = true
      const ri = el("input"); ri.type = "text"; ri.value = docTitle(d); ri.placeholder = L("Judul dokumen", "Document title"); ri.setAttribute("aria-label", L("Judul dokumen", "Document title"))
      const dsel = el("select"); dsel.setAttribute("aria-label", L("Disiplin", "Discipline"))
      dsel.append(new Option(`${L("Otomatis", "Automatic")} (${L(...discLab(detectDiscipline(d.docNo, ri.value || d.title, d.fileName, store.allDiscs()), store.allDiscs()))})`, "auto"), ...store.allDiscs().map((x) => new Option(L(...x.lab), x.id)), new Option(L("Lainnya", "Other"), DISC_OTHER))
      dsel.value = d.discManual ? discId(d) : "auto"
      const rsel = el("select"); rsel.setAttribute("aria-label", L("Jenis dokumen", "Document type"))
      rsel.append(new Option(`${L("Otomatis", "Automatic")} (${L(...catLab(detectCategory(d.docNo, ri.value || d.title, d.fileName)))})`, "auto"), ...CATS.map((c) => new Option(L(...c.lab), c.id)), new Option(L("Lainnya", "Other"), CAT_OTHER))
      rsel.value = d.catManual ? catId(d) : "auto"
      const rs = btn("rt-btn pri", L("Simpan", "Save"), "check"); rs.type = "submit"
      const rc = btn("rt-btn", L("Batal", "Cancel")); rc.onclick = () => { ren.hidden = true }
      ren.append(ri, dsel, rsel, rs, rc)
      bRen.onclick = () => { ren.hidden = !ren.hidden; if (!ren.hidden) { ri.focus(); ri.select() } }
      ren.onsubmit = async (e) => {
        e.preventDefault(); const v = ri.value.trim(); if (!v) return
        if (v !== docTitle(d)) { d.title = v; d.titleManual = true }
        if (rsel.value === "auto") { delete d.catManual; d.cat = detectCategory(d.docNo, d.title, d.fileName) } else { d.cat = rsel.value; d.catManual = true }
        if (dsel.value === "auto") { delete d.discManual; d.disc = detectDiscipline(d.docNo, d.title, d.fileName, store.allDiscs()) } else { d.disc = dsel.value; d.discManual = true }
        d.upd = Date.now(); await store.putDoc(d); IXS.clear(); await loadDocs(true); drawAll(); toast(`✓ ${d.docNo}: ${L(...discLab(discId(d), store.allDiscs()))} · ${L(...catLab(catId(d)))}`)
      }
      const bDel = btn("rt-btn danger", L("Hapus", "Delete"), "trash")
      armSlide(bDel, { label: L("Geser untuk menghapus", "Slide to delete"), doneLabel: L("Dihapus", "Deleted"), onConfirm: async () => {
        const f = await store.getFile(d.id).catch(() => null)
        await store.delDoc(d.id); if (S.doc === d.id) { S.doc = ""; saveSt(S) } await loadDocs(true); drawAll()
        toast(`${L("Dihapus", "Deleted")}: ${d.docNo}`, async () => { d.upd = Date.now(); await store.putDoc(d); if (f) await store.putFile(d.id, f.blob, f.name, f.type).catch(() => null); await loadDocs(true); drawAll() })
      } })
      acts.append(...[bFind, bOpen, bRen, bDel].filter(Boolean))
      // daftar pasal dengan penyaring
      const heads = d.secs.filter((s) => s.title && !(s.part > 1)).slice(0, 400)
      const toc = el("ol", "rt-toc")
      const fil = el("input", "rt-tocf"); fil.type = "search"; fil.placeholder = L(`Saring ${heads.length} pasal…`, `Filter ${heads.length} clauses…`); fil.autocapitalize = "off"
      heads.forEach((s) => { const li = el("li"); const a = el("button", "rt-toc-a"); a.type = "button"; a.append(el("b", null, s.no || "•"), el("span", null, s.title), el("small", null, `${L("hal.", "p.")} ${s.page}`)); a.onclick = () => openSection(d, s); li.dataset.f = fold(`${s.no} ${s.title}`); li.append(a); toc.append(li) })
      fil.oninput = () => { const q = fold(fil.value.trim()); toc.querySelectorAll("li").forEach((li) => { li.hidden = q && !li.dataset.f.includes(q) }) }
      const inner = el("div", "rt-doc-b"); inner.append(acts, ren)
      if (heads.length) inner.append(fil, toc)
      row.append(inner)
      list.append(row)
    })
    libBox.append(discMgr())
    const tools = el("div", "rt-acts rt-libtools")
    // paket sinkron (.zip): dokumen + PDF asli + parameter, pasal tersimpan, catatan & data proyek. Dibuat dulu, lalu ketuk sekali lagi untuk
    // AirDrop / Simpan ke File (share sheet butuh ketukan baru). Teks & keadaan selalu lengkap; PDF bisa "baru saja" (masuk setelah ekspor terakhir).
    const sy = S.sync || {}
    const when = (t) => new Date(t).toLocaleString(L("id-ID", "en-GB"), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    const pad = (n) => String(n).padStart(2, "0"), nowName = () => { const d = new Date(); return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}` }
    const zipLabel = L("Ekspor paket sinkron (.zip)", "Export sync pack (.zip)")
    const bZip = btn("rt-btn pri", zipLabel, "download")
    const zLab = bZip.lastElementChild                                   // label (elemen pertama = ikon)
    let zip = null, scope = sy.out ? "new" : "all"
    const resetZip = () => { zip = null; zLab.textContent = zipLabel }
    const syncSeg = el("div", "rt-seg rt-syncseg"); syncSeg.setAttribute("role", "group"); syncSeg.setAttribute("aria-label", L("PDF yang ikut dalam paket", "PDFs in the pack"))
    if (sy.out) {
      const sAll = btn("rt-segb", L("Semua PDF", "All PDFs")), sNew = btn("rt-segb", `${L("PDF baru sejak", "New PDFs since")} ${when(sy.out)}`)
      const paint = () => { for (const [b, k] of [[sAll, "all"], [sNew, "new"]]) { b.classList.toggle("on", scope === k); b.setAttribute("aria-pressed", String(scope === k)) } }
      sAll.onclick = () => { scope = "all"; resetZip(); paint() }; sNew.onclick = () => { scope = "new"; resetZip(); paint() }
      syncSeg.append(sAll, sNew); paint()
      store.fileInfo().then((m) => { let a = 0, as = 0, n = 0, ns = 0; for (const v of m.values()) { a++; as += v.size; if (v.at > sy.out) { n++; ns += v.size } } sAll.append(el("i", null, `${a} · ${kb(as)}`)); sNew.append(el("i", null, `${n} · ${kb(ns)}`)) }).catch(() => {})
    }
    bZip.onclick = async () => {
      if (zip) { S.sync = { ...(S.sync || {}), out: zip.t0 }; saveSt(S); shareFile(zip.blob, zip.name, "application/zip"); return }
      if (bZip.classList.contains("busy")) return
      bZip.classList.add("busy"); bZip.setAttribute("aria-busy", "true")
      zLab.textContent = L("Menyiapkan paket…", "Preparing pack…")
      try {
        const t0 = Date.now()
        const r = await store.makeZipPack(all, (i, n) => { zLab.textContent = `${L("Menyiapkan paket", "Preparing pack")} ${i}/${n}` }, undefined, { sync: store.stateOut(S, APPN), since: scope === "new" ? sy.out || 0 : 0 })
        zip = { blob: r.blob, name: `RTS_sinkron_${nowName()}.zip`, t0 }
        zLab.textContent = `${L("Simpan / AirDrop paket", "Save / AirDrop pack")} (${kb(r.blob.size)})`
        toast(`✓ ${L("Paket siap", "Pack ready")}: ${r.docs} ${L("dokumen", "documents")} · ${r.files} PDF${r.held ? ` · ${r.held} PDF ${L("sudah dikirim sebelumnya", "sent before")}` : ""}${r.missing ? ` · ${r.missing} ${L("tanpa berkas asli", "without original")}` : ""}`)
      } catch (e) { resetZip(); toast(`⚠︎ ${e.message || e}`) }
      bZip.classList.remove("busy"); bZip.removeAttribute("aria-busy")
    }
    const bPack = btn("rt-btn", L("Paket teks saja (.json)", "Text-only pack (.json)"), "download")
    bPack.onclick = () => { const a = el("a"); a.href = URL.createObjectURL(new Blob([store.makePack(all, store.stateOut(S, APPN))], { type: "application/json" })); a.download = `RTS_sinkron_${nowName()}_teks.json`; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove() }, 1500) }
    const bClr = btn("rt-btn danger ghosty", scoped() ? `${L("Hapus semua", "Delete all")} ${scopeLabel()}` : L("Hapus semua dokumen", "Delete all documents"), "trash")
    armSlide(bClr, { label: L(`Geser: hapus ${docs.length} dokumen`, `Slide: delete ${docs.length} documents`), doneLabel: L("Dihapus", "Deleted"), onConfirm: async () => {
      const keep = await Promise.all(docs.map(async (d) => [d, await store.getFile(d.id).catch(() => null)]))
      if (!scoped()) await store.clearAll(); else for (const d of docs) await store.delDoc(d.id)
      const prevDoc = S.doc; S.doc = ""; saveSt(S); await loadDocs(true); drawAll()
      toast(`${L("Semua dokumen dihapus", "All documents deleted")} (${keep.length})`, async () => { for (const [d, f] of keep) { d.upd = Date.now(); await store.putDoc(d); if (f) await store.putFile(d.id, f.blob, f.name, f.type).catch(() => null) } S.doc = prevDoc; saveSt(S); await loadDocs(true); drawAll() })
    } })
    tools.append(bZip, bPack, bClr)
    const info = el("p", "rt-syncinfo")
    if (sy.out || sy.in) info.textContent = `${L("Sinkron terakhir", "Last sync")}: ${[sy.out ? `${L("ekspor", "export")} ${when(sy.out)}` : "", sy.in ? `${L("impor", "import")} ${when(sy.in)}${sy.inFrom ? ` (${L("dari", "from")} ${sy.inFrom})` : ""}` : ""].filter(Boolean).join(" · ")}`
    const sh = el("div", "rt-ph rt-synch"); sh.append(el("h2", null, L("Sinkron ke perangkat lain", "Sync to another device")), el("small", null, L("manual, lewat AirDrop / File", "manual, via AirDrop / Files")))
    libBox.append(sh, syncSeg, tools, info, el("p", "dz-note", L("Ekspor paket sinkron di perangkat ini, kirim lewat AirDrop atau Simpan ke File, lalu impor berkas .zip itu di perangkat lain (iPad lain, YMD-CAL, atau YMD-RTS). Dokumen, PDF, parameter, pasal tersimpan, catatan & data proyek digabung: yang lebih baru menang, hapusan ikut. Lakukan dua arah agar kedua perangkat sama. Paket .json: sama, tanpa PDF.", "Export a sync pack on this device, send it by AirDrop or Save to Files, then import that .zip on the other device (another iPad, YMD-CAL or YMD-RTS). Documents, PDFs, parameters, saved clauses, notes and project data are merged: newer wins, deletions carry over. Do it both ways to make both devices match. The .json pack does the same without PDFs.")))
  }

  // ---------------------------------------------------------------- tampilan teks bersorot
  function marked(text, groups, opts = {}) {
    const p = el("p", opts.cls || "rt-snip")
    const s = String(text)
    const ms = []
    if (groups) for (const [a, b] of termSpans(s, groups)) ms.push({ a, b, c: "rt-hl" })
    for (const v of extractValues(s, { plain: !!opts.plain })) ms.push({ a: v.at, b: v.at + v.txt.length, c: "rt-val", v })
    ms.sort((x, y) => x.a - y.a || (x.c === "rt-val" ? -1 : 1))
    let pos = 0
    if (opts.pre) p.append("… ")
    for (const m of ms) {
      if (m.a < pos) continue
      if (m.a > pos) p.append(s.slice(pos, m.a))
      const mk = el("mark", m.c, s.slice(m.a, m.b))
      if (m.v && opts.onVal) {
        mk.tabIndex = 0; mk.setAttribute("role", "button"); mk.title = L("Ketuk untuk menetapkan nilai ini", "Tap to pin this value")
        mk.onclick = (e) => { e.stopPropagation(); opts.onVal(m.v) }
        mk.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); opts.onVal(m.v) } }
      }
      p.append(mk); pos = m.b
    }
    p.append(s.slice(pos))
    if (opts.post) p.append(" …")
    return p
  }

  // ---------------------------------------------------------------- panel geser bawah (pasal lengkap, detail parameter, pilih parameter)
  document.querySelectorAll(".rt-sheet").forEach((n) => n.remove())
  const sheet = el("div", "rt-sheet"); sheet.hidden = true
  document.body.append(sheet)
  let lastFocus = null
  const killSheet = () => {
    if (sheet.hidden) return
    sheet.hidden = true; sheet.textContent = ""; document.documentElement.classList.remove("rt-lock")
    if (lastFocus && lastFocus.isConnected) try { lastFocus.focus({ preventScroll: true }) } catch (e) { /* abaikan */ }
  }
  addEventListener("hashchange", () => { killSheet(); sheet.remove() }, { once: true })
  // panel baru: pegangan (seret ke bawah untuk menutup), kepala, isi; fokus masuk ke panel
  function openPanel(small, kicker, title, sub) {
    if (sheet.hidden) lastFocus = document.activeElement
    sheet.textContent = ""; sheet.hidden = false; document.documentElement.classList.add("rt-lock")
    const pan = el("div", "rt-pan" + (small ? " sm" : "")); pan.setAttribute("role", "dialog"); pan.setAttribute("aria-modal", "true"); pan.tabIndex = -1
    const grab = el("div", "rt-grab"); grab.setAttribute("aria-hidden", "true")
    const head = el("div", "rt-pan-h"), ht = el("div")
    if (kicker) ht.append(el("small", null, kicker))
    const tb = el("b", null, title); tb.id = "rt-pan-t"; pan.setAttribute("aria-labelledby", tb.id)
    ht.append(tb)
    if (sub) ht.append(el("small", null, sub))
    const x = btn("rt-x", null, "close"); x.setAttribute("aria-label", L("Tutup", "Close")); x.onclick = killSheet
    head.append(ht, x)
    pan.append(grab, head)
    sheet.append(pan)
    sheet.onclick = (e) => { if (e.target === sheet) killSheet() }
    // seret pegangan/kepala ke bawah untuk menutup (seperti bottom sheet iOS)
    let y0 = null, dy = 0
    const down = (e) => { if (e.target.closest("button")) return; y0 = e.clientY; dy = 0; pan.style.transition = "none"; head.setPointerCapture?.(e.pointerId) }
    const move = (e) => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); pan.style.transform = `translateY(${dy}px)` }
    const up = () => { if (y0 == null) return; y0 = null; pan.style.transition = ""; if (dy > 90) killSheet(); else pan.style.transform = "" }
    for (const n of [grab, head]) { n.addEventListener("pointerdown", down); n.addEventListener("pointermove", move); n.addEventListener("pointerup", up); n.addEventListener("pointercancel", up) }
    requestAnimationFrame(() => { try { pan.focus({ preventScroll: true }) } catch (e) { /* abaikan */ } })
    return pan
  }
  // pasal berikut/sebelumnya dalam dokumen yang sama
  const headsOf = (doc) => doc.secs.filter((s) => !(s.part > 1))
  function openSection(doc, sec, groups, pinFor) {
    const heads = headsOf(doc)
    let hi = heads.indexOf(sec)
    if (hi < 0) hi = heads.reduce((best, s, i) => (s.no === sec.no && s.title === sec.title && s.page <= sec.page ? i : best), -1)
    const pan = openPanel(false, `${doc.docNo}${doc.rev ? " · Rev." + doc.rev : ""} · ${doc.title || ""}`, `${sec.no ? "§" + sec.no + " " : ""}${sec.title || L("(tanpa judul)", "(untitled)")}`, `${sec.parent ? sec.parent + " · " : ""}${L("halaman", "page")} ${sec.page}`)
    const bodyTx = el("div", "rt-pan-b")
    // bagian lanjutan (pasal panjang dipecah) digabung kembali
    const parts = doc.secs.filter((s) => s.no === sec.no && s.title === sec.title && s.page >= sec.page - 3 && s.page <= sec.page + 6 && (s.part || sec.part))
    const full = parts.length > 1 ? parts.map((s) => s.text).join("\n") : sec.text
    full.split(/\n{2,}/).forEach((para) => bodyTx.append(marked(para, groups, { cls: "rt-para", onVal: pinFor ? (v) => { pinFor(v, doc, sec); killSheet() } : (v) => quickPin(v, doc, sec) })))
    const acts = el("div", "rt-acts rt-pan-f")
    const bc = btn("rt-btn", L("Salin kutipan + referensi", "Copy quote + reference"), "copy")
    bc.onclick = () => copyTo(bc, `${full.trim()}\n\n— ${refOf(doc, sec)}${docTitle(doc) ? " (" + docTitle(doc) + ")" : ""}`)
    const bo = origBtn(doc, sec, groups)
    const nav = el("div", "rt-pnav")
    const bp = btn("rt-btn icon", null, "chevL"), bn = btn("rt-btn icon", null, "chevR")
    bp.setAttribute("aria-label", L("Pasal sebelumnya", "Previous clause")); bn.setAttribute("aria-label", L("Pasal berikutnya", "Next clause"))
    bp.title = bp.getAttribute("aria-label"); bn.title = bn.getAttribute("aria-label")
    bp.disabled = hi <= 0; bn.disabled = hi < 0 || hi >= heads.length - 1
    bp.onclick = () => openSection(doc, heads[hi - 1], groups, pinFor); bn.onclick = () => openSection(doc, heads[hi + 1], groups, pinFor)
    nav.append(bp, el("small", null, hi >= 0 ? `${hi + 1} / ${heads.length}` : ""), bn)
    acts.append(...[bc, bo, nav].filter(Boolean))
    pan.append(el("p", "rt-tip", L("Ketuk nilai bergaris (mis. 28 MPa) untuk menetapkannya sebagai nilai RTS sebuah parameter.", "Tap an underlined value (e.g. 28 MPa) to pin it as an RTS value for a parameter.")), bodyTx, acts)
  }

  // ---------------------------------------------------------------- pencarian
  const EX = () => [
    [L("Mutu beton pondasi?", "Foundation concrete grade?"), "beton pondasi mutu fc"], [L("Selimut beton", "Concrete cover"), "selimut beton"], [L("Lantai kerja", "Lean concrete"), "lantai kerja tebal"],
    [L("Mutu tulangan", "Rebar grade"), "tulangan mutu leleh"], ["Grout", "grout non shrink"], [L("Baut angkur", "Anchor bolts"), "baut angkur"], [L("Galvanis", "Galvanizing"), "galvanis tebal"],
    [L("Pemadatan timbunan", "Backfill compaction"), "pemadatan timbunan"], [L("Uji tiang", "Pile testing"), "uji tiang PDA loading test"], [L("Elevasi atas pondasi", "Top of concrete"), "elevasi atas pondasi di atas tanah"],
  ]
  const PAGE = 8
  let qTimer = 0, resBox = null, qInput = null, facetBox = null, clearB = null, shown = PAGE
  function drawSearch() {
    searchBox.textContent = ""
    const docs = DOCS || []
    qSlot.textContent = ""
    box.classList.toggle("rt-nodocs", !docs.length)
    if (!docs.length) { box.classList.remove("rt-hasq"); resBox = qInput = facetBox = null; searchBox.append(emptyState()); return }
    const wrap = el("div", "rt-search")
    const row = el("div", "rt-q")
    const icS = el("span", "rt-q-ic"); icS.append(ico("search"))
    qInput = el("input"); qInput.type = "search"; qInput.value = S.q || ""; qInput.placeholder = L("Tanya RTS… mis. beton pondasi pakai mutu berapa?", "Ask RTS… e.g. what concrete grade for foundations?")
    qInput.setAttribute("enterkeyhint", "search"); qInput.autocapitalize = "off"; qInput.spellcheck = false; qInput.setAttribute("aria-label", L("Cari di RTS", "Search RTS"))
    clearB = btn("rt-q-x", null, "close"); clearB.setAttribute("aria-label", L("Hapus kueri", "Clear query")); clearB.hidden = !qInput.value
    clearB.onclick = () => { qInput.value = ""; run(false); qInput.focus() }
    const kbd = el("kbd", "rt-kbd", "/"); kbd.title = L("Tekan / atau ⌘K untuk mencari", "Press / or ⌘K to search")
    row.append(icS, qInput, clearB, kbd)
    facetBox = el("div", "rt-facets"); facetBox.setAttribute("role", "group"); facetBox.setAttribute("aria-label", L("Saring dokumen", "Filter documents"))
    resBox = el("div", "rt-res"); resBox.setAttribute("aria-live", "polite")
    qSlot.append(row); wrap.append(facetBox, resBox)
    qInput.oninput = () => { clearB.hidden = !qInput.value; clearTimeout(qTimer); qTimer = setTimeout(() => run(false), 220) }
    qInput.onkeydown = (e) => {
      if (e.key === "Enter") { clearTimeout(qTimer); run(true); qInput.blur() }
      else if (e.key === "ArrowDown") { const f = resBox.querySelector(".rt-nav"); if (f) { f.focus(); e.preventDefault() } }
      else if (e.key === "Escape" && qInput.value) { qInput.value = ""; run(false); e.preventDefault() }
    }
    resBox.onkeydown = (e) => {
      const items = [...resBox.querySelectorAll(".rt-nav")], i = items.indexOf(document.activeElement)
      if (i < 0) return
      if (e.key === "ArrowDown" && i < items.length - 1) { items[i + 1].focus(); e.preventDefault() }
      else if (e.key === "ArrowUp") { (i > 0 ? items[i - 1] : qInput).focus(); e.preventDefault() }
      else if ((e.key === "Enter" || e.key === " ") && e.target === items[i]) { items[i].click(); e.preventDefault() }
    }
    searchBox.append(wrap)
    shown = PAGE
    run(false)
  }
  function facets(counts, total) {
    facetBox.textContent = ""
    const docs = scopeDocs()
    if ((docs.length < 2 || !counts) && !S.doc) { facetBox.hidden = true; return }          // tanpa kueri: pilihan dokumen belum berguna
    facetBox.hidden = false
    const chip = (id, label, n) => {
      const b = btn("rt-facet" + (S.doc === id ? " on" : ""), label)
      b.setAttribute("aria-pressed", S.doc === id)
      const d = id && docs.find((x) => x.id === id); if (d) b.title = `${d.docNo}, ${docTitle(d)}`
      if (n != null) b.append(el("i", null, String(n)))
      b.onclick = () => { S.doc = S.doc === id && id ? "" : id; saveSt(S); shown = PAGE; run(false); jelly(facetBox.querySelector(".rt-facet.on")) }
      facetBox.append(b)
    }
    chip("", scoped() ? `${L("Semua", "All")} ${scopeLabel()}` : L("Semua dokumen", "All documents"), counts ? total : null)
    const list = counts ? docs.filter((d) => counts[d.id] || d.id === S.doc).sort((a, b) => (counts[b.id] || 0) - (counts[a.id] || 0)) : docs
    list.forEach((d) => chip(d.id, d.docNo, counts ? counts[d.id] || 0 : null))
  }
  function run(commit) {
    if (!resBox) return
    const q = qInput.value.trim()
    if (clearB) clearB.hidden = !qInput.value
    S.q = q
    box.classList.toggle("rt-hasq", !!q)                              // ada kueri: ringkasan & figur mundur, hasil langsung di bawah kotak cari
    if (commit && q) { S.recent = [q, ...S.recent.filter((x) => x !== q)].slice(0, 8) }
    saveSt(S)
    resBox.textContent = ""
    if (!q) { facets(null); resBox.append(idle()); return }
    const t0 = performance.now()
    const all = search(index(), q, { limit: 200 })
    const counts = {}
    all.forEach((r) => { counts[r.doc.id] = (counts[r.doc.id] || 0) + 1 })
    facets(counts, all.length)
    const rs = (S.doc ? all.filter((r) => r.doc.id === S.doc) : all).slice(0, 50)
    const groups = parseQuery(q)
    const ms = performance.now() - t0
    const nDoc = new Set(rs.map((r) => r.doc.id)).size
    const head = el("div", "rt-res-h")
    const ht = el("div")
    ht.append(el("b", null, rs.length ? `${rs.length}${rs.length === 50 ? "+" : ""} ${L("pasal relevan di", "relevant clauses in")} ${nDoc} ${L("dokumen", nDoc === 1 ? "document" : "documents")}` : L("Tidak ada yang cocok", "No match")), el("small", null, `${L("Kata yang dicocokkan", "Matched words")}: ${groups.map((g) => g.raw).join(", ")}${scoped() ? ` (${scopeLabel()})` : ""}`))
    ht.title = `${nf(ms, 0)} ms`
    const view = el("div", "rt-view"); view.setAttribute("role", "group"); view.setAttribute("aria-label", L("Tampilan hasil", "Result view"))
    ;[["rel", L("Relevansi", "Relevance")], ["doc", L("Per dokumen", "By document")]].forEach(([k, lab]) => { const b = btn("rt-viewb" + ((S.view || "rel") === k ? " on" : ""), lab); b.setAttribute("aria-pressed", (S.view || "rel") === k); b.onclick = () => { S.view = k; saveSt(S); run(false); jelly(resBox.querySelector(".rt-viewb.on")) }; view.append(b) })
    head.append(ht, view)
    resBox.append(head)
    if (rs.length) { const leg = el("div", "rt-legend"); leg.append(el("mark", "rt-hl", L("kata dicari", "query word")), el("mark", "rt-val", L("nilai, ketuk untuk menetapkan", "value, tap to pin"))); resBox.append(leg) }
    if (!rs.length) {
      const e = el("div", "rt-none-box")
      e.append(el("b", null, L("Belum ketemu", "Nothing found")), el("p", null, S.doc ? L("Pencarian dibatasi pada satu dokumen. Coba “Semua dokumen”, atau kata lain yang lebih umum (mis. “beton” saja).", "Search is limited to one document. Try “All documents”, or a broader word (e.g. just “concrete”).") : L("Coba kata lain atau lebih umum (mis. “beton” saja). Kata Indonesia & Inggris dicocokkan bersama.", "Try other or broader words (e.g. just “concrete”). Indonesian & English words are matched together.")))
      resBox.append(e); return
    }
    // jawaban cepat: kalimat terbaik hasil teratas yang memuat nilai
    const top = rs.find((r) => r.values && r.values.length && r.hit === r.of) || null
    if (top) {
      const ans = el("div", "rt-ans rt-nav fx-edge"); ans.tabIndex = 0; ans.setAttribute("role", "button")
      const k = el("span", "rt-ans-k"); k.append(ico("answer"), el("span", null, L("Jawaban cepat", "Quick answer")))
      const cp = btn("rt-copy", L("Salin", "Copy"), "copy"); cp.title = L("Salin jawaban + referensi dokumen", "Copy answer + document reference")
      cp.onclick = (e) => { e.stopPropagation(); copyTo(cp, `${top.best}\n— ${refOf(top.doc, top.sec)}${docTitle(top.doc) ? " (" + docTitle(top.doc) + ")" : ""}`) }
      k.append(cp)
      const src = el("div", "rt-ans-src")
      src.append(el("small", null, L("Sumber", "Source")), docLine(top.doc), el("small", null, `${top.sec.no ? "§" + top.sec.no + " " : ""}${top.sec.title || ""}, ${L("hal.", "p.")} ${top.sec.page}. ${L("Verifikasi di dokumen sumber", "Verify in the source document")}`))
      ans.append(k, marked(top.best, groups, { cls: "rt-ans-tx", onVal: (v) => quickPin(v, top.doc, top.sec) }), src)
      ans.onclick = () => openSection(top.doc, top.sec, groups)
      resBox.append(ans)
    }
    const hit = (r, i, withDoc) => {
      const it = el("article", "rt-hit rt-nav fx-edge"); it.style.setProperty("--i", Math.min(i, 10)); it.tabIndex = 0; it.setAttribute("role", "button")
      const cov = el("span", "rt-cov" + (r.hit === r.of ? " full" : "")); cov.textContent = `${r.hit}/${r.of}`; cov.title = L("kata kueri yang cocok", "query words matched")
      const pg = el("small", "rt-pg", `${L("hal.", "p.")} ${r.sec.page}`)
      const tt = el("b", "rt-hit-t", `${r.sec.no ? "§" + r.sec.no + " " : ""}${r.sec.title || L("(tanpa judul)", "(untitled)")}`)
      const top = el("div", "rt-hit-top")
      // dengan dokumen: baris 1 = nomor + judul dokumen RTS, baris 2 = pasal; dalam kelompok dokumen: pasal langsung di baris 1
      if (withDoc) { top.append(docLine(r.doc), pg, cov); it.append(top, tt) } else { top.append(tt, pg, cov); it.append(top) }
      if (r.sec.parent) it.append(el("small", "rt-parent", r.sec.parent))
      it.append(marked(r.snippet, groups, { pre: r.pre, post: r.post, onVal: (v) => quickPin(v, r.doc, r.sec) }))
      it.onclick = () => openSection(r.doc, r.sec, groups)
      return it
    }
    const page = rs.slice(0, shown)
    if ((S.view || "rel") === "doc") {
      // kelompok per dokumen: judul dokumen RTS sebagai kepala, pasal-pasalnya di bawah (urut relevansi)
      const byDoc = new Map()
      page.forEach((r) => { if (!byDoc.has(r.doc.id)) byDoc.set(r.doc.id, []); byDoc.get(r.doc.id).push(r) })
      let i = 0, lastKey = null
      const showD = S.disc === "all" && MULTI_D, showC = S.cat === "all"                              // judul kelompok: disiplin (bila lebih dari satu) dan/atau jenis
      const dorder = [...store.allDiscs().map((x) => x.id), DISC_OTHER], corder = [...CATS.map((c) => c.id), CAT_OTHER]
      const ox = (arr, v) => { const k = arr.indexOf(v); return k < 0 ? arr.length : k }
      const keyOf = (d) => `${showD ? discId(d) : ""}|${showC ? catId(d) : ""}`
      const rc = {}; all.forEach((r) => { const k = keyOf(r.doc); rc[k] = (rc[k] || 0) + 1 })
      const ents = [...byDoc].sort((a, b) => ox(dorder, discId(a[1][0].doc)) - ox(dorder, discId(b[1][0].doc)) || ox(corder, catId(a[1][0].doc)) - ox(corder, catId(b[1][0].doc)))
      for (const [id, arr] of ents) {
        const k = keyOf(arr[0].doc)
        if ((showD || showC) && k !== lastKey) { lastKey = k; resBox.append(groupHead(showD ? discId(arr[0].doc) : null, showC ? catId(arr[0].doc) : null, `${rc[k]} ${L("pasal", rc[k] === 1 ? "clause" : "clauses")}`)) }
        const g = el("section", "rt-dgrp")
        const gh = el("div", "rt-dgrp-h")
        gh.append(docLine(arr[0].doc, "rt-docl big"), el("small", null, `${counts[id]} ${L("pasal", counts[id] === 1 ? "clause" : "clauses")}`))
        const lst = el("div", "rt-hits")
        arr.forEach((r) => lst.append(hit(r, i++, false)))
        g.append(gh, lst)
        resBox.append(g)
      }
    } else {
      const list = el("div", "rt-hits")
      page.forEach((r, i) => list.append(hit(r, i, true)))
      resBox.append(list)
    }
    if (rs.length > shown) {
      const more = btn("rt-more", `${L("Tampilkan lebih banyak", "Show more")} (${rs.length - shown})`, "chevR")
      more.onclick = () => { shown += PAGE * 2; run(false) }
      resBox.append(more)
    }
  }
  // keadaan tanpa kueri: contoh pertanyaan, riwayat, tips
  function idle() {
    const g = el("div", "rt-idle")
    const c1 = el("div", "rt-group"), c2 = el("div", "rt-group")
    c1.append(el("div", "rt-group-h", L("Contoh pertanyaan", "Example questions")))
    const go = (q) => { qInput.value = q; shown = PAGE; run(true) }
    EX().forEach(([lab, q]) => { const b = btn("rt-row"); b.append(ico("search"), el("span", null, lab), ico("chevR")); b.onclick = () => go(q); c1.append(b) })
    const h2 = el("div", "rt-group-h"); h2.append(el("span", null, L("Pencarian terakhir", "Recent searches")))
    if (S.recent.length) { const cl = btn("rt-link", L("hapus", "clear")); cl.onclick = () => { S.recent = []; saveSt(S); run(false) }; h2.append(cl) }
    c2.append(h2)
    if (S.recent.length) S.recent.slice(0, 6).forEach((q) => { const b = btn("rt-row"); b.append(ico("history"), el("span", null, q), ico("chevR")); b.onclick = () => go(q); c2.append(b) })
    else c2.append(el("p", "rt-group-e", L("Belum ada. Pencarian yang Anda kirim (Enter) muncul di sini.", "None yet. Searches you submit (Enter) appear here.")))
    const tip = el("div", "rt-tipbox")
    tip.append(ico("info"), el("span", null, L("Kata Indonesia & Inggris dicocokkan bersama: beton = concrete, selimut = cover, lantai kerja = lean concrete, baut angkur = anchor bolt, pemadatan = compaction.", "Indonesian & English words are matched together: beton = concrete, selimut = cover, lantai kerja = lean concrete, baut angkur = anchor bolt, pemadatan = compaction.")))
    c2.append(tip)
    g.append(c1, c2)
    return g
  }
  function emptyState() {
    const e = el("div", "rt-empty")
    e.append(figure("riffle"), el("h2", null, L("Belum ada dokumen RTS di iPad ini", "No RTS documents on this iPad yet")),
      el("p", null, L("Impor berkas RTS sekali. Teks dibaca & diindeks di iPad, lalu langsung bisa dicari tanpa internet.", "Import the RTS files once. Text is read & indexed on the iPad and is searchable right away, offline.")))
    const ol = el("ol", "rt-steps")
    ;[[L("Simpan", "Save"), L("Taruh berkas RTS (PDF/DOCX/XLSX) di app Files atau iCloud Drive.", "Put the RTS files (PDF/DOCX/XLSX) in the Files app or iCloud Drive.")],
      [L("Impor", "Import"), L("Ketuk kotak di bawah dan pilih semua berkasnya sekaligus.", "Tap the box below and select all files at once.")],
      [L("Cari", "Search"), L("Tanya bebas, tetapkan nilai, lalu cek kepatuhan Desain.", "Ask freely, pin values, then check Design compliance.")]].forEach(([b, s], i) => { const li = el("li"); li.append(el("i", null, String(i + 1)), el("b", null, b), el("span", null, s)); ol.append(li) })
    e.append(ol, makeDrop(true))
    return e
  }

  // ---------------------------------------------------------------- penetapan nilai
  // pemberitahuan bertumpuk (bencho Toast stack, js/bencho.js); undo → tombol Urungkan, tampil lebih lama
  function toast(msg, undo) { stackToast(msg, undo ? { action: L("Urungkan", "Undo"), onAction: undo, undo: true } : {}) }
  // jejak hapus parameter / pasal tersimpan: dibawa paket sinkron agar hapusan ikut ke perangkat lain
  const tomb = (k, id, on = true) => { S.del = S.del || {}; S.del[k] = S.del[k] || {}; if (on) S.del[k][id] = Date.now(); else delete S.del[k][id] }
  const restore = (id, prev) => () => { if (prev) { S.pins[id] = prev; tomb("pins", id, false) } else { delete S.pins[id]; tomb("pins", id) } saveSt(S); refreshPins() }
  function refreshPins() { drawParams(); drawCompliance(); drawStats() }
  // pilih parameter untuk nilai yang diketuk di hasil pencarian
  function quickPin(v, doc, sec) {
    const fit = PARAMS.filter((p) => p.kinds.includes(v.kind) && p.cmp !== "x")
    const pan = openPanel(true, refOf(doc, sec), `${L("Tetapkan", "Pin")} “${v.txt}” ${L("sebagai…", "as…")}`)
    const list = el("div", "rt-pick")
    ;(fit.length ? fit : PARAMS).forEach((p) => {
      const b = btn("rt-pick-b"); const tx = el("span"); tx.append(el("b", null, L(...p.lab)), el("small", null, S.pins[p.id] ? `${L("sekarang", "now")}: ${S.pins[p.id].txt}` : L(...PARAM_GROUPS[p.grp])))
      b.append(tx, ico("chevR")); b.onclick = () => { pin(p, v, doc, sec); killSheet() }; list.append(b)
    })
    pan.append(list)
  }
  function pin(p, v, doc, sec) {
    const prev = S.pins[p.id]
    const num = v.kind === "num" ? v.v : pinNumber({ txt: v.grade || v.txt }, p)
    S.pins[p.id] = { txt: v.grade || v.txt, num: num != null && isFinite(num) ? Math.round(num * 1000) / 1000 : null, src: doc ? refOf(doc, sec) : L("manual", "manual"), doc: doc ? doc.id : "", at: Date.now() }
    tomb("pins", p.id, false); saveSt(S); refreshPins()
    toast(`✓ ${L(...p.lab)} = ${S.pins[p.id].txt}`, restore(p.id, prev))
  }
  function unpin(p) {
    const prev = S.pins[p.id]; if (!prev) return
    delete S.pins[p.id]; tomb("pins", p.id); saveSt(S); refreshPins()
    toast(`${L("Dilepas", "Unpinned")}: ${L(...p.lab)}`, restore(p.id, prev))
  }

  // ---------------------------------------------------------------- parameter kunci (daftar ringkas + panel detail)
  const stOf = (p) => (S.pins[p.id] ? "pinned" : candsOf(p).length ? "sugg" : "none")
  const PF = () => [["all", L("Semua", "All")], ["pinned", L("Ditetapkan", "Pinned")], ["sugg", L("Ada saran", "Suggested")], ["none", L("Tidak ditemukan", "Not found")]]
  function drawParams() {
    paramBox.textContent = ""
    const docs = DOCS || []
    const st = Object.fromEntries(PARAMS.map((p) => [p.id, stOf(p)]))
    const cnt = { all: PARAMS.length, pinned: 0, sugg: 0, none: 0 }
    for (const k of Object.values(st)) cnt[k]++
    if (!PF().some(([k]) => k === S.pf)) S.pf = "all"
    const head = el("div", "rt-ph")
    head.append(el("h2", null, L("Parameter kunci desain", "Key design parameters")), el("small", null, `${cnt.pinned}/${PARAMS.length} ${L("ditetapkan", "pinned")}`))
    // kemajuan: satu bilah bertumpuk (ditetapkan, ada saran, tidak ditemukan); jumlahnya tertulis di saringan di bawahnya
    const prog = el("div", "rt-pbar")
    prog.setAttribute("role", "progressbar"); prog.setAttribute("aria-valuemin", 0); prog.setAttribute("aria-valuemax", PARAMS.length); prog.setAttribute("aria-valuenow", cnt.pinned); prog.setAttribute("aria-label", L("Parameter ditetapkan", "Pinned parameters"))
    for (const k of ["pinned", "sugg", "none"]) if (cnt[k]) { const s = el("i", "s-" + k); s.style.flexGrow = cnt[k]; prog.append(s) }
    const seg = el("div", "rt-seg"); seg.setAttribute("role", "group"); seg.setAttribute("aria-label", L("Saring parameter", "Filter parameters"))
    PF().forEach(([k, lab]) => { const b = btn("rt-segb" + (S.pf === k ? " on" : ""), lab); b.append(el("i", null, String(cnt[k]))); b.setAttribute("aria-pressed", S.pf === k); b.onclick = () => { S.pf = k; saveSt(S); drawParams(); jelly(paramBox.querySelector(".rt-segb.on")) }; seg.append(b) })
    paramBox.append(head, prog, seg, el("p", "dz-note", docs.length
      ? L("Ketuk baris untuk melihat kandidat & pasal sumbernya, atau ketuk nilai saran untuk langsung menetapkannya. Nilai saran hanya kandidat, jadi selalu baca pasalnya.", "Tap a row to see candidates & their source clause, or tap a suggested value to pin it right away. Suggestions are only candidates, so always read the clause.")
      : L("Impor dokumen RTS di tab Pustaka agar nilai dicari otomatis. Nilai juga bisa diisi manual.", "Import RTS documents in the Library tab for automatic suggestions. Values can also be typed in.")))
    if (scoped()) paramBox.append(el("p", "rt-scopenote", L(`Kandidat dicari hanya di dokumen ${scopeLabel()}. Pilih “Semua” pada Disiplin / Jenis untuk mencari di semuanya.`, `Candidates are searched only in ${scopeLabel()} documents. Choose “All” in Discipline / Type to search everything.`)))
    let any = false
    for (const [g, gl] of Object.entries(PARAM_GROUPS)) {
      const ps = PARAMS.filter((p) => p.grp === g)
      const vis = ps.filter((p) => S.pf === "all" || st[p.id] === S.pf)
      if (!vis.length) continue
      any = true
      const sec = el("section", "rt-pgrp")
      const gh = el("div", "rt-group-h"); gh.append(el("span", null, L(...gl)), el("small", null, `${ps.filter((p) => S.pins[p.id]).length}/${ps.length}`))
      const grp = el("div", "rt-group")
      vis.forEach((p) => {
        const pinv = S.pins[p.id], c0 = candsOf(p)[0]
        const r = el("div", "rt-prow s-" + st[p.id]); r.tabIndex = 0; r.setAttribute("role", "button")
        const dot = el("span", "rt-dot"); dot.title = st[p.id] === "pinned" ? L("ditetapkan", "pinned") : st[p.id] === "sugg" ? L("ada saran", "suggested") : L("tidak ditemukan", "not found")
        const tx = el("span", "rt-ptx")
        tx.append(el("b", null, L(...p.lab)), el("small", null, pinv ? pinv.src : c0 ? refOf(c0.doc, c0.sec) : docs.length ? L("Tidak ditemukan otomatis, isi manual atau cari", "Not found automatically, type it or search") : L("Belum ada dokumen", "No documents yet")))
        const val = el("span", "rt-pval")
        if (pinv) val.append(el("span", "rt-pinv", pinv.txt))
        else if (c0 && c0.vals[0]) {
          const sg = btn("rt-sugg", c0.vals[0].grade || c0.vals[0].txt, "pin"); sg.title = L("Ketuk untuk menetapkan saran ini", "Tap to pin this suggestion")
          sg.onclick = (e) => { e.stopPropagation(); pin(p, c0.vals[0], c0.doc, c0.sec) }
          val.append(sg)
        } else val.append(el("span", "rt-dash", "–"))
        const chev = el("span", "rt-chev"); chev.append(ico("chevR"))
        r.append(dot, tx, val, chev)
        r.onclick = () => openParam(p)
        r.onkeydown = (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === r) { e.preventDefault(); openParam(p) } }
        grp.append(r)
      })
      sec.append(gh, grp)
      paramBox.append(sec)
    }
    if (!any) paramBox.append(el("p", "rt-group-e", L("Tidak ada parameter pada saringan ini.", "No parameters match this filter.")))
    if (tab === "param") placeExp()
    tabBadge.param.textContent = `${cnt.pinned}/${PARAMS.length}`
  }
  function openParam(p) {
    const pinv = S.pins[p.id], cands = candsOf(p), grpQ = parseQuery(p.q)
    const pan = openPanel(false, L(...PARAM_GROUPS[p.grp]), L(...p.lab), p.unit ? `${L("satuan", "unit")}: ${p.unit}${p.cmp === "min" ? " · " + L("desain ≥ RTS", "design ≥ RTS") : p.cmp === "max" ? " · " + L("desain ≤ RTS", "design ≤ RTS") : ""}` : "")
    const b = el("div", "rt-pan-b plain")
    // nilai saat ini
    const cur = el("div", "rt-cur" + (pinv ? " on" : ""))
    if (pinv) {
      const ct = el("div"); ct.append(el("small", null, L("Nilai RTS ditetapkan", "Pinned RTS value")), el("b", null, pinv.txt), el("small", null, pinv.src))
      const bx = btn("rt-btn danger", L("Lepas", "Unpin"), "close"); bx.onclick = () => { killSheet(); unpin(p) }
      cur.append(ct, bx)
    } else cur.append(el("span", null, L("Belum ditetapkan. Pilih nilai dari kandidat di bawah, atau isi manual.", "Not pinned yet. Pick a value from the candidates below, or type one in.")))
    // isi manual (tanpa dialog prompt)
    const f = el("form", "rt-man")
    const mi = el("input"); mi.type = "text"; mi.value = pinv ? pinv.txt : ""; mi.placeholder = p.unit ? L(`mis. 28 ${p.unit}`, `e.g. 28 ${p.unit}`).replace("28 mm", "75 mm").replace("28 m/s", "33 m/s").replace("28 %", "95 %") : L("nilai / spesifikasi", "value / specification"); mi.setAttribute("aria-label", L("Nilai manual", "Manual value"))
    const ms = btn("rt-btn pri", L("Tetapkan", "Pin"), "pin"); ms.type = "submit"
    f.append(mi, ms)
    f.onsubmit = (e) => { e.preventDefault(); const v = mi.value.trim(); killSheet(); if (!v) { unpin(p); return } const ev = extractValues(v)[0]; pin(p, ev || { txt: v, v: parseFloat(v.replace(",", ".")), unit: p.unit, kind: "other" }, null, null) }
    b.append(cur, el("div", "rt-sub", L("Isi manual", "Type a value")), f)
    b.append(el("div", "rt-sub", cands.length ? `${L("Kandidat dari RTS", "Candidates from RTS")} (${cands.length})` : L("Kandidat dari RTS", "Candidates from RTS")))
    if (!cands.length) b.append(el("p", "rt-group-e", (DOCS || []).length ? L("Tidak ditemukan otomatis. Coba cari dengan kata lain.", "Not found automatically. Try searching with other words.") : L("Impor dokumen RTS dulu di tab Pustaka.", "Import RTS documents in the Library tab first.")))
    cands.forEach((r) => {
      const cd = el("div", "rt-cand")
      cd.append(marked(r.best, grpQ, { cls: "rt-cand-tx", plain: p.kinds.includes("num"), onVal: (v) => { killSheet(); pin(p, v, r.doc, r.sec) } }))
      const ft = el("div", "rt-cand-f")
      const more = btn("rt-link", L("lihat pasal", "view clause"), "chevR"); more.onclick = () => openSection(r.doc, r.sec, grpQ, (v, d, s) => pin(p, v, d, s))
      const fs = el("div", "rt-cand-src"); fs.append(docLine(r.doc), el("small", null, `${r.sec.no ? "§" + r.sec.no + " " : ""}${r.sec.title || ""} · ${L("hal.", "p.")} ${r.sec.page}`))
      ft.append(fs, more)
      cd.append(ft)
      b.append(cd)
    })
    const acts = el("div", "rt-acts rt-pan-f")
    const bs = btn("rt-btn", L("Cari di RTS", "Search RTS"), "search")
    bs.onclick = () => { killSheet(); if (!qInput) return setTab("cari", true); qInput.value = p.q; shown = PAGE; run(true); setTab("cari", true) }
    acts.append(bs)
    pan.append(el("p", "rt-tip", L("Ketuk nilai bergaris pada kandidat untuk menetapkannya. Kandidat bisa saja nilai untuk elemen lain, jadi baca pasal sumbernya.", "Tap an underlined value in a candidate to pin it. A candidate may refer to another element, so read its source clause.")), b, acts)
  }

  // ---------------------------------------------------------------- cek kepatuhan Desain
  let cmpRows = [], cmpReady = false, cmpUndo = null, cmpTxt = null
  // semua modul Desain dihitung dengan nilai RTS yang ditetapkan → baris "Persyaratan RTS" tiap modul (js/desain/rtsreq.js)
  async function drawCompliance() {
    let D, R
    try { [D, R] = await Promise.all([import("./desain_ui.js"), import("./desain/rtsreq.js")]) } catch (e) { cmpBox.textContent = ""; cmpBox.append(el("div", "err", e.message)); return }
    cmpBox.textContent = ""; cmpTxt = { val: R.valTxt, lim: R.limTxt }
    let all = null
    try { all = D.runAll(lang.cur, { pins: S.pins }) } catch (e) { console.error(e); cmpBox.append(el("div", "err", e.message)); return }
    const seen = new Set(), PROJ_HREF = { wind: "#/desain", fs: "#/tanah" }
    cmpRows = []
    for (const { m, out } of all.mods) {
      for (const r of (out && out.rts) || []) {
        const proj = r.tgt === "proj" || r.tgt === "site"
        if (proj) { const k = r.pid + "|" + r.key; if (seen.has(k)) continue; seen.add(k) }
        cmpRows.push({ r, ok: r.ok, mod: m.id, where: `${proj ? L("Proyek", "Project") : m.title().split(" (")[0]} · ${r.lab}`, href: proj ? PROJ_HREF[r.pid] || "#/desain/" + m.id : "#/desain/" + m.id })
      }
    }
    cmpReady = true
    const nb = cmpRows.filter((r) => r.ok === false).length, nok = cmpRows.filter((r) => r.ok).length, nq = cmpRows.filter((r) => r.ok == null).length
    const head = el("div", "rt-ph")
    head.append(el("h2", null, L("Kepatuhan Desain terhadap RTS", "Design compliance with RTS")), el("small", null, cmpRows.length ? (nb ? `${nb} ${L("tidak sesuai", "not meeting")}` : L("semua sesuai", "all meeting")) : L("belum ada nilai RTS", "no RTS values yet")))
    cmpBox.append(head)
    if (!cmpRows.length) {
      const e = el("div", "rt-none-box")
      const go = btn("rt-btn pri", L("Buka Parameter", "Open Parameters"), "list"); go.onclick = () => setTab("param", true)
      e.append(el("b", null, L("Belum ada yang bisa dicek", "Nothing to check yet")), el("p", null, L("Tetapkan dulu nilai RTS — fc', fy, selimut, kedalaman pondasi, baut angkur, mutu baja, mutu tiang baja, elektroda las, FS, penurunan izin, kecepatan angin, pemadatan, CBR, atau kecepatan aliran, kemiringan & jagaan drainase. Masukan ke-14 modul Desain lalu dicek otomatis di sini dan di halaman hasil tiap modul.", "Pin RTS values first — fc', fy, cover, foundation depth, anchor bolts, steel grade, steel pile grade, weld electrode, FS, allowable settlement, wind speed, compaction, CBR, or drainage flow velocity, slope & freeboard. Inputs of all 14 Design modules are then checked here automatically and on each module's results page.")), go)
      cmpBox.append(e)
    } else {
      const sum = el("div", "rt-kpis")
      ;[[L("Dicek", "Checked"), cmpRows.length, ""], [L("Sesuai RTS", "Meets RTS"), nok, "ok"], [L("Tidak sesuai", "Not meeting"), nb, nb ? "bad" : ""], [L("Periksa manual", "Check manually"), nq, nq ? "warn" : ""]].forEach(([k, v, c]) => { const t = el("div", "rt-kpi " + c); t.append(el("span", null, k), el("b", null, String(v))); sum.append(t) })
      const tw = el("div", "dz-tw rt-tablew"), tb = el("table", "dz-res rt-cmp")
      const hr = el("tr"); [L("Parameter", "Parameter"), L("Lokasi masukan", "Input location"), L("Nilai desain", "Design value"), L("Syarat RTS", "RTS requirement"), L("Status", "Status")].forEach((h) => hr.append(el("th", null, h))); tb.append(hr)
      // yang tidak sesuai di atas
      ;[...cmpRows].sort((a, b) => (a.ok === false ? 0 : a.ok == null ? 1 : 2) - (b.ok === false ? 0 : b.ok == null ? 1 : 2)).forEach((x) => {
        const r = x.r, tr = el("tr", x.ok === false ? "bad" : "")
        const a = el("a", null, x.where); a.href = x.href
        const tdW = el("td"); tdW.append(a)
        const st = el("td"); st.append(el("span", "rt-st " + (x.ok === true ? "uok" : x.ok === false ? "ubad" : "uwarn"), x.ok === true ? "✓ OK" : x.ok === false ? L("✕ tidak sesuai", "✕ not meeting") : L("? periksa", "? check")))
        tr.append(el("td", null, r.plab), tdW, el("td", "r", R.valTxt(r)), el("td", null, R.limTxt(r)), st)
        tb.append(tr)
      })
      tw.append(tb)
      cmpBox.append(sum, tw)
      // terapkan semua nilai RTS yang bisa diterapkan ke masukan modul & data proyek (dengan urungkan)
      const fixable = all.mods.reduce((n, { out }) => n + ((out && out.rts) || []).filter((r) => r.ok === false && r.apply).length, 0)
      if (cmpUndo) {
        const u = el("div", "dz-rts-done"); u.append(el("b", null, L(`${cmpUndo.list.length} nilai RTS diterapkan ke masukan Desain:`, `${cmpUndo.list.length} RTS values applied to Design inputs:`)))
        const ul = el("ul"); cmpUndo.list.slice(0, 40).forEach((t) => ul.append(el("li", null, t))); u.append(ul)
        const ub = btn("rt-btn", L("Urungkan", "Undo"), "close")
        ub.onclick = () => { try { for (const [k, v] of Object.entries(cmpUndo.raw)) { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v) } } catch (e) { /* tanpa penyimpanan */ } cmpUndo = null; drawCompliance() }
        u.append(ub); cmpBox.append(u)
      }
      if (fixable) {
        const go = btn("rt-btn pri", L(`Terapkan nilai RTS ke masukan Desain (${fixable})`, `Apply RTS values to Design inputs (${fixable})`), "check")
        go.onclick = async () => {
          const keys = ["ymd.desain.v1", "ymd.project.v1"], raw = {}
          try { for (const k of keys) raw[k] = localStorage.getItem(k) } catch (e) { return }
          const [{ saveState }, { projSave }] = await Promise.all([import("./desain/ui.js"), import("./project.js")])
          const list = []
          for (const { m, out } of all.mods) {
            const rows = ((out && out.rts) || []).filter((r) => r.ok === false && r.apply)
            for (const t of R.applyRows(rows, { st: all.S.m[m.id], P: all.P, site: all.S.site })) list.push(`${m.title().split(" (")[0]} · ${t}`)
          }
          saveState(all.S); projSave(all.P)
          cmpUndo = { raw, list }
          drawCompliance()
        }
        cmpBox.append(go)
      }
      cmpBox.append(el("p", "dz-note", L("Arah pembanding: fc', selimut, kedalaman, FS, angin, pemadatan, CBR, jagaan, V min & kemiringan → nilai desain ≥ RTS; fy, Fy baja/tiang, FEXX las, penurunan izin & V maks → nilai desain ≤ RTS (memakai mutu lebih tinggi dari yang disyaratkan tidak aman); baut angkur → mutu sama. Hasil yang sama muncul sebagai grup \"Persyaratan RTS\" di hasil, lembar hitung, PDF & Excel tiap modul. Ketuk lokasi masukan untuk membuka modulnya. K-xxx → fc' ≈ 0,083·K MPa; ASTM Grade N (ksi) ≈ 6,895·N MPa.", "Comparison: fc', cover, depth, FS, wind, compaction, CBR, freeboard, min V & slope → design value ≥ RTS; fy, steel/pile Fy, weld FEXX, allowable settlement & max V → design value ≤ RTS (using a higher grade than specified is unsafe); anchor bolts → same grade. The same results appear as the \"RTS requirements\" group in each module's results, calc sheet, PDF & Excel. Tap an input location to open its module. K-xxx → fc' ≈ 0.083·K MPa; ASTM Grade N (ksi) ≈ 6.895·N MPa.")))
    }
    if (tab === "cek") placeExp()
    tabBadge.cek.textContent = cmpRows.length ? (nb ? String(nb) : "✓") : ""
    tabBadge.cek.className = "rt-tab-n" + (nb ? " bad" : cmpRows.length ? " ok" : "")
    drawStats()
  }

  // ---------------------------------------------------------------- ringkasan bento
  function drawStats() {
    const docs = DOCS || [], nSec = docs.reduce((a, d) => a + d.secs.length, 0)
    const nPin = PARAMS.filter((p) => S.pins[p.id]).length, nSug = docs.length ? PARAMS.filter((p) => !S.pins[p.id] && candsOf(p).length).length : 0
    const set = (k, v, s) => { const T = tiles[k]; if (T.v.dataset.v !== String(v)) { T.v.dataset.v = String(v); roll(T.v, v) } T.s.textContent = s }
    const dcc = discCounts(false), cc = catCounts(false)
    const dsplit = [...store.allDiscs().map((d) => [d.lab, dcc[d.id] || 0]), [["Lainnya", "Other"], dcc[DISC_OTHER] || 0]].filter(([, n]) => n).map(([lab, n]) => `${n}\u00A0${L(...lab)}`).join(" · ")
    const csplit = [...CATS.map((c) => [c.lab, cc[c.id] || 0]), [["Lainnya", "Other"], cc[CAT_OTHER] || 0]].filter(([, n]) => n).map(([lab, n]) => `${n}\u00A0${L(...lab)}`).join(" · ")
    set("docs", docs.length, docs.length ? `${dsplit}\n${csplit}` : L("ketuk untuk impor", "tap to import"))
    tiles.docs.t.title = docs.length ? `${nSec} ${L("pasal terindeks", "clauses indexed")}` : ""
    set("pins", nPin, `${L("dari", "of")} ${PARAMS.length} ${L("parameter", "parameters")}`)
    ring.lastChild.setAttribute("stroke-dasharray", `${(nPin / PARAMS.length) * 100} 100`); ring.style.display = nPin ? "" : "none"
    set("sugg", nSug, docs.length ? `${L("parameter punya kandidat nilai", "parameters with candidate values")}${scoped() ? " · " + scopeLabel() : ""}` : L("impor dokumen dulu", "import documents first"))
    const nb = cmpRows.filter((r) => r.ok === false).length
    const T = tiles.cmp
    T.t.classList.toggle("bad", nb > 0); T.t.classList.toggle("ok", cmpReady && cmpRows.length > 0 && !nb)
    if (!cmpReady || !cmpRows.length) set("cmp", "–", cmpReady ? L("tetapkan nilai RTS dulu", "pin RTS values first") : "")
    else if (nb) set("cmp", nb, L("masukan tidak sesuai RTS", "inputs not meeting RTS"))
    else set("cmp", "✓", `${cmpRows.length} ${L("masukan sesuai RTS", "inputs meet RTS")}`)
    tabBadge.pustaka.textContent = docs.length ? String(docs.length) : ""
  }

  // ---------------------------------------------------------------- ekspor (Excel/PDF): parameter RTS & kepatuhan
  function out() {
    const rowsP = PARAMS.map((p) => { const v = S.pins[p.id]; return [L(...PARAM_GROUPS[p.grp]), L(...p.lab), v ? v.txt : "–", v ? v.src : L("belum ditetapkan", "not pinned")] })
    const rowsC = cmpRows.map((x) => [x.r.plab, x.where, cmpTxt.val(x.r), cmpTxt.lim(x.r), x.ok === true ? "OK" : x.ok === false ? "NOT OK" : L("periksa", "check")])
    const dids = store.allDiscs().map((x) => x.id), dixOf = (d) => { const k = dids.indexOf(discId(d)); return k < 0 ? 99 : k }
    const docs = (DOCS || []).slice().sort((a, b) => dixOf(a) - dixOf(b) || CATS.findIndex((c) => c.id === catId(a)) - CATS.findIndex((c) => c.id === catId(b)) || fold(a.docNo).localeCompare(fold(b.docNo))).map((d) => [d.docNo, L(...discLab(discId(d), store.allDiscs())), L(...catLab(catId(d))), d.rev || "", docTitle(d), d.fileName || "", d.pages, d.secs.length])
    return {
      file: "RTS_Parameter", suite: "RTS", title: L("Parameter Desain menurut Rokan Technical Standard", "Design Parameters per Rokan Technical Standard"), sub: `${Object.keys(S.pins).length} ${L("parameter ditetapkan", "parameters pinned")} · ${(DOCS || []).length} ${L("dokumen RTS", "RTS documents")}`, refs: "Rokan Technical Standard (RTS)",
      metrics: [{ lab: L("Parameter ditetapkan", "Pinned parameters"), val: Object.keys(S.pins).length }, { lab: L("Dicek", "Checked"), val: cmpRows.length }, { lab: L("Tidak sesuai", "Not meeting"), val: cmpRows.filter((r) => r.ok === false).length }],
      checks: [], kv: [],
      tables: [{ title: L("Parameter kunci & sumber RTS", "Key parameters & RTS source"), cols: [L("Kelompok", "Group"), L("Parameter", "Parameter"), L("Nilai RTS", "RTS value"), L("Sumber (dokumen · pasal · halaman)", "Source (document · clause · page)")], rows: rowsP, align: ["l", "l", "l", "l"] },
        ...(rowsC.length ? [{ title: L("Kepatuhan masukan Desain", "Design input compliance"), cols: [L("Parameter", "Parameter"), L("Lokasi", "Location"), L("Desain", "Design"), "RTS", L("Status", "Status")], rows: rowsC, align: ["l", "l", "r", "l", "l"] }] : []),
        ...(docs.length ? [{ title: L("Dokumen RTS di perangkat", "RTS documents on device"), cols: [L("No. dokumen", "Document no."), L("Disiplin", "Discipline"), L("Jenis", "Type"), "Rev.", L("Judul", "Title"), L("Berkas", "File"), L("Hal.", "Pages"), L("Pasal", "Clauses")], rows: docs, dec: [null, null, null, null, null, null, 0, 0], align: ["l", "l", "l", "l", "l", "l", "r", "r"] }] : [])],
      notes: [L("Nilai RTS ditetapkan pengguna dari pasal yang dikutip; verifikasi terhadap revisi RTS yang berlaku dan Design Basis proyek.", "RTS values are pinned by the user from the quoted clauses; verify against the governing RTS revision and the project Design Basis.")],
      drawings: [], steps: [], combos: [], cases: {},
    }
  }

  // ---------------------------------------------------------------- pintasan papan ketik
  if (keyHandler) removeEventListener("keydown", keyHandler)
  keyHandler = (e) => {
    if (!box.isConnected) { removeEventListener("keydown", keyHandler); keyHandler = null; return }
    if (document.querySelector(".rt-viewer, dialog.cmd[open]")) return
    if (e.key === "Escape" && !sheet.hidden) { killSheet(); e.preventDefault(); return }
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "") || document.activeElement?.isContentEditable
    if (!sheet.hidden) return
    if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey) {                     // ⌘K = palet perintah app; "/" = kolom cari RTS
      e.preventDefault()
      if (tab !== "cari") setTab("cari", true)
      if (qInput) { qInput.focus(); qInput.select() }
    }
  }
  addEventListener("keydown", keyHandler)

  function drawAll() { drawScope(); drawSearch(); drawParams(); drawCompliance(); drawLib(); exportBar(expBox, out, { project: projLoad().info }); drawStats(); setTab(tab); reveal(box) }
  // kerangka sementara saat pustaka dimuat
  Object.values(tiles).forEach((T) => T.t.classList.add("sk"))
  searchBox.append(el("p", "rt-shimmer rt-loading", L("Memuat pustaka RTS…", "Loading RTS library…")))
  for (let i = 0; i < 3; i++) searchBox.append(el("div", "rt-skel sk"))
  setTab(tab)
  loadDocs().then(() => { if (!box.isConnected) return; Object.values(tiles).forEach((T) => T.t.classList.remove("sk")); searchBox.textContent = ""; drawAll(); repairTitles() })
}
