/* Apparence (thème clair/sombre et taille du texte). Chargé avant l'affichage pour éviter un flash.
   Ces deux réglages ne sont pas secrets : ils restent lisibles même appli verrouillée. */
(function(){
  'use strict';
  var d=document.documentElement,key=d.getAttribute('data-ui-key')||'ui',p={};
  try{p=JSON.parse(localStorage.getItem(key)||'{}')||{}}catch(e){p={}}
  var mq=window.matchMedia?matchMedia('(prefers-color-scheme: dark)'):null;
  function isDark(){return p.theme==='dark'||(p.theme!=='light'&&!!(mq&&mq.matches))}
  function apply(){
    if(p.theme==='light'||p.theme==='dark')d.setAttribute('data-theme',p.theme);else d.removeAttribute('data-theme');
    if(p.size==='l'||p.size==='xl')d.setAttribute('data-size',p.size);else d.removeAttribute('data-size');
    var m=document.querySelector('meta[name=theme-color]');if(m)m.setAttribute('content',isDark()?'#141A17':'#F7F4EE');
  }
  apply();
  if(mq&&mq.addEventListener)mq.addEventListener('change',apply);
  window.UI={
    get:function(){return{theme:p.theme||'auto',size:p.size||'n'}},
    set:function(q){for(var k in q)p[k]=q[k];try{localStorage.setItem(key,JSON.stringify(p))}catch(e){}apply();try{window.dispatchEvent(new Event('ui-change'))}catch(e){}},
    dark:isDark,
    clear:function(){try{localStorage.removeItem(key)}catch(e){}p={};apply()}
  };
})();

/* Mises à jour (commun aux applis Demandes de jeux, Mes comptes, Mes mots de passe et Mon budget).
   Quand une nouvelle version est publiée, elle s'installe en arrière-plan ; dès qu'elle est prête, un bandeau
   propose « Mettre à jour » : un toucher recharge l'appli dans sa nouvelle version (vos données sont enregistrées avant).
   L'appli vérifie s'il existe une nouvelle version à l'ouverture, à chaque retour sur l'appli et toutes les 30 minutes. */
(function(){
  'use strict';
  var sw=navigator.serviceWorker;if(!sw)return;
  var avait=!!sw.controller,vu=false,dernier=0;
  function style(){
    if(document.getElementById('ui-maj-style'))return;
    var s=document.createElement('style');s.id='ui-maj-style';
    s.textContent='.ui-maj{position:fixed;left:0;right:0;margin:0 auto;width:max-content;top:calc(env(safe-area-inset-top,0px) + .6rem);z-index:2147483000;display:flex;align-items:center;gap:.5rem;box-sizing:border-box;max-width:calc(100vw - 1.2rem);padding:.45rem .45rem .45rem 1rem;border-radius:999px;background:#17221D;color:#fff;border:1px solid rgba(255,255,255,.16);box-shadow:0 10px 28px rgba(0,0,0,.28);font:500 .95rem/1.3 "DM Sans",system-ui,sans-serif;animation:ui-maj-in .25s ease-out}'
      +'.ui-maj span{flex:1 1 auto;min-width:0}.ui-maj button{appearance:none;-webkit-appearance:none;flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;width:auto;margin:0;font:inherit;border:0;box-shadow:none;cursor:pointer;border-radius:999px;min-height:2.5rem;white-space:nowrap;text-transform:none;letter-spacing:normal}'
      +'.ui-maj .ui-maj-ok{background:#E2A93B;color:#1B1405;font-weight:700;padding:0 1rem}.ui-maj .ui-maj-ok:disabled{opacity:.7;cursor:wait}'
      +'.ui-maj .ui-maj-x{background:transparent;color:inherit;min-width:2.5rem;font-size:1.35rem;line-height:1}'
      +'.ui-maj button:focus-visible{outline:3px solid #fff;outline-offset:2px}'
      +'@keyframes ui-maj-in{from{opacity:0;transform:translateY(-.6rem)}}@media (prefers-reduced-motion:reduce){.ui-maj{animation:none}}';
    document.head.appendChild(s);
  }
  function bandeau(){
    if(vu)return;if(!document.body){document.addEventListener('DOMContentLoaded',bandeau);return}vu=true;style();
    var b=document.createElement('div');b.className='ui-maj';b.id='ui-maj';b.setAttribute('role','status');
    var t=document.createElement('span');t.textContent='Nouvelle version prête';
    var ok=document.createElement('button');ok.type='button';ok.className='ui-maj-ok';ok.textContent='Mettre à jour';
    var x=document.createElement('button');x.type='button';x.className='ui-maj-x';x.setAttribute('aria-label','Plus tard');x.title='Plus tard : la nouvelle version s’ouvrira la prochaine fois';x.textContent='×';
    ok.addEventListener('click',function(){
      ok.disabled=true;ok.textContent='Mise à jour…';
      /* chaque appli enregistre ses données en attente avant de recharger */
      try{window.dispatchEvent(new Event('ui-avant-maj'))}catch(e){}
      setTimeout(function(){location.reload()},700);
    });
    x.addEventListener('click',function(){b.remove()});
    b.appendChild(t);b.appendChild(ok);b.appendChild(x);document.body.appendChild(b);
  }
  /* la nouvelle version a pris la main : la page affichée est encore l'ancienne */
  sw.addEventListener('controllerchange',function(){if(!avait){avait=true;return}bandeau()});
  function verifier(){
    if(Date.now()-dernier<60000)return;dernier=Date.now();
    sw.getRegistration().then(function(r){if(r)return r.update()}).catch(function(){});
  }
  document.addEventListener('visibilitychange',function(){if(!document.hidden)verifier()});
  window.addEventListener('online',verifier);
  setInterval(function(){if(!document.hidden)verifier()},30*60000);
  window.UI_MAJ={verifier:function(){dernier=0;verifier()},bandeau:bandeau};
})();
