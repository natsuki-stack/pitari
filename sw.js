// オフラインでも開けるように、アプリのファイルを端末に保存しておく
// ファイルを変えたら VERSION を上げる（古い保存を入れ替える）
const VERSION = 'v5';
const CACHE = `pitari-${VERSION}`;
const SHELL = [
  './', './index.html', './css/app.css', './manifest.webmanifest',
  './js/main.js', './js/nav.js', './js/store.js', './js/db.js', './js/parts.js', './js/parse.js', './js/match.js',
  './js/actions.js', './js/samples.js', './js/image.js', './js/figure2d.js', './js/ocr.js', './js/catalog.js', './js/listview.js',
  './js/ui/components.js', './js/ui/sheet.js', './js/ui/home.js', './js/ui/onboarding.js', './js/ui/wardrobe.js', './js/ui/ref.js',
  './js/ui/check.js', './js/ui/confirm.js', './js/ui/result.js', './js/ui/fit.js', './js/ui/history.js', './js/ui/me.js', './js/ui/poster.js', './js/ui/photo.js',
  './assets/fonts/anton-400.woff2', './assets/fonts/fraunces-300.woff2', './assets/fonts/fraunces-400.woff2', './assets/fonts/fraunces-400-italic.woff2',
  './assets/fonts/plexmono-400.woff2', './assets/fonts/plexmono-500.woff2',
  './assets/img/hero.jpg', './assets/img/grain.png',
  './assets/img/fabric-oxford.jpg', './assets/img/fabric-jersey.jpg', './assets/img/fabric-rib.jpg', './assets/img/fabric-fleece.jpg',
  './assets/img/fabric-twill.jpg', './assets/img/fabric-wool.jpg', './assets/img/fabric-crepe.jpg',
  './icons/icon-192.png', './icons/apple-touch-icon.png',
  './catalog/index.json', './catalog/jieda.json', './catalog/amomento.json', './catalog/sacai.json', './catalog/goatessence.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('pitari-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// まずネットから最新を取り、つながらないときは保存したものを使う。3Dや文字の読み取りのファイルは一度読めば保存する
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('./index.html'))),
  );
});
