import { $, bookEl, openDlg } from "./utils.js";
import { state } from "./state.js";

// show/hide-ը գալիս են popup.js-ից initWordPick()-ով (popup.js-ը ինքն է ներմուծում ctxOf-ը)
let ui = { show: () => {}, hide: () => {} };
export function initWordPick(c) {
  ui = c;
}

/* ---------- արտաքին հղումներ գրքից ----------
   Բոլոր արտաքին հղումները (EPUB-ի <a href="http…">, PDF-ի .lk և PDF-ի բովանդակության url-ները) անցնում են
   այստեղով. նախ հարցնում ենք, ցույց տալով կայքի անունը։ Միայն http/https, միայն textContent։ */
let extUrl = "";
export function openExternal(href) {
  let u;
  try {
    u = new URL(String(href || "").trim());
  } catch (e) {
    return;
  }
  if (!/^https?:$/.test(u.protocol)) return;
  extUrl = u.href;
  $("extHost").textContent = u.hostname;
  $("extUrl").textContent = u.href;
  openDlg("extDlg");
  $("extOk").focus();
}
$("extOk").onclick = () => {
  $("extDlg").classList.remove("show");
  if (extUrl) window.open(extUrl, "_blank", "noopener,noreferrer");
  extUrl = "";
};
const extHref = (a) => {
  const h = a && a.getAttribute("href");
  return h && /^\s*https?:/i.test(h) ? h : "";
};

/* ---------- clicking a word ---------- */
// ՛ ՜ ՞ (U+055B, U+055C, U+055E) և soft hyphen (U+00AD) բառի ներսում են լինում. «ինչո՞ւ»-ն մեկ բառ է
const LET = /[\p{L}\p{M}\p{N}_'’\u055b\u055c\u055e\u00ad]/u;
const EDGE = /['’_\u00ad]/; // բառի սկզբում/վերջում սրանք բառի մաս չեն
function caretAt(x, y) {
  if (document.caretPositionFromPoint) {
    const p = document.caretPositionFromPoint(x, y);
    return p && { node: p.offsetNode, off: p.offset };
  }
  if (document.caretRangeFromPoint) {
    const r = document.caretRangeFromPoint(x, y);
    return r && { node: r.startContainer, off: r.startOffset };
  }
}
/* Բառը կարող է բաժանված լինել հարևան տեքստային հանգույցների միջև
   (<span>wo</span><span>rd</span>)։ Շարունակում ենք հարևան հանգույցներով,
   քանի դեռ չենք հանդիպել բացատի, <br>-ի, նկարի կամ բլոկային էլեմենտի։ PDF-ում՝ ոչ։ */
const inlineEl = (el) =>
  !/^(BR|IMG|svg|HR|INPUT|TEXTAREA|SELECT)$/i.test(el.nodeName) &&
  /^(inline|contents)$/.test(getComputedStyle(el).display);
const blockOf = (n) => {
  let el = n.parentElement;
  while (el && el !== bookEl && inlineEl(el)) el = el.parentElement;
  return el;
};
function extend(node, off, dir) {
  const blk = blockOf(node);
  const tw = document.createTreeWalker(bookEl, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  tw.currentNode = node;
  for (let k = 0; k < 20; k++) {
    const n = dir < 0 ? tw.previousNode() : tw.nextNode();
    if (!n || n === bookEl) break;
    if (n.nodeType === 1) {
      // հետ գնալիս ծնողները նույնպես են հանդիպում. բլոկ ծնողը նշանակում է բառի սահման
      if (!inlineEl(n)) break;
      continue;
    }
    const t = n.data;
    if (!t.length) continue;
    if (blockOf(n) !== blk) break;
    let i = dir < 0 ? t.length : 0;
    if (dir < 0) while (i > 0 && LET.test(t[i - 1])) i--;
    else while (i < t.length && LET.test(t[i])) i++;
    if (dir < 0 ? i === t.length : i === 0) break; // հարևանը բառով չի սկսվում/վերջանում
    node = n;
    off = i;
    if (dir < 0 ? i > 0 : i < t.length) break; // բառը այստեղ ավարտվեց
  }
  return [node, off];
}
export function wordAt(x, y) {
  const c = caretAt(x, y);
  if (!c || !c.node || c.node.nodeType !== 3 || !bookEl.contains(c.node)) return null;
  const t = c.node.data;
  let s = c.off,
    e = c.off;
  while (s > 0 && LET.test(t[s - 1])) s--;
  while (e < t.length && LET.test(t[e])) e++;
  let sn = c.node,
    en = c.node;
  const pdf = !!c.node.parentElement.closest(".textLayer");
  if (!pdf && s === 0) [sn, s] = extend(c.node, 0, -1);
  if (!pdf && e === t.length) [en, e] = extend(c.node, t.length, 1);
  while (s < sn.data.length && (sn !== en || s < e) && EDGE.test(sn.data[s])) s++;
  while (e > 0 && (sn !== en || e > s) && EDGE.test(en.data[e - 1])) e--;
  const r = document.createRange();
  try {
    r.setStart(sn, s);
    r.setEnd(en, e);
  } catch (err) {
    return null;
  }
  if (r.collapsed || !/\p{L}/u.test(r.toString())) return null;
  const hit = [...r.getClientRects()].some(
    (b) => x >= b.left - 3 && x <= b.right + 3 && y >= b.top - 3 && y <= b.bottom + 3,
  );
  return hit ? r : null;
}
// թարգմանում ենք կետի տակի բառը. PDF-ի հղման շերտը (.lk) ժամանակավորապես անջատում ենք
function translateAt(x, y) {
  bookEl.classList.add("nolk");
  const r = wordAt(x, y);
  bookEl.classList.remove("nolk");
  if (r) ui.show(r.toString(), r, false);
  else ui.hide();
}
let lpT = 0,
  lpDone = false;
bookEl.addEventListener("click", (e) => {
  if (lpDone) {
    // երկար սեղմումով արդեն թարգմանել ենք
    lpDone = false;
    e.preventDefault();
    return;
  }
  const a = e.target.closest("a");
  // Alt + click հղման վրա՝ թարգմանել բառը, ոչ թե անցնել հղումով
  if (a && e.altKey) {
    e.preventDefault();
    translateAt(e.clientX, e.clientY);
    return;
  }
  if (a && a.dataset.in) {
    e.preventDefault();
    state.R.link && state.R.link(a.dataset.in);
    return;
  }
  if (a && a.dataset.dest) {
    e.preventDefault();
    state.R.goDest && state.R.goDest(JSON.parse(a.dataset.dest));
    return;
  }
  if (extHref(a)) {
    e.preventDefault(); // բրաուզերը ինքը չի բացում. նախ հաստատում
    openExternal(extHref(a));
    return;
  }
  if (a && a.getAttribute("href") && a.getAttribute("href") !== "#") return;
  const sel = getSelection();
  if (sel && !sel.isCollapsed && sel.toString().trim() && bookEl.contains(sel.anchorNode)) {
    const r = sel.getRangeAt(0);
    ui.show(r.toString().replace(/\s+/g, " ").trim().slice(0, 300), r.cloneRange(), true);
    return;
  }
  const r = wordAt(e.clientX, e.clientY);
  if (r) ui.show(r.toString(), r, false);
  else ui.hide();
});
// հեռախոսում. երկար սեղմում հղման վրա → թարգմանել բառը
bookEl.addEventListener(
  "touchstart",
  (e) => {
    clearTimeout(lpT);
    lpDone = false;
    const a = e.target.closest("a");
    if (!a || e.touches.length !== 1) return;
    const { clientX: x, clientY: y } = e.touches[0];
    lpT = setTimeout(() => {
      lpDone = true;
      translateAt(x, y);
    }, 550);
  },
  { passive: true },
);
bookEl.addEventListener("touchmove", () => clearTimeout(lpT), { passive: true });
bookEl.addEventListener("touchend", (e) => {
  clearTimeout(lpT);
  if (lpDone) e.preventDefault(); // չբացել հղումը
});
// մկնիկի միջին կոճակը (նոր ներդիր) click չի առաջացնում. նույն հաստատումը
bookEl.addEventListener("auxclick", (e) => {
  const a = e.button === 1 && e.target.closest("a");
  if (!extHref(a)) return;
  e.preventDefault();
  openExternal(extHref(a));
});
bookEl.addEventListener("contextmenu", (e) => {
  if (lpDone && e.target.closest("a")) e.preventDefault();
});
/* հեռախոսում նշելը (selection) click չի առաջացնում. լսում ենք selectionchange-ը։
   Քարտը բացում ենք միայն երբ մատը բարձրացված է, և նշումը ~700 մվ չի փոխվել,
   այլապես այն բացվում էր նշիչները (handles) քաշելու ընթացքում */
let lastPtr = "mouse",
  selT = 0,
  selShown = "",
  fingers = 0;
addEventListener("pointerdown", (e) => (lastPtr = e.pointerType), true);
const onTouch = (e) => {
  fingers = e.touches.length;
  clearTimeout(selT);
  if (!fingers && lastPtr !== "mouse") selT = setTimeout(selDone, 700);
};
addEventListener("touchstart", onTouch, { capture: true, passive: true });
addEventListener("touchend", onTouch, { capture: true, passive: true });
addEventListener("touchcancel", onTouch, { capture: true, passive: true });
document.addEventListener("selectionchange", () => {
  clearTimeout(selT);
  if (lastPtr === "mouse") return; // մկնիկի դեպքում click-ն արդեն աշխատում է
  if (!fingers) selT = setTimeout(selDone, 700); // մատը դեռ էկրանին է՝ սպասում ենք touchend-ին
});
function selDone() {
  const sel = getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return (selShown = "");
  const text = sel.toString().replace(/\s+/g, " ").trim().slice(0, 300);
  if (!text || text === selShown || !bookEl.contains(sel.anchorNode) || !bookEl.contains(sel.focusNode)) return;
  selShown = text;
  const r = sel.getRangeAt(0).cloneRange();
  ui.show(text, r, !/^\S+$/.test(text));
}

export function ctxOf(r) {
  const n = r.startContainer;
  const el = n.parentElement;
  const blk =
    el.closest("p,li,pre,td,th,h1,h2,h3,h4,h5,h6,blockquote,figcaption,dd,dt,.textLayer,.txt") || el;
  const pre = document.createRange();
  pre.setStart(blk, 0);
  pre.setEnd(n, r.startOffset);
  let full = blk.textContent,
    i = pre.toString().length;
  if (blk.matches("pre")) {
    const s = full.lastIndexOf("\n", i - 1) + 1,
      e = full.indexOf("\n", i);
    return {
      code: true,
      ctx: full
        .slice(s, e < 0 ? undefined : e)
        .trim()
        .slice(0, 300),
    };
  }
  const left = full.slice(Math.max(0, i - 300), i),
    right = full.slice(i, i + 300);
  const ls = left.search(/[^.!?։]*$/),
    re = right.search(/[.!?։]/);
  return {
    code: !!el.closest("code,kbd,samp,tt"),
    ctx: (left.slice(ls) + (re < 0 ? right : right.slice(0, re + 1))).replace(/\s+/g, " ").trim(),
  };
}
