self.addEventListener('push',event=>{
 const {title,body,url,tag}=event.data.json()
 event.waitUntil(self.registration.showNotification(title,{body,tag,data:{url}}))
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 const url=new URL(event.notification.data.url,self.location.origin)
 event.waitUntil(clients.openWindow(url.protocol==='https:'?url.href:'/'))
})
