// bit/rig/escolha.ts — qual rig o estúdio carrega.
//
// Existem dois hoje, e conviver é de propósito enquanto o corpo nu não estiver
// conferido no olho:
//
//   bit-rig.svg    o BIT vestido, com casaco e calça PINTADOS NA SILHUETA. Não
//                  há como tirar a roupa dele: ela é o próprio contorno,
//                  preenchido com um degradê escuro. É o que as 7 poses e as
//                  3 animações foram ajustadas para mover.
//   bit-base.svg   o corpo desenhado inteiro, com a roupa em camada separada:
//                  cueca, calça e casaco acendem e apagam no painel ROUPA.
//                  Cápsulas de influência medidas na silhueta real, não na
//                  roupa.
//
// Escolhe-se pela URL — ?rig=base abre o corpo com roupa trocável, sem
// parâmetro abre o vestido —, mas quem escolhe é o painel PERSONAGEM. A URL
// sozinha não bastava: os botões de tirar e pôr roupa só existem no rig que
// TEM roupa em camada, e quem abrisse o estúdio pelo caminho normal não via
// nenhum deles nem tinha como saber por quê. Continua dando para digitar o
// parâmetro à mão, e continua dando para abrir os dois em duas abas.
//
// A CHAVE DO localStorage É POR RIG, e isso não é detalhe: o editor salva o
// rig editado no navegador, e uma chave só serviria o SVG de um rig para o
// outro — o estúdio montaria o corpo nu com os ids do vestido e só se veria
// tela em branco.
//
// O rig vestido MANTÉM a chave antiga, sem sufixo. Renomeá-la também teria
// funcionado, e teria apagado em silêncio o rig que já estivesse salvo no
// navegador de quem usa o estúdio hoje.
import { dados } from './dados';
import { dadosBase } from './dados-base';
import type { DadosRig } from '../tipos';

export interface Rig {
  q: string;
  chave: string;
  arquivo: string;
  nome: string;
  dica: string;
  dados: () => DadosRig;
}

// `dados` continua sendo FUNÇÃO, e agora por outro motivo: dados-base é montado
// a partir de dados, então lê-lo aqui na definição amarraria a ordem de
// avaliação dos módulos a um detalhe do empacotador.
const RIGS: Rig[] = [
  { q: '',     chave: 'bit_rig_svg_v1',      arquivo: 'bit-rig.svg',
    nome: 'BIT vestido', dica: 'A roupa é a própria silhueta — não sai.',
    dados: () => dados },
  { q: 'base', chave: 'bit_rig_svg_v1_base', arquivo: 'bit-base.svg',
    nome: 'Corpo + roupas', dica: 'Corpo desenhado inteiro; cueca, calça e casaco tiram e põem.',
    dados: () => dadosBase },
];

export const rigs = (): Rig[] => RIGS;
export const rigAtual = (): Rig => {
  const q = new URLSearchParams(location.search).get('rig') || '';
  return RIGS.find((r) => r.q === q) || RIGS[0];
};
export const rig = (): Omit<Rig, 'dados'> & { dados: DadosRig } => {
  const r = rigAtual();
  return { ...r, dados: r.dados() };
};
// trocar de rig RECARREGA a página: o SVG, o bloco de dados e a chave do
// localStorage mudam todos juntos, e remontar isso ao vivo seria refazer a
// montagem inteira por um botão que se usa duas vezes por sessão.
export const trocarRig = (q: string): void => {
  const u = new URL(location.href);
  if (q) u.searchParams.set('rig', q); else u.searchParams.delete('rig');
  location.href = u.toString();
};
export const chaveSalva = (): string => rig().chave;
