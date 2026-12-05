
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "METE_API_KEY_OU",
  authDomain: "centre-de-formation-le-pe.firebaseapp.com",
  projectId: "centre-de-formation-le-pe",
  storageBucket: "centre-de-formation-le-pe.appspot.com",
  messagingSenderId: "METE_SENDER_ID_OU",
  appId: "METE_APP_ID_OU"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title =
    payload.notification?.title ||
    payload.data?.title ||
    "Notification CUFOPLA";

  const options = {
    body:
      payload.notification?.body ||
      payload.data?.message ||
      "Vous avez reçu une nouvelle notification.",
    icon: "./icon-192.png",
    badge: "./icon-192.png",
    data: payload.data || {},
    tag: payload.data?.notificationId || "cufopla-notification"
  };

  self.registration.showNotification(title, options);
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const page = event.notification.data?.page || "";
  const targetUrl = page
    ? `./index.html#${encodeURIComponent(page)}`
    : "./index.html";

  event.waitUntil(
    clients.matchAll({
      type: "window",
      includeUncontrolled: true
    }).then((windowClients) => {
      for (const client of windowClients) {
        if ("focus" in client) {
          return client.focus();
        }
      }

      return clients.openWindow(targetUrl);
    })
  );
});
