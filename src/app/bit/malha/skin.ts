// bit/malha/skin.ts — deformação por linear blend skinning
import type { SubLottie } from '../tipos';

// ---- o que corre por dentro da malha --------------------------------------
//
// Um comando de path já lido. `p` guarda ÍNDICES em `pts`, não coordenadas: é
// o que permite deformar cada ponto uma vez só e reescrever todos os comandos
// que o citam. `parse` resolve H/V e o relativo na leitura.
export interface CmdMalha { c: 'M' | 'L' | 'C' | 'Z'; p: number[] }

/** os pesos de um registro: para cada ponto, K ossos e os K pesos deles */
export interface PesosMalha { idx: Int32Array; w: Float64Array }

// A REGIÃO DE UM OSSO TEM DUAS FORMAS, E SÃO MESMO DUAS.
//
// Caixa alinhada aos eixos (o tronco) ou cápsula ao longo do osso (todo o
// resto). Uma tem `box` e `margin`; a outra tem `coreR`, `t0`, `t1` e `narrow`.
// Nenhuma tem os campos da outra, e `maskOf` já decidia entre elas olhando
// `box` — a união só diz isso ao compilador, e com ela o `margin` da caixa e o
// `coreR` da cápsula deixam de ser "talvez indefinido" dentro do próprio ramo.
//
// Vale mais do que evitar uma asserção: `SKIN_REGION` é um bloco de dados de
// trezentas linhas, e quem digita `corR` no lugar de `coreR` ali não vê o erro.
interface RegiaoBase {
  /** o raio de influência: onde o peso chega a zero */
  r: number;
  /** limite lateral: deixa o raio ser grande sem invadir a peça vizinha */
  lim?: number[];
  limM?: number;
  /** um apêndice exclusivo (a cauda) ganha dos ossos do corpo na sobreposição */
  pri?: number;
}

export interface RegiaoCaixa extends RegiaoBase {
  box: number[];
  margin: number;
  coreR?: undefined; t0?: undefined; t1?: undefined; narrow?: undefined;
}

export interface RegiaoCapsula extends RegiaoBase {
  /** o miolo rígido, dentro do qual o peso é cheio */
  coreR: number;
  /** quanto a cápsula passa da base (t0<0) e da ponta (t1>1) do osso */
  t0: number;
  t1: number;
  /** o quanto ela afina antes da base — 0 não afina, 1 fecha */
  narrow?: number;
  box?: undefined; margin?: undefined;
}

/** uma entrada de SKIN_REGION: a forma da influência, sem o eixo */
export type RegiaoOsso = RegiaoCaixa | RegiaoCapsula;

/** a região com o eixo do osso junto — o que makeSkin recebe */
export type SegmentoMalha = RegiaoOsso & {
  name: string;
  /** pivô e ponta do osso, em espaço de repouso */
  a: number[];
  b: number[];
};

// O colapso de um registro para dentro da faixa dele, pré-calculado em repouso:
// para cada ponto, em qual aresta da faixa ele pousa (`iA`), onde nessa aresta
// (`s`), e quanto ainda avança para fora depois de pousar (`f`, 1 = não mexe).
export interface ColapsoMalha {
  faixa: RegistroMalha;
  iA: Int32Array;
  s: Float64Array;
  f: Float64Array;
}

/** um path de <defs> pronto para deformar: geometria, pesos e a saída */
export interface RegistroMalha {
  cmds: CmdMalha[];
  pts: number[][];
  el: SVGPathElement;
  sk: PesosMalha;
  out: Float64Array;
  rel?: ColapsoMalha;
}

/** o que makeSkin devolve: os registros e as duas maneiras de aplicá-los */
export interface Malha {
  segs: SegmentoMalha[];
  recs: RegistroMalha[];
  deform(mats: DOMMatrix[]): void;
  apply(mats: DOMMatrix[]): void;
  byId(id: string): RegistroMalha | undefined;
}

// Skinning linear (LBS) para o traje do BIT: cada ponto do path é influenciado
// pelos ossos mais próximos, então as juntas deformam sem recorte nem brecha.
//
// Três entradas além da geometria, e vale saber qual faz o quê:
//
//   SKIN_REGION  onde cada osso manda (cápsula ou caixa, com banda de mistura)
//   SKIN_BIND    vínculo explícito; lista vazia = a peça fica rígida, porque
//                ela já vive dentro de um <g> que aplica o transform
//   SKIN_REL     de quem é a cópia: `id da arte -> id da faixa de recorte`. Os
//                pontos que caem fora dessa faixa são COLAPSADOS. É o que faz a
//                cópia do braço desenhar só o braço, e não o corpo inteiro que
//                o path original carrega.

function parse(d: string){
  const toks = d.match(/[MLCZmlczHVhv]|-?\d*\.?\d+(?:e-?\d+)?/g) || [];
  const pts: number[][] = [], cmds: CmdMalha[] = [];
  let i = 0, px = 0, py = 0, sx = 0, sy = 0;
  const num = () => parseFloat(toks[i++]);
  const add = (x: number, y: number) => { pts.push([x, y]); return pts.length - 1; };
  while (i < toks.length) {
    const t = toks[i];
    if (t === 'M' || t === 'm') { i++; let x = num(), y = num(); if (t === 'm') { x += px; y += py; }
      cmds.push({ c: 'M', p: [add(x, y)] }); px = sx = x; py = sy = y; }
    else if (t === 'L' || t === 'l') { i++; let x = num(), y = num(); if (t === 'l') { x += px; y += py; }
      cmds.push({ c: 'L', p: [add(x, y)] }); px = x; py = y; }
    else if (t === 'H' || t === 'h') { i++; let x = num(); if (t === 'h') x += px;
      cmds.push({ c: 'L', p: [add(x, py)] }); px = x; }
    else if (t === 'V' || t === 'v') { i++; let y = num(); if (t === 'v') y += py;
      cmds.push({ c: 'L', p: [add(px, y)] }); py = y; }
    else if (t === 'C' || t === 'c') { i++;
      let x1 = num(), y1 = num(), x2 = num(), y2 = num(), x = num(), y = num();
      if (t === 'c') { x1 += px; y1 += py; x2 += px; y2 += py; x += px; y += py; }
      cmds.push({ c: 'C', p: [add(x1, y1), add(x2, y2), add(x, y)] }); px = x; py = y; }
    else if (t === 'Z' || t === 'z') { i++; cmds.push({ c: 'Z', p: [] }); px = sx; py = sy; }
    else i++;
  }
  return { cmds, pts };
}

function distToSeg(x: number, y: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((x - ax) * dx + (y - ay) * dy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const cx = ax + t * dx, cy = ay + t * dy;
  return Math.hypot(x - cx, y - cy);
}

// Pesos com REGIÃO explícita por osso: cada osso só influencia sua própria faixa
// (cápsula ao longo do osso, ou caixa no caso do tronco), com banda de mistura
// suave apenas na junta. Fora da região o peso é zero — o meio da peça fica rígido.
const POW = 2.2, KB = 3, K = KB + 1, EPS = 0.05; // KB ossos + 1 slot "estático"
const cl01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number) => v * v * (3 - 2 * v);

function boxMask(b: number[], m: number, x: number, y: number) {
  const fx = Math.min(cl01((x - (b[0] - m)) / m), cl01(((b[2] + m) - x) / m));
  const fy = Math.min(cl01((y - (b[1] - m)) / m), cl01(((b[3] + m) - y) / m));
  return smooth(Math.min(fx, fy));
}
function maskOf(s: SegmentoMalha, x: number, y: number) {
  // limite lateral opcional: deixa o raio ser grande sem invadir a peça vizinha
  const lim = s.lim ? boxMask(s.lim, s.limM || 10, x, y) : 1;
  if (lim <= 0) return 0;
  if (s.box) {
    return boxMask(s.box, s.margin, x, y) * lim;
  }
  const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1];
  const l2 = dx * dx + dy * dy, L = Math.sqrt(l2);
  const px = x - s.a[0], py = y - s.a[1];
  const t = (px * dx + py * dy) / l2;
  const across = Math.abs((-px * dy + py * dx) / L);
  let ft = 1;
  if (t < 0) ft = cl01(1 - t / s.t0);
  else if (t > 1) ft = cl01(1 - (t - 1) / (s.t1 - 1));
  // além da base do osso (t<0) a cápsula afina, para não invadir o tronco
  const kr = t < 0 ? (s.narrow ?? 0.6) : 1;
  const cR = s.coreR * kr, oR = s.r * kr;
  const fa = across <= cR ? 1 : cl01(1 - (across - cR) / (oR - cR));
  return smooth(ft) * smooth(fa) * lim;
}

// registros com vínculo explícito (as faixas de recorte): seguem só os ossos do próprio
// membro, por distância pura — assim a faixa acompanha o membro e não varre o vizinho
function weightsBound(pts: number[][], segs: SegmentoMalha[], allowed: number[]): PesosMalha {
  const idx = new Int32Array(pts.length * K), w = new Float64Array(pts.length * K);
  const n = segs.length;
  for (let p = 0; p < pts.length; p++) {
    if (!allowed.length) { // vínculo vazio = rígido (parado)
      idx[p * K] = n; w[p * K] = 1;
      for (let k = 1; k < K; k++) { idx[p * K + k] = n; w[p * K + k] = 0; }
      continue;
    }
    const [x, y] = pts[p];
    const sc = allowed.map(b => {
      const s = segs[b];
      return 1 / Math.pow(distToSeg(x, y, s.a[0], s.a[1], s.b[0], s.b[1]) / s.r + EPS, POW);
    });
    const sum = sc.reduce((a, v) => a + v, 0);
    for (let k = 0; k < K; k++) {
      idx[p * K + k] = k < allowed.length ? allowed[k] : n;
      w[p * K + k] = k < allowed.length ? sc[k] / sum : 0;
    }
  }
  return { idx, w };
}

function weightsFor(pts: number[][], segs: SegmentoMalha[]): PesosMalha {
  const idx = new Int32Array(pts.length * K), w = new Float64Array(pts.length * K);
  const n = segs.length, dd = new Float64Array(n);
  for (let p = 0; p < pts.length; p++) {
    const [x, y] = pts[p];
    // prioridade: um apêndice exclusivo (cauda) vence os ossos do corpo na sobreposição
    let pri = 0;
    for (let b = 0; b < n; b++) if (maskOf(segs[b], x, y) > 0) {
      const p = segs[b].pri || 1; if (p > pri) pri = p;
    }
    let mtot = 0;
    for (let b = 0; b < n; b++) {
      const s = segs[b];
      const m = (s.pri || 1) < pri ? 0 : maskOf(s, x, y);
      if (m > mtot) mtot = m;
      dd[b] = m > 0
        ? m / Math.pow(distToSeg(x, y, s.a[0], s.a[1], s.b[0], s.b[1]) / s.r + EPS, POW)
        : 0;
    }
    const pick: number[] = [];
    for (let k = 0; k < KB; k++) {
      let bi = -1, bv = 0;
      for (let b = 0; b < n; b++) if (dd[b] > bv && !pick.includes(b)) { bv = dd[b]; bi = b; }
      if (bi < 0) break;
      pick.push(bi);
    }
    let sum = 0; for (const b of pick) sum += dd[b];
    for (let k = 0; k < KB; k++) {
      const has = k < pick.length && sum > 0;
      idx[p * K + k] = has ? pick[k] : n;
      w[p * K + k] = has ? (dd[pick[k]] / sum) * mtot : 0;
    }
    // O peso que sobra NÃO vai para o slot estático.
    //
    // Ir para o slot estático significa congelar: o ponto fica parado enquanto
    // o vizinho, que caiu dentro de alguma região, se move inteiro. Entre dois
    // pontos vizinhos do contorno isso abre um rasgo — medido em até 248px
    // girando o braço — e é a origem das distorções em movimento e das agulhas
    // que apareciam esticadas pelo palco.
    //
    // O resto vai para o osso MAIS PRÓXIMO. Onde a região já cobre o ponto
    // (mtot = 1) nada muda, então o miolo de cada peça continua rígido como
    // antes; só a franja fora das regiões deixa de ficar para trás.
    let vizinho = -1, melhor = Infinity;
    for (let b = 0; b < n; b++) {
      const s = segs[b];
      const d = distToSeg(x, y, s.a[0], s.a[1], s.b[0], s.b[1]);
      if (d < melhor) { melhor = d; vizinho = b; }
    }
    idx[p * K + KB] = vizinho >= 0 ? vizinho : n;
    w[p * K + KB] = pick.length ? 1 - mtot : 1;
  }
  return { idx, w };
}

// A FOLGA DA FAIXA: a arte colapsada para um pouco DEPOIS da borda, não nela.
//
// Parando exatamente na borda, a arte acabaria onde o recorte acaba e os dois se
// suavizariam no mesmo pixel — a borda passaria a ser desenhada contra o FUNDO
// em vez de contra a arte da faixa vizinha. É a mesma armadilha que a manga já
// tinha (ver kMangaL em base-montar.mjs). 16px é mais que o dobro do passo com
// que as faixas são amostradas (PASSO = 6, silhueta.mjs).
const FOLGA = 16;

// ponto mais próximo da borda do polígono: devolve a aresta (i, i+1), o
// parâmetro dentro dela e a distância. É o que deixa o colapso POUSAR NA BORDA
// em vez de saltar para um vizinho do traçado.
function naBorda(poli: number[][], x: number, y: number) {
  let bi = 0, bs = 0, bd = Infinity;
  for (let i = 0; i < poli.length; i++) {
    const j = (i + 1) % poli.length;
    const ax = poli[i][0], ay = poli[i][1], dx = poli[j][0] - ax, dy = poli[j][1] - ay;
    const l2 = dx * dx + dy * dy;
    let s = l2 ? ((x - ax) * dx + (y - ay) * dy) / l2 : 0;
    s = s < 0 ? 0 : s > 1 ? 1 : s;
    const d = Math.hypot(x - (ax + s * dx), y - (ay + s * dy));
    if (d < bd) { bd = d; bi = i; bs = s; }
  }
  return { i: bi, s: bs, d: bd };
}

function dentroDoPoli(poli: number[][], x: number, y: number) {
  let dentro = false;
  for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
    const xi = poli[i][0], yi = poli[i][1], xj = poli[j][0], yj = poli[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}

export function makeSkin(svg: SVGSVGElement, segs: SegmentoMalha[],
                         bind: Record<string, string[]>, rel: Record<string, string>): Malha {
  const names = segs.map(s => s.name);
  const els = [...svg.querySelectorAll<SVGPathElement>('defs path[id]')];
  const recs: RegistroMalha[] = els.map(el => {
    const r = parse(el.getAttribute('d')!) as unknown as RegistroMalha;
    const b = bind && bind[el.id];
    r.el = el;
    r.sk = b ? weightsBound(r.pts, segs, b.map((n: string) => names.indexOf(n)).filter((i: number) => i >= 0))
             : weightsFor(r.pts, segs);
    r.out = new Float64Array(r.pts.length * 2);
    return r;
  });

  // ---- o colapso por faixa -------------------------------------------------
  //
  // Toda cópia recortada traz o path INTEIRO e conta com o recorte para mostrar
  // só o pedaço certo. Em repouso funciona; em pose não, porque a faixa também
  // é deformada e VIAJA com o osso, enquanto a arte de carona é levada pelo
  // tronco e fica onde estava. A faixa passa por cima dela como uma janela e
  // repinta o vizinho — era a "bola invisível" em volta dos braços, que mudava
  // a cor do casaco por baixo. Medida por tools/rigcheck/carona.mjs.
  //
  // COLAPSAR NÃO É CORTAR, e essa foi a primeira lição. A versão original
  // interrompia o traçado nos pontos de fora (`pen = false`) e recomeçava com um
  // M no próximo de dentro. Isso não esconde nada: quebra o path FECHADO em
  // vários ABERTOS, e o preenchimento fecha cada pedaço com uma corda reta. No
  // corpo do BIT saíam duas lajes amarelas de canto vivo sobre os antebraços.
  //
  // E COLAPSAR PARA UM VIZINHO DO TRAÇADO TAMBÉM NÃO SERVE, que foi a segunda.
  // Mandar cada ponto de fora para o ponto de dentro mais próximo NA ORDEM DO
  // TRAÇADO fecha a peça com uma corda reta entre as duas pontas do trecho que
  // ficou — e essa corda passa por DENTRO da faixa. Onde a borda é a tampa
  // redonda de uma cápsula, a corda corta o semicírculo inteiro: 9765 px² de
  // manga perdidos no ombro, e a pele nua reaparecendo por cima do casaco
  // exatamente ali, porque a pele e a manga não perdiam a mesma coisa.
  //
  // O ponto de fora tem de POUSAR NA BORDA DA FAIXA. Aí o trecho colapsado passa
  // a caminhar sobre a borda em vez de cortá-la, e o que fica dentro é o recorte
  // de verdade — a tampa redonda inclusive. Não custa um vértice a mais: a borda
  // já existe como polígono (é a própria faixa de recorte, deformada pelo mesmo
  // campo), então o destino é uma interpolação entre dois vértices DELA, e
  // deforma junto sem nada de especial.
  //
  //   pouso = lerp(faixa[i], faixa[i+1], s)      onde ela pousa
  //   f     = min(1, FOLGA / distância)          quanto ela ainda avança
  //   saída = pouso + f · (ponto − pouso)
  //
  // f = 1 para quem já está a menos de FOLGA da borda: esse não se mexe, e é o
  // que mantém a arte passando um pouco do corte.
  const porId = new Map(recs.map(r => [r.el.id, r]));
  for (const r of recs) {
    const faixa = rel && rel[r.el.id] && porId.get(rel[r.el.id]);
    if (!faixa || faixa === r) continue;
    const n = r.pts.length, poli = faixa.pts;
    const iA = new Int32Array(n), s = new Float64Array(n), f = new Float64Array(n).fill(1);
    let algum = false;
    for (let p = 0; p < n; p++) {
      const x = r.pts[p][0], y = r.pts[p][1];
      if (dentroDoPoli(poli, x, y)) continue;
      const b = naBorda(poli, x, y);
      if (b.d <= FOLGA) continue;
      iA[p] = b.i; s[p] = b.s; f[p] = FOLGA / b.d; algum = true;
    }
    if (algum) r.rel = { faixa, iA, s, f };
  }
  const nseg = segs.length;
  const M = new Float64Array((nseg + 1) * 6); // último = identidade (estático)
  M[nseg * 6] = 1; M[nseg * 6 + 3] = 1;
  return {
    segs, recs,
    // mats: array de DOMMatrix paralelo a segs
    deform(mats: DOMMatrix[]) {
      for (let b = 0; b < nseg; b++) {
        const m = mats[b];
        M[b * 6] = m.a; M[b * 6 + 1] = m.b; M[b * 6 + 2] = m.c;
        M[b * 6 + 3] = m.d; M[b * 6 + 4] = m.e; M[b * 6 + 5] = m.f;
      }
      for (const r of recs) {
        const { pts, sk, out } = r;
        for (let p = 0; p < pts.length; p++) {
          const x = pts[p][0], y = pts[p][1];
          let ox = 0, oy = 0;
          for (let k = 0; k < K; k++) {
            const b = sk.idx[p * K + k] * 6, wt = sk.w[p * K + k];
            ox += wt * (M[b] * x + M[b + 2] * y + M[b + 4]);
            oy += wt * (M[b + 1] * x + M[b + 3] * y + M[b + 5]);
          }
          out[p * 2] = ox; out[p * 2 + 1] = oy;
        }
      }
      // O colapso é uma SEGUNDA PASSADA, e tem de ser: o ponto pousa na borda da
      // faixa, e a faixa é outro registro — ela precisa já estar deformada. Fica
      // aqui, e não na hora de escrever o `d`, para que tudo que lê `out` (o
      // palco e a exportação Lottie) veja a mesma peça.
      for (const r of recs) {
        if (!r.rel) continue;
        const { iA, s, f, faixa } = r.rel, out = r.out, fo = faixa.out, m = faixa.pts.length;
        for (let p = 0; p < r.pts.length; p++) {
          if (f[p] >= 1) continue;
          const a = iA[p] * 2, b = ((iA[p] + 1) % m) * 2, t = s[p];
          const px = fo[a] + t * (fo[b] - fo[a]), py = fo[a + 1] + t * (fo[b + 1] - fo[a + 1]);
          out[p * 2] = px + f[p] * (out[p * 2] - px);
          out[p * 2 + 1] = py + f[p] * (out[p * 2 + 1] - py);
        }
      }
    },
    apply(mats: DOMMatrix[]) {
      this.deform(mats);
      for (const r of recs) {
        const o = r.out, xy = (i: number) => o[i * 2].toFixed(2) + ' ' + o[i * 2 + 1].toFixed(2) + ' ';
        let d = '', pen = false;
        for (const c of r.cmds) {
          if (c.c === 'Z') { if (pen) d += 'Z'; continue; }
          const end = c.p[c.p.length - 1];
          if (!pen) { d += 'M' + xy(end); pen = true; continue; }
          d += c.c; for (const pi of c.p) d += xy(pi);
        }
        r.el.setAttribute('d', d);
      }
    },
    byId(id: string) { return recs.find(r => r.el.id === id); }
  };
}

// converte os pontos deformados de um registro em shapes Lottie ({i,o,v,c} por subpath)
export function toLottie(rec: RegistroMalha): SubLottie[] {
  const o = rec.out, subs: SubLottie[] = [];
  let cur: SubLottie | null = null;
  const R = (v: number) => Math.round(v * 10) / 10;
  const at = (i: number) => [R(o[i * 2]), R(o[i * 2 + 1])];
  const open = (i: number): SubLottie => {
    const s: SubLottie = { v: [at(i)], i: [[0, 0]], o: [[0, 0]], c: false };
    subs.push(s); return s; };
  for (const c of rec.cmds) {
    if (c.c === 'Z') { if (cur) cur.c = true; continue; }
    const end = c.p[c.p.length - 1];
    // `out` já vem colapsado do deform(), então aqui não há regra a repetir: o
    // que o palco desenha é o que o Lottie exporta. A versão antiga cortava o
    // subpath quando `rel[end]` era falso, e com o colapso por faixa isso vira
    // bug — o destino 0 é um ponto legítimo, e a peça saía partida só no Lottie.
    if (!cur) { cur = open(end); continue; }
    if (c.c === 'M') { cur = open(c.p[0]); }
    else if (c.c === 'L') { cur.v.push(at(c.p[0])); cur.i.push([0, 0]); cur.o.push([0, 0]); }
    else if (c.c === 'C') {
      const c1 = at(c.p[0]), c2 = at(c.p[1]), p = at(c.p[2]);
      const pv = cur.v[cur.v.length - 1];
      cur.o[cur.o.length - 1] = [R(c1[0] - pv[0]), R(c1[1] - pv[1])];
      cur.v.push(p); cur.i.push([R(c2[0] - p[0]), R(c2[1] - p[1])]); cur.o.push([0, 0]);
    }
  }
  return subs;
}
