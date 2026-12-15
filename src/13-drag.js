/* ================= glisser-déposer (souris et doigt) ================= */
let drag=null,aRendre=false,justeGlisse=false;const ph=document.createElement('div');ph.className='phd';
document.addEventListener('pointerdown',e=>{
  const c=e.target.closest('.board .card');if(!c||e.button>0)return;
  drag={c,id:c.dataset.id,kind:c.closest('.board').dataset.kind,x:e.clientX,y:e.clientY,lx:e.clientX,ly:e.clientY,type:e.pointerType,on:false,hx:0,vy:0};
  if(e.pointerType!=='mouse')drag.tm=setTimeout(()=>{if(drag&&!drag.on)demarrer()},380);
});
window.addEventListener('pointermove',e=>{
  if(!drag)return;drag.lx=e.clientX;drag.ly=e.clientY;
  if(!drag.on){const d=Math.hypot(e.clientX-drag.x,e.clientY-drag.y);if(drag.type==='mouse'){if(d>6)demarrer()}else if(d>10){clearTimeout(drag.tm);drag=null}return}
  bouger();
});
window.addEventListener('pointerup',()=>{if(!drag)return;if(drag.on)finir(true);else{clearTimeout(drag.tm);drag=null}});
window.addEventListener('pointercancel',()=>{if(!drag)return;if(drag.on)finir(false);else{clearTimeout(drag.tm);drag=null}});
document.addEventListener('touchmove',e=>{if(drag&&drag.on)e.preventDefault()},{passive:false});
document.addEventListener('contextmenu',e=>{if(drag&&e.target.closest('.card'))e.preventDefault()});
function demarrer(){
  if(!drag.c.isConnected){drag=null;return}
  clearTimeout(drag.tm);drag.on=true;drag.board=drag.c.closest('.board');
  const r=drag.c.getBoundingClientRect();drag.ox=drag.x-r.left;drag.oy=drag.y-r.top;
  const g=drag.c.cloneNode(true);g.classList.add('fantome');g.style.width=r.width+'px';document.body.appendChild(g);drag.g=g;
  ph.style.height=r.height+'px';drag.c.classList.add('dragging');document.body.classList.add('grabbing');
  try{navigator.vibrate&&navigator.vibrate(12)}catch(e){}
  bouger();drag.raf=requestAnimationFrame(boucle);
}
function bouger(){
  const x=drag.lx,y=drag.ly;drag.g.style.transform=`translate(${x-drag.ox}px,${y-drag.oy}px) rotate(2deg)`;
  const el=document.elementFromPoint(x,y),c=el&&el.closest('.col');const col2=c&&drag.board.contains(c)?c:null;
  $$('.col.over').forEach(k=>{if(k!==col2)k.classList.remove('over')});
  const br=drag.board.getBoundingClientRect();drag.hx=x>br.right-60?14:x<br.left+60?-14:0;
  drag.vy=y>innerHeight-50?12:y<50?-12:0;
  if(!col2){drag.cible=null;return}
  col2.classList.add('over');const list=$('.cards',col2);drag.list=list;
  const lr=list.getBoundingClientRect();if(list.scrollHeight>list.clientHeight)drag.vl=y>lr.bottom-40?10:y<lr.top+40?-10:0;else drag.vl=0;
  const avt=[...list.querySelectorAll('.card:not(.dragging)')].find(k=>{const r=k.getBoundingClientRect();return y<r.top+r.height/2});
  if(avt){if(ph.nextElementSibling!==avt||ph.parentNode!==list)list.insertBefore(ph,avt)}else if(list.lastElementChild!==ph)list.appendChild(ph);
  drag.cible={col:col2.dataset.col};
}
function boucle(){
  if(!drag||!drag.on)return;
  if(drag.hx||drag.vy||drag.vl){if(drag.hx)drag.board.scrollLeft+=drag.hx;if(drag.vy)window.scrollBy(0,drag.vy);if(drag.vl&&drag.list)drag.list.scrollTop+=drag.vl;bouger()}
  drag.raf=requestAnimationFrame(boucle);
}
function finir(ok){
  const d=drag;drag=null;cancelAnimationFrame(d.raf);
  let prev=null,next=null,meme=false;
  if(ph.parentNode){
    meme=ph.previousElementSibling===d.c||ph.nextElementSibling===d.c;
    let p=ph.previousElementSibling;while(p&&!p.matches('.card:not(.dragging)'))p=p.previousElementSibling;
    let n=ph.nextElementSibling;while(n&&!n.matches('.card:not(.dragging)'))n=n.nextElementSibling;
    prev=p&&p.dataset.id;next=n&&n.dataset.id;
  }
  if(d.g)d.g.remove();ph.remove();d.c.classList.remove('dragging');document.body.classList.remove('grabbing');$$('.col.over').forEach(k=>k.classList.remove('over'));
  justeGlisse=true;setTimeout(()=>{justeGlisse=false},80);
  if(ok&&d.cible&&!meme){
    const map=d.kind==='jeux'?DB.jeux:DB.taches,o=map.get(d.id);
    if(o){const p=prev&&map.get(prev),n=next&&map.get(next);const ordre=p&&n?(p.ordre+n.ordre)/2:p?p.ordre+1000:n?n.ordre-1000:1000;
      aRendre=false;if(d.kind==='jeux')changerEtapeJeu(o,d.cible.col,ordre);else changerEtapeTache(o,d.cible.col,ordre);return}
  }
  if(aRendre){aRendre=false;rendre()}
}

