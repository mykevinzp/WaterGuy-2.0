// Service worker: "Install app" support, plus Firebase push alerts when the app is closed.
// Requests always go to the network, so new deployments show immediately.
// Firebase config here is public client config (the browser needs it too), so it is safe to ship.
importScripts("https://www.gstatic.com/firebasejs/13.5.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyA4TJre3crs7l2ZRfvlI1k4qmBbPrdXA34",
  authDomain: "water-guy-2.firebaseapp.com",
  projectId: "water-guy-2",
  storageBucket: "water-guy-2.firebasestorage.app",
  messagingSenderId: "261593584231",
  appId: "1:261593584231:web:57b21d7aab88e45f9c3ac2",
});
// Messages with a "notification" payload are shown automatically in the background.
firebase.messaging();

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
