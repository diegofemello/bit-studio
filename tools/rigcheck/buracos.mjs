// tools/rigcheck/buracos.mjs — acha VÃO FECHADO na silhueta.
//
// O defeito que o usuário circulou ("as juntas do ombro ficam com um vão
// recortado") não é rasgo de malha nem peso errado: é fundo aparecendo dentro
// do contorno do personagem. Ninguém percebe fundo do lado de fora; o que salta
// aos olhos é o fundo ILHADO, cercado de arte por todos os lados.
//
// Então a medida é topológica, não geométrica: amostra-se a ocupação numa
// grade, inunda-se a partir da borda da tela, e o que sobra de fundo sem ser
// alcançado é vão fechado. Área em px², centro, e a pose que o abriu.
//
// E O CORPO NU PRECISA DESTE PORTÃO MAIS QUE O RIG VESTIDO, que foi a lição de
// tê-lo rodado só no padrão por tempo demais. No BIT vestido a junta do braço
// com o tronco é moletom escuro contra moletom escuro: a fresta existe e não se
// vê. Na pele nua ela aparece como uma tira de FUNDO entre o braço e o flanco.
// Por isso `--rig base`.
//
// uso: node tools/rigcheck/buracos.mjs [--rig base] [--passo 3] [--json arquivo]
import { writeFile } from 'node:fs/promises';
import { servirEstudio, LOGIC } from './estudio.mjs';
import { launch } from './cdp.mjs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const PASSO = +arg('passo', 3);
const JSON_OUT = arg('json', null);
const RIG = arg('rig', null);

// poses varridas: as que levantam o braço são as que abrem o vão do ombro,
// mas a varredura passa por todas as juntas para não trocar um vão por outro.
const POSES = [
  { nome: 'T-Pose', bones: {} },
  { nome: 'braço esq. a 40', bones: { bone_armL: 40 } },
  { nome: 'braço esq. a 75', bones: { bone_armL: 75, bone_armL_fore: 25 } },
  { nome: 'braço esq. a 100', bones: { bone_armL: 100, bone_armL_fore: 20 } },
  { nome: 'braço dir. a -40', bones: { bone_armR: -40 } },
  { nome: 'braço dir. a -60 (acenar)', bones: { bone_armR: -60, bone_armR_fore: -45 } },
  { nome: 'braço dir. a -100', bones: { bone_armR: -100, bone_armR_fore: -20 } },
  { nome: 'os dois levantados', bones: { bone_armL: 75, bone_armL_fore: 25, bone_armR: -75, bone_armR_fore: -25 } },
  { nome: 'repouso (braços baixos)', bones: { bone_armL: -86, bone_armL_fore: -6, bone_armR: 86, bone_armR_fore: 6 } },
  // A cabeça só chega a 8,5° nas animações e a 7° nas poses; ±20 já é o dobro
  // da folga. ±30 fica na lista para o limite ficar medido, não suposto.
  { nome: 'cabeça a -20', bones: { bone_head: -20 } },
  { nome: 'cabeça a 20', bones: { bone_head: 20 } },
  { nome: 'cabeça a -30 (fora de uso)', bones: { bone_head: -30 } },
  { nome: 'cabeça a 30 (fora de uso)', bones: { bone_head: 30 } },
  { nome: 'tronco a 15', bones: { bone_torso: 15 } },
  { nome: 'perna esq. a 45', bones: { bone_legL: 45, bone_legL_shin: -40 } },
  { nome: 'perna dir. a 45', bones: { bone_legR: 45, bone_legR_shin: -40 } },
];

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

// Roda dentro da página: monta a pose, amostra a ocupação e devolve os vãos.
const MEDIR = (bones, passo) => `(async () => {
  const s = ${LOGIC};
  for (const b in s.pose) { s.pose[b].r = 0; s.pose[b].tx = 0; s.pose[b].ty = 0; }
  const alvo = ${JSON.stringify(bones)};
  for (const b in alvo) { if (!s.pose[b]) return {erro: 'sem osso ' + b}; s.pose[b].r = alvo[b]; }
  s.repaint();
  await new Promise(r => { let n=0; const t=()=>(++n<3?requestAnimationFrame(t):setTimeout(()=>r(1),20)); requestAnimationFrame(t); });

  const svg = s.svg, P = ${passo};
  const m = svg.getScreenCTM();
  const pt = svg.createSVGPoint();
  // caixa em coordenadas do SVG: o palco inteiro, com folga
  const X0 = -20, X1 = 1018, Y0 = -20, Y1 = 1044;
  const W = Math.floor((X1 - X0) / P) + 1, H = Math.floor((Y1 - Y0) / P) + 1;
  const ocup = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    pt.x = X0 + i * P; pt.y = Y0 + j * P;
    const sp = pt.matrixTransform(m);
    const el = document.elementFromPoint(sp.x, sp.y);
    if (el && el !== svg && svg.contains(el)) ocup[j * W + i] = 1;
  }
  // inunda o fundo a partir da borda
  const fora = new Uint8Array(W * H);
  const fila = [];
  const push = (i, j) => { const k = j * W + i;
    if (i < 0 || j < 0 || i >= W || j >= H || fora[k] || ocup[k]) return; fora[k] = 1; fila.push(k); };
  for (let i = 0; i < W; i++) { push(i, 0); push(i, H - 1); }
  for (let j = 0; j < H; j++) { push(0, j); push(W - 1, j); }
  while (fila.length) { const k = fila.pop(), i = k % W, j = (k - i) / W;
    push(i + 1, j); push(i - 1, j); push(i, j + 1); push(i, j - 1); }
  // o que sobrou de fundo não alcançado é vão fechado: agrupa em componentes
  const visto = new Uint8Array(W * H), vaos = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k0 = j * W + i;
    if (ocup[k0] || fora[k0] || visto[k0]) continue;
    const pilha = [k0]; visto[k0] = 1; const pts = [];
    while (pilha.length) { const k = pilha.pop(), x = k % W, y = (k - x) / W; pts.push([x, y]);
      for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const a = x + dx, b = y + dy;
        if (a < 0 || b < 0 || a >= W || b >= H) continue; const kk = b * W + a;
        if (!ocup[kk] && !fora[kk] && !visto[kk]) { visto[kk] = 1; pilha.push(kk); } } }
    const cx = X0 + P * pts.reduce((a, p) => a + p[0], 0) / pts.length;
    const cy = Y0 + P * pts.reduce((a, p) => a + p[1], 0) / pts.length;
    vaos.push({ area: pts.length * P * P, centro: [Math.round(cx), Math.round(cy)],
      caixa: [X0 + P * Math.min(...pts.map(p=>p[0])), Y0 + P * Math.min(...pts.map(p=>p[1])),
              X0 + P * Math.max(...pts.map(p=>p[0])), Y0 + P * Math.max(...pts.map(p=>p[1]))] });
  }
  for (const b in s.pose) { s.pose[b].r = 0; s.pose[b].tx = 0; s.pose[b].ty = 0; }
  s.repaint();
  vaos.sort((a, b) => b.area - a.area);
  return { vaos };
})()`;

const srv = await servirEstudio();
const b = await launch({ width: 1400, height: 1100 });
const saida = [];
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
  // o palco inteiro visível: sem isso elementFromPoint devolve null fora da janela
  await b.evaluate(`(() => { const s=${LOGIC}; s.setViewBox({x:0,y:0,w:998,h:1024}); return 'ok'; })()`);
  await settle(b);

  for (const pose of POSES) {
    const r = await b.evaluate(MEDIR(pose.bones, PASSO));
    if (r.erro) throw new Error(`${pose.nome}: ${r.erro}`);
    saida.push({ pose: pose.nome, vaos: r.vaos });
    const grandes = r.vaos.filter((v) => v.area >= 20);
    const tot = grandes.reduce((a, v) => a + v.area, 0);
    console.log(`${pose.nome.padEnd(28)} ${String(grandes.length).padStart(2)} vão(s)  ${String(tot).padStart(6)} px²` +
      (grandes.length ? '   ' + grandes.slice(0, 3).map((v) => `${v.area}px² em (${v.centro})`).join(', ') : ''));
  }
} finally { await b.close(); srv.close(); }

const total = saida.reduce((a, p) => a + p.vaos.filter((v) => v.area >= 20).reduce((x, v) => x + v.area, 0), 0);
console.log(`\ntotal: ${total} px² de vão fechado em ${POSES.length} poses (grade de ${PASSO}px; vãos < 20px² ignorados)`);
if (JSON_OUT) { await writeFile(JSON_OUT, JSON.stringify(saida, null, 1)); console.log('json em ' + JSON_OUT); }
process.exit(total > 0 ? 1 : 0);
