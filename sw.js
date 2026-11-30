importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyAhrtcVaEZ7oU-p4Ihzl0APX2ccXKi4jBU",
  authDomain: "centre-de-formation-le-pe.firebaseapp.com",
  projectId: "centre-de-formation-le-pe",
  storageBucket: "centre-de-formation-le-pe.firebasestorage.app",
  messagingSenderId: "11834103838",
  appId: "1:11834103838:web:b82c994e78486cd313760f"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const notificationTitle =
    payload.notification?.title ||
    payload.data?.title ||
    "Centre de Formation Le Pédagogue";

  const notificationOptions = {
    body:
      payload.notification?.body ||
      payload.data?.message ||
      "Un nouveau contenu est disponible.",
    icon: "./icon-192.png",
    badge: "./icon-192.png",
    tag: payload.data?.notificationId || "cflp-push",
    renotify: true,
    data: {
      url: payload.data?.url || "./index.html"
    }
  };

  return self.registration.showNotification(
    notificationTitle,
    notificationOptions
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || "./index.html";

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
