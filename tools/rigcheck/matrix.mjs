// tools/rigcheck/matrix.mjs — os estados que o harness fotografa.
export const POSES = ['T-Pose', 'Estático padrão', 'Relaxado (apoio)', 'Mão no bolso',
  'Mãos atrás', 'Braços cruzados', 'Pensativo'];
export const EXPRS = ['Neutro', 'Feliz', 'Triste', 'Bravo', 'Confuso', 'Assustado', 'Emocionado'];
export const HANDS = ['aberta', 'relaxada', 'fechada'];

// claro e xadrez sao os fundos que revelam vazamento e camada fantasma;
// escuro e cinza entram so na varredura de poses, para nao inflar a matriz
const REVEAL = ['Claro', 'Xadrez (transparência)'];
const ALL_BG = [...REVEAL, 'Escuro', 'Cinza médio'];

const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

export const CELLS = [
  // 7 poses x 3 estados de mao; a mao aberta leva os 4 fundos
  ...POSES.flatMap((pose) => HANDS.map((hands) => ({
    id: `pose-${slug(pose)}__hands-${slug(hands)}`,
    pose, expr: 'Neutro', hands,
    bgs: hands === 'aberta' ? ALL_BG : REVEAL,
  }))),
  // as 7 expressoes em T-pose (Neutro ja coberto acima, entra so para fechar a leitura)
  ...EXPRS.filter((e) => e !== 'Neutro').map((expr) => ({
    id: `expr-${slug(expr)}`,
    pose: 'T-Pose', expr, hands: 'aberta',
    bgs: REVEAL,
  })),
];

export const STAGE_W = 956;  // 1280 menos o painel de 324px
export const STAGE_H = 800;
