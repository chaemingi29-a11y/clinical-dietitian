const assert=require('node:assert/strict')
const {sendJobs}=require('./fcm')
async function test(){
 const seen=new Set(),sent=[]
 const r={clinical:true,title:'임상영양사 D-2',url:'https://example.org/1',expiresAt:Date.now()+600000}
 const sites=[{name:'병원',rows:[r,{...r,title:'만료',expiresAt:1},{...r,title:'일반',clinical:false},{...r,title:'테스트',simulation:true}]}]
 await assert.rejects(sendJobs(sites,seen,async()=>{throw Error()}))
 assert.equal(seen.size,0)
 const verify=require('./published')
 const feed={sites,time:Date.now()}
 let reads=0
 const respond=data=>({ok:true,json:async()=>data})
 await assert.rejects(verify(feed,async()=>respond({...feed,sites:[]}),async()=>{}))
 await verify(feed,async()=>respond(++reads===1?{...feed,time:1}:feed),async()=>{})
 assert.equal(reads,2)
 await sendJobs(sites,seen,m=>sent.push(m),feed.time)
 assert.equal(sent[0].data.published,String(feed.time))
 assert.equal(sent[0].data.title,r.title)
 assert.equal(sent[0].data.expiresAt,String(r.expiresAt))
 assert.equal(require('./history').eligible({...r},r.expiresAt),false)
 r.title='임상영양사 D-1'
 await sendJobs(sites,seen,m=>sent.push(m))
 assert.equal(sent.length,1)
 assert.equal(sent[0].topic,'clinical-dietitian-v1')
 assert.equal(sent[0].data.url,r.url)
 assert(sent[0].android.ttl<=600000)
 r.url='https://example.org/2'
 await sendJobs(sites,seen,m=>sent.push(m))
 assert.equal(sent.length,2)
 r.title='임상영양사 채용 D-Day'
 await sendJobs(sites,seen,m=>sent.push(m))
 assert.equal(sent.length,2)
 const open={clinical:true,title:'임상영양사 채용',open:true,firstSeen:Date.now(),url:'https://example.org/3'}
 await sendJobs([{name:'병원',rows:[open]}],seen,m=>sent.push(m))
 assert.equal(sent[2].data.open,'true')
 assert.equal(sent[2].android.ttl,86400000)
 const second={...r,title:'임상영양사 공고 2 · 23시 마감',url:'https://example.org/4'}
 const pair=[{name:'병원',rows:[r,second]}]
 await sendJobs(pair,seen,m=>sent.push(m))
 await sendJobs(pair,seen,m=>sent.push(m))
 assert.equal(sent.length,4)
 assert.equal(sent[3].data.url,second.url)
 assert(!require('./history').status(second.title).closed)
 assert(require('./history').status('마감 임상영양사').closed)
 console.log('FCM mock PASS')
}
test()
