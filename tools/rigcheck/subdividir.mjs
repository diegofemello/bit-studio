// tools/rigcheck/subdividir.mjs — quebra as cordas retas das juntas em
// segmentos curtos, para a malha interpolar em vez de rasgar.
//
// Separar cada apêndice deixou uma corda reta atravessando cada junta
// (pescoço, pulsos, tornozelos, quadril). Os dois pontos de uma corda ficam em
// lados opostos da junta e recebem pesos de ossos diferentes, então voam em
// direções opostas assim que ela gira: é o rasgo de 50 a 250px que a varredura
// acusa, e o que se vê como "movimento que distorce tudo".
//
// Com pontos intermediários, cada um recebe um peso intermediário e a aresta
// acompanha a dobra em vez de se partir. Não muda a forma em repouso — os
// pontos novos ficam exatamente sobre a reta que já existia.
//
// uso: node tools/rigcheck/subdividir.mjs [maxSeg=14] [--escrever]
import { readFile, writeFile } from 'node:fs/promises';

const ALVOS = ['p0_torso', 'p0_armL', 'p0_armR', 'p0_legL', 'p0_legR',
  'p0_head', 'p0_handL', 'p0_handR', 'p0_footL', 'p0_footR', 'p0_tail'];
const MAXSEG = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 14);
const ESCREVER = process.argv.includes('--escrever');

function parse(d) {
  const t = d.match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g) || [];
  const o = []; let i = 0; const n = () => parseFloat(t[i++]);
  while (i < t.length) {
    const c = t[i];
    if (c === 'M' || c === 'L') { i++; o.push({ c, p: [[n(), n()]] }); }
    else if (c === 'C') { i++; o.push({ c, p: [[n(), n()], [n(), n()], [n(), n()]] }); }
    else if (c === 'Z') { i++; o.push({ c: 'Z', p: [] }); }
    else throw new Error('comando nao suportado: ' + c);
  }
  return o;
}
const f = (v) => String(Math.round(v * 100) / 100);
const toD = (cs) => cs.map((c) => c.c === 'Z' ? 'Z' : c.c + c.p.map((p) => f(p[0]) + ' ' + f(p[1])).join(' ')).join('');

let svg = await readFile('bit-rig.svg', 'utf8');
let totalNovos = 0;
const relato = [];

for (const id of ALVOS) {
  const re = new RegExp(`(<path id="${id}"[^>]*?\\sd=")([^"]*)(")`);
  const m = svg.match(re);
  if (!m) { relato.push([id, 'nao achei', 0, 0]); continue; }
  const cmds = parse(m[2]);

  // ponto de partida de cada comando: o fim do anterior (Z volta ao M)
  let inicioSub = null, atual = null;
  const saida = [];
  let novos = 0, cordas = 0;
  for (const c of cmds) {
    if (c.c === 'M') { saida.push(c); atual = c.p[0]; inicioSub = c.p[0]; continue; }
    if (c.c === 'Z') { saida.push(c); atual = inicioSub; continue; }
    if (c.c === 'C') { saida.push(c); atual = c.p[2]; continue; }
    // L: candidato a corda
    const a = atual, b = c.p[0];
    const comp = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (comp <= MAXSEG) { saida.push(c); atual = b; continue; }
    const n = Math.ceil(comp / MAXSEG);
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      saida.push({ c: 'L', p: [[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]] });
    }
    novos += n - 1; cordas++;
    atual = b;
  }
  totalNovos += novos;
  relato.push([id, `${cordas} corda(s)`, cmds.length, saida.length]);
  if (novos) svg = svg.replace(re, (_all, pre, _d, pos) => pre + toD(saida) + pos);
}

console.log(`segmento máximo ${MAXSEG}px\n`);
console.log('path        cordas          comandos');
for (const [id, c, antes, depois] of relato) {
  console.log(`${id.padEnd(11)} ${String(c).padEnd(14)} ${String(antes).padStart(4)} -> ${depois}`);
}
console.log(`\n${totalNovos} ponto(s) intermediário(s) inserido(s) — a forma em repouso não muda`);

if (!ESCREVER) { console.log('(simulação — passe --escrever para aplicar)'); process.exit(0); }
await writeFile('bit-rig.svg', svg);
console.log('bit-rig.svg reescrito');
