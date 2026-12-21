// tools/rigcheck/compare.mjs — portao de geometria (exato) e de pixel (via canvas no browser).
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { launch } from './cdp.mjs';
import { writeReport } from './report.mjs';

const USO = 'uso: compare.mjs <dirA> <dirB> [--pixel-tol N] [--pixel-strict substr[,substr2,...]] [--report arquivo.html]';
const morre = (msg) => { console.error(`ERRO: ${msg}\n${USO}`); process.exit(2); };

// Le o valor de uma opcao exigindo que ele exista e nao seja outra opcao.
// Sem isto, `--pixel-tol` no fim da linha virava Number(undefined) = NaN, e
// como toda comparacao com NaN e falsa, `res.dif > TOL` nunca disparava: o
// portao de pixel passava TUDO em silencio, com exit code 0, parecendo que
// nada mudou. Um portao que aprova por engano e pior que portao nenhum.
function valorDe(flag) {
  const i = process.argv.indexOf(flag);
  if (i < 0) return null;
  const v = process.argv[i + 1];
  if (v === undefined || v.startsWith('--')) morre(`${flag} exige um valor.`);
  return v;
}

const [dirA, dirB] = process.argv.slice(2);
const tolBruto = valorDe('--pixel-tol');
if (tolBruto !== null && !Number.isFinite(Number(tolBruto))) morre(`--pixel-tol espera um numero, recebeu "${tolBruto}".`);
const TOL = tolBruto === null ? 0 : Number(tolBruto);

// --pixel-strict <substr[,substr2,...]> — restringe QUAIS imagens contam para
// o exit code do portao de pixel. Sem a opcao, PIXEL_STRICT fica null e
// `ehEstrito` sempre retorna true: todo PNG conta, exatamente como antes
// desta mudanca (nenhum uso existente da ferramenta quebra).
//
// Com a opcao, so PNGs cujo nome contem alguma das substrings entram no
// `fail` que decide o exit code; os demais continuam sendo decodificados,
// comparados e IMPRESSOS na saida (marcados com a tag [INFO]), so que sem
// incrementar `fail`. Diferenca perdida do relatorio seria perder o sinal de
// que uma refatoracao mexeu em algo que nao devia; diferenca sem travar o
// portao e exatamente o que foi pedido para as poses que ja tem bug visual
// conhecido. As duas coisas nao podem ser confundidas.
const strictBruto = valorDe('--pixel-strict');
const PIXEL_STRICT = strictBruto === null
  ? null
  : strictBruto.split(',').map((s) => s.trim()).filter(Boolean);
// Lista vazia (`--pixel-strict ,,`) tornaria `ehEstrito` sempre falso e
// nenhuma imagem travaria o portao — silenciosamente inofensivo, que e
// justamente o perigo.
if (PIXEL_STRICT !== null && PIXEL_STRICT.length === 0) morre('--pixel-strict recebeu lista vazia; nenhuma imagem travaria o portao.');
const ehEstrito = (nomeArquivo) => PIXEL_STRICT === null || PIXEL_STRICT.some((sub) => nomeArquivo.includes(sub));

// --report <arquivo.html> — escreve uma pagina de revisao visual com
// antes/depois/mascara de cada imagem que mudou. O exit code continua o
// mesmo; isto e evidencia para o humano decidir, nao um portao a mais.
// Correcao de vinculo de osso muda muito pixel DE PROPOSITO, e nesse caso a
// contagem sozinha nao diz se melhorou ou piorou.
const REPORT = valorDe('--report');

if (!dirA || !dirB) morre('faltam os dois diretorios a comparar.');
if (dirA.startsWith('--') || dirB.startsWith('--')) morre('os dois diretorios vem primeiro, antes das opcoes.');

// Valida que a captura terminou inteira antes de confiar nela. manifest.json
// so e escrito por capture.mjs depois que o laco das celulas termina sem
// lancar (ver capture.mjs); uma corrida truncada (celula N de M) nunca chega
// a escreve-lo. Por isso, manifesto AUSENTE e tratado como "nao da para
// confiar" e recusado com exit(2) — nunca comparado em silencio como se
// fosse um baseline valido menor. Isso cobre tanto corrida interrompida
// quanto captura antiga de antes deste contrato existir: em ambos os casos
// nao ha garantia de completude, entao a escolha segura e recusar, nao
// assumir.
//
// Quando o manifesto existe, ele por si so nao prova nada (e escrito com os
// numeros corretos por construcao sempre que existe) — o que prova
// completude e ele bater com o que de fato esta em disco agora. Isso pega o
// caso em que geom/ ou png/ foram alterados depois da captura (arquivo
// apagado, diretorio copiado pela metade) sem o manifesto ser regravado.
async function validarManifesto(dir) {
  let manifest;
  try {
    manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
  } catch {
    console.error(`ERRO: manifesto ausente em ${dir} — captura truncada ou anterior a este contrato nao pode ser comparada com confianca. Recapture antes de comparar.`);
    process.exit(2);
  }
  const geomCount = (await readdir(join(dir, 'geom'))).length;
  const pngCount = (await readdir(join(dir, 'png'))).length;
  if (geomCount !== manifest.cells || pngCount !== manifest.pngsExpected || manifest.pngsWritten !== manifest.pngsExpected) {
    console.error(`ERRO: captura truncada em ${dir} — manifesto espera ${manifest.cells} celula(s)/${manifest.pngsExpected} PNG(s) (pngsWritten=${manifest.pngsWritten}), encontrado ${geomCount} arquivo(s) em geom/ e ${pngCount} em png/.`);
    process.exit(2);
  }
}
await validarManifesto(dirA);
await validarManifesto(dirB);

let fail = 0;

// ---- geometria
const geomFilesA = await readdir(join(dirA, 'geom'));
const geomFilesB = await readdir(join(dirB, 'geom'));
// Uniao das duas listagens: uma celula que exista so em B (nova) e tao
// diferenca quanto uma que exista so em A (removida). Dirigir o laco so pela
// listagem de A deixava esse lado cego — achado de revisao (Finding 1):
// o revisor montou dirB com uma celula extra e o portao saiu "PORTAO OK".
const geomFiles = [...new Set([...geomFilesA, ...geomFilesB])].sort();
console.log(`== GEOMETRIA (${geomFiles.length} celulas)`);
for (const f of geomFiles) {
  let a, b;
  try { a = JSON.parse(await readFile(join(dirA, 'geom', f), 'utf8')); }
  catch { console.log(`  FALTA em A: ${f}`); fail++; continue; }
  try { b = JSON.parse(await readFile(join(dirB, 'geom', f), 'utf8')); }
  catch { console.log(`  FALTA em B: ${f}`); fail++; continue; }

  const idsA = Object.keys(a.defs), idsB = Object.keys(b.defs);
  const removidos = idsA.filter((i) => !idsB.includes(i));
  const novos = idsB.filter((i) => !idsA.includes(i));
  const mudados = idsA.filter((i) => idsB.includes(i) && a.defs[i] !== b.defs[i]);

  // Decisao por VALOR estruturado, nao por prefixo de texto (Finding 2): com
  // a.tree.length === 0 e b.tree.length === 5, o ramo de tamanhos diferentes
  // produzia a string "0 -> 5 nos", que tambem comeca com "0 " e por isso
  // `!treeDiff.startsWith('0 ')` lia como "sem diferenca" — engolindo
  // exatamente o caso de arvore vazia que este portao existe para pegar.
  // `treeDifere` decide; `treeDiff` e so o texto para exibicao.
  const treeLenDif = a.tree.length !== b.tree.length;
  const treeNodesChanged = treeLenDif ? null : a.tree.filter((l, i) => l !== b.tree[i]).length;
  const treeDifere = treeLenDif || treeNodesChanged > 0;
  const treeDiff = treeLenDif
    ? `${a.tree.length} -> ${b.tree.length} nos`
    : `${treeNodesChanged} nos alterados`;

  // Qualquer outra chave do snapshot (gradientes, e o que a captura vier a
  // cobrir depois) e comparada genericamente. Sem isto, ampliar a cobertura da
  // captura daria falsa sensacao de portao: o dado seria gravado e nunca olhado.
  const IGNORAR = new Set(['id', 'pose', 'expr', 'hands', 'defs', 'tree']);
  const extras = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !IGNORAR.has(k));
  const extrasDif = extras.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));

  if (removidos.length || novos.length || mudados.length || treeDifere || extrasDif.length) {
    fail++; // geometria e portao de verdade: diferenca conta como falha
    console.log(`  ${f}`);
    if (removidos.length) console.log(`    removidos: ${removidos.join(', ')}`);
    if (novos.length) console.log(`    novos: ${novos.join(', ')}`);
    if (mudados.length) console.log(`    d alterado: ${mudados.join(', ')}`);
    if (treeDifere) console.log(`    arvore: ${treeDiff}`);
    if (extrasDif.length) console.log(`    outras chaves alteradas: ${extrasDif.join(', ')}`);
  }
}
const falhasGeom = fail;
console.log(falhasGeom === 0 ? '  (sem diferenca de geometria)' : `  ${falhasGeom} celulas com diferenca de geometria`);

// ---- pixel, dentro do browser
const pngFilesA = await readdir(join(dirA, 'png'));
const pngFilesB = await readdir(join(dirB, 'png'));
// Mesma correcao do laco de geometria: uniao dos dois lados, nao so a
// listagem de A (Finding 1).
const pngFiles = [...new Set([...pngFilesA, ...pngFilesB])].sort();
console.log(PIXEL_STRICT
  ? `\n== PIXEL (${pngFiles.length} imagens, tolerancia ${TOL}) — portao estrito so para nomes com [${PIXEL_STRICT.join(', ')}]; demais aparecem marcadas [INFO] e NAO travam o exit code`
  : `\n== PIXEL (${pngFiles.length} imagens, tolerancia ${TOL})`);
let pixelInfo = 0; // diferencas fora do portao estrito: reportadas, nao contam para `fail`
const entradas = []; // material do --report; fica vazio quando REPORT e null
const b = await launch({ width: 400, height: 300 });
// try/finally em volta do laco inteiro: se qualquer coisa lancar (inclusive
// o evaluate abaixo, antes da correcao do Finding 3), b.close() tem que
// rodar de qualquer jeito. Sem isto o Chrome headless fica orfao.
try {
  await b.navigate('data:text/html,<body></body>');
  for (const f of pngFiles) {
    // `estrito` decide se esta imagem conta para o exit code; `marca` so
    // torna essa decisao visivel na linha impressa (achado de revisao: uma
    // diferenca informativa sem tag ao lado de uma estrita, no mesmo
    // formato, seria facil de ler como "travou" quando na verdade nao travou).
    const estrito = ehEstrito(f);
    const marca = estrito ? '' : '[INFO] ';
    let bufA, bufB;
    try { bufA = await readFile(join(dirA, 'png', f)); }
    catch { console.log(`  ${marca}FALTA em A: ${f}`); if (estrito) fail++; else pixelInfo++; continue; }
    try { bufB = await readFile(join(dirB, 'png', f)); }
    catch { console.log(`  ${marca}FALTA em B: ${f}`); if (estrito) fail++; else pixelInfo++; continue; }

    // Falha ao decodificar/comparar (ex.: PNG corrompido) e diferenca, nao
    // motivo para derrubar a corrida inteira (Finding 3): sem este
    // try/catch, uma excecao aqui matava o processo antes do RESUMO ser
    // impresso e antes de b.close() rodar — e o exit code 1 do crash ficava
    // indistinguivel de "diff encontrado e reportado".
    let res;
    try {
      res = await b.evaluate(`(async () => {
        const load = (b64) => new Promise((ok, err) => {
          const im = new Image(); im.onload = () => ok(im); im.onerror = err;
          im.src = 'data:image/png;base64,' + b64;
        });
        const [ia, ib] = await Promise.all([load(${JSON.stringify(bufA.toString('base64'))}),
                                            load(${JSON.stringify(bufB.toString('base64'))})]);
        if (ia.width !== ib.width || ia.height !== ib.height)
          return { erro: ia.width + 'x' + ia.height + ' vs ' + ib.width + 'x' + ib.height };
        const px = (im) => { const c = new OffscreenCanvas(im.width, im.height);
          const x = c.getContext('2d'); x.drawImage(im, 0, 0);
          return x.getImageData(0, 0, im.width, im.height).data; };
        const da = px(ia), db = px(ib);
        const comMascara = ${REPORT ? 'true' : 'false'};
        const mask = comMascara ? new OffscreenCanvas(ia.width, ia.height) : null;
        const mimg = comMascara ? mask.getContext('2d').createImageData(ia.width, ia.height) : null;
        let dif = 0, maxCanal = 0;
        for (let i = 0; i < da.length; i += 4) {
          let m = 0;
          for (let k = 0; k < 4; k++) m = Math.max(m, Math.abs(da[i + k] - db[i + k]));
          if (m > 0) {
            dif++; if (m > maxCanal) maxCanal = m;
            // vermelho com alfa proporcional ao delta, com piso alto: uma
            // diferenca de 1/255 e invisivel se o alfa seguir so o delta, e
            // e exatamente ela que interessa localizar.
            if (mimg) { mimg.data[i] = 255; mimg.data[i + 3] = Math.min(255, 110 + m); }
          }
        }
        let diff64 = null;
        if (mimg && dif > 0) {
          mask.getContext('2d').putImageData(mimg, 0, 0);
          const buf = new Uint8Array(await (await mask.convertToBlob({ type: 'image/png' })).arrayBuffer());
          // btoa em pedacos: String.fromCharCode com centenas de milhares de
          // argumentos de uma vez estoura a pilha.
          let s = '';
          for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
          diff64 = btoa(s);
        }
        return { dif, maxCanal, total: da.length / 4, diff64 };
      })()`);
    } catch (e) {
      console.log(`  ${marca}${f}: ERRO ao decodificar/comparar (${String(e.message || e).slice(0, 200)})`);
      if (REPORT) entradas.push({ nome: f, estrito, erro: `ERRO ao decodificar/comparar: ${String(e.message || e).slice(0, 200)}` });
      if (estrito) fail++; else pixelInfo++;
      continue;
    }

    if (res.erro) {
      console.log(`  ${marca}${f}: DIMENSAO ${res.erro}`);
      if (REPORT) entradas.push({ nome: f, estrito, erro: `dimensao divergente: ${res.erro}` });
      if (estrito) fail++; else pixelInfo++;
      continue;
    }
    if (res.dif > TOL) {
      console.log(`  ${marca}${f}: ${res.dif} px alterados (${(100 * res.dif / res.total).toFixed(3)}%), delta max ${res.maxCanal}/255`);
      if (REPORT) entradas.push({
        nome: f, estrito, dif: res.dif, pct: (100 * res.dif / res.total).toFixed(3),
        maxCanal: res.maxCanal, diff64: res.diff64,
        a64: bufA.toString('base64'), b64: bufB.toString('base64'),
      });
      if (estrito) fail++; else pixelInfo++;
    }
  }
} finally {
  await b.close();
}

// O relatorio e escrito DEPOIS do finally, entao ele sai mesmo que o laco
// tenha abortado no meio: o material ja coletado e mais util que nada.
if (REPORT) {
  try {
    await writeReport(REPORT, entradas, { dirA, dirB, tol: TOL, total: pngFiles.length });
    console.log(`\nrelatorio visual: ${REPORT} (${entradas.length} imagem(ns))`);
  } catch (e) {
    // Falhar ao escrever o relatorio nao pode mascarar o veredito do portao,
    // que ja foi apurado: avisa e segue para o RESUMO/exit code normais.
    console.error(`AVISO: nao consegui escrever ${REPORT}: ${String(e.message || e)}`);
  }
}

// `falhasPixel` sai de `fail - falhasGeom`: so soma o que passou por
// `estrito` (pixelInfo nunca toca `fail`), entao a subtracao continua exata
// mesmo com --pixel-strict ativo.
const falhasPixel = fail - falhasGeom;
console.log(`\nRESUMO: geometria ${falhasGeom} celula(s) diferente(s) | pixel estrito ${falhasPixel} imagem(ns) fora da tolerancia (trava o portao) | pixel informativo ${pixelInfo} imagem(ns) diferente(s) (so relatado, nao trava)`);
console.log(fail === 0
  ? 'PORTAO OK — nada mudou'
  : 'PORTAO ACUSOU DIFERENCA — compare a lista acima com a diferenca esperada da tarefa');
process.exit(fail === 0 ? 0 : 1);
