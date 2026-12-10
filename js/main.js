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

/* ---------- clickjacking ----------
   GitHub Pages-ը header չի ուղարկում, իսկ CSP frame-ancestors-ը <meta>-ով չի աշխատում։ Եթե ծրագիրը բացված է
   ուրիշի iframe-ի ներսում (բացի Claude artifact-ից, տես translate.js), փորձում ենք դուրս գալ դեպի վերին պատուհան։
   Եթե չի ստացվում (sandbox, կամ բրաուզերը արգելում է առանց օգտատիրոջ սեղմման), ինտերֆեյսը հանում ենք
   և ցույց ենք տալիս կարճ հաղորդագրություն։ import-ները արդեն աշխատել են (միայն կապել են handler-ներ), իսկ ծրագրի
   մեկնարկը (գրադարան, օրինակ գիրք, service worker) այս դեպքում չի կատարվում (blocked)։ */
const framed = (() => {
  try {
    return window.top !== window.self;
  } catch (e) {
    return true;
  }
})();
const blocked = framed && !window.claude;
if (blocked) {
  try {
    window.top.location = window.self.location.href;
  } catch (e) {}
  const msg = document.createElement("p");
  msg.style.cssText = "max-width:420px;margin:40px auto;padding:0 20px;font:16px/1.6 system-ui,sans-serif;text-align:center";
  msg.textContent = "Գիրք-թարգմանիչը չի աշխատում ուրիշ կայքի ներսում։ Բացիր այն անմիջապես՝ ";
  const a = document.createElement("a");
  a.href = a.textContent = window.self.location.href;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  msg.append(a);
  document.body.replaceChildren(msg);
}

if (!blocked) {
  initFullscreen({ goTo });
  initLibrary({ openFile });
  initWordPick({ show, hide });
}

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
if (!blocked) {
  document.querySelector(".brand").onclick = openSample; // լոգոն վերադարձնում է սկզբնական էջ
  openSample();
}

/* service worker (sw.js). ծրագիրը քեշից, առանց ինտերնետի, և «տեղադրել» հեռախոսում։
   Գրանցում ենք էջը բեռնվելուց հետո, որ առաջին բացումը չդանդաղի։ file://-ում և հին բրաուզերներում չկա։ */
if (!blocked && "serviceWorker" in navigator && location.protocol !== "file:")
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch((e) => console.warn("sw", e)));
