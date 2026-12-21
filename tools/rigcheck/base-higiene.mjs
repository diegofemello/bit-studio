// tools/rigcheck/base-higiene.mjs — o passo 1 do tratamento do bit-base.svg.
//
// O arquivo veio do exportador de arte: uma linha só, 164 paths soltos, dez
// blocos <defs> separados (um por gradiente) e nenhum id além deles. Nada
// disso é errado — é só cru. Este passo arruma o que dá para arrumar sem
// tocar em geometria nenhuma, para que o passo seguinte (ossos, malha,
// slots) trabalhe sobre um arquivo previsível.
//
// O que faz, e por quê:
//
//   viewBox 1008 -> 998   a arte ocupa x 20..998; os 10px extras são margem
//                         do exportador. O estúdio tem 998 cravado na conta
//                         de escala (k() e setViewBox), então um arquivo de
//                         1008 entraria com 1% de erro de escala.
//   um <defs> só          dez blocos espalhados no meio dos paths funcionam,
//                         mas o portão de integridade e o painel de camadas
//                         esperam a geometria base num lugar só.
//   gradientes com nome   `gradient_0..9` colidem com o `gradient_0` do rig
//   de corpo              atual e colidiriam com os de qualquer roupa que
//                         venha a ser vestida. Como a intenção é justamente
//                         juntar corpo e roupa no mesmo documento, o nome
//                         precisa dizer de quem é.
//   sem <?xml?>           o estúdio carrega o rig com innerHTML, e declaração
//                         XML dentro de innerHTML vira nó bizarro em vez de
//                         declaração. O bit-rig.svg também não tem.
//   um path por linha     para o diff da próxima mudança ser legível.
//
// NÃO faz: arredondar decimais. Isso mexe em geometria, tem revisão pendente
// no rig atual (Task 10) e não é preciso para o arquivo ficar usável.
//
// uso: node tools/rigcheck/base-higiene.mjs [arquivo]
import { readFile, writeFile } from 'node:fs/promises';
import { acharArte } from './caminhos.mjs';

const ARQ = acharArte(process.argv[2] || 'bit-base.svg');
const cru = await readFile(ARQ, 'utf8');

// ---- o que havia antes, para provar no fim que a arte não mudou ----------
const assinatura = (s) => [...s.matchAll(/<path([^>]*)\/?>/g)].map((m) => {
  const at = m[1];
  const d = /\sd="([^"]+)"/.exec(at);
  const f = /\sfill="([^"]+)"/.exec(at);
  return (f ? f[1].replace(/gradient_/, 'GRAD') : '(preto)') + '|' + (d ? d[1] : '');
});
const antes = assinatura(cru);

// ---- gradientes: recolhe, renomeia, junta num <defs> só ------------------
const grads = [...cru.matchAll(/<linearGradient[\s\S]*?<\/linearGradient>/g)].map((m) => m[0]);
if (!grads.length) throw new Error('nenhum gradiente encontrado — arquivo inesperado');
const NOVO = (id) => 'grad_corpo_' + id.replace(/^gradient_/, '');

let corpo = cru
  .replace(/<\?xml[^>]*\?>\s*/, '')
  .replace(/<defs>[\s\S]*?<\/defs>/g, '');           // tira os dez blocos do meio

const defs = '<defs>\n' + grads
  .map((g) => '  ' + g.replace(/id="([^"]+)"/, (m, id) => `id="${NOVO(id)}"`))
  .join('\n') + '\n</defs>';

corpo = corpo.replace(/url\(#(gradient_\d+)\)/g, (m, id) => `url(#${NOVO(id)})`);

// ---- cabeçalho: viewBox e tamanho no mesmo espaço do rig -----------------
corpo = corpo.replace(/<svg([^>]*)>/, (m, at) => {
  at = at.replace(/\swidth="[^"]*"/, ' width="998"')
         .replace(/\sheight="[^"]*"/, ' height="1024"')
         .replace(/\sviewBox="[^"]*"/, ' viewBox="0 0 998 1024"');
  return `<svg${at}>`;
});

// ---- um path por linha ---------------------------------------------------
corpo = corpo
  .replace(/></g, '>\n<')
  .replace(/<svg([^>]*)>\n/, `<svg$1>\n${defs}\n`)
  .replace(/\n<\/svg>/, '\n</svg>')
  .replace(/^\s*\n/gm, '');

// ---- prova: mesma arte, na mesma ordem ----------------------------------
const depois = assinatura(corpo);
if (antes.length !== depois.length)
  throw new Error(`paths: ${antes.length} -> ${depois.length}`);
for (let i = 0; i < antes.length; i++) {
  const a = antes[i], b = depois[i].replace(/grad_corpo_/, 'GRAD');
  if (a !== b) throw new Error(`path ${i} mudou:\n  antes : ${a.slice(0, 120)}\n  depois: ${b.slice(0, 120)}`);
}

await writeFile(ARQ, corpo);
console.log(`${ARQ}: ${cru.length} -> ${corpo.length} bytes`);
console.log(`  ${antes.length} paths, geometria e ordem intactas (conferido path a path)`);
console.log(`  ${grads.length} gradientes num <defs> só, renomeados para grad_corpo_*`);
console.log(`  viewBox 0 0 998 1024, ${corpo.split('\n').length} linhas`);
