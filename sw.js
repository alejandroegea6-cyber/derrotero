// Derrotero 0.3 — guarda la app en el móvil para que abra aunque no haya cobertura.
// Los mapas todavía no se guardan para uso sin conexión (eso es la Fase 4).
// Nuevo en la 0.3: recibe archivos GPX, KML y KMZ desde «Compartir → Derrotero» (Android, app instalada).
var VERSION = "derrotero-0.3";
var COMPARTIDO = "derrotero-compartido";
var APP = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icono-192.png",
  "./icono-512.png",
  "https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.js",
  "https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.css"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(APP); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (claves) {
    return Promise.all(claves.filter(function (k) { return k !== VERSION && k !== COMPARTIDO; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// Compartir → Derrotero: Android envía el archivo aquí; se deja guardado y se abre la app con «?compartido=1»
function recibirCompartido(peticion) {
  return peticion.formData().then(function (datos) {
    var archivos = datos.getAll("archivos").filter(function (f) { return f && typeof f !== "string"; });
    return caches.open(COMPARTIDO).then(function (c) {
      return c.keys().then(function (viejas) { return Promise.all(viejas.map(function (k) { return c.delete(k); })); }).then(function () {
        return Promise.all(archivos.map(function (f, i) {
          return c.put("./compartido/" + i, new Response(f, { headers: { "X-Nombre": encodeURIComponent(f.name || "ruta"), "Content-Type": f.type || "application/octet-stream" } }));
        }));
      });
    });
  }).catch(function () {}).then(function () {
    return Response.redirect(new URL("./?compartido=1", self.registration.scope).href, 303);
  });
}

self.addEventListener("fetch", function (e) {
  var url = new URL(e.request.url);
  if (e.request.method === "POST" && url.origin === self.location.origin && /\/compartir$/.test(url.pathname)) {
    e.respondWith(recibirCompartido(e.request));
    return;
  }
  if (e.request.method !== "GET") return;

  // Teselas del IGN: siempre de internet (por ahora)
  if (url.hostname.endsWith("ign.es")) return;

  // La página: primero internet (para recibir mejoras), si no hay, la guardada
  if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request).then(function (r) {
      var copia = r.clone();
      caches.open(VERSION).then(function (c) { c.put("./index.html", copia); });
      return r;
    }).catch(function () { return caches.match("./index.html"); }));
    return;
  }

  // Resto (librería del mapa, letra, iconos): lo guardado primero
  e.respondWith(caches.match(e.request).then(function (guardado) {
    return guardado || fetch(e.request).then(function (r) {
      if (r.ok && (url.origin === self.location.origin || url.hostname.endsWith("jsdelivr.net") || url.hostname.endsWith("googleapis.com") || url.hostname.endsWith("gstatic.com"))) {
        var copia = r.clone();
        caches.open(VERSION).then(function (c) { c.put(e.request, copia); });
      }
      return r;
    });
  }));
});
