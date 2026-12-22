// Use the same client module for social cards and for interactive exports.
import http from 'node:http'
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
const raw=JSON.parse(readFileSync('docs/data/daily.json'))
const usage=JSON.parse(readFileSync('docs/data/use.json'))
const files=['/plot.mjs','/index.mjs']
const server=http.createServer((req,res)=>{
  if(files.includes(req.url)){
    res.writeHead(200,{'Content-Type':'text/javascript'})
    return res.end(readFileSync('docs'+req.url))
  }
  if(req.url!=='/'){res.writeHead(404);return res.end()}
  res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'})
  res.end('<body><script type="module">import {measure,labs} from "./index.mjs";'+
    'import {imageFile} from "./plot.mjs";const rows=measure('+JSON.stringify(raw.slice(-31))+','+JSON.stringify(usage.slice(-46))+');'+
    'const order=[...labs].sort((a,b)=>rows.at(-1)[b].aura-rows.at(-1)[a].aura);'+
    'const reader=new FileReader();reader.onload=()=>document.body.textContent=reader.result;'+
    'reader.readAsDataURL(await imageFile(rows,order,"aura"));</script></body>')
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
try {
  const {stdout}=await promisify(execFile)(process.env.CHROME_BIN||'google-chrome',[
    '--headless','--disable-background-networking','--disable-gpu','--no-first-run',
    '--user-data-dir='+mkdtempSync(join(tmpdir(),'aura-preview-')),
    '--virtual-time-budget=6500','--dump-dom','http://127.0.0.1:'+server.address().port+'/'],
    {timeout:40000,maxBuffer:8e6})
  const match=stdout.match(/<body>data:image\/png;base64,([A-Za-z0-9+/=]+)<\/body>/)
  if(!match)throw Error('Unable to render the social chart')
  const png=Buffer.from(match[1],'base64')
  if(png.length<20000 || png.readUInt32BE(16)!==2400 || png.readUInt32BE(20)!==1260)throw Error('Invalid chart')
  writeFileSync('docs/assets/preview.png',png)
} finally {server.close()}
