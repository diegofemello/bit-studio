# rigcheck

Harness de comparação visual do rig do BIT. Sem dependências próprias: servidor
estático (`serve.mjs`) e Chrome/Edge da máquina dirigido por CDP (`cdp.mjs`).

## Rodar

    node tools/rigcheck/capture.mjs tools/rigcheck/out/atual
    node tools/rigcheck/compare.mjs tools/rigcheck/baseline tools/rigcheck/out/atual

Se o Chrome não for achado, exporte `CHROME_PATH`.

### Como um portão abre o estúdio

`estudio.mjs` é o único lugar que sabe disso, e são três coisas.

**Constrói se precisar.** Um `dist/` atrás de `src/` dá um número perfeitamente
formatado sobre um código que não existe mais, e nada na saída denuncia. Antes
de servir, compara-se a data do build com a do arquivo mais novo em `src/` e
`public/` e roda-se `ng build` quando ele está atrás — ~10 segundos, uma vez, e
só quando algo mudou. A saída do empacotador vai para o bolso, para não sujar a
tabela que se compara com a da corrida anterior; se o build falhar, sai inteira.

**Serve o build, não a raiz.** A página é `/`, e o rig continua vindo por
`?rig=`, que `rigAtual()` lê de `location.search`. `srv.url(rig)` monta isso.

**Alcança o objeto vivo por `globalThis.__estudio`**, publicado pelo componente
no `ngAfterViewInit`. A constante `LOGIC` guarda essa expressão, com a guarda
`pose && repaint` que distingue "ainda não montou" de "pronto".

### `RIG_URL` — e por que não serve para baseline

Todo portão aceita `RIG_URL` para apontar para um servidor já rodando (um
`ng serve` em <http://localhost:4200/>, por exemplo) em vez de construir e subir
o próprio — útil para acompanhar a medição no navegador com recarga automática.

**Não use isso para gerar baseline.** Um servidor com recarga automática observa
a pasta do projeto e recarrega a página a cada arquivo que o próprio capturador
grava em `out/`; a página recarrega no meio da corrida e a captura nunca termina.
Para baseline (e em geral, a menos que você saiba exatamente por que precisa de
um servidor externo), rode sem `RIG_URL`.

## Os dois portões

**Geometria (exato).** Compara, por célula da matriz (`matrix.mjs`, 27
combinações de pose/mão/expressão × fundo):

- o `d` de todo `<path>` dentro de `<defs>` — inclusive os que não têm `id`,
  endereçados por id-do-pai + índice entre irmãos, já que não têm chave própria
  (hoje são os `c_k*` dentro de cada `<clipPath>`; os antigos `fc_*` de recorte
  retangular deixaram de existir quando cabeça, mãos, pés e cauda ganharam
  contorno próprio);
- os `<stop>` de cada `linearGradient`/`radialGradient` de `<defs>` (offset,
  stop-color, stop-opacity) — sem isso, mudar a cor do BIT via gradiente
  passaria pelo portão sem acusar diferença nenhuma, porque nenhum `d` muda;
- uma assinatura da árvore renderizada (tag, id, class, fill, clip-path,
  href, transform, visibilidade computada);
- os atributos que definem a forma das primitivas que não são `<path>`
  (`cx/cy/rx/ry` em ellipse/circle, `x/y/width/height/rx/ry` em rect,
  `x1/y1/x2/y2` em line, `points` em polygon/polyline) — os olhos e a boca do
  BIT são desenhados assim, não com `<path>`.

Serve para mudanças que não devem tocar em geometria alguma — remover path
morto, mexer em ordem de pintura. Tolerância zero, sempre.

**Pixel.** Diff por canal via canvas (`OffscreenCanvas` dentro do próprio
Chrome dirigido por CDP), PNG a PNG. Serve para mudanças que alteram `d` de
propósito mas não devem alterar a imagem — normalizar decimais, remover
segmento degenerado, consolidar cópia redundante. Tolerância passada em
`--pixel-tol` (padrão `0`).

### `--pixel-strict` — por que só a T-pose trava o portão de pixel

Por decisão do dono do projeto, **só a T-pose precisa ser pixel-idêntica**.
As demais poses (Relaxado, Mão no bolso, Mãos atrás, Braços cruzados,
Pensativo, Estático padrão) já estão visualmente com bug conhecido no rig
atual e podem mudar de aparência à vontade — travar o portão nelas não
protegeria nada real, só impediria as próximas tarefas de limpeza de avançar
por causa de uma diferença que já era esperada e aceita.

`compare.mjs` aceita `--pixel-strict <substr[,substr2,...]>` para restringir
**quais imagens contam para o exit code**:

    node tools/rigcheck/compare.mjs <baseline> <atual> --pixel-strict pose-t-pose

Com a opção ativa:

- PNGs cujo nome contém alguma das substrings continuam contando para `fail`
  normalmente — travam o portão exatamente como antes.
- Os demais PNGs **continuam sendo decodificados, comparados e impressos na
  saída**, prefixados com a tag `[INFO]` — só não incrementam `fail`.

Essa distinção é deliberada e não é um detalhe cosmético: as tarefas de
limpeza que vêm depois deste harness são refatorações que deveriam preservar
o comportamento visual. Uma diferença inesperada numa pose não-T é o sinal de
que a refatoração mexeu em algo que não devia — perder essa informação do
relatório seria perder o sinal, mesmo que a decisão de não travar por causa
dela esteja correta. Por isso a saída nunca esconde uma diferença: ela só
deixa de contar para o código de saída quando a imagem não é estrita.

A linha `RESUMO`, com a opção ativa, separa as duas contagens:

    RESUMO: geometria 0 celula(s) diferente(s) | pixel estrito 0 imagem(ns) fora da tolerancia (trava o portao) | pixel informativo 1 imagem(ns) diferente(s) (so relatado, nao trava)

Sem `--pixel-strict`, o comportamento é o histórico: toda imagem conta para o
exit code, como antes desta opção existir. Nenhum uso existente da ferramenta
quebra.

**Nota sobre nomes de arquivo.** Em `matrix.mjs`, as células `expr-*` (as 7
expressões faciais) também renderizam o BIT em T-Pose — `pose: 'T-Pose'` — só
variam a expressão, não a pose do corpo. Se a intenção de quem invoca o
portão for travar em **toda** imagem que renderiza T-Pose (não só nas células
`pose-t-pose__*`), passe as duas substrings: `--pixel-strict
pose-t-pose,expr-`. A opção aceita lista separada por vírgula justamente para
isso.

### `--report` — a página de revisão visual

    node tools/rigcheck/compare.mjs <baseline> <atual> --report revisao.html

Escreve um HTML autocontido com uma ficha por imagem que mudou: o par
antes/depois sobreposto (alterna no hover, para revelar deslocamento de
poucos pixels que um lado-a-lado esconde) e uma máscara vermelha mostrando
**onde** mudou. Não altera o exit code — é evidência, não portão a mais.

Use sempre que uma tarefa mexer em vínculo de osso, região de influência ou
separação de arte. Nesses casos a contagem de pixels **não** responde a
pergunta que importa. Boa parte das poses do BIT está errada hoje porque há
osso influenciando geometria que não deveria (a cauda puxa tronco, braço e
perna), então a correção certa muda muito pixel de propósito. Um diff grande
pode ser a regressão ou pode ser exatamente o conserto, e só o dono do
projeto distingue os dois — olhando. Gere o relatório e leve a ele antes de
concluir qualquer coisa sobre o resultado.

## Os outros portões

Os dois de cima comparam o rig com ele mesmo no passado. Estes medem
propriedades que valem sozinhas, sem baseline — dá para rodá-los depois de
qualquer mudança e ler a resposta na hora.

| ferramenta | o que responde | verde é |
|---|---|---|
| `integridade.mjs` | referência quebrada, id repetido, path vazio, transform em `<defs>` | ÍNTEGRO |
| `boneleak.mjs` | osso que move geometria fora do próprio alcance | LIMPO |
| `faixas.mjs` | arte do corpo que **nenhuma faixa de recorte revela**, em repouso ou em pose (`--pose`) | só geometria morta |
| `buracos.mjs` | fundo ilhado dentro da silhueta, por pose (`--rig base`) | leitura, não veredito |
| `varredura.mjs` | rasgo e tranco na malha ao longo da faixa de giro de cada osso (`--rig base` varre o corpo com roupas) | leitura: 241 no corpo nu |
| `vestir.mjs` | **pele nua aparecendo por dentro da roupa**, por pose | 0 px² |
| `animacao.mjs` | os dois acima varridos **quadro a quadro** nas três animações | 0 px² de arte órfã |
| `carona.mjs` | arte que cada cópia **carrega fora da própria faixa**, e o desenho que o colapso mudou DENTRO dela | dentro = 0 |
| `edtest.mjs` | o editor pela UI real: girar, escalar, reordenar, desfazer, árvore de camadas | 28 ok |
| `lottie.mjs` | o arquivo EXPORTADO: slot virou camada, camada achou lugar na ordem | 9 ok |
| `foto.mjs` | não é portão: fotografa uma pose qualquer, com recorte e régua | — |
| `out/p7/seguro.mjs` | não é portão: até onde a roupa pode ser cortada sem abrir fundo, coluna a coluna | — |

Fora da tabela, os que constroem em vez de medir: `roupa-extrair.mjs` separa
corpo e roupa (da arte plana e do `bit-rig.svg`), `base-montar.mjs` junta tudo
no rig, e `silhueta.mjs` desenha as faixas de recorte para os dois — inclusive o
`sobTeto`, que é como uma peça declara o próprio decote sem que as três faixas
dela precisem redigitar a mesma curva.

**Faixa recorta; não move desenho.** Quando uma peça não cai onde o corpo está —
o casaco vem do BIT vestido e veste outro corpo — quem corrige é `sobe:` em
`roupa-extrair.mjs`, que translada a arte na extração. Não dá para usar
`transform`: `integridade.mjs` proíbe transform em `<defs>`, e a malha deforma
pontos, não matrizes.

**`base-montar.mjs --saida` leva o bloco de dados junto**, e isso é uma
armadilha que já mordeu: montar para um arquivo temporário reescrevia
`src/app/bit/rig/dados-base.ts` do rig de verdade, e o estúdio passava a ler um SVG de
três peças com um `SKIN_GROUPS` que só conhecia uma. A medição saía errada — 7551
px² de pele por dentro da roupa que não existiam — sem nada parecer quebrado.

`vestir.mjs` é o portão que faltava quando o corpo ganhou roupa de verdade. Os
outros medem o CORPO — arte que nenhuma faixa revela, rasgo entre vizinhos.
Nenhum deles vê o defeito próprio de vestir, que é o contrário: arte que
aparece DEMAIS, por cima de quem devia cobri-la. E esse defeito é **invisível
sem roupa** — a faixa da mão viaja com a mão e revela ali a cópia do contorno
que ela carrega, que é o corpo inteiro; no corpo nu isso é pele sobre pele,
mesma cor, ninguém vê.

Cabeça, rosto e mãos passam à frente da roupa por desenho, e a conta os separa
em vez de descontá-los calada: o queixo pousa sobre a gola e a mão pousa sobre o
peito, e nas duas está certo. Separar por geometria não dá — a mão sobre o peito
e a cunha de peito estampada pela faixa da mão ocupam o mesmo lugar, no mesmo
grupo. Quem impede a segunda é `SKIN_REL`, não este portão — e quem mede se
`SKIN_REL` está dando conta é `carona.mjs`.

**`buracos.mjs` passou anos rodando só o rig vestido, e era o pior lugar para
rodá-lo.** No BIT vestido a junta do braço com o tronco é moletom escuro contra
moletom escuro: a fresta existe e não se vê. Na pele nua ela é uma tira de FUNDO
entre o braço e o flanco. Com `--rig base` aparecem 3924 px² de vão fechado em 16
poses, quase todo no ombro — 1071 px² em (593,308) no braço a −60°, 729 px² em
(603,340) ao virar a cabeça. Nada disso é novo; era só invisível no rig que o
portão abria.

`carona.mjs` mede o defeito LATENTE, e é o único que mede em repouso de
propósito. Os outros perguntam "o que está errado nesta pose"; este pergunta "de
quanto é a carga que qualquer pose futura pode arrastar". Toda cópia recortada
traz o path inteiro e conta com o recorte; a faixa, porém, é deformada junto com
o osso e VIAJA, virando uma janela sobre a arte do vizinho — a "bola invisível"
em volta dos braços, que mudava a cor do casaco por baixo. Enquanto a bagagem for
grande, existe pose em que ela aparece, e nenhuma pose escolhida à mão prova o
contrário.

A segunda coluna é o freio: colapsar de menos deixa bagagem, colapsar de mais
come arte que se via. `dentro` é a diferença entre o traçado colapsado e o de
repouso DENTRO da faixa, e tem de ser zero — foi ela que pegou a corda reta
comendo 9765 px² da tampa redonda da manga, defeito que só aparecia vestido e em
pose. A folga de 16px não conta como bagagem: esse anel viaja com a faixa.

`animacao.mjs` é o portão que descobriu que os outros dois olhavam para o lado
errado. As sete poses do painel foram escolhidas por serem ÚTEIS, nenhuma por
ser difícil, e todas davam zero de arte órfã — enquanto o `acenar` abria um
buraco branco de 1017 px² no ombro, no quadro em que o braço cruza os 60°. Quem
olha o rig não olha poses, olha a animação.

A densidade de amostragem é o mesmo erro um nível acima: com 8 quadros o
`acenar` dava zero; com 24, dava 279 px². O padrão são 12, e vale subir antes de
declarar limpo.

`faixas.mjs` é o que responde pelo "vão recortado" na junta do ombro. Arte que
nenhuma faixa revela é buraco latente — enquanto os membros estão juntos o
vizinho tapa; quando o braço sobe, aparece.

**Repouso não basta, e essa era a lacuna do portão.** Faixa e arte são levadas
pelo mesmo campo de pesos, e a partição se conserva PONTO A PONTO — mas a faixa
é um polígono, e `skin.js` deforma vértices: entre dois vértices o segmento
continua reto. Uma faixa de quatro cantos deforma no quadrilátero dos cantos
movidos, não na deformação da faixa. Medido no `bit-base.svg` de então: 0 px²
em repouso e 3912 px² em "Pensativo". Por isso o script aceita `--pose` (e
`--rig base`), e por isso a borda das faixas passou a ser amostrada a cada 6px.

`buracos.mjs` mede outra coisa e não é veredito: fundo ILHADO dentro da
silhueta, por pose. Nem toda ilha é defeito — o vazio entre a cabeça e o ombro
do BIT é desenho, e quando o braço passa perto ele fecha. Serve para achar
ilha nova e para comparar antes/depois, não para exigir zero.

`lottie.mjs` existe porque palco e Lottie são dois renderizadores lendo a mesma
árvore, e já houve dois defeitos que só existiam no arquivo exportado.

**Conte JUNTAS, não linhas, na varredura.** Ela emite uma linha por par
(osso, path), e o corpo nu tem 43 cópias recortadas contra 5 do rig vestido —
o mesmo defeito rende muito mais linha lá. O número comparável é o de raízes
distintas: hoje 21 juntas no corpo nu contra 24 no rig vestido, pior caso 88px
contra 89px. E o texto de cada achado diz DIFERENÇA DE DESLOCAMENTO entre dois
vizinhos que estão a menos de 25px um do outro em repouso — não a distância
entre eles.

**O 1116 px² que `faixas.mjs` acusa no rig vestido em repouso é geometria
morta.** Conferido com `quempinta.mjs` e no olho: a arte do `p0` passa alguns
pixels além da borda visível da manga, e as faixas cortam essa sobra. A
silhueta que aparece está certa.

## Como ler o código de saída

`compare.mjs` sai com **três** códigos, não dois:

- **`0`** — nada mudou, nem geometria nem pixel.
- **`1`** — comparação rodou e achou diferença (geometria e/ou pixel).
- **`2`** — **não deu para comparar**: `manifest.json` ausente em algum dos
  dois diretórios, ou presente mas inconsistente com o que está de fato em
  `geom/`/`png/` (contagem de arquivos não bate com o que o manifesto
  registrou). Este código existe para que uma captura truncada nunca seja
  aceita em silêncio como se fosse um baseline válido menor — ver seção
  Manifesto abaixo.

Só as mudanças que não devem tocar em nada esperam `0`. Toda mudança
deliberada de geometria sai com `1` **por construção** — o portão dela não é
o código de saída, é conferir que a lista impressa contém exatamente a
diferença prevista e nada além. A linha `RESUMO` no fim da saída separa as
contagens (`geometria N célula(s) diferente(s) | pixel estrito M imagem(ns)
fora da tolerância (trava o portão) | pixel informativo P imagem(ns)
diferente(s) (só relatado, não trava)`) para permitir essa leitura: numa
remoção de segmentos degenerados, por exemplo, o esperado é geometria
diferente com `pixel estrito 0`. A contagem de "pixel informativo" só passa
de `0` quando `--pixel-strict` está em uso e alguma imagem fora do escopo
estrito também diferiu — ver seção `--pixel-strict` acima.

## Manifesto

`capture.mjs` grava `manifest.json` (contagem de células esperada, lista de
ids, PNGs esperados e escritos) **só quando o laço das 27 células termina
inteiro sem lançar**. Uma corrida interrompida no meio (célula 14 de 27, por
exemplo) fecha o browser e o servidor normalmente, mas nunca chega a escrever
o manifesto — `geom/` e `png/` ficam com um subconjunto real de arquivos, e a
ausência do manifesto (ou uma contagem que não bate com ele) é o sinal para
`compare.mjs` recusar a comparação com `exit 2`, em vez de comparar um
diretório truncado como se fosse completo.

Cada execução de `capture.mjs` também limpa o diretório de saída inteiro no
início (`rm` recursivo antes de recriar `geom/`/`png/`), para que uma
tentativa que falhou no meio nunca deixe arquivo velho misturado com o da
tentativa seguinte.

## Determinismo

Existem **três** fontes de tempo ligadas por padrão, não duas — todas
desligadas explicitamente no início da captura, antes de qualquer célula ser
fotografada:

- "Cauda balançando" (wag);
- "Piscar" (blink);
- a animação `idle` (respiração: escala/rotação do torso, balanço de cabeça e
  braços), iniciada por padrão no estado da aplicação e rodando no mesmo
  relógio das duas anteriores.

As três animam a cada frame e tornariam toda captura irrepetível se
continuassem ligadas. Sem desligar as três, nenhuma captura é repetível — a
comparação bit a bit contra o baseline falharia por causa do relógio da
animação, não por causa do rig.

Animações do palco (incluindo essas três) ficam **fora** da matriz de
comparação automática por serem dependentes de tempo — revisão de animação é
olho humano, não portão automático.

## Baseline

`baseline/geom/` é versionado em git (27 arquivos JSON, um por célula da
matriz) — é a referência textual, diffável, que precisa sobreviver entre
sessões de trabalho. Os PNGs de referência **não** são versionados
(`tools/rigcheck/out/` está no `.gitignore`): são regeráveis e pesados. Para
regerar os PNGs de referência a partir do estado limpo do repositório:
`git stash`, capturar em `out/baseline`, `git stash pop`.

## Pose parada não vê o que a animação vê

Poses escolhidas por serem úteis, e não por serem difíceis, podem dar zero de arte órfã enquanto uma animação abre um buraco num quadro intermediário. Por isso `animacao.mjs` varre as animações quadro a quadro (`--quadros`, padrão 12) e `carona.mjs` mede em repouso o tamanho do defeito latente. A densidade de amostragem é o mesmo erro um nível acima: vale subir `--quadros` antes de declarar limpo.
