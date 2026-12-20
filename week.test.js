const assert=require('node:assert/strict')
const {merge}=require('./week')
const day=86400000,t=Date.parse('2026-12-20T00:00:00+09:00')
const a={clinical:true,title:'임상영양사 채용',url:'https://example.org/1',deadline:'2026-12-21'}
const b={...a,url:'https://example.org/2'}
let state={}
function run(time,rows){
 const sites=[{name:'병원',rows}]
 state={sites,listingStarts:merge(sites,state,time),time}
 return sites[0].rows.map(x=>x.url)
}
assert.deepEqual(run(t,[a,{...b,title:'영양사 모집'}]),[a.url])
assert.deepEqual(run(t+day,[b]),[b.url,a.url])
assert.deepEqual(run(t+6*day),[b.url,a.url])
assert.deepEqual(run(t+7*day,[a,b]),[b.url])
assert.deepEqual(run(t+8*day,[a,b]),[])
assert.deepEqual(run(t+9*day,[{...a,url:'https://example.org/3',posted:'2026-12-20'}]),[])
console.log('week PASS')
