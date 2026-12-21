// tools/rigcheck/ombro.mjs — calcula a peça que fecha o vão do ombro.
//
// O vão que aparece ao levantar o braço é fundo ILHADO entre a mandíbula e a
// manga: o tronco termina exatamente na linha do ombro, e quando o braço sobe
// não existe nada por trás para aparecer. A correção é a mesma de qualquer rig
// 2D — um toco de pescoço/trapézio que vive escondido atrás da cabeça.
//
// Desenhar esse toco no olho é chute. Aqui ele é DEDUZIDO: para cada pose da
// varredura, uma célula da grade é PERMITIDA se está pintada ou se cai dentro
// de um vão fechado. A peça é a interseção disso em todas as poses, erodida de
// uma célula. Por construção ela preenche todo vão fechado e nunca escapa da
// silhueta em nenhuma das poses varridas.
//
// uso: node tools/rigcheck/ombro.mjs [--passo 3] [--caixa x0,y0,x1,y1]
import { servirEstudio, LOGIC } from './estudio.mjs';
import { launch } from './cdp.mjs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const PASSO = +arg('passo', 3);
const CAIXA = arg('caixa', '330,250,670,440').split(',').map(Number);

// A peça só é segura nas poses varridas, então a varredura tem de cobrir o
// envelope de movimento: braços em toda a faixa, cabeça e tronco nos extremos,
// e as combinações que a animação realmente produz.
const POSES = [];
for (const a of [-100, -86, -60, -40, 0, 40, 75, 100]) POSES.push({ bone_armL: a, bone_armL_fore: a > 0 ? 25 : -6 });
for (const a of [-100, -75, -60, -40, 0, 40, 86, 113]) POSES.push({ bone_armR: a, bone_armR_fore: a < 0 ? -25 : 6 });
// Cabeça e tronco vão só até o envelope que o rig realmente usa. Varrer cabeça
// a ±30 e tronco a ±15 — ângulos que nenhuma pose nem animação alcança (a
// maior é 8,5° de cabeça e 3,5° de tronco) — encolhia a peça a ponto de ela
// não chegar mais no vão que precisa fechar.
for (const h of [-20, -10, 0, 10, 20]) {
  POSES.push({ bone_head: h });
  POSES.push({ bone_head: h, bone_armL: 75, bone_armL_fore: 25 });
  POSES.push({ bone_head: h, bone_armR: -60, bone_armR_fore: -45 });
}
for (const t of [-6, -3, 0, 3, 6]) POSES.push({ bone_torso: t, bone_armL: 60, bone_armR: -60 });
POSES.push({ bone_armL: 75, bone_armL_fore: 25, bone_armR: -75, bone_armR_fore: -25 });
POSES.push({ bone_armL: -86, bone_armL_fore: -6, bone_armR: 86, bone_armR_fore: 6 });
POSES.push({ bone_armR: 113, bone_armR_fore: 129, bone_head: 7, bone_torso: 2 }); // Pensativo
POSES.push({ bone_armL: -75, bone_armL_fore: -95, bone_armR: 75, bone_armR_fore: 95 }); // Braços cruzados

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

// devolve, para uma pose, a máscara "pintado OU vão fechado" na caixa pedida
const MASCARA = (bones, passo, caixa) => `(async () => {
  const s = ${LOGIC};
  for (const b in s.pose) { s.pose[b].r = 0; s.pose[b].tx = 0; s.pose[b].ty = 0; }
  const alvo = ${JSON.stringify(bones)};
  for (const b in alvo) { if (!s.pose[b]) return {erro:'sem osso '+b}; s.pose[b].r = alvo[b]; }
  s.repaint();
  await new Promise(r => { let n=0; const t=()=>(++n<3?requestAnimationFrame(t):setTimeout(()=>r(1),20)); requestAnimationFrame(t); });
  const svg = s.svg, P = ${passo};
  const m = svg.getScreenCTM(), pt = svg.createSVGPoint();
  // grade grande o bastante para a inundação enxergar a tela toda
  const GX0 = -20, GY0 = -20, GX1 = 1018, GY1 = 1044;
  const W = Math.floor((GX1-GX0)/P)+1, H = Math.floor((GY1-GY0)/P)+1;
  const pint = new Uint8Array(W*H);
  for (let j=0;j<H;j++) for (let i=0;i<W;i++) {
    pt.x = GX0+i*P; pt.y = GY0+j*P;
    const sp = pt.matrixTransform(m);
    const el = document.elementFromPoint(sp.x, sp.y);
    if (el && el !== svg && svg.contains(el)) pint[j*W+i] = 1;
  }
  const fora = new Uint8Array(W*H), fila = [];
  const push = (i,j) => { if(i<0||j<0||i>=W||j>=H) return; const k=j*W+i;
    if(fora[k]||pint[k]) return; fora[k]=1; fila.push(k); };
  for (let i=0;i<W;i++){ push(i,0); push(i,H-1); }
  for (let j=0;j<H;j++){ push(0,j); push(W-1,j); }
  while (fila.length) { const k=fila.pop(), i=k%W, j=(k-i)/W;
    push(i+1,j); push(i-1,j); push(i,j+1); push(i,j-1); }
  // recorta na caixa pedida: permitido = pintado ou (fundo nao alcancado)
  const [CX0,CY0,CX1,CY1] = ${JSON.stringify(caixa)};
  const w = Math.floor((CX1-CX0)/P)+1, h = Math.floor((CY1-CY0)/P)+1;
  const out = new Array(w*h);
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
    const gi = Math.round((CX0+i*P-GX0)/P), gj = Math.round((CY0+j*P-GY0)/P);
    const k = gj*W+gi;
    out[j*w+i] = (pint[k] || !fora[k]) ? 1 : 0;
  }
  for (const b in s.pose) { s.pose[b].r = 0; s.pose[b].tx = 0; s.pose[b].ty = 0; }
  s.repaint();
  return { w, h, mask: out.join('') };
})()`;

// --- traçado do contorno: bordas de célula costuradas em laços, depois RDP ---
function contorno(mask, w, h, x0, y0, P) {
  const dentro = (i, j) => i >= 0 && j >= 0 && i < w && j < h && mask[j * w + i] === 1;
  // aresta dirigida: mantém o interior à esquerda, o que fecha laços sozinho
  const arestas = new Map();
  const chave = (a, b) => a[0] + ',' + a[1] + '>' + b[0] + ',' + b[1];
  const add = (a, b) => arestas.set(a[0] + ',' + a[1], [...(arestas.get(a[0] + ',' + a[1]) || []), b]);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (!dentro(i, j)) continue;
    if (!dentro(i, j - 1)) add([i, j], [i + 1, j]);
    if (!dentro(i + 1, j)) add([i + 1, j], [i + 1, j + 1]);
    if (!dentro(i, j + 1)) add([i + 1, j + 1], [i, j + 1]);
    if (!dentro(i - 1, j)) add([i, j + 1], [i, j]);
  }
  const lacos = [];
  const usados = new Set();
  for (const [k, saidas] of arestas) for (const dest of saidas) {
    const ini = k.split(',').map(Number);
    if (usados.has(chave(ini, dest))) continue;
    const laco = [ini]; let atual = ini, prox = dest;
    for (let n = 0; n < 200000; n++) {
      usados.add(chave(atual, prox));
      laco.push(prox);
      if (prox[0] === ini[0] && prox[1] === ini[1]) break;
      const opcoes = (arestas.get(prox[0] + ',' + prox[1]) || []).filter((d) => !usados.has(chave(prox, d)));
      if (!opcoes.length) break;
      atual = prox; prox = opcoes[0];
    }
    if (laco.length > 8) lacos.push(laco);
  }
  const rdp = (pts, tol) => {
    if (pts.length < 3) return pts;
    let melhor = 0, idx = 0;
    const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / len;
      if (d > melhor) { melhor = d; idx = i; }
    }
    if (melhor <= tol) return [pts[0], pts[pts.length - 1]];
    return [...rdp(pts.slice(0, idx + 1), tol).slice(0, -1), ...rdp(pts.slice(idx), tol)];
  };
  // RDP direto num laço FECHADO devolve dois pontos: como o primeiro e o
  // último coincidem, a corda tem comprimento zero e toda distância dá zero.
  // Corta-se o laço no ponto mais distante do início antes de simplificar.
  const rdpFechado = (pts, tol) => {
    if (pts.length < 4) return pts;
    let idx = 0, melhor = -1;
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]);
      if (d > melhor) { melhor = d; idx = i; }
    }
    return [...rdp(pts.slice(0, idx + 1), tol).slice(0, -1), ...rdp(pts.slice(idx), tol)];
  };
  return lacos.map((l) => rdpFechado(l, 1.2).map(([i, j]) => [x0 + i * P - P / 2, y0 + j * P - P / 2]));
}

const srv = await servirEstudio();
const b = await launch({ width: 1400, height: 1100 });
try {
  await b.navigate(srv.url());
  await b.evaluate(`(async () => { for(let i=0;i<200;i++){
    const p=document.querySelector('defs path#p0_torso');
    if(p&&(p.getAttribute('d')||'').length>100) return 'ok';
    await new Promise(r=>setTimeout(r,100)); } throw new Error('nao carregou'); })()`);
  for (const [l, v] of [['Cauda balançando', false], ['Piscar', false], ['⏹', true], ['Ocultar cauda', true]]) {
    await b.evaluate(CHIP(l, v)); await settle(b);
  }
  await b.evaluate(CLICK('T-Pose')); await settle(b);
  await b.evaluate(`(() => { const s=${LOGIC}; s.setViewBox({x:0,y:0,w:998,h:1024}); return 'ok'; })()`);
  await settle(b);

  const SONDAS = [[406, 319, 'ombro esq. (braço a 75)'], [600, 314, 'ombro dir. (acenar)'],
    [641, 272, 'ombro dir. alto'], [565, 318, 'ombro dir. (braço a -100)'],
    [351, 359, 'cabeça a -30'], [600, 360, 'cabeça a 30']];
  const culpados = SONDAS.map(() => []);

  let inter = null, w = 0, h = 0;
  for (let n = 0; n < POSES.length; n++) {
    const r = await b.evaluate(MASCARA(POSES[n], PASSO, CAIXA));
    if (r.erro) throw new Error(r.erro);
    w = r.w; h = r.h;
    const m = r.mask;
    SONDAS.forEach(([x, y], si) => {
      const i = Math.round((x - CAIXA[0]) / PASSO), j = Math.round((y - CAIXA[1]) / PASSO);
      if (i >= 0 && j >= 0 && i < w && j < h && m[j * w + i] === '0') culpados[si].push(JSON.stringify(POSES[n]));
    });
    if (!inter) inter = m.split('').map(Number);
    else for (let i = 0; i < inter.length; i++) if (m[i] === '0') inter[i] = 0;
    process.stdout.write(`\r  pose ${n + 1}/${POSES.length}   `);
  }
  console.log('');
  SONDAS.forEach(([x, y, nome], si) => {
    if (culpados[si].length) console.log(`  (${x},${y}) ${nome}: fundo externo em ${culpados[si].length} pose(s), ex.: ${culpados[si].slice(0, 3).join(' ')}`);
  });

  // erode uma célula: margem contra o serrilhado da amostragem
  const erodido = inter.slice();
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (!inter[j * w + i]) continue;
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
      const a = i + dx, c = j + dy;
      if (a < 0 || c < 0 || a >= w || c >= h || !inter[c * w + a]) { erodido[j * w + i] = 0; break; }
    }
  }
  // a peça só serve se alcançar os vãos que buracos.mjs mediu
  const cobre = (x, y) => {
    const i = Math.round((x - CAIXA[0]) / PASSO), j = Math.round((y - CAIXA[1]) / PASSO);
    return i >= 0 && j >= 0 && i < w && j < h ? !!erodido[j * w + i] : false;
  };
  for (const [x, y, nome] of [[406, 319, 'ombro esq. (braço a 75)'], [600, 314, 'ombro dir. (acenar)'],
    [641, 272, 'ombro dir. alto'], [565, 318, 'ombro dir. (braço a -100)'],
    [351, 359, 'cabeça a -30'], [600, 360, 'cabeça a 30']]) {
    console.log(`  ${cobre(x, y) ? 'alcança' : 'NÃO alcança'}  (${x},${y})  ${nome}`);
  }
  const area = erodido.reduce((a, v) => a + v, 0) * PASSO * PASSO;
  const lacos = contorno(erodido, w, h, CAIXA[0], CAIXA[1], PASSO);
  lacos.sort((a, c) => c.length - a.length);
  console.log(`peça: ${area} px², ${lacos.length} laço(s), maior com ${lacos[0] ? lacos[0].length : 0} pontos`);
  const d = lacos.map((l) => 'M' + l.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z').join('');
  console.log('\nd=' + d);
} finally { await b.close(); srv.close(); }
