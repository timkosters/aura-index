import {labs} from '../docs/index.mjs'
import {basket,screenCatalog} from './markets.mjs'
const slug={chatgpt:'OAI',claude:'A',gemini:'GOOG',grok:'XAI'}
const vibes='https://trhmcunttvpmylcxjkbd.supabase.co/rest/v1/rpc/'
const client='https://raw.githubusercontent.com/dkships/llm-moods/0a9be34dad2959fe486ae58360f4c6b372800114/src/integrations/supabase/client.ts'
const digest='6e45e1354bf8a756786968aa28930d02b0a0e7efcc557692201fc44e483d0a61'
const kalshi='https://external-api.kalshi.com/trade-api/v2/series/KXLLM1/markets/'
const period=86400000
export const dayPT=ms=>new Date(ms).toLocaleDateString('sv-SE',{timeZone:'America/Los_Angeles'})
export const shift=(day,n)=>new Date(Date.parse(day)+period*n).toISOString().slice(0,10)
const midnight=day=>Date.parse(day)+(dayPT(Date.parse(day)+7*3600000)===day?7:8)*3600000
const finite=x=>Number.isFinite(x)&&x>=0&&x<=100
const hundred=x=>typeof x==='number'||typeof x==='string'&&/^\d+(\.\d+)?$/.test(x)?Math.round(Number(x)*1e6)/1e4:null
const blank=()=>({hours:0,volume:0,quotes:[null,null,null],lastTrade:null})
export function failure(e){
  const message=String(e?.message||'')
  if(/^HTTP \d+$/.test(message))return message
  if(/redirect/i.test(message))return 'redirect'
  if(/timeout|timed out/i.test(message))return 'timeout'
  if(/fetch failed|connection|network/i.test(message))return 'network'
  if(/client changed/i.test(message))return 'client change'
  if(/JSON/i.test(message))return 'format'
  return e?.name==='TypeError'?'type':e?.name==='ReferenceError'?'unsupported':'validation'
}
export async function request(url,init={}){
  const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(18000),...init})
  if(!r.ok)throw Error('HTTP '+r.status)
  return r
}
async function access(){
  const src=await (await request(client)).text()
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(src))
  if(Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('')!==digest)throw Error('Client changed')
  return src.match(/eyJ[.A-Za-z0-9_-]{50,}/)[0]
}
async function rpc(key,name,body){
  return (await request(vibes+name,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(body)})).json()
}
export function measured(r,date){
  if(!r||Date.parse(r.period_start)!==midnight(date)||r.queued_posts!==0||r.failed_posts!==0||
    !finite(r.score)||r.classification_coverage!==1||r.score_basis_status!=='measured'||
    !Number.isSafeInteger(r.eligible_posts)||r.eligible_posts<5)throw Error('Missing or incomplete daily sample')
  return {sentiment:r.score,eligible:r.eligible_posts,coverage:1,quality:'measured'}
}
// Public history and source counts are fetched independently of publication.
// Keep the current day provisional. Source counts cover the last 30 days and
// cannot be treated as the weights in any one day's score.
export function sampleContext(history,mix,today,through){
  const sample=date=>{
    const found=history.filter(r=>Date.parse(r.period_start)===midnight(date))
    if(found.length!==1)return null
    const r=found[0]
    try{measured(r,date)}catch{return null}
    if(!Number.isSafeInteger(r.total_posts)||r.total_posts<r.eligible_posts)return null
    return {date,eligible:r.eligible_posts,total:r.total_posts,score:r.score}
  }
  const sources={}
  for(const r of mix){
    if(!/^[a-z0-9_-]{1,35}$/.test(r.source)||Object.hasOwn(sources,r.source)||r.source==='__proto__'||
       !Number.isSafeInteger(r.count)||r.count<0)throw Error('Invalid source census')
    sources[r.source]=r.count
  }
  if(!Object.values(sources).some(n=>n>0))throw Error('No source data')
  return {sources,closed:sample(through),provisional:today>through?sample(today):null}
}
export async function contexts(now,through){
  const key=await access(),today=dayPT(now)
  const p_since=new Date(midnight(shift(today,-4))).toISOString()
  const p_until=new Date(now).toISOString()
  const entries=await Promise.all(labs.map(async lab=>{
    const ids=await rpc(key,'get_public_model_by_slug',{p_slug:lab})
    if(ids.length!==1||!ids[0]?.id)throw Error('Unexpected product')
    const p_model_id=ids[0].id
    const mix=await rpc(key,'get_source_breakdown',{p_model_id})
    const history=await rpc(key,'get_public_vibes_history',{p_model_id,p_period:'daily',p_since,p_until,p_limit:10})
    return [lab,sampleContext(history,mix,today,through)]
  }))
  return {asOf:new Date(now).toISOString(),through,labs:Object.fromEntries(entries)}
}
async function bars(lab,start,end){
  const ticker='KXLLM1-26DEC31-'+slug[lab]
  const v=await (await request(kalshi+ticker+'/candlesticks?start_ts='+start+'&end_ts='+end+'&period_interval=60')).json()
  if(v.ticker!==ticker||!Array.isArray(v.candlesticks))throw Error('Unexpected contract')
  const map=new Map(v.candlesticks.map(c=>[c.end_period_ts,c]))
  if(map.size!==v.candlesticks.length)throw Error('Duplicate hour')
  return map
}
function book(c){
  const bid=hundred(c?.yes_bid?.close_dollars),ask=hundred(c?.yes_ask?.close_dollars)
  if(!finite(bid)||!finite(ask)||bid>ask)return null
  return [bid,ask]
}
export function dayBar(candles,day){
  const start=midnight(day)/1000,end=midnight(shift(day,1))/1000
  const all=[]
  for(let i=start+3600;i<=end;i+=3600)if(candles.has(i))all.push(candles.get(i))
  const volume=all.reduce((sum,c)=>sum+Number(c.volume_fp),0)
  const trade=all.filter(c=>Number(c.volume_fp)>0)
  const prices=trade.map(c=>['open','high','low','close'].map(k=>hundred(c.price?.[k+'_dollars'])))
  const valid=all.every(c=>Number.isFinite(Number(c.volume_fp))&&c.volume_fp!=null&&Number(c.volume_fp)>=0)&&prices.length&&prices.every(a=>a.every(finite)&&Math.max(...a)===a[1]&&Math.min(...a)===a[2])
  const ohlc=valid&&all.length===(end-start)/3600?[prices[0][0],Math.max(...prices.map(a=>a[1])),Math.min(...prices.map(a=>a[2])),prices.at(-1)[3]]:null
  return {bar:{hours:all.length,volume:Number.isFinite(volume)?+volume.toFixed(4):0,quotes:[7200,3600,0].map(n=>book(candles.get(end-n))),lastTrade:valid?prices.at(-1)[3]:null},ohlc}
}
// A broken feed must not erase today's close. Once the feed recovers, keep
// historical gaps explicit rather than dropping a day or freezing forever.
export function publishable(rows,recovered=false){
  if(recovered)return rows
  const lastComplete=rows.findLastIndex(r=>labs.every(k=>r[k].sentiment!=null))
  return rows.slice(0,lastComplete+1)
}
export async function closeDays(previous,through){
  const dates=[],first=shift(previous,-1)
  for(let d=shift(previous,1);d<=through&&dates.length<55;d=shift(d,1))dates.push(d)
  if(!dates.length)return []
  const key=await access(),out=dates.map(date=>({date}))
  const p_since=new Date(midnight(first)).toISOString()
  const p_until=new Date(midnight(shift(dates.at(-1),1))-1000).toISOString()
  await Promise.all(labs.map(async lab=>{
    const ids=await rpc(key,'get_public_model_by_slug',{p_slug:lab})
    if(ids.length!==1)throw Error('Unexpected product')
    const samples=await rpc(key,'get_public_vibes_history',{p_model_id:ids[0].id,p_period:'daily',p_since,p_until,p_limit:60})
    let prices
    if(dates[0]<='2026-12-30'){
      try{prices=await bars(lab,midnight(dates[0])/1000,Math.min(midnight(shift(dates.at(-1),1)),midnight('2026-12-31'))/1000)}catch{}
    }
    for(const row of out){
      const day=row.date
      const found=samples.filter(r=>Date.parse(r.period_start)===midnight(day))
      let tone
      try {tone=measured(found.length===1?found[0]:null,day)}
      catch{tone={sentiment:null,eligible:null,coverage:null,quality:'unavailable'}}
      const {bar,ohlc}=prices&&day<='2026-12-30'?dayBar(prices,day):{bar:blank(),ohlc:null}
      row[lab]={...tone,...bar,ohlc}
      if(day<='2026-12-30'&&(!prices||!bar.hours))row[lab].marketMissing=true
    }
  }))
  return out
}
const every='https://every.to'
const validLink=/^\/(?:vibe-check|context-window)\/[a-z0-9-]{1,190}$/
function article(path,title,date,today){
  if(!validLink.test(path)||!title||/[<>]/.test(title)||!date||date>today||date<'2026-12-20'||!Number.isFinite(Date.parse(date)))return
  const patterns={gemini:/\b(gemini|deepmind|google)\b/i,claude:/\b(claude|opus|sonnet|anthropic|haiku|fable)\b/i,chatgpt:/\b(openai|codex|chatgpt|gpt)\b/i,grok:/\b(xai|grok)\b/i}
  const hits=labs.filter(k=>patterns[k].test(title+' '+path))
  if(hits.length)return {title:title.trim().slice(0,180),date,url:every+path,labs:hits}
}
async function reviews(old,today,issues){
  const reviews=new Map((old?.reviews||[]).map(r=>[r.url,r])),seen=new Set(old?.seriesRead||[])
  const add=r=>{if(r)reviews.set(r.url,r)}
  try {
    const paths=new Set()
    const stream=new HTMLRewriter().on('a[href]',{element:e=>{
      const path=e.getAttribute('href')
      if(path?.startsWith('/vibe-check/')&&validLink.test(path)&&paths.size<6)paths.add(path)
    }})
    await stream.transform(await request(every+'/vibe-check')).arrayBuffer()
    if(!paths.size)throw Error()
    for(const path of paths){
      if(seen.has(path))continue
      try{
        const meta={}
        const parser=new HTMLRewriter().on('meta[property]',{element:e=>{
          const k=e.getAttribute('property')
          if(['og:title','article:published_time'].includes(k))meta[k]=e.getAttribute('content')
        }})
        await parser.transform(await request(every+path)).arrayBuffer()
        if(!meta['article:published_time']||!meta['og:title'])throw Error()
        const date=meta['article:published_time'].slice(0,10)
        add(article(path,meta['og:title'],date,today))
        if(date<=today)seen.add(path)
      }catch{issues.push('Every article')}
    }
  }catch(e){issues.push('Every series '+failure(e))}
  try{
    const xml=await (await request(every+'/feeds/global.xml')).text()
    if(!xml.includes('<item>'))throw Error()
    for(const part of xml.split('<item>').slice(1,50)){
      const field=key=>part.split('<'+key+'>')[1]?.split('</'+key+'>')[0]?.replace(/^<!\[CDATA\[|\]\]>$/g,'').trim()
      const title=field('title'),url=field('link')
      if(!/vibe[ -]?check/i.test(title)||!url?.startsWith(every+'/'))continue
      const date=Date.parse(field('pubDate'))
      if(Number.isFinite(date))add(article(new URL(url).pathname,title,dayPT(date),today))
    }
  }catch(e){issues.push('Every RSS '+failure(e))}
  return {reviews:[...reviews.values()].sort((a,b)=>b.date.localeCompare(a.date)),seriesRead:[...seen].slice(-180)}
}
export async function watch(now,previous){
  const stamp=Math.floor(now/3600000)*3600
  const hour=new Date(stamp*1000).toISOString(),marketClosed=now>=Date.parse('2026-12-31T15:00Z')
  const markets={},issues=[]
  if(!marketClosed)await Promise.all(labs.map(async k=>{
    try{
      const c=(await bars(k,stamp-7200,stamp)).get(stamp),[bid,ask]=book(c)||[]
      const volume=Number(c?.volume_fp)
      if(!Number.isFinite(bid)||ask-bid>8.000001||!Number.isFinite(volume)||volume<=0)throw Error()
      markets[k]={mid:+((bid+ask)/2).toFixed(5),bid,ask,volume}
    }catch(e){issues.push('Kalshi '+k+' '+failure(e))}
  }))
  let forecast=null
  try{
    const queries=['best AI','best AI agent','best AI coding','Vals']
    const feeds=await Promise.allSettled(queries.map(async q=>{
      const url='https://gamma-api.polymarket.com/public-search?q='+encodeURIComponent(q)+'&limit_per_type=50'
      const data=await (await request(url)).json()
      if(!Array.isArray(data.events)||!data.events.length)throw Error('catalog')
      return data.events
    }))
    const missing=queries.filter((q,i)=>feeds[i].status!=='fulfilled')
    const events=feeds.flatMap(f=>f.value||[])
    if(!events.length)throw feeds[0].reason
    if(missing.length)issues.push('Polymarket gaps '+missing.join(', '))
    const catalog=screenCatalog({events},now)
    forecast=basket({...catalog,queries,incomplete:missing.length>0},markets,now)
  }catch(e){issues.push('Polymarket '+failure(e))}
  const news=await reviews(previous,dayPT(now),issues)
  return {checkedAt:new Date(now).toISOString(),hour,marketClosed,markets,forecast,issues,contract:'KXLLM1-26DEC31',...news}
}
