/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/10.13.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging-compat.js');

const firebaseConfig = {
  apiKey: 'AIzaSyBK7pyvd2M7HZH-hrUAVFiw9FaYiFuY2kw',
  authDomain: 'pill-lens-a2339.firebaseapp.com',
  projectId: 'pill-lens-a2339',
  storageBucket: 'pill-lens-a2339.firebasestorage.app',
  messagingSenderId: '678468476463',
  appId: '1:678468476463:web:2008fe5514c3e92806f0da',
};

firebase.initializeApp(firebaseConfig);
const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload?.notification?.title || payload?.data?.title || 'PillLens';
  const options = {
    body: payload?.notification?.body || payload?.data?.body || 'Medication alert',
    icon: '/favicon.ico',
    badge: '/favicon.ico',
    data: { url: '/' },
  };
  self.registration.showNotification(title, options);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow('/');
    })
  );
});