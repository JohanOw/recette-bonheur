// Service worker: receives the push and opens the app on tap
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (_) {
    data = { title: "Recipe for Happiness", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Recipe for Happiness";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "Your happiness lesson is waiting.",
      icon: "icon-192.png",
      data: { url: data.url || "./" }
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data.url, self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("navigate" in c) { return c.navigate(url).then((w) => w && w.focus()); }
      }
      return self.clients.openWindow(url);
    })
  );
});
