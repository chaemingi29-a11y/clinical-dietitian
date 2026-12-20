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
 const snuh='https://recruit.snuh.org/joining/recruit/list.do'
 if(site.name==='서울대학교병원')urls.splice(0,2,board[0],snuh,site.url,'https://recruit.incruit.com/snuh/job/')
 const cha=site.url.includes('recruit.chamc.co.kr'), society=site.name===require('./society').name
 if(cha||society||(!board&&site.url.includes('.recruiter.co.kr/')))urls.push(site.url)
 for(const url of urls){
 try{
 const r=await p.goto(url,{waitUntil:'domcontentloaded',timeout:society?45000:25000})
 if(!r?.ok())throw Error('HTTP '+(r?.status()||0))
 const fallback=url!==site.url
 if(cha)await p.locator('tbody tr[data-ng-repeat*="recruitAnnouncementList"] td:nth-child(2)').first().waitFor({timeout:18000})
 else if(society)await p.locator('a[href*="Mode=view"][href*="boardID=www15"]').first().waitFor({state:'attached',timeout:20000})
 else if(fallback)await p.locator(url===board[0]?board[1]:url===snuh?'tr a[href*="viewPage"]':'li a[href*="snuh/job/"]').first().waitFor({state:'attached',timeout:7000})
 else await p.waitForTimeout(3500)
 const body=await p.locator('body').innerText({timeout:4000})
 if(board&&!fallback&&!/접수\s*(마감|중|기간)|채용공고가 없|모집/.test(body))throw Error('No listing')
 return {body,fallback,partial:url.includes('incruit.com/snuh'),cha}
 }catch(e){
 const code=e.message.match(/net::ERR_[A-Z_]+|HTTP \d+/)?.[0]
 last=code==='HTTP 403'?'접근 거부 (403)':code|| (e.name==='TimeoutError'?'조회 시간 초과':'목록 확인 필요')
 console.log(site.name,new URL(url).hostname,last)
 if(!board&&/^HTTP 4/.test(code||''))break
 }
 }
 return {error:last}
}

async function scan(report,previous=[]){
 const b=await chromium.launch({channel:process.platform==='win32'?'msedge':undefined,headless:true})
 try{
 const q=[...sites],results=[]
 const collect=s=>results.push(s)
 await Promise.all(Array.from({length:4},async()=>{
 while(q.length){
 const site=q.shift(),context=await b.newContext({locale:'ko-KR'}),p=await context.newPage()
 try{
 const {body,fallback,partial,error,cha}=await readList(p,site)
 if(error){collect({...site,status:error});continue}
 if(site.name===require('./society').name){collect(await require('./society').collect(p,site));continue}
 if(require.main===module)console.log(site.name,body.replace(/\s+/g,' ').slice(0,170))
 const candidates=await p.evaluate(()=>{
 if(location.hostname.endsWith('.recruiter.co.kr')&&document.querySelector('li a[data-jobnoticesn]')){
 return [...document.querySelectorAll('li a[data-jobnoticesn]')].map(a=>({label:a.innerText.trim(),title:a.closest('li').innerText.replace(/\s+/g,' ').trim(),url:a.href}))
 }
 if(location.hostname==='www.paik.ac.kr')return [...document.querySelectorAll('tr a[href^="javascript:view("]')].map(a=>{
 const id=a.getAttribute('href').match(/view\('(\d+)'\)/)?.[1]
 return {label:a.innerText.trim(),title:a.closest('tr').innerText.replace(/\s+/g,' ').trim(),url:id?new URL('view.do?menuNo=2400004&jobId='+id,location.href).href:null}
 })
 if(location.hostname==='www.cmc.or.kr')return [...document.querySelectorAll('a strong.reduce')].map(el=>({title:el.closest('a').innerText.replace(/\s+/g,' ').trim(),label:el.innerText.trim()}))
 if(location.hostname==='www.bohun.or.kr')return [...document.querySelectorAll('a.nttInfoBtn[data-id]')].filter(a=>/^\d+$/.test(a.dataset.id)).map(a=>({
 label:a.innerText.trim(),title:a.closest('tr').innerText.replace(/\s+/g,' ').trim(),
 url:new URL('selectNttInfo.do?mi=32253&bbsId=1158&bbsSysId=seoul&nttSn='+a.dataset.id,location.href).href
 }))
 if(location.hostname==='recruit.chamc.co.kr')return [...document.querySelectorAll('tbody tr[data-ng-repeat*="recruitAnnouncementList"]')].map(tr=>({title:tr.innerText.replace(/\s+/g,' ').trim(),label:tr.cells[1].innerText.trim()}))
 if(location.hostname==='recruit.snuh.org'&&location.pathname.endsWith('/list.do'))return [...document.querySelectorAll('tr a[href*="viewPage"]')].map(a=>{
 const m=a.href.match(/viewPage\('(\d+)','(\w+)'/)
 return {label:a.innerText.trim(),title:a.closest('tr').innerText.replace(/\s+/g,' '),url:m?new URL('view.do?notice_type='+m[2]+'&recruit_id='+m[1],location.href).href:null}
 })
 if(location.pathname.startsWith('/snuh/job/')&&location.hostname==='recruit.incruit.com'){
 return Array.from(document.querySelectorAll('li a[href]')).filter(a=>/^\/snuh\/job\/\d+/.test(a.pathname)).map(a=>({label:a.innerText.trim(),url:a.href,title:a.closest('li').innerText.replace(/\s+/g,' ').trim()}))
 }
 const out=new Map()
 for(const el of document.querySelectorAll('tr,li,a,article,div,span,p,td,h3,h4')){
 let t=el.innerText?.trim()
 if(!t||t.length>350||!/영양|채용|모집|공채/.test(t.replace(/\s/g,''))||!el.offsetWidth)continue
 let row=el.closest('tr,article,li')||el.closest('a')||el.parentElement
 if(row.innerText.length>350)row=el
 const title=row.innerText.replace(/\s+/g,' ').trim()
 if(!/영양|채용|모집|공채/.test(title.replace(/\s/g,'')))continue
 const links=[el.closest('a'),...row.querySelectorAll('a')].filter(Boolean)
 let url
 for(const a of links.sort((x,y)=>y.innerText.trim().length-x.innerText.trim().length)){
 const amc=a.getAttribute('onclick')?.match(/fnDetail\(['"](\d+)['"],\s*['"](\d+)['"]/)
 if(location.hostname==='recruit.amc.seoul.kr'&&amc){
 url=new URL('view.do?seq='+amc[1]+'&scheduleno='+amc[2],location.href).href;break
 }
 if(a.protocol==='https:'&&a.href.split('#')[0]!==location.href.split('#')[0]&&a.innerText.trim()&&!/^(지원하기|입사지원|목록|바로지원)$/.test(a.innerText.trim())){url=a.href;break}
 if(a.href.includes('#/')&&a.href!==location.href){url=a.href;break}
 }
 const label=links.find(a=>a.href===url)?.innerText.trim()
 out.set(url||title,{title,label:label||title,url:url||null})
 }
 return [...out.values()].filter(x=>x.url||![...out.values()].some(y=>y!==x&&y.title.includes(x.title)))
 })
 const cmc=site.url.includes('www.cmc.or.kr')
 if(cha||cmc)for(const [i,item] of candidates.entries()){
 if(!require('./week').titleMatch(item.label))continue
 const tab=await context.newPage()
 try{
 await tab.goto(site.url,{waitUntil:'domcontentloaded',timeout:16000})
 const cell=tab.locator(cmc?'a strong.reduce':'tbody tr[data-ng-repeat*="recruitAnnouncementList"] td:nth-child(2)').nth(i)
 if((await cell.innerText({timeout:10000})).trim()!==item.label)continue
 await cell.click({timeout:4000})
 await tab.waitForURL(cmc?/^https:\/\/www\.cmc\.or\.kr\/page\/center\/board\/recruit\/\d+(\?|$)/:/^https:\/\/recruit\.chamc\.co\.kr\/page\.ckd#\/recruit\/announcement\/[\w-]+$/,{timeout:5000})
 item.url=tab.url()
 }catch{console.log(site.name,'상세 링크 확인 실패')}finally{await tab.close()}
 }
 site.listed=candidates.length
 if(!site.listed&&(cmc||cha||/www\.(bohun\.or\.kr|paik\.ac\.kr)/.test(site.url))){
 collect({...site,status:'목록 확인 필요'});continue
 }
 const {rows,checked,skipped,samples}=await require('./clinical').clinicalOnly(p,candidates,site.url)
 if(fallback)console.log(site.name,'공식 게시판',checked,skipped)
 collect({...site,rows,checked,skipped,samples,...(fallback?{source:p.url()}:{}),status:rows.length?'후보 발견':partial?'인크루트 공고만 조회':fallback||/D-\d+\s*\[|모집|접수중|접수기간|채용 중인 공고가 없|채용공고\s*목록\s*접수마감|채용공고\s*D-\d+/.test(body)?'첫 화면 조회':'목록 확인 필요'})
 }catch(e){collect({...site,status:e.name==='TimeoutError'?'조회 시간 초과':'조회 실패'});if(require.main===module)console.log(site.name,e.message.slice(0,80))}
 finally{await context.close()}
 }
 }))
 await require('./recheck').refresh(b,results,previous)
 for(const result of results)report(result)
 }finally{await b.close()}
}
module.exports={sites,scan}
if(require.main===module)scan(s=>{if(s.rows?.length)console.log(s.rows)})









