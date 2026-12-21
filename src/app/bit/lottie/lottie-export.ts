// bit/lottie/lottie-export.ts — converte o rig SVG + trilhas de keyframes em JSON Lottie real.
import type { ChaveLottie, NoLottie, Osso, SubLottie, TrilhasSeq } from '../tipos';

/** uma curva: pares [instante, valor] */
type Trilha = number[][];

// O que `collectDrawables` junta: uma peça desenhável já resolvida — o `d` de um
// path, ou os números de um rect/ellipse — com a pintura herdada dos grupos.
interface Desenhavel {
  d?: string | null;
  rect?: number[];
  ell?: number[];
  fill?: string | null;
  stroke?: string | null;
  strokeWidth?: string | null;
}

/** a pintura que desce de um grupo para os filhos */
interface Pintura { fill?: string | null; stroke?: string | null; strokeWidth?: string | null }

// Uma entrada da lista de pintura: ou um null de osso (a hierarquia), ou um
// bloco de formas preso a um osso. `slotId` marca o que vira camada própria.
type ItemPintura =
  | { type: 'null'; id: string; pv: number[]; parent: string | null }
  | { type: 'shapes'; bone: string; items: Desenhavel[]; clip?: string | null; slotId?: string };

// O que `stretchOpts()` manda junto. O esqueleto traz só pai e pivô — é o que
// o exportador usa para montar a hierarquia de nulls, e dizer `Osso` inteiro
// aqui obrigaria quem chama a copiar campos que ninguém lê.
interface OpcoesExport {
  artMat?: Record<string, number[]>;
  delta?: Record<string, number[]>;
  skeleton?: Record<string, Pick<Osso, 'parent' | 'pivot'>>;
}

const K = 0.552284749831; // círculo bezier
function hex2rgb(h: string){const n=parseInt(h.slice(1),16);return [((n>>16)&255)/255,((n>>8)&255)/255,(n&255)/255];}
function parsePath(d: string): SubLottie[] {
  const toks = d.match(/[MLCZmlcz]|-?\d*\.?\d+(?:e-?\d+)?/g)||[];
  const subs: SubLottie[]=[]; let cur!: SubLottie, i=0, px=0, py=0;
  const num=()=>parseFloat(toks[i++]);
  while(i<toks.length){
    const t=toks[i];
    if(t==='M'||t==='m'){i++; let x=num(),y=num(); if(t==='m'){x+=px;y+=py;}
      cur={v:[[x,y]],i:[[0,0]],o:[[0,0]],c:false}; subs.push(cur); px=x;py=y;}
    else if(t==='L'||t==='l'){i++; let x=num(),y=num(); if(t==='l'){x+=px;y+=py;}
      cur.o.push([0,0]); cur.o[cur.o.length-2]=cur.o[cur.o.length-2]; // prev out stays 0
      cur.v.push([x,y]); cur.i.push([0,0]); px=x;py=y;}
    else if(t==='C'||t==='c'){i++; let x1=num(),y1=num(),x2=num(),y2=num(),x=num(),y=num();
      if(t==='c'){x1+=px;y1+=py;x2+=px;y2+=py;x+=px;y+=py;}
      const pv=cur.v[cur.v.length-1];
      cur.o[cur.o.length-1]=[x1-pv[0],y1-pv[1]];
      cur.v.push([x,y]); cur.i.push([x2-x,y2-y]); cur.o.push([0,0]); px=x;py=y;}
    else if(t==='Z'||t==='z'){i++; cur.c=true; if(cur.v.length){px=cur.v[0][0];py=cur.v[0][1];}}
    else i++;
  }
  return subs;
}
function shForSub(s: SubLottie){return {ty:'sh',ks:{a:0,k:{i:s.i,o:s.o,v:s.v,c:s.c}}};}
const ID=[1,0,0,1,0,0];
function isId(m?: number[]){return !m||m.every((v,i)=>Math.abs(v-ID[i])<1e-9);}
function mapPt(m: number[],[x,y]: number[]){return [m[0]*x+m[2]*y+m[4], m[1]*x+m[3]*y+m[5]];}
function mapVec(m: number[],[x,y]: number[]){return [m[0]*x+m[2]*y, m[1]*x+m[3]*y];}
function xfSub(s: SubLottie,m: number[]): SubLottie {return {v:s.v.map(p=>mapPt(m,p)), i:s.i.map(p=>mapVec(m,p)), o:s.o.map(p=>mapVec(m,p)), c:s.c};}
function ellipsePath(cx: number,cy: number,rx: number,ry: number): SubLottie {
  return {v:[[cx+rx,cy],[cx,cy+ry],[cx-rx,cy],[cx,cy-ry]],
    i:[[0,-ry*K],[rx*K,0],[0,ry*K],[-rx*K,0]],
    o:[[0,ry*K],[-rx*K,0],[0,-ry*K],[rx*K,0]],c:true};
}
function rectPath(x: number,y: number,w: number,h: number): SubLottie {return {v:[[x,y],[x+w,y],[x+w,y+h],[x,y+h]],i:[[0,0],[0,0],[0,0],[0,0]],o:[[0,0],[0,0],[0,0],[0,0]],c:true};}
function gradFill(def: Element){
  const stops=[...def.querySelectorAll('stop')];
  const g: number[]=[]; for(const st of stops){const c=hex2rgb(st.getAttribute('stop-color')!);
    g.push(parseFloat(st.getAttribute('offset')!),...c);}
  return {ty:'gf',t:1,o:{a:0,k:100},
    s:{a:0,k:[parseFloat(def.getAttribute('x1')!),parseFloat(def.getAttribute('y1')!)]},
    e:{a:0,k:[parseFloat(def.getAttribute('x2')!),parseFloat(def.getAttribute('y2')!)]},
    g:{p:stops.length,k:{a:0,k:g}}};
}
function fillItem(fill: string | null | undefined, svg: SVGSVGElement): NoLottie | null {
  if(!fill||fill==='none') return null;
  if(fill.startsWith('url(')){const id=fill.match(/#([^)]+)/)![1];
    return gradFill(svg.querySelector('#'+CSS.escape(id))!);}
  return {ty:'fl',c:{a:0,k:[...hex2rgb(fill),1]},o:{a:0,k:100}};
}
function strokeItem(el: Desenhavel){
  const s=el.stroke; if(!s||s==='none')return null;
  return {ty:'st',c:{a:0,k:[...hex2rgb(s),1]},o:{a:0,k:100},
    w:{a:0,k:parseFloat(el.strokeWidth||'1')},lc:2,lj:2};
}
// coleta elementos desenháveis de um nó (com herança de fill/stroke), sem descer em bone_
function collectDrawables(node: {children: Iterable<Element>}, inh: Pintura,
                          svg: SVGSVGElement, out: Desenhavel[]){
  for(const ch of node.children){
    if(ch.id&&ch.id.startsWith('bone_')) continue;
    // Peça escondida não entra no arquivo. Slot de TOPO já é resolvido em
    // walkBone pelo slotState, mas slot dentro de slot (o olho "simples"
    // dentro do olho aberto) caía aqui e ia junto: no palco ficava escondido,
    // no Lottie exportado a elipse aparecia por cima do olho.
    const est=(ch as SVGElement).style;
    if(est&&est.display==='none') continue;
    if(ch.getAttribute&&ch.getAttribute('display')==='none') continue;
    const tag=ch.tagName.toLowerCase();
    const at=(n: string)=>ch.getAttribute(n);
    const style={fill:at('fill')??inh.fill, stroke:at('stroke')??inh.stroke,
      strokeWidth:at('stroke-width')??inh.strokeWidth};
    if(tag==='g') collectDrawables(ch, style, svg, out);
    else if(tag==='use'){
      const ref=svg.querySelector(at('href')||at('xlink:href')||'');
      if(ref) out.push({d:ref.getAttribute('d'),fill:ref.getAttribute('fill'),stroke:null});
    }
    else if(tag==='path') out.push({d:at('d'),fill:style.fill,stroke:style.stroke,strokeWidth:style.strokeWidth});
    else if(tag==='rect') out.push({rect:[+at('x')!,+at('y')!,+at('width')!,+at('height')!,
      +(at('rx')||0)],fill:style.fill});
    else if(tag==='ellipse') out.push({ell:[+at('cx')!,+at('cy')!,+at('rx')!,+at('ry')!],fill:style.fill});
  }
}
function shapesFor(items: Desenhavel[],svg: SVGSVGElement,mat?: number[]){
  const groups: NoLottie[]=[];
  const id=isId(mat);
  for(const it of items){
    const inner: NoLottie[]=[];
    if(it.d) parsePath(it.d).forEach(s=>inner.push(shForSub(id?s:xfSub(s,mat!))));
    else if(it.rect){const [x,y,w,h,rx]=it.rect;
      if(id) inner.push({ty:'rc',p:{a:0,k:[x+w/2,y+h/2]},s:{a:0,k:[w,h]},r:{a:0,k:rx}});
      else inner.push(shForSub(xfSub(rectPath(x,y,w,h),mat!)));}
    else if(it.ell){const [cx,cy,rx,ry]=it.ell;
      if(id) inner.push({ty:'el',p:{a:0,k:[cx,cy]},s:{a:0,k:[rx*2,ry*2]}});
      else inner.push(shForSub(xfSub(ellipsePath(cx,cy,rx,ry),mat!)));}
    const st=strokeItem(it); if(st)inner.push(st);
    const fl=fillItem(it.fill,svg); if(fl)inner.push(fl);
    inner.push({ty:'tr',p:{a:0,k:[0,0]},a:{a:0,k:[0,0]},s:{a:0,k:[100,100]},r:{a:0,k:0},o:{a:0,k:100}});
    groups.push({ty:'gr',it:inner,nm:'g'});
  }
  groups.reverse(); // lottie pinta o primeiro item por cima
  return groups;
}
function masksFor(clipAttr: string | null | undefined,svg: SVGSVGElement,mat?: number[]){
  if(!clipAttr)return null;
  const id=clipAttr.match(/#([^)]+)/)![1];
  const cp=svg.querySelector('#'+CSS.escape(id)); if(!cp)return null;
  const masks: NoLottie[]=[];
  for(const ch of cp.children){
    const at=(n: string)=>parseFloat(ch.getAttribute(n)!);
    let pt: SubLottie|null=null;
    if(ch.tagName==='rect') pt=rectPath(at('x'),at('y'),at('width'),at('height'));
    else if(ch.tagName==='ellipse') pt=ellipsePath(at('cx'),at('cy'),at('rx'),at('ry'));
    if(pt) masks.push({inv:false,mode:'a',pt:{a:0,k:isId(mat)?pt:xfSub(pt,mat!)},o:{a:0,k:100},x:{a:0,k:0}});
  }
  return masks;
}
const EASE={i:{x:[0.42],y:[1]},o:{x:[0.58],y:[0]}};
function kf(track: Trilha|undefined,fr: number,map=(v: number): number|number[]=>v){
  if(!track||track.length===0)return null;
  if(track.length===1)return {a:0,k:map(track[0][1])};
  return {a:1,k:track.map(([t,v],idx)=>{
    const mv=map(v);
    const key: ChaveLottie={t:Math.round(t*fr),s:Array.isArray(mv)?mv:[mv]};
    if(idx<track.length-1){key.i=EASE.i;key.o=EASE.o;}
    return key;})};
}
function holdKf(track: Trilha,fr: number){
  return {a:1,k:track.map(([t,v])=>({t:Math.round(t*fr),s:[v],h:1}))};
}
// svgEl: rig injetado. anim: {dur, tracks:{boneId:{r,tx,ty,sx,sy:[[t,v]..]}}}
// slotState: {slotId:boolean} visíveis; slotOpacity: {slotId:[[t,0|100]..]} (piscar)
export function buildLottie(svgEl: SVGSVGElement, anim: TrilhasSeq,
                            slotState: Record<string, boolean>,
                            slotOpacity: Record<string, Trilha>,
                            name: string, opts?: OpcoesExport): NoLottie {
  const artMat=(opts&&opts.artMat)||{}, deltaMap=(opts&&opts.delta)||{};
  const skel=opts&&opts.skeleton;
  const fr=60, op=Math.max(1,Math.round(anim.dur*fr));
  const layers: NoLottie[]=[]; let ind=0;
  const boneInd: Record<string, number>={};
  const LOGICAL_PARENT: Record<string,string>=
    {bone_head:'bone_torso',bone_armL:'bone_torso',bone_armR:'bone_torso'};
  const bones=[...svgEl.querySelectorAll('g[id^=bone_]')];
  // ordem de pintura global (document order); lottie: primeiro = frente → invertemos no fim
  const paintList: ItemPintura[]=[];
  function walkBone(b: SVGElement){
    const id=b.id;
    if(!skel) paintList.push({type:'null',id,pv:b.dataset['pivot']!.split(',').map(Number),
      parent:LOGICAL_PARENT[id]||b.parentElement?.closest('g[id^=bone_]')?.id||null});
    let chunk: Desenhavel[]=[];
    const flush=(clip?: string|null,slotId?: string)=>{if(chunk.length){
      paintList.push({type:'shapes',bone:id,items:chunk,clip,slotId});chunk=[];}};
    // Grupo intermediário SEM papel próprio (nem osso, nem slot, nem recorte)
    // que guarda algum desses lá dentro precisa ser atravessado. Depois que o
    // SVG ganhou hierarquia — bone_head > rosto > rosto_boca > slot_mouth_* —
    // varrer só os filhos diretos achatava os seis slots de boca num bloco só,
    // e a troca de expressão parava de funcionar no arquivo exportado, sem
    // nada aparecer errado no palco.
    const atravessa=(el: Element)=>el.tagName==='g' && !el.classList.contains('slot')
      && !el.getAttribute('clip-path') && !(el.id&&el.id.startsWith('bone_'))
      && !!el.querySelector('.slot, [clip-path], g[id^=bone_]');
    const varre=(node: Element)=>{
      for(const ch of node.children){
        if(ch.id&&ch.id.startsWith('bone_')){flush();walkBone(ch as SVGElement);}
        else if(ch.getAttribute&&ch.getAttribute('clip-path')){flush();
          const items: Desenhavel[]=[];collectDrawables(ch,{},svgEl,items);
          paintList.push({type:'shapes',bone:id,items,clip:ch.getAttribute('clip-path')});}
        else if(ch.classList&&ch.classList.contains('slot')){flush();
          const items: Desenhavel[]=[];collectDrawables(ch,{},svgEl,items);
          paintList.push({type:'shapes',bone:id,items,slotId:ch.id});}
        else if(atravessa(ch)) varre(ch);
        else{const items: Desenhavel[]=[];collectDrawables({children:[ch]},{},svgEl,items);chunk.push(...items);}
      }
    };
    varre(b);
    flush();
  }
  for(const b of svgEl.children) if(b.id&&b.id.startsWith('bone_')) walkBone(b as SVGElement);
  if(skel){ // esqueleto lógico: um null por osso, pais antes dos filhos
    const done=new Set<string>(), order: string[]=[];
    const visit=(id: string)=>{ if(done.has(id))return; done.add(id);
      const p=skel[id].parent; if(p&&skel[p]) visit(p); order.push(id); };
    Object.keys(skel).forEach(visit);
    for(const id of order) paintList.unshift({type:'null',id,pv:skel[id].pivot,
      parent:skel[id].parent??null});
    paintList.sort((a,b)=>(a.type==='null'?0:1)-(b.type==='null'?0:1));
  }
  // cria layers null primeiro (para índices de parent)
  for(const e of paintList) if(e.type==='null'){ind++;boneInd[e.id]=ind;
    const tr=(anim.tracks[e.id])||{};
    const [px,py]=e.pv;
    const dl = deltaMap[e.id]||[0,0];
    const p = tr['tx']||tr['ty']
      ? {a:1,k:mergePos(tr['tx'],tr['ty'],px+dl[0],py+dl[1],fr)}
      : {a:0,k:[px+dl[0],py+dl[1],0]};
    const r = kf(tr['r'],fr)||{a:0,k:0};
    const s = tr['sx']||tr['sy'] ? {a:1,k:mergeScale(tr['sx'],tr['sy'],fr)} : {a:0,k:[100,100,100]};
    layers.push({ddd:0,ind,ty:3,nm:e.id,parent:undefined,_pid:e.parent,
      ks:{o:{a:0,k:100},r,p,a:{a:0,k:[px,py,0]},s},ip:0,op,st:0});
  }
  for(const l of layers){if(l['_pid'])l['parent']=boneInd[l['_pid'] as string];delete l['_pid'];}
  // shape layers
  const shapeLayers: NoLottie[]=[];
  for(const e of paintList) if(e.type==='shapes'){
    if(e.slotId){
      const visible=slotState[e.slotId]!==false;
      const opTrack=slotOpacity&&slotOpacity[e.slotId];
      if(!visible&&!opTrack) continue;
      ind++;
      shapeLayers.push({ddd:0,ind,ty:4,nm:e.slotId,parent:boneInd[e.bone],
        ks:{o:opTrack?holdKf(opTrack,fr):{a:0,k:100},r:{a:0,k:0},p:{a:0,k:[0,0,0]},a:{a:0,k:[0,0,0]},s:{a:0,k:[100,100,100]}},
        shapes:shapesFor(e.items,svgEl,artMat[e.bone]),ip:0,op,st:0});
    } else {
      if(!e.items.length)continue;
      ind++;
      const layer: NoLottie={ddd:0,ind,ty:4,nm:e.bone+'_sh',parent:boneInd[e.bone],
        ks:{o:{a:0,k:100},r:{a:0,k:0},p:{a:0,k:[0,0,0]},a:{a:0,k:[0,0,0]},s:{a:0,k:[100,100,100]}},
        shapes:shapesFor(e.items,svgEl,artMat[e.bone]),ip:0,op,st:0};
      const m=masksFor(e.clip,svgEl,artMat[e.bone]); if(m){layer['hasMask']=true;layer['masksProperties']=m;}
      shapeLayers.push(layer);
    }
  }
  shapeLayers.reverse(); // frente primeiro
  const all=[...shapeLayers,...layers];
  return {v:'5.7.4',fr,ip:0,op,w:998,h:1024,nm:name||'BIT',ddd:0,assets:[],layers:all};
}
function mergePos(txT: Trilha|undefined,tyT: Trilha|undefined,
                  px: number,py: number,fr: number){
  const times=[...new Set([...(txT||[]).map(k=>k[0]),...(tyT||[]).map(k=>k[0])])].sort((a,b)=>a-b);
  const at=(tr: Trilha|undefined,t: number)=>{if(!tr)return 0;return sample(tr,t);};
  return times.map((t,idx)=>{const key: NoLottie={t:Math.round(t*fr),s:[px+at(txT,t),py+at(tyT,t),0]};
    if(idx<times.length-1){key['i']={x:0.42,y:0.42},key['o']={x:0.58,y:0.58};
      key['to']=[0,0,0];key['ti']=[0,0,0];}
    return key;});
}
function mergeScale(sxT: Trilha|undefined,syT: Trilha|undefined,fr: number){
  const times=[...new Set([...(sxT||[]).map(k=>k[0]),...(syT||[]).map(k=>k[0])])].sort((a,b)=>a-b);
  const at=(tr: Trilha|undefined,t: number)=>{if(!tr)return 1;return sample(tr,t);};
  return times.map((t,idx)=>{const key: NoLottie={t:Math.round(t*fr),s:[at(sxT,t)*100,at(syT,t)*100,100]};
    if(idx<times.length-1){key['i']=EASE.i;key['o']=EASE.o;}
    return key;});
}
export function sample(track: Trilha,t: number){
  if(!track||!track.length)return 0;
  if(t<=track[0][0])return track[0][1];
  for(let i=0;i<track.length-1;i++){
    const [t0,v0]=track[i],[t1,v1]=track[i+1];
    if(t<=t1){const u=(t-t0)/(t1-t0);const e=u<0.5?2*u*u:1-Math.pow(-2*u+2,2)/2;return v0+(v1-v0)*e;}
  }
  return track[track.length-1][1];
}
