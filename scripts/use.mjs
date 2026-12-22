// Run from the project root with Node 22+. Emits only daily aggregates.
// HN indexes change over time, so later downloads can differ from the archive.
import {usageDay} from '../worker/choice.mjs'
import {shift,dayPT} from '../worker/collect.mjs'
const [, , start='2026-06-10',end='2026-12-21']=process.argv
for(const d of [start,end])if(!/^\d{4}-\d\d-\d\d$/.test(d)||shift(d,0)!==d)throw Error('Invalid day')
if(start>end||end>=dayPT(Date.now()))throw Error('Use complete Pacific days')
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const data=[]
for(let d=start;d<=end;d=shift(d,1)){
  for(let retry=0;;retry++){
    try{data.push(await usageDay(d));break}
    catch(e){if(retry>=3)throw e;await pause(2000*2**retry)}
  }
  await pause(3000)
}
console.log('[\n'+data.map(d=>JSON.stringify(d)).join(',\n')+'\n]')
