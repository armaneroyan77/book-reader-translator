{
  /* Ծրագրի տարրերը պահում ենք մեկ անգամ՝ սկզբում, երբ գիրքը դեռ բացված չէ։
     Այդպես գրքի ներսում id="toc" և նման id-ներ չեն կարող «գողանալ» ծրագրի տարրերը։ */
  const appEls = {};
  document.querySelectorAll("[id]").forEach((el) => (appEls[el.id] = el));
  const $ = (id) => appEls[id] || null;
  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem(k);
        return v ? JSON.parse(v) : d;
      } catch (e) {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch (e) {}
    },
  };
  const bookEl = $("book");
  const status = (t) => ($("status").textContent = t || "");
  const bar = (v) => ($("bar").style.width = v == null ? "0" : v * 100 + "%");

  /* ---------- reader core: R = {title, src, n, unit, show(i,frag), toc, flow} ---------- */
  let R = null,
    cur = 0,
    job = 0;
  const FMIN = 12,
    FMAX = 44,
    ZMIN = 0.4,
    ZMAX = 4;
  let fs = store.get("bt-fs", 18),
    zoom = store.get("bt-zoom", 1);
  document.documentElement.style.setProperty("--fs", fs + "px");
  async function open(r, key) {
    if (R && R !== r && R.dispose) {
      try {
        R.dispose(); // նախորդ գրքի blob URL-ները և PDF-ը ազատում ենք
      } catch (e) {}
    }
    R = r;
    r.key = key || "";
    $("lib").hidden = r.key !== "sample";
    $("bTitle").textContent = r.title;
    $("bSrc").textContent = r.src;
    $("unit").textContent = r.unit;
    $("tocBtn").disabled = !(r.toc && r.toc.length);
    bookEl.className = "book" + (r.flow ? " flow" : "") + (night ? " night" : "");
    buildSide();
    // դիրքը՝ ըստ ֆայլի (անուն + չափ + փոփոխման ժամանակ), ոչ ըստ վերնագրի
    let pos = r.key ? store.get("bt-at:" + r.key, null) : null;
    if (!pos && r.key) {
      const old = store.get("bt-pos:" + r.title, null); // հին ձևաչափը (միայն գլուխ)
      if (typeof old === "number") pos = { i: old, f: 0 };
    }
    if (!pos && r.libPos) pos = r.libPos;
    const i = pos && pos.i < r.n ? pos.i : 0;
    await goTo(i, null, false, pos && pos.f > 0 ? () => setFrac(pos.f, true) : null);
    if (r.key === "sample") renderLib();
  }
  /* գրքում որքան ենք ոլորել (0..1), որ նույն տեղից շարունակենք */
  function getFrac() {
    const r = bookEl.getBoundingClientRect();
    return r.height > 0 ? Math.max(0, Math.min(1, -r.top / r.height)) : 0;
  }
  function setFrac(f, again) {
    const r = bookEl.getBoundingClientRect();
    scrollTo({ top: r.top + scrollY + f * r.height });
    // նկարները կարող են ուշ բեռնվել և փոխել բարձրությունը. մեկ անգամ էլ ենք ճշտում
    if (again) setTimeout(() => setFrac(f, false), 350);
  }
  let posT = 0;
  function savePos(now) {
    if (!R || !R.key) return;
    clearTimeout(posT);
    const doSave = () => {
      if (!R || !R.key) return;
      const pos = { i: cur, f: +getFrac().toFixed(4) };
      store.set("bt-at:" + R.key, pos);
      if (R.inLib) libUpdate(R.key, { pos, n: R.n, title: R.title, opened: Date.now() });
    };
    if (now) doSave();
    else posT = setTimeout(doSave, 600);
  }
  addEventListener("scroll", () => savePos(), { passive: true });
  async function goTo(i, frag, atEnd, after) {
    if (!R || i < 0 || i >= R.n) return;
    cur = i;
    hide();
    $("pgIn").value = i + 1;
    $("pgIn").max = R.n;
    $("pgTot").textContent = R.n;
    $("prev").disabled = i === 0;
    $("next").disabled = i >= R.n - 1;
    document.querySelector("#rp i").style.width = (R.n > 1 ? ((i + 1) / R.n) * 100 : 100) + "%";
    markSide();
    const my = ++job;
    try {
      await R.show(i, frag, my);
    } catch (e) {
      console.error(e);
      if (my === job)
        bookEl.innerHTML = '<div class="bk" style="padding:40px">Այս էջը չհաջողվեց ցուցադրել։</div>';
    }
    if (my !== job) return;
    if (frag) return savePos();
    if (after) {
      after();
      return savePos();
    }
    if (atEnd) {
      const end = () => scrollTo({ top: document.documentElement.scrollHeight });
      end();
      requestAnimationFrame(end);
    } else scrollTo({ top: 0 });
    savePos(true);
  }
  $("prev").onclick = () => goTo(cur - 1);
  $("next").onclick = () => goTo(cur + 1);
  $("pgIn").onchange = () => goTo(Math.max(1, Math.min(R.n, +$("pgIn").value || 1)) - 1);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (full && !document.querySelector(".dlg.show") && !pop.classList.contains("show")) setFull(false);
      hide();
      document.querySelectorAll(".dlg.show").forEach((d) => d.classList.remove("show"));
    }
    if (e.target.closest("textarea,input,select")) return;
    if (e.key === "ArrowRight") goTo(cur + 1);
    if (e.key === "ArrowLeft") goTo(cur - 1);
    // Space / PageDown էջի վերջում → հաջորդ էջ, PageUp սկզբում → նախորդ
    if ((e.key === "f" || e.key === "F") && !e.ctrlKey && !e.metaKey && !e.altKey) setFull(!full);
    if ((e.key === " " || e.key === "PageDown") && !e.shiftKey && atBottom() && canTurn(1)) {
      e.preventDefault();
      turn(1);
    }
    if ((e.key === "PageUp" || (e.key === " " && e.shiftKey)) && atTop() && canTurn(-1)) {
      e.preventDefault();
      turn(-1);
    }
  });

  /* ---------- full screen (reading mode) ----------
     Ամբողջ էկրանով ռեժիմ. միայն այստեղ է աշխատում էջի փոխումը ոլորելով։ */
  let full = false;
  function setFull(v) {
    if (v === full) return;
    full = v;
    hide();
    document.body.classList.toggle("full", v);
    $("fullBtn").classList.toggle("on", v);
    $("fullBtn").setAttribute("aria-pressed", v);
    const d = document;
    try {
      if (v && !d.fullscreenElement && d.documentElement.requestFullscreen)
        d.documentElement.requestFullscreen().catch(() => {});
      if (!v && d.fullscreenElement) d.exitFullscreen().catch(() => {});
    } catch (e) {}
    if (typeof resetPull === "function") resetPull();
    if (v) markSide(true);
  }
  $("fullBtn").onclick = () => setFull(!full);
  $("exitFull").onclick = () => setFull(false);
  // եթե բրաուզերի full screen-ից դուրս են գալիս Esc-ով, դուրս ենք գալիս նաև ռեժիմից
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement && full) setFull(false);
  });

  /* ---------- zoom: touchpad pinch, Ctrl + mouse wheel, two-finger touch (full screen mode) ----------
     TXT/EPUB-ում փոխվում է տառի չափը, PDF-ում՝ մասշտաբը։ Մեծանում է կուրսորի/մատների կետի շուրջ։ */
  const zoomTip = document.createElement("div");
  zoomTip.id = "zoomTip";
  document.body.append(zoomTip);
  let zTipT = 0,
    pdfZT = 0,
    pendZoom = null,
    pendAt = null;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function tip(t) {
    zoomTip.textContent = t;
    zoomTip.classList.add("show");
    clearTimeout(zTipT);
    zTipT = setTimeout(() => zoomTip.classList.remove("show"), 900);
  }
  // հիշում է, թե գրքի որ կետն է կուրսորի տակ, որ մեծացնելուց հետո այն նույն տեղում մնա
  function anchor(cx, cy) {
    const r = bookEl.getBoundingClientRect();
    const fy = (cy - r.top) / r.height,
      fx = (cx - r.left + bookEl.scrollLeft) / bookEl.scrollWidth;
    return () => {
      const r2 = bookEl.getBoundingClientRect();
      scrollBy(0, r2.top + fy * r2.height - cy);
      bookEl.scrollLeft = fx * bookEl.scrollWidth - (cx - r2.left);
    };
  }
  function zoomBy(k, cx, cy) {
    if (!R || !isFinite(k) || k === 1) return;
    hide();
    if (R.pdf) {
      const from = pendZoom == null ? zoom : pendZoom;
      const nz = clamp(from * k, ZMIN, ZMAX);
      if (nz === from) return;
      if (pendZoom == null) pendAt = anchor(cx, cy);
      pendZoom = nz;
      // մինչև նոր նկարելը՝ արագ «նախադիտում» CSS-ով
      const pp = bookEl.querySelector(".pp");
      if (pp) {
        const r = pp.getBoundingClientRect(),
          s = parseFloat(pp.dataset.s || 1);
        pp.style.transformOrigin = `${(cx - r.left) / s}px ${(cy - r.top) / s}px`;
        pp.dataset.s = pendZoom / zoom;
        pp.style.transform = `scale(${pendZoom / zoom})`;
      }
      tip(Math.round(pendZoom * 100) + "%");
      clearTimeout(pdfZT);
      pdfZT = setTimeout(applyPdfZoom, 250);
    } else {
      const nfs = clamp(fs * k, FMIN, FMAX);
      if (nfs === fs) return;
      const keep = anchor(cx, cy);
      fs = nfs;
      document.documentElement.style.setProperty("--fs", fs + "px");
      store.set("bt-fs", Math.round(fs * 10) / 10);
      keep();
      tip(Math.round((fs / 18) * 100) + "%");
    }
  }
  function applyPdfZoom() {
    if (pendZoom == null) return;
    const keep = pendAt;
    zoom = +pendZoom.toFixed(3);
    pendZoom = null;
    store.set("bt-zoom", zoom);
    goTo(cur, null, false, keep);
  }
  // touchpad pinch-ը բրաուզերում գալիս է որպես Ctrl + wheel
  addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey || !full || !R || document.querySelector(".dlg.show")) return;
      if (e.target.closest && e.target.closest("#side")) return;
      e.preventDefault(); // թույլ չենք տալիս բրաուզերին մեծացնել ամբողջ էջը
      const dy = e.deltaMode ? e.deltaY * 40 : e.deltaY;
      zoomBy(Math.exp(-clamp(dy, -12, 12) * 0.01), e.clientX, e.clientY);
    },
    { passive: false },
  );
  // երկու մատով touch էկրանի վրա
  let pinchD = 0;
  const tDist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  addEventListener(
    "touchstart",
    (e) => {
      pinchD = full && e.touches.length === 2 ? tDist(e.touches) : 0;
    },
    { passive: true },
  );
  addEventListener(
    "touchmove",
    (e) => {
      if (!pinchD || e.touches.length !== 2) return;
      e.preventDefault();
      const d = tDist(e.touches);
      zoomBy(
        d / pinchD,
        (e.touches[0].clientX + e.touches[1].clientX) / 2,
        (e.touches[0].clientY + e.touches[1].clientY) / 2,
      );
      pinchD = d;
    },
    { passive: false },
  );
  addEventListener("touchend", (e) => {
    if (e.touches.length < 2) pinchD = 0;
  });

  /* ---------- side page list (full screen mode) ----------
     Ձախ կողմում բոլոր էջերը իրար տակ. սեղմիր՝ անցնելու համար։
     PDF-ի համար փոքր նկարներ են (նկարվում են միայն երբ երևում են), մնացածի համար՝ անուն/տեքստ։ */
  const sideList = $("sideList");
  let sideObs = null,
    thumbQ = [],
    thumbBusy = false,
    sideFor = null;
  let sideOpen = store.get("bt-side", innerWidth > 820);
  function setSide(v) {
    sideOpen = v;
    store.set("bt-side", v);
    document.body.classList.toggle("side", v);
    $("sideBtn").classList.toggle("on", v);
    $("sideBtn").setAttribute("aria-pressed", v);
    if (v) markSide(true);
  }
  $("sideBtn").onclick = () => setSide(!sideOpen);
  setSide(sideOpen);
  function buildSide() {
    if (!R || sideFor === R) return;
    sideFor = R;
    thumbQ = [];
    if (sideObs) sideObs.disconnect();
    const labels = {};
    (function walk(a) {
      (a || []).forEach((x) => {
        if (x.i >= 0 && !(x.i in labels)) labels[x.i] = x.t;
        walk(x.kids);
      });
    })(R.toc);
    $("sideN").textContent = R.n;
    let h = "";
    for (let i = 0; i < R.n; i++) {
      let inner = "";
      if (!R.thumb) {
        const t = labels[i] || "";
        const body = R.label ? R.label(i) : "";
        inner = `<div class="tx">${t ? `<b>${esc(t)}</b>` : ""}${body ? esc(body) : t ? "" : `<i>${esc(R.unit)} ${i + 1}</i>`}</div>`;
      }
      h += `<button class="sp" data-i="${i}" title="${esc(R.unit)} ${i + 1}"><div class="th${R.thumb ? " pdf" : ""}">${inner}</div><span>${i + 1}</span></button>`;
    }
    sideList.innerHTML = h;
    if (R.thumb) {
      const my = R;
      sideObs = new IntersectionObserver(
        (es) =>
          es.forEach((e) => {
            if (!e.isIntersecting) return;
            sideObs.unobserve(e.target);
            thumbQ.push([my, e.target]);
            pumpThumbs();
          }),
        { root: sideList, rootMargin: "400px 0px" },
      );
      sideList.querySelectorAll(".th").forEach((t) => sideObs.observe(t));
    }
    markSide(true);
  }
  async function pumpThumbs() {
    if (thumbBusy) return;
    thumbBusy = true;
    while (thumbQ.length) {
      const [r, el] = thumbQ.shift();
      if (r !== R) continue;
      try {
        const cv = await r.thumb(+el.parentElement.dataset.i, 150);
        if (r === R) el.replaceChildren(cv);
      } catch (e) {}
    }
    thumbBusy = false;
  }
  function markSide(center) {
    const old = sideList.querySelector(".sp.cur");
    if (old) old.classList.remove("cur");
    const b = sideList.querySelector(`.sp[data-i="${cur}"]`);
    if (!b) return;
    b.classList.add("cur");
    if (!full || !sideOpen) return;
    const lr = sideList.getBoundingClientRect(),
      br = b.getBoundingClientRect();
    if (center || br.top < lr.top || br.bottom > lr.bottom)
      sideList.scrollTop += br.top - lr.top - (lr.height - br.height) / 2;
  }
  sideList.onclick = (e) => {
    const b = e.target.closest(".sp");
    if (!b) return;
    goTo(+b.dataset.i);
    if (innerWidth <= 820) setSide(false);
  };

  /* ---------- page turning by scrolling ----------
     Էջի վերջում շարունակում ես ոլորել ներքև → հաջորդ էջ.
     Էջի սկզբում ոլորում ես վերև → նախորդ էջ (բացվում է նրա վերջից)։ */
  const PULL = 260; // որքան պետք է «ավել» ոլորել (px)
  const turnEl = document.createElement("div");
  turnEl.id = "turn";
  turnEl.innerHTML = '<svg><use href="#i-right" /></svg><span></span><i></i>';
  document.body.append(turnEl);
  let pull = 0,
    pullTimer = 0,
    coolUntil = 0;
  const atBottom = () => scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
  const atTop = () => scrollY <= 4;
  const busy = () =>
    !R ||
    !full || document.querySelector(".dlg.show") || $("drop").classList.contains("show");
  const canTurn = (d) => !busy() && cur + d >= 0 && cur + d < R.n && Date.now() > coolUntil;
  function showPull() {
    const d = Math.sign(pull),
      k = Math.min(1, Math.abs(pull) / PULL);
    if (!d || !k) {
      turnEl.className = "";
      return;
    }
    turnEl.className = "show " + (d > 0 ? "down" : "up") + (k >= 1 ? " ready" : "");
    turnEl.querySelector("span").textContent =
      (d > 0 ? "Հաջորդ " : "Նախորդ ") + R.unit.toLowerCase() + " · " + (cur + d + 1) + " / " + R.n;
    turnEl.querySelector("i").style.width = k * 100 + "%";
  }
  function resetPull() {
    pull = 0;
    showPull();
  }
  function turn(d) {
    coolUntil = Date.now() + 700; // touchpad-ի իներցիան չշրջի ևս մեկ էջ
    resetPull();
    goTo(cur + d, null, d < 0);
  }
  function addPull(dy) {
    const d = Math.sign(dy);
    if (!d || !canTurn(d) || !(d > 0 ? atBottom() : atTop())) return resetPull();
    if (Math.sign(pull) !== d) pull = 0;
    pull += dy;
    showPull();
    if (Math.abs(pull) >= PULL) turn(d);
  }
  addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (e.target.closest && e.target.closest("#pop, .dlg, pre, table, textarea, #side")) return;
      const dy = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY;
      addPull(dy);
      clearTimeout(pullTimer);
      pullTimer = setTimeout(resetPull, 450);
    },
    { passive: true },
  );
  let ty = null;
  addEventListener(
    "touchstart",
    (e) => {
      ty = e.touches.length === 1 && !e.target.closest("#pop, .dlg, #side") ? e.touches[0].clientY : null;
      pull = 0;
    },
    { passive: true },
  );
  addEventListener(
    "touchmove",
    (e) => {
      if (ty == null) return;
      const y = e.touches[0].clientY,
        dy = (ty - y) * 2.2;
      ty = y;
      addPull(dy);
    },
    { passive: true },
  );
  addEventListener("touchend", () => {
    ty = null;
    resetPull();
  });
  addEventListener("scroll", () => {
    if (pull && !(pull > 0 ? atBottom() : atTop())) resetPull();
  }, { passive: true });

  /* size / night */
  $("smaller").onclick = () => resize(-1);
  $("bigger").onclick = () => resize(1);
  function resize(d) {
    if (R && R.pdf) {
      zoom = Math.max(ZMIN, Math.min(ZMAX, +(zoom + d * 0.15).toFixed(2)));
      store.set("bt-zoom", zoom);
      goTo(cur);
    } else {
      fs = Math.max(FMIN, Math.min(FMAX, Math.round(fs) + d));
      document.documentElement.style.setProperty("--fs", fs + "px");
      store.set("bt-fs", fs);
      hide();
    }
  }
  let night = store.get("bt-night", false);
  function setNight(v) {
    night = v;
    store.set("bt-night", v);
    bookEl.classList.toggle("night", v);
    $("nightBtn").classList.toggle("on", v);
    $("nightBtn").setAttribute("aria-pressed", v);
    document.documentElement.dataset.theme = v ? "dark" : "light";
    const tc = document.querySelector('meta[name="theme-color"]');
    if (tc) tc.content = v ? "#14110d" : "#efe8dc"; // հեռախոսի բրաուզերի վերևի գոտու գույնը
  }
  $("nightBtn").onclick = () => setNight(!night);
  setNight(night);

  /* ---------- mobile menu ----------
     Հեռախոսում գործիքները (.tools) բացվում են ներքևից դուրս եկող պանելում «⋯» կոճակով */
  function setMenu(v) {
    document.body.classList.toggle("menu", v);
    $("moreBtn").setAttribute("aria-expanded", v);
  }
  $("moreBtn").onclick = () => setMenu(!document.body.classList.contains("menu"));
  $("menuX").onclick = $("menuBg").onclick = () => setMenu(false);
  ["pasteBtn", "tocBtn", "fullBtn"].forEach((id) => $(id).addEventListener("click", () => setMenu(false)));
  $("file").addEventListener("change", () => setMenu(false));
  $("mWords").onclick = () => $("listBtn").click();
  document.addEventListener("keydown", (e) => e.key === "Escape" && setMenu(false));

  /* ---------- dialogs ---------- */
  const openDlg = (id) => $(id).classList.add("show");
  document
    .querySelectorAll("[data-close]")
    .forEach((b) => (b.onclick = () => b.closest(".dlg").classList.remove("show")));
  document.querySelectorAll(".dlg").forEach(
    (d) =>
      (d.onclick = (e) => {
        if (e.target === d) d.classList.remove("show");
      }),
  );
  $("pasteBtn").onclick = () => {
    openDlg("pasteDlg");
    $("pasteTa").focus();
  };
  $("pasteOk").onclick = () => {
    const t = $("pasteTa").value;
    if (!t.trim()) return;
    $("pasteDlg").classList.remove("show");
    open(txtReader(t.trim().split("\n")[0].slice(0, 60), "Տեղադրված տեքստ", t), "t:" + hash(t));
  };
  $("tocBtn").onclick = () => {
    const walk = (items) =>
      items
        .map(
          (it, k) =>
            `<li><button data-k="${it._k}">${esc(it.t || "—")}</button>${it.kids && it.kids.length ? "<ul>" + walk(it.kids) + "</ul>" : ""}</li>`,
        )
        .join("");
    let k = 0;
    const flat = [];
    (function num(a) {
      a.forEach((x) => {
        x._k = k++;
        flat.push(x);
        if (x.kids) num(x.kids);
      });
    })(R.toc);
    $("toc").innerHTML = walk(R.toc);
    $("toc").onclick = (e) => {
      const b = e.target.closest("button[data-k]");
      if (!b) return;
      $("tocDlg").classList.remove("show");
      flat[+b.dataset.k].go();
    };
    openDlg("tocDlg");
  };

  /* ---------- open files ---------- */
  // կարճ հեշ (FNV-1a)՝ տեղադրված տեքստի դիրքը հիշելու համար
  function hash(t) {
    let h = 0x811c9dc5;
    for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x01000193);
    return (h >>> 0).toString(36) + t.length.toString(36);
  }
  const fileKey = (f) => "f:" + f.name + ":" + f.size + ":" + (f.lastModified || 0);
  async function openFile(f, fromLib) {
    if (!f) return;
    const name = f.name.replace(/\.[^.]+$/, "");
    const key = fileKey(f);
    status("Բացում եմ …");
    bar(0.15);
    try {
      let r;
      if (/\.epub$/i.test(f.name)) r = await epubReader(f, name);
      else if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") r = await pdfReader(f, name);
      else r = txtReader(name, f.name, await readTxt(f));
      r.inLib = await libSave(f, key, r, fromLib);
      if (fromLib && fromLib.pos) r.libPos = fromLib.pos;
      await open(r, key);
      status(R.n + " " + (R.unit === "Էջ" ? "էջ" : "գլուխ"));
    } catch (err) {
      console.error(err);
      status("");
      alertBox((err && err.msg) || "Ֆայլը չհաջողվեց բացել։ Ստուգիր, որ այն պաշտպանված (DRM) չէ։");
    }
    bar(null);
  }
  function alertBox(t) {
    open({
      title: "Չհաջողվեց բացել",
      src: "",
      n: 1,
      unit: "Էջ",
      flow: true,
      show: async () => {
        bookEl.innerHTML = '<div class="bk">' + esc(t) + "</div>";
      },
    });
  }
  $("file").onchange = (e) => {
    openFile(e.target.files[0]);
    e.target.value = "";
  };
  let dc = 0;
  addEventListener("dragenter", (e) => {
    e.preventDefault();
    dc++;
    $("drop").classList.add("show");
  });
  addEventListener("dragleave", () => {
    if (--dc <= 0) {
      dc = 0;
      $("drop").classList.remove("show");
    }
  });
  addEventListener("dragover", (e) => e.preventDefault());
  addEventListener("drop", (e) => {
    e.preventDefault();
    dc = 0;
    $("drop").classList.remove("show");
    openFile(e.dataTransfer.files[0]);
  });

  /* ---------- library: opened books in IndexedDB («Վերջին գրքերը») ---------- */
  const LIB_MAX = 30;
  let dbP = null;
  function db() {
    if (!window.indexedDB) return Promise.reject(new Error("no idb"));
    return (dbP ||= new Promise((ok, bad) => {
      const q = indexedDB.open("bt-lib", 1);
      q.onupgradeneeded = () => q.result.createObjectStore("books", { keyPath: "key" });
      q.onsuccess = () => {
        // այլ ներդիր կամ ջնջում է պահանջում բազան. փակում ենք, հաջորդ անգամ նորից կբացենք
        q.result.onversionchange = () => {
          q.result.close();
          dbP = null;
        };
        ok(q.result);
      };
      q.onerror = () => bad(q.error);
      q.onblocked = () => bad(new Error("idb blocked"));
      // որոշ բրաուզերներում (գաղտնի ռեժիմ, file://) IndexedDB-ն կարող է չպատասխանել.
      // գիրքը բացելը դրա պատճառով չպետք է կախվի
      setTimeout(() => bad(new Error("idb timeout")), 3000);
    }).catch((e) => {
      dbP = null;
      throw e;
    }));
  }
  async function tx(mode, fn) {
    const d = await db();
    return new Promise((ok, bad) => {
      const t = d.transaction("books", mode);
      const st = t.objectStore("books");
      let out;
      Promise.resolve(fn(st)).then((v) => (out = v));
      t.oncomplete = () => ok(out);
      t.onerror = () => bad(t.error);
      t.onabort = () => bad(t.error);
      setTimeout(() => bad(new Error("idb tx timeout")), 5000);
    });
  }
  const req = (q) => new Promise((ok, bad) => ((q.onsuccess = () => ok(q.result)), (q.onerror = () => bad(q.error))));
  async function libList() {
    try {
      const all = await tx("readonly", (st) => req(st.getAll()));
      return (all || []).sort((a, b) => b.opened - a.opened);
    } catch (e) {
      return [];
    }
  }
  // պահում ենք ֆայլը (Blob) գրադարանում. վերադարձնում է true, եթե հաջողվեց
  async function libSave(f, key, r, old) {
    try {
      await tx("readwrite", async (st) => {
        const prev = old || (await req(st.get(key)));
        st.put({
          key,
          name: f.name,
          size: f.size,
          lastModified: f.lastModified || 0,
          type: f.type,
          blob: f,
          title: r.title,
          n: r.n,
          unit: r.unit,
          pos: (prev && prev.pos) || null,
          opened: Date.now(),
        });
      });
      const all = await libList();
      if (all.length > LIB_MAX) await tx("readwrite", (st) => all.slice(LIB_MAX).forEach((b) => st.delete(b.key)));
      return true;
    } catch (e) {
      console.warn("library", e); // օր.՝ գաղտնի ռեժիմ կամ տեղը լցված է
      return false;
    }
  }
  async function libUpdate(key, patch) {
    try {
      await tx("readwrite", async (st) => {
        const b = await req(st.get(key));
        if (b) st.put(Object.assign(b, patch));
      });
    } catch (e) {}
  }
  const fmtSize = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + " ՄԲ" : Math.max(1, Math.round(n / 1024)) + " ԿԲ");
  async function renderLib() {
    const list = await libList();
    const el = $("libList");
    $("lib").classList.toggle("empty", !list.length);
    el.innerHTML = list
      .map(
        (b) =>
          `<li><button class="lbk" data-k="${esc(b.key)}"><span class="ext">${esc((b.name.split(".").pop() || "").toUpperCase())}</span><b>${esc(b.title || b.name)}</b><small>${esc(b.name)} · ${fmtSize(b.size)}${b.pos && b.n ? ` · ${esc(b.unit || "Էջ")} ${b.pos.i + 1} / ${b.n}` : ""}</small></button><button class="ib" data-del="${esc(b.key)}" aria-label="Ջնջել" title="Ջնջել գրադարանից"><svg><use href="#i-x" /></svg></button></li>`,
      )
      .join("");
  }
  $("libList").onclick = async (e) => {
    const del = e.target.closest("[data-del]");
    if (del) {
      try {
        await tx("readwrite", (st) => st.delete(del.dataset.del));
      } catch (err) {}
      return renderLib();
    }
    const b = e.target.closest("[data-k]");
    if (!b) return;
    const rec = (await libList()).find((x) => x.key === b.dataset.k);
    if (!rec) return renderLib();
    const f =
      rec.blob instanceof File
        ? rec.blob
        : new File([rec.blob], rec.name, { type: rec.type, lastModified: rec.lastModified });
    openFile(f, rec);
  };

  /* ---------- TXT: kept exactly, line breaks and spacing included ---------- */
  async function readTxt(f) {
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
  function txtReader(title, src, text) {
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

  /* ---------- EPUB: original HTML, CSS, images, links and contents ---------- */
  const MIME = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    svg: "image/svg+xml",
    bmp: "image/bmp",
    ttf: "font/ttf",
    otf: "font/otf",
    woff: "font/woff",
    woff2: "font/woff2",
    css: "text/css",
  };
  const ext = (p) => (p.split(".").pop() || "").toLowerCase();
  const resolve = (from, rel) => {
    try {
      return decodeURIComponent(new URL(rel, "http://x/" + from).pathname.slice(1));
    } catch (e) {
      return rel;
    }
  };
  async function epubReader(f, name) {
    if (!window.JSZip) throw { msg: "EPUB կարդալու գրադարանը չբեռնվեց։ Ստուգիր ինտերնետը։" };
    const zip = await JSZip.loadAsync(f);
    const zf = (p) =>
      zip.file(p) ||
      zip.file(decodeURIComponent(p)) ||
      Object.values(zip.files).find((x) => x.name.toLowerCase() === p.toLowerCase());
    const xml = async (p) => {
      const z = zf(p);
      if (!z) return null;
      return new DOMParser().parseFromString(await z.async("string"), "application/xml");
    };
    const cont = await xml("META-INF/container.xml");
    if (!cont) throw { msg: "Սա ճիշտ EPUB ֆայլ չէ։" };
    const opfPath = cont.querySelector("rootfile").getAttribute("full-path");
    const opf = await xml(opfPath);
    const title = (opf.querySelector("metadata title, title") || {}).textContent || name;
    const man = {};
    opf
      .querySelectorAll("manifest > item")
      .forEach(
        (it) =>
          (man[it.getAttribute("id")] = {
            path: resolve(opfPath, it.getAttribute("href")),
            type: it.getAttribute("media-type") || "",
            props: it.getAttribute("properties") || "",
          }),
      );
    const spine = [...opf.querySelectorAll("spine > itemref")]
      .map((r) => man[r.getAttribute("idref")])
      .filter((x) => x && /html|xml/.test(x.type))
      .map((x) => x.path);
    if (!spine.length) throw { msg: "Գրքում էջեր չգտնվեցին։" };
    const idxOf = (p) => spine.indexOf(p);
    /* contents: EPUB3 nav or EPUB2 ncx */
    let toc = [];
    const navItem = Object.values(man).find((m) => /\bnav\b/.test(m.props));
    const mk = (t, href, base, kids) => {
      const [p, frag] = resolveHref(base, href);
      return { t, kids, i: idxOf(p), go: () => goTo(Math.max(0, idxOf(p)), frag) };
    };
    const resolveHref = (base, href) => {
      const h = href || "";
      const [p, frag] = h.split("#");
      return [p ? resolve(base, p) : base, frag];
    };
    if (navItem) {
      const d = await xml(navItem.path);
      const nav =
        d &&
        ([...d.querySelectorAll("nav")].find((n) =>
          /toc/.test(
            n.getAttribute("epub:type") || n.getAttributeNS("http://www.idpf.org/2007/ops", "type") || "",
          ),
        ) ||
          d.querySelector("nav"));
      const walk = (ol) =>
        ol
          ? [...ol.children]
              .filter((li) => li.localName === "li")
              .map((li) => {
                const a = li.querySelector("a, span");
                return mk(
                  ((a && a.textContent) || "").replace(/\s+/g, " ").trim(),
                  a && a.getAttribute("href"),
                  navItem.path,
                  walk(li.querySelector("ol")),
                );
              })
          : [];
      if (nav) toc = walk(nav.querySelector("ol"));
    }
    if (!toc.length) {
      const ncx = Object.values(man).find((m) => /ncx/.test(m.type));
      if (ncx) {
        const d = await xml(ncx.path);
        const walk = (el) =>
          [...el.children]
            .filter((c) => c.localName === "navPoint")
            .map((np) =>
              mk(
                (np.querySelector("navLabel text") || {}).textContent || "",
                (np.querySelector("content") || { getAttribute: () => "" }).getAttribute("src"),
                ncx.path,
                walk(np),
              ),
            );
        const nm = d && d.querySelector("navMap");
        if (nm) toc = walk(nm);
      }
    }
    /* resources */
    const blobs = {},
      datas = {};
    const blobUrl = async (p) => {
      if (blobs[p]) return blobs[p];
      const z = zf(p);
      if (!z) return "";
      const b = await z.async("uint8array");
      return (blobs[p] = URL.createObjectURL(
        new Blob([b], { type: MIME[ext(p)] || "application/octet-stream" }),
      ));
    };
    const dataUrl = async (p) => {
      if (datas[p]) return datas[p];
      const z = zf(p);
      if (!z) return "";
      return (datas[p] =
        "data:" + (MIME[ext(p)] || "application/octet-stream") + ";base64," + (await z.async("base64")));
    };
    const cssCache = {};
    async function cssFrom(path, text) {
      const urls = [
        ...new Set(
          [...text.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)]
            .map((m) => m[1])
            .filter((u) => !/^(data:|https?:|#)/i.test(u)),
        ),
      ];
      for (const u of urls) {
        const d = await dataUrl(resolve(path, u));
        text = text.split(u).join(d || "about:blank");
      }
      return scopeCss(text);
    }
    const chapters = new Map();
    async function chapter(path) {
      if (chapters.has(path)) return chapters.get(path);
      const z = zf(path);
      if (!z) throw 0;
      const src = await z.async("string");
      let d = new DOMParser().parseFromString(src, "application/xhtml+xml");
      if (d.querySelector("parsererror")) d = new DOMParser().parseFromString(src, "text/html");
      let css = "";
      for (const l of d.querySelectorAll('link[rel~="stylesheet"],link[type="text/css"]')) {
        const p = resolve(path, l.getAttribute("href") || "");
        if (!(p in cssCache)) {
          const cz = zf(p);
          cssCache[p] = cz ? await cssFrom(p, await cz.async("string")) : "";
        }
        css += cssCache[p];
      }
      for (const s of d.querySelectorAll("style")) css += await cssFrom(path, s.textContent);
      const body = d.querySelector("body") || d.documentElement;
      body
        .querySelectorAll(
          "script,iframe,object,embed,form,link,meta,style,audio,video,base,animate,set,animateMotion," +
            "animateTransform,foreignObject,source,track,frame,frameset,noscript,template",
        )
        .forEach((x) => x.remove());
      const XL = "http://www.w3.org/1999/xlink";
      const badUrl = (v) => /^(javascript|vbscript):/i.test(String(v).replace(/[\s\x00-\x1f]+/g, ""));
      const all = [...body.querySelectorAll("*")];
      for (const el of all)
        for (const a of [...el.attributes]) {
          if (/^on/i.test(a.name) || badUrl(a.value) || a.name === "srcset" || a.name === "sizes")
            el.removeAttributeNode(a);
        }
      /* id-ները ստանում են «bk-» նախածանց, որ չբախվեն ծրագրի id-ների հետ (օր.՝ id="toc"),
         և ներքին հղումները (#x, url(#x), aria-*, for) փոխում ենք համապատասխանաբար */
      const P = "bk-";
      const pfxUrl = (v) => v.replace(/url\(\s*(['"]?)#([^'")\s]+)\1\s*\)/g, (m, q, id) => `url(${q}#${P}${id}${q})`);
      for (const el of all) {
        if (el.id) el.id = P + el.id;
        for (const n of ["aria-labelledby", "aria-describedby", "aria-controls", "aria-owns", "for", "headers", "list"])
          if (el.hasAttribute(n))
            el.setAttribute(n, el.getAttribute(n).trim().split(/\s+/).map((x) => P + x).join(" "));
        for (const a of [...el.attributes])
          if (a.name !== "style" && a.value.includes("url(#")) a.value = pfxUrl(a.value);
      }
      for (const el of body.querySelectorAll("use")) {
        const h = el.getAttribute("href") || el.getAttributeNS(XL, "href") || "";
        if (h.startsWith("#")) {
          el.setAttribute("href", "#" + P + h.slice(1));
          if (el.hasAttributeNS(XL, "href")) el.setAttributeNS(XL, "xlink:href", "#" + P + h.slice(1));
        } else {
          el.removeAttribute("href");
          el.removeAttributeNS(XL, "href");
        }
      }
      // style="" ատրիբուտներ. position:fixed → absolute, url(...)՝ zip-ից կամ ջնջել
      for (const el of body.querySelectorAll("[style]")) {
        let st = el.getAttribute("style").replace(/position\s*:\s*fixed/gi, "position:absolute");
        for (const m of [...st.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)]) {
          const u = m[2].trim();
          let to;
          if (u.startsWith("#")) to = `url(#${P}${u.slice(1)})`;
          else if (/^data:image\//i.test(u)) to = m[0];
          else if (/^[a-z][a-z0-9+.-]*:/i.test(u)) to = "none";
          else {
            const d = await dataUrl(resolve(path, u));
            to = d ? `url("${d}")` : "none";
          }
          st = st.split(m[0]).join(to);
        }
        el.setAttribute("style", st);
      }
      for (const img of body.querySelectorAll("img[src]")) {
        const src = img.getAttribute("src");
        // data:image-ը թողնում ենք, արտաքին http(s)-ը չենք բեռնում (ինչպես առաջ), մնացածը՝ zip-ից
        if (!/^data:image\//i.test(src))
          img.setAttribute("src", /^[a-z][a-z0-9+.-]*:/i.test(src) ? "" : await blobUrl(resolve(path, src)));
      }
      for (const im of body.querySelectorAll("image")) {
        const h = im.getAttribute("href") || im.getAttributeNS(XL, "href");
        if (h) {
          const u = await blobUrl(resolve(path, h));
          im.setAttribute("href", u);
          im.setAttributeNS(XL, "xlink:href", u);
        }
      }
      // հղումներ, նաև SVG <a xlink:href>
      for (const a of body.querySelectorAll("a")) {
        const h = a.getAttribute("href") || a.getAttributeNS(XL, "href");
        a.removeAttributeNS(XL, "href");
        if (!h) continue;
        if (/^[a-z][a-z0-9+.-]*:/i.test(h)) {
          if (/^(https?|mailto):/i.test(h)) {
            a.setAttribute("href", h);
            a.setAttribute("target", "_blank");
            a.setAttribute("rel", "noopener");
          } else a.removeAttribute("href");
        } else {
          const [p, frag] = resolveHref(path, h);
          a.setAttribute("data-in", p + "#" + (frag || ""));
          a.setAttribute("href", "#");
        }
      }
      const wrap = document.createElement("div");
      wrap.className = "bk " + (body.getAttribute("class") || "");
      for (const n of [...body.childNodes]) wrap.appendChild(document.importNode(n, true));
      const res = { css, wrap };
      chapters.set(path, res);
      if (chapters.size > 12) chapters.delete(chapters.keys().next().value);
      return res;
    }
    return {
      title: title.trim(),
      src: f.name,
      n: spine.length,
      unit: "Գլուխ",
      flow: true,
      toc,
      dispose: () => {
        Object.values(blobs).forEach((u) => URL.revokeObjectURL(u));
        chapters.clear();
      },
      show: async (i, frag, my) => {
        status("Բեռնում եմ …");
        const c = await chapter(spine[i]);
        if (my !== job) return;
        bookEl.innerHTML = "";
        const st = document.createElement("style");
        st.textContent = c.css;
        bookEl.append(st, c.wrap);
        status("");
        if (frag) {
          const t =
            bookEl.querySelector("#" + CSS.escape("bk-" + frag)) ||
            bookEl.querySelector('[name="' + CSS.escape(frag) + '"]');
          if (t) t.scrollIntoView();
          else scrollTo({ top: 0 });
        }
      },
      link: (h) => {
        const [p, frag] = h.split("#");
        const k = idxOf(p);
        if (k >= 0) goTo(k, frag);
      },
    };
  }
  /* the book's own CSS, limited to the page so it can't break the app */
  function scopeCss(css) {
    css = css.replace(/@import[^;]+;|@charset[^;]+;/gi, "");
    let sh;
    try {
      sh = new CSSStyleSheet();
      sh.replaceSync(css);
    } catch (e) {
      return "";
    }
    const sel = (s) =>
      s
        .split(",")
        .map((x) => {
          x = x
            .trim()
            .replace(/^html\b\s*/i, "")
            .replace(/^:root\b\s*/i, "");
          // գրքի id-ները հիմա «bk-» նախածանցով են
          x = x.replace(/#(-?[_a-zA-Z\u00a0-\uffff][\w\u00a0-\uffff-]*)/g, "#bk-$1");
          if (!x) return ".bk";
          if (/^body\b/i.test(x)) return ".bk" + x.slice(4);
          return ".bk " + x;
        })
        .join(",");
    const walk = (rules) => {
      let o = "";
      for (const r of rules) {
        if (r instanceof CSSStyleRule)
          o +=
            sel(r.selectorText) +
            "{" +
            r.style.cssText
              .replace(/position:\s*fixed/gi, "position:absolute")
              .replace(/url\(\s*(['"]?)#/g, "url($1#bk-") +
            "}";
        else if (r instanceof CSSMediaRule) o += "@media " + r.media.mediaText + "{" + walk(r.cssRules) + "}";
        else if (window.CSSSupportsRule && r instanceof CSSSupportsRule)
          o += "@supports " + r.conditionText + "{" + walk(r.cssRules) + "}";
        else if (r instanceof CSSFontFaceRule) o += r.cssText;
      }
      return o;
    };
    try {
      return walk(sh.cssRules);
    } catch (e) {
      return "";
    }
  }

  /* ---------- PDF: the real page picture + invisible text layer for clicking ---------- */
  async function pdfLib() {
    if (window.__pdf) return window.__pdf;
    const B = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.2.108/legacy/build/";
    const lib = await import(B + "pdf.min.mjs");
    const W = B + "pdf.worker.min.mjs";
    /* PDF-ը վերլուծվում է առանձին worker-ում, որ մեծ PDF-ի ժամանակ էջը չսառչի։
       CDN-ից worker ուղղակի չի կարելի ստեղծել (այլ origin), դրա համար Blob URL ենք
       ստեղծում, որը ներմուծում է CDN-ի ֆայլը։ */
    try {
      const url = URL.createObjectURL(
        new Blob([`import "${W}"; postMessage({ btReady: 1 });`], { type: "text/javascript" }),
      );
      const w = new Worker(url, { type: "module" });
      await new Promise((ok, bad) => {
        const t = setTimeout(() => bad(new Error("worker timeout")), 20000);
        w.addEventListener("error", (e) => (clearTimeout(t), e.preventDefault(), bad(e)), { once: true });
        const onMsg = (e) => {
          if (!e.data || !e.data.btReady) return;
          clearTimeout(t);
          w.removeEventListener("message", onMsg);
          ok();
        };
        w.addEventListener("message", onMsg);
      });
      URL.revokeObjectURL(url);
      lib.GlobalWorkerOptions.workerPort = w;
    } catch (e) {
      // պահեստային տարբերակ. աշխատում է հիմնական thread-ում (ավելի դանդաղ)
      console.warn("pdf.js worker failed, using main thread", e);
      globalThis.pdfjsWorker = await import(W);
      lib.GlobalWorkerOptions.workerSrc = W;
    }
    return (window.__pdf = lib);
  }
  let pdfTask = null;
  async function pdfReader(f, name) {
    status("Բեռնում եմ PDF գրադարանը …");
    let lib;
    try {
      lib = await pdfLib();
    } catch (e) {
      throw { msg: "PDF կարդալու գրադարանը չբեռնվեց։ Ստուգիր ինտերնետը և փորձիր նորից։" };
    }
    const doc = await lib.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false })
      .promise;
    let title = name;
    try {
      const m = await doc.getMetadata();
      const t = m && m.info && m.info.Title;
      if (t && t.trim().length > 2) title = t.trim();
    } catch (e) {}
    const destIdx = async (dest) => {
      if (typeof dest === "string") dest = await doc.getDestination(dest);
      if (!dest) return -1;
      const ref = dest[0];
      return typeof ref === "object" ? await doc.getPageIndex(ref) : ref;
    };
    const goDest = async (dest) => {
      try {
        const k = await destIdx(dest);
        if (k >= 0) goTo(k);
      } catch (e) {}
    };
    let toc = [];
    try {
      const ol = await doc.getOutline();
      const walk = (a) =>
        (a || []).map((o) => ({
          t: o.title,
          kids: walk(o.items),
          go: () => (o.url ? window.open(o.url, "_blank") : goDest(o.dest)),
        }));
      toc = walk(ol);
    } catch (e) {}
    let noText = 0;
    return {
      title,
      src: f.name,
      n: doc.numPages,
      unit: "Էջ",
      flow: false,
      pdf: true,
      toc,
      dispose: () => doc.destroy(),
      goDest,
      thumb: async (i, w) => {
        const page = await doc.getPage(i + 1);
        const base = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: (w / base.width) * 2 });
        const cv = document.createElement("canvas");
        cv.width = Math.floor(vp.width);
        cv.height = Math.floor(vp.height);
        await page.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
        return cv;
      },
      show: async (i, frag, my) => {
        if (pdfTask) {
          try {
            pdfTask.cancel();
          } catch (e) {}
        }
        const page = await doc.getPage(i + 1);
        if (my !== job) return;
        const base = page.getViewport({ scale: 1 });
        const avail = Math.max(280, bookEl.parentElement.clientWidth - 2);
        const scale = (Math.min(avail, 860) / base.width) * zoom;
        const vp = page.getViewport({ scale });
        const pp = document.createElement("div");
        pp.className = "pp";
        pp.style.width = vp.width + "px";
        pp.style.height = vp.height + "px";
        const cv = document.createElement("canvas");
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        cv.width = Math.floor(vp.width * dpr);
        cv.height = Math.floor(vp.height * dpr);
        const tl = document.createElement("div");
        tl.className = "textLayer";
        pp.style.setProperty("--total-scale-factor", scale);
        pp.style.setProperty("--scale-round-x", "1px");
        pp.style.setProperty("--scale-round-y", "1px");
        pp.append(cv, tl);
        bookEl.innerHTML = "";
        bookEl.style.maxWidth = Math.max(vp.width + 2, 300) + "px";
        bookEl.appendChild(pp);
        pdfTask = page.render({
          canvasContext: cv.getContext("2d"),
          viewport: vp,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null,
        });
        try {
          await pdfTask.promise;
        } catch (e) {
          if (e && e.name === "RenderingCancelledException") return;
          throw e;
        }
        if (my !== job) return;
        const tc = await page.getTextContent();
        if (!tc.items.some((t) => t.str && t.str.trim())) {
          status("Այս էջը նկար է, տեքստ չունի (սկանավորված)");
          if (++noText > 3) status("Այս PDF-ը սկանավորված է․ բառերը սեղմելի չեն");
        } else status("");
        await new window.__pdf.TextLayer({ textContentSource: tc, container: tl, viewport: vp }).render();
        try {
          for (const a of await page.getAnnotations()) {
            if (a.subtype !== "Link") continue;
            const [x1, y1] = vp.convertToViewportPoint(a.rect[0], a.rect[1]),
              [x2, y2] = vp.convertToViewportPoint(a.rect[2], a.rect[3]);
            const l = document.createElement("a");
            l.className = "lk";
            Object.assign(l.style, {
              left: Math.min(x1, x2) + "px",
              top: Math.min(y1, y2) + "px",
              width: Math.abs(x2 - x1) + "px",
              height: Math.abs(y2 - y1) + "px",
            });
            if (a.url && /^https?:/i.test(a.url)) {
              l.href = a.url;
              l.target = "_blank";
              l.rel = "noopener";
            } else if (a.dest) {
              l.href = "#";
              l.dataset.dest = JSON.stringify(a.dest);
            } else continue;
            pp.appendChild(l);
          }
        } catch (e) {
          console.warn("links", e);
        }
        page.cleanup();
      },
    };
  }
  /* Հեռախոսում հասցեի տողը թաքնվելիս/երևալիս «resize» է գալիս, բայց լայնությունը չի փոխվում։
     PDF-ը վերանկարում ենք միայն երբ լայնությունն է փոխվել, և պահում ենք ոլորման տեղը։ */
  let rz,
    lastW = innerWidth;
  addEventListener("resize", () => {
    clearTimeout(rz);
    rz = setTimeout(() => {
      if (R && R.pdf && innerWidth !== lastW) {
        lastW = innerWidth;
        const f = getFrac();
        goTo(cur, null, false, () => setFrac(f));
      } else if (curRange) place(curRange);
    }, 250);
  });

  /* ---------- clicking a word ---------- */
  // ՛ ՜ ՞ (U+055B, U+055C, U+055E) և soft hyphen (U+00AD) բառի ներսում են լինում. «ինչո՞ւ»-ն մեկ բառ է
  const LET = /[\p{L}\p{M}\p{N}_'’\u055b\u055c\u055e\u00ad]/u;
  const EDGE = /['’_\u00ad]/; // բառի սկզբում/վերջում սրանք բառի մաս չեն
  function caretAt(x, y) {
    if (document.caretPositionFromPoint) {
      const p = document.caretPositionFromPoint(x, y);
      return p && { node: p.offsetNode, off: p.offset };
    }
    if (document.caretRangeFromPoint) {
      const r = document.caretRangeFromPoint(x, y);
      return r && { node: r.startContainer, off: r.startOffset };
    }
  }
  /* Բառը կարող է բաժանված լինել հարևան տեքստային հանգույցների միջև
     (<span>wo</span><span>rd</span>)։ Շարունակում ենք հարևան հանգույցներով,
     քանի դեռ չենք հանդիպել բացատի, <br>-ի, նկարի կամ բլոկային էլեմենտի։ PDF-ում՝ ոչ։ */
  const inlineEl = (el) =>
    !/^(BR|IMG|svg|HR|INPUT|TEXTAREA|SELECT)$/i.test(el.nodeName) &&
    /^(inline|contents)$/.test(getComputedStyle(el).display);
  const blockOf = (n) => {
    let el = n.parentElement;
    while (el && el !== bookEl && inlineEl(el)) el = el.parentElement;
    return el;
  };
  function extend(node, off, dir) {
    const blk = blockOf(node);
    const tw = document.createTreeWalker(bookEl, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    tw.currentNode = node;
    for (let k = 0; k < 20; k++) {
      const n = dir < 0 ? tw.previousNode() : tw.nextNode();
      if (!n || n === bookEl) break;
      if (n.nodeType === 1) {
        // հետ գնալիս ծնողները նույնպես են հանդիպում. բլոկ ծնողը նշանակում է բառի սահման
        if (!inlineEl(n)) break;
        continue;
      }
      const t = n.data;
      if (!t.length) continue;
      if (blockOf(n) !== blk) break;
      let i = dir < 0 ? t.length : 0;
      if (dir < 0) while (i > 0 && LET.test(t[i - 1])) i--;
      else while (i < t.length && LET.test(t[i])) i++;
      if (dir < 0 ? i === t.length : i === 0) break; // հարևանը բառով չի սկսվում/վերջանում
      node = n;
      off = i;
      if (dir < 0 ? i > 0 : i < t.length) break; // բառը այստեղ ավարտվեց
    }
    return [node, off];
  }
  function wordAt(x, y) {
    const c = caretAt(x, y);
    if (!c || !c.node || c.node.nodeType !== 3 || !bookEl.contains(c.node)) return null;
    const t = c.node.data;
    let s = c.off,
      e = c.off;
    while (s > 0 && LET.test(t[s - 1])) s--;
    while (e < t.length && LET.test(t[e])) e++;
    let sn = c.node,
      en = c.node;
    const pdf = !!c.node.parentElement.closest(".textLayer");
    if (!pdf && s === 0) [sn, s] = extend(c.node, 0, -1);
    if (!pdf && e === t.length) [en, e] = extend(c.node, t.length, 1);
    while (s < sn.data.length && (sn !== en || s < e) && EDGE.test(sn.data[s])) s++;
    while (e > 0 && (sn !== en || e > s) && EDGE.test(en.data[e - 1])) e--;
    const r = document.createRange();
    try {
      r.setStart(sn, s);
      r.setEnd(en, e);
    } catch (err) {
      return null;
    }
    if (r.collapsed || !/\p{L}/u.test(r.toString())) return null;
    const hit = [...r.getClientRects()].some(
      (b) => x >= b.left - 3 && x <= b.right + 3 && y >= b.top - 3 && y <= b.bottom + 3,
    );
    return hit ? r : null;
  }
  // թարգմանում ենք կետի տակի բառը. PDF-ի հղման շերտը (.lk) ժամանակավորապես անջատում ենք
  function translateAt(x, y) {
    bookEl.classList.add("nolk");
    const r = wordAt(x, y);
    bookEl.classList.remove("nolk");
    if (r) show(r.toString(), r, false);
    else hide();
  }
  let lpT = 0,
    lpDone = false;
  bookEl.addEventListener("click", (e) => {
    if (lpDone) {
      // երկար սեղմումով արդեն թարգմանել ենք
      lpDone = false;
      e.preventDefault();
      return;
    }
    const a = e.target.closest("a");
    // Alt + click հղման վրա՝ թարգմանել բառը, ոչ թե անցնել հղումով
    if (a && e.altKey) {
      e.preventDefault();
      translateAt(e.clientX, e.clientY);
      return;
    }
    if (a && a.dataset.in) {
      e.preventDefault();
      R.link && R.link(a.dataset.in);
      return;
    }
    if (a && a.dataset.dest) {
      e.preventDefault();
      R.goDest && R.goDest(JSON.parse(a.dataset.dest));
      return;
    }
    if (a && a.getAttribute("href") && a.getAttribute("href") !== "#") return;
    const sel = getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim() && bookEl.contains(sel.anchorNode)) {
      const r = sel.getRangeAt(0);
      show(r.toString().replace(/\s+/g, " ").trim().slice(0, 300), r.cloneRange(), true);
      return;
    }
    const r = wordAt(e.clientX, e.clientY);
    if (r) show(r.toString(), r, false);
    else hide();
  });
  // հեռախոսում. երկար սեղմում հղման վրա → թարգմանել բառը
  bookEl.addEventListener(
    "touchstart",
    (e) => {
      clearTimeout(lpT);
      lpDone = false;
      const a = e.target.closest("a");
      if (!a || e.touches.length !== 1) return;
      const { clientX: x, clientY: y } = e.touches[0];
      lpT = setTimeout(() => {
        lpDone = true;
        translateAt(x, y);
      }, 550);
    },
    { passive: true },
  );
  bookEl.addEventListener("touchmove", () => clearTimeout(lpT), { passive: true });
  bookEl.addEventListener("touchend", (e) => {
    clearTimeout(lpT);
    if (lpDone) e.preventDefault(); // չբացել հղումը
  });
  bookEl.addEventListener("contextmenu", (e) => {
    if (lpDone && e.target.closest("a")) e.preventDefault();
  });
  /* հեռախոսում նշելը (selection) click չի առաջացնում. լսում ենք selectionchange-ը */
  let lastPtr = "mouse",
    selT = 0,
    selShown = "";
  addEventListener("pointerdown", (e) => (lastPtr = e.pointerType), true);
  document.addEventListener("selectionchange", () => {
    clearTimeout(selT);
    if (lastPtr === "mouse") return; // մկնիկի դեպքում click-ն արդեն աշխատում է
    selT = setTimeout(() => {
      const sel = getSelection();
      if (!sel || sel.isCollapsed || !sel.rangeCount) return (selShown = "");
      const text = sel.toString().replace(/\s+/g, " ").trim().slice(0, 300);
      if (!text || text === selShown || !bookEl.contains(sel.anchorNode) || !bookEl.contains(sel.focusNode)) return;
      selShown = text;
      const r = sel.getRangeAt(0).cloneRange();
      show(text, r, !/^\S+$/.test(text));
    }, 400);
  });

  function ctxOf(r) {
    const n = r.startContainer;
    const el = n.parentElement;
    const blk =
      el.closest("p,li,pre,td,th,h1,h2,h3,h4,h5,h6,blockquote,figcaption,dd,dt,.textLayer,.txt") || el;
    const pre = document.createRange();
    pre.setStart(blk, 0);
    pre.setEnd(n, r.startOffset);
    let full = blk.textContent,
      i = pre.toString().length;
    if (blk.matches("pre")) {
      const s = full.lastIndexOf("\n", i - 1) + 1,
        e = full.indexOf("\n", i);
      return {
        code: true,
        ctx: full
          .slice(s, e < 0 ? undefined : e)
          .trim()
          .slice(0, 300),
      };
    }
    const left = full.slice(Math.max(0, i - 300), i),
      right = full.slice(i, i + 300);
    const ls = left.search(/[^.!?։]*$/),
      re = right.search(/[.!?։]/);
    return {
      code: !!el.closest("code,kbd,samp,tt"),
      ctx: (left.slice(ls) + (re < 0 ? right : right.slice(0, re + 1))).replace(/\s+/g, " ").trim(),
    };
  }

  /* ---------- translation slip ---------- */
  let sample = null,
    ctrl = null,
    curRange = null,
    curWord = null;
  try {
    window.claude &&
      window.claude.use &&
      window.claude
        .use("sample")
        .then((s) => (sample = s))
        .catch(() => {});
  } catch (e) {}
  const gCode = { Armenian: "hy", Russian: "ru", English: "en", French: "fr", German: "de", Spanish: "es" };
  const langSel = $("lang");
  langSel.value = store.get("bt-lang", "Armenian");
  langSel.onchange = () => {
    store.set("bt-lang", langSel.value);
    hide();
  };
  const cache = {},
    pop = $("pop"),
    hl = $("hl");
  function hide() {
    pop.classList.remove("show");
    hl.style.display = "none";
    curRange = null;
    if (ctrl) ctrl.abort();
  }
  $("popX").onclick = hide;
  function place(r) {
    const rs = [...r.getClientRects()];
    if (!rs.length) return;
    const a = rs[0],
      b = rs[rs.length - 1];
    // բառը կարող է մի քանի span-ից լինել. ընդգծում ենք առաջին տողի բոլոր մասերը
    const right = Math.max(...rs.filter((q) => Math.abs(q.top - a.top) < a.height / 2).map((q) => q.right));
    Object.assign(hl.style, {
      display: "block",
      left: a.left + scrollX + "px",
      top: a.top + scrollY + "px",
      width: right - a.left + "px",
      height: a.height + "px",
    });
    const pw = Math.min(350, innerWidth - 20);
    let x = b.left + scrollX + b.width / 2 - pw / 2;
    x = Math.max(10 + scrollX, Math.min(x, scrollX + innerWidth - pw - 10));
    let y = b.bottom + scrollY + 8;
    if (b.bottom + 240 > innerHeight && a.top > 260)
      y = a.top + scrollY - 8 - Math.min(pop.offsetHeight || 220, 300);
    pop.style.left = x + "px";
    pop.style.top = y + "px";
    // հեռախոսում քարտը ներքևում է. ոլորում ենք, որ բառը չմնա նրա տակ
    if (phone.matches && pop.classList.contains("show")) {
      const lim = innerHeight - pop.offsetHeight - 16;
      if (b.bottom > lim) scrollBy({ top: b.bottom - lim, behavior: "smooth" });
    }
  }
  const phone = matchMedia("(max-width: 600px)");
  const norm = (w) => w.toLowerCase().trim();
  // soft hyphen-ը և ՛ ՜ ՞ նշանները հանում ենք. Google-ը մաքուր բառը ավելի լավ է թարգմանում
  const clean = (t) => t.replace(/[\u00ad\u055b\u055c\u055e]/g, "").replace(/\s+/g, " ").trim();
  // պահված բառ. k՝ փոքրատառ բանալի կրկնությունների համար, w՝ բնօրինակ ձևը ցուցադրելու համար
  const wKey = (x) => x.k || norm(clean(x.w));
  let words = store.get("bt-words", []);
  /* Google-ի թարգմանությունների մշտական քեշ localStorage-ում. բանալին՝ լեզու + բառ
     (Google-ը համատեքստը հաշվի չի առնում), առավելագույնը ~2000 գրառում */
  const TR_MAX = 2000;
  const trGet = (lang, w) => store.get("bt-tr:" + lang + ":" + w, null);
  function trSet(lang, w, res) {
    const k = "bt-tr:" + lang + ":" + w;
    const idx = store.get("bt-tr-idx", []).filter((x) => x !== k);
    idx.push(k);
    while (idx.length > TR_MAX) {
      try {
        localStorage.removeItem(idx.shift());
      } catch (e) {}
    }
    store.set(k, res);
    store.set("bt-tr-idx", idx);
  }
  async function show(text, r, phrase) {
    hide();
    curRange = r;
    const lang = langSel.value;
    const { ctx, code } = ctxOf(r);
    const q = clean(text);
    curWord = { w: text.replace(/\u00ad/g, "").trim(), k: norm(q), tr: "", ctx };
    $("pWord").textContent = curWord.w;
    $("pTr").textContent = "";
    $("pInfo").textContent = "";
    $("pG").href =
      `https://translate.google.com/?sl=auto&tl=${gCode[lang]}&text=${encodeURIComponent(q)}&op=translate`;
    setSaved(words.some((x) => wKey(x) === curWord.k));
    pop.classList.add("show");
    place(r);
    const key = [lang, curWord.k].join("|");
    if (cache[key]) return fill(cache[key]);
    const stored = trGet(lang, curWord.k);
    if (stored) {
      cache[key] = stored;
      return fill(stored);
    }
    $("pTr").innerHTML = '<span class="wait">Թարգմանում եմ…</span>';
    ctrl = new AbortController();
    const mine = r;
    const signal = ctrl.signal;
    let res = null,
      fromGoogle = false;
    try {
      res = await google(q, gCode[lang], signal);
      fromGoogle = true;
    } catch (err) {
      if (err && err.name === "AbortError") return;
      if (sample) {
        try {
          res = await claudeTr(q, ctx, code, lang, phrase, signal);
        } catch (e2) {
          if (e2 && (e2.name === "AbortError" || e2.code === "aborted")) return;
        }
      }
    }
    if (curRange !== mine) return;
    if (!res || !res.translation) {
      $("pTr").textContent = "";
      $("pInfo").textContent = "Չհաջողվեց թարգմանել (ստուգիր ինտերնետը)։ Փորձիր նորից կամ սեղմիր «Google Translate»։";
      return;
    }
    cache[key] = res;
    if (fromGoogle) trSet(lang, curWord.k, res);
    fill(res);
    place(mine);
  }

  /* Google Translate — անվճար վեբ հասցեն (առանց API բանալու) */
  const posHy = {
    noun: "գոյական", verb: "բայ", adjective: "ածական", adverb: "մակբայ", pronoun: "դերանուն",
    preposition: "նախդիր", conjunction: "շաղկապ", interjection: "ձայնարկություն", article: "հոդ",
    abbreviation: "հապավում", phrase: "արտահայտություն", prefix: "նախածանց", suffix: "վերջածանց",
  };
  async function google(text, tl, signal) {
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
  function claudeTr(text, ctx, code, lang, phrase, signal) {
    const what = phrase ? `the phrase "${text}"` : `the word "${text}"`;
    return sample.json(
      `You are the dictionary inside an e-book reader. Translate ${what} as used in this context: "${ctx}".${code ? " The context is source code from a programming book: if it is a keyword, function or identifier, say what it does instead of a literal translation." : ""}
Target language: ${lang}. Reply ONLY with JSON: {"translation":"best translation in ${lang} for this context","base":"${phrase ? "" : "dictionary form of the word in its own language"}","pos":"${phrase ? "" : "part of speech, in " + lang}","meaning":"one short sentence in ${lang} explaining the meaning here","other":"${phrase ? "" : "up to 3 other common translations in " + lang + ", comma separated"}"}`,
      { modelTier: "quick", signal },
    );
  }
  function fill(r) {
    $("pTr").textContent = r.translation || "";
    let h = "";
    const top = [];
    if (r.pos) top.push(`<span class="chip pos">${esc(r.pos)}</span>`);
    if (r.base && norm(r.base) !== curWord.k) top.push(`<span class="chip base">${esc(r.base)}</span>`);
    if (top.length) h += `<div class="row">${top.join("")}</div>`;
    if (r.meaning) h += `<p class="mean">${esc(r.meaning)}</p>`;
    const alts = String(r.other || "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    if (alts.length)
      h += `<span class="lab">Այլ իմաստներ</span><div class="row">${alts.map((x) => `<span class="chip">${esc(x)}</span>`).join("")}</div>`;
    $("pInfo").innerHTML = h;
    curWord.tr = r.translation || "";
    curWord.src = r.src || "";
    // եթե «Պահել»-ը սեղմվել էր մինչև թարգմանության գալը, լրացնում ենք այն հիմա
    const ex = words.find((x) => wKey(x) === curWord.k);
    if (ex && !ex.tr && curWord.tr) {
      ex.tr = curWord.tr;
      store.set("bt-words", words);
    }
  }
  $("pSpeak").onclick = () => {
    if (!curWord || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance($("pWord").textContent);
    if (curWord.src) u.lang = curWord.src;
    speechSynthesis.speak(u);
  };

  /* ---------- saved words ---------- */
  const updCount = () => ($("cnt").textContent = $("cnt2").textContent = words.length);
  function setSaved(v) {
    $("pSave").classList.toggle("on", v);
    $("pSave").querySelector("span").textContent = v ? "Պահված է" : "Պահել";
  }
  $("pSave").onclick = () => {
    if (!curWord) return;
    const ex = words.find((x) => wKey(x) === curWord.k);
    const book = R && R.key !== "sample" ? R.title : "";
    if (ex) {
      if (curWord.tr) ex.tr = curWord.tr;
      ex.lang = langSel.value;
      ex.k = curWord.k;
      if (curWord.ctx) ex.ctx = curWord.ctx;
      if (book) ex.book = book;
    } else
      words.unshift({
        w: curWord.w,
        k: curWord.k,
        tr: curWord.tr,
        lang: langSel.value,
        book,
        ctx: curWord.ctx || "",
      });
    store.set("bt-words", words);
    setSaved(true);
    updCount();
  };
  function renderList() {
    $("wl").innerHTML = words.length
      ? words
          .map(
            (x, i) =>
              `<li><b>${esc(x.w)}${x.book ? `<small>${esc(x.book)}</small>` : ""}</b><span>${esc(x.tr || "—")}</span><button data-i="${i}" aria-label="Ջնջել"><svg><use href="#i-x" /></svg></button>${x.ctx ? `<q>${esc(x.ctx)}</q>` : ""}</li>`,
          )
          .join("")
      : '<li class="empty">Դեռ բառ չես պահել։<br />Սեղմիր բառի վրա և ընտրիր «Պահել»։</li>';
  }
  $("wl").onclick = (e) => {
    const b = e.target.closest("button[data-i]");
    if (!b) return;
    words.splice(+b.dataset.i, 1);
    store.set("bt-words", words);
    renderList();
    updCount();
  };
  $("listBtn").onclick = () => {
    renderList();
    openDlg("listDlg");
  };
  $("copyList").onclick = async () => {
    try {
      await navigator.clipboard.writeText(words.map((x) => x.w + " — " + x.tr).join("\n"));
      $("copyList").querySelector("span").textContent = "Պատճենված է ✓";
    } catch (e) {
      $("copyList").querySelector("span").textContent = "Չհաջողվեց";
    }
  };
  // CSV Anki-ի և Excel-ի համար. UTF-8 BOM-ով, որ Excel-ը հայերենը ճիշտ ցույց տա
  $("exportCsv").onclick = () => {
    const cell = (v) => '"' + String(v || "").replace(/"/g, '""').replace(/[\r\n]+/g, " ") + '"';
    const rows = words.map((x) => [x.w, x.tr, x.ctx, x.book].map(cell).join(";"));
    const blob = new Blob(["\ufeff" + rows.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "im-barery.csv";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  updCount();

  /* ---------- sample book (shows pictures, code and tables kept) ---------- */
  const SAMPLE = [
    `<h1>Chapter 1. Your First Program</h1>
<p>Every programmer remembers the first time a computer did exactly what they asked. In this chapter you will write a tiny program, run it, and understand <em>why</em> it works.</p>
<figure><svg viewBox="0 0 400 150" role="img" aria-label="Code goes in, result comes out"><rect x="10" y="40" width="110" height="70" rx="10" fill="#fde3cd" stroke="#e0762f"/><text x="65" y="80" text-anchor="middle" font-size="16" font-family="monospace">code</text><path d="M128 75h70" stroke="#1e1b16" stroke-width="3" marker-end="url(#ar)"/><rect x="205" y="30" width="80" height="90" rx="8" fill="#1e1b16"/><rect x="215" y="42" width="60" height="40" rx="3" fill="#8fd3a6"/><path d="M290 75h40" stroke="#1e1b16" stroke-width="3" marker-end="url(#ar)"/><text x="365" y="80" text-anchor="middle" font-size="16">result</text><defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z"/></marker></defs></svg><figcaption>Figure 1.1 — A program turns instructions into a result.</figcaption></figure>
<h2>Saying hello</h2>
<p>Open your editor and type the following lines carefully. Spaces at the start of a line matter in Python.</p>
<pre><code>def greet(name):
    message = "Hello, " + name + "!"
    return message

print(greet("Anna"))</code></pre>
<p>When you run it, the computer prints a friendly greeting. The keyword <code>def</code> creates a function, and <code>return</code> sends a value back.</p>
<table><thead><tr><th>Word</th><th>What it does</th></tr></thead><tbody><tr><td><code>def</code></td><td>defines a new function</td></tr><tr><td><code>return</code></td><td>gives back the result</td></tr><tr><td><code>print</code></td><td>shows text on the screen</td></tr></tbody></table>
<p>Try changing the name and running the program again. Small experiments like this are the fastest way to learn.</p>`,
  ];
  const openSample = () =>
    open(
      {
        title: "Օրինակ գիրք",
        src: "փորձնական տեքստ, որ տեսնես ինչպես է աշխատում",
        n: 1,
        unit: "Էջ",
        flow: true,
        show: async () => {
          bookEl.innerHTML = '<div class="bk">' + SAMPLE[0] + "</div>";
        },
      },
      "sample",
    );
  document.querySelector(".brand").onclick = openSample; // լոգոն վերադարձնում է սկզբնական էջ
  openSample();
}
