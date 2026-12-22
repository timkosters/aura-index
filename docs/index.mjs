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

// v0.4. Use a common scale, with 25% reported use mapping to 50.
// One decimal is the published precision, including for ranks and changes.
export const useWeight=20
export const round1=n=>Math.round(n*10+1e-8)/10
const day=86400000
// Accept an entire day or none. Never infer missing evaluations or count a pilot.
export function qualified(sample){
  return sample?.pilot===false&&labs.every(k=>{
    const r=sample.labs?.[k]
    if(!Array.isArray(r?.bins)||r.bins.length!==4)return false
    if(!Array.isArray(r.slots)||r.slots.length!==12||r.slots.some(n=>!Number.isInteger(n)||n<1||n>15))return false
    let count=0,seen=0
    for(const [i,b] of r.bins.entries()){
      if(!b||![b.p,b.n,b.m,b.seen].every(x=>Number.isInteger(x)&&x>=0))return false
      const n=b.p+b.n+b.m
      if(n<2||n>b.seen||b.seen<20||b.seen>45)return false
      const slot=i*3
      if(b.seen!==r.slots.slice(slot,slot+3).reduce((a,c)=>a+c))return false
      count+=n;seen+=b.seen
    }
    return count>=20&&count===r.count&&seen===r.seen
  })
}
export function xReading(samples,k){
  let x=0,xCount=0,xSeen=0
  for(const d of samples){
    const r=d.labs[k]
    xCount+=r.count;xSeen+=r.seen
    for(const b of r.bins)x+=25*(b.p+.5*b.m+2)/(b.p+b.m+b.n+4)
  }
  const days=samples.length
  return {x:days?x/days:null,xDays:days,xWeight:days/12,xCount,xSeen}
}
export function weights({xWeight=0},w=useWeight){
  return {tone:(1-xWeight)*(100-w),use:(1-xWeight)*w,x:xWeight*100}
}
export function composite({sentiment,pull,x,xWeight=0},w=useWeight){
  if(!valid(w)||!Number.isFinite(xWeight)||xWeight<0||xWeight>.25)throw Error('Invalid weight')
  if((w<100&&!valid(sentiment))||(w>0&&!valid(pull))||(xWeight>0&&!valid(x)))return null
  const base=((100-w)*(sentiment??0)+w*(pull??0))/100
  return round1((1-xWeight)*base+xWeight*(x??0))
}
export function measure(raw,history,{window=14,w=useWeight,cap=true,social=[]}={}){
  const byDate=new Map()
  for(const sample of social)if(qualified(sample)){
    if(byDate.has(sample.date))throw Error('Duplicate X day')
    byDate.set(sample.date,sample)
  }
  if(!Number.isInteger(window)||window<1)throw Error('Invalid window')
  const index=new Map()
  for(let i=0;i<history.length;i++){
    const d=history[i]
    if(i&&d.date<=history[i-1].date)throw Error('Duplicate or unordered use day')
    index.set(d.date,i)
  }
  return build(raw).map(row=>{
    const recent=byDate.size?[0,1,2].map(lag=>byDate.get(new Date(Date.parse(row.date)-lag*day).toISOString().slice(0,10))).filter(Boolean):[]
    const i=index.get(row.date)
    const range=i>=window-1?history.slice(i-window+1,i+1):[]
    const ok=range.length===window&&Date.parse(row.date)-Date.parse(range[0].date)===(window-1)*day&&
      range.every(d=>Number.isInteger(d.scanned)&&d.scanned>=30&&labs.every(k=>{
        const u=d.use?.[k]
        return u&&Number.isSafeInteger(u.capped)&&u.capped>=0&&Number.isSafeInteger(u.authors)&&u.authors>=u.capped&&u.authors<=d.scanned
      }))
    const counts=labs.map(k=>ok?range.reduce((n,d)=>n+d.use[k][cap?'capped':'authors'],0):null)
    const total=ok?counts.reduce((a,b)=>a+b):null
    for(const [j,k] of labs.entries()){
      const m=row[k],reports=counts[j]
      const pull=ok&&total>=20?100*Math.sqrt((reports+5)/(total+20)):null
      Object.assign(m,{reports,total,pull},xReading(recent,k))
      m.aura=composite(m,w)
      m.xAdjustment=m.aura==null?null:round1(m.aura-composite({...m,xWeight:0},w))
    }
    return row
  })
}
export function move(rows,i,k,n=7,metric='aura'){
  const a=rows[i]?.[k][metric],b=rows[i-n]?.[k][metric]
  return a==null||b==null?null:round1(a-b)
}
export function standings(row){
  const sorted=[...labs].sort((a,b)=>(row[b].aura??-1)-(row[a].aura??-1))
  const complete=sorted.every(k=>row[k].aura!=null)
  return sorted.map(k=>({k,rank:complete?1+sorted.filter(j=>row[j].aura>row[k].aura).length:null}))
}
// Frozen retrospective evaluation. No preference-language counts feed measure().
export function preferenceReplay(rows,history,w=useWeight,start='2026-10-31',weeks=7){
  const refs=new Map(history.map(d=>[d.date,d]))
  const frozen=labs.map(k=>history.filter(d=>d.date<=start).reduce((sum,d)=>sum+d.use[k].capped,0))
  let fixed=0,pairs=0,hits=0,ties=0,reports=0,blocks=0,moves=0,directions=0,flat=0
  let previous=null
  for(let t=0;t<weeks;t++){
    const stamp=Date.parse(start)+7*t*day
    const week=Array.from({length:8},(_,i)=>new Date(stamp+i*day).toISOString().slice(0,10))
    const row=rows.find(r=>r.date===week[0]),next=week.slice(1).map(d=>refs.get(d))
    if(!row||next.some(d=>!d)){previous=null;continue}
    const level=labs.map(k=>composite(row[k],w))
    if(level.some(x=>x==null)){previous=null;continue}
    const prefs=labs.map(k=>next.reduce((a,d)=>a+d.preference[k].capped,0))
    reports+=prefs.reduce((a,b)=>a+b);blocks++
    for(let j=0;j<4;j++){
      for(let i=0;i<j;i++){
        if(prefs[i]===prefs[j])continue
        pairs++
        if((frozen[i]-frozen[j])*(prefs[i]-prefs[j])>0)fixed++
        const product=(level[i]-level[j])*(prefs[i]-prefs[j])
        if(product>0)hits++
        if(product===0)ties++
      }
      if(previous&&prefs[j]!==previous.prefs[j]){
        moves++
        const sign=(level[j]-previous.level[j])*(prefs[j]-previous.prefs[j])
        if(sign>0)directions++
        if(sign===0)flat++
      }
    }
    previous={level,prefs}
  }
  return {fixed,pairs,hits,ties,reports,blocks,moves,directions,flat}
}

export function chartRows(rows,size,key){
  const list=(['score','market'].includes(key)?rows.filter(r=>r.date<='2026-12-30'):rows).slice(-size-1)
  if(key!=='change')return list
  return list.map((r,i)=>Object.fromEntries([['date',r.date],...labs.map(k=>[k,{change:move(list,i,k,i)}])]))
}
export function breakdown(rows,i,k,n){
  const net=move(rows,i,k,n)
  if(net==null)return null
  const tone=round1((1-useWeight/100)*move(rows,i,k,n,'sentiment'))
  const x=move(rows,i,k,n,'xAdjustment')
  return {tone,use:round1(net-tone-x),x,net}
}
