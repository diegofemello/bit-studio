// bit/estudio/editor-modo.ts — entrar e sair do editor, recarregar o rig do disco, teclas
//
// Corpo de classe puro: `misturar()` copia estes métodos para o componente do
// estúdio (ver app/estudio/estudio.ts), então `this` continua sendo o componente
// e nada aqui muda de significado por ter mudado de arquivo.
import type { Estudio } from '../tipos';
import { rig, chaveSalva } from '../rig/escolha';

export class EditorModo {
  onKey(e: KeyboardEvent){
    if(!this.state.editor) return;
    const tag=document.activeElement?.tagName;
    if(tag==='INPUT'||tag==='TEXTAREA') return;
    if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='z'){ e.preventDefault(); this.undo(); }
    else if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='d'){ e.preventDefault(); this.edDuplicate(); }
    else if(e.key==='Delete'||e.key==='Backspace'){ e.preventDefault();
      if(this.edPtSel && this.edPtSel.size) this.edDeletePoints();
      else this.edDeleteElement(); }
  }

  enterEditor(){
    this.edUndo=[]; this.edPtSel=new Set();
    this.stopAnim(false); this.seqPlay=null;
    for(const b in this.pose) this.pose[b]={r:0,tx:0,ty:0,sl:1,sw:1};
    this.zback={}; this.applyZ();
    this.applyDOM(this.pose);
    if(this.overlay){ this.overlay.dataset['overlay']='1'; this.overlay.style.display='none'; }
    let ei=0; this.svg.querySelectorAll<SVGElement>('path,ellipse,rect,circle')
      .forEach(el=>{ el.dataset['ei']=String(ei++); });
    const NS='http://www.w3.org/2000/svg';
    this.edOverlay=document.createElementNS(NS,'g') as SVGGElement;
    this.edOverlay.dataset['overlay']='1';
    this.svg.appendChild(this.edOverlay);
    this.edSelEl=null; this.edCmds=null; this.edDrag=null;
    this.setState({editor:true, edMode:'points', edSelKey:null, edSelGroup:null, edOpen:[], info:''},
      ()=>this.drawEditor());
    if(!this.keyBound){ this.keyBound=(e: KeyboardEvent)=>this.onKey(e);
      window.addEventListener('keydown', this.keyBound); }
  }
  // recarrega o rig do último salvamento (ou original), descartando edições não salvas
  reloadRig(){
    const stored=localStorage.getItem(chaveSalva());
    (stored?Promise.resolve(stored):fetch(rig().arquivo).then(r=>r.text())).then(t=>{
      const host=this.stageRef.current; if(!host)return;
      if(this.edOverlay){ this.edOverlay.remove(); this.edOverlay=null; }
      host.innerHTML=t;
      this.svg=host.querySelector('svg')!;
      this.svg.removeAttribute('width'); this.svg.removeAttribute('height');
      this.svg.style.cssText='max-height:100%;max-width:100%;height:100%;width:auto;user-select:none';
      this.view=null;
      for(const b in this.BONES){ const el=this.svg.querySelector<SVGElement>('#'+b);
        this.bones[b]={el};
        if(el&&el.dataset['pivot']) this.BONES[b].pivot=el.dataset['pivot'].split(',').map(Number);
        if(el&&el.dataset['tip']) this.BONES[b].tip=el.dataset['tip'].split(',').map(Number); }
      this.computeAxes();
      this.buildOverlay();
      this.applyExpr(this.state.expr); this.applyHands(); this.applyRoupa(); this.applyZ();
      this.svg.addEventListener('pointerdown', e=>this.onDown(e));
      this.remontarMalha();
      this.setState({editor:false, zoom:100, info:'Edições descartadas.'}, ()=>this.repaint());
    });
  }
  exitEditor(){
    if(this.edOverlay){ this.edOverlay.remove(); this.edOverlay=null; }
    this.edSelEl=null; this.edCmds=null;
    this.computeAxes();
    this.remontarMalha();
    this.setState({editor:false}, ()=>{
      if(this.overlay) this.overlay.style.display='';
      this.repaint(); });
  }
}

// merge de declaração: dá ao `this` de cada método acima o contrato inteiro
// do estúdio, que é o que `misturar` monta em tempo de execução.
export interface EditorModo extends Estudio {}
export const editorModo = EditorModo.prototype;
