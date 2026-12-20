// Messaging only: no cached HTML or app-shell assets.
self.addEventListener('notificationclick', event => {
 event.notification.close();
 const path=event.notification.data?.FCM_MSG?.data?.path || '/calendar';
 const target=new URL(path,self.location.origin);
 if(target.origin!==self.location.origin)return;
 event.waitUntil((async()=>{const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const client of windows){if(new URL(client.url).origin===target.origin){await client.navigate(target.href);return client.focus();}}return self.clients.openWindow(target.href);})());
});
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');
const params=new URL(self.location).searchParams;
const config=Object.fromEntries(['apiKey','projectId','appId','messagingSenderId'].map(k=>[k,params.get(k)]));
if(Object.values(config).every(Boolean)){firebase.initializeApp(config);firebase.messaging();}
