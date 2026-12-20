// Servidor estático mínimo para ver dist/ en local: http://localhost:4321
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist");
const TIPOS = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml" };
const PUERTO = Number(process.env.PORT) || 4321;

http
  .createServer(async (req, res) => {
    let ruta = path.join(DIST, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (!ruta.startsWith(DIST)) return res.writeHead(403).end();
    try {
      if ((await fs.stat(ruta)).isDirectory()) ruta = path.join(ruta, "index.html");
      res.writeHead(200, { "content-type": TIPOS[path.extname(ruta)] || "application/octet-stream" });
      res.end(await fs.readFile(ruta));
    } catch {
      res.writeHead(404, { "content-type": TIPOS[".html"] });
      res.end(await fs.readFile(path.join(DIST, "404.html")).catch(() => "404"));
    }
  })
  .listen(PUERTO, () => console.log(`Recetario en http://localhost:${PUERTO}`));
