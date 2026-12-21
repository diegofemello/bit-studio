// tools/rigcheck/base-montar.mjs — passo 3: dá esqueleto ao bit-base.svg.
//
// Transforma os 164 paths soltos na estrutura que o estúdio sabe ler: <defs>
// com a geometria, faixas de recorte, e grupos bone_*/skin_* com id e
// data-name. Os ids são OS MESMOS do bit-rig.svg de propósito — assim
// Z_GROUPS, SKIN_GROUPS e SKIN_BIND continuam valendo, e trocar de rig vira
// trocar o arquivo que o estúdio busca, não reescrever o estúdio.
//
// A ANATOMIA DO ARQUIVO NOVO É MELHOR QUE A DO ANTIGO
//
// No bit-rig.svg o contorno inteiro era uma arte só, copiada cinco vezes e
// repartida por faixas. Aqui cabeça (#68), cauda (#124) e as duas pernas
// (#129, #145) já vêm como arte PRÓPRIA — só braços, mãos e tronco
// compartilham o contorno #0 (464 pontos). A repartição por faixa existe só
// onde é inevitável.
//
// A REGRA QUE CUSTOU UMA RODADA PARA APRENDER
//
// Path que CRUZA fronteira de faixa recebe uma cópia recortada em CADA faixa
// que ele toca — o mesmo tratamento do contorno, e pelo mesmo motivo.
//
// Na primeira tentativa cada path ia inteiro para um grupo só, escolhido pela
// caixa envolvente. O contorno preto de baixo da mão (#30) vai de x=20 a
// x=400: caiu no grupo do braço, e como o braço pinta antes da mão, a cópia
// do contorno da mão passou por cima e o traço sumiu. Não era caso isolado —
// era a regra faltando. Cortar o path em dois seria pior: o preenchimento
// depende do traçado fechado inteiro. Duas cópias recortadas resolvem sem
// tocar em geometria, e cada pedaço fica no membro que o move.
//
// AS FAIXAS SE SOBREPÕEM DE PROPÓSITO
//
// Costura entre duas faixas vira fresta quando a junta abre — foi o "vão
// recortado" do ombro no rig antigo. Por isso cada vizinha invade a outra: a
// cápsula do braço nasce dentro do tronco, e o tronco vai até dentro do
// braço. Quanto e em que direção, ver a nota longa em FAIXAS.
//
// A ORDEM DO ARQUIVO NÃO É A ORDEM DA POSE
//
// applyZ reordena os grupos a cada quadro segundo Z_GROUPS, então a ordem
// gravada aqui só decide como o arquivo aparece sozinho — no Illustrator, no
// Figma, no navegador. Por isso ela segue a ordem ORIGINAL da arte
// (tronco, braços, mãos, cabeça, cauda, pernas): assim o arquivo continua
// sendo o desenho que o artista entregou. Qual peça passa na frente de qual
// ao posar é decisão de Z_GROUPS, e se ajusta lá.
//
// VESTIR É JUNTAR DOIS ARQUIVOS
//
// O corpo vem de referencia/corpo-plano.svg e cada peça de roupa de
// roupas/<nome>.svg — todos no mesmo espaço de repouso, todos separados por
// tools/rigcheck/roupa-extrair.mjs a partir da arte que já existia. Aqui eles
// voltam a se encontrar: a roupa passa pelo MESMO campo de pesos que a pele.
//
// A ROUPA É CAMADA PRÓPRIA, NÃO FILHA DA PELE — e isso mudou por causa da
// calça. Uma peça precisa poder dizer ONDE ELA COMEÇA E TERMINA: a barra do
// moletom, o punho da manga, a cintura. Isso é uma faixa de recorte, e faixa de
// recorte é uma por grupo. Enquanto a roupa morava dentro de `skin_torso`, ela
// herdava o recorte do TRONCO e não tinha como ter o seu — a calça pintava o
// corpo inteiro de preto, porque a perna do corpo nu é arte própria e não tem
// faixa nenhuma.
//
// Então cada peça vira um grupo de topo (`roupa_<peça>_<faixa>`) logo acima da
// parte que ela veste, com a própria faixa. Sai de graça: ela entra em
// SKIN_GROUPS como qualquer outra malha (o Lottie exporta a máscara certa), em
// Z_GROUPS na altura certa, e esconder a peça no estúdio é esconder um grupo.
//
// uso: node tools/rigcheck/base-montar.mjs [--corpo a.svg] [--saida b.svg]
//                                          [--roupa cueca] [--roupa ...]
import { readFile, writeFile } from 'node:fs/promises';
import { contorno, envolve } from './silhueta.mjs';
import { arte, acharArte, RAIZ } from './caminhos.mjs';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const FONTE = acharArte(opt('corpo', 'referencia/corpo-plano.svg'));
const NOME_SAIDA = opt('saida', 'bit-base.svg');
const ARQ = arte(NOME_SAIDA);
// O bloco de dados ACOMPANHA a saída, e isso é uma armadilha fechada: montar
// para um arquivo temporário reescrevia o dados-base do rig de verdade, e o
// estúdio passava a ler um SVG de três peças com um SKIN_GROUPS que só conhecia
// uma. A medição saía errada sem nada parecer quebrado.
//
// A comparação é pelo NOME pedido, não pelo caminho montado: `arte()` devolve
// caminho absoluto, e comparar isso com 'bit-base.svg' daria falso sempre.
const ARQ_DADOS = opt('dados', NOME_SAIDA === 'bit-base.svg'
  ? join(RAIZ, 'src', 'app', 'bit', 'rig', 'dados-base.ts')
  : ARQ.replace(/\.svg$/, '') + '-dados.ts');
const VESTE = argv.reduce((a, v, i) => (v === '--roupa' ? [...a, argv[i + 1]] : a), []);
// sem --roupa veste a cueca, que é o rig que o estúdio carrega; --nu monta o
// corpo sem peça nenhuma, e é o que prova que a separação é de verdade
const PECAS = argv.includes('--nu') ? [] : VESTE.length ? VESTE : ['cueca'];
const cru = await readFile(FONTE, 'utf8');

// ---- lê o que existe -----------------------------------------------------
const gradientes = [...cru.matchAll(/<linearGradient[\s\S]*?<\/linearGradient>/g)].map((m) => m[0]);
// data-i é o índice do path na arte ORIGINAL. Sem ele, tirar a roupa do meio
// renumeraria o corpo e a classificação por faixa de índice apontaria para a
// parte errada — ver a nota em roupa-extrair.mjs.
//
// data-em é o que uma peça de roupa declara sobre si: em que faixas ela entra.
// Sem ele o destino sai da caixa envolvente, que basta para a cueca e não basta
// para o casaco — a silhueta dele cobre o corpo inteiro, e caixa envolvente
// mandaria a manga para dentro da mão.
const leParas = (txt) => [...txt.matchAll(/<path([^>]*?)\/>/g)].map((m, i) => {
  // `(?:^|\s)` e não `\s`: data-i é o PRIMEIRO atributo, e o trim() come o
  // espaço que vinha antes dele. A mesma armadilha já custou uma rodada com
  // os 25 paths sem `fill`, cujo `d=` também ficava colado no início.
  const at = m[1].trim(), di = /(?:^|\s)data-i="(\d+)"/.exec(at);
  const em = /(?:^|\s)data-em="([^"]+)"/.exec(at);
  return { i: di ? +di[1] : i, em: em ? em[1].trim().split(/\s+/) : null,
    at: at.replace(/(?:^|\s)data-(?:i|em|de)="[^"]*"\s*/g, '') };
});
const paths = leParas(cru);
const roupaPaths = {};
for (const nome of PECAS) {
  const txt = await readFile(arte('roupas', nome + '.svg'), 'utf8');
  // o degradê viaja com a peça: `fill="url(#gradient_0)"` que não resolve pinta
  // PRETO SÓLIDO, sem aviso nenhum
  for (const m of txt.matchAll(/<linearGradient[\s\S]*?<\/linearGradient>/g))
    if (!gradientes.some((x) => x === m[0])) gradientes.push(m[0]);
  roupaPaths[nome] = leParas(txt);
}
// A conta dos 164 paths do artista mudou de lugar: quem a guarda agora é
// roupa-extrair.mjs, que separa corpo de roupa e prova que a união reproduz o
// original. Aqui só o CORPO é obrigatório — a roupa é opcional por definição,
// e --nu tem de poder montar sem peça nenhuma.
if (paths.length !== 155) throw new Error(`esperava 155 paths de corpo, achei ${paths.length}`);

const dDe = (at) => /(?:^|\s)d="([^"]+)"/.exec(at)[1];
const caixa = (at) => {
  const n = (dDe(at).match(/-?\d*\.?\d+/g) || []).map(Number);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let k = 0; k + 1 < n.length; k += 2) { x0 = Math.min(x0, n[k]); x1 = Math.max(x1, n[k]); y0 = Math.min(y0, n[k + 1]); y1 = Math.max(y1, n[k + 1]); }
  return [x0, y0, x1, y1].map(Math.round);
};
const cor = (at) => { const f = /(?:^|\s)fill="([^"]+)"/.exec(at); return f ? f[1] : '(preto)'; };
for (const p of paths) { p.b = caixa(p.at); p.f = cor(p.at); }

// ---- as faixas -----------------------------------------------------------
// A BORDA É DENSA, E ESSE É O PRIMEIRO PONTO
//
// skin.js deforma VÉRTICES; o segmento entre dois vértices continua reto. Uma
// faixa de quatro cantos deforma no quadrilátero dos cantos movidos — não na
// deformação da faixa. A arte, com centenas de pontos, acompanha o campo de
// pesos; a borda de quatro pontos corta em linha reta por cima dela.
//
// Era o corte vertical duro que aparecia no ombro com o braço levantado, e
// REPOUSO NÃO VIA NADA: com quatro cantos, repouso dá zero e a pose dá
// milhares. A regra antiga — "o que a união cobre em repouso ela cobre em
// qualquer pose, por isso basta medir em repouso" — vale ponto a ponto, e é
// justamente por isso que a borda precisa ser amostrada como a arte.
//
// Medido com faixas.mjs --pose, em px² de arte que nenhuma faixa revela:
//
//                      4 cantos   densa   cápsula
//   repouso                   0       0         0
//   braço a 60°               0    1812         0
//   braço a 90°            2368    3520         0
//   "Pensativo"            3912    3116         0
//   pernas dobradas       10308       0         0
//
// A FORMA VEM DO CAMPO DE PESOS, NÃO DA ESTÉTICA
//
// Densificar sozinho piorou o braço: a borda passou a seguir o tecido de
// verdade e, ao cruzar a junta, dobrou sobre si mesma — polígono que se
// autointersecta perde área pela regra nonzero. E os cantos do tronco, fora
// de toda SKIN_REGION, colaram no braço (ver a nota em kTorso).
//
// Cada faixa, então, tem a forma que a mantém dentro do domínio do próprio
// osso: cápsula ao longo do braço, polígono com entalhe no tronco. O raio é
// pouco maior que a carne medida (~40) porque a faixa cobre também os tufos
// de pelo do contorno — e não muito maior, senão a faixa VIAJA: com r=100 a
// da mão pousava sobre o peito ao dobrar o braço e revelava ali o p0 (o corpo
// inteiro) numa camada sem a cópia do pelo claro, apagando a barriga.
//
// Números de base-medir.mjs: pulso em x=150, ombro em x=376, cotovelo em 260,
// eixo do braço em y≈385, e o espelho em 998-x.
//
// O RAIO DO BRAÇO É 100 E NÃO 64, e quem decidiu foi a ANIMAÇÃO.
//
// Com 64 o repouso e as sete poses do painel davam zero de arte órfã, e mesmo
// assim o "acenar" abria um buraco BRANCO de 1017px² no ombro, no quadro em que
// o braço cruza os 60°. Pose parada não via: as poses do painel foram escolhidas
// por serem úteis, nenhuma por ser difícil, e a animação passa por centenas que
// ninguém escolheu. Varrido quadro a quadro por animacao.mjs, em px² de arte
// que nenhuma faixa revela:
//
//                          r=64   r=76   r=88   r=100
//   acenar, pior quadro    1017    279     36       9
//   braços cima            2516   1772   1260     560
//   tronco girado           968     48      0       0
//   repouso                   0      0      0       0
//   diferença em repouso    888    959   1013    1128 px
//
// O preço é costura em repouso, e ele se paga: 1128 continua ABAIXO dos 1176
// que o rig tinha antes de a camada de composição entrar (ver a nota em `g`).
// Ou seja, o rig ficou ao mesmo tempo mais fiel parado e limpo em movimento.
//
// 9px² é um ponto de amostragem só. Não vai a zero porque a arte do ombro se
// estica entre pontos que o braço leva e pontos que o tronco segura, e nenhuma
// faixa pertence a esse meio — fechar de vez é geometria de osso, não de faixa.
const R_BRACO = 100;

// O CASACO PRECISA DE DECOTE, senão ele sobe até o queixo.
//
// O desenho do moletom JÁ TEM gola: um domo que vai de y=328 a y=312, medido com
// a cabeça escondida (312: x 456..540; 316: 436..560; 320: 412..572; 324:
// 388..588; 328: cheio). O que faltava era pescoço para ver — a cabeça termina
// em y≈331, e a coroa da gola passa 19px ACIMA do queixo. O que aparecia era o
// domo espiando dos dois lados da mandíbula, colado no rosto.
//
// Então o decote desce ABAIXO do queixo. Mas ele NÃO PODE TER A LARGURA DOS
// OMBROS, e isso custou duas tentativas: aberto de 396 a 602 ficava bonito
// parado e abria o VÃO DO OMBRO em movimento — 4041 px² de fundo ilhado viraram
// 6759, com 756 px² novos numa pose comum (braço a 75°). Quem tapava esse vão
// era justamente o domo da gola.
//
// O LIMITE FOI MEDIDO COLUNA A COLUNA, com toda a roupa escondida: em cada x, o
// topo do primeiro vazio que cabeça e corpo deixam entre si (out/p7/seguro.mjs).
//
//   x     380  400  420  436  444  452 | 454..554 |  556  570  590  620
//   vazio 298  303  307  314  318  322 |  cobre   |  317  308  299  290
//
// De 454 a 554 — a pegada do queixo — não há vazio nenhum, e ali o corte pode
// descer o quanto quiser. Fora disso o decote acompanha essa curva com 4px de
// folga, e é por isso que os flancos dele quase não descem: o casaco continua
// sendo o que fecha o vão entre a cabeça e o ombro.
//
// Fundo chato em vez de V, e é o que a janela de 100px permite: com o fundo em
// 358 sobram 27px de pescoço à mostra, e mergulhar mais fecharia a abertura num
// bico. A assimetria (fundo em x=504, e não 499; flanco direito 5px mais alto)
// é do DESENHO: foi assim que a coluna mediu.
//
// A borda é densificada a cada 6px, então vinte pontos descrevem a curva com
// flecha abaixo de 1px.
//
// PREÇO: 4041 px² de vão fechado passam a 4392, e os 351 estão TODOS em pose de
// cabeça virada — repouso, T-Pose e as seis poses de braço continuam em zero. É
// o resto irredutível: a janela livre foi medida com o queixo em repouso, e
// virar a cabeça tira o queixo de cima dela.
//
// É TETO, e não forma de faixa, porque as três faixas do casaco têm de obedecer
// à mesma curva — ver a nota em silhueta.mjs, que foi escrita depois de cortar
// só kCasaco e não mudar um pixel.
//
// E TEM O QUE MOSTRAR debaixo dele: o corpo nu traz pescoço e peitoral
// desenhados. Sondado com o casaco escondido, de y=336 a 358 quem pinta é
// corpo_armL à esquerda da linha média e corpo_armR à direita — e o entalhe de
// kTorso ainda cobre 414..584 ali. É região de cobertura dupla: levantar o braço
// não abre buraco no decote.
const DECOTE = [
  [380, 294], [412, 301], [424, 305], [436, 310], [444, 314], [452, 318],
  [462, 341], [473, 349], [483, 354], [494, 357], [504, 358],
  [514, 356], [525, 352], [535, 346], [546, 337], [556, 313],
  [568, 305], [580, 300], [592, 294], [620, 286]];

const FAIXAS = {
  // cápsula = [base, ponta] do eixo + raio. A base entra no vizinho de
  // propósito: kArmL nasce em x=412, dentro do tronco, e o tronco vai até
  // x=414. A dobra de uma cai no miolo da outra.
  kHandL: { capsula: [[188, 383], [14, 383]], r: 88 },
  kArmL:  { capsula: [[412, 386], [150, 384]], r: R_BRACO },
  // O TRONCO CABE DENTRO DA PRÓPRIA REGIÃO, E ISSO NÃO É DETALHE
  //
  // Vértice que cai FORA de toda SKIN_REGION não fica parado: skin.js manda o
  // peso que sobra para o osso MAIS PRÓXIMO, inteiro (a regra existe para não
  // congelar ponto nenhum — congelar rasgava o contorno). Para arte isso é
  // certo. Para a borda de uma faixa é armadilha: os cantos do tronco em
  // x=698 ficavam a 171px do braço e 201px do tronco, então colavam no BRAÇO
  // com peso 1,00 e viajavam 266px ao girá-lo. A borda dobrava sobre si mesma
  // e a barriga inteira caía fora da faixa — 2812 px² só nisso.
  //
  // Daí os limites abaixo: todos dentro da caixa de bone_torso ([368,290,
  // 630,790] com margem 22), onde a máscara do tronco vale ~1 e quase nenhum
  // peso sobra para ser redistribuído.
  //
  // O ENTALHE DO OMBRO, pelo mesmo motivo ao contrário: em x=632, y=386 quem
  // manda é o braço (máscara 1, e bem mais perto). Recuar para x=584 põe a
  // borda além de t0=-0.12 E fora do `lim` do braço, onde a máscara dele é 0.
  // Não falta cobertura ali: o pedaço recuado é o ombro, e a cápsula do braço
  // o cobre inteiro.
  kTorso: { poli: [[366, 292], [632, 292], [632, 326], [584, 342], [584, 438], [632, 454],
                   [632, 788], [366, 788], [366, 454], [414, 438], [414, 342], [366, 326]] },
  kArmR:  { capsula: [[586, 386], [848, 384]], r: R_BRACO },
  kHandR: { capsula: [[810, 383], [984, 383]], r: 88 },

  // ---- as faixas que SÓ A ROUPA usa ---------------------------------------
  //
  // Elas não repartem arte de corpo nenhuma: são a extensão de uma peça, isto
  // é, onde ela começa e onde termina. Mesmas duas regras das outras (borda
  // amostrada, vértice dentro da região do próprio osso), medidas no perfil
  // horizontal dos dois corpos (tools/rigcheck/out/p7/perfil.mjs).
  //
  // AS TRÊS PEÇAS NÃO PODEM TERMINAR NA MESMA LINHA, e terminavam. A calça
  // começava em y=694 e a barra do casaco fechava em y=700 — no gancho, e no
  // fim da cueca. Lido, era uma emenda só, e não é assim que roupa se veste.
  //
  // Medido: a cueca começa em y=599. A cintura da calça sobe ACIMA dela, para
  // 582; a barra do casaco desce ABAIXO dela, para 635. Sobram 53px em que o
  // moletom cobre a cintura da calça — o casaco por cima, a calça por trás —, e
  // nenhuma peça acaba onde a outra começa.
  //
  // A costura é INVENTADA: no BIT vestido moletom e calça são o mesmo preto
  // contínuo e a barra não se vê. Ver a nota em roupa-extrair.mjs.
  kCasaco: { roupa: true, teto: DECOTE,
    poli: [[366, 292], [632, 292], [632, 326], [584, 342], [584, 438], [632, 454],
           [632, 635], [366, 635], [366, 454], [414, 438], [414, 342], [366, 326]] },
  // A CALÇA PRECISA DE CINTURA, e não tinha. Com uma faixa por perna e nada
  // acima, a peça começava no gancho e abria num V: medido em y=694, kCalcaL
  // cobria 366..445 e kCalcaR 553..632, e os 108px do meio ficavam sem calça.
  //
  // A cintura é UMA faixa só, hospedada no TRONCO — exatamente como a barra do
  // casaco. É o que deixa ela atravessar a linha média sem que um lado siga a
  // coxa do outro, que é justamente o que impede as faixas de perna de se
  // encontrarem lá em cima.
  //
  // Trapézio, porque o quadril alarga: em y=582 o corpo mede 410..596 e em
  // y=702, 378..625. Em cima ela segue o CORPO, senão a calça sozinha flutuaria
  // larga na cintura (a silhueta do BIT vestido é bem mais gorda que o corpo
  // nu); embaixo ela segue as FAIXAS DE PERNA, em 366 e 632, senão a lateral dá
  // um degrau na emenda. Todos os vértices dentro da caixa de bone_torso.
  kCinta: { roupa: true, poli: [[400, 582], [602, 582], [632, 702], [366, 702]] },
  // A calça não pode ser cápsula: a perna DOBRA no joelho, e cintura e barra
  // são costuras retas, não domos. Daí a banda varrida, com raio por vértice —
  // a barra é mais larga que a cintura, e um raio só obrigaria a maior dos dois
  // em toda a extensão, que é como um vértice sai da região do osso.
  //
  // Raios conferidos contra a largura da calça do rig em cada altura, e contra
  // o `lim` de bone_leg*: nenhum vértice cruza a linha média para o lado da
  // outra perna, senão a cintura de um lado seguiria a coxa do outro. As duas
  // sobrepõem kCinta de y=694 a 702, para a junta não abrir fresta.
  kCalcaL: { roupa: true, eixo: [[446, 694, 80, 48], [427, 802, 72, 52], [394, 950, 66, 74]] },
  kCalcaR: { roupa: true, eixo: [[552, 694, 48, 80], [571, 802, 52, 72], [604, 950, 74, 66]] },

  // O PUNHO DA MANGA PRECISA DE FAIXA PRÓPRIA, e o motivo é a mão de malha.
  //
  // kHandL vai de x=-74 a x=276 — ela invade o antebraço de propósito, para o
  // pulso dobrar sem fresta. Para o CORPO isso é invisível: os dois lados
  // pintam o mesmo contorno. Para a roupa não: o grupo da mão pinta depois do
  // braço, e repinta pele nua por cima da manga até x=276.
  //
  // Vestir a mão com a manga inteira resolveria e criava outro defeito — a
  // manga saía como um bloco arredondado no meio do antebraço, com o arco da
  // cápsula à mostra. Então a manga entra na faixa da mão recortada por ESTA,
  // que tem tampa RETA na linha do punho.
  //
  // E A TAMPA ESTAVA CURTA DEMAIS, cortando o acabamento fora.
  //
  // A linha 138/860 vinha de onde a SILHUETA acaba (medida: 157 e 840). Só que o
  // punho não é feito da silhueta: quem o desenha são os galões p90/p91 e
  // p88/p89, e eles vão ALÉM dela — 131..157 à esquerda, 842..867 à direita. A
  // tampa cortava 7px de um e 6px do outro, e o que sobrava era a tira do botão
  // sem a borda: acabamento sumido, e um pedaço de fundo entre o punho e a mão.
  //
  // Agora a tampa cai em 126/872, 5px depois do fim do galão. Passar disso não
  // pinta nada — a silhueta já acabou 20px antes.
  //
  // Meia-altura 70 no punho e 55 no cotovelo, não mais: em (290, 313) todas as
  // regiões de osso dão máscara zero, e vértice órfão cola no osso mais próximo.
  kPunhoL: { roupa: true, eixo: [[126, 383, 70, 70], [290, 385, 55, 55]] },
  kPunhoR: { roupa: true, eixo: [[872, 383, 70, 70], [708, 385, 55, 55]] },

  // A MANGA NÃO PODE TERMINAR ONDE A PELE TERMINA. É kArmL com a base recuada
  // de x=412 para x=430 — 18px a mais para dentro do tronco, e nada além disso.
  //
  // Com a manga recortada por kArmL, a tampa da cápsula caía em x=474,4, e ali
  // a pele nua do braço e a manga acabam no MESMO pixel. Medido: 83,69,34 numa
  // coluna de 1px atravessando o peito, dos dois lados (o outro em x=523). O
  // navegador recorta filho a filho, não o composto — pôr a manga DENTRO do
  // grupo do braço foi tentado primeiro e não mudou um pixel.
  //
  // Recuando a base, a borda da manga passa a cair sobre o casaco do TRONCO,
  // que é escuro e opaco: a suavização mistura escuro com escuro e não sobra
  // nada. Os vértices ficam em (430, 322) e (430, 450), dentro da caixa de
  // bone_torso — o mesmo lugar onde os de kArmL já ficavam.
  //
  // O RAIO É O MESMO DO BRAÇO, e tem de continuar sendo. Com a manga mais
  // estreita que a faixa da pele, o braço nu passa a pintar além dela e volta a
  // aparecer por cima do casaco — 4869px² medidos quando kArmL cresceu para 76
  // e a manga ficou em 64. Por isso os dois saem da mesma constante.
  //
  // As duas levam o DECOTE junto. A tampa redonda da manga, com r=100 e base em
  // x=430, alcança x=530 — passa da linha média e cobre o pescoço inteiro. É por
  // isso que o decote não podia morar só em kCasaco.
  kMangaL: { roupa: true, teto: DECOTE, capsula: [[430, 386], [150, 384]], r: R_BRACO },
  kMangaR: { roupa: true, teto: DECOTE, capsula: [[568, 386], [848, 384]], r: R_BRACO },
};
const FAIXAS_CORPO = Object.keys(FAIXAS).filter((f) => !FAIXAS[f].roupa);
const PARTE_DA_FAIXA = { kHandL: 'handL', kArmL: 'armL', kTorso: 'torso', kArmR: 'armR', kHandR: 'handR' };
// para decidir QUAIS paths entram na faixa basta a caixa envolvente dela: uma
// cópia a mais é inofensiva (mesma geometria, mesmo pixel), cobertura de menos
// não é.
const cruza = (b, f) => { const r = envolve(f);
  return b[0] < r[2] && b[2] > r[0] && b[1] < r[3] && b[3] > r[1]; };

// ---- onde cada peça de roupa pode ir -------------------------------------
// hospedeiro = o grupo de corpo logo abaixo dela na pilha; faixa = a extensão
// da peça naquele lugar. `legL`/`legR` sem faixa é o caso da cueca, que é
// pequena e cabe inteira na perna — quem precisa de extensão declara uma.
//
// A CALÇA É HOSPEDADA NO TRONCO, NÃO NA PERNA, e isso é ordem de vestir contra
// ordem de profundidade.
//
// Z_GROUPS pinta as pernas ANTES do tronco (é o que põe a barriga na frente da
// coxa). A cueca vive no tronco. Hospedando a calça na perna, ela era pintada
// antes da cueca, e no palco aparecia uma faixa cinza de cueca por cima da
// calça, na cintura — só no palco, porque no arquivo parado a ordem é outra.
//
// Roupa se veste de dentro para fora, e a ordem tem de valer entre PEÇAS, não
// entre membros. Então tudo que veste o meio do corpo — cueca, calça, barra do
// casaco — fica na mesma fatia de profundidade, logo depois do tronco nu, na
// ordem em que as peças entram na linha de comando. Braço e mão continuam com
// as suas, que são fatias independentes.
const DESTINOS = {
  kTorso:  { hospede: 'skin_torso',      faixa: 'kTorso',  onde: 'quadril' },
  kCinta:  { hospede: 'skin_torso',      faixa: 'kCinta',  onde: 'cintura' },
  kCalcaL: { hospede: 'skin_torso',      faixa: 'kCalcaL', onde: 'perna esq.' },
  kCalcaR: { hospede: 'skin_torso',      faixa: 'kCalcaR', onde: 'perna dir.' },
  kCasaco: { hospede: 'skin_torso',      faixa: 'kCasaco', onde: 'tronco' },
  kMangaL: { hospede: 'skin_armL',       faixa: 'kMangaL', onde: 'manga esq.' },
  kMangaR: { hospede: 'skin_armR',       faixa: 'kMangaR', onde: 'manga dir.' },
  kArmL:   { hospede: 'skin_armL',       faixa: 'kArmL',   onde: 'braço esq.' },
  kArmR:   { hospede: 'skin_armR',       faixa: 'kArmR',   onde: 'braço dir.' },
  kPunhoL: { hospede: 'slot_handL_open', faixa: 'kPunhoL', onde: 'punho esq.' },
  kPunhoR: { hospede: 'slot_handR_open', faixa: 'kPunhoR', onde: 'punho dir.' },
  kHandL:  { hospede: 'slot_handL_open', faixa: 'kHandL',  onde: 'mão esq.' },
  kHandR:  { hospede: 'slot_handR_open', faixa: 'kHandR',  onde: 'mão dir.' },
  legL:    { hospede: 'skin_legL',       faixa: null,      onde: 'perna esq.' },
  legR:    { hospede: 'skin_legR',       faixa: null,      onde: 'perna dir.' },
};
// dentro de uma mesma fatia, a ordem é a das peças na linha de comando; dentro
// de uma peça, a ordem desta tabela
const ORDEM_DESTINO = Object.keys(DESTINOS);
const NOME_DA_PECA = { cueca: 'Cueca', casaco: 'Casaco', calca: 'Calça' };

// ---- o que é malha e o que é arte própria --------------------------------
// Cabeça, cauda e pernas têm contorno próprio: nada a repartir, nada a
// recortar. O resto compartilha o contorno #0 e vive nas faixas.
// O EXPORTADOR EMITIU A ARTE AGRUPADA POR PARTE, e isso vale mais que caixa
// envolvente. Caixa sozinha erra feio aqui: #63 fica em [961,334,977,338] —
// um detalhe da MÃO DIREITA — e passava no teste da cabeça só porque termina
// acima de y=346. Sete paths de ombro e mão iam parar na cabeça, e como no
// estúdio o braço pinta depois da cabeça, o contorno do ombro sumia.
//
// As faixas abaixo saíram da ordem do arquivo do artista, conferidas uma a
// uma contra a caixa de cada path.
//
// E A FAIXA DA CAUDA ACABA EM #127, NÃO EM #128. O path #128 fica na ordem do
// arquivo junto com a cauda e desenha OUTRA COISA: a prega do glúteo e o
// contorno da perna direita, de (627,711) descendo até (641,811), mais a lasca
// horizontal que vai até x=574. Pintado de cor e girado a −45°, ele sai junto
// com a cauda e deixa a perna sem borda — o defeito aparece assim que a cauda
// se afasta do corpo, e em repouso é invisível porque ele cai exatamente sobre
// a linha que deveria estar ali.
//
// Ordem de arquivo não é dono. A caixa dele é [574,649,647,816], e a mesma regra
// das pernas (x da direita > 510) o manda para legR — que pinta DEPOIS da cauda,
// que é onde o contorno da perna tem de estar.
const RANGO = [[0, 0, 'contorno'], [1, 19, 'tronco'], [20, 67, 'membros'],
               [68, 123, 'cabeca'], [124, 127, 'cauda'], [128, 163, 'pernas']];
const rango = (p) => (RANGO.find(([a, z]) => p.i >= a && p.i <= z) || [])[2];

const proprio = (p) => {
  const r = rango(p);
  if (r === 'cabeca') return 'cabeca';
  if (r === 'cauda') return 'cauda';
  if (r === 'pernas') return p.b[2] <= 510 ? 'legL' : 'legR';
  return null;
};
const doProprio = { cabeca: [], cauda: [], legL: [], legR: [] };
const daFaixa = { kHandL: [], kArmL: [], kTorso: [], kArmR: [], kHandR: [] };
// roupa não passa por `proprio`: ela é malha e vive nas faixas, mas em grupo
// separado. Três peças da cueca ([533,618,628,738] e vizinhas) passavam no
// teste da perna, que só olha a caixa, e indo para a perna pintavam por último
// — as pernas são o último grupo — cobrindo a cauda na altura do quadril.
// 1100 dos 1760 pixels de diferença que sobravam eram isso. Com a roupa em
// arquivo próprio o engano deixou de ser possível.
//
// AS PERNAS NÃO TÊM FAIXA DE CORPO, e é daí que veio a mudança grande. O corpo
// nu traz perna como arte PRÓPRIA (não reparte contorno com ninguém), então não
// existe kLegL/kLegR para recortar. Peça pequena como a cueca cabe inteira ali
// e vai sem recorte; a calça, cuja silhueta é o corpo inteiro, precisa dizer
// onde termina — e diz, em `data-em`, apontando para a própria faixa.
const daRoupa = {};
for (const nome of PECAS) daRoupa[nome] = {};

const naFaixa = (p, onde) => {
  const bandas = FAIXAS_CORPO.filter((f) => cruza(p.b, FAIXAS[f]));
  if (!bandas.length) throw new Error(`path #${p.i} não toca faixa nenhuma: [${p.b}] ${p.f}`);
  for (const f of bandas) onde[f].push({ p, faixa: f, recorta: bandas.length > 1 });
  return bandas.length;
};
for (const p of paths) {
  const k = proprio(p);
  if (k) { doProprio[k].push(p); continue; }
  naFaixa(p, daFaixa);
}
// destino de uma peça: o que ela declara, ou — quando não declara nada — a
// mesma regra de caixa envolvente que sempre valeu para a cueca
const destinosDe = (p) => {
  if (p.em) return p.em;
  const bandas = FAIXAS_CORPO.filter((f) => cruza(p.b, FAIXAS[f]));
  return bandas.length ? bandas : [p.b[2] <= 510 ? 'legL' : 'legR'];
};
for (const nome of PECAS) for (const p of roupaPaths[nome]) {
  p.b = caixa(p.at); p.f = cor(p.at);
  for (const d of destinosDe(p)) {
    if (!DESTINOS[d]) throw new Error(`roupas/${nome}.svg path #${p.i} pede destino que não existe: ${d}`);
    (daRoupa[nome][d] ||= []).push({ p, faixa: DESTINOS[d].faixa, destino: d });
  }
}

// ---- ossos ---------------------------------------------------------------
// Conferidos contra base-medir.mjs: ombro 376 (o rig usa 378), cotovelo 260
// (256), pulso 150 (150), eixo do braço y 386, pescoço em x=496 (497). O que
// A CAUDA FOI MEDIDA, e o pivô mudou por causa disso. No rig vestido a raiz da
// cauda fica ESCONDIDA atrás do quadril (8852px² de sobreposição), então o
// pivô podia ficar solto lá dentro. No corpo nu ela não se sobrepõe ao tronco:
// encosta. A região de contato — pontos da cauda a menos de 4px do corpo — é
// [576,638,630,734], centro (614,694). O pivô estava em (615,740), 46px abaixo
// disso e já fora do contato, e girar a cauda abria uma fresta branca entre
// ela e o quadril. Com o centro medido a fresta encolhe, mas NÃO fecha, e
// nenhum pivô fecha: a raiz da cauda do corpo nu não está enterrada no
// quadril como no rig vestido (lá são 8852px² de sobreposição, aqui 1132),
// então qualquer giro descola. Fechar de vez é arte — a cauda precisa nascer
// dentro do corpo.
const OSSOS = {
  bone_head: { pivot: '497,336', tip: '497,120', nome: 'Cabeça' },
  bone_tail: { pivot: '614,694', tip: '860,530', nome: 'Cauda' },
  // As mãos alternativas (pata e punho) são PEÇA RÍGIDA vinda do bit-rig, e
  // moram num <g id="bone_hand*"> com o mesmo pivô que lá — é o que põe a arte
  // importada no mesmo espaço. A mão PADRÃO continua sendo malha: só as
  // alternativas são rígidas.
  bone_handL: { pivot: '150,383', tip: '45,383', nome: 'Mão esq. (alternativas)' },
  bone_handR: { pivot: '848,383', tip: '953,383', nome: 'Mão dir. (alternativas)' },
};

// ---- monta ---------------------------------------------------------------
const defs = [];
const emDefs = (at, id) => { defs.push(`  <path id="${id}" ${at}/>`); return id; };

defs.push('  <!-- faixas de recorte: repartem a arte que braços, mãos e tronco',
          '       COMPARTILHAM. Vizinhas se sobrepõem para que nenhuma junta abra',
          '       fresta quando o membro gira, e a borda é amostrada ponto a ponto',
          '       para acompanhar a deformação em vez de cortá-la em reta.',
          '       As kCasaco/kCalca* não repartem nada: são a extensão de uma peça',
          '       de roupa — onde ela começa e onde termina. -->');
// só entram as faixas que alguém usa: sem casaco no comando, kCasaco em defs
// seria geometria morta deformada a cada quadro
const usadas = new Set([...FAIXAS_CORPO,
  ...PECAS.flatMap((n) => Object.keys(daRoupa[n]).map((d) => DESTINOS[d].faixa).filter(Boolean))]);
for (const k of Object.keys(FAIXAS)) if (usadas.has(k))
  defs.push(`  <clipPath id="${k}"><path id="c_${k}" d="${contorno(FAIXAS[k])}"/></clipPath>`);

// cada path de malha vira um id por faixa que ele toca
//
// O RECORTE VAI NO GRUPO, NÃO NO <use>, E ISSO É COSTURA A MENOS
//
// Recortando cada <use> em separado, o antialias da borda é aplicado uma vez
// por cópia. No arco da cápsula o grupo do braço repinta p0 (amarelo médio)
// sobre o pelo claro que o tronco já tinha pintado, e a cópia clara do próprio
// braço para no MESMO arco: o amarelo vaza meio pixel além do creme e sobra
// uma linha. Medido contra a arte plana: 1239 px de diferença em repouso,
// desenhando um arco visível no peito.
//
// No grupo, o recorte é aplicado uma vez sobre o resultado composto: dentro
// dele o creme cobre o amarelo exatamente, e só a silhueta do grupo é suavizada.
// É como o bit-rig.svg sempre fez. Vale porque a regra da cópia-por-faixa já
// garante que path nenhum é cortado ao meio — quem cruza fronteira tem cópia
// nos dois lados.
//
// E CADA CÓPIA DIZ DE QUEM ELA É. O recorte esconde o que não é da faixa, mas
// não APAGA: a cópia continua carregando o corpo inteiro, e a faixa é deformada
// junto com o osso. Ao girar o braço ela viaja por cima do tronco e vira uma
// janela que repinta o vizinho — a "bola invisível" em volta dos braços, que
// mudava a cor do casaco por baixo. SKIN_REL colapsa, na carga, tudo que cai
// fora da própria faixa (ver skin.js); tools/rigcheck/carona.mjs mede o que
// sobrou.
const DE_QUEM = {};
const idDe = (p, faixa, parte) => `p${p.i}_` + (faixa ? PARTE_DA_FAIXA[faixa] : parte);
const usos = (lista, parte) => lista.map(({ p, faixa }) => {
  const id = emDefs(p.at, idDe(p, faixa, parte));
  if (faixa) DE_QUEM[id] = 'c_' + faixa;
  return `  <use href="#${id}"/>`;
});

const corpoDefs = {};
for (const f of Object.keys(daFaixa)) corpoDefs[f] = usos(daFaixa[f]);
// A ROUPA TEM ESPAÇO DE NOMES PRÓPRIO, e não é preciosismo. O casaco vem do
// bit-rig.svg, onde a silhueta se chama p0_torso — exatamente o nome do
// contorno do corpo nu. Sem o prefixo da peça, um sobrescreveria o outro em
// defs e o corpo sairia preto sem erro nenhum.
const roupaDefs = {};
for (const nome of PECAS) { roupaDefs[nome] = {};
  for (const d in daRoupa[nome]) roupaDefs[nome][d] = daRoupa[nome][d]
    .map(({ p, faixa }) => { const id = emDefs(p.at, `${nome}_p${p.i}_${d}`);
      if (faixa) DE_QUEM[id] = 'c_' + faixa;
      return `  <use href="#${id}"/>`; }); }

// Arte própria: o maior path vira o contorno da peça.
//
// Onde o resto vai depende de QUEM move a peça, e a diferença custa caro:
// skin.js só reescreve `defs path[id]`. Cabeça e cauda vivem dentro de um
// <g id="bone_*"> que já aplica o transform, então o detalhe delas pode
// ficar inline — o grupo o carrega junto. As pernas são MALHA: o grupo não
// tem transform nenhum e quem as move é o campo de pesos, path a path. Um
// detalhe inline ali ficaria parado enquanto o contorno dobra.
// ---- os slots trocáveis do rosto ----------------------------------------
//
// O corpo nu veio com UM rosto: dois olhos abertos, um nariz, uma boca. As
// alternativas (olho fechado, 4 sobrancelhas, 5 bocas, estrelinhas) existem
// desde sempre no bit-rig.svg, e o estúdio já sabe acendê-las — applyExpr()
// chama setSlot('slot_mouth_smile', ...) e afins. Faltava o alvo.
//
// A ARTE DO ARTISTA FICA; SÓ A ALTERNATIVA VEM DE FORA
//
// Dava para trazer o rosto inteiro do rig e ter tudo funcionando de graça. Não
// é o mesmo desenho: nenhum dos 56 paths da cabeça do corpo nu tem `d` igual a
// nenhum do bit-rig — foi reexportado. Então o olho aberto, a boca neutra e o
// nariz são os do arquivo novo, embrulhados nos ids que o estúdio procura, e
// só o que o corpo nu NÃO tem é importado.
//
// Encaixa porque os dois estão no mesmo espaço de coordenadas, e a medição
// confirma: olho esq. do rig em [391,177,457,259], do corpo nu em
// [398,171,461,252]; boca neutra em [451,285,533,305] contra [456,287,528,297].
const RIG = acharArte(opt('slots', 'bit-rig.svg'));   // de onde vêm os slots importados
const rig = await readFile(RIG, 'utf8');

// tira a subárvore <g id="X">…</g> contando os <g> aninhados: o olho aberto
// contém o delineado e o olho simples, e regex não fecha par aninhado
const subarvore = (fonte, id) => {
  const i = fonte.indexOf(`<g id="${id}"`);
  if (i < 0) throw new Error(`slot ausente em ${RIG}: ${id}`);
  let n = 0, j = i;
  for (const m of fonte.slice(i).matchAll(/<g\b|<\/g>/g)) {
    n += m[0] === '</g>' ? -1 : 1;
    if (n === 0) { j = i + m.index + 4; break; }
  }
  return fonte.slice(i, j);
};
// as vindas de fora nascem apagadas: quem acende é applyExpr()
const importa = (id) => subarvore(rig, id).replace(/style="[^"]*"/, 'style="display:none"');

// Anexos do rosto do corpo nu, medidos nos paths da cabeça (índices 68..123 da
// arte plana). O delineado de cada olho é o path escuro que dá a forma; tudo
// que couber dentro da caixa dele (com 6px de folga) é branco, brilho ou canto
// do mesmo olho e viaja junto quando o olho fecha.
const ANEXO = {
  slot_eyeL_liner: [398, 171, 461, 252],
  slot_eyeR_liner: [517, 163, 582, 248],
  slot_mouth_neutral: [456, 287, 528, 297],
};
const dentro = (b, c) => b[0] >= c[0] - 6 && b[1] >= c[1] - 6 && b[2] <= c[2] + 6 && b[3] <= c[3] + 6;

const proprios = {};
const area = (p) => (p.b[2] - p.b[0]) * (p.b[3] - p.b[1]);
for (const [k, id, rigido] of [['cabeca', 'p0_head', true], ['cauda', 'p0_tail', true],
                               ['legL', 'p0_legL', false], ['legR', 'p0_legR', false]]) {
  const maior = doProprio[k].reduce((a, b) => (area(a) > area(b) ? a : b));
  const resto = doProprio[k].filter((p) => p !== maior);
  proprios[k] = { id: emDefs(maior.at, id), rigido,
    resto: rigido ? resto : resto.map((p) => emDefs(p.at, `p${p.i}_${k}`)) };
}

for (const k of ['legL', 'legR'])
  corpoDefs[k] = [proprios[k].id, ...proprios[k].resto].map((id) => `<use href="#${id}"/>`);

// O RECORTE DE UM GRUPO DEVERIA VALER SOBRE O COMPOSTO DELE, e o navegador
// pega um atalho quando o grupo não tem camada própria: recorta filho a filho.
// A diferença aparece na borda. Dentro da faixa do braço a arte é pintada duas
// vezes (amarelo do contorno, depois o creme do pelo por cima); recortando cada
// um em separado com o mesmo alfa `a`, sobra `a·(1-a)` de amarelo no pixel da
// borda. Era o arco fino que atravessava o peito na linha x=522 — a tampa da
// cápsula do braço direito —, e o mesmo do outro lado.
//
// `opacity:0.999` força a camada. É invisível a olho (1/1000 de transparência)
// e é o gatilho mais barato que existe: `isolation:isolate` foi TENTADO e não
// mudou um pixel, porque cria contexto de empilhamento sem exigir buffer.
//
// Medido contra a arte plana do artista, no rig sem roupa: 1176 px de diferença
// caem para 888, e o delta máximo de 116 para 86.
const CAMADA = 'opacity:0.999';
const g = (attrs, filhos) => [
  `<g ${attrs.includes('clip-path=') ? `${attrs} style="${CAMADA}"` : attrs}>`,
  ...filhos.map((l) => '  ' + l), '</g>'];
const inline = (p) => `<path ${p.at}/>`;

// ---- a roupa, camada por camada ------------------------------------------
// Um grupo de topo por (peça, destino), logo depois do grupo de corpo que ele
// veste. A ordem entre peças é a da linha de comando — cueca antes de casaco
// põe a cueca por baixo, que é o que se espera de roupa de baixo.
//
// `data-roupa` é o que o estúdio usa para acender e apagar a peça inteira: ela
// tem mais de um grupo (o casaco tem cinco), e o botão precisa achar todos.
const GRUPOS_ROUPA = [];
for (const nome of PECAS) for (const d of ORDEM_DESTINO) {
  if (!roupaDefs[nome]?.[d]?.length) continue;
  const alvo = DESTINOS[d];
  GRUPOS_ROUPA.push({ nome, destino: d, id: `roupa_${nome}_${d}`, hospede: alvo.hospede,
    faixa: alvo.faixa, usos: roupaDefs[nome][d],
    linhas: g(`id="roupa_${nome}_${d}" class="skin" data-roupa="${nome}"`
      + (alvo.faixa ? ` clip-path="url(#${alvo.faixa})"` : '')
      + ` data-name="${NOME_DA_PECA[nome] || nome}: ${alvo.onde}"`,
      roupaDefs[nome][d].map((l) => l.trim())) });
}
// o que vem logo acima de um grupo de corpo
const veste = (h) => GRUPOS_ROUPA.filter((r) => r.hospede === h).flatMap((r) => r.linhas);

// ---- o rosto, peça a peça ------------------------------------------------
// Reparte os 55 paths do rosto entre os slots e o que fica fixo (nariz, pelo,
// orelhas). Nada é descartado: o que não é olho nem boca continua inline, na
// mesma ordem em que o artista o entregou.
const anexos = {};
for (const k of Object.keys(ANEXO)) anexos[k] = [];
const fixos = [];
for (const p of proprios.cabeca.resto) {
  const k = Object.keys(ANEXO).find((n) => dentro(p.b, ANEXO[n]));
  (k ? anexos[k] : fixos).push(p);
}
for (const [k, cx] of Object.entries(ANEXO))
  if (!anexos[k].length) throw new Error(`nenhum path do rosto caiu em ${k} [${cx}] — a arte mudou?`);

// O olho "simples" das expressões com sobrancelha: uma bola escura no lugar do
// delineado. É a única peça do rosto que não existe em nenhum dos dois
// arquivos como arte — no rig é um <ellipse> escrito à mão.
//
// A POSIÇÃO É RELATIVA À CAIXA DO OLHO, não o centro dela. O rig põe a bola em
// (425,232) r=29 dentro de um olho [391,177,457,259]: 51% da largura, 67% da
// ALTURA — bem abaixo do centro, porque é onde fica a pupila e não o meio do
// desenho. Centrando na caixa a bola subia ~20px, a sobrancelha importada
// cruzava o branco do olho e "bravo" ficava com cara de espanto.
const REL = { x: 0.511, y: 0.665, r: 0.437 };   // medido nos dois olhos do bit-rig
const bola = (cai, cor) => {
  const [x0, y0, x1, y1] = cai, w = x1 - x0, h = y1 - y0;
  return `<ellipse cx="${(x0 + REL.x * w).toFixed(1)}" cy="${(y0 + REL.y * h).toFixed(1)}"`
       + ` rx="${(REL.r * w).toFixed(1)}" ry="${(REL.r * w).toFixed(1)}" fill="${cor}"/>`;
};
// O delineado e a bola ficam DENTRO do olho aberto, como no bit-rig: fechar o
// olho leva os dois junto, e applyExpr só troca um pelo outro quando a
// expressão tem sobrancelha própria (então o olho vira bola e a sobrancelha
// importada aparece por cima).
const olho = (lado) => {
  const cai = ANEXO[`slot_eye${lado}_liner`];
  const peças = anexos[`slot_eye${lado}_liner`];
  // o delineado é o path que DEU a caixa; o resto é branco, brilho e canto
  const linerI = peças.findIndex((p) => p.b.every((v, i) => v === cai[i]));
  if (linerI < 0) throw new Error(`não achei o delineado do olho ${lado} em [${cai}]`);
  // O DELINEADO LEVA A SOMBRA DA PÁLPEBRA JUNTO, e o corte é por TRECHO
  // CONTÍGUO, não por cor.
  //
  // A sombra é recortada contra a borda escura do olho: sem o delineado ela
  // fica boiando acima da bola e a sobrancelha importada passa por cima dela
  // em vez de acima do olho — era o que fazia "bravo" ler como espanto.
  //
  // Mas juntar por cor tira os paths de onde estavam: no olho direito o preto
  // #115 passou a pintar depois do cinza #116 em vez de antes, e o cinza sumiu
  // (109 px de diferença contra a arte plana, medidos). Agrupar um trecho
  // CONTÍGUO é transparente para a ordem de pintura — o grupo pinta exatamente
  // onde os filhos pintavam.
  const PALPEBRA = ['#D9CDC4', '#82807F'];
  let fim = linerI;
  peças.forEach((p, i) => { if (PALPEBRA.includes(p.f) && i > fim) fim = i; });
  const nome = lado === 'L' ? 'esq' : 'dir';
  return g(`id="slot_eye${lado}_open" class="slot" data-name="Olho ${nome}. aberto"`, [
    ...peças.slice(0, linerI).map(inline),        // o que o artista pôs antes do delineado
    ...g(`id="slot_eye${lado}_liner" class="slot" data-name="Delineado ${nome}."`,
        peças.slice(linerI, fim + 1).map(inline)),
    ...g(`id="slot_eye${lado}_plain" class="slot" style="display:none" data-name="Olho ${nome}. simples"`,
        [bola(cai, peças[linerI].f === '(preto)' ? '#000' : peças[linerI].f)]),
    ...peças.slice(fim + 1).map(inline),
  ]);
};

// ---- as três mãos --------------------------------------------------------
//
// A MÃO PADRÃO CONTINUA SENDO MALHA, e isso não é detalhe: no bit-rig a mão é
// peça rígida, e o pulso ESTALA em vez de dobrar. Aqui ela faz parte do
// contorno e a faixa kHand* é que a separa — o ganho do passo 4, que não vale
// a pena desfazer para ganhar duas alternativas.
//
// Então só as ALTERNATIVAS são rígidas: pata e punho vêm do bit-rig e moram
// num <g id="bone_hand*"> com o mesmo pivô de lá, que é o que põe a arte
// importada no mesmo espaço sem transform de ajuste.
//
// applyHands() apaga slot_hand*_open e acende a escolhida. Por isso o grupo de
// MALHA se chama slot_handL_open e não skin_handL: um id só, e é o que o
// estúdio procura. Quem diz que ele é malha passou a ser SKIN_GROUPS, não o
// prefixo do nome (ver editor-tela.js e exportar.js).
//
// A ARTE DA PATA E DO PUNHO FOI DESENHADA CONTRA UMA MANGA, e no corpo nu isso
// aparece. Ela não tem contorno preto próprio: no bit-rig quem esconde a junta
// é o punho da manga (p90/p91), peça escura por cima do pulso. Sem manga, a
// borda direita da pata encosta no antebraço nu num corte vertical reto, e ela
// é ~17px mais alta que o antebraço, então sobra degrau em cima e embaixo.
// A mão PADRÃO (malha) não tem nada disso — o contorno é contínuo. Pata e
// punho ficam usáveis, mas pedem arte própria do corpo nu para fechar bem.
const maos = (lado) => {
  const k = 'kHand' + lado, o = OSSOS['bone_hand' + lado];
  const nome = lado === 'L' ? 'esq' : 'dir';
  return [
    ...g(`id="slot_hand${lado}_open" class="skin slot" clip-path="url(#${k})" data-name="Mão ${nome}. (malha)"`,
      [...g(`id="corpo_hand${lado}" data-name="Corpo: mão ${nome}."`, corpoDefs[k].map((l) => l.trim())),
       ]),
    // o punho da manga entra AQUI, entre a mão de malha e as mãos alternativas:
    // é onde ele fica no bit-rig, cobrindo a junta do pulso
    ...veste(`slot_hand${lado}_open`),
    ...g(`id="bone_hand${lado}" data-name="${o.nome}" data-pivot="${o.pivot}" data-world="1" data-tip="${o.tip}"`,
      [importa(`slot_hand${lado}_paw`), importa(`slot_hand${lado}_fist`)]),
  ];
};

const rosto = [
  ...fixos.map(inline),
  ...olho('L'), importa('slot_eyeL_closed'),
  ...olho('R'), importa('slot_eyeR_closed'),
  ...['angry', 'sad', 'conf', 'high'].map((b) => importa('slot_brows_' + b)),
  ...g('id="slot_mouth_neutral" class="slot" data-name="Boca neutra"',
     anexos.slot_mouth_neutral.map(inline)),
  ...['smile', 'frown', 'grit', 'o', 'conf'].map((m) => importa('slot_mouth_' + m)),
  importa('slot_stars'),
];

// ordem do arquivo = ordem original da arte (ver nota no cabeçalho)
const corpo = [
  ...g('id="skin_torso" class="skin" clip-path="url(#kTorso)" data-name="Tronco"',
    [...g('id="corpo_torso" data-name="Corpo: tronco"', corpoDefs.kTorso.map((l) => l.trim())),
     ]),
  ...veste('skin_torso'),
  ...g('id="skin_armL" class="skin" clip-path="url(#kArmL)" data-name="Braço esq."',
    [...g('id="corpo_armL" data-name="Corpo: braço esq."', corpoDefs.kArmL.map((l) => l.trim())),
     ]),
  ...veste('skin_armL'),
  ...maos('L'),
  ...g('id="skin_armR" class="skin" clip-path="url(#kArmR)" data-name="Braço dir."',
    [...g('id="corpo_armR" data-name="Corpo: braço dir."', corpoDefs.kArmR.map((l) => l.trim())),
     ]),
  ...veste('skin_armR'),
  ...maos('R'),
  ...g(`id="bone_head" data-name="${OSSOS.bone_head.nome}" data-pivot="${OSSOS.bone_head.pivot}" data-tip="${OSSOS.bone_head.tip}"`, [
    ...g('id="cab_base" data-name="Cabeça: base"', [`<use href="#${proprios.cabeca.id}"/>`]),
    ...g('id="rosto" data-name="Rosto (trocável)"', rosto),
  ]),
  ...g(`id="bone_tail" data-name="${OSSOS.bone_tail.nome}" data-pivot="${OSSOS.bone_tail.pivot}" data-tip="${OSSOS.bone_tail.tip}"`,
    [`<use href="#${proprios.cauda.id}"/>`, ...proprios.cauda.resto.map(inline)]),
  ...g('id="skin_legL" class="skin" data-name="Perna esq."',
    [...g('id="corpo_legL" data-name="Corpo: perna esq."', corpoDefs.legL),
     ]),
  ...veste('skin_legL'),
  ...g('id="skin_legR" class="skin" data-name="Perna dir."',
    [...g('id="corpo_legR" data-name="Corpo: perna dir."', corpoDefs.legR),
     ]),
  ...veste('skin_legR'),
];

const doc = [
  '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="998" height="1024" viewBox="0 0 998 1024">',
  '<defs id="__defs">',
  ...gradientes.map((x) => '  ' + x),
  ...defs,
  '</defs>',
  ...corpo,
  '</svg>',
].join('\n');

// ---- prova: nenhuma arte se perdeu, e cópia só onde a faixa exige --------
// Duas fontes, duas contas. Da arte plana, cada `d` tem de sair uma vez por
// faixa que ele toca. Dos slots importados do bit-rig, cada `d` uma vez só —
// e todos eles, senão uma expressão vira rosto sem boca em silêncio.
const esperado = {};
for (const p of paths) {
  const k = proprio(p);
  esperado[dDe(p.at)] = (esperado[dDe(p.at)] || 0) +
    (k ? 1 : FAIXAS_CORPO.filter((f) => cruza(p.b, FAIXAS[f])).length);
}
// a roupa segue a mesma conta, sobre os destinos que ela declara (ou os que a
// caixa envolvente escolheu, quando ela não declara nada)
for (const nome of PECAS) for (const p of roupaPaths[nome])
  esperado[dDe(p.at)] = (esperado[dDe(p.at)] || 0) + destinosDe(p).length;
const importados = [...rosto, ...maos('L'), ...maos('R')].join('\n');
for (const m of importados.matchAll(/<path([^>]*)\/>/g)) {
  const d = dDe(m[1]);
  if (!esperado[d]) esperado[d] = 1;               // veio de fora, aparece uma vez
}
const saiu = {};
for (const m of doc.matchAll(/<path([^>]*)\/>/g)) {
  if (/\sid="c_k/.test(m[1])) continue;            // faixa é silhueta, não desenho
  const d = dDe(m[1]); saiu[d] = (saiu[d] || 0) + 1;
}
for (const d in esperado) if (saiu[d] !== esperado[d])
  throw new Error(`arte com contagem errada (${saiu[d]} em vez de ${esperado[d]}): ${d.slice(0, 70)}`);
for (const d in saiu) if (!esperado[d]) throw new Error('arte que não existia: ' + d.slice(0, 70));

await writeFile(ARQ, doc);

// ---- o bloco de dados do corpo nu ---------------------------------------
// Derivado do SVG que acabou de ser escrito, não digitado à mão: SKIN_GROUPS
// tem de listar exatamente os <use> que existem, e lista escrita à mão
// envelhece calada. O que NÃO dá para derivar do desenho — raio de cápsula,
// ordem de profundidade — vem abaixo, com o número medido ao lado.
const grupoDados = (id, faixa, usos) =>
  `    {id:'${id}', clipId:${faixa ? `'c_${faixa}'` : 'null'}, useIds:[${usos.map((u) => `'${/href="#([^"]+)"/.exec(u)[1]}'`).join(',')}]}`;

const dados = `// bit/rig/dados-base.ts — o que muda do rig vestido para o corpo nu.
//
// Gerado por tools/rigcheck/base-montar.mjs junto com o bit-base.svg. Não
// editar à mão: SKIN_GROUPS tem de listar exatamente os <use> que existem no
// arquivo, e lista escrita à mão envelhece calada.
//
// Parte de \`dados\` e sobrescreve só o que o corpo nu muda. Ossos, poses,
// expressões e animações continuam valendo: a medição da silhueta confirmou
// que os pivôs do rig vestido estão certos (ombro 376 contra 378, cotovelo
// 260 contra 256, pulso 150 contra 150, pescoço x=496 contra 497).
import { dados } from './dados';
import type { DadosRig } from '../tipos';

const base: DadosRig = structuredClone({ ...dados });

  // AS CÁPSULAS ENCOLHERAM 2 A 3 VEZES, E É O PONTO DA MUDANÇA
  //
  // Os raios do rig vestido foram dimensionados pela ROUPA: a cápsula da
  // perna tinha r:150 porque a calça é larga, enquanto a perna mede ~50 de
  // raio. Osso influenciando três vezes o próprio membro é o que fazia o
  // movimento parecer mole — o que devia ser rígido se misturava com o
  // vizinho e a junta borrava em vez de dobrar.
  //
  // Agora coreR ≈ o raio medido (miolo rígido de verdade) e r ≈ 1,4x coreR
  // (a banda de mistura logo em volta). Medidas em base-medir.mjs.
  base.SKIN_REGION = {
    // meia-largura medida no peito: 107. A caixa segue o tronco, não o casaco.
    // A caixa cresceu do peito para o QUADRIL (x 368..630 em vez de 376..622,
    // topo 290 em vez de 296) porque a faixa de recorte do tronco precisa
    // caber INTEIRA aqui dentro: vértice fora de toda região cola no osso
    // mais próximo — ver a nota em base-montar.mjs. E o quadril do BIT é
    // mesmo mais largo que o peito: a arte vai a x=627 na altura y=700.
    bone_torso:     {box:[368,290,630,790], margin:22, r:150},
    // O BRAÇO PRECISA ALCANÇAR A TAMPA DO OMBRO, e o raio medido da carne (~40)
    // não alcança. O eixo do braço está em y=386; a arte do ombro — o brilho da
    // borda de cima (p38) e a sombra do encaixe do pescoço (p41, caixa de
    // repouso [604,315,650,331]) — fica de 46 a 71px acima dele. Com r=62 ela
    // caía fora da região do braço, a caixa do tronco a reivindicava com máscara
    // 1, e ela ficava PARADA enquanto o braço subia por baixo: um risco escuro
    // atravessado no ombro, e o brilho da borda com a base presa para trás.
    //
    // Alargar já tinha sido tentado e recusado (r:88/80 abria 48px² de arte que
    // nenhuma faixa revela em "braços cima"). Essa recusa valia ANTES do colapso
    // por faixa, que zerou a arte órfã — então a troca foi medida de novo:
    //
    //                      r=62  r=72  r=80  r=92
    //   rasgo (varredura)   293   241   243   237
    //   rasgo no ombro       40    35    41    36
    //   pele nas animações   45    36    36    36
    //   arte órfã             9     9     9     9
    //   vão fechado        3924  4041     —     —
    //
    // 72 é o melhor no ombro, que é o defeito, e leva junto rasgo e pele. Custa
    // 117px² de vão fechado, todo ele nas poses de braço levantado, que já eram
    // as piores. Alargar mais não paga: 80 piora o ombro de volta.
    bone_armL:      {r:72, coreR:52, t0:-0.12, t1:1.20, narrow:0.4, lim:[110,290,400,486], limM:14},
    bone_armR:      {r:72, coreR:52, t0:-0.12, t1:1.20, narrow:0.4, lim:[598,290,888,486], limM:14},
    // antebraço: raio medido ~36 (era r:76 coreR:54)
    bone_armL_fore: {r:56, coreR:40, t0:-0.20, t1:1.05, narrow:0.8, lim:[130,290,410,486], limM:14},
    bone_armR_fore: {r:56, coreR:40, t0:-0.20, t1:1.05, narrow:0.8, lim:[588,290,868,486], limM:14},
    // mão: raio medido ~55 (era r:113 coreR:75)
    bone_handL:     {r:80, coreR:58, t0:-0.25, t1:1.60, narrow:0.50},
    bone_handR:     {r:80, coreR:58, t0:-0.25, t1:1.60, narrow:0.50},
    // Perna: a CARNE mede ~50 de raio, mas a região não pode parar na carne.
    // Com r:70 na canela a borda da cápsula passava DENTRO da arte — o ponto
    // (358,790), um tufo de pelo do joelho, fica a 69,8px do osso, e o vizinho
    // dele a 25px estava a 50. Um com peso 1, o outro com peso 0,01: 44px de
    // deslocamento a mais que o vizinho ao dobrar o joelho, que é rasgo
    // (varredura.mjs --rig base). O raio agora cobre o pelo; quem impede a
    // perna de invadir a vizinha é o limite lateral na linha média, não o raio.
    bone_legL:      {r:100, coreR:70, t0:-0.16, t1:1.18, narrow:0.75, lim:[300,600,499,1024], limM:14},
    bone_legR:      {r:100, coreR:70, t0:-0.16, t1:1.18, narrow:0.75, lim:[499,600,700,1024], limM:14},
    bone_legL_shin: {r:96,  coreR:66, t0:-0.18, t1:1.30, narrow:0.9,  lim:[300,600,499,1024], limM:14},
    bone_legR_shin: {r:96,  coreR:66, t0:-0.18, t1:1.30, narrow:0.9,  lim:[499,600,700,1024], limM:14},
    // pé: raio medido ~60 no calcanhar
    bone_footL:     {r:84, coreR:60, t0:-0.35, t1:1.50, narrow:0.50},
    bone_footR:     {r:84, coreR:60, t0:-0.35, t1:1.50, narrow:0.50},
    // a cabeça é grande de verdade: as orelhas vão de x=262 a x=706
    bone_head:      {r:240, coreR:170, t0:-0.20, t1:1.66, narrow:0.45},
  };

  // Vínculo VAZIO só na cabeça e na cauda: cada uma vive dentro do
  // <g id="bone_*"> que já aplica o transform, e skinar aplicaria o mesmo
  // giro duas vezes. Todo o resto usa o campo de pesos global.
  //
  // A diferença para o rig vestido: MÃO E PÉ agora são malha, não peça
  // rígida. No arquivo antigo a mão era arte separada; aqui ela faz parte do
  // contorno #0 e a separação vem da faixa de recorte. O ganho é o pulso e o
  // tornozelo DOBRAREM em vez de estalarem.
  base.SKIN_BIND = { p0_head: [], p0_tail: [] };

  // CADA CÓPIA SÓ DESENHA O QUE É DELA. Sem isto, a faixa viaja com o osso e
  // revela ali o CONTORNO DO CORPO INTEIRO — porque p0 é um path só, copiado
  // por faixa, e a cópia do braço continua tendo peito, barriga e perna dentro.
  //
  // No corpo nu isso passava despercebido no peito: pele por cima de pele, mesma
  // cor. Vestido, não passa — o braço pinta DEPOIS do casaco, e ao cruzá-lo a
  // cápsula de raio 100 estampava uma bola de cor errada sobre o moletom. Era o
  // mesmo defeito das mãos em "Pensativo", só que de um membro que não se pode
  // colapsar por osso.
  //
  // A REGRA É A FAIXA, NÃO O OSSO, e essa é a mudança. Colapsar pelas regiões de
  // osso funcionava para a mão e abria buraco BRANCO nas duas axilas quando se
  // tentava no braço: a arte do ombro pertence ao TRONCO, e colapsá-la na cópia
  // do braço tirava o único desenho que havia ali.
  //
  // A faixa não tem esse problema porque ela já é a resposta certa: o que a
  // cópia deve desenhar é exatamente o que o recorte deixa passar. O ombro está
  // DENTRO de kArmR (a cápsula nasce em x=586, dentro do tronco), então ele
  // fica; o peito está fora, então ele some. E colapsar não pode tirar nada que
  // se via, porque só some o que o recorte já escondia — mais a folga de 16px
  // que skin.js guarda de propósito, e a vizinhança de todo ponto de dentro.
  //
  // Vale para a roupa pelo mesmo motivo e com mais razão: a silhueta do casaco
  // é o corpo inteiro, e a faixa da manga carregava o moletom todo junto.
  base.SKIN_REL = {
${Object.entries(DE_QUEM).map(([id, f]) => `    ${id}: '${f}',`).join('\n')}
  };

  // Cada peça de roupa é um grupo de malha COMO OUTRO QUALQUER: id, faixa
  // própria, lista de <use>. É o que faz a máscara certa sair na exportação
  // Lottie — grupo aninhado não tem como levar recorte próprio para lá.
  base.SKIN_GROUPS = [
${[['skin_legL', null, corpoDefs.legL],
   ['skin_legR', null, corpoDefs.legR],
   ['skin_torso', 'kTorso', corpoDefs.kTorso],
   ['skin_armL', 'kArmL', corpoDefs.kArmL], ['slot_handL_open', 'kHandL', corpoDefs.kHandL],
   ['skin_armR', 'kArmR', corpoDefs.kArmR], ['slot_handR_open', 'kHandR', corpoDefs.kHandR],
   ...GRUPOS_ROUPA.map((r) => [r.id, r.faixa, r.usos])]
  .map(([id, f, u]) => grupoDados(id, f, u)).join(',\n')} ];

  // Ordem de profundidade. Mudou do rig vestido porque a mão deixou de ser
  // peça rígida e virou faixa: ela viaja junto com o braço.
  //
  // Cada peça de roupa entra logo DEPOIS da parte que ela veste, na mesma
  // entrada: a fatia inteira sobe e desce junta quando o braço vai para trás,
  // e a manga não fica para trás do braço.
  base.Z_GROUPS = ${JSON.stringify([['bone_tail'], ['skin_legL'], ['skin_legR'], ['skin_torso'],
    ['bone_head'], ['skin_armL', 'slot_handL_open', 'bone_handL'],
    ['skin_armR', 'slot_handR_open', 'bone_handR']]
    .map((fatia) => fatia.flatMap((id) => [id,
      ...GRUPOS_ROUPA.filter((r) => r.hospede === id).map((r) => r.id)]))
  ).replace(/","/g, "','").replace(/\["/g, "['").replace(/"\]/g, "']")};
  base.Z_KEY = { bone_armL: 5, bone_armR: 6 };

  base.EDLBL = { __defs: 'Geometria base (defs)' };
export const dadosBase = base;
`;
// O corpo era escrito indentado porque vivia dentro de um IIFE. O módulo não
// tem esse invólucro, então a indentação inteira volta dois espaços — de uma
// vez, aqui, em vez de espalhada por trinta template literals lá em cima.
await writeFile(ARQ_DADOS, dados.replace(/^ {2}/gm, ''));
const copiados = paths.filter((p) => !proprio(p) && FAIXAS_CORPO.filter((f) => cruza(p.b, FAIXAS[f])).length > 1);
console.log(`${ARQ}: ${cru.length} -> ${doc.length} bytes, ${doc.split('\n').length} linhas`);
console.log(`  arte própria: cabeça ${doProprio.cabeca.length}, cauda ${doProprio.cauda.length}, pernas ${doProprio.legL.length}+${doProprio.legR.length}`);
console.log(`  na malha: ${paths.length - Object.values(doProprio).reduce((a, l) => a + l.length, 0)} paths`);
for (const f of FAIXAS_CORPO) console.log(`    ${f.padEnd(7)} ${String(daFaixa[f].length).padStart(3)} usos`);
for (const nome of PECAS) {
  const por = Object.entries(daRoupa[nome]).filter(([, l]) => l.length)
    .map(([f, l]) => `${f} ${l.length}`).join(', ');
  console.log(`  roupa ${nome}: ${roupaPaths[nome].length} paths -> ${por}`);
}
console.log(`  ${copiados.length} paths cruzam fronteira e ganharam cópia recortada em cada faixa`);
console.log('  conferido: toda arte do original aparece, com a contagem que a faixa exige');
