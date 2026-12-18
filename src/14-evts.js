/* ================= événements ================= */
function ouvrir(code){
  const i=code.indexOf(':'),k=code.slice(0,i),id=code.slice(i+1);
  if(k==='t'&&vivant('taches',id)){fermerModal();ouvrirTiroir('t',id)}
  else if(k==='m'&&vivant('missions',id)){fermerModal();ouvrirTiroir('m',id)}
  else if(k==='j'&&vivant('jeux',id)){fermerModal();fermerTiroir();location.hash='jeu-'+id}
  else if(k==='a'&&vivant('agents',id)){fermerModal();editerAgent(DB.agents.get(id),false)}
  else if(k==='s'&&vivant('assets',id)){fermerModal();editerAsset(DB.assets.get(id))}
}
document.addEventListener('click',async e=>{
  const t=e.target;
  if(t===$('#modal')){fermerModal();return}
  if(t===$('#more')){$('#more').hidden=true;return}
  if(t.matches('[data-sel],[data-selall]'))return;
  const go=t.closest('[data-go]');if(go&&!justeGlisse){location.hash=go.dataset.go;return}
  const ac=t.closest('[data-act]');
  if(ac){await action(ac.dataset.act,ac,e);return}
  const tr=t.closest('[data-tri]');if(tr){const k=tr.dataset.tri;TRI=TRI.k===k?{k,d:-TRI.d}:{k,d:1};rendre(true);return}
  const on=t.closest('[data-onglet]');if(on){ONGLET=on.dataset.onglet;PREF.onglet=ONGLET;sauverPref();SEL.clear();rendre(true);return}
  const fm=t.closest('[data-fm]');if(fm){FM=fm.dataset.fm;rendre(true);return}
  const op=t.closest('[data-open]');if(op&&!justeGlisse){ouvrir(op.dataset.open);return}
  if(justeGlisse)return;
  const card=t.closest('.board .card');if(card){const k=card.closest('.board').dataset.kind;if(k==='jeux')location.hash='jeu-'+card.dataset.id;else ouvrirTiroir('t',card.dataset.id);return}
  const row=t.closest('table.tl-t tr[data-id]');if(row){ouvrirTiroir('t',row.dataset.id);return}
  const jour=t.closest('.day[data-jour]');if(jour&&page().contains(jour)){nouvelleTache({echeance:jour.dataset.jour,jeu:VUE==='jeu'?VID:FT.jeu});return}
});
function selection(){return [...SEL].map(id=>vivant('taches',id)).filter(Boolean)}
async function action(a,el,e){
  const j=vivant('jeux',VID),tir=objTir();
  switch(a){
    case 'm-close':fermerModal();break;
    case 'm-ok':modalOk();break;
    case 'tir-close':fermerTiroir();break;
    case 'plus':$('#more').hidden=false;break;
    case 'lock':verrouiller();break;
    case 'recherche':$('#more').hidden=true;recherche();break;
    case 'sync':if(CFG&&!CFG.local)sync(true);else toast('Reliez d’abord GitHub dans Réglages.');break;
    case 'nouveau':modal('Nouveau',`<div class="btns" style="display:grid;gap:.6rem"><button class="btn wide" type="button" data-act="jeu-new">Nouvelle demande de jeu</button><button class="btn wide ghost" type="button" data-act="tache-new">Nouvelle tâche</button><button class="btn wide ghost" type="button" data-act="asset-new">Nouvel asset</button><button class="btn wide ghost" type="button" data-act="agent-new">Nouvel agent</button></div>`);break;
    case 'jeu-new':fermerModal();nouveauJeu();break;
    case 'jeu-edit':if(j)modifierJeu(j);break;
    case 'jeu-modele':if(j)modeleJeu(j);break;
    case 'mj-appliquer':if(j){const mo=DB.studio.modeles.find(m=>m.id===val('mj-m'));if(!mo)break;fermerModal();const av0=clone(j),c=appliquerModele(j,mo);rendre(true);toast('Modèle appliqué · '+pl(c.length,'tâche créée','tâches créées'),()=>{c.forEach(id=>purger('taches',id));restaurer('jeux',av0);rendre(true)})}break;
    case 'mj-enregistrer':if(j){const nom=val('mj-nom')||'Modèle '+j.nom;fermerModal();const m=modeleDepuisJeu(j,nom);rendre(true);toast('Modèle « '+m.nom+' » enregistré ('+pl(m.taches.length,'tâche','tâches')+')')}break;
    case 'jeu-del':if(j){fermerModal();const av0=clone(j),ts=tachesDe(j.id).map(clone),ms=vivants('missions').filter(m=>m.jeu===j.id).map(clone);ts.forEach(t=>retirer('taches',t.id));ms.forEach(m=>retirer('missions',m.id));retirer('jeux',j.id);location.hash='jeux';toast('« '+av0.nom+' » mis à la corbeille avec '+pl(ts.length,'tâche','tâches'),()=>{restaurer('jeux',av0);ts.forEach(t=>restaurer('taches',t));ms.forEach(m=>restaurer('missions',m));rendre(true)})}break;
    case 'tache-new':fermerModal();nouvelleTache();break;
    case 'agent-new':fermerModal();editerAgent(null,true);break;
    case 'agents-def':agentsProposes();break;
    case 'agent-del':{const ag=DB.agents.get(el.dataset.id);if(!ag)break;fermerModal();const av0=clone(ag),st0=clone(DB.studio);retirer('agents',ag.id);if(DB.studio.gameDirector===ag.id){DB.studio.gameDirector='';marquer('studio')}rendre(true);toast('Agent mis à la corbeille',()=>{restaurer('agents',av0);DB.studio=nStudio(st0);marquer('studio');rendre(true)});break}
    case 'quota':editerQuota(el.dataset.id);break;
    case 'q-vider':{const d=$('#q-d');if(d)d.value='';break}
    case 'auto-tout':attributionAuto(vivants('taches').filter(t=>t.etape==='backlog'&&vivant('jeux',t.jeu)&&(!FT.jeu||t.jeu===FT.jeu)));break;
    case 'auto-jeu':if(j)attributionAuto(tachesDe(j.id).filter(t=>t.etape==='backlog'));break;
    case 'dec-del':if(j){const av0=clone(j);j.decisions=j.decisions.filter(d=>d.id!==el.dataset.id);noter(j,'Décision retirée');marquer('jeux',j.id);rendre(true);toast('Décision retirée',()=>{restaurer('jeux',av0);rendre(true)})}break;
    case 'jalon-new':if(j)editerJalon(j);break;
    case 'jalon-edit':if(j)editerJalon(j,byId(j.jalons,el.dataset.id));break;
    case 'jalon-del':if(j){fermerModal();const av0=clone(j);j.jalons=j.jalons.filter(x=>x.id!==el.dataset.id);j.jalons.forEach(x=>{if(x.depend===el.dataset.id)x.depend=''});marquer('jeux',j.id);rendre(true);toast('Jalon supprimé',()=>{restaurer('jeux',av0);rendre(true)})}break;
    case 'build-new':if(j)editerBuild(j);break;
    case 'build-edit':if(j)editerBuild(j,byId(j.builds,el.dataset.id));break;
    case 'build-del':if(j){fermerModal();const av0=clone(j);j.builds=j.builds.filter(x=>x.id!==el.dataset.id);marquer('jeux',j.id);rendre(true);toast('Build supprimée',()=>{restaurer('jeux',av0);rendre(true)})}break;
    case 'gh-refresh':chargerGitHub(true);break;
    case 'cal-prec':CALM=new Date(CALM.getFullYear(),CALM.getMonth()-1,1);rendre(true);break;
    case 'cal-suiv':CALM=new Date(CALM.getFullYear(),CALM.getMonth()+1,1);rendre(true);break;
    case 'cal-auj':{const d=new Date();CALM=new Date(d.getFullYear(),d.getMonth(),1);rendre(true);break}
    /* validations */
    case 'val-ok':{const t=vivant('taches',el.dataset.id);if(t)validerAvecRecette(t);break}
    case 'scan-images':scannerImages();break;
    case 'gdd-import':{const j=vivant('jeux',VID);if(j)importerGdd(j);break}
    case 'val-non':{const t=vivant('taches',el.dataset.id);if(!t)break;modal('Renvoyer en production',`<p class="m0">« ${esc(t.titre)} » repartira en production et le producteur recevra votre remarque.</p><div class="frow"><label for="vn-txt">Ce qu’il faut reprendre</label><textarea id="vn-txt" rows="3"></textarea></div>`,()=>{const x=val('vn-txt');if(!x)return 'Expliquez ce qu’il faut reprendre.';renvoyerProduction(t,x)},'Renvoyer');break}
    case 'val-audit':{const t=vivant('taches',el.dataset.id);if(!t)break;const L=lot(),m=lancerAudit(t,'auto',L);if(m&&typeof m!=='string'){rendre(true);majTiroir(true);toast('Audit confié à '+agentNom(m.agent),()=>L.annuler())}else{rendre(true);majTiroir(true);toast(typeof m==='string'?m:'Aucun autre agent disponible et autorisé pour auditer cette tâche.')}break}
    /* fiche tâche */
    case 't-del':if(tir){const av0=clone(tir);fermerTiroir();retirer('taches',av0.id);rendre(true);toast('Tâche mise à la corbeille',()=>{restaurer('taches',av0);rendre(true)})}break;
    case 'st-del':if(tir){const sid=el.closest('li').dataset.sid;tir.sousTaches=tir.sousTaches.filter(s=>s.id!==sid);marquer('taches',tir.id);majTiroir(true);rendre()}break;
    case 'dep-del':if(tir){tir.dependDe=tir.dependDe.filter(x=>x!==el.dataset.id);noter(tir,'Dépendance retirée');marquer('taches',tir.id);majTiroir(true);rendre()}break;
    case 't-confier':if(tir){const r=attribuer(tir,val('t-agent'),'manuel','production');if(typeof r==='string')toast(r)}break;
    case 't-confier-audit':if(tir){const r=attribuer(tir,val('t-agent'),'manuel','audit');if(typeof r==='string')toast(r)}break;
    case 't-auto':if(tir){const ag=choisirAgent(tir,'production');if(depsNonFinies(tir).length)toast(peutAller(tir,'production'));else if(!ag)toast('Aucun agent disponible et autorisé avec la compétence « '+(tir.competence||'demandée')+' ».');else attribuer(tir,ag.id,'auto','production')}break;
    case 't-biblio':if(tir){const p=prodCourante(tir);editerAsset(null,{nom:tir.titre,projets:[tir.jeu],tache:tir.id,auteur:p?agentNom(p.agent):'',description:tir.description,statut:'valide',test:{resultat:tir.qualite.resultat,note:tir.qualite.note}})}break;
    /* fiche mission */
    case 'm-del':if(tir){const av0=clone(tir),t=vivant('taches',av0.tache),avT=t?clone(t):null;fermerTiroir();retirer('missions',av0.id);if(t&&t.mission===av0.id){t.mission='';marquer('taches',t.id)}rendre(true);toast('Mission mise à la corbeille',()=>{restaurer('missions',av0);if(avT)restaurer('taches',avT);rendre(true)})}break;
    case 'm-copier':if(tir){const txt=consignes(tir);try{await navigator.clipboard.writeText(txt);toast('Consignes copiées : collez-les dans '+(DB.agents.get(tir.agent)?nomDe(TYPES,DB.agents.get(tir.agent).type):'l’agent')+'.')}catch(x){const d=$('#drawer details');if(d){d.open=true;const r=document.createRange();r.selectNodeContents($('#m-cons'));const s=getSelection();s.removeAllRanges();s.addRange(r)}toast('Copie automatique refusée : le texte est sélectionné, copiez-le.')}}break;
    case 'mc-lancer':if(tir)commande(tir,'lancer');break;
    case 'mc-envoyee':if(tir)commande(tir,'envoyee');break;
    case 'mc-pause':if(tir)commande(tir,'pause');break;
    case 'mc-reprendre':if(tir)commande(tir,'reprendre');break;
    case 'mc-annuler':if(tir)commande(tir,'annuler');break;
    case 'm-deverrou':if(tir)commande(tir,'deverrouiller');break;
    case 'mc-corriger':if(tir){const x=val('m-corr');if(!x){toast('Écrivez ce qu’il faut corriger.');break}commande(tir,'corriger',x)}break;
    case 'mc-audit':if(tir){const t=vivant('taches',tir.tache);if(!t)break;if(t.etape!=='audit'&&!peutAller(t,'audit')){t.etape='audit';marquer('taches',t.id)}const L=lot(),m=lancerAudit(t,'manuel',L);rendre(true);majTiroir(true);toast(m&&typeof m!=='string'?'Audit confié à '+agentNom(m.agent):typeof m==='string'?m:'Aucun autre agent disponible et autorisé pour auditer.',m&&typeof m!=='string'?()=>L.annuler():null)}break;
    case 'm-verif':if(tir)verifierPR(tir);break;
    case 'm-rapport':if(tir){const txt=val('r-txt');if(!txt){toast('Collez d’abord le rapport de l’agent.');break}let res=($('#drawer input[name=r-res]:checked')||{}).value;if(!res){const mm=/R[ÉE]SULTAT\s*:\s*(PASS|FAIL|BLOCKED)/i.exec(txt);res=mm&&mm[1].toUpperCase()}if(!res){toast('Choisissez le résultat : PASS, FAIL ou BLOCKED.');break}rapport(tir,txt,res)}break;
    /* liste : actions groupées */
    case 'b-aucun':SEL.clear();rendre(true);break;
    case 'b-auto':attributionAuto(selection().filter(t=>t.etape==='backlog'));break;
    case 'b-del':{const L=selection().map(clone);L.forEach(t=>retirer('taches',t.id));SEL.clear();rendre(true);toast(pl(L.length,'tâche mise','tâches mises')+' à la corbeille',()=>{L.forEach(t=>restaurer('taches',t));rendre(true)});break}
    /* bibliothèque */
    case 'asset-new':fermerModal();editerAsset(null);break;
    case 'asset-del':{const s=DB.assets.get(el.dataset.id);if(!s)break;fermerModal();const av0=clone(s);retirer('assets',s.id);rendre(true);toast('Asset mis à la corbeille',()=>{restaurer('assets',av0);rendre(true)});break}
    /* modèles */
    case 'modele-new':editerModele(null);break;
    case 'modele-edit':{const m=DB.studio.modeles.find(x=>x.id===el.dataset.id);if(m)editerModele(m);break}
    case 'modele-del':{fermerModal();const st0=clone(DB.studio);DB.studio.modeles=DB.studio.modeles.filter(x=>x.id!==el.dataset.id);marquer('studio');rendre(true);toast('Modèle supprimé',()=>{DB.studio=nStudio(st0);marquer('studio');rendre(true)});break}
    /* corbeille et réglages */
    case 'corbeille':corbeille();break;
    case 'cb-rest':{const o=DB[el.dataset.c].get(el.dataset.id);if(o){o.supprime=0;noter(o,'Restauré depuis la corbeille');marquer(el.dataset.c,o.id);rendre(true);corbeille();toast('Restauré')}break}
    case 'cb-purge':{purger(el.dataset.c,el.dataset.id);rendre(true);corbeille();toast('Supprimé définitivement');break}
    case 'relier':ecranGitHub(true);break;
    case 'cle':changerCle();break;
    case 'cle-jeux':changerCleJeux();break;
    case 'droits':verifierDroits();break;
    case 'appareil':ajouterAppareil();break;
    case 'mdp':changerMdp();break;
    case 'oublier':modal('Oublier cet appareil ?','<p>La clé GitHub et la copie locale des données seront effacées de cet appareil. Vos données restent dans le dépôt GitHub : vous pourrez les retrouver en ajoutant cet appareil à nouveau.</p>'+(META.dirty.size||META.del.size?'<p class="callout warn">Attention : des modifications n’ont pas encore été envoyées sur GitHub. Elles seront perdues.</p>':''),()=>{lsDel(LS_CFG);lsDel(LS_DATA);location.hash='';location.reload()},'Oublier cet appareil',true);break;
    case 'export':{const o={app:'demandes-jeux',version:APPV,date:new Date().toISOString(),studio:DB.studio};COLS.forEach(c=>o[c]=[...DB[c].values()]);const b=new Blob([JSON.stringify(o,null,2)],{type:'application/json'});const u=URL.createObjectURL(b);const l=document.createElement('a');l.href=u;l.download='demandes-jeux-sauvegarde-'+today()+'.json';document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);break}
    case 'cl-edit':editerChecklists();break;
    case 'g-creer':creerMdp();break;
    case 'g-connecter':connecter();break;
    case 'g-local':CFG.local=true;sauverCfg();ouvrirApp();break;
    case 'g-ouvrir':deverrouiller();break;
    case 'g-oubli':modal('Mot de passe oublié',`<p>Le mot de passe ne peut pas être récupéré. Mais vos données sont en sécurité dans votre dépôt GitHub.</p><p>Vous pouvez réinitialiser cet appareil : choisir un nouveau mot de passe, puis recoller une clé GitHub (ou rescanner un QR code depuis un autre appareil). La copie locale, chiffrée avec l’ancien mot de passe, sera effacée.</p>`,()=>{lsDel(LS_CFG);lsDel(LS_DATA);CFG=null;ecranBienvenue()},'Réinitialiser cet appareil',true);break;
    case 'g-rejoindre':rejoindre();break;
    case 'g-annuler-rej':history.replaceState(null,'',location.pathname);demarrage();break;
  }
}
document.addEventListener('submit',e=>{
  e.preventDefault();const f=e.target;
  if(f.classList.contains('qadd')){
    const inp=$('input',f),t=inp.value.trim();if(!t)return;const b=f.closest('.board'),kind=b.dataset.kind,c=f.dataset.col;
    if(kind==='jeux'){const {j,crees}=creerJeu({nom:t,etape:c,demandeur:monNom()});inp.value='';rendre(true);toast('Jeu ajouté'+(crees.length?' · '+pl(crees.length,'tâche','tâches'):''),()=>{crees.forEach(id=>purger('taches',id));purger('jeux',j.id);rendre(true)})}
    else if(b.dataset.jeu&&['backlog','production'].includes(c)){const tk=creerTache({titre:t,jeu:b.dataset.jeu,etape:'backlog'});inp.value='';rendre(true);toast('Tâche ajoutée au backlog',()=>{purger('taches',tk.id);rendre(true)})}
    else if(b.dataset.jeu){inp.value='';toast('Les nouvelles tâches commencent dans le Backlog : le circuit (production, audit, validation) les fait avancer.')}
    else nouvelleTache({etape:'backlog'});
    const ni=$(`.board form.qadd[data-col="${c}"] input`);if(ni&&(kind==='jeux'||b.dataset.jeu))ni.focus();
    return;
  }
  const tir=objTir();
  if(f.id==='st-form'&&tir){const t=val('st-in');if(!t)return;tir.sousTaches.push({id:uid(),t,ok:false});marquer('taches',tir.id);majTiroir(true);rendre();$('#st-in').focus()}
  else if(f.id==='com-form'&&tir){const t=val('com-in');if(!t)return;noter(tir,t,'c');marquer('taches',tir.id);majTiroir(true);rendre()}
  else if(f.id==='mm-form'&&tir){const t=val('mm-txt');if(!t)return;msgMission(tir,val('mm-type'),t,val('mm-de'));marquer('missions',tir.id);majTiroir(true);rendre()}
  else if(f.id==='dec-form'){const j=vivant('jeux',VID),t=val('dec-in');if(!j||!t)return;j.decisions.push({id:uid(),texte:t,date:today(),par:monNom()});noter(j,'Décision validée : '+t);marquer('jeux',j.id);rendre(true);const di=$('#dec-in');if(di)di.focus()}
});
const filtreSaisie=(t,obj,k)=>{clearTimeout(t._t);t._t=setTimeout(()=>{obj[k]=t.value;rendre(true);const q=document.getElementById(t.id);if(q){q.focus();q.setSelectionRange(q.value.length,q.value.length)}},250)};
document.addEventListener('input',e=>{
  const t=e.target,tir=objTir();
  if(t.id==='j-gdd'){const j=vivant('jeux',VID);if(j){j.gdd=t.value;planifier('jeux',j.id)}return}
  if(t.id==='ft-q')return filtreSaisie(t,FT,'q');
  if(t.id==='fh-q')return filtreSaisie(t,FH,'q');
  if(t.id==='fb-q')return filtreSaisie(t,FB,'q');
  if(t.id==='rg-q'){clearTimeout(t._t);t._t=setTimeout(()=>resultatsRecherche(t.value),150);return}
  if(t.id==='r-nom'){PREF.nom=t.value.trim();sauverPref();return}
  if(!tir)return;
  if(TIR.type==='t'&&t.dataset.f&&['titre','section','description'].includes(t.dataset.f)){tir[t.dataset.f]=t.value;planifier('taches',tir.id);if(t.classList.contains('ttl')){t.style.height='auto';t.style.height=t.scrollHeight+'px'}}
  else if(TIR.type==='t'&&t.classList.contains('st')){const s=byId(tir.sousTaches,t.closest('li').dataset.sid);if(s){s.t=t.value;planifier('taches',tir.id)}}
  else if(TIR.type==='m'&&t.dataset.mf&&['branche','pr','instructions'].includes(t.dataset.mf)){tir[t.dataset.mf]=t.value.trim();planifier('missions',tir.id)}
  else if(t.id==='r-txt'){const mm=/R[ÉE]SULTAT\s*:\s*(PASS|FAIL|BLOCKED)/i.exec(t.value);if(mm){const r=$(`#drawer input[name=r-res][value=${mm[1].toUpperCase()}]`);if(r)r.checked=true}}
});
document.addEventListener('change',async e=>{
  const t=e.target,tir=objTir();
  if(t.id==='j-etape'){const j=vivant('jeux',VID);if(j)changerEtapeJeu(j,t.value);return}
  if(t.name==='gddv'){GDDV=t.value;rendre(true);return}
  if(t.name==='mode-t'){PREF.mode=t.value;sauverPref();SEL.clear();rendre(true);return}
  if(t.id==='f-section'){FT.section=t.value;rendre(true);return}
  if(['ft-jeu','ft-agent','ft-pri'].includes(t.id)){FT[t.id.slice(3)]=t.value;SEL.clear();rendre(true);return}
  if(['fh-jeu','fh-type'].includes(t.id)){FH[t.id.slice(3)]=t.value;rendre(true);return}
  if(['fb-cat','fb-statut','fb-jeu'].includes(t.id)){FB[t.id.slice(3)]=t.value;rendre(true);return}
  if(t.dataset.sel!==undefined){if(t.checked)SEL.add(t.dataset.sel);else SEL.delete(t.dataset.sel);rendre(true);return}
  if(t.dataset.selall!==undefined){const ids=$$('#page [data-sel]').map(x=>x.dataset.sel);if(t.checked)ids.forEach(i=>SEL.add(i));else SEL.clear();rendre(true);return}
  if(['b-etape','b-pri','b-ech'].includes(t.id)){
    const v=t.value,ts=selection();if(!v&&t.id!=='b-ech')return;const L=lot();let ok=0,ko=0,raison='';
    for(const x of ts){L.garder('taches',x);missionsDe(x.id).forEach(m=>L.garder('missions',m));
      if(t.id==='b-etape'){if(changerEtapeTache(x,v,null,true))ok++;else{ko++;raison=raison||peutAller(x,v)}}
      else if(t.id==='b-pri'){if(x.priorite!==v){x.priorite=v;noter(x,'Priorité : '+nomDe(PRI,v));marquer('taches',x.id)}ok++}
      else{const d=okd(v)?v:'';if(x.echeance!==d){x.echeance=d;noter(x,d?'Échéance : '+fD(d):'Échéance retirée');marquer('taches',x.id)}ok++}}
    rendre(true);toast(pl(ok,'tâche modifiée','tâches modifiées')+(ko?' · '+ko+' refusée'+(ko>1?'s':'')+' : '+raison:''),ok?()=>L.annuler():null);return;
  }
  if(t.name==='r-theme'&&window.UI){UI.set({theme:t.value});return}
  if(t.name==='r-size'&&window.UI){UI.set({size:t.value});return}
  if(t.id==='r-gd'){DB.studio.gameDirector=t.value;marquer('studio');rendre(true);return}
  if(t.id==='r-auto'){DB.studio.autoTaches=t.checked;marquer('studio');return}
  if(t.id==='r-audit'){DB.studio.autoAudit=t.checked;marquer('studio');return}
  if(t.id==='r-dossier'){const v=t.value.trim().slice(0,260);if(v!==DB.studio.dossierImages){DB.studio.dossierImages=v;marquer('studio');toast(v?'Dossier des images enregistré : il sera donné aux agents.':'Dossier des images retiré')}return}
  if(t.id==='r-recette'){const L=t.value.split('\n').map(s=>s.trim()).filter(Boolean).slice(0,20);if(L.join('\n')!==DB.studio.recette.join('\n')){DB.studio.recette=L;marquer('studio');rendre(true);toast(L.length?'Recette Unity : '+pl(L.length,'point à cocher','points à cocher')+' avant chaque validation':'Recette Unity désactivée : la validation ne demandera plus de cases à cocher')}return}
  if(t.id==='r-import'){const f=t.files&&t.files[0];t.value='';if(f)restaurerSauvegarde(f);return}
  if(t.id==='as-file'){const f=t.files&&t.files[0];if(!f)return;try{MEDIA_NEUF=await reduireImage(f);const z=$('#as-img');if(z){z.style.backgroundImage='url("'+MEDIA_NEUF+'")';z.classList.add('img');z.innerHTML='';z.removeAttribute('data-media')}}catch(x){toast('Image illisible.')}return}
  if(t.id==='n-jeu'){const j=DB.jeux.get(t.value);setDl('l-sections',j?j.sections:[]);return}
  if(!tir)return;
  if(TIR.type==='t'){
    if(t.type==='checkbox'&&t.closest('.subs')){const s=byId(tir.sousTaches,t.closest('li').dataset.sid);if(s){s.ok=t.checked;t.closest('li').classList.toggle('ok',s.ok);marquer('taches',tir.id);rendre()}return}
    if(t.id==='t-dep'){if(!t.value)return;if(creeCycle(tir,t.value)){toast('Impossible : cela créerait une boucle de dépendances.');return}tir.dependDe=uniq([...tir.dependDe,t.value]);noter(tir,'Dépend maintenant de « '+((DB.taches.get(t.value)||{}).titre||'')+' »');marquer('taches',tir.id);majTiroir(true);rendre();return}
    const f=t.dataset.f;if(!f)return;
    if(f==='etape'){changerEtapeTache(tir,t.value);return}
    if(['jeu','priorite','competence','echeance','debut'].includes(f)){const v=(f==='echeance'||f==='debut')&&!okd(t.value)?'':t.value;if(tir[f]===v)return;tir[f]=v;if(f==='jeu')tir.dependDe=[];noter(tir,{jeu:'Déplacée vers le jeu « '+((DB.jeux.get(v)||{}).nom||'')+' »',priorite:'Priorité : '+nomDe(PRI,v),competence:'Compétence : '+(v||'non précisée'),echeance:v?'Échéance : '+fD(v):'Échéance retirée',debut:v?'Début : '+fD(v):'Début retiré'}[f]);if(f==='competence'&&tir.attente&&tir.attente!=='audit')tir.attente='';marquer('taches',tir.id);rendre();majTiroir(true);return}
    if(['titre','section','description'].includes(f)){viderPlans();rendre()}
  }else{
    if(t.dataset.mf==='agent'){const a=vivant('agents',t.value);if(!a)return;const p=tir.type==='audit'?prodCourante(vivant('taches',tir.tache)||{id:''}):null;if(!autorise(a,tir.jeu)||p&&p.agent===a.id){toast(p&&p.agent===a.id?'L’auditeur doit être différent du producteur.':'Ce jeu n’est pas dans le périmètre de '+a.nom+'.');t.value=tir.agent;return}const L=lot();L.garder('missions',tir);tir.agent=a.id;msgMission(tir,'a','Mission confiée à '+a.nom);const tk=vivant('taches',tir.tache);if(tk&&tir.type==='production'){L.garder('taches',tk);tk.responsable=a.id;marquer('taches',tk.id)}marquer('missions',tir.id);rendre();majTiroir(true);toast('Mission confiée à '+a.nom,()=>L.annuler())}
    else if(t.dataset.mf==='priorite'){tir.priorite=t.value;msgMission(tir,'a','Priorité : '+nomDe(PRI,t.value));marquer('missions',tir.id);rendre();majTiroir(true)}
    else if(t.dataset.mf){viderPlans();if(tir.type==='production'&&['pr','branche'].includes(t.dataset.mf)){const tt=vivant('taches',tir.tache);if(tt&&invaliderAudits(tt,(t.dataset.mf==='pr'?'lien de pull request':'branche')+' de la production modifié'))toast('Le travail a changé : les audits en cours sont périmés.')}rendre();majTiroir(true)}
  }
});
document.addEventListener('focusout',()=>{setTimeout(()=>{if(enAttente){const ae=document.activeElement;if(!(ae&&page().contains(ae)&&ae.matches('input:not([type=checkbox]):not([type=radio]),textarea,select')))rendre(true)}},0)});
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&KEY){e.preventDefault();recherche();return}
  if(e.key==='Escape'){if(!$('#modal').hidden){fermerModal();return}if(!$('#more').hidden){$('#more').hidden=true;return}if(TIR){fermerTiroir();return}}
  if(e.key==='Enter'&&!$('#modal').hidden&&e.target.matches('#mbody input:not([type=checkbox]):not([type=radio]):not(#rg-q)')){e.preventDefault();modalOk();return}
  if(e.key==='Enter'&&e.target.matches('#gcard input')){e.preventDefault();const b=$('#gcard .btn[data-act^="g-"]');if(b)b.click();return}
  if(e.key==='Enter'&&e.target.matches('.subs .st')){e.preventDefault();const s=$('#st-in');if(s)s.focus();return}
  if(e.key==='Enter'&&e.target.matches('.ttl')){e.preventDefault();e.target.blur();return}
  if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-open]:not(button),[data-act]:not(button),.card,table.tl-t tr[data-id]')){e.preventDefault();e.target.click();return}
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&undoFn&&!e.target.matches('input,textarea')){e.preventDefault();$('#tundo').click()}
});
$('#tundo').addEventListener('click',()=>{const f=undoFn;undoFn=null;$('#toast').hidden=true;if(f)f()});
$('#veil').addEventListener('click',fermerTiroir);
window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#rejoindre=')){demarrage();return}if(KEY)route()});
