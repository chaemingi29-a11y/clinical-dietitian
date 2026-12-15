const day=86400000
const kst=t=>new Date(t+9*3600000).toISOString().slice(0,10)
function dates(title){
 return [...title.matchAll(/(20\d\d)[.년/-]\s*(\d{1,2})[.월/-]\s*(\d{1,2})/g)]
 .map(([,y,m,d])=>[y,m.padStart(2,'0'),d.padStart(2,'0')].join('-'))
}
function eligible({title,posted},now=Date.now()){
 const today=kst(now),ds=dates(title)
 if(!posted&&ds.length>1&&ds.at(-1)<today)return false
 if(!posted&&ds.length===1&&/마감|까지|[~∼]/.test(title))return false
 const start=posted||ds[0]
 return !!start&&start<=today&&start>=kst(now-6*day)
}
module.exports={eligible}
