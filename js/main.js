/* ---------- main: միացնում է մոդուլները և բացում է օրինակ գիրքը ----------
   Ծրագրի տարրերը (utils.js-ի $) պահվում են առաջին import-ի ժամանակ, երբ գիրքը դեռ բացված չէ։ */
import { bookEl } from "./utils.js";
import { open, goTo } from "./reader.js";
import { initFullscreen } from "./fullscreen.js";
import "./settings.js";
import "./menu.js";
import "./dialogs.js";
import { openFile } from "./files.js";
import { initLibrary } from "./library.js";
import { initWordPick } from "./word-pick.js";
import { show, hide } from "./popup.js";
import "./vocab.js";
import { SAMPLE } from "./sample.js";

initFullscreen({ goTo });
initLibrary({ openFile });
initWordPick({ show, hide });

const openSample = () =>
  open(
    {
      title: "Օրինակ գիրք",
      src: "փորձնական տեքստ, որ տեսնես ինչպես է աշխատում",
      n: 1,
      unit: "Էջ",
      flow: true,
      show: async () => {
        bookEl.innerHTML = '<div class="bk">' + SAMPLE[0] + "</div>";
      },
    },
    "sample",
  );
document.querySelector(".brand").onclick = openSample; // լոգոն վերադարձնում է սկզբնական էջ
openSample();

/* service worker (sw.js). ծրագիրը քեշից, առանց ինտերնետի, և «տեղադրել» հեռախոսում։
   Գրանցում ենք էջը բեռնվելուց հետո, որ առաջին բացումը չդանդաղի։ file://-ում և հին բրաուզերներում չկա։ */
if ("serviceWorker" in navigator && location.protocol !== "file:")
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch((e) => console.warn("sw", e)));
