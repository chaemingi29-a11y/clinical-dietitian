const assert=require('node:assert/strict')
const {merge}=require('./week')
const day=86400000,t=Date.parse('2026-12-20T00:00:00+09:00')
const a={clinical:true,title:'임상영양사 채용',url:'https://example.org/1',deadline:'2026-12-21'}
const b={...a,title:'임상 영양사 모집',url:'https://example.org/2',deadline:'2027-01-05',endTime:'17:00'}
let state={}
function run(time,rows){
 const sites=[{name:'병원',rows}]
 state={sites,...merge(sites,state,time),time}
 return sites[0].rows.map(x=>x.url)
}
assert.deepEqual(run(t,[a,{...b,title:'영양사 모집'}]),[a.url])
assert.deepEqual(run(t+day,[b]),[b.url,a.url])
assert.deepEqual(run(t+2*day-1),[b.url,a.url])
assert.deepEqual(run(t+2*day),[b.url])
assert.deepEqual(run(t+7*day,[a,b]),[b.url])
assert.deepEqual(run(t+8*day,[a,b]),[b.url])
const end=Date.parse('2027-01-05T17:00:00+09:00')
assert.deepEqual(run(end-1,[{...b,deadline:undefined}]),[b.url])
assert.deepEqual(run(end),[])
assert.deepEqual(run(end+1,[{...b,deadline:undefined}]),[])
const c={...a,url:'https://example.org/3',deadline:undefined,open:true}
assert.deepEqual(run(end+day,[c]),[c.url])
assert.deepEqual(run(end+30*day),[c.url])
assert.deepEqual(run(end+31*day,[{...c,closed:true}]),[])
const d={title:a.title,url:'https://example.org/4',clinical:true}
assert.deepEqual(run(end+32*day,[d]),[d.url])
assert.deepEqual(run(end+50*day),[d.url])
assert.deepEqual(run(end+51*day,[{...d,deadline:'2027-01-10'}]),[])
const legacy={sites:[],listingStarts:state.listingStarts}
const previous=[{name:'병원',rows:[c]}]
merge(previous,legacy,end+52*day)
assert.deepEqual(previous[0].rows,[])
console.log('week PASS')
