// tools/rigcheck/organizar.mjs — dá hierarquia ao bit-rig.svg.
//
// O SVG nasceu de um export achatado: bone_head tinha 52 filhos diretos numa
// lista só, misturando crânio, orelhas, franja e os slots de rosto. Para o rig
// virar fundação — trocar rosto, trocar cabeça, vestir outra roupa — cada
// unidade trocável precisa ser um grupo com nome.
//
// A reorganização é PURA REPARENTAÇÃO de faixas CONTÍGUAS de filhos: nenhum
// elemento muda de posição na ordem do documento, então a pintura sai idêntica
// byte a byte. É por isso que o plano fala em faixas [a..b] e não em listas
// avulsas — faixa contígua é o que dá para embrulhar sem reordenar nada.
//
// uso: node tools/rigcheck/organizar.mjs [--seco]
import { readFileSync, writeFileSync } from 'node:fs';
import { arte } from './caminhos.mjs';

const SECO = process.argv.includes('--seco');
const ARQ = arte('bit-rig.svg');
let src = readFileSync(ARQ, 'utf8');

// ---- 1. lixo do live-server gravado dentro do arquivo -----------------------
// O Live Server injeta um <script> de WebSocket na resposta; salvar a página
// pelo navegador gravou isso DENTRO do svg, duas vezes.
const antesLixo = src.length;
src = src.replace(/<!-- Code injected by live-server -->\s*<script>[\s\S]*?<\/script>/g, '');
src = src.replace(/\n{2,}/g, '\n');
if (src.length !== antesLixo) console.log(`lixo do live-server: -${antesLixo - src.length} bytes`);

// ---- 2. tokenizador de filhos diretos ---------------------------------------
const TAG = /<\/?([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;

// devolve [ini, fim) do conteúdo do grupo cujo id é `id`
function corpoDe(texto, id) {
  const abre = texto.indexOf(`<g id="${id}"`);
  if (abre < 0) throw new Error('grupo inexistente: ' + id);
  const ini = texto.indexOf('>', abre) + 1;
  TAG.lastIndex = ini;
  let prof = 1, m;
  while ((m = TAG.exec(texto))) {
    if (m[1] !== 'g') continue;
    if (m[3]) continue;                       // <g/> vazio
    prof += texto[m.index + 1] === '/' ? -1 : 1;
    if (prof === 0) return [ini, m.index, abre];
  }
  throw new Error('grupo sem fecho: ' + id);
}

// filhos diretos: [{ini, fim, nome, attrs}] em offsets ABSOLUTOS
function filhosDiretos(texto, ini, fim) {
  const out = [];
  TAG.lastIndex = ini;
  let prof = 0, comeco = -1, nome = '', attrs = '', m;
  while ((m = TAG.exec(texto)) && m.index < fim) {
    const fecha = texto[m.index + 1] === '/';
    const auto = !!m[3];
    if (prof === 0) {
      if (fecha) continue;                    // fecho do pai não chega aqui
      comeco = m.index; nome = m[1]; attrs = m[2];
      if (auto) { out.push({ ini: comeco, fim: TAG.lastIndex, nome, attrs }); continue; }
      prof = 1; continue;
    }
    if (fecha) { prof--; if (prof === 0) out.push({ ini: comeco, fim: TAG.lastIndex, nome, attrs }); }
    else if (!auto) prof++;
  }
  return out;
}

// ---- 3. plano: faixas contíguas de filhos viram grupos ----------------------
// [pai, [primeiro, último] (1-based, inclusivo), id, nome legível]
const PLANO = [
  // ---- cabeça ----
  ['bone_head', [36, 52], 'cab_frente', 'Cabeça: franja e frente'],
  ['bone_head', [30, 35], 'rosto_boca', 'Rosto: boca'],
  ['bone_head', [28, 29], 'rosto_nariz', 'Rosto: nariz'],
  ['bone_head', [24, 27], 'rosto_cenho', 'Rosto: sobrancelhas'],
  ['bone_head', [23, 23], 'rosto_brilho', 'Rosto: estrelinhas'],
  ['bone_head', [19, 22], 'rosto_olhos', 'Rosto: olhos'],
  // 19..23 e não 19..35: as cinco entradas acima já embrulharam as faixas, e a
  // contagem de filhos diretos anda junto. Por isso o plano vai de trás para a
  // frente — só assim os índices ainda não tocados continuam valendo.
  ['bone_head', [19, 23], 'rosto', 'Rosto (trocável)'],
  ['bone_head', [1, 18], 'cab_base', 'Cabeça: base'],
  // ---- corpo x roupa: separar o que se troca do que é o BIT ----
  ['skin_torso', [2, 5], 'roupa_torso', 'Roupa: camisa (tronco)'],
  ['skin_torso', [1, 1], 'corpo_torso', 'Corpo: tronco'],
  ['skin_armL', [2, 3], 'roupa_armL', 'Roupa: manga esq.'],
  ['skin_armL', [1, 1], 'corpo_armL', 'Corpo: braço esq.'],
  ['skin_armR', [2, 4], 'roupa_armR', 'Roupa: manga dir.'],
  ['skin_armR', [1, 1], 'corpo_armR', 'Corpo: braço dir.'],
  ['skin_legL', [2, 2], 'roupa_legL', 'Roupa: calça esq.'],
  ['skin_legL', [1, 1], 'corpo_legL', 'Corpo: perna esq.'],
  ['skin_legR', [2, 2], 'roupa_legR', 'Roupa: calça dir.'],
  ['skin_legR', [1, 1], 'corpo_legR', 'Corpo: perna dir.'],
];

for (const [pai, [a, b], id, nome] of PLANO) {
  const [ini, fim] = corpoDe(src, pai);
  const fs2 = filhosDiretos(src, ini, fim);
  if (a < 1 || b > fs2.length) throw new Error(`${pai}: faixa ${a}..${b} fora de 1..${fs2.length}`);
  if (src.includes(`id="${id}"`)) { console.log(`  já existe, pulei: ${id}`); continue; }
  const p0 = fs2[a - 1].ini, p1 = fs2[b - 1].fim;
  src = src.slice(0, p0) + `<g id="${id}" data-name="${nome}">` + src.slice(p0, p1) + '</g>' + src.slice(p1);
  console.log(`  ${pai}: filhos ${a}..${b} → <g id="${id}">`);
}

// ---- 4. embrulho anônimo sem atributo nenhum não é camada, é ruído ----------
// Mantém os que carregam atributo (as sobrancelhas trazem stroke no grupo).
let desembrulhos = 0;
for (let i = 0; i < 40; i++) {
  const m = /<g><\/g>|<g>/.exec(src);
  if (!m) break;
  const abre = m.index;
  TAG.lastIndex = abre + m[0].length;
  let prof = 1, fecha = -1, t;
  while ((t = TAG.exec(src))) {
    if (t[1] !== 'g' || t[3]) continue;
    prof += src[t.index + 1] === '/' ? -1 : 1;
    if (prof === 0) { fecha = t.index; break; }
  }
  if (fecha < 0) break;
  src = src.slice(0, abre) + src.slice(abre + m[0].length, fecha) + src.slice(fecha + 4);
  desembrulhos++;
}
if (desembrulhos) console.log(`embrulhos anônimos sem atributo desfeitos: ${desembrulhos}`);

// ---- 5. nome legível nos grupos que já existiam -----------------------------
const NOMES = {
  bone_tail: 'Cauda', bone_head: 'Cabeça', bone_footL: 'Pé esq.', bone_footR: 'Pé dir.',
  bone_handL: 'Mão esq.', bone_handR: 'Mão dir.',
  skin_trap: 'Ombro (trapézio)', skin_torso: 'Tronco', skin_armL: 'Braço esq.', skin_armR: 'Braço dir.',
  skin_legL: 'Perna esq.', skin_legR: 'Perna dir.',
  punho_handL: 'Roupa: punho esq.', punho_handR: 'Roupa: punho dir.',
  slot_handL_open: 'Mão aberta', slot_handL_paw: 'Mão relaxada', slot_handL_fist: 'Mão fechada',
  slot_handR_open: 'Mão aberta', slot_handR_paw: 'Mão relaxada', slot_handR_fist: 'Mão fechada',
  slot_eyeL_open: 'Olho esq. aberto', slot_eyeL_closed: 'Olho esq. fechado',
  slot_eyeR_open: 'Olho dir. aberto', slot_eyeR_closed: 'Olho dir. fechado',
  slot_eyeL_liner: 'Delineado esq.', slot_eyeR_liner: 'Delineado dir.',
  slot_eyeL_plain: 'Olho esq. simples', slot_eyeR_plain: 'Olho dir. simples',
  slot_brows_angry: 'Sobrancelha: brava', slot_brows_sad: 'Sobrancelha: triste',
  slot_brows_conf: 'Sobrancelha: confusa', slot_brows_high: 'Sobrancelha: alta',
  slot_stars: 'Estrelinhas',
  slot_mouth_neutral: 'Boca: neutra', slot_mouth_smile: 'Boca: sorriso',
  slot_mouth_frown: 'Boca: triste', slot_mouth_grit: 'Boca: cerrada',
  slot_mouth_o: 'Boca: aberta', slot_mouth_conf: 'Boca: confusa',
};
let nomeados = 0;
for (const [id, nome] of Object.entries(NOMES)) {
  const re = new RegExp(`(<g id="${id}")((?:"[^"]*"|[^>"])*?)>`);
  const m = re.exec(src);
  if (!m || m[2].includes('data-name')) continue;
  src = src.slice(0, m.index) + `${m[1]} data-name="${nome}"${m[2]}>` + src.slice(m.index + m[0].length);
  nomeados++;
}
console.log(`data-name posto em ${nomeados} grupo(s)`);

if (SECO) console.log('\n--seco: nada gravado');
else { writeFileSync(ARQ, src); console.log(`\ngravado ${ARQ} (${src.length} bytes)`); }
