/* Փոքրիկ EPUB թեստերի համար՝ ստեղծվում է թեստի ժամանակ vendor/jszip-ով (առանց նոր կախվածությունների).
   package.json-ը "type": "module" է, այնպես որ UMD ֆայլը կարդում ենք և աշխատեցնում module/exports-ով։ */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
function loadJSZip() {
  const src = fs.readFileSync(path.join(ROOT, "vendor/jszip/jszip.min.js"), "utf8");
  const mod = { exports: {} };
  new Function("module", "exports", src)(mod, mod.exports);
  return mod.exports;
}
const page = (title, body) => `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>${title}</title></head><body>${body}</body></html>`;

/** chapters՝ [{ name: "ch1.xhtml", body: "<p>…</p>" }, …] → EPUB-ի Buffer */
export async function makeEpub(title, chapters) {
  const JSZip = loadJSZip();
  const z = new JSZip();
  z.file("mimetype", "application/epub+zip", { compression: "STORE" });
  z.file(
    "META-INF/container.xml",
    `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
  );
  z.file(
    "OEBPS/content.opf",
    `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">test-${title}</dc:identifier><dc:title>${title}</dc:title><dc:language>en</dc:language></metadata>
<manifest>${chapters.map((c, i) => `<item id="c${i}" href="${c.name}" media-type="application/xhtml+xml"/>`).join("")}</manifest>
<spine>${chapters.map((_, i) => `<itemref idref="c${i}"/>`).join("")}</spine></package>`,
  );
  for (const c of chapters) z.file("OEBPS/" + c.name, page(title, c.body));
  return z.generateAsync({ type: "nodebuffer" });
}
