import {labs} from './index.mjs'
export const names={chatgpt:'OpenAI',claude:'Anthropic',gemini:'Google',grok:'xAI'}
export const products={chatgpt:'ChatGPT',claude:'Claude',gemini:'Gemini',grok:'Grok'}
export const words={aura:'Aura Index',change:'Point change',sentiment:'User sentiment',pull:'Reported use',market:'Kalshi · 2026',score:'Original 75 / 25'}
export const format=(v,key='score')=>v==null?'–':(key==='change'&&v>0?'+':'')+(Math.round(v*10000)/10000+1e-9).toFixed(1)+(key==='market'?'¢':'')
export const date=(d,year=false)=>new Date(d+'T12:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:year?'numeric':undefined,timeZone:'UTC'})
export const colors=light=>light?['#00836e','#c84c1b','#245dcc','#933dd5']:['#44e5bd','#ff945f','#70aaff','#c293ff']
export const color=(k,light)=>colors(light)[labs.indexOf(k)]
export const ink=light=>light?'#232533':'#f4f5fb'
export const faint=light=>light?'#64687d':'#9498ab'
export const svg=(w,h,body)=>'<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'" fill="none" font-family="Geist, Arial, sans-serif">'+body+'</svg>'
const round=x=>Math.round(x*10)/10
const label=(x,y,text,fill,size,anchor='middle',weight=450)=>'<text x="'+round(x)+'" y="'+round(y)+'" font-size="'+size+'" font-weight="'+weight+'" text-anchor="'+anchor+'" fill="'+fill+'">'+text+'</text>'
const path=(d,c,w,extra='')=>'<path d="'+d+'" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round" '+extra+'/>'
const dot=(x,y,r,c,extra='')=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" '+extra+'/>'
export function plot({width:W,height:H,rows,visible,key,events,light,poster=false}) {
  const small=W<600, L=small?27:37,R=W-(small?41:60)-(['market','change'].includes(key)?10:0)
  const T=events.length?44:17, B=H-34
  const muted=faint(light),fg=ink(light),fs=poster?14:small?10:12
  const values=rows.flatMap(r=>visible.map(k=>r[k][key])).filter(v=>v!=null)
  const span=Math.max(0,...values.map(Math.abs))
  const step=key==='change'?(span<=8?2:span<=20?5:span<=40?10:20):key==='market'?20:10
  let low=values.length?Math.max(0,Math.floor((Math.min(...values)-2)/step)*step):0
  let high=values.length?Math.min(100,Math.ceil((Math.max(...values)+2)/step)*step):100
  if(high-low<30){low=Math.max(0,low-10);high=Math.min(100,high+10)}
  if(key==='change'){
    high=Math.max(2*step,Math.ceil((span+0.3)/step)*step)
    low=-high
  }
  const x=i=>round(L+(R-L)*i/(rows.length-1))
  const y=v=>round(T+(B-T)*(high-v)/(high-low))
  const idx=px=>Math.min(rows.length-1,Math.max(0,Math.round((px-L)/(R-L)*(rows.length-1))))
  let body=''
  for(let tick=low;tick<=high;tick+=step){
    const yy=y(tick)
    body+=path('M'+L+' '+yy+'H'+R,muted,1,key==='change'&&tick===0?'opacity=".85"':'opacity=".2" stroke-dasharray="3 5"')
    body+=label(L-10,yy+4,tick,muted,fs,'end')
  }
  const cols=Math.min(rows.length-1,Math.max(3,Math.min(8,Math.floor((R-L)/(small?64:112)))))
  for(let t=0;t<=cols;t++){
    const i=Math.round((rows.length-1)*t/cols)
    body+=label(x(i),B+25,date(rows[i].date),muted,fs)
  }
  const pins=[]
  for(const e of events) {
    const i=rows.findIndex(r=>r.date===e.day)
    if(i<0 || !visible.includes(e.id)) continue
    const px=x(i)
    body+=path('M'+px+' 26V'+B,color(e.id,light),1,'opacity=".33" stroke-dasharray="3 5"')
    if(pins.length && px-pins.at(-1).px<29) pins.at(-1).list.push(e)
    else pins.push({i,px,list:[e]})
  }
  // Linear interpolation. Each missing value breaks the path.
  const ends=[]
  for(const k of visible) {
    let d='',start=true
    const c=color(k,light)
    rows.forEach((r,i)=>{
      const v=r[k][key]
      if(v==null){start=true;return}
      d+=(start?'M':'L')+x(i)+' '+y(v)
      if(start && rows[i+1]?.[k][key]==null) body+=dot(x(i),y(v),2.1,c)
      start=false
    })
    if(d) {
      if(!light) body+=path(d,c,7,'opacity=".058"')
      body+=path(d,c,poster?3:small?1.85:2.35)
    }
    const v=rows.at(-1)[k][key]
    if(v!=null) ends.push({v,c,yy:y(v)})
  }
  ends.sort((a,b)=>a.yy-b.yy)
  const gap=small?15:19
  ends.forEach((e,i)=>{e.pos=Math.max(e.yy,(ends[i-1]?.pos??T-gap)+gap)})
  for(let i=ends.length-1;i>=0;i--){
    const e=ends[i]
    e.pos=Math.min(e.pos,(ends[i+1]?.pos??B+gap)-gap)
    body+=dot(R,e.yy,8,e.c,'opacity=".13"')+dot(R,e.yy,4,e.c,'stroke="'+(light?'white':'#11121a')+'" stroke-width="1.5"')
    if(Math.abs(e.pos-e.yy)>6) body+=path('M'+(R+5)+' '+e.yy+'L'+(R+10)+' '+e.pos,e.c,1)
    body+=label(R+12,e.pos+4,format(e.v,key),e.c,poster?16:small?10:13,'start',650)
  }
  function cursor(i) {
    return path('M'+x(i)+' '+(T-5)+'V'+B,fg,1,'opacity=".6"')+visible.map(k=>{
      const v=rows[i][k][key]
      return v==null?'':dot(x(i),y(v),4.5,color(k,light),'stroke="'+(light?'white':'#11121a')+'" stroke-width="2"')
    }).join('')
  }
  return {body,pins,idx,x,cursor}
}

export async function imageFile(rows,visible,key,light=true){
  const W=1200,H=630,fg=ink(light), muted=faint(light)
  const chart=plot({width:1090,height:370,rows,visible,key,events:[],light,poster:true})
  let content=light?'<rect width="1200" height="630" fill="#fbfaf6"/>':'<defs><radialGradient id="h"><stop stop-color="#312951"/><stop offset="1" stop-color="#0e0f16"/></radialGradient></defs><rect width="1200" height="630" fill="#0e0f16"/><ellipse cx="1020" cy="-50" rx="620" ry="390" fill="url(#h)"/>'
  content+='<g transform="translate(81 75)" stroke="#b5abff" stroke-width="2">'+Array.from({length:10},(_,i)=>'<ellipse rx="16" ry="26" transform="rotate('+i*18+')"/>').join('')+'</g>'
  content+=label(125,89,'Aura Index',fg,44,'start',650)+label(1140,81,words[key]+'   /   '+date(rows[0].date)+' – '+date(rows.at(-1).date,true),light?muted:'#d4d1ef',21,'end')
  visible.forEach((k,i)=>{
    const p=61+i*275,c=color(k,light)
    content+=dot(p,144,6,c)+label(p+17,151,names[k]+'   '+format(rows.at(-1)[k][key],key),c,22,'start',600)
  })
  content+='<g transform="translate(55 181)">'+chart.body+'</g>'
  content+=label(60,597,key==='score'?'75% LLM Vibes sentiment  +  25% Kalshi year-end Arena price':key==='market'?'Kalshi · 2026 year-end Arena contract':key==='sentiment'?'LLM Vibes · daily sentiment':key==='pull'?'Hacker News · 14-day reported use score':key==='change'?'Aura change since '+date(rows[0].date)+'  /  points':'Aura Index v0.4  /  daily closes  /  labauraindex.com',muted,17,'start')
  content+=label(1140,597,'Daily close  /  Pacific time',muted,17,'end')
  const image=new Image()
  image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg(W,H,content))
  await image.decode()
  const canvas=document.createElement('canvas')
  canvas.width=2400;canvas.height=1260
  canvas.getContext('2d').drawImage(image,0,0,2400,1260)
  return new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
}
