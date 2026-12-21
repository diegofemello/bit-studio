// tools/rigcheck/foto.mjs — fotografa uma pose arbitrária, com recorte opcional
// em coordenadas do SVG. É o olho do refinamento: a varredura mede números, esta
// aqui mostra o que o usuário vê.
//
// uso:
//   node tools/rigcheck/foto.mjs saida.png --pose '{"bone_armL":-170,"bone_armR":170}'
//   node tools/rigcheck/foto.mjs saida.png --preset "Braços cruzados"
//   node tools/rigcheck/foto.mjs saida.png --pose '...' --zoom 300,330,260,220
//   ...--maos paw --cauda on --grade
//   node tools/rigcheck/foto.mjs saida.png --rig base --roupa "cueca casaco"
//
// --roupa lista as peças que ficam VESTIDAS; --roupa "" desnuda o rig.
//
// --zoom é x,y,largura,altura no espaço do SVG (o viewBox nativo é 0 0 998 1024).
// --grade desenha uma régua de 50px para localizar o defeito por coordenada.
import { readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { servirEstudio, LOGIC } from './estudio.mjs';
import { launch } from './cdp.mjs';

const args = process.argv.slice(2);
const saida = args[0] && !args[0].startsWith('--') ? args[0] : 'foto.png';
const opt = (nome) => { const i = args.indexOf('--' + nome); return i >= 0 ? args[i + 1] : null; };
const tem = (nome) => args.includes('--' + nome);

const POSE = opt('pose') ? JSON.parse(opt('pose')) : {};
const PRESET = opt('preset');
const ZOOM = opt('zoom') ? opt('zoom').split(',').map(Number) : null;
const MAOS = opt('maos');
const CAUDA = opt('cauda') === 'on';
const GRADE = tem('grade');

const q = (s) => JSON.stringify(s);
const settle = (b) => b.evaluate(`new Promise(r => { let n=0;
  const t=()=>(++n<5?requestAnimationFrame(t):setTimeout(()=>r(1),60)); requestAnimationFrame(t); })`);
const CHIP = (l, on) => `(() => {
  const b=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===${q(l)});
  if(!b) return 'x'; if((getComputedStyle(b).backgroundColor==='rgb(249, 187, 19)')===${on}) return 'ja';
  b.click(); return 'ok'; })()`;
const CLICK = (l) => `(() => {
  const b=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===${q(l)});
  if(!b) return 'x'; b.click(); return 'ok'; })()`;

const srv = await servirEstudio();
const b = await launch({ width: 1400, height: 1000 });
try {
  // --rig base abre o corpo nu em vez do BIT vestido (ver src/rig/escolha.js)
  const RIG = opt('rig');
  await b.navigate(srv.url(RIG));
  await b.evaluate(`(async () => { for(let i=0;i<200;i++){
    const p=document.querySelector('defs path#p0_torso');
    if(p&&(p.getAttribute('d')||'').length>100) return 'ok';
    await new Promise(r=>setTimeout(r,100)); } throw new Error('nao carregou'); })()`);
  for (const [l, v] of [['Cauda balançando', false], ['Piscar', false], ['⏹', true], ['Ocultar cauda', !CAUDA]]) {
    await b.evaluate(CHIP(l, v)); await settle(b);
  }
  if (PRESET) { const r = await b.evaluate(CLICK(PRESET)); if (r !== 'ok') throw new Error('preset nao achado: ' + PRESET); }
  else await b.evaluate(CLICK('T-Pose'));
  await settle(b);
  // não existe s.setHands: a escolha da mão mora no estado e applyHands() a lê
  if (MAOS) { await b.evaluate(`(() => { const s=${LOGIC};
    s.setState({handL:${q(MAOS)}, handR:${q(MAOS)}}, ()=>s.applyHands()); return 'ok'; })()`); await settle(b); }

  // --roupa lista o que fica VESTIDO; --roupa "" tira tudo. Sem a opção, cada
  // peça do arquivo continua como veio.
  if (opt('roupa') !== null) {
    const veste = opt('roupa').split(/[,\s]+/).filter(Boolean);
    const r = await b.evaluate(`(() => { const s=${LOGIC};
      const todas=s.roupas(), pede=${JSON.stringify(veste)};
      const fora=pede.filter(n=>!todas.includes(n));
      if(fora.length) return 'nao ha essa roupa: '+fora.join(',')+' (ha: '+todas.join(',')+')';
      s.setState({roupaOff: todas.filter(n=>!pede.includes(n))}, ()=>s.applyRoupa()); return 'ok'; })()`);
    if (r !== 'ok') throw new Error(r);
    await settle(b);
  }

  if (Object.keys(POSE).length) {
    const r = await b.evaluate(`(() => { const s=${LOGIC}; const p=${JSON.stringify(POSE)};
      for(const k in p){ if(!s.pose[k]) return 'sem osso: '+k;
        if(typeof p[k]==='number') s.pose[k].r=p[k]; else Object.assign(s.pose[k], p[k]); }
      s.repaint(); return 'ok'; })()`);
    if (r !== 'ok') throw new Error(r);
    await settle(b);
  }

  // --js roda um trecho arbitrário com `s` = a lógica do estúdio, depois de
  // montada a pose. Serve para diagnóstico: desligar um recorte, pintar uma
  // faixa, medir um ponto.
  const JS = opt('js') || (opt('jsfile') ? readFileSync(opt('jsfile'), 'utf8') : null);
  if (JS) { console.log('js:', await b.evaluate(`(async () => { const s=${LOGIC}; ${JS} })()`)); await settle(b); }

  if (GRADE) {
    await b.evaluate(`(() => { const s=${LOGIC}; const NS='http://www.w3.org/2000/svg';
      let g=s.svg.querySelector('#__grade'); if(g) g.remove();
      g=document.createElementNS(NS,'g'); g.id='__grade'; g.setAttribute('pointer-events','none');
      for(let x=0;x<=1000;x+=50){ const l=document.createElementNS(NS,'path');
        l.setAttribute('d','M'+x+' 0V1024'); l.setAttribute('stroke', x%100?'#0002':'#f004');
        l.setAttribute('stroke-width','1'); l.setAttribute('fill','none'); g.appendChild(l); }
      for(let y=0;y<=1024;y+=50){ const l=document.createElementNS(NS,'path');
        l.setAttribute('d','M0 '+y+'H998'); l.setAttribute('stroke', y%100?'#0002':'#f004');
        l.setAttribute('stroke-width','1'); l.setAttribute('fill','none'); g.appendChild(l); }
      for(let x=0;x<=1000;x+=100) for(let y=0;y<=1000;y+=100){
        const t=document.createElementNS(NS,'text'); t.setAttribute('x',x+2); t.setAttribute('y',y-2);
        t.setAttribute('font-size','9'); t.setAttribute('fill','#c00'); t.textContent=x+','+y; g.appendChild(t); }
      s.svg.appendChild(g); return 'ok'; })()`);
  }

  if (ZOOM) {
    const [x, y, w] = ZOOM;
    await b.evaluate(`(() => { const s=${LOGIC}; s.setViewBox({x:${x}, y:${y}, w:${w}, h:${w * 1024 / 998}}); return 'ok'; })()`);
    await settle(b);
  }

  // --tela fotografa a janela inteira (painéis, não só o palco)
  const box = tem('tela')
    ? await b.evaluate(`({x:0,y:0,width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight})`)
    : await b.evaluate(`(() => { const r=document.querySelector('[data-screen-label="Palco"]').getBoundingClientRect();
        return {x:Math.round(r.x),y:Math.round(r.y),width:Math.round(r.width),height:Math.round(r.height)}; })()`);
  await writeFile(saida, await b.screenshot(box));
  console.log('gravado ' + saida);
} finally { await b.close(); srv.close(); }
