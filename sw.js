// オフラインでもアプリを開けるようにするための仕組み（Service Worker）。
// 方針：いつもまずネットから最新を取りに行き、取れなかったときだけ保存しておいたものを使う。
// こうすると、更新したのに古い画面が出続ける、ということが起きにくい。
// （スプレッドシートなど、他のサイトへの通信には手を出さない）

const CACHE = 'typing-practice-v3';
const SHELL = [
  './',
  'index.html',
  'css/style.css',
  'js/app.js',
  'js/announcer.js',
  'js/config.js',
  'js/debug.js',
  'js/judge.js',
  'js/questions.js',
  'js/sound.js',
  'js/streak.js',
  'js/bgm.js',
  'data/questions.csv',
  'assets/bgm.mp3',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  // cache: 'no-cache' … ブラウザに残っている古いファイルを使わず、必ずサーバーに最新を確かめる
  // （新旧のファイルが混ざって動かなくなるのを防ぐ）
  const fresh = req.mode === 'navigate'
    ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
    : fetch(req, { cache: 'no-cache' });

  event.respondWith(
    fresh
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })),
  );
});
