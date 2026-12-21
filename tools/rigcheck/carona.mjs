// tools/rigcheck/carona.mjs — arte que uma cópia CARREGA e não é dela.
//
// faixas.mjs mede a falta: arte que nenhuma faixa revela. Este mede a SOBRA, que
// é o defeito oposto e passa despercebido porque em repouso não se vê nada.
//
// Cada cópia recortada (`p0_armR`, `casaco_p4_kMangaR`) traz o path INTEIRO —
// o contorno do corpo todo, a silhueta do casaco todo — e conta com o recorte
// para mostrar só o pedaço certo. Em repouso funciona. Em pose não: a faixa é
// deformada pelo mesmo campo de pesos e VIAJA com o osso, enquanto a arte de
// carona (peito, barriga, cintura) é levada pelo TRONCO e fica onde estava. A
// faixa passa por cima dela como uma janela e repinta o vizinho — foi a "bola
// invisível em volta dos braços" que mudava a cor do casaco por baixo.
//
// A medida é de repouso, e é justamente por isso que ela vale: o defeito é
// latente, e o que se mede aqui é o TAMANHO da carga que qualquer pose futura
// pode arrastar. Enquanto ela for grande, existe pose em que aparece.
//
// Mede no PALCO, não no arquivo: o colapso por faixa é aplicado por skin.js em
// tempo de carga, então o arquivo parado mostra a carga bruta e só o palco
// mostra o que sobrou dela.
//
// A folga não vai a zero de propósito: a cópia precisa passar um pouco da borda
// para o recorte suavizar contra arte, e não contra o fundo (ver FOLGA em
// base-montar.mjs).
//
// E MEDE OS DOIS LADOS DA MESMA MOEDA. Colapsar de menos deixa bagagem; colapsar
// de mais come arte que se via. O segundo número é o prejuízo: quanto da arte
// original, DENTRO da faixa, o colapso apagou. Esse tem de ser zero — dentro da
// faixa é onde o desenho aparece, e nada ali pode sumir.
//
// uso: node tools/rigcheck/carona.mjs [--rig base] [--passo 3] [--limite 400]
import { readFile } from 'node:fs/promises';
import { servirEstudio, LOGIC } from './estudio.mjs';
import { launch } from './cdp.mjs';
import { arte } from './caminhos.mjs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const RIG = arg('rig', 'base');
const PASSO = +arg('passo', 3);
const LIMITE = +arg('limite', 400);
const ARQ = arte(RIG === 'base' ? 'bit-base.svg' : 'bit-rig.svg');
// a geometria de REPOUSO, do arquivo: skin.js reescreve o `d` em memória, então
// só o arquivo ainda tem o traçado antes do colapso
const ORIGINAL = Object.fromEntries(
  [...(await readFile(ARQ, 'utf8')).matchAll(/<path id="([^"]+)"[^>]*\sd="([^"]+)"/g)]
    .map((m) => [m[1], m[2]]));

const q = (s) => JSON.stringify(s);
const settle = (b) => b.evaluate(`new Promise(r => { let n=0;
  const t=()=>(++n<4?requestAnimationFrame(t):setTimeout(()=>r(1),30)); requestAnimationFrame(t); })`);
const CHIP = (l, on) => `(() => {
  const b=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===${q(l)});
  if(!b) return 'x'; if((getComputedStyle(b).backgroundColor==='rgb(249, 187, 19)')===${on}) return 'ja';
  b.click(); return 'ok'; })()`;
const CLICK = (l) => `(() => {
  const b=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===${q(l)});
  if(!b) return 'x'; b.click(); return 'ok'; })()`;

const srv = await servirEstudio();
const b = await launch({ width: 1280, height: 900 });
try {
  await b.navigate(srv.url(RIG));
  await b.evaluate(`(async () => { for(let i=0;i<200;i++){
    const p=document.querySelector('defs path#p0_torso');
    if(p&&(p.getAttribute('d')||'').length>100) return 'ok';
    await new Promise(r=>setTimeout(r,100)); } throw new Error('nao carregou'); })()`);
  for (const [l, v] of [['Cauda balançando', false], ['Piscar', false], ['⏹', true], ['Ocultar cauda', true]])
    { await b.evaluate(CHIP(l, v)); await settle(b); }
  await b.evaluate(CLICK('T-Pose')); await settle(b);

  const r = await b.evaluate(`(() => {
    const s = ${LOGIC};
    for (const bo in s.pose) { s.pose[bo].r = 0; s.pose[bo].tx = 0; s.pose[bo].ty = 0; }
    s.repaint();
    const svg = s.svg, P = ${PASSO}, pt = svg.createSVGPoint();
    const dentro = (e, x, y) => { pt.x = x; pt.y = y; try { return e.isPointInFill(pt); } catch (err) { return false; } };
    // o traçado de repouso, para saber o que o colapso apagou. Vive fora da tela
    // e não pinta nada: só responde isPointInFill.
    const ORIG = ${JSON.stringify(ORIGINAL)};
    const sombra = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.querySelector('defs').appendChild(sombra);
    // A FOLGA NÃO É BAGAGEM. skin.js deixa a arte passar 16px da borda de
    // propósito, para o recorte suavizar contra arte e não contra o fundo (ver
    // FOLGA lá). Esse anel viaja COM a faixa, então não revela nada de ninguém.
    // O que interessa é a arte além dele. O anel sai de isPointInStroke sobre a
    // própria borda, com traço de 2xFOLGA — exato, sem dilatar polígono na mão.
    const anel = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    anel.setAttribute('stroke-width', ${2 * 16});
    svg.querySelector('defs').appendChild(anel);
    const noAnel = (e, x, y) => { pt.x = x; pt.y = y; try { return e.isPointInStroke(pt); } catch (err) { return false; } };
    const fora = [], comido = [];
    for (const u of svg.querySelectorAll('use')) {
      // o recorte pode estar no <use> ou em qualquer ancestral — no bit-base ele
      // vive no <g class="skin">
      let cp = null, e = u;
      while (e && e !== svg && !cp) { cp = e.getAttribute('clip-path'); e = e.parentElement; }
      if (!cp) continue;
      const nome = /#([^)"']+)/.exec(cp)[1];
      const faixa = svg.querySelector('#' + nome + ' path');
      const alvo = (u.getAttribute('href') || '').slice(1);
      const art = alvo && svg.querySelector('defs path#' + alvo);
      if (!faixa || !art) continue;
      sombra.setAttribute('d', ORIG[alvo] || 'M0 0');
      anel.setAttribute('d', faixa.getAttribute('d'));
      const bb = art.getBBox(), bo = sombra.getBBox();
      const cx0 = Math.min(bb.x, bo.x), cy0 = Math.min(bb.y, bo.y);
      const cx1 = Math.max(bb.x + bb.width, bo.x + bo.width);
      const cy1 = Math.max(bb.y + bb.height, bo.y + bo.height);
      let area = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      let perda = 0, px0 = 1e9, py0 = 1e9, px1 = -1e9, py1 = -1e9;
      for (let x = cx0; x <= cx1; x += P)
        for (let y = cy0; y <= cy1; y += P) {
          const naFaixa = dentro(faixa, x, y), naArte = dentro(art, x, y);
          if (naArte && !naFaixa && !noAnel(anel, x, y)) {
            area += P * P;
            if (x < x0) x0 = x; if (x > x1) x1 = x;
            if (y < y0) y0 = y; if (y > y1) y1 = y;
          }
          // dentro da faixa, o que o repouso tinha e o colapso não tem mais — e o
          // que ele INVENTOU, que é o outro jeito de errar: a corda que fecha o
          // traçado colapsado pode preencher onde não havia nada. Os dois contam
          // no mesmo número porque os dois são a mesma falha: dentro da faixa, o
          // colapsado tem de ser idêntico ao original.
          if (naFaixa && naArte !== dentro(sombra, x, y)) {
            perda += P * P;
            if (x < px0) px0 = x; if (x > px1) px1 = x;
            if (y < py0) py0 = y; if (y > py1) py1 = y;
          }
        }
      if (area || perda) fora.push({ id: art.id, faixa: nome, area, perda,
        caixa: [x0, y0, x1, y1].map(Math.round), caixaP: [px0, py0, px1, py1].map(Math.round) });
    }
    sombra.remove(); anel.remove();
    fora.sort((a, c) => c.area - a.area);
    return { total: fora.reduce((a, c) => a + c.area, 0),
             perdido: fora.reduce((a, c) => a + c.perda, 0), fora };
  })()`);

  console.log(`${RIG === 'base' ? 'bit-base.svg' : 'bit-rig.svg'} — o que cada cópia recortada carrega\n`);
  console.log('  bagagem = arte além da faixa E do anel de folga — o que uma pose arrasta');
  console.log('  dentro  = diferença entre o traçado colapsado e o de repouso DENTRO'
            + ' da faixa;\n            é o desenho mudando, e tem de ser zero\n');
  console.log('  bagagem   dentro   cópia                faixa      onde');
  for (const f of r.fora.slice(0, 20))
    console.log(`  ${String(f.area).padStart(7)}  ${String(f.perda).padStart(7)}   ${f.id.padEnd(20)} ${f.faixa.padEnd(9)}`
      + ` [${(f.perda ? f.caixaP : f.caixa).join(', ')}]`);
  const piores = r.fora.filter((f) => f.area > LIMITE);
  console.log(`\n  bagagem total ${r.total} px² — ${piores.length} cópia(s) acima de ${LIMITE}`);
  console.log(`  diferença dentro da faixa: ${r.perdido} px² em ${r.fora.filter((f) => f.perda).length} cópia(s)`);
  process.exit(r.perdido ? 1 : 0);
} finally { await b.close(); srv.close(); }
