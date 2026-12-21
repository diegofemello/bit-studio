// tools/rigcheck/quempinta.mjs — quem desenha este ponto, e em que ordem.
//
// Reagrupar paths reordena a pintura. Quando alguma coisa some, a pergunta
// não é "qual grupo está errado" e sim "qual path desenhava aquele pixel, e
// quem passou a cobri-lo". Este script responde: lista, em ordem de pintura,
// todo path cujo preenchimento contém o ponto — com índice, cor e caixa.
//
// O último da lista é o que se vê. Se no arquivo montado o último for outro,
// achou-se a inversão.
//
// uso: node tools/rigcheck/quempinta.mjs arquivo.svg 100,420 [mais pontos...]
import { readFile } from 'node:fs/promises';
import { start } from './serve.mjs';
import { launch } from './cdp.mjs';
import { acharArte } from './caminhos.mjs';

const argv = process.argv.slice(2);
const ARQ = acharArte(argv.find((a) => a.endsWith('.svg')));
const PONTOS = argv.filter((a) => /^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(a)).map((a) => a.split(',').map(Number));
if (!ARQ || !PONTOS.length) { console.error('uso: node tools/rigcheck/quempinta.mjs a.svg x,y [x,y ...]'); process.exit(2); }

const svg = (await readFile(ARQ, 'utf8')).replace(/<\?xml[^>]*\?>\s*/, '');
const srv = await start(process.cwd());
const b = await launch({ width: 1100, height: 1200 });
try {
  await b.navigate(`data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><meta charset="utf-8"><body style="margin:0">${svg}`)}`);
  const r = await b.evaluate(`(() => {
    const svg = document.querySelector('svg');
    const pt = svg.createSVGPoint();
    // ordem de pintura = ordem do documento, ignorando o que está em <defs>
    // (defs não pinta) e seguindo o <use> até o path que ele instancia
    const pinta = [];
    const anda = (el) => {
      for (const c of el.children) {
        if (c.tagName === 'defs' || c.tagName === 'clipPath') continue;
        if (getComputedStyle(c).display === 'none') continue;
        if (c.tagName === 'use') {
          const alvo = svg.querySelector(c.getAttribute('href') || c.getAttribute('xlink:href'));
          if (alvo) pinta.push({ el: alvo, via: c });
        } else if (c.tagName === 'path') pinta.push({ el: c, via: c });
        else anda(c);
      }
    };
    anda(svg);
    const grupoDe = (el) => { let g = el, nomes = [];
      while (g && g !== svg) { if (g.id) nomes.unshift(g.id); g = g.parentElement; }
      return nomes.join('/') || '(raiz)'; };
    return ${JSON.stringify(PONTOS)}.map(([x, y]) => {
      pt.x = x; pt.y = y;
      const quem = [];
      pinta.forEach((p, ordem) => {
        let dentro = false;
        try { dentro = p.el.isPointInFill(pt); } catch (e) {}
        if (!dentro) return;
        // O recorte decide se aquilo aparece de fato, e pode estar no <use> OU
        // em qualquer ancestral — no bit-base.svg ele vive no <g class="skin">.
        // Olhar só o <use> devolve "nada recortado" e o relatório inteiro mente.
        let cp = null, e = p.via;
        while (e && e !== svg && !cp) { cp = e.getAttribute('clip-path'); e = e.parentElement; }
        let recortado = false;
        // cp é 'url(#kArmL)' e o id é o que vem depois do '#'. Fatiar por
        // posição erra por um caractere ('HandR' em vez de 'kHandR'), o
        // querySelector devolve null calado, e o script conclui que nada está
        // recortado — já aconteceu duas vezes aqui.
        if (cp) { const cpath = svg.querySelector('#' + /#([^)"']+)/.exec(cp)[1] + ' path');
          if (cpath) { try { recortado = !cpath.isPointInFill(pt); } catch (e) {} } }
        quem.push({ ordem, id: p.el.id || '(sem id)', cor: p.el.getAttribute('fill') || 'preto',
                    grupo: grupoDe(p.via), recortado });
      });
      return { x, y, quem };
    });
  })()`);

  for (const p of r) {
    console.log(`\n(${p.x}, ${p.y}) — ${p.quem.length} path(s) contêm o ponto, em ordem de pintura:`);
    for (const q of p.quem)
      console.log(`   ${String(q.ordem).padStart(3)}  ${q.id.padEnd(14)} ${String(q.cor).padEnd(19)} ${q.recortado ? 'RECORTADO ' : '          '}${q.grupo}`);
    const visivel = p.quem.filter((q) => !q.recortado).pop();
    console.log(`   -> aparece: ${visivel ? visivel.id + ' (' + visivel.cor + ')' : 'nada'}`);
  }
} finally { await b.close(); srv.close(); }
