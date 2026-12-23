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
// Read images already rendered by the notice page, including embedded job descriptions.
async function posterPeriod(page,posted){
 const candidates=[]
 for(const frame of page.frames()){
  const images=frame.locator('img')
  const items=await images.evaluateAll(nodes=>nodes.flatMap((img,index)=>{
   if(img.closest('header,footer,nav,aside,[role="banner"]')||!img.getClientRects().length)return []
   const width=img.naturalWidth||img.width,height=img.naturalHeight||img.height
   if(width<240||height<120||width*height>12000000)return []
   const label=[img.alt,img.id,img.currentSrc].join(' ')
   if(/(?:logo|icon|sprite|로고)/i.test(label))return []
   return [{index,area:width*height,priority:Number(!!img.closest('article,main,[role="main"]'))+2*Number(/공고|채용|poster|ANYBOARDVIEWIMAGE/i.test(label))}]
  })).catch(()=>[])
  for(const item of items)candidates.push({...item,image:images.nth(item.index)})
 }
 candidates.sort((a,b)=>b.priority-a.priority||b.area-a.area)
 for(const {image} of candidates.slice(0,4)){
  try{
   await image.scrollIntoViewIfNeeded({timeout:2500})
   const encoded=await image.evaluate(async img=>{
    await Promise.race([img.decode(),new Promise((_,reject)=>setTimeout(()=>reject(Error('image timeout')),3000))])
    if(!img.naturalWidth||img.naturalWidth*img.naturalHeight>12000000)return
    const canvas=document.createElement('canvas')
    canvas.width=img.naturalWidth
    canvas.height=img.naturalHeight
    canvas.getContext('2d').drawImage(img,0,0)
    try{return canvas.toDataURL('image/png').split(',')[1]}catch{return 'screenshot'}
   })
   if(!encoded)continue
   const buffer=encoded==='screenshot'?await image.screenshot({timeout:3000}):Buffer.from(encoded,'base64')
   const dates=await readPeriod(buffer,posted)
   if(dates)return dates
  }catch(error){console.warn('Poster OCR skipped',error.name)}
 }
}
module.exports={readPeriod,societyPosterPeriod,posterPeriod}
