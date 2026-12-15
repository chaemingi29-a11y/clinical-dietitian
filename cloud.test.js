const assert=require('node:assert/strict')
const push=require('web-push'),deliver=require('./cloud')
async function test(){
 process.env.GITHUB_REPOSITORY_OWNER='example'
 process.env.GITHUB_REPOSITORY='example/app'
 const key=push.generateVAPIDKeys()
 const sub=host=>Buffer.from(JSON.stringify({...key,sub:{endpoint:'https://'+host+'/mock'}})).toString('base64')
 const received=[],seen=new Set()
 const send=async(s,p)=>received.push(JSON.parse(p))
 const row={title:'임상영양사 모집',url:'https://example.org/detail/1',clinical:true,expiresAt:Date.now()+600000}
 const sites=[{name:'병원',rows:[row,{...row,title:'지난 공고',expiresAt:1}]}]
 for(let i=0;i<2;i++)await deliver(sites,sub('fcm.googleapis.com'),seen,send)
 assert.equal(received.length,2)
 assert.equal(received[1].url,row.url)
 await assert.rejects(deliver(sites,sub('example.org'),seen,send))
 assert.equal(received.length,2)
 console.log('Web push mock PASS')
}
test()
