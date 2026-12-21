// tools/rigcheck/integridade.mjs — confere se o bit-rig.svg continua
// estruturalmente coerente depois de edições manuais no editor do estúdio:
// referências quebradas, contornos esperados, restos da arquitetura antiga.
//
// Roda sem browser e em menos de um segundo, então serve de primeira parada
// antes da captura, que leva minutos.
import { readFile } from 'node:fs/promises';
import { arte } from './caminhos.mjs';

const s = await readFile(arte('bit-rig.svg'), 'utf8');
let problemas = 0;
const erro = (msg) => { problemas++; console.log('  XX ' + msg); };
const ok = (msg) => console.log('  ok ' + msg);

const ids = new Set([...s.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));

const contornos = [...ids].filter((i) => i.startsWith('p0_')).sort();
console.log('contornos presentes: ' + contornos.join(', '));

// arquitetura antiga não pode ressuscitar: p0_fur era o contorno do corpo
// inteiro recortado por retângulos, e é a origem dos contornos arrastados
if (ids.has('p0_fur')) erro('p0_fur voltou a existir');
else ok('p0_fur ausente');

const nFc = (s.match(/clipPath id="fc_/g) || []).length;
if (nFc) erro(`${nFc} clipPath fc_* voltaram a existir`);
else ok('nenhum clipPath fc_*');

const ESPERADOS = ['p0_tail', 'p0_head', 'p0_handL', 'p0_handR', 'p0_footL', 'p0_footR',
  'p0_torso', 'p0_armL', 'p0_armR', 'p0_legL', 'p0_legR'];
const sumiram = ESPERADOS.filter((i) => !ids.has(i));
if (sumiram.length) erro('contorno(s) que sumiram: ' + sumiram.join(', '));
else ok('os 11 contornos esperados existem');

// referências penduradas: <use>, clip-path e fill url() apontando para nada.
// O SVG não reclama — o elemento simplesmente não pinta.
const checarRefs = (nome, lista) => {
  const quebrados = [...new Set(lista.filter((r) => !ids.has(r)))];
  if (quebrados.length) erro(`${nome} apontando para id inexistente: ${quebrados.join(', ')}`);
  else ok(`${nome}: todas as referências resolvem`);
};
checarRefs('use href', [...s.matchAll(/<use[^>]*href="#([^"]+)"/g)].map((m) => m[1]));
checarRefs('clip-path', [...s.matchAll(/clip-path="url\(#([^)]+)\)"/g)].map((m) => m[1]));
checarRefs('fill url()', [...s.matchAll(/fill="url\(#([^)]+)\)"/g)].map((m) => m[1]));

// As 5 cópias do contorno do corpo NÃO precisam ser idênticas: cada uma é
// vista apenas através do recorte da própria faixa, então editar pela tela
// naturalmente mexe só na cópia daquela faixa. Divergir é legítimo — mas tem
// consequência, e ela é fácil de esquecer: a consolidação das cópias num path
// único deixa de ser possível, e qualquer ajuste numa região que duas faixas
// compartilham (ombro, quadril) precisa ser repetido em cada cópia, senão
// aparece costura na junta. Por isso: aviso, não falha.
const COPIAS = ['p0_torso', 'p0_armL', 'p0_armR', 'p0_legL', 'p0_legR'];
const dDe = (id) => (s.match(new RegExp(`<path id="${id}"[^>]*?\\sd="([^"]*)"`)) || [])[1];
const semD = COPIAS.filter((c) => !dDe(c));
if (semD.length) erro('cópias sem atributo d: ' + semD.join(', '));
else {
  const ref = dDe(COPIAS[0]);
  const diferentes = COPIAS.slice(1).filter((c) => dDe(c) !== ref);
  if (diferentes.length) {
    const pts = (d) => ((d.match(/-?\d*\.?\d+/g) || []).length / 2);
    console.log(`  !! cópias do contorno divergem entre si (pontos: ${COPIAS.map((c) => `${c}=${pts(dDe(c))}`).join(', ')})`);
    console.log('     legítimo se foi edição por faixa; impede consolidar num path único');
  } else ok('as 5 cópias do contorno do corpo são idênticas');
}

// transform em path de <defs> é inócuo e engana: skin.js reescreve o d a cada
// quadro e nunca lê transform
const defs = s.slice(s.indexOf('<defs>'), s.indexOf('</defs>'));
const comTransform = [...defs.matchAll(/<path[^>]*\sid="([^"]+)"[^>]*\stransform=/g)].map((m) => m[1]);
if (comTransform.length) erro('path de <defs> com transform (skin.js ignora): ' + comTransform.join(', '));
else ok('nenhum path de <defs> com transform');

console.log(`\npaths: ${(s.match(/<path/g) || []).length} | bytes: ${s.length}`);
console.log(problemas === 0 ? 'ÍNTEGRO' : `${problemas} problema(s)`);
process.exit(problemas === 0 ? 0 : 1);
