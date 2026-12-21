// tools/rigcheck/afinar.mjs — testa variantes de SKIN_REGION medindo o rasgo,
// sem editar arquivo e sem recarregar a página a cada tentativa.
//
// O rasgo (pontos vizinhos do contorno se separando quando um osso gira) é o
// que se vê como distorção em movimento. Aqui cada variante é aplicada em
// memória, o skinning é reconstruído, e a mesma varredura roda em cima —
// então as variantes são comparáveis entre si por construção.
//
// uso: node tools/rigcheck/afinar.mjs
import { servirEstudio, LOGIC } from './estudio.mjs';
import { launch } from './cdp.mjs';

// Faixa de giro por osso. Só os que a varredura acusou, para a corrida ser
// curta o bastante para iterar.
const OSSOS = {
  bone_torso: [-20, 20], bone_head: [-40, 40],
  bone_armL: [-100, 100], bone_armL_fore: [0, 130],
  bone_armR: [-100, 100], bone_armR_fore: [0, 130],
  bone_legL: [-40, 60], bone_legL_shin: [0, 90],
  bone_legR: [-40, 60], bone_legR_shin: [0, 90],
};
const PASSOS = 5;

// Cada variante é um patch parcial: só as chaves citadas mudam.
// `limM` é a largura da transição do limite lateral; `margin` a da caixa.
const VARIANTES = [
  { nome: 'atual (referência)', patch: {} },
  { nome: 'limM 30 nos braços', patch: {
    bone_armL: { limM: 30 }, bone_armL_fore: { limM: 30 },
    bone_armR: { limM: 30 }, bone_armR_fore: { limM: 30 } } },
  { nome: 'limM 45 nos braços', patch: {
    bone_armL: { limM: 45 }, bone_armL_fore: { limM: 45 },
    bone_armR: { limM: 45 }, bone_armR_fore: { limM: 45 } } },
  { nome: 'limM 45 braços + 30 pernas', patch: {
    bone_armL: { limM: 45 }, bone_armL_fore: { limM: 45 },
    bone_armR: { limM: 45 }, bone_armR_fore: { limM: 45 },
    bone_legL: { limM: 30 }, bone_legL_shin: { limM: 30 },
    bone_legR: { limM: 30 }, bone_legR_shin: { limM: 30 } } },
  { nome: 'limM 60 braços + 40 pernas', patch: {
    bone_armL: { limM: 60 }, bone_armL_fore: { limM: 60 },
    bone_armR: { limM: 60 }, bone_armR_fore: { limM: 60 },
    bone_legL: { limM: 40 }, bone_legL_shin: { limM: 40 },
    bone_legR: { limM: 40 }, bone_legR_shin: { limM: 40 } } },
  { nome: 'limM 45/30 + torso margin 60', patch: {
    bone_armL: { limM: 45 }, bone_armL_fore: { limM: 45 },
    bone_armR: { limM: 45 }, bone_armR_fore: { limM: 45 },
    bone_legL: { limM: 30 }, bone_legL_shin: { limM: 30 },
    bone_legR: { limM: 30 }, bone_legR_shin: { limM: 30 },
    bone_torso: { margin: 60 } } },
  { nome: 'limM 45/30 + torso 60 + cabeça t0 -0.4', patch: {
    bone_armL: { limM: 45 }, bone_armL_fore: { limM: 45 },
    bone_armR: { limM: 45 }, bone_armR_fore: { limM: 45 },
    bone_legL: { limM: 30 }, bone_legL_shin: { limM: 30 },
    bone_legR: { limM: 30 }, bone_legR_shin: { limM: 30 },
    bone_torso: { margin: 60 }, bone_head: { t0: -0.4, narrow: 0.6 } } },
];

const q = (s) => JSON.stringify(s);
const settle = (b) => b.evaluate(`new Promise(r => { let n=0;
  const t=()=>(++n<3?requestAnimationFrame(t):setTimeout(()=>r(1),20)); requestAnimationFrame(t); })`);
const CHIP = (l, on) => `(() => {
  const b=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===${q(l)});
  if(!b) return 'x'; if((getComputedStyle(b).backgroundColor==='rgb(249, 187, 19)')===${on}) return 'ja';
  b.click(); return 'ok'; })()`;
const CLICK = (l) => `(() => {
  const b=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===${q(l)});
  if(!b) return 'x'; b.click(); return 'ok'; })()`;

const srv = await servirEstudio();
const b = await launch({ width: 1280, height: 800 });
const resultados = [];
try {
  await b.navigate(srv.url());
  await b.evaluate(`(async () => { for(let i=0;i<200;i++){
    const p=document.querySelector('defs path#p0_torso');
    if(p&&(p.getAttribute('d')||'').length>100) return 'ok';
    await new Promise(r=>setTimeout(r,100)); } throw new Error('nao carregou'); })()`);
  for (const [l, v] of [['Cauda balançando', false], ['Piscar', false], ['⏹', true]]) {
    await b.evaluate(CHIP(l, v)); await settle(b);
  }
  await b.evaluate(CLICK('T-Pose')); await settle(b);

  // guarda o SKIN_REGION original e prepara o reconstrutor
  //
  // Remontar a malha era um import() do modulo de skinning pela URL — o estudio
  // era um arquivo servido cru e dava para alcançar um irmao dele. Empacotado
  // nao da, e a saida nao foi reabrir a caixa: o estudio ganhou `remontarMalha`,
  // que e o mesmo que ele ja fazia no boot e ao sair do editor.
  await b.evaluate(`(() => {
    const s = ${LOGIC};
    window.__base = JSON.parse(JSON.stringify(s.SKIN_REGION));
    window.__rebuild = () => { const s2 = ${LOGIC}; s2.remontarMalha(); s2.repaint(); };
    return 'ok';
  })()`);

  for (const variante of VARIANTES) {
    // aplica o patch por cima do original e reconstrói o skinning
    const r = await b.evaluate(`(() => {
      const s = ${LOGIC};
      s.SKIN_REGION = JSON.parse(JSON.stringify(window.__base));
      const patch = ${JSON.stringify(variante.patch)};
      for (const osso in patch) {
        if (!s.SKIN_REGION[osso]) return 'osso inexistente: ' + osso;
        Object.assign(s.SKIN_REGION[osso], patch[osso]);
      }
      window.__rebuild();
      return 'ok';
    })()`);
    if (r !== 'ok') throw new Error(`${variante.nome}: ${r}`);
    await settle(b);

    const medida = await b.evaluate(`(async () => {
      const s = ${LOGIC};
      const ler = () => { const o = {};
        for (const p of document.querySelectorAll('defs path[id]')) o[p.id] = p.getAttribute('d');
        return o; };
      const nums = (d) => (d.match(/-?\\d*\\.?\\d+/g) || []).map(Number);
      const espera = () => new Promise(r => { let n = 0;
        const t = () => (++n < 3 ? requestAnimationFrame(t) : setTimeout(() => r(1), 20)); requestAnimationFrame(t); });
      const OSSOS = ${JSON.stringify(OSSOS)}, PASSOS = ${PASSOS};
      let pior = 0, quantos = 0, ondePior = null, qualOsso = null;
      for (const osso in OSSOS) {
        for (const bo in s.pose) { s.pose[bo].r = 0; s.pose[bo].tx = 0; s.pose[bo].ty = 0; }
        s.repaint(); await espera();
        const base = ler();
        const [lo, hi] = OSSOS[osso];
        for (let k = 0; k <= PASSOS; k++) {
          s.pose[osso].r = lo + ((hi - lo) * k) / PASSOS;
          s.repaint(); await espera();
          const agora = ler();
          for (const id in base) {
            const a = nums(base[id]), c = nums(agora[id]);
            if (a.length !== c.length) continue;
            const d = [];
            for (let i = 0; i < a.length; i += 2) d.push(Math.hypot(c[i] - a[i], c[i + 1] - a[i + 1]));
            // só conta par que esta JUNTO em repouso — ver varredura.mjs
            for (let j = 1; j < d.length; j++) {
              const dx = a[j * 2] - a[(j - 1) * 2], dy = a[j * 2 + 1] - a[(j - 1) * 2 + 1];
              if (Math.hypot(dx, dy) > 25) continue;
              const dif = Math.abs(d[j] - d[j - 1]);
              if (dif > 40) quantos++;
              if (dif > pior) { pior = dif; ondePior = [Math.round(a[j * 2]), Math.round(a[j * 2 + 1])]; qualOsso = osso; }
            }
          }
        }
      }
      for (const bo in s.pose) { s.pose[bo].r = 0; s.pose[bo].tx = 0; s.pose[bo].ty = 0; }
      s.repaint();
      return { pior, quantos, ondePior, qualOsso };
    })()`);
    resultados.push({ ...variante, ...medida });
    console.log(`${variante.nome.padEnd(38)} pior ${String(Math.round(medida.pior)).padStart(4)}px  rasgos ${String(medida.quantos).padStart(5)}  (${medida.qualOsso} em ${medida.ondePior})`);
  }
} finally { await b.close(); srv.close(); }

const ref = resultados[0];
console.log('\nranking por pior rasgo:');
for (const r of [...resultados].sort((a, b2) => a.pior - b2.pior)) {
  const dp = ((r.pior - ref.pior) / ref.pior * 100).toFixed(0);
  const dq = ((r.quantos - ref.quantos) / Math.max(1, ref.quantos) * 100).toFixed(0);
  console.log(`  ${String(Math.round(r.pior)).padStart(4)}px  ${String(r.quantos).padStart(5)} rasgos  ${dp > 0 ? '+' : ''}${dp}% pior / ${dq > 0 ? '+' : ''}${dq}% qtd   ${r.nome}`);
}
