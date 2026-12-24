const {createHash}=require('node:crypto')
function cutoff(row){
 if(!row.deadline)return
 const t=Date.parse(row.deadline+'T'+(row.endTime||'24:00')+':00+09:00')
 if(Number.isFinite(t))return t
}
function titleMatch(title){
 const t=title.replace(/\s/g,'')
 return t.includes('임상영양사')&&!/^\[본문확인|합격자|결과발표|수련생|교육생/.test(t)
}
function key(site,row){
 const identity=row.url||row.title.replace(/D-\d+|D-Day|\s/g,'')
 return createHash('sha256').update(JSON.stringify([site.name,identity])).digest('hex')
}
function merge(current,previous,now=Date.now()){
 const starts={...previous.listingStarts}
 const periods={...previous.listingPeriods}
 for(const site of current){
  const old=previous.sites?.find(s=>s.name===site.name)
  const entries=new Map()
  for(const row of [...(old?.rows||[]),...(site.rows||[])]){
   if(!row.clinical||!titleMatch(row.title)||row.simulation||row.title.includes('[테스트'))continue
   const id=key(site,row)
   const posted=Date.parse(row.posted+'T00:00:00+09:00')
   const first=starts[id]??row.firstSeen??(old?.rows?.includes(row)?previous.time:undefined)??now
   if(posted>now)continue
   const start=Math.min(first,Number.isFinite(posted)?posted:first)
   starts[id]=start
   const saved=periods[id]||{}
   const dates={...saved}
   // Do not re-announce undated listings already retired before this migration.
   if(!previous.listingPeriods&&previous.listingStarts?.[id]&&!old?.rows?.some(r=>key(site,r)===id))dates.archived=true
   if(row.startDate){
    dates.startDate=row.startDate
    dates.startTime=row.startTime||((saved.startDate===row.startDate)?saved.startTime:undefined)
   }
   if(row.open){
    dates.open=true
    delete dates.deadline
    delete dates.endTime
   }else if(cutoff(row)){
    delete dates.archived
    dates.deadline=row.deadline
    dates.endTime=row.endTime||((saved.deadline===row.deadline)?saved.endTime:undefined)
    delete dates.open
   }
   if(row.closed)dates.closed=true
   else if(row.confirmedActive)delete dates.closed
   periods[id]=dates
   const expiresAt=cutoff(dates)??(!dates.open&&Number.isFinite(posted)?posted+7*86400000:undefined)
   if(dates.archived||dates.closed||expiresAt<=now){entries.delete(id);continue}
   const prior=entries.get(id)
   entries.set(id,{title:row.title,url:row.url,clinical:true,firstSeen:start,expiresAt,...dates,
    posted:row.posted||prior?.posted,source:row.source})
  }
  site.rows=[...entries.values()].sort((a,b)=>b.firstSeen-a.firstSeen)
  if(site.status==='후보 발견'&&!site.rows.length)site.status='첫 화면 조회'
 }
 return {listingStarts:starts,listingPeriods:periods}
}
module.exports={merge,titleMatch}
