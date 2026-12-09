import { $, store, bookEl } from "./utils.js";
import { state, FMIN, FMAX, ZMIN, ZMAX } from "./state.js";
import { hide } from "./popup.js";
import { goTo } from "./reader.js";

document.documentElement.style.setProperty("--fs", state.fs + "px");

/* size / night */
$("smaller").onclick = () => resize(-1);
$("bigger").onclick = () => resize(1);
export function resize(d) {
  if (state.R && state.R.pdf) {
    state.zoom = Math.max(ZMIN, Math.min(ZMAX, +(state.zoom + d * 0.15).toFixed(2)));
    store.set("bt-zoom", state.zoom);
    goTo(state.cur);
  } else {
    state.fs = Math.max(FMIN, Math.min(FMAX, Math.round(state.fs) + d));
    document.documentElement.style.setProperty("--fs", state.fs + "px");
    store.set("bt-fs", state.fs);
    hide();
  }
}
export function setNight(v) {
  state.night = v;
  store.set("bt-night", v);
  bookEl.classList.toggle("night", v);
  $("nightBtn").classList.toggle("on", v);
  $("nightBtn").setAttribute("aria-pressed", v);
  document.documentElement.dataset.theme = v ? "dark" : "light";
  const tc = document.querySelector('meta[name="theme-color"]');
  if (tc) tc.content = v ? "#14110d" : "#efe8dc"; // հեռախոսի բրաուզերի վերևի գոտու գույնը
}
$("nightBtn").onclick = () => setNight(!state.night);
setNight(state.night);


/* ---------- zoom: touchpad pinch, Ctrl + mouse wheel, two-finger touch (full screen mode) ----------
   TXT/EPUB-ում փոխվում է տառի չափը, PDF-ում՝ մասշտաբը։ Մեծանում է կուրսորի/մատների կետի շուրջ։ */
const zoomTip = document.createElement("div");
zoomTip.id = "zoomTip";
document.body.append(zoomTip);
let zTipT = 0,
  pdfZT = 0,
  pendZoom = null,
  pendAt = null;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function tip(t) {
  zoomTip.textContent = t;
  zoomTip.classList.add("show");
  clearTimeout(zTipT);
  zTipT = setTimeout(() => zoomTip.classList.remove("show"), 900);
}
// հիշում է, թե գրքի որ կետն է կուրսորի տակ, որ մեծացնելուց հետո այն նույն տեղում մնա
function anchor(cx, cy) {
  const r = bookEl.getBoundingClientRect();
  const fy = (cy - r.top) / r.height,
    fx = (cx - r.left + bookEl.scrollLeft) / bookEl.scrollWidth;
  return () => {
    const r2 = bookEl.getBoundingClientRect();
    scrollBy(0, r2.top + fy * r2.height - cy);
    bookEl.scrollLeft = fx * bookEl.scrollWidth - (cx - r2.left);
  };
}
export function zoomBy(k, cx, cy) {
  if (!state.R || !isFinite(k) || k === 1) return;
  hide();
  if (state.R.pdf) {
    const from = pendZoom == null ? state.zoom : pendZoom;
    const nz = clamp(from * k, ZMIN, ZMAX);
    if (nz === from) return;
    if (pendZoom == null) pendAt = anchor(cx, cy);
    pendZoom = nz;
    // մինչև նոր նկարելը՝ արագ «նախադիտում» CSS-ով
    const pp = bookEl.querySelector(".pp");
    if (pp) {
      const r = pp.getBoundingClientRect(),
        s = parseFloat(pp.dataset.s || 1);
      pp.style.transformOrigin = `${(cx - r.left) / s}px ${(cy - r.top) / s}px`;
      pp.dataset.s = pendZoom / state.zoom;
      pp.style.transform = `scale(${pendZoom / state.zoom})`;
    }
    tip(Math.round(pendZoom * 100) + "%");
    clearTimeout(pdfZT);
    pdfZT = setTimeout(applyPdfZoom, 250);
  } else {
    const nfs = clamp(state.fs * k, FMIN, FMAX);
    if (nfs === state.fs) return;
    const keep = anchor(cx, cy);
    state.fs = nfs;
    document.documentElement.style.setProperty("--fs", state.fs + "px");
    store.set("bt-fs", Math.round(state.fs * 10) / 10);
    keep();
    tip(Math.round((state.fs / 18) * 100) + "%");
  }
}
function applyPdfZoom() {
  if (pendZoom == null) return;
  const keep = pendAt;
  state.zoom = +pendZoom.toFixed(3);
  pendZoom = null;
  store.set("bt-zoom", state.zoom);
  goTo(state.cur, null, false, keep);
}
// touchpad pinch-ը բրաուզերում գալիս է որպես Ctrl + wheel
addEventListener(
  "wheel",
  (e) => {
    if (!e.ctrlKey || !state.full || !state.R || document.querySelector(".dlg.show")) return;
    if (e.target.closest && e.target.closest("#side")) return;
    e.preventDefault(); // թույլ չենք տալիս բրաուզերին մեծացնել ամբողջ էջը
    const dy = e.deltaMode ? e.deltaY * 40 : e.deltaY;
    zoomBy(Math.exp(-clamp(dy, -12, 12) * 0.01), e.clientX, e.clientY);
  },
  { passive: false },
);
// երկու մատով touch էկրանի վրա
let pinchD = 0;
const tDist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
addEventListener(
  "touchstart",
  (e) => {
    pinchD = state.full && e.touches.length === 2 ? tDist(e.touches) : 0;
  },
  { passive: true },
);
addEventListener(
  "touchmove",
  (e) => {
    if (!pinchD || e.touches.length !== 2) return;
    e.preventDefault();
    const d = tDist(e.touches);
    zoomBy(
      d / pinchD,
      (e.touches[0].clientX + e.touches[1].clientX) / 2,
      (e.touches[0].clientY + e.touches[1].clientY) / 2,
    );
    pinchD = d;
  },
  { passive: false },
);
addEventListener("touchend", (e) => {
  if (e.touches.length < 2) pinchD = 0;
});
