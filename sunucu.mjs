// Yerel deneme: node sunucu.mjs  ->  http://localhost:8080/bilgisayar.html
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const kok = fileURLToPath(new URL('./site', import.meta.url));
const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.png': 'image/png' };
const port = +(process.env.PORT ?? 8080);
http.createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = normalize(join(kok, p));
    if (!f.startsWith(kok + sep)) throw 0;
    const d = await readFile(f);
    res.writeHead(200, { 'content-type': TUR[extname(f)] ?? 'application/octet-stream' }).end(d);
  } catch { res.writeHead(404).end('yok'); }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}/bilgisayar.html`));
