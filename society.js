const {matches}=require('./clinical')
const name='한국임상영양학회'
const compact=t=>t.replace(/\s/g,'')
function classify(title,body,posted,now=Date.now()){
 const t=compact(title),b=body.replace(/[ \t\u00a0]/g,'')
 if(/수련생|교육생|모집종료|채용완료|접수종료|마감되었습니다/.test(t+b))return 'exclude'
 if(!require('./week').titleMatch(t))return 'exclude'
 const dates=require('./history').schedule(title,body,posted,now)
 if(dates.open)return 'open'
 return dates.expiresAt?(now>=dates.expiresAt?'closed':'active'):'unknown'
}
async function collect(page,site){
 const sel='a[href*="Mode=view"][href*="boardID=www15"]'
 await page.locator(sel).first().waitFor({state:'attached',timeout:12000})
 const entries=await page.locator(sel).evaluateAll(as=>as.map(a=>({
  url:a.href,title:a.innerText.replace(/\s+/g,' ').trim(),
  posted:a.closest('tr')?.innerText.match(/20\d\d\.\d\d\.\d\d/g)?.at(-1)?.replaceAll('.','-')
 })))
 const rows=[],samples=[],seen=new Set()
 let checked=0,skipped=0,dated=0
 for(const item of entries){
  const link=new URL(item.url),id=link.searchParams.get('num')
  if(link.origin!==new URL(site.url).origin||!id||seen.has(id)||!item.title)continue
  seen.add(id)
  dated++
  if(!require('./week').titleMatch(item.title))continue
  const url='https://p.korscn.or.kr/main/sub.html?Mode=view&boardID=www15&num='+id+'&page=1'
  const row={title:item.title,url,clinical:true,...require('./history').schedule(item.title,'',item.posted),...require('./history').status(item.title)}
  rows.push(row)
  try{
   const r=await page.goto(item.url,{waitUntil:'domcontentloaded',timeout:15000})
   if(!r?.ok()){skipped++;continue}
   await page.waitForFunction(()=>document.body.innerText.includes('등록일')&&document.body.innerText.length>500,null,{timeout:8000})
   const body=(await page.locator('body').innerText()).split('등록일').slice(1).join('등록일').split('\n').slice(1).join('\n')
   let state=classify(item.title,body,item.posted)
   let dates=require('./history').schedule(item.title,body,item.posted)
   if(state==='unknown'&&!dates.deadline&&!dates.open){
    const poster=await require('./poster-ocr').societyPosterPeriod(page,item.posted)
    if(poster){
     dates=poster
     state=Date.now()>=dates.expiresAt?'closed':'active'
     console.log('Poster OCR',id,dates.startDate,dates.deadline)
    }
   }
   if(dates.open){delete row.deadline;delete row.endTime;delete row.expiresAt}
   if(dates.deadline)delete row.open
   Object.assign(row,dates)
   Object.assign(row,require('./history').status(item.title,body))
   if(state==='exclude'){rows.pop();continue}
   checked++
   samples.push({title:({closed:'[접수 종료] ',open:'[채용 시까지] ',unknown:'[기간 미확인] ',exclude:'[직종 제외] ',active:'[모집] '})[state]+item.title,url})
   if(state==='closed'||state==='exclude')continue
   const links=[...body.matchAll(/https:\/\/[^\s<>"']+/g)].map(m=>m[0]).concat(await page.locator('a[href^="https://"]').evaluateAll(as=>as.map(a=>a.href)))
   const source=links.find(x=>/recruit|jobnotice|\/job\/|\/career\/jobs/.test(x)&&!x.includes('korscn.or.kr'))
   row.source=source
  }catch{skipped++}
 }
 return {...site,listed:dated,checked,skipped,samples,rows,status:rows.length?'후보 발견':!dated||(!checked&&skipped)?'목록 확인 필요':'첫 화면 조회'}
}
function dedup(sites){
 const board=sites.find(s=>s.name===name)
 if(!board?.rows)return
 const other=sites.filter(s=>s!==board).flatMap(s=>(s.rows||[]).map(r=>({...r,site:s})))
 const clean=t=>compact(t).replace(/\[채용시까지·접수여부확인\]|[^\p{L}\p{N}]/gu,'')
 const same=(a,b)=>{if(!a||!b)return false
 try{const x=new URL(a),y=new URL(b);x.searchParams.sort();y.searchParams.sort();return x.href===y.href}catch{return false}}
 board.rows=board.rows.filter(r=>!other.some(o=>
  (o.url!==o.site.url&&same(r.source,o.url))||
  (compact(r.title).includes(compact(o.site.name))&&clean(o.title).includes(clean(r.title)))))
 for(const r of board.rows)delete r.source
 if(!board.rows.length&&board.status==='후보 발견')board.status='첫 화면 조회'
}
module.exports={name,classify,collect,dedup}

