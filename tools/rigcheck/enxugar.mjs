// tools/rigcheck/enxugar.mjs — tira de cada cópia do contorno do corpo a
// geometria que o próprio recorte da faixa nunca poderia revelar.
//
// Cada faixa `skin_*` carrega uma cópia do contorno inteiro e mostra só o
// pedaço dentro da sua cápsula. O resto é deformado a cada quadro e jogado
// fora: medido em 59% dos pontos. Aqui esse resto sai do arquivo.
//
// A regra de segurança é a ponte. Ao remover um trecho distante, o que fica no
// lugar é uma reta entre as duas pontas vizinhas. Se essa reta passar DENTRO
// do recorte, ela vira aresta visível e muda a silhueta — então o trecho é
// mantido. Só sai o que pode sair sem tocar no que se vê.
//
// uso: node tools/rigcheck/enxugar.mjs [margem=25] [--escrever]
import { readFile, writeFile } from 'node:fs/promises';
import { servirEstudio } from './estudio.mjs';
import { launch } from './cdp.mjs';
import { arte } from './caminhos.mjs';

const FAIXAS = [
  ['p0_torso', 'kTorso'], ['p0_armL', 'kArmL'], ['p0_armR', 'kArmR'],
  ['p0_legL', 'kLegL'], ['p0_legR', 'kLegR'],
];
const MARGEM = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 25);
const ESCREVER = process.argv.includes('--escrever');

const srv = await servirEstudio();
const b = await launch({ width: 1280, height: 800 });
let novos = {};
try {
  await b.navigate(srv.url());
  await b.evaluate(`(async () => { for(let i=0;i<200;i++){
    const p=document.querySelector('defs path#p0_torso');
    if(p&&(p.getAttribute('d')||'').length>100) return 'ok';
    await new Promise(r=>setTimeout(r,100)); } throw new Error('nao carregou'); })()`);

  novos = await b.evaluate(`(() => {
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

    const res = {};
    for (const [copia, clip] of ${JSON.stringify(FAIXAS)}) {
      const src = svg.querySelector('#' + copia);
      const cp = svg.querySelector('#' + clip + ' path');
      if (!src || !cp) { res[copia] = { erro: 'nao achei ' + copia + ' / ' + clip }; continue; }
      const teste = document.createElementNS(NS, 'path');
      teste.setAttribute('d', cp.getAttribute('d'));
      svg.appendChild(teste);
      const inFill = (x, y) => { pt.x = x; pt.y = y; return teste.isPointInFill(pt); };
      const pertoDoClip = (x, y) => {
        if (inFill(x, y)) return true;
        for (let r = 5; r <= MARGEM; r += 5)
          for (let a = 0; a < 16; a++)
            if (inFill(x + r * Math.cos(a * Math.PI / 8), y + r * Math.sin(a * Math.PI / 8))) return true;
        return false;
      };

      const cmds = parse(src.getAttribute('d'));
      if (!cmds) { teste.remove(); res[copia] = { erro: 'd nao suportado' }; continue; }
      const ULT = cmds.length - 1; // Z
      const anc = (k) => cmds[k].p[cmds[k].p.length - 1];
      const manter = cmds.map((c, k) => c.c === 'Z' ? true : pertoDoClip(anc(k)[0], anc(k)[1]));

      // trechos contiguos de comandos descartaveis (sem contar o Z)
      const fora = [];
      let k = 0;
      while (k < ULT) {
        if (manter[k]) { k++; continue; }
        let j = k; while (j + 1 < ULT && !manter[j + 1]) j++;
        fora.push([k, j]); k = j + 1;
      }

      // Remover [i..j] significa: some tambem o comando j+1 (seus pontos de
      // controle foram desenhados para sair de anc(j)) e no lugar entra uma
      // reta ate anc(j+1). A ponte vai de anc(i-1) ate anc(j+1).
      const aprovados = [];
      let recusados = 0;
      for (const [i, j] of fora) {
        if (i === 0 || j + 1 >= ULT) { recusados++; continue; } // encosta na costura: nao mexe
        const a = anc(i - 1), c = anc(j + 1);
        let cruza = false;
        const passos = Math.max(8, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / 4));
        for (let s = 0; s <= passos && !cruza; s++) {
          const t2 = s / passos;
          if (inFill(a[0] + (c[0] - a[0]) * t2, a[1] + (c[1] - a[1]) * t2)) cruza = true;
        }
        if (cruza) { recusados++; continue; }
        aprovados.push([i, j]);
      }

      // aplica de tras para frente, para os indices nao andarem
      const saida = cmds.slice();
      let removidos = 0;
      for (const [i, j] of aprovados.slice().reverse()) {
        const destino = saida[j + 1].p[saida[j + 1].p.length - 1];
        saida.splice(i, j + 2 - i, { c: 'L', p: [destino] });
        removidos += j + 2 - i - 1;
      }
      teste.remove();
      res[copia] = { d: toD(saida), antes: cmds.length, depois: saida.length, removidos, recusados,
                     dentroOuPerto: manter.filter(Boolean).length - 1, total: ULT };
    }
    return res;
  })()`);
} finally { await b.close(); srv.close(); }

let erro = 0;
console.log(`margem ${MARGEM}px\n`);
console.log('faixa       comandos    ->  removidos  trechos recusados');
for (const [copia] of FAIXAS) {
  const r = novos[copia];
  if (r.erro) { console.log(`${copia}: ${r.erro}`); erro++; continue; }
  console.log(`${copia.padEnd(10)} ${String(r.antes).padStart(8)} -> ${String(r.depois).padStart(3)} ${String(r.removidos).padStart(10)} ${String(r.recusados).padStart(10)}`);
}
if (erro) process.exit(2);

if (!ESCREVER) { console.log('\n(simulação — passe --escrever para aplicar)'); process.exit(0); }

let svg = await readFile(arte('bit-rig.svg'), 'utf8');
for (const [copia] of FAIXAS) {
  const re = new RegExp(`(<path id="${copia}"[^>]*?\\sd=")([^"]*)(")`);
  if (!re.test(svg)) { console.error('nao achei para substituir: ' + copia); process.exit(2); }
  svg = svg.replace(re, (m, a, _d, z) => a + novos[copia].d + z);
}
await writeFile(arte('bit-rig.svg'), svg);
console.log('\nbit-rig.svg reescrito');
