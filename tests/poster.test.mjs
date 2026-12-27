import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {artwork,picks,portraits,selection,trajectory,postArt} from '../docs/poster.mjs'
import {printId} from '../docs/prints.mjs'
import {describe,caption} from '../docs/cards.mjs'
import {labs} from '../docs/index.mjs'

test('every lab has a portrait, the shared cover and a distinct selection of prints',()=>{
  const list=Object.values(picks).flat()
  assert.equal(list.length,14)
  assert.equal(new Set(list).size,14)
  assert.equal(new Set(labs.map(k=>portraits[k])).size,4)
  for(const k of labs){
    for(const id of ['lab','cover',...picks[k]]){
      if(id!=='lab'&&id!=='cover')assert.notEqual(printId(id),null)
      for(const small of [true,false]){
        const bytes=readFileSync(new URL('../docs/'+artwork(k,id,small),import.meta.url))
        assert.equal(bytes.toString('ascii',8,16),'WEBPVP8 ')
        const width=bytes.readUInt16LE(26),height=bytes.readUInt16LE(28)
        assert.equal(width,2*height)
        assert.ok(width>=(small?260:1080))
      }
    }
  }
})

test('a dated link keeps a fixed design even if a new daily print appears',()=>{
  assert.equal(selection('daily',2),'003')
  assert.equal(selection('003',98),'003')
  assert.equal(selection('4',98),'004')
  assert.equal(selection('cover',98),'cover')
  for(const bad of [null,'','../other','004.png','0','101','-1']){
    assert.equal(selection(bad,5),'lab')
    assert.equal(artwork('claude',selection(bad,5)),'./assets/series/claude.webp')
  }
})

test('posters preserve calendar positions and the true relative height of each close',()=>{
  const pts=trajectory([40,null,45,50,60],10,410,140,200)
  assert.deepEqual(pts.map(p=>p.x),[10,110,210,310,410])
  assert.deepEqual(pts.map(p=>p.y),[240,null,190,140,40])
  assert.deepEqual(trajectory([50,50],10,410,140,200).map(p=>p.y),[140,140])
  assert.deepEqual(trajectory([50,51],10,410,140,200).map(p=>p.y),[150,130])
})

test('caption names the interval and score, and never infers causation from a coincident event',()=>{
  const rows=[{date:'2026-12-31',claude:{aura:61.5,sentiment:65,xAdjustment:0}},{date:'2027-01-01',claude:{aura:54.4,sentiment:57,xAdjustment:0}}]
  const info=describe(rows,1,'claude',1,[{day:'2027-01-01',id:'claude',title:'Coincidence',type:'Release'}])
  assert.equal(caption('claude',info,'link'),'Anthropic lost 7.1 points on the Aura Index from Dec 31, 2026 to Jan 1, 2027, closing at 54.4 out of 100. User sentiment took 6.4 points off the score.\n\nlink')
})

test('status links use each selected print, the lab portrait and the front cover',()=>{
  for(const lab of labs){
    const results=new Set()
    for(let i=1;i<=12;i++){
      const day='2026-12-'+String(i).padStart(2,'0')
      results.add(postArt({lab,day,days:'1'}))
      assert.equal(postArt({lab,day,days:'7'}),'lab')
      assert.equal(postArt({lab,day,days:'30'}),'cover')
    }
    assert.deepEqual(results,new Set(picks[lab]))
  }
})
