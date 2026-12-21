// bit/estudio/editor-geometria.ts — o que MEXE na geometria: desfazer, mesclar, duplicar, ponto, transformar, reordenar
//
// Corpo de classe puro: `misturar()` copia estes métodos para o componente do
// estúdio (ver app/estudio/estudio.ts), então `this` continua sendo o componente
// e nada aqui muda de significado por ter mudado de arquivo.
import type { ComandoPath, Estudio, Geom, PassoUndo } from '../tipos';


export class EditorGeometria {
  // ---- undo ----
  pushUndo(entry: PassoUndo){ this.edUndo=this.edUndo||[]; this.edUndo.push(entry);
    if(this.edUndo.length>120) this.edUndo.shift(); }
  geomSnap(el: Geom){
    const geoms: Geom[] = el.tagName==='g'
      ? [...el.querySelectorAll<Geom>('path,ellipse,rect,circle')] : [el];
    // Inclui os atributos de TAMANHO, não só os de posição. Enquanto só havia
    // translateEl bastava guardar x/y e cx/cy; redimensionar mexe em
    // width/height e rx/ry/r, e sem eles o Ctrl+Z devolvia a peça ao lugar
    // certo com o tamanho errado.
    return geoms.map(g=>{ const at: Record<string,string>={};
      for(const k of (g.tagName==='path' ? ['d']
                    : g.tagName==='rect' ? ['x','y','width','height']
                    : g.tagName==='circle' ? ['cx','cy','r']
                    : ['cx','cy','rx','ry']))
        { const v=g.getAttribute(k); if(v!==null) at[k]=v; }
      return {el:g, at}; });
  }
  bonesSnap(){ const s: Record<string,{pivot:number[];tip:number[]}>={};
    for(const b in this.BONES) s[b]={pivot:[...this.BONES[b].pivot], tip:[...this.BONES[b].tip]};
    return s; }
  undo(){
    if(!this.edUndo||!this.edUndo.length){ this.setState({info:'Nada para desfazer.'}); return; }
    const u=this.edUndo.pop();
    const apply=(e: PassoUndo)=>{
      if(e.type==='d') e.el.setAttribute('d', e.d ?? '');
      else if(e.type==='geom') for(const {el,at} of e.items) for(const k in at) el.setAttribute(k, at[k]);
      else if(e.type==='el'&&e.parent){ if(e.next&&e.next.parentNode===e.parent)
        e.parent.insertBefore(e.el,e.next); else e.parent.appendChild(e.el); }
      else if(e.type==='del'){ e.el.remove(); if(this.edSelEl===e.el){ this.edSelEl=null; this.edMultiSel=[]; } }
      else if(e.type==='bones'){ for(const b in e.data){ this.BONES[b].pivot=[...e.data[b].pivot]; this.BONES[b].tip=[...e.data[b].tip];
        const el=(this.bones[b]&&this.bones[b].el) as SVGElement|null;
        if(el){ el.dataset['pivot']=this.BONES[b].pivot.join(',');
          el.dataset['tip']=this.BONES[b].tip.join(','); } } }
      else if(e.type==='multi') e.entries.forEach(apply);
    };
    apply(u!);
    this.edCmds=null; this.edPtSel=new Set();
    this.drawEditor();
    this.setState({info:'Desfeito.'});
  }
  // ---- mesclar geometrias selecionadas num único path ----
  toPathD(el: Geom): string | null {
    if(el.tagName==='path') return el.getAttribute('d');
    const K=0.5523;
    if(el.tagName==='rect'){ const x=+el.getAttribute('x')!,y=+el.getAttribute('y')!,
      w=+el.getAttribute('width')!,h=+el.getAttribute('height')!;
      return `M${x} ${y}L${x+w} ${y}L${x+w} ${y+h}L${x} ${y+h}Z`; }
    if(el.tagName==='circle'||el.tagName==='ellipse'){
      const cx=+el.getAttribute('cx')!,cy=+el.getAttribute('cy')!;
      const rx=+(el.getAttribute('rx')||el.getAttribute('r'))!,
        ry=+(el.getAttribute('ry')||el.getAttribute('r'))!;
      return `M${cx-rx} ${cy}C${cx-rx} ${cy-ry*K} ${cx-rx*K} ${cy-ry} ${cx} ${cy-ry}`
        +`C${cx+rx*K} ${cy-ry} ${cx+rx} ${cy-ry*K} ${cx+rx} ${cy}`
        +`C${cx+rx} ${cy+ry*K} ${cx+rx*K} ${cy+ry} ${cx} ${cy+ry}`
        +`C${cx-rx*K} ${cy+ry} ${cx-rx} ${cy+ry*K} ${cx-rx} ${cy}Z`; }
    return null;
  }
  edMerge(){
    const sel=this.edMultiSel||[];
    if(sel.length<2){ this.setState({info:'Selecione 2+ geometrias (Shift+clique) para mesclar.'}); return; }
    const alive=sel.filter(el=>el.isConnected);
    if(alive.length<2){ this.setState({info:'Seleção inválida.'}); return; }
    const base=alive[0];
    const ds=alive.map(el=>this.toPathD(el)).filter(Boolean);
    this.pushUndo({type:'multi', entries:[
      {type:'d', el:base, d:base.getAttribute('d')||''},
      ...alive.slice(1).map(el=>({type:'el' as const, el, parent:el.parentNode, next:el.nextSibling})) ]});
    if(base.tagName!=='path'){
      // troca a base por um path equivalente
      const NS='http://www.w3.org/2000/svg';
      const p=document.createElementNS(NS,'path');
      for(const at of base.attributes) if(!/^(cx|cy|r|rx|ry|x|y|width|height)$/.test(at.name)) p.setAttribute(at.name,at.value);
      p.setAttribute('d',''); p.dataset['ei']=base.dataset['ei'];
      this.pushUndo({type:'el', el:base, parent:base.parentNode, next:base.nextSibling});
      base.parentNode!.insertBefore(p,base); base.remove();
      this.edMerge_base=p;
    }
    const target=this.edMerge_base||base; this.edMerge_base=null;
    target.setAttribute('d', ds.join(''));
    for(const el of alive.slice(1)) el.remove();
    this.edMultiSel=[base];
    this.edSelEl=target; this.edCmds=null; this.edPtSel=new Set();
    this.setState({info:`${alive.length} geometrias mescladas num único path (Ctrl+Z desfaz).`,
      edSelKey:target.dataset['ei']??null},
      ()=>this.drawEditor());
  }
  // ---- duplicar geometrias selecionadas ----
  edDuplicate(){
    let els=(this.edMultiSel||[]).filter(el=>el.isConnected);
    if(!els.length && this.edSelEl) els=[this.edSelEl];
    if(!els.length){ this.setState({info:'Selecione geometria(s) para duplicar.'}); return; }
    const clones: Geom[]=[];
    let ei=Math.max(...[...this.svg.querySelectorAll<Geom>('[data-ei]')]
      .map(el=>+el.dataset['ei']!))+1;
    for(const el of els){
      const c=el.cloneNode(true) as Geom;
      c.removeAttribute('id'); c.dataset['ei']=String(ei++);
      this.translateEl(c,14,14);
      el.parentNode!.insertBefore(c, el.nextSibling);
      clones.push(c);
    }
    this.pushUndo({type:'multi', entries:clones.map(c=>({type:'del' as const, el:c}))});
    this.edMultiSel=clones;
    this.edSelEl=clones[0]; this.edCmds=null; this.edPtSel=new Set();
    this.setState({edSelKey:clones[0].dataset['ei']??null, info:`${clones.length} geometria(s) duplicada(s) — deslocadas 14px; arraste para posicionar.`},
      ()=>this.drawEditor());
  }
  // ---- adicionar ponto no meio do segmento após a âncora selecionada ----
  edAddPoint(){
    const el=this.edSelEl;
    if(!el || el.tagName!=='path'){ this.setState({info:'Selecione um path para adicionar pontos.'}); return; }
    const sel=this.edPtSel;
    if(!sel || sel.size!==1){ this.setState({info:'Selecione 1 ponto — o novo entra no segmento seguinte a ele.'}); return; }
    const ci=[...sel][0];
    const cmds=this.edCmds||this.parseD(el.getAttribute('d')!);
    let ni=ci+1;
    if(!cmds[ni] || cmds[ni].c==='Z' || cmds[ni].c==='M'){
      // fecha no início do subpath: acha o M deste subpath
      let mi=ci; while(mi>=0 && cmds[mi].c!=='M') mi--;
      ni=mi;
    }
    const a=cmds[ci].pts[cmds[ci].pts.length-1];
    const nx=cmds[ni];
    this.pushUndo({type:'d', el, d:el.getAttribute('d')});
    if(ni===ci+1 && nx.c==='C'){
      // subdivide a cúbica em t=0.5 (De Casteljau)
      const p0=a, p1=nx.pts[0], p2=nx.pts[1], p3=nx.pts[2];
      const mid=(u: number[],v: number[])=>[(u[0]+v[0])/2,(u[1]+v[1])/2];
      const p01=mid(p0,p1), p12=mid(p1,p2), p23=mid(p2,p3);
      const p012=mid(p01,p12), p123=mid(p12,p23), m=mid(p012,p123);
      cmds.splice(ci+1, 1,
        {c:'C', pts:[p01,p012,m]},
        {c:'C', pts:[p123,p23,[...p3]]});
    } else {
      const b=nx.c==='M'?nx.pts[0]:nx.pts[nx.pts.length-1];
      const m=[(a[0]+b[0])/2,(a[1]+b[1])/2];
      cmds.splice(ci+1, 0, {c:'L', pts:[m]});
    }
    this.edCmds=cmds;
    el.setAttribute('d', this.serializeD(cmds));
    this.edPtSel=new Set([ci+1]);
    this.setState({info:'Ponto adicionado — arraste para ajustar.'}, ()=>this.drawEditor());
  }
  edDeleteElement(){
    let els=(this.edMultiSel||[]).filter(el=>el.isConnected);
    if(!els.length && this.edSelEl) els=[this.edSelEl];
    if(!els.length && this.state.edSelGroup && this.state.edSelGroup!=='__defs'){
      const g=this.svg.querySelector<Geom>('#'+this.state.edSelGroup); if(g)els=[g]; }
    if(!els.length){ this.setState({info:'Selecione uma camada ou peça para excluir.'}); return; }
    this.pushUndo({type:'multi', entries:els.map(el=>({type:'el' as const, el, parent:el.parentNode, next:el.nextSibling}))});
    for(const el of els) el.remove();
    this.edSelEl=null; this.edCmds=null; this.edPtSel=new Set(); this.edMultiSel=[];
    this.setState({edSelKey:null, info:`${els.length} geometria(s) excluída(s) (Ctrl+Z desfaz).`}, ()=>this.drawEditor());
  }
  edDeletePoints(){
    const el=this.edSelEl; const sel=this.edPtSel;
    if(!el || el.tagName!=='path' || !sel || !sel.size){ this.setState({info:'Selecione pontos (clique; Shift soma) para excluir.'}); return; }
    this.pushUndo({type:'d', el, d:el.getAttribute('d')});
    const cmds=this.edCmds!;
    const res: ComandoPath[]=[]; let lastWasBreak=true;
    for(let i=0;i<cmds.length;i++){ const c=cmds[i];
      if(c.c==='Z'){ if(!lastWasBreak) res.push({c:'Z',pts:[]}); lastWasBreak=true; continue; }
      if(sel.has(i)) continue;
      if(lastWasBreak && c.c!=='M') res.push({c:'M', pts:[[...c.pts[c.pts.length-1]]]});
      else res.push(c);
      lastWasBreak=false;
    }
    // remove subpaths vazios (M seguido de M/Z/fim)
    const clean: ComandoPath[]=[];
    for(let i=0;i<res.length;i++){ const c=res[i], nx=res[i+1];
      if(c.c==='M' && (!nx || nx.c==='M' || nx.c==='Z')){ if(nx&&nx.c==='Z')i++; continue; }
      clean.push(c); }
    this.edCmds=clean;
    el.setAttribute('d', this.serializeD(clean));
    this.edPtSel=new Set();
    this.setState({info:`${sel.size} ponto(s) excluído(s).`}, ()=>this.drawEditor());
  }

  parseD(d: string): ComandoPath[] {
    const toks=d.match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g)||[];
    const cmds: ComandoPath[]=[]; let i=0,px=0,py=0,sx=0,sy=0;
    const num=()=>parseFloat(toks[i++]);
    while(i<toks.length){ const t=toks[i];
      if(t==='M'){i++;px=sx=num();py=sy=num();cmds.push({c:'M',pts:[[px,py]]});}
      else if(t==='L'){i++;px=num();py=num();cmds.push({c:'L',pts:[[px,py]]});}
      else if(t==='H'){i++;px=num();cmds.push({c:'L',pts:[[px,py]]});}
      else if(t==='V'){i++;py=num();cmds.push({c:'L',pts:[[px,py]]});}
      else if(t==='C'){i++;const a=[num(),num()],b=[num(),num()];px=num();py=num();cmds.push({c:'C',pts:[a,b,[px,py]]});}
      else if(t==='Q'){i++;const a=[num(),num()];px=num();py=num();cmds.push({c:'Q',pts:[a,[px,py]]});}
      else if(t==='Z'||t==='z'){i++;cmds.push({c:'Z',pts:[]});px=sx;py=sy;}
      else i++;
    }
    return cmds;
  }
  serializeD(cmds: ComandoPath[]){ let d='';
    for(const c of cmds){ if(c.c==='Z'){d+='Z';continue;}
      d+=c.c+c.pts.map(p=>(+p[0].toFixed(1))+' '+(+p[1].toFixed(1))).join(' '); }
    return d; }
  anchorBefore(cmds: ComandoPath[],ci: number){ for(let i=ci-1;i>=0;i--){const c=cmds[i]; if(c.c!=='Z')return c.pts[c.pts.length-1];} return null; }

  translateEl(el: Geom,dx: number,dy: number){
    const geoms: Iterable<Geom> = el.tagName==='g'
      ? el.querySelectorAll<Geom>('path,ellipse,rect,circle') : [el];
    for(const g of geoms){
      if(g.tagName==='path'){ const cmds=this.parseD(g.getAttribute('d')!);
        for(const c of cmds) for(const p of c.pts){ p[0]+=dx; p[1]+=dy; }
        g.setAttribute('d', this.serializeD(cmds)); }
      else if(g.tagName==='rect'){ g.setAttribute('x',String(+g.getAttribute('x')!+dx));
        g.setAttribute('y',String(+g.getAttribute('y')!+dy)); }
      else { g.setAttribute('cx',String(+g.getAttribute('cx')!+dx));
        g.setAttribute('cy',String(+g.getAttribute('cy')!+dy)); }
    }
  }

  // ---- girar / redimensionar / reordenar a peça selecionada ----
  //
  // Assado na geometria, como translateEl faz — nunca via atributo transform.
  // Dois motivos, os dois já custaram bug neste rig: skin.js reescreve o `d`
  // de todo path de <defs> a cada quadro (um transform ali seria ignorado), e
  // applyDOM já escreve transform nos grupos de osso (um transform ali seria
  // sobrescrito, ou aplicado duas vezes se herdado).

  // pontos que definem a geometria. Serve para a caixa e para assar.
  // Não usa getBBox(): elemento dentro de <defs> não é renderizado, e o
  // resultado ali é vazio ou lança dependendo do navegador.
  edGeomEls(el: Geom): Geom[] { return el.tagName==='g'
    ? [...el.querySelectorAll<Geom>('path,ellipse,rect,circle')] : [el]; }
  edBBox(els: Geom[]){
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    const grow=(x: number,y: number)=>{ if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; };
    for(const el of els) for(const g of this.edGeomEls(el)){
      if(g.tagName==='path'){ for(const c of this.parseD(g.getAttribute('d')||'')) for(const p of c.pts) grow(p[0],p[1]); }
      else if(g.tagName==='rect'){ const x=+g.getAttribute('x')!,y=+g.getAttribute('y')!;
        grow(x,y); grow(x+ +g.getAttribute('width')!, y+ +g.getAttribute('height')!); }
      else { const cx=+g.getAttribute('cx')!,cy=+g.getAttribute('cy')!;
        const rx=+(g.getAttribute('rx')||g.getAttribute('r')||0), ry=+(g.getAttribute('ry')||g.getAttribute('r')||0);
        grow(cx-rx,cy-ry); grow(cx+rx,cy+ry); }
    }
    return x0===Infinity ? null : {cx:(x0+x1)/2, cy:(y0+y1)/2};
  }
  // troca uma primitiva por um <path> equivalente, preservando id/classe/pintura.
  // Girar rect ou elipse é impossível sem isso: o atributo não tem ângulo.
  edToPath(el: Geom): Geom | null {
    if(el.tagName==='path') return el;
    const d=this.toPathD(el); if(!d) return null;
    const NS='http://www.w3.org/2000/svg';
    const p=document.createElementNS(NS,'path');
    for(const at of el.attributes) if(!/^(cx|cy|r|rx|ry|x|y|width|height)$/.test(at.name)) p.setAttribute(at.name,at.value);
    p.setAttribute('d',d);
    this.pushUndo({type:'multi', entries:[
      {type:'el', el, parent:el.parentNode, next:el.nextSibling},
      {type:'del', el:p} ]});
    el.parentNode!.insertBefore(p,el); el.remove();
    return p;
  }
  edXformAlvos(){
    let els=(this.edMultiSel||[]).filter(el=>el.isConnected);
    if(!els.length && this.edSelEl) els=[this.edSelEl];
    if(!els.length) els=this.edMoveTargets();
    return els.filter(Boolean);
  }
  // aplica (x,y) -> fn(x,y) na geometria. `precisaPath` força a conversão de
  // primitivas (giro); sem ela, rect e elipse são ajustados nos próprios
  // atributos, o que mantém os olhos como elipses ao redimensionar.
  edAssar(els: Geom[], fn: (x: number, y: number)=>number[], precisaPath: boolean){
    for(let el of els){
      let geoms=this.edGeomEls(el);
      if(precisaPath){
        geoms=geoms.map(g=>g.tagName==='path'?g:this.edToPath(g)).filter((g): g is Geom=>!!g);
        if(el.tagName!=='g' && geoms.length===1) el=geoms[0];
      }
      for(const g of geoms){
        if(g.tagName==='path'){
          const cmds=this.parseD(g.getAttribute('d')||'');
          for(const c of cmds) for(const p of c.pts){ const q=fn(p[0],p[1]); p[0]=q[0]; p[1]=q[1]; }
          g.setAttribute('d', this.serializeD(cmds));
        } else if(g.tagName==='rect'){
          const x=+g.getAttribute('x')!, y=+g.getAttribute('y')!;
          const w=+g.getAttribute('width')!, h=+g.getAttribute('height')!;
          const a=fn(x,y), b=fn(x+w,y+h);
          g.setAttribute('x',String(Math.min(a[0],b[0]))); g.setAttribute('y',String(Math.min(a[1],b[1])));
          g.setAttribute('width',String(Math.abs(b[0]-a[0])));
          g.setAttribute('height',String(Math.abs(b[1]-a[1])));
        } else {
          const cx=+g.getAttribute('cx')!, cy=+g.getAttribute('cy')!;
          const rx=+(g.getAttribute('rx')||g.getAttribute('r')||0), ry=+(g.getAttribute('ry')||g.getAttribute('r')||0);
          const c0=fn(cx,cy), cr=fn(cx+rx,cy+ry);
          g.setAttribute('cx',String(c0[0])); g.setAttribute('cy',String(c0[1]));
          if(g.tagName==='circle') g.setAttribute('r',String(Math.abs(cr[0]-c0[0])));
          else { g.setAttribute('rx',String(Math.abs(cr[0]-c0[0])));
            g.setAttribute('ry',String(Math.abs(cr[1]-c0[1]))); }
        }
      }
      if(this.edSelEl && !this.edSelEl.isConnected && geoms.length) this.edSelEl=geoms[0];
    }
    this.edCmds=null; this.edPtSel=new Set();
  }
  edXform(tipo: string, valor: number){
    const els=this.edXformAlvos();
    if(!els.length){ this.setState({info:'Selecione uma peça na lista ou clique nela no palco.'}); return; }
    const c=this.edBBox(els);
    if(!c){ this.setState({info:'A seleção não tem geometria para transformar.'}); return; }
    const girar=tipo==='rot';
    // instantâneo ANTES de qualquer conversão: edToPath empilha o seu próprio
    this.pushUndo({type:'multi', entries:els.flatMap(el=>
      this.edGeomEls(el).map(g=>({type:'geom' as const, items:this.geomSnap(g)}))) });
    let fn: (x: number, y: number)=>number[], msg: string;
    if(girar){
      const r=valor*Math.PI/180, cos=Math.cos(r), sin=Math.sin(r);
      fn=(x: number,y: number)=>{ const dx=x-c.cx, dy=y-c.cy;
        return [c.cx+dx*cos-dy*sin, c.cy+dx*sin+dy*cos]; };
      msg=`Girado ${valor}° em torno do centro da peça`;
    } else {
      const k=valor;
      fn=(x: number,y: number)=>[c.cx+(x-c.cx)*k, c.cy+(y-c.cy)*k];
      msg=`Redimensionado para ${Math.round(k*100)}% em torno do centro`;
    }
    const tinhaPrimitiva=girar && els.some(el=>this.edGeomEls(el).some(g=>g.tagName!=='path'));
    this.edAssar(els, fn, girar);
    this.drawEditor();
    this.setState({info:`${msg}. ${tinhaPrimitiva?'Formas não-path viraram <path> (giro exige). ':''}Ctrl+Z desfaz.`});
  }
  // ---- ordem de pintura ----
  edReordenar(dir: string){
    let el=this.edSelEl;
    if((!el||!el.isConnected) && this.state.edSelGroup && this.state.edSelGroup!=='__defs')
      el=this.svg.querySelector('#'+this.state.edSelGroup);
    if(!el||!el.isConnected){ this.setState({info:'Selecione uma peça para reordenar.'}); return; }

    // Grupo de topo: quem manda na ordem é Z_GROUPS via applyZ(), que roda a
    // cada pose. Mexer no DOM aqui seria desfeito no quadro seguinte, então a
    // troca acontece no próprio Z_GROUPS.
    const topo=el.parentNode===this.svg && el.id;
    const zi=topo ? this.Z_GROUPS.findIndex(g=>g.includes(el.id)) : -1;
    if(zi>=0){
      const alvo = dir==='frente' ? zi+1 : dir==='tras' ? zi-1
                 : dir==='topo' ? this.Z_GROUPS.length-1 : 0;
      if(alvo===zi || alvo<0 || alvo>=this.Z_GROUPS.length){
        this.setState({info:'Já está no extremo da ordem de pintura.'}); return; }
      const [g]=this.Z_GROUPS.splice(zi,1); this.Z_GROUPS.splice(alvo,0,g);
      this.applyZ(); this.drawEditor();
      // A ordem vive no código do estúdio, não no SVG: "Salvar" não a preserva.
      // Por isso a linha pronta vai para o console, para ser colada em Z_GROUPS.
      const linha='Z_GROUPS = ['+this.Z_GROUPS.map(a=>'['+a.map(s=>`'${s}'`).join(',')+']').join(',')+'];';
      console.log(linha);
      this.setState({info:`Ordem alterada. Isto vive em Z_GROUPS (código do estúdio), não no SVG — "Salvar" não preserva. A linha nova saiu no console para colar.`});
      return;
    }

    const pai=el.parentNode as Element;
    const irmaos=[...pai.children].filter(n=>!(n as SVGElement).dataset?.['overlay']);
    const i=irmaos.indexOf(el);
    if(i<0){ this.setState({info:'Não consegui localizar a peça no grupo.'}); return; }
    const alvo = dir==='frente' ? i+1 : dir==='tras' ? i-1 : dir==='topo' ? irmaos.length-1 : 0;
    if(alvo===i || alvo<0 || alvo>=irmaos.length){
      this.setState({info:'Já está no extremo do grupo.'}); return; }
    this.pushUndo({type:'el', el, parent:pai, next:el.nextSibling});
    // depois = insere após o irmão de destino; antes = insere no lugar dele
    if(alvo>i) pai.insertBefore(el, irmaos[alvo].nextSibling);
    else pai.insertBefore(el, irmaos[alvo]);
    this.drawEditor();
    this.setState({info:`Peça movida na ordem de pintura do grupo (${alvo+1} de ${irmaos.length}). Ctrl+Z desfaz.`});
  }
}

// merge de declaração: dá ao `this` de cada método acima o contrato inteiro
// do estúdio, que é o que `misturar` monta em tempo de execução.
export interface EditorGeometria extends Estudio {}
export const editorGeometria = EditorGeometria.prototype;
