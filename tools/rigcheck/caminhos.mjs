// tools/rigcheck/caminhos.mjs — onde a arte mora depois da migração.
//
// Antes o SVG ficava na raiz do repositório, ao lado do estúdio, e todo portão
// escrevia `readFile('bit-rig.svg')` — cwd resolvia. Angular tem `public/`, e
// o que está lá é servido na raiz da aplicação: `bit-rig.svg` no disco vira
// `/bit-rig.svg` no navegador. Os dois lados usam o mesmo nome e discordam do
// caminho, então quem sabe traduzir é este módulo.
//
// `acharArte` aceita as duas formas de propósito. Os portões pedem pelo NOME
// ('bit-rig.svg') e recebem o arquivo em public/; uma linha de comando que
// aponta para outro arquivo ('out/p7/teste.svg') continua valendo, porque um
// caminho que existe a partir do cwd ganha da tradução. Sem isso, toda
// invocação documentada no README teria de mudar junto.
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');
export const PUBLICO = join(RAIZ, 'public');

/** o arquivo de arte com este nome, em public/ */
export const arte = (...partes) => join(PUBLICO, ...partes);

/** um caminho dado na linha de comando, ou o nome de uma arte de public/ */
export const acharArte = (nome) => (existsSync(nome) ? resolve(nome) : arte(nome));
