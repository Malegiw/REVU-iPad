// Blok interaksi dari bencho.dev, versi vanilla JS. Berkas ini SAMA PERSIS di YMD-RTS (Code Finding) dan YMD-CAL. Sumber: blok GRATIS di github.com/cabralorenzo/bencho
// (MIT, © 2026 Lorenzo Cabra; teks lisensi lengkap: js/vendor/LICENSE-bencho.txt). Aslinya komponen React + framer-motion; di sini ditulis
// ulang tanpa pustaka luar, warnanya dari token tema app (Stone & Ink, Raven & Poppy, Koral & Grafit, terang/gelap), teksnya ID/EN, dan setiap
// gerak punya cabang prefers-reduced-motion. Gaya: css/bencho.css.
//   slideConfirm / armSlide  ← "Slide to confirm": geser pegangan sampai ujung, pegangan mengembang memenuhi jalur dan menjadi tanda selesai
//   storageMeter             ← "Context meter" (gaya Bar): satu bilah bertumpuk per jenis isi; chip/segmen yang ditunjuk menyala, angka berganti
//   stackedBars              ← "Stacked bars": kolom bertumpuk, cincin + tooltip mengikuti penunjuk, sakelar dua data, angka muncul per digit
//   toast                    ← "Toast stack": maks. 3 pemberitahuan bertumpuk; ditunjuk/diketuk → terbuka jadi daftar
//   play / soundOn / setSound← "Bencho sounds": suara antarmuka Web Audio tanpa berkas; MATI secara bawaan (localStorage, lihat setSoundKey)
import { reduced } from "./fx.js"

// bahasa label bawaan (Batal, Tutup, Urungkan …) dari <html lang>, yang diatur kedua app saat bahasa diganti — tanpa bergantung pada core.js
const L = (id, en) => (typeof document !== "undefined" && document.documentElement.lang === "en" ? en : id)

const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e }
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const SVG = {
  arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>',
  success: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12.4 2.7 2.7L16.2 9.6"/></svg>',
  warning: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17v.5"/></svg>',
  info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.8v.4"/></svg>',
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
}

// ================================================================ pegas (pengganti animate() framer-motion)
// Integrasi semi-implisit Euler pada langkah 1/240 s. Redaman kritis: c = 2·√(k·m) → tidak melewati sasaran.
export function springStep(s, to, o, dt) {
  const a = (-o.stiffness * (s.x - to) - o.damping * s.v) / (o.mass || 1)
  s.v += a * dt; s.x += s.v * dt
  return s
}
export function spring(from, to, o, onFrame, onDone) {
  const s = { x: from, v: o.velocity || 0 }, rest = o.rest ?? 0.05
  let raf = 0, last = 0, stopped = false
  const end = () => { onFrame(to); if (onDone) onDone() }
  if (reduced() || from === to) { end(); return () => {} }
  const tick = (t) => {
    if (stopped) return
    const dt = last ? Math.min(0.064, (t - last) / 1000) : 1 / 60; last = t
    const n = Math.max(1, Math.ceil(dt * 240))
    for (let i = 0; i < n; i++) springStep(s, to, o, dt / n)
    if (Math.abs(s.v) < rest * 20 && Math.abs(s.x - to) < rest) { end(); return }
    onFrame(s.x); raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
  return () => { stopped = true; cancelAnimationFrame(raf) }
}
// tween linier singkat (pudar)
function tween(from, to, ms, onFrame, delay = 0) {
  if (reduced() || ms <= 0) { onFrame(to); return () => {} }
  let raf = 0, t0 = 0, stopped = false
  const tick = (t) => { if (stopped) return; if (!t0) t0 = t + delay; const k = clamp((t - t0) / ms, 0, 1); onFrame(from + (to - from) * k); if (k < 1) raf = requestAnimationFrame(tick) }
  raf = requestAnimationFrame(tick)
  return () => { stopped = true; cancelAnimationFrame(raf) }
}

// ================================================================ suara antarmuka (bencho sounds, MIT; sebagian kecil dari 30 suara)
// Setiap suara = daftar nada: osilator atau desis tersaring + lowpass + selubung. Tidak ada berkas audio.
export const SOUNDS = {
  glint: [{ hz: 2270, to: 2080, ms: 30, gain: 0.04, atk: 1, glide: 10 }, { hz: 3370, to: 3100, ms: 26, gain: 0.032, atk: 1 }, { hz: 4200, ms: 18, gain: 0.04, noise: "bandpass", q: 1.2, atk: 1 }, { hz: 520, to: 420, ms: 30, gain: 0.0096, atk: 1 }],
  clack: [{ hz: 2600, ms: 5, gain: 0.19, noise: "bandpass", q: 0.5, atk: 0.5 }, { hz: 75, to: 48, ms: 48, gain: 0.071, at: 2, atk: 2, glide: 12 }, { hz: 55, ms: 48, gain: 0.026, at: 3, atk: 3 }, { hz: 2800, ms: 5, gain: 0.19, noise: "bandpass", q: 0.5, at: 106, atk: 0.5 }, { hz: 75, to: 48, ms: 48, gain: 0.077, at: 108, atk: 2, glide: 12 }, { hz: 55, ms: 48, gain: 0.03, at: 110, atk: 3 }],
  toss: [{ hz: 1100, to: 520, ms: 170, gain: 0.03, q: 0.8, noise: "bandpass", atk: 40, lin: true }],
  landed: [{ hz: 330, to: 620, ms: 120, gain: 0.018, wave: "triangle", cut: 1400, atk: 30 }, { hz: 784, ms: 120, gain: 0.04, wave: "sine", cut: 2600, atk: 4, at: 70 }, { hz: 1047, ms: 130, gain: 0.04, wave: "sine", cut: 2800, atk: 4, at: 140 }, { hz: 1319, ms: 520, gain: 0.044, wave: "sine", cut: 3000, atk: 5, at: 210 }, { hz: 2638, ms: 320, gain: 0.007, wave: "sine", atk: 8, at: 215 }],
  wisp: [{ hz: 660, to: 720, ms: 38, gain: 0.028, wave: "sine" }],
  buzz: [{ hz: 344, to: 239, ms: 24, gain: 0.048, wave: "triangle", cut: 1100, atk: 7 }],
  tick: [{ hz: 196, to: 130, ms: 150, gain: 0.07, wave: "sine", cut: 900 }],
}
// kunci localStorage per app (kedua app berada di alamat yang sama): YMD-RTS "ymdrts.sound" (bawaan), YMD-CAL memanggil setSoundKey("ymd.sound")
let SKEY = "ymdrts.sound"
export const soundKey = () => SKEY
export function setSoundKey(k) { if (k) SKEY = String(k) }
export const soundOn = () => { try { return localStorage.getItem(SKEY) === "on" } catch (e) { return false } }
export function setSound(on) { try { localStorage.setItem(SKEY, on ? "on" : "off") } catch (e) { /* tanpa penyimpanan */ } if (on) play("glint") }
let actx = null, noiseBuf = null
function schedule(c, notes, when, volume = 1) {
  for (const n of notes) {
    const t0 = when + (n.at || 0) / 1000, t1 = t0 + n.ms / 1000, tg = n.glide ? t0 + n.glide / 1000 : t1
    let src, head
    if (n.noise) {
      if (!noiseBuf) { noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 2), c.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 }
      const s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true
      const f = c.createBiquadFilter(); f.type = n.noise; f.frequency.setValueAtTime(n.hz, t0); if (n.to) f.frequency.exponentialRampToValueAtTime(n.to, tg); if (n.q !== undefined) f.Q.value = n.q
      s.connect(f); src = s; head = f
    } else {
      const o = c.createOscillator(); o.type = n.wave || "sine"; o.frequency.setValueAtTime(n.hz, t0); if (n.to) o.frequency.exponentialRampToValueAtTime(n.to, tg)
      src = o; head = o
    }
    const g = c.createGain(), atk = Math.min((n.atk ?? 4) / 1000, (n.ms / 1000) * 0.6), peak = (n.gain ?? 0.05) * volume
    g.gain.setValueAtTime(0.0001, t0)
    if (n.lin) g.gain.linearRampToValueAtTime(peak, t0 + atk); else g.gain.exponentialRampToValueAtTime(peak, t0 + atk)
    g.gain.exponentialRampToValueAtTime(0.0001, t1)
    let tail = head
    if (n.cut) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = n.cut; head.connect(f); tail = f }
    tail.connect(g).connect(c.destination)
    if (n.noise) src.start(t0, Math.random() * 1.5); else src.start(t0)
    src.stop(t1 + 0.02)
  }
}
// mainkan bila suara dinyalakan; true = dimainkan. Peramban hanya mengizinkan audio setelah gerakan pengguna (ketukan, tombol).
export function play(name) {
  if (!soundOn() || !SOUNDS[name]) return false
  try {
    const AC = self.AudioContext || self.webkitAudioContext; if (!AC) return false
    actx = actx || new AC(); if (actx.state === "suspended") actx.resume()
    schedule(actx, SOUNDS[name], actx.currentTime + 0.005); return true
  } catch (e) { return false }
}

// ================================================================ angka yang muncul per digit (Price flow pop-in di bencho)
// teks baru → tiap karakter naik sedikit dari kabur, kiri ke kanan 70 ms; teks sama → tidak bergerak. up=false: turun dari atas.
export function popText(node, text, up = true) {
  text = String(text)
  if (node.dataset.t === text) return
  const first = node.dataset.t == null
  node.dataset.t = text; node.textContent = ""
  const sr = el("span", "bc-sr", text); node.append(sr)
  ;[...text].forEach((ch, i) => { const s = el("span", "bc-dg", ch); s.setAttribute("aria-hidden", "true"); if (!first && !reduced()) { s.classList.add(up ? "up" : "dn"); s.style.setProperty("--i", i) } node.append(s) })
}

// ================================================================ geser untuk konfirmasi
// Pegangan mengikuti jari persis; sampai ujung jalur → konfirmasi. Saat itu pegangan "membuka" ke kiri dan memenuhi jalur (tepi kanan
// tetap: lebar bertambah persis sebanyak posisi berkurang), panah berganti centang + label selesai. Lepas sebelum ujung → kembali dengan
// pegas kurang-redam; lewatan pegas tidak tampak sebagai gerak melainkan pegangan "memampat" di dinding kiri.
// Papan ketik: ← → (10 %), PageUp/PageDown (25 %), Home, End (= konfirmasi), Esc (batal).
const SH = 52, PAD = 4, GRIP = SH - PAD * 2, SWELL = 1.03
export function slideConfirm({ label, doneLabel = L("Selesai", "Done"), onConfirm, onCancel, speed = 50, hold = 1500, tone = "danger", delay = 380 } = {}) {
  const root = el("div", "sld"); root.dataset.tone = tone
  const track = el("div", "sld-track")
  const wash = el("i", "sld-wash"); wash.setAttribute("aria-hidden", "true")
  const say = el("span", "sld-say", label); say.setAttribute("aria-hidden", "true")
  const grip = el("div", "sld-grip"); grip.tabIndex = 0
  grip.setAttribute("role", "slider"); grip.setAttribute("aria-label", label); grip.setAttribute("aria-valuemin", "0"); grip.setAttribute("aria-valuemax", "100"); grip.setAttribute("aria-valuenow", "0")
  const arrow = el("span", "sld-arrow"); arrow.innerHTML = SVG.arrow
  const done = el("span", "sld-done"); done.innerHTML = SVG.check; done.append(el("span", null, doneLabel)); done.setAttribute("aria-hidden", "true")
  grip.append(arrow, done); track.append(wash, say, grip); root.append(track)

  let x = 0, anchor = 0, shown = 1, isDone = false, held = false, hot = false, grab = null, stopX = null, stopA = null, stopS = null, beat = 0, unbind = null
  const stiff = 260 + (clamp(speed, 0, 100) / 100) * 640
  const commitSp = { stiffness: stiff, damping: 2 * Math.sqrt(stiff * 0.9), mass: 0.9, rest: 0.3 }
  const homeSp = { ...commitSp, damping: commitSp.damping * 0.62 }
  const travel = () => Math.max(1, (track.clientWidth || 0) - PAD * 2 - GRIP)
  const render = () => {
    const T = travel(), seen = clamp(x, 0, T)
    const q = 1 - Math.min(0.08, Math.max(0, -x) / 110), sw = hot && !held && !isDone ? SWELL : 1
    grip.style.transform = `translateX(${seen}px) scale(${q * sw}, ${(1 / q) * sw})`
    grip.style.width = GRIP + clamp(anchor - seen, 0, T) + "px"
    wash.style.width = seen + GRIP + "px"
    say.style.opacity = String(clamp(1 - seen / (T * 0.55), 0, 1))
    arrow.style.opacity = String(shown * clamp(1 - (seen - T * 0.55) / (T * 0.4), 0, 1))
    if (!isDone) grip.setAttribute("aria-valuenow", String(Math.round((seen / T) * 100)))
  }
  const animX = (to, sp, cb) => { if (stopX) stopX(); stopX = spring(x, to, sp, (v) => { x = v; render() }, cb) }
  const animA = (to, sp) => { if (stopA) stopA(); stopA = spring(anchor, to, sp, (v) => { anchor = v; render() }) }
  const fade = (to, ms, d) => { if (stopS) stopS(); stopS = tween(shown, to, ms, (v) => { shown = v; render() }, d) }

  const reset = () => {
    clearTimeout(beat)
    if (!isDone) return
    isDone = false; delete root.dataset.done; grip.removeAttribute("aria-valuetext"); grip.setAttribute("aria-valuenow", "0")
    fade(1, 220, 120)
    animA(0, { stiffness: 380, damping: 34, mass: 0.9, rest: 0.3 })
  }
  const finish = () => {
    if (isDone) return
    isDone = true; root.dataset.done = ""; grip.setAttribute("aria-valuenow", "100"); grip.setAttribute("aria-valuetext", doneLabel)
    // tepi kanan tetap: lebar = GRIP + (anchor − x), posisi = x → jumlahnya tidak bergantung pada x
    anchor = clamp(x, 0, travel())
    fade(0, 160)
    animX(0, commitSp)
    if (!reduced()) { track.classList.remove("pulse"); void track.offsetWidth; track.classList.add("pulse") }
    play("clack")
    setTimeout(() => { if (onConfirm) onConfirm() }, reduced() ? 0 : delay)
    beat = setTimeout(() => { if (root.isConnected) reset() }, hold)
  }
  const release = () => {
    if (held) { held = false; delete root.dataset.held }
    if (x >= travel() - 0.5) finish(); else animX(0, homeSp)
  }

  // tarikan diikuti di window (pointer capture bisa hilang di tengah gerakan), dipasang saat ditekan agar gerakan pertama tidak lolos
  const local = (cx) => cx - track.getBoundingClientRect().left
  const move = (e) => {
    if (!grab || e.pointerId !== grab.id) return
    const at = local(e.clientX)
    if (grab.off == null) { grab.off = at - x; return }
    x = clamp(at - grab.off, 0, travel()); render()
  }
  const up = (e) => {
    if (!grab || (e && e.pointerId !== grab.id)) return
    try { track.releasePointerCapture(grab.id) } catch (err) { /* tidak ditangkap */ }
    grab = null; if (unbind) unbind()
    release()
  }
  track.addEventListener("pointerdown", (e) => {
    if (isDone || (e.button && e.button !== 0)) return
    e.preventDefault()
    if (stopX) stopX()
    grab = { id: e.pointerId, off: null }; held = true; root.dataset.held = ""
    try { track.setPointerCapture(e.pointerId) } catch (err) { /* sintetis */ }
    if (unbind) unbind()
    addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up)
    unbind = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); unbind = null }
    grip.focus({ preventScroll: true })
  })
  grip.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { hot = true; render() } })
  grip.addEventListener("pointerleave", () => { if (hot) { hot = false; render() } })
  grip.addEventListener("keydown", (e) => {
    if (isDone) return
    const T = travel(), step = { ArrowRight: 0.1, ArrowUp: 0.1, ArrowLeft: -0.1, ArrowDown: -0.1, PageUp: 0.25, PageDown: -0.25 }[e.key]
    if (step) { e.preventDefault(); if (stopX) stopX(); x = clamp(x + step * T, 0, T); render(); if (x >= T - 0.5) finish() }
    else if (e.key === "End") { e.preventDefault(); if (stopX) stopX(); x = T; render(); finish() }
    else if (e.key === "Home") { e.preventDefault(); animX(0, homeSp) }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); animX(0, homeSp); if (onCancel) onCancel() }
  })
  root.confirm = () => { x = travel(); render(); finish() }
  root.reset = reset
  root.grip = grip
  requestAnimationFrame(render)
  return root
}

// tombol hapus → saat diketuk berubah menjadi "geser untuk konfirmasi" + Batal (pengganti "ketuk lagi"). Kembali sendiri bila
// dibiarkan `idle` ms, dengan Esc, atau Batal. o: { label, doneLabel, onConfirm (boleh async), idle }
export function armSlide(b, o) {
  b.onclick = () => {
    if (b._sld && b._sld.isConnected) return
    const box = el("div", "sld-arm")
    let t = 0, busy = false
    const close = (refocus) => { clearTimeout(t); if (box.isConnected) box.remove(); b.hidden = false; b._sld = null; if (refocus && b.isConnected) b.focus() }
    const idle = () => { clearTimeout(t); t = setTimeout(() => { if (!busy && !s.dataset.held) close(false) }, o.idle || 8000) }
    const s = slideConfirm({
      label: o.label, doneLabel: o.doneLabel, tone: "danger",
      onConfirm: async () => { busy = true; clearTimeout(t); try { await o.onConfirm() } finally { busy = false; close(false) } },
      onCancel: () => close(true),
    })
    const x = el("button", "sld-cancel", L("Batal", "Cancel")); x.type = "button"; x.onclick = () => close(true)
    box.append(s, x)
    box.addEventListener("pointerdown", idle); box.addEventListener("keydown", idle)
    b.hidden = true; b.after(box); b._sld = box
    s.grip.focus({ preventScroll: true }); idle()
  }
}

// ================================================================ meter penyimpanan (context meter, gaya Bar)
// kinds: [{ id, name, bytes, note }] → satu bilah: segmen selebar bagiannya, urut terbesar dulu, sudut luar bulat & dalam hampir siku.
// Tunjuk chip atau segmen → segmen itu menyala, sisanya surut, angka besar berganti ke ukuran jenis itu. o: { title, total, quota, fmt, action }
export function storageMeter(o) {
  const root = el("div", "ctx")
  const head = el("div", "ctx-head"); head.append(el("span", "ctx-title", o.title))
  if (o.action) head.append(o.action)
  const fig = el("div", "ctx-figure"); fig.setAttribute("aria-live", "polite")
  const num = el("span", "ctx-num"), of = el("span", "ctx-of")
  fig.append(num, of)
  const bar = el("div", "ctx-bar"); bar.setAttribute("aria-hidden", "true")
  const chips = el("div", "ctx-chips")
  root.append(head, fig, bar, chips)
  const kinds = o.kinds.filter((k) => k.bytes > 0).sort((a, b) => b.bytes - a.bytes)
  const total = o.total ?? kinds.reduce((a, k) => a + k.bytes, 0)
  const fmt = o.fmt || ((n) => String(n))
  const pct = o.quota ? total / o.quota * 100 : 0
  const ofTotal = o.quota ? `${L("dari", "of")} ${fmt(o.quota)}, ${Math.max(pct, 0.01).toLocaleString(L("id-ID", "en-GB"), { maximumFractionDigits: pct < 10 ? 2 : 0 })} % ${L("terpakai", "used")}` : L("terpakai", "used")
  let hot = null, last = total
  const segs = kinds.map((k, n) => {
    const s = el("i", "ctx-seg"); s.dataset.kind = String(n)
    s.style.flexGrow = reduced() ? String(k.bytes) : "0"
    s.classList.toggle("first", n === 0); s.classList.toggle("last", n === kinds.length - 1 && !o.quota)
    s.addEventListener("pointerenter", () => set(k.id)); bar.append(s); return s
  })
  // sisa kuota: bagian bilah yang kosong, supaya 0,01 % tidak tampak seperti penuh
  if (o.quota > total) { const f = el("i", "ctx-free"); f.style.flexGrow = String(o.quota - total); bar.append(f) }
  const chipEls = kinds.map((k, n) => {
    const c = el("button", "ctx-chip"); c.type = "button"
    const sw = el("i", "ctx-swatch"); sw.dataset.kind = String(n)
    const nm = el("span", null, k.name); nm.dataset.v = fmt(k.bytes); c.append(sw, nm); c.title = k.note || ""
    c.addEventListener("pointerenter", () => set(k.id)); c.addEventListener("focus", () => set(k.id)); c.addEventListener("blur", () => set(null))
    c.addEventListener("click", () => set(hot === k.id ? null : k.id))
    chips.append(c); return c
  })
  function set(id) {
    hot = id
    const i = kinds.findIndex((k) => k.id === id), v = i >= 0 ? kinds[i].bytes : total
    popText(num, fmt(v), v >= last); last = v
    of.textContent = i >= 0 ? `${kinds[i].name} · ${Math.round((kinds[i].bytes / (total || 1)) * 100)} %` : ofTotal
    segs.forEach((s, n) => s.toggleAttribute("data-dim", i >= 0 && n !== i))
    chipEls.forEach((c, n) => c.toggleAttribute("data-on", n === i))
  }
  root.addEventListener("pointerleave", () => set(null))
  set(null)
  if (!reduced()) requestAnimationFrame(() => requestAnimationFrame(() => segs.forEach((s, n) => { s.style.flexGrow = String(kinds[n].bytes) })))
  root.set = set
  return root
}

// ================================================================ grafik batang bertumpuk (stacked bars)
// o: { title, modes: [{ id, label, unit }], mode, onMode(id), data(modeId) → { cols: [{ id, label, vals: [..] }], cats: [{ id, name }] },
//      onPick(col), pickHint, sel (id kolom terpilih: labelnya ditebalkan), grow (false = langsung penuh, tanpa tumbuh dari garis dasar) }
// Kolom di bawah penunjuk diberi cincin, sisanya surut (dicampur ke warna kertas, tidak dipudarkan), tooltip meluncur di sampingnya.
// Ketuk kolom → onPick. Papan ketik: ← → pindah kolom, Enter pilih, Esc lepas. Pertama terlihat: batang tumbuh dari garis dasar.
const CH = 112, SEG_GAP = 2, LIFT = 2, TIP_W = 168, MAXBW = 56
export function stackedBars(o) {
  const root = el("div", "stb")
  let mode = o.mode || o.modes[0].id, at = null, seen = o.grow === false || reduced() || typeof IntersectionObserver === "undefined", lastTotal = null
  const head = el("div", "stb-head"), title = el("div", "stb-title", o.title)
  const seg = el("div", "stb-seg-ctl"); seg.setAttribute("role", "group"); seg.setAttribute("aria-label", o.title)
  const thumb = el("span", "stb-thumb"); thumb.setAttribute("aria-hidden", "true"); seg.append(thumb)
  const tabs = o.modes.map((m) => { const b = el("button", "stb-tab", m.label); b.type = "button"; b.onclick = () => { if (mode !== m.id) { mode = m.id; draw(); play("tick"); if (o.onMode) o.onMode(mode) } }; seg.append(b); return b })
  seg.style.gridTemplateColumns = `repeat(${o.modes.length}, 1fr)`; thumb.style.width = `calc(${100 / o.modes.length}% - 2px)`
  head.append(title, seg)
  const figure = el("div", "stb-figure"), num = el("span", "stb-num"), unit = el("span", "stb-unit")
  figure.append(num, unit)
  const plot = el("div", "stb-plot"); plot.tabIndex = 0; plot.style.height = CH + "px"
  const base = el("span", "stb-base"); base.style.top = CH - 1 + "px"
  const ring = el("span", "stb-ring"); ring.setAttribute("aria-hidden", "true")
  const tip = el("div", "stb-tip"); tip.setAttribute("aria-hidden", "true"); tip.style.width = TIP_W + "px"
  const axis = el("div", "stb-axis"), legend = el("div", "stb-legend")
  plot.append(base, ring, tip)
  root.append(head, figure, plot, axis, legend)
  let D = null, cols = [], geo = null
  const sum = (a) => a.reduce((s, v) => s + v, 0)
  const nfmt = (v) => Math.round(v).toLocaleString(L("id-ID", "en-GB"))

  function layout() {
    const W = plot.clientWidth || 300, n = Math.max(1, D.cols.length)
    const g = n > 12 ? 4 : 10, bw = Math.max(3, Math.min(MAXBW, (W - g * (n - 1)) / n)), off = Math.max(0, (W - (n * bw + (n - 1) * g)) / 2)
    const totals = D.cols.map((c) => sum(c.vals)), maxT = Math.max(1, ...totals)
    const scale = (CH - LIFT - 4 - SEG_GAP * (D.cats.length - 1)) / maxT
    geo = { W, n, g, bw, off, totals, r: Math.min(4, bw / 2) }
    root.style.setProperty("--stb-r", geo.r + "px"); root.style.setProperty("--stb-rr", geo.r + 3 + "px")
    cols.forEach((c, i) => {
      c.el.style.left = off + i * (bw + g) + "px"; c.el.style.width = bw + "px"
      let y = 0
      c.segs.forEach((s, k) => {
        const v = D.cols[i].vals[k] || 0, h = v > 0 ? Math.max(2, v * scale) : 0
        s.style.bottom = 1 + LIFT + (seen ? y : 0) + "px"; s.style.height = (seen ? h : 0) + "px"
        if (h) y += h + SEG_GAP
      })
      c.top = Math.max(0, y - SEG_GAP); c.stub.hidden = totals[i] > 0
      if (c.lab) { c.lab.style.left = off + i * (bw + g) + bw / 2 + "px"; c.lab.style.maxWidth = bw + g - 2 + "px" }
    })
    axis.classList.toggle("ends", bw + g < 30)
    if (at != null) place(false)
  }
  function draw() {
    D = o.data(mode)
    tabs.forEach((b, i) => { const on = o.modes[i].id === mode; b.toggleAttribute("data-on", on); b.setAttribute("aria-pressed", String(on)) })
    thumb.style.transform = `translateX(${o.modes.findIndex((m) => m.id === mode) * 100}%)`
    const total = sum(D.cols.map((c) => sum(c.vals)))
    const up = lastTotal == null || total >= lastTotal; lastTotal = total
    popText(num, nfmt(total), up); unit.textContent = o.modes.find((m) => m.id === mode).unit
    // kolom dibuat ulang hanya bila jumlahnya berubah → ganti mode = batang yang sama bergeser ke tinggi barunya
    if (cols.length !== D.cols.length || cols.some((c, i) => c.id !== D.cols[i].id)) {
      cols.forEach((c) => c.el.remove()); axis.textContent = ""
      cols = D.cols.map((c, i) => {
        const e = el("div", "stb-col"); e.style.setProperty("--i", i)
        const segs = D.cats.map((_, k) => { const s = el("span", "stb-bar"); s.style.setProperty("--c", `var(--stb-c${k + 1})`); e.append(s); return s })
        const stub = el("span", "stb-stub"); e.append(stub)
        plot.insertBefore(e, ring)
        const lab = el("span", "stb-lab", c.label); lab.toggleAttribute("data-sel", c.id === o.sel); axis.append(lab)
        return { id: c.id, el: e, segs, stub, lab, top: 0 }
      })
    }
    legend.textContent = ""
    D.cats.forEach((c, k) => { const li = el("span", "stb-lg"); const i = el("i"); i.style.setProperty("--c", `var(--stb-c${k + 1})`); li.append(i, el("span", null, c.name)); legend.append(li) })
    plot.setAttribute("aria-label", `${o.title}: ` + D.cols.map((c) => `${c.label} ${nfmt(sum(c.vals))} (${D.cats.map((k, j) => `${k.name} ${nfmt(c.vals[j] || 0)}`).join(", ")})`).join("; "))
    layout()
  }
  // cincin & tooltip: langsung di tempat saat muncul, meluncur (transisi CSS) setelahnya
  function place(glide) {
    if (at == null || !geo) return
    const c = cols[at], left = geo.off + at * (geo.bw + geo.g), up = seen ? c.top : 0
    root.toggleAttribute("data-glide", glide)
    ring.style.transform = `translate(${left - 3}px, ${CH - 1 - LIFT - up - 3}px)`; ring.style.width = geo.bw + 6 + "px"; ring.style.height = up + LIFT + 6 + "px"
    const right = left + geo.bw + 8
    const tx = right + TIP_W <= geo.W || left - 8 - TIP_W < 0 ? Math.max(0, Math.min(geo.W - TIP_W, right)) : left - 8 - TIP_W
    tip.style.transform = `translateX(${tx}px)`
    const col = D.cols[at], tot = geo.totals[at]
    tip.textContent = ""
    const th = el("div", "stb-tip-head"); th.append(el("span", null, col.label), el("b", null, nfmt(tot))); tip.append(th)
    D.cats.forEach((k, j) => { if (!col.vals[j]) return; const r = el("div", "stb-tip-row"); const i = el("i"); i.style.setProperty("--c", `var(--stb-c${j + 1})`); r.append(i, el("span", null, k.name), el("b", null, nfmt(col.vals[j]))); tip.append(r) })
    if (o.pickHint && o.onPick) tip.append(el("div", "stb-tip-hint", o.pickHint))
    cols.forEach((x, i) => x.el.toggleAttribute("data-on", i === at))
  }
  function setAt(i) {
    const was = at
    at = i == null ? null : clamp(i, 0, cols.length - 1)
    root.toggleAttribute("data-scrub", at != null)
    if (at == null) { cols.forEach((x) => x.el.removeAttribute("data-on")); return }
    if (at !== was) place(was != null)
  }
  const idx = (cx) => { const r = plot.getBoundingClientRect(); const x = cx - r.left - geo.off; return Math.floor((x + geo.g / 2) / (geo.bw + geo.g)) }
  let down = null
  plot.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY, t: e.pointerType }; setAt(idx(e.clientX)) })
  plot.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" || down) setAt(idx(e.clientX)) })
  plot.addEventListener("pointerup", (e) => {
    const d = down; down = null
    if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8 && at != null && o.onPick) { const c = D.cols[at]; play("tick"); o.onPick(c) }
    if (e.pointerType !== "mouse") setAt(null)
  })
  plot.addEventListener("pointercancel", () => { down = null; setAt(null) })
  plot.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") setAt(null) })
  plot.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); setAt(at == null ? 0 : at + (e.key === "ArrowRight" ? 1 : -1)) }
    else if (e.key === "Enter" && at != null && o.onPick) { e.preventDefault(); o.onPick(D.cols[at]) }
    else if (e.key === "Escape") setAt(null)
  })
  plot.addEventListener("blur", () => setAt(null))
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => { if (D && plot.clientWidth && geo && plot.clientWidth !== geo.W) layout() }).observe(plot)
  if (!seen) {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { seen = true; io.disconnect(); requestAnimationFrame(layout) } }, { threshold: 0.3 })
    io.observe(root)
  }
  root.redraw = draw
  root.setAt = setAt
  root.state = () => ({ mode, at, cols: D ? D.cols : [], geo })
  draw()
  requestAnimationFrame(() => { if (D) layout() })
  return root
}

// ================================================================ tumpukan pemberitahuan (toast stack)
// Maks. 3: yang terbaru di depan, dua sebelumnya terselip di belakang (sedikit lebih kecil, tepinya mengintip di atas). Ditunjuk (mouse),
// difokus, atau diketuk (sentuh) → terbuka jadi daftar; waktu tutup otomatis berhenti selama terbuka. ✓ = berhasil, ⚠︎ = peringatan.
// o: { action, onAction, undo (aksi = urungkan: ikon panah balik), kind, ms (0 = tetap sampai ditutup), sound (nama, atau null = diam) }
const MAXT = 3, PEEK = 10, TGAP = 8
const T = { root: null, live: null, list: [], open: false, n: 0 }
function tRoot() {
  if (T.root && T.root.isConnected) return T.root
  let r = document.getElementById("toast")
  if (!r) { r = el("div"); r.id = "toast"; document.body.append(r) }
  r.className = "tst"; r.hidden = false; r.removeAttribute("role"); r.setAttribute("role", "region"); r.setAttribute("aria-label", L("Pemberitahuan", "Notifications"))
  r.textContent = ""
  const pad = el("div", "tst-pad"); pad.setAttribute("aria-hidden", "true"); r.append(pad)
  T.live = el("div", "bc-sr"); T.live.setAttribute("role", "status"); T.live.setAttribute("aria-live", "polite"); r.append(T.live)
  const inside = (n) => n && r.contains(n) && n !== r
  r.addEventListener("pointerover", (e) => { if (e.pointerType === "mouse" && inside(e.target)) setOpen(true) })
  r.addEventListener("pointerout", (e) => { if (e.pointerType === "mouse" && !inside(e.relatedTarget)) setOpen(false) })
  r.addEventListener("focusin", () => setOpen(true))
  r.addEventListener("focusout", (e) => { if (!inside(e.relatedTarget)) setOpen(false) })
  r.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse" && !e.target.closest("button") && T.list.length > 1) setOpen(!T.open) })
  document.addEventListener("pointerdown", (e) => { if (T.open && !r.contains(e.target)) setOpen(false) }, true)
  T.root = r
  return r
}
function setOpen(on) {
  if (T.open === on) return
  T.open = on && T.list.length > 0
  T.root.toggleAttribute("data-open", T.open)
  T.list.forEach((t) => (T.open ? pauseT(t) : runT(t)))
  layoutT()
}
function runT(t) { clearTimeout(t.timer); if (!t.ms || T.open) return; t.until = Date.now() + Math.max(t.left ?? t.ms, 1200); t.timer = setTimeout(() => dismissT(t), t.until - Date.now()) }
function pauseT(t) { clearTimeout(t.timer); if (t.until) t.left = Math.max(0, t.until - Date.now()) }
function layoutT() {
  const vis = T.list.slice(0, MAXT)
  vis.forEach((t) => { if (!t.h) { t.node.style.height = ""; t.h = t.node.offsetHeight || 56 } })
  const h0 = vis.length ? vis[0].h : 0
  let y = 0
  vis.forEach((t, k) => {
    const n = t.node
    n.toggleAttribute("data-front", k === 0)
    n.style.zIndex = String(MAXT - k)
    n.setAttribute("aria-hidden", String(!T.open && k > 0))
    n.querySelectorAll("button").forEach((b) => { b.tabIndex = T.open || k === 0 ? 0 : -1 })
    if (T.open) { n.style.height = t.h + "px"; n.style.transform = `translateY(${-y}px) scale(1)`; y += t.h + TGAP }
    else { n.style.height = (k ? h0 : t.h) + "px"; n.style.transform = `translateY(${-k * PEEK}px) scale(${1 - k * 0.05})` }
  })
  const pad = T.root.querySelector(".tst-pad")
  if (pad) pad.style.height = (T.open ? Math.max(0, y - TGAP) : h0 + (vis.length - 1) * PEEK) + "px"
}
// keluar dari daftar seketika (yang lain bergeser ke tempatnya bersamaan), simpulnya memudar ke kanan lalu dibuang
function dismissT(t) {
  if (t.gone) return
  t.gone = true; clearTimeout(t.timer)
  T.list = T.list.filter((x) => x !== t)
  t.node.classList.add("out"); t.node.setAttribute("aria-hidden", "true"); t.node.style.zIndex = "0"
  if (!T.list.length) setOpen(false)
  layoutT()
  setTimeout(() => t.node.remove(), reduced() ? 0 : 220)
}
export function toast(msg, o = {}) {
  const r = tRoot()
  msg = String(msg)
  const kind = o.kind || (/^✓/.test(msg) ? "success" : /^⚠/.test(msg) ? "warning" : "info")
  const text = msg.replace(/^(✓|⚠︎?)\s*/u, "")
  const t = { id: ++T.n, kind, text, ms: o.ms ?? (o.action ? 5200 : 2600) }
  const n = el("div", "tst-toast"); n.dataset.kind = kind
  const ic = el("span", "tst-icon"); ic.innerHTML = o.undo && kind === "info" ? SVG.undo : SVG[kind] || SVG.info
  const tx = el("span", "tst-text", text); tx.title = text
  n.append(ic, tx)
  if (o.action) {
    const a = el("button", "tst-act", o.action); a.type = "button"
    a.onclick = () => { play("wisp"); dismissT(t); if (o.onAction) o.onAction() }
    n.append(a)
  }
  const x = el("button", "tst-x"); x.type = "button"; x.innerHTML = SVG.x; x.setAttribute("aria-label", `${L("Tutup", "Dismiss")}: ${text}`)
  x.onclick = () => dismissT(t)
  n.append(x)
  t.node = n
  n.style.transform = `translateY(24px) scale(1)`; n.classList.add("in")
  r.append(n)
  T.list.unshift(t)
  T.list.slice(MAXT).forEach(dismissT)
  layoutT()
  requestAnimationFrame(() => requestAnimationFrame(() => { n.classList.remove("in") }))
  runT(t)
  T.live.textContent = ""; T.live.textContent = text
  const snd = "sound" in o ? o.sound : kind === "success" ? "glint" : kind === "warning" || kind === "error" ? "buzz" : o.undo ? "toss" : null
  if (snd) play(snd)
  return { dismiss: () => dismissT(t), node: n }
}
// untuk uji: kosongkan tumpukan
export function _toastReset() { T.list.forEach((t) => { clearTimeout(t.timer); t.node.remove() }); T.list = []; T.open = false; if (T.root) T.root.removeAttribute("data-open") }
export const _toastState = () => ({ n: T.list.length, open: T.open, texts: T.list.map((t) => t.text) })
