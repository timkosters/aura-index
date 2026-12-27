// Evergreen link preview. A dated comparison belongs on a share card.
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {readFileSync, writeFileSync, mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'

const source=(path,type='image/svg+xml')=>'data:'+type+';base64,'+
  readFileSync('docs/assets/'+path).toString('base64')
const markup=`<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Newsreader;src:url("${source('newsreader.ttf','font/ttf')}")}
@font-face{font-family:Geist;src:url("${source('geist.woff2','font/woff2')}");font-weight:100 900}
*{box-sizing:border-box}
body{margin:0;background:#fbf8f1;color:#1a1b17;font:500 22px Geist;letter-spacing:-.02em}
main{height:630px;width:1200px;padding:0 56px}
header,section,footer,span{display:flex;align-items:center;justify-content:space-between}
header{height:98px;border-bottom:1.5px solid;font-size:21px}
section{height:424px}
article{flex:none;width:456px}
h1{font:400 96px/1.02 Newsreader;white-space:nowrap;letter-spacing:-.05em;margin:0 0 17px}
p{font-size:29px;font-weight:420;line-height:1.32;letter-spacing:-.025em;margin:0;max-width:420px;text-wrap:balance;color:#50514a}
section img{width:638px;mix-blend-mode:multiply;filter:contrast(1.045)}
footer{height:108px;border-top:1.5px solid;font-size:26px}
span{gap:13px}
footer img{width:34px;height:35px}
footer img:nth-child(2){width:162px;height:auto}
</style><main>
<header><img width="54" src="${source('aura.svg')}">labauraindex.com</header>
<section><article><h1>Aura Index</h1><p>How people feel about AI labs and the tools they use.</p></article>
<img src="${source('brand/signal.webp','image/webp')}"></section>
<footer><span><img src="${source('openai.svg')}">OpenAI</span>
<span><img src="${source('anthropic-symbol-Slate.svg')}"><img src="${source('anthropic-logo-Slate.svg')}"></span>
<span><img src="${source('gemini.svg')}">Google</span><span><img src="${source('grok.svg')}">xAI</span></footer>
</main>`
const paper='#fbf8f1'
const banner=`<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Newsreader;src:url("${source('newsreader.ttf','font/ttf')}")}
@font-face{font-family:Geist;src:url("${source('geist.woff2','font/woff2')}")}
body{margin:0;background:${paper};color:#191a16}
section{position:absolute;top:160px;left:67px;z-index:1}
h1{margin:0;display:flex;align-items:center;gap:17px;font:400 86px/1 Newsreader,serif;letter-spacing:-.058em}
h1 img{margin-top:-11px;width:68px}
p{font:500 22px/1 Geist,sans-serif;letter-spacing:.16em;text-transform:uppercase;margin:16px 0 0 87px}
.art{position:absolute;width:895px;right:15px;top:26px;mix-blend-mode:multiply;filter:contrast(1.045)}
</style><img class="art" src="${source('brand/signal.webp','image/webp')}"><section><h1><img src="${source('aura.svg')}">Aura Index</h1><p>AI lab standings</p></section>`
const avatar=`<!doctype html><style>body{margin:0;background:${paper};display:grid;height:100vh;place-items:center}img{width:71%}</style><img src="${source('aura.svg')}">`
const temp=mkdtempSync(join(tmpdir(),'aura-preview-'))
const png=join(temp,'preview.png'),file=join(temp,'preview.html')
const controller=new AbortController()
const stop=()=>controller.abort()
process.once('SIGINT',stop)
process.once('SIGTERM',stop)
try{
  for(const [target,html,width,height,scale] of [['preview',markup,1200,630,2],['brand/banner',banner,1500,500,1],['brand/avatar',avatar,800,800,1]]){
    writeFileSync(file,html)
    await promisify(execFile)(process.env.CHROME_BIN||'chrome-headless-shell',[
      '--headless','--disable-background-networking','--disable-gpu','--no-first-run',
      '--user-data-dir='+join(temp,'profile'),'--window-size='+width+','+height,'--hide-scrollbars',
      '--force-device-scale-factor='+scale,'--virtual-time-budget=3000','--screenshot='+png,
      pathToFileURL(file).href
    ],{timeout:40000,signal:controller.signal})
    const out=readFileSync(png)
    if(out.length<3000||out.readUInt32BE(16)!==width*scale||out.readUInt32BE(20)!==height*scale)throw Error('Invalid '+target)
    writeFileSync('docs/assets/'+target+'.png',out)
  }
}finally{rmSync(temp,{recursive:true,force:true})}
