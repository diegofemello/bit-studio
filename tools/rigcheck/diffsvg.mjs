// tools/rigcheck/diffsvg.mjs — quantos pixels dois SVG diferem entre si.
//
// arte.mjs mostra os dois lado a lado, para o olho. Este conta, para o
// relatório: reagrupar paths reordena a pintura, e onde duas peças se
// sobrepõem a ordem É o desenho. Sem contar, "parece igual" vira veredito.
//
// Os dois são desenhados no mesmo tamanho (998x1024) e comparados canal a
// canal dentro do próprio Chrome, como compare.mjs faz — a diferença é que
// aqui a entrada são dois arquivos SVG, não dois diretórios de captura.
//
// uso: node tools/rigcheck/diffsvg.mjs a.svg b.svg [--tol 8]
import { readFile } from 'node:fs/promises';
import { start } from './serve.mjs';
import { launch } from './cdp.mjs';
import { acharArte } from './caminhos.mjs';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const [A, B] = argv.filter((a) => a.endsWith('.svg'));
if (!A || !B) { console.error('uso: node tools/rigcheck/diffsvg.mjs a.svg b.svg [--tol 8]'); process.exit(2); }
const TOL = +arg('tol', 8);

const limpa = async (f) => (await readFile(acharArte(f), 'utf8'))
  .replace(/<\?xml[^>]*\?>\s*/, '')
  .replace(/<svg([^>]*)>/, (m, at) => '<svg' + at.replace(/\swidth="[^"]*"/, '').replace(/\sheight="[^"]*"/, '') + ' width="998" height="1024">');

const pagina = `<!doctype html><meta charset="utf-8"><body style="margin:0">
<div id="a">${await limpa(A)}</div><div id="b">${await limpa(B)}</div>`;

const srv = await start(process.cwd());
const b = await launch({ width: 1100, height: 2200 });
try {
  await b.navigate(`data:text/html;charset=utf-8,${encodeURIComponent(pagina)}`);
  const r = await b.evaluate(`(async () => {
    const pixels = async (sel) => {
      const s = document.querySelector(sel + ' svg');
      const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(s));
      const im = new Image(); im.src = url; await im.decode();
      const c = new OffscreenCanvas(998, 1024), x = c.getContext('2d');
      // COMPÕE SOBRE FUNDO OPACO ANTES DE COMPARAR, e não é detalhe: em canvas
      // transparente o RGB de um pixel com alfa 2% vem zerado, então uma borda
      // suavizada quase invisível aparecia como delta 255 no canal vermelho.
      // Media-se o buffer, não o que se vê. Sobre fundo opaco, delta é
      // diferença de cor de verdade.
      x.fillStyle = '#F5F4EF'; x.fillRect(0, 0, 998, 1024);
      x.drawImage(im, 0, 0, 998, 1024);
      return x.getImageData(0, 0, 998, 1024).data;
    };
    const a = await pixels('#a'), z = await pixels('#b');
    const TOL = ${TOL};
    let n = 0, max = 0; const cx = [1e9, 1e9, -1e9, -1e9]; const manchas = {};
    for (let i = 0; i < a.length; i += 4) {
      let d = 0; for (let k = 0; k < 4; k++) d = Math.max(d, Math.abs(a[i + k] - z[i + k]));
      if (d <= TOL) continue;
      n++; max = Math.max(max, d);
      const p = i / 4, x = p % 998, y = (p / 998) | 0;
      cx[0] = Math.min(cx[0], x); cx[1] = Math.min(cx[1], y);
      cx[2] = Math.max(cx[2], x); cx[3] = Math.max(cx[3], y);
      const k = (x / 50 | 0) + ',' + (y / 50 | 0); manchas[k] = (manchas[k] || 0) + 1;
    }
    const top = Object.entries(manchas).sort((u, v) => v[1] - u[1]).slice(0, 8)
      .map(([k, v]) => ({ regiao: k.split(',').map(Number).map(c => c * 50), px: v }));
    return { n, pct: +(100 * n / (998 * 1024)).toFixed(3), max, caixa: n ? cx : null, top };
  })()`);
  console.log(`${A}  x  ${B}`);
  console.log(`  ${r.n} pixels diferentes (${r.pct}%), delta max ${r.max}/255`);
  if (r.caixa) console.log(`  caixa da diferença [${r.caixa.join(', ')}]`);
  for (const m of r.top) console.log(`    ${String(m.px).padStart(5)} px em [${m.regiao[0]}..${m.regiao[0] + 50}, ${m.regiao[1]}..${m.regiao[1] + 50}]`);
  process.exit(r.n ? 1 : 0);
} finally { await b.close(); srv.close(); }
