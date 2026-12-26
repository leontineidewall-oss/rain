// node test/shots.js <url> <prefix> <w> <h> <pos1,pos2,...>   pos = selector@frac or px
const { chromium } = require("playwright"); const { srv } = require("./server");
const [u, pre, w = 1440, h = 900, list = "0"] = process.argv.slice(2);
srv.listen(4490, async () => { const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 }); const errs = []; p.on("pageerror", e => errs.push(e.message)); p.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
  await p.goto("http://localhost:4490" + u); await p.waitForTimeout(2000); let i = 0;
  for (const t of list.split(",")) { await p.evaluate(t => { const n = +t; if (!isNaN(n)) scrollTo(0, n); else { const [s, f] = t.split("@"); const el = document.querySelector(s); scrollTo(0, el.getBoundingClientRect().top + scrollY + (f ? (el.offsetHeight - innerHeight) * +f : 0)); } }, t);
    await p.waitForTimeout(2600); await p.screenshot({ path: pre + (i++) + ".png" }); }
  errs.forEach(e => console.log("ERR", e)); await b.close(); srv.close(); process.exit(0); });
