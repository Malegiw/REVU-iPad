// Editor tabel baris umum untuk modul Desain (beban terfaktor, batang, titik grid, lalu lintas):
// kolom angka mengikuti satuan tampilan (kind F, M, Q, m, mm …), teks, atau pilihan. Data tetap tersimpan dalam satuan SI.
import { L, uFac } from "./core.js"
import { el, parseNum, fmtIn, isConv, uLab } from "./ui.js"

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
            inp.value = r[c.k] ?? ""; inp.maxLength = 32; inp.className = "dz-idin"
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
    box.append(tb)
    const bar = el("div", "dz-drn-bar")
    const add = el("button", "dz-add", L("＋ Tambah baris", "＋ Add row")); add.type = "button"; add.disabled = rows.length >= (o.max ?? 60)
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
