import { $, esc, hash, openDlg, APP_DLG } from "./utils.js";
import { state } from "./state.js";
import { open } from "./reader.js";

/* ---------- dialogs ---------- */
document
  .querySelectorAll("[data-close]")
  .forEach((b) => (b.onclick = () => b.closest(APP_DLG).classList.remove("show")));
document.querySelectorAll(APP_DLG).forEach(
  (d) =>
    (d.onclick = (e) => {
      if (e.target === d) d.classList.remove("show");
    }),
);
$("pasteBtn").onclick = () => {
  openDlg("pasteDlg");
  $("pasteTa").focus();
};
$("pasteOk").onclick = async () => {
  const t = $("pasteTa").value;
  if (!t.trim()) return;
  $("pasteDlg").classList.remove("show");
  const { txtReader } = await import("./formats/txt.js"); // բեռնվում է միայն առաջին անգամ
  open(txtReader(t.trim().split("\n")[0].slice(0, 60), "Տեղադրված տեքստ", t), "t:" + hash(t));
};
$("tocBtn").onclick = () => {
  const walk = (items) =>
    items
      .map(
        (it, k) =>
          `<li><button data-k="${it._k}">${esc(it.t || "—")}</button>${it.kids && it.kids.length ? "<ul>" + walk(it.kids) + "</ul>" : ""}</li>`,
      )
      .join("");
  let k = 0;
  const flat = [];
  (function num(a) {
    a.forEach((x) => {
      x._k = k++;
      flat.push(x);
      if (x.kids) num(x.kids);
    });
  })(state.R.toc);
  $("toc").innerHTML = walk(state.R.toc);
  $("toc").onclick = (e) => {
    const b = e.target.closest("button[data-k]");
    if (!b) return;
    $("tocDlg").classList.remove("show");
    flat[+b.dataset.k].go();
  };
  openDlg("tocDlg");
};
