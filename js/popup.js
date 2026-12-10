import { $, esc, store, norm, clean, bookEl } from "./utils.js";
import { state } from "./state.js";
import { gCode, google, claudeTr, hasClaude } from "./translate.js";
import { ctxOf } from "./word-pick.js";
import { trGet, trSet } from "./trcache.js";
import { words, wKey, setSaved } from "./vocab.js";

/* ---------- translation slip ---------- */
let ctrl = null;
const langSel = $("lang");
langSel.value = store.get("bt-lang", "Armenian");
langSel.onchange = () => {
  store.set("bt-lang", langSel.value);
  hide();
};
const cache = {},
  hl = $("hl");
export const pop = $("pop");
export function hide() {
  pop.classList.remove("show");
  hl.style.display = "none";
  state.curRange = null;
  if (ctrl) ctrl.abort();
}
$("popX").onclick = hide;
export function place(r, noScroll) {
  const rs = [...r.getClientRects()];
  if (!rs.length) return;
  const a = rs[0],
    b = rs[rs.length - 1];
  // բառը կարող է մի քանի span-ից լինել. ընդգծում ենք առաջին տողի բոլոր մասերը
  const right = Math.max(...rs.filter((q) => Math.abs(q.top - a.top) < a.height / 2).map((q) => q.right));
  Object.assign(hl.style, {
    display: "block",
    left: a.left + scrollX + "px",
    top: a.top + scrollY + "px",
    width: right - a.left + "px",
    height: a.height + "px",
  });
  // բառը հորիզոնական ոլորումով դուրս է եկել գրքի տեսանելի մասից
  const bk = bookEl.getBoundingClientRect();
  if (right < bk.left || a.left > bk.right) hl.style.display = "none";
  const pw = Math.min(350, innerWidth - 20);
  let x = b.left + scrollX + b.width / 2 - pw / 2;
  x = Math.max(10 + scrollX, Math.min(x, scrollX + innerWidth - pw - 10));
  let y = b.bottom + scrollY + 8;
  if (b.bottom + 240 > innerHeight && a.top > 260)
    y = a.top + scrollY - 8 - Math.min(pop.offsetHeight || 220, 300);
  pop.style.left = x + "px";
  pop.style.top = y + "px";
  // հեռախոսում քարտը ներքևում է. ոլորում ենք, որ բառը չմնա նրա տակ։
  // Բայց ոչ մատով նշված տեքստի դեպքում. ոլորումը էջը կշարժեր մատի տակ և կմեծացներ նշումը
  const sel = getSelection();
  const selecting = sel && !sel.isCollapsed;
  if (phone.matches && !selecting && !noScroll && pop.classList.contains("show")) {
    const lim = innerHeight - pop.offsetHeight - 16;
    if (b.bottom > lim) scrollBy({ top: b.bottom - lim, behavior: "smooth" });
  }
}
const phone = matchMedia("(max-width: 600px)");
// մեծացված PDF-ը #book-ի ներսում ոլորվում է հորիզոնական. ընդգծումը և քարտը տանում ենք բառի հետ
bookEl.addEventListener("scroll", () => state.curRange && pop.classList.contains("show") && place(state.curRange, true), {
  passive: true,
});
// Google-ի թարգմանությունների մշտական քեշը՝ trcache.js (IndexedDB, LRU 2000)
export async function show(text, r, phrase) {
  hide();
  state.curRange = r;
  const lang = langSel.value;
  const { ctx, code } = ctxOf(r);
  const q = clean(text);
  state.curWord = { w: text.replace(/\u00ad/g, "").trim(), k: norm(q), tr: "", ctx };
  $("pWord").textContent = state.curWord.w;
  $("pTr").textContent = "";
  $("pInfo").textContent = "";
  $("pG").href =
    `https://translate.google.com/?sl=auto&tl=${gCode[lang]}&text=${encodeURIComponent(q)}&op=translate`;
  setSaved(words.some((x) => wKey(x) === state.curWord.k));
  pop.classList.add("show");
  place(r);
  const key = [lang, state.curWord.k].join("|");
  if (cache[key]) return fill(cache[key]);
  const stored = await trGet(lang, state.curWord.k);
  if (state.curRange !== r) return; // այդ ընթացքում սեղմել են այլ բառի վրա կամ փակել են
  if (stored) {
    cache[key] = stored;
    return fill(stored);
  }
  $("pTr").innerHTML = '<span class="wait">Թարգմանում եմ…</span>';
  ctrl = new AbortController();
  const mine = r;
  const signal = ctrl.signal;
  let res = null,
    fromGoogle = false;
  try {
    res = await google(q, gCode[lang], signal);
    fromGoogle = true;
  } catch (err) {
    if (err && err.name === "AbortError") return;
    if (hasClaude()) {
      try {
        res = await claudeTr(q, ctx, code, lang, phrase, signal);
      } catch (e2) {
        if (e2 && (e2.name === "AbortError" || e2.code === "aborted")) return;
      }
    }
  }
  if (state.curRange !== mine) return;
  if (!res || !res.translation) {
    $("pTr").textContent = "";
    $("pInfo").textContent = "Չհաջողվեց թարգմանել (ստուգիր ինտերնետը)։ Փորձիր նորից կամ սեղմիր «Google Translate»։";
    return;
  }
  cache[key] = res;
  if (fromGoogle) trSet(lang, state.curWord.k, res);
  fill(res);
  place(mine);
}

export function fill(r) {
  $("pTr").textContent = r.translation || "";
  let h = "";
  const top = [];
  if (r.pos) top.push(`<span class="chip pos">${esc(r.pos)}</span>`);
  if (r.base && norm(r.base) !== state.curWord.k) top.push(`<span class="chip base">${esc(r.base)}</span>`);
  if (top.length) h += `<div class="row">${top.join("")}</div>`;
  if (r.meaning) h += `<p class="mean">${esc(r.meaning)}</p>`;
  const alts = String(r.other || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  if (alts.length)
    h += `<span class="lab">Այլ իմաստներ</span><div class="row">${alts.map((x) => `<span class="chip">${esc(x)}</span>`).join("")}</div>`;
  $("pInfo").innerHTML = h;
  state.curWord.tr = r.translation || "";
  state.curWord.src = r.src || "";
  // եթե «Պահել»-ը սեղմվել էր մինչև թարգմանության գալը, լրացնում ենք այն հիմա
  const ex = words.find((x) => wKey(x) === state.curWord.k);
  if (ex && !ex.tr && state.curWord.tr) {
    ex.tr = state.curWord.tr;
    store.set("bt-words", words);
  }
}
$("pSpeak").onclick = () => {
  if (!state.curWord || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance($("pWord").textContent);
  if (state.curWord.src) u.lang = state.curWord.src;
  speechSynthesis.speak(u);
};
