self.addEventListener('push',event=>{
 const {title,body,url,tag}=event.data.json()
 event.waitUntil(self.registration.showNotification(title,{body,tag,data:{url}}))
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 const home=self.registration.scope
 event.waitUntil((async()=>{
  const open=await clients.matchAll({type:'window',includeUncontrolled:true})
  const app=open.find(c=>c.url.startsWith(home))
  if(app){await app.focus();app.postMessage({type:'show-list'});return}
  await clients.openWindow(home)
 })())
})
