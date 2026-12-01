'use strict';
/* অফলাইন সাপোর্ট: অ্যাপের সব ফাইল প্রথমবারেই জমা রাখা হয়।
   যেকোনো ফাইল বদলালে নিচের VERSION বাড়ান, নইলে পুরনো কপিই দেখাবে। */
const VERSION = 'v4';
const PREFIX = 'myhisab-';
const CACHE = PREFIX + VERSION;
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'css/glass.css',
  'js/i18n.js',
  'js/store.js',
  'js/charts.js',
  'js/export.js',
  'js/app.js',
  'js/pwa.js',
  'fonts/hind-siliguri-bengali-400-normal.woff2',
  'fonts/hind-siliguri-bengali-500-normal.woff2',
  'fonts/hind-siliguri-bengali-600-normal.woff2',
  'fonts/hind-siliguri-bengali-700-normal.woff2',
  'fonts/hind-siliguri-latin-400-normal.woff2',
  'fonts/hind-siliguri-latin-500-normal.woff2',
  'fonts/hind-siliguri-latin-600-normal.woff2',
  'fonts/hind-siliguri-latin-700-normal.woff2',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache:'reload'})))));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
/* ব্যবহারকারী "আপডেট" চাপলে নতুন সংস্করণ চালু হয় */
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async cache => {
    const hit = await cache.match(req, {ignoreSearch:true});
    return hit || fetch(req);
  }));
});
