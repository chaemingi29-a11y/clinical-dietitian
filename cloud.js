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
 const sanbon=sites.find(s=>s.name==='원광대학교산본병원')
 if(sanbon)sanbon.url='https://www.wmcsb.co.kr/bbs/board.php?bo_table=recruit_02_01_01'
 const current=sites.map(s=>({...s,status:'조회 실패'}))
 if(process.argv[2]!=='send'){
 const blocked=previous.sites?.find(s=>s.url===sanbon?.url&&s.status==='접근 거부 (403)')
 if(sanbon&&blocked){
 const index=sites.indexOf(sanbon)
 current[index]={...sanbon,status:blocked.status}
 sites.splice(index,1)
 }
 await scan(s=>{
 if(s.rows)s.rows=s.rows.filter(active)
 if(s.status==='후보 발견'&&!s.rows.length)s.status='첫 화면 조회'
 current[current.findIndex(x=>x.url===s.url)]=s
 })
 require('./society').dedup(current)
 const time=Date.now()
 const runs=[...(previous.runs||[])]
 if(!runs.length&&previous.time)runs.push(summary(previous.sites,previous.time,'previous'))
 runs.unshift(summary(current,time,process.env.GITHUB_EVENT_NAME||'local'))
 const trial=fs.existsSync('device-trial.json')?JSON.parse(fs.readFileSync('device-trial.json')):null
 const deviceTrial=trial&&trial.expiresAt>time?trial:undefined
 if(process.env.CHECK_LISTING==='true'){
  const site=current.find(s=>s.name==='경희의료원')
  const row={title:'[테스트 2차 · 실제 모집 아님] 임상영양사 목록 및 알림 확인 (10분)',url:'https://recruit.incruit.com/khmc/job/2612030002',clinical:true,checkListing:true,expiresAt:time+600000}
  if(!site||!require('./clinical').matches(row.title)||!active(row))throw Error('Invalid check')
  ;(site.rows??=[]).push(row)
 }
 fs.writeFileSync(file,JSON.stringify({sites:current,time,seen:[...seen],runs:runs.slice(0,48),deviceTrial}))
 return
 }
 const feed=JSON.parse(fs.readFileSync(file))
 if(process.env.CHECK_LISTING==='true'){
  await require('./published')(feed)
  const only=feed.sites.map(s=>({...s,rows:(s.rows||[]).filter(r=>r.checkListing)}))
  if(only.flatMap(s=>s.rows).length!==1)throw Error('Expected exactly one test')
  const start=seen.size
  process.env.FCM_VALIDATE='false'
  await require('./fcm').deliver(only,seen,feed.time)
  if(seen.size!==start+1)throw Error('Check not accepted')
  console.log('One test listing accepted by FCM')
  fs.writeFileSync(file,JSON.stringify({...feed,seen:[...seen]}))
  return
 }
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

