// tools/rigcheck/animacao.mjs — os portões de faixa varridos ao longo das
// ANIMAÇÕES, quadro a quadro.
//
// POR QUE UMA POSE PARADA NÃO BASTA
//
// faixas.mjs e vestir.mjs medem uma pose de cada vez, e as poses medidas eram
// as sete do painel — todas escolhidas por serem úteis, nenhuma por ser difícil.
// O que o usuário vê é a animação, que passa por centenas de poses intermediárias
// que ninguém escolheu. Foi num quadro do "idle", e não em pose nenhuma da
// lista, que apareceu o contorno picado na axila.
//
// Este aqui carrega o estúdio UMA vez e varre `idle`, `acenar` e `pensar`
// congelando N quadros de cada, medindo em cada um:
//
//   órfã   arte do corpo que nenhuma faixa revela (o mesmo de faixas.mjs)
//   pele   pele nua por dentro da roupa (o mesmo de vestir.mjs)
//
// e relata o PIOR quadro de cada animação, com o instante, para dar para
// reproduzir com foto.mjs --pose.
//
// uso: node tools/rigcheck/animacao.mjs [--rig base] [--quadros 12] [--passo 3]
import { servirEstudio, LOGIC } from './estudio.mjs';
import { launch } from './cdp.mjs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const RIG = arg('rig', 'base');
const N = +arg('quadros', 12);
const PASSO = +arg('passo', 3);

const q = (s) => JSON.stringify(s);
const settle = (b) => b.evaluate(`new Promise(r => { let n=0;
  const t=()=>(++n<3?requestAnimationFrame(t):setTimeout(()=>r(1),20)); requestAnimationFrame(t); })`);

// mede um quadro já montado: devolve {orfa, pele} em px²
const MEDE = `(() => {
  const s = ${LOGIC}, svg = s.svg, P = ${PASSO}, pt = svg.createSVGPoint();
  const dentro = (e, x, y) => { pt.x = x; pt.y = y; try { return e.isPointInFill(pt); } catch (err) { return false; } };

  // --- arte que nenhuma faixa revela (faixas.mjs) ---
  const grupos = new Map();
  for (const u of svg.querySelectorAll('use')) {
    const alvo = (u.getAttribute('href') || '').slice(1);
    const m = /^p(\\d+)_/.exec(alvo); if (!m) continue;
    let cp = null, e = u;
    while (e && e !== svg && !cp) { cp = e.getAttribute('clip-path'); e = e.parentElement; }
    if (!cp) continue;
    const faixa = svg.querySelector('#' + /#([^)"']+)/.exec(cp)[1] + ' path');
    const art = svg.querySelector('defs path#' + alvo);
    if (!faixa || !art) continue;
    const g = grupos.get(m[1]) || { art: null, faixas: [] };
    g.art = g.art || art; g.faixas.push(faixa); grupos.set(m[1], g);
  }
  let orfa = 0; const ondeOrfa = [];
  for (const [n, g] of grupos) {
    const bb = g.art.getBBox();
    for (let x = bb.x; x <= bb.x + bb.width; x += P)
      for (let y = bb.y; y <= bb.y + bb.height; y += P) {
        if (!dentro(g.art, x, y)) continue;
        if (g.faixas.some((f) => dentro(f, x, y))) continue;
        orfa += P * P; ondeOrfa.push([Math.round(x), Math.round(y), 'p' + n]);
      }
  }

  // --- pele nua por dentro da roupa (vestir.mjs) ---
  const pecas = s.SKIN_GROUPS.filter(g => /^roupa_/.test(g.id) && g.clipId).map(g => ({
    faixa: svg.querySelector('#' + g.clipId),
    arte: g.useIds.map(id => svg.querySelector('#' + id)).filter(Boolean),
  })).filter(p => p.faixa);
  const PELE = ['#F9BB13','#FED77E','#FAC35F','#C78805','#E9A90B','#FFE9B5','#D9A441','#F5A623'];
  const AFRENTE = /^(cab_|rosto|corpo_hand|slot_hand|bone_hand)/;
  const M = svg.getScreenCTM();
  let pele = 0; const ondePele = [];
  if (pecas.length) {
    for (let x = 60; x <= 940; x += P) for (let y = 260; y <= 1010; y += P) {
      pt.x = x; pt.y = y;
      if (!pecas.some(p => dentro(p.faixa, x, y) && p.arte.some(a => dentro(a, x, y)))) continue;
      const w = pt.matrixTransform(M);
      const e = document.elementsFromPoint(w.x, w.y)
        .find(n => n.namespaceURI && n.namespaceURI.includes('svg') && n.tagName !== 'svg');
      if (!e) continue;
      const alvo = e.tagName === 'use' ? svg.querySelector(e.getAttribute('href')) : e;
      const f = ((alvo && alvo.getAttribute('fill')) || '').toUpperCase();
      if (!PELE.includes(f)) continue;
      let g = e.parentNode; while (g && !g.id) g = g.parentNode;
      if (g && AFRENTE.test(g.id)) continue;
      pele += P * P; ondePele.push([x, y, g ? g.id : '?']);
    }
  }
  const caixa = (l) => l.length ? [Math.min(...l.map(p=>p[0])), Math.min(...l.map(p=>p[1])),
                                   Math.max(...l.map(p=>p[0])), Math.max(...l.map(p=>p[1]))] : null;
  return { orfa, pele, caixaOrfa: caixa(ondeOrfa), caixaPele: caixa(ondePele),
           quem: [...new Set(ondeOrfa.map(o=>o[2]).concat(ondePele.map(o=>o[2])))].slice(0, 6) };
})()`;

const srv = await servirEstudio();
const b = await launch({ width: 1400, height: 1100 });
let ruim = 0;
try {
  await b.navigate(srv.url(RIG));
  await b.evaluate(`(async () => { for(let i=0;i<200;i++){
    const p=document.querySelector('defs path#p0_torso');
    if(p&&(p.getAttribute('d')||'').length>100) return 'ok';
    await new Promise(r=>setTimeout(r,100)); } throw new Error('nao carregou'); })()`);
  await settle(b);
  const anims = await b.evaluate(`(() => { const s=${LOGIC};
    return JSON.stringify(Object.keys(s.ANIMS).map(k => [k, s.ANIMS[k].dur])); })()`);

  for (const [nome, dur] of JSON.parse(anims)) {
    let pior = { orfa: -1 }, soma = { orfa: 0, pele: 0 };
    for (let i = 0; i < N; i++) {
      const t = (dur * i) / N;
      await b.evaluate(`(() => { const s=${LOGIC}; s.setState({anim:null}); s.seqPlay=null;
        const a=s.ANIMS[${q(nome)}]; s.pose=s.poseAt({dur:a.dur, tracks:a.tracks}, ${t});
        s.repaint(); return 'ok'; })()`);
      await settle(b);
      const m = await b.evaluate(MEDE);
      soma.orfa += m.orfa; soma.pele += m.pele;
      const peso = m.orfa + m.pele;
      if (peso > pior.orfa + (pior.pele || 0) || pior.orfa < 0) pior = { ...m, t };
    }
    const total = pior.orfa + pior.pele;
    if (total > 0) ruim++;
    console.log(`${nome.padEnd(8)} pior quadro t=${pior.t.toFixed(2)}s  órfã ${String(pior.orfa).padStart(5)} px²  pele ${String(pior.pele).padStart(5)} px²`
      + (total ? `  ${pior.quem.join(' ')}` : '  — limpo'));
    if (pior.caixaOrfa) console.log(`         órfã em [${pior.caixaOrfa.join(', ')}]`);
    if (pior.caixaPele) console.log(`         pele em [${pior.caixaPele.join(', ')}]`);
  }
} finally { await b.close(); srv.close(); }
process.exit(ruim ? 1 : 0);
