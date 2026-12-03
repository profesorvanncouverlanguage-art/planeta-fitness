/* Service worker de FCM. Con firebaseConfig vacía no hace nada útil;
   cuando Santiago entregue las claves, copia los mismos campos aquí. */
/* eslint-disable no-undef */
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyB6QMs51oWQdWUbHadSysQ3PGNpO6-ks8k",
  authDomain: "planeta-fitness-ibague.firebaseapp.com",
  projectId: "planeta-fitness-ibague",
  storageBucket: "planeta-fitness-ibague.firebasestorage.app",
  messagingSenderId: "113178735083",
  appId: "1:113178735083:web:eb492d64e1aab5e451a9ae"
});

try {
  const messaging = firebase.messaging();
  messaging.onBackgroundMessage((payload) => {
    const title = (payload.notification && payload.notification.title) || "Planeta Fitness";
    const body = (payload.notification && payload.notification.body) || "Hoy te toca entrenar.";
    return self.registration.showNotification(title, {
      body,
      icon: "img/logo.webp",
      badge: "img/logo.webp",
      data: payload.data || {}
    });
  });
} catch (e) {
  /* Sin config válida el SW queda inerte. */
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = "https://profesorvanncouverlanguage-art.github.io/planeta-fitness/landing/#rutina";
  event.waitUntil(clients.openWindow(url));
});
