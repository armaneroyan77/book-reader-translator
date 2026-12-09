import { bookEl } from "../utils.js";
import { state } from "../state.js";
import { scopeCss } from "./epub-css.js";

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
export async function epubReader(f, name, ctx) {
  if (!window.JSZip) throw { msg: "EPUB կարդալու գրադարանը չբեռնվեց։ Ստուգիր ինտերնետը։" };
  const zip = await JSZip.loadAsync(f);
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
  /* resources */
  const blobs = {},
    datas = {};
  const blobUrl = async (p) => {
    if (blobs[p]) return blobs[p];
    const z = zf(p);
    if (!z) return "";
    const b = await z.async("uint8array");
    return (blobs[p] = URL.createObjectURL(
      new Blob([b], { type: MIME[ext(p)] || "application/octet-stream" }),
    ));
  };
  const dataUrl = async (p) => {
    if (datas[p]) return datas[p];
    const z = zf(p);
    if (!z) return "";
    return (datas[p] =
      "data:" + (MIME[ext(p)] || "application/octet-stream") + ";base64," + (await z.async("base64")));
  };
  const cssCache = {};
  async function cssFrom(path, text) {
    const urls = [
      ...new Set(
        [...text.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)]
          .map((m) => m[1])
          .filter((u) => !/^(data:|https?:|#)/i.test(u)),
      ),
    ];
    for (const u of urls) {
      const d = await dataUrl(resolve(path, u));
      text = text.split(u).join(d || "about:blank");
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
    body
      .querySelectorAll(
        "script,iframe,object,embed,form,link,meta,style,audio,video,base,animate,set,animateMotion," +
          "animateTransform,foreignObject,source,track,frame,frameset,noscript,template",
      )
      .forEach((x) => x.remove());
    const XL = "http://www.w3.org/1999/xlink";
    const badUrl = (v) => /^(javascript|vbscript):/i.test(String(v).replace(/[\s\x00-\x1f]+/g, ""));
    const all = [...body.querySelectorAll("*")];
    for (const el of all)
      for (const a of [...el.attributes]) {
        if (/^on/i.test(a.name) || badUrl(a.value) || a.name === "srcset" || a.name === "sizes")
          el.removeAttributeNode(a);
      }
    /* id-ները ստանում են «bk-» նախածանց, որ չբախվեն ծրագրի id-ների հետ (օր.՝ id="toc"),
       և ներքին հղումները (#x, url(#x), aria-*, for) փոխում ենք համապատասխանաբար */
    const P = "bk-";
    const pfxUrl = (v) => v.replace(/url\(\s*(['"]?)#([^'")\s]+)\1\s*\)/g, (m, q, id) => `url(${q}#${P}${id}${q})`);
    for (const el of all) {
      if (el.id) el.id = P + el.id;
      for (const n of ["aria-labelledby", "aria-describedby", "aria-controls", "aria-owns", "for", "headers", "list"])
        if (el.hasAttribute(n))
          el.setAttribute(n, el.getAttribute(n).trim().split(/\s+/).map((x) => P + x).join(" "));
      for (const a of [...el.attributes])
        if (a.name !== "style" && a.value.includes("url(#")) a.value = pfxUrl(a.value);
    }
    for (const el of body.querySelectorAll("use")) {
      const h = el.getAttribute("href") || el.getAttributeNS(XL, "href") || "";
      if (h.startsWith("#")) {
        el.setAttribute("href", "#" + P + h.slice(1));
        if (el.hasAttributeNS(XL, "href")) el.setAttributeNS(XL, "xlink:href", "#" + P + h.slice(1));
      } else {
        el.removeAttribute("href");
        el.removeAttributeNS(XL, "href");
      }
    }
    // style="" ատրիբուտներ. position:fixed → absolute, url(...)՝ zip-ից կամ ջնջել
    for (const el of body.querySelectorAll("[style]")) {
      let st = el.getAttribute("style").replace(/position\s*:\s*fixed/gi, "position:absolute");
      for (const m of [...st.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)]) {
        const u = m[2].trim();
        let to;
        if (u.startsWith("#")) to = `url(#${P}${u.slice(1)})`;
        else if (/^data:image\//i.test(u)) to = m[0];
        else if (/^[a-z][a-z0-9+.-]*:/i.test(u)) to = "none";
        else {
          const d = await dataUrl(resolve(path, u));
          to = d ? `url("${d}")` : "none";
        }
        st = st.split(m[0]).join(to);
      }
      el.setAttribute("style", st);
    }
    for (const img of body.querySelectorAll("img[src]")) {
      const src = img.getAttribute("src");
      // data:image-ը թողնում ենք, արտաքին http(s)-ը չենք բեռնում (ինչպես առաջ), մնացածը՝ zip-ից
      if (!/^data:image\//i.test(src))
        img.setAttribute("src", /^[a-z][a-z0-9+.-]*:/i.test(src) ? "" : await blobUrl(resolve(path, src)));
    }
    for (const im of body.querySelectorAll("image")) {
      const h = im.getAttribute("href") || im.getAttributeNS(XL, "href");
      if (h) {
        const u = await blobUrl(resolve(path, h));
        im.setAttribute("href", u);
        im.setAttributeNS(XL, "xlink:href", u);
      }
    }
    // հղումներ, նաև SVG <a xlink:href>
    for (const a of body.querySelectorAll("a")) {
      const h = a.getAttribute("href") || a.getAttributeNS(XL, "href");
      a.removeAttributeNS(XL, "href");
      if (!h) continue;
      if (/^[a-z][a-z0-9+.-]*:/i.test(h)) {
        if (/^(https?|mailto):/i.test(h)) {
          a.setAttribute("href", h);
          a.setAttribute("target", "_blank");
          a.setAttribute("rel", "noopener");
        } else a.removeAttribute("href");
      } else {
        const [p, frag] = resolveHref(path, h);
        a.setAttribute("data-in", p + "#" + (frag || ""));
        a.setAttribute("href", "#");
      }
    }
    const wrap = document.createElement("div");
    wrap.className = "bk " + (body.getAttribute("class") || "");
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
      Object.values(blobs).forEach((u) => URL.revokeObjectURL(u));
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
