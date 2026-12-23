const {schedule}=require('./history')

async function lines(image,language,mode){
 const {createWorker}=require('tesseract.js')
 const model=require('@tesseract.js-data/'+language)
 const worker=await createWorker(language,1,{langPath:model.langPath,cacheMethod:'none'})
 try{
  await worker.setParameters({tessedit_pageseg_mode:mode})
  const {data}=await worker.recognize(image,{}, {blocks:true})
  return (data.blocks||[]).flatMap(block=>block.paragraphs.flatMap(p=>p.lines))
 }finally{await worker.terminate()}
}

async function readPeriod(buffer,posted){
 const sharp=require('sharp')
 const image=await sharp(buffer,{limitInputPixels:12000000}).rotate().resize({width:1800,height:6500,fit:'inside'}).extractChannel(1).sharpen().png().toBuffer()
 const labels=(await lines(image,'kor','3')).filter(line=>/(접수|점수|모집|지원|응시)기간|접수마감/.test(line.text.replace(/\s/g,'')))
 if(!labels.length)return
 for(const line of await lines(image,'eng','6')){
  const y=(line.bbox.y0+line.bbox.y1)/2
  if(!labels.some(label=>y>=label.bbox.y0-5&&y<=label.bbox.y1+5))continue
  const range=line.text.match(/\b(20\d{2}[-./]\d{1,2}[-./]\d{1,2})\s*[~–—-]+\s*(20\d{2}[-./]\d{1,2}[-./]\d{1,2})\b/)
  if(!range)continue
  const dates=schedule('','접수기간 '+range[1]+' ~ '+range[2],posted)
  if(dates.startDate&&dates.deadline)return dates
 }
}

async function societyPosterPeriod(page,posted){
 const posters=page.locator('img[id^="ANYBOARDVIEWIMAGE_"]')
 for(let index=0;index<Math.min(await posters.count(),3);index++){
  const data=await posters.nth(index).evaluate(async img=>{
   if(new URL(img.src).origin!==location.origin)return
   await Promise.race([img.decode(),new Promise((_,reject)=>setTimeout(()=>reject(Error('image timeout')),4000))])
   if(!img.naturalWidth||img.naturalWidth*img.naturalHeight>12000000)return
   const canvas=document.createElement('canvas')
   canvas.width=img.naturalWidth
   canvas.height=img.naturalHeight
   canvas.getContext('2d').drawImage(img,0,0)
   return canvas.toDataURL('image/png').split(',')[1]
  })
  if(data){
   const dates=await readPeriod(Buffer.from(data,'base64'),posted)
   if(dates)return dates
  }
 }
}
module.exports={readPeriod,societyPosterPeriod}
