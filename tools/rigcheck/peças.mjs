// tools/rigcheck/peças.mjs — transforma cada cópia do contorno do corpo numa
// peça que carrega só a própria região.
//
// 59% dos pontos de cada cópia estão longe do recorte da faixa: deformados a
// cada quadro e jogados fora. Tirar isso exige fechar a peça de algum jeito, e
// a escolha do fecho é tudo:
//
//   corda reta entre as pontas  -> atravessa o recorte, vira aresta visível
//   volta pela borda do recorte -> fica FORA, invisível por construção
//
// Este usa a segunda. O caminho de volta corre sobre o recorte inflado a
// partir do seu centro, então está garantidamente fora dele: o que o recorte
// revela não muda um pixel, e é o portão de pixel que confere isso.
//
// uso: node tools/rigcheck/peças.mjs [margem=20] [--escrever]
import { readFile, writeFile } from 'node:fs/promises';
import { servirEstudio } from './estudio.mjs';
import { launch } from './cdp.mjs';
import { arte } from './caminhos.mjs';

const FAIXAS = [
  ['p0_torso', 'kTorso'], ['p0_armL', 'kArmL'], ['p0_armR', 'kArmR'],
  ['p0_legL', 'kLegL'], ['p0_legR', 'kLegR'],
];
const MARGEM = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 20);
const ESCREVER = process.argv.includes('--escrever');

const srv = await servirEstudio();
const b = await launch({ width: 1280, height: 800 });
let res = {};
try {
  await b.navigate(srv.url());
  await b.evaluate(`(async () => { for(let i=0;i<200;i++){
    const p=document.querySelector('defs path#p0_torso');
    if(p&&(p.getAttribute('d')||'').length>100) return 'ok';
    await new Promise(r=>setTimeout(r,100)); } throw new Error('nao carregou'); })()`);

  res = await b.evaluate(`(() => {
    const svg = document.querySelector('[data-screen-label="Palco"] svg');
    const NS = 'http://www.w3.org/2000/svg';
    const pt = svg.createSVGPoint();
    const MARGEM = ${MARGEM};

    const parse = (d) => {
      const t = d.match(/[A-Za-z]|-?\\d*\\.?\\d+(?:e-?\\d+)?/g) || [];
      const o = []; let i = 0; const n = () => parseFloat(t[i++]);
      while (i < t.length) { const c = t[i];
        if (c === 'M' || c === 'L') { i++; o.push({ c, p: [[n(), n()]] }); }
        else if (c === 'C') { i++; o.push({ c, p: [[n(), n()], [n(), n()], [n(), n()]] }); }
        else if (c === 'Z') { i++; o.push({ c: 'Z', p: [] }); }
        else return null; }
      return o;
    };
    const f = (v) => String(Math.round(v * 100) / 100);
    const toD = (cs) => cs.map((c) => c.c === 'Z' ? 'Z' : c.c + c.p.map((p) => f(p[0]) + ' ' + f(p[1])).join(' ')).join('');

    const out = {};
    for (const [copia, clip] of ${JSON.stringify(FAIXAS)}) {
      const src = svg.querySelector('#' + copia);
      const cp = svg.querySelector('#' + clip + ' path');
      if (!src || !cp) { out[copia] = { erro: 'nao achei ' + copia + ' / ' + clip }; continue; }

      const teste = document.createElementNS(NS, 'path');
      teste.setAttribute('d', cp.getAttribute('d'));
      svg.appendChild(teste);
      const dentro = (x, y) => { pt.x = x; pt.y = y; return teste.isPointInFill(pt); };
      const perto = (x, y) => {
        if (dentro(x, y)) return true;
        for (let r = 5; r <= MARGEM; r += 5)
          for (let a = 0; a < 16; a++)
            if (dentro(x + r * Math.cos(a * Math.PI / 8), y + r * Math.sin(a * Math.PI / 8))) return true;
        return false;
      };

      // borda de volta: o recorte inflado a partir do proprio centro, amostrado
      // ao longo do comprimento. Inflar garante que cada amostra esta fora.
      const L = teste.getTotalLength();
      const cen = (() => { let sx = 0, sy = 0, n = 0;
        for (let s = 0; s < L; s += L / 64) { const q = teste.getPointAtLength(s); sx += q.x; sy += q.y; n++; }
        return [sx / n, sy / n]; })();
      const N = 72;
      const borda = [];
      for (let i = 0; i < N; i++) {
        const q = teste.getPointAtLength((i / N) * L);
        const dx = q.x - cen[0], dy = q.y - cen[1], h = Math.hypot(dx, dy) || 1;
        borda.push([q.x + (dx / h) * MARGEM * 1.6, q.y + (dy / h) * MARGEM * 1.6]);
      }
      const foraTodas = borda.every((p) => !dentro(p[0], p[1]));

      const cmds = parse(src.getAttribute('d'));
      if (!cmds) { teste.remove(); out[copia] = { erro: 'd nao suportado' }; continue; }
      const ULT = cmds.length - 1;
      const anc = (k) => cmds[k].p[cmds[k].p.length - 1];
      const manter = [];
      for (let k = 0; k < ULT; k++) manter.push(perto(anc(k)[0], anc(k)[1]));

      // trechos mantidos, ja considerando a volta pela costura do path fechado
      const idx = manter.map((m, i) => [i, m]).filter(([, m]) => m).map(([i]) => i);
      if (!idx.length) { teste.remove(); out[copia] = { erro: 'nada perto do recorte' }; continue; }
      const runs = [];
      let st = idx[0], pv = idx[0];
      for (const k of idx.slice(1)) { if (k === pv + 1) pv = k; else { runs.push([st, pv]); st = pv = k; } }
      runs.push([st, pv]);

      // indice da amostra de borda mais proxima de um ponto
      const maisPerto = (p) => { let mi = 0, md = Infinity;
        for (let i = 0; i < N; i++) { const d = Math.hypot(borda[i][0] - p[0], borda[i][1] - p[1]);
          if (d < md) { md = d; mi = i; } } return mi; };

      // peca = para cada trecho: entra no trecho, sai pela borda inflada e
      // volta ate o comeco do proximo trecho. Tudo o que nao e trecho corre
      // fora do recorte, entao nao pinta nada.
      const saida = [];
      for (let r = 0; r < runs.length; r++) {
        const [i, j] = runs[r];
        const ini = anc(i === 0 ? ULT - 1 : i - 1);
        if (r === 0) saida.push({ c: 'M', p: [ini] });
        else saida.push({ c: 'L', p: [ini] });
        for (let k = i; k <= j; k++) saida.push(cmds[k]);
        // caminha pela borda do fim deste trecho ate o inicio do proximo
        const prox = runs[(r + 1) % runs.length];
        const a = maisPerto(anc(j));
        const bIdx = maisPerto(anc(prox[0] === 0 ? ULT - 1 : prox[0] - 1));
        let i2 = a;
        for (let passo = 0; passo < N; passo++) {
          i2 = (i2 + 1) % N;
          saida.push({ c: 'L', p: [borda[i2]] });
          if (i2 === bIdx) break;
        }
      }
      saida.push({ c: 'Z', p: [] });
      teste.remove();
      out[copia] = { d: toD(saida), antes: cmds.length, depois: saida.length,
                     trechos: runs.length, bordaFora: foraTodas };
    }
    return out;
  })()`);
} finally { await b.close(); srv.close(); }

let erro = 0;
console.log(`margem ${MARGEM}px\n`);
console.log('faixa       comandos ->  novos  trechos  borda fora do recorte');
for (const [copia] of FAIXAS) {
  const r = res[copia];
  if (r.erro) { console.log(`${copia.padEnd(10)} ERRO: ${r.erro}`); erro++; continue; }
  if (!r.bordaFora) { console.log(`${copia.padEnd(10)} ERRO: borda de volta encosta no recorte`); erro++; continue; }
  console.log(`${copia.padEnd(10)} ${String(r.antes).padStart(8)} -> ${String(r.depois).padStart(5)} ${String(r.trechos).padStart(8)}  sim`);
}
if (erro) { console.log(`\n${erro} faixa(s) com problema — nada escrito`); process.exit(2); }
if (!ESCREVER) { console.log('\n(simulação — passe --escrever para aplicar)'); process.exit(0); }

let svg = await readFile(arte('bit-rig.svg'), 'utf8');
for (const [copia] of FAIXAS) {
  const re = new RegExp(`(<path id="${copia}"[^>]*?\\sd=")([^"]*)(")`);
  if (!re.test(svg)) { console.error('nao achei para substituir: ' + copia); process.exit(2); }
  svg = svg.replace(re, (m, a, _d, z) => a + res[copia].d + z);
}
await writeFile(arte('bit-rig.svg'), svg);
console.log('\nbit-rig.svg reescrito');
