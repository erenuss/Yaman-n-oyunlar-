"use strict";

self.addEventListener("push",event=>{
  event.waitUntil(self.registration.showNotification("Gök Kuş · Uçuş daveti",{
    body:"Bir arkadaşın seni uçuş odasına davet etti. Davetlerini görmek için dokun.",
    tag:"gok-kus-invite",
  }));
});
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  event.waitUntil(self.clients.openWindow(new URL("/?invites=1",self.location.origin).href));
});
