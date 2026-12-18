/* ================= interface : petits outils ================= */
let tToast=null,undoFn=null;
function toast(msg,undo){$('#tmsg').textContent=msg;undoFn=undo||null;$('#tundo').hidden=!undo;$('#toast').hidden=false;clearTimeout(tToast);tToast=setTimeout(()=>{$('#toast').hidden=true;undoFn=null},undo?7000:4500)}
let mOk=null,mLast=null;
function modal(titre,html,ok,okLabel,danger){
  mLast=document.activeElement;$('#mtitle').textContent=titre;$('#mbody').innerHTML=html+'<p class="err" id="m-err"></p>';
  $('#mfoot').innerHTML=`<button class="btn line" type="button" data-act="m-close">${ok?'Annuler':'Fermer'}</button>`+(ok?`<button class="btn${danger?' danger':''}" type="button" data-act="m-ok">${esc(okLabel||'Enregistrer')}</button>`:'');
  mOk=ok||null;$('#modal').hidden=false;
  const f=$('#mbody input:not([type=checkbox]):not([type=radio]),#mbody textarea,#mbody select');(f||$('#mfoot .btn:last-child')).focus();
}
function fermerModal(){$('#modal').hidden=true;mOk=null;$('#mbody').innerHTML='';if(mLast&&mLast.focus&&document.contains(mLast))mLast.focus()}
async function modalOk(){if(!mOk)return fermerModal();let r;try{r=await mOk()}catch(e){r='Une erreur est survenue.'}if(typeof r==='string'){$('#m-err').textContent=r}else if(r!==false)fermerModal()}
const val=id=>{const e=document.getElementById(id);return e?S(e.value).trim():''};
const radio=n=>{const e=$('#mbody input[name="'+n+'"]:checked');return e?e.value:''};
const optsDe=(l,cur,vide)=>(vide!=null?`<option value="">${esc(vide)}</option>`:'')+l.map(e=>`<option value="${esc(e.id)}"${e.id===cur?' selected':''}>${esc(e.nom)}</option>`).join('');
const optsTxt=(l,cur,vide)=>(vide!=null?`<option value="">${esc(vide)}</option>`:'')+[...new Set([...l,...(cur&&!l.includes(cur)?[cur]:[])])].map(v=>`<option value="${esc(v)}"${v===cur?' selected':''}>${esc(v)}</option>`).join('');
function md(s){
  const inl=x=>x.replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/\*(.+?)\*/g,'<i>$1</i>').replace(/`(.+?)`/g,'<code>$1</code>');
  let h='',ul=false;const fin=()=>{if(ul){h+='</ul>';ul=false}};
  for(const l of esc(s).split('\n')){let m;
    if((m=/^(#{1,3})\s+(.*)/.exec(l))){fin();const n=m[1].length+2;h+=`<h${n}>${inl(m[2])}</h${n}>`}
    else if((m=/^\s*[-*]\s+(.*)/.exec(l))){if(!ul){h+='<ul>';ul=true}h+='<li>'+inl(m[1])+'</li>'}
    else if(!l.trim())fin();else{fin();h+='<p>'+inl(l)+'</p>'}}
  fin();return h||'<p class="mu">Rien d’écrit pour l’instant.</p>';
}
const deviner=t=>/^\s*tester\b|test en jeu/i.test(t)?COMP_VOUS:/test|bug/i.test(t)?'Tests':/prototype|intégr|code|dépôt|build|git/i.test(t)?'Code':/cahier|design|croquis|maquette|graphisme|son/i.test(t)?'Game design':'Coordination';

