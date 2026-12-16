const {createHash}=require('node:crypto')
const {initializeApp,cert,deleteApp}=require('firebase-admin/app')
const {getMessaging}=require('firebase-admin/messaging')
const active=require('./server')
async function sendJobs(sites,seen,send){
 let failed=0
 for(const {name,rows} of sites)for(const r of rows||[]){
  if(!r.clinical||r.simulation||!active(r))continue
  const id=createHash('sha256').update('fcm:'+name+r.title.replace(/D-\d+|D-Day|\s/g,'')).digest('hex')
  if(seen.has(id))continue
  const ttl=Math.min(86400000,r.expiresAt-Date.now())
  if(!(ttl>0))continue
  const data={kind:'clinical',name,title:r.title,url:r.url?.startsWith('https://')?r.url:'',expiresAt:String(r.expiresAt)}
  try{
   await send({topic:'clinical-dietitian-v1',data,android:{priority:'high',ttl}})
   seen.add(id)
  }catch{failed++}
 }
 if(failed)throw Error('FCM delivery failed')
}
async function deliver(sites,seen,secret){
 if(!secret)return
 const app=initializeApp({credential:cert(JSON.parse(secret))},'clinical')
 try{await sendJobs(sites,seen,msg=>getMessaging(app).send(msg))}
 finally{await deleteApp(app)}
}
module.exports={deliver,sendJobs}
