import { $ } from "./utils.js";

/* ---------- mobile menu ----------
   Հեռախոսում գործիքները (.tools) բացվում են ներքևից դուրս եկող պանելում «⋯» կոճակով */
export function setMenu(v) {
  document.body.classList.toggle("menu", v);
  $("moreBtn").setAttribute("aria-expanded", v);
}
$("moreBtn").onclick = () => setMenu(!document.body.classList.contains("menu"));
$("menuX").onclick = $("menuBg").onclick = () => setMenu(false);
["pasteBtn", "tocBtn", "fullBtn"].forEach((id) => $(id).addEventListener("click", () => setMenu(false)));
$("file").addEventListener("change", () => setMenu(false));
$("mWords").onclick = () => $("listBtn").click();
document.addEventListener("keydown", (e) => e.key === "Escape" && setMenu(false));
