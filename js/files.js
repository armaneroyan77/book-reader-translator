import { $, esc, bookEl, status, bar } from "./utils.js";
import { state } from "./state.js";
import { open, goTo, savePos } from "./reader.js";
import { libSave } from "./library.js";
// ձևաչափերի մոդուլները բեռնվում են միայն այդ տեսակի ֆայլը բացելիս (import()), ոչ թե ծրագրի մեկնարկին

// գրքի ձևաչափերը reader.js-ը չեն ներմուծում. ստանում են անհրաժեշտը այս ctx-ով
const ctx = { goTo, status };

/* ---------- open files ---------- */
export const fileKey = (f) => "f:" + f.name + ":" + f.size + ":" + (f.lastModified || 0);
export async function openFile(f, fromLib) {
  if (!f) return;
  const name = f.name.replace(/\.[^.]+$/, "");
  const key = fileKey(f);
  status("Բացում եմ …");
  bar(0.15);
  try {
    let r;
    if (/\.epub$/i.test(f.name)) r = await (await import("./formats/epub.js")).epubReader(f, name, ctx);
    else if (/\.pdf$/i.test(f.name) || f.type === "application/pdf")
      r = await (await import("./formats/pdf.js")).pdfReader(f, name, ctx);
    else {
      const { readTxt, txtReader } = await import("./formats/txt.js");
      r = txtReader(name, f.name, await readTxt(f));
    }
    if (fromLib && fromLib.pos) r.libPos = fromLib.pos;
    // գիրքը ցույց ենք տալիս անմիջապես, իսկ գրադարանում պահում ենք հետո (մեծ ֆայլը IndexedDB-ում գրելը դանդաղ է)
    await open(r, key);
    status(state.R.n + " " + (state.R.unit === "Էջ" ? "էջ" : "գլուխ"));
    libSave(f, key, r, fromLib).then((ok) => {
      r.inLib = ok;
      if (ok && state.R === r) savePos(true); // դիրքը, որ փոխվել է պահելու ընթացքում
    });
  } catch (err) {
    console.error(err);
    status("");
    alertBox((err && err.msg) || "Ֆայլը չհաջողվեց բացել։ Ստուգիր, որ այն պաշտպանված (DRM) չէ։");
  }
  bar(null);
}
export function alertBox(t) {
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
