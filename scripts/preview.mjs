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
<img src="${source('prints/cover.webp','image/webp')}"></section>
<footer><span><img src="${source('openai.svg')}">OpenAI</span>
<span><img src="${source('anthropic-symbol-Slate.svg')}"><img src="${source('anthropic-logo-Slate.svg')}"></span>
<span><img src="${source('gemini.svg')}">Google</span><span><img src="${source('grok.svg')}">xAI</span></footer>
</main>`
const temp=mkdtempSync(join(tmpdir(),'aura-preview-'))
const png=join(temp,'preview.png'),file=join(temp,'preview.html')
const controller=new AbortController()
const stop=()=>controller.abort()
process.once('SIGINT',stop)
process.once('SIGTERM',stop)
try{
  writeFileSync(file,markup)
  await promisify(execFile)(process.env.CHROME_BIN||'chrome-headless-shell',[
    '--headless','--disable-background-networking','--disable-gpu','--no-first-run',
    '--user-data-dir='+join(temp,'profile'),'--window-size=1200,630','--hide-scrollbars',
    '--force-device-scale-factor=2','--virtual-time-budget=3000','--screenshot='+png,
    pathToFileURL(file).href
  ],{timeout:40000,signal:controller.signal})
  const out=readFileSync(png)
  if(out.length<20000||out.readUInt32BE(16)!==2400||out.readUInt32BE(20)!==1260)throw Error('Invalid preview')
  writeFileSync('docs/assets/preview.png',out)
}finally{rmSync(temp,{recursive:true,force:true})}
