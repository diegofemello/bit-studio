// bit/estudio/painel.ts — renderVals: o objeto plano contra o qual o template desenha o painel
//
// Corpo de classe puro: `misturar()` copia estes métodos para o componente do
// estúdio (ver app/estudio/estudio.ts), então `this` continua sendo o componente
// e nada aqui muda de significado por ter mudado de arquivo.
import type { Estudio, LinhaArvore, PoseSalva, ValsPainel } from '../tipos';
import { rig, rigs, rigAtual, trocarRig, chaveSalva } from '../rig/escolha';

export class Painel {
  renderVals(): ValsPainel {
    const chip=(a: boolean)=>`background:${a?'#F9BB13':'#2A2926'};color:${a?'#141413':'#EDEAE2'};border:1px solid ${a?'#F9BB13':'#3A3835'};border-radius:8px;padding:7px 12px;font-size:12.5px;font-weight:${a?700:400};cursor:pointer;white-space:nowrap`;
    const EXLBL: Record<string,string>={neutro:'Neutro',feliz:'Feliz',triste:'Triste',bravo:'Bravo',confuso:'Confuso',assustado:'Assustado',emocionado:'Emocionado'};
    const HLBL: Record<string,string>={open:'aberta',paw:'relaxada',fist:'fechada'};
    const RPLBL: Record<string,string>={cueca:'Cueca',casaco:'Casaco',calca:'Calça'};
    const cycle=(s: string)=>s==='open'?'paw':s==='paw'?'fist':'open';
    const hints: Record<string,string>={ move:'Arraste os pontos amarelos (mão/pé = IK) e brancos (rotação: ombro, cotovelo, quadril, joelho, cabeça, cauda).',
      len:'Esticar comprimento: arraste a ponta de um osso para alongar ou encurtar só aquele trecho. Os ossos filhos seguem a nova ponta.',
      wid:'Esticar largura: arraste perpendicular ao osso para engrossar ou afinar a peça, sem mudar o comprimento.' };
    const ED=this.state.editor;
    const edHints: Record<string,string>={ points:'Clique numa geometria (no palco ou na lista) para selecioná-la; Ctrl/Shift+clique soma na seleção (Delete apaga, Mesclar une). O mesmo vale para pontos. Ctrl+Z desfaz. Roda do mouse = zoom; arrastar o fundo = mover a vista.',
      pivots:'Quadrados amarelos = articulações (pivôs); losangos azuis = ponta de cada osso (eixo). Pivôs coincidentes andam juntos.',
      movepiece:'Selecione uma peça na lista e arraste no palco para reposicioná-la. Em peças de roupa, só a geometria exclusiva se move (partes compartilhadas ficam).' };
    const smallChip=(a: boolean)=>`background:${a?'#F9BB13':'#232220'};color:${a?'#141413':'#EDEAE2'};border:1px solid ${a?'#F9BB13':'#33312E'};border-radius:6px;padding:4px 8px;font-size:11.5px;font-weight:${a?700:400};cursor:pointer;text-align:left`;
    const rowBtn=(a: boolean)=>`flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left;background:${a?'#3A3220':'none'};border:none;color:${a?'#FCDD98':'#EDEAE2'};font-size:12px;cursor:pointer;padding:4px 6px;border-radius:6px`;
    const semSwatch='flex:none;display:none';
    // Ctrl/Shift/Cmd somam na seleção, aqui e no palco — a mesma pergunta
    const mod=(e: MouseEvent)=>e.shiftKey||e.ctrlKey||e.metaKey;
    const edLayerRows = ED ? this.edArvore().map((no: LinhaArvore)=>{
      const el=no.el as SVGElement, vis=el.style.display!=='none';
      const linha=`display:flex;align-items:center;gap:6px;margin-left:${no.nivel*13}px`;
      const onVis=()=>{ el.style.display=vis?'none':''; this.forceUpdate(); };
      if(no.tipo==='grupo') return {
        linha, swatch:semSwatch, eye:vis?'●':'○', onVis,
        label:`${no.aberto?'▾':'▸'} ${no.label}${no.vazio?' — vazio':''}`,
        style:rowBtn(this.state.edSelGroup===no.chave),
        onSelect:()=>this.edSelectGroup(no.chave) };
      const alvo=this.edAlvoDe(el);
      const fill=alvo.getAttribute('fill')||alvo.getAttribute('stroke')||'#888';
      const col=fill.startsWith('url')?'#999':fill;
      return { linha, label:this.edChildLabel(el),
        style:rowBtn(this.state.edSelKey===(alvo as SVGElement).dataset['ei']),
        swatch:`flex:none;display:inline-block;width:10px;height:10px;border-radius:3px;background:${col};border:1px solid #55524C`,
        eye:vis?'●':'○', onVis,
        onSelect:(ev?: Event)=>this.edSelectPath(alvo, !!ev&&mod(ev as MouseEvent)) };
    }) : [];
    const BG_DEFAULT='#FCFCFB';
    const BGS=[['#141413','Escuro'],[BG_DEFAULT,'Claro'],['#8B877E','Cinza médio'],
      ['repeating-conic-gradient(#B9B5AC 0% 25%, #DAD7D0 0% 50%) 0 0 / 22px 22px','Xadrez (transparência)']];
    const bg=this.state.stageBg ?? BG_DEFAULT;
    return {
      stageBg: bg,
      bgChips: BGS.map(([v,title])=>({title,
        on:()=>this.setState({stageBg:v}),
        style:`width:22px;height:22px;border-radius:6px;cursor:pointer;background:${v};border:2px solid ${bg===v?'#F9BB13':'#3A3835'}`})),
      zoomPct: (this.state.zoom||100)+'%',
      zoomIn: ()=>this.zoomBy(1/1.25), zoomOut: ()=>this.zoomBy(1.25),
      zoomReset: ()=>this.setViewBox({x:0,y:0,w:998,h:1024}),
      editorOn: ED,
      toggleEditor: ()=>{ ED ? this.exitEditor() : this.enterEditor(); },
      editorStyle: chip(ED),
      editorLabel: ED ? 'Fechar e testar' : 'Abrir editor SVG',
      edModeChips: [
        {label:'Pontos', on:()=>this.setState({edMode:'points',info:''},()=>this.drawEditor()), style:smallChip(this.state.edMode==='points')},
        {label:'Articulações', on:()=>this.setState({edMode:'pivots',info:''},()=>this.drawEditor()), style:smallChip(this.state.edMode==='pivots')},
        {label:'Mover peça', on:()=>this.setState({edMode:'movepiece',info:''},()=>this.drawEditor()), style:smallChip(this.state.edMode==='movepiece')},
        {label:'↶ Desfazer', on:()=>this.undo(), style:smallChip(false)},
        {label:'Mesclar', on:()=>this.edMerge(), style:smallChip(false)},
        {label:'Duplicar', on:()=>this.edDuplicate(), style:smallChip(false)},
        {label:'+ Ponto', on:()=>this.edAddPoint(), style:smallChip(false)} ],
      // Passos pequenos e repetíveis batem melhor com ajuste fino do que um
      // campo numérico: o resultado aparece a cada clique e Ctrl+Z volta um.
      edXformChips: [
        {label:'⟲ 15°', title:'girar 15° à esquerda', on:()=>this.edXform('rot',-15), style:smallChip(false)},
        {label:'⟲ 1°', title:'girar 1° à esquerda', on:()=>this.edXform('rot',-1), style:smallChip(false)},
        {label:'⟳ 1°', title:'girar 1° à direita', on:()=>this.edXform('rot',1), style:smallChip(false)},
        {label:'⟳ 15°', title:'girar 15° à direita', on:()=>this.edXform('rot',15), style:smallChip(false)},
        {label:'− 10%', title:'diminuir 10%', on:()=>this.edXform('esc',0.9), style:smallChip(false)},
        {label:'− 1%', title:'diminuir 1%', on:()=>this.edXform('esc',0.99), style:smallChip(false)},
        {label:'+ 1%', title:'aumentar 1%', on:()=>this.edXform('esc',1.01), style:smallChip(false)},
        {label:'+ 10%', title:'aumentar 10%', on:()=>this.edXform('esc',1.1), style:smallChip(false)},
        {label:'⤒ Topo', title:'trazer para a frente de tudo', on:()=>this.edReordenar('topo'), style:smallChip(false)},
        {label:'↑ Frente', title:'um passo para a frente', on:()=>this.edReordenar('frente'), style:smallChip(false)},
        {label:'↓ Trás', title:'um passo para trás', on:()=>this.edReordenar('tras'), style:smallChip(false)},
        {label:'⤓ Fundo', title:'mandar para trás de tudo', on:()=>this.edReordenar('fundo'), style:smallChip(false)} ],
      edHint: this.state.info || edHints[this.state.edMode],
      edLayerRows,
      edSave: ()=>{ localStorage.setItem(chaveSalva(), this.serializeRig());
        this.setState({info:'Salvo — o estúdio agora usa esta versão do SVG (inclusive após recarregar). "Fechar e testar" mantém edições sem salvar.'}); },
      edDownload: ()=>this.download(rig().arquivo, this.serializeRig(), 'image/svg+xml'),
      edDiscard: ()=>{ if(confirm('Descartar as edições não salvas e voltar ao último salvamento?')) this.reloadRig(); },
      edRestore: ()=>{ if(confirm('Descartar todas as edições do SVG e voltar ao original?')){
        localStorage.removeItem(chaveSalva()); location.reload(); } },
      hint: !this.state.ready ? 'Carregando rig…' : (this.state.info || hints[this.state.mode]),
      modeChips: [
        {label:'Mover / girar', on:()=>this.setState({mode:'move',info:''}), style:chip(this.state.mode==='move')},
        {label:'Comprimento', on:()=>this.setState({mode:'len',info:''}), style:chip(this.state.mode==='len')},
        {label:'Largura', on:()=>this.setState({mode:'wid',info:''}), style:chip(this.state.mode==='wid')} ],
      resetScale: ()=>{ for(const b in this.pose){ this.pose[b]['sl']=1; this.pose[b]['sw']=1; }
        this.setState({info:''}); this.repaint(); },
      animChips: [
        {label:'⏹', on:()=>this.stopAnim(true), style:chip(!this.state.anim&&!this.seqPlay)},
        {label:'Idle', on:()=>this.setAnim('idle'), style:chip(this.state.anim==='idle')},
        {label:'Acenar', on:()=>this.setAnim('acenar'), style:chip(this.state.anim==='acenar')},
        {label:'Pensar', on:()=>this.setAnim('pensar'), style:chip(this.state.anim==='pensar')} ],
      toggleWag: ()=>this.setState({wag:!this.state.wag}),
      toggleHideTail: ()=>this.setState({hideTail:!this.state.hideTail}, ()=>this.repaint()),
      toggleBlink: ()=>this.setState({blink:!this.state.blink}),
      wagStyle: chip(this.state.wag), blinkStyle: chip(this.state.blink),
      hideTailStyle: chip(this.state.hideTail),
      depthChips: [
        {label:'Braço esq. atrás', style:chip(!!this.zback['bone_armL']),
          on:()=>{ this.zback['bone_armL']=!this.zback['bone_armL']; this.applyZ(); this.forceUpdate(); }},
        {label:'Braço dir. atrás', style:chip(!!this.zback['bone_armR']),
          on:()=>{ this.zback['bone_armR']=!this.zback['bone_armR']; this.applyZ(); this.forceUpdate(); }} ],
      exprChips: Object.keys(this.EXPR).map(k=>({label:EXLBL[k], style:chip(this.state.expr===k),
        on:()=>{ this.setState({expr:k}); this.applyExpr(k); }})),
      // Um botão por peça que EXISTE no arquivo. Sem roupa nenhuma a lista sai
      // vazia e a seção some — é o caso do rig vestido, cuja roupa é a própria
      // silhueta e não tem como ser tirada.
      rigChips: rigs().map(r=>({ label:r.nome, title:r.dica,
        style:chip(r.q===rigAtual().q), on:()=>trocarRig(r.q) })),
      // Sem peça em camada não há o que tirar, e um painel ROUPA vazio no BIT
      // vestido só faria pensar que quebrou. A explicação está na dica do botão
      // do personagem, que é onde a pergunta nasce.
      temRoupa: this.roupas().length>0,
      roupaChips: this.roupas().map((nome: string)=>{
        const vestida=!(this.state.roupaOff||[]).includes(nome);
        return { label:RPLBL[nome]||nome, style:chip(vestida), on:()=>{
          const off=(this.state.roupaOff||[]).filter(n=>n!==nome);
          this.setState({roupaOff: vestida ? [...off, nome] : off}, ()=>this.applyRoupa()); } }; }),
      toggleHandL: ()=>this.setState({handL:cycle(this.state.handL)},()=>this.applyHands()),
      toggleHandR: ()=>this.setState({handR:cycle(this.state.handR)},()=>this.applyHands()),
      handLStyle: chip(this.state.handL!=='open'), handRStyle: chip(this.state.handR!=='open'),
      handLLabel: 'Esq: '+HLBL[this.state.handL], handRLabel: 'Dir: '+HLBL[this.state.handR],
      poseName: this.state.poseName,
      onPoseName: (e: Event)=>this.setState({poseName:(e.target as HTMLInputElement).value}),
      savePose: ()=>{ const name=(this.state.poseName||'Pose '+(this.state.poses.length+1)).trim();
        const poses=this.state.poses.filter(p=>p.name!==name)
          .concat([{name, bones:this.capturePose(), z:{...this.zback}, hands:this.state.handL}]);
        this.savePoses(poses); this.setState({poseName:''}); },
      poseRows: this.allPoses().map((p: PoseSalva)=>({name:p.name,
        apply:()=>{ this.applyPose(p); this.forceUpdate(); },
        addSeq:()=>this.setState({seq:[...this.state.seq,{name:p.name,dur:1}]}),
        del:()=>this.savePoses(this.state.poses.filter(x=>x.name!==p.name)) })),
      resetPose: ()=>{ this.stopAnim(false);
        for(const b in this.pose) this.pose[b]={r:0,tx:0,ty:0,sl:1,sw:1};
        this.zback={}; this.applyZ(); this.repaint(); },
      seqRows: this.state.seq.map((s,i)=>({name:(i+1)+'. '+s.name, dur:s.dur,
        onDur:(e: Event)=>{ const seq=[...this.state.seq];
          seq[i]={...s,dur:(e.target as HTMLInputElement).value}; this.setState({seq}); },
        del:()=>this.setState({seq:this.state.seq.filter((_,j)=>j!==i)}) })),
      playSeq: ()=>{ const tr=this.seqTracks();
        if(!tr){alert('Adicione poses à sequência com o botão +.');return;}
        this.setState({anim:null}); this.animT=0; this.seqPlay=tr; },
      seqPlayStyle: chip(!!this.seqPlay),
      clearSeq: ()=>this.setState({seq:[]}),
      exportChips: [
        {label:'SVG (pose atual)', on:()=>this.exportSVG()},
        {label:'Lottie: Idle', on:()=>this.exportLottie('idle')},
        {label:'Lottie: Acenar', on:()=>this.exportLottie('acenar')},
        {label:'Lottie: Pensar', on:()=>this.exportLottie('pensar')},
        {label:'Lottie: Sequência', on:()=>this.exportLottie('seq')} ],
    };
  }
}

// merge de declaração: dá ao `this` de cada método acima o contrato inteiro
// do estúdio, que é o que `misturar` monta em tempo de execução.
export interface Painel extends Estudio {}
export const painel = Painel.prototype;
