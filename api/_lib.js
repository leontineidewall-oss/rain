// rain · the server. Weather from Open-Meteo, SOL and $RAIN from Jupiter, the hour ledger from Upstash. Nothing here is filled in by hand.
const fs = require("fs"), path = require("path");
const JUP = "https://lite-api.jup.ag", SOL = "So11111111111111111111111111111111111111112";
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function http(url, o, ms){ const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), ms || 9000);
  try { const r = await fetch(url, Object.assign({ signal: ctl.signal, headers: { accept: "application/json", "content-type": "application/json" } }, o || {}));
    const j = await r.json().catch(() => null); if (!r.ok) { const e = new Error((j && (j.reason || j.error || j.message)) || "http " + r.status); e.status = r.status; throw e; } return j; } finally { clearTimeout(to); } }
const memo = new Map();
async function cached(k, ms, fn){ const m = memo.get(k); if (m && Date.now() - m.t < ms) return m.v; if (m && m.p) return m.p; const p = fn(); memo.set(k, Object.assign(m || {}, { p }));
  try { const v = await p; memo.set(k, { t: Date.now(), v }); return v; } catch (e) { if (m && m.v !== undefined) { memo.set(k, m); delete m.p; return m.v; } memo.delete(k); throw e; } }
const n = v => v == null || v === "" || isNaN(+v) ? null : +v;

// the Earth: a 720 x 360 grid of half-degree cells. 0 = sea, otherwise a country (Natural Earth 1:50m, Antarctica left out)
const EARTH = fs.readFileSync(path.join(__dirname, "..", "assets", "data", "earth.bin")), NAMES = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "assets", "data", "names.json"), "utf8"));
function cell(lat, lon){ const r = Math.min(359, Math.max(0, Math.floor((90 - lat) / .5))), c = Math.min(719, Math.max(0, Math.floor((lon + 180) / .5))); return EARTH[r * 720 + c]; }
const country = (lat, lon) => { for (const [a, b] of [[0, 0], [.5, 0], [-.5, 0], [0, .5], [0, -.5], [.5, .5], [-.5, -.5], [.5, -.5], [-.5, .5]]) { const v = cell(lat + a, lon + b); if (v) return NAMES[v - 1]; } return null; };

// the spot rule, the same one the page runs: SHA-256 the address, read a point, keep hashing until it lands on land
const crypto = require("crypto");
function spot(addr){ let h = crypto.createHash("sha256").update(String(addr), "utf8").digest();
  for (let round = 0; round < 64; round++) { const u = h.readUInt32BE(0) / 4294967296, v = h.readUInt32BE(4) / 4294967296;
    const lat = Math.asin(2 * u - 1) * 180 / Math.PI, lon = v * 360 - 180, c = cell(lat, lon);
    if (c) return { lat: +lat.toFixed(4), lon: +lon.toFixed(4), round, country: NAMES[c - 1], hash: h.toString("hex") };
    h = crypto.createHash("sha256").update(h).digest(); }
  return null; }

// Open-Meteo: free for the page; the keeper uses a commercial key if one is set
const OM = () => process.env.OPEN_METEO_KEY ? { base: "https://customer-api.open-meteo.com/v1/forecast", key: "&apikey=" + encodeURIComponent(process.env.OPEN_METEO_KEY) } : { base: "https://api.open-meteo.com/v1/forecast", key: "" };
const CITIES = [["Bergen", "Norway", 60.39, 5.32], ["Reykjavík", "Iceland", 64.15, -21.94], ["Dublin", "Ireland", 53.35, -6.26], ["London", "United Kingdom", 51.51, -.13], ["Paris", "France", 48.86, 2.35], ["Berlin", "Germany", 52.52, 13.4],
  ["Moscow", "Russia", 55.76, 37.62], ["Istanbul", "Türkiye", 41.01, 28.98], ["Cairo", "Egypt", 30.04, 31.24], ["Lagos", "Nigeria", 6.52, 3.38], ["Accra", "Ghana", 5.6, -.19], ["Kinshasa", "DR Congo", -4.33, 15.31],
  ["Nairobi", "Kenya", -1.29, 36.82], ["Addis Ababa", "Ethiopia", 9.03, 38.74], ["Johannesburg", "South Africa", -26.2, 28.05], ["Dubai", "UAE", 25.2, 55.27], ["Mumbai", "India", 19.08, 72.88], ["Kolkata", "India", 22.57, 88.36],
  ["Dhaka", "Bangladesh", 23.81, 90.41], ["Bangkok", "Thailand", 13.76, 100.5], ["Singapore", "Singapore", 1.35, 103.82], ["Jakarta", "Indonesia", -6.21, 106.85], ["Manila", "Philippines", 14.6, 120.98], ["Hong Kong", "China", 22.32, 114.17],
  ["Shanghai", "China", 31.23, 121.47], ["Beijing", "China", 39.9, 116.41], ["Seoul", "South Korea", 37.57, 126.98], ["Tokyo", "Japan", 35.68, 139.69], ["Sapporo", "Japan", 43.06, 141.35], ["Sydney", "Australia", -33.87, 151.21],
  ["Melbourne", "Australia", -37.81, 144.96], ["Auckland", "New Zealand", -36.85, 174.76], ["Honolulu", "United States", 21.31, -157.86], ["Vancouver", "Canada", 49.28, -123.12], ["Seattle", "United States", 47.61, -122.33],
  ["San Francisco", "United States", 37.77, -122.42], ["Los Angeles", "United States", 34.05, -118.24], ["Mexico City", "Mexico", 19.43, -99.13], ["Chicago", "United States", 41.88, -87.63], ["Toronto", "Canada", 43.65, -79.38],
  ["New York", "United States", 40.71, -74.01], ["Miami", "United States", 25.76, -80.19], ["Havana", "Cuba", 23.11, -82.37], ["Bogotá", "Colombia", 4.71, -74.07], ["Lima", "Peru", -12.05, -77.04], ["Manaus", "Brazil", -3.12, -60.02],
  ["Rio de Janeiro", "Brazil", -22.91, -43.17], ["São Paulo", "Brazil", -23.55, -46.63], ["Buenos Aires", "Argentina", -34.6, -58.38], ["Santiago", "Chile", -33.45, -70.67]];
// an even net over the land: a Fibonacci sphere of 500 points, kept where the grid says land
const GRID = (() => { const N = 500, ga = Math.PI * (3 - Math.sqrt(5)), out = []; for (let i = 0; i < N; i++) { const y = 1 - (i + .5) / N * 2, lat = Math.asin(y) * 180 / Math.PI, lon = ((ga * i * 180 / Math.PI) % 360 + 540) % 360 - 180;
  if (cell(lat, lon)) out.push([+lat.toFixed(2), +lon.toFixed(2)]); } return out; })();
async function meteo(points, q){ const { base, key } = OM(), out = [];
  for (let i = 0; i < points.length; i += 60) { const ch = points.slice(i, i + 60);
    const url = base + "?latitude=" + ch.map(p => p[0]).join(",") + "&longitude=" + ch.map(p => p[1]).join(",") + "&" + q + "&timezone=GMT" + key;
    const j = await http(url, null, 12000); (Array.isArray(j) ? j : [j]).forEach(x => out.push(x)); if (i + 60 < points.length) await sleep(120); }
  return out; }
// the sky right now: rain at 50 cities and over an even net of land
async function sky(){ return cached("sky", 9e5, async () => {
  const pts = CITIES.map(c => [c[2], c[3]]).concat(GRID), rows = await meteo(pts, "current=precipitation,rain,showers,snowfall,weather_code,temperature_2m,is_day");
  if (rows.length !== pts.length) throw new Error("can't read the weather right now");
  const cur = r => r && r.current ? r.current : {}, at = cur(rows[0]).time ? Date.parse(cur(rows[0]).time + "Z") : Date.now();
  const cities = CITIES.map((c, i) => { const x = cur(rows[i]); return { name: c[0], country: c[1], lat: c[2], lon: c[3], mm: n(x.precipitation), code: n(x.weather_code), t: n(x.temperature_2m), day: x.is_day === 1 }; });
  const grid = GRID.map((g, k) => { const x = cur(rows[CITIES.length + k]); return [g[0], g[1], n(x.precipitation)]; });
  const wet = grid.filter(g => g[2] >= .1).length;
  return { at, cities, grid, net: { points: grid.length, wet }, wetCities: cities.filter(c => c.mm >= .1).length }; }); }
// one spot: now, the hour that just ended, the next 24 hours
async function wx(lat, lon){ lat = n(lat); lon = n(lon); if (lat == null || lon == null || lat < -90 || lat > 90 || lon < -180 || lon > 180) throw Object.assign(new Error("enter a latitude and longitude"), { status: 400 });
  lat = +lat.toFixed(2); lon = +lon.toFixed(2);
  return cached("wx:" + lat + "," + lon, 6e5, async () => { const [r] = await meteo([[lat, lon]], "current=precipitation,weather_code,temperature_2m,is_day,cloud_cover,wind_speed_10m&hourly=precipitation,precipitation_probability,weather_code&past_hours=3&forecast_hours=25");
    if (!r || !r.hourly) throw new Error("can't read the weather there right now"); const H = r.hourly, c = r.current || {}, nowT = c.time ? Date.parse(c.time + "Z") : Date.now();
    const hours = H.time.map((t, i) => ({ t: Date.parse(t + "Z"), mm: n(H.precipitation[i]), p: n(H.precipitation_probability && H.precipitation_probability[i]), code: n(H.weather_code && H.weather_code[i]) }));
    const ended = hours.filter(h => h.t <= nowT).pop() || null;
    return { lat, lon, country: country(lat, lon), elev: n(r.elevation), now: { t: nowT, mm: n(c.precipitation), code: n(c.weather_code), temp: n(c.temperature_2m), day: c.is_day === 1, cloud: n(c.cloud_cover), wind: n(c.wind_speed_10m) },
      lastHour: ended, next: hours.filter(h => h.t > nowT).slice(0, 24) }; }); }
// SOL and $RAIN from Jupiter
async function sol(){ return cached("sol", 3e4, async () => { const l = await http(JUP + "/tokens/v2/search?query=" + SOL); const t = Array.isArray(l) ? l.find(x => x && x.id === SOL) : null;
  if (!t) throw new Error("can't read SOL right now"); return { price: n(t.usdPrice), ch24h: t.stats24h ? n(t.stats24h.priceChange) : null }; }); }
async function coin(){ const m = process.env.RAIN_MINT; if (!m) return { live: false };
  return cached("coin", 2e4, async () => { const l = await http(JUP + "/tokens/v2/search?query=" + m); const t = Array.isArray(l) ? l.find(x => x && x.id === m) : null;
    return { live: true, mint: m, price: t ? n(t.usdPrice) : null, mcap: t ? n(t.mcap) : null, holders: t ? n(t.holderCount) : null, vol24h: t && t.stats24h ? (+(t.stats24h.buyVolume || 0) + +(t.stats24h.sellVolume || 0)) || null : null }; }); }
// the hours: written by the keeper into Upstash; empty until the first :00 UTC after launch
const UP = () => process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN;
async function up(cmd){ const r = await http(process.env.UPSTASH_REDIS_REST_URL, { method: "POST", headers: { authorization: "Bearer " + process.env.UPSTASH_REDIS_REST_TOKEN, "content-type": "application/json" }, body: JSON.stringify(cmd) }); return r && r.result; }
async function hours(){ if (!UP()) return { live: false, hours: [], sum: null };
  return cached("hours", 15e3, async () => { const [rows, sum] = await Promise.all([up(["LRANGE", "rain:hours", 0, 47]), up(["GET", "rain:sum"])]);
    return { live: true, hours: (rows || []).map(r => { try { return JSON.parse(r); } catch (e) { return null; } }).filter(Boolean), sum: sum ? JSON.parse(sum) : null }; }); }
module.exports = { sky, wx, sol, coin, hours, spot, cell, country, memo, CITIES, GRID };
