// tools/rigcheck/base-medir.mjs — mede a silhueta do corpo nu.
//
// Os pivôs e os raios de cápsula do rig atual foram calibrados sobre o
// CASACO: `bone_armL` está em (378,386), que é onde ficava a costura da
// manga, e `SKIN_REGION.bone_armL` tem r:88 porque a manga é larga. O braço
// do BIT não tem 88px de raio.
//
// Com o corpo nu dá para parar de estimar. Este script mede, na silhueta
// real, três coisas por membro:
//
//   eixo      a linha do meio do membro, coluna a coluna (ou linha a linha
//             nas pernas) — é o que o osso deveria seguir
//   espessura metade da altura do membro naquele ponto — é o raio de cápsula
//             honesto, em vez de um chute que precisa caber na manga
//   junta     onde a espessura DÁ UM SALTO: é ali que o membro encontra o
//             tronco, e é ali que o pivô pertence
//
// A medição é por pertencimento exato (isPointInFill sobre a união de todos
// os paths), não por pixel — o mesmo método que faixas.mjs usa, e pela mesma
// razão: pixel depende de antialias e de zoom, ponto-em-preenchimento não.
//
// uso: node tools/rigcheck/base-medir.mjs [arquivo] [--passo 2]
import { readFile } from 'node:fs/promises';
import { start } from './serve.mjs';
import { launch } from './cdp.mjs';
import { acharArte } from './caminhos.mjs';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const ARQ = acharArte(argv.find((a) => !a.startsWith('--') && a.endsWith('.svg')) || 'bit-base.svg');
const P = +arg('passo', 2);

const svg = (await readFile(ARQ, 'utf8')).replace(/<\?xml[^>]*\?>\s*/, '');
const pagina = `<!doctype html><meta charset="utf-8"><body style="margin:0">${svg}</body>`;

const srv = await start(process.cwd());
const b = await launch({ width: 1100, height: 1100 });
try {
  await b.navigate(`data:text/html;charset=utf-8,${encodeURIComponent(pagina)}`);
  const r = await b.evaluate(`(() => {
    const svg = document.querySelector('svg');
    const paths = [...svg.querySelectorAll('path')];
    const pt = svg.createSVGPoint();
    const P = ${P};
    const corpo = (x, y) => { pt.x = x; pt.y = y;
      for (const p of paths) { try { if (p.isPointInFill(pt)) return true; } catch (e) {} } return false; };

    // varre uma faixa vertical numa coluna: devolve [topo, base] do membro
    const coluna = (x, y0, y1) => { let a = null, z = null;
      for (let y = y0; y <= y1; y += P) if (corpo(x, y)) { if (a === null) a = y; z = y; }
      return a === null ? null : [a, z]; };
    const linha = (y, x0, x1) => { let a = null, z = null;
      for (let x = x0; x <= x1; x += P) if (corpo(x, y)) { if (a === null) a = x; z = x; }
      return a === null ? null : [a, z]; };

    const perfilX = (x0, x1, y0, y1) => { const out = [];
      for (let x = x0; x <= x1; x += P) { const c = coluna(x, y0, y1);
        out.push(c ? { p: x, meio: +((c[0] + c[1]) / 2).toFixed(1), r: +((c[1] - c[0]) / 2).toFixed(1) } : { p: x, meio: null, r: 0 }); }
      return out; };
    const perfilY = (y0, y1, x0, x1) => { const out = [];
      for (let y = y0; y <= y1; y += P) { const c = linha(y, x0, x1);
        out.push(c ? { p: y, meio: +((c[0] + c[1]) / 2).toFixed(1), r: +((c[1] - c[0]) / 2).toFixed(1) } : { p: y, meio: null, r: 0 }); }
      return out; };

    return {
      // braços: varre em x, da ponta da mão até o meio do peito
      bracoL: perfilX(20, 500, 296, 500),
      bracoR: perfilX(498, 998, 296, 500),
      // pernas: varre em y, do quadril até o chão (metade esquerda / direita)
      pernaL: perfilY(620, 1020, 240, 499),
      pernaR: perfilY(620, 1020, 499, 760),
      // tronco+cabeça: varre em y no corredor central, para achar o pescoço
      eixo:   perfilY(0, 700, 250, 750),
      caixa: (() => { let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
        for (const p of paths) { const bb = p.getBBox();
          x0=Math.min(x0,bb.x); y0=Math.min(y0,bb.y); x1=Math.max(x1,bb.x+bb.width); y1=Math.max(y1,bb.y+bb.height); }
        return [x0,y0,x1,y1].map(v => +v.toFixed(1)); })(),
    };
  })()`);

  console.log(`${ARQ} — caixa da arte [${r.caixa.join(', ')}]\n`);

  // o salto de espessura marca a junta
  const salto = (perfil, de, ate) => {
    let melhor = null;
    for (let i = 1; i < perfil.length; i++) {
      const a = perfil[i - 1], c = perfil[i];
      if (a.p < de || c.p > ate || !a.meio || !c.meio) continue;
      const d = c.r - a.r;
      if (!melhor || Math.abs(d) > Math.abs(melhor.d)) melhor = { p: c.p, d: +d.toFixed(1), r0: a.r, r1: c.r };
    }
    return melhor;
  };
  const mostra = (nome, perfil, pontos) => {
    console.log(nome);
    for (const q of pontos) {
      const e = perfil.find((v) => v.p >= q);
      if (e && e.meio !== null) console.log(`   ${String(q).padStart(4)}  meio ${String(e.meio).padStart(6)}  raio ${String(e.r).padStart(5)}`);
      else console.log(`   ${String(q).padStart(4)}  (fora do corpo)`);
    }
  };

  mostra('braço esquerdo (varrendo x, meio = y do eixo)', r.bracoL, [40, 100, 160, 220, 260, 300, 340, 380, 400, 430]);
  console.log('   maior salto de espessura entre x 300 e 460:', JSON.stringify(salto(r.bracoL, 300, 460)));
  mostra('\nbraço direito', r.bracoR, [960, 900, 840, 780, 740, 700, 660, 620, 600, 570].sort((a, c) => a - c));
  console.log('   maior salto de espessura entre x 540 e 700:', JSON.stringify(salto(r.bracoR, 540, 700)));
  mostra('\nperna esquerda (varrendo y, meio = x do eixo)', r.pernaL, [660, 700, 760, 820, 880, 940, 1000]);
  mostra('\nperna direita', r.pernaR, [660, 700, 760, 820, 880, 940, 1000]);
  mostra('\ncorredor central (varrendo y, meio = x): cabeça, pescoço, tronco', r.eixo,
    [40, 100, 160, 220, 280, 310, 330, 350, 400, 460, 520, 580, 640, 690]);
} finally { await b.close(); srv.close(); }
