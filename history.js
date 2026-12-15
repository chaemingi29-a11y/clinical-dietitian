const day=86400000
const kst=t=>new Date(t+9*3600000).toISOString().slice(0,10)
function schedule(title,body='',posted,now=Date.now()){
 const today=kst(now)
 const lines=body.replace(/[ \t\u00a0]/g,'').replace(/((?:접수|모집|지원|응시)기간[:：]?)\s*\n/g,'$1 ').replace(/\s*[~∼]\s*/g,'~').split(/\r?\n/)
 const t=title.replace(/\s/g,'')
 const re=/(?<!\d)(?:((?:20)?\d{2})[.년/-])?(\d{1,2})[.월/-](\d{1,2})(?:일|\.)?(?:\([월화수목금토일]\))?(오전|오후)?(?:(\d{1,2})(?:시|:)(\d{2})?)?/g
 function parse(m,ref){
  const [,year,mon,d,amp,h,min]=m
  let y=year?Number(year.length===2?'20'+year:year):Number(ref.slice(0,4))
  if(!year&&ref.slice(5,7)==='12'&&+mon===1)y++
  const date=[y,mon.padStart(2,'0'),d.padStart(2,'0')].join('-')
  const start=Date.parse(date+'T00:00:00+09:00')
  if(!Number.isFinite(start)||kst(start)!==date)return
  let hour=+h
  if(amp)hour=hour%12+(amp==='오후'?12:0)
  if(hour>24||+(min||0)>59)return
  return {date,end:start+(h?(hour*60+Number(min||0))*60000:day)}
 }
 if(!posted){
  const reg=lines.find(x=>/^(등록일|게시일|작성일)/.test(x))
  const m=reg?.matchAll(re).next().value
  if(m?.[1])posted=parse(m,today)?.date
 }
 for(const line of [...lines.filter(x=>/접수기간|원서접수|지원기간|모집기간|응시기간|공고기간|접수마감/.test(x)),t,...lines.filter(x=>/까지|마감|채용시/.test(x))]){
  if(/계약기간|근무기간|면접일|임용일|재직기간|합격자발표|서류제출기한/.test(line))continue
  if(/채용시(?:까지|마감)|충원시까지/.test(line))return {posted,open:true}
  const ds=[...line.matchAll(re)]
  if(!ds.length||/[~∼]$/.test(line))continue
  const first=parse(ds[0],posted||today)
  if(!first)continue
  const range=ds.length>=2&&/[~∼–—-]/.test(line.slice(ds[0].index+ds[0][0].length,ds[1].index))
  if(!range&&line.slice(ds[0].index+ds[0][0].length).startsWith('~'))continue
  if(!range&&!/마감|까지|[~∼]|접수기간|지원기간/.test(line)){
   if(line===t&&ds[0][1])posted??=first.date
   continue
  }
  const last=parse(ds[range?1:0],first.date)
  if(!last||range&&last.date<first.date)continue
  return {posted:posted||(range?first.date:undefined),deadline:last.date,expiresAt:last.end}
 }
 return {posted}
}
function eligible(row,now=Date.now()){
 if(row.closed)return false
 if(!row.expiresAt&&!row.open)Object.assign(row,schedule(row.title,'',row.posted,now))
 if(row.posted>kst(now))return false
 if(!row.expiresAt&&row.posted)row.expiresAt=Date.parse(row.posted+'T00:00:00+09:00')+7*day
 return row.expiresAt>now
}
module.exports={eligible,schedule}
