const {chromium}=require('playwright-core'),fs=require('fs')
const sites=Array.from(fs.readFileSync('hospital-jobs.md','utf8').matchAll(/\[(.*?)\]\((https:.*?)\)/g),([,name,url])=>({name,url}))
const boards={
 '서울대학교병원':['https://www.snuh.org/about/news/recruit/recruList.do?pageIndex=1','tr a[href*="recruView.do"]'],
 '서울특별시보라매병원':['https://www.brmh.org/job/list.do','tr a[href*="view.do"]']
}
async function readList(p,site){
 const board=boards[site.name]
 let last
 const urls=board?[site.url,board[0]]:[site.url]
 if(site.name==='서울대학교병원')urls.push('https://recruit.incruit.com/snuh/job/')
 for(const url of urls){
 try{
 const r=await p.goto(url,{waitUntil:'domcontentloaded',timeout:board?35000:25000})
 if(!r?.ok())throw Error('HTTP '+(r?.status()||0))
 const fallback=url!==site.url
 if(fallback)await p.locator(url===board[0]?board[1]:'li a[href*="snuh/job/"]').first().waitFor({state:'attached',timeout:7000})
 else await p.waitForTimeout(3500)
 const body=await p.locator('body').innerText({timeout:4000})
 if(board&&!fallback&&!/접수\s*(마감|중|기간)|채용공고가 없|모집/.test(body))throw Error('No listing')
 return {body,fallback,partial:urls.indexOf(url)===2}
 }catch(e){
 const code=e.message.match(/net::ERR_[A-Z_]+|HTTP \d+/)?.[0]
 last=code==='HTTP 403'?'접근 거부 (403)':code|| (e.name==='TimeoutError'?'조회 시간 초과':'목록 확인 필요')
 console.log(site.name,new URL(url).hostname,last)
 }
 }
 return {error:last}
}

async function scan(report){
 const b=await chromium.launch({channel:process.platform==='win32'?'msedge':undefined,headless:true})
 try{
 const q=[...sites]
 await Promise.all(Array.from({length:4},async()=>{
 while(q.length){
 const site=q.shift(),context=await b.newContext({locale:'ko-KR'}),p=await context.newPage()
 try{
 const {body,fallback,partial,error}=await readList(p,site)
 if(error){report({...site,status:error});continue}
 if(site.name===require('./society').name){report(await require('./society').collect(p,site));continue}
 if(require.main===module)console.log(site.name,body.replace(/\s+/g,' ').slice(0,170))
 const candidates=await p.evaluate(()=>{
 if(location.pathname.startsWith('/snuh/job/')&&location.hostname==='recruit.incruit.com'){
 return Array.from(document.querySelectorAll('li a[href]')).filter(a=>/^\/snuh\/job\/\d+/.test(a.pathname)).map(a=>({url:a.href,title:a.closest('li').innerText.replace(/\s+/g,' ').trim()}))
 }
 const out=new Map()
 for(const el of document.querySelectorAll('tr,li,a,article,div,span,p,td,h3,h4')){
 let t=el.innerText?.trim()
 if(!t||t.length>350||!/영양|채용|모집|공채/.test(t)||!el.offsetWidth)continue
 let row=el.closest('tr,article,li')||el.closest('a')||el.parentElement
 if(row.innerText.length>350)row=el
 const title=row.innerText.replace(/\s+/g,' ').trim()
 if(!/영양|채용|모집|공채/.test(title))continue
 const links=[el.closest('a'),...row.querySelectorAll('a')].filter(Boolean)
 let url=out.get(title)?.url
 for(const a of links.sort((x,y)=>y.innerText.trim().length-x.innerText.trim().length)){
 const amc=a.getAttribute('onclick')?.match(/fnDetail\(['"](\d+)['"],\s*['"](\d+)['"]/)
 if(location.hostname==='recruit.amc.seoul.kr'&&amc){
 url=new URL('view.do?seq='+amc[1]+'&scheduleno='+amc[2],location.href).href;break
 }
 if(a.protocol==='https:'&&a.href.split('#')[0]!==location.href.split('#')[0]&&a.innerText.trim()&&!/^(지원하기|입사지원|목록|바로지원)$/.test(a.innerText.trim())){url=a.href;break}
 if(a.href.includes('#/')&&a.href!==location.href){url=a.href;break}
 }
 out.set(title,{title,url:url||null})
 }
 return [...out.values()].filter(x=>![...out.keys()].some(y=>y!==x.title&&y.includes(x.title)))
 })
 const {rows,checked,skipped,samples}=await require('./clinical').clinicalOnly(p,candidates.filter(r=>!/(^|\s)마감(\s|$)/.test(r.title)),site.url)
 if(fallback)console.log(site.name,'공식 게시판',checked,skipped)
 report({...site,rows,checked,skipped,samples,...(fallback?{source:p.url()}:{}),status:rows.length?'후보 발견':partial?'인크루트 공고만 조회':fallback||/D-\d+\s*\[|모집|접수중|접수기간|채용 중인 공고가 없|채용공고\s*목록\s*접수마감|채용공고\s*D-\d+/.test(body)?'첫 화면 조회':'목록 확인 필요'})
 }catch(e){report({...site,status:e.name==='TimeoutError'?'조회 시간 초과':'조회 실패'});if(require.main===module)console.log(site.name,e.message.slice(0,80))}
 finally{await context.close()}
 }
 }))
 }finally{await b.close()}
}
module.exports={sites,scan}
if(require.main===module)scan(s=>{if(s.rows?.length)console.log(s.rows)})









