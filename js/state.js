/* ---------- shared mutable state ----------
   Մոդուլների միջև ընդհանուր փոփոխականները. կարդում/գրում են state.x-ով։
   R = {title, src, n, unit, show(i,frag), toc, flow} — բացված գիրքը */
import { store } from "./utils.js";

export const FMIN = 12,
  FMAX = 44,
  ZMIN = 0.4,
  ZMAX = 4;

export const state = {
  R: null,
  cur: 0,
  job: 0,
  fs: store.get("bt-fs", 18),
  zoom: store.get("bt-zoom", 1),
  night: store.get("bt-night", false),
  full: false,
  sideOpen: store.get("bt-side", innerWidth > 820),
  curRange: null, // ընդգծված բառի Range-ը (թարգմանության պատուհանի համար)
  curWord: null, // { w, k, tr, ctx, src } — պատուհանում ցուցադրվող բառը
};
