import {DurableObject} from 'cloudflare:workers'
import {dayPT,shift,watch,closeDays,publishable,failure,contexts} from './collect.mjs'
import {canReceive,ingest,delivery} from './social.mjs'
import {labs} from '../docs/index.mjs'
import {csv,edition,scorecard} from './edition.mjs'
import {usageDay,nextUsage} from './choice.mjs'
import reports from '../docs/data/use.json'
import seed from '../docs/data/daily.json'
const endpoints=['/api/social','/api/index','/api/watch','/api/daily','/api/status','/api/daily.csv','/api/forecasts','/api/health']
const json=obj=>JSON.stringify(obj)
export class Observations extends DurableObject {
  constructor(ctx,env){
    super(ctx,env)
    this.db=ctx.storage.sql
    this.db.exec('CREATE TABLE IF NOT EXISTS records (kind TEXT, k TEXT, body TEXT, PRIMARY KEY(kind,k))')
  }
  fetchOne(kind,k='current'){
    const row=this.db.exec('SELECT body FROM records WHERE kind=? AND k=?',kind,k).toArray()[0]
    return row?JSON.parse(row.body):null
  }
  list(kind){
    return this.db.exec('SELECT body FROM records WHERE kind=? ORDER BY k',kind).toArray().map(x=>JSON.parse(x.body))
  }
  save(kind,value,key='current'){
    this.db.exec('INSERT OR REPLACE INTO records(kind,k,body) VALUES(?,?,?)',kind,key,json(value))
  }
  through(){return this.db.exec("SELECT MAX(k) AS latest FROM records WHERE kind='daily'").one().latest||seed.at(-1).date}
  index(){
    return edition(seed.concat(this.list('daily')),reports.concat(this.list('usage')),this.list('social'))
  }
  async tick(){
    if(this.running)return this.running
    this.running=this.refresh().finally(()=>{this.running=null})
    return this.running
  }
  async refresh(){
    const now=Date.now(),today=dayPT(now)
    const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'America/Los_Angeles',hour:'2-digit',hourCycle:'h23'}).format(now))
    const due=shift(today,hour>=8?-1:-2)
    const issues=[]
    let previous=this.fetchOne('watch'),through=this.through()
    const probingTone=!this.fetchOne('probe')&&through>=due
    let doubleBatch=false
    if(probingTone){
      try{
        const [sample]=await closeDays(shift(through,-1),through)
        if(labs.every(k=>sample[k]?.sentiment!=null))this.save('probe',{date:through,checkedAt:new Date(now).toISOString()})
        else issues.push('Daily source probe incomplete')
      }catch(e){issues.push('Daily source probe '+failure(e))}
    }
    const collectingDaily=through<due
    if(collectingDaily){
      try{
        const additions=await closeDays(through,due)
        // A long outage can span an entire batch. Require a later complete
        // close before representing the whole failed interval as gaps.
        let recovered=false
        if(additions.at(-1)?.date<due&&!publishable(additions).length){
          doubleBatch=true
          const current=await closeDays(shift(due,-1),due)
          recovered=publishable(current).length===1
        }
        const ready=publishable(additions,recovered)
        if(ready.length<additions.length)issues.push('Incomplete sentiment '+additions[ready.length].date)
        for(const r of ready){
          if(r.date!==shift(this.through(),1))throw Error('Nonconsecutive')
          this.save('daily',r,r.date)
        }
      }catch(e){issues.push('Daily error '+(e.message.match(/^HTTP \d+$/)?.[0]||'validation'))}
    }
    through=this.through()
    if(through<due)issues.push('Daily close overdue')
    // Stage use from 6 a.m. Pacific. Avoid stacking HN and daily tone calls.
    const end=reports.at(-1).date
    const target=shift(today,hour>=6?-1:-2)
    const stored=this.db.exec("SELECT k FROM records WHERE kind='usage' AND k>=?",shift(target,-13)).toArray()
    const nextUse=nextUsage(end,target,new Set(stored.map(r=>r.k)),Math.floor(now/900000))
    const probeUse=!this.fetchOne('useProbe')
    const readingUse=!collectingDaily&&!probingTone&&(nextUse||probeUse)
    if(readingUse){
      try{
        const sample=await usageDay(nextUse||end)
        if(nextUse)this.save('usage',sample,nextUse)
        this.save('useProbe',{date:sample.date,scanned:sample.scanned,checkedAt:new Date(now).toISOString()})
      }catch(e){issues.push('HN collection '+failure(e))}
    }
    // Legacy market outages never gate tone. Retry failed downloads only,
    // leaving both measured tone and previously accepted price fields frozen.
    const pending=!collectingDaily&&!probingTone&&!readingUse&&due<='2027-01-07'?this.db.exec("SELECT body FROM records WHERE kind='daily' AND k<='2026-12-30' AND body LIKE '%marketMissing%' ORDER BY k").toArray():[]
    for(const rec of pending.length?[pending[Math.floor(now/900000)%pending.length]]:[]){
      const r=JSON.parse(rec.body)
      try{
        const [repair]=await closeDays(shift(r.date,-1),r.date)
        for(const k of labs)if(r[k].marketMissing&&!repair[k].marketMissing){
          const {hours,volume,quotes,lastTrade,ohlc}=repair[k]
          Object.assign(r[k],{hours,volume,quotes,lastTrade,ohlc})
          delete r[k].marketMissing
        }
        this.save('daily',r,r.date)
      }catch{}
      if(labs.some(k=>r[k].marketMissing))issues.push('Missing legacy market '+r.date)
    }
    const snapshot=this.fetchOne('context')
    if(!doubleBatch&&(!snapshot||snapshot.through!==through||Math.floor(Date.parse(snapshot.asOf)/3600000)<Math.floor(now/3600000))){
      try{this.save('context',await contexts(now,through))}
      catch(e){issues.push('Source details '+failure(e))}
    }
    if(!previous||Date.parse(previous.hour)<Math.floor(now/3600000)*3600000||previous.issues.length){
      try{
        const hourly=await watch(now,previous)
        this.save('watch',hourly)
        if(hourly.forecast){
          this.save('forecast',{hour:hourly.hour,asOf:hourly.checkedAt,score:hourly.forecast.score,
            families:hourly.forecast.families,questions:hourly.forecast.questions,
            outcomes:hourly.forecast.outcomes,issues:hourly.issues,kalshi:hourly.markets,
            candidates:hourly.forecast.candidates},hourly.hour)
        }
        previous=hourly
      }catch{issues.push('Hourly collection failed')}
    }
    const card=scorecard(this.index().rows)
    if(card.through<due)issues.push('Composite close overdue')
    const status={xDays:card.xDays,weights:card.weights,through:card.through,toneThrough:through,due,moves:card.moves,version:card.version,
      probe:this.fetchOne('probe'),useProbe:this.fetchOne('useProbe'),ranAt:new Date(now).toISOString(),hour:previous?.hour||null,
      issues:[...new Set([...issues,...(previous?.issues||[])])]}
    this.save('health',status)
    return status
  }
  acceptSample(record){
    const day=record.date
    if(this.fetchOne('social',day))return {status:409,error:'Already recorded'}
    if(!canReceive(day,this.through(),Date.now()))return {status:409,error:'Closed or outside collection window'}
    this.save('social',record,day)
    return {status:201,day,counts:labs.map(k=>record.labs[k].count)}
  }
  async read(path){
    if(path==='/api/social')return {samples:this.list('social')}
    const health=this.fetchOne('health')
    if(path==='/api/health'){
      // Bootstrap exactly once for this collector version. Requests cannot
      // set parameters, schedule additional work or trigger repeated retries.
      const revision='x-v0.4.1'
      if(!this.fetchOne('bootstrap',revision)){
        this.save('bootstrap',{at:Date.now()},revision)
        this.ctx.waitUntil(this.tick())
      }
      const now=Date.now()
      return health&&{...health,xDelivery:delivery(now,this.through(),this.fetchOne('social',shift(dayPT(now),-1)))}
    }
    if(path==='/api/watch'){
      const h=this.fetchOne('watch')
      return h?{...h,context:this.fetchOne('context'),issues:health?.issues||h.issues,through:health?.through}:null
    }
    if(path==='/api/forecasts'){
      return this.db.exec("SELECT body FROM records WHERE kind='forecast' ORDER BY k DESC LIMIT 168").toArray().map(r=>JSON.parse(r.body))
    }
    if(path==='/api/daily')return seed.concat(this.list('daily'))
    const data=this.index()
    if(path==='/api/index')return {daily:data.daily,usage:data.usage,social:data.social}
    if(path==='/api/daily.csv')return csv(data)
    const card=scorecard(data.rows)
    for(const k of labs)card.current[k].posts=data.daily.at(-1)[k].eligible
    return {...card,health}
  }
}
export default {
  async scheduled(controller,env,ctx){
    const status=await ctx.exports.Observations.getByName('aura').tick()
    console.log(json(status))
  },
  async fetch(request,env,ctx){
    const u=new URL(request.url)
    if(u.hostname==='www.labauraindex.com'){
      u.hostname='labauraindex.com';u.protocol='https:'
      return Response.redirect(u.href,301)
    }
    if(request.method==='POST'&&u.pathname==='/api/social'&&u.protocol==='https:'&&u.hostname==='labauraindex.com'&&!u.search){
      return ingest(request,()=>ctx.exports.Observations.getByName('aura'))
    }
    if(!['GET','HEAD'].includes(request.method)||!endpoints.includes(u.pathname))return new Response('Not found',{status:404})
    const key=new Request(u.origin+u.pathname+'?edition=041')
    const cache=caches.default
    const hit=['/api/health','/api/social'].includes(u.pathname)?null:await cache.match(key)
    if(hit)return hit
    const data=await ctx.exports.Observations.getByName('aura').read(u.pathname)
    if(!data)return new Response('Waiting for first check',{status:503})
    const isCsv=u.pathname.endsWith('.csv')
    const response=new Response(isCsv?data:json(data),{headers:{
      'Content-Type':isCsv?'text/csv; charset=utf-8':'application/json; charset=utf-8',
      'Cache-Control':['/api/health','/api/social'].includes(u.pathname)?'no-store':'public, max-age=60, s-maxage=120','X-Content-Type-Options':'nosniff',
      'Access-Control-Allow-Origin':'*'}})
    if(!['/api/health','/api/social'].includes(u.pathname))ctx.waitUntil(cache.put(key,response.clone()))
    return response
  }
}
