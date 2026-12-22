// Scores use percentage points throughout. Keep intermediate values unrounded.
export const labs = ['chatgpt','claude','gemini','grok']
export const weight = 25
export const fixedMix = '2026-09-28'
const valid = x => Number.isFinite(x) && x >= 0 && x <= 100
const clean = n => Math.round(n * 1e8) / 1e8
export function signals(r) {
  const sentiment = r.quality === 'measured' && r.eligible >= 5 && valid(r.sentiment) ? r.sentiment : null
  const mids = r.quotes.filter(q => q && q.length===2 && q.every(valid) && q[0]<=q[1] && clean(q[1]-q[0])<=8)
    .map(([bid,ask]) => (bid+ask)/2).sort((a,b)=>a-b)
  const market = r.volume>=100 && mids.length>=2 ? clean(mids.length===3 ? mids[1] : (mids[0]+mids[1])/2) : null
  return {sentiment,market,trade:r.volume>=100 && valid(r.lastTrade) ? r.lastTrade : null}
}
export function blend({sentiment,market},w=weight) {
  if(!valid(w)) throw new RangeError('Market weight must be between 0 and 100')
  if(w===0) return sentiment
  if(w===100) return market
  return valid(sentiment) && valid(market) ? clean((sentiment*(100-w)+market*w)/100) : null
}
export function build(raw) {
  return raw.map((r,i)=>{
    if(i && Date.parse(r.date)-Date.parse(raw[i-1].date)!==86400000) throw new Error('Dates must be consecutive')
    const row={date:r.date}
    for(const id of labs) {
      const m=signals(r[id])
      row[id]={...m,score:blend(m)}
    }
    return row
  })
}
export function leader(row,w=weight,trade=false) {
  const vals=labs.map(k=>blend(trade?{...row[k],market:row[k].trade}:row[k],w))
  if(vals.some(x=>x===null)) return null
  const hi=Math.max(...vals)
  return vals.indexOf(hi)===vals.lastIndexOf(hi) ? labs[vals.indexOf(hi)] : null
}
export function audit(rows,w=weight,trade=false) {
  let base=0,paired=0,same=0,switches=0,adjacent=0,prior=null,tests=0,hits=0,baseline=0
  const wins=Object.fromEntries(labs.map(id=>[id,0]))
  rows.forEach((r,i)=>{
    const official=leader(r), alt=leader(r,w,trade), now=leader(r,0)
    if(official) base++
    if(official && alt) {
      paired++
      if(official===alt) same++
    }
    if(alt) {
      wins[alt]++
      if(prior) {
        adjacent++
        if(alt!==prior) switches++
      }
    }
    prior=alt
    const future=rows[i+7] && leader(rows[i+7],0)
    if(official && alt && now && future) {
      tests++
      if(alt===future) hits++
      if(now===future) baseline++
    }
  })
  return {base,paired,same,wins,switches,adjacent,tests,hits,baseline}
}
export function eventTest(rows,events,labels) {
  return events.flatMap(([day,id,title,,,type],i)=>{
    const sign=labels['e'+i]
    const t=rows.findIndex(r=>r.date==='2026-'+day)
    const before=rows[t-1]?.[id].score,after=rows[t+3]?.[id].score
    if(type || !['positive','negative'].includes(sign) || !valid(before) || !valid(after)) return []
    const change=clean(after-before)
    return [{date:rows[t].date,id,title,sign,change,match:sign==='positive'?change>0:change<0}]
  })
}

// Evaluate on weekly starts separately. One row per weekday, using only
// starts with three unambiguous leaders. Rows share observations across days.
export function weeklyTest(rows){
  const days=Array.from({length:7},()=>({n:0,mix:0,tone:0}))
  for(let i=0;i+7<rows.length;i++){
    const mix=leader(rows[i]),tone=leader(rows[i],0),future=leader(rows[i+7],0)
    if(!mix||!tone||!future)continue
    const d=days[new Date(rows[i].date+'T12:00Z').getUTCDay()]
    d.n++
    d.mix+=Number(mix===future)
    d.tone+=Number(tone===future)
  }
  return days
}
export function sampleCoverage(raw,min){
  return raw.filter(r=>labs.every(k=>r[k].eligible>=min&&signals(r[k]).sentiment!=null)).length
}
