// ========================================
// Service Worker – Kardiale Amyloidose App
// Ermoeglicht Offline-Nutzung und PWA-Installation.
// ========================================

const CACHE_VERSION = 'ca-app-v1';
const APP_SHELL = [
    './',
    './index.html',
    './manifest.json',
    './icon.svg',
    './icon-maskable.svg'
];
const CDN_ASSETS = [
    'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.2/jspdf.umd.min.js'
];

// Installation: App-Shell und CDN-Ressourcen im Cache ablegen
self.addEventListener('install', function(event) {
    event.waitUntil(
        caches.open(CACHE_VERSION).then(function(cache) {
            // App-Shell zuerst cachen (muss erfolgreich sein)
            return cache.addAll(APP_SHELL).then(function() {
                // CDN-Ressourcen einzeln cachen (Fehler tolerieren)
                return Promise.allSettled(
                    CDN_ASSETS.map(function(url) {
                        return cache.add(url);
                    })
                );
            });
        }).then(function() {
            return self.skipWaiting();
        })
    );
});

// Aktivierung: Alte Caches entfernen, sofort Kontrolle uebernehmen
self.addEventListener('activate', function(event) {
    event.waitUntil(
        caches.keys().then(function(cacheNames) {
            return Promise.all(
                cacheNames
                    .filter(function(name) { return name !== CACHE_VERSION; })
                    .map(function(name) { return caches.delete(name); })
            );
        }).then(function() {
            return self.clients.claim();
        })
    );
});

// Fetch-Strategie: Cache-first, Netzwerk als Fallback
self.addEventListener('fetch', function(event) {
    var request = event.request;

    // Nur GET-Anfragen cachen
    if (request.method !== 'GET') return;

    // Navigation-Requests (HTML-Seiten) -> Network-first mit Cache-Fallback
    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request).then(function(networkResponse) {
                // Erfolgreiche Antwort im Cache aktualisieren
                if (networkResponse.ok) {
                    var responseClone = networkResponse.clone();
                    caches.open(CACHE_VERSION).then(function(cache) {
                        cache.put(request, responseClone);
                    });
                }
                return networkResponse;
            }).catch(function() {
                return caches.match(request).then(function(cached) {
                    return cached || caches.match('./index.html');
                });
            })
        );
        return;
    }

    // Alle anderen Ressourcen: Cache-first mit Netzwerk-Fallback
    event.respondWith(
        caches.match(request).then(function(cached) {
            if (cached) return cached;

            return fetch(request).then(function(networkResponse) {
                // Gueltige Antworten cachen
                if (networkResponse.ok) {
                    var responseClone = networkResponse.clone();
                    caches.open(CACHE_VERSION).then(function(cache) {
                        cache.put(request, responseClone);
                    });
                }
                return networkResponse;
            });
        })
    );
});
