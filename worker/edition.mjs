import {comparisonMedia,kitUrl} from '../docs/media.mjs'
import {measure,labs,move,round1,standings,weights,breakdown} from '../docs/index.mjs'

export function edition(daily,usage,social=[]){
  const rows=measure(daily,usage,{social})
  // Keep a common end date. Never substitute the tone series for missing use.
  let n=rows.length
  while(n&&labs.some(k=>rows[n-1][k].aura==null))n--
  if(!n)throw Error('No complete index')
  return {social:social.filter(d=>d.date<=rows[n-1].date),daily:daily.slice(0,n),usage:usage.filter(d=>d.date<=rows[n-1].date),rows:rows.slice(0,n)}
}
export function scorecard(rows){
  const i=rows.length-1,r=rows[i]
  const comparison=(k,days)=>{
    const d=breakdown(rows,i,k,days)
    if(!d)return null
    return {days,start:rows[i-days].date,from:rows[i-days][k].aura,to:r[k].aura,...d,
      xDaysBefore:rows[i-days][k].xDays,xDaysAfter:r[k].xDays,
      media:comparisonMedia(k,r.date,days),
      card:'https://labauraindex.com/?lab='+k+'&day='+r.date+'&days='+days+'#cards'}
  }
  const current=Object.fromEntries(standings(r).map(({k,rank})=>{
    const v=r[k]
    return [k,{score:v.aura,rank,daily:move(rows,i,k,1),weekly:move(rows,i,k),monthly:move(rows,i,k,30),
      comparisons:{daily:comparison(k,1),weekly:comparison(k,7),monthly:comparison(k,30)},
      x:v.x==null?null:round1(v.x),xAdjustment:v.xAdjustment,xCount:v.xCount,xSeen:v.xSeen,tone:v.sentiment,reports:v.reports,total:v.total,reportedUse:round1(v.pull)}]
  }))
  const moves=labs.flatMap(k=>Math.abs(current[k].daily)>=5?[{lab:k,change:current[k].daily}]:[])
  const v=r[labs[0]]
  const mix=Object.fromEntries(Object.entries(weights(v)).map(([k,w])=>[k,round1(w)]))
  return {through:r.date,artKit:kitUrl,version:'0.4.1',metric:'Aura · '+mix.tone+'% tone + '+mix.use+'% reported use + '+mix.x+'% direct X',weights:mix,xDays:v.xDays,current,moves}
}
export function csv({daily,rows}){
  const lines=['day_pt,product,aura,change_1d,change_7d,change_30d,tone,eligible_posts,reported_use_score,reports_14d,total_reports_14d,sample_status,legacy_blend,kalshi_2026_market,x_score,x_days,x_evaluated,x_seen,x_weight_pct,x_adjustment']
  for(const [i,r] of rows.entries())for(const k of labs){
    const v=r[k],raw=daily[i][k]
    lines.push([r.date,k,v.aura,move(rows,i,k,1),move(rows,i,k),move(rows,i,k,30),v.sentiment,raw.eligible,
      v.pull,v.reports,v.total,raw.quality,v.score,v.market,v.x,v.xDays,v.xCount,v.xSeen,weights(v).x,v.xAdjustment].join(','))
  }
  return lines.join('\n')+'\n'
}
