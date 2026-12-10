import { test, expect, openApp, openBook, wordPoint, pressAt, BOOKS, MOCK_TR } from "./helpers.js";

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
