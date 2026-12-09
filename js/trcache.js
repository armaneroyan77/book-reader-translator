/* ---------- Google-ի թարգմանությունների մշտական քեշ (IndexedDB «tr» պահոց) ----------
   Բանալին՝ լեզու + բառ (Google-ը համատեքստը հաշվի չի առնում)։ LRU. ամեն կարդալիս «t»-ն թարմացվում է,
   2000-ից ավելի գրառումների դեպքում ջնջվում են ամենահները։
   Առաջ քեշը localStorage-ում էր (bt-tr:<լեզու>:<բառ> և bt-tr-idx). առաջին գործարկման ժամանակ տեղափոխում ենք։ */
import { tx, req } from "./idb.js";

const TR_MAX = 2000;
const key = (lang, w) => lang + ":" + w;

export async function trGet(lang, w) {
  try {
    return await tx("tr", "readwrite", async (st) => {
      const rec = await req(st.get(key(lang, w)));
      if (!rec) return null;
      rec.t = Date.now();
      st.put(rec);
      return rec.res;
    });
  } catch (e) {
    return null; // IndexedDB չկա. ուղղակի կթարգմանենք նորից
  }
}
export async function trSet(lang, w, res) {
  try {
    await tx("tr", "readwrite", (st) => st.put({ k: key(lang, w), res, t: Date.now() }));
    await trim();
  } catch (e) {}
}
async function trim() {
  await tx("tr", "readwrite", async (st) => {
    let extra = (await req(st.count())) - TR_MAX;
    if (extra <= 0) return;
    const cur = st.index("t").openKeyCursor(); // ամենահնից
    cur.onsuccess = () => {
      const c = cur.result;
      if (!c || extra-- <= 0) return;
      st.delete(c.primaryKey);
      c.continue();
    };
  });
}

// localStorage → IndexedDB (մեկ անգամ, էջը բեռնվելուց հետո, որ չդանդաղեցնի մեկնարկը)
async function migrate() {
  let keys;
  try {
    keys = Object.keys(localStorage).filter((k) => k.startsWith("bt-tr:"));
  } catch (e) {
    return;
  }
  if (!keys.length && localStorage.getItem("bt-tr-idx") === null) return;
  let order = [];
  try {
    order = JSON.parse(localStorage.getItem("bt-tr-idx") || "[]");
  } catch (e) {}
  // հին ինդեքսի հերթականությունը (հնից նոր) պահում ենք LRU-ի համար
  const rank = new Map(order.map((k, i) => [k, i]));
  keys.sort((a, b) => (rank.get(a) ?? -1) - (rank.get(b) ?? -1));
  const t0 = Date.now() - keys.length;
  try {
    await tx("tr", "readwrite", (st) =>
      keys.forEach((k, i) => {
        try {
          const res = JSON.parse(localStorage.getItem(k));
          if (res) st.put({ k: k.slice("bt-tr:".length), res, t: t0 + i });
        } catch (e) {}
      }),
    );
  } catch (e) {
    return; // IndexedDB չաշխատեց. localStorage-ը չենք ջնջում
  }
  keys.forEach((k) => localStorage.removeItem(k));
  localStorage.removeItem("bt-tr-idx");
  trim().catch(() => {});
}
(window.requestIdleCallback || setTimeout)(() => migrate(), { timeout: 3000 });
