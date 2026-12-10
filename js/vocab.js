import { $, esc, store, norm, clean, openDlg } from "./utils.js";
import { state } from "./state.js";

/* ---------- saved words ---------- */
// պահված բառ. k՝ փոքրատառ բանալի կրկնությունների համար, w՝ բնօրինակ ձևը ցուցադրելու համար
export const wKey = (x) => x.k || norm(clean(x.w));
export const words = store.get("bt-words", []);
const langSel = $("lang");
export const updCount = () => ($("cnt").textContent = $("cnt2").textContent = words.length);
export function setSaved(v) {
  $("pSave").classList.toggle("on", v);
  $("pSave").querySelector("span").textContent = v ? "Պահված է" : "Պահել";
}
$("pSave").onclick = () => {
  if (!state.curWord) return;
  const ex = words.find((x) => wKey(x) === state.curWord.k);
  const book = state.R && state.R.key !== "sample" ? state.R.title : "";
  if (ex) {
    if (state.curWord.tr) ex.tr = state.curWord.tr;
    ex.lang = langSel.value;
    ex.k = state.curWord.k;
    if (state.curWord.ctx) ex.ctx = state.curWord.ctx;
    if (book) ex.book = book;
  } else
    words.unshift({
      w: state.curWord.w,
      k: state.curWord.k,
      tr: state.curWord.tr,
      lang: langSel.value,
      book,
      ctx: state.curWord.ctx || "",
    });
  store.set("bt-words", words);
  setSaved(true);
  updCount();
};
function renderList() {
  $("wl").innerHTML = words.length
    ? words
        .map(
          (x, i) =>
            `<li><b>${esc(x.w)}${x.book ? `<small>${esc(x.book)}</small>` : ""}</b><span>${esc(x.tr || "—")}</span><button data-i="${i}" aria-label="Ջնջել"><svg><use href="#i-x" /></svg></button>${x.ctx ? `<q>${esc(x.ctx)}</q>` : ""}</li>`,
        )
        .join("")
    : '<li class="empty">Դեռ բառ չես պահել։<br />Սեղմիր բառի վրա և ընտրիր «Պահել»։</li>';
}
$("wl").onclick = (e) => {
  const b = e.target.closest("button[data-i]");
  if (!b) return;
  words.splice(+b.dataset.i, 1);
  store.set("bt-words", words);
  renderList();
  updCount();
};
$("listBtn").onclick = () => {
  renderList();
  openDlg("listDlg");
};
$("copyList").onclick = async () => {
  try {
    await navigator.clipboard.writeText(words.map((x) => x.w + " — " + x.tr).join("\n"));
    $("copyList").querySelector("span").textContent = "Պատճենված է ✓";
  } catch (e) {
    $("copyList").querySelector("span").textContent = "Չհաջողվեց";
  }
};
// CSV Anki-ի և Excel-ի համար. UTF-8 BOM-ով, որ Excel-ը հայերենը ճիշտ ցույց տա
$("exportCsv").onclick = () => {
  /* Formula injection. տեքստը գալիս է գրքից (անվստահելի), և Excel-ը/LibreOffice-ը «=…», «+…», «-…», «@…»-ով սկսվող
     բջիջը կաշխատեցնի որպես բանաձև։ Այդպիսի արժեքին (սկզբի բացատներից հետո) ավելացնում ենք «'»՝ տեքստ է */
  const cell = (v) => {
    let t = String(v || "").replace(/[\r\n]+/g, " ");
    if (/^\s*[=+\-@\t\r]/.test(t)) t = "'" + t;
    return '"' + t.replace(/"/g, '""') + '"';
  };
  const rows = words.map((x) => [x.w, x.tr, x.ctx, x.book].map(cell).join(";"));
  const blob = new Blob(["\ufeff" + rows.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "im-barery.csv";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
updCount();
