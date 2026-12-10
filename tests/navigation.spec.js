import { test, expect, openApp, openBook, BOOKS } from "./helpers.js";

/* 8. Նախորդ/հաջորդ էջ և ընթերցանության դիրքը reload-ից հետո (բացում ենք գրադարանից) */
test("8. next/prev buttons and reading position restored after reload", async ({ page, errors }) => {
  await openApp(page);
  await openBook(page, BOOKS.pdf);
  const pg = page.locator("#pgIn");
  const layer = page.locator("#book .textLayer");
  await expect(pg).toHaveValue("1");
  await expect(page.locator("#prev")).toBeDisabled();
  await page.locator("#next").click();
  await expect(pg).toHaveValue("2");
  await expect(layer).toContainText("Chapter 2");
  await page.locator("#next").click();
  await expect(pg).toHaveValue("3");
  await expect(layer).toContainText("Chapter 3");
  await page.locator("#prev").click();
  await expect(pg).toHaveValue("2");
  await expect(layer).toContainText("Chapter 2");

  /* մի քիչ ոլորում ենք էջի ներսում (պահվում է 600 մվ-ից հետո)։ Դիրքը պահվում է որպես գրքի ոլորված մաս
     (reader.js getFrac). եթե գրքի վերին եզրը դեռ երևում է (հեռախոսում ամբողջ էջը տեղավորվում է էկրանին), այն 0 է */
  const frac = () =>
    page.evaluate(() => {
      const r = document.querySelector("#book").getBoundingClientRect();
      return Math.max(0, Math.min(1, -r.top / r.height));
    });
  await page.evaluate(() => scrollTo(0, 250));
  await page.waitForTimeout(1200);
  const saved = await page.evaluate(() => {
    const k = Object.keys(localStorage).find((k) => k.startsWith("bt-at:") && k !== "bt-at:sample");
    return JSON.parse(localStorage.getItem(k));
  });
  expect(saved.i).toBe(1);
  expect(saved.f).toBeCloseTo(await frac(), 2);

  await page.reload();
  await expect(page.locator("#book .bk")).toBeVisible();
  const entry = page.locator("#libList .lbk").first();
  await expect(entry).toContainText("Էջ 2 / 5");
  await entry.click();
  await expect(layer).toContainText("Chapter 2", { timeout: 20_000 });
  await expect(pg).toHaveValue("2");
  await expect.poll(frac).toBeCloseTo(saved.f, 2);
  expect(errors).toEqual([]);
});
