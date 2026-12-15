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
