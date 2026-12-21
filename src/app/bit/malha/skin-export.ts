// bit/malha/skin-export.ts — assa a malha deformada em camadas Lottie com keyframes de path.
import type { AmostraMalha, ChaveLottie, GrupoMalha, NoLottie } from '../tipos';
import { toLottie } from './skin';

function hex2rgb(h: string){const n=parseInt(h.slice(1),16);return [((n>>16)&255)/255,((n>>8)&255)/255,(n&255)/255];}
function fillItem(fill: string | null, svg: SVGSVGElement): NoLottie | null {
  if(!fill||fill==='none') return null;
  if(fill.startsWith('url(')){
    const def=svg.querySelector('#'+CSS.escape(fill.match(/#([^)]+)/)![1]))!;
    const stops=[...def.querySelectorAll('stop')]; const g=[];
    for(const st of stops){ const c=hex2rgb(st.getAttribute('stop-color')!);
      g.push(parseFloat(st.getAttribute('offset')!), ...c); }
    return {ty:'gf',t:1,o:{a:0,k:100},
      s:{a:0,k:[parseFloat(def.getAttribute('x1')!),parseFloat(def.getAttribute('y1')!)]},
      e:{a:0,k:[parseFloat(def.getAttribute('x2')!),parseFloat(def.getAttribute('y2')!)]},
      g:{p:stops.length,k:{a:0,k:g}}};
  }
  return {ty:'fl',c:{a:0,k:[...hex2rgb(fill),1]},o:{a:0,k:100}};
}
const TR={ty:'tr',p:{a:0,k:[0,0]},a:{a:0,k:[0,0]},s:{a:0,k:[100,100]},r:{a:0,k:0},o:{a:0,k:100}};

// samples: [{t, shapes:{recId:[sub,...]}}]  (t em segundos)
// groups: [{id, clipId, useIds}]
export function buildSkinLayers(svg: SVGSVGElement, groups: GrupoMalha[], samples: AmostraMalha[],
                                fr: number, op: number, startInd: number): NoLottie[] {
  const single = samples.length===1;
  const keys = (recId: string, sub: number) => single
    ? {a:0, k:samples[0].shapes[recId][sub]}
    : {a:1, k:samples.map((s,i)=>{
        const key: ChaveLottie={t:Math.round(s.t*fr), s:[s.shapes[recId][sub]]};
        if(i<samples.length-1){key.i={x:[0.5],y:[1]};key.o={x:[0.5],y:[0]};}
        return key; })};
  let ind=startInd;
  return groups.map(g=>{
    const shapes=[];
    for(const pid of g.useIds){
      const src=svg.querySelector('#'+pid); if(!src)continue;
      const nsub=samples[0].shapes[pid].length;
      const it=[];
      for(let s=0;s<nsub;s++) it.push({ty:'sh', ks:keys(pid,s)});
      const fl=fillItem(src.getAttribute('fill'), svg); if(fl)it.push(fl);
      it.push(TR);
      shapes.push({ty:'gr', it, nm:pid});
    }
    const layer: NoLottie={ddd:0, ind:ind++, ty:4, nm:g.id,
      ks:{o:{a:0,k:100},r:{a:0,k:0},p:{a:0,k:[0,0,0]},a:{a:0,k:[0,0,0]},s:{a:0,k:[100,100,100]}},
      shapes, ip:0, op, st:0};
    if(g.clipId && samples[0].shapes[g.clipId]){
      layer['hasMask']=true;
      layer['masksProperties']=[{inv:false, mode:'a', pt:keys(g.clipId,0),
        o:{a:0,k:100}, x:{a:0,k:0}}];
    }
    return layer;
  });
}
export { toLottie };
