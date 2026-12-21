// tools/rigcheck/bandas.mjs — quanto de cada cópia do contorno do corpo é
// geometria MORTA.
//
// Cada faixa `skin_*` carrega uma cópia do contorno do corpo recortada por um
// `clipPath` em forma de cápsula. Só a parte dentro do recorte é pintada; o
// resto é deformado a cada quadro e jogado fora. Este relatório mede esse
// desperdício por faixa — é o número que decide se vale trocar recorte por
// peça de verdade.
import { readFile } from 'node:fs/promises';
import { arte } from './caminhos.mjs';

const FAIXAS = [
  { copia: 'p0_torso', clip: 'kTorso' },
  { copia: 'p0_armL', clip: 'kArmL' },
  { copia: 'p0_armR', clip: 'kArmR' },
  { copia: 'p0_legL', clip: 'kLegL' },
  { copia: 'p0_legR', clip: 'kLegR' },
];

const s = await readFile(arte('bit-rig.svg'), 'utf8');

function ancoras(d) {
  const t = d.match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g) || [];
  const out = [];
  let i = 0;
  const n = () => parseFloat(t[i++]);
  while (i < t.length) {
    const c = t[i];
    if (c === 'M' || c === 'L') { i++; out.push([n(), n()]); }
    else if (c === 'C') { i++; n(); n(); n(); n(); out.push([n(), n()]); }
    else if (c === 'Z') { i++; }
    else throw new Error('comando nao suportado: ' + c);
  }
  return out;
}

// ponto-em-polígono por cruzamentos; o recorte é um polígono fechado simples
function dentro(p, poly) {
  let d = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
}

const dDe = (id) => {
  const m = s.match(new RegExp(`id="${id}"[^>]*?\\sd="([^"]*)"`))
    || s.match(new RegExp(`<clipPath id="${id}"[^>]*>\\s*<path[^>]*\\sd="([^"]*)"`));
  if (!m) throw new Error('nao achei ' + id);
  return m[1];
};

console.log('faixa       pontos  dentro  MORTOS   %morto  trechos');
let totPts = 0, totMortos = 0;
for (const f of FAIXAS) {
  const pts = ancoras(dDe(f.copia));
  const poly = ancoras(dDe(f.clip));
  const idx = pts.map((p, i) => [i, dentro(p, poly)]).filter(([, d]) => d).map(([i]) => i);
  const mortos = pts.length - idx.length;
  totPts += pts.length; totMortos += mortos;

  // Contiguidade decide a técnica de corte. Se a parte visível for UM trecho
  // contíguo (contando a volta pela costura do path fechado), o corte é o
  // mesmo já usado nos apêndices: fatia + corda fechando pela junta. Se for
  // vários trechos soltos, precisaria de recorte booleano de verdade.
  const runs = [];
  if (idx.length) {
    let st = idx[0], pv = idx[0];
    for (const k of idx.slice(1)) { if (k === pv + 1) pv = k; else { runs.push([st, pv]); st = pv = k; } }
    runs.push([st, pv]);
    // trecho que dá a volta pela costura conta como um só
    if (runs.length > 1 && runs[0][0] === 0 && runs[runs.length - 1][1] === pts.length - 1) {
      const ult = runs.pop(); runs[0] = [ult[0], runs[0][1]]; runs[0].volta = true;
    }
  }
  console.log(`${f.copia.padEnd(10)} ${String(pts.length).padStart(6)} ${String(idx.length).padStart(7)} ${String(mortos).padStart(7)} ${(100 * mortos / pts.length).toFixed(0).padStart(7)}% ${String(runs.length).padStart(8)}`);
  for (const r of runs) console.log(`             ${r[0]}..${r[1]} (${(r[1] >= r[0] ? r[1] - r[0] + 1 : pts.length - r[0] + r[1] + 1)} pts)${r.volta ? ' pela costura' : ''}`);
}
console.log(`${'TOTAL'.padEnd(10)} ${String(totPts).padStart(6)} ${String(totPts - totMortos).padStart(7)} ${String(totMortos).padStart(7)} ${(100 * totMortos / totPts).toFixed(0).padStart(7)}%`);

// e as peças rígidas, que não passam por recorte nenhum
const RIGIDAS = ['p0_tail', 'p0_head', 'p0_handL', 'p0_handR', 'p0_footL', 'p0_footR'];
const rig = RIGIDAS.reduce((a, id) => a + ancoras(dDe(id)).length, 0);
console.log(`\npeças rígidas (sem recorte): ${rig} pontos, 0 mortos`);
console.log(`deformados por quadro hoje: ${totPts + rig} pontos, dos quais ${totMortos} são jogados fora`);
