const {createHash}=require('node:crypto')
const {initializeApp,applicationDefault,deleteApp}=require('firebase-admin/app')
const {getMessaging}=require('firebase-admin/messaging')
const active=require('./server')
async function sendJobs(sites,seen,send,published){
 let failed=0
 for(const {name,rows} of sites)for(const r of rows||[]){
  if(!r.clinical||r.simulation||!active(r))continue
  const key=r.url?.startsWith('https://')?'url:'+r.url:r.title.replace(/D-\d+|D-Day|\s/g,'')
  const id=createHash('sha256').update('fcm:'+name+key).digest('hex')
  if(seen.has(id))continue
  const ttl=Math.min(86400000,(r.expiresAt??Infinity)-Date.now())
  if(!(ttl>0))continue
  const data={kind:'clinical',name,title:r.title,url:r.url?.startsWith('https://')?r.url:'',expiresAt:String(r.expiresAt??Number.MAX_SAFE_INTEGER)}
  if(published)data.published=String(published)
  for(const field of ['deadline','startDate','startTime','endTime','open'])if(r[field])data[field]=String(r[field])
  try{
   await send({topic:'clinical-dietitian-v1',data,android:{priority:'high',ttl}})
   seen.add(id)
  }catch{failed++}
 }
 if(failed)throw Error('FCM delivery failed')
}
async function deliver(sites,seen,published){
 if(!process.env.GOOGLE_APPLICATION_CREDENTIALS){
  if(process.env.GITHUB_ACTIONS)throw Error('Missing Google authentication')
  return
 }
 const app=initializeApp({projectId:'clinical-jobnote',credential:applicationDefault()},'clinical')
 try{
  const fcm=getMessaging(app)
  if(process.env.FCM_VALIDATE==='true'){
   await fcm.send({topic:'clinical-dietitian-v1',data:{kind:'validation'}},true)
   console.log('FCM dry run accepted')
   return
  }
  await sendJobs(sites,seen,msg=>fcm.send(msg),published)
 }
 finally{await deleteApp(app)}
}
module.exports={deliver,sendJobs}
