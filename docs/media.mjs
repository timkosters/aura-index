import {postArt,artwork,portraits,picks} from './poster.mjs'
import {number} from './prints.mjs'
import {titles} from './titles.mjs'
import {names} from './plot.mjs'
import {labs} from './index.mjs'

const home='https://labauraindex.com/'
const absolute=path=>new URL(path,home).href
const feature={signal:'Signal',cover:'Front cover',spectrum:'Spectrum'}
export const kitUrl=home+'art.json'
export const asset=(id,k)=>absolute(artwork(k,id))

// Make each image addressable without authentication. Dated card links lead
// to the PNG renderer, while the artwork link is always the unscored original.
export function comparisonMedia(lab,day,days){
  const id=postArt({lab,day,days:String(days)})
  const url=home+'?lab='+lab+'&day='+day+'&days='+days+'&print='+id
  return {print:id,artwork:asset(id,lab),portrait:url+'&size=tall#cards',wide:url+'&size=wide#cards'}
}
export function catalog(){
  return {
    project:'Aura Index',library:home+'#art',status:home+'api/status',
    brand:{banner:home+'assets/brand/banner.png',avatar:home+'assets/brand/avatar.png',
      socialPreview:home+'assets/preview.png',mark:home+'assets/aura.svg'},
    covers:Object.entries(feature).map(([id,title])=>({id,title,image:asset(id)})),
    labs:Object.fromEntries(labs.map(k=>[k,{name:names[k],title:portraits[k],image:asset('lab',k),rotation:picks[k]}])),
    prints:titles.map((title,i)=>({id:number(i),title,image:asset(number(i))})),
    masters:'https://github.com/timkosters/aura-index/releases/download/v0.5.0/Aura-Index-100-Prints.zip',
    export:{
      location:'current[lab].comparisons[daily|weekly|monthly].media in /api/status',
      formats:{portrait:'1080x1350',wide:'1600x900'},
      png:'Open the portrait or wide URL in a browser. Wait for #cardSave:enabled and use Download PNG. The same PNG is available as the data URL in .cardStage img[src].',
      verification:'Match the published closing date, lab, interval and point change. Skip missing comparisons. The artwork URL alone contains no score.',
      usage:'For private drafts. This library grants no posting or account permissions.'
    }
  }
}

export function mediaRoom(page,day){
  const {brand,covers,labs:series,masters}=catalog()
  const local=url=>'./'+new URL(url).pathname.slice(1)
  const thumb=(image,title,lab,id)=>`<figure>
    <a href="?${lab?'lab='+lab+'&day='+day+'&days=7&':''}print=${id}#cards"><img src="${local(image)}" alt="${title} · Make a poster" width="720" height="360"></a>
    <figcaption>${title} <a href="${local(image)}" download="aura-${id==='lab'?lab:id}.webp">Art ↓</a></figcaption>
  </figure>`
  page.innerHTML=`<section class="plates mediaRoom">
    <div class="dateline">Aura Index &nbsp; / &nbsp; Artwork</div>
    <h1>Art library</h1>
    <div class="kitLead"><img src="${local(brand.banner)}" alt="Aura Index banner with a cobalt and coral flare" width="1500" height="500">
    <div><a href="${local(brand.banner)}" download>Banner ↓</a><a href="${local(brand.avatar)}" download>Avatar ↓</a><a href="${local(brand.socialPreview)}" download>Link preview ↓</a><a href="./art.json">JSON ↗</a></div></div>
    <h2>Lab portraits</h2><p>Choose a print to make a poster with the latest scores. Download the artwork on its own using the link below each image.</p>
    <div class="kitGrid">${Object.entries(series).map(([k,v])=>thumb(v.image,v.name+' · '+v.title,k,'lab')).join('')}</div>
    <h2>Covers</h2>
    <div class="kitGrid covers">${covers.map(v=>thumb(v.image,v.title,null,v.id)).join('')}</div>
    <h2>Color studies</h2>
    <div class="kitLinks"><a href="#prints">Browse 100 prints ↗</a><a href="${masters}">Download full set · ZIP ↓</a></div>
  </section>`
}
