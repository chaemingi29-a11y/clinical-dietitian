const {matches}=require('./clinical')
const name='한국임상영양학회'
const compact=t=>t.replace(/\s/g,'')
function classify(title,body,posted,now=Date.now()){
 const t=compact(title),b=body.replace(/[ \t\u00a0]/g,'')
 if(/수련영양사|연수영양사|수련생|교육생|모집종료|채용완료|접수종료|마감되었습니다/.test(t+b))return 'exclude'
 if(!matches(t)&&!matches(b,true))return 'exclude'
 const lines=[t,...b.replace(/((?:접수|모집|지원|응시)기간)\s*\n/g,'$1 ').split(/\r?\n/)].filter(x=>/접수|응시기간|지원기간|공고기간|모집기간|마감|까지/.test(x)&&!/근무|계약기간|등록일|면접일|휴직대체|임용|재직/.test(x))
 const date=/(?:((?:20)?\d{2})[.년/-])?(\d{1,2})[.월/-](\d{1,2})(?:일|\.)?(?:\([월화수목금토일]\))?(오전|오후)?(?:(\d{1,2})(?:시|:)(\d{2})?)?/g
 for(const line of lines){
  if(/채용시(?:까지|마감)|충원시까지/.test(line))return 'open'
  const dates=[...line.matchAll(date)]
  if(!dates.length)continue
  const [,year,m,d,ampm,h,min]=dates.at(-1)
  let y=year?Number(year.length===2?'20'+year:year):Number(posted.slice(0,4))
  if(!year&&posted.slice(5,7)==='12'&&Number(m)===1)y++
  let hour=h?+h:23
  if(ampm)hour=hour%12+(ampm==='오후'?12:0)
  if(+m>12||+m<1||+d>31||+d<1)continue
  const end=Date.UTC(y,+m-1,+d,hour-9,min?+min:h?0:59,59)
  if(dates.length===1&&/[~∼]$/.test(line))continue
  return now>end?'closed':'active'
 }
 return 'unknown'
}
async function collect(page,site){
 const sel='a[href*="Mode=view"][href*="boardID=www15"]'
 await page.locator(sel).first().waitFor({state:'attached',timeout:12000})
 const entries=await page.locator(sel).evaluateAll(as=>as.map(a=>({
  url:a.href,title:a.innerText.replace(/\s+/g,' ').trim(),
  posted:a.closest('tr')?.innerText.match(/20\d\d\.\d\d\.\d\d/g)?.at(-1)?.replaceAll('.','-')
 })))
 const archive=[],rows=[],samples=[],seen=new Set()
 let checked=0,skipped=0,dated=0
 for(const item of entries){
  const link=new URL(item.url),id=link.searchParams.get('num')
  if(link.origin!==new URL(site.url).origin||!id||seen.has(id)||!item.title)continue
  seen.add(id)
  if(!item.posted){skipped++;continue}
  dated++
  if(Date.now()-Date.parse(item.posted+'T00:00:00+09:00')>45*86400000||/수련영양사|연수영양사/.test(item.title))continue
  try{
   const r=await page.goto(item.url,{waitUntil:'domcontentloaded',timeout:15000})
   if(!r?.ok()){skipped++;continue}
   await page.waitForFunction(()=>document.body.innerText.includes('등록일')&&document.body.innerText.length>500,null,{timeout:8000})
   const body=(await page.locator('body').innerText()).split('등록일').slice(1).join('등록일').split('\n').slice(1).join('\n')
   const state=classify(item.title,body,item.posted)
   checked++
   const url='https://p.korscn.or.kr/main/sub.html?Mode=view&boardID=www15&num='+id+'&page=1'
   samples.push({title:({closed:'[접수 종료] ',open:'[채용 시까지] ',unknown:'[기간 미확인] ',exclude:'[직종 제외] ',active:'[모집] '})[state]+item.title,url})
   if(state!=='exclude'&&matches(item.title))archive.push({...item,url})
   if(state!=='active'&&state!=='open')continue
   const links=[...body.matchAll(/https:\/\/[^\s<>"']+/g)].map(m=>m[0]).concat(await page.locator('a[href^="https://"]').evaluateAll(as=>as.map(a=>a.href)))
   const source=links.find(x=>/recruit|jobnotice|\/job\/|\/career\/jobs/.test(x)&&!x.includes('korscn.or.kr'))
   rows.push({title:(state==='open'?'[채용 시까지 · 접수 여부 확인] ':'')+item.title,url,clinical:true,fixedDeadline:state==='active',source,posted:item.posted})
  }catch{skipped++}
 }
 return {...site,archive,checked,skipped,samples,rows,status:rows.length?'후보 발견':!dated||(!checked&&skipped)?'목록 확인 필요':'첫 화면 조회'}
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

