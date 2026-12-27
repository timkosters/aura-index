import {titles} from './titles.mjs'

export const number=i=>String(i+1).padStart(3,'0')
export const printPath=(i,small=false)=>'./assets/prints/'+number(i)+(small?'-sm':'')+'.webp'
export const label=i=>number(i)+'  /  '+titles[i]
export function printId(value){
  return /^\d{1,3}$/.test(value)&&value>0&&value<=titles.length?Number(value)-1:null
}
// Use the date of the published close so a shared card keeps its illustration.
export function dailyPrint(day,lab){
  const days=Date.parse(day+'T00:00Z')/86400000
  return (days+25*lab)%titles.length
}
export function cover(date){
  return `<section class="mast">
    <div class="mast-copy">
      <div class="dateline"><i></i>Daily close &nbsp; / &nbsp; ${date} PT</div>
      <h1>AI lab standings</h1>
      <p>Aura measures a lab’s pull through public sentiment and the tools people say they use.</p>
      <button id="goEvidence">Behind the scores <span aria-hidden="true">↓</span></button>
    </div>
    <a href="#prints" class="jacket" aria-label="Explore the collection of 100 prints">
      <img src="./assets/prints/cover.webp" fetchpriority="high" width="1774" height="887" alt="A flare of rose and orange pigment crossing panes of cobalt blue.">
      <span>100 art prints ↗</span>
    </a></section>`
}
export function gallery(page){
  page.innerHTML=`<section class="plates">
    <div class="dateline">Aura Index &nbsp; / &nbsp; Art collection</div>
    <h1>Color studies</h1>
    <p>A hundred abstract prints made with code and textures from ChatGPT. Use any print as the backdrop for a lab’s score history, or download it on its own. The <a href="#art" class="kitMore">art library ↗</a> has four lab portraits, the banner and covers.</p>
    <div class="contact">${titles.map((title,i)=>`<button data-print="${i}" aria-haspopup="dialog">
      <img loading="lazy" decoding="async" width="424" height="212" src="${printPath(i,true)}" alt="">
      <span><small>${number(i)}</small> ${title}</span></button>`).join('')}</div>
    <dialog aria-labelledby="printName">
      <div class="plate-top"><span class="dateline">Color studies &nbsp; / &nbsp; <span id="counter"></span></span><button class="turn" aria-label="Close print" id="closePrint">×</button></div>
      <div class="mount"></div>
      <div class="plate-bottom"><h2 id="printName" aria-live="polite"></h2>
        <div class="turns"><button class="turn" id="previous" aria-label="Previous print">←</button>
        <button class="turn" id="next" aria-label="Next print">→</button></div>
        <a id="downloadPrint" class="btn" download>Download ↓</a>
        <a id="usePrint" class="btn">Use on card ↗</a>
      </div>
    </dialog></section>`
  const modal=page.querySelector('dialog'),get=id=>modal.querySelector('#'+id)
  const mount=modal.querySelector('.mount')
  let index,load=0
  async function open(i){
    const ticket=++load
    index=(i+titles.length)%titles.length
    const image=new Image()
    image.src=printPath(index)
    image.alt=titles[index]
    if(!modal.open){
      mount.replaceChildren()
      get('counter').textContent=number(index)+' of '+titles.length
      get('printName').textContent=titles[index]
      modal.showModal()
    }
    get('usePrint').removeAttribute('href')
    get('downloadPrint').removeAttribute('href')
    mount.setAttribute('aria-busy','true')
    try{await image.decode()}catch{
      if(ticket!==load||!modal.open)return
      const retry=document.createElement('button')
      retry.textContent='Print unavailable. Retry ↻'
      retry.onclick=()=>open(index)
      mount.replaceChildren(retry)
      mount.setAttribute('aria-busy','false')
      get('counter').textContent=number(index)+' of '+titles.length
      get('printName').textContent=titles[index]
      return
    }
    if(ticket!==load||!modal.open)return
    mount.replaceChildren(image)
    mount.setAttribute('aria-busy','false')
    get('counter').textContent=number(index)+' of '+titles.length
    get('printName').textContent=titles[index]
    get('downloadPrint').href=image.src
    get('downloadPrint').download='aura-'+number(index)+'.webp'
    const url=new URL(location.href)
    url.searchParams.set('print',number(index))
    url.hash='cards'
    get('usePrint').href=url.href
  }
  modal.addEventListener('keydown',e=>{
    if(['ArrowRight','ArrowLeft'].includes(e.key)){
      e.preventDefault()
      open(index+(e.key==='ArrowRight'?1:-1))
    }
  })
  let touch
  mount.ontouchstart=e=>{touch=e.touches.length===1?e.touches[0]:null}
  mount.ontouchend=e=>{
    if(!touch)return
    const dx=e.changedTouches[0].screenX-touch.screenX,dy=e.changedTouches[0].screenY-touch.screenY
    if(Math.abs(dx)>45&&Math.abs(dx)>2*Math.abs(dy))open(index+(dx<0?1:-1))
  }
  modal.onclick=e=>{
    const b=modal.getBoundingClientRect()
    if(e.target===modal&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))modal.close()
  }
  get('closePrint').onclick=()=>modal.close()
  get('next').onclick=()=>open(index+1)
  get('previous').onclick=()=>open(index-1)
  for(const b of page.querySelectorAll('[data-print]'))b.onclick=()=>open(Number(b.dataset.print))
}
