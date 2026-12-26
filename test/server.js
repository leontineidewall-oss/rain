const http = require("http"), fs = require("fs"), path = require("path"); const M = require("./mock")(); const A = require("../api/rain"), L = require("../api/_lib");
const root = path.join(__dirname, ".."), types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".jpg": "image/jpeg", ".png": "image/png", ".json": "application/json", ".bin": "application/octet-stream" };
const srv = http.createServer((req, res) => { if (req.url.startsWith("/api/rain")) return A(req, res);
  let p = decodeURIComponent(req.url.split("?")[0].split("#")[0]); if (p === "/") p = "/index.html"; if (!path.extname(p)) p += ".html";
  let f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f) || /\/(test|api)\//.test(f)) { res.statusCode = 404; f = path.join(root, "404.html"); if (!fs.existsSync(f)) return res.end("404"); }
  res.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); fs.createReadStream(f).pipe(res); });
module.exports = { srv, M, L }; if (require.main === module) srv.listen(+process.env.PORT || 4490, () => console.log("up"));
