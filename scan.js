const {chromium}=require('playwright-core'),fs=require('fs')
const sites=Array.from(fs.readFileSync('hospital-jobs.md','utf8').matchAll(/\[(.*?)\]\((https:.*?)\)/g),([,name,url])=>({name,url}))
async function scan(report){
 const b=await chromium.launch({channel:process.platform==='win32'?'msedge':undefined,headless:true})
 try{
 const q=[...sites]
 await Promise.all(Array.from({length:4},async()=>{
 while(q.length){
 const site=q.shift(),context=await b.newContext({locale:'ko-KR'}),p=await context.newPage()
 try{
 const response=await p.goto(site.url,{waitUntil:'domcontentloaded',timeout:25000})
 if(response && !response.ok()){report({...site,status:response.status()===403?'접근 거부 (403)':'HTTP '+response.status()});continue}
 await p.waitForTimeout(3500)
 const body=await p.locator('body').innerText({timeout:4000})
 if(require.main===module)console.log(site.name,body.replace(/\s+/g,' ').slice(0,170))
 const candidates=await p.evaluate(()=>{
 const out=new Map()
 for(const el of document.querySelectorAll('tr,li,a,article,div,span,p,td,h3,h4')){
 let t=el.innerText?.trim()
 if(!t||t.length>350||!/영양|채용|모집|공채/.test(t)||!el.offsetWidth)continue
 let row=el.closest('tr,article,li')||el.closest('a')||el.parentElement
 if(row.innerText.length>350)row=el
 const title=row.innerText.replace(/\s+/g,' ').trim()
 if(!/영양|채용|모집|공채/.test(title))continue
 const a=el.closest('a[href]')||row.querySelector('a[href]')
 out.set(title,{title,url:a?.protocol==='https:'?a.href:null,clinical:/임상\s*영양\s*사/.test(title)})
 }
 return [...out.values()].filter(x=>![...out.keys()].some(y=>y!==x.title&&y.includes(x.title)))
 })
 const {rows,checked,skipped}=await require('./clinical').clinicalOnly(p,candidates.filter(r=>!/(^|\s)마감(\s|$)/.test(r.title)))
 report({...site,rows,checked,skipped,status:rows.length?'후보 발견':/D-\d+\s*\[|모집|접수중|접수기간|채용 중인 공고가 없|채용공고\s*목록\s*접수마감|채용공고\s*D-\d+/.test(body)?'첫 화면 조회':'목록 확인 필요'})
 }catch(e){report({...site,status:e.name==='TimeoutError'?'조회 시간 초과':'조회 실패'});if(require.main===module)console.log(site.name,e.message.slice(0,80))}
 finally{await context.close()}
 }
 }))
 }finally{await b.close()}
}
module.exports={sites,scan}
if(require.main===module)scan(s=>{if(s.rows?.length)console.log(s.rows)})






