// bit/estudio/misturar.ts — como os módulos entram no componente do estúdio
//
// A divisão em módulos começou como obrigação do framework antigo, que achava a
// lógica lendo o TEXTO de uma tag <script> e não aceitava `src`: a classe tinha
// de nascer dentro do HTML, e só os CORPOS podiam sair. Angular não impõe nada
// disso, e a divisão ficou porque é melhor assim. Cada módulo de bit/estudio é
// um corpo de classe puro que exporta o próprio protótipo.
//
// Copiar de um protótipo para outro funciona porque `this` em JavaScript se
// resolve na chamada, não na definição: um método escrito aqui e chamado como
// componente.método() enxerga o componente. Nada muda de significado por ter
// mudado de arquivo.
//
// Object.assign não serve: método de classe é NÃO-ENUMERÁVEL e o assign pula
// esses. Por isso a cópia é pelo descritor, um a um.
export const misturar = (alvo: object, ...fontes: object[]): void => {
  for (const f of fontes) {
    if (!f) throw new Error('BIT: um módulo de bit/estudio não carregou');
    for (const k of Object.getOwnPropertyNames(f)) if (k !== 'constructor')
      Object.defineProperty(alvo, k, Object.getOwnPropertyDescriptor(f, k)!);
  }
};
