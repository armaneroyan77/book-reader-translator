import { bookEl } from "../utils.js";
import { state } from "../state.js";

// ctx = { goTo, status } — reader.js-ի ֆունկցիաները, որ շրջանաձև import չլինի
/* ---------- PDF: the real page picture + invisible text layer for clicking ---------- */
async function pdfLib() {
  if (window.__pdf) return window.__pdf;
  // pdf.js 6.2.108 (modern build)՝ մեր vendor/ պանակից, ոչ թե CDN-ից (երրորդ կողմի script չենք աշխատեցնում).
  // բացարձակ URL է պետք, որովհետև Blob worker-ի ներսում հարաբերական հասցեն չի աշխատի
  const B = new URL("../../vendor/pdfjs/", import.meta.url).href;
  const lib = await import(B + "pdf.min.mjs");
  const W = B + "pdf.worker.min.mjs";
  /* PDF-ը վերլուծվում է առանձին worker-ում, որ մեծ PDF-ի ժամանակ էջը չսառչի։
     Worker-ը Blob URL-ով ենք ստեղծում, որը ներմուծում է vendor-ի ֆայլը և հայտնում, որ պատրաստ է
     (CSP-ում՝ worker-src 'self' blob:)։ */
  try {
    const url = URL.createObjectURL(
      new Blob([`import "${W}"; postMessage({ btReady: 1 });`], { type: "text/javascript" }),
    );
    const w = new Worker(url, { type: "module" });
    await new Promise((ok, bad) => {
      const t = setTimeout(() => bad(new Error("worker timeout")), 20000);
      w.addEventListener("error", (e) => (clearTimeout(t), e.preventDefault(), bad(e)), { once: true });
      const onMsg = (e) => {
        if (!e.data || !e.data.btReady) return;
        clearTimeout(t);
        w.removeEventListener("message", onMsg);
        ok();
      };
      w.addEventListener("message", onMsg);
    });
    URL.revokeObjectURL(url);
    lib.GlobalWorkerOptions.workerPort = w;
  } catch (e) {
    // պահեստային տարբերակ. աշխատում է հիմնական thread-ում (ավելի դանդաղ)
    console.warn("pdf.js worker failed, using main thread", e);
    globalThis.pdfjsWorker = await import(W);
    lib.GlobalWorkerOptions.workerSrc = W;
  }
  return (window.__pdf = lib);
}
/* ---------- նշել (selection) PDF-ի տեքստային շերտում ----------
   pdf.js-ի TextLayerBuilder #enableGlobalSelectionListener-ի պատճենը։ span-երը absolute են, և երբ
   սլաքը դրանց արանքում է, բրաուզերը նշումը ձգում է մինչև .textLayer-ի սկիզբ/վերջ։ .endOfContent-ը
   (z-index 0, ամբողջ շերտով «selecting»-ի ժամանակ) բռնում է այդ կետերը, իսկ Chrome-ում այն ամեն
   selectionchange-ին տեղափոխում ենք նշման ծայրի (focus) span-ի կողքը, որ նշումը մնա տեղում։ */
const endOf = (tl) => tl.querySelector(".endOfContent");
function resetSel(tl) {
  const end = endOf(tl);
  if (end) {
    tl.append(end);
    end.style.width = "";
    end.style.height = "";
  }
  tl.classList.remove("selecting");
}
const layers = () => document.querySelectorAll("#book .textLayer");
const resetAll = () => layers().forEach(resetSel);
let ptrDown = false,
  isFirefox = null,
  prevRange = null;
document.addEventListener("pointerdown", () => (ptrDown = true));
document.addEventListener("pointerup", () => ((ptrDown = false), resetAll()));
document.addEventListener("pointercancel", () => ((ptrDown = false), resetAll()));
addEventListener("blur", () => ((ptrDown = false), resetAll()));
document.addEventListener("keyup", () => !ptrDown && resetAll());
document.addEventListener("selectionchange", () => {
  const sel = document.getSelection();
  const all = [...layers()];
  if (!all.length) return;
  if (!sel.rangeCount) return all.forEach(resetSel);
  const active = new Set();
  for (let k = 0; k < sel.rangeCount; k++) {
    const r = sel.getRangeAt(k);
    for (const tl of all) if (r.intersectsNode(tl)) active.add(tl);
  }
  for (const tl of all) active.has(tl) ? tl.classList.add("selecting") : resetSel(tl);
  // Firefox-ին սա պետք չէ (pdf.js-ն էլ այնտեղ չի անում)
  isFirefox ??= getComputedStyle(all[0]).getPropertyValue("-moz-user-select") === "none";
  if (isFirefox) return;
  const range = sel.getRangeAt(0);
  const modifyStart =
    prevRange &&
    (range.compareBoundaryPoints(Range.END_TO_END, prevRange) === 0 ||
      range.compareBoundaryPoints(Range.START_TO_END, prevRange) === 0);
  let anchor = modifyStart ? range.startContainer : range.endContainer;
  if (anchor.nodeType === Node.TEXT_NODE) anchor = anchor.parentNode;
  if (!modifyStart && range.endOffset === 0) {
    do {
      while (anchor && !anchor.previousSibling) anchor = anchor.parentNode;
      if (!anchor) break;
      anchor = anchor.previousSibling;
    } while (!anchor.childNodes.length);
  }
  const tl = anchor && anchor.parentElement && anchor.parentElement.closest(".textLayer");
  const end = tl && endOf(tl);
  if (end && end !== anchor) {
    end.style.width = tl.style.width;
    end.style.height = tl.style.height;
    anchor.parentElement.insertBefore(end, modifyStart ? anchor : anchor.nextSibling);
  }
  prevRange = range.cloneRange();
});
let pdfTask = null;
export async function pdfReader(f, name, ctx) {
  ctx.status("Բեռնում եմ PDF գրադարանը …");
  let lib;
  try {
    lib = await pdfLib();
  } catch (e) {
    throw { msg: "PDF կարդալու գրադարանը չբեռնվեց։ Ստուգիր ինտերնետը և փորձիր նորից։" };
  }
  const doc = await lib.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false })
    .promise;
  let title = name;
  try {
    const m = await doc.getMetadata();
    const t = m && m.info && m.info.Title;
    if (t && t.trim().length > 2) title = t.trim();
  } catch (e) {}
  const destIdx = async (dest) => {
    if (typeof dest === "string") dest = await doc.getDestination(dest);
    if (!dest) return -1;
    const ref = dest[0];
    return typeof ref === "object" ? await doc.getPageIndex(ref) : ref;
  };
  const goDest = async (dest) => {
    try {
      const k = await destIdx(dest);
      if (k >= 0) ctx.goTo(k);
    } catch (e) {}
  };
  let toc = [];
  try {
    const ol = await doc.getOutline();
    const walk = (a) =>
      (a || []).map((o) => ({
        t: o.title,
        kids: walk(o.items),
        // միայն http/https հղումներ, և առանց window.opener-ի ու referrer-ի
        go: () =>
          o.url
            ? /^https?:\/\//i.test(String(o.url).trim()) && window.open(o.url, "_blank", "noopener,noreferrer")
            : goDest(o.dest),
      }));
    toc = walk(ol);
  } catch (e) {}
  let noText = 0;
  /* էջի չափը և պիքսելների խտությունը. հեռախոսում (≤600px) devicePixelRatio-ն սահմանափակում ենք 2-ով
     (3x էկրանին canvas-ը 2.25 անգամ ավելի մեծ կլիներ, իսկ տարբերությունը գրեթե չի երևում) */
  const layout = (page) => {
    const base = page.getViewport({ scale: 1 });
    const avail = Math.max(280, bookEl.parentElement.clientWidth - 2);
    const scale = (Math.min(avail, 860) / base.width) * state.zoom;
    const dpr = Math.min(window.devicePixelRatio || 1, matchMedia("(max-width: 600px)").matches ? 2 : 2.5);
    return { scale, dpr, vp: page.getViewport({ scale }) };
  };
  const draw = (page, L) => {
    const cv = document.createElement("canvas");
    cv.width = Math.floor(L.vp.width * L.dpr);
    cv.height = Math.floor(L.vp.height * L.dpr);
    const task = page.render({
      canvasContext: cv.getContext("2d"),
      viewport: L.vp,
      transform: L.dpr !== 1 ? [L.dpr, 0, 0, L.dpr, 0, 0] : null,
    });
    return { cv, task };
  };
  /* հաջորդ էջը նախապես նկարում ենք ֆոնում, որ «Հաջորդ»-ը անմիջապես ցույց տա այն։
     Եթե օգտատերը գնում է այլ էջ, կամ չափը փոխվել է, նախանկարը չեղարկվում է։ */
  let pre = null; // { i, key, cv, task }
  const preKey = (i, L) => i + ":" + L.scale.toFixed(5) + ":" + L.dpr;
  function cancelPre() {
    if (pre && pre.task) {
      try {
        pre.task.cancel();
      } catch (e) {}
    }
    pre = null;
  }
  function prerender(i, my) {
    cancelPre();
    if (i >= doc.numPages) return;
    const p = (pre = { i });
    (window.requestIdleCallback || setTimeout)(async () => {
      if (pre !== p || my !== state.job) return;
      try {
        const page = await doc.getPage(i + 1);
        if (pre !== p || my !== state.job) return;
        const L = layout(page);
        const d = draw(page, L);
        Object.assign(p, { key: preKey(i, L), cv: d.cv, task: d.task });
        await d.task.promise;
        p.done = true;
      } catch (e) {
        if (pre === p) pre = null; // չեղարկված կամ սխալ. show()-ը կնկարի սովորական ձևով
      }
    }, { timeout: 1500 });
  }
  return {
    title,
    src: f.name,
    n: doc.numPages,
    unit: "Էջ",
    flow: false,
    pdf: true,
    toc,
    dispose: () => {
      cancelPre();
      doc.destroy();
    },
    goDest,
    thumb: async (i, w) => {
      const page = await doc.getPage(i + 1);
      const base = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: (w / base.width) * 1.5 }); // 1.5x. բավական սուր է, և 2x-ից ~45% արագ
      const cv = document.createElement("canvas");
      cv.width = Math.floor(vp.width);
      cv.height = Math.floor(vp.height);
      await page.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
      return cv;
    },
    show: async (i, frag, my) => {
      if (pdfTask) {
        try {
          pdfTask.cancel();
        } catch (e) {}
      }
      if (pre && pre.i !== i) cancelPre(); // գնացին ոչ թե հաջորդ, այլ ուրիշ էջ
      const page = await doc.getPage(i + 1);
      if (my !== state.job) return;
      const L = layout(page);
      const { scale, vp } = L;
      const pp = document.createElement("div");
      pp.className = "pp";
      pp.style.width = vp.width + "px";
      pp.style.height = vp.height + "px";
      // նախապես նկարված էջ (նույն չափով)՝ օգտագործում ենք, հակառակ դեպքում նկարում ենք հիմա
      let d = null;
      if (pre && pre.i === i && pre.key === preKey(i, L) && pre.task) d = { cv: pre.cv, task: pre.task };
      else if (pre && pre.i === i) cancelPre();
      pre = null;
      if (!d) d = draw(page, L);
      const cv = d.cv;
      const tl = document.createElement("div");
      tl.className = "textLayer";
      pp.style.setProperty("--total-scale-factor", scale);
      pp.style.setProperty("--scale-round-x", "1px");
      pp.style.setProperty("--scale-round-y", "1px");
      pp.append(cv, tl);
      bookEl.innerHTML = "";
      bookEl.style.maxWidth = Math.max(vp.width + 2, 300) + "px";
      bookEl.appendChild(pp);
      pdfTask = d.task;
      try {
        await pdfTask.promise;
      } catch (e) {
        if (e && e.name === "RenderingCancelledException") return;
        throw e;
      }
      if (my !== state.job) return;
      const tc = await page.getTextContent();
      if (!tc.items.some((t) => t.str && t.str.trim())) {
        ctx.status("Այս էջը նկար է, տեքստ չունի (սկանավորված)");
        if (++noText > 3) ctx.status("Այս PDF-ը սկանավորված է․ բառերը սեղմելի չեն");
      } else ctx.status("");
      await new window.__pdf.TextLayer({ textContentSource: tc, container: tl, viewport: vp }).render();
      // endOfContent՝ ինչպես pdf.js-ի viewer-ում (TextLayerBuilder), որ span-երի արանքում նշելը չթռչի
      const end = document.createElement("div");
      end.className = "endOfContent";
      tl.append(end);
      tl.addEventListener("pointerdown", () => tl.classList.add("selecting"));
      try {
        for (const a of await page.getAnnotations()) {
          if (a.subtype !== "Link") continue;
          const [x1, y1] = vp.convertToViewportPoint(a.rect[0], a.rect[1]),
            [x2, y2] = vp.convertToViewportPoint(a.rect[2], a.rect[3]);
          const l = document.createElement("a");
          l.className = "lk";
          Object.assign(l.style, {
            left: Math.min(x1, x2) + "px",
            top: Math.min(y1, y2) + "px",
            width: Math.abs(x2 - x1) + "px",
            height: Math.abs(y2 - y1) + "px",
          });
          if (a.url && /^https?:/i.test(a.url)) {
            l.href = a.url;
            l.target = "_blank";
            l.rel = "noopener noreferrer";
          } else if (a.dest) {
            l.href = "#";
            l.dataset.dest = JSON.stringify(a.dest);
          } else continue;
          pp.appendChild(l);
        }
      } catch (e) {
        console.warn("links", e);
      }
      page.cleanup();
      if (my === state.job) prerender(i + 1, my);
    },
  };
}
