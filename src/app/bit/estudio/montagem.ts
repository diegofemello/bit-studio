// bit/estudio/montagem.ts — o boot do estúdio: eixos, rig do disco, laço de quadro
//
// Corpo de classe puro: `misturar()` copia estes métodos para o componente do
// estúdio (ver app/estudio/estudio.ts), então `this` continua sendo o componente.
//
// OS TRÊS MÓDULOS PESADOS AGORA ENTRAM POR IMPORT ESTÁTICO. No estúdio antigo
// eles vinham por `BIT.carregar()`, um import() dinâmico resolvido contra
// document.baseURI — o único jeito de um script CLÁSSICO carregado por `src`
// achar um irmão. Aqui tudo é módulo desde o começo e o empacotador resolve o
// caminho: o rodeio perdeu o motivo, e com ele foi embora a corrida em que a
// malha podia não estar pronta no primeiro quadro.
import type { Estudio } from '../tipos';
import { rigAtual, chaveSalva } from '../rig/escolha';
import { makeSkin } from '../malha/skin';
import * as lottieExport from '../lottie/lottie-export';
import * as skinExport from '../malha/skin-export';

export class Montagem {
  // Refaz o campo de pesos a partir dos SKIN_BONES/SKIN_REGION de agora.
  //
  // A mesma expressão de cinco linhas aparecia em três lugares — o boot aqui,
  // e descartar edições e sair do editor em editor-modo.ts — e um portão
  // precisava de uma quarta, de dentro do navegador: afinar.mjs varia os raios
  // das cápsulas e remonta a malha a cada variante. Antes ele importava
  // `./src/malha/skin.js` pela URL, que era possível porque o estúdio era um
  // arquivo servido cru. Empacotado, esse caminho não existe mais, e a saída
  // não é reabrir a caixa: é o estúdio ter o método.
  remontarMalha(){
    this.skin = makeSkin(this.svg, this.SKIN_BONES.map(n=>({
      name:n, a:this.BONES[n].pivot, b:this.BONES[n].tip, ...this.SKIN_REGION[n] })),
      this.SKIN_BIND, this.SKIN_REL);
  }
  computeAxes(){ for(const b in this.BONES){ const B=this.BONES[b];
    const dx=B.tip[0]-B.pivot[0], dy=B.tip[1]-B.pivot[1];
    B.axis=Math.atan2(dy,dx)*180/Math.PI; B.len=Math.hypot(dx,dy); } }
  componentDidMount(){
    this.computeAxes();
    for(const b in this.BONES) this.pose[b] = {r:0,tx:0,ty:0,sl:1,sw:1};
    Object.entries(this.REST).forEach(([b,v])=>Object.assign(this.pose[b],v));
    this.zback = {...this.REST_Z};
    this.setState({poses: JSON.parse(localStorage.getItem('bit_user_poses_v1')||'[]')});
    this.exp = lottieExport;
    this.skinExp = skinExport;
    const stored = localStorage.getItem(chaveSalva());
    (stored ? Promise.resolve(stored) : fetch(rigAtual().arquivo).then(r=>r.text())).then(t=>{
      const host = this.stageRef.current; if(!host) return;
      host.innerHTML = t;
      this.svg = host.querySelector('svg')!;
      this.svg.removeAttribute('width'); this.svg.removeAttribute('height');
      this.svg.style.cssText = 'max-height:100%;max-width:100%;height:100%;width:auto;user-select:none';
      this.bones = {};
      for(const b in this.BONES){ const el=this.svg.querySelector<SVGElement>('#'+b);
        this.bones[b] = {el};
        if(el&&el.dataset['pivot']) this.BONES[b].pivot=el.dataset['pivot'].split(',').map(Number);
        if(el&&el.dataset['tip']) this.BONES[b].tip=el.dataset['tip'].split(',').map(Number); }
      this.computeAxes();
      this.remontarMalha();
      this.buildOverlay(); this.applyZ();
      this.applyExpr('neutro'); this.applyHands(); this.applyRoupa();
      this.svg.addEventListener('pointerdown', e=>this.onDown(e));
      window.addEventListener('pointermove', e=>this.onMove(e));
      window.addEventListener('pointerup', ()=>{this.drag=null; this.panDrag=null; this.edUp(); this.updateCursor();});
      host.addEventListener('wheel', e=>this.onWheel(e), {passive:false});
      this.setState({ready:true});
      this.repaint();
      this.lastTs = performance.now();
      this.loop = ts=>{ this.tick((ts-this.lastTs)/1000); this.lastTs=ts; this.raf=requestAnimationFrame(this.loop); };
      this.raf = requestAnimationFrame(this.loop);
      this.onVis = ()=>{ if(document.visibilityState==='visible'){
        this.lastTs=performance.now(); cancelAnimationFrame(this.raf);
        this.raf=requestAnimationFrame(this.loop); this.repaint(); } };
      document.addEventListener('visibilitychange', this.onVis);
    });
  }
  componentWillUnmount(){ cancelAnimationFrame(this.raf);
    if(this.onVis) document.removeEventListener('visibilitychange', this.onVis); }
  componentDidUpdate(){ this.repaint(); }
}

// merge de declaração: dá ao `this` de cada método acima o contrato inteiro
// do estúdio, que é o que `misturar` monta em tempo de execução.
export interface Montagem extends Estudio {}
export const montagem = Montagem.prototype;
