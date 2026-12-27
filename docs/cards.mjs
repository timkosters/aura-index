import {breakdown,labs,move} from './index.mjs'
import {titles} from './titles.mjs'
import {dailyPrint,label,printId,number} from './prints.mjs'
import {poster,artwork,postArt,selection,picks,portraits,paper} from './poster.mjs'
import {sunPath,names,color,format,date} from './plot.mjs'

const signed=v=>(v<0?'−':v>0?'+':'')+format(Math.abs(v))
const bySize=(a,b)=>Math.abs(b[1])-Math.abs(a[1])
export function describe(rows,i,k,n,events){
  const d=breakdown(rows,i,k,n)
  if(!d)return null
  const start=rows[i-n],end=rows[i]
  const event=events.filter(e=>e.id===k&&e.day>start.date&&e.day<=end.date)
    .sort((a,b)=>b.day.localeCompare(a.day)||Number(a.type.startsWith('Every'))-Number(b.type.startsWith('Every')))[0]
  const components=[['User sentiment',d.tone],['Reported use',d.use],['Direct X adjustment',d.x]].sort(bySize)
  const [driver,points]=components[0]
  const unit=Math.abs(points)===1?' point':' points'
  const headline=points===0?'Each component held steady.':driver+(points>0?' added ':' took ')+format(Math.abs(points))+unit+(points>0?'.':' off the score.')
  const label=event?.title.replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&#39;',"'").replaceAll('&quot;','"').replaceAll('&amp;','&')
  const context=event&&label.length<60?date(event.day)+'   /   '+(event.type.startsWith('Every')?'Every reviewed '+label:label):null
  const summary=names[k]+' '+signed(d.net)+(Math.abs(d.net)===1?' point in ':' points in ')+n+(n===1?' day':' days')+', from '+format(start[k].aura)+' to '+format(end[k].aura)+'. '+headline
  return {d,start,end,components,headline,summary,context,event,label}
}

export function caption(k,info,link){
  const {d,start,end,headline}=info
  const unit=Math.abs(d.net)===1?' point':' points'
  const direction=d.net>0?'gained':'lost'
  const delta=d.net?direction+' '+format(Math.abs(d.net))+unit:'held steady'
  const period=date(start.date,start.date.slice(0,4)!==end.date.slice(0,4))+' to '+date(end.date,true)
  return names[k]+' '+delta+' on the Aura Index from '+period+', closing at '+format(end[k].aura)+' out of 100. '+headline+'\n\n'+link
}

const marks=new Map()
async function symbols(k,light){
  if(k!=='claude'){
    const image=new Image()
    image.src=new URL('./assets/'+(k==='chatgpt'?'openai':k)+'.svg',import.meta.url).href
    await image.decode()
    const mark=document.createElement('canvas')
    mark.width=mark.height=180
    const c=mark.getContext('2d')
    c.drawImage(image,0,0,180,180)
    c.globalCompositeOperation='source-in'
    c.fillStyle=light?'#181815':'#fff9ec';c.fillRect(0,0,180,180)
    return [mark]
  }
  const style=light?'Slate':'Ivory'
  if(!marks.has(style))marks.set(style,Promise.all(['symbol','logo'].map(async kind=>{
    const image=new Image()
    image.src=new URL('./assets/anthropic-'+kind+'-'+style+'.svg',import.meta.url).href
    await image.decode()
    return image
  })).catch(error=>{marks.delete(style);throw error}))
  return marks.get(style)
}
function paint(canvas,rows,i,k,n,info,tall,light,logos,print){
  const width=canvas.width=tall?1080:1600,height=canvas.height=tall?1350:900
  const ctx=canvas.getContext('2d'),accent=color(k,light),ink=light?'#1b1c19':'#f4f5fa',muted=light?'#5b5e60':'#b5b7c8'
  const background=light?'#fbfaf6':'#090b13',rule=light?'#27271d2b':'#ffffff28'
  const margin=tall?68:82,right=width-margin
  const {start,end,d,components,context}=info
  const text=(str,x,y,size,weight=520,fill=ink,align='left',max=width-2*margin,tracking=0)=>{
    ctx.fillStyle=fill;ctx.textAlign=align;ctx.letterSpacing=tracking+'px'
    ctx.font=weight+' '+size+'px Geist, sans-serif'
    ctx.fillText(str,x,y,max)
    return Math.min(max,ctx.measureText(str).width)
  }
  const line=(x,y,x2,y2,ink,w=1.5)=>{
    ctx.strokeStyle=ink;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke()
  }
  const dot=(x,y,r,fill)=>{ctx.fillStyle=fill;ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill()}
  ctx.fillStyle=background;ctx.fillRect(0,0,width,height)
  const brand=tall?85:74
  const size=tall?428:633
  if(print){
    const px=right-size,py=tall?283:121
    ctx.drawImage(print,px,py,size,size/2)
    for(const xx of [px,right])for(const yy of [py,py+size/2]){
      const a=xx===px?-1:1,b=yy===py?-1:1
      line(xx+5*a,yy,xx+18*a,yy,muted,1)
      line(xx,yy+5*b,xx,yy+18*b,muted,1)
    }
  }
  ctx.save()
  ctx.translate(margin,brand-37)
  ctx.fillStyle='#f15023'
  ctx.fill(new Path2D(sunPath))
  ctx.restore()
  ctx.font='400 45px Newsreader, Georgia, serif'
  ctx.fillStyle=ink
  ctx.letterSpacing='-1.7px'
  ctx.fillText('Aura Index',margin+58,brand)
  text(n+'D   /   '+date(end.date,true).toUpperCase()+'   PT',right,brand-3,24,570,ink,'right',570,2)
  line(margin,brand+22,right,brand+22,rule)
  if(logos){
    const cy=tall?189:163,h=tall?50:46
    ctx.drawImage(logos[0],margin,cy-h*.65,h*1.3*92/64,h*1.3)
    ctx.drawImage(logos[1],margin+h*2.5,cy-h/2,h*590/68,h)
  }else text(names[k],margin,tall?219:185,tall?88:74,545,ink,'left',tall?600:850,-3.5)
  const valueY=tall?409:350
  const endX=margin+text(signed(d.net),margin-6,valueY,tall?141:166,540,accent,'left',tall?376:540,-8)
  text('pts',endX+14,valueY-5,tall?42:56,445,accent,'left',150,-2)
  const base=tall?489:416
  text(format(start[k].aura)+'  →  '+format(end[k].aura),margin,base,40,505,ink,'left',360,-1.5)
  text('AURA SCORE',margin+(tall?266:271),base-3,tall?18:22,540,muted,'left',290,2.2)

  // Daily marks stay at true calendar distances. Break the trace across missing values.
  const series=rows.slice(Math.max(0,i-Math.max(n,14)),i+1)
  const values=series.map(r=>r[k].aura),valid=values.filter(v=>v!=null)
  const lo=Math.floor((Math.min(...valid)-1)/5)*5,hi=Math.ceil((Math.max(...valid)+1)/5)*5
  const top=tall?611:478,bottom=tall?897:668,left=margin+68,first=series.length-1-n
  const x=j=>left+(right-left)*j/(series.length-1),y=v=>top+(hi-v)*(bottom-top)/(hi-lo)
  const fill=ctx.createLinearGradient(0,top,0,bottom)
  fill.addColorStop(0,accent+'51');fill.addColorStop(1,accent+'00')
  ctx.fillStyle=accent+'09';ctx.fillRect(x(first),top,right-x(first),bottom-top)
  for(const tick of [hi,(hi+lo)/2,lo]){
    line(left,y(tick),right,y(tick),rule)
    text(String(tick),left-17,y(tick)+8,22,460,muted,'right',60)
  }
  for(const j of [first,values.length-1]){
    ctx.setLineDash([6,6]);line(x(j),top,x(j),bottom,accent+'99',2);ctx.setLineDash([])
  }
  ctx.lineCap='round';ctx.lineJoin='round'
  for(let j=1;j<values.length;j++){
    const a=values[j-1],b=values[j]
    if(a==null||b==null)continue
    if(j>first){
      ctx.beginPath();ctx.moveTo(x(j-1),bottom);ctx.lineTo(x(j-1),y(a))
      ctx.lineTo(x(j),y(b));ctx.lineTo(x(j),bottom);ctx.fillStyle=fill;ctx.fill()
    }
    line(x(j-1),y(a),x(j),y(b),j>first?accent:'#73798d',j>first?7:4)
  }
  values.forEach((v,j)=>{
    if(v==null)return
    const marker=j===first||j===values.length-1
    if(marker){dot(x(j),y(v),19,accent+'33');dot(x(j),y(v),12,accent)}
    dot(x(j),y(v),marker?6:j>=first?4.5:3,marker?background:j>=first?accent:'#8c91a4')
  })
  const stamp=bottom+43
  if(first!==0)text(date(series[0].date),left,stamp,24,480,muted)
  if(n!==1)text(date(start.date),x(first),stamp,25,530,ink,first?'center':'left')
  text((n===1?date(start.date)+' → ':'')+date(end.date),right,stamp,25,530,ink,'right')
  const dy=tall?1033:789
  line(margin,dy-49,right,dy-49,rule)
  const row=components.filter(([name])=>name!=='Direct X adjustment'||start[k].xDays||end[k].xDays)
  let offset=margin
  for(const [label,points] of row){
    const font=tall?25:29
    offset+=text(label.replace('Direct X adjustment','X adjustment'),offset,dy,font,440,muted)+14
    offset+=text(signed(points),offset,dy,font,640,ink)+44
  }
  if(context){
    const yy=tall?1120:848
    const prefix='SAME PERIOD'
    const shift=text(prefix,margin,yy,22,600,accent,'left',230,1.4)+22
    text(context,margin+shift,yy,tall?29:28,460,ink,'left',right-margin-shift-(tall?0:375))
  }
  if(tall){
    line(margin,1210,right,1210,rule)
    text('Daily closes   /   Scoring v0.4.1',margin,1280,25,490,muted)
  }
  text('labauraindex.com',right,tall?1280:848,27,580,ink,'right',360)
}

export function requestedCard(search){
  const q=new URLSearchParams(search)
  const lab=q.get('lab'),day=q.get('day'),days=q.get('days')
  if(!labs.includes(lab)||!['1','7','30'].includes(days)||!/^\d{4}-\d\d-\d\d$/.test(day))return null
  return {lab,day,days}
}
// Downscaling a full-size canvas directly can drop fine marks on small screens.
// Show the actual PNG at display size, so mobile visitors can also long-press it.
async function encode(canvas,description){
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
  if(!blob)throw Error('PNG export unavailable')
  const img=new Image()
  img.alt=description
  img.width=canvas.width
  img.height=canvas.height
  const reader=new FileReader()
  img.src=await new Promise((resolve,reject)=>{
    reader.onload=()=>resolve(reader.result)
    reader.onerror=()=>reject(reader.error)
    reader.readAsDataURL(blob)
  })
  await img.decode()
  return {img,blob}
}
export function mountCards(el,rows,events){
  const i=rows.length-1
  const chosen=labs.map(k=>[k,move(rows,i,k,7)]).sort(bySize)[0][0]
  const featured=Object.values(picks).flat().sort()
  const options=ids=>ids.map(id=>'<option value="'+id+'">'+label(printId(id))+'</option>').join('')
  el.innerHTML='<div class="cardControls"><div class="studioHead"><h2>Share a move</h2><div class="chips" role="group" aria-label="Layout"><button data-layout="poster">Poster</button><button data-layout="chart">Chart</button></div></div>'+
    '<div class="cardInputs"><label>Lab<select id="cardLab">'+labs.map(k=>'<option value="'+k+'">'+names[k]+'</option>').join('')+'</select></label>'+
    '<label>Period<select id="cardSpan"><option value="1">1 day</option><option value="7" selected>7 days</option><option value="30">30 days</option></select></label>'+
    '<label>Last close · PT<input id="cardDay" type="date" min="'+rows[1].date+'" max="'+rows[i].date+'" value="'+rows[i].date+'"></label>'+
    '<label>Format<select id="cardSize"><option value="wide">16:9 wide</option><option value="tall">4:5 portrait</option></select></label></div>'+
    '<div class="artRow"><label for="cardPrint">Artwork</label><a id="cardBrowse" href="#prints">Browse prints ↗</a></div>'+
    '<div class="printField"><select id="cardPrint"><option value="daily">Daily print</option><option value="lab">Lab portrait</option><option value="cover">Front cover</option><option value="signal">Signal · Banner</option><option value="spectrum">Spectrum</option>'+
    '<optgroup label="Selected prints">'+options(featured)+'</optgroup><optgroup label="Other prints">'+options(titles.map((_,j)=>number(j)).filter(id=>!featured.includes(id)))+'</optgroup></select></div>'+
    '<div class="swatches" role="group" aria-label="Featured art for this lab"></div>'+
    '<p id="cardSummary" aria-live="polite"></p><a id="cardSource" target="_blank" rel="noopener"></a><button id="cardRetry" hidden>Artwork unavailable. Retry ↻</button><div class="cardButtons"><button class="btn" id="cardSave">Download PNG ↓</button><a class="btn" id="cardLink" target="_blank" rel="noopener">Card link ↗</a></div></div>'+
    '<div class="proof"><div class="cardStage"><canvas role="img"></canvas></div>'+
    '<div id="cardCopy"><button id="cardImage">Copy image</button><button id="cardCaption">Copy caption</button><span id="cardNotice" role="status"></span></div>'+
    '<textarea id="cardText" aria-label="Post caption" rows="5" hidden readonly></textarea></div>'
  const get=id=>el.querySelector('#card'+id)
  const requested=location.hash==='#cards'?requestedCard(location.search):null
  get('Lab').value=requested?.lab??chosen
  const params=new URLSearchParams(location.search)
  let layout=params.get('layout')==='chart'?'chart':'poster'
  const choice=params.get('print')??(requested?postArt(requested):'lab')
  get('Print').value=choice==='daily'?'daily':selection(choice)
  const phone=matchMedia('(max-width:600px)').matches
  if(params.get('size')==='tall'||(phone&&!params.has('size')&&!params.has('print')))get('Size').value='tall'
  if(requested){
    get('Span').value=requested.days
    get('Day').value=requested.day
  }
  const canvas=el.querySelector('canvas'),save=get('Save')
  get('Image').hidden=!globalThis.ClipboardItem||!navigator.clipboard?.write
  let revision=0,png
  function copyWithFeedback(button,copy,fallback){
    button.onclick=async()=>{
      const version=revision
      try{
        await copy()
        if(version===revision)get('Notice').textContent=button===get('Image')?'Image copied':'Caption copied'
      }catch{
        if(version===revision)fallback()
      }
    }
  }
  copyWithFeedback(get('Image'),()=>{
    return navigator.clipboard.write([new ClipboardItem({'image/png':png})])
  },()=>{get('Notice').textContent='Use Download PNG instead.'})
  copyWithFeedback(get('Caption'),()=>navigator.clipboard.writeText(get('Text').value),()=>{
    get('Text').hidden=false
    get('Text').focus()
    get('Text').select()
    get('Notice').textContent='Copy the selected text.'
  })
  async function draw(){
    const current=++revision,light=document.documentElement.classList.contains('light')
    save.disabled=true
    get('Notice').textContent=''
    get('Text').hidden=true
    get('Image').disabled=get('Caption').disabled=true
    get('Retry').hidden=true
    get('Link').removeAttribute('href')
    get('Browse').href='#prints'
    const k=get('Lab').value,n=Number(get('Span').value),last=get('Day').value,tall=get('Size').value==='tall'
    get('Day').min=rows[n].date
    const idx=rows.findIndex(r=>r.date===last),info=describe(rows,idx,k,n,events)
    canvas.hidden=get('Copy').hidden=!info
    get('Link').hidden=!info
    const daily=dailyPrint(last,labs.indexOf(k))
    const imageId=selection(get('Print').value,daily)
    const isPoster=layout==='poster'
    for(const b of el.querySelectorAll('[data-layout]'))b.setAttribute('aria-pressed',b.dataset.layout===layout)
    get('Print').options[1].textContent=names[k]+' · '+portraits[k]
    const rail=el.querySelector('.swatches')
    if(rail.dataset.lab!==k){
      rail.dataset.lab=k
      rail.innerHTML=['lab','cover',...picks[k]].map(id=>{
        const title=get('Print').querySelector('[value="'+id+'"]').textContent
        return '<button data-art="'+id+'" aria-label="'+title+'" title="'+title+'"><img loading="lazy" src="'+artwork(k,id,true)+'" alt=""></button>'
      }).join('')
      for(const b of rail.children)b.onclick=()=>{get('Print').value=b.dataset.art;draw()}
    }
    for(const b of rail.children)b.setAttribute('aria-pressed',b.dataset.art===imageId)
    get('Print').options[0].textContent=info?'Daily print · '+titles[daily]:'Daily print'
    const link='?lab='+k+'&day='+last+'&days='+n+'&print='+imageId+(isPoster?'':'&layout=chart')+'&size='+(tall?'tall':'wide')+'#cards'
    get('Source').hidden=!info?.event
    get('Summary').textContent=info?.summary||'Select a date with both the start and end scores available.'
    if(!info)return
    get('Browse').href=link.replace('#cards','#prints')
    if(info.event){
      get('Source').textContent='In the same period · '+info.label+' ↗'
      get('Source').href=info.event.url
    }
    canvas.setAttribute('aria-label',info.summary)
    const image=new Image()
    image.src=artwork(k,imageId)
    const [print]=await Promise.all([
      image.decode().then(()=>image).catch(()=>null),
      document.fonts.load('400 45px Newsreader').catch(()=>{}),
      document.fonts.load('560 40px Geist').catch(()=>{})
    ])
    if(current!==revision||!el.contains(canvas))return
    const stock=print&&isPoster?paper(print,imageId):null
    const needLogo=k==='claude'||isPoster
    const logos=needLogo?await symbols(k,stock?.light??light).catch(()=>null):null
    if(current!==revision||!el.contains(canvas))return
    if(!print||(needLogo&&!logos)){
      canvas.hidden=get('Copy').hidden=true
      get('Retry').hidden=false
      get('Link').hidden=true
      return
    }
    if(isPoster)poster(canvas,rows,idx,k,n,info,tall,logos,print,stock)
    else paint(canvas,rows,idx,k,n,info,tall,light,logos,print)
    const result=await encode(canvas,info.summary).catch(()=>null)
    if(current!==revision||!el.contains(canvas))return
    if(!result){
      canvas.hidden=get('Copy').hidden=get('Link').hidden=true
      get('Retry').hidden=false
      return
    }
    png=result.blob
    canvas.parentElement.replaceChildren(canvas,result.img)
    get('Link').href=link
    get('Text').value=caption(k,info,get('Link').href)
    get('Image').disabled=get('Caption').disabled=false
    save.disabled=false
    save.onclick=()=>{
      const a=document.createElement('a')
      a.download='aura-'+names[k].toLowerCase()+'-'+last+'-'+n+'d-'+layout+'-'+imageId+'-'+(tall?'portrait':'wide')+'.png'
      a.href=URL.createObjectURL(png);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000)
    }
  }
  for(const b of el.querySelectorAll('[data-layout]'))b.onclick=()=>{layout=b.dataset.layout;draw()}
  get('Retry').onclick=draw
  el.onchange=draw
  draw()
}
