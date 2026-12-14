/* GLOBE ERP service worker.
   The rule that matters: the page itself is always fetched from the network
   first, so a new deploy is what he opens next time. The cache is only the
   offline copy, never the preferred answer while he has a connection. */
const SHELL='globe-erp-shell-v2';
const SHELL_FILES=['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png','./icon-maskable-512.png','./apple-touch-icon.png'];

self.addEventListener('install',e=>{
  e.waitUntil(
    caches.open(SHELL)
      .then(c=>Promise.all(SHELL_FILES.map(f=>c.add(new Request(f,{cache:'reload'})).catch(()=>null))))
      .then(()=>self.skipWaiting())
  );
});

self.addEventListener('activate',e=>{
  e.waitUntil(
    caches.keys()
      .then(ks=>Promise.all(ks.filter(k=>k!==SHELL).map(k=>caches.delete(k))))
      .then(()=>self.clients.claim())
  );
});

self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin!==location.origin)return;

  /* Every page load goes to the network with the HTTP cache bypassed, so the
     browser can never hand him a build from days ago. Only when the network
     fails does the cached copy answer. */
  const isPage=req.mode==='navigate'||(req.headers.get('accept')||'').indexOf('text/html')>=0||/\/index\.html$/.test(url.pathname)||/\/$/.test(url.pathname);
  if(isPage){
    e.respondWith(
      fetch(req,{cache:'no-store'})
        .then(res=>{
          if(res&&res.ok){const copy=res.clone();caches.open(SHELL).then(c=>c.put('./index.html',copy)).catch(()=>{})}
          return res;
        })
        .catch(()=>caches.match('./index.html',{ignoreSearch:true}).then(r=>r||caches.match('./')))
    );
    return;
  }

  /* Icons, manifest, anything else: network first, cache as the offline copy. */
  e.respondWith(
    fetch(req)
      .then(res=>{
        if(res&&res.ok&&res.type==='basic'){const copy=res.clone();caches.open(SHELL).then(c=>c.put(req,copy)).catch(()=>{})}
        return res;
      })
      .catch(()=>caches.match(req,{ignoreSearch:true}))
  );
});
