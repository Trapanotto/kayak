// Tiny static server for the game. Usage: node server.mjs [port]
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const root = path.dirname(fileURLToPath(import.meta.url)); const port = +process.argv[2] || 5190;
const T = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.json':'application/json', '.webp':'image/webp', '.jpg':'image/jpeg', '.png':'image/png', '.hdr':'application/octet-stream', '.bin':'application/octet-stream', '.gltf':'model/gltf+json', '.woff2':'font/woff2' };
const srv = http.createServer((q, r) => {
  const p = path.normalize(path.join(root, decodeURIComponent(q.url.split('?')[0])));
  if (!p.startsWith(root)) { r.writeHead(403).end(); return; }
  const f = p.endsWith(path.sep) || p === root ? path.join(p, 'index.html') : p;
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404).end('not found'); return; }
    r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }).end(d); });
});
let n = port;
srv.on('error', (e) => { if (e.code === 'EADDRINUSE' && n < port + 20) srv.listen(++n, '127.0.0.1'); else throw e; });
srv.on('listening', () => { const url = `http://localhost:${n}`; console.log(`Trapanotto Kayak is running: ${url}\nClose this window to stop it.`);
  if (process.argv.includes('--open')) import('child_process').then(c => c.exec(`start "" "${url}"`)); });
srv.listen(n, '127.0.0.1');
