// Public Hacker News comments. Retries split large windows, never accept a truncated page.
import {labs} from '../docs/index.mjs'
import {shift,dayPT} from './collect.mjs'
export const queries=['Claude','ChatGPT','Codex','GPT','Gemini','Grok']
const pt=d=>Date.parse(d)/1000+(dayPT(Date.parse(d)+7*3600000)===d?7:8)*3600
export function bounds(date,days=1){return [pt(date),pt(shift(date,days))]}
export async function comments(term,since,until,fetcher=fetch){
  const params=new URLSearchParams({query:term,typoTolerance:'false',queryType:'prefixNone',tags:'comment',restrictSearchableAttributes:'comment_text',
    attributesToRetrieve:'author,created_at_i,comment_text,story_id',attributesToHighlight:'[]',
    numericFilters:'created_at_i>='+since+',created_at_i<'+until,hitsPerPage:'1000'})
  const res=await fetcher('https://hn.algolia.com/api/v1/search_by_date?'+params,{redirect:'manual',signal:AbortSignal.timeout(18000)})
  if(!res.ok)throw Error('HTTP '+res.status)
  const r=await res.json()
  if(!Number.isInteger(r.nbPages)||!Number.isInteger(r.nbHits)||!Array.isArray(r.hits)||r.nbHits<r.hits.length)throw Error('HN schema')
  if(r.nbHits>=1000||r.nbHits!==r.hits.length||r.nbPages>1||r.exhaustiveNbHits===false)return null
  for(const h of r.hits)if(!/^\d+$/.test(h.objectID)||!Number.isInteger(h.created_at_i)||h.created_at_i<since||h.created_at_i>=until)throw Error('HN time range')
  return r.hits
}

// Restrict the noun immediately after a first-person construction. Exclude
// preference comments entirely from use counts for the separate replay.
const target=String.raw`(?:(?:the|my|a|an|new|paid|free|latest|both|mostly|only|mainly|either|primarily|just|Google['’]s|OpenAI['’]s|Anthropic['’]s|xAI['’]s)\s+){0,3}(ChatGPT|Codex|GPT|Claude|Gemini|Grok)\b`
const subject=String.raw`\b(?:I|we)(?:['’](?:ve|m|re)| (?:have|am|are))?\s+(?:(?:personally|regularly|currently|also|just|recently|now|mostly|often|usually|always|still|mainly|primarily|only|actually|exclusively|sometimes|daily|been|started|keep)\s+){0,3}`
const use=new RegExp(subject+'(?:use|using|pay for|paying for|subscribe to|subscribed to|rely on|working with|work with|run|running|build with|built with|code with|coding with)\\s+'+target,'gi')
const like=new RegExp(subject+'(?:prefer|like|love|recommend|switched to|switching to|chose|choose|moved to|went back to|returned to|switched back to|stick with|sticking with)\\s+'+target,'gi')
const id={chatgpt:'chatgpt',gpt:'chatgpt',codex:'chatgpt',claude:'claude',gemini:'gemini',grok:'grok'}
function matches(text,pattern){
  const found=new Set()
  for(const m of text.matchAll(pattern)){
    const suffix=text.slice(m.index+m[0].length,m.index+m[0].length+40)
    if(/^(?:\s+(?:shannon|monet|debussy|protocol|capsule|spacecraft|exchange|constellation|partition|disk|table|drive|header|instead of using)|-\w*oss)/i.test(suffix))continue
    if(/(?:\b(?:if|when|wish|would|could|should|unless|whether|before|can|did|do|can[’']t|don[’']t)|["“])\s*$/i.test(text.slice(Math.max(0,m.index-16),m.index)))continue
    if(/^\s+(?:designed|generated|written|assisted)\b/i.test(suffix))continue
    found.add(id[m[1].toLowerCase()])
  }
  return [...found]
}
export function language(html){
  const text=html.replace(/<p>/gi,'\n').replace(/<[^>]+>/g,' ').replace(/&#x27;|&#39;|&apos;/gi,"'").replace(/&gt;/gi,'>').replace(/&quot;/gi,'"')
    .split('\n').filter(s=>!/^\s*[>“"]/.test(s)).join('\n').replace(/[ \t]+/g,' ').trim()
  const preference=matches(text,like)
  return {preference,use:preference.length?[]:matches(text,use),text}
}
function counts(items,field,cap){
  const result={}
  for(const k of labs){
    const authors=new Set(),threads=new Map(),texts=new Set()
    for(const item of items){
      if(!item[field].includes(k)||authors.has(item.author)||texts.has(item.text))continue
      authors.add(item.author);texts.add(item.text)
      threads.set(item.story,(threads.get(item.story)||0)+1)
    }
    const capped=[...threads.values()].reduce((s,n)=>s+Math.min(n,cap),0)
    result[k]={authors:authors.size,threads:threads.size,capped}
  }
  return result
}
export function summarize(hits){
  const items=[],seen=new Set()
  for(const h of hits){
    if(!h.author||!h.story_id||!h.comment_text||seen.has(h.objectID))continue
    seen.add(h.objectID)
    if(!/\b(?:i|we)\b/i.test(h.comment_text))continue
    const parsed=language(h.comment_text)
    if(parsed.use.length||parsed.preference.length)items.push({...parsed,author:h.author,story:h.story_id,when:h.created_at_i,num:Number(h.objectID)})
  }
  items.sort((a,b)=>a.when-b.when||a.num-b.num)
  return {scanned:seen.size,use:counts(items,'use',3),preference:counts(items,'preference',3)}
}

export async function usageDay(date,fetcher=fetch){
  let budget=16
  const [start,end]=bounds(date)
  async function batch(term,from,to){
    if(--budget<0)throw Error('Search budget')
    const hits=await comments(term,from,to,fetcher)
    if(hits)return hits
    if(to-from<=3600)throw Error('Search overflow')
    const m=Math.floor((from+to)/2)
    return [...await batch(term,from,m),...await batch(term,m,to)]
  }
  const groups=await Promise.all(queries.map(q=>batch(q,start,end)))
  if(groups.filter(h=>!h.length).length>1)throw Error('Search outage')
  const result=summarize(groups.flat())
  if(result.scanned<30)throw Error('Insufficient coverage')
  return {date,...result}
}

// Fill the newest day first, then rotate through missing days in the current
// window. An unrecoverable hole expires after 14 days, without inventing zeros.
export function nextUsage(seedEnd,due,present,tick){
  const missing=Array.from({length:14},(_,i)=>shift(due,-i)).filter(d=>d>seedEnd&&!present.has(d))
  if(!missing.length)return null
  if(missing[0]===due&&tick%2===0)return due
  return missing[Math.floor(tick/2)%missing.length]
}
