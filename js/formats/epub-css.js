/* the book's own CSS, limited to the page so it can't break the app */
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
    s
      .split(",")
      .map((x) => {
        x = x
          .trim()
          .replace(/^html\b\s*/i, "")
          .replace(/^:root\b\s*/i, "");
        // գրքի id-ները հիմա «bk-» նախածանցով են
        x = x.replace(/#(-?[_a-zA-Z\u00a0-\uffff][\w\u00a0-\uffff-]*)/g, "#bk-$1");
        if (!x) return ".bk";
        if (/^body\b/i.test(x)) return ".bk" + x.slice(4);
        return ".bk " + x;
      })
      .join(",");
  const walk = (rules) => {
    let o = "";
    for (const r of rules) {
      if (r instanceof CSSStyleRule)
        o +=
          sel(r.selectorText) +
          "{" +
          r.style.cssText
            .replace(/position:\s*fixed/gi, "position:absolute")
            .replace(/url\(\s*(['"]?)#/g, "url($1#bk-") +
          "}";
      else if (r instanceof CSSMediaRule) o += "@media " + r.media.mediaText + "{" + walk(r.cssRules) + "}";
      else if (window.CSSSupportsRule && r instanceof CSSSupportsRule)
        o += "@supports " + r.conditionText + "{" + walk(r.cssRules) + "}";
      else if (r instanceof CSSFontFaceRule) o += r.cssText;
    }
    return o;
  };
  try {
    return walk(sh.cssRules);
  } catch (e) {
    return "";
  }
}
