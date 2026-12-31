'use strict';
/* Alarm Test service worker (KaiOS 3/4).
   Receives the "alarm" system message, tries to open/focus the app
   window at index.html?alarm=1 (which starts the tone + vibration),
   and shows a persistent notification as a fallback interrupt. */

var CACHE = 'alarm-test-v1';
var SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-56.png',
  './icons/icon-112.png',
  './icons/icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) { return c.addAll(SHELL); })
      .then(function () { return self.skipWaiting(); })
      .catch(function () { /* offline cache is best-effort */ })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', function (e) {
  e.respondWith(
    caches.match(e.request).then(function (hit) {
      return hit || fetch(e.request);
    })
  );
});

function handleAlarm(data) {
  var url = new URL('index.html?alarm=1', self.registration.scope).href;
  var tasks = [];

  // 1. Tell any already-open window to start ringing.
  tasks.push(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then(function (wins) {
        wins.forEach(function (w) { w.postMessage({ type: 'alarm', data: data }); });
        return wins;
      })
      .catch(function () { return []; })
  );

  // 2. Try to open the app window (KaiOS 3+ uses Clients.openWindow;
  //    openApp was removed). This is the step that may or may not be
  //    allowed to interrupt a sleeping/closed phone — that's the test.
  tasks.push(
    Promise.resolve()
      .then(function () {
        if (self.clients.openWindow) return self.clients.openWindow(url);
      })
      .catch(function () { /* fall through to notification */ })
  );

  // 3. Persistent notification as fallback / additional interrupt.
  tasks.push(
    Promise.resolve()
      .then(function () {
        return self.registration.showNotification('ALARM!', {
          body: 'Alarm Test fired. Open to stop.',
          icon: 'icons/icon-112.png',
          tag: 'alarm-test',
          requireInteraction: true,
          vibrate: [500, 200, 500, 200, 500],
          data: { url: url }
        });
      })
      .catch(function () { /* notification permission may be denied */ })
  );

  return Promise.all(tasks);
}

/* KaiOS system message delivery: ServiceWorkerGlobalScope.onsystemmessage.
   event.name is the message type; event.data.json() wraps the payload. */
self.onsystemmessage = function (e) {
  if (!e || e.name !== 'alarm') return;
  var data = null;
  try { data = e.data && e.data.json ? e.data.json() : null; } catch (err) {}
  if (e.waitUntil) e.waitUntil(handleAlarm(data));
  else handleAlarm(data);
};

/* Some builds may also expose it as a regular event. */
self.addEventListener('systemmessage', function (e) {
  if (e && e.name === 'alarm') {
    var data = null;
    try { data = e.data && e.data.json ? e.data.json() : null; } catch (err) {}
    if (e.waitUntil) e.waitUntil(handleAlarm(data));
  }
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) ||
            new URL('index.html?alarm=1', self.registration.scope).href;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then(function (wins) {
        for (var i = 0; i < wins.length; i++) {
          if (wins[i].focus) {
            wins[i].postMessage({ type: 'alarm' });
            return wins[i].focus();
          }
        }
        if (self.clients.openWindow) return self.clients.openWindow(url);
      })
      .catch(function () {})
  );
});
