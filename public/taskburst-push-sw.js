// Messaging only: deliberately no fetch handler, offline cache, or app-shell interception.
self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = {title:'TaskBurst reminder'}; }
  event.waitUntil(self.registration.showNotification(data.title || 'TaskBurst reminder', {
    body: data.body || '', icon:'/TaskBurst.svg', badge:'/TaskBurst.svg',
    tag: data.tag, data: {path:data.path || '/calendar'}
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.path || '/calendar', self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({type:'window', includeUncontrolled:true});
    for (const client of windows) if (new URL(client.url).origin === target.origin) { await client.navigate(target.href); return client.focus(); }
    return self.clients.openWindow(target.href);
  })());
});
