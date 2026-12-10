# Գիրք-թարգմանիչ

Էլեկտրոնային գրքերի ընթերցիչ. բացում է PDF, EPUB և TXT գրքեր իրենց բնօրինակ տեսքով։ Բառի վրա սեղմելիս բացվում է թարգմանության պատուհանը։

## Հնարավորություններ

- **Թարգմանություն սեղմելով.** սեղմիր բառի վրա կամ նշիր արտահայտություն (հեռախոսում նշելն էլ է աշխատում)։
  Հայերեն բառերը ՛ ՜ ՞ նշաններով («ինչո՞ւ», «Ահա՛», «վա՜յ») և soft hyphen-ով բառերը չեն բաժանվում։
  Հղման ներսի բառը՝ `Alt` + սեղմում (հեռախոսում՝ երկար սեղմում)։
- **Թարգմանությունների քեշ.** Google-ի պատասխանները պահվում են IndexedDB-ում (առավելագույնը 2000, ամենահները
  ջնջվում են՝ LRU), նույն բառը երկրորդ անգամ թարգմանվում է առանց ինտերնետի։ Հին `localStorage`-ի քեշը
  (`bt-tr:*`) տեղափոխվում է ավտոմատ։
- **Իմ բառերը.** պահվում են բառի բնօրինակ ձևը, թարգմանությունը, նախադասությունը և գրքի անունը։
  «Արտահանել Anki/CSV» կոճակը ներբեռնում է `word;translation;sentence;book` CSV (UTF-8 BOM-ով, Excel-ի համար)։
- **Վերջին գրքերը.** բացված ֆայլերը պահվում են բրաուզերի IndexedDB-ում (մինչև 30 գիրք) և երևում են
  սկզբնական էջում. վերաբացվում են առանց ֆայլը նորից ընտրելու։ Սկզբնական էջ՝ սեղմիր լոգոյի վրա։
- **Դիրքի հիշում.** ըստ ֆայլի (անուն + չափ + փոփոխման ժամանակ), ներառյալ էջի ներսում ոլորման տեղը։
- **Ամբողջ էկրան** (`F`). էջերի ցուցակ կողքին, էջի փոխում ոլորելով, մեծացում touchpad-ով / `Ctrl` + անիվ։
- TXT-ը բացվում է UTF-8, UTF-16 (BOM-ով) և Windows-1251 կոդավորումներով։

> **Գաղտնիություն.** սեղմված բառերը և նշված տեքստը թարգմանության համար ուղարկվում են Google Translate։

## Ինչպես գործարկել VS Code-ում

1. Բացիր `book-reader` պանակը VS Code-ում (`File → Open Folder`)։
2. Տեղադրիր **Live Server** ընդլայնումը։ VS Code-ը ինքն էլ կառաջարկի այն, որովհետև այն նշված է `.vscode/extensions.json` ֆայլում։
3. `index.html`-ի վրա սեղմիր աջ կոճակով և ընտրիր **Open with Live Server**։

Առանց VS Code-ի կարող ես գործարկել տերմինալից.

```bash
cd book-reader
python -m http.server 8000
# հետո բրաուզերում բացիր http://localhost:8000
```

> `index.html`-ը ուղղակի կրկնակի սեղմելով (file://) բացելը չի աշխատի. ES մոդուլները (`<script type="module">`)
> բրաուզերը բեռնում է միայն սերվերից (Live Server կամ `python -m http.server`)։
> JSZip-ը, pdf.js-ը և տառատեսակները ծրագրի մեջ են (`vendor/`, `fonts/`), ինտերնետ պետք է միայն թարգմանության համար։
> Առաջին բացումից հետո ծրագիրը աշխատում է նաև առանց ինտերնետի (service worker), և հեռախոսում կարելի է
> այն «տեղադրել» գլխավոր էկրանին (`manifest.json`)։

## Ֆայլերի կառուցվածքը

```
book-reader/
├── index.html            էջի կառուցվածքը (կոճակներ, պատուհաններ)
├── sw.js                 service worker. ծրագիրը քեշից (CACHE_VERSION), առանց ինտերնետի
├── manifest.json         «տեղադրել» հեռախոսում (անուն, պատկերակներ, standalone)
├── icons/                ծրագրի պատկերակներ
├── fonts/                Literata, Noto Sans Armenian, Noto Sans (woff2, OFL)
├── css/                  ձևավորումը՝ բաժիններով (index.html-ում հենց այս հերթականությամբ)
│   ├── fonts.css         @font-face՝ fonts/-ի ֆայլերի համար
│   ├── base.css          փոփոխականներ, reset, ::selection
│   ├── toolbar.css       վերևի գործիքագոտին
│   ├── page.css          գրքի էջը, PDF-ի տեքստային շերտը
│   ├── pager.css         ներքևի էջերի կոճակները
│   ├── drop.css          ֆայլը գցելու պատուհանը
│   ├── popup.css         թարգմանության քարտը
│   ├── dialogs.css       պատուհաններ (տեքստ, բովանդակություն, բառեր)
│   ├── fullscreen.css    էջի փոխում ոլորելով, ամբողջ էկրան, կողային ցուցակ
│   ├── zoom.css          խոշորացում
│   ├── library.css       սկզբի էկրանը (գրադարան)
│   └── mobile.css        @media (max-width: 600px). միշտ վերջինը
├── js/                   տրամաբանությունը՝ ES մոդուլներով (առանց build-ի)
│   ├── main.js           մուտքի կետ. միացնում է մոդուլները, բացում է օրինակ գիրքը
│   ├── utils.js          $, esc, store, bookEl, status, bar, norm, clean, hash, openDlg
│   ├── state.js          ընդհանուր վիճակ՝ state.R, state.cur, state.full, … և FMIN/FMAX/ZMIN/ZMAX
│   ├── reader.js         open(), goTo(), savePos(), էջերի կոճակներ, ստեղնաշար, resize
│   ├── fullscreen.js     ամբողջ էկրան, կողային էջերի ցուցակ, thumbnails, էջի փոխում ոլորելով
│   ├── settings.js       տառի չափ, PDF zoom (A−/A+ և pinch), գիշերային ռեժիմ
│   ├── files.js          ֆայլի ընտրություն, drag-and-drop, openFile(), alertBox()
│   ├── library.js        «Վերջին գրքերը»՝ IndexedDB (ցուցակը՝ «meta», ֆայլը՝ «files» միայն բացելիս)
│   ├── idb.js            IndexedDB «bt-lib» v2. meta, files, tr պահոցներ և v1-ից տեղափոխում
│   ├── trcache.js        թարգմանությունների քեշ (IndexedDB, LRU 2000)
│   ├── dialogs.js        տեքստի տեղադրում, բովանդակություն
│   ├── menu.js           հեռախոսի «⋯» մենյու
│   ├── word-pick.js      wordAt(), ctxOf(), սեղմում գրքի վրա, երկար սեղմում, selectionchange
│   ├── popup.js          թարգմանության պատուհան՝ show(), hide(), place(), fill()
│   ├── translate.js      google(), claudeTr(), gCode, posHy
│   ├── vocab.js          «Իմ բառերը», CSV արտահանում
│   ├── sample.js         օրինակ գրքի HTML-ը
│   └── formats/          բեռնվում են միայն այդ տեսակի ֆայլը բացելիս (import())
│       ├── txt.js        readTxt(), txtReader()
│       ├── epub.js       epubReader() — zip, OPF/spine, nav/ncx, նկարներ, մաքրում, id-ների «bk-» նախածանց
│       ├── epub-sanitize.js sanitizeBody() — գլխի HTML/SVG/MathML-ի allow-list մաքրում
│       ├── epub-css.js   scopeCss() — գրքի CSS-ը սահմանափակում է .bk բլոկով
│       └── pdf.js        pdfReader() — pdf.js (առանձին worker-ում), տեքստային շերտ, հղումներ
├── vendor/               JSZip և pdf.js (տե՛ս «Գրադարաններ»)
├── test-books/           փորձնական book.epub, book.pdf և evil.epub (անվտանգության թեստ)
└── .vscode/              VS Code-ի առաջարկվող ընդլայնումներ
```

Մոդուլները իրար շրջանաձև չեն ներմուծում։ Երբ ցածր մակարդակի մոդուլին պետք է բարձր մակարդակի
ֆունկցիա, այն ստանում է ctx-ով. `epubReader(file, name, { goTo, status })`, `initFullscreen({ goTo })`,
`initLibrary({ openFile })`, `initWordPick({ show, hide })` (կանչվում են `main.js`-ում)։

## Թարգմանության մասին

Բառի վրա սեղմելիս `show()`-ը կանչում է `google()` ֆունկցիան, որը թարգմանությունը վերցնում է Google Translate-ից
(`translate.googleapis.com`, առանց API բանալու) և ցույց է տալիս հենց ծրագրի պատուհանում՝ թարգմանություն,
խոսքի մաս, բառարանային ձև, այլ իմաստներ։ Պետք է ինտերնետ։

- Սա Google-ի պաշտոնական API-ն չէ. եթե շատ հարցումներ ուղարկես, Google-ը կարող է ժամանակավորապես արգելափակել (429)։
  Այդ դեպքում ծրագիրը կասի «Չհաջողվեց թարգմանել», իսկ «Google Translate» կոճակը միշտ աշխատում է։
- Եթե էջը բացված է որպես Claude artifact, և Google-ը չի պատասխանում, օգտագործվում է `claudeTr()`-ը։
- Պաշտոնական տարբերակի համար (Google Cloud Translation, DeepL) API բանալին պահիր քո սերվերում, ոչ թե `js/` ֆայլերում։

## Անվտանգություն

Ծրագիրը սերվեր չունի. հիմնական վտանգը վնասակար EPUB/PDF/TXT ֆայլն է, որը օգտատերը բացում է։

- **Content-Security-Policy** (`<meta>`՝ `index.html`-ում, որովհետև GitHub Pages-ը header-ներ չի թույլատրում).
  script-ներ միայն մեր origin-ից (`'self'`), inline script և event handler չեն աշխատում, ցանցային հարցումներ՝
  միայն `translate.googleapis.com`, նկարներ/տառատեսակներ՝ մերը և `data:`/`blob:`, `base-uri 'none'`,
  `object-src`/`frame-src 'none'`։
- **Երրորդ կողմի script չկա.** JSZip-ը և pdf.js-ը `vendor/`-ում են (JSZip-ը՝ SRI `integrity`-ով)։
- **EPUB-ի մաքրում allow-list-ով** (`epub-sanitize.js`). թողնվում են միայն բովանդակության տարրերը (տեքստ, վերնագրեր,
  ցուցակներ, աղյուսակներ, նկարներ, figure, հղումներ, կոդ, ruby, պարզ SVG և MathML) և անվտանգ ատրիբուտները։
  Հղումներ՝ միայն գրքի ներքին ճանապարհներ կամ `<a>`-ի համար http/https։ `style=""`-ից ջնջվում են
  `position:fixed/sticky`-ն և արտաքին `url()`-ները։ Գրքի էջը (`contain: paint`) չի կարող ծածկել ծրագրի ինտերֆեյսը։
- **Գրքի CSS** (`epub-css.js`). ջնջվում են selector-ները, որոնք կարող են նշել էջից դուրս տարրեր (`body ~ #pop`,
  `:has(#…)` ծրագրի id-ներով), արտաքին `url()`-ները և `@font-face`-ը արտաքին հասցեով, գրքի տառատեսակների
  անունները ստանում են `bk-` նախածանց։
- **PDF** բովանդակության հղումները բացվում են միայն http/https-ի դեպքում՝ `noopener,noreferrer`-ով։
- **Zip-ռումբեր.** EPUB-ը չի բացվում, եթե մեկ ֆայլը 50 ՄԲ-ից մեծ է կամ բոլորը միասին՝ 300 ՄԲ-ից։
- `test-books/evil.epub`-ը պարունակում է այս բոլոր հարձակումները. բացիր այն և համոզվիր, որ ոչինչ չի աշխատում,
  արտաքինից ոչինչ չի բեռնվում, և ինտերֆեյսը չի փոխվում։

## Արագություն և թարմացում

- **Service worker** (`sw.js`). CSS-ը, JS-ը, տառատեսակները, `vendor/`-ը և պատկերակները՝ cache-first,
  `index.html`-ը՝ network-first (3 վ-ից ավելի սպասելու դեպքում՝ քեշից)։ pdf.js-ը և JSZip-ը քեշավորվում են
  առաջին օգտագործման ժամանակ, որ PDF չբացողը 1.7 ՄԲ չներբեռնի։ Google Translate-ի պատասխանները SW-ն չի քեշավորում։
- **Նոր տարբերակ հրապարակելիս** փոխիր `CACHE_VERSION`-ը `sw.js`-ում **և** `<meta name="app-version">`-ը
  `index.html`-ում (նույն արժեքով)։ Հին քեշերը ջնջվում են նոր SW-ի ակտիվացման ժամանակ։
- Գիրքը ցույց է տրվում անմիջապես, գրադարանում պահվում է հետո։ Ձևաչափերի մոդուլները, JSZip-ը և pdf.js-ը
  բեռնվում են միայն անհրաժեշտության դեպքում։
- PDF. հեռախոսում պիքսելների խտությունը՝ առավելագույնը 2x, էջերի մանրապատկերները՝ 1.5x, հաջորդ էջը
  նախապես նկարվում է ֆոնում։ EPUB-ի նկարներն ու տառատեսակները՝ `blob:` URL-ներով։
- Գիշերային ռեժիմ. EPUB/TXT-ում գույների փոփոխականներ (filter-ը միայն PDF-ի և գծագրերի համար)։
  Հեռախոսում վահանակների `backdrop-filter`-ը (blur) փոխարինված է կիսաթափանցիկ ֆոնով։

## Թեստեր

Ավտոմատ end-to-end թեստեր [Playwright](https://playwright.dev)-ով (`tests/`)։ Ծրագիրը ինքը մնում է առանց build-ի.
`package.json`-ը և `node_modules/`-ը պետք են միայն թեստերի համար։

```bash
npm install                      # @playwright/test և http-server (մեկ անգամ)
npx playwright install chromium  # թեստերի բրաուզերը (մեկ անգամ)
npm test                         # բոլոր թեստերը՝ desktop Chrome և հեռախոս (Pixel 7, touch)
npm run test:ui                  # նույնը՝ Playwright-ի պատուհանում, քայլ առ քայլ
```

- Թեստերից առաջ ավտոմատ բացվում է սերվեր `http://127.0.0.1:4173`-ում (`playwright.config.js`)։
- Ինտերնետ պետք չէ. Google Translate-ի հարցումներին պատասխանում է կեղծ թարգմանություն («ՓՈՐՁ»), իսկ մնացած
  արտաքին հասցեները արգելված են։ Service worker-ը թեստերում անջատված է։
- Թեստային գրքերը՝ `test-books/` (PDF, EPUB, `evil.epub`) և `tests/fixtures/book.txt`։
- Ձախողման դեպքում screenshot-ը և trace-ը պահվում են `test-results/`-ում, հաշվետվությունը՝ `playwright-report/`-ում
  (`npx playwright show-report`)։

## Գաղափարներ բարելավման համար

- Որոնում գրքում
- PDF-ի անընդհատ ոլորում (բոլոր էջերը իրար տակ, lazy rendering-ով)
- Սկանավորված PDF-ների համար OCR (օրինակ՝ Tesseract.js)
- Էջանիշեր և նշումներ

## Գրադարաններ

Գրադարանները պահված են `vendor/`-ում (նույն տարբերակները, որ առաջ բեռնվում էին CDN-ից).

- [JSZip 3.10.1](https://stuk.github.io/jszip/) — EPUB (zip) բացելու համար. `vendor/jszip/jszip.min.js`
  (cdnjs-ի ֆայլը, SHA-512-ը համընկնում է `js/formats/epub.js`-ի `integrity`-ի հետ, բեռնվում է միայն EPUB բացելիս)
- [pdf.js 6.2.108](https://mozilla.github.io/pdf.js/) — PDF-ի համար (`pdfjs-dist` modern `build/`, բեռնվում է միայն PDF բացելիս).
  `vendor/pdfjs/pdf.min.mjs` և `vendor/pdfjs/pdf.worker.min.mjs`

Թարմացնելիս փոխարինիր ֆայլերը նույն անուններով, JSZip-ի համար թարմացրու `integrity`-ն `epub.js`-ում,
և փոխիր `CACHE_VERSION`-ը (տե՛ս վերևում)։ Տառատեսակները՝ [Google Fonts](https://fonts.google.com)-ից (OFL-1.1)։
