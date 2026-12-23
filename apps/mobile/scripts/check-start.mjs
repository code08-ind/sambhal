// Builds the web preview and opens it in Chrome: fails if the app doesn't get to its first screen. Unit
// tests load files one by one, so they can't see a bundle that stops at a white screen when it starts.
// node scripts/check-start.mjs [folder of a build already made]
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';

const chrome =
  process.env.CHROME ??
  ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(
    existsSync,
  );
if (!chrome) throw new Error('Chrome is needed: set CHROME to its path');

const dir = process.argv[2] ?? mkdtempSync(join(tmpdir(), 'sambhal-start-'));
if (!process.argv[2]) {
  execFileSync('pnpm', ['exec', 'expo', 'export', '-p', 'web', '--output-dir', dir], {
    // Expo is a dependency of the app, not of the repo root, where CI starts this script.
    cwd: join(import.meta.dirname, '..'),
    stdio: 'inherit',
    env: {
      EXPO_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:9',
      EXPO_PUBLIC_SUPABASE_KEY: 'nothing',
      ...process.env,
    },
  });
}

const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.wasm': 'application/wasm',
};
const server = createServer((req, res) => {
  const asked = join(dir, normalize(new URL(req.url, 'http://x').pathname));
  const file = existsSync(asked) && statSync(asked).isFile() ? asked : join(dir, 'index.html');
  res.writeHead(200, {
    'Content-Type': types[extname(file)] ?? 'application/octet-stream',
    'Cross-Origin-Embedder-Policy': 'credentialless',
    'Cross-Origin-Opener-Policy': 'same-origin',
  });
  res.end(readFileSync(file));
});
await new Promise((ready) => server.listen(0, ready));

const page = spawn(chrome, [
  '--headless=new',
  '--no-sandbox',
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'sambhal-chrome-'))}`,
  '--remote-debugging-port=0',
  'about:blank',
]);
const devtools = await new Promise((found, failed) => {
  let log = '';
  page.stderr.on('data', (d) => {
    log += d;
    const port = /ws:\/\/[^:]+:(\d+)\//.exec(log)?.[1];
    if (port) found(`http://127.0.0.1:${port}`);
  });
  page.on('close', () => failed(new Error(`Chrome stopped: ${log}`)));
});
const [tab] = (await (await fetch(`${devtools}/json/list`)).json()).filter(
  (t) => t.type === 'page',
);
const socket = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((open) => (socket.onopen = open));
let calls = 0;
const waiting = new Map();
const problems = [];
socket.onmessage = ({ data }) => {
  const { id, result, method, params } = JSON.parse(data);
  waiting.get(id)?.(result);
  if (method === 'Runtime.exceptionThrown') {
    const { exception, text } = params.exceptionDetails;
    problems.push(exception?.description ?? text);
  }
};
const send = (method, params = {}) =>
  new Promise((answer) => {
    waiting.set(++calls, answer);
    socket.send(JSON.stringify({ id: calls, method, params }));
  });
await send('Runtime.enable');
await send('Page.navigate', { url: `http://localhost:${server.address().port}/` });

// The first screen has a button; the page as built has none
let started = false;
for (let i = 0; i < 60 && !started && !problems.length; i++) {
  await new Promise((r) => setTimeout(r, 500));
  const { result } = await send('Runtime.evaluate', {
    expression: `!!document.querySelector('#root [role="button"], #root button')`,
  });
  started = result.value === true;
}
page.removeAllListeners('close');
page.kill();
server.close();
if (started && !problems.length) console.log('The app starts.');
else {
  console.error('The app did not get to its first screen.');
  for (const p of problems) console.error(p);
  process.exitCode = 1;
}
