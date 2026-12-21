// tools/rigcheck/roupa-extrair.mjs — separa a roupa do corpo na arte plana.
//
// A ESTRUTURA DE VESTIR COMEÇA AQUI: enquanto a roupa for um punhado de paths
// no meio do corpo, "tirar o casaco" é editar o arquivo do personagem. Vestir
// tem de ser juntar dois arquivos.
//
// Este script quebra referencia/bit-base-plano.svg (a arte que o artista
// entregou, que nunca é escrita) em duas saídas:
//
//   referencia/corpo-plano.svg   o corpo, sem roupa nenhuma
//   roupas/cueca.svg             a peça, sozinha, no MESMO espaço de repouso
//
// O espaço é o que faz a peça vestir sem ajuste: ela é desenhada sobre o corpo
// em repouso, então basta o montador levá-la pelas mesmas faixas e pelo mesmo
// campo de pesos que leva a pele.
//
// CADA PATH LEVA O ÍNDICE ORIGINAL em data-i, e isso não é enfeite: o montador
// classifica a arte por FAIXA DE ÍNDICE (o exportador do artista emitiu tudo
// agrupado por parte), então tirar 9 paths do meio renumeraria os 155 que
// sobram e a cabeça viraria perna. Com data-i o índice sobrevive ao corte, e a
// prova de que nada se perdeu é a união dos dois arquivos reproduzir o
// original path a path.
//
// O CASACO E A CALÇA DO bit-rig.svg SÃO A SILHUETA, E ISSO NÃO OS IMPEDE
//
// Os grupos `roupa_*` do rig vestido têm só o SOMBREADO (p1, p2, p54, p55) e os
// punhos da manga; a roupa em si é a silhueta `p0_*`, pintada com `gradient_0`,
// que é um degradê ESCURO (#0A090A → #292A28). Apagando todo grupo `roupa_*` do
// bit-rig.svg o BIT continua igualmente vestido — só perde o sombreado.
//
// Por muito tempo isso pareceu significar "não há casaco para extrair". Não
// significa. Tirando a cabeça, as mãos, os pés e a cauda — que são paths `p0_*`
// PRÓPRIOS —, o que sobra da silhueta é literalmente um moletom e uma calça
// pendurados no cabide: gola no pescoço, punhos nos pulsos, duas pernas com
// gancho. A roupa não é uma CAMADA separável, mas é uma FORMA separável, e é a
// forma que veste.
//
// Medido antes de extrair: essa silhueta cobre 99% do corpo nu entre o ombro e
// o tornozelo (o que sobra são tufos de pelo no ombro, 1268px², e o pé, que não
// é para cobrir mesmo). Os dois corpos estão no mesmo espaço de repouso.
//
// O QUE ESTE ARQUIVO INVENTA, E O QUE ELE SÓ COPIA
//
// Copia: toda a geometria. Nenhum ponto é redesenhado.
// Inventa: a COSTURA entre casaco e calça. Ela não existe na arte — os dois são
// o mesmo preto contínuo, e no BIT vestido a barra do moletom é invisível. Quem
// separa aqui é a extensão de cada peça (`data-em`), que é faixa de recorte e
// mora em base-montar.mjs junto com as outras.
//
// uso: node tools/rigcheck/roupa-extrair.mjs
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const FONTE = process.argv[2] || 'referencia/bit-base-plano.svg';
const cru = await readFile(FONTE, 'utf8');

const cab = cru.slice(0, cru.indexOf('<path'));
const paths = [...cru.matchAll(/<path([^>]*?)\/>/g)].map((m, i) => ({ i, at: m[1].trim() }));
if (paths.length !== 164) throw new Error(`esperava 164 paths, achei ${paths.length}`);

const dDe = (at) => /(?:^|\s)d="([^"]+)"/.exec(at)[1];
const cor = (at) => { const f = /(?:^|\s)fill="([^"]+)"/.exec(at); return f ? f[1] : '(preto)'; };
const caixa = (at) => {
  const n = (dDe(at).match(/-?\d*\.?\d+/g) || []).map(Number);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let k = 0; k + 1 < n.length; k += 2) { x0 = Math.min(x0, n[k]); x1 = Math.max(x1, n[k]); y0 = Math.min(y0, n[k + 1]); y1 = Math.max(y1, n[k + 1]); }
  return [x0, y0, x1, y1].map(Math.round);
};

// A cueca: cinza, na altura do quadril. O mesmo teste que o montador usava
// antes de a roupa virar arquivo — agora ele vive aqui, que é onde a decisão
// "isto é roupa" pertence.
const CINZA = ['#5F5F5C', '#82807F', '#474544', '#D9CDC4'];
const PECAS = {
  cueca: { nome: 'Cueca', quando: (p) => CINZA.includes(cor(p.at)) && caixa(p.at)[1] > 560 && caixa(p.at)[3] < 780 },
};

const corpo = [], roupas = {};
for (const nome in PECAS) roupas[nome] = [];
for (const p of paths) {
  const k = Object.keys(PECAS).find((n) => PECAS[n].quando(p));
  (k ? roupas[k] : corpo).push(p);
}

const doc = (lista, titulo) => [
  cab.trimEnd().replace(/>$/, '>'),
  `<!-- ${titulo} — gerado por tools/rigcheck/roupa-extrair.mjs a partir de ${FONTE}.`,
  '     data-i é o índice do path na arte original: o montador classifica por',
  '     faixa de índice, então ele precisa sobreviver ao corte. -->',
  ...lista.map((p) => `<path data-i="${p.i}" ${p.at}/>`),
  '</svg>',
].join('\n');

await mkdir('roupas', { recursive: true });
await writeFile('referencia/corpo-plano.svg', doc(corpo, 'BIT sem roupa'));
for (const nome in PECAS) await writeFile(`roupas/${nome}.svg`, doc(roupas[nome], PECAS[nome].nome));

// ---- o conjunto do BIT vestido -------------------------------------------
// Segunda fonte, outro arquivo: aqui a arte já vem RIGADA (bit-rig.svg), com a
// geometria em <defs>. Nada é redesenhado — cada peça aponta para um path que
// já existe lá, e `data-de` guarda qual.
//
// `data-em` diz em que faixas do corpo nu a peça entra. É a única coisa que a
// roupa declara sobre si: onde ela começa e onde termina. As faixas com nome
// próprio de roupa (kCasaco, kManga*, kPunho*, kCalca*) existem só para isso —
// a geometria delas está em base-montar.mjs, junto com as do corpo.
const RIG = 'bit-rig.svg';
const rig = await readFile(RIG, 'utf8');
const doRig = (id) => {
  const m = new RegExp(`<path id="${id}"([^>]*?)/>`).exec(rig);
  if (!m) throw new Error(`${RIG} não tem ${id}`);
  return m[1].trim();
};

// A MANGA VINHA BAIXA, E NÃO ERA RECORTE — ERA A ARTE.
//
// O casaco vem do BIT vestido e veste um corpo que não é o dele. Medido coluna a
// coluna (topo e base do braço nu contra topo e base da manga):
//
//   x       160  200  250  300  340 | 700  750  800  840
//   d topo    +3   +1   +6   +1   -6 |  +3   +4   +3   +6
//   d base   +23  +30  +19  +35  +42 | +36  +17  +25  +20
//
// Topo POSITIVO é o defeito: a manga começa abaixo de onde o braço começa, e o
// pelo vaza por cima dela. A base 17 a 42px abaixo é a folga pendurada embaixo.
// Centrando a sobra de altura em cada coluna, o deslocamento ideal tem mediana
// 14 — e com 14 toda coluna passa a cobrir o braço dos dois lados, com margem
// mínima de 3px.
//
// SOBE A ARTE, E NÃO A FAIXA: faixa recorta, não move desenho. E nada do que já
// estava resolvido se mexe com isso, porque o decote e a barra são corte de
// FAIXA (DECOTE e a barra de kCasaco em base-montar.mjs), não borda de arte.
//
// MAS ELA NÃO SOBE NO PULSO, PORQUE O PULSO É QUEM ANCORA A PEÇA.
//
// A mão é corpo e não se moveu. Medido no corpo nu, coluna a coluna sob o galão
// do punho (x 125..175 e 833..873), o pulso está centrado em y=384 do começo ao
// fim; o galão, como veio, ocupa 358..407 — meio 382, encaixe de 2px. Subindo os
// 14 ele vai para meio 368 e flutua 16px acima do pulso: o acabamento sai do
// lugar, que foi o que apareceu.
//
// Então a subida é uma RAMPA, não um deslocamento: zero até `ancora[0]` a contar
// da ponta mais próxima do braço, cheia a partir de `ancora[1]`. Com [157, 250]
// os galões (131..157 e 842..867) ficam parados por inteiro, a manga recupera a
// subida em 93px, e o tronco — que dista 366 da ponta mais próxima — sobe os 14
// inteiros. Cisalhar 14px em 93 inclina a manga em 8,5°, e ela é uma peça de
// pano: é o que vestir num braço de outra proporção significa.
const move = (at, dy, ancora) => {
  if (!dy) return at;
  const [a0, a1] = ancora || [0, 0];
  const rampa = (x) => {
    const d = Math.min(x, 998 - x);            // distância à ponta mais próxima
    return a1 <= a0 ? 1 : Math.max(0, Math.min(1, (d - a0) / (a1 - a0)));
  };
  const m = /\sd="([^"]*)"/.exec(at);
  if (!m) throw new Error('path do rig sem d');
  if (/[^MLCZ\d.,+\-eE\s]/.test(m[1]))
    throw new Error('d com comando que não sei mover: ' + m[1].slice(0, 60));
  const d = m[1].replace(/([MLCZ])([^A-Za-z]*)/g, (_, cmd, args) => {
    if (cmd === 'Z') return 'Z';
    let i = 0, ux = 0;                           // pares x,y: o x decide, o y anda
    return cmd + args.replace(/-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g, (v) => {
      const n = Number(v);
      if (i++ % 2 === 0) { ux = n; return String(+n.toFixed(2)); }
      return String(+(n + dy * rampa(ux)).toFixed(2));
    });
  });
  return at.slice(0, m.index) + ` d="${d}"` + at.slice(m.index + m[0].length);
};

// UMA SILHUETA SÓ PARA O CASACO INTEIRO, e isso foi tentativa e erro.
//
// A primeira versão levava a variante de cada faixa — p0_armL para a manga
// esquerda, p0_torso para o tronco —, que é o que o rig faz. As cinco cópias
// NÃO são o mesmo desenho: p0_armL começa em y=325 e p0_torso em y=309. No rig
// isso não aparece porque cada uma é recortada pela faixa DELE; nas faixas do
// corpo nu, que são outras, os 16px de diferença viraram uma fresta amarela em
// arco no ombro, do tamanho da tampa da cápsula do braço.
//
// Então o casaco é p0_torso do começo ao fim: uma forma contínua não tem como
// abrir costura consigo mesma. A calça mantém as duas variantes porque as
// pernas ficam em faixas disjuntas — ali não há costura para abrir.
const CONJUNTO = {
  casaco: { nome: 'Casaco (moletom do BIT vestido)', sobe: 14, ancora: [157, 250], pecas: [
    ['p0_torso', 'kCasaco kMangaL kMangaR kPunhoL kPunhoR'],
    // O SOMBREADO ACOMPANHA A SILHUETA EM TODA FAIXA QUE ELA TOCA, punho
    // inclusive. A faixa do punho pinta DEPOIS da do braço (ela mora no grupo
    // da mão), então manga sem sombra ali repinta por cima da manga sombreada e
    // sobra um bloco chapado de meio antebraço — foi o que apareceu na primeira
    // montagem.
    ['p1_torso', 'kCasaco kMangaL kMangaR kPunhoL kPunhoR'],
    ['p2_torso', 'kCasaco kMangaL kPunhoL'],
    ['p54_torso', 'kCasaco kMangaR kPunhoR'], ['p55_torso', 'kCasaco kMangaR kPunhoR'],
    // os punhos, que no rig pintam ACIMA da mão: kPunho* os põe depois dela na
    // ordem de profundidade, que dá o mesmo resultado. Eles caem inteiros no
    // trecho parado da rampa (x 131..157 e 842..867), e é assim que o
    // acabamento continua encaixado no pulso — ver `move`.
    ['p90', 'kPunhoL'], ['p91', 'kPunhoL'], ['p88', 'kPunhoR'], ['p89', 'kPunhoR'],
  ] },
  // A calça não tem sombreado próprio: p1_legL/p1_legR do rig são a MESMA
  // sombra do moletom (y 329..623) — sombra de CASACO, e pintá-la na calça
  // poria o vinco do moletom na cintura.
  // A CINTURA SAI DA MESMA SILHUETA, e de um lado só. Ela é uma faixa que
  // atravessa a linha média (ver kCinta em base-montar.mjs), então basta uma
  // cópia: pedir a mesma faixa aos dois lados pintaria a peça duas vezes no
  // mesmo lugar, sem ganhar nada.
  calca: { nome: 'Calça (do BIT vestido)', pecas: [
    ['p0_legL', 'kCalcaL kCinta'], ['p0_legR', 'kCalcaR'],
  ] },
};

// O degradê vai JUNTO com a peça, e é por isso que ele existe aqui. O montador
// lê os gradientes de cada arquivo que entra; sem levar `gradient_0`, a
// silhueta do casaco cairia para preto sólido sem erro nenhum, porque
// `fill="url(#gradient_0)"` que não resolve pinta preto.
const gradsDoRig = Object.fromEntries([...rig.matchAll(/<linearGradient id="([^"]+)"[\s\S]*?<\/linearGradient>/g)]
  .map((m) => [m[1], m[0]]));

for (const [nome, peça] of Object.entries(CONJUNTO)) {
  const linhas = peça.pecas.map(([id, em], i) =>
    `<path data-i="${i}" data-em="${em}" data-de="${id}" ${move(doRig(id), -(peça.sobe || 0), peça.ancora)}/>`);
  const usados = [...new Set([...linhas.join('').matchAll(/url\(#([^)"']+)\)/g)].map((m) => m[1]))]
    .filter((g) => gradsDoRig[g]);
  await writeFile(`roupas/${nome}.svg`, [
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="998" height="1024" viewBox="0 0 998 1024">',
    `<!-- ${peça.nome} — gerado por tools/rigcheck/roupa-extrair.mjs a partir de ${RIG}.`,
    '     data-de: de qual path do rig vestido a peça veio, para conferência.',
    '     data-em: em que faixas do corpo nu ela entra.',
    `     Nada foi redesenhado${peça.sobe ? `; a peça subiu ${peça.sobe}px, em rampa a partir do pulso` : ''}. -->`,
    ...(usados.length ? ['<defs>', ...usados.map((g) => '  ' + gradsDoRig[g]), '</defs>'] : []),
    ...linhas,
    '</svg>',
  ].join('\n'));
}

// prova: a união reproduz o original, path a path, na mesma ordem
const juntos = [...corpo, ...Object.values(roupas).flat()].sort((a, b) => a.i - b.i);
if (juntos.length !== paths.length) throw new Error('sumiu path na separação');
for (let i = 0; i < paths.length; i++)
  if (juntos[i].i !== paths[i].i || juntos[i].at !== paths[i].at)
    throw new Error(`path #${paths[i].i} não sobreviveu à separação`);

console.log(`${FONTE}: ${paths.length} paths`);
console.log(`  referencia/corpo-plano.svg  ${corpo.length} paths (corpo nu)`);
for (const nome in PECAS) console.log(`  roupas/${nome}.svg${' '.repeat(Math.max(1, 22 - nome.length))}${roupas[nome].length} paths (${PECAS[nome].nome})`);
console.log('  conferido: a união dos dois reproduz o original path a path');
console.log(`${RIG}: o conjunto`);
for (const [nome, peça] of Object.entries(CONJUNTO))
  console.log(`  roupas/${nome}.svg${' '.repeat(Math.max(1, 22 - nome.length))}${peça.pecas.length} paths (${peça.nome})`);
