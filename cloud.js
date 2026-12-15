const fs=require('node:fs'),push=require('web-push'),crypto=require('node:crypto')
const {sites,scan}=require('./scan')
const active=require('./server')
const hash=x=>crypto.createHash('sha256').update(x).digest('hex')
async function deliver(current,secret,seen,send=(...a)=>push.sendNotification(...a)){
 if(!secret)return
 const {sub,privateKey,publicKey}=JSON.parse(Buffer.from(secret,'base64').toString())
 if(new URL(sub.endpoint).origin!=='https://web.push.apple.com')throw Error('Apple subscription required')
 const origin='https://'+process.env.GITHUB_REPOSITORY_OWNER+'.github.io'
 push.setVapidDetails(origin,publicKey,privateKey)
 async function once(tag,body,title,url){
 if(seen.has(tag))return
 await send(sub,JSON.stringify({tag,body,title,url}),{TTL:1800,timeout:12000})
 seen.add(tag)
 }
 await once(hash(publicKey),'아이폰 알림이 연결됐어요.','영양사 채용노트',origin+'/'+process.env.GITHUB_REPOSITORY.split('/')[1]+'/')
 for(const site of current)for(const r of site.rows||[]){
 if(!r.clinical||!active(r))continue
 await once(hash(site.name+r.title.replace(/D-\d+|D-Day|\s/g,'')),r.title,site.name,r.url||site.url)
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
 const history=previous.history||[{name:'경희의료원',title:'영양팀 임상영양사 계약직 신입직원 모집',url:'https://recruit.incruit.com/khmc/job/2612030002',label:'2026.12.09 마감 · 원문 확인'}]
 for(const s of current)for(const r of s.rows||[]){
 const url=r.url||s.url
 const id=hash(s.name+r.title.replace(/D-\d+|D-Day|\s/g,''))
 let item=history.find(x=>x.id===id)
 if(!item){item={id,name:s.name,title:r.title,url};history.unshift(item)}
 item.last=time
 }
 fs.writeFileSync(file,JSON.stringify({sites:current,time,seen:[...seen],runs:runs.slice(0,48),history:history.slice(0,60)}))
 return
 }
 const feed=JSON.parse(fs.readFileSync(file))
 try{await deliver(feed.sites,process.env.IOS_PUSH,seen)}
 catch(e){console.error('Push failed. Check IOS_PUSH.',Number(e.statusCode)||0);process.exitCode=1}
 finally{fs.writeFileSync(file,JSON.stringify({...feed,seen:[...seen]}))}
}
function summary(sites,time,event){
 const sum=f=>sites.reduce((n,s)=>n+f(s),0)
 return {time,event,read:sum(s=>Number(['첫 화면 조회','후보 발견'].includes(s.status))),checked:sum(s=>s.checked||0),skipped:sum(s=>s.skipped||0),matches:sum(s=>s.rows?.length||0)}
}
if(require.main===module)main()
module.exports=deliver

