import {labs,standings,breakdown,round1,composite,preferenceReplay} from './index.mjs'
import {names,format,date} from './plot.mjs'
const diff=v=>v==null?'–':(v>0?'+':'')+format(v)
const sign=v=>v>0?'pos':v<0?'neg':''
const change=v=>'<span class="'+sign(v)+'">'+diff(v)+'</span>'
function leaders(r,w){
  const values=labs.map(k=>composite(r[k],w))
  const best=Math.max(...values)
  return labs.filter((_,i)=>values[i]===best).map(k=>names[k]).join(' & ')
}

export function front(rows){
  const r=rows.at(-1),[{k:a},{k:b}]=standings(r)
  const gap=round1(r[a].aura-r[b].aura)
  const rank=gap?names[a]+' leads '+names[b]+' by '+format(gap)+' pts':leaders(r,20)+' tied for first'
  const sensitive=[10,30].some(w=>leaders(r,w)!==leaders(r,20))
  return '<section class="leadline"><b>'+rank+'</b><a href="#backtest">'+(sensitive?'What could change the lead?':'Test different weights')+' ↗</a></section>'
}
export function mountChanges(el,rows){
  let period=7
  const i=rows.length-1,r=rows[i]
  function draw(){
    const earlier=rows[i-period]
    const ranked=standings(r)
    const changes=ranked.map(({k,rank})=>({k,rank,...breakdown(rows,i,k,period)}))
    const scale=Math.max(1,...changes.map(d=>Math.abs(d.net??0)))
    const leaders=changes.filter(d=>d.net!=null).sort((a,b)=>b.net-a.net)
    const top=leaders[0],bottom=leaders.at(-1)
    el.innerHTML='<div class="row"><h2>What moved?</h2><div class="chips">'+[1,7,30].map(d=>'<button data-compare="'+d+'" aria-pressed="'+(d===period)+'">'+d+'D</button>').join('')+'</div></div>'+
    '<p>'+date(earlier.date)+' to '+date(r.date)+(top?.net>0?' &nbsp; · &nbsp; '+names[top.k]+' '+change(top.net):'')+(bottom?.net<0?' &nbsp; · &nbsp; '+names[bottom.k]+' '+change(bottom.net):'')+'</p>'+
    '<div class="compareGrid"><div class="compareHead"><span>Lab</span><span>Start</span><span>Close</span><span class="swing">Change in points</span><span>Net</span><span>Tone</span><span>Use</span><span>X</span></div>'+
    changes.map(({k,net,tone,use,x})=>'<div class="compareRow '+k+'"><span><i></i>'+names[k]+'</span><span>'+format(earlier[k].aura)+'</span><b>'+format(r[k].aura)+'</b><span class="swing"><i style="width:'+Math.abs(net??0)*49/scale+'%;'+(net<0?'right':'left')+':50%"></i></span>'+change(net)+change(tone)+change(use)+change(x)+'</div>').join('')+
    '</div><small>Tone and use show the change in the 80/20 base. Use includes rounding. X shows how the extra sample changed the result, including any change in coverage. A dash means a close is missing.</small>'
    for(const b of el.querySelectorAll('[data-compare]'))b.onclick=()=>{period=+b.dataset.compare;draw();el.querySelector('[aria-pressed="true"]').focus({preventScroll:true})}
  }
  draw()
}
export function experiment(el,rows,history){
  const r=rows.at(-1)
  const reference=preferenceReplay(rows,history)
  const header='<div class="row"><h2>How much does the formula matter?</h2><button id="restore" class="btn">Reset</button></div>'
  el.innerHTML=header+'<p>Adjust the base weights. The extra X sample keeps its published weight of '+format(r.chatgpt.xWeight*100)+'% for this close.</p><div class="mix"><label for="reported">Sentiment <b id="toneWeight"></b></label><label for="reported">Reported use <b id="useWeight"></b></label></div><input type="range" min="0" max="100" step="5" id="reported" value="20" aria-label="Reported use weight in percent"><div id="alternative" aria-live="polite"></div>'
  const slider=el.querySelector('#reported')
  function draw(){
    const w=+slider.value
    el.querySelector('#toneWeight').textContent=100-w+'%'
    el.querySelector('#useWeight').textContent=w+'%'
    const sorted=[...labs].sort((a,b)=>composite(r[b],w)-composite(r[a],w))
    const scores=sorted.map(k=>{
      const x=composite(r[k],w)
      return '<div class="bar '+k+'"><span>'+names[k]+'</span><div><i style="width:'+x+'%"></i></div><b>'+format(x)+'</b></div>'
    }).join('')
    el.querySelector('#alternative').innerHTML='<h3>'+date(r.date,true)+' · '+(w===20?'Published weights':'Simulation')+'</h3>'+scores+
      '<p>At 10%, 20% and 30% base weight on use, the leaders are <b>'+[10,20,30].map(n=>leaders(r,n)).join(' / ')+'</b>. The 14-day window stays fixed.</p>'+
      '<h3>Seven weekly checks</h3><div class="scroll"><table><thead><tr><th>Signal</th><th>Order matched</th><th>Direction matched</th></tr></thead><tbody>'+
      [['Tone',0],['Aura v0.4 base',20],['Aura v0.3',40],['Use',100],['Your mix',w]].map(([title,weight])=>{
        const t=preferenceReplay(rows,history,weight)
        const cell=(n,total,ties)=>'<td>'+n+' / '+total+(ties?' ('+ties+' flat)':'')+'</td>'
        return '<tr><td>'+title+'</td>'+cell(t.hits,t.pairs,t.ties)+cell(t.directions,t.moves,t.flat)+'</tr>'
      }).join('')+'<tr><td>Frozen use order</td><td>'+reference.fixed+' / '+reference.pairs+'</td><td>Always flat</td></tr></tbody></table></div>'+
      '<p>Each Saturday from October 31 to December 12, 2026, we compared the index with the following week’s explicit preference or switching statements on Hacker News. We reserved those comments for this check. Only '+reference.reports+' capped reports qualified in seven weeks.</p>'+
      '<p><b>Order</b> compares every pair of labs with different counts. <b>Direction</b> compares each lab’s weekly score change with the change in its next week’s preference count. We skip unchanged counts. Tied predictions earn no credit. Each week supplies several related comparisons.</p>'+
      '<p>The extra X sample starts after this test period. The 20% base matched one more change in direction and two fewer pair rankings than the 40% version. Simply keeping the order from all use reports through October 31 did better still. The index describes observed changes. Its ability to predict future swings remains unproven. These tests share a developer audience and some authors with the inputs. They offer limited evidence about preference on one forum, with no independent measure of public opinion.</p>'
  }
  slider.oninput=draw
  el.querySelector('#restore').onclick=()=>{slider.value=20;draw()}
  draw()
}
