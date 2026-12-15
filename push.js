const fs=require('fs'),push=require('web-push'),crypto=require('crypto')
function create(dir,origin,send=(...args)=>push.sendNotification(...args)){
 fs.mkdirSync(dir,{recursive:true})
 const path=dir+'/device.json'
 const db=fs.existsSync(path)?JSON.parse(fs.readFileSync(path)):{...push.generateVAPIDKeys(),seen:[]}
 function save(){fs.writeFileSync(path+'.tmp',JSON.stringify(db),{mode:0o600});fs.renameSync(path+'.tmp',path)}
 save()
 push.setVapidDetails(origin,db.publicKey,db.privateKey)
 async function subscribe(sub){
 const u=new URL(sub.endpoint)
 if(u.origin!=='https://web.push.apple.com'||u.username||u.password||!sub.keys?.auth||!sub.keys.p256dh)throw Error('subscription')
 await send(sub,JSON.stringify({title:'영양사 채용노트',body:'임상영양사 알림이 연결됐어요.',url:origin}),{timeout:10000,TTL:300})
 db.sub=sub;save()
 }
 async function notify(sites){
 if(!db.sub)return
 for(const s of sites)for(const row of s.rows||[]){
 if(!row.clinical)continue
 const key=crypto.createHash('sha256').update(s.name+row.title.replace(/D-\d+|D-Day|\s/g,'')).digest('hex')
 if(db.seen.includes(key))continue
 try{
 await send(db.sub,JSON.stringify({title:s.name,body:row.title,url:row.url||origin,tag:key}),{TTL:1800,timeout:10000})
 db.seen.push(key);save()
 }catch(e){
 if([404,410].includes(e.statusCode)){delete db.sub;save();return}
 console.warn('Push failed',e.statusCode)
 }
 }
 }
 return {subscribe,notify,publicKey:db.publicKey}
}
module.exports=create
