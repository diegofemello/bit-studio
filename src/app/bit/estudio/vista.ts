// bit/estudio/vista.ts — viewBox, zoom e pan do palco
//
// Corpo de classe puro: `misturar()` copia estes métodos para o componente do
// estúdio (ver app/estudio/estudio.ts), então `this` continua sendo o componente
// e nada aqui muda de significado por ter mudado de arquivo.
import type { Enquadre, Estudio } from '../tipos';

export class Vista {
  // ---- zoom / pan ----
  k(){ return this.view ? this.view.w/998 : 1; }
  setViewBox(v: Enquadre){
    v.w=Math.max(60,Math.min(4000,v.w)); v.h=v.w*(1024/998);
    this.view=v; this.svg.setAttribute('viewBox',`${v.x} ${v.y} ${v.w} ${v.h}`);
    const z=Math.round(998/v.w*100);
    if(z!==this.state.zoom) this.setState({zoom:z});
    if(this.state.editor) this.drawEditor();
    else { const p=this.effectivePose(); this.updateHandles(p); } }
  onWheel(e: WheelEvent){
    if(!this.svg) return; e.preventDefault();
    const f=e.deltaY>0?1.13:1/1.13;
    const pt=this.svgPoint(e);
    const v=this.view||{x:0,y:0,w:998,h:1024};
    const w=Math.max(60,Math.min(4000,v.w*f)); const rf=w/v.w;
    this.setViewBox({x:pt.x-(pt.x-v.x)*rf, y:pt.y-(pt.y-v.y)*rf, w, h:v.h*rf}); }
  zoomBy(f: number){ if(!this.svg)return; const v=this.view||{x:0,y:0,w:998,h:1024};
    const cx=v.x+v.w/2, cy=v.y+v.h/2;
    const w=Math.max(60,Math.min(4000,v.w*f)); const rf=w/v.w;
    this.setViewBox({x:cx-(cx-v.x)*rf, y:cy-(cy-v.y)*rf, w, h:v.h*rf}); }
  startPan(e: PointerEvent){ this.panDrag={x:e.clientX, y:e.clientY}; e.preventDefault(); }
}

// merge de declaração: dá ao `this` de cada método acima o contrato inteiro
// do estúdio, que é o que `misturar` monta em tempo de execução.
export interface Vista extends Estudio {}
export const vista = Vista.prototype;
