const assert=require('node:assert/strict')
const {matches,candidate,clinicalOnly}=require('./clinical')
for(const t of ['2026년도 직원 공개채용','신규직원 모집','영양팀 계약직 영양사 모집','2026년도 공개채용','보건직 채용'])assert(candidate(t),t)
for(const t of ['간호사 공개채용','영양팀 조리원 채용','마감 임상영양사 모집'])assert(!candidate(t),t)
for(const t of ['모집분야 : 임상영양사','직종\n임상 영양사','임상영양사 (계약직) 1명','임상영양사 채용'])assert(matches(t,true),t)
for(const t of ['영양사 모집','모집직종: 영양사 임상영양사 자격증 우대','임상영양사(우대)','모집분야: 임상영양사 자격증 소지자'])assert(!matches(t,true),t)
const base='https://example.org/'
const {detailURL}=require('./clinical')
const board=base+'recruit/list.do'
assert.equal(detailURL(board+'#',board),null)
assert.equal(detailURL(board+'?pageIndex=2',board),null)
assert.equal(detailURL('javascript:void(0)',board),null)
assert.equal(detailURL(base+'view.do?seq=5607&scheduleno=20260486',board),base+'view.do?seq=5607&scheduleno=20260486')
assert.equal(detailURL(base+'#/jobs/123',base+'#/jobs'),base+'#/jobs/123')
let url
const detail={frames:()=>[],goto:async u=>{url=u;return {ok:()=>true}},url:()=>url,waitForTimeout:async()=>{},locator:()=>({innerText:()=>url.endsWith('1')?'모집직종: 임상영양사':'영양사 모집 (임상영양사 우대)'}),close:async()=>{}}
const page={url:()=>base,context:()=>({newPage:async()=>detail})}
clinicalOnly(page,[1,2,2].map(i=>({title:i===1?'신규직원 공개채용':'임상 영양사 채용',url:base+i}))).then(({rows,checked})=>{assert.equal(checked,1);assert.equal(rows.length,1);assert.equal(rows[0].url,base+2);console.log('PASS')})
require('./week.test')
require('./recheck.test')
