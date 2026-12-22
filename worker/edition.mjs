import {measure,labs,move,round1,standings} from '../docs/index.mjs'

export function edition(daily,usage){
  const rows=measure(daily,usage)
  // Keep a common end date. Never substitute the tone series for missing use.
  let n=rows.length
  while(n&&labs.some(k=>rows[n-1][k].aura==null))n--
  if(!n)throw Error('No complete index')
  return {daily:daily.slice(0,n),usage:usage.filter(d=>d.date<=rows[n-1].date),rows:rows.slice(0,n)}
}
export function scorecard(rows){
  const i=rows.length-1,r=rows[i]
  const current=Object.fromEntries(standings(r).map(({k,rank})=>{
    const v=r[k]
    return [k,{score:v.aura,rank,daily:move(rows,i,k,1),weekly:move(rows,i,k),monthly:move(rows,i,k,30),
      tone:v.sentiment,reports:v.reports,total:v.total,reportedUse:round1(v.pull)}]
  }))
  const moves=labs.flatMap(k=>Math.abs(current[k].daily)>=5?[{lab:k,change:current[k].daily}]:[])
  return {through:r.date,version:'0.3.0',metric:'Aura · 60% tone + 40% reported use',current,moves}
}
export function csv({daily,rows}){
  const lines=['day_pt,product,aura,change_1d,change_7d,change_30d,tone,eligible_posts,reported_use_score,reports_14d,total_reports_14d,sample_status,legacy_blend,kalshi_2026_market']
  for(const [i,r] of rows.entries())for(const k of labs){
    const v=r[k],raw=daily[i][k]
    lines.push([r.date,k,v.aura,move(rows,i,k,1),move(rows,i,k),move(rows,i,k,30),v.sentiment,raw.eligible,
      v.pull,v.reports,v.total,raw.quality,v.score,v.market].join(','))
  }
  return lines.join('\n')+'\n'
}
