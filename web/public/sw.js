// Minimal service worker: lets the browser offer "Install app". Requests always go to the network, so new deployments show immediately.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
