import { $, esc, store, openDialog, APP_DLG } from "./utils.js";
import { state } from "./state.js";
import { hide } from "./popup.js";

// goTo-ն գալիս է reader.js-ից initFullscreen()-ով (առանց շրջանաձև import-ի)
let goTo = () => {};
export function initFullscreen(ctx) {
  goTo = ctx.goTo;
}

/* ---------- full screen (reading mode) ----------
   Ամբողջ էկրանով ռեժիմ. միայն այստեղ է աշխատում էջի փոխումը ոլորելով։ */
export function setFull(v) {
  if (v === state.full) return;
  state.full = v;
  hide();
  document.body.classList.toggle("full", v);
  $("fullBtn").classList.toggle("on", v);
  $("fullBtn").setAttribute("aria-pressed", v);
  const d = document;
  try {
    if (v && !d.fullscreenElement && d.documentElement.requestFullscreen)
      d.documentElement.requestFullscreen().catch(() => {});
    if (!v && d.fullscreenElement) d.exitFullscreen().catch(() => {});
  } catch (e) {}
  if (typeof resetPull === "function") resetPull();
  if (v) markSide(true);
}
$("fullBtn").onclick = () => setFull(!state.full);
$("exitFull").onclick = () => setFull(false);
// եթե բրաուզերի full screen-ից դուրս են գալիս Esc-ով, դուրս ենք գալիս նաև ռեժիմից
document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement && state.full) setFull(false);
});


/* ---------- side page list (full screen mode) ----------
   Ձախ կողմում բոլոր էջերը իրար տակ. սեղմիր՝ անցնելու համար։
   PDF-ի համար փոքր նկարներ են (նկարվում են միայն երբ երևում են), մնացածի համար՝ անուն/տեքստ։ */
const sideList = $("sideList");
let sideObs = null,
  thumbQ = [],
  thumbBusy = false,
  sideFor = null;
export function setSide(v) {
  state.sideOpen = v;
  store.set("bt-side", v);
  document.body.classList.toggle("side", v);
  $("sideBtn").classList.toggle("on", v);
  $("sideBtn").setAttribute("aria-pressed", v);
  if (v) markSide(true);
}
$("sideBtn").onclick = () => setSide(!state.sideOpen);
setSide(state.sideOpen);
export function buildSide() {
  if (!state.R || sideFor === state.R) return;
  sideFor = state.R;
  thumbQ = [];
  if (sideObs) sideObs.disconnect();
  const labels = {};
  (function walk(a) {
    (a || []).forEach((x) => {
      if (x.i >= 0 && !(x.i in labels)) labels[x.i] = x.t;
      walk(x.kids);
    });
  })(state.R.toc);
  $("sideN").textContent = state.R.n;
  let h = "";
  for (let i = 0; i < state.R.n; i++) {
    let inner = "";
    if (!state.R.thumb) {
      const t = labels[i] || "";
      const body = state.R.label ? state.R.label(i) : "";
      inner = `<div class="tx">${t ? `<b>${esc(t)}</b>` : ""}${body ? esc(body) : t ? "" : `<i>${esc(state.R.unit)} ${i + 1}</i>`}</div>`;
    }
    h += `<button class="sp" data-i="${i}" title="${esc(state.R.unit)} ${i + 1}"><div class="th${state.R.thumb ? " pdf" : ""}">${inner}</div><span>${i + 1}</span></button>`;
  }
  sideList.innerHTML = h;
  if (state.R.thumb) {
    const my = state.R;
    sideObs = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (!e.isIntersecting) return;
          sideObs.unobserve(e.target);
          thumbQ.push([my, e.target]);
          pumpThumbs();
        }),
      { root: sideList, rootMargin: "400px 0px" },
    );
    sideList.querySelectorAll(".th").forEach((t) => sideObs.observe(t));
  }
  markSide(true);
}
async function pumpThumbs() {
  if (thumbBusy) return;
  thumbBusy = true;
  while (thumbQ.length) {
    const [r, el] = thumbQ.shift();
    if (r !== state.R) continue;
    try {
      const cv = await r.thumb(+el.parentElement.dataset.i, 150);
      if (r === state.R) el.replaceChildren(cv);
    } catch (e) {}
  }
  thumbBusy = false;
}
export function markSide(center) {
  const old = sideList.querySelector(".sp.cur");
  if (old) old.classList.remove("cur");
  const b = sideList.querySelector(`.sp[data-i="${state.cur}"]`);
  if (!b) return;
  b.classList.add("cur");
  if (!state.full || !state.sideOpen) return;
  const lr = sideList.getBoundingClientRect(),
    br = b.getBoundingClientRect();
  if (center || br.top < lr.top || br.bottom > lr.bottom)
    sideList.scrollTop += br.top - lr.top - (lr.height - br.height) / 2;
}
sideList.onclick = (e) => {
  const b = e.target.closest(".sp");
  if (!b) return;
  goTo(+b.dataset.i);
  if (innerWidth <= 820) setSide(false);
};

/* ---------- page turning by scrolling ----------
   Էջի վերջում շարունակում ես ոլորել ներքև → հաջորդ էջ.
   Էջի սկզբում ոլորում ես վերև → նախորդ էջ (բացվում է նրա վերջից)։ */
const PULL = 260; // որքան պետք է «ավել» ոլորել (px)
const turnEl = document.createElement("div");
turnEl.id = "turn";
turnEl.innerHTML = '<svg><use href="#i-right" /></svg><span></span><i></i>';
document.body.append(turnEl);
let pull = 0,
  pullTimer = 0,
  coolUntil = 0;
export const atBottom = () => scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
export const atTop = () => scrollY <= 4;
const busy = () =>
  !state.R ||
  !state.full || openDialog() || $("drop").classList.contains("show");
export const canTurn = (d) => !busy() && state.cur + d >= 0 && state.cur + d < state.R.n && Date.now() > coolUntil;
function showPull() {
  const d = Math.sign(pull),
    k = Math.min(1, Math.abs(pull) / PULL);
  if (!d || !k) {
    turnEl.className = "";
    return;
  }
  turnEl.className = "show " + (d > 0 ? "down" : "up") + (k >= 1 ? " ready" : "");
  turnEl.querySelector("span").textContent =
    (d > 0 ? "Հաջորդ " : "Նախորդ ") + state.R.unit.toLowerCase() + " · " + (state.cur + d + 1) + " / " + state.R.n;
  turnEl.querySelector("i").style.width = k * 100 + "%";
}
function resetPull() {
  pull = 0;
  showPull();
}
export function turn(d) {
  coolUntil = Date.now() + 700; // touchpad-ի իներցիան չշրջի ևս մեկ էջ
  resetPull();
  goTo(state.cur + d, null, d < 0);
}
function addPull(dy) {
  const d = Math.sign(dy);
  if (!d || !canTurn(d) || !(d > 0 ? atBottom() : atTop())) return resetPull();
  if (Math.sign(pull) !== d) pull = 0;
  pull += dy;
  showPull();
  if (Math.abs(pull) >= PULL) turn(d);
}
addEventListener(
  "wheel",
  (e) => {
    if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (e.target.closest && e.target.closest(`#pop, ${APP_DLG}, pre, table, textarea, #side`)) return;
    const dy = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY;
    addPull(dy);
    clearTimeout(pullTimer);
    pullTimer = setTimeout(resetPull, 450);
  },
  { passive: true },
);
let ty = null;
addEventListener(
  "touchstart",
  (e) => {
    ty = e.touches.length === 1 && !e.target.closest(`#pop, ${APP_DLG}, #side`) ? e.touches[0].clientY : null;
    pull = 0;
  },
  { passive: true },
);
addEventListener(
  "touchmove",
  (e) => {
    if (ty == null) return;
    // տեքստ նշելիս մատի շարժումը էջ շրջելու ժեստ չէ
    const sel = getSelection();
    if (sel && !sel.isCollapsed) {
      ty = e.touches[0].clientY;
      return resetPull();
    }
    const y = e.touches[0].clientY,
      dy = (ty - y) * 2.2;
    ty = y;
    addPull(dy);
  },
  { passive: true },
);
addEventListener("touchend", () => {
  ty = null;
  resetPull();
});
addEventListener("scroll", () => {
  if (pull && !(pull > 0 ? atBottom() : atTop())) resetPull();
}, { passive: true });
