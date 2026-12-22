import {test} from 'node:test'
import assert from 'node:assert/strict'
import {aggregate,canReceive,allowed,ingest,delivery} from '../worker/social.mjs'
import {labs} from '../docs/index.mjs'
import {createHash} from 'node:crypto'
const now=Date.parse('2026-12-22T19:00Z')
const id=t=>String((BigInt(t)-1288834974657n)<<22n)
const h=n=>n.toString(16).padStart(16,'0')
function sample(){
  const rows=Array.from({length:80},(_,i)=>[id(Date.parse('2026-12-21T08:00Z')+Math.floor(i/20)*21600000+Math.floor((i%20)/7)*7200000+i),h(i),h(300+i),['p','m','n','o'][i%4]])
  return {date:'2026-12-21',labs:Object.fromEntries(labs.map(k=>[k,structuredClone(rows)]))}
}
test('unauthorized, redirected or missing uploads cannot reach a database write',async()=>{
  const token='a'.repeat(64),digest=createHash('sha256').update(token).digest('hex')
  assert.equal(await allowed('Bearer '+token,digest),true)
  for(const hdr of [null,'Bearer '+token,'Basic abc',''])assert.equal(await allowed(hdr),false)
  const res=await ingest(new Request('https://example.com',{method:'POST'}),()=>assert.fail())
  assert.equal(res.status,401)
  assert.equal(canReceive('2026-12-21','2026-12-21',now),true)
  assert.equal(canReceive('2026-12-22','2026-12-22',now+86400000),false)
  assert.equal(canReceive('2026-12-22','2026-12-21',now+86400000),true)
  assert.equal(canReceive('2026-12-21','2026-12-20',now+86400000),false)
})
test('use snowflake time, cap authors, deduplicate text and discard all identifiers',()=>{
  const d=sample(),r=d.labs.claude
  r[0][1]=r[1][1];r[2][2]=r[4][2];r.push([...r[6]])
  const s=aggregate(d,now)
  assert.equal(s.labs.claude.seen,80);assert.equal(s.labs.claude.count,58)
  assert.equal(s.labs.gemini.count,60)
  assert.deepEqual(s.labs.grok.bins[2],{seen:20,p:5,n:5,m:5})
  assert.ok(!JSON.stringify(s).includes(r[1][1]))
})
test('a thin, misdated, or malformed batch never qualifies',()=>{
  for(const f of [r=>r.pop()&&r.splice(0,20),r=>r[1][0]=id(now),r=>r[4][1]='name',r=>r[8][3]='unknown',r=>r.forEach(i=>i[3]='o'),r=>r.forEach(i=>i[1]=h(1)),r=>r[1][0]=id(Date.parse("2026-12-21T09:30Z")),r=>r.push(...r,...r)]){
    const d=sample()
    f(d.labs.grok)
    assert.throws(()=>aggregate(d,now))
  }
})

test('a complete 48-search day fits the transport and publishes only aggregates',()=>{
  const d=sample()
  for(const k of labs)d.labs[k]=Array.from({length:180},(_,i)=>[id(Date.parse('2026-12-21T08:30Z')+Math.floor(i/15)*7200000+i),h(i),h(300+i),'p'])
  assert.ok(JSON.stringify(d).length<54000)
  const result=aggregate(d,now)
  assert.equal(result.pilot,true)
  assert.deepEqual(result.labs.gemini.slots,Array(12).fill(15))
  assert.equal(result.labs.chatgpt.count,180)
  assert.equal(result.labs.grok.seen,180)
  assert.equal(result.labs.claude.bins[3].p,45)
  assert.ok(!JSON.stringify(result).includes(d.labs.grok[30][0]))
  d.labs.gemini=d.labs.gemini.slice(15)
  assert.throws(()=>aggregate(d,now),/Thin coverage/)
})

test('an excluded mention never blocks a qualifying evaluation by the same author',()=>{
  const d=sample()
  d.labs.grok[3][1]=d.labs.grok[0][1]
  d.labs.grok[3][2]=d.labs.grok[1][2]
  assert.equal(aggregate(d,now).labs.grok.count,60)
})
test('report the actual X delivery separately from the rolling X weight and daily close',()=>{
  const pilot=aggregate(sample(),now)
  assert.equal(delivery(now,'2026-12-21',pilot).state,'calibration')
  const before=Date.parse('2026-12-23T14:59Z'),late=before+60000
  const valid={...pilot,date:'2026-12-22',pilot:false}
  assert.equal(delivery(before,'2026-12-21',pilot).state,'pending')
  assert.equal(delivery(late,'2026-12-21',null).state,'late')
  assert.equal(delivery(late,'2026-12-22',null).state,'missed')
  assert.equal(delivery(late,'2026-12-22',valid).state,'received')
  assert.equal(delivery(late,'2026-12-22',valid).counts.claude,60)
  valid.labs.grok.bins[0].seen=0
  assert.equal(delivery(late,'2026-12-22',valid).state,'missed')
  assert.equal(delivery(late+86400000,'2026-12-22',valid).counts,null)
})
