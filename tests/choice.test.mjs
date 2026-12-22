import {requestedCard,describe as describeMove} from '../docs/cards.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {nextUsage,language,comments,usageDay,summarize,bounds} from '../worker/choice.mjs'
import {measure,composite,move,breakdown,chartRows,labs,standings,round1,preferenceReplay} from '../docs/index.mjs'
import {edition,scorecard,csv} from '../worker/edition.mjs'
import {plot} from '../docs/plot.mjs'
const read=f=>JSON.parse(fs.readFileSync('docs/data/'+f+'.json'))
const raw=read('daily'),h=read('use'),data=edition(raw,h),rows=data.rows
const hit=(n,author='p'+n,story=3,comment='I use Codex')=>({objectID:String(n),author,comment_text:comment,story_id:story,created_at_i:1797840000+n})
test('use and explicit preferences are disjoint, including quoted and negative examples',()=>{
  for(const s of ['I use Claude Code','We’ve been using Claude','I am currently using Claude','I pay for Claude'])assert.deepEqual(language(s).use,['claude'])
  for(const s of ['I use Claude Shannon’s paper','I don’t use Claude','I like Claude','I hate Claude','if I use Claude','&gt; I use Claude','I use GPT partition tables','I use Gemini protocol','I use Claude but I prefer Codex'])assert.deepEqual(language(s).use,[])
  assert.deepEqual(language('I use ChatGPT. I work with GPT-6 and I also use Codex').use,['chatgpt'])
  assert.deepEqual(language('I switched to Gemini').preference,['gemini'])
  assert.deepEqual(language('I use Grok but we recommend Claude').preference,['claude'])
})
test('one per author and repeated text, then three per lab and discussion',()=>{
  const hits=[1,2,3,4,5].map(i=>hit(i,'p'+i,9,'I use ChatGPT for task '+i))
  const d=summarize([...hits.reverse(),hit(1),hit(8,'p1',12,'I use Codex too'),hit(11,'x',55,hits[2].comment_text),hit(15,'y',99,'I like ChatGPT')])
  assert.deepEqual(d.use.chatgpt,{authors:5,capped:3,threads:1})
  assert.equal(d.preference.chatgpt.capped,1)
})
test('exact term, time boundaries, missing and truncated search pages fail closed',async()=>{
  assert.equal(bounds('2026-11-01')[1]-bounds('2026-11-01')[0],25*3600)
  assert.equal(bounds('2026-03-08')[1]-bounds('2026-03-08')[0],23*3600)
  const fake=(params={})=>async (url,options)=>{
    assert.equal(options.redirect,'manual')
    const u=new URL(url)
    assert.equal(u.searchParams.get('typoTolerance'),'false')
    assert.equal(u.searchParams.get('queryType'),'prefixNone')
    return Response.json({nbHits:1,nbPages:1,hits:[hit(1)],...params})
  }
  assert.equal(await comments('Codex',...bounds('2026-12-21'),fake({nbHits:1010})),null)
  await assert.rejects(comments('Codex',...bounds('2026-12-20'),fake()))
  await assert.rejects(usageDay('2026-12-21',fake()))
  await assert.rejects(usageDay('2026-12-21',fake({exhaustiveNbHits:false})))
  await assert.rejects(comments('Claude',...bounds('2026-12-21'),async()=>Response.redirect('https://example.com')),/HTTP 302/)
  const list=Array.from({length:40},(_,j)=>hit(j))
  assert.equal((await usageDay('2026-12-21',fake({hits:list,nbHits:40}))).scanned,40)
})
test('archive reconciles, and all observations use past and current days only',()=>{
  assert.equal(h.length,195);assert.equal(h.reduce((s,r)=>s+r.scanned,0),67985)
  for(const d of h)for(const k of labs)for(const f of ['use','preference']){
    const a=d[f][k]
    assert.ok(a.threads<=a.capped&&a.capped<=a.authors&&a.capped<=3*a.threads)
  }
  const before=measure(raw.slice(0,80),h.filter(d=>d.date<=raw[79].date))
  assert.deepEqual(rows.slice(0,80),before)
  const altered=structuredClone(h)
  for(const d of altered)delete d.preference
  assert.deepEqual(measure(raw,altered),rows)
  assert.equal(rows.filter(r=>standings(r)[0].rank).length,177)
})
test('equal use maps to 50 and the scoring rule is identical for each lab',()=>{
  const usage=structuredClone(h)
  for(const d of usage)for(const k of labs)d.use[k]={capped:1,authors:1}
  const series=measure(raw,usage)
  for(const k of labs)assert.equal(series.at(-1)[k].pull,50)
  assert.equal(composite({sentiment:60,pull:50}),58)
  assert.equal(composite({sentiment:60,pull:null}),null)
  assert.throws(()=>composite({},-1))
  assert.equal(composite({sentiment:60,pull:50},0),60)
  assert.equal(composite({sentiment:60,pull:50},100),50)
})
test('missing, stale, inadequate or malformed use does not silently change the formula',()=>{
  const end=h.filter(d=>d.date<=raw.at(-1).date)
  for(const change of [d=>d.pop(),d=>d.splice(-5,1),d=>{d.at(-1).scanned=9},d=>{d.at(-1).use.claude.capped=-1},d=>{for(const r of d.slice(-14))for(const k of labs)r.use[k].capped=0}]){
    const copy=structuredClone(end)
    change(copy)
    assert.equal(measure(raw,copy).at(-1).gemini.aura,null)
    assert.ok(edition(raw,copy).rows.at(-1).date<raw.at(-1).date)
  }
  assert.throws(()=>measure(raw,[...end,end.at(-1)]))
})
test('December 20 decomposition, weekly movements, CSV and live API agree',()=>{
  const {gemini:m}=rows.at(-1)
  assert.deepEqual([m.sentiment,m.reports,m.total,m.aura],[73,15,112,66.2])
  assert.equal(m.pull,100*Math.sqrt(20/132))
  const card=scorecard(rows)
  assert.equal(card.current.gemini.score,66.2)
  assert.equal(card.current.gemini.rank,1)
  assert.equal(csv(data).trim().split('\n').length,721)
  assert.match(csv(data),/2026-12-20,gemini,66.2,/)
  for(const n of [1,7,30])for(const k of labs)for(const [i] of rows.entries()){
    const d=breakdown(rows,i,k,n)
    if(d)assert.equal(round1(d.tone+d.use),move(rows,i,k,n))
  }
})
test('a seven-day chart spans exactly seven changes, with equal starts and signed values',()=>{
  for(const n of [7,30,90]){
    const r=chartRows(rows,n,'change')
    assert.equal(r.length,n+1)
    for(const k of labs){
      assert.equal(r[0][k].change,0)
      assert.equal(r.at(-1)[k].change,move(rows,rows.length-1,k,n))
    }
    for(const width of [262,920])assert.doesNotMatch(plot({width,height:300,rows:r,key:'change',events:[],visible:labs}).body,/NaN|undefined|Infinity/)
  }
})
test('reserved statements, frozen rank benchmark and tie handling reproduce',()=>{
  const r=preferenceReplay(rows,h)
  assert.deepEqual(r,{fixed:25,pairs:30,hits:21,ties:0,reports:38,blocks:7,moves:14,directions:8,flat:0})
  assert.equal(preferenceReplay(rows,h,40).hits,23)
  assert.equal(preferenceReplay(rows,h,40).directions,7)
  assert.equal(preferenceReplay(rows,h,0).hits,13)
  assert.equal(preferenceReplay(rows,h,100).hits,24)
  const same=Object.fromEntries(labs.map(k=>[k,{aura:60}]))
  assert.deepEqual(standings(same).map(t=>t.rank),[1,1,1,1])
})

test('a failed day can be repaired, and cannot permanently block new windows',()=>{
  const present=new Set(['2026-12-22'])
  assert.equal(nextUsage('2026-12-21','2026-12-24',present,0),'2026-12-24')
  assert.equal(nextUsage('2026-12-21','2026-12-24',present,3),'2026-12-23')
  present.add('2026-12-24')
  assert.equal(nextUsage('2026-12-21','2026-12-24',present,0),'2026-12-23')
  for(let i=0;i<14;i++)present.add(new Date(Date.parse('2026-12-24')+86400000*i).toISOString().slice(0,10))
  assert.equal(nextUsage('2026-12-21','2027-01-06',present,0),null)
})

test('direct X needs balanced samples, phases in and out, excludes pilots and reconciles attribution',()=>{
  const days=raw.slice(-7).map(d=>({date:d.date,pilot:false,labs:Object.fromEntries(labs.map(k=>[k,{
    slots:Array.from({length:12},(_,i)=>i%3===0?9:8),bins:Array.from({length:4},()=>({p:6,m:2,n:2,seen:25})),seen:100,count:40
  }]))}))
  const records=days.slice(0,4)
  records[0].pilot=true
  assert.deepEqual(measure(raw,h,{social:records.slice(0,1)}),rows)
  const full=edition(raw,h,records)
  const last=full.rows.slice(-7)
  assert.deepEqual(last.map(d=>d.claude.xDays),[0,1,2,3,2,1,0])
  const m=last[3].claude
  assert.equal(m.xCount,120)
  assert.ok(Math.abs(m.x-100*9/14)<1e-8)
  assert.deepEqual(scorecard(last.slice(0,4)).weights,{tone:60,use:15,x:25})
  assert.equal(m.aura,round1(.6*m.sentiment+.15*m.pull+.25*m.x))
  assert.equal(m.xAdjustment,round1(m.aura-rows.at(-4).claude.aura))
  for(let i=1;i<7;i++)for(const k of labs){
    const d=breakdown(last,i,k,1)
    assert.equal(round1(d.tone+d.use+d.x),d.net)
  }
  assert.throws(()=>measure(raw,h,{social:[days[1],days[1]]}))
  days[6].labs.gemini.bins[0].seen=7
  assert.deepEqual(measure(raw,h,{social:days.slice(-1)}),rows)
})

test('cards use published closes, separate context and skip missing comparisons',()=>{
  const events=[{day:'2026-12-18',id:'claude',title:'Policy change',type:'Policy'},{day:'2026-12-21',id:'claude',title:'Future event',type:'Launch'}]
  const card=describeMove(rows,rows.length-1,'claude',7,events)
  assert.equal(card.d.net,-9.4)
  assert.equal(card.d.tone,-8.8)
  assert.match(card.summary,/60.5 to 51.1/)
  assert.match(card.context,/Dec 18 .*Policy change/)
  assert.equal(describeMove(rows,rows.length-1,'grok',7,events).context,null)
  assert.equal(describeMove(rows,0,'claude',7,events),null)
})

test('published comparisons reconcile with point changes and link to the exact card',()=>{
  const card=scorecard(rows)
  for(const k of labs)for(const period of ['daily','weekly','monthly']){
    const v=card.current[k],c=v.comparisons[period]
    assert.equal(c.net,v[period])
    assert.equal(c.to,v.score)
    assert.equal(round1(c.to-c.from),c.net)
    assert.equal(round1(c.tone+c.use+c.x),c.net)
    const u=new URL(c.card)
    assert.equal(u.origin,'https://labauraindex.com')
    assert.equal(u.hash,'#cards')
    assert.deepEqual(requestedCard(u.search),{lab:k,day:card.through,days:String(c.days)})
  }
  assert.equal(requestedCard('?lab=invalid&day=2026-12-21&days=7'),null)
  assert.equal(requestedCard('?lab=grok&day=2026-12-21&days=2'),null)
  assert.equal(requestedCard('?lab=gemini&day=bogus&days=7'),null)
  const sparse=structuredClone(rows)
  sparse.at(-2).claude.aura=null
  assert.equal(scorecard(sparse).current.claude.comparisons.daily,null)
})
