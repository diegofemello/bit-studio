// tools/rigcheck/report.mjs — transforma o resultado do comparador em uma
// pagina de revisao visual.
//
// Por que isto existe: o exit code do compare.mjs responde "mudou?", que e a
// pergunta errada para este projeto. Varias poses do BIT estao erradas hoje
// porque ha osso influenciando geometria que nao deveria, entao a correcao
// certa muda MUITO pixel de proposito. So o usuario distingue "quebrou" de
// "consertou", e para isso ele precisa VER — nao ler uma contagem de pixels.
// Esta pagina e o que se entrega a ele junto com a pergunta.
import { writeFile } from 'node:fs/promises';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// entradas: [{ nome, estrito, dif, pct, maxCanal, a64, b64, diff64, erro }]
export async function writeReport(caminho, entradas, meta) {
  const cards = entradas.map((e, i) => {
    if (e.erro) {
      return `<article class="card erro"><h2>${esc(e.nome)}</h2><p class="falha">${esc(e.erro)}</p></article>`;
    }
    const tag = e.estrito
      ? '<span class="tag estrito">portao estrito</span>'
      : '<span class="tag info">informativo</span>';
    // O par antes/depois fica sobreposto e alterna no hover/toque: piscar as
    // duas no MESMO lugar revela deslocamento de poucos pixels que um
    // lado-a-lado esconde. A mascara vermelha fica separada, para localizar.
    return `<article class="card">
  <h2>${esc(e.nome)} ${tag}</h2>
  <p class="num">${e.dif.toLocaleString('pt-BR')} px alterados (${e.pct}%) &middot; delta max ${e.maxCanal}/255</p>
  <div class="grade">
    <figure class="pisca" tabindex="0">
      <img class="a" src="data:image/png;base64,${e.a64}" alt="antes">
      <img class="b" src="data:image/png;base64,${e.b64}" alt="depois">
      <figcaption>antes &harr; depois <small>(passe o mouse ou toque para alternar)</small></figcaption>
    </figure>
    <figure class="mascara">
      <img src="data:image/png;base64,${e.diff64}" alt="mascara de diferenca">
      <figcaption>o que mudou</figcaption>
    </figure>
  </div>
</article>`;
  }).join('\n');

  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Revisao visual do rig — ${esc(meta.dirA)} vs ${esc(meta.dirB)}</title>
<style>
  :root { color-scheme: light dark; --bg:#faf9f7; --fg:#1b1a17; --mut:#6b6862; --lin:#e2ded6; --card:#fff; }
  @media (prefers-color-scheme: dark) { :root { --bg:#16150f; --fg:#f0ede4; --mut:#a3a096; --lin:#33312a; --card:#1f1e17; } }
  * { box-sizing: border-box; }
  body { margin:0; padding:24px; background:var(--bg); color:var(--fg);
         font:15px/1.5 ui-sans-serif, system-ui, sans-serif; }
  header { max-width:1100px; margin:0 auto 28px; }
  h1 { font-size:1.4rem; margin:0 0 6px; }
  .sub { color:var(--mut); margin:0; }
  .vazio { max-width:1100px; margin:0 auto; padding:40px; text-align:center;
           border:1px dashed var(--lin); border-radius:12px; color:var(--mut); }
  .card { max-width:1100px; margin:0 auto 28px; background:var(--card);
          border:1px solid var(--lin); border-radius:12px; padding:16px 18px; }
  .card h2 { font-size:1rem; margin:0 0 4px; font-weight:600; }
  .num { margin:0 0 14px; color:var(--mut); font-size:.85rem; }
  .falha { color:#c0392b; margin:0; }
  .tag { font-size:.7rem; text-transform:uppercase; letter-spacing:.05em;
         padding:2px 7px; border-radius:999px; vertical-align:2px; font-weight:600; }
  .estrito { background:#c0392b; color:#fff; }
  .info { background:var(--lin); color:var(--mut); }
  .grade { display:grid; grid-template-columns:repeat(auto-fit,minmax(300px,1fr)); gap:14px; }
  figure { margin:0; }
  figure img { display:block; width:100%; height:auto;
    background-image: linear-gradient(45deg,#0002 25%,transparent 25%,transparent 75%,#0002 75%),
                      linear-gradient(45deg,#0002 25%,transparent 25%,transparent 75%,#0002 75%);
    background-size:16px 16px; background-position:0 0,8px 8px;
    border:1px solid var(--lin); border-radius:6px; }
  figcaption { color:var(--mut); font-size:.8rem; margin-top:6px; }
  .pisca { position:relative; }
  .pisca .b { position:absolute; inset:0; opacity:0; transition:opacity .08s; }
  .pisca:hover .b, .pisca:focus-visible .b { opacity:1; }
  .pisca figcaption { position:relative; }
  .mascara img { background:#111; }
</style></head><body>
<header>
  <h1>Revisao visual do rig</h1>
  <p class="sub">${esc(meta.dirA)} &rarr; ${esc(meta.dirB)} &middot; ${entradas.length} imagem(ns) com diferenca de ${meta.total} comparada(s) &middot; tolerancia ${meta.tol}</p>
</header>
${entradas.length ? cards : '<p class="vazio">Nenhuma imagem mudou.</p>'}
</body></html>`;

  await writeFile(caminho, html, 'utf8');
}
