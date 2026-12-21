import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {build,labs,leader,signals,blend,audit,fixedMix,eventTest} from '../docs/index.mjs'
import {plot} from '../docs/plot.mjs'
const get=f=>readFileSync(new URL('../docs/data/'+f,import.meta.url),'utf8')
const read=f=>JSON.parse(get(f+'.json'))
// Reconstruct and test the release edition separately from the current data.
import {report} from '../scripts/status.mjs'
const live=read('daily'),changes=read('revisions')
const original=structuredClone(live)
for(const edition of changes.slice().reverse())for(const c of edition.changes.slice().reverse()){
  const prior=original.find(d=>d.date===c.date)[c.lab]
  assert.deepEqual({sentiment:prior.sentiment,eligible:prior.eligible},c.revised)
  Object.assign(prior,c.previous)
}
const raw=original.slice(0,180),rows=build(raw),events=read('events'),{labels}=read('labels')
test('2026 data, quoted bounds and omissions',()=>{
  assert.equal(rows.length,180)
  assert.equal(rows[0].date,'2026-06-24')
  assert.equal(rows.at(-1).date,'2026-12-20')
  let gaps=0,prices=0,thin=0
  for(const [i,r] of rows.entries())for(const k of labs){
    const d=raw[i][k]
    assert.equal(d.quotes.length,3)
    assert.ok(d.hours>0&&d.hours<=25)
    if(r[k].market==null) prices++
    if(r[k].sentiment==null) thin++
    if(r[k].score==null)gaps++
    else assert.ok(r[k].score>=0&&r[k].score<=100)
  }
  assert.deepEqual([gaps,prices,thin],[10,7,3])
  assert.throws(()=>build([raw[0],raw[2]]))
})
test('quality floor, quote median, spread, invalid price and crossed market',()=>{
  const s={...raw.at(-1).claude}
  const calc=(quotes,volume=100)=>signals({...s,quotes,volume}).market
  assert.equal(calc([[90,91],[0,8],[9,11]]),10)
  assert.equal(calc([[90,91],[0,8],null]),47.25)
  assert.equal(calc([[1,10],[10,9],[100,100]]),null)
  assert.equal(calc([[101,101],[1,1],null]),null)
  assert.equal(calc([[1,1],[1,2],[1,3]],99),null)
  assert.equal(signals({...s,eligible:4}).sentiment,null)
  assert.equal(signals({...s,quality:'partial_coverage'}).sentiment,null)
  assert.equal(blend({market:null,sentiment:80}),null)
  assert.equal(blend({market:null,sentiment:80},0),80)
  assert.throws(()=>blend({},101))
})
test('36 readings from the public chart and selected Kalshi trades',()=>{
  const values=[[66,66,63,57,57,58,54,56,58],[57,56,57,58,61,57,54,47,46],[72,75,72,73,72,75,71,72,73],[47,50,51,52,51,47,53,47,46]]
  labs.forEach((k,i)=>assert.deepEqual(rows.slice(-9).map(r=>r[k].sentiment),values[i]))
  assert.deepEqual(labs.map(k=>rows.at(-4)[k].trade),[66.8,21.5,10.9,0.6])
  assert.deepEqual(labs.map(k=>rows.at(-1)[k].trade),[77.5,14,6,0.5])
  assert.deepEqual(labs.map(k=>rows.at(-1)[k].score),[62.4,38.1,56.5875,34.6375])
  assert.equal(leader(rows.at(-1)),'chatgpt')
  assert.equal(leader(rows.at(-1),0),'gemini')
  assert.equal(leader({...rows.at(-1),grok:rows.at(-1).chatgpt}),null)
})
test('seven-day horizon, revisions and full backtest',()=>{
  for(const [period,expected] of [[rows,[171,142,84,81]],[rows.filter(r=>r.date>=fixedMix),[83,68,56,50]]]){
    const a=audit(period)
    assert.deepEqual([a.base,a.tests,a.hits,a.baseline],expected)
    assert.deepEqual(audit(build(live).filter(r=>r.date>=period[0].date)),read('backtest')[period[0].date]['25'])
    assert.equal(audit(period.slice(0,7)).tests,0)
  }
  assert.equal(get('aura.csv').trim().split('\n').length,1+4*live.length)
  assert.equal(audit(rows,25,true).same,170)
})
test('editorial sources and separate breadth study',()=>{
  assert.equal(events.filter(e=>!e[5]).length,18)
  assert.equal(events.filter(e=>e[4].startsWith('https://every.to/')).length,18)
  events.forEach((e,i)=>assert.equal(Boolean(labels['e'+i]),!e[5]))
  assert.equal(read('reactions').length,10)
  assert.equal(Object.keys(labels).length,28)
  const signed=eventTest(rows,events,labels)
  assert.equal(signed.length,4)
  assert.equal(signed.filter(e=>e.match).length,2)
  const b=read('breadth')
  assert.equal(Object.values(b.agreement).reduce((a,n)=>a+n),b.accounts)
  assert.equal(b.accounts,106)
  assert.equal(b.agreement.critical,30)
})
test('chart handles all ranges, signals, gaps and small screens',()=>{
  for(const width of [270,410,1100])for(const key of ['market','sentiment','score'])for(const len of [7,30,90,180]){
    const g=plot({width,height:300,rows:rows.slice(-len),visible:labs,key,events:[]})
    assert.doesNotMatch(g.body,/NaN|undefined|Infinity/)
    assert.equal(g.idx(g.x(len-1)),len-1)
    assert.equal(g.idx(g.x(0)),0)
  }
})

test('live publication and attribution',()=>{
  const status=read('status')
  assert.deepEqual(status,report(live,changes))
  assert.ok(status.complete)
  assert.equal(status.through,read('backtest').through)
  assert.ok(status.through<=status.finalClose)
  const data=build(live)
  for(const row of data.slice(179))for(const k of labs){
    const v=row[k]
    assert.ok(Number.isFinite(v.score))
    assert.ok(Math.abs(v.score-.75*v.sentiment-.25*v.market)<1e-6)
  }
  for(const k of labs)for(const period of ['daily','weekly']){
    const m=status[period][k]
    if(m)assert.ok(Math.abs(m.points-m.sentimentPoints-m.marketPoints)<1e-6)
  }
  const csv=get('aura.csv').trim().split('\n').slice(1)
  csv.forEach((line,i)=>{
    const [date,lab,score]=line.split(',')
    assert.equal(date,data[Math.floor(i/4)].date)
    assert.equal(lab,labs[i%4])
    assert.equal(score,String(data[Math.floor(i/4)][lab].score??''))
  })
})
