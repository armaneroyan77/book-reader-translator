/* ---------- utils: DOM-ի տարրեր, տեքստի օգնականներ, localStorage ---------- */
/* Ծրագրի տարրերը պահում ենք մեկ անգամ՝ սկզբում, երբ գիրքը դեռ բացված չէ։
   Այդպես գրքի ներսում id="toc" և նման id-ներ չեն կարող «գողանալ» ծրագրի տարրերը։ */
const appEls = {};
document.querySelectorAll("[id]").forEach((el) => (appEls[el.id] = el));
export const $ = (id) => appEls[id] || null;
export const appIds = Object.keys(appEls); // գրքի CSS-ը չպետք է կարողանա թիրախավորել սրանք
export const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
export const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem(k);
      return v ? JSON.parse(v) : d;
    } catch (e) {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {}
  },
};
export const bookEl = $("book");
export const status = (t) => ($("status").textContent = t || "");
export const bar = (v) => ($("bar").style.width = v == null ? "0" : v * 100 + "%");

export const norm = (w) => w.toLowerCase().trim();
// soft hyphen-ը և ՛ ՜ ՞ նշանները հանում ենք. Google-ը մաքուր բառը ավելի լավ է թարգմանում
export const clean = (t) => t.replace(/[\u00ad\u055b\u055c\u055e]/g, "").replace(/\s+/g, " ").trim();

// կարճ հեշ (FNV-1a)՝ տեղադրված տեքստի դիրքը հիշելու համար
export function hash(t) {
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36) + t.length.toString(36);
}

export const openDlg = (id) => $(id).classList.add("show");
/* Ծրագրի պատուհանները (.dlg) <body>-ի անմիջական զավակներն են (index.html)։ «body > »-ով փնտրում ենք միայն
   դրանք, որ գրքի ներսի տարրը (նույնիսկ եթե ինչ-որ կերպ ստանա class="dlg show") երբեք չհամարվի բաց պատուհան */
export const APP_DLG = "body > .dlg";
export const openDialog = () => document.querySelector(APP_DLG + ".show");
