// tools/rigcheck/vestir.mjs — pele nua aparecendo POR DENTRO da roupa.
//
// É o portão que faltava quando o corpo nu ganhou roupa de verdade. Os outros
// medem o CORPO: faixas.mjs acha arte que nenhuma faixa revela, varredura.mjs
// acha rasgo entre vizinhos. Nenhum deles vê o defeito próprio de vestir, que
// é o contrário — arte que aparece DEMAIS, por cima de quem devia cobri-la.
//
// E esse defeito é invisível sem roupa. A faixa da mão viaja com a mão e
// revela ali a cópia do contorno que ela carrega, que é o corpo inteiro; no
// corpo nu isso é pele sobre pele, mesma cor, ninguém vê. Vestido, em
// "Pensativo", eram cunhas amarelas com a forma do peito estampadas sobre o
// moletom. Ver SKIN_REL em src/rig/dados-base.js.
//
// COMO MEDE
//
// Ponto a ponto, no palco, com a pose montada:
//   1. o ponto está dentro da EXTENSÃO de alguma peça? (as faixas kCasaco,
//      kCalca*, kManga*, kPunho* — deformadas, como tudo o mais)
//   2. quem pinta ali por último tem cor de pele?
// Se as duas, é pele por dentro da roupa. O que fica FORA da extensão de
// qualquer peça não conta: mão, cabeça, pé e pescoço são para aparecer.
//
// O que ele NÃO pega: pele que escapa porque a manga do BIT vestido é mais
// magra que o braço peludo do corpo nu. Isso fica fora de toda extensão, é
// diferença de ARTE entre dois corpos, e não tem código que resolva.
//
// CABEÇA E MÃO SÃO PARA APARECER, e a conta as separa em vez de descontá-las
// caladas. O queixo pousa sobre a gola, a mão pousa sobre o peito: nas duas o
// grupo que pinta está À FRENTE do casaco na ordem de profundidade, e está
// certo. O número que interessa é o outro — tronco, braço e perna aparecendo
// por dentro da própria roupa, que é sempre defeito.
//
// Por que não dá para separar por geometria: a mão sobre o peito e a cunha de
// peito ESTAMPADA pela faixa da mão ocupam o mesmo lugar, no mesmo grupo. Quem
// impede a segunda é SKIN_REL, não este portão.
//
// uso: node tools/rigcheck/vestir.mjs [--rig base] [--preset "Pensativo"]
//      node tools/rigcheck/vestir.mjs --pose '{"bone_armL":-90}' [--passo 3]
import { servirEstudio, LOGIC } from './estudio.mjs';
import { launch } from './cdp.mjs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const RIG = arg('rig', 'base');
const PRESET = arg('preset', null);
const POSE = arg('pose', null);
const PASSO = +arg('passo', 3);

const q = (s) => JSON.stringify(s);
const settle = (b) => b.evaluate(`new Promise(r => { let n=0;
  const t=()=>(++n<4?requestAnimationFrame(t):setTimeout(()=>r(1),40)); requestAnimationFrame(t); })`);
const CHIP = (l, on) => `(() => {
  const b=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===${q(l)});
  if(!b) return 'x'; if((getComputedStyle(b).backgroundColor==='rgb(249, 187, 19)')===${on}) return 'ja';
  b.click(); return 'ok'; })()`;
const CLICK = (l) => `(() => {
  const b=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===${q(l)});
  if(!b) return 'x'; b.click(); return 'ok'; })()`;

const srv = await servirEstudio();
const b = await launch({ width: 1400, height: 1100 });
try {
  await b.navigate(srv.url(RIG));
  await b.evaluate(`(async () => { for(let i=0;i<200;i++){
    const p=document.querySelector('defs path#p0_torso');
    if(p&&(p.getAttribute('d')||'').length>100) return 'ok';
    await new Promise(r=>setTimeout(r,100)); } throw new Error('nao carregou'); })()`);
  for (const [l, v] of [['Cauda balançando', false], ['Piscar', false], ['⏹', true], ['Ocultar cauda', true]])
    await b.evaluate(CHIP(l, v));
  await settle(b);
  if (PRESET) { const r = await b.evaluate(CLICK(PRESET)); if (r !== 'ok') throw new Error('preset nao achado: ' + PRESET); }
  else await b.evaluate(CLICK('T-Pose'));
  await settle(b);
  if (POSE) {
    const r = await b.evaluate(`(() => { const s=${LOGIC}; const p=${POSE};
      for(const k in p){ if(!s.pose[k]) return 'sem osso: '+k;
        if(typeof p[k]==='number') s.pose[k].r=p[k]; else Object.assign(s.pose[k], p[k]); }
      s.repaint(); return 'ok'; })()`);
    if (r !== 'ok') throw new Error(r);
    await settle(b);
  }

  const r = await b.evaluate(`(() => {
    const s = ${LOGIC};
    const roupas = s.roupas();
    if (!roupas.length) return { roupas: [], total: 0, por: {}, manchas: [] };
    // "a roupa cobre este ponto" = está dentro da EXTENSÃO de alguma peça E
    // dentro da ARTE dela. Só a extensão não basta: o punho da manga alcança a
    // mão e a gola alcança o pescoço, e mão e pescoço são para aparecer.
    const pecas = s.SKIN_GROUPS.filter(g => /^roupa_/.test(g.id) && g.clipId).map(g => ({
      faixa: s.svg.querySelector('#' + g.clipId),
      arte: g.useIds.map(id => s.svg.querySelector('#' + id)).filter(Boolean),
    })).filter(p => p.faixa);
    const pt = s.svg.createSVGPoint();
    const cai = (e) => { try { return e.isPointInFill(pt); } catch (err) { return false; } };
    const dentroDaRoupa = (x, y) => { pt.x = x; pt.y = y;
      return pecas.some(p => cai(p.faixa) && p.arte.some(cai)); };
    // cor de pele do BIT: os amarelos e cremes do pelo, mais o contorno claro
    const PELE = ['#F9BB13','#FED77E','#FAC35F','#C78805','#E9A90B','#FFE9B5','#D9A441','#F5A623'];
    const M = s.svg.getScreenCTM();
    const por = {}, pts = [];
    for (let x = 60; x <= 940; x += ${PASSO}) for (let y = 260; y <= 1010; y += ${PASSO}) {
      if (!dentroDaRoupa(x, y)) continue;
      pt.x = x; pt.y = y; const p = pt.matrixTransform(M);
      const e = document.elementsFromPoint(p.x, p.y)
        .find(n => n.namespaceURI && n.namespaceURI.includes('svg') && n.tagName !== 'svg');
      if (!e) continue;
      const alvo = e.tagName === 'use' ? s.svg.querySelector(e.getAttribute('href')) : e;
      const f = ((alvo && alvo.getAttribute('fill')) || '').toUpperCase();
      if (!PELE.includes(f)) continue;
      let g = e.parentNode; while (g && !g.id) g = g.parentNode;
      const k = g ? g.id : '?';
      por[k] = (por[k] || 0) + ${PASSO * PASSO};
      pts.push([x, y]);
    }
    // agrupa em manchas grosseiras, só para dizer ONDE
    const manchas = [];
    for (const [x, y] of pts) {
      const m = manchas.find(c => x >= c[0] - 24 && x <= c[2] + 24 && y >= c[1] - 24 && y <= c[3] + 24);
      if (m) { m[0] = Math.min(m[0], x); m[1] = Math.min(m[1], y); m[2] = Math.max(m[2], x); m[3] = Math.max(m[3], y); m[4]++; }
      else manchas.push([x, y, x, y, 1]);
    }
    // cabeça, rosto e mãos passam À FRENTE da roupa por desenho
    const AFRENTE = /^(cab_|rosto|corpo_hand|slot_hand|bone_hand)/;
    const defeito = Object.entries(por).filter(([k]) => !AFRENTE.test(k)).reduce((a, [, v]) => a + v, 0);
    return { roupas, total: pts.length * ${PASSO * PASSO}, defeito, por,
      manchas: manchas.sort((a, c) => c[4] - a[4]).slice(0, 6)
        .map(m => ({ caixa: [m[0], m[1], m[2], m[3]], area: m[4] * ${PASSO * PASSO} })) };
  })()`);

  const onde = PRESET || (POSE ? 'pose dada' : 'T-pose');
  if (!r.roupas.length) { console.log(`${RIG}: nenhuma peça de roupa neste rig — nada a medir`); }
  else {
    const AFRENTE = /^(cab_|rosto|corpo_hand|slot_hand|bone_hand)/;
    console.log(`${RIG} em ${onde}, vestindo ${r.roupas.join(' + ')}`);
    console.log(`  pele por dentro da roupa: ${r.defeito} px²` + (r.defeito ? '' : '  — limpo'));
    for (const [k, v] of Object.entries(r.por).sort((a, c) => c[1] - a[1]))
      console.log(`    ${String(v).padStart(6)} px²  ${k}${AFRENTE.test(k) ? '   (à frente por desenho)' : ''}`);
    if (r.defeito) for (const m of r.manchas)
      console.log(`    mancha ${String(m.area).padStart(5)} px²  caixa ${m.caixa.join(', ')}`);
  }
} finally { await b.close(); srv.close(); }
