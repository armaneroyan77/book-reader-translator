/* Ընդհանուր օգնականներ e2e թեստերի համար */
import { test as base, expect } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const BOOKS = {
  pdf: path.join(ROOT, "test-books/book.pdf"),
  epub: path.join(ROOT, "test-books/book.epub"),
  evil: path.join(ROOT, "test-books/evil.epub"),
  txt: path.join(ROOT, "tests/fixtures/book.txt"),
};
export const MOCK_TR = "ՓՈՐՁ";

/* Ցանցը թեստերում.
   - translate.googleapis.com → կեղծ պատասխան (sentences[0].trans = "ՓՈՐՁ"), առանց ինտերնետի;
   - մեր սերվերը (127.0.0.1:4173) → սովորական;
   - մնացած ամեն ինչ (օր.՝ evil.epub-ի 127.0.0.1:8899-ը) → արգելված և գրանցված `external`-ում։
   Route-ը context-ի վրա է, որ բռնի նաև ծրագրի բացած նոր պատուհանները (window.open)։ */
export const test = base.extend({
  external: async ({}, use) => use([]),
  errors: async ({}, use) => use([]),
  page: async ({ page, external, errors, baseURL }, use) => {
    const own = new URL(baseURL).origin;
    await page.context().route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === "translate.googleapis.com")
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          headers: { "access-control-allow-origin": "*" },
          body: JSON.stringify({ sentences: [{ trans: MOCK_TR }] }),
        });
      if (url.origin === own) return route.continue();
      external.push(url.href);
      return route.abort();
    });
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => m.type() === "error" && errors.push("console: " + m.text()));
    await use(page);
  },
});
export { expect };

// ծրագիրը բեռնված է, երբ օրինակ գիրքը ցուցադրվել է
export async function openApp(page) {
  await page.goto("index.html");
  await expect(page.locator("#book .bk")).toBeVisible();
}

// ֆայլ բացել file input-ով (հեռախոսում input-ը մենյուի մեջ է, setInputFiles-ը աշխատում է թաքնվածի հետ էլ)
export async function openBook(page, file) {
  await page.locator("#file").setInputFiles(file);
  if (file.endsWith(".pdf")) await expect(page.locator("#book .textLayer span").first()).toBeAttached({ timeout: 20_000 });
  else await expect(page.locator("#bTitle")).not.toHaveText("Օրինակ գիրք");
}

// բառի կենտրոնը էկրանի կոորդինատներով (#book-ի տեքստային հանգույցներում)
export async function wordPoint(page, word) {
  const p = await page.evaluate((word) => {
    const re = new RegExp("\\b" + word + "\\b");
    const tw = document.createTreeWalker(document.querySelector("#book"), NodeFilter.SHOW_TEXT);
    for (let t; (t = tw.nextNode()); ) {
      const m = re.exec(t.data);
      if (!m) continue;
      const r = document.createRange();
      r.setStart(t, m.index);
      r.setEnd(t, m.index + word.length);
      const b = r.getBoundingClientRect();
      if (b.width && b.top >= 0 && b.bottom <= innerHeight)
        return { x: b.left + b.width / 2, y: b.top + b.height / 2, top: b.top, bottom: b.bottom, left: b.left, right: b.right };
    }
    return null;
  }, word);
  expect(p, `word «${word}» visible in #book`).not.toBeNull();
  return p;
}

// սեղմել (desktop) կամ հպել (touch)
export async function pressAt(page, hasTouch, { x, y }) {
  if (hasTouch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}
