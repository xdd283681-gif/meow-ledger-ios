const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),source=path.join(root,'src'),dist=path.join(root,'dist');
fs.mkdirSync(dist,{recursive:true});
for(const name of ['index.html','theme.css','shell.css','web.css','ledger.js','reimbursement.js','bridge.js','pwa.js','manifest.webmanifest'])fs.copyFileSync(path.join(source,name),path.join(dist,name));
fs.mkdirSync(path.join(dist,'vendor'),{recursive:true});
fs.copyFileSync(path.join(root,'node_modules/exceljs/dist/exceljs.min.js'),path.join(dist,'vendor/exceljs.min.js'));
fs.copyFileSync(path.join(root,'node_modules/exceljs/LICENSE'),path.join(dist,'vendor/exceljs.LICENSE.txt'));
for(const name of ['assets','icons'])fs.cpSync(path.join(source,name),path.join(dist,name),{recursive:true});
fs.writeFileSync(path.join(dist,'bundle.js'),'window.MeowWebBundle='+JSON.stringify({wxml:fs.readFileSync(path.join(source,'template.wxml'),'utf8'),source:fs.readFileSync(path.join(source,'controller.js'),'utf8')})+';\n');
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);}
const files=walk(dist).filter(p=>!p.endsWith(path.sep+'sw.js')).sort();
const hash=crypto.createHash('sha256');hash.update(fs.readFileSync(__filename));for(const file of files)hash.update(fs.readFileSync(file));
const cache='meow-web-'+hash.digest('hex').slice(0,12);
const urls=files.map(p=>'./'+path.relative(dist,p).split(path.sep).join('/'));
fs.writeFileSync(path.join(dist,'sw.js'),`'use strict';
const CACHE=${JSON.stringify(cache)},FILES=${JSON.stringify(urls)};
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)));});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('meow-web-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==self.location.origin)return;
  if(request.mode==='navigate'){
    event.respondWith(caches.match(new URL('./index.html',self.registration.scope).href).then(cached=>cached||fetch(request)));
    return;
  }
  event.respondWith(caches.match(request).then(cached=>cached||fetch(request)));
});
`);
console.log('Built standalone web app with offline cache '+cache);
