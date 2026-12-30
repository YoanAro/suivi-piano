// Garde l'application sur l'ordinateur. Changer CACHE à chaque nouvelle version (comme js/version.js).
const CACHE = 'suivi-piano-1.0';
const FICHIERS = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'icone.svg', 'exemples/lick-2-5-1.mscz',
  'polices/barlow-condensed-latin-600-normal.woff2', 'polices/barlow-condensed-latin-900-normal.woff2',
  ...['app', 'amorce', 'clavier', 'dom', 'donnees', 'jeu', 'midi', 'mscz', 'musique', 'partition', 'progres', 'version'].map((f) => `js/${f}.js`),
  ...['entrainement', 'exercices', 'morceaux', 'progres', 'reglages'].map((f) => `js/pages/${f}.js`),
  'verovio/verovio.mjs', 'verovio/verovio-module.mjs'];
self.addEventListener('install', (e) => e.waitUntil(
  caches.open(CACHE).then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('suivi-piano') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true, ignoreVary: true })).then((r) => r || fetch(e.request)));
});
