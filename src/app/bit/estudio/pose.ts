// bit/estudio/pose.ts — matriz de osso, pose efetiva, animação, alças e arrasto
//
// Corpo de classe puro: `misturar()` copia estes métodos para o componente do
// estúdio (ver app/estudio/estudio.ts), então `this` continua sendo o componente
// e nada aqui muda de significado por ter mudado de arquivo.
import type { AnimRig, Estudio, PoseOssos, PoseSalva, TrilhasSeq } from '../tipos';


export class Pose {
  // ---- matrizes ----
  // esticamento fica só na arte do osso: T(p)·R(axis)·S(sl,sw)·R(-axis)·T(-p)
  artM(b: string, p: PoseOssos){ const s=p[b], B=this.BONES[b];
    if(s['sl']===1 && s['sw']===1) return new DOMMatrix();
    const [px,py]=B.pivot;
    return new DOMMatrix().translate(px,py).rotate(B.axis!).scale(s['sl'],s['sw'])
      .rotate(-B.axis!).translate(-px,-py); }
  // deslocamento que o esticamento do pai impõe ao pivô deste osso
  deltaOf(b: string, p: PoseOssos){ const par=this.BONES[b].parent; if(!par) return [0,0];
    const s=p[par]; if(s['sl']===1 && s['sw']===1) return [0,0];
    const [px,py]=this.BONES[b].pivot;
    const q=this.artM(par,p).transformPoint(new DOMPoint(px,py));
    return [q.x-px, q.y-py]; }
  localM(b: string, p: PoseOssos){ const s=p[b]; const [px,py]=this.BONES[b].pivot;
    const [dx,dy]=this.deltaOf(b,p);
    return new DOMMatrix().translate(s['tx']+dx, s['ty']+dy).translate(px,py)
      .rotate(s['r']).translate(-px,-py); }
  worldM(b: string, p: PoseOssos){ let m=new DOMMatrix(); const chain: string[]=[]; let cur: string|null|undefined=b;
    while(cur){ chain.unshift(cur); cur=this.BONES[cur].parent; }
    for(const c of chain) m = m.multiply(this.localM(c,p)); return m; }
  boneM(b: string, p: PoseOssos){ return this.worldM(b,p).multiply(this.artM(b,p)); }
  applyDOM(p: PoseOssos){
    for(const b in this.BONES){ const el=this.bones[b].el; if(!el)continue;
      const m=this.boneM(b,p);
      el.setAttribute('transform',`matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})`); }
    // "Ocultar cauda": reaplicado a cada quadro de propósito. Sair do editor
    // e recarregar o rig recriam os grupos, e um display setado só no clique
    // se perderia em silêncio — a cauda voltaria no meio de uma bateria de
    // testes sem ninguém notar.
    const tail=this.bones['bone_tail'];
    if(tail&&tail.el) (tail.el as SVGElement).style.display=this.state.hideTail?'none':'';
    if(this.skin) this.skin.apply(this.SKIN_BONES.map(n=>this.boneM(n,p))); }
  applyZ(){ if(!this.svg)return;
    const order=[...this.Z_GROUPS.keys()];
    const back: number[]=[]; for(const b in this.Z_KEY) if(this.zback[b]) back.push(this.Z_KEY[b]);
    const seq=[...back, ...order.filter(i=>!back.includes(i))];
    for(const i of seq) for(const id of this.Z_GROUPS[i]){
      const el=this.svg.querySelector('#'+id); if(el) this.svg.appendChild(el); }
    if(this.overlay) this.svg.appendChild(this.overlay); }
  repaint(){ if(!this.svg||!this.bones||this.state.editor)return; const p=this.effectivePose();
    this.applyDOM(p); this.updateHandles(p); }

  poseAt(anim: TrilhasSeq | null | undefined, t: number): PoseOssos {
    const p: PoseOssos={}; for(const b in this.pose) p[b]={...this.pose[b]};
    const S=this.exp && this.exp.sample; if(!anim||!S) return p;
    const tt=t % anim.dur;
    for(const b in anim.tracks){ if(!p[b])continue;
      for(const prop in anim.tracks[b]){
        const v=S(anim.tracks[b][prop], tt);
        if(prop==='sy') p[b]['sw']=v*this.pose[b]['sw'];
        else if(prop==='sx') p[b]['sl']=v*this.pose[b]['sl'];
        else p[b][prop]=v; } }
    return p; }
  effectivePose(){
    const a: AnimRig | null = this.state.anim ? this.ANIMS[this.state.anim] : null;
    const p=this.poseAt(a, this.animT);
    const S=this.exp ? this.exp.sample : null;
    if(this.seqPlay && S){ const sq=this.seqPlay; const t=this.animT % sq.dur;
      for(const b in sq.tracks) for(const prop in sq.tracks[b]) p[b][prop]=S(sq.tracks[b][prop],t); }
    if(this.state.wag && !this.drag) p['bone_tail']['r'] += Math.sin(this.animT*2*Math.PI/1.4)*6;
    return p;
  }
  tick(dt: number){
    if(this.state.editor) return;
    this.animT += dt*(this.props.velocidade ?? 1);
    if(this.seqPlay && this.animT >= this.seqPlay.dur) this.seqPlay=null;
    if(this.state.blink && this.EXPR[this.state.expr].eyes==='open'){
      this.blinkTimer += dt;
      const closed=(this.blinkTimer % 3.4) > 3.27;
      if(closed!==this.blinkClosed){ this.blinkClosed=closed; this.setEyes(closed?'closed':'open'); }
    } else if(this.blinkClosed){ this.blinkClosed=false; this.setEyes(this.EXPR[this.state.expr].eyes); }
    this.repaint();
  }

  // ---- controles ----
  buildOverlay(){
    const NS='http://www.w3.org/2000/svg';
    this.overlay=document.createElementNS(NS,'g'); this.svg.appendChild(this.overlay);
    for(const h of this.HANDLES){
      const g=document.createElementNS(NS,'g');
      const hit=document.createElementNS(NS,'circle');
      hit.setAttribute('r','34'); hit.setAttribute('fill','transparent');
      hit.style.cursor='grab'; hit.dataset['h']=h.id;
      const c=document.createElementNS(NS,'circle');
      c.setAttribute('stroke','#141413'); c.setAttribute('stroke-width','3'); c.setAttribute('opacity','0.9');
      c.setAttribute('pointer-events','none');
      g.appendChild(c); g.appendChild(hit);
      this.overlay.appendChild(g); this.handleEls[h.id]=g;
    }
  }
  updateHandles(p: PoseOssos){
    const show=this.props.mostrarControles ?? true;
    if(!this.overlay) return;
    this.overlay.style.display=show?'inline':'none'; if(!show)return;
    const st=this.state.mode!=='move'; const k=this.k();
    for(const h of this.HANDLES){
      const el=this.handleEls[h.id];
      const dot=el.firstChild as SVGCircleElement, hit=el.lastChild as SVGCircleElement;
      dot.setAttribute('fill', st?'#FCDD98':(h.type==='ik'?'#F9BB13':'#FCFCFB'));
      dot.setAttribute('r', String((st?13:(h.type==='ik'?15:11))*k));
      dot.setAttribute('stroke-width', String(3*k));
      hit.setAttribute('r', String(34*k));
      const pt=this.boneM(h.bone,p).transformPoint(new DOMPoint(h.grab[0],h.grab[1]));
      el.setAttribute('transform',`translate(${pt.x} ${pt.y})`); }
  }
  svgPoint(e: {clientX: number; clientY: number}){ const c=this.svg.getScreenCTM()!;
    return new DOMMatrix([c.a,c.b,c.c,c.d,c.e,c.f]).inverse().transformPoint(new DOMPoint(e.clientX,e.clientY)); }
  // decompõe o cursor no eixo do osso: [ao longo, através]
  axisCoords(bone: string, pt: DOMPoint){ const B=this.BONES[bone];
    const inv=this.worldM(bone,this.pose).inverse();
    const lp=inv.transformPoint(pt);
    const a=B.axis!*Math.PI/180, ux=Math.cos(a), uy=Math.sin(a);
    const vx=lp.x-B.pivot[0], vy=lp.y-B.pivot[1];
    return [vx*ux+vy*uy, -vx*uy+vy*ux]; }
  segLen(b: string){ return this.BONES[b].len! * this.pose[b]['sl']; }

  onDown(e: PointerEvent){
    if(e.button===1){ this.startPan(e); return; }
    if(this.state.editor){ this.edDown(e); return; }
    const alvo=e.target as SVGElement;
    const id=alvo.dataset&&alvo.dataset['h'];
    if(!id){ this.startPan(e); return; }
    e.preventDefault(); this.stopAnim(true);
    // sempre acha: o id veio do data-h que buildOverlay escreveu a partir
    // desta mesma lista
    const h=this.HANDLES.find(x=>x.id===id)!; const pt=this.svgPoint(e);
    if(this.state.mode!=='move'){
      const bone=h.st; const [al,ac]=this.axisCoords(bone,pt);
      this.drag={h, stretch:bone, al0:al, ac0:ac,
        s0:{sl:this.pose[bone]['sl'], sw:this.pose[bone]['sw']}};
    } else if(h.type==='rot'){
      const parent=this.BONES[h.bone].parent;
      const inv=(parent?this.worldM(parent,this.pose):new DOMMatrix()).inverse();
      const lp=inv.transformPoint(pt); const [px,py]=this.BONES[h.bone].pivot;
      this.drag={h, a0:Math.atan2(lp.y-py,lp.x-px)*180/Math.PI, r0:this.pose[h.bone]['r']};
    } else this.drag={h};
    alvo.style.cursor='grabbing';
    try{ alvo.setPointerCapture(e.pointerId);
      alvo.onpointermove=ev=>this.onMove(ev as PointerEvent);
      alvo.onpointerup=()=>{this.drag=null;this.updateCursor();alvo.onpointermove=null;};
    }catch(err){}
  }
  onMove(e: PointerEvent){
    if(this.panDrag){
      const r=this.svg.getBoundingClientRect();
      const v=this.view||{x:0,y:0,w:998,h:1024};
      const sc=v.w/r.width;
      const dx=(e.clientX-this.panDrag.x)*sc, dy=(e.clientY-this.panDrag.y)*sc;
      this.panDrag={x:e.clientX, y:e.clientY};
      this.setViewBox({x:v.x-dx, y:v.y-dy, w:v.w, h:v.h});
      return; }
    if(this.edDrag){ this.edMove(e); return; }
    if(!this.drag)return; const D=this.drag; const {h}=D; const pt=this.svgPoint(e);
    const cl=(v: number)=>Math.max(0.35, Math.min(2.5, v));
    if(D.stretch){
      // os quatro campos do esticamento são postos juntos, em onDown
      const bone=D.stretch, B=this.BONES[bone], al0=D.al0!, ac0=D.ac0!, s0=D.s0!;
      const [al,ac]=this.axisCoords(bone,pt);
      if(this.state.mode==='len'){
        const r=Math.abs(al0)>8 ? al/al0 : 1;
        this.pose[bone]['sl']=cl(s0.sl*r);
      } else {
        // afastar do eixo engrossa, aproximar afina — independente do lado do osso
        const sg=Math.sign(ac0)||1;
        this.pose[bone]['sw']=cl(s0.sw + sg*(ac-ac0)/B.len!);
      }
      const s=this.pose[bone];
      this.setState({info:`${bone.replace('bone_','')} — comprimento ${(s['sl']*100).toFixed(0)}%, largura ${(s['sw']*100).toFixed(0)}%`});
    }
    else if(h.type==='rot'){
      const parent=this.BONES[h.bone].parent;
      const inv=(parent?this.worldM(parent,this.pose):new DOMMatrix()).inverse();
      const lp=inv.transformPoint(pt); const [px,py]=this.BONES[h.bone].pivot;
      this.pose[h.bone]['r']=D.r0! + (Math.atan2(lp.y-py,lp.x-px)*180/Math.PI - D.a0!);
    }
    else { // IK de 2 ossos, comprimentos já esticados
      const ch=this.CHAINS[h.chain!];
      const inv=(ch.parent?this.worldM(ch.parent,this.pose):new DOMMatrix()).inverse();
      const lp=inv.transformPoint(pt);
      const [sx,sy]=this.BONES[ch.upper].pivot;
      const L1=this.segLen(ch.upper), L2=this.segLen(ch.fore);
      let D=Math.hypot(lp.x-sx, lp.y-sy);
      D=Math.max(Math.abs(L1-L2)+2, Math.min(L1+L2-2, D));
      const phi=Math.atan2(lp.y-sy, lp.x-sx);
      const aU=Math.acos((D*D+L1*L1-L2*L2)/(2*D*L1));
      const aF=Math.acos((D*D+L2*L2-L1*L1)/(2*D*L2));
      const cur=this.pose[ch.upper]['r'] + ch.base;
      const cand=[{t1:phi-aU,t2:phi+aF},{t1:phi+aU,t2:phi-aF}];
      let best=cand[0], bd=1e9;
      for(const c of cand){ const d=Math.abs(((c.t1*180/Math.PI-cur)+540)%360-180); if(d<bd){bd=d;best=c;} }
      this.pose[ch.upper]['r']=best.t1*180/Math.PI - ch.base;
      this.pose[ch.fore]['r']=(best.t2-best.t1)*180/Math.PI;
    }
    this.repaint();
  }
  updateCursor(){ for(const id in this.handleEls)
    this.handleEls[id].querySelector<SVGElement>('[data-h]')!.style.cursor='grab'; }

  // ---- slots ----
  setSlot(id: string, on: boolean){ const el=this.svg&&this.svg.querySelector<SVGElement>('#'+id);
    if(el)el.style.display=on?'inline':'none'; }
  setEyes(mode: string){ for(const s of ['L','R']){ this.setSlot('slot_eye'+s+'_open',mode==='open');
    this.setSlot('slot_eye'+s+'_closed',mode==='closed'); } }
  applyExpr(name: string){ const ex=this.EXPR[name]; if(!this.svg)return;
    this.setEyes(ex.eyes);
    const custom=!!ex.brows;
    for(const s of ['L','R']){ this.setSlot('slot_eye'+s+'_liner', !custom);
      this.setSlot('slot_eye'+s+'_plain', custom && ex.eyes==='open'); }
    for(const b of ['angry','sad','conf','high']) this.setSlot('slot_brows_'+b, ex.brows===b);
    for(const m of ['neutral','smile','frown','grit','o','conf']) this.setSlot('slot_mouth_'+m, ex.mouth===m);
    this.setSlot('slot_stars', !!ex.stars); }
  applyHands(){ if(!this.svg)return;
    for(const s of ['L','R'] as const){ const v=s==='L'?this.state.handL:this.state.handR;
      for(const k of ['open','paw','fist']) this.setSlot('slot_hand'+s+'_'+k, v===k); } }

  // ---- roupa ----
  // Uma peça é mais de um grupo: o casaco tem cinco (barra, duas mangas, dois
  // punhos), porque cada parte do corpo tem a própria faixa de recorte. Quem
  // amarra os cinco é `data-roupa`, e é por ele que se procura — não por id.
  //
  // Quais peças existem sai do ARQUIVO, não de uma lista escrita aqui: montar
  // com --roupa casaco e não com --roupa calca tem de dar um botão só, sem
  // ninguém lembrar de mexer no estúdio.
  roupas(){ if(!this.svg)return [];
    const vistos: string[]=[]; for(const el of this.svg.querySelectorAll<SVGElement>('[data-roupa]'))
      if(!vistos.includes(el.dataset['roupa']!)) vistos.push(el.dataset['roupa']!);
    return vistos; }
  applyRoupa(){ if(!this.svg)return;
    const off=this.state.roupaOff||[];
    for(const el of this.svg.querySelectorAll<SVGElement>('[data-roupa]'))
      el.style.display = off.includes(el.dataset['roupa']!) ? 'none' : 'inline'; }

  // ---- animação ----
  stopAnim(bake: boolean){ if(!this.state.anim && !this.seqPlay) return;
    if(bake){ const p=this.effectivePose();
      if(this.state.wag) p['bone_tail']['r'] -= Math.sin(this.animT*2*Math.PI/1.4)*6;
      this.pose=p; }
    this.seqPlay=null; this.setState({anim:null}, ()=>this.repaint()); }
  setAnim(name: string){ if(this.state.anim===name){ this.stopAnim(true); return; }
    this.seqPlay=null; this.animT=0; this.setState({anim:name}); }

  // ---- poses ----
  capturePose(){ const bones: PoseOssos={}; for(const b in this.pose){ const s=this.pose[b];
    if(s['r']||s['tx']||s['ty']||s['sl']!==1||s['sw']!==1) bones[b]={...s}; } return bones; }
  savePoses(poses: PoseSalva[]){ this.setState({poses}); localStorage.setItem('bit_user_poses_v1', JSON.stringify(poses)); }
  allPoses(): PoseSalva[] { return [{name:'T-Pose', bones:{}, z:{}, hands:'open'},
    ...Object.entries(this.PRESETS).map(([name,p])=>({name, ...p, preset:true})),
    ...this.state.poses]; }
  applyPose(p: PoseSalva){ this.stopAnim(false);
    for(const b in this.pose) this.pose[b]={r:0,tx:0,ty:0,sl:1,sw:1};
    Object.entries(p.bones||{}).forEach(([b,v])=>{ if(this.pose[b]) Object.assign(this.pose[b],v); });
    this.zback={...(p.z||{})}; this.applyZ();
    if(p.hands) this.setState({handL:p.hands, handR:p.hands}, ()=>this.applyHands());
    this.repaint(); }
  seqTracks(): TrilhasSeq | null { const seq=this.state.seq;
    const byName: Record<string, PoseSalva>={}; this.allPoses().forEach(p=>byName[p.name]=p);
    if(!seq.length) return null;
    const bones=new Set(Object.keys(this.REST));
    seq.forEach(s=>{const p=byName[s.name]; if(p)Object.keys(p.bones||{}).forEach(b=>bones.add(b));});
    const tracks: TrilhasSeq['tracks']={}; const times=[0]; let cum=0;
    seq.forEach((s,i)=>{ if(i>0){cum+=Math.max(0.1,parseFloat(String(s.dur))||1); times.push(cum);} });
    const dur=cum||1;
    for(const b of bones){ tracks[b]={};
      for(const prop of ['r','tx','ty']){
        const keys=seq.map((s,i)=>{ const p=byName[s.name];
          return [times[i], (p&&p.bones&&p.bones[b]&&p.bones[b][prop]) || 0]; });
        if(keys.some(k=>k[1]!==0)) tracks[b][prop]=keys; } }
    return {dur, tracks}; }
}

// merge de declaração: dá ao `this` de cada método acima o contrato inteiro
// do estúdio, que é o que `misturar` monta em tempo de execução.
export interface Pose extends Estudio {}
export const pose = Pose.prototype;
