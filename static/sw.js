"use strict";
const CACHE_NAME = "get-jacked-mf-shell-v17";
const APP_BASE = new URL("./", self.location.href);
const SHELL = ["./", "./style.css", "./pwa.css?v=17", "./app.js?v=17", "./manifest.webmanifest", "./icons/brand-wordmark.png", "./icons/icon-512.png", "./vendor/zxing-browser.min.js"].map(path => new URL(path, APP_BASE).href);

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(cached => cached || fetch(request).then(response => {
      if (response.ok && request.mode === "navigate" && url.pathname === new URL("./", self.location.href).pathname) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(new URL("./", self.location.href), copy));
      }
      return response;
    }))
  );
});
