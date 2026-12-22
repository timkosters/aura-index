// Deterministic parametric light sculptures. Decorative only.
const cache=new Map()
export function aura(canvas,n,paper=false) {
  const ctx=canvas.getContext('2d')
  canvas.width=540
  canvas.height=540
  const key=paper?n+4:n
  if(cache.has(key)) return ctx.drawImage(cache.get(key),0,0)
  const tau=Math.PI*2, hue=[164,23,215,272][n]
  let seed=1427+n
  const rand=()=>((seed=(seed*16807)%2147483647)/2147483647)
  const color=(h,l,a)=>'hsla('+h+',100%,'+l+'%,'+a+')'
  ctx.translate(270,270)
  const glow=(x,y,r,h,a)=>{
    const g=ctx.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,color(h,58,a))
    g.addColorStop(.53,color(h,53,a*.58))
    g.addColorStop(1,color(h,45,0))
    ctx.fillStyle=g
    ctx.fillRect(x-r,y-r,r*2,r*2)
  }
  glow(0,0,267,hue,paper ? .09 : .32)
  glow(25,-24,186,hue,paper ? .07 : .25)
  ctx.globalCompositeOperation=paper?'source-over':'lighter'
  ctx.rotate([-.58,.45,-.83,-.4][n])
  function point(t,u) {
    const a=t+.29*Math.sin(3*t+u)+.12*u
    const r=128+23*Math.cos(3*t+u)+16*Math.sin(2*t-2*u)+12*Math.sin(t*4+u*n*.5)
    const x=r*Math.cos(a)+27*Math.cos(t+u)
    const y=r*Math.sin(a)+26*Math.sin(u*2+t)
    return [x,y]
  }
  for(let i=0;i<255;i++){
    const u=tau*i/255
    ctx.beginPath()
    for(let j=0;j<=240;j++){
      const t=tau*j/240
      const [x,y]=point(t,u)
      ctx.lineTo(x,y)
    }
    ctx.strokeStyle=color(hue+Math.sin(u)*[17,15,15,25][n],(paper?35:55)+10*Math.cos(u*2),(paper ? .16 : .045)+rand()*.07)
    ctx.lineWidth=i%11===0?1.9:paper?1.15:.86
    ctx.stroke()
  }
  for(let i=0;i<5600;i++){
    const t=rand()*tau,u=rand()*tau,[x,y]=point(t,u),f=Math.pow(rand(),3)*90
    const size=rand()**4*2.9+.35
    ctx.fillStyle=color(hue+rand()*22-11,paper?33:74,rand()*(paper ? .47 : .72))
    ctx.fillRect(x+f*Math.cos(t),y+f*Math.sin(t),size,size)
  }
  const copy=document.createElement('canvas')
  copy.width=copy.height=540
  copy.getContext('2d').drawImage(canvas,0,0)
  cache.set(key,copy)
}
