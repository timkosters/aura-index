import {dayPT,shift} from './collect.mjs'
import {labs,qualified} from '../docs/index.mjs'

// Only the digest of a high-entropy, dedicated uploader secret is provisioned.
// The Grok cloud computer holds the original. No X or Cloudflare credentials.
const provisioned='776b597f3f52c4542a66b52f12c4f9cca3a26c2bf26f75e4a945c3e961d9cf1e'
const hex=/^[0-9a-f]{16}$/
const datePT=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles'})
const hourPT=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:'America/Los_Angeles'})
export async function allowed(header,digest=provisioned){
  if(typeof header!=='string'||!/^Bearer [a-f0-9]{64}$/.test(header))return false
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(header.slice(7)))
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')===digest
}
export function aggregate(body,now=Date.now()){
  const date=shift(dayPT(now),-1)
  if(body?.date!==date||!body.labs||Object.keys(body.labs).length!==4)throw Error('Expected previous Pacific day and four labs')
  const stats={}
  for(const k of labs){
    const entries=body.labs[k]
    if(!Array.isArray(entries)||entries.length>180)throw Error('Invalid lab size')
    const ids=new Set(),authors=new Set(),texts=new Set()
    const slots=Array(12).fill(0)
    const bins=Array.from({length:4},()=>({seen:0,p:0,n:0,m:0}))
    const items=entries.map(item=>{
      if(!Array.isArray(item)||item.length!==4||item.some(t=>typeof t!=='string'))throw Error('Expected four strings')
      const [id,author,text,label]=item
      if(!/^[1-9]\d{18}$/.test(id)||!hex.test(author)||!hex.test(text)||!['p','m','n','o'].includes(label))throw Error('Invalid post record')
      const stamp=Number(BigInt(id)>>22n)+1288834974657
      if(datePT.format(stamp)!==date)throw Error('Post ID date mismatch')
      const hour=Number(hourPT.format(stamp))
      if(hour%2)throw Error('Outside X search intervals')
      return {id,author,text,label,slot:hour/2}
    }).sort((a,b)=>a.id<b.id?1:a.id>b.id?-1:0)
    for(const {id,author,text,label,slot} of items){
      if(ids.has(id))continue
      ids.add(id)
      slots[slot]++
      const bin=bins[Math.floor(slot/3)]
      bin.seen++
      if(label==='o'||authors.has(author)||texts.has(text))continue
      authors.add(author);texts.add(text)
      bin[label]++
    }
    const sum=field=>bins.reduce((n,b)=>n+b[field],0)
    const n=sum('p')+sum('n')+sum('m')
    if(slots.some(n=>!n||n>15)||bins.some(b=>b.seen>45||b.seen<20||b.p+b.n+b.m<2)||n<20)throw Error('Thin coverage for '+k)
    stats[k]={bins,slots,seen:ids.size,count:n}
  }
  return {date,pilot:date==='2026-12-21',received:new Date(now).toISOString(),labs:stats}
}
export function canReceive(date,through,now){
  return date===shift(dayPT(now),-1)&&(date>through||date==='2026-12-21')
}
export async function ingest(request,observations){
  const reply=(status,data)=>Response.json(data,{status,headers:{'cache-control':'no-store'}})
  if(!(await allowed(request.headers.get('authorization'))))return reply(401,{error:'Unauthorized'})
  if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply(415,{error:'Expected JSON'})
  const length=Number(request.headers.get('content-length'))
  if(!Number.isSafeInteger(length)||length<1||length>54000)return reply(413,{error:'Invalid size'})
  let record
  try{record=aggregate(await request.json())}
  catch(e){return reply(422,{error:e instanceof SyntaxError?'Malformed JSON':e.message})}
  const {status,...data}=await observations().acceptSample(record)
  return reply(status,data)
}

// The X collector is optional. A missed delivery is visible without holding
// up the base close. Compare the receipt to yesterday in Pacific time.
export function delivery(now,through,sample){
  const date=shift(dayPT(now),-1)
  const valid=sample?.date===date&&qualified(sample)
  const state=date<'2026-12-22'?'calibration':valid?'received':
    through>=date?'missed':Number(hourPT.format(now))>=7?'late':'pending'
  return {date,state,received:valid?sample.received:null,
    counts:valid?Object.fromEntries(labs.map(k=>[k,sample.labs[k].count])):null}
}
