// bit/rig/dados.ts — os números do rig: ossos, regiões de pele, ordem de pintura, poses, expressões e animações
//
// Campos de classe puros, sem método nenhum. O componente copia todos para si no construtor
// (structuredClone), então editar o rig no estúdio nunca escreve aqui.
import type { DadosRig } from '../tipos';

class Dados {
  // pivô = base do osso, tip = ponta (define o eixo de esticamento)
  BONES = {
    bone_tail:      {parent:null,             pivot:[655,795], tip:[880,500]},
    bone_legL:      {parent:null,             pivot:[447,657], tip:[427,802]},
    bone_legL_shin: {parent:'bone_legL',      pivot:[427,802], tip:[392,938]},
    bone_footL:     {parent:'bone_legL_shin', pivot:[392,938], tip:[310,990]},
    bone_legR:      {parent:null,             pivot:[550,657], tip:[570,802]},
    bone_legR_shin: {parent:'bone_legR',      pivot:[570,802], tip:[592,935]},
    bone_footR:     {parent:'bone_legR_shin', pivot:[592,935], tip:[672,995]},
    bone_torso:     {parent:null,             pivot:[497,657], tip:[497,336]},
    bone_head:      {parent:'bone_torso',     pivot:[497,336], tip:[497,120]},
    bone_armL:      {parent:'bone_torso',     pivot:[378,386], tip:[256,386]},
    bone_armL_fore: {parent:'bone_armL',      pivot:[256,386], tip:[150,383]},
    bone_handL:     {parent:'bone_armL_fore', pivot:[150,383], tip:[45,383]},
    bone_armR:      {parent:'bone_torso',     pivot:[619,386], tip:[742,386]},
    bone_armR_fore: {parent:'bone_armR',      pivot:[742,386], tip:[848,383]},
    bone_handR:     {parent:'bone_armR_fore', pivot:[848,383], tip:[953,383]} };
  // ossos que deformam o traje (malha contínua, sem recorte)
  // o contorno (p0) cobre TODO o personagem, então todo osso com arte própria
  // também precisa de região — senão orelhas, dedos e cauda ficam soltos
  //
  // A CAUDA É A EXCEÇÃO, e de propósito: ela já tem arte própria e rígida
  // (<g id="bone_tail"> com transform), então não precisa do campo de pesos —
  // e participar dele custava caro. Sua região era uma CAIXA, e caixa não
  // segue uma cauda diagonal: com a margem ela começava em x=674, dentro da
  // silhueta do corpo, invadindo tronco, perna e antebraço direitos. Como a
  // região tinha pri:2, ela não dividia influência nessas faixas — zerava a
  // dos outros ossos e tomava a faixa inteira. Medido: girar só a cauda em
  // 90° movia 415 pontos do contorno do corpo, com deslocamento de até
  // 541px. Fora do campo, 0. Ver mapa-do-rig.md.
  SKIN_BONES = ['bone_torso','bone_armL','bone_armL_fore','bone_armR','bone_armR_fore',
    'bone_legL','bone_legL_shin','bone_legR','bone_legR_shin',
    'bone_head','bone_handL','bone_handR','bone_footL','bone_footR'];
  // região de influência de cada osso: fora dela o peso é zero (peça rígida),
  // e a mistura acontece só na banda da junta (t0/t1 = folga além das pontas)
  SKIN_REGION = {
    bone_torso:     {box:[340,300,660,690], margin:26, r:190},
    // lim mantém a gola (x 424–570) fora da influência dos braços
    bone_armL:      {r:88, coreR:64, t0:-0.12, t1:1.20, narrow:0.4, lim:[124,296,416,470], limM:14},
    bone_armL_fore: {r:76, coreR:54, t0:-0.20, t1:1.05, narrow:0.8, lim:[146,296,430,470], limM:14},
    bone_armR:      {r:88, coreR:64, t0:-0.12, t1:1.20, narrow:0.4, lim:[578,296,872,470], limM:14},
    bone_armR_fore: {r:76, coreR:54, t0:-0.20, t1:1.05, narrow:0.8, lim:[566,296,852,470], limM:14},
    // a calça é bem mais larga que o osso: raio grande + limite lateral na linha média
    bone_legL:      {r:150, coreR:110, t0:-0.16, t1:1.18, narrow:0.75, lim:[288,624,500,1024], limM:14},
    bone_legL_shin: {r:140, coreR:100, t0:-0.18, t1:1.30, narrow:0.9,  lim:[288,624,500,1024], limM:14},
    bone_legR:      {r:150, coreR:110, t0:-0.16, t1:1.18, narrow:0.75, lim:[498,624,710,1024], limM:14},
    bone_legR_shin: {r:140, coreR:100, t0:-0.18, t1:1.30, narrow:0.9,  lim:[498,624,710,1024], limM:14},
    // Cabeça, mãos e pés usam CÁPSULA ao longo do próprio osso, não caixa.
    // A caixa é alinhada aos eixos: não sabe afinar no pescoço nem no pulso,
    // então espalhava influência em retângulo. A da cabeça ia de x=250 a
    // x=746 até y=380 — atravessava os dois ombros, e é daí que vinha o
    // degrau reto no topo do ombro onde deveria haver curva. `narrow` é o que
    // a caixa não tinha: além da base do osso (t<0) a cápsula encolhe, então
    // a cabeça afina no pescoço em vez de continuar larga sobre o tronco.
    // Medido com boneleak (girar só a cabeça 90°, faixa de 200–300px do osso,
    // que é o ombro): arrasto de 550,6px com caixa, 118,9px com cápsula.
    bone_head:      {r:250, coreR:150, t0:-0.20, t1:1.66, narrow:0.45},
    bone_handL:     {r:113, coreR:75,  t0:-0.25, t1:1.60, narrow:0.50},
    bone_handR:     {r:113, coreR:75,  t0:-0.25, t1:1.60, narrow:0.50},
    bone_footL:     {r:120, coreR:70,  t0:-0.35, t1:1.50, narrow:0.50},
    bone_footR:     {r:120, coreR:70,  t0:-0.35, t1:1.50, narrow:0.50} };
    // bone_tail não entra aqui: a cauda é peça rígida própria, fora do campo
    // de pesos. Ver a nota em SKIN_BONES.
  // faixas de recorte seguem rigidamente o próprio membro
  SKIN_BIND = {
    // Cada peça de pelo tem CONTORNO PRÓPRIO, recortado do contorno do corpo.
    // Antes todas compartilhavam p0_fur (o contorno do corpo inteiro) recortado
    // por um retângulo fc_*, e o retângulo levava junto o naco de contorno
    // alheio que caísse dentro dele — arrastando-o ao mover a peça.
    //
    // Vínculo VAZIO em todas, não ['bone_head'] e afins: cada uma vive dentro
    // do <g id="bone_*"> correspondente, que já aplica o transform — skinar
    // também aplicaria o mesmo giro duas vezes.
    p0_tail: [], p0_head: [], p0_handL: [], p0_handR: [], p0_footL: [], p0_footR: [],
    // O vale entre a bochecha e a linha do ombro é DESENHO, não defeito: a
    // cabeça do BIT é mais larga que os ombros e esse vão faz parte da
    // silhueta. Houve uma tentativa de fechá-lo com uma peça (`p_trap`) e ela
    // foi removida — o que incomoda ali é o FORMATO recortado das bordas que
    // limitam o vão, não a existência dele.
    // punhos das mangas: peca rigida do pulso, pintada acima dos slots de mao
    p88: ['bone_handR'], p89: ['bone_handR'],
    p90: ['bone_handL'], p91: ['bone_handL'],
    // As faixas de recorte NÃO têm vínculo rígido: usam o campo de pesos
    // global, o mesmo do contorno que elas recortam.
    //
    // Com vínculo rígido a cápsula seguia o osso enquanto o contorno seguia a
    // malha. Em ângulo grande os dois divergiam e o recorte cortava o tecido —
    // era isso que sumia com os antebraços em "Braços cruzados". Tentar isto
    // antes produzia agulhas, porque vértice de cápsula fora de todas as
    // regiões congelava no slot estático; agora o peso que sobra vai para o
    // osso mais próximo (ver skin.js) e o congelamento não existe mais.
    // As sombras também não têm vínculo rígido: seguem o campo de pesos
    // global, igual ao contorno que elas sombreiam.
    //
    // Com vínculo rígido a sombra acompanhava só os ossos da própria faixa
    // enquanto o contorno acompanhava a malha. Em ângulo grande os dois
    // separavam e a sombra escorregava para fora da peça — era o borrão escuro
    // no ombro em "Pensativo", com o braço a 113°+129°. Mesma causa das faixas
    // de recorte, mesma correção. Dependia de o peso que sobra ir para o osso
    // mais próximo em vez de congelar (ver skin.js).
    };
  SKIN_GROUPS = [
    {id:'skin_legL', clipId:'c_kLegL', useIds:['p0_legL','p1_legL']},
    {id:'skin_legR', clipId:'c_kLegR', useIds:['p0_legR','p1_legR']},
    {id:'skin_torso', clipId:'c_kTorso', useIds:['p0_torso','p1_torso','p2_torso','p54_torso','p55_torso']},
    {id:'skin_armL', clipId:'c_kArmL', useIds:['p0_armL','p1_armL','p2_armL']},
    {id:'skin_armR', clipId:'c_kArmR', useIds:['p0_armR','p1_armR','p54_armR','p55_armR']} ];
  // o contorno é um path fechado único: nunca fragmentar (destrói o preenchimento).
  // as faixas são SILHUETAS (cápsula da manga/calça, corpo do tronco), então cada uma
  // só revela a própria peça — sem precisar recortar geometria.
  SKIN_REL = {};

  // ordem de pintura: grupos de topo (pele deformada + partes rígidas de pelo)
  // A cauda vem PRIMEIRO: ela nasce no quadril e passa por trás da perna, não
  // por cima. Ficou junto com os pés enquanto era recortada de um contorno
  // compartilhado; agora que é peça própria, dá para colocá-la no lugar certo.
  // Os pés continuam depois das calças, que é onde precisam estar.
  Z_GROUPS = [['bone_tail'],['skin_legL'],['skin_legR'],['skin_torso'],
    ['bone_footL','bone_footR'],['bone_head'],
    ['skin_armL','bone_handL','punho_handL'],['skin_armR','bone_handR','punho_handR']];
  // índices dentro de Z_GROUPS: seguem a lista acima e mudam junto com ela
  Z_KEY = {bone_armL:6, bone_armR:7};
  CHAINS = {
    armL:{parent:'bone_torso', upper:'bone_armL', fore:'bone_armL_fore', base:180},
    armR:{parent:'bone_torso', upper:'bone_armR', fore:'bone_armR_fore', base:0},
    legL:{parent:null, upper:'bone_legL', fore:'bone_legL_shin', base:90},
    legR:{parent:null, upper:'bone_legR', fore:'bone_legR_shin', base:90} };
  HANDLES = [
    {id:'head', bone:'bone_head', type:'rot', grab:[497,110], st:'bone_head'},
    {id:'torso', bone:'bone_torso', type:'rot', grab:[497,470], st:'bone_torso'},
    {id:'tail', bone:'bone_tail', type:'rot', grab:[858,485], st:'bone_tail'},
    {id:'shL', bone:'bone_armL', type:'rot', grab:[318,386], st:'bone_armL'},
    {id:'shR', bone:'bone_armR', type:'rot', grab:[679,386], st:'bone_armR'},
    {id:'elL', bone:'bone_armL_fore', type:'rot', grab:[203,386], st:'bone_armL'},
    {id:'elR', bone:'bone_armR_fore', type:'rot', grab:[795,386], st:'bone_armR'},
    {id:'wrL', chain:'armL', type:'ik', bone:'bone_armL_fore', grab:[150,383], st:'bone_armL_fore'},
    {id:'wrR', chain:'armR', type:'ik', bone:'bone_armR_fore', grab:[848,383], st:'bone_armR_fore'},
    {id:'hL', bone:'bone_handL', type:'rot', grab:[52,383], st:'bone_handL'},
    {id:'hR', bone:'bone_handR', type:'rot', grab:[944,383], st:'bone_handR'},
    {id:'hipL', bone:'bone_legL', type:'rot', grab:[437,720], st:'bone_legL'},
    {id:'hipR', bone:'bone_legR', type:'rot', grab:[560,720], st:'bone_legR'},
    {id:'knL', bone:'bone_legL_shin', type:'rot', grab:[412,872], st:'bone_legL'},
    {id:'knR', bone:'bone_legR_shin', type:'rot', grab:[582,870], st:'bone_legR'},
    {id:'akL', chain:'legL', type:'ik', bone:'bone_legL_shin', grab:[392,938], st:'bone_legL_shin'},
    {id:'akR', chain:'legR', type:'ik', bone:'bone_legR_shin', grab:[592,935], st:'bone_legR_shin'},
    {id:'ftL', bone:'bone_footL', type:'rot', grab:[300,985], st:'bone_footL'},
    {id:'ftR', bone:'bone_footR', type:'rot', grab:[660,1000], st:'bone_footR'} ];

  // postura padrão: ombros caídos, braços colados ao corpo e atrás da camisa
  REST = { bone_armL:{r:-86,sw:0.9}, bone_armL_fore:{r:-6,sw:0.9}, bone_handL:{r:-5},
    bone_armR:{r:86,sw:0.9}, bone_armR_fore:{r:6,sw:0.9}, bone_handR:{r:5},
    bone_tail:{r:14}, bone_legL:{r:2}, bone_legR:{r:-1} };
  REST_Z = {};
  PRESETS = {
    'Estático padrão': {bones:{
      bone_armL:{r:-86,sw:0.9},bone_armL_fore:{r:-6,sw:0.9},bone_handL:{r:-5},
      bone_armR:{r:86,sw:0.9},bone_armR_fore:{r:6,sw:0.9},bone_handR:{r:5},
      bone_tail:{r:14},bone_legL:{r:2},bone_legR:{r:-1},bone_torso:{r:0.5,tx:3}},
      z:{}, hands:'open'},
    'Relaxado (apoio)': {bones:{bone_torso:{r:3.5,tx:11},bone_head:{r:-5},
      bone_armL:{r:-84},bone_armL_fore:{r:-12},bone_handL:{r:-4},
      bone_armR:{r:92},bone_armR_fore:{r:13},bone_handR:{r:4},
      bone_legL:{r:15},bone_legL_shin:{r:-23},bone_footL:{r:29},
      bone_legR:{r:-3},bone_legR_shin:{r:3},bone_tail:{r:22}},
      z:{}, hands:'open'},
    'Mão no bolso': {bones:{bone_torso:{r:-2,tx:-7},bone_head:{r:3},
      bone_armL:{r:-86},bone_armL_fore:{r:-10},bone_handL:{r:-4},
      bone_armR:{r:92},bone_armR_fore:{r:26},bone_handR:{r:-16},
      bone_legR:{r:-4},bone_legL:{r:4},bone_tail:{r:6}},
      z:{bone_armR:true}, hands:'open'},
    // Os ângulos antigos deixavam o antebraço HORIZONTAL na altura do peito
    // (total 2°), então as mangas pareciam amputadas e os punhos apareciam no
    // meio do tronco. Mão nas costas pede o antebraço descendo até a cintura:
    // armL -80 põe o cotovelo em (357,506) e fore -70 leva o punho a
    // (449,559), na altura do quadril. O direito é o espelho.
    'Mãos atrás': {bones:{bone_armL:{r:-80},bone_armL_fore:{r:-70},bone_handL:{r:-20},
      bone_armR:{r:80},bone_armR_fore:{r:70},bone_handR:{r:20},bone_tail:{r:14}},
      z:{bone_armL:true,bone_armR:true}, hands:'open'},
    // Braço cruzado só lê como cruzado se cada punho terminar do lado OPOSTO
    // do centro e um braço passar na frente do outro. Os ângulos antigos
    // (fore -108/100) dobravam demais e traziam as duas mãos para o mesmo
    // ponto no meio do peito, empilhadas, com z vazio — virava um amontoado.
    // Com os pivôs reais, armR 75 + fore 95 põe o punho direito em (547,523)
    // e o espelho põe o esquerdo em (450,522): ~97px de separação, cada um
    // do seu lado. z manda o braço esquerdo para trás, então o direito cruza
    // por cima.
    'Braços cruzados': {bones:{bone_head:{r:-2},bone_torso:{r:0.5},
      bone_armL:{r:-75},bone_armL_fore:{r:-95},bone_handL:{r:-8},
      bone_armR:{r:75},bone_armR_fore:{r:95},bone_handR:{r:8},
      bone_tail:{r:10}}, z:{bone_armL:true}, hands:'open'},
    // Sem z: a entrada do braço esquerdo em Z_GROUPS leva a mão e o punho
    // junto, então mandá-lo para trás escondia a mão atrás da calça e sobrava
    // só uma lasca amarela no quadril. Braço pendurado ao lado do corpo fica
    // na frente.
    'Pensativo': {bones:{bone_torso:{r:2},bone_head:{r:7},
      bone_armL:{r:-88},bone_armL_fore:{r:-7},bone_handL:{r:-6},
      bone_armR:{r:113},bone_armR_fore:{r:129},bone_handR:{r:-34},bone_tail:{r:12}},
      z:{}, hands:'open'} };
  EXPR = {
    neutro:{eyes:'open',brows:null,mouth:'neutral',stars:false},
    feliz:{eyes:'closed',brows:null,mouth:'smile',stars:false},
    triste:{eyes:'open',brows:'sad',mouth:'frown',stars:false},
    bravo:{eyes:'open',brows:'angry',mouth:'grit',stars:false},
    confuso:{eyes:'open',brows:'conf',mouth:'conf',stars:false},
    assustado:{eyes:'open',brows:'high',mouth:'o',stars:false},
    emocionado:{eyes:'open',brows:null,mouth:'smile',stars:true} };
  ANIMS = {
    idle:{dur:4.8,loop:true,tracks:{
      bone_torso:{sy:[[0,1],[2.4,1.015],[4.8,1]], r:[[0,0],[2.4,0.5],[4.8,0]]},
      bone_head:{r:[[0,0],[1.2,1.6],[3.6,-1.6],[4.8,0]]},
      bone_armL:{r:[[0,-86],[2.4,-83],[4.8,-86]]},
      bone_armR:{r:[[0,86],[2.4,83],[4.8,86]]},
      bone_armL_fore:{r:[[0,-6]]}, bone_handL:{r:[[0,-5]]},
      bone_armR_fore:{r:[[0,6]]}, bone_handR:{r:[[0,5]]} }},
    acenar:{dur:3.2,loop:true,tracks:{
      bone_armR:{r:[[0,86],[0.55,-60],[2.65,-60],[3.2,86]]},
      bone_armR_fore:{r:[[0,6],[0.55,-30],[0.95,-65],[1.35,-25],[1.75,-65],[2.15,-25],[2.65,-30],[3.2,6]]},
      bone_handR:{r:[[0,5],[0.7,-18],[1.15,12],[1.55,-18],[1.95,12],[2.65,0],[3.2,5]]},
      bone_head:{r:[[0,0],[0.7,-5],[2.6,-5],[3.2,0]]},
      bone_torso:{r:[[0,0],[0.6,-1.5],[2.6,-1.5],[3.2,0]]},
      bone_armL:{r:[[0,-86]]}, bone_armL_fore:{r:[[0,-6]]}, bone_handL:{r:[[0,-5]]} }},
    pensar:{dur:5,loop:true,tracks:{
      bone_armR:{r:[[0,86],[0.9,113],[5,113]]},
      bone_armR_fore:{r:[[0,6],[0.5,60],[0.9,129],[5,129]]},
      bone_handR:{r:[[0,5],[0.9,-34],[5,-34]]},
      bone_head:{r:[[0,0],[0.9,7],[2.6,8.5],[4.2,6.5],[5,7]]},
      bone_torso:{r:[[0,0],[0.9,2],[5,2]]},
      bone_armL:{r:[[0,-86]]}, bone_armL_fore:{r:[[0,-6]]}, bone_handL:{r:[[0,-5]]} }} };

  // Só o que NÃO é elemento do SVG. O nome de cada grupo mora no próprio
  // arquivo, em data-name: o SVG é a fundação e tem de se explicar sozinho
  // quando aberto no Illustrator, no Figma ou aqui. Tabela paralela no estúdio
  // só criava duas verdades — e a daqui vencia a do arquivo.
  EDLBL = {__defs:'Geometria base (defs)'};
}

// A classe é só a forma confortável de escrever os campos; o que sai daqui é o
// contrato. O `as` existe porque cada literal é mais ESTREITO que DadosRig — o
// TypeScript infere `pivot: number[]` como tupla de dois, `EXPR` com as chaves
// que existem hoje — e apertar campo a campo é passo seguinte, não deste.
export const dados = new Dados() as unknown as DadosRig;
