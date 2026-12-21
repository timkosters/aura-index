import {reportUrl,latestWatch,cleanReviews,quote,verifiedSentiment} from './watch.mjs'
import {labs,build,leader,audit,fixedMix,blend,eventTest} from './index.mjs'
import {format,plot,date,names,products,words,svg,imageFile} from './plot.mjs'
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
const logo=k=>'<i class="logo" style="--logo:url(./assets/'+(k==='chatgpt'?'openai':k)+'.svg)"></i>'
const link=(href,title)=>'<a class="ref" href="'+href+'" target="_blank" rel="noopener">'+title+' ↗</a>'
const byDay=([mm,id,title,text,url,type],i)=>({day:'2026-'+mm,id,title,text,url,type:type||'Every · Vibe Check',i})
const fmtDiff=x=>x==null?'–':(x>0?'+':x<0?'−':'')+format(Math.abs(x))
const change=(a,b)=>a==null||b==null?null:a-b
const pct=(n,d)=>d?(100*n/d).toFixed(1)+'%':'–'
function chips(opts,current,attr) {
  return '<div class="chips">'+opts.map(([k,v])=>'<button data-'+attr+'="'+k+'" aria-pressed="'+(current===k)+'">'+v+'</button>').join('')+'</div>'
}
const media=matchMedia('(prefers-color-scheme:light)')
const themes=['dark','light','system']
const isLight=()=>root.dataset.theme==='light'||(root.dataset.theme==='system'&&media.matches)
let resize=null,redraw
function theme(next){
  const prev=root.dataset.theme||'dark'
  const mode=next?themes[(themes.indexOf(prev)+1)%3]:prev
  root.dataset.theme=mode
  root.classList.toggle('light',isLight())
  try{localStorage.auraTheme=mode}catch{}
  $('#theme').innerHTML=icon({dark:'moon',light:'sun',system:'system'}[mode],18)
  $('#theme').title='Theme · '+mode+' (switch to '+themes[(themes.indexOf(mode)+1)%3]+')'
  $('#theme').setAttribute('aria-label',$('#theme').title)
  redraw?.()
}
theme()
media.addEventListener('change',()=>theme(false))
$('#theme').onclick=()=>theme(true)
const data=await Promise.all(['daily','events','reactions','labels','breadth'].map(async f=>{
  const res=await fetch('./data/'+f+'.json')
  if(!res.ok)throw Error(f)
  return res.json()
})).catch(()=>{
  page.innerHTML='<h1>Data unavailable</h1><p>Reload this page or download the <a href="./data/aura.csv">daily scores</a>.</p>'
})
const [raw,entries,social,{labels},breadth]=data
const rows=build(raw),last=rows.at(-1),events=entries.map(byDay), recent=rows.filter(r=>r.date>=fixedMix)
const idAt=d=>rows.findIndex(r=>r.date===d)
const latest=date(last.date,true)
const order=[...labs].sort((a,b)=>(last[b].score??-1)-(last[a].score??-1))
let windowSize=30,key='score',visible=[...order],showEvents=true,pinned=null,focusEvent=null
let feed='events',filter='all',count=5
const signalNames={score:'Aura score',sentiment:'Sentiment',market:'Market price'}
const marker=e=>e.type.startsWith('Every')?'<b class="every">E</b>':icon('flag',13)
function card(k,i){
  const score=last[k].score, delta=change(score,rows.at(-8)[k].score)
  const rank=order.every(id=>last[id].score!=null)?1+order.filter(id=>last[id].score>score).length:'–'
  return '<button class="card '+k+'" data-card="'+k+'" title="Focus on '+names[k]+' in the chart" aria-pressed="false">'+
    '<canvas aria-hidden="true"></canvas><span class="lab">'+logo(k)+names[k]+'</span><span class="rank">#'+rank+'</span>'+
    '<strong>'+format(score)+'</strong><span class="delta"><b class="'+(delta>0?'pos':delta<0?'neg':'')+'">'+(delta?icon(delta>0?'up':'fall',14):'')+fmtDiff(delta)+'</b> 7d</span></button>'
}
let hourly,watchError=false
const localTime=d=>new Date(d).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Los_Angeles'})+' PT'
function watchPanel(){
  const panel=$('#watch')
  if(!panel)return
  if(!hourly){
    panel.innerHTML='<span class="explain">Hourly watch · '+(hourly===null?'Feed unavailable. Daily scores are still available.':'Checking the latest market hour…')+'</span>'
    return
  }
  const stale=Date.now()-Date.parse(hourly.checkedAt)>2*3600000
  const reviews=cleanReviews(hourly)
  const active=!hourly.marketClosed && Date.now()<Date.parse('2026-12-31T15:00:00Z')
  let markup='<div class="row"><h2>Hourly watch</h2><small>'+(stale?'Last successful check · ':'Checked ')+localTime(hourly.checkedAt)+'</small></div>'
  if(active) {
    markup+='<p>Kalshi at '+localTime(hourly.hour)+' · Change in percentage points since the '+date(last.date)+' market reading. Aura uses the final three hourly readings each day.</p>'
    markup+='<div class="meters">'+order.map(k=>{
      const mid=quote(hourly.markets?.[k]),diff=change(mid,last[k].market)
      return '<div class="'+k+'">'+logo(k)+'<span>'+names[k]+'</span><b>'+format(mid,'market')+'</b><small class="'+(diff>0?'pos':diff<0?'neg':'')+'">'+fmtDiff(diff)+'</small></div>'
    }).join('')+'</div>'
  } else {
    markup+='<p>The year-end market has closed. Combined scores are paused at '+date(last.date,true)+' pending contract review.</p>'
    const batch=verifiedSentiment(hourly)
    if(batch){
      markup+='<p>LLM Vibes sentiment only · '+date(batch.date,true)+' · Eligible post counts alongside scores</p><div class="meters">'+order.map(k=>{
        const q=batch.labs[k]
        return '<div class="'+k+'">'+logo(k)+'<span>'+names[k]+'</span><b>'+format(q.score)+'</b><small>'+q.eligible+' posts</small></div>'
      }).join('')+'</div>'
    }
  }
  if(stale||watchError||hourly.issues.length)markup+='<p class="neg">'+(stale?'Hourly update overdue. ':watchError?'Refresh failed. Showing last check. ':'')+(hourly.issues.length?'One or more updates need review. ':'')+link(reportUrl,'Check source status')+'</p>'
  if(reviews.length)markup+='<div class="reviews"><span>Latest from Every</span>'+reviews.slice(0,2).map(r=>link(r.url,r.title)).join('')+'</div>'
  panel.innerHTML=markup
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
    if(added&&$('#feed')){renderFeed();draw()}
  } catch {watchError=true;hourly??=null}
  watchPanel()
}

function timeline(){
  const pre=rows[idAt('2026-12-17')].claude,after=rows[idAt('2026-12-20')].claude
  const movement=fmtDiff(after.score-pre.score), sentimentEffect=fmtDiff(.75*(after.sentiment-pre.sentiment))
  page.innerHTML='<section class="intro"><div><h1>AI lab standings</h1><p>Online sentiment and prediction markets, combined in a daily score from 0 to 100.</p></div><div class="date">'+icon('calendar')+latest+'<span>PT</span></div></section>'+
  '<section class="cards" aria-label="Latest scores and seven-day point changes">'+order.map(card).join('')+'</section>'+
  '<section class="panel chart"><div class="row tools"><div class="heading"><h2>History</h2><label class="select"><select id="signal" aria-label="Chart metric">'+Object.entries(signalNames).map(([id,t])=>'<option value="'+id+'">'+t+'</option>').join('')+'</select>'+icon('down',15)+'</label></div>'+
  '<div class="controls">'+chips([[7,'7D'],[30,'30D'],[90,'90D'],[rows.length,'All']],windowSize,'window')+
  '<button id="save" class="ic bordered" aria-label="Download chart PNG" title="Download chart PNG">'+icon('save',17)+'</button></div></div>'+
  '<div class="row key"><div class="legend">'+order.map(k=>'<button class="'+k+'" data-series="'+k+'"><i></i>'+names[k]+'</button>').join('')+'</div><button id="toggle"><span class="switch"></span>Events</button></div>'+
  '<div id="graph"><div id="lines"></div><div id="targets"></div><div id="tooltip" hidden></div></div>'+
  '<div id="foot"></div></section><div id="examine"></div>'+
  '<section class="panel" id="watch"></section>'+
  '<section class="panel case claude"><div><div class="kicker">Dec 18 &nbsp; / &nbsp; Anthropic</div><h2>How wide was the backlash?</h2><p>After Anthropic announced limits on pretraining help, its score changed by <b>'+movement+' points</b> from Dec 17 to 20. The sentiment contribution was '+sentimentEffect+' points. The timing alone cannot tell us why.</p><button class="btn" id="policy">Inspect Dec 18 '+icon('arrow',15)+'</button></div><div class="sample"><h3>Three evening samples on X</h3><p>117 matching posts from 106 accounts</p><div class="stack" aria-hidden="true"></div><div class="breakdown"><span>30 critical</span><span>3 mixed</span><span>55 unclear or reporting</span><span>18 label disagreements</span></div><p>One post per account. Two AI passes agreed on 88 labels, including zero solely supportive posts. This small sample carries zero weight. <a href="#methodology">Sampling details ↗</a></p></div></section><section class="below"><div class="row"><h2>Signals &amp; events</h2><label class="select"><select aria-label="Filter by lab" id="filter"><option value="all">All labs</option>'+order.map(k=>'<option value="'+k+'">'+names[k]+'</option>').join('')+'</select>'+icon('down')+'</label></div><div id="feed"></div></section>'
  all('[data-card]').forEach(el=>{
    const k=el.dataset.card
    aura(el.querySelector('canvas'),labs.indexOf(k))
    el.onclick=()=>{visible=visible.length===1&&visible[0]===k?[...order]:[k];clearPin();draw()}
  })
  all('[data-series]').forEach(el=>el.onclick=()=>{
    const k=el.dataset.series
    visible=visible.includes(k)?visible.length===1?[...order]:visible.filter(id=>id!==k):order.filter(id=>id===k||visible.includes(id))
    clearPin();draw()
  })
  all('[data-window]').forEach(el=>el.onclick=()=>{windowSize=+el.dataset.window;clearPin();draw()})
  $('#toggle').onclick=()=>{showEvents=!showEvents;clearPin();draw()}
  $('#signal').value=key
  $('#signal').onchange=e=>{key=e.target.value;draw()}
  $('#save').onclick=async e=>{
    const btn=e.currentTarget
    btn.disabled=true
    try{
      const blob=await imageFile(rows.slice(-windowSize),visible,key)
      const a=document.createElement('a')
      a.download='aura-'+key+'-'+windowSize+'d-'+last.date+'.png';a.href=URL.createObjectURL(blob);a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),15000)
    }finally{btn.disabled=false}
  }
  watchPanel()
  $('#policy').onclick=()=>jump(events.find(e=>e.type==='Policy'))
  $('.stack').innerHTML=['critical','mixed','other','disputed'].map(k=>'<i style="flex:'+breadth.agreement[k]+'"></i>').join('')
  $('#filter').value=filter
  $('#filter').onchange=e=>{filter=e.target.value;count=5;renderFeed()}
  renderFeed()
  redraw=draw
  resize=new ResizeObserver(()=>{if($('#graph'))draw()})
  resize.observe($('#graph'))
  draw()
}
function clearPin(){pinned=null;focusEvent=null}
function jump(e){
  if(e.day>last.date)return
  const need=rows.length-idAt(e.day)+2
  if(need>windowSize)windowSize=[30,90,rows.length].find(n=>n>=need)||rows.length
  if(!visible.includes(e.id))visible=[...order]
  showEvents=true;pinned=e.day;focusEvent=e
  draw()
  $('.chart').scrollIntoView({block:'center',behavior:'smooth'})
}
function draw(){
  const graph=$('#graph'),lines=$('#lines'),tip=$('#tooltip'),days=rows.slice(-windowSize)
  const width=graph.clientWidth,height=graph.clientHeight
  if(!width)return
  for(const el of all('[data-card]'))el.setAttribute('aria-pressed',visible.length===1&&el.dataset.card===visible[0])
  for(const el of all('[data-series]'))el.setAttribute('aria-pressed',visible.includes(el.dataset.series))
  for(const el of all('[data-window]'))el.setAttribute('aria-pressed',+el.dataset.window===windowSize)
  $('#toggle').setAttribute('aria-pressed',showEvents)
  const {body,pins,idx,x,cursor}=plot({width,height,rows:days,visible,key,events:showEvents?events:[],light:isLight()})
  lines.innerHTML=svg(width,height,body+'<g id="cursor"></g>')
  lines.tabIndex=0;lines.role='slider'
  lines.setAttribute('aria-label',words[key]+' history. Arrow keys explore days, Enter pins a date, Escape clears.')
  lines.setAttribute('aria-valuemin',1);lines.setAttribute('aria-valuemax',days.length)
  const trg=$('#targets')
  trg.innerHTML=pins.map(({px,list})=>'<button class="pin '+list[0].id+'" style="left:'+px+'px" aria-label="'+list.map(e=>date(e.day)+' '+e.title).join(', ')+'">'+(list.length===1?marker(list[0]):list.length)+'</button>').join('')
  $('#foot').innerHTML='<div>'+(showEvents?'<span><b class="every">E</b> Every Vibe Check</span><span>'+icon('flag',14)+' Lab &amp; market news</span>':'<span>'+date(days[0].date)+' – '+latest+'</span>')+'</div><span>'+(key==='score'?'75% sentiment · 25% market':key==='market'?'Kalshi · Year-end Arena winner':'LLM Vibes · Daily sentiment')+' <a href="#methodology" aria-label="Read methodology">'+icon('up',14)+'</a></span>'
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
  '<div class="scroll"><table><thead><tr><th>Product</th><th>Eligible posts</th><th>Sentiment</th><th>Market price</th><th>Aura</th><th>1d change</th></tr></thead><tbody>'+
  visible.map(k=>'<tr><td class="'+k+'"><i></i>'+products[k]+'</td><td>'+raw[i][k].eligible+'</td><td>'+format(r[k].sentiment)+'</td><td>'+format(r[k].market,'market')+'</td><td>'+format(r[k].score)+'</td><td>'+fmtDiff(change(r[k].score,rows[i-1]?.[k].score))+'</td></tr>').join('')+'</tbody></table></div></section>'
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
    const j=idAt(e.day),delta=news&&j>0?change(rows[j][e.id].score,rows[j-1][e.id].score):null
    return '<article class="event '+e.id+'"><time>'+date(e.day)+'</time><span class="badge">'+logo(e.id)+'</span><div><div class="source">'+link(news?e.url:'https://x.com/'+e.user+'/status/'+e.post,news?e.type:'@'+e.user)+(tone?'<span>AI tone · '+tone+'</span>':'')+'</div>'+
    '<h3>'+(news&&!pending?'<button data-go="'+e.i+'">'+e.title+'</button>':e.title)+'</h3><p>'+e.text+'</p></div>'+(news?(pending?(e.day>'2026-12-30'?'<small>After series</small>':'<small>Awaiting close</small>'):'<button class="btn jump" data-go="'+e.i+'" title="View daily change and inputs">'+fmtDiff(delta)+' pts '+icon('arrow',15)+'</button>'):'')+'</article>'
  }).join('')+(count<shown.length?'<button class="btn more">Show more ('+(shown.length-count)+') '+icon('down')+'</button>':''))
  all('[data-feed]').forEach(btn=>btn.onclick=()=>{feed=btn.dataset.feed;count=5;renderFeed()})
  all('[data-go]').forEach(btn=>btn.onclick=()=>jump(events[+btn.dataset.go]))
  if($('.more'))$('.more').onclick=()=>{count+=6;renderFeed()}
}
function backtest(){
  page.innerHTML='<section class="intro"><div><h1>Backtest</h1><p>How much do the results depend on the formula? Replay the same days with a different weight.</p></div></section>'+
  '<div id="period">'+chips([['full','All '+rows.length+' days'],['recent','Since Sep 28'],['sixty','Last 60 days']],'full','period')+'</div>'+
  '<section class="panel labtest"><div class="row"><h2>Change the mix</h2><button id="reset" class="btn">Reset to 75 / 25</button></div>'+
  '<div class="mix"><label for="weight">Sentiment <b id="sval"></b></label><label for="weight"><b id="mval"></b> Market</label></div>'+
  '<input type="range" min="0" max="100" value="25" id="weight" aria-label="Market weight in percent">'+
  '<div id="sim" aria-live="polite"></div></section><div id="tests" class="prose"></div>'
  let period=rows
  const slider=$('#weight')
  function calculate(){
    const w=+slider.value,a=audit(period,w)
    $('#sval').textContent=(100-w)+'%';$('#mval').textContent=w+'%'
    const sorted=[...labs].sort((a,b)=>blend(last[b],w)-blend(last[a],w))
    $('#sim').innerHTML='<div class="benchmarks">'+[
      ['Leader on '+date(last.date),names[leader(last,w)]||'Unranked','At your selected weights'],
      ['Agreement with Aura',pct(a.same,a.paired),a.same+' of '+a.paired+' comparable days'],
      ['Lead changes',a.switches,a.adjacent+' consecutive comparisons']
    ].map(([title,v,n])=>'<div><span>'+title+'</span><strong>'+v+'</strong><small>'+n+'</small></div>').join('')+'</div>'+
    '<h3>Simulated standings · '+latest+'</h3>'+sorted.map(k=>'<div class="bar '+k+'"><span>'+names[k]+'</span><div><i style="width:'+blend(last[k],w)+'%"></i></div><b>'+format(blend(last[k],w))+'</b></div>').join('')
    const stat=audit(period),alt=audit(period,25,true),market=audit(period,100),sent=audit(period,0)
    const signed=eventTest(period,entries,labels)
    const complete=period.filter(r=>labs.every(k=>r[k].score!=null)).length
    const usable=period.flatMap(r=>labs.map(k=>r[k].score)).filter(v=>v!=null).length
    const paired=period.filter(r=>labs.every(k=>r[k].score!==null))
    const avg=f=>paired.reduce((t,r)=>t+f(r),0)/paired.length
    const drivers=labs.map(k=>({k,s:avg(r=>r[k].sentiment)*(1-w/100),m:avg(r=>r[k].market)*w/100,posts:avg(r=>raw[idAt(r.date)][k].eligible)})).sort((a,b)=>b.s+b.m-a.s-a.m)
    $('#tests').innerHTML='<h2>What drove the gap?</h2><p>Average points at your selected weights across '+paired.length+' complete days from '+date(period[0].date)+' to '+latest+'. Post counts show the size of the sample. They carry no extra weight.</p><div class="scroll"><table><thead><tr><th>Lab</th><th>Sentiment pts</th><th>Market pts</th><th>Score</th><th>Posts / day</th></tr></thead><tbody>'+drivers.map(({k,s,m,posts})=>'<tr><td class="'+k+'"><i></i>'+names[k]+'</td><td>'+format(s)+'</td><td>'+format(m)+'</td><td>'+format(s+m)+'</td><td>'+Math.round(posts)+'</td></tr>').join('')+'</tbody></table></div>'+
    '<h2>Can the index anticipate sentiment?</h2><p>For each eligible day, we compared the leader with the product that led LLM Vibes seven calendar days later. A simple baseline picks today’s sentiment leader. This uses revised history. The seven-day windows overlap and both sides use LLM Vibes, so this is a limited check on persistence.</p>'+
    '<div class="scroll"><table><thead><tr><th>Signal</th><th>Matches</th><th>Hit rate</th></tr></thead><tbody>'+
    [['Aura Index',stat.hits,stat.tests],['Sentiment alone',stat.baseline,stat.tests],['Market alone',market.hits,market.tests],['Your mix',a.hits,a.tests]].map(([title,n,d])=>'<tr><td>'+title+'</td><td>'+n+' / '+d+'</td><td>'+pct(n,d)+'</td></tr>').join('')+'</tbody></table></div>'+
    '<p>Each row requires unique leaders for the signal, Aura and current and future sentiment. Changing the mix only changes the last row. The sample is too short to establish a forecasting advantage. A high hit rate can simply mean one lab stayed ahead for weeks.</p>'+
    '<h2>What holds up?</h2><p>From '+date(period[0].date)+' through '+latest+', '+usable+' of '+period.length*4+' lab scores passed the filters. All four labs had scores on '+complete+' days. We skip incomplete rankings and ties, and count switches only across adjacent ranked dates.</p>'+
    '<p>Using the last reported trade instead of the closing quote changes the leader on <b>'+(alt.paired-alt.same)+' of '+alt.paired+' comparable days</b>. Removing the market entirely changes it on <b>'+(sent.paired-sent.same)+' of '+sent.paired+'</b>. Both comparisons keep the daily volume floor when a price is used.</p>'+
    '<h2>Does Every agree?</h2><p>Gemini classified our summaries of Every’s reviews. We kept only clearly positive or negative labels with scores available one day before publication and three days after. The score moved in the same direction in <b>'+signed.filter(r=>r.match).length+' of '+signed.length+' cases</b>. The sample is small and selected. Several reviews cover features, while the scores cover whole products.</p>'+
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
  page.innerHTML='<section class="intro"><div><h1>Methodology</h1><p>Version 0.1.0 &nbsp;·&nbsp; '+date(rows[0].date)+' to '+latest+' &nbsp;·&nbsp; Pacific time</p></div><a class="btn" href="./data/aura.csv" download>'+icon('save')+' Daily CSV</a></section>'+
  '<div class="prose"><p class="lede">Aura tracks how positively people talk about four AI products online and how traders price their labs’ chances of winning a particular benchmark.</p>'+
  '<div class="panel formula"><h3>Aura score</h3><div><span>75%</span> sentiment <em>+</em> <span>25%</span> market price</div><p>For OpenAI on '+date(last.date)+', a sentiment score of '+last.chatgpt.sentiment+' and a market price of '+last.chatgpt.market+' gave '+format(last.chatgpt.score)+' points.</p></div>'+
  '<p>Both inputs run from 0 to 100. We gave sentiment three times the weight because perception is the question. The weights are judgment calls. Scores use full precision for ranking and show one decimal. The 7d change compares two closes seven calendar days apart. <a href="#backtest">Try another weighting.</a></p>'+
  '<h2>Which products stand in for each lab?</h2><div class="scroll"><table><thead><tr><th>Lab</th><th>LLM Vibes</th><th>Kalshi suffix</th></tr></thead><tbody>'+
  labs.map((k,i)=>'<tr><td class="'+k+'"><i></i>'+['OpenAI','Anthropic','Google DeepMind','xAI'][i]+'</td><td>'+products[k]+'</td><td>'+['OAI','A','GOOG','XAI'][i]+'</td></tr>').join('')+'</tbody></table></div>'+
  '<h2>Online sentiment</h2><p>'+link(vibes,'LLM Vibes')+' classifies reactions from X, Reddit, Hacker News, Bluesky and App Store reviews. We take its published daily product score, including its smoothing. Neutral posts receive half credit under the current method. We require a measured score with at least five eligible posts.</p>'+
  '<p>Post counts indicate coverage. A single prolific account can appear repeatedly. The aggregates cannot tell us how many individual people changed their minds, which accounts drove a swing, or how the general public would answer a survey.</p>'+
  '<h2>Market expectations</h2><p>We use '+link(market,'Kalshi’s year-end 2026 market')+' for the lab leading Arena’s text leaderboard on December 31. Traders price a particular outcome under Arena’s ranking rules. A price of 75.6 contributes 18.9 points to Aura. Other labs can win, so we keep the four prices on their original scale.</p>'+
  '<p>For each KXLLM1-26DEC31 contract, we take the midpoint of the closing YES bid and ask at 10 p.m., 11 p.m. and midnight Pacific. We discard missing or crossed quotes and spreads wider than eight points. We require at least two valid closes and 100 contracts of reported daily volume. We take the median, averaging two if only two survive.</p>'+
  '<p>The thresholds limit the effect of stale or unusually wide quotes. They are design choices. The <a href="#backtest">backtest</a> also tries the last trade. As settlement approaches, the price can dominate changes. This edition ends before settlement and requires a new contract review to continue.</p>'+
  '<h2>Gaps and revisions</h2><p>The first edition covered June 24 to December 20, 2026. Daily checks run at 8:23 a.m. Pacific with a 12:23 p.m. retry through December 31. Scores end with the December 30 close. Each run rechecks the preceding seven published dates. We log revised post counts and sentiment scores. A change above five sentiment points, a revised market input, or incomplete new data holds publication for review. <a href="./data/revisions.json">Revision history</a> · <a href="./data/status.json">Latest close</a>. Each day ends at the next Pacific midnight, including the extra hour when clocks change. When an input fails, the score stays blank. We rank days only when all four scores exist. Exact ties share a rank and drop out of leader tests.</p>'+
  '<p>LLM Vibes revised its scoring, including neutral treatment in July, classifier changes and a fixed source mix back to September 28. X and Reddit sampling also changed in December. The <a href="#backtest">September 28 window</a> reduces one source of variation. Historical values include revisions and can differ from what readers saw on the day.</p>'+
  '<h2>Why can a lab look unusually strong?</h2><p>LLM Vibes weights each product by its own trailing 28-day mix. Each lab reaches a different audience. Gemini shared Claude’s X search until December 10 and drew around ten relevant X posts per day there. The score measures the tone of sampled reactions. A smaller, enthusiastic audience can outscore a much larger one. A 40-point difference in the year-end market adds another ten Aura points. <a href="#backtest">Inspect the contributions.</a></p>'+
  '<h2>Hourly observations</h2><p>The '+link(reportUrl,'hourly watch')+' checks the latest completed hour’s Kalshi YES midpoint. Quotes require a trade that hour and a spread of eight points or less. Hourly moves are relative to the published market reading. These observations stay separate from daily scoring. After the market closes, the watch displays daily LLM Vibes sentiment separately until a new market is reviewed. The watch checks '+link('https://every.to/vibe-check','Every’s series')+' and its public RSS feed for new reviews. Single-lab keyword matches appear on the timeline with a link. Machine-matched headlines carry zero weight and stay outside the editorial backtest.</p>'+
  '<h2>Reviews, news and X</h2><p>The timeline marks selected publication dates from '+link('https://every.to/vibe-check','Every’s Vibe Checks')+', lab announcements and market reporting. Each links to the source. Grok searched X for contrasting examples. We paraphrased those reported views and linked the returned posts for inspection. We checked the ten post IDs and author handles directly on X. Summaries and model labels can still misread a view.</p>'+
  '<p>Gemini Decision 2 labeled each summary as positive, negative, mixed or neutral. Labels reflect the summary alone. We hid one negative X label because the author supported the restriction while questioning the lab’s own access. The original label is in the download. The curated posts and reviews carry zero weight, avoiding a second vote for X. A coincident move cannot establish what caused it.</p>'+
  '<h2>The Anthropic case study</h2><p>We searched English-language X posts for Anthropic or Claude alongside pretraining, pre-training or pre training, excluding retweets. X returned 40 results per query. The post timestamps put them in brief windows between 10:49 p.m. and midnight Pacific on December 18, 19 and 20. Those timestamps differed from the requested date filters, so we used the actual times.</p>'+
  '<p>Of 120 posts, 117 had both terms in their own text. The five most active accounts contributed 16. After removing links and handles, we kept one recent, distinct text per account. Gemini Decision 2 classified 106 texts twice. The second pass reversed the order and used a stricter test for personal opinion. The passes share a model and can share errors. The 18 disagreements stay separate. The ten illustrative X posts elsewhere on this page came from a separate search.</p>'+
  '<p>These are short late-night samples. Selection, syndication, bots and keyword choices can skew them. The exercise measures breadth within those windows. <a href="./data/breadth.json" download>Download exact windows, prompts and counts.</a></p>'+
  '<h2>Reproduce the numbers</h2><p>Download the <a href="./data/daily.json" download>daily inputs</a>, <a href="./data/aura.csv" download>scores</a>, <a href="./data/labels.json" download>label criteria</a> and <a href="./data/backtest.json" download>backtest</a>. The '+link(repo+'/blob/main/docs/index.mjs','scoring code')+' runs in both the browser and the test suite. The '+link(repo+'/blob/main/scripts/snapshot.py','collector')+' shows the exact source queries.</p></div>'
}
function route(){
  resize?.disconnect();redraw=null
  const tab=['backtest','methodology'].includes(location.hash.slice(1))?location.hash.slice(1):'timeline'
  all('nav a').forEach(a=>a.hash==='#'+tab?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'))
  document.title='Aura Index · '+(tab==='timeline'?'AI lab standings':tab[0].toUpperCase()+tab.slice(1))
  page.classList.toggle('article',tab!=='timeline')
  ;({timeline,methodology,backtest})[tab]()
  window.scrollTo(0,0)
}
window.addEventListener('hashchange',route)
route()

refreshWatch()
setInterval(()=>{if(!document.hidden)refreshWatch()},15*60*1000)
