/* ---------- service worker: ծրագրի «կմախքը» քեշից, որ երկրորդ բացումը լինի ակնթարթային և առանց ինտերնետի ----------
   - index.html (նավիգացիա). network-first՝ թարմացումները գալիս են, առանց ինտերնետի՝ քեշից;
   - css, js, fonts, vendor, icons. cache-first;
   - translate.googleapis.com և այլ արտաքին հասցեներ. SW-ն դրանց չի դիպչում (երբեք չեն քեշավորվում)։
   ԹԱՐՄԱՑՆԵԼԻՍ. փոխիր CACHE_VERSION-ը այստեղ ԵՎ index.html-ի <meta name="app-version">-ում։ */
const CACHE_VERSION = "v2";
const CACHE = "bt-shell-" + CACHE_VERSION;

// տեղադրման ժամանակ. այն, ինչ պետք է առաջին էջը ցույց տալու համար (~250 ԿԲ)։
// Ձևաչափերի մոդուլները նույնպես (փոքր են), իսկ pdf.js/JSZip-ը և հազվադեպ տառատեսակները՝ առաջին օգտագործման ժամանակ
const SHELL = [
  "./",
  "manifest.json",
  "css/base.css",
  "css/toolbar.css",
  "css/page.css",
  "css/pager.css",
  "css/drop.css",
  "css/popup.css",
  "css/dialogs.css",
  "css/fullscreen.css",
  "css/zoom.css",
  "css/library.css",
  "css/mobile.css",
  "css/fonts.css",
  "js/main.js",
  "js/utils.js",
  "js/state.js",
  "js/reader.js",
  "js/fullscreen.js",
  "js/settings.js",
  "js/menu.js",
  "js/dialogs.js",
  "js/files.js",
  "js/library.js",
  "js/idb.js",
  "js/word-pick.js",
  "js/popup.js",
  "js/trcache.js",
  "js/translate.js",
  "js/vocab.js",
  "js/sample.js",
  "js/formats/txt.js",
  "js/formats/epub.js",
  "js/formats/epub-css.js",
  "js/formats/epub-sanitize.js",
  "js/formats/pdf.js",
  "fonts/literata-latin.woff2",
  "fonts/literata-italic-latin.woff2",
  "fonts/noto-sans-armenian-armenian.woff2",
  "fonts/noto-sans-armenian-latin.woff2",
  "icons/icon-192.png",
];
// cache-first միայն այս պանակների համար (test-books/ և այլն՝ ոչ)
const STATIC = /\/(css|js|fonts|vendor|icons)\/|\/manifest\.json$/;

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      // cache: "no-cache"՝ HTTP քեշի ֆայլը ստուգվում է սերվերում (304, գրեթե 0 բայթ), այնպես որ էջի հենց նոր
      // բեռնած ֆայլերը երկրորդ անգամ չեն ներբեռնվում, բայց նոր տարբերակը միշտ նոր է
      .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "no-cache" }))))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("bt-shell-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // Google Translate և այլ արտաքին. միայն ցանց
  if (req.mode === "navigate") return e.respondWith(page(req));
  if (STATIC.test(url.pathname)) e.respondWith(cacheFirst(req));
});

async function cacheFirst(req) {
  const c = await caches.open(CACHE);
  const hit = await c.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.type === "basic") c.put(req, res.clone());
  return res;
}

// network-first index.html. Եթե ցանցը 3 վ-ում չի պատասխանում (թույլ ինտերնետ), ցույց ենք տալիս քեշից։
// Նոր տարբերակի HTML-ը (այլ app-version) այս SW-ի հին JS-ի հետ չենք խառնում. այն կգա նոր SW-ի հետ։
async function page(req) {
  const c = await caches.open(CACHE);
  const cached = () => c.match("./");
  try {
    const res = await Promise.race([
      fetch(req),
      new Promise((_, bad) => setTimeout(() => bad(new Error("slow")), 3000)),
    ]);
    if (!res.ok) return (await cached()) || res;
    const html = await res.clone().text();
    const v = (html.match(/<meta name="app-version" content="([^"]*)"/) || [])[1];
    if (v && v !== CACHE_VERSION) return (await cached()) || res;
    c.put("./", res.clone());
    return res;
  } catch (err) {
    const hit = await cached();
    if (hit) return hit;
    throw err;
  }
}
