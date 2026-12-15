const {scan,sites}=require('./scan'),fs=require('fs')
let state=fs.existsSync('results.json')?JSON.parse(fs.readFileSync('results.json')):{sites}
let busy=false
function active({title}){
 if(/마감완료|접수\s*종료|(^|\s)마감(\s|$)|D\+\d|종료된/.test(title)||(/조리|영양원|배식|취사/.test(title)&&!/영양\s*사/.test(title)))return false
 const dates=title.match(/20\d\d[.\/-]\d\d[.\/-]\d\d/g)
 return !dates||dates.length<2||dates.at(-1).replace(/\D/g,'')>=new Date(Date.now()+32400000).toISOString().slice(0,10).replaceAll('-','')
}
async function run(){
 if(busy)return
 busy=true
 try{
 await scan(s=>{
 if(s.rows)s.rows=s.rows.filter(active)
 if(s.status==='후보 발견'&&!s.rows.length)s.status='첫 화면 조회'
 state.sites[sites.indexOf(sites.find(x=>x.url===s.url))]={...s,time:Date.now()}
 })
 require('./society').dedup(state.sites)
 state.time=Date.now()
 delete state.error
 fs.writeFileSync('results.json',JSON.stringify(state,null,2))
 await phone?.notify(state.sites)
 }catch(e){console.error(e);state.error='수집 오류 · Edge 및 실행 창 확인'}finally{busy=false}
}
const origin=process.env.PUBLIC_ORIGIN
const port=Number(process.env.PORT||3177)
const local='http://127.0.0.1:'+port
if(origin&&(!origin.startsWith('https://')||new URL(origin).origin!==origin||!(process.env.PAIR_CODE?.length>=20)))throw Error('Check PUBLIC_ORIGIN and PAIR_CODE')
const phone=origin?require('./push')(process.env.DATA_DIR||'private',origin):null
const assets={'/':'text/html','/manifest.webmanifest':'application/manifest+json','/sw.js':'text/javascript','/icon.svg':'image/svg+xml'}
if(require.main===module)require('http').createServer(async(req,res)=>{
 function end(code,msg=''){res.statusCode=code;res.end(msg)}
 if(req.headers.host!==new URL(origin||local).host)return end(403)
 res.setHeader('Cache-Control','no-store')
 if(Object.hasOwn(assets,req.url)){
 res.setHeader('Content-Type',assets[req.url]+'; charset=utf-8')
 return res.end(fs.readFileSync(req.url==='/'?'index.html':req.url.slice(1)))
 }
 if(req.method==='POST'){
 if(req.headers.origin!==(origin||local))return end(403)
 if(req.url==='/subscribe'&&phone){
 if(req.headers.authorization!=='Bearer '+process.env.PAIR_CODE)return end(403)
 try{
 let raw=''
 for await(const part of req){raw+=part;if(raw.length>4096)return end(413)}
 await phone.subscribe(JSON.parse(raw))
 return end(204)
 }catch{return end(400)}
 }
 if(req.url==='/refresh'&&!phone)run()
 else return end(403)
 }
 if(!['/data','/refresh'].includes(req.url))return end(404)
 res.setHeader('Content-Type','application/json')
 res.end(JSON.stringify({...state,busy,key:phone?.publicKey}))
}).listen(port,origin?'0.0.0.0':'127.0.0.1',()=>{console.log(origin||local);run();setInterval(run,1800000)})
module.exports=active

