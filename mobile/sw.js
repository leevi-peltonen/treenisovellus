// Ostoslistan service worker (#104). Build (vite.mobile.config.ts) korvaa tiedostolistan ja
// version. Kaikki haetaan ensin välimuistista, jotta sovellus aukeaa kaupassa ilman nettiä;
// uusi versio asentuu taustalla ja otetaan käyttöön seuraavalla avauksella.
const ASSETS = self.__ASSETS__;
const CACHE = "ostoslista-" + self.__VERSION__;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("ostoslista-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  // Sivun avaus (myös ?-parametreilla) palvelee aina tallennetun index.html:n. ignoreVary:
  // moduuliskriptin pyynnössä on Origin-otsake, jota asennusvaiheen pyynnössä ei ollut.
  const navigate = req.mode === "navigate";
  event.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(navigate ? "./" : req, { ignoreSearch: navigate, ignoreVary: true }).then((hit) => hit || fetch(req)),
    ),
  );
});
