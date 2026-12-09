import { norm } from "./utils.js";

/* Claude — միայն երբ էջը բացված է որպես Claude artifact */
let sample = null;
try {
  window.claude &&
    window.claude.use &&
    window.claude
      .use("sample")
      .then((s) => (sample = s))
      .catch(() => {});
} catch (e) {}
export const hasClaude = () => !!sample;
export const gCode = { Armenian: "hy", Russian: "ru", English: "en", French: "fr", German: "de", Spanish: "es" };

/* Google Translate — անվճար վեբ հասցեն (առանց API բանալու) */
export const posHy = {
  noun: "գոյական", verb: "բայ", adjective: "ածական", adverb: "մակբայ", pronoun: "դերանուն",
  preposition: "նախդիր", conjunction: "շաղկապ", interjection: "ձայնարկություն", article: "հոդ",
  abbreviation: "հապավում", phrase: "արտահայտություն", prefix: "նախածանց", suffix: "վերջածանց",
};
export async function google(text, tl, signal) {
  const url =
    "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=" + tl +
    "&hl=" + tl + "&dt=t&dt=bd&dt=md&dj=1&q=" + encodeURIComponent(text);
  const resp = await fetch(url, { signal });
  if (!resp.ok) throw new Error("google " + resp.status);
  const d = await resp.json();
  const translation = (d.sentences || []).map((x) => x.trans || "").join("").trim();
  const dict = (d.dict || [])[0];
  const def = (d.definitions || [])[0];
  const other = [];
  (d.dict || []).forEach((e) => (e.terms || []).forEach((t) => {
    if (t && norm(t) !== norm(translation) && !other.includes(t)) other.push(t);
  }));
  const pos = dict ? (tl === "hy" && posHy[dict.pos]) || dict.pos : "";
  return {
    translation,
    base: (dict && dict.base_form) || "",
    pos,
    meaning: def && def.entry && def.entry[0] ? def.entry[0].gloss : "",
    other: other.slice(0, 5).join(", "),
    src: d.src || "",
  };
}

/* Claude — միայն երբ էջը բացված է որպես Claude artifact (պահեստային տարբերակ) */
export function claudeTr(text, ctx, code, lang, phrase, signal) {
  const what = phrase ? `the phrase "${text}"` : `the word "${text}"`;
  return sample.json(
    `You are the dictionary inside an e-book reader. Translate ${what} as used in this context: "${ctx}".${code ? " The context is source code from a programming book: if it is a keyword, function or identifier, say what it does instead of a literal translation." : ""}
Target language: ${lang}. Reply ONLY with JSON: {"translation":"best translation in ${lang} for this context","base":"${phrase ? "" : "dictionary form of the word in its own language"}","pos":"${phrase ? "" : "part of speech, in " + lang}","meaning":"one short sentence in ${lang} explaining the meaning here","other":"${phrase ? "" : "up to 3 other common translations in " + lang + ", comma separated"}"}`,
    { modelTier: "quick", signal },
  );
}
