// tools/rigcheck/serve.mjs — servidor estático sem dependências.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.md': 'text/markdown; charset=utf-8',
};

export function start(root = process.cwd(), port = Number(process.env.PORT ?? 8123)) {
  const ROOT = resolve(root);
  const server = createServer(async (req, res) => {
    let path;
    try {
      path = decodeURIComponent((req.url ?? '/').split('?')[0]);
    } catch {
      res.writeHead(400).end('bad request');
      return;
    }
    const target = resolve(join(ROOT, path));
    // nunca servir fora da raiz
    if (target !== ROOT && !target.startsWith(ROOT + sep)) {
      res.writeHead(403).end('forbidden');
      return;
    }
    // Uma aplicação de rota única: `/` e qualquer caminho SEM extensão são a
    // mesma página, e quem decide o que mostrar é o roteador no navegador.
    // Sem isto, `/` cairia num readFile de diretório e o portão veria 404 —
    // que é exatamente o que aconteceu ao trocar `BIT Studio.dc.html` pela
    // raiz do build.
    const entrada = extname(target) === '' ? join(target, 'index.html') : target;
    try {
      const body = await readFile(entrada);
      res.writeHead(200, {
        'content-type': MIME[extname(entrada).toLowerCase()] ?? 'application/octet-stream',
        'cache-control': 'no-store',
      });
      res.end(body);
    } catch {
      if (extname(target) !== '') { res.writeHead(404).end('not found'); return; }
      try {
        res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' });
        res.end(await readFile(join(ROOT, 'index.html')));
      } catch {
        res.writeHead(404).end('not found');
      }
    }
  });
  return new Promise((ok) => {
    server.listen(port, '127.0.0.1', () => ok({ port: server.address().port, close: () => server.close() }));
  });
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || decodeURIComponent(import.meta.url) === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const { port } = await start(process.argv[2] ?? process.cwd());
  console.log(`rigcheck: http://127.0.0.1:${port}/`);
}
