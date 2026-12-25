// Editor tabel baris umum untuk modul Desain (beban terfaktor, batang, titik grid, lalu lintas):
// kolom angka mengikuti satuan tampilan (kind F, M, Q, m, mm …), teks, atau pilihan. Data tetap tersimpan dalam satuan SI.
import { L, uFac } from "./core.js"
import { el, parseNum, fmtIn, isConv, uLab } from "./ui.js"
import { nameCells } from "../icons.js"

// cols: [{ k, lab, u?: kind, t?: "t" | "s", opts?: {v: label}, lo?, hi?, w? }]
// o: { max, min, add(rows) → baris baru, extra: [[label, fn(st)]], note, cls }
export function rowsEditor(st, key, cols, onChange, o = {}) {
  const box = el("div", "dz-tbl-wrap")
  const draw = () => {
    box.textContent = ""
    const rows = st[key] || (st[key] = [])
    const tb = el("table", "dz-edit" + (o.cls ? " " + o.cls : "")), hd = el("tr")
    cols.forEach((c) => hd.append(el("th", null, c.u && isConv(c.u) ? `${c.lab} (${uLab(c.u)})` : c.u ? `${c.lab} (${c.u})` : c.lab)))
    hd.append(el("th", null, ""))
    tb.append(hd)
    rows.forEach((r, i) => {
      const tr = el("tr"), tag = r.id ?? i + 1
      cols.forEach((c) => {
        const td = el("td")
        if (c.t === "s") {
          const sel = el("select")
          Object.entries(c.opts).forEach(([v, t]) => { const op = el("option", null, t); op.value = v; if (String(r[c.k]) === v) op.selected = true; sel.append(op) })
          sel.onchange = () => { r[c.k] = typeof r[c.k] === "number" ? Number(sel.value) : sel.value; onChange(!!c.struct) }
          sel.setAttribute("aria-label", `${c.lab} · ${tag}`); td.append(sel)
        } else {
          const inp = el("input"); inp.type = "text"; inp.autocomplete = "off"; inp.setAttribute("aria-label", `${c.lab} · ${tag}`)
          if (c.t === "t") {
            inp.value = r[c.k] ?? ""; inp.maxLength = c.max || 32; inp.className = "dz-idin" + (c.max > 32 ? " wide" : "")
            inp.oninput = () => { r[c.k] = inp.value.trim(); onChange(false) }
          } else {
            const fac = c.u && isConv(c.u) ? uFac(c.u) : 1, lo = (c.lo ?? 0) / fac, hi = (c.hi ?? 1e9) / fac
            inp.inputMode = (c.lo ?? 0) < 0 ? "text" : "decimal"; inp.value = fmtIn(fac !== 1 ? +((r[c.k] ?? 0) / fac).toPrecision(5) : r[c.k])
            inp.oninput = () => { const v = parseNum(inp.value), ok = !isNaN(v) && v >= lo && v <= hi; inp.classList.toggle("bad", !ok); if (ok) { r[c.k] = v * fac; onChange(false) } }
            inp.onchange = () => { inp.value = fmtIn(fac !== 1 ? +((r[c.k] ?? 0) / fac).toPrecision(5) : r[c.k]); inp.classList.remove("bad"); if (c.struct) onChange(true) }
          }
          td.append(inp)
        }
        tr.append(td)
      })
      const del = el("button", "dz-x", "✕"); del.type = "button"; del.title = L("Hapus baris", "Remove row"); del.disabled = rows.length <= (o.min ?? 1)
      del.setAttribute("aria-label", `${L("Hapus baris", "Remove row")} ${tag}`)
      del.onclick = () => { rows.splice(i, 1); draw(); onChange(true) }
      const td = el("td"); td.append(del); tr.append(td)
      tb.append(tr)
    })
    box.append(nameCells(tb, L("Hapus", "Remove")))
    const bar = el("div", "dz-drn-bar")
    const add = el("button", "dz-add", o.addLab || L("＋ Tambah baris", "＋ Add row")); add.type = "button"; add.disabled = rows.length >= (o.max ?? 60)
    add.onclick = () => { const last = rows[rows.length - 1] || {}; rows.push(o.add ? o.add(rows) : { ...last, id: `${String(last.id || "R").replace(/\d+$/, "")}${rows.length + 1}` }); draw(); onChange(true) }
    bar.append(add)
    for (const [lab, fn] of o.extra || []) { const b = el("button", "dz-add", lab); b.type = "button"; b.onclick = () => { fn(st); draw(); onChange(true) }; bar.append(b) }
    box.append(bar)
    if (o.note) box.append(el("p", "dz-note", o.note))
  }
  draw()
  return box
}
// ambil angka dari baris (fallback bila kosong/rusak)
export const num = (v, d = 0) => (typeof v === "number" && isFinite(v) ? v : d)

// ---- riwayat revisi dokumen (kepala laporan Excel/PDF): Rev, tanggal, uraian, dibuat, diperiksa, disetujui
// Rev berikutnya: A → B → … (huruf), 0 → 1 → … (angka); baris baru memakai tanggal hari ini dan nama di data proyek
export const nextRev = (r) => { const t = String(r || "").trim(); return !t ? "A" : /^[A-Ya-y]$/.test(t) ? String.fromCharCode(t.charCodeAt(0) + 1) : /^\d+$/.test(t) ? String(+t + 1) : t + "1" }
export const todayTxt = (d = new Date()) => { const p = (x) => String(x).padStart(2, "0"); return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}` }
export function revEditor(info, onChange, onRev) {
  if (!Array.isArray(info.revs)) info.revs = []
  const cols = [{ k: "rev", lab: "Rev.", t: "t", max: 6 }, { k: "date", lab: L("Tanggal", "Date"), t: "t", max: 12 }, { k: "desc", lab: L("Uraian", "Description"), t: "t", max: 80 },
    { k: "by", lab: L("Dibuat", "Prepared"), t: "t" }, { k: "chk", lab: L("Diperiksa", "Checked"), t: "t" }, { k: "app", lab: L("Disetujui", "Approved"), t: "t" }]
  return rowsEditor(info, "revs", cols, onChange, { min: 0, max: 20, cls: "dz-revt", addLab: L("＋ Revisi baru", "＋ New revision"),
    add: (rows) => {
      const last = rows[rows.length - 1], rev = nextRev(last && last.rev)
      info.rev = rev; if (onRev) onRev(rev)
      return { rev, date: todayTxt(), desc: rows.length ? L("Diterbitkan untuk persetujuan", "Issued for approval") : L("Diterbitkan untuk tinjauan", "Issued for review"), by: info.eng || "", chk: info.chk || "", app: info.app || "" }
    },
    note: L("Revisi baru mengisi Rev. di kepala laporan. Tabel ini dicetak di halaman pertama PDF dan lembar Ringkasan Excel.", "A new revision sets Rev. in the report header. This table is printed on the first PDF page and the Excel Summary sheet.") })
}
