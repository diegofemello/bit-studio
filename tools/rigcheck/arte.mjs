// tools/rigcheck/arte.mjs — fotografa um SVG CRU, sem passar pelo estúdio.
//
// foto.mjs fotografa o rig montado (ossos, pesos, poses). Este aqui é para
// quando a pergunta é sobre a ARTE e não sobre o rig: comparar um SVG novo com
// o que já está no projeto, ver o que uma peça cobre, conferir se um arquivo
// de fora está no mesmo espaço de coordenadas.
//
// uso: node tools/rigcheck/arte.mjs bit-base.svg --out base.png [--vb "0 0 998 1024"]
//      node tools/rigcheck/arte.mjs a.svg b.svg --out par.png     (lado a lado)
//
// --vb força o viewBox: sem ele cada arquivo desenha com o próprio, e dois
// arquivos no mesmo espaço de coordenadas podem parecer de tamanhos diferentes
// só porque um deles guardou o zoom de quando foi salvo.
import { readFile } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { start } from './serve.mjs';
import { launch } from './cdp.mjs';
import { acharArte } from './caminhos.mjs';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const arquivos = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--')));
if (!arquivos.length) { console.error('uso: node tools/rigcheck/arte.mjs <a.svg> [b.svg] [--out f.png] [--vb "x y w h"] [--fundo cor]'); process.exit(2); }

const SAIDA = arg('out', 'arte.png');
const VB = arg('vb', null);
const FUNDO = arg('fundo', '#F5F4EF');
const LARG = +arg('larg', 700);

const svgs = [];
// Dois SVG na MESMA página com os mesmos ids é armadilha: `url(#kTorso)` do
// segundo resolve no clipPath do primeiro, e o desenho sai errado sem nenhum
// erro. bit-rig.svg e bit-base.svg compartilham quase todos os ids de
// propósito — lado a lado, o corpo nu saía preto, porque seus recortes
// pegavam os do rig e o contorno preto (que é o path sem fill) ficava à mostra.
// Por isso cada painel além do primeiro ganha prefixo próprio nos ids.
const prefixa = (s, n) => s
  .replace(/\bid="([^"]+)"/g, (m, id) => `id="a${n}_${id}"`)
  .replace(/url\(#([^)"']+)\)/g, (m, id) => `url(#a${n}_${id})`)
  .replace(/(\bhref=")#([^"]+)"/g, (m, a, id) => `${a}#a${n}_${id}"`);

for (const [k, f] of arquivos.entries()) {
  // o nome dado fica na legenda; quem lê é acharArte, que sabe achar em public/
  let s = await readFile(acharArte(f), 'utf8');
  s = s.replace(/<\?xml[^>]*\?>/, '');
  if (k > 0) s = prefixa(s, k);
  if (VB) s = s.replace(/viewBox="[^"]*"/, `viewBox="${VB}"`);
  s = s.replace(/<svg([^>]*)>/, (m, at) =>
    `<svg${at.replace(/\swidth="[^"]*"/, '').replace(/\sheight="[^"]*"/, '')} width="${LARG}">`);
  svgs.push({ nome: f, svg: s });
}

const pagina = `<!doctype html><meta charset="utf-8">
<body style="margin:0;background:${FUNDO};display:flex;gap:12px;align-items:flex-start;font:12px Helvetica">
${svgs.map(s => `<figure style="margin:0"><figcaption style="padding:6px 2px;color:#555">${s.nome}</figcaption>${s.svg}</figure>`).join('')}
</body>`;

const srv = await start(process.cwd());
const b = await launch({ width: LARG * svgs.length + 40, height: Math.round(LARG * 1024 / 998) + 60 });
try {
  await b.navigate(`data:text/html;charset=utf-8,${encodeURIComponent(pagina)}`);
  await b.evaluate(`new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))`);
  const cx = await b.evaluate(`(()=>{const r=document.body.getBoundingClientRect();
    return {x:0,y:0,width:Math.ceil(document.body.scrollWidth),height:Math.ceil(document.body.scrollHeight)};})()`);
  const png = await b.screenshot(cx);
  writeFileSync(SAIDA, png);
  console.log(`gravado ${SAIDA} (${svgs.map(s => s.nome).join(' | ')})`);
} finally { await b.close(); srv.close(); }
