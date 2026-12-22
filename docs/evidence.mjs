import {labs,weights,round1} from './index.mjs'
import {names,products,date,format} from './plot.mjs'

const platforms={appstore:'App Store',twitter:'X',bluesky:'Bluesky',hackernews:'Hacker News',reddit:'Reddit'}
const count=n=>Number.isSafeInteger(n)&&n>=0
const nice=n=>n.toLocaleString('en-US')
const validDate=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))
const good=r=>r&&validDate(r.date)&&Number.isFinite(r.score)&&r.score>=0&&r.score<=100&&count(r.eligible)&&r.eligible>=5&&count(r.total)&&r.total>=r.eligible

export function mixRows(src){
  const entries=Object.entries(src||{})
  if(!entries.length||!entries.every(([,v])=>count(v)))return []
  const total=entries.reduce((sum,[,v])=>sum+v,0)
  if(!total)return []
  const rows=Object.entries(platforms).map(([id,label])=>({label,n:src[id]||0}))
  const other=total-rows.reduce((s,r)=>s+r.n,0)
  if(other>0)rows.push({label:'Other',n:other})
  return rows.map(r=>({...r,pct:r.n/total*100})).sort((a,b)=>b.n-a.n)
}
export function evidence(el,k,rows,raw,context,time){
  if(!el||!labs.includes(k))return
  const last=rows.at(-1),current=last[k].sentiment,n=raw.at(-1)[k].eligible,prev=rows.at(-2)[k].sentiment
  const m=last[k],w=weights(m),pct=n=>round1(n)+'%'
  const lab=context?.labs?.[k],closed=lab?.closed
  const matches=good(closed)&&closed.date===last.date&&closed.score===current&&closed.eligible===n
  const sample=matches?`${n} of ${closed.total} posts qualified`:`${n??'–'} eligible posts`
  const partial=lab?.provisional,stamp=Date.parse(context?.asOf)
  const fresh=Number.isFinite(stamp)&&Date.now()-stamp<7200000&&stamp<=Date.now()+300000
  const today=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Los_Angeles'})
  const show=fresh&&good(partial)&&partial.date===today&&partial.date>last.date
  const sources=mixRows(lab?.sources)
  const data=Number.isFinite(stamp)&&sources.length>0
  const weighting=n>=10&&prev!=null?`The published method gives 70% to that day’s adjusted tone and 30% to the previous score (${format(prev)}).`:'Thin samples lean more on previous readings.'
  el.className=`panel ${k}`
  el.innerHTML=`<div class="row"><h2>Behind the score</h2><div class="chips" aria-label="Inspect a product">${labs.map(l=>`<button data-explain="${l}" aria-pressed="${l===k}">${names[l]}</button>`).join('')}</div></div>
    <div class="equation"><div><small>${names[k]} · ${date(last.date)}</small><strong>${format(m.aura)}</strong>Aura</div>
    <em>=</em><div><small>${pct(w.tone)} × ${format(current)}</small><strong>${format(w.tone*current/100)}</strong>Tone points</div>
    <em>+</em><div><small>${pct(w.use)} × ${format(m.pull)}</small><strong>${format(w.use*m.pull/100)}</strong>Use points</div>
    ${m.xDays?`<em>+</em><div><small>${pct(w.x)} × ${format(m.x)}</small><strong>${format(m.xWeight*m.x)}</strong>Direct X points</div>`:''}</div>
    <p class="useText"><b>Direct X · ${m.xDays}/3 days</b> &nbsp; ${m.xDays?`${m.xCount} of ${m.xSeen} posts qualified for ${names[k]}. Including X changed this close by ${format(m.xAdjustment,'change')} points. We round the total once.`:'No qualifying daily samples in this close. LLM Vibes already includes some X posts.'}</p>
    <p class="useText">Over 14 days, ${names[k]} accounted for <b>${m.reports} of ${m.total}</b> counted reports of personal use across four labs on Hacker News. ${m.reports<10?'Fewer than ten reports. Treat this estimate cautiously. ':''}We smooth each lab’s share toward 25% and take its square root. <a href="#methodology">See the calculation ↗</a></p>
    <div class="evidenceGrid"><div>
    <div class="readings"><div><small>${products[k]} · ${date(last.date)} tone</small><strong>${format(current)}</strong><span>${sample}</span></div>
    ${show?`<div><small>${date(partial.date)} · early tone</small><strong>${format(partial.score)}</strong><span>${partial.eligible} eligible so far</span></div>`:''}</div>
    <p>LLM Vibes scores reports of using ${products[k]}. It blends each platform’s tone with its recent history. ${weighting}</p>
    <p>${show?'The early reading covers tone only. ':''}<a href="#methodology">How the score works ↗</a></p></div>
    <div><h3>Sentiment sources</h3>
    ${data?`<small>${nice(sources.reduce((s,r)=>s+r.n,0))} posts · past 30 days · ${time(context.asOf)}</small>
    <div class="sourceBars">${sources.map(({label,pct,n})=>`<div><span>${label}</span><i><b style="width:${pct}%"></b></i><span>${nice(n)}</span><strong>${pct.toFixed(1)}%</strong></div>`).join('')}</div>
    <p>${fresh?'':'Last available sample. '}These shares describe the sample. The formula applies separate weights and caps. The public feed omits each platform’s point contribution.</p>`:'<p>Source counts are unavailable. The daily close is preserved.</p>'}
    </div></div>`
}
