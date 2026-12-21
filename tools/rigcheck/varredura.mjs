// tools/rigcheck/varredura.mjs — varre o rig em MOVIMENTO e cata defeito.
//
// O harness fotografa poses estáticas. Boa parte dos defeitos do BIT só
// aparece no meio do movimento: junta que abre fenda, contorno que descola da
// arte, ponto que dispara para longe. Esta varredura roda cada animação e cada
// osso ao longo da sua faixa de giro, e mede a geometria quadro a quadro.
//
// O que ela procura, tudo por medição e não por olho:
//
//   FENDA    duas peças que se tocam em repouso se afastam mais que o limite
//   DISPARO  ponto que anda muito mais que a mediana dos vizinhos no mesmo
//            quadro — assinatura de peso errado, e é o que faz "distorcer tudo"
//   SALTO    ponto que pula entre quadros consecutivos de uma animação suave
//
// uso: node tools/rigcheck/varredura.mjs [--png dir]
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { servirEstudio, LOGIC } from './estudio.mjs';
import { launch } from './cdp.mjs';

const pngIdx = process.argv.indexOf('--png');
const PNG_DIR = pngIdx > 0 ? process.argv[pngIdx + 1] : null;
const rigIdx = process.argv.indexOf('--rig');
const RIG = rigIdx > 0 ? process.argv[rigIdx + 1] : null;   // --rig base varre o corpo nu

// osso -> faixa de giro que faz sentido exercitar
const OSSOS = {
  bone_torso: [-20, 20], bone_head: [-40, 40],
  bone_armL: [-100, 100], bone_armL_fore: [0, 130], bone_handL: [-60, 60],
  bone_armR: [-100, 100], bone_armR_fore: [0, 130], bone_handR: [-60, 60],
  bone_legL: [-40, 60], bone_legL_shin: [0, 90], bone_footL: [-30, 30],
  bone_legR: [-40, 60], bone_legR_shin: [0, 90], bone_footR: [-30, 30],
  bone_tail: [-60, 90],
};
const PASSOS = 7;

const q = (s) => JSON.stringify(s);
const settle = (b) => b.evaluate(`new Promise(r => { let n=0;
  const t=()=>(++n<4?requestAnimationFrame(t):setTimeout(()=>r(1),25)); requestAnimationFrame(t); })`);
const CHIP = (l, on) => `(() => {
  const b=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===${q(l)});
  if(!b) return 'x'; if((getComputedStyle(b).backgroundColor==='rgb(249, 187, 19)')===${on}) return 'ja';
  b.click(); return 'ok'; })()`;
const CLICK = (l) => `(() => {
  const b=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===${q(l)});
  if(!b) return 'x'; b.click(); return 'ok'; })()`;
const POR = (osso, g) => `(() => { const s=${LOGIC};
  if(!s.pose[${q(osso)}]) return 'sem osso'; s.pose[${q(osso)}].r=${g}; s.repaint(); return 'ok'; })()`;
const ZERA = `(() => { const s=${LOGIC};
  for(const b in s.pose){ s.pose[b].r=0; s.pose[b].tx=0; s.pose[b].ty=0; } s.repaint(); return 'ok'; })()`;
const LER = `(() => { const o={};
  for(const p of document.querySelectorAll('defs path[id]')) o[p.id]=p.getAttribute('d'); return o; })()`;

const nums = (d) => (d.match(/-?\d*\.?\d+/g) || []).map(Number);
const mediana = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] ?? 0; };

const achados = [];
const srv = await servirEstudio();
const b = await launch({ width: 1280, height: 800 });
try {
  if (PNG_DIR) await mkdir(PNG_DIR, { recursive: true });
  await b.navigate(srv.url(RIG));
  await b.evaluate(`(async () => { for(let i=0;i<200;i++){
    const p=document.querySelector('defs path#p0_torso');
    if(p&&(p.getAttribute('d')||'').length>100) return 'ok';
    await new Promise(r=>setTimeout(r,100)); } throw new Error('nao carregou'); })()`);
  for (const [l, v] of [['Cauda balançando', false], ['Piscar', false], ['⏹', true], ['Ocultar cauda', false]]) {
    await b.evaluate(CHIP(l, v)); await settle(b);
  }
  await b.evaluate(CLICK('T-Pose')); await settle(b);

  const box = PNG_DIR ? await b.evaluate(`(() => { const r=document.querySelector('[data-screen-label="Palco"]').getBoundingClientRect();
    return {x:Math.round(r.x),y:Math.round(r.y),width:Math.round(r.width),height:Math.round(r.height)}; })()`) : null;

  for (const [osso, [lo, hi]] of Object.entries(OSSOS)) {
    await b.evaluate(ZERA); await settle(b);
    const base = await b.evaluate(LER);
    let anterior = base;
    const prevPasso = new Map(); // deslocamento por ponto no passo anterior, por path
    for (let s = 0; s <= PASSOS; s++) {
      const g = lo + ((hi - lo) * s) / PASSOS;
      const r = await b.evaluate(POR(osso, +g.toFixed(1)));
      if (r !== 'ok') break;
      await settle(b);
      const agora = await b.evaluate(LER);

      for (const id of Object.keys(base)) {
        const x0 = nums(base[id]), x1 = nums(agora[id]), xp = nums(anterior[id]);
        if (x0.length !== x1.length) continue;

        // Deslocamento em relação ao repouso, ponto a ponto.
        const desloc = [];
        for (let i = 0; i < x0.length; i += 2) desloc.push(Math.hypot(x1[i] - x0[i], x1[i + 1] - x0[i + 1]));

        // RASGO: vizinhos no MESMO path andando distâncias muito diferentes.
        //
        // Comparar o pico com a mediana do path era errado: numa rotação, o
        // deslocamento cresce com a distância ao pivô, então a ponta do braço
        // anda dezenas de vezes mais que o ombro — e isso é correto. O que não
        // pode acontecer é dois pontos VIZINHOS do contorno se separarem: é
        // isso que rasga a silhueta, e é o que se vê como "distorce tudo".
        // Só conta como vizinhança quem está JUNTO em repouso. Sem esta
        // guarda o índice mente: o fluxo de números mistura pontos de
        // controle com âncoras, e dois índices consecutivos podem estar em
        // subpaths diferentes ou a centenas de pixels um do outro. Era isso
        // que fazia a métrica acusar 138px de rasgo no joelho, que renderiza
        // perfeito.
        const VIZINHO = 25;
        let piorPar = 0, ondePar = -1;
        for (let k = 1; k < desloc.length; k++) {
          const dx = x0[k * 2] - x0[(k - 1) * 2], dy = x0[k * 2 + 1] - x0[(k - 1) * 2 + 1];
          if (Math.hypot(dx, dy) > VIZINHO) continue;
          const dif = Math.abs(desloc[k] - desloc[k - 1]);
          if (dif > piorPar) { piorPar = dif; ondePar = k; }
        }
        if (piorPar > 40) {
          // A posição EM REPOUSO do par é o que identifica a junta. O índice
          // sozinho não serve: cada cópia foi editada separadamente, então o
          // mesmo defeito aparece com número diferente em cada uma.
          const rx = x0[ondePar * 2], ry = x0[ondePar * 2 + 1];
          achados.push({ tipo: 'RASGO', osso, grau: +g.toFixed(0), id,
            onde: [Math.round(rx), Math.round(ry)],
            // O número é a DIFERENÇA DE DESLOCAMENTO entre os dois vizinhos,
            // não a distância entre eles: eles estão a menos de 25px um do
            // outro em repouso e andaram 46px diferente, e é isso que rasga.
            // A redação antiga ("46px entre vizinhos em repouso") lia como se
            // a arte já viesse com o vão.
            detalhe: `${piorPar.toFixed(0)}px de deslocamento a mais que o vizinho, com raiz em (${Math.round(rx)},${Math.round(ry)})` });
        }

        // TRANCO: aceleração fora de escala entre passos iguais de giro.
        //
        // Antes eu comparava pixels com graus, que não é comparação nenhuma:
        // um ponto a 300px do pivô percorre ~150px num passo de 29°, sem nada
        // de errado. Num giro em passos iguais o deslocamento por passo de
        // cada ponto é quase constante, então o sinal honesto é a variação
        // desse deslocamento em relação ao passo anterior DO MESMO ponto.
        if (xp.length === x1.length && s >= 2) {
          const dNow = [], dPrev = prevPasso.get(id) || [];
          for (let i = 0; i < x1.length; i += 2) dNow.push(Math.hypot(x1[i] - xp[i], x1[i + 1] - xp[i + 1]));
          if (dPrev.length === dNow.length) {
            let pior = 0;
            for (let k = 0; k < dNow.length; k++) {
              const acel = dNow[k] - dPrev[k];
              if (acel > pior) pior = acel;
            }
            const tipico = mediana(dNow.filter((v) => v > 0.01)) || 1;
            if (pior > 30 && pior > tipico * 6) {
              achados.push({ tipo: 'TRANCO', osso, grau: +g.toFixed(0), id,
                detalhe: `um ponto acelera ${pior.toFixed(0)}px num passo em que o típico anda ${tipico.toFixed(0)}px` });
            }
          }
          prevPasso.set(id, dNow);
        } else if (xp.length === x1.length) {
          const dNow = [];
          for (let i = 0; i < x1.length; i += 2) dNow.push(Math.hypot(x1[i] - xp[i], x1[i + 1] - xp[i + 1]));
          prevPasso.set(id, dNow);
        }
      }
      anterior = agora;
      if (PNG_DIR && (s === 0 || s === PASSOS)) {
        await writeFile(join(PNG_DIR, `${osso}_${s === 0 ? 'min' : 'max'}.png`), await b.screenshot(box));
      }
    }
  }
  await b.evaluate(ZERA); await settle(b);
} finally { await b.close(); srv.close(); }

// agrupa por tipo+osso+path, para o relatório não virar lista de mil linhas
const chave = (a) => `${a.tipo}|${a.osso}|${a.id}`;
const grupos = new Map();
for (const a of achados) {
  const k = chave(a);
  if (!grupos.has(k)) grupos.set(k, { ...a, n: 0, pior: a.detalhe });
  grupos.get(k).n++;
}
const lista = [...grupos.values()].sort((x, y) => y.n - x.n);
console.log(`${achados.length} ocorrência(s) em ${lista.length} combinação(ões) osso×path\n`);
for (const g of lista) console.log(`${g.tipo.padEnd(8)} ${g.osso.padEnd(16)} ${g.id.padEnd(11)} ×${String(g.n).padStart(2)}  ${g.pior}`);
if (!lista.length) console.log('nenhum disparo nem salto acima dos limites');
if (PNG_DIR) console.log(`\npngs em ${PNG_DIR}`);
process.exit(lista.length ? 1 : 0);
