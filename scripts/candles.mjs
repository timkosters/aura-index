// Aggregate traded hourly Kalshi OHLC to full Pacific calendar days.
import {readFileSync,writeFileSync} from 'node:fs'
import {dayBar} from '../worker/collect.mjs'
const raw=JSON.parse(readFileSync('docs/data/daily.json'))
const out=Object.fromEntries(raw.map(r=>[r.date,{}]))
for(const [id,suffix] of Object.entries({chatgpt:'OAI',claude:'A',gemini:'GOOG',grok:'XAI'})){
  const data=JSON.parse(readFileSync(process.argv[2]+'/'+suffix+'.json'))
  if(data.ticker!=='KXLLM1-26DEC31-'+suffix)throw Error('Contract mismatch')
  const map=new Map(data.candlesticks.map(c=>[c.end_period_ts,c]))
  if(map.size!==data.candlesticks.length)throw Error('Duplicate hour')
  let n=0
  for(const r of raw){
    const {bar,ohlc}=dayBar(map,r.date)
    if(ohlc&&bar.lastTrade!==r[id].lastTrade)throw Error(r.date+' last trade mismatch')
    if(ohlc)n++
    out[r.date][id]=ohlc
  }
  console.log(id,n)
}
writeFileSync('docs/data/candles.json',JSON.stringify(out)+'\n')
