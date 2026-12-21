// bit/rig/dados-base.ts — o que muda do rig vestido para o corpo nu.
//
// Gerado por tools/rigcheck/base-montar.mjs junto com o bit-base.svg. Não
// editar à mão: SKIN_GROUPS tem de listar exatamente os <use> que existem no
// arquivo, e lista escrita à mão envelhece calada.
//
// Parte de `dados` e sobrescreve só o que o corpo nu muda. Ossos, poses,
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
  p0_handL: 'c_kHandL',
  p29_handL: 'c_kHandL',
  p30_handL: 'c_kHandL',
  p31_handL: 'c_kHandL',
  p32_handL: 'c_kHandL',
  p33_handL: 'c_kHandL',
  p34_handL: 'c_kHandL',
  p35_handL: 'c_kHandL',
  p37_handL: 'c_kHandL',
  p43_handL: 'c_kHandL',
  p44_handL: 'c_kHandL',
  p46_handL: 'c_kHandL',
  p47_handL: 'c_kHandL',
  p48_handL: 'c_kHandL',
  p49_handL: 'c_kHandL',
  p50_handL: 'c_kHandL',
  p57_handL: 'c_kHandL',
  p58_handL: 'c_kHandL',
  p61_handL: 'c_kHandL',
  p0_armL: 'c_kArmL',
  p1_armL: 'c_kArmL',
  p2_armL: 'c_kArmL',
  p3_armL: 'c_kArmL',
  p4_armL: 'c_kArmL',
  p5_armL: 'c_kArmL',
  p29_armL: 'c_kArmL',
  p30_armL: 'c_kArmL',
  p31_armL: 'c_kArmL',
  p32_armL: 'c_kArmL',
  p33_armL: 'c_kArmL',
  p35_armL: 'c_kArmL',
  p36_armL: 'c_kArmL',
  p37_armL: 'c_kArmL',
  p43_armL: 'c_kArmL',
  p44_armL: 'c_kArmL',
  p45_armL: 'c_kArmL',
  p46_armL: 'c_kArmL',
  p47_armL: 'c_kArmL',
  p48_armL: 'c_kArmL',
  p49_armL: 'c_kArmL',
  p50_armL: 'c_kArmL',
  p51_armL: 'c_kArmL',
  p52_armL: 'c_kArmL',
  p56_armL: 'c_kArmL',
  p57_armL: 'c_kArmL',
  p58_armL: 'c_kArmL',
  p61_armL: 'c_kArmL',
  p0_torso: 'c_kTorso',
  p1_torso: 'c_kTorso',
  p2_torso: 'c_kTorso',
  p3_torso: 'c_kTorso',
  p4_torso: 'c_kTorso',
  p5_torso: 'c_kTorso',
  p6_torso: 'c_kTorso',
  p7_torso: 'c_kTorso',
  p8_torso: 'c_kTorso',
  p14_torso: 'c_kTorso',
  p17_torso: 'c_kTorso',
  p20_torso: 'c_kTorso',
  p21_torso: 'c_kTorso',
  p26_torso: 'c_kTorso',
  p27_torso: 'c_kTorso',
  p28_torso: 'c_kTorso',
  p29_torso: 'c_kTorso',
  p35_torso: 'c_kTorso',
  p36_torso: 'c_kTorso',
  p38_torso: 'c_kTorso',
  p41_torso: 'c_kTorso',
  p43_torso: 'c_kTorso',
  p45_torso: 'c_kTorso',
  p51_torso: 'c_kTorso',
  p52_torso: 'c_kTorso',
  p53_torso: 'c_kTorso',
  p54_torso: 'c_kTorso',
  p56_torso: 'c_kTorso',
  p65_torso: 'c_kTorso',
  p66_torso: 'c_kTorso',
  p67_torso: 'c_kTorso',
  p0_armR: 'c_kArmR',
  p1_armR: 'c_kArmR',
  p2_armR: 'c_kArmR',
  p3_armR: 'c_kArmR',
  p5_armR: 'c_kArmR',
  p20_armR: 'c_kArmR',
  p21_armR: 'c_kArmR',
  p23_armR: 'c_kArmR',
  p24_armR: 'c_kArmR',
  p26_armR: 'c_kArmR',
  p28_armR: 'c_kArmR',
  p38_armR: 'c_kArmR',
  p39_armR: 'c_kArmR',
  p40_armR: 'c_kArmR',
  p41_armR: 'c_kArmR',
  p42_armR: 'c_kArmR',
  p53_armR: 'c_kArmR',
  p54_armR: 'c_kArmR',
  p55_armR: 'c_kArmR',
  p59_armR: 'c_kArmR',
  p60_armR: 'c_kArmR',
  p62_armR: 'c_kArmR',
  p64_armR: 'c_kArmR',
  p65_armR: 'c_kArmR',
  p0_handR: 'c_kHandR',
  p20_handR: 'c_kHandR',
  p21_handR: 'c_kHandR',
  p22_handR: 'c_kHandR',
  p23_handR: 'c_kHandR',
  p24_handR: 'c_kHandR',
  p25_handR: 'c_kHandR',
  p38_handR: 'c_kHandR',
  p39_handR: 'c_kHandR',
  p40_handR: 'c_kHandR',
  p55_handR: 'c_kHandR',
  p59_handR: 'c_kHandR',
  p60_handR: 'c_kHandR',
  p62_handR: 'c_kHandR',
  p63_handR: 'c_kHandR',
  p64_handR: 'c_kHandR',
  cueca_p9_kTorso: 'c_kTorso',
  cueca_p10_kTorso: 'c_kTorso',
  cueca_p11_kTorso: 'c_kTorso',
  cueca_p12_kTorso: 'c_kTorso',
  cueca_p13_kTorso: 'c_kTorso',
  cueca_p15_kTorso: 'c_kTorso',
  cueca_p16_kTorso: 'c_kTorso',
  cueca_p18_kTorso: 'c_kTorso',
  cueca_p19_kTorso: 'c_kTorso',
  calca_p0_kCalcaL: 'c_kCalcaL',
  calca_p0_kCinta: 'c_kCinta',
  calca_p1_kCalcaR: 'c_kCalcaR',
  casaco_p0_kCasaco: 'c_kCasaco',
  casaco_p1_kCasaco: 'c_kCasaco',
  casaco_p2_kCasaco: 'c_kCasaco',
  casaco_p3_kCasaco: 'c_kCasaco',
  casaco_p4_kCasaco: 'c_kCasaco',
  casaco_p0_kMangaL: 'c_kMangaL',
  casaco_p1_kMangaL: 'c_kMangaL',
  casaco_p2_kMangaL: 'c_kMangaL',
  casaco_p0_kMangaR: 'c_kMangaR',
  casaco_p1_kMangaR: 'c_kMangaR',
  casaco_p3_kMangaR: 'c_kMangaR',
  casaco_p4_kMangaR: 'c_kMangaR',
  casaco_p0_kPunhoL: 'c_kPunhoL',
  casaco_p1_kPunhoL: 'c_kPunhoL',
  casaco_p2_kPunhoL: 'c_kPunhoL',
  casaco_p5_kPunhoL: 'c_kPunhoL',
  casaco_p6_kPunhoL: 'c_kPunhoL',
  casaco_p0_kPunhoR: 'c_kPunhoR',
  casaco_p1_kPunhoR: 'c_kPunhoR',
  casaco_p3_kPunhoR: 'c_kPunhoR',
  casaco_p4_kPunhoR: 'c_kPunhoR',
  casaco_p7_kPunhoR: 'c_kPunhoR',
  casaco_p8_kPunhoR: 'c_kPunhoR',
};

// Cada peça de roupa é um grupo de malha COMO OUTRO QUALQUER: id, faixa
// própria, lista de <use>. É o que faz a máscara certa sair na exportação
// Lottie — grupo aninhado não tem como levar recorte próprio para lá.
base.SKIN_GROUPS = [
  {id:'skin_legL', clipId:null, useIds:['p0_legL','p130_legL','p131_legL','p132_legL','p133_legL','p134_legL','p135_legL','p136_legL','p137_legL','p138_legL','p139_legL','p140_legL','p141_legL','p142_legL','p143_legL','p144_legL','p163_legL']},
  {id:'skin_legR', clipId:null, useIds:['p0_legR','p128_legR','p146_legR','p147_legR','p148_legR','p149_legR','p150_legR','p151_legR','p152_legR','p153_legR','p154_legR','p155_legR','p156_legR','p157_legR','p158_legR','p159_legR','p160_legR','p161_legR','p162_legR']},
  {id:'skin_torso', clipId:'c_kTorso', useIds:['p0_torso','p1_torso','p2_torso','p3_torso','p4_torso','p5_torso','p6_torso','p7_torso','p8_torso','p14_torso','p17_torso','p20_torso','p21_torso','p26_torso','p27_torso','p28_torso','p29_torso','p35_torso','p36_torso','p38_torso','p41_torso','p43_torso','p45_torso','p51_torso','p52_torso','p53_torso','p54_torso','p56_torso','p65_torso','p66_torso','p67_torso']},
  {id:'skin_armL', clipId:'c_kArmL', useIds:['p0_armL','p1_armL','p2_armL','p3_armL','p4_armL','p5_armL','p29_armL','p30_armL','p31_armL','p32_armL','p33_armL','p35_armL','p36_armL','p37_armL','p43_armL','p44_armL','p45_armL','p46_armL','p47_armL','p48_armL','p49_armL','p50_armL','p51_armL','p52_armL','p56_armL','p57_armL','p58_armL','p61_armL']},
  {id:'slot_handL_open', clipId:'c_kHandL', useIds:['p0_handL','p29_handL','p30_handL','p31_handL','p32_handL','p33_handL','p34_handL','p35_handL','p37_handL','p43_handL','p44_handL','p46_handL','p47_handL','p48_handL','p49_handL','p50_handL','p57_handL','p58_handL','p61_handL']},
  {id:'skin_armR', clipId:'c_kArmR', useIds:['p0_armR','p1_armR','p2_armR','p3_armR','p5_armR','p20_armR','p21_armR','p23_armR','p24_armR','p26_armR','p28_armR','p38_armR','p39_armR','p40_armR','p41_armR','p42_armR','p53_armR','p54_armR','p55_armR','p59_armR','p60_armR','p62_armR','p64_armR','p65_armR']},
  {id:'slot_handR_open', clipId:'c_kHandR', useIds:['p0_handR','p20_handR','p21_handR','p22_handR','p23_handR','p24_handR','p25_handR','p38_handR','p39_handR','p40_handR','p55_handR','p59_handR','p60_handR','p62_handR','p63_handR','p64_handR']},
  {id:'roupa_cueca_kTorso', clipId:'c_kTorso', useIds:['cueca_p9_kTorso','cueca_p10_kTorso','cueca_p11_kTorso','cueca_p12_kTorso','cueca_p13_kTorso','cueca_p15_kTorso','cueca_p16_kTorso','cueca_p18_kTorso','cueca_p19_kTorso']},
  {id:'roupa_calca_kCinta', clipId:'c_kCinta', useIds:['calca_p0_kCinta']},
  {id:'roupa_calca_kCalcaL', clipId:'c_kCalcaL', useIds:['calca_p0_kCalcaL']},
  {id:'roupa_calca_kCalcaR', clipId:'c_kCalcaR', useIds:['calca_p1_kCalcaR']},
  {id:'roupa_casaco_kCasaco', clipId:'c_kCasaco', useIds:['casaco_p0_kCasaco','casaco_p1_kCasaco','casaco_p2_kCasaco','casaco_p3_kCasaco','casaco_p4_kCasaco']},
  {id:'roupa_casaco_kMangaL', clipId:'c_kMangaL', useIds:['casaco_p0_kMangaL','casaco_p1_kMangaL','casaco_p2_kMangaL']},
  {id:'roupa_casaco_kMangaR', clipId:'c_kMangaR', useIds:['casaco_p0_kMangaR','casaco_p1_kMangaR','casaco_p3_kMangaR','casaco_p4_kMangaR']},
  {id:'roupa_casaco_kPunhoL', clipId:'c_kPunhoL', useIds:['casaco_p0_kPunhoL','casaco_p1_kPunhoL','casaco_p2_kPunhoL','casaco_p5_kPunhoL','casaco_p6_kPunhoL']},
  {id:'roupa_casaco_kPunhoR', clipId:'c_kPunhoR', useIds:['casaco_p0_kPunhoR','casaco_p1_kPunhoR','casaco_p3_kPunhoR','casaco_p4_kPunhoR','casaco_p7_kPunhoR','casaco_p8_kPunhoR']} ];

// Ordem de profundidade. Mudou do rig vestido porque a mão deixou de ser
// peça rígida e virou faixa: ela viaja junto com o braço.
//
// Cada peça de roupa entra logo DEPOIS da parte que ela veste, na mesma
// entrada: a fatia inteira sobe e desce junta quando o braço vai para trás,
// e a manga não fica para trás do braço.
base.Z_GROUPS = [['bone_tail'],['skin_legL'],['skin_legR'],['skin_torso','roupa_cueca_kTorso','roupa_calca_kCinta','roupa_calca_kCalcaL','roupa_calca_kCalcaR','roupa_casaco_kCasaco'],['bone_head'],['skin_armL','roupa_casaco_kMangaL','slot_handL_open','roupa_casaco_kPunhoL','bone_handL'],['skin_armR','roupa_casaco_kMangaR','slot_handR_open','roupa_casaco_kPunhoR','bone_handR']];
base.Z_KEY = { bone_armL: 5, bone_armR: 6 };

base.EDLBL = { __defs: 'Geometria base (defs)' };
export const dadosBase = base;
