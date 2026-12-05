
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

  event.waitUntil(
    clients.openWindow("./index.html")
  );
});
