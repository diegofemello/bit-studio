// bit/estudio/estado.ts — o que nasce junto com cada montagem do estúdio
//
// São FUNÇÕES, não objetos prontos: cada montagem precisa dos seus. Um literal
// compartilhado no módulo faria a pose de uma sessão continuar valendo na
// seguinte — o mesmo motivo pelo qual os dados do rig entram por
// structuredClone (ver bit/rig/dados.ts).
//
// A divisão entre os dois é o que passa por setState e o que não passa:
// mudar `inicial` redesenha o painel; mudar um campo de `campos` acontece a cada
// quadro e não pode disparar render nenhum.
import type { EstadoUI } from '../tipos';

// estado do painel: ao mudar, o painel redesenha
export const inicial = (): EstadoUI => ({
  poses: [], seq: [], anim: 'idle', expr: 'neutro', handL: 'open', handR: 'open',
  // roupaOff guarda o que está TIRADO, não o que está vestido: assim uma
  // peça nova entra no arquivo já vestida, sem passar por aqui.
  roupaOff: [],
  wag: false, hideTail: false, blink: true, poseName: '', ready: false, mode: 'move', info: '',
  // edOpen é LISTA: a árvore de camadas tem profundidade (Cabeça > Rosto >
  // Boca > Boca: sorriso), então mais de um nível fica aberto ao mesmo tempo.
  editor: false, edMode: 'points', edOpen: [], edSelKey: null, edSelGroup: null });

// campos crus: mexidos a cada quadro, fora do setState
export const campos = () => ({
  pose: {}, zback: {}, svg: null, overlay: null, handleEls: {},
  animT: 0, lastTs: 0, blinkTimer: 0, blinkClosed: false, drag: null, exp: null });
