// bit/estudio/exportar.ts — baixar SVG, montar o Lottie e assar a malha deformada
//
// Corpo de classe puro: `misturar()` copia estes métodos para o componente do
// estúdio (ver app/estudio/estudio.ts), então `this` continua sendo o componente
// e nada aqui muda de significado por ter mudado de arquivo.
import type { AmostraMalha, Estudio, NoLottie, Osso, TrilhasSeq } from '../tipos';

export class Exportar {
  // ---- exportação ----
  download(name: string, text: string, mime: string){ const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([text],{type:mime})); a.download=name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),5000); }
  stretchOpts(){ const artMat: Record<string, number[]>={}, delta: Record<string, number[]>={};
    for(const b in this.BONES){ const m=this.artM(b,this.pose);
      if(this.pose[b]['sl']!==1||this.pose[b]['sw']!==1) artMat[b]=[m.a,m.b,m.c,m.d,m.e,m.f];
      const d=this.deltaOf(b,this.pose); if(d[0]||d[1]) delta[b]=d; }
    const skeleton: Record<string, Pick<Osso,'parent'|'pivot'>>={};
    for(const b in this.BONES) skeleton[b]={parent:this.BONES[b].parent, pivot:this.BONES[b].pivot};
    return {artMat, delta, skeleton}; }
  slotStateNow(){ const st: Record<string, boolean>={};
    this.svg.querySelectorAll<SVGGElement>('g.slot').forEach(g=>{st[g.id]=g.style.display!=='none';});
    if(this.blinkClosed){ const open=this.EXPR[this.state.expr].eyes==='open';
      st['slot_eyeL_open']=st['slot_eyeR_open']=open;
      st['slot_eyeL_closed']=st['slot_eyeR_closed']=!open; }
    return st; }
  exportSVG(){ const clone=this.svg.cloneNode(true) as SVGSVGElement;
    clone.lastChild!.remove(); clone.setAttribute('width','998'); clone.setAttribute('height','1024');
    clone.removeAttribute('style');
    this.download('bit-pose.svg', new XMLSerializer().serializeToString(clone), 'image/svg+xml'); }
  exportLottie(kind: string){ if(!this.exp)return;
    let anim: TrilhasSeq | null, name: string;
    if(kind==='seq'){ anim=this.seqTracks(); name='bit-sequencia';
      if(!anim){alert('Sequência vazia — adicione poses com o botão +.');return;} }
    else { const a=this.ANIMS[kind]; anim={dur:a.dur, tracks:JSON.parse(JSON.stringify(a.tracks))}; name='bit-'+kind; }
    // daqui para baixo `anim` existe: o ramo da sequência já voltou se era vazia
    if(this.state.wag && !anim.tracks['bone_tail']){ const keys: number[][]=[]; const P=1.4;
      for(let t=0;t<=anim.dur+0.001;t+=P/4) keys.push([Math.min(t,anim.dur), Math.round(Math.sin(t*2*Math.PI/P)*6*10)/10]);
      anim.tracks['bone_tail']={r:keys}; }
    const slotOp: Record<string, number[][]>={};
    if(this.state.blink && this.EXPR[this.state.expr].eyes==='open' && anim.dur>1.5){
      const open=[[0,100]], closed=[[0,0]];
      for(let t=1.6;t<anim.dur-0.3;t+=3.4){ open.push([t,0],[t+0.13,100]); closed.push([t,100],[t+0.13,0]); }
      slotOp['slot_eyeL_open']=open; slotOp['slot_eyeR_open']=JSON.parse(JSON.stringify(open));
      slotOp['slot_eyeL_closed']=closed; slotOp['slot_eyeR_closed']=JSON.parse(JSON.stringify(closed)); }
    const st=this.slotStateNow();
    if(slotOp['slot_eyeL_closed']){ st['slot_eyeL_closed']=true; st['slot_eyeR_closed']=true; }
    const json=this.exp.buildLottie(this.svg, anim, st, slotOp, name, this.stretchOpts());
    this.bakeSkin(json, anim);
    this.download(name+'.json', JSON.stringify(json), 'application/json'); }

  // assa a malha deformada como keyframes de path e intercala na ordem de pintura
  bakeSkin(json: NoLottie, anim: TrilhasSeq){
    const skin=this.skin, skinExp=this.skinExp;
    if(!skin || !skinExp) return;
    const fr=json['fr'] as number, step=1/(this.props.taxaDeMalha ?? 8);
    const moves=Object.keys(anim.tracks).some(b=>this.SKIN_BONES.includes(b));
    const times=moves ? Array.from({length:Math.max(2,Math.round(anim.dur/step)+1)},(_,i)=>Math.min(i*step,anim.dur)) : [0];
    const samples=times.map(t=>{
      const p=this.poseAt(anim,t);
      skin.deform(this.SKIN_BONES.map(n=>this.boneM(n,p)));
      const shapes: AmostraMalha['shapes']={};
      for(const r of skin.recs) shapes[r.el.id]=skinExp.toLottie(r);
      return {t, shapes};
    });
    const camadas=json['layers'] as NoLottie[];
    let maxInd=0; for(const l of camadas) maxInd=Math.max(maxInd, l['ind'] as number);
    const skinLayers=skinExp.buildSkinLayers(this.svg, this.SKIN_GROUPS, samples, fr,
      json['op'] as number, maxInd+1);
    // ordem: grupos de topo, da frente para trás (Lottie pinta o primeiro por cima)
    const back: number[]=[]; for(const b in this.Z_KEY) if(this.zback[b]) back.push(this.Z_KEY[b]);
    const idxs=[...this.Z_GROUPS.keys()];
    const seq=[...back, ...idxs.filter(i=>!back.includes(i))];
    const groupOf=(nm: string): string | null=>{
      // malha é quem está em SKIN_GROUPS, não quem se chama skin_* (ver a nota
      // em editor-tela.js: a mão do corpo nu é malha e se chama slot_handL_open)
      if(this.SKIN_GROUPS.some(g=>g.id===nm)) return nm;
      if(nm.endsWith('_sh')) return nm.slice(0,-3);
      const el=this.svg.querySelector('#'+nm);
      const bone=el&&el.closest('g[id^=bone_]'); if(bone) return bone.id;
      // Grupo de topo que não fica sob nenhum osso — hoje os punhos das mangas
      // (punho_handL/R). Sem isto groupOf devolvia null, o rank virava -1 e a
      // camada afundava para o fim da pilha na exportação: o punho saía por
      // trás de tudo, só no Lottie, sem nada aparecer errado no palco.
      return (el && el.id) ? el.id : null; };
    const rank: Record<string, number>={};
    seq.forEach((gi,order)=>this.Z_GROUPS[gi].forEach(id=>rank[id]=order));
    const shape=[...camadas.filter(l=>l['ty']===4), ...skinLayers];
    const nulls=camadas.filter(l=>l['ty']!==4);
    shape.forEach((l,i)=>{ const g=groupOf(l['nm'] as string);
      l['__i']=i; l['__r']=(g!==null ? rank[g] : undefined) ?? -1; });
    shape.sort((a,b)=> ((b['__r'] as number)-(a['__r'] as number))
      || ((a['__i'] as number)-(b['__i'] as number)));
    shape.forEach(l=>{delete l['__i']; delete l['__r'];});
    json['layers']=[...shape, ...nulls];
    this.repaint(); }

  // ===== EDITOR SVG =====
}

// merge de declaração: dá ao `this` de cada método acima o contrato inteiro
// do estúdio, que é o que `misturar` monta em tempo de execução.
export interface Exportar extends Estudio {}
export const exportar = Exportar.prototype;
