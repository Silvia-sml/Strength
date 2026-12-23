import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const dir = process.argv[2] ?? 'dist';
async function walk(folder, prefix = '') {
  const paths = [];
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const rel = prefix + entry.name;
    if (entry.isDirectory()) paths.push(...await walk(join(folder, entry.name), rel + '/'));
    else if (rel !== 'sw.js') paths.push(rel);
  }
  return paths.sort();
}
const files = await walk(dir);
if (!files.includes('index.html')) throw new Error('Build index.html before generating the worker.');
const hash = createHash('sha256');
for (const name of files) hash.update(name).update(await readFile(join(dir, name)));
await writeFile(join(dir,'sw.js'), `
const scope = self.registration.scope;
const prefix = 'strength:' + scope + ':';
const cacheName = prefix + '${hash.digest('hex').slice(0,16)}';
const shell = new URL('index.html', scope).href;
const assets = new Set(${JSON.stringify(files)}.map(path => new URL(path, scope).href));
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...assets].map(url => new Request(url, {cache: 'reload'})))));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await Promise.all((await caches.keys()).filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  if (request.mode !== 'navigate' && !assets.has(request.url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(request.mode === 'navigate' ? shell : request) || fetch(request);
  })());
});
`);
