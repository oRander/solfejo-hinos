// Faz o site funcionar como app instalado e abrir mesmo sem internet.
// Arquivos do site: busca primeiro na internet (sempre a versão nova) e usa a cópia guardada se estiver offline.
// VexFlow: usa a cópia guardada. Partituras: mostra a guardada e atualiza por trás.
const VERSAO = 'estudo-v1';
const VEXFLOW = 'https://cdn.jsdelivr.net/npm/vexflow@4.2.5/build/cjs/vexflow.js';
const ARQUIVOS = [
  './', 'index.html', 'estilo.css', 'comum.js', 'hinario5.js', 'partitura.js', 'progresso.js', 'hinos.js',
  'treinos.js', 'afinador.js', 'manifest.webmanifest', 'icones/icone.svg', 'icones/icone-192.png', 'icones/icone-512.png',
  'icones/favicon-32.png', 'icones/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSAO).then(c => Promise.all([c.addAll(ARQUIVOS), c.add(VEXFLOW).catch(() => {})])));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO && k !== 'partituras').map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === location.origin) {
    e.respondWith(fetch(req).then(r => {
      if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then(c => c.put(req, copia)); }
      return r;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
    return;
  }
  if (req.url === VEXFLOW) {
    e.respondWith(caches.match(req).then(r => r || fetch(req)));
    return;
  }
  if (url.hostname === 'raw.githubusercontent.com') {
    e.respondWith(caches.open('partituras').then(async c => {
      const guardada = await c.match(req);
      const nova = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; });
      if (guardada) { nova.catch(() => {}); return guardada; }
      return nova;
    }));
  }
});
