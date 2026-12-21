// bit/estudio/editor-tela.ts — o que o editor DESENHA e o que o ponteiro faz em cima disso
//
// Corpo de classe puro: `misturar()` copia estes métodos para o componente do
// estúdio (ver app/estudio/estudio.ts), então `this` continua sendo o componente
// e nada aqui muda de significado por ter mudado de arquivo.
import type { ArrastoEditor, Estudio, Geom } from '../tipos';


export class EditorTela {
  drawEditor(){
    const O=this.edOverlay; if(!O)return; O.innerHTML='';
    const NS='http://www.w3.org/2000/svg'; const K=this.k();
    const mk=(tag: string,at: Record<string, string|number>)=>{
      const el=document.createElementNS(NS,tag);
      for(const k in at)el.setAttribute(k,String(at[k]));O.appendChild(el);return el as SVGElement;};
    if(this.state.edMode==='pivots'){
      for(const b in this.BONES){ const B=this.BONES[b];
        mk('line',{x1:B.pivot[0],y1:B.pivot[1],x2:B.tip[0],y2:B.tip[1],stroke:'#F9BB13','stroke-width':2.5*K,opacity:0.55,'pointer-events':'none'});
        const tp=mk('rect',{x:B.tip[0]-7*K,y:B.tip[1]-7*K,width:14*K,height:14*K,fill:'#7FD1E0',stroke:'#141413','stroke-width':2.5*K,
          transform:`rotate(45 ${B.tip[0]} ${B.tip[1]})`});
        tp.dataset['edpv']=b+':tip'; tp.style.cursor='grab';
        const pv=mk('rect',{x:B.pivot[0]-9*K,y:B.pivot[1]-9*K,width:18*K,height:18*K,fill:'#F9BB13',stroke:'#141413','stroke-width':2.5*K});
        pv.dataset['edpv']=b+':pivot'; pv.style.cursor='grab';
        const tx=mk('text',{x:B.pivot[0]+13*K,y:B.pivot[1]-11*K,fill:'#FCDD98','font-size':15*K,'pointer-events':'none',
          'font-family':'Helvetica','paint-order':'stroke',stroke:'#141413','stroke-width':3*K});
        tx.textContent=b.replace('bone_','');
      }
      return;
    }
    // contorno das geometrias na seleção múltipla
    if(this.edMultiSel && this.edMultiSel.length>1){
      for(const m of this.edMultiSel){ if(!m.isConnected)continue;
        try{ const bb=(m as SVGGraphicsElement).getBBox();
          mk('rect',{x:bb.x-4,y:bb.y-4,width:bb.width+8,height:bb.height+8,fill:'none',
            stroke:'#E06054','stroke-width':2*K,'stroke-dasharray':`${6*K} ${5*K}`,'pointer-events':'none'});
        }catch(err){} }
    }
    const el=this.edSelEl; if(!el)return;
    if(this.state.edMode==='movepiece' || el.tagName!=='path'){
      const target: Geom = this.state.edSelGroup
        ? this.svg.querySelector<Geom>('#'+this.state.edSelGroup) || el : el;
      try{ const bb=((target.tagName==='defs'?el:target) as SVGGraphicsElement).getBBox();
        mk('rect',{x:bb.x-6,y:bb.y-6,width:bb.width+12,height:bb.height+12,fill:'none',
          stroke:'#F9BB13','stroke-width':2,'stroke-dasharray':'8 6','pointer-events':'none'});
      }catch(err){}
      if(el.tagName!=='path' && this.state.edMode==='points'){
        const bb=(el as SVGGraphicsElement).getBBox();
        const d=mk('circle',{cx:bb.x+bb.width/2,cy:bb.y+bb.height/2,r:8,fill:'#F9BB13',stroke:'#141413','stroke-width':2.5});
        d.dataset['edp']='center'; d.style.cursor='grab';
      }
      if(this.state.edMode==='movepiece') return;
    }
    if(el.tagName!=='path') return;
    if(!this.edCmds) this.edCmds=this.parseD(el.getAttribute('d')!);
    const cmds=this.edCmds!;
    const nAnchors=cmds.filter(c=>c.c!=='Z').length;
    const showCtrl=nAnchors<170;
    cmds.forEach((c,ci)=>{
      if((c.c==='C'||c.c==='Q')&&showCtrl){
        const prev=this.anchorBefore(cmds,ci);
        const end=c.pts[c.pts.length-1];
        if(prev) mk('line',{x1:prev[0],y1:prev[1],x2:c.pts[0][0],y2:c.pts[0][1],stroke:'#7FD1E0','stroke-width':1.2*K,opacity:0.5,'pointer-events':'none'});
        const b=c.c==='C'?c.pts[1]:c.pts[0];
        mk('line',{x1:end[0],y1:end[1],x2:b[0],y2:b[1],stroke:'#7FD1E0','stroke-width':1.2*K,opacity:0.5,'pointer-events':'none'});
      }
    });
    cmds.forEach((c,ci)=>{
      if(c.c==='Z')return;
      if((c.c==='C'||c.c==='Q')&&showCtrl){
        for(let k=0;k<c.pts.length-1;k++){
          const d=mk('circle',{cx:c.pts[k][0],cy:c.pts[k][1],r:4.5*K,fill:'#7FD1E0',stroke:'#141413','stroke-width':1.5*K});
          d.dataset['edp']=ci+':'+k; d.style.cursor='grab'; }
      }
      const a=c.pts[c.pts.length-1];
      const sel=this.edPtSel&&this.edPtSel.has(ci);
      const d=mk('circle',{cx:a[0],cy:a[1],r:(sel?7:6)*K,fill:sel?'#E06054':'#FCFCFB',stroke:'#141413','stroke-width':2*K});
      d.dataset['edp']=ci+':'+(c.pts.length-1); d.style.cursor='grab';
    });
  }

  edSelectPath(el: Geom, additive: boolean){
    if(additive && this.edSelEl && el!==this.edSelEl){
      this.edMultiSel=this.edMultiSel&&this.edMultiSel.length?this.edMultiSel:[this.edSelEl];
      const i=this.edMultiSel.indexOf(el);
      i>=0 ? this.edMultiSel.splice(i,1) : this.edMultiSel.push(el);
      this.setState({info:`${this.edMultiSel.length} geometrias selecionadas — "Mesclar" une num só path.`}, ()=>this.drawEditor());
      return;
    }
    this.edMultiSel=[el];
    this.edSelEl=el; this.edCmds=null; this.edPtSel=new Set();
    this.setState({edSelKey:el.dataset['ei']??null, edSelGroup:null, info:''}, ()=>this.drawEditor());
  }
  edSelectGroup(id: string){
    const abertos=this.state.edOpen||[];
    const novo=abertos.indexOf(id)>=0 ? abertos.filter(k=>k!==id) : [...abertos, id];
    this.edSelEl=null; this.edCmds=null;
    this.setState({edSelGroup:id, edSelKey:null, edOpen:novo}, ()=>this.drawEditor());
  }
  // abre a trilha inteira até um elemento, para a linha dele aparecer na lista
  edAbrirAte(el: Geom){
    const trilha: string[]=[];
    for(let p=el.parentElement; p && p!==this.svg as Element; p=p.parentElement)
      if(p.id) trilha.push(p.id);
    const abertos=this.state.edOpen||[];
    const novo=[...abertos, ...trilha.filter(k=>abertos.indexOf(k)<0)];
    if(novo.length!==abertos.length) this.setState({edOpen:novo});
  }

  // alvos de "mover peça" para um grupo selecionado
  edMoveTargets(): Geom[] {
    const gid=this.state.edSelGroup;
    if(!gid && this.edSelEl) return [this.edSelEl];
    if(!gid) return [];
    if(gid==='__defs') return [];
    // Grupo de malha se ESTÁ em SKIN_GROUPS, não se o id começa com 'skin_'.
    // O prefixo era só convenção, e prendia o nome do grupo: a mão do corpo nu
    // precisa se chamar slot_handL_open para applyHands() poder apagá-la, e
    // continua sendo malha.
    const grp=this.SKIN_GROUPS.find(g=>g.id===gid);
    if(grp){
      // o contorno (p0_*) manda; grupo sem cópia de contorno (o trapézio) usa
      // as próprias peças, senão "mover peça" não teria alvo nenhum ali.
      const out: Geom[]=[];
      const conts=grp.useIds.filter(x=>x.startsWith('p0_'));
      for(const u of (conts.length?conts:grp.useIds)){
        const e=this.svg.querySelector<Geom>('#'+u); if(e)out.push(e); }
      if(grp.clipId){ const clip=this.svg.querySelector<Geom>('#'+grp.clipId); if(clip)out.push(clip); }
      return out;
    }
    const e=this.svg.querySelector<Geom>('#'+gid); return e?[e]:[];
  }

  edDown(e: PointerEvent){
    const t=e.target as Geom, ds=t.dataset||{};
    const pt=this.svgPoint(e);
    if(ds['edp']!==undefined){
      if(ds['edp']==='center'){ this.edDrag={type:'center', last:pt, dot:t};
        this.pushUndo({type:'geom', items:this.geomSnap(this.edSelEl!)}); }
      else { const [ci,k]=ds['edp'].split(':').map(Number);
        this.edDrag={type:'pt', ci, k, last:pt, dot:t, start:pt, moved:false,
          shift:e.shiftKey||e.ctrlKey||e.metaKey};
        this.pushUndo({type:'d', el:this.edSelEl!, d:this.edSelEl!.getAttribute('d')}); }
    }
    else if(ds['edpv']!==undefined){
      const [bone,which]=ds['edpv'].split(':') as [string, 'pivot'|'tip'];
      // vínculos: pivô do filho == ponta do pai (e vice-versa) andam juntos
      const B=this.BONES[bone];
      const cur=which==='pivot'?B.pivot:B.tip;
      const linked: string[][]=[];
      for(const ob in this.BONES){ if(ob===bone)continue; const O=this.BONES[ob];
        if(Math.hypot(O.pivot[0]-cur[0],O.pivot[1]-cur[1])<1) linked.push([ob,'pivot']);
        if(Math.hypot(O.tip[0]-cur[0],O.tip[1]-cur[1])<1) linked.push([ob,'tip']); }
      this.edDrag={type:'pv', bone, which, linked, last:pt};
      this.pushUndo({type:'bones', data:this.bonesSnap()});
    }
    else if(this.state.edMode==='movepiece'){
      const targets=this.edMoveTargets();
      if(!targets.length){ if(!(e.shiftKey||e.ctrlKey||e.metaKey)) this.startPan(e); return; }
      this.edDrag={type:'group', targets, last:pt, moved:[0,0]};
      this.pushUndo({type:'multi', entries:[
        {type:'bones', data:this.bonesSnap()},
        ...targets.map(t=>({type:'geom' as const, items:this.geomSnap(t)})) ]});
    }
    else {
      // clique direto numa geometria seleciona (path/ellipse/rect/circle ou <use> de peça)
      let g: Geom=t;
      if(g.tagName==='use'){ const ref=g.getAttribute('href')||g.getAttribute('xlink:href');
        if(ref) g=this.svg.querySelector<Geom>(ref)||g; }
      if(g!==this.svg as Element && /^(path|ellipse|rect|circle)$/.test(g.tagName)
          && !g.closest('[data-overlay]')){
        e.preventDefault();
        const add=e.shiftKey||e.ctrlKey||e.metaKey;
        this.edSelectPath(g, add);
        if(!add) this.edAbrirAte(g);
        return; }
      // com modificador pressionado o clique é de seleção — nunca arrastar a vista
      if(e.shiftKey||e.ctrlKey||e.metaKey) return;
      this.startPan(e); return; }
    e.preventDefault();
    try{ t.setPointerCapture(e.pointerId);
      t.onpointermove=ev=>this.onMove(ev as PointerEvent);
      t.onpointerup=()=>{ this.edUp(); t.onpointermove=null; t.onpointerup=null; };
    }catch(err){}
  }
  edMove(e: PointerEvent){
    const D=this.edDrag; if(!D)return;
    const pt=this.svgPoint(e);
    const dx=pt.x-D.last.x, dy=pt.y-D.last.y; D.last=pt;
    if(D.type==='pt'){
      const cmds=this.edCmds!, c=cmds[D.ci];
      if(Math.hypot(pt.x-D.start.x, pt.y-D.start.y)>2.5) D.moved=true;
      const isAnchor=D.k===c.pts.length-1;
      c.pts[D.k][0]+=dx; c.pts[D.k][1]+=dy;
      if(isAnchor){
        if(c.c==='C'){ c.pts[1][0]+=dx; c.pts[1][1]+=dy; }
        const nx=cmds[D.ci+1];
        if(nx&&(nx.c==='C'||nx.c==='Q')){ nx.pts[0][0]+=dx; nx.pts[0][1]+=dy; }
      }
      this.edSelEl!.setAttribute('d', this.serializeD(cmds));
      D.dot.setAttribute('cx',String(c.pts[D.k][0])); D.dot.setAttribute('cy',String(c.pts[D.k][1]));
      this.setState({info:`ponto ${D.ci} — ${c.pts[D.k][0].toFixed(0)}, ${c.pts[D.k][1].toFixed(0)}`});
    }
    else if(D.type==='center'){
      this.translateEl(this.edSelEl!,dx,dy);
      // o ponto foi criado aqui mesmo, em drawEditor, com cx e cy
      D.dot.setAttribute('cx',String(+D.dot.getAttribute('cx')!+dx));
      D.dot.setAttribute('cy',String(+D.dot.getAttribute('cy')!+dy));
    }
    else if(D.type==='pv'){
      const move=(bone: string,which: string)=>{ const B=this.BONES[bone];
        const arr=which==='pivot'?B.pivot:B.tip; arr[0]+=dx; arr[1]+=dy;
        const el=this.bones[bone].el as SVGElement|null;
        if(el){ el.dataset['pivot']=B.pivot.map(v=>+v.toFixed(1)).join(',');
          el.dataset['tip']=B.tip.map(v=>+v.toFixed(1)).join(','); } };
      move(D.bone,D.which);
      for(const [b,w] of D.linked) move(b,w);
      this.drawEditor();
      const eixo=(this.BONES[D.bone][D.which] as number[]);
      this.setState({info:`${D.bone.replace('bone_','')} ${D.which==='pivot'?'articulação':'ponta'} — ${eixo[0].toFixed(0)}, ${eixo[1].toFixed(0)}`});
    }
    else if(D.type==='group'){
      D.moved[0]+=dx; D.moved[1]+=dy;
      for(const t of D.targets as Geom[])
        t.setAttribute('transform',`translate(${D.moved[0]} ${D.moved[1]})`);
    }
  }
  edUp(){
    const D=this.edDrag; if(!D)return; this.edDrag=null;
    if(D.type==='pt' && !D.moved){
      // clique sem arrastar = selecionar ponto (âncora)
      this.edUndo.pop(); // nada mudou
      const c=this.edCmds![D.ci];
      if(D.k===c.pts.length-1){
        if(!D.shift) this.edPtSel=new Set(this.edPtSel&&this.edPtSel.has(D.ci)&&this.edPtSel.size===1?[]:[D.ci]);
        else { this.edPtSel=new Set(this.edPtSel||[]);
          this.edPtSel.has(D.ci)?this.edPtSel.delete(D.ci):this.edPtSel.add(D.ci); }
        this.setState({info:`${this.edPtSel.size} ponto(s) selecionado(s) — Delete apaga`});
      }
      this.drawEditor(); return;
    }
    if(D.type==='group'){
      for(const t of D.targets as Geom[]){ t.removeAttribute('transform');
        this.translateEl(t,D.moved[0],D.moved[1]); }
      const gid=this.state.edSelGroup;
      if(gid && gid.startsWith('bone_')){
        const B=this.BONES[gid];
        B.pivot[0]+=D.moved[0]; B.pivot[1]+=D.moved[1];
        B.tip[0]+=D.moved[0]; B.tip[1]+=D.moved[1];
        const el=this.bones[gid].el as SVGElement|null;
        if(el){ el.dataset['pivot']=B.pivot.map(v=>+v.toFixed(1)).join(',');
          el.dataset['tip']=B.tip.map(v=>+v.toFixed(1)).join(','); }
      }
      this.edCmds=null;
      this.setState({info:`peça movida ${D.moved[0].toFixed(0)}, ${D.moved[1].toFixed(0)}`});
    }
    this.drawEditor();
  }
}

// merge de declaração: dá ao `this` de cada método acima o contrato inteiro
// do estúdio, que é o que `misturar` monta em tempo de execução.
export interface EditorTela extends Estudio {}
export const editorTela = EditorTela.prototype;
