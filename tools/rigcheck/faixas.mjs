// tools/rigcheck/faixas.mjs — arte do corpo que NENHUMA faixa revela.
//
// As faixas de recorte repartem a mesma arte: um path que cruza fronteira
// ganha uma cópia recortada em cada faixa que toca. Se a UNIÃO dessas faixas
// não cobrir o path inteiro, sobra arte que ninguém desenha — buraco latente.
// Enquanto os membros estão juntos o vizinho tapa; quando o braço sobe, ele
// aparece como o "vão recortado" na junta do ombro.
//
// POR QUE MEDIR TAMBÉM EM POSE, E NÃO SÓ EM REPOUSO
//
// A versão antiga media só em repouso, apoiada em "faixa e arte são levadas
// pelo mesmo campo de pesos, então a partição se conserva". Isso vale PONTO A
// PONTO, e é aí que a conta antiga escapava: a faixa retangular tinha QUATRO
// pontos. skin.js deforma vértices, e o segmento entre dois vértices continua
// reto — a faixa deformada é o quadrilátero dos quatro cantos movidos, não a
// deformação da faixa. A arte, com centenas de pontos, acompanha o campo; a
// borda da faixa corta em linha reta por cima. Repouso não vê nada disso.
//
// Por isso a faixa hoje é densa (ver base-montar.mjs) e por isso esta medição
// aceita --pose: o repouso continua sendo o portão barato, a pose é o que
// prova que a partição se conserva de fato.
//
// uso:
//   node tools/rigcheck/faixas.mjs [--rig base] [--passo 2]
//   node tools/rigcheck/faixas.mjs --rig base --pose '{"bone_armL":-70}'
import { servirEstudio, LOGIC } from './estudio.mjs';
import { launch } from './cdp.mjs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const PASSO = +arg('passo', 2);
const RIG = arg('rig', null);
const POSE = arg('pose', null);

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
  for (const [l, v] of [['Cauda balançando', false], ['Piscar', false], ['⏹', true], ['Ocultar cauda', true]]) {
    await b.evaluate(CHIP(l, v)); await settle(b);
  }
  await b.evaluate(CLICK('T-Pose')); await settle(b);

  const r = await b.evaluate(`(() => {
    const s = ${LOGIC};
    for (const bo in s.pose) { s.pose[bo].r = 0; s.pose[bo].tx = 0; s.pose[bo].ty = 0; }
    const alvo = ${POSE || 'null'};
    if (alvo) for (const k in alvo) { if (!s.pose[k]) throw new Error('sem osso: ' + k);
      if (typeof alvo[k] === 'number') s.pose[k].r = alvo[k]; else Object.assign(s.pose[k], alvo[k]); }
    s.repaint();
    const svg = s.svg, P = ${PASSO}, pt = svg.createSVGPoint();

    // Quem tem de cobrir o quê: cada cópia recortada de um path traz o recorte
    // no próprio <use> (rig base) ou herda do grupo (rig vestido). Cópias do
    // mesmo path compartilham o índice do id (p0_armL, p0_torso -> 0), e é a
    // UNIÃO das faixas dessas cópias que precisa cobrir o path.
    const grupos = new Map();
    for (const u of svg.querySelectorAll('use')) {
      const alvo = (u.getAttribute('href') || '').slice(1);
      const m = /^p(\\d+)_/.exec(alvo); if (!m) continue;
      let cp = null, e = u;
      while (e && e !== svg && !cp) { cp = e.getAttribute('clip-path'); e = e.parentElement; }
      if (!cp) continue;                       // sem recorte, nada a cobrir
      // 'url(#kTorso)' -> 'kTorso'. Fatiar por posição erra por um caractere e
      // o querySelector devolve null calado — foi o que já mordeu quempinta.mjs.
      const faixa = svg.querySelector('#' + /#([^)"']+)/.exec(cp)[1] + ' path');
      const art = svg.querySelector('defs path#' + alvo);
      if (!faixa || !art) continue;
      const g = grupos.get(m[1]) || { art: null, faixas: [] };
      g.art = g.art || art; g.faixas.push(faixa); grupos.set(m[1], g);
    }

    const dentro = (e, x, y) => { pt.x = x; pt.y = y; try { return e.isPointInFill(pt); } catch (err) { return false; } };
    const orfaos = [];
    for (const [n, g] of grupos) {
      const bb = g.art.getBBox();
      for (let x = bb.x; x <= bb.x + bb.width; x += P)
        for (let y = bb.y; y <= bb.y + bb.height; y += P) {
          if (!dentro(g.art, x, y)) continue;
          if (g.faixas.some((f) => dentro(f, x, y))) continue;
          orfaos.push([Math.round(x), Math.round(y), n]);
        }
    }
    // agrupa em componentes ligados para o relatório ser legível
    const chave = ([x, y]) => x + ',' + y;
    const conj = new Set(orfaos.map(chave));
    const visto = new Set(), pos = new Map(orfaos.map((o) => [chave(o), o]));
    const blocos = [];
    for (const o of orfaos) {
      if (visto.has(chave(o))) continue;
      const pilha = [o], pts = []; visto.add(chave(o));
      while (pilha.length) { const [x, y] = pilha.pop(); pts.push([x, y]);
        for (const [dx, dy] of [[P,0],[-P,0],[0,P],[0,-P]]) { const k = (x+dx) + ',' + (y+dy);
          if (conj.has(k) && !visto.has(k)) { visto.add(k); pilha.push(pos.get(k)); } } }
      blocos.push({ area: Math.round(pts.length * P * P), path: 'p' + o[2],
        caixa: [Math.min(...pts.map(p=>p[0])), Math.min(...pts.map(p=>p[1])),
                Math.max(...pts.map(p=>p[0])), Math.max(...pts.map(p=>p[1]))] });
    }
    blocos.sort((a, c) => c.area - a.area);
    return { total: Math.round(orfaos.length * P * P), grupos: grupos.size,
             blocos: blocos.filter((g) => g.area >= 20).slice(0, 12) };
  })()`);

  console.log(`${RIG === 'base' ? 'bit-base.svg' : 'bit-rig.svg'}${POSE ? ' em ' + POSE : ' em repouso'}`);
  console.log(`  ${r.grupos} paths repartidos por faixa`);
  console.log(`  arte que nenhuma faixa revela: ${r.total} px²\n`);
  for (const g of r.blocos) console.log(`  ${String(g.area).padStart(6)} px²  ${g.path.padEnd(5)} caixa [${g.caixa.join(', ')}]`);
  if (!r.blocos.length) console.log('  nenhuma mancha acima de 20px²');
  process.exit(r.blocos.length ? 1 : 0);
} finally { await b.close(); srv.close(); }
