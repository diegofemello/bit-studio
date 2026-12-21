import type { Malha, RegiaoOsso } from './malha/skin';
import type * as LottieExport from './lottie/lottie-export';
import type * as SkinExport from './malha/skin-export';

// bit/tipos.ts — o contrato do estúdio, num lugar só.
//
// POR QUE ELE EXISTE, E POR QUE NÃO É CIRCULAR
//
// Os módulos de bit/estudio são corpos de classe puros que `misturar()` copia
// para o protótipo do componente: `this`, ali, é o componente inteiro, não o
// módulo. Em JavaScript isso funcionava porque `this` se resolve na chamada; em
// TypeScript é preciso DIZER o que `this` é, e cada módulo diz com uma linha:
//
//     export interface Vista extends Estudio {}
//
// que funde a declaração com a classe e dá a todo método o contrato completo.
// A tentação é montar `Estudio` a partir dos módulos (`extends Vista, Pose, …`),
// e não dá: `Vista extends Estudio` e `Estudio extends Vista` é herança
// circular, que o TypeScript recusa. Então `Estudio` é escrito à mão, e é ele o
// documento — a lista do que o estúdio é, que antes só existia espalhada.
//
// AS ASSINATURAS DOS 86 MÉTODOS SAEM DOS PRÓPRIOS MÓDULOS, por extração e não
// por transcrição — um script lê os corpos das classes e reescreve a lista
// abaixo. Elas nasceram frouxas (`(...args: any[]): any`, o bastante para
// garantir que ninguém chame um método que não existe) e apertaram quando cada
// módulo perdeu o `@ts-nocheck`: hoje quem chama `applyPose` com o argumento
// errado ouve o compilador.
//
// O tipo de RETORNO continua `any` onde o método não o declara, e não é
// descuido: escrevê-lo aqui à mão criaria uma segunda verdade, que envelhece
// calada. Anotar o retorno no método faz esta lista aprendê-lo sozinha.

// ---- o que o rig traz -----------------------------------------------------

export interface Osso {
  pivot: number[];
  tip: number[];
  parent?: string | null;
  // Calculados por computeAxes(), não digitados — por isso opcionais aqui: o
  // bloco de dados não os traz. Depois do boot eles sempre existem, e é por
  // isso que quem os lê usa `!`: computeAxes roda no componentDidMount, antes
  // de qualquer conta de pose.
  axis?: number;
  len?: number;
  [k: string]: unknown;
}

export interface DadosRig {
  BONES: Record<string, Osso>;
  SKIN_BONES: string[];
  /** a forma da influência de cada osso — caixa ou cápsula (ver malha/skin.ts) */
  SKIN_REGION: Record<string, RegiaoOsso>;
  /** vínculo explícito; lista vazia deixa a peça rígida */
  SKIN_BIND: Record<string, string[]>;
  SKIN_GROUPS: GrupoMalha[];
  SKIN_REL: Record<string, string>;
  Z_GROUPS: string[][];
  Z_KEY: Record<string, number>;
  CHAINS: Record<string, Cadeia>;
  HANDLES: Alca[];
  REST: Record<string, Record<string, number>>;
  REST_Z: Record<string, unknown>;
  /** as poses pré-montadas, por nome — o `name` vem da chave */
  PRESETS: Record<string, Omit<PoseSalva, 'name'>>;
  EXPR: Record<string, ExprRig>;
  ANIMS: Record<string, AnimRig>;
  EDLBL: Record<string, string>;
}

// ---- o estado que redesenha o painel --------------------------------------
//
// A divisão entre isto e `Campos` é o que passa por setState e o que não passa:
// mudar `EstadoUI` redesenha o painel; mudar um campo acontece a cada quadro e
// não pode disparar render nenhum.

// Uma pose salva — e o campo é `bones`, não `pose`. A primeira versão desta
// interface dizia `pose`, e o erro só apareceu quando painel.ts tentou
// concatenar as pré-montadas com as do usuário. Contrato escrito à mão erra
// como qualquer coisa escrita à mão; a diferença é que aqui o compilador cobra.
export interface PoseSalva {
  name: string;
  /** só os ossos que saem do repouso; o resto é implícito */
  bones: Record<string, Record<string, number>>;
  /** a profundidade da hora em que a pose foi salva */
  z?: Record<string, unknown>;
  hands?: string;
  /** as pré-montadas carregam esta marca; as do usuário, não */
  preset?: boolean;
}
// `dur` é o que o campo de texto tem AGORA, e por isso aceita string: enquanto
// se digita "1." o valor não é número, e converter na hora daria NaN. Quem lê
// converte — `seqTracks` chama parseFloat.
export interface PassoSeq { name: string; dur: number | string; [k: string]: unknown }

export interface EstadoUI {
  poses: PoseSalva[];
  seq: PassoSeq[];
  /** o nome da animação tocando, ou vazio/null quando parada */
  anim: string | null;
  expr: string;
  handL: string;
  handR: string;
  /** guarda o que está TIRADO, não o que está vestido */
  roupaOff: string[];
  wag: boolean;
  hideTail: boolean;
  blink: boolean;
  poseName: string;
  ready: boolean;
  mode: string;
  info: string;
  editor: boolean;
  edMode: string;
  /** é LISTA: a árvore de camadas tem profundidade */
  edOpen: string[];
  edSelKey: string | null;
  edSelGroup: string | null;
  /** escrito por setViewBox */
  zoom?: number;
  bg?: string;
  /** o fundo escolhido no canto do palco */
  stageBg?: string;
  seqPlaying?: boolean;
}

// Uma alça do palco. `type` diz o que o arrasto faz: 'rot' gira a junta,
// 'ik' resolve os dois ossos da cadeia. `st` é o osso que os modos de
// comprimento e largura esticam, que nem sempre é o mesmo de `bone`.
export interface Alca {
  id: string;
  bone: string;
  type: 'rot' | 'ik';
  /** onde a alça pousa, em espaço de repouso do osso */
  grab: number[];
  st: string;
  chain?: string;
}

/** uma cadeia de IK de dois ossos; `base` é o ângulo de repouso do de cima */
export interface Cadeia {
  parent: string | null;
  upper: string;
  fore: string;
  base: number;
}

// O arrasto de uma alça, e são três em um: girar (a0/r0), esticar (stretch/
// al0/ac0/s0) e IK, que não precisa guardar nada além da alça.
export interface ArrastoAlca {
  h: Alca;
  a0?: number; r0?: number;
  stretch?: string; al0?: number; ac0?: number;
  s0?: { sl: number; sw: number };
}

// Dois apelidos que os módulos usavam localmente e a interface `Estudio`
// precisa, porque as assinaturas dela saem dos corpos deles.
/** a pose de todos os ossos: por osso, r/tx/ty/sl/sw */
export type PoseOssos = Record<string, Record<string, number>>;
/** um elemento de geometria do rig: path, rect, circle ou ellipse */
export type Geom = SVGElement;

/** o viewBox do palco, nos quatro números que o SVG quer */
export interface Enquadre { x: number; y: number; w: number; h: number }

// ---- a malha assada, e o formato do Lottie --------------------------------
//
// Um subcaminho no formato do Lottie: vértices, e as alças de entrada e saída
// de cada um, em coordenadas RELATIVAS ao vértice. `c` fecha o traçado.
export interface SubLottie { v: number[][]; i: number[][]; o: number[][]; c: boolean }

/** uma peça de SKIN_GROUPS: a faixa que recorta e os <use> que ela revela */
export interface GrupoMalha { id: string; clipId?: string | null; useIds: string[] }

/** um quadro assado: o instante, e os subcaminhos de cada path por id */
export interface AmostraMalha { t: number; shapes: Record<string, SubLottie[]> }

// Um nó do JSON do Lottie. A forma é do FORMATO, não nossa: descrevê-la em
// TypeScript seria transcrever a especificação da Bodymovin inteira para ganhar
// verificação sobre um objeto que sai daqui direto para JSON.stringify. O que
// vale checar — os ids do rig, os grupos, as amostras — está tipado acima.
export type NoLottie = Record<string, unknown>;

/** um keyframe: instante, valor, e as alças de interpolação quando há próxima */
export interface ChaveLottie {
  t: number;
  s: unknown[];
  i?: { x: number[]; y: number[] };
  o?: { x: number[]; y: number[] };
}

/** campos crus: mexidos a cada quadro, fora do setState */
export interface Campos {
  pose: Record<string, Record<string, number>>;
  zback: Record<string, unknown>;
  svg: SVGSVGElement;
  overlay: SVGGElement | null;
  handleEls: Record<string, SVGElement>;
  animT: number;
  lastTs: number;
  blinkTimer: number;
  blinkClosed: boolean;
  drag: ArrastoAlca | null;
  /** os dois módulos pesados, guardados no boot para não reimportar por quadro */
  exp: typeof LottieExport | null;
}

// ---- o que o painel desenha ----------------------------------------------
//
// renderVals() devolve um objeto plano e o template desenha contra ele. Era
// assim no framework antigo e continua sendo, por um motivo que sobreviveu à
// migração: a decisão de como um chip fica quando está ligado mora em painel.ts,
// junto com o resto do painel, e não repartida entre uma classe de CSS e um
// `if` no template.
//
// Esta interface é a lista do que o template pode pedir. Ela existe porque o
// `noPropertyAccessFromIndexSignature` do projeto recusa `vals.qualquerCoisa` —
// e recusar é o certo: um nome errado aqui é um botão que some sem erro.

export type Acao = (e?: Event) => void;

// Um botão do painel. `style` é obrigatório porque o estilo de um chip DIZ o
// estado dele — aceso ou apagado — e um chip sem estilo é um estado invisível.
export interface Chip {
  label?: string;
  title?: string;
  style: string;
  on: Acao;
}

// Os de exportar são a exceção, e por isso têm tipo próprio em vez de afrouxar
// o Chip: eles não têm estado nenhum para mostrar. Quem os desenha usa a classe
// `btn-secundario` da folha de estilo, não um style calculado.
export interface Botao { label: string; title?: string; on: Acao }

export interface FilaCamada {
  linha: string;
  swatch: string;
  style: string;
  label: string;
  eye: string;
  onSelect: Acao;
  onVis: Acao;
}

// Uma linha da árvore de camadas, ACHATADA: a hierarquia inteira vira lista e
// cada linha carrega a própria profundidade em `nivel`. `label`, `aberto` e
// `vazio` só existem em linha de grupo.
export interface LinhaArvore {
  tipo: 'grupo' | 'peca';
  el: Element;
  chave: string;
  nivel: number;
  label?: string;
  aberto?: boolean;
  vazio?: boolean;
}

// ---- o que o editor de geometria manipula ---------------------------------
//
// Um comando de path já lido: a letra, e os pontos em coordenadas ABSOLUTAS —
// `parseD` resolve H/V e o relativo na leitura, então daqui para a frente não
// existe mais comando relativo. `Z` vem com `pts` vazio.
export interface ComandoPath { c: 'M' | 'L' | 'C' | 'Q' | 'Z'; pts: number[][] }

// A PILHA DE DESFAZER, também por união. `undo()` já era um `switch` sobre
// `type`; agora cada ramo enxerga só o que aquele passo guardou.
export interface UndoD { type: 'd'; el: SVGElement; d: string | null }
export interface UndoGeom { type: 'geom'; items: { el: SVGElement; at: Record<string, string> }[] }
/** o elemento voltou a existir: `next` é onde reinseri-lo */
export interface UndoEl { type: 'el'; el: SVGElement; parent: Node | null; next: Node | null }
/** o elemento não devia existir: some de novo */
export interface UndoDel { type: 'del'; el: SVGElement }
export interface UndoBones { type: 'bones'; data: Record<string, { pivot: number[]; tip: number[] }> }
export interface UndoMulti { type: 'multi'; entries: PassoUndo[] }

export type PassoUndo = UndoD | UndoGeom | UndoEl | UndoDel | UndoBones | UndoMulti;

// O ARRASTO DO EDITOR É QUATRO COISAS, E SÃO MESMO QUATRO.
//
// Arrastar um ponto de um path, o centro de uma primitiva, uma articulação, ou
// uma peça inteira — cada um guarda o que só ele precisa. Enquanto isto era
// `{type: string; [k: string]: unknown}`, `edMove` e `edUp` liam tudo como
// `unknown` e a saída fácil seria um `as any` no topo dos dois métodos, que é
// @ts-nocheck com outro nome. A união diz o que cada ramo tem, e o `if` que já
// existia sobre `D.type` passa a ser o que estreita.
interface ArrastoBase { last: DOMPoint }

/** um ponto (âncora ou alça de controle) de um path */
export interface ArrastoPonto extends ArrastoBase {
  type: 'pt';
  /** índice do comando e do ponto dentro dele */
  ci: number; k: number;
  dot: SVGElement;
  start: DOMPoint;
  /** distingue clique de arrasto: sem `moved`, soltar seleciona em vez de mover */
  moved: boolean;
  shift: boolean;
}

/** o centro de uma primitiva (rect/elipse), que não tem pontos para pegar */
export interface ArrastoCentro extends ArrastoBase { type: 'center'; dot: SVGElement }

/** uma articulação, com os pivôs coincidentes que andam junto */
export interface ArrastoPivo extends ArrastoBase {
  type: 'pv';
  bone: string;
  which: 'pivot' | 'tip';
  linked: string[][];
}

/** uma peça inteira; `moved` acumula para assar na geometria ao soltar */
export interface ArrastoGrupo extends ArrastoBase {
  type: 'group';
  targets: SVGElement[];
  moved: number[];
}

export type ArrastoEditor = ArrastoPonto | ArrastoCentro | ArrastoPivo | ArrastoGrupo;

// O que `seqTracks()` monta e o que ANIMS traz têm a MESMA forma — duração e,
// por osso, uma curva por propriedade (r, tx, ty, sy…) como pares [t, valor].
// É o que deixa `exportLottie` tratar a sequência do usuário e uma animação
// pré-montada pelo mesmo caminho.
export interface TrilhasSeq { dur: number; tracks: Record<string, Record<string, number[][]>> }
export interface AnimRig extends TrilhasSeq { loop?: boolean }

/** uma expressão: quais slots ela acende */
export interface ExprRig { eyes: string; brows: string | null; mouth: string; stars: boolean }

export interface FilaPose { name: string; apply: Acao; addSeq: Acao; del: Acao }
export interface FilaSeq { name: string; dur: number | string; onDur: (e: Event) => void; del: Acao }

export interface ValsPainel {
  stageBg: string;
  bgChips: Chip[];
  zoomIn: Acao; zoomOut: Acao; zoomReset: Acao; zoomPct: string;
  animChips: Chip[];
  rigChips: Chip[];
  modeChips: Chip[];
  resetScale: Acao;
  hint: string;
  temRoupa: boolean;
  roupaChips: Chip[];
  depthChips: Chip[];
  exprChips: Chip[];
  toggleWag: Acao; wagStyle: string;
  toggleHideTail: Acao; hideTailStyle: string;
  toggleBlink: Acao; blinkStyle: string;
  toggleHandL: Acao; handLStyle: string; handLLabel: string;
  toggleHandR: Acao; handRStyle: string; handRLabel: string;
  poseName: string;
  onPoseName: (e: Event) => void;
  savePose: Acao;
  poseRows: FilaPose[];
  resetPose: Acao;
  seqRows: FilaSeq[];
  playSeq: Acao; seqPlayStyle: string; clearSeq: Acao;
  exportChips: Botao[];
  // editor
  toggleEditor: Acao; editorStyle: string; editorLabel: string; editorOn: boolean;
  edSave: Acao; edDownload: Acao; edDiscard: Acao; edRestore: Acao;
  edModeChips: Chip[];
  edXformChips: Chip[];
  edHint: string;
  edLayerRows: FilaCamada[];
}

/** as props que o estúdio antigo declarava no data-props do <script> */
export interface PropsEstudio {
  mostrarControles: boolean;
  velocidade: number;
  taxaDeMalha: number;
}

// ---- o núcleo que o componente entrega aos módulos ------------------------
//
// Estes cinco eram o framework inteiro que os módulos enxergavam — 91 leituras
// de `state`, 65 `setState`, 4 `forceUpdate`, 4 `stageRef`, 3 `props`. É essa
// superfície minúscula que o componente Angular reimplementa, e é por isso que
// os 18 módulos atravessaram a migração sem terem o corpo reescrito.
export interface Nucleo extends DadosRig, Campos {
  state: EstadoUI;
  props: PropsEstudio;
  stageRef: { current: HTMLElement | null };
  setState(parcial: Partial<EstadoUI>, depois?: () => void): void;
  forceUpdate(): void;

  // campos que nascem ao longo da montagem
  bones: Record<string, { el: Element | null }>;
  skin: Malha | null;
  skinExp: typeof SkinExport | null;
  view: Enquadre | null;
  panDrag: { x: number; y: number } | null;
  raf: number;
  loop: (ts: number) => void;
  onVis?: () => void;
  keyBound?: (e: KeyboardEvent) => void;

  // o que o editor de geometria segura enquanto está aberto
  edOverlay: SVGGElement | null;
  edSelEl: SVGElement | null;
  edMultiSel: SVGElement[];
  edCmds: ComandoPath[] | null;
  edPtSel: Set<number>;
  edUndo: PassoUndo[];
  edDrag: ArrastoEditor | null;
  /** a peça que `Mesclar` tomou por base, para o Ctrl+Z saber desfazer */
  edMerge_base: SVGElement | null;

  /** a sequência tocando agora, ou null quando parada */
  seqPlay: TrilhasSeq | null;
}

// A ASSINATURA DE ÍNDICE SAIU DAQUI, e a saída foi o passo que valeu mais.
//
// Enquanto existia `[extra: string]: unknown`, todo campo não listado passava —
// e passava como `unknown`, o que fazia `this.edOverlay.remove()` virar erro de
// tipo em vez de erro de nome. Eram duas famílias inteiras de erro (TS4111 e
// "objeto é unknown") vindas da mesma frouxidão. Listar os dez campos do editor
// acima resolveu as duas de uma vez, e agora um nome errado é erro de nome.

export interface Estudio extends Nucleo {
  // vista
  k(): any;
  setViewBox(v: Enquadre): any;
  onWheel(e: WheelEvent): any;
  zoomBy(f: number): any;
  startPan(e: PointerEvent): any;

  // pose
  artM(b: string, p: PoseOssos): any;
  deltaOf(b: string, p: PoseOssos): any;
  localM(b: string, p: PoseOssos): any;
  worldM(b: string, p: PoseOssos): any;
  boneM(b: string, p: PoseOssos): any;
  applyDOM(p: PoseOssos): any;
  applyZ(): any;
  repaint(): any;
  poseAt(anim: TrilhasSeq | null | undefined, t: number): PoseOssos;
  effectivePose(): any;
  tick(dt: number): any;
  buildOverlay(): any;
  updateHandles(p: PoseOssos): any;
  svgPoint(e: {clientX: number; clientY: number}): any;
  axisCoords(bone: string, pt: DOMPoint): any;
  segLen(b: string): any;
  onDown(e: PointerEvent): any;
  onMove(e: PointerEvent): any;
  updateCursor(): any;
  setSlot(id: string, on: boolean): any;
  setEyes(mode: string): any;
  applyExpr(name: string): any;
  applyHands(): any;
  roupas(): any;
  applyRoupa(): any;
  stopAnim(bake: boolean): any;
  setAnim(name: string): any;
  capturePose(): any;
  savePoses(poses: PoseSalva[]): any;
  allPoses(): PoseSalva[];
  applyPose(p: PoseSalva): any;
  seqTracks(): TrilhasSeq | null;

  // painel
  renderVals(): ValsPainel;

  // montagem
  remontarMalha(): any;
  computeAxes(): any;
  componentDidMount(): any;
  componentWillUnmount(): any;
  componentDidUpdate(): any;

  // exportar
  download(name: string, text: string, mime: string): any;
  stretchOpts(): any;
  slotStateNow(): any;
  exportSVG(): any;
  exportLottie(kind: string): any;
  bakeSkin(json: NoLottie, anim: TrilhasSeq): any;

  // editor-arvore
  serializeRig(): any;
  edRotulo(el: Element): any;
  edChildLabel(el: SVGElement): any;
  edAlvoDe(el: Element): any;
  edArvore(): LinhaArvore[];

  // editor-modo
  onKey(e: KeyboardEvent): any;
  enterEditor(): any;
  reloadRig(): any;
  exitEditor(): any;

  // editor-tela
  drawEditor(): any;
  edSelectPath(el: Geom, additive: boolean): any;
  edSelectGroup(id: string): any;
  edAbrirAte(el: Geom): any;
  edMoveTargets(): Geom[];
  edDown(e: PointerEvent): any;
  edMove(e: PointerEvent): any;
  edUp(): any;

  // editor-geometria
  pushUndo(entry: PassoUndo): any;
  geomSnap(el: Geom): any;
  bonesSnap(): any;
  undo(): any;
  toPathD(el: Geom): string | null;
  edMerge(): any;
  edDuplicate(): any;
  edAddPoint(): any;
  edDeleteElement(): any;
  edDeletePoints(): any;
  parseD(d: string): ComandoPath[];
  serializeD(cmds: ComandoPath[]): any;
  anchorBefore(cmds: ComandoPath[],ci: number): any;
  translateEl(el: Geom,dx: number,dy: number): any;
  edGeomEls(el: Geom): Geom[];
  edBBox(els: Geom[]): any;
  edToPath(el: Geom): Geom | null;
  edXformAlvos(): any;
  edAssar(els: Geom[], fn: (x: number, y: number)=>number[], precisaPath: boolean): any;
  edXform(tipo: string, valor: number): any;
  edReordenar(dir: string): any;
}
