import test from 'node:test'
import assert from 'node:assert/strict'
import {screenCatalog,basket} from '../worker/markets.mjs'
import {measured,publishable,dayBar,dayPT,shift} from '../worker/collect.mjs'
import {readFileSync} from 'node:fs'
const now=Date.parse('2026-12-21T18:00Z')
function event(description,n,endDate='2027-01-01T04:59Z'){
  return {slug:'best-ai-lab-'+n,endDate,active:true,closed:false,volume24hr:1000,liquidity:9000,
    markets:['OpenAI','Anthropic','Google','SpaceXAI'].map(groupItemTitle=>({
      active:true,closed:false,acceptingOrders:true,groupItemTitle,bestBid:.15,bestAsk:.17,description}))}
}
test('reject missing and crossed quotes, incompatible rules, unrelated ranks and illiquid books',()=>{
  const events=Array.from({length:6},(_,i)=>event('Text Arena',i))
  events[0].markets.pop()
  events[1].markets[0].bestBid=.19
  events[2].markets[2].description='unrelated'
  events[3].slug='second-best-ai-lab'
  events[4].liquidity=10
  events[5].markets.push(events[5].markets[0])
  const r=screenCatalog({events},now)
  assert.equal(r.excluded.length,6)
  assert.equal(r.excluded[0].mid.gemini,16)
  assert.equal(r.excluded[1].mid.chatgpt,undefined)
  assert.equal(basket(r,{},now).score,null)
})
test('duplicate venues and closing dates cannot increase a family weight',()=>{
  const a=event('Text Arena',1),b=event('Vals RSI',2),c=event('Agent Arena Leaderboard',3)
  const catalog=screenCatalog({events:[a,a,b,c]},now)
  const k=Object.fromEntries(['gemini','chatgpt','grok','claude'].map(id=>[id,{mid:22}]))
  const out=basket(catalog,k,now)
  assert.equal(out.candidates.length,4)
  assert.equal(out.families.length,3)
  assert.equal(out.families.find(x=>x.family==='Text Arena').selected,'2026-12-31')
  assert.equal(out.score.gemini,17)
  const d=event('Text Arena',4,'2027-01-20T15:00Z')
  assert.equal(basket(screenCatalog({events:[a,b,c,d]},now),k,now).score.grok,16)
  assert.equal(basket(screenCatalog({events:[a,b]},now),k,now).score,null)
})
test('reject partial daily samples and wrong Pacific day boundaries',()=>{
  const x={period_start:'2026-12-20T08:00Z',score:50,eligible_posts:5,classification_coverage:1,score_basis_status:'measured',queued_posts:0,failed_posts:0}
  assert.equal(measured(x,'2026-12-20').sentiment,50)
  for(const invalid of [{queued_posts:1},{eligible_posts:4},{classification_coverage:.99},{score:null},{period_start:'2026-12-20T07:00Z'}])assert.throws(()=>measured({...x,...invalid},'2026-12-20'))
  assert.equal(dayPT(Date.parse('2026-12-20T07:00Z')),'2026-12-19')
  assert.equal(shift('2026-12-31',1),'2027-01-01')
})
test('DST days have 25 or 23 hours and incomplete OHLC stays blank',()=>{
  for(const [day,offset,length] of [['2026-11-01',7,25],['2026-03-08',8,23]]){
    const map=new Map()
    for(let i=1;i<=length;i++)map.set(Date.parse(day)/1000+(offset+i)*3600,{volume_fp:2,price:{open_dollars:.15,high_dollars:.18,low_dollars:.11,close_dollars:.16}})
    assert.deepEqual(dayBar(map,day).ohlc,[15,18,11,16])
    map.delete(map.keys().next().value)
    assert.equal(dayBar(map,day).ohlc,null)
  }
})
test('candle archive matches the same-day final trade',()=>{
  const read=name=>JSON.parse(readFileSync('docs/data/'+name+'.json'))
  const data=read('daily'),candles=read('candles')
  let n=0
  for(const r of data)for(const k of ['gemini','chatgpt','grok','claude']){
    const bar=candles[r.date]?.[k]
    if(bar){assert.equal(bar[3],r[k].lastTrade);n++}
  }
  assert.equal(n,428)
})

test('recovery preserves a missing historical date, never releases an incomplete latest date',()=>{
  const day=x=>Object.fromEntries(['claude','grok','chatgpt','gemini'].map(k=>[k,{sentiment:x}]))
  const rows=[day(70),day(null),day(50),day(null)]
  assert.deepEqual(publishable(rows),rows.slice(0,3))
  assert.deepEqual(publishable([day(null)]),[])
  assert.deepEqual(publishable([day(null)],true),[day(null)])
})

import {build,weeklyTest,sampleCoverage} from '../docs/index.mjs'
import {series} from '../docs/observations.mjs'
test('weekly splits reconcile to the full test and sample floors reduce coverage',()=>{
  const raw=JSON.parse(readFileSync('docs/data/daily.json')),rows=build(raw),days=weeklyTest(rows)
  assert.deepEqual(['n','mix','tone'].map(k=>days.reduce((a,d)=>a+d[k],0)),[142,84,81])
  assert.deepEqual([5,20,50,100].map(n=>sampleCoverage(raw,n)),[177,165,77,0])
  for(const r of rows)r.claude.aura=r.claude.sentiment
  assert.deepEqual(series(rows,raw,{},'claude','day').at(-1).v,[47,47,45,45])
  const week=series(rows,raw,{},'claude','week').at(-1)
  assert.equal(week.day,'2026-12-14')
  assert.equal(week.end,'2026-12-20')
  assert.equal(week.v[3],45)
  rows.at(-3).claude.aura=null
  assert.equal(series(rows,raw,{},'claude','week').at(-1).v,null)
})

import {sampleContext} from '../worker/collect.mjs'
import {mixRows} from '../docs/evidence.mjs'
test('preserve source percentages as volume only, with an isolated provisional reading',()=>{
  const close={score:73,classification_coverage:1,score_basis_status:'measured',eligible_posts:58,total_posts:63,queued_posts:0,failed_posts:0,period_start:'2026-12-20T08:00Z'}
  const live={...close,period_start:'2026-12-21T08:00Z',score:71,total_posts:27,eligible_posts:27}
  const mix=[{source:'appstore',count:994},{source:'twitter',count:371},{source:'reddit',count:347},{source:'bluesky',count:450},{source:'hackernews',count:199}]
  const result=sampleContext([close,live],mix,'2026-12-21','2026-12-20')
  assert.equal(result.closed.score,73)
  assert.equal(result.provisional.score,71)
  assert.equal(mixRows(result.sources)[0].pct.toFixed(1),'42.1')
  assert.equal(mixRows({bluesky:4,another:2})[1].label,'Other')
  assert.equal(sampleContext([close,{...live,queued_posts:1}],mix,'2026-12-21','2026-12-20').provisional,null)
  assert.equal(sampleContext([close,live,live],mix,'2026-12-21','2026-12-20').provisional,null)
  assert.throws(()=>sampleContext([],[...mix,mix[1]],'2026-12-21','2026-12-20'))
})
