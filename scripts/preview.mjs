import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';

const publicDirectories = new Set(['assets', 'ja', 'naginata-config', 'naginata-trainer', 'prompter', 'pure-onnx-ocr', 'xlsxzero']);
const types = {
  css: 'text/css; charset=utf-8',
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  json: 'application/json',
  png: 'image/png',
  svg: 'image/svg+xml',
  txt: 'text/plain; charset=utf-8',
  wasm: 'application/wasm',
  webp: 'image/webp',
  xml: 'application/xml'
};
const port = Number(process.argv[2] ?? 4173);

createServer(async (request, response) => {
  try {
    let path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (path.includes('\\') || path.split('/').some(segment => segment.startsWith('.'))) throw new Error();
    if (path === '/') path = '/index.html';
    if (!/^\/(index\.html|robots\.txt|sitemap\.xml)$/.test(path) && !publicDirectories.has(path.split('/')[1])) throw new Error();
    let file = new URL(`..${path.split('/').map(encodeURIComponent).join('/')}`, import.meta.url);
    if ((await stat(file)).isDirectory()) {
      if (!path.endsWith('/')) {
        response.writeHead(301, { Location: `${new URL(request.url, 'http://localhost').pathname}/` }).end();
        return;
      }
      file = new URL('index.html', file);
      await stat(file);
    }
    const extension = file.pathname.split('.').at(-1);
    response.writeHead(200, { 'Content-Type': types[extension] ?? 'application/octet-stream' });
    if (request.method === 'HEAD') response.end();
    else createReadStream(file).on('error', () => response.destroy()).pipe(response);
  } catch {
    response.writeHead(404).end('File not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`));
