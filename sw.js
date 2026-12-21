/* Manufacturing ERP service worker.
   The rule that matters: the page itself is always fetched from the network
   first, so a new deploy is what he opens next time. The cache is only the
   offline copy, never the preferred answer while he has a connection.
   A deploy that fails, or that is briefly missing while a file is swapped on
   GitHub, must never leave him with the error page or an empty cache: a page
   response that is not OK falls back to the copy already stored. */
const SHELL='manufacturing-erp-shell-v5';
const SHELL_FILES=['./','./index.html','./manifest.webmanifest','./icon-192-v2.png','./icon-512-v2.png','./icon-maskable-512-v2.png','./apple-touch-icon-v2.png'];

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

  const cachedPage=()=>caches.match('./index.html',{ignoreSearch:true}).then(r=>r||caches.match('./'));

  /* Every page load goes to the network with the HTTP cache bypassed, so the
     browser can never hand him a build from days ago. A good answer is kept as
     the offline copy; a bad one (a 404 while a deploy is swapping files, or a
     server error) is replaced by the copy already stored. Only when the network
     itself fails does the cache answer. */
  const isPage=req.mode==='navigate'||(req.headers.get('accept')||'').indexOf('text/html')>=0||/\/index\.html$/.test(url.pathname)||/\/$/.test(url.pathname);
  if(isPage){
    e.respondWith(
      fetch(req,{cache:'no-store'})
        .then(res=>{
          if(res&&res.ok){
            const copy=res.clone();
            caches.open(SHELL).then(c=>c.put('./index.html',copy)).catch(()=>{});
            return res;
          }
          return cachedPage().then(r=>r||res);
        })
        .catch(()=>cachedPage())
    );
    return;
  }

  /* Icons, manifest, anything else: network first, cache as the offline copy. A
     failed answer falls back to what is stored rather than to an error page. */
  e.respondWith(
    fetch(req,{cache:'reload'})
      .then(res=>{
        if(res&&res.ok&&res.type==='basic'){const copy=res.clone();caches.open(SHELL).then(c=>c.put(req,copy)).catch(()=>{})}
        else if(!res||!res.ok){return caches.match(req,{ignoreSearch:true}).then(r=>r||res)}
        return res;
      })
      .catch(()=>caches.match(req,{ignoreSearch:true}))
  );
});
