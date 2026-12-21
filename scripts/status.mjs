import {labs,build,leader} from '../docs/index.mjs'
export function report(raw,log) {
  const data=build(raw),latest=data.at(-1)
  const delta=(n)=>Object.fromEntries(labs.map(k=>{
    const now=latest[k],prev=data.at(-1-n)[k]
    if(now.score===null||prev.score===null)return [k,null]
    const round=v=>Math.round(v*1e5)/1e5
    return [k,{points:round(now.score-prev.score),
      sentimentPoints:round((now.sentiment-prev.sentiment)*.75),
      marketPoints:round((now.market-prev.market)*.25)}]
  }))
  const current=Object.fromEntries(labs.map(k=>[k,{...latest[k],eligible:raw.at(-1)[k].eligible,
    quality:raw.at(-1)[k].quality,coverage:raw.at(-1)[k].coverage}]))
  const daily=delta(1),weekly=delta(7)
  const alerts=labs.filter(k=>Math.abs(daily[k]?.points)>=5||Math.abs(weekly[k]?.points)>=10)
  const first=leader(latest),prior=leader(data.at(-2))
  return {through:latest.date,timeZone:'America/Los_Angeles',finalClose:'2026-12-30',
    contract:'KXLLM1-26DEC31',weights:{sentiment:.75,market:.25},
    complete:labs.every(k=>current[k].score!==null),leader:first,priorLeader:prior,
    leaderChanged:!!first&&!!prior&&first!==prior,alerts,current,daily,weekly,
    lastRevision:log.at(-1)?.observedPT??null}
}
