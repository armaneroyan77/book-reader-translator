import { test, expect, openApp, openBook, BOOKS } from "./helpers.js";

/* 4. PDF. մկնիկով քաշել span-ի ներսից դեպի նրա տակի դատարկ տեղը.
   նշումը չպետք է «թռչի» և վերցնի տեքստային շերտի մեծ մասը (endOfContent-ի տրամաբանությունը pdf.js-ում) */
test("4. PDF drag-selection into an empty gap stays local", async ({ page }) => {
  await openApp(page);
  await openBook(page, BOOKS.pdf);
  const g = await page.evaluate(() => {
    const spans = [...document.querySelectorAll("#book .textLayer span")];
    const s = spans.find((x) => x.textContent.startsWith("Reading books"));
    s.scrollIntoView({ block: "center" });
    const r = s.getBoundingClientRect();
    const below = spans.map((x) => x.getBoundingClientRect()).filter((q) => q.top > r.bottom + 2);
    const nextTop = Math.min(...below.map((q) => q.top));
    return {
      start: { x: r.left + r.width * 0.2, y: r.top + r.height / 2 },
      // դատարկ տեղ՝ այս տողի և հաջորդ span-ի միջև (PDF-ում այնտեղ նկար է, տեքստ չկա)
      gap: { x: r.left + r.width * 0.6, y: Math.min(r.bottom + 40, (r.bottom + nextTop) / 2) },
      spanLen: s.textContent.length,
      layerLen: document.querySelector("#book .textLayer").textContent.length,
    };
  });
  await page.mouse.move(g.start.x, g.start.y);
  await page.mouse.down();
  for (let k = 1; k <= 12; k++)
    await page.mouse.move(g.start.x + ((g.gap.x - g.start.x) * k) / 12, g.start.y + ((g.gap.y - g.start.y) * k) / 12);
  const during = await page.evaluate(() => getSelection().toString());
  await page.mouse.up();
  const after = await page.evaluate(() => getSelection().toString());
  for (const sel of [during, after]) {
    expect(sel.length).toBeGreaterThan(0);
    expect(sel.length).toBeLessThanOrEqual(g.spanLen); // ոչ ավելին, քան սկզբի տողը
    expect(sel.length).toBeLessThan(g.layerLen / 2);
    expect(sel).not.toContain("def hello"); // տեքստը, որ գտնվում է դատարկ տեղից ներքև
  }
});

/* 5. Հեռախոս. նշելուց հետո քարտը բացվում է միայն մատը բարձրացնելուց հետո, և էջը ինքն իրեն չի ոլորվում */
test("5. mobile: popup only after touch end, no auto-scroll", async ({ page, hasTouch, browserName }) => {
  test.skip(!hasTouch || browserName !== "chromium", "touch + CDP only on the mobile Chromium project");
  await openApp(page);
  await openBook(page, BOOKS.txt);
  const cdp = await page.context().newCDPSession(page);
  // նշում էկրանի ներքևի մասում. հենց այստեղ հին կոդը ոլորում էր էջը քարտի համար
  const selectNearBottom = (len) =>
    page.evaluate((len) => {
      const t = document.querySelector("#book .bk").firstChild;
      const q = document.createRange();
      for (let k = 0; k < t.length - 40; k += 7) {
        q.setStart(t, k);
        q.setEnd(t, k + 1);
        const b = q.getClientRects()[0];
        if (b && b.top > innerHeight - 160 && b.bottom < innerHeight - 40 && /\w/.test(t.data[k])) {
          q.setEnd(t, k + len);
          getSelection().removeAllRanges();
          getSelection().addRange(q);
          return { text: q.toString(), x: b.left + 5, y: b.top + 5 };
        }
      }
      return null;
    }, len);
  // մատը էկրանին է (երկար սեղմում → նշիչներ), նշումը փոխվում է
  const first = await selectNearBottom(8);
  expect(first).not.toBeNull();
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: first.x, y: first.y }] });
  for (let k = 1; k <= 4; k++)
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: first.x + k * 10, y: first.y }] });
  const sel = await selectNearBottom(22);
  const y0 = await page.evaluate(() => scrollY);
  await page.waitForTimeout(1200);
  await expect(page.locator("#pop")).not.toHaveClass(/\bshow\b/); // մատը դեռ էկրանին է
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(300);
  await expect(page.locator("#pop")).not.toHaveClass(/\bshow\b/); // ~700 մվ դեռ չի անցել
  await expect(page.locator("#pop")).toHaveClass(/\bshow\b/, { timeout: 2000 });
  await expect(page.locator("#pWord")).toHaveText(sel.text.replace(/\s+/g, " ").trim());
  await page.waitForTimeout(600); // smooth scroll-ի համար, եթե լիներ
  expect(await page.evaluate(() => scrollY)).toBe(y0);
  expect(await page.evaluate(() => getSelection().toString())).toBe(sel.text);
});
