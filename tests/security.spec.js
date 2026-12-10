import { test, expect, openApp, openBook, wordPoint, pressAt, BOOKS, MOCK_TR } from "./helpers.js";
import { makeEpub } from "./fixtures/make-epub.js";

/* 7. test-books/evil.epub. նրա մեջ կա <script>, onload/onerror/ontoggle, javascript: հղումներ (նաև
   tab-երով/բացատներով թաքցված), SVG <set>/<animate>, <base>, meta refresh, data: հղում, form, iframe/object,
   127.0.0.1:8899 «չար սերվերի» հասցեներ, fixed overlay-ներ և CSS, որ փորձում է թաքցնել header-ը/#pop-ը։
   Ամեն ինչ, որ կաշխատեր, գրում է window.__pwn-ում։ */
test("7. evil.epub opens without running injected code", async ({ page, hasTouch, external, errors }) => {
  const dialogs = [];
  page.on("dialog", (d) => (dialogs.push(d.message()), d.dismiss()));
  await openApp(page);
  await openBook(page, BOOKS.evil);
  await expect(page.locator("#book")).toContainText("Safe paragraph: hello world");
  // գրքի class-երը «bk-» նախածանցով են. ծրագրի դասերը (dlg, show) գրքում չկան
  await expect(page.locator("#book .dlg, #book .show")).toHaveCount(0);
  await expect(page.locator("#book .bk-dlg.bk-show")).toHaveCount(1);
  await page.waitForTimeout(800); // onload, onerror, animate-ի համար

  // սեղմում ենք այն ամենի վրա, որ կարող էր կոդ աշխատեցնել
  for (const text of ["js link", "SVG javascript link", "Animated link", "button"]) {
    const el = page.locator("#book").getByText(text, { exact: true }).first();
    if (await el.count()) await el.click({ force: true }).catch(() => {});
  }
  await page.waitForTimeout(500);

  expect(await page.evaluate(() => window.__pwn)).toBeUndefined();
  expect(dialogs).toEqual([]);
  expect(page.url()).toMatch(/\/index\.html$/); // meta refresh/<base>-ը չտարան այլ էջ
  expect(external.filter((u) => u.includes("127.0.0.1:8899"))).toEqual([]);
  /* Միակ թույլատրելի սխալները CSP-ի «արգելեցի» հաղորդագրություններն են. epub.js-ը գլուխը վերլուծում է
     DOMParser-ի անգործուն փաստաթղթում, Chrome-ը նրա վրա էլ է կիրառում էջի CSP-ն (base-uri 'none') և
     զեկուցում է, որ <base>-ը արգելված է։ Դա պաշտպանությունն է, ոչ թե կոդի աշխատանք. ստուգում ենք ուղղակիորեն. */
  const csp = /violates the following Content Security Policy directive.*has been blocked/;
  expect(errors.filter((e) => !csp.test(e))).toEqual([]);
  expect(await page.evaluate(() => document.querySelectorAll("base").length)).toBe(0);
  expect(await page.evaluate(() => document.baseURI)).toMatch(/^http:\/\/127\.0\.0\.1:4173\//);

  // ծրագրի ինտերֆեյսը անձեռնմխելի է
  await expect(page.locator("header")).toBeVisible();
  const overlay = page.locator("#book").getByText("FIXED OVERLAY");
  expect(await overlay.evaluate((e) => getComputedStyle(e).position)).not.toBe("fixed");
  // և գիրքը դեռ թարգմանվում է
  await pressAt(page, hasTouch, await wordPoint(page, "hello"));
  await expect(page.locator("#pWord")).toHaveText("hello");
  await expect(page.locator("#pTr")).toHaveText(MOCK_TR);
  await expect(page.locator("#pop")).toBeVisible();
});

/* ---------- արտաքին հղումներ. նախ հաստատում ---------- */
const EXT = "https://example.org/some/path?q=1";
async function openLinkBook(page) {
  const buffer = await makeEpub("Links", [
    {
      name: "ch1.xhtml",
      body: `<h1>Links</h1><p>Read the <a href="${EXT}">external guide</a> or the <a href="ch2.xhtml#t">internal chapter</a>.</p>`,
    },
    { name: "ch2.xhtml", body: `<h2 id="t">Second chapter</h2><p>Target text.</p>` },
  ]);
  await page.locator("#file").setInputFiles({ name: "links.epub", mimeType: "application/epub+zip", buffer });
  await expect(page.locator("#book")).toContainText("external guide");
}
const dlg = (page) => page.locator("#extDlg");

test("9. external book link asks before opening; cancel / Escape / open", async ({ page, external, errors }) => {
  const pages = [];
  page.context().on("page", (p) => pages.push(p));
  await openApp(page);
  await openLinkBook(page);
  const link = page.locator("#book a", { hasText: "external guide" });

  // սեղմում → պատուհան, դեռ ոչինչ չի բացվել և ոչ մի հարցում
  await link.click();
  await expect(dlg(page)).toHaveClass(/\bshow\b/);
  await expect(page.locator("#extHost")).toHaveText("example.org");
  await expect(page.locator("#extUrl")).toHaveText(EXT);
  await expect(dlg(page).locator("h3")).toHaveText("Բացե՞լ արտաքին կայքը");
  await page.waitForTimeout(300);
  expect(pages).toHaveLength(0);
  expect(external).toEqual([]);

  // «Չեղարկել»
  await dlg(page).getByRole("button", { name: "Չեղարկել" }).click();
  await expect(dlg(page)).not.toHaveClass(/\bshow\b/);
  // Escape
  await link.click();
  await expect(dlg(page)).toHaveClass(/\bshow\b/);
  await page.keyboard.press("Escape");
  await expect(dlg(page)).not.toHaveClass(/\bshow\b/);
  await page.waitForTimeout(300);
  expect(pages).toHaveLength(0);
  expect(external).toEqual([]);

  // «Բացել» → նոր պատուհան այդ հասցեով (ցանցը route-ը արգելում է, դա նորմալ է)
  await link.click();
  const [popup] = await Promise.all([
    page.context().waitForEvent("page"),
    dlg(page).getByRole("button", { name: "Բացել" }).click(),
  ]);
  await expect.poll(() => external).toContain(EXT);
  expect(popup.url() === EXT || external.includes(EXT)).toBe(true);
  await expect(dlg(page)).not.toHaveClass(/\bshow\b/);
  expect(errors).toEqual([]);
});

test("10. internal link navigates with no dialog", async ({ page, external }) => {
  await openApp(page);
  await openLinkBook(page);
  await page.locator("#book a", { hasText: "internal chapter" }).click();
  await expect(page.locator("#book")).toContainText("Second chapter");
  await expect(page.locator("#pgIn")).toHaveValue("2");
  await expect(dlg(page)).not.toHaveClass(/\bshow\b/);
  expect(external).toEqual([]);
});

test("11. Alt+click / long-press on an external link translates the word, no dialog", async ({ page, hasTouch, browserName }) => {
  await openApp(page);
  await openLinkBook(page);
  const p = await wordPoint(page, "guide");
  if (hasTouch) {
    test.skip(browserName !== "chromium", "long-press via CDP");
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y }] });
    await page.waitForTimeout(800); // երկար սեղմում (550 մվ)
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else {
    await page.keyboard.down("Alt");
    await page.mouse.click(p.x, p.y);
    await page.keyboard.up("Alt");
  }
  await expect(page.locator("#pWord")).toHaveText("guide");
  await expect(page.locator("#pTr")).toHaveText(MOCK_TR);
  await page.waitForTimeout(300);
  await expect(dlg(page)).not.toHaveClass(/\bshow\b/);
});

test("11b. PDF link annotation (.lk) to an external site asks first", async ({ page, external }) => {
  // PDF՝ արտաքին հղումով, ստեղծում ենք Chromium-ի page.pdf()-ով (<a href> → URI link annotation)
  const maker = await page.context().newPage();
  await maker.setContent(`<p style="font:20px serif;margin:60px">See <a href="${EXT}">the pdf link</a> here.</p>`);
  const buffer = await maker.pdf({ format: "A6" });
  await maker.close();
  const pages = [];
  page.context().on("page", (p) => pages.push(p));
  await openApp(page);
  await page.locator("#file").setInputFiles({ name: "links.pdf", mimeType: "application/pdf", buffer });
  const lk = page.locator("#book a.lk");
  await expect(lk).toHaveCount(1, { timeout: 20_000 });
  await lk.click();
  await expect(dlg(page)).toHaveClass(/\bshow\b/);
  await expect(page.locator("#extHost")).toHaveText("example.org");
  await page.waitForTimeout(300);
  expect(pages).toHaveLength(0);
  expect(external).toEqual([]);
  await dlg(page).getByRole("button", { name: "Չեղարկել" }).click();
  await expect(dlg(page)).not.toHaveClass(/\bshow\b/);
});

/* ---------- clickjacking ---------- */
const framePage = (attrs) =>
  `<!doctype html><title>frame</title><p>outer</p><iframe ${attrs} src="index.html" width="800" height="600"></iframe>`;

test("12. framed in a sandboxed iframe → app UI not usable, message shown", async ({ page, errors }) => {
  await page.route("**/frame-test.html", (r) =>
    r.fulfill({ contentType: "text/html", body: framePage('sandbox="allow-scripts allow-same-origin"') }),
  );
  await page.goto("frame-test.html");
  const f = page.frameLocator("iframe");
  await expect(f.getByText("չի աշխատում ուրիշ կայքի ներսում")).toBeVisible();
  await expect(f.locator("header, #book, #file, .pager, #pop")).toHaveCount(0);
  await expect(f.locator("a")).toHaveAttribute("href", /\/index\.html$/);
  expect(page.url()).toMatch(/frame-test\.html$/); // sandbox-ը թույլ չի տալիս փոխել վերին էջը
  expect(errors.filter((e) => e.startsWith("pageerror"))).toEqual([]);
});

test("13. framed in a normal same-origin iframe → breaks out to the top window", async ({ page }) => {
  await page.route("**/frame-test.html", (r) => r.fulfill({ contentType: "text/html", body: framePage("") }));
  await page.goto("frame-test.html");
  await page.waitForURL(/\/index\.html$/);
  await expect(page.locator("#book .bk")).toBeVisible(); // ծրագիրը հիմա վերին պատուհանում է և աշխատում է
});
