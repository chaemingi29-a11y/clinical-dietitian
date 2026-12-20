const {createHash}=require('node:crypto')
const week=7*86400000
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
   const expiresAt=start+week
   if(expiresAt<=now){entries.delete(id);continue}
   const prior=entries.get(id)
   entries.set(id,{title:row.title,url:row.url,clinical:true,firstSeen:start,expiresAt,
    posted:row.posted||prior?.posted,deadline:row.deadline||prior?.deadline,source:row.source})
  }
  site.rows=[...entries.values()].sort((a,b)=>b.firstSeen-a.firstSeen)
  if(site.status==='후보 발견'&&!site.rows.length)site.status='첫 화면 조회'
 }
 // Keep start times after removal so a long-running listing cannot restart its week.
 return starts
}
module.exports={merge,titleMatch}
