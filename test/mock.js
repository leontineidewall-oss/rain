// a fake Open-Meteo, Jupiter and Upstash so rain runs offline. Rain falls in a few fixed bands, so tests are repeatable.
module.exports = function(){ const M = { calls: [], down: {}, ledger: null };
  const ok = j => ({ ok: true, status: 200, json: async () => j });
  const band = (lat, lon) => { const a = Math.sin(lat * .21 + lon * .07) + Math.cos(lon * .11 - lat * .05); return a > 1.15 ? +((a - 1.15) * 9).toFixed(1) : 0; };
  const iso = t => new Date(t).toISOString().slice(0, 16);
  global.fetch = async (url, o) => { url = String(url); M.calls.push(url);
    if (/open-meteo\.com/.test(url)) { if (M.down.om) return { ok: false, status: 429, json: async () => ({ error: true, reason: "Daily API request limit exceeded" }) };
      const u = new URL(url), la = u.searchParams.get("latitude").split(",").map(Number), lo = u.searchParams.get("longitude").split(",").map(Number);
      const now = Math.floor(Date.now() / 9e5) * 9e5, hr = Math.floor(Date.now() / 36e5) * 36e5;
      const one = (lat, lon) => { const mm = band(lat, lon), r = { latitude: lat, longitude: lon, elevation: Math.round(Math.abs(Math.sin(lat * lon)) * 600),
        current: { time: iso(now), interval: 900, precipitation: mm, rain: mm, showers: 0, snowfall: 0, weather_code: mm > 4 ? 63 : mm > 0 ? 61 : (Math.abs(lat) > 50 ? 3 : 1), temperature_2m: +(28 - Math.abs(lat) * .45).toFixed(1), is_day: 1, cloud_cover: mm ? 96 : 30, wind_speed_10m: 11.2 } };
        if (u.searchParams.get("hourly")) { const T = [], P = [], PP = [], W = []; for (let k = -3; k < 25; k++) { const t = hr + k * 36e5, m = band(lat + k * .4, lon - k * .9); T.push(iso(t)); P.push(m); PP.push(m ? Math.min(100, 40 + Math.round(m * 9)) : Math.max(0, 25 - k)); W.push(m > 4 ? 63 : m ? 61 : 2); }
          r.hourly = { time: T, precipitation: P, precipitation_probability: PP, weather_code: W }; }
        return r; };
      const rows = la.map((l, i) => one(l, lo[i])); return ok(rows.length === 1 ? rows[0] : rows); }
    if (/lite-api\.jup\.ag/.test(url)) { if (M.down.jup) return { ok: false, status: 503, json: async () => ({}) };
      return ok(/So11111111111111111111111111111111111111112/.test(url) ? [{ id: "So11111111111111111111111111111111111111112", symbol: "SOL", usdPrice: 59.86, stats24h: { priceChange: -3.78 } }] : []); }
    if (/upstash/.test(url)) { const c = JSON.parse(o.body); if (!M.ledger) return ok({ result: null }); if (c[0] === "LRANGE") return ok({ result: M.ledger.hours.map(h => JSON.stringify(h)) }); if (c[0] === "GET") return ok({ result: JSON.stringify(M.ledger.sum) }); return ok({ result: null }); }
    return { ok: false, status: 404, json: async () => ({}) }; };
  return M; };
