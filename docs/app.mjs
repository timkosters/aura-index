import {mediaRoom} from './media.mjs'
import {mountCards} from './cards.mjs'
import {measure,move,standings,chartRows,weights,round1} from './index.mjs'
import {front,mountChanges,experiment} from './compare.mjs'
import {evidence} from './evidence.mjs'
import {mountCandles,forecasts} from './observations.mjs'
import {api,reportUrl,latestWatch,cleanReviews} from './watch.mjs'
import {labs,build,leader,audit,fixedMix,blend,eventTest,weeklyTest,sampleCoverage} from './index.mjs'
import {format,plot,date,names,products,words,svg,imageFile} from './plot.mjs'
import {cover,gallery} from './prints.mjs'
import {aura} from './art.mjs'
const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)]
const root=document.documentElement,page=$('#page')
const paths={
  sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5M17.5 6.5L19 5M17 12a5 5 0 1 1-10 0a5 5 0 1 1 10 0',
  moon:'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z',
  system:'M3 4h18v13H3zM8 21h8M12 17v4',
  down:'M7 10l5 5 5-5',save:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  calendar:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4',
  up:'M5 17 17 5M6 5h11v11',fall:'M5 5l12 12M6 17h11V6',
  close:'M6 6l12 12M6 18 18 6',arrow:'M3 12h17M14 6l6 6-6 6',
  flag:'M5 21V4c5-5 9 5 15 0v10c-6 5-10-5-15 0'
}
const icon=(name,size=16)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>'
const logo=k=>'<i class="logo" style="--logo:url(./assets/'+({chatgpt:'openai',claude:'anthropic-symbol-Slate'}[k]||k)+'.svg)"></i>'
const labLabel=k=>logo(k)+(k==='claude'?'<img class="wordmark" alt="Anthropic" src="./assets/anthropic-logo-Slate.svg">':names[k])
const link=(href,title)=>'<a class="ref" href="'+href+'" target="_blank" rel="noopener">'+title+' ↗</a>'
const byDay=([mm,id,title,text,url,type],i)=>({day:'2026-'+mm,id,title,text,url,type:type||'Every · Vibe Check',i})
const fmtDiff=x=>x==null?'–':(x>0?'+':x<0?'−':'')+format(Math.abs(x))
const change=(a,b)=>a==null||b==null?null:a-b
const pct=(n,d)=>d?(100*n/d).toFixed(1)+'%':'–'
function chips(opts,current,attr) {
  return '<div class="chips">'+opts.map(([k,v])=>'<button data-'+attr+'="'+k+'" aria-pressed="'+(current===k)+'">'+v+'</button>').join('')+'</div>'
}
const media=matchMedia('(prefers-color-scheme:light)')
const isLight=()=>root.dataset.theme==='light'||(root.dataset.theme==='system'&&media.matches)
let resize=null,redraw
function theme(mode=root.dataset.theme){
  root.dataset.theme=mode
  root.classList.toggle('light',isLight())
  $('#theme select').value=mode
  $('#theme span').innerHTML=icon({dark:'moon',light:'sun',system:'system'}[mode],16)
  redraw?.()
  $('#cards')?.onchange?.()
}
theme()
media.addEventListener('change',()=>theme())
$('#theme select').onchange=e=>{
  const next=e.target.value
  try{localStorage.auraAppearance=next}catch{}
  theme(next)
}
let snapshot=false
const data=await Promise.all(['daily','events','reactions','labels','breadth','candles'].map(async f=>{
  if(f==='daily'){
    try{
      const r=await fetch(api+'index',{signal:AbortSignal.timeout(8000)})
      if(!r.ok)throw Error('Daily data unavailable')
      const items=await r.json()
      if(!Array.isArray(items.daily)||items.daily.length<180||!Array.isArray(items.usage))throw Error('Short series')
      if(standings(measure(items.daily,items.usage,{social:items.social}).at(-1))[0].rank==null)throw Error("Incomplete standings")
      return items
    }catch{snapshot=true;const [daily,usage]=await Promise.all(['daily','use'].map(f=>fetch('./data/'+f+'.json').then(r=>r.json())));return {daily,usage}}
  }
  const res=await fetch('./data/'+f+'.json')
  if(!res.ok)throw Error(f)
  return res.json()
})).catch(()=>{
  page.innerHTML='<h1>Data unavailable</h1><p>Reload this page or download the <a href="'+api+'daily.csv">daily scores</a>.</p>'
})
if(!data)throw Error('Required local data unavailable')
const [{daily:raw,usage,social:samples=[]},entries,social,{labels},breadth,bars]=data
const rows=measure(raw,usage,{social:samples}),last=rows.at(-1),events=entries.map(byDay)
const idAt=d=>rows.findIndex(r=>r.date===d)
const latest=date(last.date,true)
const mix=weights(last.chatgpt)
const currentMix=round1(mix.tone)+'% user sentiment · '+round1(mix.use)+'% reported use · '+round1(mix.x)+'% sampled posts on X ('+last.chatgpt.xDays+' of 3 days)'
const order=standings(last).map(s=>s.k)
let windowSize=30,key='aura',visible=[...order],showEvents=true,pinned=null,focusEvent=null
let feed='events',filter='all',count=5
const signalNames=words
const moves=labs.flatMap(k=>{
  const d=move(rows,rows.length-1,k,1)
  return Math.abs(d)>=5?[names[k]+' '+fmtDiff(d)]:[]
})
const marker=e=>e.type.startsWith('Every')?'<b class="every">E</b>':icon('flag',13)
function spark(k){
  if(!['paper','tape','grid'].includes(root.dataset.design))return ''
  const points=rows.slice(-30).map(row=>row[k].aura)
  const valid=points.filter(Number.isFinite)
  if(!valid.length)return ''
  const lo=Math.min(...valid)-1,hi=Math.max(...valid)+1
  const trace=points.map((v,i)=>v==null?'':(points[i-1]==null?'M':'L')+
    (2+i*196/29).toFixed(1)+' '+(36-(v-lo)*34/(hi-lo)).toFixed(1)).join('')
  const end=points.at(-1),tip=end==null?'':'<circle cx="198" cy="'+(36-(end-lo)*34/(hi-lo))+'" r="5" fill="var(--c)"/>'
  return '<svg class="spark" viewBox="0 0 200 38" role="img" aria-label="30 daily scores, scaled for this lab"><title>30 daily scores, scaled for this lab</title><path d="'+trace+'" stroke="var(--c)" stroke-width="1.8" stroke-linejoin="round" fill="none"/>'+tip+'</svg>'
}
function card(k,i){
  const score=last[k].aura,delta=move(rows,rows.length-1,k),daily=move(rows,rows.length-1,k,1)
  const rank=standings(last).find(s=>s.k===k).rank??'–'
  const part=(v,l)=>'<span class="delta"><b class="'+(v>0?'pos':v<0?'neg':'')+'">'+fmtDiff(v)+'</b>'+l+'</span>'
  return '<button class="card '+k+'" data-card="'+k+'" title="Focus on '+names[k]+' in the chart" aria-pressed="false">'+
    '<canvas aria-hidden="true"></canvas><span class="lab">'+labLabel(k)+'</span><span class="rank">#'+rank+'</span>'+
    '<strong>'+format(score)+'</strong>'+spark(k)+'<span class="deltas">'+part(daily,'1d')+part(delta,'7d')+'</span></button>'
}
let hourly,watchError=false,explained=order[0]
function explain(k=explained){
  explained=k
  evidence($('#evidence'),k,rows,raw,hourly?.context,localTime)
  for(const b of all('[data-explain]'))b.onclick=()=>{explain(b.dataset.explain);$('#evidence [aria-pressed="true"]').focus({preventScroll:true})}
}
const localTime=d=>new Date(d).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Los_Angeles'})+' PT'
function watchPanel(){
  explain()
  const panel=$('#watch')
  if(!panel)return
  if(!hourly){
    panel.innerHTML='<span class="explain">Hourly watch · '+(hourly===null?'Feed unavailable. Daily scores are still available.':'Checking the latest market hour…')+'</span>'
    return
  }
  const stale=Date.now()-Date.parse(hourly.checkedAt)>2*3600000
  panel.innerHTML=forecasts(hourly,localTime(hourly.checkedAt),stale||watchError)
  if(hourly.through>last.date)panel.insertAdjacentHTML('afterbegin','<a class="ref" href="./">New daily scores available. Refresh ↗</a>')
}
async function refreshWatch(){
  try {
    const fresh=await latestWatch()
    watchError=false
    hourly=fresh
    let added=false
    for(const r of cleanReviews(fresh)) {
      if(events.some(e=>e.url===r.url)||r.labs.length!==1||!labs.includes(r.labs[0]))continue
      added=true
      events.push({day:r.date,id:r.labs[0],title:r.title,text:'From Every’s public feed. The lab match uses title and URL keywords.',url:r.url,type:'Every · Vibe Check',i:events.length})
    }
    if(added&&$('#feed')){renderFeed();draw();$('#cards')?.onchange?.()}
  } catch {watchError=true;hourly??=null}
  watchPanel()
}

function timeline(){
  const pre=rows[idAt('2026-12-17')].claude,after=rows[idAt('2026-12-20')].claude
  const movement=fmtDiff(after.aura-pre.aura)
  const paper=root.dataset.design==='paper'
  page.innerHTML=(paper?cover(latest):'<section class="intro"><div><h1>AI lab standings</h1><p>Aura is the pull a lab has when people see it setting the pace and want to try what it builds.</p></div><div class="date">'+icon('calendar')+'Daily close · '+latest+'<span>PT</span></div></section>')+
  (snapshot?'<p class="neg">Live data unavailable. Showing the December 20 release snapshot.</p>':Date.now()-Date.parse(last.date+'T08:00Z')>58*3600000?'<p class="neg">Daily close overdue. Showing the last verified scores.</p>':'')+
  (paper?'<div class="figline"><span>Daily scores <small>/ 100</small></span><span>30-day trends, scaled per lab</span></div>':
  '<div class="metricCaption">'+currentMix+' <button id="goEvidence">Behind the score ↓</button>'+
  (['grid','tape'].includes(root.dataset.design)?'<span> · 30-day trends, scaled per lab</span>':'')+'</div>')+
  '<section class="cards" aria-label="Latest scores and seven-day point changes">'+order.map(card).join('')+'</section>'+front(rows)+
  (paper?'<div class="figline formula-caption"><span>History</span><span>'+currentMix+'</span></div>':'')+
  (moves.length?'<p class="versionNote"><strong>Daily moves of 5+ points</strong> &nbsp; '+moves.join(' &nbsp; · &nbsp; ')+'</p>':'')+
  '<section class="panel chart"><div class="row tools"><div class="heading">'+chips([['aura','Level'],['change','Change']],key,'display')+'<label class="select"><select id="signal" aria-label="Chart metric">'+Object.entries(signalNames).filter(([id])=>id!=='change').map(([id,t])=>'<option value="'+id+'">'+t+'</option>').join('')+'</select>'+icon('down',15)+'</label></div>'+
  '<div class="controls">'+chips([[7,'7D'],[30,'30D'],[90,'90D'],[rows.length,'All']],windowSize,'window')+
  '<button id="save" class="ic bordered" aria-label="Download chart PNG" title="Download chart PNG">'+icon('save',17)+'</button></div></div>'+
  '<div class="row key"><div class="legend">'+order.map(k=>'<button class="'+k+'" data-series="'+k+'"><i></i>'+names[k]+'</button>').join('')+'</div><button id="toggle"><span class="switch"></span>Events</button></div>'+
  '<div id="graph"><div id="lines"></div><div id="targets"></div><div id="tooltip" hidden></div></div>'+
  '<div id="foot"></div></section><div id="examine"></div>'+
  '<div class="versionNote">Daily closes use Pacific time. Select any day for the inputs. <a href="#methodology">Why it changed ↗</a></div>'+
  '<section class="panel" id="changes"></section><section id="cards" class="panel"></section><section class="panel" id="evidence"></section><section class="panel" id="candles"></section>'+
  '<section class="panel case claude"><div><div class="kicker">Dec 18 &nbsp; / &nbsp; Anthropic</div><h2>How wide was the backlash?</h2><p>After Anthropic announced limits on pretraining help, its score changed by <b>'+movement+' points</b> from Dec 17 to 20. Its sentiment component went from 57 to 45. The timing alone cannot tell us why.</p><button class="btn" id="policy">Inspect Dec 18 '+icon('arrow',15)+'</button></div><div class="sample"><h3>Three evening samples on X</h3><p>117 matching posts from 106 accounts</p><div class="stack" aria-hidden="true"></div><div class="breakdown"><span>30 critical</span><span>3 mixed</span><span>55 unclear or reporting</span><span>18 label disagreements</span></div><p>One post per account. Two AI passes agreed on 88 labels, including zero solely supportive posts. This small sample carries zero weight. <a href="#methodology">Sampling details ↗</a></p></div></section><section class="below"><div class="row"><h2>Signals &amp; events</h2><label class="select"><select aria-label="Filter by lab" id="filter"><option value="all">All labs</option>'+order.map(k=>'<option value="'+k+'">'+names[k]+'</option>').join('')+'</select>'+icon('down')+'</label></div><div id="feed"></div></section><details id="marketContext"><summary>Benchmark forecasts <span>Context only · 0 score weight</span></summary><section class="panel" id="watch"></section></details>'
  $('#goEvidence').onclick=()=>$('#evidence').scrollIntoView({block:'center',behavior:'smooth'})
  all('[data-card]').forEach(el=>{
    const k=el.dataset.card
    el.onclick=()=>{explain(k);visible=visible.length===1&&visible[0]===k?[...order]:[k];clearPin();draw()}
  })
  all('[data-series]').forEach(el=>el.onclick=()=>{
    const k=el.dataset.series
    visible=visible.includes(k)?visible.length===1?[...order]:visible.filter(id=>id!==k):order.filter(id=>id===k||visible.includes(id))
    clearPin();draw()
  })
  all('[data-window]').forEach(el=>el.onclick=()=>{windowSize=+el.dataset.window;clearPin();draw()})
  $('#toggle').onclick=()=>{showEvents=!showEvents;clearPin();draw()}
  for(const b of all('[data-display]'))b.onclick=()=>{key=b.dataset.display;clearPin();draw()}
  mountChanges($('#changes'),rows)
  mountCards($('#cards'),rows,events)
  // Both routes into the print picker carry the same unfinished card.
  const pickPrint=e=>{
    if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
    const target=$('#cardBrowse')?.getAttribute('href')
    if(!target||target==='#prints')return
    e.preventDefault()
    history.pushState(null,'',target)
    route()
  }
  for(const a of all('a[href="#prints"]:not(#cardBrowse)'))a.onclick=pickPrint
  $('#signal').value=key
  $('#signal').onchange=e=>{key=e.target.value;draw()}
  $('#save').onclick=async e=>{
    const btn=e.currentTarget
    btn.disabled=true
    try{
      const days=chartRows(rows,windowSize,key)
      const blob=await imageFile(days,visible,key,isLight())
      const a=document.createElement('a')
      a.download='aura-'+key+'-'+windowSize+'d-'+days.at(-1).date+'.png';a.href=URL.createObjectURL(blob);a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),15000)
    }finally{btn.disabled=false}
  }
  watchPanel()
  $('#policy').onclick=()=>jump(events.find(e=>e.type==='Policy'))
  $('.stack').innerHTML=['critical','mixed','other','disputed'].map(k=>'<i style="flex:'+breadth.agreement[k]+'"></i>').join('')
  $('#filter').value=filter
  $('#filter').onchange=e=>{filter=e.target.value;count=5;renderFeed()}
  renderFeed()
  const redrawBars=mountCandles($('#candles'),rows,raw,bars,icon)
  redraw=()=>{
    draw();redrawBars()
    for(const el of all('[data-card]')){
      const canvas=el.querySelector('canvas'),variant=isLight()?'paper':'night'
      if(canvas.dataset.variant===variant||el.querySelector('.spark'))continue
      aura(canvas,labs.indexOf(el.dataset.card),isLight())
      canvas.dataset.variant=variant
    }
  }
  resize=new ResizeObserver(()=>{if($('#graph'))redraw()})
  resize.observe($('#graph'))
  redraw()
}
function clearPin(){pinned=null;focusEvent=null}
function jump(e){
  if(e.day>last.date)return
  if(e.day>'2026-12-30'&&['score','market'].includes(key))key='aura'
  const need=rows.length-idAt(e.day)+2
  if(need>windowSize)windowSize=[30,90,rows.length].find(n=>n>=need)||rows.length
  if(!visible.includes(e.id))visible=[...order]
  showEvents=true;pinned=e.day;focusEvent=e
  draw()
  $('.chart').scrollIntoView({block:'center',behavior:'smooth'})
}
function draw(){
  const graph=$('#graph'),lines=$('#lines'),tip=$('#tooltip')
  const days=chartRows(rows,windowSize,key)
  $('#signal').value=key==='change'?'aura':key
  for(const b of all('[data-display]'))b.setAttribute('aria-pressed',b.dataset.display===key)
  if(pinned&&!days.some(r=>r.date===pinned))clearPin()
  const width=graph.clientWidth,height=graph.clientHeight
  if(!width)return
  for(const el of all('[data-card]'))el.setAttribute('aria-pressed',visible.length===1&&el.dataset.card===visible[0])
  for(const el of all('[data-series]'))el.setAttribute('aria-pressed',visible.includes(el.dataset.series))
  for(const el of all('[data-window]'))el.setAttribute('aria-pressed',+el.dataset.window===windowSize)
  $('#toggle').setAttribute('aria-pressed',showEvents)
  const {body,pins,idx,x,cursor}=plot({width,height,rows:days,visible,key,events:showEvents?[...events].sort((a,b)=>a.day.localeCompare(b.day)):[],light:isLight()})
  lines.innerHTML=svg(width,height,body+'<g id="cursor"></g>')
  lines.tabIndex=0;lines.role='slider'
  lines.setAttribute('aria-label',words[key]+' history. Arrow keys explore days, Enter pins a date, Escape clears.')
  lines.setAttribute('aria-valuemin',1);lines.setAttribute('aria-valuemax',days.length)
  const trg=$('#targets')
  trg.innerHTML=pins.map(({px,list})=>'<button class="pin '+list[0].id+'" style="left:'+px+'px" aria-label="'+list.map(e=>date(e.day)+' '+e.title).join(', ')+'">'+(list.length===1?marker(list[0]):list.length)+'</button>').join('')
  $('#foot').innerHTML='<div>'+(showEvents?'<span><b class="every">E</b> Every · 0 weight</span><span>'+icon('flag',14)+' Lab &amp; market news</span>':'<span>'+date(days[0].date)+' – '+date(days.at(-1).date,true)+'</span>')+'</div><span>'+(key==='score'?'75% sentiment · 25% market':key==='market'?'YES price · Dec 31 Arena':key==='change'?'Points since '+date(days[0].date):key==='aura'?'Aura · 0–100':key==='pull'?'Reported use · 14 days':'LLM Vibes · Daily tone')+' <a href="#methodology" aria-label="Read methodology">'+icon('up',14)+'</a></span>'
  let here=pinned?days.findIndex(r=>r.date===pinned):days.length-1
  function hover(i,open=true,list) {
    here=i
    const r=days[i],v=visible.slice().sort((a,b)=>(r[b][key]??-1)-(r[a][key]??-1))
    lines.setAttribute('aria-valuenow',i+1)
    lines.setAttribute('aria-valuetext',date(r.date)+' '+v.map(k=>names[k]+' '+format(r[k][key],key)).join(', '))
    $('#cursor').innerHTML=open||pinned?cursor(i):''
    tip.hidden=!open
    if(!open)return
    const news=list||events.filter(e=>showEvents&&e.day===r.date&&visible.includes(e.id))
    tip.innerHTML='<b>'+date(r.date,true)+'</b>'+v.map(k=>'<div class="'+k+'"><i></i>'+names[k]+'<strong>'+format(r[k][key],key)+'</strong></div>').join('')+news.map(e=>'<small>'+e.type+' · '+(list?.length>1?date(e.day)+' · ':'')+e.title+'</small>').join('')
    tip.style.left=Math.max(0,Math.min(width-tip.offsetWidth,x(i)+(x(i)>width/2?-tip.offsetWidth-18:18)))+'px'
  }
  function rest(){hover(pinned?days.findIndex(r=>r.date===pinned):days.length-1,false)}
  function pick(i,event){
    if(pinned===days[i].date&&!event)clearPin()
    else {pinned=days[i].date;focusEvent=event}
    rest();details()
  }
  all('.pin').forEach((el,n)=>{
    const {i,list}=pins[n]
    el.onpointerenter=()=>hover(i,true,list)
    el.onfocus=()=>hover(i,true,list)
    el.onblur=el.onpointerleave=rest
    el.onclick=()=>{const e=list[(list.indexOf(focusEvent)+1)%list.length];pick(days.findIndex(r=>r.date===e.day),e)}
  })
  const pos=e=>idx(e.clientX-graph.getBoundingClientRect().left)
  lines.onpointermove=e=>hover(pos(e))
  lines.onpointerleave=lines.onblur=rest
  lines.onclick=e=>pick(pos(e))
  lines.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','Home','End','Escape','Enter',' '].includes(e.key))return
    e.preventDefault()
    if(e.key==='Escape'){clearPin();rest();details()}
    else if(['Enter',' '].includes(e.key))pick(here)
    else hover(e.key==='Home'?0:e.key==='End'?days.length-1:Math.max(0,Math.min(days.length-1,here+(e.key==='ArrowLeft'?-1:1))))
  }
  rest();details()
}
function details(){
  const box=$('#examine')
  if(!pinned){box.innerHTML='';return}
  const i=idAt(pinned),r=rows[i]
  const matches=events.filter(e=>e.day===pinned&&showEvents&&visible.includes(e.id))
  box.innerHTML='<section class="panel detail"><div class="row"><h3>'+date(pinned,true)+'</h3><button class="ic" id="unpin" aria-label="Clear selection">'+icon('close',18)+'</button></div>'+
  matches.map(e=>'<p>'+link(e.url,e.type+' · '+e.title)+' &nbsp;'+e.text+'</p>').join('')+
  '<div class="scroll"><table><thead><tr><th>Product</th><th>Eligible posts</th><th>Aura</th><th>1d</th><th>7d</th><th>Tone</th><th>Use score</th><th>14d reports</th><th>Direct X</th><th>X weight</th><th>X evaluations</th><th>Kalshi YES</th><th>Original 75 / 25</th></tr></thead><tbody>'+
  visible.map(k=>'<tr><td class="'+k+'"><i></i>'+products[k]+'</td><td>'+(raw[i][k].eligible??'–')+'</td><td>'+format(r[k].aura)+'</td><td>'+fmtDiff(move(rows,i,k,1))+'</td><td>'+fmtDiff(move(rows,i,k))+'</td><td>'+format(r[k].sentiment)+'</td><td>'+format(r[k].pull)+'</td><td>'+(r[k].reports??'–')+'</td><td>'+format(r[k].x)+'</td><td>'+round1(r[k].xWeight*100)+'%</td><td>'+r[k].xCount+'</td><td>'+format(r[k].market,'market')+'</td><td>'+format(r[k].score)+'</td></tr>').join('')+'</tbody></table></div></section>'
  $('#unpin').onclick=()=>{clearPin();draw();$('#lines').focus({preventScroll:true})}
}
function renderFeed(){
  const isNews=feed==='events'
  const list=isNews?[...events].reverse().filter(e=>filter==='all'||filter===e.id):social.map(([id,title,user,post,text],i)=>({id,title,user,post,text,i,day:new Date(Number((BigInt(post)>>22n)+1288834974657n)).toLocaleDateString('sv-SE',{timeZone:'America/Los_Angeles'})})).filter(e=>filter==='all'||filter===e.id).sort((a,b)=>b.day.localeCompare(a.day))
  $('#feed').innerHTML=chips([['events','Timeline'],['every','Every Vibe Checks'],['x','Voices on X']],feed,'feed')+'<p class="explainer">'+(feed==='x'?'Grok found contrasting posts on X. Gemini labeled the summaries. These examples carry zero weight. One misleading policy label is omitted.':feed==='every'?'Gemini labeled the curated summaries. New headlines use keyword matches. Each review carries zero weight.':'Select a dated event to inspect its score. Dates follow publication and do not imply causation.')+'</p>'
  const shown=feed==='every'?[...events].reverse().filter(e=>e.type.startsWith('Every')&&(filter==='all'||filter===e.id)):list
  if(feed!=='x')shown.sort((a,b)=>b.day.localeCompare(a.day))
  const news=feed!=='x'
  $('#feed').insertAdjacentHTML('beforeend',shown.slice(0,count).map(e=>{
    const pending=e.day>last.date, tone=(!news && e.post==='2134430555424919837')?null:labels[(news?'e':'x')+e.i]
    const j=idAt(e.day),delta=news&&j>0?move(rows,j,e.id,1):null
    return '<article class="event '+e.id+'"><time>'+date(e.day)+'</time><span class="badge">'+logo(e.id)+'</span><div><div class="source">'+link(news?e.url:'https://x.com/'+e.user+'/status/'+e.post,news?e.type:'@'+e.user)+(tone?'<span>AI tone · '+tone+'</span>':'')+'</div>'+
    '<h3>'+(news&&!pending?'<button data-go="'+e.i+'">'+e.title+'</button>':e.title)+'</h3><p>'+e.text+'</p></div>'+(news?(pending?'<small>Awaiting close</small>':'<button class="btn jump" data-go="'+e.i+'" title="View daily change and inputs">'+fmtDiff(delta)+' pts '+icon('arrow',15)+'</button>'):'')+'</article>'
  }).join('')+(count<shown.length?'<button class="btn more">Show more ('+(shown.length-count)+') '+icon('down')+'</button>':''))
  all('[data-feed]').forEach(btn=>btn.onclick=()=>{feed=btn.dataset.feed;count=5;renderFeed()})
  all('[data-go]').forEach(btn=>btn.onclick=()=>jump(events[+btn.dataset.go]))
  if($('.more'))$('.more').onclick=()=>{count+=6;renderFeed()}
}
function backtest(){
  const fullSeries=measure(raw,usage,{social:samples})
  const rows=build(raw.slice(0,180)),last=rows.at(-1),latest=date(last.date,true),recent=rows.filter(r=>r.date>=fixedMix)
  page.innerHTML='<section class="intro"><div><h1>Backtest</h1><p>Change the weights and see who leads. The published index stays fixed.</p></div></section><section id="trial" class="panel labtest"></section><h2>Original formula archive</h2><p>June 24 to December 20, 2026. Zero market weight reproduces version 0.2.</p>'+
  '<div id="period">'+chips([['full','All '+rows.length+' days'],['recent','Since Sep 28'],['sixty','Last 60 days']],'full','period')+'</div>'+
  '<section class="panel labtest"><div class="row"><h2>Replay the original formula</h2><button id="reset" class="btn">Reset to 75 / 25</button></div>'+
  '<div class="mix"><label for="weight">Sentiment <b id="sval"></b></label><label for="weight"><b id="mval"></b> Market</label></div>'+
  '<input type="range" min="0" max="100" value="25" id="weight" aria-label="Market weight in percent">'+
  '<div id="sim" aria-live="polite"></div></section><div id="tests" class="prose"></div>'
  experiment($('#trial'),fullSeries,usage)
  let period=rows
  const slider=$('#weight')
  function calculate(){
    const w=+slider.value,a=audit(period,w)
    $('#sval').textContent=(100-w)+'%';$('#mval').textContent=w+'%'
    const sorted=[...labs].sort((a,b)=>blend(last[b],w)-blend(last[a],w))
    $('#sim').innerHTML='<div class="benchmarks">'+[
      ['Leader on '+date(last.date),names[leader(last,w)]||'Unranked','At your selected weights'],
      ['Agreement with 75 / 25',pct(a.same,a.paired),a.same+' of '+a.paired+' comparable days'],
      ['Lead changes',a.switches,a.adjacent+' consecutive comparisons']
    ].map(([title,v,n])=>'<div><span>'+title+'</span><strong>'+v+'</strong><small>'+n+'</small></div>').join('')+'</div>'+
    '<h3>Simulated standings · '+latest+'</h3>'+sorted.map(k=>'<div class="bar '+k+'"><span>'+names[k]+'</span><div><i style="width:'+blend(last[k],w)+'%"></i></div><b>'+format(blend(last[k],w))+'</b></div>').join('')
    const stat=audit(period),alt=audit(period,25,true),market=audit(period,100),sent=audit(period,0)
    const signed=eventTest(period,entries,labels)
    const weekly=weeklyTest(period),samples=raw.slice(rows.length-period.length,rows.length)
    const weekday=['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
    const complete=period.filter(r=>labs.every(k=>r[k].score!=null)).length
    const usable=period.flatMap(r=>labs.map(k=>r[k].score)).filter(v=>v!=null).length
    const paired=period.filter(r=>labs.every(k=>r[k].score!==null))
    const avg=f=>paired.reduce((t,r)=>t+f(r),0)/paired.length
    const drivers=labs.map(k=>({k,s:avg(r=>r[k].sentiment)*(1-w/100),m:avg(r=>r[k].market)*w/100,posts:avg(r=>raw[idAt(r.date)][k].eligible)})).sort((a,b)=>b.s+b.m-a.s-a.m)
    $('#tests').innerHTML='<h2>What drove the gap?</h2><p>Average points at your selected weights across '+paired.length+' complete days from '+date(period[0].date)+' to '+latest+'. Post counts show the size of the sample. They carry no extra weight.</p><div class="scroll"><table><thead><tr><th>Lab</th><th>Sentiment pts</th><th>Market pts</th><th>Score</th><th>Posts / day</th></tr></thead><tbody>'+drivers.map(({k,s,m,posts})=>'<tr><td class="'+k+'"><i></i>'+names[k]+'</td><td>'+format(s)+'</td><td>'+format(m)+'</td><td>'+format(s+m)+'</td><td>'+Math.round(posts)+'</td></tr>').join('')+'</tbody></table></div>'+
    '<h2>Can the index anticipate sentiment?</h2><p>For each eligible day, we compared the leader with the product that led LLM Vibes seven calendar days later. A simple baseline picks today’s sentiment leader. This uses revised history. The seven-day windows overlap and both sides use LLM Vibes, so this is a limited check on persistence.</p>'+
    '<div class="scroll"><table><thead><tr><th>Signal</th><th>Matches</th><th>Hit rate</th></tr></thead><tbody>'+
    [['Original 75 / 25',stat.hits,stat.tests],['Aura v0.2 · daily tone',stat.baseline,stat.tests],['Market alone',market.hits,market.tests],['Your mix',a.hits,a.tests]].map(([title,n,d])=>'<tr><td>'+title+'</td><td>'+n+' / '+d+'</td><td>'+pct(n,d)+'</td></tr>').join('')+'</tbody></table></div>'+
    '<p>Each row requires unique leaders for the signal, original mix and current and future sentiment. Changing the mix only changes the last row. The sample is too short to establish a forecasting advantage. A high hit rate can simply mean one lab stayed ahead for weeks.</p>'+
    '<h2>Does the start day matter?</h2><p>Try using only Mondays, only Tuesdays, and so on. Each row checks the leader one week later. These are seven ways to split the same data. Small changes in hit counts can reverse the comparison.</p>'+
    '<div class="scroll"><table><thead><tr><th>Start day</th><th>Weeks</th><th>75 / 25 hits</th><th>Tone hits</th><th>Gain from mix</th></tr></thead><tbody>'+weekly.map(({n,mix,tone},i)=>'<tr><td>'+weekday[i]+'</td><td>'+n+'</td><td>'+mix+'</td><td>'+tone+'</td><td>'+(mix>tone?'+':'')+(mix-tone)+'</td></tr>').join('')+'</tbody></table></div>'+
    '<h2>How much coverage do we lose?</h2><p>Requiring more posts gives us fewer comparable days. A higher threshold can favor news-heavy days. Posts may come from repeat authors, so these counts cannot establish a margin of error.</p>'+
    '<div class="scroll"><table><thead><tr><th>Minimum posts per lab</th><th>All four measured</th><th>Coverage</th></tr></thead><tbody>'+[5,20,50,100].map(n=>{const d=sampleCoverage(samples,n);return '<tr><td>'+n+'</td><td>'+d+' / '+samples.length+'</td><td>'+pct(d,samples.length)+'</td></tr>'}).join('')+'</tbody></table></div>'+
    '<h2>What holds up?</h2><p>From '+date(period[0].date)+' through '+latest+', '+usable+' of '+period.length*4+' original scores passed the filters. All four labs had scores on '+complete+' days. We skip incomplete rankings and ties, and count switches only across adjacent ranked dates.</p>'+
    '<p>Using the last reported trade instead of the closing quote changes the leader on <b>'+(alt.paired-alt.same)+' of '+alt.paired+' comparable days</b>. Removing the market entirely changes it on <b>'+(sent.paired-sent.same)+' of '+sent.paired+'</b>. Both comparisons keep the daily volume floor when a price is used.</p>'+
    '<h2>Did Every agree with the original index?</h2><p>Gemini classified our summaries of Every’s reviews. We kept only clearly positive or negative labels with scores available one day before publication and three days after. The score moved in the same direction in <b>'+signed.filter(r=>r.match).length+' of '+signed.length+' cases</b>. The sample is small and selected. Several reviews cover features, while the scores cover whole products.</p>'+
    '<div class="scroll"><table><thead><tr><th>Review</th><th>Tone</th><th>Point change</th></tr></thead><tbody>'+signed.map(e=>'<tr><td>'+link(events.find(t=>t.title===e.title).url,e.title)+'</td><td>'+e.sign+'</td><td>'+fmtDiff(e.change)+'</td></tr>').join('')+'</tbody></table></div>'+
    '<p><a href="./data/backtest.json" download>Download results</a> · <a href="#methodology">Read the methodology</a></p>'
  }
  all('[data-period]').forEach(el=>el.onclick=()=>{
    all('[data-period]').forEach(b=>b.setAttribute('aria-pressed',b===el))
    period=el.dataset.period==='full'?rows:el.dataset.period==='sixty'?rows.slice(-60):recent;calculate()
  })
  $('#reset').onclick=()=>{slider.value=25;calculate()}
  slider.oninput=calculate;calculate()
}
function methodology(){
  const repo='https://github.com/timkosters/aura-index'
  const vibes='https://llmvibes.ai/research/how-llm-vibes-classifies-sentiment'
  const market='https://kalshi.com/markets/kxllm1/best-ai-at-the-end-of-2026-arena-ai/kxllm1-26dec31'
  page.innerHTML='<section class="intro"><div><h1>Methodology</h1><p>Scoring version 0.4.1 &nbsp;·&nbsp; '+date(rows[0].date)+' to '+latest+' &nbsp;·&nbsp; Pacific time</p></div><a class="btn" href="'+api+'daily.csv" download>'+icon('save')+' Daily CSV</a></section>'+
  '<div class="prose"><p class="lede">Aura is the pull a lab has when people see it setting the pace and want to try what it builds.</p>'+
  '<p>We would expect people to anticipate a release, recommend the product unprompted, or switch their tools after trying it. A lab can have satisfied users and little cultural pull. It can also dominate the news during a backlash. Coverage and attention alone tell us little about admiration.</p>'+
  '<p>We look for product feedback, reports of personal use and direct reactions to the lab. These reflect self-selected online audiences. A score of 60 means 60 index points on a 0–100 scale.</p>'+
  '<div class="panel formula"><h3>Published mix · '+latest+'</h3><p>'+currentMix+'</p><div><span>80%</span> LLM Vibes sentiment in the base</div><div><span>20%</span> Hacker News use in the base</div><p>Each qualifying day in the last three gives the direct X sample 1/12 of the total, replacing the base proportionally. Three days give 60% sentiment, 15% use and 25% direct X. Missing days leave their share in the base. We apply the same weights to every lab. We round each close once to one decimal, then rank and compare.</p></div>'+
  '<h2>How we sample X</h2><p>Grok Bot is scheduled to search daily for public posts in English using lab names and product aliases such as Claude Code, Google Gemini, ChatGPT and Grok Imagine. Each of 12 searches per lab covers the first hour of a two-hour Pacific slot. We take up to 15 of the newest results per search, excluding replies and reposts. These are snapshots near the ends of the windows. A viral story or repeated campaign can still skew them. English coverage, product name ambiguity, search ranking and the model’s own ties to xAI are limitations.</p>'+
  '<p>Grok labels endorsement, excitement or switching toward a product as positive. Criticism, lost trust and switching away count as negative. A mixed or neutral evaluation earns half credit. We skip news alone, promotions, official accounts, suspected spam, ambiguous references and mere mentions. Engagement adds no weight. We keep the most recent qualifying post per author and distinct cleaned text per lab per day.</p>'+
  '<p>Cloudflare checks post timestamps against IDs. All 12 searches must contribute. A missing hour during the spring clock change skips the extra sample. Each six-hour window needs 20–45 results and at least two qualifying posts. Each lab needs at least 20 qualifying authors per day. If any lab falls short, the day contributes zero direct X weight for all four. Each window scores 100 × (positive + ½ mixed + 2) / (qualifying + 4). Four neutral observations temper small samples. We average windows equally, then average qualifying days equally.</p>'+
  '<p>We accept the previous Pacific day before publication and retain aggregate counts. Calibration stays outside the score. Our first pilot retrieved 397 posts. Only 14 for Gemini and 18 for Grok were evaluations, below the 20-author minimum. We tightened the product queries and tripled the number of time slots. For December 21, the second pilot returned 718 results. After filtering and deduplication, 142 lab evaluations remained across 48 searches. An author could evaluate more than one lab. Both pilots receive zero weight. December 22 is the first eligible day. There is no backfill. X weights can change as samples arrive or age out. The X column measures the change in the difference between the published close and the 80/20 base. LLM Vibes also samples X and Hacker News. We cannot remove overlap across feeds or know the full effective weight of each platform. '+link(api+'social','Inspect X sample counts')+'</p>'+
  '<h2>How to read a move</h2><p>Level compares all four labs on the same scale. Change starts every line at zero on the first displayed day. The comparison table uses closes 1, 7 or 30 calendar days apart and separates the contributions. A lab can rise while another stays flat. Its use share can also rise if rivals get fewer reports.</p>'+
  '<h2>What counts as reported use?</h2><p>We search public '+link('https://hn.algolia.com/api','Hacker News comments')+' by Pacific day for Claude, ChatGPT, Codex, GPT, Gemini and Grok. We look for first-person phrases like “I use Claude” or “we pay for ChatGPT”. The '+link(repo+'/blob/main/worker/choice.mjs','exact rules')+' check the product following the verb. ChatGPT, GPT and Codex count for OpenAI. The other three product names map to their own labs.</p>'+
  '<p>We remove duplicate comment IDs, skip quoted paragraphs and count at most one report per author and product family per day. The first match wins. Identical cleaned text counts once for that lab and day. We cap each discussion at three reports per lab per day. An author can recur on another day or report using several labs. A user can also dislike a product they rely on.</p>'+
  '<p>We reserve comments with clear preference or switching phrases for the comparison test. The coded English patterns miss indirect claims, other languages and some aliases. They can mistake a quotation or joke for a personal report. Differences in product names and coverage can affect the result.</p>'+
  '<p>Over 14 complete days, add five reports to each lab to pull small samples toward even shares. Divide each adjusted count by the adjusted total and take 100 times the square root. An even 25% share scores 50. The square root reduces the advantage of dominating one forum. Each day needs results from at least five of six searches and 30 scanned comments across the queries, and the window needs at least 20 qualifying reports across the labs.</p>'+
  '<h2>Why reduce reported use?</h2><p>These are editorial choices. We tried 7, 14 and 28 days and several weights on the June to October sample. Seven days could have as few as 25 reports. Fourteen days gave us at least 57 while turning over twice as fast as 28 days. We reduced the 40% direct weight in v0.3 to a maximum of 20% because one developer forum overrepresents programmers. The timeline applies the updated formula throughout. The new X allocation is an experimental judgment. The replay predates direct X collection.</p>'+
  '<p>We questioned Google’s lead before developing this version. We kept the same rules for all labs, then checked separate preference statements from November 1 through December 19. This is a retrospective test using revised archives. A stable order did well, and the test gives little evidence that we can anticipate swings. <a href="#backtest">Inspect the results and change the weights ↗</a></p>'+
  '<h2>What changed for Google?</h2><p>From October to November 2026, Google’s average sentiment rose from 61.2 to 69.3. Its use score barely moved, from 38.0 to 38.1. The combined score rose from 56.6 to 63.0. On December 20, tone was 73 and Google had 15 of 112 reports. Adjusting to 20 of 132 gives 38.9 for use. Together those signals gave Google 66.2.</p>'+
  '<h2>Why exclude prediction markets?</h2><p>The original mix gave online reaction 75% and one year-end bet 25%. On Dec 15, Gemini’s tone rose from 72 to 73, adding 0.75 points to the blend. The year-end bet took away 18.30 points. Google lost 17.55 points overall. The bet measures expectations about a leaderboard. Markets, benchmark results and Every reviews carry zero weight in the current formula.</p>'+
  '<p>In the original 180-day <a href="#backtest">backtest</a>, the blend anticipated the next week’s tone leader 84 times in 142 eligible comparisons. Carrying today’s tone leader forward worked 81 times. Those overlapping dates and revised histories provide weak evidence for adding a forecast. We have no independent measure of true public opinion here.</p>'+
  '<h2>Which products stand in for each lab?</h2><div class="scroll"><table><thead><tr><th>Lab</th><th>LLM Vibes</th><th>Kalshi suffix</th></tr></thead><tbody>'+
  labs.map((k,i)=>'<tr><td class="'+k+'"><i></i>'+['OpenAI','Anthropic','Google DeepMind','xAI'][i]+'</td><td>'+products[k]+'</td><td>'+['OAI','A','GOOG','XAI'][i]+'</td></tr>').join('')+'</tbody></table></div>'+
  '<h2>Online sentiment</h2><p>'+link(vibes,'LLM Vibes')+' classifies reactions from X, Reddit, Hacker News, Bluesky and App Store reviews. We take its published daily product score, including its smoothing. Neutral posts receive half credit under the current method. We require a measured score with at least five eligible posts.</p>'+
  '<h2>What goes into a 73 for tone?</h2><p>On December 20, 2026 LLM Vibes reported 63 Gemini posts, of which 58 qualified. Its score was 73, following 72 on December 19. A 73 is a smoothed score, so reading it as 73% of authors approving of Google would be misleading.</p>'+
  '<p>The classifier looks for reports of using the product. It generally discards announcements, benchmark results and secondhand news. A positive label receives full credit, neutral half and negative zero. Confidence, capped engagement and how much text is available affect a post’s weight.</p>'+
  '<p>Each platform has a baseline based on the preceding 28 days. A platform needs ten eligible observations in that window. The formula pulls the day’s reading toward that platform’s usual tone by giving the baseline the weight of five observations. It then applies the product’s historical platform mix. With enough coverage from other sources, a single platform is capped at 50% and the App Store at 35%.</p>'+
  '<p>With ten or more eligible posts the final step blends 70% of the day’s adjusted reading and 30% of yesterday’s published score, then rounds. The public endpoint provides the result and counts, while withholding the precise source weights and intermediate levels. We can verify the published result without knowing exactly how many points came from X. '+link('https://github.com/dkships/llm-moods/blob/0a9be34dad2959fe486ae58360f4c6b372800114/supabase/functions/_shared/vibes-scoring.ts','Upstream scoring code')+'</p>'+
  '<p>Behind the score shows the sentiment sample from each platform over the most recent 30 days. It also displays a provisional reading when today’s data passes the quality checks. These update hourly. Only completed Pacific days enter the timeline.</p>'+
  '<p>Post counts indicate coverage. A single prolific account can appear repeatedly. The aggregates cannot tell us how many individual people changed their minds, which accounts drove a swing, or how the general public would answer a survey.</p>'+
  '<h2>How we screen prediction markets</h2><p>We query '+link('https://gamma-api.polymarket.com/public-search?q=best%20AI&limit_per_type=50','Polymarket’s “best AI” search')+' and searches for “best AI agent”, “best AI coding” and “Vals” each hour. We deduplicate by slug, taking up to 50 returned events per search, alongside '+link(market,'Kalshi’s December 2026 Arena market')+'. The search can miss contracts. We count open questions separately from their many possible outcomes. A 60¢ YES position pays $1 if the event occurs and $0 otherwise. Midpoints approximate expectations and can differ from executable prices.</p>'+
  '<p>We match first-place questions by slug and settlement language for Text Arena, Agent Arena, Code Arena WebDev, LiveBench Coding, Vals Index, Vals RSI and Vals Science. These are benchmark families. Contracts within a family can still differ in tie rules, timing or whether they rank models or labs. We map SpaceXAI to xAI. Other competitors can win, so the four prices need not add to 100.</p>'+
  '<p>Polymarket requires at least $100 of 24-hour volume and $5,000 of liquidity per event, four distinct active lab outcomes accepting orders, positive bids, asks below $1 and uncrossed spreads of at most 12¢. The event thresholds do not guarantee trading in each outcome. Kalshi requires a trade in the last complete hour and a valid spread of 8¢ or less for each lab. Partial quotes stay visible outside the basket.</p>'+
  '<p>We keep contracts 7 to 60 days from close. Within each family we use the date nearest 30 days ahead, breaking ties toward the earlier date. We take the median midpoint across venues on that date and average families equally, requiring at least three. This describes a basket of different contests. The filters and equal weights are design choices. '+link(api+'forecasts','Hourly observations')+' begin with v0.2. Historical performance of this basket remains untested.</p>'+
  '<h2>Old blend and candles</h2><p>The comparison series uses 75% tone plus 25% Kalshi through December 30, 2026. It takes the median of at least two YES midpoints at 10 p.m., 11 p.m. and midnight Pacific with spreads up to 8¢ and at least 100 daily contracts. Two quotes are averaged. Missing prices leave gaps.</p>'+
  '<p>Aura has one reading per day. Daily bodies connect adjacent closes. Weekly candles use Monday’s and Sunday’s readings with the high and low of seven complete observations. The separate Kalshi candles use actual hourly trade data and require the full Pacific day, including clock changes. Missing bars stay blank.</p>'+
  '<h2>Updates and gaps</h2><p>The X collector runs at 4:15 a.m. Pacific for the previous day. If coverage fails or the collector pauses, remaining days in the three-day window retain their individual weights. Cloudflare checks every 15 minutes, refreshes markets and reviews hourly, collects use reports from 6 a.m. and looks for a complete prior Pacific day from 8 a.m. Daily publication requires measured scores with full classification, no queued or failed posts and five eligible posts per product. Failed checks retry. A missing use day blocks scores until we recover it or have 14 later complete days. The latest close waits for all four products. Earlier gaps remain visible when a later complete day arrives. Ties share a rank. We skip ties and incomplete days in leader tests.</p>'+
  '<p>June 24 to December 20, 2026 uses the original release inputs. New tone scores are frozen after collection. We retry missing legacy market downloads through January 7. The source may subsequently revise its own history. '+link(api+'health','Update health')+' · '+link(api+'status','Latest close')+'</p>'+
  '<p>LLM Vibes revised its scoring, including neutral treatment in July, classifier changes and a fixed source mix back to September 28. X and Reddit sampling also changed in December. The <a href="#backtest">September 28 window</a> reduces one source of variation. Historical values include revisions and can differ from what readers saw on the day.</p>'+
  '<h2>Why can a lab look unusually strong?</h2><p>LLM Vibes weights each product by its own trailing 28-day mix. Each lab reaches a different audience. Gemini shared Claude’s X search until December 10 and drew around ten relevant X posts per day there. A smaller, enthusiastic audience can still earn a high tone score. From October 22 through December 20 Gemini averaged about 69 eligible posts a day and Claude about 138. <a href="#backtest">Inspect the contributions.</a></p>'+
  '<h2>Review monitoring</h2><p>The '+link(reportUrl,'hourly check')+' reads Every’s series page and RSS feed. A title or URL that matches one lab creates a linked annotation. Keyword matches can miss or misidentify a product. Automatic labels stay outside the historical review test.</p>'+
  '<h2>Reviews, news and X</h2><p>The timeline marks selected publication dates from '+link('https://every.to/vibe-check','Every’s Vibe Checks')+', lab announcements and market reporting. Each links to the source. Grok searched X for contrasting examples. We paraphrased those reported views and linked the returned posts for inspection. We checked the ten post IDs and author handles directly on X. Summaries and model labels can still misread a view.</p>'+
  '<p>Gemini Decision 2 labeled each summary as positive, negative, mixed or neutral. Labels reflect the summary alone. We hid one negative X label because the author supported the restriction while questioning the lab’s own access. The original label is in the download. The curated posts and reviews carry zero weight. A coincident move cannot establish what caused it.</p>'+
  '<h2>The Anthropic case study</h2><p>We searched English-language X posts for Anthropic or Claude alongside pretraining, pre-training or pre training, excluding retweets. X returned 40 results per query. The post timestamps put them in brief windows between 10:49 p.m. and midnight Pacific on December 18, 19 and 20. Those timestamps differed from the requested date filters, so we used the actual times.</p>'+
  '<p>Of 120 posts, 117 had both terms in their own text. The five most active accounts contributed 16. After removing links and handles, we kept one recent, distinct text per account. Gemini Decision 2 classified 106 texts twice. The second pass reversed the order and used a stricter test for personal opinion. The passes share a model and can share errors. The 18 disagreements stay separate. The ten illustrative X posts elsewhere on this page came from a separate search.</p>'+
  '<p>These are short late-night samples. Selection, syndication, bots and keyword choices can skew them. The exercise measures breadth within those windows. <a href="./data/breadth.json" download>Download exact windows, prompts and counts.</a></p>'+
  '<h2>Reproduce the numbers</h2><p>Download the <a href="'+api+'index" download>daily inputs, use reports and X counts</a>, <a href="'+api+'daily.csv" download>scores</a>, <a href="./data/labels.json" download>label criteria</a> and <a href="./data/backtest.json" download>original 75 / 25 tests</a>. The '+link(repo+'/blob/main/docs/index.mjs','scoring code')+' runs in both the browser and the test suite. The '+link(repo+'/blob/main/worker/collect.mjs','collector')+' shows the exact source queries.</p></div>'
}
function route(){
  resize?.disconnect();redraw=null
  $('nav a[href="#prints"]').onclick=null
  const tab=['backtest','methodology','prints','art'].includes(location.hash.slice(1))?location.hash.slice(1):'timeline'
  all('nav a').forEach(a=>a.hash===(location.hash==='#cards'?'#cards':'#'+tab)?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'))
  document.title='Aura Index · '+(tab==='timeline'?'AI lab standings':tab[0].toUpperCase()+tab.slice(1))
  page.classList.toggle('article',tab==='methodology'||tab==='backtest')
  ;({timeline,methodology,backtest,art:()=>mediaRoom(page,last.date),prints:()=>gallery(page)})[tab]()
  if(location.hash==='#cards')$('#cards').scrollIntoView()
  else window.scrollTo(0,0)
}
window.addEventListener('hashchange',route)
route()

refreshWatch()
setInterval(()=>{if(!document.hidden)refreshWatch()},15*60*1000)
