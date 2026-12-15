// Web preview helper: serves the Expo dev server (port 8081) on port 8082 with the two headers that
// let the browser use SharedArrayBuffer, which expo-sqlite needs on web. Expo's dev server sends the
// HTML page itself, before Metro's middleware, so the headers can't be added in metro.config.js.
// Run: node scripts/web-preview-proxy.mjs   (then open http://localhost:8082)
import http from 'node:http';
import net from 'node:net';

// Another project using 8081? Run `pnpm exec expo start --web --port 8181` and set TARGET_PORT=8181
const TARGET = { host: '127.0.0.1', port: Number(process.env.TARGET_PORT ?? 8081) };
const PORT = Number(process.env.PORT ?? 8082);
const isolation = {
  'cross-origin-embedder-policy': 'credentialless',
  'cross-origin-opener-policy': 'same-origin',
};

const server = http.createServer((req, res) => {
  const upstream = http.request(
    {
      ...TARGET,
      path: req.url,
      method: req.method,
      headers: { ...req.headers, host: `${TARGET.host}:${TARGET.port}` },
    },
    (up) => {
      res.writeHead(up.statusCode ?? 502, { ...up.headers, ...isolation });
      up.pipe(res);
    },
  );
  upstream.on('error', () => {
    res.writeHead(502, { 'content-type': 'text/plain' });
    res.end('Expo dev server is not running on port ' + TARGET.port);
  });
  req.pipe(upstream);
});

// Live reload uses WebSockets: pass the upgraded connection straight through
server.on('upgrade', (req, socket, head) => {
  const up = net.connect(TARGET.port, TARGET.host, () => {
    up.write(`${req.method} ${req.url} HTTP/1.1\r\n`);
    for (const [k, v] of Object.entries(req.headers)) up.write(`${k}: ${v}\r\n`);
    up.write('\r\n');
    up.write(head);
    socket.pipe(up).pipe(socket);
  });
  up.on('error', () => socket.destroy());
  socket.on('error', () => up.destroy());
});

server.listen(PORT, () =>
  console.log(`Web preview with isolation headers: http://localhost:${PORT}`),
);
