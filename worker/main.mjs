import {DurableObject} from 'cloudflare:workers'
import {dayPT,shift,watch,closeDays,publishable,failure,contexts} from './collect.mjs'
import {build,labs} from '../docs/index.mjs'
import seed from '../docs/data/daily.json'
const endpoints=['/api/watch','/api/daily','/api/status','/api/daily.csv','/api/forecasts','/api/health']
const json=obj=>JSON.stringify(obj)
const csv=raw=>{
  const values=['day_pt,product,aura_tone,eligible_posts,sample_status,legacy_blend,kalshi_2026_market']
  for(const [i,r] of build(raw).entries())for(const k of labs){
    values.push([r.date,k,r[k].sentiment,raw[i][k].eligible,raw[i][k].quality,r[k].score,r[k].market].join(','))
  }
  return values.join('\n')+'\n'
}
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
    if(!this.fetchOne('probe')&&through>=due){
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
    // Legacy market outages never gate tone. Retry failed downloads only,
    // leaving both measured tone and previously accepted price fields frozen.
    const pending=!collectingDaily&&due<='2027-01-07'?this.db.exec("SELECT body FROM records WHERE kind='daily' AND k<='2026-12-30' AND body LIKE '%marketMissing%' ORDER BY k").toArray():[]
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
    if(!snapshot||snapshot.through!==through||Math.floor(Date.parse(snapshot.asOf)/3600000)<Math.floor(now/3600000)){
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
    const latest=this.fetchOne('daily',through)||seed.at(-1)
    const prior=this.fetchOne('daily',shift(through,-1))||seed.find(s=>s.date===shift(through,-1))
    const moves=labs.flatMap(k=>{
      const a=latest[k].sentiment,b=prior?.[k].sentiment
      return a!=null&&b!=null&&Math.abs(a-b)>=5?[{lab:k,change:a-b}]:[]
    })
    const status={through,due,moves,probe:this.fetchOne('probe'),ranAt:new Date(now).toISOString(),hour:previous?.hour||null,
      issues:[...new Set([...issues,...(previous?.issues||[])])]}
    this.save('health',status)
    return status
  }
  async read(path){
    const health=this.fetchOne('health')
    if(path==='/api/health'){
      // Bootstrap exactly once for this collector version. Requests cannot
      // set parameters, schedule additional work or trigger repeated retries.
      const revision='source-context-1'
      if(!this.fetchOne('bootstrap',revision)){
        this.save('bootstrap',{at:Date.now()},revision)
        this.ctx.waitUntil(this.tick())
      }
      return health
    }
    if(path==='/api/watch'){
      const h=this.fetchOne('watch')
      return h?{...h,context:this.fetchOne('context'),issues:health?.issues||h.issues,through:this.through()}:null
    }
    if(path==='/api/forecasts'){
      return this.db.exec("SELECT body FROM records WHERE kind='forecast' ORDER BY k DESC LIMIT 168").toArray().map(r=>JSON.parse(r.body))
    }
    const raw=seed.concat(this.list('daily'))
    if(path==='/api/daily')return raw
    if(path==='/api/daily.csv')return csv(raw)
    const r=raw.at(-1),prev=raw.at(-8)
    return {through:r.date,version:'0.2.1',metric:'LLM Vibes daily tone',current:Object.fromEntries(labs.map(k=>{
      const v=r[k].sentiment,b=prev[k].sentiment
      return [k,{score:v,posts:r[k].eligible,weekly:v==null||b==null?null:v-b}]
    })),health}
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
    if(!['GET','HEAD'].includes(request.method)||!endpoints.includes(u.pathname))return new Response('Not found',{status:404})
    const key=new Request(u.origin+u.pathname)
    const cache=caches.default
    const hit=u.pathname==='/api/health'?null:await cache.match(key)
    if(hit)return hit
    const data=await ctx.exports.Observations.getByName('aura').read(u.pathname)
    if(!data)return new Response('Waiting for first check',{status:503})
    const isCsv=u.pathname.endsWith('.csv')
    const response=new Response(isCsv?data:json(data),{headers:{
      'Content-Type':isCsv?'text/csv; charset=utf-8':'application/json; charset=utf-8',
      'Cache-Control':'public, max-age=60, s-maxage=120','X-Content-Type-Options':'nosniff',
      'Access-Control-Allow-Origin':'*'}})
    if(u.pathname!=='/api/health')ctx.waitUntil(cache.put(key,response.clone()))
    return response
  }
}
