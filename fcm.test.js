const assert=require('node:assert/strict')
const {sendJobs}=require('./fcm')
async function test(){
 const seen=new Set(),sent=[]
 const r={clinical:true,title:'임상영양사 D-2',url:'https://example.org/1',expiresAt:Date.now()+600000}
 const sites=[{name:'병원',rows:[r,{...r,title:'만료',expiresAt:1},{...r,title:'일반',clinical:false},{...r,title:'테스트',simulation:true}]}]
 await assert.rejects(sendJobs(sites,seen,async()=>{throw Error()}))
 assert.equal(seen.size,0)
 await sendJobs(sites,seen,m=>sent.push(m))
 r.title='임상영양사 D-1'
 await sendJobs(sites,seen,m=>sent.push(m))
 assert.equal(sent.length,1)
 assert.equal(sent[0].topic,'clinical-dietitian-v1')
 assert.equal(sent[0].data.url,r.url)
 assert(sent[0].android.ttl<=600000)
 console.log('FCM mock PASS')
}
test()
