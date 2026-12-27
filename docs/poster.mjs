import {names,format,date,sunPath} from './plot.mjs'
import {printId,number,printPath} from './prints.mjs'

// The opening image and four lab portraits use white as the unprinted paper.
// Numbered prints carry their own stock, including the dark editions.
export const portraits={claude:'Daybreak',chatgpt:'Interlace',gemini:'Double light',grok:'Occultation'}
export const picks={
  claude:['012','030','017','010'],
  chatgpt:['026','050','014'],
  gemini:['004','019','032','029'],
  grok:['070','049','016']
}
// The status feed already links to a lab, closing date and period. Keep its
// URLs stable. A link made in the editor overrides this with an explicit print.
export function postArt({lab,day,days}){
  if(days==='30')return 'cover'
  if(days!=='1')return 'lab'
  const dayNumber=Date.parse(day+'T00:00Z')/86400000
  const group=picks[lab]
  return group[dayNumber%group.length]??'lab'
}
export function artwork(lab,id,small=false){
  const index=printId(id)
  if(index!==null)return printPath(index,small)
  if(id==='signal'||id==='spectrum')return './assets/brand/'+id+(small?'-sm':'')+'.webp'
  if(id==='cover'&&!small)return './assets/prints/cover.webp'
  return './assets/series/'+(id==='cover'?'cover':lab)+(small?'-sm':'')+'.webp'
}
export function selection(value,daily){
  if(value==='daily'&&Number.isInteger(daily))return number(daily)
  if(['cover','signal','spectrum'].includes(value))return value
  const i=printId(value)
  return i===null?'lab':number(i)
}

export function paper(print,id){
  if(printId(id)===null)return {bg:'#faf6ec',light:true,white:true}
  const swatch=document.createElement('canvas')
  swatch.width=swatch.height=1
  const ctx=swatch.getContext('2d')
  ctx.drawImage(print,0,0,12,12,0,0,1,1)
  const rgb=Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3)
  const [r,g,b]=rgb.map(v=>(v/255)**2.2)
  const luminance=.2126*r+.7152*g+.0722*b
  return {bg:'rgb('+rgb.join(',')+')',light:luminance>.18,brand:luminance>.5}
}

// Keep one slot per calendar day. The gap between marks is meaningful, even
// when some daily closes are unavailable. A 10-point floor limits tiny swings.
export function trajectory(values,left,right,cy,height){
  const valid=values.filter(Number.isFinite),lo=Math.min(...valid),hi=Math.max(...valid)
  const span=Math.max(10,hi-lo),mid=(hi+lo)/2
  return values.map((v,i)=>({x:left+(right-left)*i/(values.length-1),
    y:Number.isFinite(v)?cy+(mid-v)*height/span:null,v}))
}
export function poster(canvas,rows,i,k,n,info,tall,logos,print,stock){
  const w=canvas.width=tall?1080:1600,h=canvas.height=tall?1350:900
  const c=canvas.getContext('2d')
  const {bg,light,white}=stock
  const ink=light?'#181815':'#fff9ec',opposite=light?'#fffaf2':'#0f1017'
  const {start,end,d,components}=info
  const margin=tall?56:68,right=w-margin
  const text=(str,x,y,size,weight=480,align='left',space=0,font='Geist, sans-serif',max=w-margin*2,fill=ink)=>{
    c.fillStyle=fill;c.textAlign=align;c.letterSpacing=space+'px'
    c.font=weight+' '+size+'px '+font
    c.fillText(str,x,y,max)
    return Math.min(c.measureText(str).width,max)
  }
  const line=(x,y,xx,yy,weight=1.5,stroke=ink)=>{
    c.beginPath();c.moveTo(x,y);c.lineTo(xx,yy)
    c.lineWidth=weight;c.strokeStyle=stroke;c.stroke()
  }
  const dot=(x,y,r,fill)=>{
    c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
  }
  const mono='ui-monospace, Menlo, Consolas, monospace'
  const signed=v=>(v<0?'−':v>0?'+':'')+format(Math.abs(v))
  c.fillStyle=bg;c.fillRect(0,0,w,h)
  const artW=tall?1120:1080,cy=tall?754:420,cx=tall?w/2:1060
  c.save()
  if(white)c.globalCompositeOperation='multiply'
  c.imageSmoothingQuality='high'
  c.drawImage(print,cx-artW/2,cy-artW/4,artW,artW/2)
  c.restore()

  c.save()
  c.translate(margin,48);c.fillStyle=white||stock.brand?'#f75023':ink
  c.fill(new Path2D(sunPath));c.restore()
  text('Aura Index',margin+60,87,49,400,'left',-2,'Newsreader, Georgia, serif')
  text(date(end.date,true).toUpperCase()+'  /  PT',right,81,28,500,'right',1.2,mono)
  line(margin,118,right,118)
  const labY=tall?201:220
  if(k==='claude'){
    const a=tall?48:36
    c.drawImage(logos[0],margin,labY-a*.65,a*1.3*92/64,a*1.3)
    c.drawImage(logos[1],margin+a*2.42,labY-a/2,a*590/68,a)
  }else{
    const a=tall?71:63
    c.drawImage(logos[0],margin,labY-a/2,a,a)
    text(names[k],margin+a*1.22,labY+a*.36,a*1.14,550,'left',-a*.053)
  }
  const score=format(end[k].aura),diff=signed(d.net)
  if(!tall)text('AURA SCORE  /  100',margin,331,27,500,'left',1.2,mono)
  const scoreW=text(score,margin-10,tall?425:515,208,475,'left',-9,undefined,tall?509:426)
  const changeX=tall?right:margin,align=tall?'right':'left'
  text(diff+(Math.abs(d.net)===1?' pt':' pts'),changeX,tall?346:646,tall?75:78,510,align,-3.1,undefined,tall?w-2*margin-scoreW-34:410)
  text('IN '+n+(n===1?' DAY':' DAYS'),changeX,tall?410:708,30,500,align,1.3,mono)

  const values=rows.slice(i-n,i+1).map(row=>row[k].aura)
  const pts=trajectory(values,tall?82:575,right-20,cy-5,tall?260:255)
  const base=tall?1096:741
  c.save()
  c.globalAlpha=.56
  for(const {x,y} of [pts[0],pts.at(-1)]){
    c.setLineDash([3,7])
    line(x,y,x,base-36,1.8)
  }
  c.restore()
  c.lineCap='round';c.lineJoin='round'
  c.beginPath()
  for(const [j,{x,y}] of pts.entries()){
    if(y==null)continue
    if(pts[j-1]?.y==null)c.moveTo(x,y)
    else c.lineTo(x,y)
  }
  c.strokeStyle=opposite;c.lineWidth=13;c.stroke()
  c.strokeStyle=ink;c.lineWidth=6;c.stroke()
  for(const [j,{x,y}] of pts.entries()){
    if(y==null)continue
    const edge=j===0||j===n,r=edge?18:n===30?5:9
    dot(x,y,r+3,opposite);dot(x,y,r,ink)
    if(edge)dot(x,y,8,opposite)
  }
  for(const j of [0,n]){
    const {x,v}=pts[j],day=j?end.date:start.date
    const str=date(day).toUpperCase()+'  /  '+format(v)
    text(str,j?right:x-18,base,30,500,j?'right':'left',.3,mono)
  }
  const y=tall?1142:783
  line(margin,y,right,y)
  const factors=components.filter(([name])=>name!=='Direct X adjustment'||start[k].xDays||end[k].xDays)
  let at=margin
  for(const [name,amount] of factors){
    const size=tall?31:36
    const short={'Direct X adjustment':'X adjustment','User sentiment':'Sentiment'}
    at+=text(short[name]||name,at,y+68,size,445,'left',-.8)+13
    at+=text(signed(amount),at,y+68,size,630,'left',-.5)+(tall?34:44)
  }
  if(tall){
    line(margin,1250,right,1250,1,ink+'55')
    text('AURA SCORE  /  100',margin,1302,24,500,'left',1.1,mono)
  }
  text('labauraindex.com',right,tall?1302:y+68,31,550,'right',-.6)
}
