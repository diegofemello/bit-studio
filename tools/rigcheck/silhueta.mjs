// tools/rigcheck/silhueta.mjs — as formas que viram faixa de recorte.
//
// TODA BORDA DE FAIXA É AMOSTRADA, e o motivo é o mesmo em todas elas:
// skin.js deforma VÉRTICES, e o segmento entre dois vértices continua reto.
// Uma faixa de quatro cantos deforma no quadrilátero dos cantos movidos — não
// na deformação da faixa. A arte, com centenas de pontos, acompanha o campo de
// pesos; uma borda de quatro pontos corta em linha reta por cima dela.
//
// E repouso não vê nada disso: com quatro cantos, repouso dá zero de arte órfã
// e a pose dá milhares. Por isso a densificação vive aqui, num lugar só, e
// nenhuma faixa nova pode esquecer dela.
//
// A SEGUNDA REGRA, que não é geométrica: todo vértice tem de cair DENTRO da
// região do osso que deve movê-lo. Vértice fora de toda SKIN_REGION não fica
// parado — skin.js manda o peso que sobra para o osso mais próximo, inteiro. Os
// cantos do tronco já colaram no braço uma vez e viajaram 266px ao girá-lo.
// Quem escolhe os números confere isso; as funções aqui só desenham.
export const PASSO = 6;

const reta = (pts, ax, ay, bx, by) => {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / PASSO));
  for (let i = 0; i < n; i++) pts.push([ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n]);
};

// polígono de vértices soltos -> polígono denso, arestas incluindo o fechamento
export const poliDenso = (v) => {
  const p = [];
  for (let i = 0; i < v.length; i++) reta(p, v[i][0], v[i][1], v[(i + 1) % v.length][0], v[(i + 1) % v.length][1]);
  return p;
};

// cápsula: [base, ponta] do eixo + raio. Pontas arredondadas — é a forma de um
// membro, e é o que mantém a borda dentro do domínio do próprio osso.
export const poliCapsula = ([[ax, ay], [bx, by]], r) => {
  const L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L;
  const nx = -uy, ny = ux, base = Math.atan2(ny, nx);      // normal à esquerda do eixo
  const p = [], na = Math.max(3, Math.ceil((Math.PI * r) / PASSO));
  reta(p, ax + nx * r, ay + ny * r, bx + nx * r, by + ny * r);
  for (let i = 0; i < na; i++) { const a = base - (Math.PI * i) / na; p.push([bx + r * Math.cos(a), by + r * Math.sin(a)]); }
  reta(p, bx - nx * r, by - ny * r, ax - nx * r, ay - ny * r);
  for (let i = 0; i < na; i++) { const a = base + Math.PI - (Math.PI * i) / na; p.push([ax + r * Math.cos(a), ay + r * Math.sin(a)]); }
  return p;
};

// BANDA VARRIDA: a cápsula não serve para a perna de uma calça, por duas razões.
// A perna DOBRA no joelho (dois ossos, dois eixos), e as pontas de uma peça de
// roupa são retas — cintura e barra são costuras horizontais, não domos. Então
// aqui o eixo é uma polilinha e cada vértice leva o próprio par de raios
// (esquerdo, direito): a barra de uma calça é mais larga que a cintura do mesmo
// lado, e um raio só obrigaria a maior dos dois em toda a extensão — que é
// exatamente como um vértice sai da região do osso e cola no vizinho.
//
// eixo: [[x, y, rEsq, rDir], ...] em ordem, do topo para a barra.
export const bandaVarrida = (eixo) => {
  const n = eixo.length;
  const seg = (a, b) => { const dx = eixo[b][0] - eixo[a][0], dy = eixo[b][1] - eixo[a][1];
    const L = Math.hypot(dx, dy); return [-dy / L, dx / L]; };   // normal à esquerda
  const normal = (i) => {
    const a = i > 0 ? seg(i - 1, i) : null, b = i < n - 1 ? seg(i, i + 1) : null;
    if (!a) return b;
    if (!b) return a;
    const nx = a[0] + b[0], ny = a[1] + b[1], L = Math.hypot(nx, ny);
    return [nx / L, ny / L];                                     // bissetriz na dobra
  };
  const lado = (i, r) => { const [nx, ny] = normal(i);
    return [eixo[i][0] + nx * r, eixo[i][1] + ny * r]; };
  const esq = eixo.map((v, i) => lado(i, v[2]));
  const dir = eixo.map((v, i) => lado(i, -v[3]));
  return [...esq, ...dir.reverse()];                             // tampas retas nas pontas
};

// TETO: o decote de uma peça é UMA curva, e toda faixa dela obedece.
//
// Recortar a faixa do tronco não basta, e isso custou uma tentativa inteira:
// cada cópia recortada carrega a silhueta INTEIRA da peça, e as duas mangas se
// dividem o peito e o pescoço entre si — medido na altura do queixo,
// kMangaL pinta até x=470 e kMangaR dali para a direita, e kCasaco não aparece
// em pixel nenhum. Cortar só kCasaco não mudou nada.
//
// Então o corte não é forma de faixa, é limite de PEÇA: uma polilinha que
// nenhum ponto de borda pode ultrapassar para cima, aplicada depois da
// densificação. Cápsula continua cápsula onde o teto não alcança, e a mesma
// curva serve as três faixas sem ser redigitada.
//
// Fora do intervalo da polilinha não há limite — o teto descreve o decote, não
// o topo do mundo.
export const sobTeto = (pts, teto) => {
  const n = teto.length;
  return pts.map(([x, y]) => {
    if (x < teto[0][0] || x > teto[n - 1][0]) return [x, y];
    let i = 0;
    while (i < n - 2 && teto[i + 1][0] < x) i++;
    const [ax, ay] = teto[i], [bx, by] = teto[i + 1];
    const lim = bx === ax ? Math.min(ay, by) : ay + ((x - ax) / (bx - ax)) * (by - ay);
    return y < lim ? [x, lim] : [x, y];
  });
};

// forma -> atributo `d`. Aceita as três descrições que as faixas usam.
export const contorno = (f) => {
  const bruto = f.poli ? poliDenso(f.poli)
    : f.eixo ? poliDenso(bandaVarrida(f.eixo))
    : poliCapsula(f.capsula, f.r);
  const pts = f.teto ? sobTeto(bruto, f.teto) : bruto;
  return 'M' + pts.map(([x, y]) => `${+x.toFixed(1)} ${+y.toFixed(1)}`).join('L') + 'Z';
};

// caixa envolvente da faixa, para decidir QUAIS paths entram nela
export const envolve = (f) => {
  const pts = f.poli || (f.eixo ? bandaVarrida(f.eixo) : null);
  if (pts) return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])),
                   Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
  return [Math.min(f.capsula[0][0], f.capsula[1][0]) - f.r,
          Math.min(f.capsula[0][1], f.capsula[1][1]) - f.r,
          Math.max(f.capsula[0][0], f.capsula[1][0]) + f.r,
          Math.max(f.capsula[0][1], f.capsula[1][1]) + f.r];
};
