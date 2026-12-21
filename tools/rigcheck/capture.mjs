// tools/rigcheck/capture.mjs — monta cada estado pela UI e grava geometria + PNG.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { servirEstudio } from './estudio.mjs';
import { launch } from './cdp.mjs';
import { CELLS, STAGE_W, STAGE_H } from './matrix.mjs';

const OUT = process.argv[2] ?? 'tools/rigcheck/out/atual';
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
const q = (s) => JSON.stringify(s);

// clica no primeiro <button> cujo texto normalizado casa exatamente
const CLICK_TEXT = (label) => `(() => {
  const want = ${q(label)};
  const b = [...document.querySelectorAll('button')].find(el => el.textContent.trim() === want);
  if (!b) return 'nao-encontrado: ' + want;
  b.click(); return 'ok';
})()`;

// Leva um botao-chip ao estado desejado, em vez de alternar as cegas.
//
// Antes isto era `clickText(b, 'Cauda balançando')`, um TOGGLE: funcionava so
// porque o estado inicial de wag/blink era `true`. No dia em que o padrao do
// estudio mudou para "cauda parada", o mesmo clique passou a LIGAR a
// animacao — e a captura teria gravado um baseline com a cauda em movimento,
// nao-deterministico, sem nenhum erro aparecer. Portao que depende do valor
// inicial de um estado que ele nao controla nao e portao.
//
// O estado do chip esta no style inline (`chip()` em bit/estudio/painel.ts):
// ligado pinta o fundo de #F9BB13, desligado de #2A2926. Le-se o computado
// para nao depender da formatacao do atributo.
const SET_CHIP = (label, ligado) => `(() => {
  const want = ${q(label)};
  const b = [...document.querySelectorAll('button')].find(el => el.textContent.trim() === want);
  if (!b) return 'nao-encontrado: ' + want;
  const aceso = () => getComputedStyle(b).backgroundColor === 'rgb(249, 187, 19)';
  if (aceso() === ${ligado ? 'true' : 'false'}) return 'ja-estava';
  b.click(); return 'clicou';
})()`;

const CHIP_ESTADO = (label) => `(() => {
  const want = ${q(label)};
  const b = [...document.querySelectorAll('button')].find(el => el.textContent.trim() === want);
  if (!b) return 'nao-encontrado';
  return getComputedStyle(b).backgroundColor === 'rgb(249, 187, 19)' ? 'ligado' : 'desligado';
})()`;

const CLICK_TITLE = (title) => `(() => {
  const b = document.querySelector('button[title=' + ${q(JSON.stringify(title))} + ']');
  if (!b) return 'nao-encontrado: ' + ${q(title)};
  b.click(); return 'ok';
})()`;

const LABEL_OF = (prefix) => `(() => {
  const b = [...document.querySelectorAll('button')].find(el => el.textContent.trim().startsWith(${q(prefix)}));
  return b ? b.textContent.trim() : null;
})()`;

// geometria: o d que a malha escreve nos paths de defs, mais a assinatura da arvore renderizada
//
// Tres pontos cegos fechados aqui (achados na revisao, verificados contra
// bit-rig.svg):
//  1. defs tem 38 paths, so 32 com id — os 6 que faltam sao os clip-shapes
//     de fc_head/fc_handL/fc_handR/fc_footL/fc_footR/fc_tail. Sem eles, uma
//     mudanca de coordenada nesses recortes e invisivel para o snapshot.
//     Como nao tem id, a chave usa o id do pai (estavel) + indice entre os
//     irmaos <path> do mesmo pai (tambem estavel: a ordem no DOM nao muda).
//  2. p0 usa fill="url(#gradient_0)" — mudar um stop-color muda a cor do
//     BIT sem tocar em nenhum d. Captura-se offset/cor/opacidade de cada
//     <stop>.
//  3. Os olhos/boca usam <ellipse>/<rect> soltos (nao <path>), e o walk()
//     so registrava id/class/fill/clip-path/href/transform/vis — nenhum
//     atributo que define a forma em si (cx/cy/rx/ry, x/y/width/height).
//
// Um quarto ponto cego, achado depois destes tres: bit-rig.svg tem 150
// <path> no total, so 33 em <defs> (cobertos acima). Os outros 117 sao
// paths inline na arvore renderizada — olhos, boca, sobrancelhas, pelo da
// cabeca, maos, pes, cauda — e o walk() abaixo nunca lia o `d` deles porque
// SHAPE_ATTRS so tinha entrada para ellipse/circle/rect/line/polygon/
// polyline. Cobertura real do portao de geometria era 33/150 = 22%.
// Corrigido adicionando 'path': ['d'] a SHAPE_ATTRS: e o mesmo mecanismo
// generico ja usado para as outras tags, sem chave nova — a posicao no
// percurso de walk() (ordem de documento, deterministica) e o que já
// distingue cada linha da arvore.
const READ_GEOM = `(() => {
  // escopar ao palco: pegar o primeiro <svg> da pagina pode pegar um icone
  const svg = document.querySelector('[data-screen-label="Palco"] svg');
  if (!svg) throw new Error('rigcheck: svg do palco nao encontrado');

  const defs = {};
  for (const p of document.querySelectorAll('defs path')) {
    let key = p.id;
    if (!key) {
      const parent = p.parentElement;
      const parentKey = (parent && parent.id) || (parent ? parent.tagName : 'root');
      const siblings = parent ? [...parent.children].filter((el) => el.tagName === 'path') : [];
      key = parentKey + '>path[' + siblings.indexOf(p) + ']';
    }
    defs[key] = p.getAttribute('d');
  }

  const gradients = {};
  for (const g of document.querySelectorAll('defs linearGradient[id], defs radialGradient[id]')) {
    gradients[g.id] = [...g.querySelectorAll('stop')].map((s) => [
      s.getAttribute('offset') || '',
      s.getAttribute('stop-color') || '',
      s.getAttribute('stop-opacity') || '',
    ].join('|'));
  }

  const SHAPE_ATTRS = {
    path: ['d'],
    ellipse: ['cx', 'cy', 'rx', 'ry'],
    circle: ['cx', 'cy', 'r'],
    rect: ['x', 'y', 'width', 'height', 'rx', 'ry'],
    line: ['x1', 'y1', 'x2', 'y2'],
    polygon: ['points'],
    polyline: ['points'],
  };

  const tree = [];
  const walk = (el, depth) => {
    for (const c of el.children) {
      if (c.tagName === 'defs') continue;
      const vis = getComputedStyle(c).display === 'none' ? 'hidden' : 'shown';
      const shape = (SHAPE_ATTRS[c.tagName] || []).map((a) => c.getAttribute(a) || '').join(',');
      tree.push([depth, c.tagName, c.id || '', c.getAttribute('class') || '',
        c.getAttribute('fill') || '', c.getAttribute('clip-path') || '',
        c.getAttribute('href') || '', c.getAttribute('transform') || '', vis, shape].join('|'));
      walk(c, depth + 1);
    }
  };
  if (svg) walk(svg, 0);
  return { defs, gradients, tree };
})()`;

// As trocas de estado passam por setState: o DOM so reflete depois do ciclo
// (uma microtarefa), e o skinning so reescreve os paths no proximo tick do
// repaint. Dois
// requestAnimationFrame nao garantem os dois passos, e captura fora de tempo
// produz baseline instavel — que e exatamente o que o Step 3 desta tarefa proibe.
const settle = (b) => b.evaluate(`new Promise(r => {
  let n = 0;
  const tick = () => (++n < 4 ? requestAnimationFrame(tick) : setTimeout(() => r(1), 30));
  requestAnimationFrame(tick);
})`);

async function clickText(b, label) {
  const r = await b.evaluate(CLICK_TEXT(label));
  if (r !== 'ok') throw new Error('rigcheck: ' + r);
  await settle(b);
}

// Poe o chip no estado pedido e CONFERE que ficou nele. A conferencia e o
// ponto: sem ela, um chip que nao respondesse ao clique passaria batido e a
// captura sairia com uma fonte de tempo ligada.
async function setChip(b, label, ligado) {
  const r = await b.evaluate(SET_CHIP(label, ligado));
  if (r.startsWith('nao-encontrado')) throw new Error('rigcheck: ' + r);
  if (r === 'clicou') await settle(b);
  const fim = await b.evaluate(CHIP_ESTADO(label));
  const esperado = ligado ? 'ligado' : 'desligado';
  if (fim !== esperado) {
    throw new Error(`rigcheck: "${label}" deveria ficar ${esperado} e ficou ${fim} — captura abortada para nao gravar baseline nao-deterministico`);
  }
}

async function main() {
  // servirEstudio reconstroi se o build esta atras da fonte, e respeita RIG_URL
  // (um `ng serve` ja rodando) sem subir servidor proprio
  const srv = await servirEstudio();
  const b = await launch({ width: 1280, height: 800 });
  try {
    await run(b, srv.url());
  } finally {
    // sem isto, uma falha no meio das 27 celulas deixa o Chrome vivo e a porta
    // presa — e a proxima corrida falha por um motivo que nao e o dela
    await b.close();
    srv.close();
  }
}

async function run(b, url) {
  // limpa saidas de uma tentativa anterior no mesmo OUT: mkdir(recursive)
  // nao apaga conteudo velho, entao sem isto uma corrida truncada anterior
  // deixaria arquivos de celulas antigas misturados com os novos, e uma
  // nova tentativa pareceria mais completa do que realmente foi
  await rm(OUT, { recursive: true, force: true });
  await mkdir(join(OUT, 'geom'), { recursive: true });
  await mkdir(join(OUT, 'png'), { recursive: true });

  await b.navigate(url);
  // esperar o rig existir e o skinning ter escrito geometria
  await b.evaluate(`(async () => {
    for (let i = 0; i < 200; i++) {
      const p = document.querySelector('defs path#p0_torso');
      if (p && (p.getAttribute('d') || '').length > 100) return 'ready';
      await new Promise(r => setTimeout(r, 100));
    }
    throw new Error('rig nao carregou');
  })()`);

  // determinismo: sao TRES fontes de tempo ligadas por padrao, nao duas —
  // wag (cauda) e blink (piscar) sao os obvios, mas state.anim comeca em
  // 'idle' (respiracao: escala/rotacao do torso, balanco de cabeca e bracos)
  // e roda no mesmo relogio animT. Hoje isso nao estraga a captura so por
  // efeito colateral: applyPose() chama stopAnim(false) incondicionalmente
  // e toda celula clica uma pose antes de ler geometria. Isso quebra em
  // silencio se applyPose algum dia pular esse stopAnim, ou se geometria for
  // lida antes do primeiro clique de pose — por isso desligamos aqui de
  // forma explicita, sem depender do efeito colateral. O botao de parar (⏹)
  // e o unico botao com esse texto na pagina (chip animChips[0]).
  // Estado desejado, nao alternancia: wag e blink DESLIGADOS, e o chip de
  // parar (⏹) LIGADO — ele acende justamente quando nao ha animacao rodando.
  await setChip(b, 'Cauda balançando', false);
  await setChip(b, 'Piscar', false);
  await setChip(b, '⏹', true);
  // A cauda fica OCULTA em toda captura, por decisao do dono do projeto. Ela
  // varre uma area enorme do palco e domina qualquer diff de pixel, escondendo
  // as diferencas do que esta sendo de fato testado (tronco, bracos, pernas,
  // rosto). Sem ela, o portao passa a falar do que interessa.
  await setChip(b, 'Ocultar cauda', true);

  const stageBox = await b.evaluate(`(() => {
    const r = document.querySelector('[data-screen-label="Palco"]').getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
  })()`);

  let n = 0;
  for (const cell of CELLS) {
    await clickText(b, cell.pose);            // pose primeiro: ela sobrescreve as maos
    await clickText(b, cell.expr);
    for (let i = 0; i < 4; i++) {             // mao: botao ciclico, clicar ate o rotulo bater
      const cur = await b.evaluate(LABEL_OF('Esq: '));
      if (cur === 'Esq: ' + cell.hands) break;
      if (i === 3) throw new Error('rigcheck: mao nao chegou em ' + cell.hands + ' (atual ' + cur + ')');
      await clickText(b, cur);
    }
    for (let i = 0; i < 4; i++) {
      const cur = await b.evaluate(LABEL_OF('Dir: '));
      if (cur === 'Dir: ' + cell.hands) break;
      if (i === 3) throw new Error('rigcheck: mao dir nao chegou em ' + cell.hands);
      await clickText(b, cur);
    }

    const geom = await b.evaluate(READ_GEOM);
    await writeFile(join(OUT, 'geom', cell.id + '.json'),
      JSON.stringify({ id: cell.id, pose: cell.pose, expr: cell.expr, hands: cell.hands, ...geom }, null, 1));

    for (const bg of cell.bgs) {
      const r = await b.evaluate(CLICK_TITLE(bg));
      if (r !== 'ok') throw new Error('rigcheck: fundo ' + r);
      await settle(b);
      const png = await b.screenshot(stageBox);
      await writeFile(join(OUT, 'png', `${cell.id}__bg-${slug(bg)}.png`), png);
      n++;
    }
  }

  // manifesto: escrito so se o laco inteiro terminar sem lancar. Se a celula
  // 14 de 27 (por exemplo) lancar, o finally do main() fecha browser/servidor
  // corretamente, mas este manifesto nunca e escrito — geom/ e png/ ficam
  // com um subconjunto real de arquivos, e a ausencia do manifesto (ou uma
  // contagem de ids menor que `cells`) e o sinal de que a saida esta
  // incompleta, em vez de parecer um baseline valido menor.
  const manifest = {
    generatedAt: new Date().toISOString(),
    cells: CELLS.length,
    ids: CELLS.map((c) => c.id),
    pngsExpected: CELLS.reduce((sum, c) => sum + c.bgs.length, 0),
    pngsWritten: n,
  };
  await writeFile(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1));

  console.log(`rigcheck: ${CELLS.length} celulas, ${n} PNGs em ${OUT}`);
}

await main();
