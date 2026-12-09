/* ---------- IndexedDB «bt-lib» ----------
   v2-ում բազան ունի երեք պահոց.
   - meta  — գրադարանի ցուցակը (key, name, size, lastModified, type, title, n, unit, pos, opened). փոքր է,
             կարդացվում է արագ (ցուցակ, դիրքի պահում);
   - files — ֆայլերը (key, blob). կարդում ենք միայն գիրքը բացելիս;
   - tr    — Google-ի թարգմանությունների քեշը (k, res, t), «t» ինդեքսով՝ LRU-ի համար։
   v1-ի «books» պահոցը (մետա + blob միասին) տեղափոխվում է meta/files և ջնջվում։ */
const DB = "bt-lib",
  VER = 2;
let dbP = null;
export function db() {
  if (!window.indexedDB) return Promise.reject(new Error("no idb"));
  return (dbP ||= new Promise((ok, bad) => {
    const q = indexedDB.open(DB, VER);
    q.onupgradeneeded = () => {
      const d = q.result,
        t = q.transaction;
      if (!d.objectStoreNames.contains("meta")) d.createObjectStore("meta", { keyPath: "key" });
      if (!d.objectStoreNames.contains("files")) d.createObjectStore("files", { keyPath: "key" });
      if (!d.objectStoreNames.contains("tr")) d.createObjectStore("tr", { keyPath: "k" }).createIndex("t", "t");
      if (d.objectStoreNames.contains("books")) {
        const meta = t.objectStore("meta"),
          files = t.objectStore("files");
        t.objectStore("books").openCursor().onsuccess = (e) => {
          const c = e.target.result;
          if (!c) return d.deleteObjectStore("books");
          const { blob, ...m } = c.value;
          meta.put(m);
          files.put({ key: m.key, blob });
          c.continue();
        };
      }
    };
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
/* tx("meta", "readonly", (st) => …) կամ tx(["meta", "files"], "readwrite", (meta, files) => …) */
export async function tx(stores, mode, fn) {
  const d = await db();
  const names = [].concat(stores);
  return new Promise((ok, bad) => {
    const t = d.transaction(names, mode);
    let out;
    Promise.resolve(fn(...names.map((n) => t.objectStore(n)))).then((v) => (out = v));
    t.oncomplete = () => ok(out);
    t.onerror = () => bad(t.error);
    t.onabort = () => bad(t.error);
    setTimeout(() => bad(new Error("idb tx timeout")), 5000);
  });
}
export const req = (q) =>
  new Promise((ok, bad) => ((q.onsuccess = () => ok(q.result)), (q.onerror = () => bad(q.error))));
