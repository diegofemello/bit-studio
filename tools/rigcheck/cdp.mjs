// tools/rigcheck/cdp.mjs — driver CDP sem dependências, usando o Chrome/Edge da máquina.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].filter(Boolean);

function findBrowser() {
  const hit = CANDIDATES.find((p) => existsSync(p));
  if (!hit) throw new Error('rigcheck: Chrome/Edge nao encontrado. Defina CHROME_PATH.');
  return hit;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const WS_OPEN_TIMEOUT_MS = 30_000;
const NAVIGATE_TIMEOUT_MS = 60_000;

// Remove o user-data-dir tentando algumas vezes (Windows pode demorar a
// liberar handles do processo recem-morto). Nunca lanca: se ainda assim
// falhar, avisa em stderr em vez de vazar em silencio.
async function cleanupProfile(profile) {
  for (let i = 0; i < 5; i++) {
    try {
      await rm(profile, { recursive: true, force: true });
    } catch {
      // tenta de novo depois de uma pausa curta
    }
    if (!existsSync(profile)) return;
    await sleep(200);
  }
  if (existsSync(profile)) {
    console.error(`rigcheck: nao foi possivel remover o diretorio temporario ${profile}`);
  }
}

async function killAndCleanup(proc, profile) {
  try { proc.kill(); } catch {}
  await sleep(300);
  await cleanupProfile(profile);
}

export async function launch({ width = 1280, height = 800 } = {}) {
  const exe = findBrowser();
  const profile = await mkdtemp(join(tmpdir(), 'rigcheck-'));
  const proc = spawn(exe, [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    `--window-size=${width},${height}`,
    '--force-device-scale-factor=1',
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-gpu',
    'about:blank',
  ], { stdio: 'ignore' });

  let ws;
  try {
    // o Chrome escreve a porta real na primeira linha de DevToolsActivePort
    const portFile = join(profile, 'DevToolsActivePort');
    let port = null;
    for (let i = 0; i < 100 && port === null; i++) {
      await sleep(100);
      try { port = (await readFile(portFile, 'utf8')).split('\n')[0].trim(); } catch {}
    }
    if (!port) throw new Error('rigcheck: Chrome nao abriu a porta de debug');

    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const page = targets.find((t) => t.type === 'page');
    if (!page) throw new Error('rigcheck: nenhum target de pagina');

    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((ok, err) => {
      const timer = setTimeout(
        () => err(new Error(`rigcheck: timeout abrindo WebSocket (${WS_OPEN_TIMEOUT_MS}ms)`)),
        WS_OPEN_TIMEOUT_MS,
      );
      ws.onopen = () => { clearTimeout(timer); ok(); };
      ws.onerror = () => { clearTimeout(timer); err(new Error('rigcheck: WS falhou')); };
    });

    let nextId = 1;
    const pending = new Map();
    const listeners = new Map();
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { ok, err } = pending.get(msg.id);
        pending.delete(msg.id);
        msg.error ? err(new Error(`${msg.error.message} (${JSON.stringify(msg.error.data ?? null)})`)) : ok(msg.result);
      } else if (msg.method && listeners.has(msg.method)) {
        const fns = listeners.get(msg.method);
        listeners.delete(msg.method);
        for (const { ok } of fns) ok(msg.params);
      }
    };
    // Sem isso, uma queda de conexao (Chrome morreu, aba fechada) deixava
    // qualquer send()/navigate()/evaluate()/screenshot() em voo travado para
    // sempre em vez de rejeitar com um erro legivel.
    ws.onclose = () => {
      const closeErr = new Error('rigcheck: conexao WebSocket encerrada (Chrome morreu ou aba fechada)');
      for (const { err } of pending.values()) err(closeErr);
      pending.clear();
      for (const fns of listeners.values()) {
        for (const { err } of fns) err(closeErr);
      }
      listeners.clear();
    };
    const send = (method, params = {}) => new Promise((ok, err) => {
      const id = nextId++;
      pending.set(id, { ok, err });
      ws.send(JSON.stringify({ id, method, params }));
    });
    // Registra um listener de uma unica ocorrencia de `method`. Devolve um
    // `cancel()` para remover o listener quando a espera terminar por outra
    // via (ex.: timeout), evitando entradas penduradas que poluiriam a
    // proxima chamada de navigate().
    const once = (method) => {
      if (!listeners.has(method)) listeners.set(method, []);
      const arr = listeners.get(method);
      let entry;
      const promise = new Promise((ok, err) => { entry = { ok, err }; });
      arr.push(entry);
      const cancel = () => {
        const idx = arr.indexOf(entry);
        if (idx !== -1) arr.splice(idx, 1);
      };
      return { promise, cancel };
    };

    await send('Page.enable');
    await send('Runtime.enable');

    return {
      send,
      async navigate(url) {
        const { promise: loaded, cancel } = once('Page.loadEventFired');
        let timer;
        try {
          await send('Page.navigate', { url });
          const timeout = new Promise((_, err) => {
            timer = setTimeout(
              () => err(new Error(`rigcheck: timeout esperando Page.loadEventFired (${NAVIGATE_TIMEOUT_MS}ms)`)),
              NAVIGATE_TIMEOUT_MS,
            );
          });
          await Promise.race([loaded, timeout]);
        } finally {
          clearTimeout(timer);
          cancel();
        }
      },
      async evaluate(expression) {
        const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (r.exceptionDetails) throw new Error('rigcheck evaluate: ' + r.exceptionDetails.text + ' :: ' + expression.slice(0, 120));
        return r.result.value;
      },
      async screenshot(clip) {
        const r = await send('Page.captureScreenshot', {
          format: 'png',
          captureBeyondViewport: true,
          clip: { ...clip, scale: 1 },
        });
        return Buffer.from(r.data, 'base64');
      },
      async close() {
        try { ws.close(); } catch {}
        await killAndCleanup(proc, profile);
      },
    };
  } catch (e) {
    try { ws?.close(); } catch {}
    await killAndCleanup(proc, profile);
    throw e;
  }
}
