// tools/rigcheck/round.mjs — 2 casas decimais SÓ nos paths de <defs>.
// Fora de <defs> não se toca: esses paths são renderizados direto do arquivo e
// arredondar desloca borda. Dentro de <defs>, skin.js reescreve o d a cada frame
// com toFixed(2) (skin.js:187), então a precisão guardada nunca é renderizada e
// o arredondamento é ganho de bytes com risco de pixel zero.
// O viewBox também fica intocado: arredondá-lo reescala a vista inteira.
import { readFile, writeFile } from 'node:fs/promises';

const FILE = 'bit-rig.svg';
const r2 = (s) => s.replace(/-?\d*\.\d+(?:e-?\d+)?/g, (n) => String(Math.round(parseFloat(n) * 100) / 100));
const contaLongos = (s) => [...s.matchAll(/-?\d*\.(\d+)/g)].filter((m) => m[1].length > 2).length;

let svg = await readFile(FILE, 'utf8');
const ini = svg.indexOf('<defs>'), fim = svg.indexOf('</defs>');
if (ini < 0 || fim < 0) { console.error('ABORTAR: <defs> nao encontrado'); process.exit(1); }

const antes = svg.slice(0, ini), defs = svg.slice(ini, fim), depois = svg.slice(fim);
const longosAntes = contaLongos(defs);
let tocados = 0;
const defsNovo = defs.replace(/(<path\b[^>]*?\sd=")([^"]*)(")/g, (m, pre, d, pos) => {
  const curto = r2(d);
  if (curto !== d) tocados++;
  return pre + curto + pos;
});

const saida = antes + defsNovo + depois;
await writeFile(FILE, saida);
console.log(`paths de <defs> arredondados: ${tocados}`);
console.log(`numeros com >2 decimais dentro de <defs>: ${longosAntes} -> ${contaLongos(defsNovo)}`);
console.log(`bytes: ${svg.length} -> ${saida.length} (${svg.length - saida.length} economizados)`);
console.log(`fora de <defs>: intocado de proposito (paths inline e viewBox)`);
