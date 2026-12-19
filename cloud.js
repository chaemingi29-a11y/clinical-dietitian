const fs=require('node:fs'),push=require('web-push'),crypto=require('node:crypto')
const {sites,scan}=require('./scan')
const active=require('./server')
const hash=x=>crypto.createHash('sha256').update(x).digest('hex')
async function deliver(current,secret,seen,send=(...a)=>push.sendNotification(...a)){
 if(!secret)return
 const {sub,privateKey,publicKey}=JSON.parse(Buffer.from(secret,'base64').toString())
 const endpoint=new URL(sub.endpoint)
 const android=endpoint.origin==='https://fcm.googleapis.com'
 if(endpoint.username||endpoint.password||(!android&&endpoint.origin!=='https://web.push.apple.com'))throw Error('Unsupported subscription')
 const origin='https://'+process.env.GITHUB_REPOSITORY_OWNER+'.github.io'
 push.setVapidDetails(origin,publicKey,privateKey)
 async function once(tag,body,title,url){
 if(seen.has(tag))return
 await send(sub,JSON.stringify({tag,body,title,url}),{TTL:1800,timeout:12000})
 seen.add(tag)
 }
 await once(hash(publicKey),(android?'안드로이드':'아이폰')+' 서버 알림이 연결됐어요.','영양사 채용노트',origin+'/'+process.env.GITHUB_REPOSITORY.split('/')[1]+'/')
 for(const site of current)for(const r of site.rows||[]){
 if(!r.clinical||!active(r))continue
 await once(hash((android?publicKey:'')+site.name+r.title.replace(/D-\d+|D-Day|\s/g,'')),r.title,site.name,r.url||origin+'/'+process.env.GITHUB_REPOSITORY.split('/')[1]+'/')
 }
}
async function main(){
 const file='feed.json'
 const previous=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):{}
 const seen=new Set(previous.seen||[])
 const current=sites.map(s=>({...s,status:'조회 실패'}))
 if(process.argv[2]!=='send'){
 await scan(s=>{
 s.lastAttempt=Date.now()
 console.log(s.name,s.status,'listed',s.listed??'-','checked',s.checked??'-','skipped',s.skipped??'-')
 if(s.rows)s.rows=s.rows.filter(active)
 if(s.status==='후보 발견'&&!s.rows.length)s.status='첫 화면 조회'
 current[current.findIndex(x=>x.url===s.url)]=s
 })
 require('./society').dedup(current)
 const time=Date.now()
 const target=current.find(s=>s.name==='경희의료원')
 for(const [title,when] of [['[테스트 · 실제 모집 아님] 임상영양사 알림 확인 4차 · 12월 19일','23:10'],['[테스트 · 실제 모집 아님] 임상영양사 알림 확인 5차 · 12월 19일','23:20']]){
 const prior=previous.sites?.find(s=>s.name==='경희의료원')?.rows?.find(r=>r.title===title)
 const start=Date.parse('2026-12-19T'+when+':00+09:00')
 const launch=process.env.GITHUB_EVENT_NAME==='workflow_dispatch'&&time>=start&&time<start+600000
 if(target&&(prior?prior.expiresAt>time:launch)){
  target.rows??=[]
  target.rows.push(prior||{title,clinical:true,expiresAt:time+600000})
 }
 }
 const runs=[...(previous.runs||[])]
 if(!runs.length&&previous.time)runs.push(summary(previous.sites,previous.time,'previous'))
 runs.unshift(summary(current,time,process.env.GITHUB_EVENT_NAME||'local'))
 const trial=fs.existsSync('device-trial.json')?JSON.parse(fs.readFileSync('device-trial.json')):null
 const deviceTrial=trial&&trial.expiresAt>time?trial:undefined
 fs.writeFileSync(file,JSON.stringify({sites:current,time,seen:[...seen],runs:runs.slice(0,48),deviceTrial}))
 return
 }
 const feed=JSON.parse(fs.readFileSync(file))
 if(process.env.GITHUB_ACTIONS&&process.env.FCM_VALIDATE!=='true'&&feed.sites.some(s=>s.rows?.length)){
  await require('./published')(feed)
 }
 try{await require('./fcm').deliver(feed.sites,seen,feed.time)}
 catch(e){console.error('FCM delivery failed.',String(e.code||'send-failed').slice(0,64));process.exitCode=1}
 if(process.env.FCM_VALIDATE==='true')return
 for(const key of ['ANDROID_PUSH','IOS_PUSH']){
  try{await deliver(feed.sites,process.env[key],seen)}
  catch(e){console.error('Push failed. Check '+key,Number(e.statusCode)||0);process.exitCode=1}
 }
 fs.writeFileSync(file,JSON.stringify({...feed,seen:[...seen]}))
}
function summary(sites,time,event){
 const sum=f=>sites.reduce((n,s)=>n+f(s),0)
 return {time,event,read:sum(s=>Number(['첫 화면 조회','후보 발견'].includes(s.status))),checked:sum(s=>s.checked||0),skipped:sum(s=>s.skipped||0),matches:sum(s=>s.rows?.length||0)}
}
if(require.main===module)main()
module.exports=deliver

