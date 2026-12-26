// node test/site.js · the API, the spot rule, every section, the small pages, mobile
const { chromium } = require("playwright"); const { srv, M, L } = require("./server"); const crypto = require("crypto");
let ok = 0, bad = 0; const t = (c, n) => { c ? ok++ : (bad++, console.log("FAIL", n)); }; const U = "http://localhost:4491";
const W1 = "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU";
// the spot rule, written again from the docs, to check both copies
function spotRef(a){ const g = require("fs").readFileSync(__dirname + "/../assets/data/earth.bin"); let h = crypto.createHash("sha256").update(a).digest();
  for (let r = 0; r < 64; r++) { const lat = Math.asin(2 * h.readUInt32BE(0) / 2 ** 32 - 1) * 180 / Math.PI, lon = h.readUInt32BE(4) / 2 ** 32 * 360 - 180;
    const c = g[Math.min(359, Math.floor((90 - lat) / .5)) * 720 + Math.min(719, Math.floor((lon + 180) / .5))]; if (c) return { lat, lon, r }; h = crypto.createHash("sha256").update(h).digest(); } }
srv.listen(4491, async () => {
  // ---- API
  const get = async q => { const req = { url: "/api/rain?" + q }, res = { h: {}, setHeader(k, v){ this.h[k] = v; }, end(b){ this.b = b; } }; await require("../api/rain")(req, res); return { s: res.statusCode, j: JSON.parse(res.b), h: res.h }; };
  let r = await get("a=sky"); t(r.s === 200 && r.j.cities.length === 50 && r.j.grid.length === r.j.net.points && r.j.net.points > 100, "api: sky has 50 cities and the land net");
  t(r.j.wetCities === r.j.cities.filter(c => c.mm > 0).length && r.j.net.wet === r.j.grid.filter(g => g[2] > 0).length, "api: wet counts match the rows");
  t(/max-age=900/.test(r.h["vercel-cdn-cache-control"] || ""), "api: sky is cached 15 min at the edge");
  t(M.calls.filter(u => /open-meteo/.test(u)).every(u => (new URL(u).searchParams.get("latitude") || "").split(",").length <= 60), "api: weather asked in chunks of 60");
  r = await get("a=wx&lat=60.39&lon=5.32"); t(r.s === 200 && r.j.next.length === 24 && r.j.lastHour && r.j.lastHour.t <= r.j.now.t && r.j.next[0].t > r.j.now.t && r.j.country === "Norway", "api: one spot · last hour, next 24, country");
  r = await get("a=wx&lat=99&lon=0"); t(r.s === 400, "api: refuses a bad latitude");
  r = await get("a=spot&w=" + W1); const ref = spotRef(W1); t(r.s === 200 && Math.abs(r.j.lat - ref.lat) < 1e-3 && Math.abs(r.j.lon - ref.lon) < 1e-3 && r.j.round === ref.r, "spot: server matches the documented rule");
  r = await get("a=spot&w=hello"); t(r.s === 400, "spot: refuses a non-address");
  let land = 0, rounds = 0; for (let i = 0; i < 300; i++) { const s = L.spot("w" + i); if (s && L.cell(s.lat, s.lon)) land++; rounds += s.round; } t(land === 300 && rounds / 300 > 1, "spot: 300 wallets, all on land, sea gets rehashed");
  t(JSON.stringify(L.spot(W1)) === JSON.stringify(L.spot(W1)), "spot: same wallet, same spot");
  r = await get("a=coin"); t(r.j.live === false, "api: coin not live until RAIN_MINT is set");
  r = await get("a=hours"); t(r.j.live === false && r.j.hours.length === 0, "api: ledger empty until Upstash is set");
  r = await get("a=nope"); t(r.s === 400, "api: unknown action");
  L.memo.clear(); M.down.om = true; r = await get("a=wx&lat=1&lon=1"); t(r.s === 502 && /limit/.test(r.j.error), "api: weather down → honest 502"); M.down.om = false; L.memo.clear();

  // ---- the page
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), errs = [];
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const page = async (u, o) => { const p = await ((o && o.ctx) || ctx).newPage(); p.on("pageerror", e => errs.push(u + " " + e.message)); p.on("console", m => { if (m.type() === "error" && !/404|Failed to load/.test(m.text())) errs.push(u + " " + m.text()); }); await p.goto(U + u); await p.waitForTimeout((o && o.w) || 2500); return p; };
  const tx = (p, s) => p.textContent(s); const to = async (p, s, f) => { await p.evaluate(([s, f]) => { const el = document.querySelector(s); scrollTo(0, el.getBoundingClientRect().top + scrollY + (f ? (el.offsetHeight - innerHeight) * f : 0)); }, [s, f]); await p.waitForTimeout(500); };
  let p = await page("/", { w: 1200 }); t(await p.evaluate(() => document.body.classList.contains("intro")), "intro: plays");
  await p.click("#skip"); await p.waitForTimeout(1600); t(await p.evaluate(() => !document.body.classList.contains("intro") && document.getElementById("intro").hidden), "intro: skip");
  await p.reload(); await p.waitForTimeout(1500); t(await p.evaluate(() => !document.documentElement.classList.contains("i")), "intro: once per tab"); await p.close();
  p = await page("/?nointro", { w: 4000 }); const sky = await L.sky();
  t((await tx(p, "#sWet")) === sky.wetCities + " of 50" && (await tx(p, "#sNet")) === sky.net.wet + " of " + sky.net.points && (await tx(p, "#sSol")) === "$59.86" && (await tx(p, "#sOut")) === "—", "hero: live sky, SOL, honest dash");
  const cd = await tx(p, "#cd"); t(/^\d\d:\d\d$/.test(cd) && (await tx(p, "#navCd")) === cd, "hero: countdown to :00 UTC");
  t((await p.$$("#cities .cty")).length === 50 && (await p.$$("#cities .cty.wet")).length === sky.wetCities, "now: 50 cities, wet ones marked");
  const first = await tx(p, "#cities .cty b"); const top = sky.cities.slice().sort((a, b) => b.mm - a.mm)[0]; t(first === top.mm.toFixed(1) + " mm", "now: wettest city first, real mm");
  t(await p.evaluate(() => window.__rain.wet.length > 0 && window.__rain.dots && window.__rain.beams.length > 0), "world: rain and beams from the live sky");
  await to(p, "#spot"); await p.fill("#w", W1); await p.click("#find button"); await p.waitForTimeout(1500);
  const s1 = L.spot(W1); t((await tx(p, "#pPlace")) === s1.country && (await tx(p, "#pRounds")) === String(s1.round + 1), "spot: page finds the same place as the server");
  t((await p.$$("#pBars > div")).length === 24 && /mm|%|—/.test(await tx(p, "#pLast")), "spot: next 24 hours and last hour");
  t((await p.getAttribute("#post", "href")).includes(encodeURIComponent(s1.country)), "spot: post text names the place");
  t(await p.evaluate(() => window.__rain.target === "spot" && !!window.__rain.focus), "spot: globe turns to the spot");
  await to(p, "#hour", .05); await p.waitForTimeout(400); t((await p.getAttribute("#hsteps .step.on", "data-i")) === "0", "hour: step 0"); await to(p, "#hour", .55); await p.waitForTimeout(400); t((await p.getAttribute("#hsteps .step.on", "data-i")) === "3", "hour: step 3");
  await to(p, "#hour", .97); await p.waitForTimeout(400); t((await p.getAttribute("#hsteps .step.on", "data-i")) === "5" && /^\d\d:\d\d$/.test(await tx(p, "#h5b")), "hour: step 5 with the clock");
  t(new RegExp(sky.net.wet + " of").test(await tx(p, "#h2a")), "hour: live sky in the read step");
  await to(p, "#split"); const setR = async (id, v) => p.$eval(id, (e, v) => { e.value = v; e.dispatchEvent(new Event("input")); }, v);
  await setR("#cBag", 6); await setR("#cMm", 5); await setR("#cRest", 8); await setR("#cPot", 2);
  // 1,000,000 × 5 = 5,000,000 · 5e6 / (5e6 + 1e8) = 4.7619% · $100 × that = $4.76
  t(/5,000,000/.test(await tx(p, "#cW")) && (await tx(p, "#cShare")) === "4.76%" && (await tx(p, "#cOut")) === "$4.76", "split: exact math");
  await setR("#cMm", 12); t(/capped/.test(await tx(p, "#cSt")) && (await tx(p, "#cMmC")) === "10.0 mm", "split: 10 mm cap");
  await setR("#cMm", 0); t(/dry/.test(await tx(p, "#cSt")) && (await tx(p, "#cOut")) === "$0.0000", "split: dry hour pays nothing");
  await setR("#cMm", 3); await setR("#cBag", 4.9); t(/under 100,000/.test(await tx(p, "#cSt")), "split: bag under the minimum");
  const dash = []; for (const id of ["#oNow", "#oLast", "#oWet", "#oSum", "#oHold", "#oMcap"]) dash.push(await tx(p, id)); t(dash.every(v => v === "—"), "pot: dashes before launch");
  t(/No hours yet/.test(await tx(p, "#rows")), "ledger: honest empty state");
  await p.keyboard.press("/"); await p.waitForTimeout(200); await p.fill("#tin", "sky"); await p.press("#tin", "Enter"); await p.waitForTimeout(300); t(new RegExp(sky.wetCities + " of 50 cities").test(await tx(p, "#tout")), "terminal: sky");
  await p.fill("#tin", "split 1000000 5 100 100000000"); await p.press("#tin", "Enter"); await p.waitForTimeout(300); t(/4\.762% · \$4\.7619/.test(await tx(p, "#tout")), "terminal: split math");
  await p.fill("#tin", "rules"); await p.press("#tin", "Enter"); await p.waitForTimeout(200); t(/capped at 10 mm/.test(await tx(p, "#tout")), "terminal: rules");
  const body = (await tx(p, "body")).toLowerCase(); t(!/\bdemo\b|\bpreview\b|lorem/.test(body), "copy: no demo or preview words");
  t(/open-meteo\.com/i.test(await tx(p, "footer")), "copy: Open-Meteo attribution in the footer"); await p.close();
  p = await page("/?w=" + W1, { w: 3500 }); t((await tx(p, "#pPlace")) === s1.country && await p.evaluate(() => document.querySelector("#spot").getBoundingClientRect().top < 200), "spot: shared link opens the spot"); await p.close();
  for (const [u, re] of [["/docs", /RAIN\(7\)/], ["/status", /Is everything/], ["/nowhere", /Dry here/]]) { p = await page(u, { w: 1500 }); t(re.test(await tx(p, "body")), "page: " + u); if (u === "/status") { await p.waitForTimeout(2500); t((await p.$$("#st .chk.y")).length === 8, "status: all 8 checks answer"); } await p.close(); }
  const m = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); p = await page("/?nointro", { ctx: m, w: 3500 });
  t(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "mobile: no sideways scroll"); await p.close();
  const rm = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }); p = await page("/", { ctx: rm, w: 1500 }); t(await p.evaluate(() => !document.documentElement.classList.contains("i")), "reduced motion: no intro"); await p.close();
  t(errs.length === 0, "no page errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
  console.log(ok + "/" + (ok + bad) + " passed"); await b.close(); srv.close(); process.exit(bad ? 1 : 0); });
