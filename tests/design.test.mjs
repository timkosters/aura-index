import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const html=readFileSync('docs/index.html','utf8')
function visit(search,storage={},systemLight=false){
  const dataset={design:'paper'}
  let light
  const document={documentElement:{dataset,classList:{toggle:(_,state)=>{light=state}}}}
  runInNewContext(html.match(/<script>([\s\S]+?)<\/script>/)[1],
    {URLSearchParams,document,location:{search},localStorage:storage,matchMedia:()=>({matches:systemLight})})
  return {...dataset,light}
}
test('the first paint is light, preserves auto mode and honors a new dark choice',()=>{
  assert.equal(visit('').light,true)
  assert.equal(visit('',{auraTheme:'dark'}).light,true)
  assert.equal(visit('',{auraTheme:'system'}).light,false)
  assert.equal(visit('',{auraAppearance:'system'},true).light,true)
  assert.equal(visit('',{auraAppearance:'dark'}).light,false)
  assert.equal(visit('?lab=claude&days=7&day=2026-12-21',{auraAppearance:'bad'}).light,true)
})
test('the five design previews open in light mode without overwriting preferences',()=>{
  const storage=Object.freeze({auraAppearance:'dark'})
  for(const design of ['paper','grid','tape','prism','folio']){
    assert.deepEqual(visit('?design='+design,storage),{theme:'light',design,light:true})
  }
  assert.deepEqual(visit('?design=other',storage),{theme:'dark',design:'paper',light:false})
})
test('both unmodified press-kit lockup components ship with the expected aspect ratios',()=>{
  for(const style of ['Slate','Ivory'])for(const [kind,ratio] of [['logo','590 68'],['symbol','92 64']]){
    const svg=readFileSync('docs/assets/anthropic-'+kind+'-'+style+'.svg','utf8')
    assert.ok(svg.includes('viewBox="0 0 '+ratio+'"'))
    assert.doesNotMatch(svg,/<script|href=|<image/i)
  }
})
