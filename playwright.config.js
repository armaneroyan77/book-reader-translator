import { defineConfig, devices } from "@playwright/test";

/* End-to-end թեստեր. ծրագիրը ստատիկ ֆայլեր են (ES modules, առանց build-ի),
   այնպես որ թեստերից առաջ պարզապես սերվեր ենք բացում repo-ի արմատի վրա։ */
const PORT = 4173;

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}/`,
    // service worker-ը կխանգարեր page.route()-ին (նրա հարցումները չեն բռնվում). թեստերում անջատված է
    serviceWorkers: "block",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } }, // touch, isMobile, 412×839
  ],
  webServer: {
    // -c-1՝ առանց HTTP քեշի, որ միշտ փորձարկվեն ֆայլերի վերջին տարբերակները
    command: `npx http-server . -p ${PORT} -a 127.0.0.1 -c-1 --silent`,
    url: `http://127.0.0.1:${PORT}/index.html`,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
