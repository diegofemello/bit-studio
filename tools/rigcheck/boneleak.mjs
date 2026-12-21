// tools/rigcheck/boneleak.mjs — mede vazamento de influencia de um osso.
//
// Pergunta que responde: girando SO este osso, quanta geometria de OUTRAS
// partes do corpo se move junto? Le o `d` que skin.js escreve em cada path de
// <defs> antes e depois de girar, e conta pontos deslocados.
//
// Por que geometria e nao pixel: a arte do proprio apendice passa por cima do
// corpo quando gira, entao o diff de pixel mistura "a peca se moveu" (certo)
// com "o corpo foi arrastado junto" (errado). O `d` nao tem essa ambiguidade —
// um ponto do contorno do tronco que muda quando so a cauda girou e vazamento,
// ponto final.
//
// uso: node tools/rigcheck/boneleak.mjs [osso] [graus] [pose]
//      node tools/rigcheck/boneleak.mjs --todos [graus] [pose]
import { servirEstudio, LOGIC } from './estudio.mjs';
import { launch } from './cdp.mjs';

const APENDICES = ['bone_tail', 'bone_head', 'bone_footL', 'bone_footR', 'bone_handL', 'bone_handR'];
const args = process.argv.slice(2);
const TODOS = args[0] === '--todos';
const OSSOS = TODOS ? APENDICES : [args[0] || 'bone_tail'];
const GRAUS = Number(args[1] ?? 90);
// T-Pose por padrao, e a escolha importa: as faixas de distancia comparam a
// posicao POSADA de cada ponto com o pivo/tip do osso, que estao em espaco de
// repouso. Em qualquer pose que mova o membro (em "Estático padrão" os bracos
// descem), os dois referenciais divergem e a distancia vira ficcao — a mao
// aparecia a 400px do proprio osso. So na T-pose os dois coincidem.
const POSE = args[2] || 'T-Pose';
if (!Number.isFinite(GRAUS)) { console.error('graus precisa ser numero'); process.exit(2); }

const q = (s) => JSON.stringify(s);
const settle = (b) => b.evaluate(`new Promise(r => {
  let n = 0;
  const tick = () => (++n < 4 ? requestAnimationFrame(tick) : setTimeout(() => r(1), 30));
  requestAnimationFrame(tick);
})`);

const SET_CHIP = (label, ligado) => `(() => {
  const b = [...document.querySelectorAll('button')].find(el => el.textContent.trim() === ${q(label)});
  if (!b) return 'nao-encontrado: ' + ${q(label)};
  if ((getComputedStyle(b).backgroundColor === 'rgb(249, 187, 19)') === ${ligado ? 'true' : 'false'}) return 'ja-estava';
  b.click(); return 'clicou';
})()`;
const CLICK = (label) => `(() => {
  const b = [...document.querySelectorAll('button')].find(el => el.textContent.trim() === ${q(label)});
  if (!b) return 'nao-encontrado: ' + ${q(label)};
  b.click(); return 'ok';
})()`;

const SET_BONE = (osso, graus) => `(() => {
  const s = ${LOGIC};
  if (!s) return 'componente nao encontrado';
  if (!s.pose[${q(osso)}]) return 'osso inexistente: ' + ${q(osso)};
  s.pose[${q(osso)}].r = ${graus};
  s.repaint();
  return 'ok';
})()`;
const LER = `(() => {
  const o = {};
  for (const p of document.querySelectorAll('defs path[id]')) o[p.id] = p.getAttribute('d');
  return o;
})()`;

// pivo/tip do osso, para medir deslocamento em funcao da distancia ao osso
const EIXO = (osso) => `(() => {
  const s = ${LOGIC};
  if (!s || !s.BONES || !s.BONES[${q(osso)}]) return null;
  return {
    a: s.BONES[${q(osso)}].pivot, b: s.BONES[${q(osso)}].tip,
    // raio declarado da regiao: fora dele o peso deveria ser zero, entao
    // e ele — nao um numero escolhido a dedo — que define o que e vazamento
    r: (s.SKIN_REGION[${q(osso)}] || {}).r ?? null,
    noCampo: s.SKIN_BONES.includes(${q(osso)}),
  };
})()`;

function distSeg(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  let t = l2 ? ((x - ax) * dx + (y - ay) * dy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
}

const nums = (d) => (d.match(/-?\d*\.?\d+/g) || []).map(Number);

const srv = await servirEstudio();
const b = await launch({ width: 1280, height: 800 });
let vazando = 0;
try {
  await b.navigate(srv.url());
  await b.evaluate(`(async () => {
    for (let i = 0; i < 200; i++) {
      const p = document.querySelector('defs path#p0_torso');
      if (p && (p.getAttribute('d') || '').length > 100) return 'ready';
      await new Promise(r => setTimeout(r, 100));
    }
    throw new Error('rig nao carregou');
  })()`);
  for (const [l, v] of [['Cauda balançando', false], ['Piscar', false], ['⏹', true]]) {
    const r = await b.evaluate(SET_CHIP(l, v));
    if (String(r).startsWith('nao-encontrado')) throw new Error(r);
    await settle(b);
  }

  for (const osso of OSSOS) {
    // pose limpa a cada osso: applyPose reseta a pose inteira, entao um osso
    // nao herda o angulo aplicado no anterior
    const r = await b.evaluate(CLICK(POSE));
    if (r !== 'ok') throw new Error(r);
    await settle(b);

    const ok0 = await b.evaluate(SET_BONE(osso, 0));
    if (ok0 !== 'ok') throw new Error(`${osso}: ${ok0}`);
    await settle(b);
    const antes = await b.evaluate(LER);

    const ok1 = await b.evaluate(SET_BONE(osso, GRAUS));
    if (ok1 !== 'ok') throw new Error(`${osso}: ${ok1}`);
    await settle(b);
    const depois = await b.evaluate(LER);

    const eixo = await b.evaluate(EIXO(osso));
    const linhas = [];
    let total = 0, maxGeral = 0;
    // Contagem bruta mistura duas coisas diferentes: o contorno do PROPRIO
    // apendice se mover (certo — a cabeca girou, a cabeca acompanha) e o
    // contorno de OUTRAS partes ser arrastado junto (errado). O que separa as
    // duas e a distancia do ponto ao osso em repouso: perto e a peca, longe e
    // vazamento. Por isso o relatorio sai em faixas de distancia — uma capsula
    // saudavel tem deslocamento decaindo a zero antes do fim do seu raio.
    const FAIXAS = [0, 100, 200, 300, 400, 600, 1e9];
    const balde = FAIXAS.slice(1).map(() => ({ n: 0, max: 0 }));
    for (const id of Object.keys(antes)) {
      const x = nums(antes[id]), y = nums(depois[id]);
      if (x.length !== y.length) { linhas.push(`  ${id.padEnd(12)} ESTRUTURA MUDOU`); continue; }
      let mov = 0, max = 0;
      for (let i = 0; i < x.length; i += 2) {
        const d = Math.hypot(x[i] - y[i], x[i + 1] - y[i + 1]);
        if (d > 0.01) {
          mov++; if (d > max) max = d;
          if (eixo && id === 'p0_torso') { // uma copia so: as 5 sao identicas
            const dist = distSeg(x[i], x[i + 1], eixo.a[0], eixo.a[1], eixo.b[0], eixo.b[1]);
            const k = FAIXAS.findIndex((f, j) => j > 0 && dist < f) - 1;
            if (k >= 0) { balde[k].n++; if (d > balde[k].max) balde[k].max = d; }
          }
        }
      }
      if (mov) {
        total += mov;
        if (max > maxGeral) maxGeral = max;
        linhas.push(`  ${id.padEnd(12)} ${String(mov).padStart(5)} de ${String(x.length / 2).padStart(4)} pontos, ate ${max.toFixed(1)}px`);
      }
    }
    // Vazamento nao e "algo se moveu" — o contorno do proprio apendice DEVE
    // acompanhar o osso. Vazamento e movimento ALEM do alcance declarado da
    // regiao: fora do raio `r` o peso deveria ser zero, entao qualquer
    // deslocamento la e influencia que o osso nao deveria ter. A folga de 10%
    // cobre o arredondamento da mistura na borda.
    const alcance = eixo && eixo.r ? eixo.r * 1.1 : null;
    let fora = 0, foraMax = 0;
    if (alcance) {
      balde.forEach((x, i) => { if (x.n && FAIXAS[i] >= alcance) { fora += x.n; if (x.max > foraMax) foraMax = x.max; } });
    }

    console.log(`\n== ${osso} girado ${GRAUS}° em "${POSE}"`);
    if (total === 0) console.log('  nada mais se move — apendice isolado');
    else {
      if (!eixo || !eixo.noCampo) console.log('  (fora do campo de pesos: qualquer movimento aqui e do proprio grupo)');
      else if (fora) vazando++;
      linhas.forEach((l) => console.log(l));
      console.log(`  TOTAL ${total} pontos, deslocamento maximo ${maxGeral.toFixed(1)}px`);
      console.log(`  por distancia ao osso (contorno p0, 1 copia)${alcance ? `, alcance declarado ${alcance.toFixed(0)}px` : ''}:`);
      balde.forEach((x, i) => {
        if (!x.n) return;
        const fim = FAIXAS[i + 1] === 1e9 ? '+' : `-${FAIXAS[i + 1]}`;
        const marca = alcance && FAIXAS[i] >= alcance ? '  <== VAZAMENTO' : '';
        console.log(`    ${String(FAIXAS[i]) + fim}px do osso: ${String(x.n).padStart(3)} pontos, ate ${x.max.toFixed(1)}px${marca}`);
      });
      if (alcance) {
        console.log(fora
          ? `  VAZA: ${fora} pontos alem do alcance, ate ${foraMax.toFixed(1)}px`
          : '  dentro do alcance declarado — sem vazamento');
      }
    }
  }
} finally { await b.close(); srv.close(); }

// Exit 1 quando ha vazamento: da para usar como portao depois de corrigir.
console.log(`\n${vazando === 0 ? 'LIMPO — nenhum osso influencia geometria alem do proprio alcance' : `${vazando} osso(s) influenciam geometria alem do proprio alcance`}`);
process.exit(vazando === 0 ? 0 : 1);
