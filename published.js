const {setTimeout:delay}=require('node:timers/promises')
module.exports=async function published(feed,read=fetch,wait=delay){
 const url='https://raw.githubusercontent.com/'+process.env.GITHUB_REPOSITORY+'/main/feed.json?t='
 for(let attempt=0;attempt<24;attempt++){
  try{
   const response=await read(url+Math.floor(Date.now()/60000),{signal:AbortSignal.timeout(6000)})
   if(response.ok){
    const data=await response.json()
    if(data.time===feed.time&&JSON.stringify(data.sites)===JSON.stringify(feed.sites)){
     console.log('Public feed verified before notification')
     return
    }
   }
  }catch{}
  await wait(5000)
 }
 throw Error('Public feed not yet visible. Leave alerts pending for next run.')
}
