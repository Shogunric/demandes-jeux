/* ================= vues ================= */
let VUE='accueil',VID='',ONGLET='taches',FT={jeu:'',agent:'',pri:'',q:'',section:''},FM='actives',FH={jeu:'',type:'',q:''},FB={q:'',cat:'',statut:'',jeu:''},GDDV='ecrire',enAttente=false;
let TRI={k:'etape',d:1};const SEL=new Set();let CALM=(()=>{const d=new Date();return new Date(d.getFullYear(),d.getMonth(),1)})();
const ghCache={};
const page=()=>$('#page');
const VUES=['accueil','validations','jeux','jeu','taches','missions','agents','biblio','historique','reglages'];
function route(){
  const h=decodeURIComponent(location.hash.slice(1))||'accueil';
  if(h.startsWith('rejoindre='))return;
  let v=h,id='';if(h.startsWith('jeu-')){v='jeu';id=h.slice(4);if(!vivant('jeux',id))v='jeux'}
  if(!VUES.includes(v))v='accueil';
  if(v!==VUE||id!==VID){if(id!==VID)FT.section='';SEL.clear();VUE=v;VID=id;if(v==='jeu')ONGLET=PREF.onglet||'taches'}
  $('#more').hidden=true;rendre(true);window.scrollTo(0,0);
}
function majNav(){
  const n=validations().total;
  $$('[data-badge]').forEach(b=>{b.textContent=n;b.hidden=!n});
  $$('[data-nav]').forEach(a=>{const on=a.dataset.nav===(VUE==='jeu'?'jeux':VUE);a.classList.toggle('on',on);if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  const pers=[...new Set([monNom(),...vivants('jeux').map(j=>j.demandeur),...vivants('agents').map(a=>a.nom)].map(s=>S(s).trim()).filter(Boolean))];
  setDl('l-pers',pers);setDl('l-genres',[...new Set([...GENRES,...vivants('jeux').map(j=>j.genre).filter(Boolean)])]);setDl('l-roles',ROLES);
}
function setDl(id,l){const h=l.map(v=>`<option value="${esc(v)}">`).join('');const e=document.getElementById(id);if(e&&e._h!==h){e.innerHTML=h;e._h=h}}
function rendre(force){
  if(!KEY)return;
  if(drag&&drag.on){aRendre=true;return}
  majNav();
  const ae=document.activeElement;
  if(!force&&ae&&page().contains(ae)&&ae.matches('input:not([type=checkbox]):not([type=radio]),textarea,select')){enAttente=true;majSync();return}
  if(!force&&REV===REV_VU){majSync();return}
  REV_VU=REV;enAttente=false;
  const sc=$$('.board,.gantt',page()).map(b=>b.scrollLeft);
  page().innerHTML=({accueil:vAccueil,validations:vValidations,jeux:vJeux,jeu:vJeu,taches:vTaches,missions:vMissions,agents:vAgents,biblio:vBiblio,historique:vHistorique,reglages:vReglages}[VUE])();
  $$('.board,.gantt',page()).forEach((b,i)=>{if(sc[i])b.scrollLeft=sc[i]});
  if(VUE==='jeu'&&ONGLET==='github')chargerGitHub();
  if(VUE==='biblio')chargerVignettes();
  majSync();
}
const VIDE_SVG='<svg viewBox="0 0 220 160" aria-hidden="true"><ellipse cx="110" cy="149" rx="94" ry="7" fill="#2c382f" opacity=".12"/><rect x="10" y="18" width="60" height="112" rx="12" fill="#8fc1de"/><rect x="80" y="8" width="60" height="122" rx="12" fill="#e2b23c"/><rect x="150" y="26" width="60" height="104" rx="12" fill="#7f9f84"/><g fill="#fffcf6"><rect x="18" y="30" width="44" height="22" rx="6"/><rect x="18" y="58" width="44" height="22" rx="6"/><rect x="88" y="20" width="44" height="22" rx="6"/><rect x="88" y="48" width="44" height="22" rx="6"/><rect x="158" y="38" width="44" height="22" rx="6"/><rect x="158" y="66" width="44" height="22" rx="6"/></g><path d="M78 96h64a20 20 0 0 1 19.4 15.2l5.2 21a11 11 0 0 1-18.8 10.1L139 133H81l-8.8 9.3a11 11 0 0 1-18.8-10.1l5.2-21A20 20 0 0 1 78 96z" fill="#cf6a43"/><path d="M83 108v16M75 116h16" stroke="#fffcf6" stroke-width="5" stroke-linecap="round"/><circle cx="134" cy="111" r="4.6" fill="#fffcf6"/><circle cx="145" cy="120" r="4.6" fill="#e2b23c"/></svg>';
/* ---------- tableau de bord ---------- */
function carteJeuBord(j){
  const ts=tachesDe(j.id),n=ts.length,f=ts.filter(t=>t.etape==='termine').length,p=n?Math.round(f/n*100):0,e=Math.max(0,EJ.findIndex(x=>x.id===j.etape));
  const bl=ts.filter(t=>t.etape!=='termine'&&t.qualite.resultat==='BLOCKED').length,fa=ts.filter(t=>t.etape!=='termine'&&t.qualite.resultat==='FAIL').length;
  const jal=j.jalons.filter(x=>!x.fait&&x.date).sort((a,b)=>a.date<b.date?-1:1)[0];
  return `<button class="gc" type="button" style="--c:${col(j.couleur)}" data-go="jeu-${esc(j.id)}"><h3><span class="dot"></span>${esc(j.nom)}</h3><div class="pipe" aria-hidden="true">${EJ.map((x,i)=>`<i class="${i<=e?'on':''}"></i>`).join('')}</div><div class="row">${chipDe(EJ,j.etape)}<span class="mu">${n?f+'/'+n+' tâches · '+p+' %':'Aucune tâche'}</span></div><div class="bar"><i style="width:${p}%"></i></div>${bl||fa||jal?`<div class="row small">${bl?chipQ('BLOCKED')+' '+bl:''}${fa?chipQ('FAIL')+' '+fa:''}${jal?`<span class="mu">Prochain jalon : ${esc(jal.nom)}, ${fD(jal.date)}</span>`:''}</div>`:''}</button>`;
}
function activite(){
  const ordre=['en_cours','prete','a_faire','pause','bloquee','rapport'];
  return agentsTries().map(a=>{
    const ms=vivants('missions').filter(m=>m.agent===a.id&&ACTIVES.includes(m.statut)).sort((x,y)=>ordre.indexOf(x.statut)-ordre.indexOf(y.statut)||PRI.findIndex(p=>p.id===y.priorite)-PRI.findIndex(p=>p.id===x.priorite));
    const m=ms[0]||null,j=m&&DB.jeux.get(m.jeu),q=quotaMoteur(a);
    const etat=m?(m.verrou&&m.verrou.jusqua>Date.now()?'En cours (exécution)':nomDe(MS,m.statut)):q?'Quota épuisé':dispo(a)?'Disponible':'Indisponible';
    const der=Math.max(0,...vivants('missions').flatMap(x=>[...x.messages.filter(y=>y.de===a.id).map(y=>y.date),...x.executions.filter(y=>y.agent===a.id).map(y=>y.fin||y.debut)]));
    const err=vivants('missions').flatMap(x=>x.executions).filter(x=>x.agent===a.id&&x.statut==='erreur'&&x.debut>Date.now()-7*864e5).length;
    return{a,m,j,etat,der,err,n:ms.length};
  });
}
function vAccueil(){
  const jeux=vivants('jeux').sort(byOrd),todo=aTraiter(),ts=vivants('taches'),G=validations();
  const enProd=jeux.filter(j=>j.etape!=='publie').length,enCours=ts.filter(t=>['production','audit','validation'].includes(t.etape)).length,bloq=todo.filter(x=>x.niv===3).length;
  const titre=!jeux.length?'Prêt à démarrer':bloq?'Des points bloquent la production':G.total?'Des éléments attendent votre décision':'Tout avance normalement';
  let h=`<div class="hello"><p class="eyebrow">Tableau de bord</p><h1>${titre}</h1></div>`;
  if(!jeux.length)h+=`<div class="vide">${VIDE_SVG}<div><h2>Aucun jeu pour l’instant</h2><p>Déposez votre première demande de jeu. Avec le modèle « Standard StudioIA », ses départements et ses tâches sont créés d’un coup, avec leurs dépendances.</p><div class="btns"><button class="btn" type="button" data-act="jeu-new">Déposer une demande de jeu</button>${vivants('agents').length?'':'<button class="btn ghost" type="button" data-act="agents-def">Créer les agents proposés</button>'}</div></div></div>`;
  h+=`<div class="kpis${jeux.length?'':' sec'}"><div class="kpi t-brand"><b>${enProd}</b><span>${enProd>1?'jeux en production':'jeu en production'}</span></div><div class="kpi t-pos"><b>${enCours}</b><span>tâches en cours</span></div><a class="kpi t-acc" href="#validations" style="color:inherit;text-decoration:none"><b>${G.total}</b><span>à décider (Mes validations)</span></a><div class="kpi${bloq?' t-neg':''}"><b>${bloq}</b><span>bloquées ou en échec</span></div></div>`;
  if(jeux.length)h+=`<div class="panel"><div class="ph"><h2>Avancement des jeux</h2><a class="btn sm ghost" href="#jeux">Tous les jeux</a></div><div class="gcards">${jeux.map(carteJeuBord).join('')}</div></div>`;
  const act=activite();
  h+=`<div class="grid2 sec"><div class="panel"><div class="ph"><h2>À traiter</h2><a class="btn sm ghost" href="#validations">Mes validations</a></div>${todo.length?`<div class="rows">${todo.slice(0,10).map(x=>`<div class="rowi" data-open="${x.open}" tabindex="0"><div class="tl"><b>${esc(x.txt)}</b><small>${esc(x.sous)}</small></div>${chipQ(x.q)}</div>`).join('')}</div>`:'<p class="empty">Rien à traiter pour l’instant.</p>'}</div>
  <div class="panel"><div class="ph"><h2>Activité des agents</h2><a class="btn sm ghost" href="#agents">Détails</a></div>${act.length?`<div class="rows">${act.map(x=>`<div class="rowi" data-open="${x.m?'m:'+esc(x.m.id):'a:'+esc(x.a.id)}" tabindex="0">${av(x.a.nom)}<div class="tl"><b>${esc(x.a.nom)}${x.a.role?' · <span class="mu" style="font-weight:500">'+esc(x.a.role)+'</span>':''}</b><small>${x.m?esc((x.j||{}).nom||'')+' · '+esc(x.m.titre):'Aucune mission'}</small></div><span class="chip${x.m?'':' pl'}" ${x.m?`style="--c:${col((byId(MS,x.m.statut)||MS[0]).c)}"`:''}>${esc(x.etat)}</span></div>`).join('')}</div>`:`<p class="empty">Aucun agent.</p><button class="btn sm ghost" type="button" data-act="agents-def">Créer les agents proposés</button>`}</div></div>`;
  if(DB.pc)h+=`<div class="panel sec">${blocPc()}</div>`;
  return h;
}
function blocPc(){
  const p=DB.pc;if(!p)return '<p class="mu">Aucun signal pour l’instant. L’orchestrateur, une fois installé sur votre ordinateur, écrira son état dans le fichier <b>pc/etat.json</b> du dépôt.</p>';
  const min=p.date?Math.round((Date.now()-p.date)/60000):null,eteint=min==null||min>10;
  return `<div class="ph"><h2>Ordinateur de production${p.machine?' : '+esc(p.machine):''}</h2>${eteint?'<span class="chip q-FAIL">Éteint ou hors ligne ?</span>':'<span class="chip q-PASS">En ligne</span>'}</div><p class="mu small">${min==null?'Jamais de signal.':'Dernier signal il y a '+pl(min,'minute','minutes')+'.'}</p><div class="tools">${p.outils.map(t=>`<span class="tool${t.ok?' ok':''}"><i></i>${esc(t.nom)}${t.detail?' <span class="mu">'+esc(t.detail)+'</span>':''}</span>`).join('')||'<span class="mu">Aucun outil signalé.</span>'}</div>`;
}
/* ---------- mes validations ---------- */
function vValidations(){
  const G=validations();
  const bloc=(titre,aide,items,fn)=>items.length?`<div class="panel sec"><div class="ph"><h2>${titre} <span class="mu">${items.length}</span></h2></div>${aide?`<p class="hint" style="margin-top:-.4rem">${aide}</p>`:''}<div class="rows">${items.map(fn).join('')}</div></div>`:'';
  let h=`<div class="hello"><p class="eyebrow">Ce qui a besoin de vous</p><h1>Mes validations</h1></div><p class="hint" style="margin:-.6rem 0 1rem">Le circuit est imposé : production, rapport du producteur, audit par un autre agent, contrôle qualité PASS, puis votre validation.</p>`;
  h+=bloc('Tâches prêtes à valider','Elles ont passé l’audit indépendant. Validez-les ou renvoyez-les en production.',G.valider,t=>{const a=auditCourant(t),p=prodCourante(t);return `<div class="rowi"><div class="tl" data-open="t:${esc(t.id)}" tabindex="0" style="cursor:pointer"><b>${esc(t.titre)}</b><small>${esc((DB.jeux.get(t.jeu)||{}).nom||'')}${p?' · produite par '+esc(agentNom(p.agent)):''}${a?' · auditée par '+esc(agentNom(a.agent)):''}${p&&p.pr?' · PR liée':''}</small></div><div class="btns" style="flex-wrap:nowrap"><button class="btn sm" type="button" data-act="val-ok" data-id="${esc(t.id)}">Valider</button><button class="btn sm ghost" type="button" data-act="val-non" data-id="${esc(t.id)}">Renvoyer</button></div></div>`});
  h+=bloc('Audits à confier','Le producteur a rendu un rapport PASS : un autre agent doit vérifier.',G.audit,t=>`<div class="rowi"><div class="tl" data-open="t:${esc(t.id)}" tabindex="0" style="cursor:pointer"><b>${esc(t.titre)}</b><small>${t.attente==='audit'?'Aucun auditeur disponible : rendez un agent disponible ou élargissez un périmètre':'Pas encore d’auditeur'}</small></div><button class="btn sm ghost" type="button" data-act="val-audit" data-id="${esc(t.id)}">Confier l’audit</button></div>`);
  h+=bloc('Rapports en échec et blocages','',G.rapports,m=>`<div class="rowi" data-open="m:${esc(m.id)}" tabindex="0">${av(agentNom(m.agent)||'?')}<div class="tl"><b>${esc(m.titre)}</b><small>${esc(agentNom(m.agent))} · ${esc(nomDe(MS,m.statut))}</small></div>${chipQ(m.resultat||'BLOCKED')}</div>`);
  h+=bloc('Questions des agents','',G.questions,m=>{const q=m.messages[m.messages.length-1];return `<div class="rowi" data-open="m:${esc(m.id)}" tabindex="0">${av(agentNom(m.agent)||'?')}<div class="tl"><b>${esc(m.titre)}</b><small>${esc(q.texte.slice(0,160))}</small></div><span class="btn sm ghost">Répondre</span></div>`});
  h+=bloc('Preuves à vérifier','La pull request touche des fichiers hors du périmètre de l’agent, ou ne correspond pas à son compte GitHub.',G.preuves,m=>`<div class="rowi" data-open="m:${esc(m.id)}" tabindex="0"><div class="tl"><b>${esc(m.titre)}</b><small>${esc(m.preuves.verif.problemes.join(' · '))}</small></div>${ICO2.alerte}</div>`);
  h+=bloc('Sans agent compétent','Aucun agent disponible et autorisé n’a la compétence demandée : ajoutez-la à un agent, rendez-en un disponible, ou changez la compétence de la tâche.',G.attente,t=>`<div class="rowi" data-open="t:${esc(t.id)}" tabindex="0"><div class="tl"><b>${esc(t.titre)}</b><small>${esc(t.attente)}</small></div></div>`);
  if(!G.total)h+=`<div class="vide">${VIDE_SVG}<div><h2>Rien à décider pour l’instant</h2><p>Les tâches qui passent l’audit, les rapports en échec, les questions des agents et les pull requests à vérifier apparaîtront ici.</p></div></div>`;
  return h;
}
/* ---------- jeux ---------- */
function carteJeu(j){
  const ts=tachesDe(j.id),n=ts.length,f=ts.filter(t=>t.etape==='termine').length,p=PRI.find(x=>x.id===j.priorite);
  const tags=(j.priorite!=='normale'?`<span class="chip" style="--c:${col(p.c)}">${p.nom}</span>`:'')+(j.plateforme?`<span class="chip pl">${esc(j.plateforme)}</span>`:'')+(j.genre?`<span class="chip pl">${esc(j.genre)}</span>`:'');
  return `<article class="card" data-id="${esc(j.id)}" tabindex="0" style="--c:${col(j.couleur)}"><div class="ct"><span class="dot" style="margin-top:.35rem"></span><span>${esc(j.nom)}</span></div>${tags?`<div class="tags">${tags}</div>`:''}${n?`<div class="bar"><i style="width:${Math.round(f/n*100)}%"></i></div>`:''}<div class="cf">${j.echeance?`<span class="${j.echeance<today()&&j.etape!=='publie'?'late':''}">${ICO.cal}${fD(j.echeance)}</span>`:''}<span>${ICO.sub}${f}/${n}</span><span style="flex:1"></span>${j.demandeur?av(j.demandeur):''}</div></article>`;
}
function plateau(kind,etapes,items,carte,extra){
  return `<div class="board" data-kind="${kind}"${extra||''}>${etapes.map(e=>{const cs=items.filter(x=>x.etape===e.id).sort(byOrd);return `<div class="col" data-col="${e.id}" style="--c:${col(e.c)}"><h2 class="colh"><span class="dot"></span>${esc(e.nom)}<span class="n">${cs.length}</span></h2><div class="cards">${cs.map(carte).join('')}</div><form class="qadd" data-col="${e.id}"><input placeholder="+ Ajouter" aria-label="Ajouter dans ${esc(e.nom)}" autocomplete="off" maxlength="200"></form></div>`}).join('')}</div>`;
}
function vJeux(){
  return `<div class="ph"><h1>Jeux</h1><button class="btn" type="button" data-act="jeu-new">+ Nouvelle demande de jeu</button></div><p class="hint" style="margin:-.4rem 0 1rem">Faites glisser un jeu d’une étape à l’autre : les tâches prévues pour chaque étape sont ajoutées automatiquement. Touchez un jeu pour ouvrir sa page.</p>`+plateau('jeux',EJ,vivants('jeux'),carteJeu);
}
function carteTache(t,avecJeu){
  const p=PRI.find(x=>x.id===t.priorite),j=DB.jeux.get(t.jeu),n=t.sousTaches.length,ok=t.sousTaches.filter(s=>s.ok).length,m=vivant('missions',t.mission),resp=agentNom(t.responsable),dep=depsNonFinies(t);
  const tags=(avecJeu&&j?`<span class="chip" style="--c:${col(j.couleur)}">${esc(j.nom)}</span>`:'')+(t.section?`<span class="chip pl">${esc(t.section)}</span>`:'')+(t.priorite!=='normale'?`<span class="chip" style="--c:${col(p.c)}">${p.nom}</span>`:'')+chipQ(t.qualite.resultat)+(dep.length&&t.etape!=='termine'?`<span class="chip pl" title="Attend : ${esc(dep.map(x=>x.titre).join(', '))}">${ICO2.dep} attend ${dep.length}</span>`:'')+(t.attente&&t.attente!=='audit'&&!dep.length?`<span class="chip q-BLOCKED" title="${esc(t.attente)}">${ICO2.alerte} en attente</span>`:'');
  return `<article class="card${t.etape==='termine'?' done':''}" data-id="${esc(t.id)}" tabindex="0"><div class="ct">${t.etape==='termine'?ICO.ok:''}<span>${esc(t.titre)}</span></div>${tags?`<div class="tags">${tags}</div>`:''}${n?`<div class="bar"><i style="width:${Math.round(ok/n*100)}%"></i></div>`:''}<div class="cf">${t.echeance?`<span class="${t.echeance<today()&&t.etape!=='termine'?'late':''}">${ICO.cal}${fD(t.echeance)}</span>`:''}${n?`<span>${ICO.sub}${ok}/${n}</span>`:''}${m?`<span title="Mission">${m.verrou?ICO2.verrou:ICO.fus}${esc(nomDe(MS,m.statut))}</span>`:''}<span style="flex:1"></span>${resp?av(resp):''}</div></article>`;
}
/* ---------- tâches : colonnes, liste, calendrier, Gantt ---------- */
const MODES=[['colonnes','Colonnes'],['liste','Liste'],['calendrier','Calendrier'],['gantt','Gantt']];
const modeT=()=>MODES.some(x=>x[0]===PREF.mode)?PREF.mode:'colonnes';
const segModes=()=>`<div class="seg" role="group" aria-label="Affichage" style="flex:0 1 auto">${MODES.map(([k,n])=>`<label><input type="radio" name="mode-t" value="${k}"${modeT()===k?' checked':''}><span>${n}</span></label>`).join('')}</div>`;
function vueTaches(ts,jid){
  const m=modeT(),ext=jid?` data-jeu="${esc(jid)}"`:'';
  if(m==='liste')return listeTaches(ts,!jid);
  if(m==='calendrier')return calendrier(ts,jid);
  if(m==='gantt')return gantt(ts,jid);
  return plateau('taches',ET,ts,t=>carteTache(t,!jid),ext);
}
const cleTri={titre:t=>t.titre.toLowerCase(),jeu:t=>((DB.jeux.get(t.jeu)||{}).nom||'').toLowerCase(),section:t=>t.section.toLowerCase(),etape:t=>ET.findIndex(e=>e.id===t.etape),priorite:t=>-PRI.findIndex(p=>p.id===t.priorite),agent:t=>agentNom(t.responsable).toLowerCase(),echeance:t=>t.echeance||'9999',qualite:t=>t.qualite.resultat};
function listeTaches(ts,avecJeu){
  const k=cleTri[TRI.k]?TRI.k:'etape',f=cleTri[k];
  const L=[...ts].sort((a,b)=>{const x=f(a),y=f(b);return(x<y?-1:x>y?1:0)*TRI.d||byOrd(a,b)});
  for(const id of [...SEL])if(!ts.some(t=>t.id===id))SEL.delete(id);
  const th=(key,n)=>`<th><button class="tri" type="button" data-tri="${key}">${n}${TRI.k===key?(TRI.d>0?' ↑':' ↓'):''}</button></th>`;
  const sel=SEL.size;
  let h=sel?`<div class="bulk" role="region" aria-label="Actions groupées"><b>${pl(sel,'tâche sélectionnée','tâches sélectionnées')}</b><select id="b-etape" aria-label="Changer l’étape"><option value="">Étape…</option>${ET.map(e=>`<option value="${e.id}">${e.nom}</option>`).join('')}</select><select id="b-pri" aria-label="Changer la priorité"><option value="">Priorité…</option>${PRI.map(p=>`<option value="${p.id}">${p.nom}</option>`).join('')}</select><input type="date" id="b-ech" aria-label="Changer l’échéance" title="Échéance"><button class="btn sm ghost" type="button" data-act="b-auto">Attribuer</button><button class="btn sm ghost danger" type="button" data-act="b-del">Supprimer</button><button class="btn sm line" type="button" data-act="b-aucun">Tout désélectionner</button></div>`:'';
  h+=`<div class="panel" style="padding:.4rem"><div class="scroll"><table class="tl-t"><thead><tr><th><input type="checkbox" data-selall aria-label="Tout sélectionner"${sel&&sel===ts.length?' checked':''}></th>${th('titre','Tâche')}${avecJeu?th('jeu','Jeu'):''}${th('section','Section')}${th('etape','Étape')}${th('priorite','Priorité')}${th('agent','Agent')}${th('echeance','Échéance')}${th('qualite','QA')}</tr></thead><tbody>${L.map(t=>{const dep=depsNonFinies(t);return `<tr data-id="${esc(t.id)}" class="${t.etape==='termine'?'done':''}${SEL.has(t.id)?' sel':''}"><td><input type="checkbox" data-sel="${esc(t.id)}" aria-label="Sélectionner « ${esc(t.titre)} »"${SEL.has(t.id)?' checked':''}></td><td class="nm">${esc(t.titre)}${dep.length&&t.etape!=='termine'?` <span class="mu" title="Attend : ${esc(dep.map(x=>x.titre).join(', '))}">${ICO2.dep}</span>`:''}${t.attente&&t.attente!=='audit'&&!dep.length?` <span class="late" title="${esc(t.attente)}">${ICO2.alerte}</span>`:''}</td>${avecJeu?`<td>${esc((DB.jeux.get(t.jeu)||{}).nom||'')}</td>`:''}<td>${esc(t.section)}</td><td>${chipDe(ET,t.etape)}</td><td>${t.priorite==='normale'?'<span class="mu">Normale</span>':chipDe(PRI,t.priorite)}</td><td>${t.responsable?esc(agentNom(t.responsable)):''}</td><td class="${t.echeance&&t.echeance<today()&&t.etape!=='termine'?'late':''}">${fD(t.echeance)}</td><td>${chipQ(t.qualite.resultat)}</td></tr>`}).join('')||`<tr><td colspan="9" class="mu">Aucune tâche.</td></tr>`}</tbody></table></div></div>`;
  return h;
}
function calendrier(ts,jid){
  const y=CALM.getFullYear(),m=CALM.getMonth(),off=(new Date(y,m,1).getDay()+6)%7,jours=[];
  for(let i=0;i<42;i++)jours.push(new Date(y,m,1-off+i));
  let n=42;while(n>28&&jours[n-7].getMonth()!==m)n-=7;
  const par={};const add=(k,x)=>(par[k]=par[k]||[]).push(x);
  ts.forEach(t=>{if(t.echeance)add(t.echeance,{k:'t',t})});
  (jid?[vivant('jeux',jid)].filter(Boolean):vivants('jeux')).forEach(j=>{j.jalons.forEach(x=>{if(x.date)add(x.date,{k:'j',j,x})});if(j.echeance)add(j.echeance,{k:'g',j})});
  const a=today(),sans=ts.filter(t=>!t.echeance&&t.etape!=='termine').length;
  return `<div class="calh"><h2 id="cT">${esc(CALM.toLocaleDateString('fr-FR',{month:'long',year:'numeric'}))}</h2><button class="btn sm ghost icon" type="button" data-act="cal-prec" aria-label="Mois précédent">‹</button><button class="btn sm ghost" type="button" data-act="cal-auj">Aujourd’hui</button><button class="btn sm ghost icon" type="button" data-act="cal-suiv" aria-label="Mois suivant">›</button></div>
  <div class="cal">${['lun.','mar.','mer.','jeu.','ven.','sam.','dim.'].map(d=>`<div class="wd">${d}</div>`).join('')}${jours.slice(0,n).map(d=>{const k=dstr(d);return `<div class="day${d.getMonth()!==m?' hors':''}${k===a?' auj':''}" data-jour="${k}"><span class="dn">${d.getDate()}</span>${(par[k]||[]).map(x=>x.k==='t'?`<button type="button" class="ev${x.t.etape==='termine'?' done':''}${x.t.echeance<a&&x.t.etape!=='termine'?' late':''}" data-open="t:${esc(x.t.id)}" style="--c:${col((byId(ET,x.t.etape)||ET[0]).c)}" title="${esc(x.t.titre)}">${esc(x.t.titre)}</button>`:x.k==='j'?`<span class="ev jal" style="--c:${col(x.j.couleur)}" title="Jalon : ${esc(x.x.nom)}">◆ ${esc(x.x.nom)}</span>`:`<span class="ev jal" style="--c:${col(x.j.couleur)}" title="Date souhaitée du jeu">★ ${esc(x.j.nom)}</span>`).join('')}</div>`}).join('')}</div>
  <p class="hint">${sans?pl(sans,'tâche en cours n’a','tâches en cours n’ont')+' pas d’échéance. ':''}Touchez un jour pour créer une tâche à cette date. ◆ = jalon, ★ = date souhaitée d’un jeu.</p>`;
}
function gantt(ts,jid){
  const D=ts.filter(t=>t.debut||t.echeance),sans=ts.length-D.length;
  if(!D.length)return `<div class="panel"><p class="empty">Aucune tâche datée. Ouvrez une tâche et donnez-lui une date de début et une échéance pour la voir sur le Gantt.</p></div>`;
  const deb=t=>t.debut||t.echeance,fin=t=>t.echeance&&t.echeance>=deb(t)?t.echeance:deb(t);
  let s=D.map(deb).sort()[0],e=D.map(fin).sort().pop();const a=today();if(a<s)s=a;if(a>e)e=a;
  const sd=pD(s);sd.setDate(sd.getDate()-2);s=dstr(sd);const ed=pD(e);ed.setDate(ed.getDate()+3);e=dstr(ed);
  let jours=ecart(s,e)+1;if(jours<21){const x=pD(s);x.setDate(x.getDate()+20);e=dstr(x);jours=21}
  const pct=k=>ecart(s,k)/jours*100,W=Math.max(jours*26,560);
  const marques=[];for(let i=0;i<jours;i++){const d=pD(s);d.setDate(d.getDate()+i);if(d.getDay()===1||i===0)marques.push(`<span style="left:${i/jours*100}%">${d.toLocaleDateString('fr-FR',{day:'numeric',month:'short'})}</span>`)}
  const groupes=new Map();D.sort((x,y)=>deb(x)<deb(y)?-1:deb(x)>deb(y)?1:0).forEach(t=>{const g=jid?(t.section||'Sans section'):((DB.jeux.get(t.jeu)||{}).nom||'?');if(!groupes.has(g))groupes.set(g,[]);groupes.get(g).push(t)});
  const ligne=t=>{const dep=t.dependDe.map(id=>vivant('taches',id)).filter(Boolean),conf=dep.filter(d=>d.etape!=='termine'&&(d.echeance||d.debut)&&(d.echeance||d.debut)>=deb(t));const e0=byId(ET,t.etape)||ET[0];
    return `<div class="gr"><div class="gl" title="${esc(t.titre)}">${esc(t.titre)}${dep.length?` <span class="mu" title="Après : ${esc(dep.map(x=>x.titre).join(', '))}">${ICO2.dep}</span>`:''}</div><div class="gt"><button type="button" class="gb${t.etape==='termine'?' done':''}${conf.length?' conflit':''}" data-open="t:${esc(t.id)}" style="left:${pct(deb(t))}%;width:${Math.max(.6,(ecart(deb(t),fin(t))+1)/jours*100)}%;--c:${col(e0.c)}" title="${esc(t.titre)} · ${fD(deb(t))} → ${fD(fin(t))} · ${esc(e0.nom)}${conf.length?' · attention : commence avant la fin de '+esc(conf.map(x=>x.titre).join(', ')):''}"></button></div></div>`};
  const jal=jid?(vivant('jeux',jid)||{jalons:[]}).jalons.filter(x=>x.date&&x.date>=s&&x.date<=e):[];
  return `<div class="gantt"><div class="gin" style="min-width:calc(12rem + ${W}px)"><div class="gr ghd"><div class="gl"></div><div class="gt">${marques.join('')}</div></div><i class="today" style="left:calc(12rem + (100% - 12rem) * ${(pct(a)/100).toFixed(4)})"></i>${jal.length?`<div class="gr"><div class="gl mu">Jalons</div><div class="gt">${jal.map(x=>`<span class="gj" style="left:${pct(x.date)}%" title="${esc(x.nom)} · ${fD(x.date)}">◆</span>`).join('')}</div></div>`:''}${[...groupes].map(([g,l])=>`<div class="gg">${esc(g)}</div>${l.map(ligne).join('')}`).join('')}</div></div><p class="hint">${sans?pl(sans,'tâche sans date n’est','tâches sans dates ne sont')+' pas affichée'+(sans>1?'s':'')+'. ':''}Une barre entourée de rouge commence avant la fin d’une tâche dont elle dépend. Touchez une barre pour ouvrir la tâche.</p>`;
}
function vJeu(){
  const j=vivant('jeux',VID);if(!j)return vJeux();
  const ts=tachesDe(j.id),f=ts.filter(t=>t.etape==='termine').length;
  let h=`<a class="back" href="#jeux">← Jeux</a><div class="ph" style="--c:${col(j.couleur)}"><h1><span class="dot" style="width:1rem;height:1rem"></span>${esc(j.nom)}</h1><div class="btns"><select id="j-etape" aria-label="Étape du jeu" style="width:auto">${optsDe(EJ,j.etape)}</select><button class="btn sm ghost" type="button" data-act="jeu-modele">Modèle</button><button class="btn sm ghost" type="button" data-act="jeu-edit">Modifier</button></div></div>`;
  h+=`<p class="mu" style="margin:0">${[j.plateforme,j.genre,j.depot?'GitHub : '+j.depot:'',j.demandeur?'Demandé par '+j.demandeur:'',ts.length?f+'/'+ts.length+' tâches terminées':''].filter(Boolean).map(esc).join(' · ')}</p>`;
  if(j.description.trim())h+=`<p style="max-width:70ch">${esc(j.description)}</p>`;
  const O=[['taches','Tâches'],['gdd','Cahier des charges'],['route','Feuille de route'],['github','GitHub'],['hist','Historique']];
  h+=`<div class="tabs2" role="tablist">${O.map(([k,n])=>`<button type="button" role="tab" data-onglet="${k}" aria-selected="${ONGLET===k}">${n}</button>`).join('')}</div>`;
  if(ONGLET==='taches'){
    h+=`<div class="filters">${segModes()}<button class="btn sm ghost" type="button" data-act="tache-new">+ Tâche</button><button class="btn sm ghost" type="button" data-act="auto-jeu">Attribuer le backlog</button>${j.sections.length?`<select id="f-section" aria-label="Section"><option value="">Toutes les sections</option>${j.sections.map(s=>`<option${FT.section===s?' selected':''}>${esc(s)}</option>`).join('')}</select>`:''}</div>`;
    h+=vueTaches(ts.filter(t=>!FT.section||t.section===FT.section),j.id);
  }else if(ONGLET==='gdd'){
    h+=`<div class="grid2"><div class="panel"><div class="ph"><h2>Cahier des charges (GDD)</h2><div class="seg" role="group" aria-label="Mode"><label><input type="radio" name="gddv" value="ecrire"${GDDV==='ecrire'?' checked':''}><span>Écrire</span></label><label><input type="radio" name="gddv" value="voir"${GDDV==='voir'?' checked':''}><span>Aperçu</span></label></div></div>${GDDV==='ecrire'?`<textarea id="j-gdd" class="gdd" aria-label="Cahier des charges" placeholder="# Concept&#10;Le jeu en une phrase…&#10;&#10;## Gameplay&#10;- …">${esc(j.gdd)}</textarea><p class="hint">Titres avec #, listes avec -, gras avec **mot**. Enregistré automatiquement. Les agents reçoivent un extrait dans leurs consignes.</p>`:`<div class="md">${md(j.gdd)}</div>`}</div>
    <div class="panel"><div class="ph"><h2>Décisions validées</h2></div><form id="dec-form" class="btns" style="flex-wrap:nowrap;margin-bottom:.6rem"><input id="dec-in" placeholder="Ex. : vue à la troisième personne" aria-label="Nouvelle décision" maxlength="300"><button class="btn sm" type="submit">Ajouter</button></form>${j.decisions.length?`<div class="rows">${[...j.decisions].reverse().map(d=>`<div class="rowi"><div class="tl"><b style="white-space:normal">${esc(d.texte)}</b><small>${fD(d.date)}${d.par?' · '+esc(d.par):''}</small></div><button class="ib" type="button" data-act="dec-del" data-id="${esc(d.id)}" aria-label="Retirer la décision">${ICO.x}</button></div>`).join('')}</div>`:'<p class="empty">Aucune décision notée.</p>'}<p class="hint">Les agents doivent respecter ces décisions : elles sont incluses dans chaque mission.</p></div></div>`;
  }else if(ONGLET==='route'){
    const jl=[...j.jalons].sort((a,b)=>(a.date||'9')<(b.date||'9')?-1:1);
    h+=`<div class="grid2"><div class="panel"><div class="ph"><h2>Jalons et versions</h2><button class="btn sm ghost" type="button" data-act="jalon-new">+ Jalon</button></div>${jl.length?`<ol class="steps">${jl.map(x=>{const dep=x.depend&&byId(j.jalons,x.depend);return `<li><div class="rowi" style="padding-top:0" data-act="jalon-edit" data-id="${esc(x.id)}" tabindex="0"><div class="tl"><b style="white-space:normal${x.fait?';text-decoration:line-through':''}">${esc(x.nom)}</b><small>${x.date?fD(x.date):'Sans date'}${dep?' · après « '+esc(dep.nom)+' »':''}${!x.fait&&x.date&&x.date<today()?' · <span class="late">en retard</span>':''}</small></div>${x.fait?'<span class="chip q-PASS">Atteint</span>':''}</div></li>`}).join('')}</ol>`:'<p class="empty">Aucun jalon. Ex. : prototype, version alpha, bêta, sortie.</p>'}</div>
    <div class="panel"><div class="ph"><h2>Builds</h2><button class="btn sm ghost" type="button" data-act="build-new">+ Build</button></div>${j.builds.length?`<div class="rows">${[...j.builds].reverse().map(b=>`<div class="rowi" data-act="build-edit" data-id="${esc(b.id)}" tabindex="0"><div class="tl"><b>Version ${esc(b.version||'?')}</b><small>${fD(b.date)}${b.note?' · '+esc(b.note):''}</small></div>${chipQ(b.resultat)}</div>`).join('')}</div>`:'<p class="empty">Aucune build enregistrée.</p>'}</div></div>`;
  }else if(ONGLET==='github'){
    h+=j.depot?`<div class="panel"><div class="ph"><h2>Dépôt ${esc(j.depot)}</h2><div class="btns"><a class="btn sm ghost" href="https://github.com/${esc(j.depot)}" target="_blank" rel="noopener">Ouvrir sur GitHub</a><button class="btn sm ghost" type="button" data-act="gh-refresh">Actualiser</button></div></div><div id="gh-zone"><p class="busy">Lecture de GitHub…</p></div></div>`:`<div class="panel"><p>Aucun dépôt GitHub n’est relié à ce jeu.</p><button class="btn" type="button" data-act="jeu-edit">Relier un dépôt</button></div>`;
  }else{
    h+=`<div class="panel">${listeEvts(evenements().filter(e=>e.jeu===j.id).slice(0,200))}</div>`;
  }
  return h;
}
function vTaches(){
  const q=FT.q.toLowerCase(),ts=vivants('taches').filter(t=>vivant('jeux',t.jeu)&&(!FT.jeu||t.jeu===FT.jeu)&&(!FT.agent||t.responsable===FT.agent)&&(!FT.pri||t.priorite===FT.pri)&&(!q||(t.titre+' '+t.description+' '+t.section).toLowerCase().includes(q)));
  return `<div class="ph"><h1>Tâches</h1><div class="btns"><button class="btn sm ghost" type="button" data-act="auto-tout">Attribuer le backlog</button><button class="btn sm" type="button" data-act="tache-new">+ Tâche</button></div></div>
  <div class="filters">${segModes()}<input type="search" id="ft-q" placeholder="Filtrer" aria-label="Filtrer les tâches" value="${esc(FT.q)}"><select id="ft-jeu" aria-label="Jeu">${optsDe(jeuxTries(),FT.jeu,'Tous les jeux')}</select><select id="ft-agent" aria-label="Agent">${optsDe(agentsTries(),FT.agent,'Tous les agents')}</select><select id="ft-pri" aria-label="Priorité">${optsDe(PRI,FT.pri,'Toutes priorités')}</select></div>`+(vivants('jeux').length?vueTaches(ts,FT.jeu):'<div class="panel"><p class="empty">Créez d’abord un jeu : les tâches appartiennent toujours à un jeu.</p><button class="btn" type="button" data-act="jeu-new">Déposer une demande de jeu</button></div>');
}
function vMissions(){
  const G={actives:ACTIVES,a_faire:['a_faire','prete'],en_cours:['en_cours','pause'],rapport:['rapport'],bloquee:['bloquee'],finies:['validee','refusee']};
  const ms=vivants('missions').filter(m=>G[FM].includes(m.statut)).sort((a,b)=>b.maj-a.maj);
  const tabs=[['actives','Actives'],['a_faire','À lancer'],['en_cours','En cours'],['rapport','Rapports'],['bloquee','Bloquées'],['finies','Terminées']];
  return `<div class="ph"><h1>Missions</h1></div><p class="hint" style="margin:-.4rem 0 .6rem">Une mission est l’exécution d’une tâche par un agent : production, puis audit par un autre agent. Sans orchestrateur : copiez les consignes, collez-les dans Claude, Codex ou ChatGPT, puis collez son rapport ici.</p><div class="tabs2" role="tablist">${tabs.map(([k,n])=>{const c=vivants('missions').filter(m=>G[k].includes(m.statut)).length;return `<button type="button" role="tab" data-fm="${k}" aria-selected="${FM===k}">${n} <span class="mu">${c}</span></button>`}).join('')}</div>
  <div class="panel">${ms.length?`<div class="rows">${ms.map(m=>`<div class="rowi" data-open="m:${esc(m.id)}" tabindex="0">${av(agentNom(m.agent)||'?')}<div class="tl"><b>${m.verrou?ICO2.verrou+' ':''}${esc(m.titre)}</b><small>${esc(nomDe(MTYPES,m.type))} · ${esc((DB.jeux.get(m.jeu)||{}).nom||'')} · ${esc(agentNom(m.agent))}${m.tentative>1?' · tentative '+m.tentative:''} · ${fAt(m.maj)}</small></div>${m.priorite!=='normale'?chipDe(PRI,m.priorite):''}${chipQ(m.resultat)}${chipDe(MS,m.statut)}</div>`).join('')}</div>`:'<p class="empty">Aucune mission ici. Ouvrez une tâche et touchez « Confier à un agent ».</p>'}</div>`;
}
function vAgents(){
  const ag=agentsTries(),gd=DB.studio.gameDirector,act=activite();
  let h=`<div class="ph"><h1>Agents</h1><div class="btns">${ag.length?'':'<button class="btn ghost" type="button" data-act="agents-def">Créer les agents proposés</button>'}<button class="btn" type="button" data-act="agent-new">+ Agent</button></div></div>`;
  if(ag.length)h+=`<div class="panel"><div class="ph"><h2>Activité en direct</h2></div><div class="scroll"><table class="tl-t"><thead><tr><th>Agent</th><th>Rôle</th><th>Moteur</th><th>Projet</th><th>Mission</th><th>État</th><th>Dernière activité</th></tr></thead><tbody>${act.map(x=>`<tr data-open="${x.m?'m:'+esc(x.m.id):'a:'+esc(x.a.id)}" tabindex="0"><td class="nm">${esc(x.a.nom)}</td><td>${esc(x.a.role)}</td><td>${esc(nomDe(TYPES,x.a.type))}</td><td>${esc((x.j||{}).nom||'')}</td><td>${x.m?esc(x.m.titre)+(x.n>1?' <span class="mu">+'+(x.n-1)+'</span>':''):'<span class="mu">—</span>'}</td><td><span class="chip${x.m?'':' pl'}">${esc(x.etat)}</span>${x.err?' <span class="chip q-FAIL" title="Exécutions en erreur sur 7 jours">'+x.err+' erreur'+(x.err>1?'s':'')+'</span>':''}</td><td class="mu">${x.der?fAt(x.der):'—'}</td></tr>`).join('')}</tbody></table></div></div>`;
  h+=`<div class="panel sec"><div class="ph"><h2>Moteurs et quotas</h2></div><p class="hint" style="margin-top:-.4rem">Plusieurs agents (rôles) peuvent utiliser le même moteur : son quota est partagé. Quand un quota est épuisé, aucun de ses agents ne reçoit de mission.</p><div class="rows">${MOTEURS.map(mo=>{const q=DB.studio.quotas[mo.id],ep=q.jusqua&&q.jusqua>=today(),n=ag.filter(a=>a.type===mo.id).length;return `<div class="rowi"><div class="tl"><b>${mo.nom}</b><small>${pl(n,'agent','agents')}${q.note?' · '+esc(q.note):''}</small></div>${ep?`<span class="chip q-FAIL">Épuisé jusqu’au ${fD(q.jusqua)}</span>`:'<span class="chip" style="--c:#2E9B6A">Disponible</span>'}<button class="btn sm ghost" type="button" data-act="quota" data-id="${mo.id}">Modifier</button></div>`}).join('')}</div></div>`;
  h+=`<p class="hint sec">Chaque agent est un rôle logique avec son périmètre : jeux, dossiers et actions autorisés. L’attribution automatique exige la compétence demandée ; l’audit est toujours fait par un autre agent que le producteur.</p>`;
  h+=ag.length?`<div class="gcards">${ag.map(a=>{const ms=vivants('missions').filter(m=>m.agent===a.id),ok=ms.filter(m=>m.resultat==='PASS').length,ko=ms.filter(m=>m.resultat==='FAIL').length;return `<button class="gc acard" type="button" data-open="a:${esc(a.id)}" style="--c:${hc(a.nom)}"><div class="top">${av(a.nom,'lg')}<div><h3>${esc(a.nom)}${a.id===gd?' <span class="chip">Game Director</span>':''}</h3><span class="mu small">${esc(nomDe(TYPES,a.type))}${a.role?' · '+esc(a.role):''}${a.compteGithub?' · @'+esc(a.compteGithub):''}</span></div></div><div class="tags" style="display:flex;flex-wrap:wrap;gap:.3rem">${dispo(a)?'<span class="chip" style="--c:#2E9B6A">Disponible</span>':`<span class="chip pl">${quotaMoteur(a)?'Quota du moteur épuisé':a.quotaJusqua&&a.quotaJusqua>=today()?'Indisponible jusqu’au '+fD(a.quotaJusqua):'Indisponible'}</span>`}${a.competences.slice(0,4).map(c=>`<span class="chip pl">${esc(c)}</span>`).join('')}</div><span class="small mu">${pl(charge(a.id),'mission','missions')} en cours · ${ok} PASS · ${ko} FAIL · ${a.perimetre.jeux.includes('*')?'tous les jeux':pl(a.perimetre.jeux.length,'jeu autorisé','jeux autorisés')}</span></button>`}).join('')}</div>`:'<div class="panel"><p class="empty">Aucun agent. « Créer les agents proposés » ajoute Game Director, Claude, Codex et ChatGPT avec des réglages de départ que vous pourrez modifier.</p></div>';
  return h;
}
/* ---------- bibliothèque ---------- */
function vBiblio(){
  const q=FB.q.toLowerCase(),L=vivants('assets').filter(a=>(!FB.cat||a.categorie===FB.cat)&&(!FB.statut||a.statut===FB.statut)&&(!FB.jeu||a.projets.includes(FB.jeu))&&(!q||(a.nom+' '+a.tags.join(' ')+' '+a.description+' '+a.version).toLowerCase().includes(q))).sort((a,b)=>a.categorie.localeCompare(b.categorie,'fr')||a.nom.localeCompare(b.nom,'fr'));
  return `<div class="ph"><h1>Bibliothèque</h1><button class="btn" type="button" data-act="asset-new">+ Asset</button></div><p class="hint" style="margin:-.4rem 0 1rem">Les éléments validés et réutilisables par tous les jeux : personnages, animations, véhicules, composants Unity… Chaque fiche garde sa version, sa licence, ses limites techniques et les projets qui l’utilisent.</p>
  <div class="filters"><input type="search" id="fb-q" placeholder="Rechercher un asset" aria-label="Rechercher un asset" value="${esc(FB.q)}"><select id="fb-cat" aria-label="Catégorie">${optsTxt(CATS,FB.cat,'Toutes catégories')}</select><select id="fb-statut" aria-label="Statut">${optsDe(AST,FB.statut,'Tous statuts')}</select><select id="fb-jeu" aria-label="Projet">${optsDe(jeuxTries(),FB.jeu,'Tous les projets')}</select></div>
  ${L.length?`<div class="acards">${L.map(a=>`<button class="ac" type="button" data-open="s:${esc(a.id)}"><span class="vign" ${a.media?`data-media="${esc(a.media)}"`:''}><span>${esc(ini(a.categorie))}</span></span><span class="ab"><b>${esc(a.nom)}</b><span class="tags" style="display:flex;flex-wrap:wrap;gap:.3rem"><span class="chip pl">${esc(a.categorie)}</span>${a.version?`<span class="chip pl">v${esc(a.version)}</span>`:''}${chipDe(AST,a.statut)}${chipQ(a.test.resultat)}</span><small class="mu">${[a.triangles?a.triangles.toLocaleString('fr-FR')+' triangles':'',a.lods,a.unity?'Unity '+a.unity:'',a.projets.length?pl(a.projets.length,'projet','projets'):''].filter(Boolean).map(esc).join(' · ')}</small></span></button>`).join('')}</div>`:`<div class="panel"><p class="empty">${vivants('assets').length?'Aucun asset ne correspond.':'La bibliothèque est vide. Ajoutez un asset, ou depuis une tâche terminée, touchez « Ajouter à la bibliothèque ».'}</p></div>`}`;
}
async function chargerVignettes(){for(const el of $$('.vign[data-media]')){const p=el.dataset.media;try{const u=await lireMedia(p);if(u&&el.isConnected&&el.dataset.media===p){el.style.backgroundImage='url("'+u+'")';el.classList.add('img')}}catch(e){}}}
/* ---------- historique ---------- */
function evenements(){
  const L=[];
  for(const j of vivants('jeux'))j.fil.forEach(f=>L.push({date:f.date,qui:f.qui,texte:f.texte,type:f.type==='c'?'c':'a',jeu:j.id,open:'j:'+j.id,titre:j.nom}));
  for(const t of vivants('taches'))t.fil.forEach(f=>L.push({date:f.date,qui:f.qui,texte:f.texte,type:f.type==='c'?'c':'a',jeu:t.jeu,open:'t:'+t.id,titre:t.titre}));
  for(const a of vivants('agents'))a.fil.forEach(f=>L.push({date:f.date,qui:f.qui,texte:f.texte,type:'a',jeu:'',open:'a:'+a.id,titre:a.nom}));
  for(const s of vivants('assets'))s.fil.forEach(f=>L.push({date:f.date,qui:f.qui,texte:f.texte,type:'a',jeu:'',open:'s:'+s.id,titre:s.nom}));
  for(const m of vivants('missions'))m.messages.forEach(x=>L.push({date:x.date,qui:x.de==='moi'?(x.qui||monNom()):agentNom(x.de)||x.de,texte:(x.type==='rapport'?'Rapport'+(x.resultat?' '+x.resultat:'')+' : ':x.type==='question'?'Question : ':x.type==='instruction'?'Instruction : ':x.type==='reponse'?'Réponse : ':'')+x.texte.slice(0,300)+(x.run?' [exécution '+x.run+']':''),type:x.type==='a'?'a':'m',jeu:m.jeu,open:'m:'+m.id,titre:m.titre}));
  return L.sort((a,b)=>b.date-a.date);
}
const listeEvts=L=>L.length?`<ol class="tline">${L.map(e=>`<li data-open="${e.open}" tabindex="0"><time>${fAt(e.date)}</time><div><b>${esc(e.titre)}</b> · ${esc(e.texte)}${e.qui?` <span class="mu">— ${esc(e.qui)}</span>`:''}</div></li>`).join('')}</ol>`:'<p class="empty">Aucun événement.</p>';
function vHistorique(){
  const q=FH.q.toLowerCase(),L=evenements().filter(e=>(!FH.jeu||e.jeu===FH.jeu)&&(!FH.type||e.type===FH.type)&&(!q||(e.titre+' '+e.texte+' '+e.qui).toLowerCase().includes(q)));
  return `<div class="ph"><h1>Historique</h1></div><p class="hint" style="margin:-.4rem 0 1rem">Toutes les actions, de vous et des agents, avec leur date et leur identifiant d’exécution. Chaque modification est aussi gardée dans l’historique du dépôt GitHub.</p><div class="filters"><input type="search" id="fh-q" placeholder="Rechercher" aria-label="Rechercher dans l’historique" value="${esc(FH.q)}"><select id="fh-jeu" aria-label="Jeu">${optsDe(jeuxTries(),FH.jeu,'Tous les jeux')}</select><select id="fh-type" aria-label="Type">${optsDe([{id:'a',nom:'Actions'},{id:'c',nom:'Commentaires'},{id:'m',nom:'Messages des missions'}],FH.type,'Tout')}</select></div><div class="panel">${listeEvts(L.slice(0,300))}${L.length>300?'<p class="hint">Les 300 plus récents sont affichés.</p>':''}</div>`;
}
/* ---------- réglages ---------- */
function vReglages(){
  const g=CFG&&!CFG.local,ui=window.UI?UI.get():{theme:'auto',size:'n'},gd=DB.studio.gameDirector,corb=COLS.reduce((n,c)=>n+[...DB[c].values()].filter(x=>x.supprime).length,0);
  return `<div class="ph"><h1>Réglages</h1></div><div class="grid2">
  <div class="panel"><div class="ph"><h2>GitHub</h2></div>${g?`<dl class="kv"><dt>Dépôt des données</dt><dd>${esc(CFG.owner+'/'+CFG.repo)}</dd><dt>État</dt><dd><span data-sync class="syncst"></span></dd></dl><div class="btns" style="margin-top:.9rem"><button class="btn sm" type="button" data-act="sync">Synchroniser maintenant</button><button class="btn sm ghost" type="button" data-act="cle">Changer la clé</button><button class="btn sm ghost" type="button" data-act="appareil">Ajouter un appareil</button></div><p class="hint">Quand le même élément est modifié à deux endroits (vous, un agent), chaque changement est gardé champ par champ ; si le même champ a changé des deux côtés, la modification la plus récente gagne.</p>`:`<p>Vos données sont seulement sur cet appareil. Reliez GitHub pour les retrouver sur votre téléphone et les rendre lisibles par les agents.</p><button class="btn" type="button" data-act="relier">Relier GitHub</button>`}</div>
  <div class="panel"><div class="ph"><h2>Studio</h2></div><div class="frow"><label for="r-nom">Votre prénom (signe vos actions et validations)</label><input id="r-nom" value="${esc(PREF.nom||'')}" maxlength="40" autocomplete="off"></div><div class="frow" style="margin-top:.8rem"><label for="r-gd">Game Director (coordination, audits)</label><select id="r-gd">${optsDe(agentsTries(),gd,'Aucun')}</select></div><label class="chk" style="margin-top:.6rem"><input type="checkbox" id="r-audit"${DB.studio.autoAudit?' checked':''}>Confier l’audit automatiquement après un rapport PASS</label><label class="chk"><input type="checkbox" id="r-auto"${DB.studio.autoTaches!==false?' checked':''}>Créer les tâches prévues quand un jeu change d’étape</label><button class="btn sm ghost" type="button" data-act="cl-edit" style="margin-top:.4rem">Modifier les tâches de chaque étape</button></div>
  <div class="panel"><div class="ph"><h2>Modèles de projet</h2><button class="btn sm ghost" type="button" data-act="modele-new">+ Modèle</button></div>${DB.studio.modeles.length?`<div class="rows">${DB.studio.modeles.map(m=>`<div class="rowi" data-act="modele-edit" data-id="${esc(m.id)}" tabindex="0"><div class="tl"><b>${esc(m.nom)}</b><small>${pl(m.sections.length,'section','sections')} · ${pl(m.taches.length,'tâche','tâches')}</small></div><span class="btn sm ghost">Modifier</span></div>`).join('')}</div>`:'<p class="empty">Aucun modèle.</p>'}<p class="hint">Un modèle crée d’un coup les sections et les tâches d’un nouveau jeu, avec leurs dépendances. Depuis la page d’un jeu, « Modèle » permet aussi d’enregistrer ce jeu comme modèle.</p></div>
  <div class="panel"><div class="ph"><h2>Ordinateur de production</h2></div>${blocPc()}</div>
  <div class="panel"><div class="ph"><h2>Corbeille</h2></div><p class="m0">${corb?pl(corb,'élément supprimé','éléments supprimés')+'. Ils sont gardés 30 jours puis effacés.':'La corbeille est vide.'}</p>${corb?'<button class="btn sm ghost" type="button" data-act="corbeille" style="margin-top:.6rem">Ouvrir la corbeille</button>':''}</div>
  <div class="panel"><div class="ph"><h2>Sauvegarde</h2></div><div class="btns"><button class="btn sm ghost" type="button" data-act="export">Télécharger une sauvegarde</button><label class="btn sm ghost" for="r-import">Restaurer une sauvegarde</label><input type="file" id="r-import" accept="application/json,.json" class="vh"></div><p class="hint">La restauration ajoute les éléments de la sauvegarde qui manquent ou sont plus récents ; rien n’est effacé. L’historique du dépôt GitHub garde aussi toutes les versions.</p></div>
  <div class="panel"><div class="ph"><h2>Apparence</h2></div><div class="seg" role="group" aria-label="Thème">${[['auto','Automatique'],['light','Clair'],['dark','Sombre']].map(([k,n])=>`<label><input type="radio" name="r-theme" value="${k}"${ui.theme===k?' checked':''}><span>${n}</span></label>`).join('')}</div><div class="seg" role="group" aria-label="Taille du texte" style="margin-top:.6rem">${[['n','Texte normal'],['l','Grand'],['xl','Très grand']].map(([k,n])=>`<label><input type="radio" name="r-size" value="${k}"${ui.size===k?' checked':''}><span>${n}</span></label>`).join('')}</div></div>
  <div class="panel"><div class="ph"><h2>Sécurité</h2></div><div class="btns"><button class="btn sm ghost" type="button" data-act="mdp">Changer le mot de passe</button><button class="btn sm ghost" type="button" data-act="lock">Verrouiller</button></div><p class="hint">Le mot de passe chiffre la clé GitHub et la copie des données gardée sur cet appareil. Vos applis Mes comptes, Mes mots de passe et Demandes de jeux partagent la même adresse (shogunric.github.io) : ce chiffrement empêche l’une de lire les données de l’autre.</p><button class="btn sm ghost danger" type="button" data-act="oublier" style="margin-top:.4rem">Oublier cet appareil</button></div>
  <div class="panel"><div class="ph"><h2>À propos</h2></div><p class="m0">Demandes de jeux, version ${APPV}. Protocole des agents v${PROTO_V} (fichier LISEZMOI-AGENTS.md du dépôt des données).</p></div></div>`;
}
