import {labs} from '../docs/index.mjs'
const symbols={OpenAI:'chatgpt',Anthropic:'claude',Google:'gemini',xAI:'grok',SpaceXAI:'grok'}
const finite=Number.isFinite
const round=x=>Math.round(x*1e5)/1e5
const median=xs=>{const x=xs.slice().sort((a,b)=>a-b),i=x.length>>1;return x.length%2?x[i]:(x[i-1]+x[i])/2}
const byLab=f=>Object.fromEntries(labs.map(k=>[k,round(f(k))]))
export function classify(e){
  if(!/^[a-z0-9-]{3,180}$/.test(e.slug)||!/^(which-company-has(-the)?-best-(ai-|code-arena-webdev-ai-)|best-ai-)/.test(e.slug))return null
  const d=e.markets[0].description?.slice(0,450)||''
  if(/second.highest|third.highest|ranked (second|third)/i.test(d))return null
  if(/\bAgent Arena Leaderboard\b/i.test(d))return 'Agent Arena'
  if(/LiveBench/i.test(d)&&/coding/i.test(d))return 'LiveBench Coding'
  if(/Vals RSI/i.test(d))return 'Vals RSI'
  if(/Vals Science/i.test(d))return 'Vals Science'
  if(/Vals Index/i.test(d))return 'Vals Index'
  if(/Code Arena \| WebDev/i.test(d))return 'Code Arena WebDev'
  if(/Text Arena|Chatbot Arena LLM/i.test(d))return 'Text Arena'
  return null
}
export function screenCatalog(feed,now){
  if(!Array.isArray(feed?.events)||!feed.events.length)throw Error('Empty catalog')
  const rejected={},included=[],seen=new Set(),excluded=[]
  const reject=(e,why,mid)=>{rejected[why]=(rejected[why]||0)+1
    if(/^[a-z0-9-]{3,180}$/.test(e.slug))excluded.push({slug:e.slug,why,mid})}
  let questions=0,outcomes=0
  for(const e of feed.events){
    if(e.closed!==false||!e.active||!e.markets?.length||seen.has(e.slug))continue
    seen.add(e.slug)
    questions++;outcomes+=e.markets.length
    const family=classify(e)
    if(!family){reject(e,'Different question or settlement rule');continue}
    const days=(Date.parse(e.endDate)-now)/86400000
    if(!(days>=7&&days<=60)){reject(e,'Outside 7–60 days');continue}
    const books={}
    let duplicate=false
    for(const m of e.markets){
      const lab=Object.hasOwn(symbols,m.groupItemTitle)&&symbols[m.groupItemTitle]
      if(!lab||m.closed!==false||!m.active||!m.acceptingOrders)continue
      if(books[lab]||classify({...e,markets:[m]})!==family)duplicate=true
      books[lab]=[m.bestBid,m.bestAsk]
    }
    if(duplicate){reject(e,'Ambiguous lab or settlement rule');continue}
    if(!(e.volume24hr>=100&&e.liquidity>=5000)){reject(e,'Low volume or liquidity');continue}
    const mid={}
    for(const [lab,[bid,ask]] of Object.entries(books)){
      if(finite(bid)&&finite(ask)&&bid>0&&ask<1&&bid<=ask&&ask-bid<=.1200001)mid[lab]=round((bid+ask)*50)
    }
    if(labs.some(k=>!books[k])){reject(e,'Four distinct active labs required',mid);continue}
    if(labs.some(k=>!finite(mid[k]))){reject(e,'Missing or wide two-sided quote',mid);continue}
    included.push({family,slug:e.slug,end:new Date(e.endDate).toLocaleDateString('sv-SE',{timeZone:'America/New_York'}),volume:Math.floor(e.volume24hr),liquidity:Math.floor(e.liquidity),books,mid})
  }
  if(!questions)throw Error('No open events')
  return {questions,outcomes,rejected,included,excluded}
}
export function basket(catalog,kalshi,now){
  const candidates=[...catalog.included]
  const horizon=(Date.parse('2026-12-31T15:00Z')-now)/86400000
  if(horizon>=7&&horizon<=60&&labs.every(k=>finite(kalshi[k]?.mid))){
    candidates.push({family:'Text Arena',slug:'KXLLM1-26DEC31',end:'2026-12-31',mid:byLab(k=>kalshi[k].mid)})
  }
  // Venues with the same benchmark and closing date share one observation.
  const families=[...new Set(candidates.map(x=>x.family))].sort().map(family=>{
    const group=candidates.filter(x=>x.family===family),dates=[...new Set(group.map(c=>c.end))]
    const distance=d=>Math.abs(Date.parse(d+'T17:00Z')-now-30*86400000)
    const selected=dates.sort((a,b)=>distance(a)-distance(b)||a.localeCompare(b))[0]
    const mid=byLab(k=>median(group.filter(c=>c.end===selected).map(c=>c.mid[k])))
    return {family,dates,selected,mid}
  })
  const score=catalog.incomplete||families.length<3?null:byLab(k=>families.reduce((a,f)=>a+f.mid[k],0)/families.length)
  return {...catalog,candidates,families,score,asOf:new Date(now).toISOString()}
}
