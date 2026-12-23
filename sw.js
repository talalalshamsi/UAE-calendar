const C='uaecal-v18';
// ملفات التطبيق الأساسية تُحفظ عند التثبيت، فيفتح التطبيق بدون نت من أول مرة
const CORE=['./','index.html','manifest.json','privacy.html','fonts/fonts.css','icons/icon-192.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(CORE)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim()});
// نحفظ الرد فقط إذا كان سليماً ومن نفس الموقع، ولا نحفظ صفحات الخطأ
const keep=(req,res)=>{if(res&&res.ok&&res.type==='basic'){const cp=res.clone();caches.open(C).then(c=>c.put(req,cp))}return res};
self.addEventListener('fetch',e=>{
 const req=e.request;if(req.method!=='GET')return;
 const url=new URL(req.url);if(url.origin!==self.location.origin)return; // الروابط الخارجية تروح للشبكة مباشرة
 if(req.mode==='navigate'||url.pathname.endsWith('/index.html')){
  // الصفحة: الشبكة أولاً عشان يوصل آخر تحديث، وإذا تأخرت أكثر من 3 ثوانٍ أو انقطع النت نفتح النسخة المحفوظة
  e.respondWith(new Promise(resolve=>{
   let done=false;const fromCache=()=>caches.match(req).then(r=>r||caches.match('index.html'));
   const t=setTimeout(()=>fromCache().then(r=>{if(r&&!done){done=true;resolve(r)}}),3000);
   fetch(req).then(res=>{keep(req,res);if(!done){done=true;clearTimeout(t);resolve(res)}})
    .catch(()=>fromCache().then(r=>{if(!done){done=true;clearTimeout(t);resolve(r||Response.error())}}));
  }));
  return;
 }
 // باقي الملفات (خطوط، أيقونات، manifest): من المحفوظ فوراً، ونحدّثها بالخلفية
 e.respondWith(caches.match(req).then(hit=>{
  const net=fetch(req).then(res=>keep(req,res)).catch(()=>hit||Response.error());
  if(hit){e.waitUntil(net.then(()=>{}));return hit}
  return net;
 }));
});
