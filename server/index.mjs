import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { gzipSync } from "node:zlib";
import { handleApi, handleSite, renderHtml } from "./api.mjs";

const root = join(process.cwd(), "dist");
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".json": "application/json", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml; charset=utf-8" };
const compressible = /^(text\/|application\/(json|xml)|image\/svg)/;

function send(req, res, status, type, body, cache) {
  const headers = { "Content-Type": type, "Cache-Control": cache };
  if (process.env.DEMO) headers["X-Robots-Tag"] = "noindex, nofollow";
  const zip = compressible.test(type) && /\bgzip\b/.test(req.headers["accept-encoding"] ?? "");
  const payload = zip ? gzipSync(body) : body;
  if (zip) headers["Content-Encoding"] = "gzip";
  res.writeHead(status, { ...headers, Vary: "Accept-Encoding", "Content-Length": payload.length });
  res.end(payload);
}

createServer(async (req, res) => {
  if (await handleApi(req, res)) return;
  if (await handleSite(req, res)) return;
  let path;
  try {
    path = normalize(decodeURIComponent((req.url ?? "/").split("?")[0])).replace(/^(\.\.[/\\])+/, "");
  } catch {
    res.writeHead(400).end();
    return;
  }
  const file = join(root, path);
  if (path !== "/" && file.startsWith(root) && existsSync(file) && statSync(file).isFile() && !file.endsWith("index.html")) {
    const cache = path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "public, max-age=604800";
    send(req, res, 200, types[extname(file)] ?? "application/octet-stream", readFileSync(file), cache);
    return;
  }
  const page = renderHtml(path, readFileSync(join(root, "index.html"), "utf8"));
  send(req, res, page.status, types[".html"], Buffer.from(page.html), "no-cache");
}).listen(Number(process.env.PORT) || 3000, "0.0.0.0", () => console.log(`Umar Rent Car: http://localhost:${process.env.PORT || 3000}`));
