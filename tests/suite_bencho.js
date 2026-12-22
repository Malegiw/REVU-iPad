// Kelompok uji blok bencho.dev (js/bencho.js; berkas uji ini sama persis di YMD-RTS dan YMD-CAL): pegas, geser untuk konfirmasi (pointer & papan ketik), tombol hapus → geser, meter
// penyimpanan, grafik bertumpuk, tumpukan pemberitahuan, suara (mati bawaan). Elemen uji dibuang lagi dan localStorage dikembalikan.
import { springStep, slideConfirm, armSlide, storageMeter, stackedBars, toast, _toastReset, _toastState, play, soundOn, soundKey, popText } from "../js/bencho.js"

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))

export async function run({ check }) {
  const truthy = (name, cond, msg) => check(name, cond ? [] : [msg || "gagal"])
  const stage = document.createElement("div")
  stage.style.cssText = "position:fixed;left:0;top:0;width:340px;opacity:0;pointer-events:none"
  document.body.append(stage)
  const hadToast = document.getElementById("toast")
  const SK = soundKey(), soundWas = localStorage.getItem(SK)
  try {
    // ---------------------------------------------------------------- pegas
    {
      const k = 580, crit = { stiffness: k, damping: 2 * Math.sqrt(k * 0.9), mass: 0.9 }, under = { ...crit, damping: crit.damping * 0.62 }
      const runS = (o, from, to) => { const s = { x: from, v: 0 }; let lo = Infinity, hi = -Infinity; for (let i = 0; i < 240 * 3; i++) { springStep(s, to, o, 1 / 240); lo = Math.min(lo, s.x); hi = Math.max(hi, s.x) } return { s, lo, hi } }
      const a = runS(crit, 0, 100), b = runS(under, 100, 0)
      truthy("pegas kritis: sampai sasaran tanpa melewatinya", Math.abs(a.s.x - 100) < 0.01 && a.hi <= 100.001, `x=${a.s.x} maks=${a.hi}`)
      truthy("pegas pulang (0,62 kritis): sedikit melewati nol lalu diam", b.lo < 0 && Math.abs(b.s.x) < 0.05, `min=${b.lo} x=${b.s.x}`)
    }

    // ---------------------------------------------------------------- geser untuk konfirmasi: papan ketik
    {
      let ok = 0, no = 0
      const s = slideConfirm({ label: "Geser uji", doneLabel: "Beres", onConfirm: () => ok++, onCancel: () => no++, delay: 0, hold: 60000 })
      stage.append(s); await frame()
      truthy("geser: pegangan role=slider berlabel, nilai 0", s.grip.getAttribute("role") === "slider" && s.grip.getAttribute("aria-label") === "Geser uji" && s.grip.getAttribute("aria-valuenow") === "0")
      s.grip.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }))
      const v1 = Number(s.grip.getAttribute("aria-valuenow"))
      s.grip.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
      truthy("geser: → maju 10 %, Esc = batal (belum terkonfirmasi)", v1 === 10 && no === 1 && ok === 0 && !s.hasAttribute("data-done"), `v=${v1} batal=${no} ok=${ok}`)
      s.grip.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }))
      await wait(20)
      truthy("geser: End = konfirmasi, label selesai, nilai 100", ok === 1 && s.hasAttribute("data-done") && s.grip.getAttribute("aria-valuetext") === "Beres" && s.grip.getAttribute("aria-valuenow") === "100")
      s.reset()
      truthy("geser: reset → siap dipakai lagi", !s.hasAttribute("data-done") && s.grip.getAttribute("aria-valuenow") === "0")
      s.remove()
    }

    // ---------------------------------------------------------------- geser untuk konfirmasi: pointer (tarik setengah → kembali; sampai ujung → jalan)
    {
      let ok = 0
      const s = slideConfirm({ label: "Tarik", onConfirm: () => ok++, delay: 0, hold: 60000 })
      stage.append(s); await frame()
      const tr = s.querySelector(".sld-track"), r = tr.getBoundingClientRect(), y = r.top + r.height / 2
      const ev = (type, x, target = window) => target.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: x, clientY: y, bubbles: true, button: 0, pointerType: "mouse" }))
      ev("pointerdown", r.left + 26, tr); ev("pointermove", r.left + 26); ev("pointermove", r.left + 26 + r.width * 0.4); ev("pointerup", r.left + 26 + r.width * 0.4)
      await wait(20)
      truthy("geser: dilepas sebelum ujung → tidak terkonfirmasi", ok === 0 && !s.hasAttribute("data-done"))
      await wait(700)
      ev("pointerdown", r.left + 26, tr); ev("pointermove", r.left + 26); ev("pointermove", r.left + r.width + 80); ev("pointerup", r.left + r.width + 80)
      await wait(20)
      truthy("geser: ditarik sampai ujung (melewati tepi pun) → terkonfirmasi sekali", ok === 1 && s.hasAttribute("data-done"), `ok=${ok}`)
      s.remove()
    }

    // ---------------------------------------------------------------- tombol hapus → geser untuk konfirmasi
    {
      const wrap = document.createElement("div"), b = document.createElement("button"); b.textContent = "Hapus"; wrap.append(b); stage.append(wrap)
      let ran = 0
      armSlide(b, { label: "Geser untuk menghapus", onConfirm: () => { ran++ } })
      b.click()
      const arm = wrap.querySelector(".sld-arm")
      truthy("armSlide: ketuk → tombol diganti jalur geser + Batal", b.hidden && !!arm && !!arm.querySelector(".sld") && !!arm.querySelector(".sld-cancel"))
      arm.querySelector(".sld-cancel").click()
      truthy("armSlide: Batal → tombol kembali, tidak ada yang dihapus", !b.hidden && !wrap.querySelector(".sld-arm") && ran === 0)
      wrap.remove()
    }

    // ---------------------------------------------------------------- meter penyimpanan
    {
      const fmt = (n) => `${n} B`
      const m = storageMeter({ title: "Simpan", total: 1000, quota: 100000, fmt, kinds: [{ id: "a", name: "A", bytes: 200 }, { id: "b", name: "B", bytes: 0 }, { id: "c", name: "C", bytes: 800 }] })
      stage.append(m)
      const segs = m.querySelectorAll(".ctx-seg"), chips = m.querySelectorAll(".ctx-chip"), num = m.querySelector(".ctx-num")
      truthy("meter: jenis kosong dilewati, urut terbesar dulu, angka = total", segs.length === 2 && chips[0].textContent === "C" && num.dataset.t === "1000 B" && /1 %/.test(m.querySelector(".ctx-of").textContent), `${segs.length} ${chips[0] && chips[0].textContent} ${num.dataset.t}`)
      truthy("meter: sisa kuota digambar kosong sesuai porsinya (99 dari 100 bagian)", m.querySelector(".ctx-free") && m.querySelector(".ctx-free").style.flexGrow === "99000" && chips[0].querySelector("span").dataset.v === "800 B")
      m.set("a")
      truthy("meter: tunjuk jenis → angka jenis itu, bagian %, segmen lain surut", num.dataset.t === "200 B" && /A · 20 %/.test(m.querySelector(".ctx-of").textContent) && segs[0].hasAttribute("data-dim") && !segs[1].hasAttribute("data-dim") && chips[1].hasAttribute("data-on"))
      m.set(null)
      truthy("meter: lepas → kembali ke total", num.dataset.t === "1000 B" && ![...segs].some((s) => s.hasAttribute("data-dim")))
      m.remove()
    }

    // ---------------------------------------------------------------- grafik batang bertumpuk
    {
      let picked = null, modeNow = null
      const DATA = { docs: [[2, 1], [0, 0], [1, 3]], secs: [[20, 5], [0, 0], [4, 40]] }
      const g = stackedBars({
        title: "Komposisi", modes: [{ id: "docs", label: "Dokumen", unit: "dokumen" }, { id: "secs", label: "Pasal", unit: "pasal" }], grow: false, sel: "z",
        onMode: (m) => { modeNow = m }, onPick: (c) => { picked = c.id },
        data: (m) => ({ cats: [{ id: "s", name: "Spec" }, { id: "p", name: "Proc" }], cols: ["x", "y", "z"].map((id, i) => ({ id, label: id.toUpperCase(), vals: DATA[m][i] })) }),
      })
      stage.append(g); await frame()
      const num = g.querySelector(".stb-num")
      truthy("grafik: 3 kolom, total dokumen 7, kolom kosong diberi garis kecil", g.querySelectorAll(".stb-col").length === 3 && num.dataset.t === "7" && !g.querySelectorAll(".stb-stub")[1].hidden && g.querySelectorAll(".stb-stub")[0].hidden)
      const h = (i, k) => parseFloat(g.querySelectorAll(".stb-col")[i].querySelectorAll(".stb-bar")[k].style.height)
      truthy("grafik: tinggi batang sebanding nilainya (kolom Z, 3 > 1)", h(2, 1) > h(2, 0) && h(2, 1) > 0 && h(1, 0) === 0)
      truthy("grafik: kolom terpilih ditebalkan di sumbu", g.querySelectorAll(".stb-lab")[2].hasAttribute("data-sel"))
      g.setAt(2)
      const tip = g.querySelector(".stb-tip").textContent
      truthy("grafik: tunjuk kolom → cincin & tooltip (label, total, rincian)", g.hasAttribute("data-scrub") && g.querySelectorAll(".stb-col")[2].hasAttribute("data-on") && /Z4/.test(tip) && /Proc3/.test(tip), tip)
      g.querySelector(".stb-plot").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
      truthy("grafik: Enter → kolom dipilih (saring)", picked === "z")
      g.querySelectorAll(".stb-tab")[1].click()
      truthy("grafik: ganti ke Pasal → angka 69, batang yang sama", num.dataset.t === "69" && modeNow === "secs" && g.querySelectorAll(".stb-col").length === 3 && g.querySelector(".stb-unit").textContent === "pasal")
      g.remove()
    }

    // ---------------------------------------------------------------- tumpukan pemberitahuan
    {
      _toastReset()
      let undone = 0
      toast("✓ Disimpan: A")
      toast("⚠︎ Gagal B")
      const u = toast("Dihapus: C", { action: "Urungkan", onAction: () => undone++, undo: true })
      toast("Info D")
      const st = _toastState()
      truthy("toast: maks. 3 bertumpuk, yang terbaru di depan, simbol ✓/⚠︎ jadi ikon", st.n === 3 && st.texts[0] === "Info D" && st.texts.includes("Disimpan: A") === false && st.texts.includes("Gagal B"), JSON.stringify(st))
      const kinds = [...document.querySelectorAll("#toast .tst-toast")].map((n) => n.dataset.kind)
      truthy("toast: jenis dikenali (warning, info)", kinds.includes("warning") && kinds.includes("info"))
      u.node.querySelector(".tst-act").click()
      await wait(320)
      truthy("toast: Urungkan menjalankan aksi lalu menutup toast itu", undone === 1 && !_toastState().texts.includes("Dihapus: C"))
      _toastReset()
      truthy("toast: kosong setelah dibersihkan", _toastState().n === 0)
    }

    // ---------------------------------------------------------------- suara & angka
    {
      localStorage.setItem(SK, "off")
      truthy("suara: mati → play() tidak membunyikan apa pun", soundOn() === false && play("glint") === false)
      localStorage.removeItem(SK)
      truthy("suara: belum diatur = mati (bawaan)", soundOn() === false)
      const n = document.createElement("span")
      popText(n, "12"); const first = n.querySelector(".bc-dg.up, .bc-dg.dn")
      popText(n, "15")
      truthy("angka: muncul tanpa animasi pertama kali, berganti dengan animasi per digit", !first && n.querySelectorAll(".bc-dg").length === 2 && !!n.querySelector(".bc-dg.up") && n.dataset.t === "15")
    }
  } finally {
    _toastReset()
    if (!hadToast) { const t = document.getElementById("toast"); if (t) t.remove() }
    stage.remove()
    if (soundWas === null) localStorage.removeItem(SK); else localStorage.setItem(SK, soundWas)
  }
}
