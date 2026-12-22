import {labs} from './index.mjs'
import {date,format,names,svg} from './plot.mjs'
import {api,quote} from './watch.mjs'

const safe=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const kalshi='https://kalshi.com/markets/kxllm1/best-ai-at-the-end-of-2026-arena-ai/kxllm1-26dec31'
const cents=v=>Number.isFinite(v)?v.toFixed(2).replace(/0$/,'')+'¢':'–'
const source=slug=>slug==='KXLLM1-26DEC31'?kalshi:'https://polymarket.com/event/'+encodeURIComponent(slug)
const link=(slug,title)=>`<a class="ref" href="${source(slug)}" target="_blank" rel="noopener">${safe(title)} ↗</a>`
const question=r=>link(r.slug,r.slug==='KXLLM1-26DEC31'?'Kalshi · Dec 31':r.slug.replaceAll('-',' '))
const cells=mid=>labs.map(k=>`<td class="${k}" data-name="${names[k]}">${cents(mid?.[k])}</td>`).join('')
const head=labs.map(k=>`<th class="${k}"><i></i>${names[k]}</th>`).join('')
const table=(label,rows)=>`<div class="scroll"><table><thead><tr><th>${label}</th>${head}</tr></thead><tbody>${rows}</tbody></table></div>`
export function forecasts(v,stamp,lag){
  const f=v.forecast
  let html=`<div class="row"><h2>What traders expect</h2><small>${lag?'Last check':'Checked'} · ${stamp}</small></div>
    <p>Who will lead each benchmark? A YES contract priced at 60¢ pays $1 if that lab wins and $0 otherwise. Prices give a rough sense of traders’ odds. They add zero points to Aura.</p>`
  if(lag||v.issues.length)html+=`<p class="neg">${lag?'Refresh overdue or unavailable. ':''}${safe(v.issues.join(' · '))}</p>`
  if(f){
    html+=`<div class="funnel">${[[f.outcomes,'listed outcomes'],[f.questions,'open questions'],[f.included.length,'passed filters'],[f.families.length,'benchmark families¹']].map(([n,label])=>`<div><b>${Number(n)}</b>${label}</div>`).join('')}</div>`
    const rows=f.families.map(t=>{
      const matches=f.candidates.filter(r=>r.family===t.family&&r.end===t.selected)
      return `<tr><td>${safe(t.family)} <small>${date(t.selected,true)}</small> ${matches.map(r=>link(r.slug,r.slug.startsWith('KX')?'K':'P')).join(' ')}</td>${cells(t.mid)}</tr>`
    }).join('')
    if(rows)html+='<div class="selected">'+table('Selected close',rows+(f.score?`<tr class="mean"><td>Mean across benchmarks</td>${cells(f.score)}</tr>`:''))+'</div>'
    if(!f.score)html+='<p>Basket withheld. All four searches must return data and at least three different benchmarks need comparable prices for all four labs.</p>'
    html+=`<p>¹ The first three counts cover the Polymarket search. Families also consider Kalshi. P and K link to the actual contracts. Each benchmark gets one vote, using the eligible date nearest 30 days out. The mean is a price comparison across different contests.</p>
      <details><summary>Inspect all ${Number(f.questions)} Polymarket questions</summary>
      ${table('Question and decision',[...f.included,...f.excluded].map(r=>`<tr><td>${question(r)}<small>${safe(r.why||r.family+(f.families.some(t=>t.family===r.family&&t.selected===r.end)?' · selected':' · alternate date'))}</small></td>${cells(r.mid)}</tr>`).join(''))}
      <p>Partial quotes are for context only. A dash means no usable quote was retained. <a href="${api}watch">Quotes and spreads</a> · <a href="${api}forecasts">Hourly archive</a></p></details>`
  }else html+='<p>Polymarket data unavailable. The basket is paused.</p>'
  if(!v.marketClosed)html+=`<details><summary>${link('KXLLM1-26DEC31','Kalshi')} · Who leads Arena on December 31, 2026?</summary>${table('Last complete hour',`<tr><td>YES midpoint</td>${cells(Object.fromEntries(labs.map(k=>[k,quote(v.markets?.[k])])))}</tr>`)}<p>Only this contract contributed to the original 75 / 25 score. The timeline uses late-evening quotes. This table uses the latest full trading hour.</p></details>`
  return html
}

export function series(rows,raw,bars,k,mode,metric="aura"){
  if(mode==='trade')return raw.filter(r=>r.date<='2026-12-30').slice(-45).map(r=>({day:r.date,v:r[k].ohlc||bars[r.date]?.[k]}))
  if(mode==='week'){
    const weeks=[]
    for(const r of rows){
      const weekday=new Date(r.date+'T12:00Z').getUTCDay()
      if(weekday===1)weeks.push([])
      if(weeks.length)weeks.at(-1).push(r)
    }
    return weeks.filter(a=>a.length===7).slice(-26).map(a=>{
      const s=a.map(r=>r[k][metric])
      return {day:a[0].date,end:a.at(-1).date,v:s.every(Number.isFinite)?[s[0],Math.max(...s),Math.min(...s),s.at(-1)]:null}
    })
  }
  return rows.map((r,i)=>{
    const o=rows[i-1]?.[k][metric],c=r[k][metric]
    return {day:r.date,v:o==null||c==null?null:[o,Math.max(o,c),Math.min(o,c),c]}
  }).slice(-30)
}
export function mountCandles(el,rows,raw,bars,icon){
  el.innerHTML=`<div class="row"><h2>Candles</h2><label class="select"><select id="cLab" aria-label="Candle lab">${labs.map(k=>`<option value="${k}">${names[k]}</option>`).join('')}</select>${icon('down')}</label></div>
    <div class="row cControls"><div class="chips"><button data-mode="day">Day</button><button data-mode="week">Week</button><button data-mode="trade">Kalshi trades</button></div><div id="readout" aria-live="polite"></div></div>
    <div id="bars" role="slider" aria-label="Candle date, use arrow keys to explore" tabindex="0"></div><p id="cNote"></p>`
  const chart=el.querySelector('#bars'),pick=el.querySelector('#cLab'),display=el.querySelector('#readout')
  let mode='day',index=-1
  pick.value=labs.reduce((a,b)=>rows.at(-1)[a].aura>rows.at(-1)[b].aura?a:b)
  const buttons=el.querySelectorAll('[data-mode]')
  function render(){
    const w=chart.clientWidth,h=210,left=34,top=14,base=h-29
    if(w<80)return
    const list=series(rows,raw,bars,pick.value,mode),points=list.flatMap(d=>d.v||[])
    const low=Math.max(0,Math.floor((Math.min(...points,100)-2)/5)*5),high=Math.min(100,Math.ceil((Math.max(...points,0)+2)/5)*5)
    const step=(w-left-6)/list.length,body=Math.max(2,Math.min(18,step*.59))
    const y=v=>base-(base-top)*(v-low)/(high-low||1),x=i=>left+step*(i+.5)
    let out=''
    for(let i=0;i<=4;i++){
      const v=Math.round(low+(high-low)*i/4)
      out+=`<path d="M${left} ${y(v)}H${w}" stroke="var(--line)"/><text x="${left-7}" y="${y(v)+4}" font-size="11" text-anchor="end" fill="var(--dim)">${v}${mode==='trade'?'¢':''}</text>`
    }
    const tick=Math.ceil(list.length/(w<530?4:8))
    list.forEach(({day,v},i)=>{
      if(i%tick===0&&x(i)<w-22)out+=`<text x="${x(i)}" y="${h-6}" text-anchor="middle" font-size="11" fill="var(--muted)">${date(day)}</text>`
      if(!v)return
      const [o,hi,lo,c]=v,color=c>o?'var(--positive)':c<o?'var(--negative)':'var(--muted)'
      out+=`<path stroke="${color}" stroke-width="1.4" d="M${x(i)} ${y(hi)}V${y(lo)}"/><rect x="${x(i)-body/2}" y="${y(Math.max(c,o))-0.5}" width="${body}" height="${Math.max(1.5,Math.abs(y(o)-y(c)))}" rx="1.4" fill="${color}"/>`
    })
    chart.innerHTML=svg(w,h,out+'<rect id="indicator" y="5" height="180" rx="3" fill="var(--fg)" opacity=".09"/>')
    chart.setAttribute('aria-valuemin',1);chart.setAttribute('aria-valuemax',list.length)
    function inspect(i){
      index=Math.max(0,Math.min(list.length-1,i))
      const {day,end,v}=list[index],rect=chart.querySelector('#indicator')
      rect.setAttribute('width',step);rect.setAttribute('x',x(index)-step/2)
      const labels=mode==='day'?['Prior','','','Close']:['O','H','L','C']
      display.innerHTML=`<b>${date(day)}${end?' – '+date(end):''}</b> `+(v?v.map((n,j)=>labels[j]?`<span>${labels[j]} <b>${mode==='trade'?cents(n):format(n)}</b></span>`:'').join(''):'Incomplete data')
      chart.setAttribute('aria-valuenow',index+1);chart.setAttribute('aria-valuetext',display.innerText)
    }
    inspect(index<0?list.length-1:index)
    chart.onpointermove=chart.onpointerdown=e=>inspect(Math.floor((e.clientX-chart.getBoundingClientRect().left-left)/step))
    chart.onkeydown=e=>{
      if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
        e.preventDefault();inspect(({ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:list.length-1})[e.key])
      }
    }
    for(const b of buttons)b.setAttribute('aria-pressed',b.dataset.mode===mode)
    el.querySelector('#cNote').textContent={
      day:'Each bar runs from the prior Aura close to the next. One reading per day gives us no intraday range. Green rose, red fell, gray held steady.',
      week:'Monday through Sunday. The body connects first and last daily scores. Wicks mark the highest and lowest daily scores. Only complete weeks appear.',
      trade:'Daily open, high, low and close in cents for the Kalshi year-end contract. Gaps mark missing hours or no qualifying trades. These are real trades, separate from Aura.'
    }[mode]
  }
  for(const b of buttons)b.onclick=()=>{mode=b.dataset.mode;index=-1;render()}
  pick.onchange=()=>{index=-1;render()}
  render()
  return render
}
