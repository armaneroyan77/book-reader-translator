import { $, store, bookEl } from "./utils.js";
import { state } from "./state.js";
import { hide, place, pop } from "./popup.js";
import { buildSide, markSide, setFull, atBottom, atTop, canTurn, turn } from "./fullscreen.js";
import { renderLib, libUpdate } from "./library.js";

/* ---------- reader core: R = {title, src, n, unit, show(i,frag), toc, flow} ---------- */
export async function open(r, key) {
  if (state.R && state.R !== r && state.R.dispose) {
    try {
      state.R.dispose(); // նախորդ գրքի blob URL-ները և PDF-ը ազատում ենք
    } catch (e) {}
  }
  state.R = r;
  r.key = key || "";
  $("lib").hidden = r.key !== "sample";
  $("bTitle").textContent = r.title;
  $("bSrc").textContent = r.src;
  $("unit").textContent = r.unit;
  $("tocBtn").disabled = !(r.toc && r.toc.length);
  bookEl.className = "book" + (r.flow ? " flow" : "") + (state.night ? " night" : "");
  buildSide();
  // դիրքը՝ ըստ ֆայլի (անուն + չափ + փոփոխման ժամանակ), ոչ ըստ վերնագրի
  let pos = r.key ? store.get("bt-at:" + r.key, null) : null;
  if (!pos && r.key) {
    const old = store.get("bt-pos:" + r.title, null); // հին ձևաչափը (միայն գլուխ)
    if (typeof old === "number") pos = { i: old, f: 0 };
  }
  if (!pos && r.libPos) pos = r.libPos;
  const i = pos && pos.i < r.n ? pos.i : 0;
  await goTo(i, null, false, pos && pos.f > 0 ? () => setFrac(pos.f, true) : null);
  if (r.key === "sample") renderLib();
}
/* գրքում որքան ենք ոլորել (0..1), որ նույն տեղից շարունակենք */
export function getFrac() {
  const r = bookEl.getBoundingClientRect();
  return r.height > 0 ? Math.max(0, Math.min(1, -r.top / r.height)) : 0;
}
export function setFrac(f, again) {
  const r = bookEl.getBoundingClientRect();
  scrollTo({ top: r.top + scrollY + f * r.height });
  // նկարները կարող են ուշ բեռնվել և փոխել բարձրությունը. մեկ անգամ էլ ենք ճշտում
  if (again) setTimeout(() => setFrac(f, false), 350);
}
let posT = 0;
export function savePos(now) {
  if (!state.R || !state.R.key) return;
  clearTimeout(posT);
  const doSave = () => {
    if (!state.R || !state.R.key) return;
    const pos = { i: state.cur, f: +getFrac().toFixed(4) };
    store.set("bt-at:" + state.R.key, pos);
    if (state.R.inLib) libUpdate(state.R.key, { pos, n: state.R.n, title: state.R.title, opened: Date.now() });
  };
  if (now) doSave();
  else posT = setTimeout(doSave, 600);
}
addEventListener("scroll", () => savePos(), { passive: true });
export async function goTo(i, frag, atEnd, after) {
  if (!state.R || i < 0 || i >= state.R.n) return;
  state.cur = i;
  hide();
  $("pgIn").value = i + 1;
  $("pgIn").max = state.R.n;
  $("pgTot").textContent = state.R.n;
  $("prev").disabled = i === 0;
  $("next").disabled = i >= state.R.n - 1;
  document.querySelector("#rp i").style.width = (state.R.n > 1 ? ((i + 1) / state.R.n) * 100 : 100) + "%";
  markSide();
  const my = ++state.job;
  try {
    await state.R.show(i, frag, my);
  } catch (e) {
    console.error(e);
    if (my === state.job)
      bookEl.innerHTML = '<div class="bk" style="padding:40px">Այս էջը չհաջողվեց ցուցադրել։</div>';
  }
  if (my !== state.job) return;
  if (frag) return savePos();
  if (after) {
    after();
    return savePos();
  }
  if (atEnd) {
    const end = () => scrollTo({ top: document.documentElement.scrollHeight });
    end();
    requestAnimationFrame(end);
  } else scrollTo({ top: 0 });
  savePos(true);
}
$("prev").onclick = () => goTo(state.cur - 1);
$("next").onclick = () => goTo(state.cur + 1);
$("pgIn").onchange = () => goTo(Math.max(1, Math.min(state.R.n, +$("pgIn").value || 1)) - 1);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (state.full && !document.querySelector(".dlg.show") && !pop.classList.contains("show")) setFull(false);
    hide();
    document.querySelectorAll(".dlg.show").forEach((d) => d.classList.remove("show"));
  }
  if (e.target.closest("textarea,input,select")) return;
  if (e.key === "ArrowRight") goTo(state.cur + 1);
  if (e.key === "ArrowLeft") goTo(state.cur - 1);
  // Space / PageDown էջի վերջում → հաջորդ էջ, PageUp սկզբում → նախորդ
  if ((e.key === "f" || e.key === "F") && !e.ctrlKey && !e.metaKey && !e.altKey) setFull(!state.full);
  if ((e.key === " " || e.key === "PageDown") && !e.shiftKey && atBottom() && canTurn(1)) {
    e.preventDefault();
    turn(1);
  }
  if ((e.key === "PageUp" || (e.key === " " && e.shiftKey)) && atTop() && canTurn(-1)) {
    e.preventDefault();
    turn(-1);
  }
});


/* Հեռախոսում հասցեի տողը թաքնվելիս/երևալիս «resize» է գալիս, բայց լայնությունը չի փոխվում։
   PDF-ը վերանկարում ենք միայն երբ լայնությունն է փոխվել, և պահում ենք ոլորման տեղը։ */
let rz,
  lastW = innerWidth;
addEventListener("resize", () => {
  clearTimeout(rz);
  rz = setTimeout(() => {
    if (state.R && state.R.pdf && innerWidth !== lastW) {
      lastW = innerWidth;
      const f = getFrac();
      goTo(state.cur, null, false, () => setFrac(f));
    } else if (state.curRange) place(state.curRange);
  }, 250);
});
