import {labs} from './index.mjs'

// A static mirror or local preview can read the same public Worker.
export const api=locationHost()+'/api/'
function locationHost(){
  return globalThis.location?.hostname==='lab-aura-index.edge-city-track-record.workers.dev'?'':'https://lab-aura-index.edge-city-track-record.workers.dev'
}
export const reportUrl=api+'watch'
export async function latestWatch(){
  const r=await fetch(reportUrl,{signal:AbortSignal.timeout(9000),credentials:'omit',cache:'no-store'})
  if(!r.ok)throw Error('Hourly feed unavailable')
  const v=await r.json()
  if(typeof v?.marketClosed!=='boolean'||v.contract!=='KXLLM1-26DEC31'||!Array.isArray(v.reviews)||!Array.isArray(v.issues)||
    !Number.isFinite(Date.parse(v.hour))||!Number.isFinite(Date.parse(v.checkedAt))||
    Date.parse(v.checkedAt)>Date.now()+300000||Math.floor(Date.parse(v.checkedAt)/3600000)*3600000!==Date.parse(v.hour))throw Error('Unexpected watch format')
  return v
}
export function cleanReviews(v){
  return v.reviews.filter(r=>typeof r?.url==='string' && typeof r.date==='string' && typeof r.title==='string'
    && /^https:\/\/every\.to\/(?:context-window|vibe-check)\/[a-z0-9-]{1,190}$/.test(r.url)
    && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && Number.isFinite(Date.parse(r.date))
    && new Date(r.date).toISOString().slice(0,10)===r.date && r.date>='2026-12-20'
    && r.title.trim().length>0 && r.title.length<=180 && Array.isArray(r.labs)).map(r=>({
      ...r,title:r.title.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
    }))
}
export function verifiedSentiment(v){
  const batch=v?.sentiment
  if(!v?.marketClosed||typeof batch?.date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(batch.date)
     ||batch.date<'2026-12-31'||!Number.isFinite(Date.parse(batch.date))
     ||new Date(batch.date).toISOString().slice(0,10)!==batch.date
     ||!(Date.parse(batch.date+'T12:00Z')<Date.parse(v.checkedAt)))return null
  for(const k of labs){
    const x=batch.labs?.[k]
    if(!Number.isFinite(x?.score)||x.score<0||x.score>100||!Number.isSafeInteger(x.eligible)||x.eligible<5)return null
  }
  return batch
}
export function quote(p){
  if(!p||![p.mid,p.bid,p.ask,p.volume].every(Number.isFinite))return null
  return p.volume>0&&p.bid>=0&&p.bid<=p.ask&&p.ask<=100&&p.ask-p.bid<=8+1e-9&&
    Math.abs((p.bid+p.ask)/2-p.mid)<1e-8?p.mid:null
}
