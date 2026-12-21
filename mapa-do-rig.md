# Mapeamento do rig do BIT (bit-rig.svg)

`public/bit-rig.svg` tem 148 paths e é a fundação: dele saem as poses, as
animações e o Lottie exportado. O estúdio busca este arquivo pela rede, nunca uma
cópia interna — mexer no SVG muda tudo o que vem depois.

## Como o arquivo está organizado

A hierarquia é a unidade de troca: cada coisa que se pretende substituir
(rosto, cabeça, roupa) é um grupo com `id` e `data-name`. O `data-name` é o
nome legível, e é ele que o painel de camadas do estúdio mostra — o estúdio não
guarda tabela de nomes própria, para não existirem duas verdades.

```
defs                          geometria base (todo path que o skinning deforma)
bone_tail                     Cauda
skin_legL / skin_legR         Perna esq./dir.
   corpo_leg*                   Corpo: contorno
   roupa_leg*                   Roupa: calça          ← trocável
skin_trap                     Ombro (trapézio)
skin_torso                    Tronco
   corpo_torso / roupa_torso    corpo x camisa        ← trocável
bone_footL / bone_footR       Pé esq./dir.
bone_head                     Cabeça
   cab_base                     crânio, orelhas, focinho
   rosto                        Rosto (trocável)
      rosto_olhos                 4 slots
      rosto_brilho                slot_stars
      rosto_cenho                 4 slots de sobrancelha
      rosto_nariz
      rosto_boca                  6 slots
   cab_frente                   franja e frente
skin_armL / bone_handL / punho_handL      e o espelho à direita
```

Os grupos `skin_*` e `bone_*` são citados por `id` em `Z_GROUPS`, `SKIN_GROUPS`
e `SKIN_BIND`; os de dentro (`rosto`, `cab_base`, `roupa_torso`…) são livres —
existem para organizar e para trocar.

## Ossos (hierarquia)
- bone_tail — cauda (pivô 655,795), fora do campo de pesos: peça rígida própria
- bone_legL / bone_legR — coxas (quadril) → bone_leg*_shin (joelho) → bone_foot* (pata)
- bone_torso — tronco (pivô no quadril 497,657); pai lógico de cabeça e braços
- bone_head — cabeça (pescoço 497,336)
- bone_armL / bone_armR — braços (ombro) → bone_arm*_fore (cotovelo) → bone_hand* (pulso)

## Slots (peças trocáveis, `<g class="slot">`)
- Olhos: slot_eyeL/R_open, slot_eyeL/R_closed (e, dentro do aberto, as variantes
  slot_eye*_liner e slot_eye*_plain — quem escolhe entre elas é a visibilidade)
- Estrelinhas: slot_stars (expressão "emocionado")
- Sobrancelhas: slot_brows_angry / _sad / _conf / _high
- Boca: slot_mouth_neutral / _smile / _frown / _grit / _o / _conf
- Mãos: slot_handL/R_open / _paw / _fist

Para acrescentar uma peça (outro rosto, outra boca), cole o desenho num
`<g class="slot" id="slot_…" data-name="…">` dentro do grupo correspondente — o
estúdio e o exportador Lottie a reconhecem sozinhos. Slot de topo vira camada
própria no Lottie; slot dentro de slot é assado junto, com a visibilidade da
hora do export.

## Arquivos

A arte fica em `public/`, servida na raiz da aplicação: `public/bit-rig.svg` no
disco é `/bit-rig.svg` no navegador.

```
public/bit-rig.svg        o rig completo — a fundação
public/referencia/        arte original e extrações antigas, fora do caminho
public/test-lottie.html   validação do JSON com lottie-web
src/app/
  estudio/estudio.ts      o componente: o que sobrou do framework
  estudio/estudio.html    o template do painel
  estudio/estudio.scss    a metade estática dos estilos, com nome
  bit/tipos.ts            o contrato: EstadoUI, DadosRig, ValsPainel, Estudio
  bit/rig/dados.ts        ossos, regiões de pele, ordem de pintura, poses,
                          expressões, animações — os números, sem lógica
  bit/rig/escolha.ts      qual rig o estúdio carrega, e a chave por rig
  bit/estudio/misturar.ts como os módulos entram no componente
  bit/estudio/estado.ts   o que nasce com cada montagem (state e campos crus)
  bit/estudio/montagem.ts o boot: eixos, rig do disco, laço de quadro
  bit/estudio/pose.ts     matriz de osso, pose efetiva, animação, arrasto
  bit/estudio/exportar.ts baixar SVG, montar o Lottie, assar a malha
  bit/estudio/vista.ts    viewBox, zoom, pan
  bit/estudio/editor-modo.ts  entrar/sair do editor, recarregar o rig, teclas
  bit/estudio/editor-geometria.ts  desfazer, mesclar, duplicar, transformar
  bit/estudio/editor-tela.ts   o que o editor desenha e o que o ponteiro faz
  bit/estudio/editor-arvore.ts a árvore de camadas e o SVG de volta
  bit/estudio/painel.ts   renderVals: o objeto plano que o template consome
  bit/malha/skin.ts       deformação por linear blend skinning
  bit/malha/skin-export.ts     a malha assada em keyframes de path
  bit/lottie/lottie-export.ts  conversor rig+keyframes → Lottie .json
tools/rigcheck/           os portões (veja tools/rigcheck/README.md)
```

**Por que a lógica do estúdio mora em pedaços.** Começou como obrigação: o
framework DC achava a classe lendo o TEXTO da tag `<script data-dc-script>`, que
não aceita `src`, então o `Component` tinha de nascer dentro do HTML e só os
CORPOS podiam sair. Angular não impõe nada disso, e a divisão ficou porque é
melhor assim — são 1277 linhas de comportamento medido por portões.

Cada módulo de `bit/estudio/` é um corpo de classe puro que exporta seu
protótipo, e `misturar()` copia os métodos para o componente. Como `this` em
JavaScript é resolvido na chamada, nenhum método muda de significado por ter
mudado de arquivo — foi assim no corte original e de novo na migração, e as 27
células do portão de geometria saíram idênticas nas duas vezes. Em TypeScript
faltava DIZER isso, e quem diz é `export interface X extends Estudio` no pé de
cada arquivo: merge de declaração. Montar `Estudio` a partir dos módulos não dá
— seria herança circular, e o compilador recusa.

Os dados são a exceção: entram por `structuredClone` no construtor, uma cópia
por instância, porque `computeAxes` escreve em `BONES` e o editor move pivô.
Compartilhar o objeto do módulo faria a edição de uma montagem vazar para a
seguinte.

**O `import()` dinâmico morreu de morte natural.** Era o rodeio de um script
clássico para alcançar um irmão, e custou caro uma vez: `./src/malha/skin.js`,
resolvido a partir do documento em vez do script, virou 404, e como o estúdio só
guardava o módulo no `.then`, a rejeição não foi a lugar nenhum — o palco
continuou desenhando, sem malha e sem exportação, sem uma mensagem de erro. Aqui
tudo é módulo desde o começo e o empacotador resolve o caminho: os três módulos
pesados entram por import estático, e com o rodeio foi embora a corrida em que a
malha podia não estar pronta no primeiro quadro. `edtest` continua conferindo
que os três chegaram.

**A porta dos portões é declarada.** Dezesseis medidores precisam do objeto vivo
do estúdio — a pose, o SVG montado, `repaint()` — porque medir o rig parado no
arquivo mede outra coisa. Antes eles entravam pela fibra do React: achavam o
palco no DOM, liam a chave `__reactFiber$…` e subiam a árvore atrás de
`stateNode.logic`. Era um caminho por dentro das vísceras do framework, e o
framework foi embora. Hoje o componente se publica em `globalThis.__estudio` no
`ngAfterViewInit` — com nome, e no momento em que a medição pode começar.

**O `strict` cobre tudo, e o modelo ficou mais verdadeiro por causa disso.** Três
coisas que a tipagem obrigou a nomear existiam desde sempre no rig, só que
implícitas: a região de influência de um osso é CAIXA (o tronco: `box` e
`margin`) ou CÁPSULA (todo o resto: `coreR`, `t0`, `t1`, `narrow`), nunca as
duas; o arrasto no editor é um de quatro (ponto, centro, articulação, peça); um
passo de desfazer é um de seis. Cada um virou união discriminada, e o `if` que já
existia sobre o tipo passou a ser o que estreita. `SKIN_REGION` é um bloco de
trezentas linhas de números — quem digita `corR` no lugar de `coreR` ali não vê
o erro, e agora o compilador vê.

## Modos de edição
- **Mover / girar** — pontos brancos rotacionam a junta; pontos amarelos são IK.
- **Comprimento** — arrastar a ponta de um osso alonga só aquele trecho (0,35×–2,5×).
- **Largura** — arraste perpendicular ao eixo para engrossar/afinar sem mudar o comprimento.
- **Editor SVG** — árvore de camadas com a hierarquia inteira, mais girar,
  redimensionar, reordenar, mesclar, duplicar e apagar geometria. Clicar num
  `<use>` seleciona o path de `<defs>` para onde ele aponta, que é quem tem
  geometria.

## Profundidade
Um rig 2D não tem eixo Z, então cada braço pode ser enviado para trás do torso
(bloco PROFUNDIDADE). É isso que torna legíveis mãos atrás das costas, mão no
bolso e braços cruzados. A ordem é preservada na exportação Lottie.

A entrada de um braço em `Z_GROUPS` leva a mão e o punho junto — mandar o braço
para trás esconde a mão atrás da calça, e é por isso que "Pensativo" não usa `z`.

## Poses pré-montadas
T-Pose, Estático padrão, Relaxado (apoio), Mão no bolso, Mãos atrás, Braços
cruzados, Pensativo — em `PRESETS`. Todas usam a mão aberta. Poses do usuário
ficam separadas, salvas no navegador.

## Deformação de malha (skinning)
Em vez de fatiar o traje em peças rígidas (que abriam brechas nas juntas), os
pontos do path são deformados por **linear blend skinning**: cada ponto é
influenciado pelos ossos cuja REGIÃO o contém.

- Região de membro: cápsula ao longo do eixo (pivô → ponta), com raio de núcleo
  e raio externo, mais folga t0/t1 além das pontas — é essa folga que forma a
  banda de mistura na junta.
- Região do tronco: caixa retangular com margem suave.
- **O peso que sobra vai para o osso mais próximo.** Antes ia para um slot
  estático, e ponto fora de todas as regiões ficava PARADO enquanto o vizinho se
  movia inteiro: era a origem das agulhas esticadas. Onde a região já cobre o
  ponto nada muda — o miolo de cada peça continua rígido.
- **Cápsula afinada na base** (`narrow`): além do pivô a cápsula estreita, então
  o braço não invade o peito nem o pescoço.
- **Prioridade** (`pri`): onde um osso de prioridade maior alcança, o de
  prioridade menor tem máscara ZERADA — não é desempate, é anulação.
- **Limite lateral** (`lim`): a calça é bem mais larga que o osso da perna, então
  a cápsula precisa de raio grande; o limite na linha média evita que uma perna
  influencie a outra, e mantém a gola fora da influência dos braços.
- **O contorno nunca é fragmentado.** É um path fechado único; o preenchimento
  depende do traçado completo. A separação entre peças vem das silhuetas de
  recorte, não de cortar geometria.

Faixas de recorte (`c_kArmL/R`, `c_kLegL/R`, `c_kTorso`) e sombras **não** têm
vínculo rígido: usam o mesmo campo de pesos global do contorno que elas recortam
e sombreiam. Com vínculo rígido os dois divergiam em ângulo grande — o recorte
cortava o tecido e a sombra escorregava para fora da peça.

Cauda, cabeça, mãos e pés são peças rígidas com contorno próprio (`p0_tail`,
`p0_head`, `p0_hand*`, `p0_foot*`), cada uma dentro do `<g id="bone_*">` que já
aplica o transform — por isso o vínculo delas em `SKIN_BIND` é VAZIO: skinar
aplicaria o mesmo giro duas vezes.

Ajuste fino: `SKIN_REGION` e `SKIN_BIND` em `src/app/bit/rig/dados.ts`.

## As faixas têm de cobrir toda a arte (o "vão recortado" na junta do ombro)
O vão entre a bochecha e o ombro é DESENHO: a cabeça do BIT é mais larga que os
ombros e esse vazio faz parte da silhueta. O que estragava era o FORMATO dele.

Faixa e arte vivem no mesmo espaço de repouso e são levadas pelo mesmo campo de
pesos, então a partição se conserva sob deformação — **o que a união das faixas
cobre em repouso ela cobre em qualquer pose, e o que ela deixa de fora fica de
fora em qualquer pose**. No ombro as duas faixas se encontravam numa COSTURA em
y≈330, ambas cortando 3–8px da arte. Enquanto o braço estava baixo o vizinho
tapava; com o braço erguido a costura abria, e o que aparecia era a polilinha
reta da faixa em vez do contorno da arte: uma cunha branca de borda serrilhada.

A correção não é arte nova, é fazer as faixas se SOBREPOREM ali. `c_kArmL`,
`c_kArmR` e `c_kTorso` ganharam um retângulo extra no ombro (subpath no mesmo
sentido de giro do polígono principal — sentido contrário subtrairia área pela
regra nonzero). Com a arte inteiramente coberta, a silhueta visível passa a ser
o contorno do desenho, que é curvo, e o vão continua lá com o formato certo.

`tools/rigcheck/faixas.mjs` mede exatamente isso: arte que nenhuma faixa revela.
Sobra o que é geometria morta mesmo — a zona da cauda nas cópias do corpo.

**A conservação vale ponto a ponto, não polígono a polígono.** `skin.js`
deforma vértices e o segmento entre dois vértices continua reto: uma faixa de
quatro cantos vira o quadrilátero dos cantos movidos, e a borda corta em linha
reta por cima da arte, que tem centenas de pontos e acompanha o campo. Repouso
não vê nada disso — no `bit-base.svg` dava 0 px² em repouso e 3912 px² em
"Pensativo". Por isso `faixas.mjs` aceita `--pose`, e por isso a borda das
faixas do corpo nu é amostrada a cada 6px.

E há uma armadilha só da FAIXA, que não vale para a arte: vértice fora de toda
`SKIN_REGION` não fica parado — o peso que sobra vai inteiro para o osso mais
próximo (ver `skin.js`). Os cantos do tronco a 171px do braço e 201px do tronco
colavam no braço com peso 1,00 e viajavam 266px ao girá-lo. A faixa do tronco
precisa caber dentro da caixa de `bone_torso`.

## Exportação Lottie com malha
A deformação por vértice não existe como transformação no Lottie, então a malha
é **assada** como keyframes de path (`ty:'sh'` animado) na taxa do tweak *taxa de
malha* (4–24 fps; padrão 8). Os ossos rígidos continuam saindo como nulls com
parenting real. Um "Acenar" de 3,2s sai com ~1,9 MB.

Dois defeitos já existiram só no arquivo exportado, invisíveis no palco: o punho
da manga afundando para o fim da pilha (grupo de topo fora de osso, `groupOf`
devolvia null) e o olho "simples" escondido indo junto do olho aberto. Por isso
existe `tools/rigcheck/lottie.mjs`.

## Limitações conhecidas
- **Vista de perfil**: um rig 2D de recortes não gira em 3D. Focinho, orelhas,
  olhos e corpo de perfil são desenhos diferentes; precisam de arte nova, que
  entra como slots.
- **Alcance dos braços**: as mãos chegam a y≈614 e a linha do quadril está em
  y=657 — não alcançam o quadril. "Mão no bolso" resolve por profundidade.
- **Cabeça em ângulo grande**: acima de ~25° de rotação da cabeça abre um vão de
  ~72px² entre a mandíbula e a gola. As animações vão no máximo a 8,5°.
- **As cinco cópias do contorno divergem** entre si (edição por faixa), o que
  impede consolidá-las num path único.


## A estrutura de vestir

Vestir é juntar arquivos. `tools/rigcheck/roupa-extrair.mjs` produz as peças e
`tools/rigcheck/base-montar.mjs` as reúne com o corpo:

| arquivo | de onde vem |
|---|---|
| `referencia/corpo-plano.svg` | a arte plana de referência, sem a cueca (155 paths) |
| `roupas/cueca.svg` | os 9 paths cinzas do quadril, da mesma arte plana |
| `roupas/casaco.svg` | do `bit-rig.svg`: a silhueta escura + o sombreado + os punhos |
| `roupas/calca.svg` | do `bit-rig.svg`: a silhueta escura das duas pernas |

A roupa passa pelo MESMO campo de pesos que a pele. Não há transform de
ajuste — a peça está desenhada sobre o corpo em repouso, então o encaixe é o
próprio espaço de coordenadas. Cada path carrega o índice original em `data-i`,
porque o montador classifica a arte por FAIXA DE ÍNDICE: tirar 9 paths do meio
renumeraria os 155 que sobram e a cabeça viraria perna.

Monta-se assim, e a ordem das peças é a ordem de vestir, de dentro para fora:

```
node tools/rigcheck/roupa-extrair.mjs
node tools/rigcheck/base-montar.mjs --roupa cueca --roupa calca --roupa casaco
```

No estúdio (`?rig=base`) cada peça vira um botão no painel ROUPA.

### O casaco do BIT vestido É a silhueta dele, e mesmo assim veste

Os grupos `roupa_*` do `bit-rig.svg` têm só o sombreado (`p1`, `p2`, `p54`,
`p55`) e os punhos da manga; a roupa em si é a silhueta `p0_*` pintada com
`gradient_0`, que é um degradê escuro. Apagando todo grupo `roupa_*` do arquivo
o BIT continua igualmente vestido.

Isso por muito tempo pareceu significar "não há casaco para extrair". Não
significa. Tirando cabeça, mãos, pés e cauda — que são paths `p0_*` próprios —,
o que sobra da silhueta é literalmente um moletom e uma calça pendurados no
cabide: gola no pescoço, punhos nos pulsos, duas pernas com gancho. A roupa não
é uma CAMADA separável, mas é uma FORMA separável, e é a forma que veste.
Medido antes de extrair: essa silhueta cobre 99% do corpo entre o ombro e o
tornozelo. O que a extração inventa é só a COSTURA entre casaco e calça, que na
arte não existe (os dois são o mesmo preto contínuo).

### O punho não é feito da silhueta

`kPunhoL/R` tinham tampa reta em 138/860, medida em "onde a manga acaba" — e a
manga acaba mesmo em 157/840. Só que **o acabamento do punho não é silhueta**:
quem o desenha são os galões `p90`/`p91` e `p88`/`p89`, e eles vão ALÉM dela —
131..157 à esquerda, 842..867 à direita. A tampa cortava 7px de um lado e 6px do
outro, e o que sobrava era a tira do botão sem borda, com um pedaço de fundo
entre o punho e a mão. Agora ela cai em 126/872, 5px depois do fim do galão;
passar disso não pinta nada, porque a silhueta já acabou 20px antes.

### A ordem do arquivo não diz de quem a arte é

O path `#128` fica na faixa da cauda por ordem de arquivo e desenha outra coisa:
a prega do glúteo e o contorno da perna direita, de (627,711) até (641,811), mais
a lasca horizontal que vai até x=574. Em repouso é invisível — ele cai
exatamente sobre a linha que deveria estar ali. Pintado de cor e com a cauda a
−45°, sai junto com ela e deixa a perna sem borda.

A faixa da cauda, então, acaba em `#127`. A caixa de `#128` é `[574,649,647,816]`,
e a mesma regra das pernas o manda para `legR` — que pinta DEPOIS da cauda, que é
onde o contorno de uma perna tem de estar.

### O casaco veste um corpo que não é o dele, e por isso subiu 14px

Faixa recorta; não move desenho. Quando a manga não caía onde o braço está, não
havia recorte que resolvesse — a arte é que estava no lugar errado, porque veio
de outro corpo. Medido coluna a coluna, o topo e a base do braço nu contra os da
manga:

| x | 160 | 200 | 250 | 300 | 340 | 700 | 750 | 800 | 840 |
|---|---|---|---|---|---|---|---|---|---|
| Δ topo | +3 | +1 | +6 | +1 | −6 | +3 | +4 | +3 | +6 |
| Δ base | +23 | +30 | +19 | +35 | +42 | +36 | +17 | +25 | +20 |

Topo POSITIVO é o defeito: a manga começa abaixo de onde o braço começa, e o pelo
vaza por cima dela. A base 17 a 42px abaixo é a folga pendurada embaixo.
Centrando a sobra de altura em cada coluna, o deslocamento ideal tem mediana 14 —
e com 14 toda coluna passa a cobrir o braço dos dois lados. A peça sobe na
EXTRAÇÃO (`sobe: 14`, em `roupa-extrair.mjs`), não em transform: `<defs>` não
aceita transform, e a malha deforma pontos, não matrizes.

**Mas ela não sobe no pulso, porque o pulso é quem ancora a peça.** A mão é corpo
e não se moveu. Medido no corpo nu, coluna a coluna sob o galão do punho (x
125..175 e 833..873), o pulso está centrado em **y=384** do começo ao fim; o
galão, como veio, ocupa 358..407 — meio 382, encaixe de 2px. Subido 14 ele vai
para meio 368 e flutua 16px acima do pulso: o acabamento sai do lugar, e foi
exatamente o que apareceu.

Então a subida é uma RAMPA, não um deslocamento: zero até `ancora[0]` a contar da
ponta mais próxima do braço, cheia a partir de `ancora[1]`. Com `[157, 250]` os
galões (131..157 e 842..867) ficam parados por inteiro, a manga recupera a subida
em 93px, e o tronco — que dista 366 da ponta mais próxima — sobe os 14 inteiros.
Cisalhar 14px em 93 inclina a manga em 8,5°, e ela é uma peça de pano: é o que
vestir num braço de outra proporção significa.

Nada do que já estava resolvido se mexe com isso, e é o teste de que as três
coisas estão no lugar certo: o decote e a barra são corte de FAIXA, não borda de
arte, e o punho é ancorado pelo corpo — a gola continua exatamente onde estava, e
o acabamento também.

### Uma peça declara onde começa e onde termina

`data-em`, no path da peça, lista as faixas de recorte em que ela entra. É a
única coisa que a roupa diz sobre si. Além das faixas do corpo há faixas que só
a roupa usa, e cada uma existe por um motivo medido:

| faixa | o que é | por quê |
|---|---|---|
| `kCasaco` | `kTorso` com a barra em y=635 | abaixo do topo da cueca, para o casaco cobrir a cintura da calça |
| `DECOTE` | teto, não faixa: uma curva que as três faixas do casaco obedecem | ver abaixo |
| `kCinta` | trapézio de y=582 a 702, no tronco | a calça precisa de cintura, e ela atravessa a linha média |
| `kCalcaL/R` | banda varrida ao longo da perna | a perna DOBRA no joelho, e cintura e barra são costuras retas |
| `kPunhoL/R` | tampa reta em x=138 | a faixa da mão invade o antebraço até x=276 e repintava pele por cima da manga |
| `kManga L/R` | `kArmL/R` com a base recuada 18px | ver abaixo |

**A manga não pode terminar onde a pele termina.** Recortada por `kArmL`, a
borda da manga e a borda da pele nua caem no mesmo pixel, e as duas são
suavizadas independentemente: sobra `(1-a)·a` de pele entre elas. Medido:
`83,69,34` numa coluna de 1px atravessando o peito, em x=474 e x=523 — as tampas
das cápsulas dos braços. Pôr a manga DENTRO do grupo do braço foi tentado
primeiro e não mudou um pixel; o navegador recorta filho a filho, não o
composto. Recuando a base da faixa, a borda passa a cair sobre o casaco do
tronco, escuro e opaco, e a mistura escuro-com-escuro não deixa nada.

### O decote é um teto, e não a forma de uma faixa

O moletom subia até o queixo. O desenho dele JÁ TEM gola — um domo que vai de
y=328 a y=312, medido escondendo a cabeça —, mas a cabeça termina em y≈331: a
coroa da gola passa 19px ACIMA do queixo, e o que se via era o domo espiando dos
dois lados da mandíbula, colado no rosto. Não havia pescoço para ver.

**Recortar `kCasaco` não mudou um pixel**, e é a lição desta rodada. Cada cópia
recortada carrega a silhueta INTEIRA da peça, e as duas mangas se dividem o peito
e o pescoço entre si: na altura do queixo quem pinta é `kMangaL` até x=470 e
`kMangaR` dali para a direita — a tampa redonda da manga tem r=100 e base em
x=430, então alcança x=530 e passa da linha média. `kCasaco` não aparece em
lugar nenhum ali.

Então o corte deixou de ser forma de faixa e virou limite de PEÇA: `sobTeto`, em
`silhueta.mjs`, é uma polilinha que nenhum ponto de borda pode ultrapassar para
cima, aplicada depois da densificação. Cápsula continua cápsula onde o teto não
alcança, e a mesma curva serve as três faixas sem ser redigitada.

**A largura foi medida, não escolhida.** Aberto de ombro a ombro o decote ficava
bonito parado e abria o vão do ombro em movimento: 4041 px² de fundo ilhado
viraram 6759, com 756 px² novos numa pose comum. Quem tapava o vão era justamente
o domo da gola. Com toda a roupa escondida, `out/p7/seguro.mjs` percorre cada
coluna e devolve o topo do primeiro vazio entre a cabeça e o corpo:

| x | 380 | 400 | 420 | 436 | 452 | 454..554 | 556 | 570 | 590 | 620 |
|---|---|---|---|---|---|---|---|---|---|---|
| vazio | 298 | 303 | 307 | 314 | 322 | **não há** | 317 | 308 | 299 | 290 |

De 454 a 554 — a pegada do queixo — cabeça e corpo se encostam, e ali o corte
desce livre. Fora disso o decote segue essa curva com 4px de folga. Daí o fundo
chato em vez de V: na janela de 100px, o fundo em 358 deixa 27px de pescoço à
mostra, e mergulhar mais fecharia a abertura num bico. A assimetria (fundo em
x=504, flanco direito 5px mais alto) é do desenho — foi assim que a coluna mediu.

O preço são 351 px² de vão, **todos em pose de cabeça virada**: repouso, T-Pose e
as seis poses de braço continuam em zero. É irredutível, porque a janela livre
foi medida com o queixo em repouso.

### Três peças não podem terminar na mesma linha

E terminavam. A calça começava em y=694 e a barra do casaco fechava em y=700 —
no gancho, e no fim da cueca. Lido no palco isso é uma emenda só, e roupa não se
veste assim: nenhuma peça acaba exatamente onde a outra começa.

Medido o perfil horizontal em repouso, altura por altura:

| y | corpo | cueca | `kCalcaL` | `kCalcaR` |
|---|---|---|---|---|
| 599 | 407..599 | **410..595** | — | — |
| 634 | 397..611 | 400..606 | — | — |
| 694 | 379..623 | 383..623 | **366..445** | **553..632** |

A cueca começa em **y=599**. As duas faixas da calça começavam 95px abaixo dela
e, pior, não havia faixa nenhuma entre as duas: em y=694 sobravam **108px sem
calça** no meio. A peça não tinha cintura — abria num V a partir do gancho.

As três alturas agora se escalonam: cintura da calça em **582** (acima da
cueca), topo da cueca em **599**, barra do casaco em **635** (abaixo dele). São
53px em que o moletom cobre a cintura da calça, o casaco por cima e a calça por
trás, pela ordem da linha de comando.

**A cintura é UMA faixa, e mora no tronco.** É o que a deixa atravessar a linha
média: um vértice de faixa de perna que cruza o meio passa a ser levado pela coxa
do outro lado — que é exatamente o motivo de as duas faixas de perna não poderem
se encontrar lá em cima. Pelo mesmo motivo ela é declarada de um lado só
(`p0_legL`): pedir a mesma faixa aos dois pintaria a peça duas vezes no mesmo
lugar.

Trapézio, porque o quadril alarga (o corpo mede 410..596 em y=582 e 378..625 em
y=702). Em cima ela segue o CORPO, senão a calça flutuaria larga na cintura — a
silhueta do BIT vestido é bem mais gorda que o corpo nu; embaixo segue as FAIXAS
DE PERNA, em 366 e 632, senão a lateral dá um degrau na emenda. As de perna
sobrepõem a cintura de y=694 a 702, para a junta não abrir fresta.

### A calça é hospedada no tronco, não na perna

Ordem de profundidade contra ordem de vestir. `Z_GROUPS` pinta as pernas ANTES
do tronco (é o que põe a barriga na frente da coxa), e a cueca vive no tronco.
Com a calça hospedada na perna, ela era pintada antes da cueca e no palco
aparecia uma faixa cinza de cueca por cima da calça, na cintura — só no palco,
porque no arquivo parado a ordem é outra. Roupa se veste de dentro para fora, e
isso tem de valer entre PEÇAS, não entre membros: tudo que veste o meio do corpo
fica na mesma fatia de profundidade, na ordem da linha de comando.

### O raio da faixa do braço foi decidido pela animação

Com `r=64` o repouso e as sete poses do painel davam zero de arte órfã — e o
`acenar` abria um buraco branco de 1017 px² no ombro, no quadro em que o braço
cruza os 60°. As poses do painel foram escolhidas por serem úteis, nenhuma por
ser difícil; a animação passa por centenas que ninguém escolheu.

Varrido quadro a quadro por `animacao.mjs`, em px² de arte que nenhuma faixa
revela:

| | r=64 | r=76 | r=88 | r=100 |
|---|---|---|---|---|
| `acenar`, pior quadro | 1017 | 279 | 36 | 9 |
| braços cima | 2516 | 1772 | 1260 | 560 |
| tronco girado | 968 | 48 | 0 | 0 |
| repouso | 0 | 0 | 0 | 0 |
| diferença em repouso (px) | 888 | 959 | 1013 | 1128 |

O preço é costura em repouso, e ele se paga: 1128 continua **abaixo** dos 1176
que o rig tinha antes da camada de composição. O rig ficou ao mesmo tempo mais
fiel parado e limpo em movimento.

Os 9 px² que sobram são um ponto de amostragem só, e não vão a zero por
geometria de faixa: a arte do ombro se estica entre pontos que o braço leva e
pontos que o tronco segura, e esse meio não pertence a faixa nenhuma. (Com o
colapso pela faixa — ver `SKIN_REL` adiante — a arte órfã zerou nas três
animações, e "braços cima" caiu de 560 para 80 px².)

**A faixa da manga sai da mesma constante que a do braço.** Com a manga mais
estreita que a faixa da pele, o braço nu pinta além dela e reaparece por cima do
casaco — 4869 px² medidos quando só o braço cresceu.

### E a REGIÃO do braço foi decidida pelo ombro

Coisa diferente do raio da faixa: aqui é `SKIN_REGION`, quem move o quê.

O eixo do braço está em y=386. A arte do ombro — o brilho da borda de cima
(`p38`) e a sombra do encaixe do pescoço (`p41`, caixa de repouso
`[604,315,650,331]`) — fica de 46 a 71px acima dele. Com `r:62` ela caía FORA da
região do braço; a caixa do tronco a reivindicava com máscara 1, e ela ficava
parada enquanto o braço subia por baixo. Pintando `p41` de vermelho e `p38` de
azul e levantando o braço, vê-se exatamente isso: o azul sobe com o braço e a
base dele, mais o vermelho inteiro, ficam para trás. Lido, é um risco escuro
atravessado no ombro.

Alargar já tinha sido tentado e recusado (`r:88/80` abria 48 px² de arte órfã em
"braços cima"). A recusa valia ANTES do colapso por faixa, que zerou a arte
órfã — então a troca foi medida de novo:

| | r=62 | **r=72** | r=80 | r=92 |
|---|---|---|---|---|
| rasgo (`varredura`) | 293 | **241** | 243 | 237 |
| rasgo no ombro | 40 | **35** | 41 | 36 |
| pele nas animações | 45 | **36** | 36 | 36 |
| arte órfã | 9 | 9 | 9 | 9 |
| vão fechado (`buracos`) | 3924 | **4041** | — | — |

72 é o melhor no ombro, que é o defeito, e leva rasgo e pele junto. Custa 117 px²
de vão fechado, todo nas poses de braço levantado, que já eram as piores.
Alargar mais não paga: 80 piora o ombro de volta.

### A cintura do corpo nu é mais estreita que o ombro

Com os braços baixos — a pose em que o estúdio ABRE —, entre o braço esquerdo e o
flanco fica uma fresta de ~10px, de y≈511 a y≈590, e sem casaco ela é fundo.
Medido por sondagem em y=550: x=404 pinta o braço, x=416 pinta o tronco, e em
**408 e 412 não há arte de corpo nenhuma**.

Não é recorte: em repouso a cintura começa mesmo em x=416, e o braço pendurado a
−86° passa em x≈405. O ombro é mais largo que a cintura, então o braço desce por
FORA dela. É anatomia, e no BIT vestido não aparece porque o moletom é largo.

Do lado direito não há fresta — a arte original não é espelhada —, e sim um
degrau de contorno em `[584..597]×[511..545]`, que é o contorno do braço cruzando
o do tronco. Fechar qualquer um dos dois é decisão de pose ou de arte, não de
código: o `REST` atual (`r:-86`, `sw:0.9`) foi ajustado para o BIT vestido, que é
mais gordo.

### O recorte de um grupo precisa de camada para valer sobre o composto

Pela especificação, `clip-path` num `<g>` recorta o RESULTADO do grupo. O
navegador pega um atalho quando o grupo não tem camada própria: recorta filho a
filho. A diferença aparece na borda — dentro da faixa do braço a arte é pintada
duas vezes (o amarelo do contorno, depois o creme do pelo por cima), e
recortando cada um com o mesmo alfa `a` sobra `a·(1-a)` de amarelo no pixel da
borda. Era o arco fino que atravessava o peito na linha x=522, a tampa da
cápsula do braço direito.

`opacity:0.999` força a camada, é invisível a olho e é o gatilho mais barato.
`isolation:isolate` foi tentado e não mudou um pixel — cria contexto de
empilhamento sem exigir buffer. Contra a arte plana de referência, no rig sem
roupa: **1176 px de diferença caem para 888**, e o delta máximo de 116 para 86.

### Cada cópia só desenha o que é dela (`SKIN_REL`)

`p0` é um path só, copiado por faixa, e a cópia do braço continua tendo peito,
barriga e perna dentro. A faixa é deformada pelo mesmo campo de pesos que a arte,
então ela VIAJA com o osso — enquanto a arte de carona é levada pelo tronco e
fica onde estava. Girando o braço, a faixa passa por cima dessa arte como uma
janela e repinta o vizinho.

É a **bola invisível em volta dos braços**: uma região arredondada, do tamanho da
cápsula (r=100), em que a barriga clara vira amarelo médio e o fundo do casaco
muda de cor. No corpo nu quase não se vê no peito — pele sobre pele — mas por
cima da roupa é gritante, porque o braço pinta depois do casaco.

`tools/rigcheck/carona.mjs` mede a carga: **1 803 213 px²** de arte que as
cópias carregavam fora da própria faixa.

**A regra é a FAIXA, não o osso.** Colapsar pelas regiões de `SKIN_REGION`
funcionava para a mão e abria buraco branco nas duas axilas quando se tentava no
braço: a arte do ombro pertence ao TRONCO, e colapsá-la na cópia do braço tirava
o único desenho que havia ali. A faixa não tem esse problema porque ela já é a
resposta certa — o que a cópia deve desenhar é exatamente o que o recorte deixa
passar. O ombro está DENTRO de `kArmR` (a cápsula nasce em x=586, dentro do
tronco), então fica; o peito está fora, então some. Hoje `SKIN_REL` é
`id da arte -> id da faixa`, gerado para TODAS as cópias recortadas, corpo e
roupa.

**Colapsar não é cortar**, e a primeira implementação cortava: interrompia o
traçado nos pontos de fora e recomeçava com um `M` no próximo de dentro, o que
quebra o path FECHADO em vários ABERTOS e faz o preenchimento fechar cada pedaço
com uma corda reta. Saíram duas lajes amarelas de canto vivo sobre os antebraços.

**E colapsar para um VIZINHO DO TRAÇADO também não serve**, que é a lição nova.
Mandar o ponto de fora para o ponto de dentro mais próximo na ordem do traçado
fecha a peça com uma corda reta entre as duas pontas do trecho que ficou — e essa
corda passa por DENTRO da faixa. Onde a borda é a tampa redonda de uma cápsula, a
corda corta o semicírculo inteiro: 9765 px² de manga perdidos no ombro, e pele
nua reaparecendo por cima do casaco exatamente ali, porque a pele e a manga não
perdiam a mesma coisa.

**O ponto de fora POUSA NA BORDA DA FAIXA.** A borda já existe como polígono — é
a própria faixa de recorte, deformada pelo mesmo campo —, então o destino é uma
interpolação entre dois vértices DELA e deforma junto, sem vértice novo:

```
pouso = lerp(faixa[i], faixa[i+1], s)     onde ela pousa
f     = min(1, FOLGA / distância)         quanto ela ainda avança
saída = pouso + f · (ponto − pouso)
```

`FOLGA = 16` é o anel que a arte ainda passa da borda, para o recorte suavizar
contra arte e não contra o fundo. Quem já está dentro dele tem `f = 1` e não se
mexe. O colapso é uma SEGUNDA passada do `deform`, depois de todos os registros —
a faixa precisa já estar deformada — e fica no `deform` e não no `apply` para o
palco e o Lottie verem a mesma peça.

Medido por `carona.mjs`, em px²:

|                                   | vizinho do traçado | pousando na borda |
|---|---|---|
| bagagem fora da faixa             | 172 269 | **25 731** |
| desenho mudado DENTRO da faixa    |  37 998 |      **378** |

A bagagem que sobra é do tronco e da barra do casaco, que quase não giram. E o
número de dentro são pontos soltos da grade de amostragem: em repouso o palco
muda **203 px** no total, e são um buraco branco na ponta de um tufo de pelo que
o colapso FECHOU.

### O que a estrutura ainda não tem: arte

**Debaixo da cueca não há corpo.** Montando com `--nu`, o lugar da peça fica
preto: é o contorno `p0` (que não tem `fill`) aparecendo onde nenhuma arte de
corpo cobre. O BIT foi desenhado já de cueca.

**O braço nu é mais peludo que a manga.** A manga do BIT vestido é de um corpo
mais atarracado e liso; os tufos de pelo do corpo novo furam a silhueta dela, e
sobra uma tira amarela na borda externa do braço. Isso fica FORA da extensão de
qualquer peça, é diferença de desenho entre dois corpos, e não tem código que
resolva — é arte a encomendar.
