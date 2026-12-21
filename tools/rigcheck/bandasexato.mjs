// tools/rigcheck/bandasexato.mjs — quanto de cada cópia do contorno é morto,
// medido com a geometria EXATA do navegador.
//
// A versão sem browser (bandas.mjs) aproxima a cápsula do recorte pelos seus
// vértices e ignora as curvas, o que faz pontos perto da borda oscilarem entre
// dentro e fora e fragmenta artificialmente os trechos. Aqui quem responde é
// `isPointInFill` do próprio SVG, que respeita a curva.
//
// Mede também, para cada ponto FORA, a distância até o recorte — é ela que
// diz o que dá para descartar com folga sem nunca tocar no que o recorte
// poderia revelar.
import { servirEstudio } from './estudio.mjs';
import { launch } from './cdp.mjs';

const FAIXAS = [
  ['p0_torso', 'kTorso'], ['p0_armL', 'kArmL'], ['p0_armR', 'kArmR'],
  ['p0_legL', 'kLegL'], ['p0_legR', 'kLegR'],
];
const MARGEM = Number(process.argv[2] ?? 25); // folga em px

const srv = await servirEstudio();
const b = await launch({ width: 1280, height: 800 });
try {
  await b.navigate(srv.url());
  await b.evaluate(`(async () => { for(let i=0;i<200;i++){
    const p=document.querySelector('defs path#p0_torso');
    if(p&&(p.getAttribute('d')||'').length>100) return 'ok';
    await new Promise(r=>setTimeout(r,100)); } throw new Error('nao carregou'); })()`);

  const out = await b.evaluate(`(() => {
    const svg = document.querySelector('[data-screen-label="Palco"] svg');
    const NS = 'http://www.w3.org/2000/svg';
    const pt = svg.createSVGPoint();
    const ancoras = (d) => {
      const t = d.match(/[A-Za-z]|-?\\d*\\.?\\d+(?:e-?\\d+)?/g) || [];
      const o = []; let i = 0; const n = () => parseFloat(t[i++]);
      while (i < t.length) { const c = t[i];
        if (c === 'M' || c === 'L') { i++; o.push([n(), n()]); }
        else if (c === 'C') { i++; n(); n(); n(); n(); o.push([n(), n()]); }
        else if (c === 'Z') { i++; }
        else return null; }
      return o;
    };
    const res = {};
    for (const [copia, clip] of ${JSON.stringify(FAIXAS)}) {
      const src = svg.querySelector('#' + copia);
      const clipPath = svg.querySelector('#' + clip + ' path') || svg.querySelector('clipPath#' + clip + ' path');
      if (!src || !clipPath) { res[copia] = { erro: 'nao achei ' + copia + ' / ' + clip }; continue; }
      // cópia solta do recorte, para poder consultar isPointInFill sem estar dentro de <clipPath>
      const teste = document.createElementNS(NS, 'path');
      teste.setAttribute('d', clipPath.getAttribute('d'));
      svg.appendChild(teste);
      const pts = ancoras(src.getAttribute('d'));
      const dentro = [];
      for (const p of pts) { pt.x = p[0]; pt.y = p[1]; dentro.push(teste.isPointInFill(pt)); }
      // distância aproximada ao recorte para os que estão fora: anda em raios
      const perto = [];
      for (let i = 0; i < pts.length; i++) {
        if (dentro[i]) { perto.push(0); continue; }
        // 9999, nao Infinity: o resultado volta do browser por JSON, e
        // JSON.stringify(Infinity) da null — que na comparacao com a margem
        // coage para 0 e faz TODO ponto distante passar por perto. Era o que
        // fazia esta medicao reportar 0% de geometria morta.
        let d = 9999;
        for (let r = 4; r <= ${MARGEM}; r += 4) {
          let achou = false;
          for (let a = 0; a < 16 && !achou; a++) {
            pt.x = pts[i][0] + r * Math.cos(a * Math.PI / 8);
            pt.y = pts[i][1] + r * Math.sin(a * Math.PI / 8);
            if (teste.isPointInFill(pt)) achou = true;
          }
          if (achou) { d = r; break; }
        }
        perto.push(d);
      }
      teste.remove();
      res[copia] = { total: pts.length, dentro, perto };
    }
    return res;
  })()`);

  console.log(`faixa       pontos  dentro  ate ${MARGEM}px  longe  trechos(dentro+folga)`);
  let tp = 0, tl = 0;
  for (const [copia] of FAIXAS) {
    const r = out[copia];
    if (r.erro) { console.log(`${copia}: ${r.erro}`); continue; }
    const manter = r.dentro.map((d, i) => d || r.perto[i] <= MARGEM);
    const nDentro = r.dentro.filter(Boolean).length;
    const nFolga = manter.filter(Boolean).length - nDentro;
    const nLonge = r.total - nDentro - nFolga;
    tp += r.total; tl += nLonge;
    const idx = manter.map((m, i) => [i, m]).filter(([, m]) => m).map(([i]) => i);
    const runs = [];
    if (idx.length) { let st = idx[0], pv = idx[0];
      for (const k of idx.slice(1)) { if (k === pv + 1) pv = k; else { runs.push([st, pv]); st = pv = k; } }
      runs.push([st, pv]);
      if (runs.length > 1 && runs[0][0] === 0 && runs[runs.length - 1][1] === r.total - 1) {
        const u = runs.pop(); runs[0] = [u[0], runs[0][1]]; runs[0].volta = true; }
    }
    console.log(`${copia.padEnd(10)} ${String(r.total).padStart(6)} ${String(nDentro).padStart(7)} ${String(nFolga).padStart(8)} ${String(nLonge).padStart(6)} ${String(runs.length).padStart(8)}`);
    for (const rr of runs) console.log(`             ${rr[0]}..${rr[1]}${rr.volta ? ' (pela costura)' : ''}`);
  }
  console.log(`\nlonge do recorte em todas as faixas: ${tl} de ${tp} pontos (${(100 * tl / tp).toFixed(0)}%) — descartáveis com ${MARGEM}px de folga`);
} finally { await b.close(); srv.close(); }
