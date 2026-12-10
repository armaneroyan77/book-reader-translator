import { bookEl } from "../utils.js";
import { state } from "../state.js";
import { scopeCss } from "./epub-css.js";
import { sanitizeBody, bkClass } from "./epub-sanitize.js";

// ctx = { goTo, status } — reader.js-ի ֆունկցիաները, որ շրջանաձև import չլինի
/* ---------- EPUB: original HTML, CSS, images, links and contents ---------- */
const MIME = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  bmp: "image/bmp",
  ttf: "font/ttf",
  otf: "font/otf",
  woff: "font/woff",
  woff2: "font/woff2",
  css: "text/css",
};
const ext = (p) => (p.split(".").pop() || "").toLowerCase();
const resolve = (from, rel) => {
  try {
    return decodeURIComponent(new URL(rel, "http://x/" + from).pathname.slice(1));
  } catch (e) {
    return rel;
  }
};
/* JSZip-ը (vendor/) բեռնում ենք միայն առաջին EPUB-ը բացելիս. դասական script է, integrity-ով */
let zipP = null;
const loadZip = () =>
  window.JSZip
    ? Promise.resolve(window.JSZip)
    : (zipP ||= new Promise((ok, bad) => {
        const s = document.createElement("script");
        s.src = new URL("../../vendor/jszip/jszip.min.js", import.meta.url).href;
        s.integrity = "sha512-XMVd28F1oH/O71fzwBnV7HucLxVwtxf26XV8P4wPk26EDxuGZ91N8bsOttmnomcCD3CS5ZMRL50H0GgOHvegtg==";
        s.onload = () => (window.JSZip ? ok(window.JSZip) : bad(new Error("no JSZip")));
        s.onerror = () => {
          zipP = null; // հաջորդ անգամ նորից կփորձենք
          s.remove();
          bad(new Error("JSZip load failed"));
        };
        document.head.append(s);
      }));
export async function epubReader(f, name, ctx) {
  let JSZip;
  try {
    JSZip = await loadZip();
  } catch (e) {
    throw { msg: "EPUB կարդալու գրադարանը չբեռնվեց։ Ստուգիր ինտերնետը։" };
  }
  const zip = await JSZip.loadAsync(f);
  /* zip-ռումբերից պաշտպանություն. չափերը կարդում ենք central directory-ից, մինչև որևէ բան բացելը
     (JSZip-ը բացելիս ստուգում է, որ իրական չափը համընկնի գրվածի հետ) */
  const MAX_ENTRY = 50 * 1024 * 1024,
    MAX_TOTAL = 300 * 1024 * 1024;
  let total = 0;
  for (const e of Object.values(zip.files)) {
    const n = (e._data && e._data.uncompressedSize) || 0;
    total += n;
    if (n > MAX_ENTRY || total > MAX_TOTAL)
      throw {
        msg: "Այս EPUB-ը չափազանց մեծ է բացելու համար (ֆայլերից մեկը 50 ՄԲ-ից ավելի է կամ ընդհանուրը՝ 300 ՄԲ-ից)։ Անվտանգության համար այն չենք բացում։",
      };
  }
  const zf = (p) =>
    zip.file(p) ||
    zip.file(decodeURIComponent(p)) ||
    Object.values(zip.files).find((x) => x.name.toLowerCase() === p.toLowerCase());
  const xml = async (p) => {
    const z = zf(p);
    if (!z) return null;
    return new DOMParser().parseFromString(await z.async("string"), "application/xml");
  };
  const cont = await xml("META-INF/container.xml");
  if (!cont) throw { msg: "Սա ճիշտ EPUB ֆայլ չէ։" };
  const opfPath = cont.querySelector("rootfile").getAttribute("full-path");
  const opf = await xml(opfPath);
  const title = (opf.querySelector("metadata title, title") || {}).textContent || name;
  const man = {};
  opf
    .querySelectorAll("manifest > item")
    .forEach(
      (it) =>
        (man[it.getAttribute("id")] = {
          path: resolve(opfPath, it.getAttribute("href")),
          type: it.getAttribute("media-type") || "",
          props: it.getAttribute("properties") || "",
        }),
    );
  const spine = [...opf.querySelectorAll("spine > itemref")]
    .map((r) => man[r.getAttribute("idref")])
    .filter((x) => x && /html|xml/.test(x.type))
    .map((x) => x.path);
  if (!spine.length) throw { msg: "Գրքում էջեր չգտնվեցին։" };
  const idxOf = (p) => spine.indexOf(p);
  /* contents: EPUB3 nav or EPUB2 ncx */
  let toc = [];
  const navItem = Object.values(man).find((m) => /\bnav\b/.test(m.props));
  const mk = (t, href, base, kids) => {
    const [p, frag] = resolveHref(base, href);
    return { t, kids, i: idxOf(p), go: () => ctx.goTo(Math.max(0, idxOf(p)), frag) };
  };
  const resolveHref = (base, href) => {
    const h = href || "";
    const [p, frag] = h.split("#");
    return [p ? resolve(base, p) : base, frag];
  };
  if (navItem) {
    const d = await xml(navItem.path);
    const nav =
      d &&
      ([...d.querySelectorAll("nav")].find((n) =>
        /toc/.test(
          n.getAttribute("epub:type") || n.getAttributeNS("http://www.idpf.org/2007/ops", "type") || "",
        ),
      ) ||
        d.querySelector("nav"));
    const walk = (ol) =>
      ol
        ? [...ol.children]
            .filter((li) => li.localName === "li")
            .map((li) => {
              const a = li.querySelector("a, span");
              return mk(
                ((a && a.textContent) || "").replace(/\s+/g, " ").trim(),
                a && a.getAttribute("href"),
                navItem.path,
                walk(li.querySelector("ol")),
              );
            })
        : [];
    if (nav) toc = walk(nav.querySelector("ol"));
  }
  if (!toc.length) {
    const ncx = Object.values(man).find((m) => /ncx/.test(m.type));
    if (ncx) {
      const d = await xml(ncx.path);
      const walk = (el) =>
        [...el.children]
          .filter((c) => c.localName === "navPoint")
          .map((np) =>
            mk(
              (np.querySelector("navLabel text") || {}).textContent || "",
              (np.querySelector("content") || { getAttribute: () => "" }).getAttribute("src"),
              ncx.path,
              walk(np),
            ),
          );
      const nm = d && d.querySelector("navMap");
      if (nm) toc = walk(nm);
    }
  }
  /* resources: նկարներ, տառատեսակներ, CSS-ի ֆոններ → blob: URL (base64 data:-ից ~33% փոքր և արագ է,
     և CSS-ի տեքստում մեծ տող չի լինում)։ Ջնջվում են dispose()-ում, երբ այլ գիրք է բացվում։ */
  const blobs = {}; // ճանապարհ → Promise<URL>
  const urls = [];
  const blobUrl = (p) =>
    (blobs[p] ||= (async () => {
      const z = zf(p);
      if (!z) return "";
      const b = await z.async("uint8array");
      const u = URL.createObjectURL(new Blob([b], { type: MIME[ext(p)] || "application/octet-stream" }));
      urls.push(u);
      return u;
    })());
  const cssCache = {};
  async function cssFrom(path, text) {
    // url()-ները՝ zip-ից (blob:), #id-ը և ներկառուցված data:image/font-ը թողնում ենք, մնացածը (http, // …) դարձնում ենք
    // անվավեր, որ scopeCss()-ը ջնջի այդ հատկությունը կամ @font-face-ը
    const toks = [...new Set([...text.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)].map((m) => m[0]))];
    for (const t of toks) {
      const u = t.replace(/^url\(\s*['"]?|['"]?\s*\)$/g, "").replace(/[\u0000-\u0020\u007f-\u009f]+/g, "");
      if (u.startsWith("#") || /^data:(image|font|application\/(x-)?font)/i.test(u)) continue;
      let d = "";
      if (!/^[a-z][a-z0-9+.-]*:/i.test(u) && !u.startsWith("//")) d = await blobUrl(resolve(path, u));
      text = text.split(t).join(d ? `url("${d}")` : "url(about:invalid)");
    }
    return scopeCss(text);
  }
  const chapters = new Map();
  async function chapter(path) {
    if (chapters.has(path)) return chapters.get(path);
    const z = zf(path);
    if (!z) throw 0;
    const src = await z.async("string");
    let d = new DOMParser().parseFromString(src, "application/xhtml+xml");
    if (d.querySelector("parsererror")) d = new DOMParser().parseFromString(src, "text/html");
    let css = "";
    for (const l of d.querySelectorAll('link[rel~="stylesheet"],link[type="text/css"]')) {
      const p = resolve(path, l.getAttribute("href") || "");
      if (!(p in cssCache)) {
        const cz = zf(p);
        cssCache[p] = cz ? await cssFrom(p, await cz.async("string")) : "";
      }
      css += cssCache[p];
    }
    for (const s of d.querySelectorAll("style")) css += await cssFrom(path, s.textContent);
    const body = d.querySelector("body") || d.documentElement;
    // allow-list մաքրում, id-ների և class-երի «bk-» նախածանց, հղումներ, նկարներ, style="" (տես epub-sanitize.js)
    await sanitizeBody(body, path, { blobUrl, resolve, resolveHref });
    const wrap = document.createElement("div");
    // <body>-ի class-ը (body-ն ինքը sanitizeBody-ով չի անցնում, միայն նրա պարունակությունը)՝ նույնպես «bk-»-ով
    wrap.className = ("bk " + bkClass(body.getAttribute("class"))).trim();
    for (const n of [...body.childNodes]) wrap.appendChild(document.importNode(n, true));
    const res = { css, wrap };
    chapters.set(path, res);
    if (chapters.size > 12) chapters.delete(chapters.keys().next().value);
    return res;
  }
  return {
    title: title.trim(),
    src: f.name,
    n: spine.length,
    unit: "Գլուխ",
    flow: true,
    toc,
    dispose: () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
      chapters.clear();
    },
    show: async (i, frag, my) => {
      ctx.status("Բեռնում եմ …");
      const c = await chapter(spine[i]);
      if (my !== state.job) return;
      bookEl.innerHTML = "";
      const st = document.createElement("style");
      st.textContent = c.css;
      bookEl.append(st, c.wrap);
      ctx.status("");
      if (frag) {
        const t =
          bookEl.querySelector("#" + CSS.escape("bk-" + frag)) ||
          bookEl.querySelector('[name="' + CSS.escape(frag) + '"]');
        if (t) t.scrollIntoView();
        else scrollTo({ top: 0 });
      }
    },
    link: (h) => {
      const [p, frag] = h.split("#");
      const k = idxOf(p);
      if (k >= 0) ctx.goTo(k, frag);
    },
  };
}
