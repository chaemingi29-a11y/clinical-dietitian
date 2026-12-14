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
 fs.writeFileSync(file,JSON.stringify({sites:current,time:Date.now(),seen:[...seen]}))
 return
 }
 const feed=JSON.parse(fs.readFileSync(file))
 try{await deliver(feed.sites,process.env.IOS_PUSH,seen)}
 catch(e){console.error('Push failed. Check IOS_PUSH.',Number(e.statusCode)||0);process.exitCode=1}
 finally{fs.writeFileSync(file,JSON.stringify({...feed,seen:[...seen]}))}
}
if(require.main===module)main()
module.exports=deliver

