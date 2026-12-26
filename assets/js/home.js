// rain · the home page: the world, the intro, the live sky, your spot, one hour, the split, the pot, the ledger
import { World } from "./world.js?v=3";
import { Score } from "./sound.js?v=3";
import { $, $$, api, fmt, set, clock, navSolid, toast, reveal, term, tick, earth, spot, sky, wetCode, weight, randomWallet, connect, toTop, B58, CFG, MIN_BAG, CAP_MM, MIN_MM, D } from "./core.js?v=3";

const Q = new URLSearchParams(location.search), reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const low = Q.has("lowfx") || (navigator.hardwareConcurrency || 8) < 4 || innerWidth <= 700;
const W = new World($("#world"), { low, keep: true }); window.__rain = W;
const S = new Score(); const live = { sky: null, you: null, wx: null, hours: null, coin: null, sol: null, tags: [] };
clock(); navSolid(); term.init(); reveal();

const sb = $("#snd"); sb.classList.toggle("off", !S.on);
sb.addEventListener("click", () => { const on = S.toggle(); sb.classList.toggle("off", !on); if (on) { S.wake(); S.bed(); } toast(on ? "sound on" : "sound off"); });
let introOn = false; const wake = () => { if (S.wake() && !introOn) S.bed(); removeEventListener("pointerdown", wake); removeEventListener("keydown", wake); };
addEventListener("pointerdown", wake); addEventListener("keydown", wake);

let raf = 0; const loop = now => { W.frame(now); raf = requestAnimationFrame(loop); };
document.addEventListener("visibilitychange", () => { if (document.hidden) cancelAnimationFrame(raf); else raf = requestAnimationFrame(loop); });

// ---- the Earth, and where 180 wallets would live: the same rule as yours
(async () => { const E = await earth(); W.setEarth(E); const list = []; for (let i = 0; i < 180; i++) { const s = await spot("rain/" + i); if (s) list.push(s); } W.setSpots(list); })();

// ---- intro: first drops, then the pour, then thunder, then the beams
function playIntro(){ const box = $("#intro"), lines = $$("#intro .ln"), dur = 7600; introOn = true; box.hidden = false; document.body.classList.add("intro");
  const cues = [[.04, "first"], [.3, "pour"], [.5, "thunder"], [.76, "pay"]], fired = new Set(); let t0 = null, done = false;
  const finish = () => { if (done) return; done = true; introOn = false; W.intro(null); document.body.classList.remove("intro"); document.documentElement.classList.remove("i"); $("#intro .bk").style.opacity = 0; lines.forEach(l => l.classList.remove("on"));
    setTimeout(() => { box.hidden = true; }, 1400); try { sessionStorage.setItem("rain:intro", "1"); } catch (e) {} if (S.ctx) S.bed(); };
  $("#skip").onclick = finish; $("#tap").onclick = e => { e.stopPropagation(); S.on = true; try { localStorage.setItem("rain:snd", "on"); } catch (x) {} sb.classList.remove("off"); S.wake(); $("#tap").remove(); };
  if (S.ctx) $("#tap").remove();
  const step = now => { if (done) return; if (t0 == null) t0 = now; const t = Math.min(1, (now - t0) / dur); W.intro(t);
    $("#intro .bk").style.opacity = t < .03 ? 1 : Math.max(0, 1 - (t - .03) / .14);
    lines.forEach(l => l.classList.toggle("on", t >= +l.dataset.at && t < +l.dataset.at + .2));
    cues.forEach(([at, n]) => { if (t >= at && !fired.has(n)) { fired.add(n); S.cue(n); } });
    if (t >= 1) return finish(); requestAnimationFrame(step); };
  requestAnimationFrame(step); }

// ---- sections drive the world
const secs = $$("main section[data-s]"), rail = $$("#rail a"), links = $$(".links a"), hEl = $("#hour"), hsteps = $$("#hsteps .step"), hbar = $$("#hbar b");
let cur = "", lastStep = -1;
const prog = el => { const r = el.getBoundingClientRect(); return Math.max(0, Math.min(.9999, -r.top / (r.height - innerHeight))); };
const RAIL = { hood: "rules", end: "faq" };
function onScroll(){ const mid = innerHeight * .5; let s = secs[0]; for (const e of secs) { const r = e.getBoundingClientRect(); if (r.top <= mid && r.bottom > mid) { s = e; break; } }
  let st = s.dataset.s;
  if (s === hEl) { const p = prog(hEl) * 6, i = Math.floor(p), f = p - i; st = "h" + i; hbar.forEach((b, k) => b.style.transform = "scaleX(" + (k < i ? 1 : k === i ? f : 0) + ")");
    if (i !== lastStep) { lastStep = i; hsteps.forEach((e, k) => e.classList.toggle("on", k === i)); S.cue("tick"); if (i === 2) S.cue("pour"); if (i === 4) S.cue("pay"); } }
  if (st === "spot" && !live.you) st = "spot";
  if (st !== cur) { cur = st; document.body.dataset.s = st; W.go(st); W.tagsOn = /^(hero|now|spot|close|h2|h3|h4)$/.test(st); }
  rail.forEach(a => a.classList.toggle("on", a.dataset.for === s.id || a.dataset.for === RAIL[s.id])); links.forEach(a => a.classList.toggle("on", a.getAttribute("href") === "#" + s.id)); }
addEventListener("scroll", onScroll, { passive: true }); addEventListener("resize", onScroll);

// ---- the clock: every :00 UTC is a payout
let lastMin = null;
function countdown(){ const ms = toTop(), m = Math.floor(ms / 6e4), s = Math.floor(ms / 1e3) % 60, t = String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  set("navCd", t); set("cd", t); set("h5b", t); const nx = new Date(Date.now() + ms); set("h0a", nx.toISOString().slice(11, 16) + " UTC");
  if (lastMin != null && m > lastMin + 30) { S.cue("pay"); term.print(":00 UTC · " + (CFG.ca ? "the keeper pays the hour" : "a payout hour, once $RAIN trades")); setTimeout(skyNow, 9e4); } lastMin = m; }
countdown(); setInterval(countdown, 1000);

// ---- the sky, live from Open-Meteo
const W1 = c => c.mm != null && c.mm >= .1;
const cityHtml = c => `<div class="cty${W1(c) ? " wet" : ""}" data-lat="${c.lat}" data-lon="${c.lon}"><span>${c.name}<small>${c.country}</small></span><b>${W1(c) ? fmt.mm(c.mm) : sky(c.code).toLowerCase()}</b><i style="--w:${Math.min(100, (c.mm || 0) / 4 * 100)}%"></i></div>`;
async function skyNow(){ try { const s = await api("sky"); live.sky = s; W.setSky(s);
    const cs = s.cities.slice().sort((a, b) => (b.mm || 0) - (a.mm || 0) || (wetCode(b.code) - wetCode(a.code))); $("#cities").innerHTML = cs.map(cityHtml).join("");
    $$("#cities .cty").forEach(e => e.addEventListener("click", () => { W.focus = { lat: +e.dataset.lat, lon: +e.dataset.lon }; W.drag = 0; W.dragV = 0; W.go("spot"); W.st.you = 0; setTimeout(() => { W.go(cur); }, 4200); S.cue("pin"); }));
    tick($("#nWet"), s.wetCities, v => Math.round(v)); set("nAt", "updated " + fmt.hm(s.at) + " UTC");
    set("sWet", s.wetCities + " of " + s.cities.length); set("sNet", s.net.wet + " of " + s.net.points); set("h2a", s.net.wet + " of " + s.net.points);
    const wet = cs.filter(W1).slice(0, 4); live.tags = wet.map(c => ({ lat: c.lat, lon: c.lon, html: `<b>${c.name}</b><span>${fmt.mm(c.mm)}</span>` })); tagsNow();
    $("#tape").innerHTML = tapeHtml(cs);
    const top = cs[0]; set("h2b", top && W1(top) ? top.name + " · " + fmt.mm(top.mm) : "none right now"); }
  catch (e) { if (!live.sky) $("#cities").innerHTML = '<div class="empty">Open-Meteo isn\'t answering right now. Retrying.</div>'; set("nAt", "can't read the sky · retrying"); } }
skyNow(); setInterval(skyNow, 5 * 6e4);
async function solNow(){ try { const s = await api("sol"); live.sol = s; set("sSol", fmt.usd(s.price)); } catch (e) {} } solNow(); setInterval(solNow, 6e4);

// ---- labels on the globe and the live tape
function tagsNow(){ const y = live.you ? [{ lat: live.you.lat, lon: live.you.lon, you: true, html: `<b>Your spot</b><span>${live.you.country}${live.wx && live.wx.lastHour ? " · " + fmt.mm(live.wx.lastHour.mm) : ""}</span>` }] : []; W.setTags((live.tags || []).concat(y)); }
const tapeHtml = cs => { const wet = cs.filter(W1), dry = cs.length - wet.length;
  const items = wet.map(c => `<span><i></i>${c.name} <b>${fmt.mm(c.mm)}</b></span>`).concat([`<span class="dry">dry in ${dry} of ${cs.length} cities</span>`, `<span class="dry">${live.sky ? live.sky.net.wet + " of " + live.sky.net.points + " land points in rain" : ""}</span>`]);
  const row = items.join(""); return `<div class="tr">${row}${row}</div>`; };

// ---- drag the globe sideways
{ let x0 = null, t0 = 0; const ok = e => e.pointerType === "mouse" && !e.target.closest("a,button,input,label,.glass,.term,.cities,table,details,form,.calc,.rules,.nots");
  addEventListener("pointerdown", e => { if (!ok(e) || !/^(hero|now|close|wide)$/.test(cur)) return; x0 = e.clientX; t0 = performance.now(); W.dragging = true; document.body.classList.add("grab"); });
  addEventListener("pointermove", e => { if (x0 == null) return; const dx = e.clientX - x0, now = performance.now(); W.drag += dx * .25; W.dragV = dx * .25 / Math.max(.008, (now - t0) / 1000); x0 = e.clientX; t0 = now; });
  addEventListener("pointerup", () => { if (x0 == null) return; x0 = null; W.dragging = false; document.body.classList.remove("grab"); }); }

// ---- your spot
const card = $("#spotCard");
async function find(addr, quiet){ addr = String(addr || "").trim(); if (!B58.test(addr)) { toast("paste a Solana address"); return; }
  const s = await spot(addr); if (!s) { toast("no land in 64 rounds"); return; } live.you = Object.assign({ wallet: addr }, s); card.hidden = false;
  set("pPlace", s.country); set("pCoord", fmt.deg(s.lat, "N", "S") + " · " + fmt.deg(s.lon, "E", "W")); set("pRounds", String(s.round + 1));
  $("#pHash").innerHTML = s.tries.map((t, i) => `<div>${i === 0 ? "sha256(address)" : "sha256(again)"} <b>${t.hash.slice(0, 16)}</b>${t.hash.slice(16, 40)}… → ${t.lat.toFixed(2)}, ${t.lon.toFixed(2)} ${t.land ? "<b>land</b>" : "sea"}</div>`).join("");
  ["pSky", "pLast", "pNext", "pTemp"].forEach(id => set(id, "…")); $("#pBars").innerHTML = "";
  W.setYou(s); W.go("spot"); if (!quiet) S.cue("pin");
  const url = location.origin + "/?w=" + addr; $("#post").href = "https://x.com/intent/post?text=" + encodeURIComponent("My wallet lives in " + s.country + ". When it rains there, $RAIN pays me.") + "&url=" + encodeURIComponent(url);
  term.print("spot <i>" + fmt.short4(addr) + "</i> → " + s.lat.toFixed(4) + ", " + s.lon.toFixed(4) + " · " + s.country + " · " + (s.round + 1) + " round" + (s.round ? "s" : ""));
  tagsNow(); try { const w = await api("wx", { lat: s.lat.toFixed(2), lon: s.lon.toFixed(2) }); live.wx = w; paintWx(w); tagsNow(); } catch (e) { ["pSky", "pLast", "pNext", "pTemp"].forEach(id => set(id, D)); toast("can't read the weather there right now"); } }
function paintWx(w){ const nx = w.next[0];
  set("pSky", w.now.mm >= .1 ? fmt.mm(w.now.mm) + " now" : sky(w.now.code)); set("pLast", w.lastHour ? fmt.mm(w.lastHour.mm) : D);
  set("pNext", nx && nx.p != null ? nx.p + "% rain" : D); set("pTemp", w.now.temp != null ? w.now.temp.toFixed(1) + "°C" : D);
  const mx = Math.max(2, ...w.next.map(h => h.mm || 0));
  $("#pBars").innerHTML = w.next.map((h, i) => `<div class="${i === 0 ? "nx" : ""}" title="${fmt.hm(h.t)} UTC · ${fmt.mm(h.mm)} · ${h.p == null ? D : h.p + "%"}"><span class="p" style="height:${h.p || 0}%"></span><span class="m" style="height:${Math.min(100, (h.mm || 0) / mx * 100)}%"></span></div>`).join("");
  $("#pHrs").innerHTML = [0, 6, 12, 18, 23].map(i => w.next[i] ? `<span>${fmt.hm(w.next[i].t)}</span>` : "").join(""); }
$("#find").addEventListener("submit", e => { e.preventDefault(); find($("#w").value); });
$("#rnd").addEventListener("click", () => { const a = randomWallet(); $("#w").value = a; find(a); });
$("#mine").addEventListener("click", async () => { try { const a = await connect(); $("#w").value = a; find(a); } catch (e) { toast(e.message); } });
$("#copy").addEventListener("click", () => { if (!live.you) return; navigator.clipboard && navigator.clipboard.writeText(location.origin + "/?w=" + live.you.wallet); toast("link copied"); });
$("#save").addEventListener("click", () => { if (!live.you) return; const c = document.createElement("canvas"); c.width = 1200; c.height = 630; const x = c.getContext("2d"), shot = new Image();
  shot.onload = () => { const r = Math.max(1200 / shot.width, 630 / shot.height); x.fillStyle = "#03060b"; x.fillRect(0, 0, 1200, 630); x.globalAlpha = .9; x.drawImage(shot, 1200 - shot.width * r * 1.1, (630 - shot.height * r) / 2, shot.width * r, shot.height * r); x.globalAlpha = 1;
    const g = x.createLinearGradient(0, 0, 760, 0); g.addColorStop(0, "rgba(3,6,11,.96)"); g.addColorStop(1, "rgba(3,6,11,0)"); x.fillStyle = g; x.fillRect(0, 0, 1200, 630);
    x.fillStyle = "#7fe4ff"; x.font = "500 18px JB, monospace"; x.fillText("MY WALLET LIVES IN", 64, 150); x.fillStyle = "#eef5fc"; x.font = "800 72px MR, sans-serif"; x.fillText(live.you.country, 60, 236);
    x.fillStyle = "#9fb2c6"; x.font = "500 20px JB, monospace"; x.fillText(fmt.deg(live.you.lat, "N", "S") + " · " + fmt.deg(live.you.lon, "E", "W"), 64, 286);
    x.fillText(fmt.short4(live.you.wallet), 64, 322); x.fillStyle = "#b6f0ff"; x.font = "400 46px ISI, serif"; x.fillText("When it rains there, I get paid.", 60, 470); x.fillStyle = "#5f7389"; x.font = "500 16px JB, monospace"; x.fillText("$RAIN · " + location.host, 64, 560);
    const a = document.createElement("a"); a.download = "my-rain-spot.png"; a.href = c.toDataURL("image/png"); a.click(); };
  shot.src = W.snapshot(); });

// ---- the split: the keeper's math
const cal = { bag: $("#cBag"), mm: $("#cMm"), rest: $("#cRest"), pot: $("#cPot") };
function calc(){ const bag = Math.round(Math.pow(10, +cal.bag.value)), mm = +cal.mm.value, rest = Math.pow(10, +cal.rest.value), pot = Math.round(Math.pow(10, +cal.pot.value) * 100) / 100;
  const w = weight(bag, mm), share = w > 0 ? w / (w + rest) : 0;
  set("cBagV", fmt.num(bag) + " RAIN"); set("cMmV", fmt.mm(mm)); set("cRestV", fmt.num(rest / 1e6, 1) + "M RAIN·mm"); set("cPotV", fmt.usd(pot));
  set("cW", w ? fmt.num(w) + " RAIN·mm" : "0"); set("cShare", (share * 100).toFixed(share < .01 ? 3 : 2) + "%"); set("cMmC", fmt.mm(mm >= MIN_MM ? Math.min(CAP_MM, mm) : 0));
  set("cSt", bag < MIN_BAG ? "bag under 100,000" : mm < MIN_MM ? "dry this hour" : mm > CAP_MM ? "capped at 10 mm" : "wet, counted"); set("cOut", fmt.usd(pot * share, pot * share < 1 ? 4 : 2)); }
Object.values(cal).forEach(i => i.addEventListener("input", calc)); calc();

// ---- the pot and the ledger (empty until launch)
async function potNow(){ try { const [c, h] = await Promise.all([api("coin"), api("hours")]); live.coin = c; live.hours = h;
    if (c.live) { set("oHold", fmt.num(c.holders)); set("oMcap", fmt.short(c.mcap)); set("h1a", fmt.num(c.holders)); }
    const hs = h.hours || []; set("h5a", fmt.num(hs.length));
    if (hs.length) { const l = hs[0]; set("oLast", fmt.usd(l.paid)); set("oWet", fmt.num(l.wet)); set("potNote", "The keeper's last hour: " + fmt.hm(l.t) + " UTC.");
      $("#rows").innerHTML = hs.map(r => `<tr><td>${new Date(r.t).toISOString().slice(5, 16).replace("T", " ")}</td><td>${fmt.usd(r.paid)}</td><td>${fmt.num(r.wet)}</td><td>${r.top ? r.top.place + " · " + fmt.mm(r.top.mm) : D}</td><td>${(r.txs || []).slice(0, 2).map(t => `<a href="https://solscan.io/tx/${t}" target="_blank" rel="noopener">${t.slice(0, 6)}…</a>`).join(" ") || D}</td></tr>`).join(""); }
    if (h.sum) { tick($("#sOut"), h.sum.paid, v => fmt.usd(v)); tick($("#oSum"), h.sum.paid, v => fmt.usd(v)); if (h.sum.now != null) set("oNow", fmt.usd(h.sum.now)); }
    if (c.live && !hs.length) set("heroNote", "live · the first payout is the next :00 UTC"); } catch (e) {} }
potNow(); setInterval(potNow, 3e4);
if (CFG.keeper) set("kAddr", fmt.short4(CFG.keeper));

// ---- the terminal
term.add("spot", "spot <wallet> · where it lives", async a => { const w = a[0] || randomWallet(); $("#w").value = w; await find(w); $("#spot").scrollIntoView({ behavior: "smooth" }); term.close(); });
term.add("sky", "how much of the world is raining", () => live.sky ? live.sky.wetCities + " of 50 cities · " + live.sky.net.wet + " of " + live.sky.net.points + " land points · " + fmt.hm(live.sky.at) + " UTC" : "reading the sky…");
term.add("wet", "the wettest cities now", () => live.sky ? live.sky.cities.filter(W1).sort((a, b) => b.mm - a.mm).slice(0, 8).map(c => "  " + c.name.padEnd(16) + fmt.mm(c.mm)).join("\n") || "dry in all 50 cities right now" : "reading the sky…");
term.add("wx", "wx <lat> <lon> · weather at any point", async a => { const w = await api("wx", { lat: a[0], lon: a[1] }); return (w.country || "sea") + " · now " + (w.now.mm >= .1 ? fmt.mm(w.now.mm) : sky(w.now.code)) + " · last hour " + (w.lastHour ? fmt.mm(w.lastHour.mm) : D) + " · next :00 " + (w.next[0] && w.next[0].p != null ? w.next[0].p + "%" : D); });
term.add("next", "time to the next payout", () => "next payout in " + Math.ceil(toTop() / 6e4) + " min, at :00 UTC");
term.add("split", "split <bag> <mm> <pot> <rest>", a => { const bag = +a[0] || 1e6, mm = +a[1] || 2, pot = +a[2] || 50, rest = +a[3] || 2e8, w = weight(bag, mm); return "weight " + fmt.num(w) + " · share " + (w / (w + rest) * 100).toFixed(3) + "% · " + fmt.usd(pot * w / (w + rest), 4); });
term.add("rules", "the eight rules", () => ["≥100,000 RAIN at :00 UTC", "spot = SHA-256(address), land only", "precipitation in the hour that just ended", "≥0.1 mm, capped at 10 mm", "share = bag × mm ÷ Σ", "paid in USDC, ≥97% of market", "dry hour: pot rolls over", "under $0.05: owed"].map((r, i) => "  " + (i + 1) + ". " + r).join("\n"));
term.add("ca", "contract address", () => CFG.ca || "posted here at launch");
term.add("sound", "sound on or off", () => { sb.click(); return S.on ? "sound on" : "sound off"; });

// ---- start
const w0 = Q.get("w"); if (w0 && B58.test(w0)) { $("#w").value = w0; setTimeout(() => { $("#spot").scrollIntoView(); find(w0, true); }, 300); }
if (document.documentElement.classList.contains("i") && !reduce) playIntro(); else { document.documentElement.classList.remove("i"); }
onScroll(); raf = requestAnimationFrame(loop);
