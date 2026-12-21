// bit/estudio/editor-arvore.ts — a árvore de camadas e a serialização do rig de volta para SVG
//
// Corpo de classe puro: `misturar()` copia estes métodos para o componente do
// estúdio (ver app/estudio/estudio.ts), então `this` continua sendo o componente
// e nada aqui muda de significado por ter mudado de arquivo.
import type { Estudio, LinhaArvore } from '../tipos';

export class EditorArvore {
  serializeRig(){
    const clone=this.svg.cloneNode(true) as SVGSVGElement;
    clone.querySelectorAll('[data-overlay]').forEach(g=>g.remove());
    clone.querySelectorAll('[data-ei]').forEach(el=>el.removeAttribute('data-ei'));
    for(const b in this.BONES){ const el=clone.querySelector<SVGElement>('#'+b);
      if(el){ el.removeAttribute('transform');
        el.dataset['pivot']=this.BONES[b].pivot.map(v=>+v.toFixed(1)).join(',');
        el.dataset['tip']=this.BONES[b].tip.map(v=>+v.toFixed(1)).join(','); } }
    clone.setAttribute('width','998'); clone.setAttribute('height','1024');
    clone.removeAttribute('style');
    return new XMLSerializer().serializeToString(clone);
  }

  // rótulo de um grupo: o nome que o próprio SVG carrega ganha do id cru.
  edRotulo(el: Element){
    return this.EDLBL[el.id] || el.getAttribute('data-name') || el.id || '(grupo)';
  }
  edChildLabel(el: SVGElement){
    if(el.tagName==='use'){
      const ref=(el.getAttribute('href')||el.getAttribute('xlink:href')||'').replace('#','');
      return '→ '+(ref||'use');
    }
    if(el.id) return el.id;
    const slot=el.closest&&el.closest('g.slot');
    const base=slot? slot.id.replace('slot_','') : (el.tagName==='path'?'path':el.tagName);
    return base+' #'+el.dataset['ei'];
  }
  // Um <use> não tem geometria própria: quem tem é o path em <defs> para onde
  // ele aponta. Selecionar o <use> não daria nada para editar — por isso a
  // seleção salta para o alvo, igual ao clique no palco.
  edAlvoDe(el: Element){
    if(el.tagName!=='use') return el;
    const ref=el.getAttribute('href')||el.getAttribute('xlink:href');
    return (ref && this.svg.querySelector(ref)) || el;
  }
  // Árvore ACHATADA com nível: a lista percorre a hierarquia inteira e cada
  // linha carrega a própria profundidade. Antes eram dois níveis fixos (grupo
  // de topo + todos os descendentes numa lista só), e daí vinham as duas
  // queixas: grupo cheio de <use> aparecia VAZIO — porque a lista só olhava
  // path/ellipse/rect/circle — e as três opções de mão vinham despejadas juntas
  // na mesma pasta, sem os slots que de fato as separam.
  edArvore(): LinhaArvore[] {
    if(!this.svg) return [];
    const abertos=this.state.edOpen||[];
    const aberto=(k: string)=>abertos.indexOf(k)>=0;
    const out: LinhaArvore[]=[];
    const defs=this.svg.querySelector('defs');
    if(defs){
      out.push({tipo:'grupo', el:defs, chave:'__defs', nivel:0, label:'Geometria base (defs)', aberto:aberto('__defs')});
      if(aberto('__defs')) for(const p of defs.querySelectorAll('path[id]'))
        out.push({tipo:'peca', el:p, chave:p.id, nivel:1});
    }
    const anda=(el: Element, nivel: number, chave: string)=>{
      const filhos=[...el.children];
      out.push({tipo:'grupo', el, chave, nivel, label:this.edRotulo(el), aberto:aberto(chave), vazio:!filhos.length});
      if(!aberto(chave)) return;
      filhos.forEach((c,i)=>{
        const k=c.id || (chave+'/'+i);
        if(c.tagName==='g'||c.tagName==='clipPath') anda(c, nivel+1, k);
        else out.push({tipo:'peca', el:c, chave:k, nivel:nivel+1});
      });
    };
    for(const ch of this.svg.children) if(ch.id && ch.tagName==='g') anda(ch, 0, ch.id);
    return out;
  }
}

// merge de declaração: dá ao `this` de cada método acima o contrato inteiro
// do estúdio, que é o que `misturar` monta em tempo de execução.
export interface EditorArvore extends Estudio {}
export const editorArvore = EditorArvore.prototype;
