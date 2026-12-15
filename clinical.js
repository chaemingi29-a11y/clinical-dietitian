function candidate(title){
 const s=title.replace(/\s/g,'')
 if(/글로벌네비게이션|채용절차\/FAQ|병원소개.*인사제도.*(?:자주묻는질문|채용프로세스)/.test(s))return false
 if(/접수종료|접수마감(?![:：0-9])|채용마감(?![:：0-9])|마감완료|합격자|결과발표|D\+\d|^마감/.test(s)||/(^|\s)마감(?!\s*[:：0-9])(\s|$)/.test(title))return false
 if(/영양사|임상영양/.test(s))return true
 if(/조리원|영양원|배식|취사|조리사/.test(s))return false
 if(/영양팀|영양과|영양실|영양관리|영양지원/.test(s))return true
 if(/간호사|간호직|의사직|전공의|약사|치료사|방사선사|임상병리사|교수|보안원|간호조무사/.test(s)&&!/[외등]\d*개?직|다수직종/.test(s))return false
 return /(?:직원|인력|인재|일반직|보건직|의료기사직|전문직|기술직|정규직|계약직|신입|경력직|신규|각부문|각직종|다직종|통합|공개|수시|상시|정기|블라인드|년(?:도)?|분기|상반기|하반기).{0,32}(?:채용|모집|공채)|(?:채용|모집).{0,12}(?:직원|인력|인재|일반직|보건직|정규직|계약직)|공채공고/.test(s)
}
function matches(text,detail=false){
 const s=text.replace(/[ \t\u00a0]/g,'')
 const role='임상영양사(?![(【:：]*(?:자격|면허|우대|경력자우대|소지|보유|필수|제외|인턴수련|수련생))'
 if(!detail)return new RegExp('(?<!우대[:：])(?<!우대사항[:：])'+role).test(s)
 const prefix='(?:모집(?:분야|직종|직무|부문|인원)|채용(?:분야|직종|직무|부문)|직종|직무명|모집직급)[\\s:：·-]*(?:(?:영양팀|계약직|정규직|보건직)[:：·/-]*){0,2}'
 return new RegExp(prefix+role+'|'+role+'(?:\\((?:계약직|정규직|신입|경력)\\))?(?:채용|모집|[0-9○Oo]+명)').test(s)
}
function detailURL(raw,...boards){
 try{
 const u=new URL(raw)
 if(u.protocol!=='https:'||u.username||u.password)return null
 if(!u.hash.startsWith('#/'))u.hash=''
 const key=x=>{
 const v=new URL(x)
 if(!v.hash.startsWith('#/'))v.hash=''
 for(const k of [...v.searchParams.keys()])if(/^(page|p|pageIndex|pageNo|cPage|pageSize|pageNum|searchWord)$/i.test(k))v.searchParams.delete(k)
 v.searchParams.sort()
 return v.href.replace(/\/$/,'')
 }
 if(boards.filter(Boolean).some(b=>key(b)===key(u)))return null
 if(!u.hash&&/\/(?:[^/]*list(?:\.do|\.jsp)?|home|main\.do|career|jobs?)\/?$/i.test(u.pathname)&&!/[?&](?:id|no|seq|jobnoticeSn|idx|num)=/i.test(u.search))return null
 return u.href
 }catch{return null}
}
async function clinicalOnly(page,rows,board){
 const result=[],seen=new Set(),samples=[]
 let checked=0,skipped=0
 for(const raw of rows){
 const row={title:raw.title,url:detailURL(raw.url,page.url(),board)}
 if(!candidate(row.title))continue
 const direct=matches(row.title)
 if(direct&&(!row.url||new URL(row.url).origin!==new URL(page.url()).origin)){
 result.push({...row,clinical:true});if(!row.url)skipped++;continue
 }
 if(!row.url||new URL(row.url).origin!==new URL(page.url()).origin||row.url===page.url()){skipped++;continue}
 if(seen.has(row.url)&&!direct)continue
 seen.add(row.url)
 const detail=await page.context().newPage()
 try{
 const response=await detail.goto(row.url,{waitUntil:'domcontentloaded',timeout:12000})
 await detail.waitForTimeout(1200)
 row.url=detailURL(detail.url(),page.url(),board)
 if(!response?.ok()||!row.url){row.url=null;skipped++;continue}
 const body=await detail.locator('body').innerText({timeout:3000})
 if(!body.trim()){skipped++;continue}
 Object.assign(row,require('./history').schedule(row.title,body))
 if(/접수\s*(종료|마감되었습니다)|채용\s*완료|모집\s*종료/.test(body))row.closed=true
 checked++
 if(samples.length<2)samples.push({title:row.title,url:row.url})
 if(!direct&&matches(body,true)&&!row.closed)result.push({...row,title:'[본문 확인 · 임상영양사] '+row.title,clinical:true})
 }catch{skipped++}finally{if(direct)result.push({...row,clinical:true});await detail.close()}
 }
 return {rows:result,checked,skipped,samples}
}
module.exports={matches,clinicalOnly,candidate,detailURL}


