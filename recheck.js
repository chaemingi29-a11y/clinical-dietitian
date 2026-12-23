const {schedule,status}=require('./history')
const {detailURL}=require('./clinical')
const {titleMatch}=require('./week')

async function read(browser,site,url,row){
 const page=await browser.newPage({locale:'ko-KR'})
 try{
  const origin=new URL(url).origin
  await page.route('**/*',route=>{
   const r=route.request()
   if(r.isNavigationRequest()&&r.frame()===page.mainFrame()&&new URL(r.url()).origin!==origin)return route.abort()
   return route.continue()
  })
  const res=await page.goto(url,{waitUntil:'domcontentloaded',timeout:18000})
  if(!res?.ok())return
  await page.waitForFunction(()=>/영양\s*사|마감되었습니다|종료되었습니다/.test(document.body?.innerText||'')||document.querySelector('article img,main img'),null,{timeout:8000})
  if(detailURL(page.url(),site.url,site.source)!==url)return
  const body=await page.locator('body').innerText({timeout:3000})
  const dates=schedule('',body,row.posted)
  if(!dates.deadline&&!dates.open&&!status('',body).closed){
   const poster=await require('./poster-ocr').posterPeriod(page,row.posted)
   if(poster)return body+'\n'+row.title+'\n접수기간 '+poster.startDate+' ~ '+poster.deadline
  }
  return body
 }finally{await page.close()}
}

async function refresh(browser,sites,previous=[],fetchBody=read){
 const tasks=[]
 for(const site of sites){
  const old=previous.find(s=>s.name===site.name)
  const origins=new Set([new URL(site.url).origin])
  if(site.name==='서울대학교병원')for(const o of ['https://www.snuh.org','https://recruit.incruit.com'])origins.add(o)
  if(site.name==='서울특별시보라매병원')origins.add('https://www.brmh.org')
  const present=new Set((site.rows||[]).map(r=>r.url))
  for(const row of old?.rows||[]){
   if(!row.clinical||!titleMatch(row.title)||row.simulation||row.title.includes('[테스트'))continue
   const url=detailURL(row.url,site.url,site.source,old.source)
   if(!url||!origins.has(new URL(url).origin)||present.has(row.url))continue
   present.add(row.url)
   tasks.push(async()=>{
    try{
     const body=await fetchBody(browser,site,url,row)
     if(!body)throw Error('No detail')
     const text=site.name==='한국임상영양학회'?body.split('등록일').at(-1):body
     const flags=status('',body)
     if(!/영양\s*사/.test(body)&&!flags.closed)throw Error('Unexpected page')
     const period=schedule('',text,row.posted)
     const next={clinical:true,title:row.title,url:row.url,posted:row.posted,...period,...flags}
     site.rows??=[]
     site.rows.push(next)
     site.checked=(site.checked||0)+1
     site.rechecked=(site.rechecked||0)+1
    }catch{site.skipped=(site.skipped||0)+1}
   })
  }
 }
 await Promise.all(Array.from({length:Math.min(tasks.length,4)},async()=>{while(tasks.length)await tasks.shift()()}))
}
module.exports={refresh}
