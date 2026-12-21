// tools/rigcheck/lottie.mjs — portão do arquivo EXPORTADO.
//
// O palco e o Lottie são dois renderizadores diferentes lendo a mesma árvore, e
// já houve dois defeitos que só existiam no arquivo exportado, invisíveis aqui:
// o punho da manga afundando para o fim da pilha (groupOf devolvia null, rank
// virava -1) e, agora, o risco de a hierarquia nova achatar os slots de rosto
// num bloco só — a expressão pararia de trocar no arquivo, sem sintoma no
// estúdio.
//
// uso: node tools/rigcheck/lottie.mjs
import { servirEstudio, LOGIC } from './estudio.mjs';
import { launch } from './cdp.mjs';

const q = (s) => JSON.stringify(s);
const settle = (b) => b.evaluate(`new Promise(r => { let n=0;
  const t=()=>(++n<4?requestAnimationFrame(t):setTimeout(()=>r(1),30)); requestAnimationFrame(t); })`);

const ok = [], falha = [];
const checa = (nome, cond, extra = '') => (cond ? ok : falha).push(`${nome}${extra ? ' — ' + extra : ''}`);

const srv = await servirEstudio();
const b = await launch({ width: 1280, height: 900 });
try {
  await b.navigate(srv.url());
  await b.evaluate(`(async () => { for(let i=0;i<200;i++){
    const p=document.querySelector('defs path#p0_torso');
    if(p&&(p.getAttribute('d')||'').length>100) return 'ok';
    await new Promise(r=>setTimeout(r,100)); } throw new Error('nao carregou'); })()`);
  await settle(b);

  const r = await b.evaluate(`(() => {
    const s = ${LOGIC};
    const a = s.ANIMS.acenar;
    const anim = { dur: a.dur, tracks: JSON.parse(JSON.stringify(a.tracks)) };
    const slotsNoSvg = [...s.svg.querySelectorAll('g.slot')].map(g => g.id);
    // slot escondido nao vira camada de proposito (o export assa a expressao
    // escolhida). Para medir se o walk ACHOU cada slot, liga todos.
    const todos = {}; for (const id of slotsNoSvg) todos[id] = true;
    const json = s.exp.buildLottie(s.svg, anim, todos, {}, 'teste', s.stretchOpts());
    s.bakeSkin(json, anim);
    // e um segundo export com a expressao real, para conferir a selecao
    const real = s.exp.buildLottie(s.svg, anim, s.slotStateNow(), {}, 'teste2', s.stretchOpts());
    const olho = real.layers.find(l => l.nm === 'slot_eyeR_open');
    const contaElipse = (its) => (its || []).reduce((n, it) =>
      n + (it.ty === 'el' ? 1 : 0) + (it.it ? contaElipse(it.it) : 0), 0);
    return { nomes: json.layers.map(l => l.nm), slotsNoSvg,
             slotsDeTopo: [...s.svg.querySelectorAll('g.slot')]
               .filter(g => !g.parentNode.closest('g.slot')).map(g => g.id),
             ativos: Object.entries(s.slotStateNow()).filter(([, v]) => v !== false).map(([k]) => k),
             nomesReais: real.layers.map(l => l.nm),
             elipsesNoOlho: olho ? contaElipse(olho.shapes) : -1,
             ordem: json.layers.filter(l => l.ty === 4).map(l => l.nm) };
  })()`);

  // 1. todo slot de TOPO vira camada própria — é o que permite trocar expressão.
  // Slot dentro de slot (o "liner"/"plain" do olho) é assado junto, de propósito:
  // quem escolhe entre eles é a visibilidade na hora do export.
  const semCamada = r.slotsDeTopo.filter((id) => !r.nomes.includes(id));
  checa('todo slot de topo virou camada', semCamada.length === 0,
    semCamada.length ? 'sem camada: ' + semCamada.join(', ') : `${r.slotsDeTopo.length} slots`);
  checa('slot escondido dentro de outro slot fica fora do arquivo', r.elipsesNoOlho === 0,
    `${r.elipsesNoOlho} elipse(s) do olho "simples" na camada do olho aberto`);

  // 1b. e o export com a expressão real leva só os slots ligados
  const ligadosFora = r.slotsDeTopo.filter((id) => r.nomesReais.includes(id) && !r.ativos.includes(id));
  const ligadosDentro = r.ativos.filter((id) => r.slotsDeTopo.includes(id) && !r.nomesReais.includes(id));
  checa('o export leva exatamente os slots ligados', !ligadosFora.length && !ligadosDentro.length,
    `sobrando: ${ligadosFora.join(',') || '—'} / faltando: ${ligadosDentro.join(',') || '—'}`);

  // 2. as seis bocas e os quatro olhos são camadas SEPARADAS, não um bloco só
  for (const grupo of [['boca', /^slot_mouth_/], ['olho', /^slot_eye/], ['mão', /^slot_hand/]]) {
    const n = r.nomes.filter((nm) => grupo[1].test(nm)).length;
    const noSvg = r.slotsDeTopo.filter((nm) => grupo[1].test(nm)).length;
    checa(`slots de ${grupo[0]} saem separados`, n === noSvg, `${n} camadas para ${noSvg} slots`);
  }

  // 3. nenhuma camada de forma ficou sem lugar na ordem de pintura
  const semRank = await b.evaluate(`(() => {
    const s = ${LOGIC};
    const groupOf = nm => { if(nm.startsWith('skin_')) return nm;
      if(nm.endsWith('_sh')) return nm.slice(0,-3);
      const el=s.svg.querySelector('#'+nm);
      const bone=el&&el.closest('g[id^=bone_]'); if(bone) return bone.id;
      return (el && el.id) ? el.id : null; };
    const conhecidos = new Set(s.Z_GROUPS.flat());
    return ${JSON.stringify(r.ordem)}.filter(nm => { const g = groupOf(nm); return !g || !conhecidos.has(g); });
  })()`);
  checa('toda camada de forma cai num grupo de Z_GROUPS', semRank.length === 0,
    semRank.length ? 'sem lugar: ' + semRank.join(', ') : `${r.ordem.length} camadas`);

  // 4. as peças deformadas (SKIN_GROUPS) estão todas lá, o trapézio inclusive
  const skinIds = await b.evaluate(`JSON.stringify(${LOGIC}.SKIN_GROUPS.map(g=>g.id))`);
  const faltando = JSON.parse(skinIds).filter((id) => !r.nomes.includes(id));
  checa('toda peça de SKIN_GROUPS virou camada', faltando.length === 0,
    faltando.length ? 'faltou: ' + faltando.join(', ') : JSON.parse(skinIds).join(', '));

  checa('sem excecao registrada', (await b.evaluate(`window.__erros ? window.__erros.length : 0`)) === 0);
} finally { await b.close(); srv.close(); }

console.log('\nPASSOU:');
ok.forEach((l) => console.log('  ok  ' + l));
if (falha.length) { console.log('\nFALHOU:'); falha.forEach((l) => console.log('  XX  ' + l)); }
console.log(`\n${ok.length} ok, ${falha.length} falha(s)`);
process.exit(falha.length ? 1 : 0);
