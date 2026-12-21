// tools/rigcheck/estudio.mjs — como um portão abre o estúdio.
//
// Dezesseis medidores precisam do estúdio rodando num Chrome de verdade. Antes
// isso era uma linha em cada um deles:
//
//   const srv = await start(process.cwd());
//   await b.navigate(`http://127.0.0.1:${srv.port}/BIT%20Studio.dc.html`);
//
// Funcionava porque o estúdio ERA um arquivo: um .html servido cru, sem passo
// de construção no meio. Angular tem esse passo, e ele traz duas obrigações
// novas que não cabem repetidas dezesseis vezes — daí este módulo.
//
// A PRIMEIRA É QUE UM BUILD VELHO NÃO É UM PORTÃO. Medir `dist/` enquanto
// `src/` já mudou dá um número perfeitamente formatado sobre um código que não
// existe mais, e nada na saída denuncia isso. Então antes de servir, compara-se
// a data do build com a do arquivo mais novo em src/ e public/, e reconstrói-se
// quando ele está atrás. São ~10 segundos, uma vez, e só quando algo mudou.
//
// A SEGUNDA É QUE O ENDEREÇO DEIXOU DE SER UM ARQUIVO. A página é a raiz, e o
// rig continua vindo por `?rig=`, que `rigAtual()` lê de `location.search`.
//
// RIG_URL curto-circuita tudo: aponta para um servidor já rodando (`ng serve`
// em http://localhost:4200/, por exemplo) e nem constrói nem sobe servidor —
// útil para acompanhar a medição no navegador com recarga automática.
import { execFileSync } from 'node:child_process';
import { readdir, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './serve.mjs';

const RAIZ = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');
const DIST = join(RAIZ, 'dist', 'bit-studio', 'browser');
const NG = join(RAIZ, 'node_modules', '@angular', 'cli', 'bin', 'ng.js');

// a mtime mais recente da árvore, ou 0 se ela não existe
async function maisNovo(dir) {
  let t = 0;
  let entradas;
  try {
    entradas = await readdir(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const e of entradas) {
    const p = join(dir, e.name);
    t = Math.max(t, e.isDirectory() ? await maisNovo(p) : (await stat(p)).mtimeMs);
  }
  return t;
}

/** Reconstrói o estúdio se `dist/` está atrás de `src/` ou `public/`. */
export async function construirSePreciso() {
  const build = await maisNovo(DIST);
  const fonte = Math.max(await maisNovo(join(RAIZ, 'src')), await maisNovo(join(RAIZ, 'public')));
  if (build && build >= fonte) return false;
  console.error(build ? 'rigcheck: build atrás da fonte, reconstruindo…' : 'rigcheck: sem build, construindo…');
  // A saída do build vai para o BOLSO, não para a tela. Cada portão imprime uma
  // tabela que se compara com a da corrida anterior, e doze linhas de progresso
  // do empacotador no meio dela estragam o diff — mas se o build falhar, elas
  // são a única explicação, então aí saem inteiras.
  //
  // `ng.js` direto pelo node: `npm run build` passaria por um .cmd no Windows,
  // e execFile não roda .cmd sem shell.
  try {
    execFileSync(process.execPath, [NG, 'build'], { cwd: RAIZ, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    console.error(String(e.stdout ?? '') + String(e.stderr ?? ''));
    throw new Error('rigcheck: o build do estúdio falhou — a medição seria de um código velho');
  }
  return true;
}

/**
 * Sobe (ou reaproveita) o estúdio e devolve `{ url, close }`.
 * `url(rig)` monta o endereço da página com o rig pedido.
 */
export async function servirEstudio() {
  if (process.env.RIG_URL) {
    const base = process.env.RIG_URL.endsWith('/') ? process.env.RIG_URL : process.env.RIG_URL + '/';
    return { base, url: (rig) => base + (rig ? '?rig=' + rig : ''), close: () => {} };
  }
  await construirSePreciso();
  const srv = await start(DIST);
  const base = `http://127.0.0.1:${srv.port}/`;
  return { base, url: (rig) => base + (rig ? '?rig=' + rig : ''), close: srv.close };
}

// O objeto vivo do estúdio, para os portões que mexem na pose por dentro.
//
// `__estudio` é posto pelo componente no ngAfterViewInit (ver
// src/app/estudio/estudio.ts). A guarda `pose && repaint` fica: ela distingue
// "o componente ainda não montou" de "montou e está pronto", e sem ela um
// portão medindo cedo demais leria `undefined` e falharia longe daqui.
export const LOGIC = `(() => { const s = globalThis.__estudio;
  return (s && s.pose && s.repaint) ? s : null; })()`;

// Espera o rig existir E o skinning ter escrito geometria de verdade.
export const PRONTO = `(async () => { for (let i = 0; i < 200; i++) {
  const p = document.querySelector('defs path#p0_torso');
  if (p && (p.getAttribute('d') || '').length > 100) return 'ok';
  await new Promise(r => setTimeout(r, 100)); }
  throw new Error('rigcheck: o estúdio não carregou o rig'); })()`;
