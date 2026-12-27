// Keeps a copy of the game so that it opens without the internet. With the
// internet the newest files are used, so an update needs no action.
// The version is also in the addresses in index.html: raise both with every
// change, so that a browser never mixes old and new files.
const VERSION = 13;
const CACHE = `biobuzz-shot-${VERSION}`;
const FILES = [
  "./",
  "index.html",
  `style.css?v=${VERSION}`,
  `texts.js?v=${VERSION}`,
  `game.js?v=${VERSION}`,
  `art.js?v=${VERSION}`,
  `main.js?v=${VERSION}`,
  `install.js?v=${VERSION}`,
  "manifest.webmanifest",
  `icon.svg?v=${VERSION}`,
  "fonts/montserrat-regular.woff",
  "fonts/montserrat-black-italic.woff",
  "brand/36434.webp",
  "brand/bp.svg",
  "brand/cat.webp",
  "brand/lines-bottom.webp",
  "brand/lines-top.webp",
  "icons/icon-192.png",
  "icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => 
        cache.addAll(FILES.map((file) => new Request(file, { cache: "reload" })))
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("biobuzz-shot-") && key !== CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (
    request.method !== "GET" ||
    !request.url.startsWith(self.registration.scope)
  ) {
    return;
  }
  event.respondWith(
    // Ask the server whether the browser's own copy is still current.
    fetch(request.url, { cache: "no-cache" })
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(
            caches.open(CACHE).then((cache) => cache.put(request, copy))
          );
        }
        return response;
      })
      .catch(async () => {
        const saved = await caches.match(request, { ignoreSearch: true });
        return saved ?? Response.error();
      })
  );
});
