import { $, esc } from "./utils.js";

// openFile-ը գալիս է files.js-ից initLibrary()-ով (առանց շրջանաձև import-ի)
let ctx = { openFile: () => {} };
export function initLibrary(c) {
  ctx = c;
}

/* ---------- library: opened books in IndexedDB («Վերջին գրքերը») ---------- */
const LIB_MAX = 30;
let dbP = null;
function db() {
  if (!window.indexedDB) return Promise.reject(new Error("no idb"));
  return (dbP ||= new Promise((ok, bad) => {
    const q = indexedDB.open("bt-lib", 1);
    q.onupgradeneeded = () => q.result.createObjectStore("books", { keyPath: "key" });
    q.onsuccess = () => {
      // այլ ներդիր կամ ջնջում է պահանջում բազան. փակում ենք, հաջորդ անգամ նորից կբացենք
      q.result.onversionchange = () => {
        q.result.close();
        dbP = null;
      };
      ok(q.result);
    };
    q.onerror = () => bad(q.error);
    q.onblocked = () => bad(new Error("idb blocked"));
    // որոշ բրաուզերներում (գաղտնի ռեժիմ, file://) IndexedDB-ն կարող է չպատասխանել.
    // գիրքը բացելը դրա պատճառով չպետք է կախվի
    setTimeout(() => bad(new Error("idb timeout")), 3000);
  }).catch((e) => {
    dbP = null;
    throw e;
  }));
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((ok, bad) => {
    const t = d.transaction("books", mode);
    const st = t.objectStore("books");
    let out;
    Promise.resolve(fn(st)).then((v) => (out = v));
    t.oncomplete = () => ok(out);
    t.onerror = () => bad(t.error);
    t.onabort = () => bad(t.error);
    setTimeout(() => bad(new Error("idb tx timeout")), 5000);
  });
}
const req = (q) => new Promise((ok, bad) => ((q.onsuccess = () => ok(q.result)), (q.onerror = () => bad(q.error))));
export async function libList() {
  try {
    const all = await tx("readonly", (st) => req(st.getAll()));
    return (all || []).sort((a, b) => b.opened - a.opened);
  } catch (e) {
    return [];
  }
}
// պահում ենք ֆայլը (Blob) գրադարանում. վերադարձնում է true, եթե հաջողվեց
export async function libSave(f, key, r, old) {
  try {
    await tx("readwrite", async (st) => {
      const prev = old || (await req(st.get(key)));
      st.put({
        key,
        name: f.name,
        size: f.size,
        lastModified: f.lastModified || 0,
        type: f.type,
        blob: f,
        title: r.title,
        n: r.n,
        unit: r.unit,
        pos: (prev && prev.pos) || null,
        opened: Date.now(),
      });
    });
    const all = await libList();
    if (all.length > LIB_MAX) await tx("readwrite", (st) => all.slice(LIB_MAX).forEach((b) => st.delete(b.key)));
    return true;
  } catch (e) {
    console.warn("library", e); // օր.՝ գաղտնի ռեժիմ կամ տեղը լցված է
    return false;
  }
}
export async function libUpdate(key, patch) {
  try {
    await tx("readwrite", async (st) => {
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
      await tx("readwrite", (st) => st.delete(del.dataset.del));
    } catch (err) {}
    return renderLib();
  }
  const b = e.target.closest("[data-k]");
  if (!b) return;
  const rec = (await libList()).find((x) => x.key === b.dataset.k);
  if (!rec) return renderLib();
  const f =
    rec.blob instanceof File
      ? rec.blob
      : new File([rec.blob], rec.name, { type: rec.type, lastModified: rec.lastModified });
  ctx.openFile(f, rec);
};
