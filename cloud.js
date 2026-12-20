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
 current[current.findIndex(x=>x.url===s.url)]=s
 },previous.sites)
 const time=Date.now()
 const periods=require('./week').merge(current,previous,time)
 require('./society').dedup(current)
 const demo={"title":"[테스트 · 실제 모집 아님] 임상영양사 상세 링크 확인 · 12월 21일","url":"https://recruit.incruit.com/khmc/job/2612030002#test-1221","clinical":true,"startDate":"2026-12-21","startTime":"00:00","deadline":"2026-12-21","endTime":"00:30","expiresAt":1797780600000}
 if(time>=demo.expiresAt-1800000&&time<demo.expiresAt){
  const target=current.find(s=>s.name==='경희의료원')
  if(target&&!target.rows?.some(r=>r.url===demo.url))(target.rows??=[]).push(demo)
 }
 const runs=[...(previous.runs||[])]
 if(!runs.length&&previous.time)runs.push(summary(previous.sites,previous.time,'previous'))
 runs.unshift(summary(current,time,process.env.GITHUB_EVENT_NAME||'local'))
 const trial=fs.existsSync('device-trial.json')?JSON.parse(fs.readFileSync('device-trial.json')):null
 const deviceTrial=trial&&trial.expiresAt>time?trial:undefined
 fs.writeFileSync(file,JSON.stringify({sites:current,time,...periods,seen:[...seen],runs:runs.slice(0,48),deviceTrial}))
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

