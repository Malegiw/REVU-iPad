// Palet perintah: ⌘K / Ctrl+K atau tombol "Cari" di kepala. Lompat ke halaman, modul & aksi tanpa menelusuri menu.
// Pola bencho.dev "Command bar" (MIT): palet tumbuh dari tombol pemicunya; ditambah pola GitHub command palette (grup, sorot huruf cocok,
// riwayat terakhir dipakai, papan ketik ↑ ↓ ⏎ Esc). Vanilla JS, dipakai bersama YMD-CAL dan YMD-RTS; gaya di css/primer.css.
//
// mountPalette({ trigger, items, labels, recentKey })
//   items(q) → [{ id, group, label, hint?, icon? (Element), keys? (kata kunci tambahan), always? (tampil bila q tidak kosong), run() }]
//   labels: { ph, empty, nav, open, close, recent } atau fungsi yang mengembalikannya   recentKey: kunci localStorage riwayat (opsional)
//   onOpen: dipanggil tiap palet dibuka; bila mengembalikan Promise, daftar digambar ulang setelah selesai (mis. daftar dokumen dari IndexedDB)

const fold = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e }
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches
const SVG_SEARCH = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>'

// skor kecocokan: awal teks > awal kata > potongan > kata kunci > urutan huruf (fuzzy). Kembalikan [skor, awal, panjang] untuk sorotan.
export function score(label, keys, q) {
  const L0 = fold(label), Q = fold(q).trim()
  if (!Q) return [1, -1, 0]
  const i = L0.indexOf(Q)
  if (i === 0) return [100 - L0.length / 100, 0, Q.length]
  if (i > 0) return [(/[\s·/(-]/.test(L0[i - 1]) ? 80 : 60) - i / 100, i, Q.length]
  const K = fold(keys)
  if (K && Q.split(/\s+/).every((w) => K.includes(w) || L0.includes(w))) return [45, -1, 0]
  let j = 0, gaps = 0, last = -1
  for (let k = 0; k < L0.length && j < Q.length; k++) { if (L0[k] === Q[j]) { if (last >= 0) gaps += k - last - 1; last = k; j++ } }
  if (j === Q.length && Q.length >= 2) return [Math.max(5, 30 - gaps), -1, 0]
  return [0, -1, 0]
}

export function mountPalette({ trigger, items, labels = {}, recentKey = "", onOpen = null }) {
  const DEF = { ph: "Cari halaman, modul, aksi…", empty: "Tidak ada yang cocok", nav: "pilih", open: "buka", close: "tutup", recent: "Terakhir dipakai" }
  let T = { ...DEF, ...(typeof labels === "function" ? labels() : labels) }               // teks dibaca ulang tiap dibuka (bahasa bisa berganti)
  const dlg = mk("dialog", "cmd")
  const head = mk("div", "cmd-head"); head.insertAdjacentHTML("beforeend", SVG_SEARCH)
  const inp = mk("input"); inp.type = "text"; inp.setAttribute("role", "combobox"); inp.setAttribute("aria-expanded", "true"); inp.setAttribute("aria-autocomplete", "list")
  inp.autocomplete = "off"; inp.spellcheck = false; inp.setAttribute("autocapitalize", "off"); inp.setAttribute("enterkeyhint", "go")
  const list = mk("ul", "cmd-list"); list.id = "cmd-list"; list.setAttribute("role", "listbox"); inp.setAttribute("aria-controls", list.id)
  const foot = mk("div", "cmd-foot")
  head.append(inp); dlg.append(head, list, foot)
  document.body.append(dlg)
  let rows = [], act = 0
  const getRecent = () => { try { const a = JSON.parse(localStorage.getItem(recentKey) || "[]"); return Array.isArray(a) ? a.map(String).slice(0, 5) : [] } catch (e) { return [] } }
  const putRecent = (id) => { if (!recentKey || !id) return; try { localStorage.setItem(recentKey, JSON.stringify([id, ...getRecent().filter((x) => x !== id)].slice(0, 5))) } catch (e) { /* tanpa penyimpanan */ } }

  function label(it, at, n) {
    const b = mk("b")
    if (at >= 0 && n) { b.append(document.createTextNode(it.label.slice(0, at)), mk("mark", null, it.label.slice(at, at + n)), document.createTextNode(it.label.slice(at + n))) } else b.textContent = it.label
    return b
  }
  function draw() {
    const q = inp.value.trim(), all = items(q) || []
    list.textContent = ""; rows = []
    let shown
    if (!q) {
      const rec = getRecent(), byId = new Map(all.map((x) => [x.id, x]))
      const recent = rec.map((id) => byId.get(id)).filter(Boolean).map((x) => ({ ...x, group: T.recent }))
      shown = [...recent, ...all.filter((x) => !x.always)].map((it) => ({ it, at: -1, n: 0 }))
    } else {
      shown = all.filter((x) => !x.always).map((it) => { const [s, at, n] = score(it.label, `${it.keys || ""} ${it.hint || ""} ${it.group || ""}`, q); return { it, s, at, n } })
        .filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 30)
      // grup tetap berurutan menurut kecocokan terbaik di grup itu
      const order = []; for (const x of shown) if (!order.includes(x.it.group)) order.push(x.it.group)
      shown = order.flatMap((g) => shown.filter((x) => x.it.group === g))
      shown.push(...all.filter((x) => x.always).map((it) => ({ it, at: -1, n: 0 })))
    }
    let g0 = null
    shown.forEach(({ it, at, n }, i) => {
      if (it.group !== g0) { g0 = it.group; const h = mk("li", "cmd-grp", g0); h.setAttribute("role", "presentation"); list.append(h) }
      const li = mk("li", "cmd-it"); li.id = "cmd-o" + i; li.setAttribute("role", "option")
      if (it.icon) li.append(it.icon.cloneNode(true))
      li.append(label(it, at, n)); if (it.hint) li.append(mk("small", null, it.hint))
      li.onpointermove = () => { if (act !== i) setAct(i, false) }
      li.onclick = () => go(i)
      list.append(li); rows.push({ li, it })
    })
    if (!rows.length) { const e = mk("li", "cmd-empty", T.empty); e.setAttribute("role", "presentation"); list.append(e) }
    setAct(0, true)
  }
  function setAct(i, scroll) {
    if (!rows.length) { inp.removeAttribute("aria-activedescendant"); return }
    act = (i + rows.length) % rows.length
    rows.forEach((r, k) => r.li.setAttribute("aria-selected", String(k === act)))
    inp.setAttribute("aria-activedescendant", rows[act].li.id)
    if (scroll) rows[act].li.scrollIntoView({ block: "nearest" })
  }
  function go(i) { const r = rows[i]; if (!r) return; putRecent(r.it.id); close(() => r.it.run()) }
  inp.oninput = draw
  inp.onkeydown = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setAct(act + 1, true) }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAct(act - 1, true) }
    else if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); go(act) }
    else if (e.key === "Tab") { e.preventDefault(); setAct(act + (e.shiftKey ? -1 : 1), true) }
  }
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); close() })
  dlg.addEventListener("click", (e) => { if (e.target === dlg) close() })            // ketuk latar = tutup

  let closing = false
  function close(after) {
    if (!dlg.open || closing) { if (after) after(); return }
    const done = () => { closing = false; dlg.classList.remove("out"); dlg.close(); if (after) after(); else if (trigger && trigger.isConnected) trigger.focus({ preventScroll: true }) }
    if (reduced()) return done()
    closing = true; dlg.classList.add("out")
    dlg.addEventListener("animationend", done, { once: true }); setTimeout(() => { if (closing) done() }, 260)
  }
  function open() {
    if (dlg.open) { inp.select(); return }
    T = { ...DEF, ...(typeof labels === "function" ? labels() : labels) }; dlg.setAttribute("aria-label", T.ph)
    foot.textContent = ""
    for (const [k, t] of [["↑↓", T.nav], ["⏎", T.open], ["esc", T.close]]) { const s = mk("span"); s.append(mk("kbd", null, k), document.createTextNode(t)); foot.append(s) }
    inp.placeholder = T.ph; inp.value = ""
    // tumbuh dari tombol pemicu (bila terlihat)
    const r = trigger && trigger.getBoundingClientRect()
    if (r && r.width) { const cx = innerWidth / 2, cy = innerHeight * 0.1 + 40; dlg.style.setProperty("--cmd-dx", `${Math.round((r.left + r.width / 2 - cx) * 0.35)}px`); dlg.style.setProperty("--cmd-dy", `${Math.round((r.top + r.height / 2 - cy) * 0.35)}px`) }
    draw(); dlg.showModal(); inp.focus()
    const pr = onOpen && onOpen(); if (pr && pr.then) pr.then(() => { if (dlg.open && !closing) { const k = act; draw(); setAct(k, false) } }).catch(() => {})
  }
  if (trigger) trigger.addEventListener("click", open)
  addEventListener("keydown", (e) => {
    if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey) && !e.altKey) { e.preventDefault(); if (dlg.open) close(); else open() }
  })
  return { open, close, el: dlg }
}

// tombol pemicu bergaya kolom cari GitHub ("Cari atau lompat ke…  ⌘K")
export function paletteTrigger(text, aria) {
  const b = mk("button", "cmd-trig"); b.type = "button"; b.setAttribute("aria-label", aria || text); b.setAttribute("aria-haspopup", "dialog"); b.setAttribute("aria-keyshortcuts", "Meta+K Control+K")
  b.insertAdjacentHTML("beforeend", SVG_SEARCH)
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
  b.append(mk("span", null, text), mk("kbd", null, mac ? "⌘K" : "Ctrl K"))
  return b
}
