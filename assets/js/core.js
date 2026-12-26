// rain · shared: live data, the spot rule, formatting, the clock, the terminal
export const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
export const CFG = window.RAIN_CONFIG || {};
export const SUPPLY = 1e9, MIN_BAG = 1e5, CAP_MM = 10, MIN_MM = .1;
const cache = {};
export async function api(a, p){ const k = new URLSearchParams(Object.assign({ a }, p || {})).toString();
  if (cache[k] && Date.now() - cache[k].t < 8000) return cache[k].v;
  const r = await fetch("/api/rain?" + k, { headers: { accept: "application/json" } }); const j = await r.json().catch(() => null);
  if (!r.ok || !j) throw new Error((j && j.error) || "unavailable right now"); cache[k] = { t: Date.now(), v: j }; return j; }
export const D = "—";
export const fmt = {
  usd: (v, d) => v == null || !isFinite(v) ? D : "$" + (+v).toLocaleString("en-US", { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d }),
  short: v => { if (v == null || !isFinite(v)) return D; const a = Math.abs(v); return "$" + (a >= 1e9 ? (v / 1e9).toFixed(2) + "B" : a >= 1e6 ? (v / 1e6).toFixed(2) + "M" : a >= 1e3 ? (v / 1e3).toFixed(a >= 1e4 ? 0 : 1) + "K" : v.toFixed(2)); },
  num: (v, d) => v == null || !isFinite(v) ? D : (+v).toLocaleString("en-US", { maximumFractionDigits: d || 0, minimumFractionDigits: d || 0 }),
  pct: v => v == null || !isFinite(v) ? D : (v > 0 ? "+" : "") + v.toFixed(2) + "%",
  mm: v => v == null || !isFinite(v) ? D : (+v).toFixed(1) + " mm",
  deg: (v, p, m) => v == null ? D : Math.abs(v).toFixed(2) + "° " + (v >= 0 ? p : m),
  ago: t => { if (!t) return D; const s = Math.max(0, (Date.now() - t) / 1000); return s < 60 ? Math.round(s) + "s ago" : s < 3600 ? Math.round(s / 60) + "m ago" : (s / 3600).toFixed(1) + "h ago"; },
  hm: t => t ? new Date(t).toISOString().slice(11, 16) : D,
  short4: a => a ? a.slice(0, 4) + "…" + a.slice(-4) : D };
export const cls = (el, v) => { if (!el) return; el.classList.remove("up", "dn"); if (v > 0) el.classList.add("up"); else if (v < 0) el.classList.add("dn"); };
export const set = (id, v) => { const e = typeof id === "string" ? document.getElementById(id) : id; if (e) e.textContent = v; return e; };
// WMO weather codes, as Open-Meteo returns them
export function sky(code){ if (code == null) return D; if (code === 0) return "Clear"; if (code <= 2) return "Partly cloudy"; if (code === 3) return "Overcast"; if (code <= 48) return "Fog";
  if (code <= 57) return "Drizzle"; if (code <= 67) return code >= 65 ? "Heavy rain" : "Rain"; if (code <= 77) return "Snow"; if (code <= 82) return code === 82 ? "Violent showers" : "Showers"; if (code <= 86) return "Snow showers"; return "Thunderstorm"; }
export const wetCode = c => c != null && ((c >= 51 && c <= 67) || (c >= 71 && c <= 86) || c >= 95);

// the Earth: 720 x 360 half-degree cells, 0 = sea, otherwise a country
let EARTH = null; export async function earth(){ if (EARTH) return EARTH; const [b, n] = await Promise.all([fetch("/assets/data/earth.bin").then(r => r.arrayBuffer()), fetch("/assets/data/names.json").then(r => r.json())]);
  EARTH = { g: new Uint8Array(b), names: n, cell(lat, lon){ const r = Math.min(359, Math.max(0, Math.floor((90 - lat) / .5))), c = Math.min(719, Math.max(0, Math.floor((lon + 180) / .5))); return this.g[r * 720 + c]; } }; return EARTH; }
export async function sha256(x){ const b = await crypto.subtle.digest("SHA-256", typeof x === "string" ? new TextEncoder().encode(x) : x); return new Uint8Array(b); }
export const hex = b => [...b].map(x => x.toString(16).padStart(2, "0")).join("");
const u32 = (h, i) => ((h[i] << 24) >>> 0) + (h[i + 1] << 16) + (h[i + 2] << 8) + h[i + 3];
// the spot rule: SHA-256 the address; bytes 0-3 give latitude (even over the sphere), bytes 4-7 give longitude; sea? hash the hash and try again
export async function spot(addr){ const E = await earth(); let h = await sha256(String(addr)); const tries = [];
  for (let round = 0; round < 64; round++) { const u = u32(h, 0) / 4294967296, v = u32(h, 4) / 4294967296, lat = Math.asin(2 * u - 1) * 180 / Math.PI, lon = v * 360 - 180, c = E.cell(lat, lon);
    tries.push({ hash: hex(h), lat, lon, land: !!c });
    if (c) return { lat: +lat.toFixed(4), lon: +lon.toFixed(4), round, country: E.names[c - 1], hash: hex(h), first: tries[0].hash, tries };
    h = await sha256(h); }
  return null; }
export const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export function randomWallet(){ const A = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"; let s = ""; const r = crypto.getRandomValues(new Uint8Array(44)); for (let i = 0; i < 44; i++) s += A[r[i] % 58]; return s; }
export async function connect(){ const p = (window.phantom && window.phantom.solana) || window.solflare || window.backpack || window.solana;
  if (!p || !p.connect) throw new Error("no Solana wallet found in this browser"); const r = await p.connect(); const k = (r && r.publicKey) || p.publicKey; return k.toString(); }
// the split, exactly as the keeper runs it
export const weight = (bag, mm) => bag >= MIN_BAG && mm >= MIN_MM ? bag * Math.min(CAP_MM, mm) : 0;

export function clock(){ const u = $("#utc"); const tick = () => { if (u) u.textContent = new Date().toISOString().slice(11, 19); }; tick(); setInterval(tick, 1000); }
export const toTop = () => { const d = new Date(), n = new Date(d); n.setUTCMinutes(60, 0, 0); return n - d; };
export function navSolid(){ const n = $("#nav"); if (!n) return; const f = () => n.classList.toggle("solid", scrollY > 30); f(); addEventListener("scroll", f, { passive: true }); }
let tt; export function toast(m){ const t = $("#toast"); if (!t) return; t.textContent = m; t.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on"), 2600); }
export function reveal(){ const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" }); $$(".rv").forEach(e => io.observe(e)); }
// numbers that count up when they change
export function tick(el, v, f){ if (!el) return; if (v == null || !isFinite(v)) { el.textContent = D; el._v = null; return; } const a = el._v == null ? 0 : el._v, t0 = performance.now(), d = 900; el._v = v;
  const st = now => { const k = Math.min(1, (now - t0) / d), e = 1 - Math.pow(1 - k, 3); el.textContent = f(a + (v - a) * e); if (k < 1) requestAnimationFrame(st); }; requestAnimationFrame(st); }

// the terminal: / opens it anywhere
export const term = { cmds: {}, hist: [], hi: 0,
  add(name, help, fn){ this.cmds[name] = { help, fn }; },
  print(s){ const o = $("#tout"); if (!o) return; o.insertAdjacentHTML("beforeend", s + "\n"); o.scrollTop = o.scrollHeight; },
  esc: s => String(s).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c])),
  open(){ const t = $("#term"); if (!t) return; t.classList.add("on"); setTimeout(() => $("#tin").focus(), 30); },
  close(){ const t = $("#term"); if (!t) return; t.classList.remove("on"); $("#tin").blur(); },
  async run(line, quiet){ line = String(line || "").trim(); if (!line) return; if (!quiet) this.print("<b>›</b> <i>" + this.esc(line) + "</i>"); this.hist.push(line); this.hi = this.hist.length;
    const [c, ...a] = line.split(/\s+/), k = this.cmds[c.toLowerCase()]; if (!k) return this.print("not a command. type help");
    try { const r = await k.fn(a); if (r) this.print(r); } catch (e) { this.print("error: " + this.esc(e.message || e)); } },
  init(){ const f = $("#tf"), i = $("#tin"); if (!f) return;
    this.add("help", "list commands", () => Object.entries(this.cmds).map(([n, c]) => "  <i>" + n.padEnd(10) + "</i>" + c.help).join("\n"));
    this.add("clear", "clear the screen", () => { $("#tout").innerHTML = ""; });
    this.add("goto", "goto <section>", a => { const s = document.getElementById(a[0] || ""); if (!s) return "sections: " + $$("main section[id]").map(s => s.id).join(", "); s.scrollIntoView({ behavior: "smooth" }); this.close(); });
    this.add("time", "UTC time and the next payout", () => new Date().toISOString().slice(11, 19) + " UTC · next payout in " + Math.ceil(toTop() / 6e4) + " min");
    f.addEventListener("submit", e => { e.preventDefault(); const v = i.value; i.value = ""; this.run(v); });
    i.addEventListener("keydown", e => { if (e.key === "ArrowUp") { this.hi = Math.max(0, this.hi - 1); i.value = this.hist[this.hi] || ""; e.preventDefault(); } if (e.key === "ArrowDown") { this.hi = Math.min(this.hist.length, this.hi + 1); i.value = this.hist[this.hi] || ""; }
      if (e.key === "Tab") { e.preventDefault(); const m = Object.keys(this.cmds).filter(n => n.startsWith(i.value)); if (m.length === 1) i.value = m[0] + " "; else if (m.length) this.print(m.join("  ")); } if (e.key === "Escape") this.close(); });
    addEventListener("keydown", e => { if (e.key === "/" && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); this.open(); } if (e.key === "Escape") this.close(); });
    const b = $("#tbtn"); if (b) b.addEventListener("click", () => this.open());
    this.print("<b>rain</b> console. type <i>help</i>. press esc to close."); } };
