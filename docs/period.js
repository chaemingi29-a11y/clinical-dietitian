function recruitmentPeriod(r,now=Date.now()){
 const local=new Date(now+9*3600000).toISOString(),today=local.slice(0,10),clock=local.slice(11,16)
 const start=r.startDate,end=r.deadline
 const day=d=>Date.parse(d+'T00:00:00Z')/86400000
 const date=d=>d.replaceAll('-','.')
 const window=start&&end?(start===end?date(start)+' 하루만 접수':date(start)+' ~ '+date(end)):end?date(end)+' 마감':''
 if(start&&(today<start||(start===today&&r.startTime&&clock<r.startTime))){
  const left=day(start)-day(today)
  const opens=(left===0?'오늘':left===1?'내일':date(start))+(r.startTime?' '+r.startTime:'')+' 접수 시작'
  return [window,opens,left>1?'시작까지 '+left+'일':''].filter(Boolean).join(' · ')
 }
 if(!end)return r.open?'채용 시까지':'접수기간 미확인 · 원문 확인'
 if(today>end||(today===end&&r.endTime&&clock>=r.endTime))return '접수 마감'
 if(today===end)return (start===end?'오늘 하루만 접수':'오늘 마감')+(r.endTime?' · '+r.endTime+' 마감':'')
 return window+' · '+(start?'접수 중 · ':'')+'마감까지 '+(day(end)-day(today))+'일'
}
if(typeof module!=='undefined')module.exports=recruitmentPeriod
