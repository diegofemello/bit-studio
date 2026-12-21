// tools/rigcheck/edtest.mjs — exercita girar/redimensionar/reordenar do editor
// pela UI real, conferindo geometria e Ctrl+Z. uso: node tools/rigcheck/edtest.mjs
// Exercita girar / redimensionar / reordenar do editor pela UI real e confere
// o efeito na geometria — inclusive o Ctrl+Z.
import { servirEstudio, LOGIC } from './estudio.mjs';
import { launch } from './cdp.mjs';

const q = (s) => JSON.stringify(s);
const settle = (b) => b.evaluate(`new Promise(r => { let n=0;
  const t=()=>(++n<4?requestAnimationFrame(t):setTimeout(()=>r(1),40)); requestAnimationFrame(t); })`);
const CLICK = (l) => `(() => {
  const b=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===${q(l)});
  if(!b) return 'nao achei: '+${q(l)}; b.click(); return 'ok'; })()`;

const ok = [];
const falha = [];
const checa = (nome, cond, extra = '') => (cond ? ok : falha).push(`${nome}${extra ? ' — ' + extra : ''}`);

const srv = await servirEstudio();
const b = await launch({ width: 1280, height: 800 });
try {
  await b.navigate(srv.url());
  await b.evaluate(`(async () => { for(let i=0;i<200;i++){
    const p=document.querySelector('defs path#p0_torso');
    if(p&&(p.getAttribute('d')||'').length>100) return 'ok';
    await new Promise(r=>setTimeout(r,100)); } throw new Error('nao carregou'); })()`);

  // Os módulos que o estúdio carrega sob demanda chegaram?
  //
  // Falha silenciosa por construção: `import()` devolve uma promessa e o
  // estúdio só guarda o resultado no `.then`. Se o caminho estiver errado, a
  // rejeição não vai a lugar nenhum — o palco continua desenhando, só que sem
  // deformação de malha e sem exportação. Foi o que aconteceu quando
  // componentDidMount saiu do HTML e virou src/estudio/montagem.js: em script
  // clássico o import resolve a partir da URL DO SCRIPT, não do documento.
  const carregados = await b.evaluate(`(async () => { const s=${LOGIC};
    for(let i=0;i<60;i++){ if(s.skin&&s.exp&&s.skinExp) break;
      await new Promise(r=>setTimeout(r,100)); }
    return [s.skin?'':'skin', s.exp?'':'lottie-export', s.skinExp?'':'skin-export'].filter(Boolean); })()`);
  checa('módulos sob demanda carregaram', carregados.length === 0,
    carregados.length ? 'faltou: ' + carregados.join(', ') : 'skin, lottie-export, skin-export');

  // entra no editor
  const r = await b.evaluate(CLICK('Abrir editor SVG'));
  if (r !== 'ok') {
    const labels = await b.evaluate(`[...document.querySelectorAll('button')].map(b=>b.textContent.trim()).slice(0,40)`);
    throw new Error(`nao achei o botao do editor. Botoes: ${JSON.stringify(labels)}`);
  }
  await settle(b);

  const botoes = await b.evaluate(`[...document.querySelectorAll('button')].map(b=>b.textContent.trim())`);
  for (const esperado of ['⟲ 15°', '⟳ 1°', '− 10%', '+ 10%', '⤒ Topo', '↓ Trás']) {
    checa(`botao "${esperado}" existe`, botoes.includes(esperado));
  }

  // seleciona um path concreto e mede
  const medir = `(() => {
    const p=document.querySelector('defs path#p0_head');
    const n=(p.getAttribute('d').match(/-?\\d*\\.?\\d+/g)||[]).map(Number);
    const xs=n.filter((_,i)=>i%2===0), ys=n.filter((_,i)=>i%2===1);
    return { d:p.getAttribute('d'), x0:Math.min(...xs), x1:Math.max(...xs),
             y0:Math.min(...ys), y1:Math.max(...ys), n:n.length };
  })()`;
  await b.evaluate(`(() => { const s=${LOGIC}; s.edSelEl=document.querySelector('defs path#p0_head');
    s.edMultiSel=[s.edSelEl]; return 'ok'; })()`);

  const antes = await b.evaluate(medir);

  // ---- redimensionar +10%
  await b.evaluate(CLICK('+ 10%')); await settle(b);
  const maior = await b.evaluate(medir);
  const lgA = antes.x1 - antes.x0, lgB = maior.x1 - maior.x0;
  checa('+10% aumenta a largura ~10%', Math.abs(lgB / lgA - 1.1) < 0.02, `${lgA.toFixed(1)} -> ${lgB.toFixed(1)}`);
  const cxA = (antes.x0 + antes.x1) / 2, cxB = (maior.x0 + maior.x1) / 2;
  checa('escala mantem o centro', Math.abs(cxA - cxB) < 0.6, `cx ${cxA.toFixed(1)} -> ${cxB.toFixed(1)}`);
  checa('escala nao muda a contagem de pontos', antes.n === maior.n, `${antes.n} -> ${maior.n}`);

  // ---- desfazer
  await b.evaluate(CLICK('↶ Desfazer')); await settle(b);
  const desfeito = await b.evaluate(medir);
  checa('Ctrl+Z restaura o d exatamente', desfeito.d === antes.d);

  // ---- girar 15°
  await b.evaluate(CLICK('⟳ 15°')); await settle(b);
  const girado = await b.evaluate(medir);
  const cyA = (antes.y0 + antes.y1) / 2;
  checa('giro muda a geometria', girado.d !== antes.d);
  checa('giro nao muda a contagem de pontos', antes.n === girado.n, `${antes.n} -> ${girado.n}`);
  // O invariante da rotacao NAO e o centro da caixa: girar uma forma
  // assimetrica muda a propria caixa. O que a rotacao preserva e a distancia
  // de cada ponto ao pivo — e o pivo e o centro da caixa ORIGINAL.
  const pontos = (d) => { const n = (d.match(/-?\d*\.?\d+/g) || []).map(Number);
    const o = []; for (let i = 0; i < n.length; i += 2) o.push([n[i], n[i + 1]]); return o; };
  const pa = pontos(antes.d), pb = pontos(girado.d);
  let pior = 0;
  for (let i = 0; i < Math.min(pa.length, pb.length); i++) {
    const ra = Math.hypot(pa[i][0] - cxA, pa[i][1] - cyA);
    const rb = Math.hypot(pb[i][0] - cxA, pb[i][1] - cyA);
    pior = Math.max(pior, Math.abs(ra - rb));
  }
  checa('giro preserva a distancia de cada ponto ao pivo', pior < 0.25,
    `maior desvio ${pior.toFixed(3)}px em ${pa.length} pontos`);
  // e o angulo tem que ter mudado 15 graus, para o mesmo ponto
  const ang = (p) => Math.atan2(p[1] - cyA, p[0] - cxA) * 180 / Math.PI;
  let dif = ang(pb[0]) - ang(pa[0]); while (dif > 180) dif -= 360; while (dif < -180) dif += 360;
  checa('giro de 15 graus gira 15 graus', Math.abs(dif - 15) < 0.5, `medido ${dif.toFixed(2)}°`);

  await b.evaluate(CLICK('↶ Desfazer')); await settle(b);
  checa('Ctrl+Z restaura apos o giro', (await b.evaluate(medir)).d === antes.d);

  // ---- reordenar dentro de um grupo
  const ordemDe = `(() => {
    const g=document.querySelector('#slot_handL_paw');
    return [...g.children].map(c=>c.tagName+':'+(c.getAttribute('fill')||'-')).join('|');
  })()`;
  const o0 = await b.evaluate(ordemDe);
  await b.evaluate(`(() => { const s=${LOGIC};
    s.edSelEl=document.querySelector('#slot_handL_paw').children[0];
    s.edMultiSel=[s.edSelEl]; return 'ok'; })()`);
  await b.evaluate(CLICK('↑ Frente')); await settle(b);
  const o1 = await b.evaluate(ordemDe);
  checa('reordenar dentro do grupo muda a ordem', o0 !== o1, `${o0} => ${o1}`);
  await b.evaluate(CLICK('↶ Desfazer')); await settle(b);
  checa('Ctrl+Z restaura a ordem', (await b.evaluate(ordemDe)) === o0);

  // ---- reordenar grupo de topo mexe em Z_GROUPS, nao no DOM
  const zAntes = await b.evaluate(`JSON.stringify(${LOGIC}.Z_GROUPS)`);
  await b.evaluate(`(() => { const s=${LOGIC}; s.edSelEl=document.querySelector('#bone_tail');
    s.edMultiSel=[s.edSelEl]; return 'ok'; })()`);
  // '↑ Frente', não '↓ Trás': a cauda é o primeiro grupo da ordem de pintura
  // (fica atrás das pernas de propósito), então para trás ela não tem para
  // onde ir e a chamada corretamente não faz nada.
  await b.evaluate(CLICK('↑ Frente')); await settle(b);
  const zDepois = await b.evaluate(`JSON.stringify(${LOGIC}.Z_GROUPS)`);
  checa('grupo de topo reordena via Z_GROUPS', zAntes !== zDepois);

  // ---- árvore de camadas: sem pasta vazia mentirosa, e com hierarquia
  // Os grupos que o usuário apontou como "pasta vazia" são os que só têm
  // <use> dentro. A lista antiga só olhava path/ellipse/rect/circle, então
  // eles apareciam sem nada — com o conteúdo bem ali.
  const arv = await b.evaluate(`(() => { const s=${LOGIC};
    s.state.edOpen=['skin_torso','skin_armL','punho_handL','bone_head','rosto','rosto_boca','bone_handL'];
    const l=s.edArvore();
    return JSON.stringify(l.map(n=>({t:n.tipo, k:n.chave, n:n.nivel, v:!!n.vazio, r:n.label||''}))); })()`);
  const nos = JSON.parse(arv);
  const acha = (k) => nos.find((n) => n.k === k);
  for (const g of ['skin_torso', 'skin_armL', 'punho_handL']) {
    const no = acha(g);
    const filhos = nos.filter((n) => n.n === (no ? no.n + 1 : -1) &&
      nos.indexOf(n) > nos.indexOf(no) && !nos.slice(nos.indexOf(no) + 1, nos.indexOf(n)).some((x) => x.n <= no.n));
    checa(`"${g}" não aparece como pasta vazia`, !!no && no.v === false && filhos.length > 0,
      no ? `v=${no.v}, ${filhos.length} filho(s) na lista` : 'sumiu da lista');
  }
  checa('grupo de <use> abre e mostra o alvo em defs',
    nos.some((n) => n.t === 'peca' && n.n > 0 && /roupa_torso|corpo_torso/.test(String(n.k))) ||
    nos.some((n) => n.k === 'corpo_torso'), '');
  const boca = acha('rosto_boca'), sorriso = acha('slot_mouth_smile');
  checa('árvore tem profundidade (Cabeça > Rosto > Boca)', boca && boca.n >= 2, boca ? `nível ${boca.n}` : 'sem rosto_boca');
  checa('cada opção de boca é um slot próprio na árvore', sorriso && boca && sorriso.n === boca.n + 1,
    sorriso ? `nível ${sorriso.n} sob ${boca && boca.n}` : 'sem slot_mouth_smile');
  const maos = ['slot_handL_open', 'slot_handL_paw', 'slot_handL_fist'].map(acha).filter(Boolean);
  checa('as três opções de mão aparecem separadas', maos.length === 3, `${maos.length}/3`);
  // <use> seleciona o path de defs, não o próprio <use> (que não tem geometria)
  const alvo = await b.evaluate(`(() => { const s=${LOGIC};
    const u=s.svg.querySelector('#corpo_torso use'); const a=s.edAlvoDe(u);
    return a ? a.id+':'+a.tagName : 'nada'; })()`);
  checa('clicar num <use> seleciona o path de <defs>', alvo === 'p0_torso:path', alvo);

  const erros = await b.evaluate(`window.__erros ? window.__erros.length : 0`);
  checa('sem excecao registrada', erros === 0);
} finally { await b.close(); srv.close(); }

console.log('\nPASSOU:');
ok.forEach((l) => console.log('  ok  ' + l));
if (falha.length) {
  console.log('\nFALHOU:');
  falha.forEach((l) => console.log('  XX  ' + l));
}
console.log(`\n${ok.length} ok, ${falha.length} falha(s)`);
process.exit(falha.length ? 1 : 0);
