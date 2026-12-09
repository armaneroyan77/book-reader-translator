import { $, esc } from "./utils.js";
import { tx, req } from "./idb.js";

// openFile-ը գալիս է files.js-ից initLibrary()-ով (առանց շրջանաձև import-ի)
let ctx = { openFile: () => {} };
export function initLibrary(c) {
  ctx = c;
}

/* ---------- library: opened books in IndexedDB («Վերջին գրքերը») ----------
   Ցուցակը և դիրքը՝ «meta» պահոցից (փոքր գրառումներ), ֆայլը՝ «files»-ից միայն բացելիս (տես idb.js) */
const LIB_MAX = 30;
export async function libList() {
  try {
    const all = await tx("meta", "readonly", (st) => req(st.getAll()));
    return (all || []).sort((a, b) => b.opened - a.opened);
  } catch (e) {
    return [];
  }
}
// պահում ենք ֆայլը (Blob) գրադարանում. վերադարձնում է true, եթե հաջողվեց
export async function libSave(f, key, r, old) {
  try {
    await tx(["meta", "files"], "readwrite", async (meta, files) => {
      const prev = old || (await req(meta.get(key)));
      meta.put({
        key,
        name: f.name,
        size: f.size,
        lastModified: f.lastModified || 0,
        type: f.type,
        title: r.title,
        n: r.n,
        unit: r.unit,
        pos: (prev && prev.pos) || null,
        opened: Date.now(),
      });
      // նույն ֆայլը գրադարանից բացելիս blob-ը նորից չենք գրում
      if (!old) files.put({ key, blob: f });
    });
    const all = await libList();
    if (all.length > LIB_MAX) await libDel(all.slice(LIB_MAX).map((b) => b.key));
    return true;
  } catch (e) {
    console.warn("library", e); // օր.՝ գաղտնի ռեժիմ կամ տեղը լցված է
    return false;
  }
}
const libDel = (keys) =>
  tx(["meta", "files"], "readwrite", (meta, files) =>
    keys.forEach((k) => {
      meta.delete(k);
      files.delete(k);
    }),
  );
export async function libUpdate(key, patch) {
  try {
    await tx("meta", "readwrite", async (st) => {
      const b = await req(st.get(key));
      if (b) st.put(Object.assign(b, patch));
    });
  } catch (e) {}
}
const fmtSize = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + " ՄԲ" : Math.max(1, Math.round(n / 1024)) + " ԿԲ");
export async function renderLib() {
  const list = await libList();
  const el = $("libList");
  $("lib").classList.toggle("empty", !list.length);
  el.innerHTML = list
    .map(
      (b) =>
        `<li><button class="lbk" data-k="${esc(b.key)}"><span class="ext">${esc((b.name.split(".").pop() || "").toUpperCase())}</span><b>${esc(b.title || b.name)}</b><small>${esc(b.name)} · ${fmtSize(b.size)}${b.pos && b.n ? ` · ${esc(b.unit || "Էջ")} ${b.pos.i + 1} / ${b.n}` : ""}</small></button><button class="ib" data-del="${esc(b.key)}" aria-label="Ջնջել" title="Ջնջել գրադարանից"><svg><use href="#i-x" /></svg></button></li>`,
    )
    .join("");
}
$("libList").onclick = async (e) => {
  const del = e.target.closest("[data-del]");
  if (del) {
    try {
      await libDel([del.dataset.del]);
    } catch (err) {}
    return renderLib();
  }
  const b = e.target.closest("[data-k]");
  if (!b) return;
  let rec, file;
  try {
    rec = await tx("meta", "readonly", (st) => req(st.get(b.dataset.k)));
    file = rec && (await tx("files", "readonly", (st) => req(st.get(rec.key))));
  } catch (err) {}
  if (!rec || !file) return renderLib();
  const f =
    file.blob instanceof File
      ? file.blob
      : new File([file.blob], rec.name, { type: rec.type, lastModified: rec.lastModified });
  ctx.openFile(f, rec);
};
