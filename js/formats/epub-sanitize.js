/* ---------- EPUB sanitizing: allow-list ----------
   Գրքի գլուխը (DOMParser-ի «անգործուն» փաստաթղթում) մաքրում ենք մինչև էջ դնելը.
   - թողնում ենք միայն սովորական բովանդակության տարրերը (տեքստ, վերնագրեր, ցուցակներ, աղյուսակներ,
     նկարներ, figure, հղումներ, կոդ, ruby, պարզ SVG և MathML);
   - վտանգավորները ջնջում ենք բովանդակության հետ միասին (script, animate, foreignObject, feImage, input …),
     անհայտները «բացում» ենք (թողնում ենք միայն ներսի բովանդակությունը);
   - ատրիբուտները՝ միայն անվտանգների ցուցակից;
   - հղումների ատրիբուտներ (href, xlink:href, src). միայն գրքի ներքին ճանապարհներ, իսկ <a>-ի համար նաև http/https;
   - style="". position:fixed/sticky-ն ջնջում ենք, url()-ը՝ zip-ից կամ ջնջում։ */

const NS = {
  html: "http://www.w3.org/1999/xhtml",
  svg: "http://www.w3.org/2000/svg",
  math: "http://www.w3.org/1998/Math/MathML",
  xlink: "http://www.w3.org/1999/xlink",
};
const set = (s) => new Set(s.trim().split(/\s+/));

const HTML_OK = set(`
  a abbr address article aside b bdi bdo big blockquote br caption center cite code col colgroup dd del
  details dfn div dl dt em figcaption figure font footer h1 h2 h3 h4 h5 h6 header hgroup hr i img ins kbd
  label li main mark nav ol p pre q rb rp rt rtc ruby s samp section small span strike strong sub summary sup
  table tbody td tfoot th thead time tr tt u ul var wbr`);
// SVG-ի անունները մեծատառ-փոքրատառ զգայուն են (linearGradient, clipPath …)
const SVG_OK = set(`
  svg g defs desc title symbol use image a path rect circle ellipse line polyline polygon text tspan
  textPath linearGradient radialGradient stop clipPath mask pattern marker`);
const MATH_OK = set(`
  math mi mn mo ms mtext mspace mrow mfrac msqrt mroot mstyle merror mpadded mphantom mfenced menclose
  msub msup msubsup munder mover munderover mmultiscripts mprescripts none mtable mtr mtd mlabeledtr
  semantics annotation`);
// ջնջվում են ներսի բովանդակության հետ միասին (փոքրատառ)
const DROP = set(`
  script style iframe object embed applet param form input button select textarea option optgroup datalist
  output base link meta audio video source track canvas frame frameset noframes noscript noembed
  template dialog portal xmp plaintext title animate set animatemotion animatetransform animatecolor mpath
  foreignobject feimage filter handler listener discard cursor view annotation-xml maction`);

const GLOBAL_ATTR = set(`
  id class title lang xml:lang dir style role hidden epub:type width height align valign alt colspan
  rowspan headers scope abbr span start reversed type value datetime open border cellpadding cellspacing
  summary color face size bgcolor nowrap clear noshade for`);
const SVG_ATTR = set(`
  viewbox preserveaspectratio x y x1 x2 y1 y2 cx cy r rx ry d points fill fill-opacity fill-rule stroke
  stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-miterlimit
  stroke-opacity opacity transform offset stop-color stop-opacity gradientunits gradienttransform
  spreadmethod fx fy fr clip-path clip-rule clippathunits mask maskunits maskcontentunits patternunits
  patterncontentunits patterntransform marker-start marker-mid marker-end markerwidth markerheight
  markerunits refx refy orient font-family font-size font-weight font-style font-variant text-anchor
  dominant-baseline alignment-baseline baseline-shift dx dy rotate textlength lengthadjust startoffset
  method spacing letter-spacing word-spacing text-decoration visibility display color version overflow
  vector-effect shape-rendering image-rendering text-rendering color-interpolation pathlength
  writing-mode direction unicode-bidi`);
const MATH_ATTR = set(`
  mathvariant mathsize mathcolor mathbackground display displaystyle scriptlevel fence separator stretchy
  symmetric largeop movablelimits accent accentunder lspace rspace linethickness numalign denomalign
  bevelled columnalign rowalign columnspan columnlines rowlines frame framespacing open close separators
  notation encoding depth voffset form minsize maxsize subscriptshift superscriptshift`);
// ատրիբուտներ, որոնք id-ներ են պարունակում (բացատով բաժանված)
const IDREF_ATTR = ["aria-labelledby", "aria-describedby", "aria-controls", "aria-owns", "headers", "for"];

const P = "bk-"; // գրքի id-ների և class-երի նախածանցը
/* class="a b" → "bk-a bk-b". Առանց սրա գիրքը կարող էր օգտագործել ծրագրի դասերը (օր.՝ class="dlg show"-ը
   դառնում էր «ծրագրի պատուհան»՝ ծրագրի CSS-ով և JS-ով)։ Գրքի CSS-ում .x → .bk-x (epub-css.js) */
export const bkClass = (v) =>
  String(v || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((x) => P + x)
    .join(" ");
// բացատները, կառավարման նիշերը և U+FFFD-ն հանում ենք, որ «java\tscript:»-ը չանցնի
const squash = (v) => String(v || "").replace(/[\u0000-\u0020\u007f-\u009f\ufffd]+/g, ""); // U+FFFD՝ HTML parser-ի «&#0;»-ից
const hasScheme = (v) => /^[a-z][a-z0-9+.-]*:/i.test(v) || v.startsWith("//") || v.startsWith("\\\\");
const isBad = (v) => /^(javascript|vbscript|data:text\/html)/i.test(squash(v));

const kind = (el) => {
  const ns = el.namespaceURI;
  if (ns === NS.svg) return "svg";
  if (ns === NS.math) return "math";
  if (ns === NS.html || ns === null) return "html";
  return "";
};
function allowedEl(el) {
  const k = kind(el);
  if (k === "html") return HTML_OK.has(el.localName.toLowerCase());
  if (k === "svg") return SVG_OK.has(el.localName);
  if (k === "math") return MATH_OK.has(el.localName);
  return false;
}
function allowedAttr(el, name) {
  const n = name.toLowerCase();
  if (n.startsWith("xmlns")) return true;
  if (n.startsWith("aria-")) return true;
  // data-*՝ այո (գրքի CSS-ը կարող է օգտագործել), բացի data-in-ից, որը ծրագրի ներքին հղումների նշանն է
  if (n.startsWith("data-")) return n !== "data-in";
  if (GLOBAL_ATTR.has(n)) return true;
  // name՝ միայն <a>-ի համար (հին գրքերի խարիսխներ). <img name="x">-ը կփոխարիներ document.x-ը
  if (n === "name") return el.localName === "a";
  const k = kind(el);
  if (k === "svg") return SVG_ATTR.has(n);
  if (k === "math") return MATH_ATTR.has(n);
  return false;
}

/**
 * @param body   DOMParser-ի փաստաթղթի body-ն (անգործուն, ոչինչ չի բեռնվում)
 * @param path   գլխի ճանապարհը zip-ում
 * @param res    { blobUrl, resolve, resolveHref } — epub.js-ի ռեսուրսների ֆունկցիաները
 */
export async function sanitizeBody(body, path, res) {
  const jobs = []; // async աշխատանքներ (նկարներ, style url) — կատարում ենք ծառը մաքրելուց հետո
  const walk = (parent) => {
    for (const n of [...parent.childNodes]) {
      if (n.nodeType === 3 || n.nodeType === 4) continue; // տեքստ, CDATA
      if (n.nodeType !== 1) {
        n.remove(); // մեկնաբանություններ, processing instructions
        continue;
      }
      if (allowedEl(n)) {
        cleanEl(n, jobs);
        walk(n);
      } else if (DROP.has(n.localName.toLowerCase())) {
        n.remove();
      } else {
        // անհայտ, բայց ոչ վտանգավոր տարր (օր.՝ <picture>, <epub:switch>). թողնում ենք բովանդակությունը
        walk(n);
        n.replaceWith(...n.childNodes);
      }
    }
  };

  function cleanEl(el, jobs) {
    const k = kind(el),
      name = el.localName.toLowerCase();
    // 1. հղումների ատրիբուտները առանձին ենք մշակում
    const href = el.getAttribute("href") ?? el.getAttributeNS(NS.xlink, "href");
    const src = el.getAttribute("src");
    // 2. ատրիբուտների allow-list
    for (const a of [...el.attributes]) {
      if (!allowedAttr(el, a.name) || isBad(a.value)) el.removeAttributeNode(a);
    }
    el.removeAttribute("href");
    el.removeAttributeNS(NS.xlink, "href");
    el.removeAttribute("src");

    if (name === "a") {
      if (href != null) {
        const h = squash(href);
        if (/^https?:\/\//i.test(h)) {
          el.setAttribute("href", h);
          el.setAttribute("target", "_blank");
          el.setAttribute("rel", "noopener noreferrer");
        } else if (h && !hasScheme(h)) {
          const [p, frag] = res.resolveHref(path, h);
          el.setAttribute("data-in", p + "#" + (frag || ""));
          el.setAttribute("href", "#");
        } // այլ սխեմաներ (javascript:, data:, mailto: …)՝ առանց հղման
      }
    } else if ((k === "html" && name === "img") || (k === "svg" && name === "image")) {
      const u = squash(k === "html" ? src : href);
      // գրքի մեջ ներկառուցված data:image-ը թողնում ենք (ցանց չի օգտագործում, script չի աշխատեցնում)
      if (/^data:image\//i.test(u)) {
        if (k === "html") el.setAttribute("src", u);
        else el.setAttribute("href", u);
      } else if (u && !hasScheme(u))
        jobs.push(async () => {
          const b = await res.blobUrl(res.resolve(path, u));
          if (!b) return;
          if (k === "html") el.setAttribute("src", b);
          else {
            el.setAttribute("href", b);
            el.setAttributeNS(NS.xlink, "xlink:href", b);
          }
        });
    } else if (k === "svg" && href != null) {
      // <use>, <textPath>, գրադիենտներ. միայն նույն գլխի #id
      const h = squash(href);
      if (h.startsWith("#") && h.length > 1) {
        el.setAttribute("href", "#" + P + h.slice(1));
        el.setAttributeNS(NS.xlink, "xlink:href", "#" + P + h.slice(1));
      }
    }

    // 3. id-ները և class-երը «bk-» նախածանցով, որ չբախվեն ծրագրի id-ների/դասերի հետ, և id-ների հղումները
    if (el.id) el.id = P + el.id;
    if (el.hasAttribute("class")) {
      const c = bkClass(el.getAttribute("class")); // getAttribute՝ SVG-ում էլ (className-ը այնտեղ օբյեկտ է)
      if (c) el.setAttribute("class", c);
      else el.removeAttribute("class");
    }
    for (const n of IDREF_ATTR)
      if (el.hasAttribute(n))
        el.setAttribute(n, el.getAttribute(n).trim().split(/\s+/).map((x) => P + x).join(" "));
    // SVG-ի presentation ատրիբուտներում (fill="url(#g)" …) թույլատրում ենք միայն url(#id)
    for (const a of [...el.attributes]) {
      if (a.name === "style" || !/url\(/i.test(a.value)) continue;
      let ok = true;
      const v = a.value.replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gi, (m, q, u) => {
        u = squash(u);
        if (u.startsWith("#") && u.length > 1) return `url(#${P}${u.slice(1)})`;
        ok = false;
        return m;
      });
      if (ok) a.value = v;
      else el.removeAttributeNode(a);
    }

    // 4. style="". position:fixed/sticky՝ ջնջել, url()՝ zip-ից կամ ջնջել
    if (el.hasAttribute("style")) jobs.push(() => cleanStyle(el));
  }

  async function cleanStyle(el) {
    const tmp = document.createElement("span"); // CSSOM-ով ենք վերլուծում, ոչ regex-ով
    tmp.style.cssText = el.getAttribute("style");
    const s = tmp.style;
    if (/fixed|sticky/i.test(s.position)) s.removeProperty("position");
    for (const prop of [...s]) {
      const v = s.getPropertyValue(prop);
      if (/image-set\(/i.test(v)) {
        s.removeProperty(prop);
        continue;
      }
      if (!/url\(/i.test(v)) continue;
      let out = v,
        ok = true;
      for (const m of [...v.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi)]) {
        const u = squash(m[2]);
        let to = null;
        if (u.startsWith("#") && u.length > 1) to = `url("#${P}${u.slice(1)}")`;
        else if (/^data:image\//i.test(u)) to = m[0];
        else if (u && !hasScheme(u)) {
          const d = await res.blobUrl(res.resolve(path, u));
          if (d) to = `url("${d}")`;
        }
        if (!to) {
          ok = false;
          break;
        }
        out = out.split(m[0]).join(to);
      }
      if (ok) s.setProperty(prop, out, s.getPropertyPriority(prop));
      else s.removeProperty(prop);
    }
    if (s.cssText) el.setAttribute("style", s.cssText);
    else el.removeAttribute("style");
  }

  walk(body);
  for (const j of jobs) await j();
}
