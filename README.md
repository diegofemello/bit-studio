# BIT Studio

Um rig 2D do mascote BIT que mora num arquivo SVG, deforma por malha no navegador e sai como Lottie.

O rig é `public/bit-rig.svg` (148 paths) e o estúdio é uma aplicação Angular de uma rota só, em TypeScript.
A ferramentaria de teste não tem dependência nenhuma: sobe o próprio servidor estático e dirige o Chrome
da máquina por CDP.

![O estúdio aberto: palco à esquerda, painel à direita](docs/capturas/estudio-painel.png)

## A ideia central: a hierarquia do SVG é a API

Cada coisa que se pretende trocar (rosto, boca, mão, peça de roupa) é um `<g>` com `id` e `data-name`, e o
estúdio descobre o que existe lendo o arquivo. Não há tabela de nomes do lado do JavaScript, para não
existirem duas verdades. Acrescentar uma boca é colar um `<g class="slot" id="slot_mouth_…">` no lugar
certo: o painel e o exportador Lottie a reconhecem sozinhos.

O mesmo vale para a roupa. A seção ROUPA do painel lista as peças pelo atributo `data-roupa` do SVG e só
aparece quando o arquivo carregado tem peça para tirar.

## Poses e expressões

![Pose "Pensativo" com a expressão "Feliz"](docs/capturas/pose-expressao.png)

- **Alças no palco.** As brancas giram uma junta; as amarelas (pulso e tornozelo) são IK de dois ossos:
  arrastar o pulso resolve ombro e cotovelo juntos.
- **Modos de edição.** Mover/girar, Comprimento e Largura (de 0,35× a 2,5× por osso) e `reset`.
- **Expressões.** Sete: Neutro, Feliz, Triste, Bravo, Confuso, Assustado, Emocionado. Cada uma acende uma
  combinação de slots (olhos, sobrancelha, boca, estrelinhas).
- **Poses.** `T-Pose`, seis pré-montadas (Estático padrão, Relaxado (apoio), Mão no bolso, Mãos atrás,
  Braços cruzados, Pensativo) e as suas, guardadas no `localStorage`.
- **Profundidade.** Um rig 2D não tem eixo Z; os botões "Braço esq./dir. atrás" mudam a ordem de pintura do
  braço, e é isso que deixa legíveis mão no bolso, mãos atrás e braços cruzados.
- **Sequência.** Poses adicionadas com `+` viram uma animação, com a duração de cada transição.
- **Animações prontas.** Idle, Acenar e Pensar, mais cauda balançando e piscar.
- **Editor SVG.** Edita pontos, articulações e peças no próprio palco, com salvar no `localStorage`,
  baixar o SVG e desfazer.
- **Dois corpos.** O seletor PERSONAGEM troca o arquivo: `bit-rig.svg` (o BIT vestido) ou `bit-base.svg`
  (`?rig=base`), um corpo em que cueca, calça e casaco tiram e põem.

## Como o corpo deforma

Linear blend skinning (`src/app/bit/malha/skin.ts`): cada ponto de cada path recebe peso dos ossos mais
próximos, então as juntas dobram em vez de estalar. Três tabelas em `src/app/bit/rig/dados.ts` governam isso
(o corpo base tem as suas em `dados-base.ts`):

- `SKIN_REGION`: onde cada osso manda (cápsula ao longo do membro, caixa no tronco), com banda de mistura só
  na junta;
- `SKIN_BIND`: vínculo explícito; lista vazia deixa a peça rígida, porque ela já vive num `<g>` que aplica o
  transform;
- `SKIN_REL`: de quem é cada cópia recortada.

O comportamento mais contraintuitivo está na terceira. Braços, mãos e tronco compartilham um contorno só,
repartido por faixas de recorte, e um path que cruza fronteira ganha uma cópia recortada em cada faixa que
toca. Cada cópia carrega o path inteiro e conta com o recorte para mostrar o pedaço certo; mas a faixa é
deformada pelo mesmo campo de pesos e viaja com o osso, e passa por cima da barriga como uma janela,
repintando o que não é dela. `SKIN_REL` colapsa, na carga, tudo que cai fora da própria faixa.

Ossos, slots, ordem de profundidade e os números medidos estão em [mapa-do-rig.md](mapa-do-rig.md).

## Exportação Lottie

`src/app/bit/lottie/lottie-export.ts` converte rig e keyframes em Lottie `.json`, com parenting e keyframes
reais. A malha deformada é assada em keyframes de path (`malha/skin-export.ts`) numa taxa configurável
(`taxaDeMalha`, 4 a 24 fps, padrão 8), e os grupos entram na ordem de profundidade da hora do export. O
painel exporta Idle, Acenar, Pensar ou a Sequência; "SVG (pose atual)" exporta o quadro.

![Um quadro do Lottie "Acenar", tocado no lottie-web](docs/capturas/lottie-acenar.png)

O quadro acima vem do `bit-acenar.json` exportado pelo próprio estúdio, tocado com `lottie-web` num ponto
intermediário da animação.

## rigcheck: testes visuais por CDP

`tools/rigcheck/` impede que "parece igual" vire veredito. Cada script mede uma coisa e devolve um número;
o detalhe de cada um está em [tools/rigcheck/README.md](tools/rigcheck/README.md).

- **Sem dependência.** `serve.mjs` é um servidor estático em Node puro; `cdp.mjs` fala com o Chrome ou o
  Edge da máquina pelo protocolo DevTools (`CHROME_PATH` se ele não for achado).
- **Constrói se precisar.** Antes de medir, compara a data de `dist/` com a do arquivo mais novo em `src/` e
  `public/`, e roda `ng build` se o build estiver atrás.
- **Baselines de geometria.** `baseline/geom/` guarda 27 JSON (um por célula da matriz pose × mão ×
  expressão): o `d` de cada path de `<defs>`, os stops dos gradientes e uma assinatura da árvore renderizada.
  `compare.mjs` compara de forma exata.
- **Animação quadro a quadro.** Pose parada não vê o que a animação vê; `animacao.mjs` varre os quadros e
  `carona.mjs` mede o defeito latente em repouso.

```
node tools/rigcheck/integridade.mjs        # referência quebrada, id repetido (sem navegador)
node tools/rigcheck/edtest.mjs             # o editor, pela UI real
node tools/rigcheck/lottie.mjs             # o arquivo exportado
node tools/rigcheck/animacao.mjs --rig base --quadros 24
node tools/rigcheck/buracos.mjs --rig base
node tools/rigcheck/foto.mjs saida.png --rig base --pose '{"bone_armR":115}'
```

## Como rodar

```
npm ci
npm start
```

e abrir <http://localhost:4200/>. `?rig=base` abre o corpo com roupa trocável. `npm run build` gera
`dist/bit-studio/`. Os portões do rigcheck não usam o dev server: cada um constrói e serve o próprio build
(`RIG_URL=http://localhost:4200/` aponta para um servidor já rodando, mas não serve para gerar baseline).

Para reconstruir o corpo base e as roupas a partir da arte plana:

```
node tools/rigcheck/roupa-extrair.mjs
node tools/rigcheck/base-montar.mjs --roupa cueca --roupa calca --roupa casaco
```

## Estrutura

```
public/               servido na raiz da aplicação
  bit-rig.svg         o BIT vestido
  bit-base.svg        corpo + cueca, calça e casaco (gerado)
  roupas/*.svg        as peças extraídas, no mesmo espaço de repouso
  referencia/         arte plana de referência e extrações antigas
src/app/
  estudio/            o componente: template, estilo e boot
  bit/tipos.ts        o contrato: EstadoUI, DadosRig, ValsPainel, Estudio
  bit/rig/            ossos, regiões, ordem de pintura, poses, expressões, animações
  bit/estudio/        pose, vista, editor, painel, exportação
  bit/malha/          skin.ts (linear blend skinning) e skin-export.ts
  bit/lottie/         conversor rig + keyframes para Lottie .json
tools/rigcheck/       portões, montadores e baselines
mapa-do-rig.md        como o rig é por dentro, e por quê
```

A lógica do estúdio fica em módulos de `bit/estudio/`, cada um um corpo de classe que exporta seu protótipo;
`misturar()` copia os métodos para o componente, e `export interface X extends Estudio` no pé de cada arquivo
diz ao compilador que `this` é o componente. O `strict` está ligado em tudo, sem `@ts-nocheck`.

## O que ainda falta, e é arte

- **Debaixo da cueca não há corpo.** Montando com `--nu`, o lugar da peça fica preto: é o contorno
  aparecendo onde nenhuma arte de corpo cobre.
- **O braço nu é mais peludo que a manga.** Os tufos do corpo novo furam a silhueta da manga e sobra uma
  tira amarela na borda externa do braço.

## Licença

O código é MIT (veja [LICENSE](LICENSE)). **A arte do mascote BIT (os SVGs em `public/`) não entra na MIT:
todos os direitos reservados.**

## Autor

Diego Mello: [diegomello.me](https://diegomello.me) ·
[LinkedIn](https://www.linkedin.com/in/diegofemello/) · [GitHub](https://github.com/diegofemello)

---

## English

BIT Studio is a 2D rig of the BIT mascot that lives in a single SVG file (`public/bit-rig.svg`), deforms
through a mesh (linear blend skinning) in the browser and exports to Lottie. It is a one-route Angular app.

The SVG hierarchy is the API: every swappable part (face, mouth, hand, garment) is a `<g>` with `id` and
`data-name`, and the studio discovers what exists by reading the file, with no name table in JavaScript.

`tools/rigcheck/` is a dependency-free visual test harness: a static server plus the local Chrome driven over
CDP, with exact geometry baselines in `baseline/geom/` and frame-by-frame animation checks.

Run it with `npm ci && npm start` and open <http://localhost:4200/>. The code is MIT; the mascot artwork in
`public/` is **not** covered by the MIT license: all rights reserved.
