import { esc, bookEl } from "../utils.js";

/* ---------- TXT: kept exactly, line breaks and spacing included ---------- */
export async function readTxt(f) {
  const b = await f.arrayBuffer();
  const u = new Uint8Array(b, 0, Math.min(3, b.byteLength));
  // նախ BOM-ը. UTF-16 ֆայլերը առանց սրա «աղբ» էին դառնում
  if (u[0] === 0xff && u[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
  if (u[0] === 0xfe && u[1] === 0xff) return new TextDecoder("utf-16be").decode(b);
  if (u[0] === 0xef && u[1] === 0xbb && u[2] === 0xbf) return new TextDecoder("utf-8").decode(b);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch (e) {
    return new TextDecoder("windows-1251").decode(b);
  }
}
export function txtReader(title, src, text) {
  const parts = [];
  let i = 0;
  text = text.replace(/\r\n?/g, "\n");
  while (i < text.length) {
    let j = Math.min(text.length, i + 6000);
    if (j < text.length) {
      const k = text.lastIndexOf("\n\n", j);
      j = k > i + 2000 ? k + 2 : text.lastIndexOf("\n", j) > i + 2000 ? text.lastIndexOf("\n", j) + 1 : j;
    }
    parts.push(text.slice(i, j));
    i = j;
  }
  return {
    title,
    src,
    n: Math.max(1, parts.length),
    unit: "Էջ",
    flow: true,
    label: (i) => (parts[i] || "").trim().slice(0, 160),
    show: async (i) => {
      bookEl.innerHTML = '<div class="bk txt">' + esc(parts[i] || "") + "</div>";
    },
  };
}
