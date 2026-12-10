import { appIds } from "../utils.js";

/* the book's own CSS, limited to the page so it can't break the app
   Անվտանգություն.
   - selector-ը, որը կարող է նշել .bk-ից դուրս տարր (html/body/:root-ը հանելուց հետո սկսվում է ~ + >-ով,
     body-ից հետո գալիս է ~ կամ +, կամ :has(...) ծրագրի id-ով), ջնջվում է;
   - url()-ը թողնում ենք միայն data:/blob: (zip-ից) կամ #id հասցեով, մնացած հատկությունները ջնջում ենք;
   - @font-face-ը՝ միայն եթե src-ի բոլոր url()-ները zip-ից են, և անունը ստանում է «bk-» նախածանց,
     որ գիրքը չկարողանա փոխարինել ծրագրի տառատեսակները։ */
const okUrl = (u) => /^(data:|blob:|#)/i.test(u.replace(/^['"\s]+/, ""));
// արժեքի բոլոր url()-ները թույլատրելի՞ են, image-set()-ը (առանց url-ի հասցե) չենք թողնում
function safeValue(v) {
  if (/image-set\(/i.test(v)) return false;
  for (const m of v.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi)) if (!okUrl(m[2])) return false;
  return true;
}
const appIdRe = new RegExp("(^|[^\\w-])(" + appIds.map((x) => x.replace(/[^\w-]/g, "")).join("|") + ")(?![\\w-])");
// selector-ը բաժանում ենք վերին մակարդակի ստորակետներով (ոչ :is(a, b)-ի ներսում)
function splitTop(s) {
  const out = [];
  let d = 0,
    q = "",
    cur = "";
  for (const c of s) {
    if (q) q = c === q ? "" : q;
    else if (c === '"' || c === "'") q = c;
    else if (c === "(" || c === "[") d++;
    else if (c === ")" || c === "]") d--;
    else if (c === "," && d === 0) {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += c;
  }
  out.push(cur);
  return out;
}
// առաջին բաղադրյալ selector-ից (օր.՝ «body.x:not(.y)») հետո եկող կոմբինատորը
function afterFirst(s) {
  let d = 0,
    i = 0;
  for (; i < s.length; i++) {
    const c = s[i];
    if (c === "(" || c === "[") d++;
    else if (c === ")" || c === "]") d--;
    else if (d === 0 && /[\s>+~]/.test(c)) break;
  }
  return s.slice(i).trim()[0] || "";
}
const unq = (f) => f.trim().replace(/^(['"])(.*)\1$/, "$2");
/* .x → .bk-x (գրքի class-երը sanitizeBody-ում «bk-» են ստանում)։ Չենք դիպչում "…"/'…' տողերին և [ատրիբուտների]
   ներսին (օր.՝ a[href$=".pdf"]), իսկ :is()/:not()/:where()/:has()-ի ներսը մշակվում է սովորականի պես */
function bkClasses(s) {
  let out = "",
    q = "",
    br = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "\\") {
      out += c + (s[++i] ?? ""); // escape (օր.՝ .a\.b-ի «\.»-ը class-ի մաս է, ոչ նոր class)
      continue;
    }
    if (q) q = c === q ? "" : q;
    else if (c === '"' || c === "'") q = c;
    else if (c === "[") br++;
    else if (c === "]") br--;
    else if (c === "." && !br && /[-_a-zA-Z\u0080-\uffff\\]/.test(s[i + 1] || "")) {
      out += ".bk-";
      continue;
    }
    out += c;
  }
  return out;
}
export function scopeCss(css) {
  css = css.replace(/@import[^;]+;|@charset[^;]+;/gi, "");
  let sh;
  try {
    sh = new CSSStyleSheet();
    sh.replaceSync(css);
  } catch (e) {
    return "";
  }
  const sel = (s) =>
    splitTop(s)
      .map((x) => {
        x = x
          .trim()
          .replace(/^html\b\s*/i, "")
          .replace(/^:root\b\s*/i, "");
        // :has(...) ծրագրի id-ի անունով (օր.՝ :has(#pop)) — ջնջում ենք
        if (/:has\(/i.test(x) && appIds.length && appIdRe.test(x)) return null;
        // գրքի id-ները և class-երը հիմա «bk-» նախածանցով են (.bk scope-ը ավելանում է ներքևում, այն չի փոխվում)
        x = bkClasses(x);
        x = x.replace(/#(-?[_a-zA-Z -￿][\w -￿-]*)/g, "#bk-$1");
        if (!x) return ".bk";
        // «~ x», «+ x», «> x» (օր.՝ «html ~ #pop»-ից). կարող են նշել .bk-ից դուրս տարրեր
        if (/^[~+>]/.test(x)) return null;
        if (/^body\b/i.test(x)) {
          x = x.slice(4); // body.x → .bk.x, body p → .bk p
          // «body ~ x», «body.c + x». .bk-ի հարևաններն արդեն գրքից դուրս են
          if (/[~+]/.test(afterFirst(".bk" + x))) return null;
          return ".bk" + x;
        }
        return ".bk " + x;
      })
      .filter((x) => x !== null)
      .join(",");
  // գրքի @font-face անունները → «bk-» նախածանցով
  const fams = new Set();
  const collect = (rules) => {
    for (const r of rules) {
      if (r instanceof CSSFontFaceRule) fams.add(unq(r.style.getPropertyValue("font-family")).toLowerCase());
      else if (r.cssRules) collect(r.cssRules);
    }
  };
  const renameFam = (st) => {
    const v = st.getPropertyValue("font-family");
    if (!v || !fams.size) return;
    const nv = v
      .split(",")
      .map((f) => (fams.has(unq(f).toLowerCase()) ? `"bk-${unq(f)}"` : f.trim()))
      .join(", ");
    if (nv !== v) st.setProperty("font-family", nv, st.getPropertyPriority("font-family"));
  };
  const walk = (rules) => {
    let o = "";
    for (const r of rules) {
      if (r instanceof CSSStyleRule) {
        const s = sel(r.selectorText);
        if (!s) continue;
        for (const p of [...r.style]) if (!safeValue(r.style.getPropertyValue(p))) r.style.removeProperty(p);
        renameFam(r.style);
        o +=
          s +
          "{" +
          r.style.cssText
            .replace(/position:\s*fixed/gi, "position:absolute")
            .replace(/url\(\s*(['"]?)#/g, "url($1#bk-") +
          "}";
      } else if (r instanceof CSSMediaRule) o += "@media " + r.media.mediaText + "{" + walk(r.cssRules) + "}";
      else if (window.CSSSupportsRule && r instanceof CSSSupportsRule)
        o += "@supports " + r.conditionText + "{" + walk(r.cssRules) + "}";
      else if (r instanceof CSSFontFaceRule) {
        if (!safeValue(r.style.getPropertyValue("src"))) continue;
        renameFam(r.style);
        o += r.cssText;
      }
    }
    return o;
  };
  try {
    collect(sh.cssRules);
    return walk(sh.cssRules);
  } catch (e) {
    return "";
  }
}
