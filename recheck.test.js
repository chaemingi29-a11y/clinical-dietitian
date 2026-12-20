const assert=require('node:assert/strict')
const {refresh}=require('./recheck')
const {merge}=require('./week')
const site={name:'병원',url:'https://example.org/jobs'}
const now=Date.parse('2026-12-20T12:00:00+09:00')
const row={clinical:true,title:'임상영양사 채용',url:'https://example.org/view?id=5',deadline:'2026-12-21'}
async function test(){
 const old={sites:[{...site,rows:[row]}],time:now}
 async function run(body){
  const current=[{...site,status:'조회 시간 초과'}]
  await refresh(null,current,old.sites,async()=>{if(!body)throw Error('Timeout');return body})
  merge(current,old,now)
  return current[0].rows
 }
 assert.equal((await run('임상영양사 채용\n접수 종료')).length,0)
 assert.equal((await run('임상영양사 채용\n마감')).length,0)
 assert.equal((await run('임상영양사 채용\n채용 완료')).length,0)
 assert.equal((await run('임상영양사 채용\n접수 마감\n2026.12.21')).length,1)
 assert.equal((await run(null))[0].deadline,row.deadline)
 assert.equal((await run('404'))[0].deadline,row.deadline)
 assert.equal((await run('임상영양사 채용\n접수기간 2026.12.01 ~ 2026.12.30 17:00'))[0].expiresAt,Date.parse('2026-12-30T17:00:00+09:00'))
 assert.equal((await run('임상영양사 채용\n접수기간 2026.12.01 ~ 2026.12.19')).length,0)
 let calls=0
 await refresh(null,[{...site,rows:[row]}],[{...site,rows:[row,{...row,url:'https://other.example.org/job/1'}]}],async()=>calls++)
 assert.equal(calls,0)
 console.log('recheck PASS')
}
test().catch(e=>{console.error(e);process.exitCode=1})
