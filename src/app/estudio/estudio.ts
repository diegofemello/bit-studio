// app/estudio/estudio.ts — o componente do estúdio: o que sobrou do framework.
//
// O ESTÚDIO ANTIGO NÃO ERA REACT, ERA CINCO COISAS
//
// Contadas nos 18 módulos antes de mover qualquer arquivo: 91 leituras de
// `this.state`, 65 chamadas de `this.setState`, 4 de `this.forceUpdate`, 4 usos
// de `this.stageRef` e 3 de `this.props`. Era essa a superfície inteira que o
// framework DC oferecia à lógica — e por ser tão pequena, reimplementá-la aqui
// deixou 1277 linhas de corpo medido atravessarem a migração sem uma única
// linha reescrita. O que mudou de verdade foi o invólucro de cada arquivo.
//
// `misturar` continua sendo o que monta o objeto: os módulos são corpos de
// classe puros e seus métodos são copiados para ESTE protótipo, então `this`,
// dentro deles, é este componente. Em TypeScript o que faltava era DIZER isso,
// e quem diz é `interface EstudioComponent extends Estudio` lá embaixo.
//
// setState FAZ O MERGE NA HORA E REDESENHA DEPOIS, e isso não é escolha de
// estilo: foi um defeito medido.
//
// A primeira versão redesenhava na hora, argumentando que nenhum módulo dependia
// da coalescência do React. Dependia. `componentDidMount` chama setState para
// carregar as poses salvas ANTES de buscar o SVG do disco; com o redesenho
// síncrono, `renderVals()` rodava ali no meio, lia `this.svg` — que ainda era
// null — e lançava. O boot morria antes do fetch, e o que se via era um palco
// vazio com o painel inteiro desenhado ao lado, sem erro nenhum na tela.
//
// Então o merge é síncrono (é dele que o `depois` depende, e é para ORDEM que os
// módulos o usam) e o redesenho vai para uma microtarefa, coalescido — que é o
// que o React fazia, e o que a ordem do boot sempre assumiu.
//
// O outro lado precisou de guarda: `componentDidUpdate` repinta, repintar pode
// chamar setState de novo (o zoom, em setViewBox), e sem `dentroDoCiclo` isso
// vira recursão.
import {
  AfterViewInit, ChangeDetectorRef, Component, ElementRef,
  OnDestroy, ViewChild, inject,
} from '@angular/core';

import type { Estudio, EstadoUI, PropsEstudio, ValsPainel } from '../bit/tipos';
import { misturar } from '../bit/estudio/misturar';
import { inicial, campos } from '../bit/estudio/estado';
import { rig } from '../bit/rig/escolha';

import { montagem } from '../bit/estudio/montagem';
import { pose } from '../bit/estudio/pose';
import { exportar } from '../bit/estudio/exportar';
import { vista } from '../bit/estudio/vista';
import { editorModo } from '../bit/estudio/editor-modo';
import { editorGeometria } from '../bit/estudio/editor-geometria';
import { editorTela } from '../bit/estudio/editor-tela';
import { editorArvore } from '../bit/estudio/editor-arvore';
import { painel } from '../bit/estudio/painel';

@Component({
  selector: 'bit-estudio',
  templateUrl: './estudio.html',
  styleUrl: './estudio.scss',
})
export class EstudioComponent implements AfterViewInit, OnDestroy {
  @ViewChild('palco', { static: true }) private palco!: ElementRef<HTMLElement>;

  /** o que o template desenha: a saída de renderVals(), recalculada por ciclo */
  vals!: ValsPainel;

  state: EstadoUI = inicial();

  // As props do estúdio antigo viviam no data-props do <script>; aqui são
  // campos com o mesmo padrão, e continuam sendo lidas por `this.props`.
  props: PropsEstudio = { mostrarControles: true, velocidade: 1, taxaDeMalha: 8 };

  private readonly cd = inject(ChangeDetectorRef);
  private dentroDoCiclo = false;
  private cicloPedido = false;

  // `stageRef.current` era um ref do React. O contrato é um objeto com
  // `current`, e os módulos não precisam saber que ele mudou de dono.
  readonly stageRef: { current: HTMLElement | null } = { current: null };

  constructor() {
    // structuredClone pelo mesmo motivo de sempre: editar o rig no estúdio não
    // pode escrever no módulo de dados, que é compartilhado.
    Object.assign(this, campos(), structuredClone({ ...rig().dados }));
    this.vals = this.renderVals();
  }

  ngAfterViewInit(): void {
    this.stageRef.current = this.palco.nativeElement;
    // A PORTA DOS PORTÕES. Dezesseis medidores abrem o estúdio num Chrome de
    // verdade e precisam do objeto vivo — a pose, o SVG montado, `repaint()` —
    // porque medir o rig parado no arquivo mede outra coisa.
    //
    // No estúdio antigo eles chegavam nele pela fibra do React: achavam o
    // palco no DOM, liam a chave `__reactFiber$…` do elemento e subiam a
    // árvore atrás de `stateNode.logic`. Era um caminho por dentro das
    // vísceras do framework, e o framework foi embora.
    //
    // Aqui a porta é declarada. Um campo global, com nome, posto quando o
    // componente já está montado — que é justamente quando a medição pode
    // começar.
    (globalThis as unknown as { __estudio?: EstudioComponent }).__estudio = this;
    this.componentDidMount();
  }

  ngOnDestroy(): void {
    delete (globalThis as unknown as { __estudio?: EstudioComponent }).__estudio;
    this.componentWillUnmount();
  }

  setState(parcial: Partial<EstadoUI>, depois?: () => void): void {
    Object.assign(this.state, parcial);
    if (depois) depois();
    this.agendarCiclo();
  }

  forceUpdate(): void {
    this.agendarCiclo();
  }

  private agendarCiclo(): void {
    if (this.cicloPedido) return;
    this.cicloPedido = true;
    queueMicrotask(() => {
      this.cicloPedido = false;
      this.ciclo();
    });
  }

  /** um "render" do React: recalcula o painel, redesenha, e só então repinta */
  private ciclo(): void {
    if (this.dentroDoCiclo) return;
    this.dentroDoCiclo = true;
    try {
      this.vals = this.renderVals();
      this.cd.detectChanges();
      if (this.state.ready) this.componentDidUpdate();
    } finally {
      this.dentroDoCiclo = false;
    }
  }
}

// O mesmo merge de declaração dos módulos, e aqui pelo motivo simétrico: é este
// objeto que ganha os 86 métodos em tempo de execução, logo abaixo.
export interface EstudioComponent extends Estudio {}

misturar(EstudioComponent.prototype, montagem, pose, exportar, vista,
  editorModo, editorGeometria, editorTela, editorArvore, painel);
