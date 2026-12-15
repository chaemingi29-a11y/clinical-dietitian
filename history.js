const day=86400000
const kst=t=>new Date(t+9*3600000).toISOString().slice(0,10)
function dates(title){
 return [...title.matchAll(/(20\d\d)[.년/-]\s*(\d{1,2})[.월/-]\s*(\d{1,2})/g)]
 .map(([,y,m,d])=>[y,m.padStart(2,'0'),d.padStart(2,'0')].join('-'))
}
function eligible({title,posted,fixedDeadline},now=Date.now()){
 const today=kst(now),ds=dates(title)
 if(posted&&posted>today)return false
 if(fixedDeadline)return true
 if(!posted&&ds.length>1)return ds[0]<=today&&ds.at(-1)>=today
 if(!posted&&/D-(?:\d+|day)/i.test(title))return true
 if(!posted&&ds.length===1&&/마감|까지|[~∼]/.test(title))return ds[0]>=today
 const start=posted||ds[0]
 return !!start&&start<=today&&start>=kst(now-6*day)
}
function build(sites,previous=[],now=Date.now()){
 const today=kst(now),cutoff=(Number(today.slice(0,4))-1)+today.slice(4)
 const items=new Map()
 function add({name,title,url,posted,note}){
  if(!posted||posted<=cutoff||posted>today)return
  const label=posted.replaceAll('-','.')+' 게시'+(note?' · '+note:'')
  items.set(url+'\n'+posted+'\n'+title.replace(/D-(?:\d+|day)|\s/gi,''),{name,title,url,posted,note,label})
 }
 previous.forEach(add)
 for(const site of sites){
  for(const r of site.archive||[])add({...r,name:site.name})
  delete site.archive
  for(const r of site.rows||[]){
   if(!r.clinical||r.posted&&site.name==='한국임상영양학회'&&[...items.values()].some(h=>h.url===r.url))continue
   const ds=dates(r.title)
   add({name:site.name,title:r.title,url:r.url||site.url,posted:r.posted||(ds.length>1||!/마감|까지|[~∼]/.test(r.title)?ds[0]:null)})
  }
 }
 require('./year.json').forEach(add)
 return [...items.values()].sort((a,b)=>b.posted.localeCompare(a.posted))
}
module.exports={eligible,build}
