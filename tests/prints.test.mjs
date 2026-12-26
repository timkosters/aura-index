import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {titles} from '../docs/titles.mjs'
import {number,printId,printPath,dailyPrint} from '../docs/prints.mjs'
import {sunPath} from '../docs/plot.mjs'

test('each print and its thumbnail are distinct and use the same aspect ratio',()=>{
  assert.equal(titles.length,100)
  assert.equal(new Set(titles).size,100)
  const files=new Set()
  for(const [index,title] of titles.entries()){
    assert.match(title,/^[a-zA-Z ]+$/)
    for(const small of [true,false]){
      const bytes=readFileSync(new URL('../docs/'+printPath(index,small),import.meta.url))
      assert.equal(bytes.toString('ascii',8,16),'WEBPVP8 ')
      const width=bytes.readUInt16LE(26),height=bytes.readUInt16LE(28)
      assert.equal(width,height*2)
      assert.ok(width>=(small?420:800))
      files.add(bytes.toString('base64',32,108))
    }
    assert.equal(printId(number(index)),index)
  }
  assert.equal(files.size,200)
})

test('print selectors only accept in-range unsigned decimal numbers',()=>{
  for(const invalid of [null,'00','101','-2','1.2','<svg>',' 3','1e1','0xA','9999999'])assert.equal(printId(invalid),null)
  assert.equal(printId('1'),0)
  assert.equal(printId('100'),99)
})
test('each close pairs four distinct prints and cycles through the whole set in 100 days',()=>{
  const issues=new Set()
  for(let i=0;i<100;i++){
    const day=new Date(Date.UTC(2026,11,1+i)).toISOString().slice(0,10)
    const selection=[0,1,2,3].map(lab=>dailyPrint(day,lab))
    assert.equal(new Set(selection).size,4)
    issues.add(selection[0])
  }
  assert.equal(issues.size,100)
  assert.ok(readFileSync('docs/assets/aura.svg','utf8').includes(sunPath))
})
