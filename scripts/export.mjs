import {readFileSync, writeFileSync} from 'node:fs'
import {build,labs,fixedMix,audit,eventTest} from '../docs/index.mjs'
const file=name=>new URL('../docs/data/'+name,import.meta.url)
const get=name=>JSON.parse(readFileSync(file(name+'.json')))
const raw=get('daily'),rows=build(raw)
const csv=['date_pt,product,aura,sentiment,market,last_trade,eligible_posts,source_status,reported_hours,volume']
for(const [i,r] of rows.entries()) for(const k of labs) {
  const {score,sentiment,market,trade}=r[k],d=raw[i][k]
  csv.push([r.date,k,score,sentiment,market,trade,d.eligible,d.quality,d.hours,d.volume].join(','))
}
writeFileSync(file('aura.csv'),csv.join('\n')+'\n')
const stats={through:rows.at(-1).date,every:eventTest(rows,get('events'),get('labels').labels)}
for(const period of [rows,rows.filter(r=>r.date>=fixedMix)]) {
  stats[period[0].date]=Object.fromEntries([0,10,20,25,33,50,100,'trade'].map(w=>[w,audit(period,w==='trade'?25:w,w==='trade')]))
}
writeFileSync(file('backtest.json'),JSON.stringify(stats,null,2)+'\n')
import {report} from './status.mjs'
writeFileSync(file('status.json'),JSON.stringify(report(raw,get('revisions')),null,2)+'\n')
