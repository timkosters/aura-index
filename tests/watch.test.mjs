import test from 'node:test'
import assert from 'node:assert/strict'
import {cleanReviews,quote} from '../docs/watch.mjs'

test('Treat Every headlines as data in text and attribute contexts',()=>{
  const good={title:'"Gemini" & <x>\'s',date:'2026-12-20',url:'https://every.to/vibe-check/gemini',labs:['gemini']}
  const bad=[{title:42},{title:['x']},{url:'https://every.to.example/vibe-check/fake'},
    {url:'https://every.to/vibe-check/evil" onmouseover="x'},{labs:'x'},{date:'2027-02-30'},{url:[good.url]}]
  const reviews=[null,good,...bad.map(b=>({...good,...b}))]
  assert.deepEqual(cleanReviews({reviews}),[{...good,title:'&quot;Gemini&quot; &amp; &lt;x&gt;&#39;s'}])
})
test('Hourly quotes must have a valid book, trade and matching midpoint',()=>{
  const q={mid:5.3,bid:4.9,ask:5.7,volume:17098.6}
  assert.equal(quote(q),5.3)
  for(const b of [{volume:0},{bid:6},{mid:5},{ask:14},{ask:NaN},{mid:'5.3'}])assert.equal(quote({...q,...b}),null)
  assert.equal(quote(),null)
})

import {verifiedSentiment} from '../docs/watch.mjs'
test('Only show the separate post-settlement series when all four inputs pass',()=>{
  const labs=Object.fromEntries(['chatgpt','claude','gemini','grok'].map(k=>[k,{score:40,eligible:5}]))
  const v={checkedAt:'2027-01-01T20:00:00Z',marketClosed:true,sentiment:{date:'2026-12-31',labs}}
  assert.equal(verifiedSentiment(v),v.sentiment)
  assert.equal(verifiedSentiment({...v,marketClosed:false}),null)
  v.sentiment.labs.grok.score=101
  assert.equal(verifiedSentiment(v),null)
})
