/* ================= règles métier ================= */
/* annulation : on garde une copie des éléments touchés et la liste des éléments créés */
function lot(){const av=[],neufs=[];return{
  garder(c,o){if(o&&!av.some(x=>x.c===c&&x.o.id===o.id))av.push({c,o:clone(o)})},
  neuf(c,id){neufs.push({c,id})},
  annuler(){neufs.forEach(x=>purger(x.c,x.id));av.forEach(x=>restaurer(x.c,x.o));rendre(true);majTiroir(true)}
}}
function creerJeu(o){
  const id=uid(),e=EJ.some(x=>x.id===o.etape)?o.etape:'demande';
  const j=nJeu({...o,id,etape:e,ordre:ordreFin('jeux',x=>x.etape===e),cree:Date.now(),fil:[]},id);
  noter(j,'Demande de jeu créée');DB.jeux.set(id,j);marquer('jeux',id);
  let crees=[];const mo=DB.studio.modeles.find(m=>m.id===o.modele);
  if(mo)crees=appliquerModele(j,mo);
  crees=crees.concat(tachesEtape(j,e));
  return{j,crees};
}
function tachesEtape(j,e){
  const crees=[];if(DB.studio.autoTaches===false)return crees;
  const ex=new Set(tachesDe(j.id).map(t=>t.titre.trim().toLowerCase()));
  for(const txt of A(DB.studio.checklists[e]))if(!ex.has(txt.toLowerCase())){ex.add(txt.toLowerCase());crees.push(creerTache({jeu:j.id,titre:txt,competence:deviner(txt)}).id)}
  return crees;
}
function creerTache(o){
  const id=uid(),e=ET.some(x=>x.id===o.etape)?o.etape:'backlog';
  const t=nTache({...o,id,etape:e,ordre:ordreFin('taches',x=>x.etape===e),cree:Date.now(),fil:[]},id);
  noter(t,'Tâche créée');DB.taches.set(id,t);marquer('taches',id);return t;
}
/* modèles de projet */
function appliquerModele(j,mo){
  const crees=[],ids=[],ex=new Map(tachesDe(j.id).map(t=>[t.titre.trim().toLowerCase(),t.id]));
  const avS=j.sections.length;j.sections=[...new Set([...j.sections,...mo.sections])];
  mo.taches.forEach(x=>{const k=x.t.trim().toLowerCase();if(ex.has(k)){ids.push(ex.get(k));return}const t=creerTache({jeu:j.id,titre:x.t,section:x.s,competence:x.c});ex.set(k,t.id);ids.push(t.id);crees.push(t.id)});
  mo.taches.forEach((x,i)=>{const t=DB.taches.get(ids[i]);if(!t||!crees.includes(t.id))return;t.dependDe=uniq(x.d.map(n=>ids[n]).filter(Boolean));marquer('taches',t.id)});
  j.modele=mo.id;noter(j,'Modèle « '+mo.nom+' » appliqué : '+pl(crees.length,'tâche créée','tâches créées'));marquer('jeux',j.id);
  if(j.sections.length!==avS||crees.length)REV++;
  return crees;
}
function modeleDepuisJeu(j,nom){
  const ts=tachesDe(j.id).sort((a,b)=>j.sections.indexOf(a.section)-j.sections.indexOf(b.section)||byOrd(a,b)),idx=new Map(ts.map((t,i)=>[t.id,i]));
  const m=nModele({id:uid(),nom,sections:j.sections,taches:ts.map(t=>({s:t.section,t:t.titre,c:t.competence,d:t.dependDe.map(d=>idx.get(d)).filter(n=>n!==undefined)}))});
  DB.studio.modeles.push(m);marquer('studio');return m;
}
/* dépendances entre tâches */
const depsNonFinies=t=>t.dependDe.map(id=>vivant('taches',id)).filter(d=>d&&d.etape!=='termine');
function creeCycle(t,depId){const vus=new Set(),pile=[depId];while(pile.length){const x=pile.pop();if(x===t.id)return true;if(vus.has(x))continue;vus.add(x);const d=DB.taches.get(x);if(d)pile.push(...d.dependDe)}return false}
const prodCourante=t=>missionsDe(t.id).filter(m=>m.type==='production'&&m.statut!=='refusee').pop()||null;
const auditCourant=t=>missionsDe(t.id).filter(m=>m.type==='audit'&&m.statut!=='refusee').pop()||null;
/* circuit imposé : production → rapport du producteur → audit indépendant → contrôle qualité PASS → validation humaine → terminé */
function peutAller(t,e){
  if(e===t.etape)return '';
  if(e==='backlog')return '';
  if(e==='production'){const d=depsNonFinies(t);return d.length?'Cette tâche attend la fin de : '+d.map(x=>'« '+x.titre+' »').join(', ')+'.':''}
  if(e==='audit'){const p=prodCourante(t);return p&&p.resultat==='PASS'&&['rapport','validee'].includes(p.statut)?'':'Il manque le rapport PASS du producteur : confiez d’abord la tâche à un agent et enregistrez son rapport.'}
  if(e==='validation')return t.qualite.resultat==='PASS'&&t.qualite.source==='audit'?'':'Il manque l’audit indépendant PASS (par un autre agent que le producteur).';
  if(e==='termine')return t.etape==='validation'&&t.qualite.resultat==='PASS'&&t.qualite.source==='audit'?'':'Une tâche ne peut être terminée qu’après l’audit PASS, depuis « Validation », par votre validation.';
  return '';
}
function changerEtapeJeu(j,e,ordre){
  const L=lot(),anc=j.etape;L.garder('jeux',j);if(ordre!=null)j.ordre=ordre;let crees=[];
  if(anc!==e){j.etape=e;noter(j,'Passé à l’étape « '+nomDe(EJ,e)+' »');crees=tachesEtape(j,e);crees.forEach(id=>L.neuf('taches',id))}
  marquer('jeux',j.id);rendre();
  if(anc!==e)toast('« '+j.nom+' » → '+nomDe(EJ,e)+(crees.length?' · '+pl(crees.length,'tâche ajoutée','tâches ajoutées'):''),()=>L.annuler());
}
function changerEtapeTache(t,e,ordre,silencieux){
  const raison=peutAller(t,e);
  if(raison){if(!silencieux){toast(raison);rendre(true);majTiroir(true)}return false}
  const L=lot(),anc=t.etape;L.garder('taches',t);if(ordre!=null)t.ordre=ordre;
  if(anc===e){marquer('taches',t.id);rendre();return true}
  t.etape=e;
  if(e==='backlog'||e==='production'){if(t.qualite.resultat){t.qualite=nQ(null)}}
  if(e==='termine'){noter(t,'Validée et terminée par '+monNom());for(const m of missionsDe(t.id))if(['rapport','en_cours','prete','a_faire','pause'].includes(m.statut)){L.garder('missions',m);m.statut='validee';m.verrou=null;msgMission(m,'a','Mission validée (tâche terminée)');marquer('missions',m.id)}}
  else noter(t,'Déplacée vers « '+nomDe(ET,e)+' »');
  marquer('taches',t.id);
  if(!silencieux){rendre();majTiroir();toast(e==='termine'?'Tâche validée et terminée':'Déplacée vers « '+nomDe(ET,e)+' »',()=>L.annuler())}
  return true;
}
/* choix d'un agent : la compétence demandée est obligatoire ; le Game Director coordonne et audite */
function choisirAgent(t,type,exclure){
  const gd=DB.studio.gameDirector;
  const all=vivants('agents').filter(a=>dispo(a)&&autorise(a,t.jeu)&&a.id!==exclure);
  let c;
  if(type==='audit'){
    const g=all.find(a=>a.id===gd);if(g)return g;
    c=all.filter(a=>a.competences.includes('Tests')||a.competences.includes('Coordination')||(t.competence&&a.competences.includes(t.competence)));
  }else{
    c=all.filter(a=>t.competence?a.competences.includes(t.competence):a.id!==gd);
    if(!t.competence&&!c.length)c=all;
  }
  c.sort((a,b)=>charge(a.id)-charge(b.id)||TYPES.findIndex(x=>x.id===a.type)-TYPES.findIndex(x=>x.id===b.type));
  return c[0]||null;
}
function creerMission(t,a,mode,type){
  const id=uid(),j=vivant('jeux',t.jeu),prod=type==='audit'?prodCourante(t):null;
  const m=nMission({id,type,tache:t.id,jeu:t.jeu,agent:a.id,titre:(type==='audit'?'Audit : ':'')+t.titre,statut:'a_faire',mode,priorite:t.priorite,branche:type==='audit'?(prod?prod.branche:''):'mission/'+id+'-'+slug(t.titre),pr:type==='audit'&&prod?prod.pr:'',cree:Date.now(),messages:[]},id);
  msgMission(m,'a',(type==='audit'?'Audit confié à ':'Mission confiée à ')+a.nom+(mode==='auto'?' (attribution automatique)':''));
  DB.missions.set(id,m);marquer('missions',id);
  t.missions=uniq([...t.missions,id]);t.mission=id;t.attente='';
  if(type!=='audit'){t.responsable=a.id;if(t.etape==='backlog')t.etape='production'}
  noter(t,(type==='audit'?'Audit confié à ':'Confiée à ')+a.nom+(mode==='auto'?' (automatique)':''));marquer('taches',t.id);
  return m;
}
function attribuer(t,aid,mode,type,L){
  const a=vivant('agents',aid);if(!a)return 'Choisissez un agent.';
  if(!autorise(a,t.jeu))return 'Ce jeu n’est pas dans le périmètre de '+a.nom+' (page Agents → '+a.nom+' → Périmètre).';
  if(type==='audit'){const p=prodCourante(t);if(p&&p.agent===a.id)return 'L’audit doit être fait par un autre agent que le producteur ('+a.nom+').';if(peutAller(t,'audit')&&t.etape!=='audit')return peutAller(t,'audit')}
  else{const d=depsNonFinies(t);if(d.length)return 'Cette tâche attend la fin de : '+d.map(x=>'« '+x.titre+' »').join(', ')+'.';const p=prodCourante(t);if(p&&ACTIVES.includes(p.statut))return 'Une mission de production est déjà en cours pour cette tâche.'}
  const own=!L;L=L||lot();L.garder('taches',t);const m=creerMission(t,a,mode,type);L.neuf('missions',m.id);
  if(own){rendre();majTiroir(true);toast((type==='audit'?'Audit confié à ':'Mission créée pour ')+a.nom+(t.competence&&!a.competences.includes(t.competence)&&type!=='audit'?' (attention : compétence « '+t.competence+' » absente)':''),()=>L.annuler())}
  return m;
}
function lancerAudit(t,mode,L){
  const p=prodCourante(t),a=choisirAgent(t,'audit',p?p.agent:'');
  if(!a){if(t.attente!=='audit'){t.attente='audit';noter(t,'Audit impossible : aucun autre agent disponible et autorisé');marquer('taches',t.id)}return null}
  return attribuer(t,a.id,mode,'audit',L);
}
function attributionAuto(liste){
  const L=lot();let n=0,att=0,dep=0;
  for(const t of liste){
    const p=prodCourante(t);if(p&&ACTIVES.includes(p.statut))continue;
    L.garder('taches',t);
    if(depsNonFinies(t).length){if(t.attente&&t.attente!=='audit'){t.attente='';marquer('taches',t.id)}dep++;continue}
    const a=choisirAgent(t,'production');
    if(!a){const msg='Aucun agent disponible avec la compétence « '+(t.competence||'demandée')+' »';if(t.attente!==msg){t.attente=msg;noter(t,msg+' : signalé au Game Director');marquer('taches',t.id)}att++;continue}
    const m=attribuer(t,a.id,'auto','production',L);if(typeof m!=='string')n++;
  }
  rendre(true);majTiroir(true);
  if(!n&&!att&&!dep){toast('Rien à attribuer.');return}
  toast((n?pl(n,'mission créée','missions créées'):'Aucune mission créée')+(dep?' · '+dep+' attend'+(dep>1?'ent':'')+' la fin d’autres tâches':'')+(att?' · '+att+' sans agent compétent (voir Mes validations)':''),n?()=>L.annuler():null);
}
function consignes(m){
  const t=vivant('taches',m.tache)||DB.taches.get(m.tache),j=DB.jeux.get(m.jeu),a=DB.agents.get(m.agent),acts=a?a.perimetre.actions:[];
  const L=['# '+(m.type==='audit'?'Audit':'Mission')+' '+m.id+(m.tentative>1?' (tentative '+m.tentative+')':'')+' — '+m.titre,''];
  L.push('Jeu : '+(j?j.nom:'?')+(j&&j.depot?' (dépôt GitHub : '+j.depot+')':''));
  if(m.type==='audit'){const p=t&&prodCourante(t);L.push('Tu es l’auditeur indépendant : tu vérifies le travail de '+(p?agentNom(p.agent):'un autre agent')+', tu ne le refais pas.');if(m.pr)L.push('Pull request à vérifier : '+m.pr);if(m.branche)L.push('Branche à vérifier : '+m.branche);const rp=p&&[...p.messages].reverse().find(x=>x.type==='rapport');if(rp)L.push('','## Rapport du producteur ('+rp.resultat+')',rp.texte)}
  else if(m.branche)L.push('Branche de travail : '+m.branche+' (à créer à partir de la branche principale ; ne jamais écrire directement dans la branche principale)');
  if(a)L.push('Ton rôle : '+(a.role||a.nom));
  if(a&&a.consignes.trim())L.push('','## Consignes permanentes',a.consignes.trim());
  L.push('','## Périmètre autorisé','Actions permises : '+(ACTIONS.filter(x=>acts.includes(x.id)).map(x=>x.nom.toLowerCase()).join(', ')||'aucune'));
  const interdit=ACTIONS.filter(x=>!acts.includes(x.id));if(interdit.length)L.push('Interdit : '+interdit.map(x=>x.nom.toLowerCase()).join(', '));
  if(a&&a.perimetre.dossiers.length)L.push('Dossiers où tu peux travailler : '+a.perimetre.dossiers.join(', ')+'. Ne modifie rien en dehors.');
  if(t){L.push('','## Tâche',t.titre);if(t.description.trim())L.push(t.description.trim());if(t.sousTaches.length){L.push('','Étapes :');t.sousTaches.forEach(s=>L.push('- ['+(s.ok?'x':' ')+'] '+s.t))}}
  if(m.instructions.trim())L.push('','## Instructions',m.instructions.trim());
  const corr=m.messages.filter(x=>x.de==='moi'&&x.type==='instruction');if(corr.length)L.push('','## Corrections et précisions demandées',...corr.map(x=>'- '+x.texte));
  if(j&&j.decisions.length)L.push('','## Décisions validées (à respecter)',...j.decisions.map(d=>'- '+d.texte));
  if(j&&j.gdd.trim())L.push('','## Cahier des charges (extrait)',j.gdd.trim().slice(0,4000)+(j.gdd.trim().length>4000?'\n[…]':''));
  L.push('','## Rapport attendu','Termine ta réponse par ce rapport :','RÉSULTAT : PASS, FAIL ou BLOCKED',m.type==='audit'?'CE QUI A ÉTÉ VÉRIFIÉ : …':'CE QUI A ÉTÉ FAIT : …','COMMITS / PULL REQUEST : …','PROBLÈMES OU QUESTIONS : …');
  return L.join('\n');
}
function msgMission(m,type,texte,de,res){m.messages.push({id:uid(),de:de||'moi',qui:(de||'moi')==='moi'?monNom():'',type,texte,date:Date.now(),resultat:res||'',run:''})}
/* rapport d'un agent : fait avancer la tâche selon le circuit */
function rapport(m,texte,res){
  const L=lot(),t=vivant('taches',m.tache);L.garder('missions',m);if(t)L.garder('taches',t);
  msgMission(m,'rapport',texte,m.agent,res);m.resultat=res;m.statut=res==='BLOCKED'?'bloquee':'rapport';m.verrou=null;
  const pr=(/(https:\/\/github\.com\/[^\s)]+\/pull\/\d+)/.exec(texte)||[])[1];if(pr&&!m.pr)m.pr=pr;
  const cm=texte.match(/\b[0-9a-f]{7,40}\b/g);if(cm)m.preuves.commits=uniq([...m.preuves.commits,...cm.filter(x=>/[a-f]/.test(x)&&/\d/.test(x))]);
  marquer('missions',m.id);let suite='';
  if(t){
    if(m.type==='production'){
      noter(t,'Rapport de '+agentNom(m.agent)+' : '+res);
      if(res==='PASS'){if(['backlog','production'].includes(t.etape))t.etape='audit';t.qualite=nQ(null);
        if(DB.studio.autoAudit){const a=lancerAudit(t,'auto',L);suite=a&&typeof a!=='string'?' · audit confié à '+agentNom(a.agent):' · aucun auditeur disponible'}}
      else if(res==='FAIL')t.etape='production';
    }else{
      t.qualite={resultat:res,note:'Audit de '+agentNom(m.agent),date:Date.now(),par:m.agent,source:'audit'};
      noter(t,'Audit de '+agentNom(m.agent)+' : '+res);
      if(res==='PASS'){t.etape='validation';suite=' · la tâche attend votre validation'}
      else if(res==='FAIL'){t.etape='production';m.statut='validee';msgMission(m,'a','Audit pris en compte : correction relancée');const p=prodCourante(t);if(p){L.garder('missions',p);p.statut='en_cours';p.tentative++;p.resultat='';msgMission(p,'instruction','Correction demandée après l’audit de '+agentNom(m.agent)+' : '+texte.slice(0,1500));marquer('missions',p.id);suite=' · correction relancée pour '+agentNom(p.agent)}}
    }
    marquer('taches',t.id);
  }
  rendre();majTiroir(true);toast('Rapport enregistré : '+res+suite,()=>L.annuler());
}
/* commandes d'une mission */
function commande(m,act,texte){
  const L=lot(),t=vivant('taches',m.tache);L.garder('missions',m);if(t)L.garder('taches',t);let msg='';
  if(act==='lancer'){m.statut='prete';msgMission(m,'a','Mission lancée : l’orchestrateur peut l’exécuter');msg='Mission lancée'}
  else if(act==='envoyee'){m.statut='en_cours';msgMission(m,'a','Consignes envoyées à la main à '+agentNom(m.agent));msg='Mission en cours'}
  else if(act==='pause'){m.statut='pause';msgMission(m,'a','Mission mise en pause');msg='Mission en pause'}
  else if(act==='reprendre'){m.statut='prete';msgMission(m,'a','Mission reprise');msg='Mission reprise'}
  else if(act==='annuler'){m.statut='refusee';m.verrou=null;msgMission(m,'a','Mission annulée'+(texte?' : '+texte:''));if(t&&t.mission===m.id){t.mission='';if(m.type==='production'&&t.etape==='production')t.etape='backlog';marquer('taches',t.id)}msg='Mission annulée'}
  else if(act==='corriger'){m.statut='en_cours';m.tentative++;m.resultat='';m.verrou=null;msgMission(m,'instruction',texte);if(t&&m.type==='production'&&t.etape!=='production'){t.etape='production';t.qualite=nQ(null);noter(t,'Correction demandée à '+agentNom(m.agent));marquer('taches',t.id)}msg='Correction demandée (tentative '+m.tentative+')'}
  else if(act==='deverrouiller'){m.verrou=null;msgMission(m,'a','Verrou retiré à la main par '+monNom());msg='Verrou retiré'}
  marquer('missions',m.id);rendre();majTiroir(true);toast(msg,()=>L.annuler());
}
function validerTache(t){return changerEtapeTache(t,'termine')}
function renvoyerProduction(t,texte){
  const L=lot();L.garder('taches',t);const p=prodCourante(t);
  t.etape='production';t.qualite=nQ(null);noter(t,'Renvoyée en production par '+monNom()+(texte?' : '+texte:''));marquer('taches',t.id);
  if(p){L.garder('missions',p);p.statut='en_cours';p.tentative++;p.resultat='';msgMission(p,'instruction',texte||'Reprendre le travail : voir les remarques de validation.');marquer('missions',p.id)}
  rendre();majTiroir(true);toast('Renvoyée en production'+(p?' · correction demandée à '+agentNom(p.agent):''),()=>L.annuler());
}
/* ce qui demande votre intervention */
function validations(){
  const G={valider:[],rapports:[],questions:[],attente:[],preuves:[],audit:[]};
  for(const t of vivants('taches')){
    if(t.etape==='validation'&&t.qualite.resultat==='PASS')G.valider.push(t);
    if(t.attente&&t.etape!=='termine')(t.attente==='audit'?G.audit:G.attente).push(t);
    if(t.etape==='audit'&&!t.attente&&!(auditCourant(t)&&ACTIVES.includes(auditCourant(t).statut)))G.audit.push(t);
  }
  for(const m of vivants('missions')){
    if((m.statut==='rapport'&&m.resultat!=='PASS')||m.statut==='bloquee')G.rapports.push(m);
    const der=m.messages[m.messages.length-1];if(der&&der.type==='question'&&ACTIVES.includes(m.statut))G.questions.push(m);
    if(m.preuves.verif&&!m.preuves.verif.ok&&ACTIVES.includes(m.statut))G.preuves.push(m);
  }
  G.total=G.valider.length+G.rapports.length+G.questions.length+G.attente.length+G.preuves.length+G.audit.length;
  return G;
}
function aTraiter(){
  const L=[],auj=today(),G=validations();
  G.valider.forEach(t=>L.push({niv:2,txt:'Tâche à valider',sous:t.titre,open:'t:'+t.id,q:'PASS'}));
  G.rapports.forEach(m=>L.push({niv:3,txt:m.statut==='bloquee'?'Mission bloquée':'Rapport en échec',sous:m.titre+' · '+agentNom(m.agent),open:'m:'+m.id,q:m.resultat||'BLOCKED'}));
  G.questions.forEach(m=>L.push({niv:2,txt:'Question de '+agentNom(m.agent),sous:m.titre,open:'m:'+m.id}));
  G.preuves.forEach(m=>L.push({niv:3,txt:'Pull request à vérifier (hors périmètre ?)',sous:m.titre,open:'m:'+m.id}));
  G.attente.forEach(t=>L.push({niv:1,txt:'En attente',sous:t.titre+' · '+t.attente,open:'t:'+t.id}));
  G.audit.forEach(t=>L.push({niv:2,txt:'Audit à confier',sous:t.titre,open:'t:'+t.id}));
  for(const m of vivants('missions'))if(m.statut==='a_faire')L.push({niv:1,txt:'Mission à lancer ou à envoyer à '+agentNom(m.agent),sous:m.titre,open:'m:'+m.id});
  for(const t of vivants('taches'))if(t.etape!=='termine'&&t.echeance&&t.echeance<auj)L.push({niv:2,txt:'En retard de '+pl(ecart(t.echeance,auj),'jour','jours'),sous:t.titre,open:'t:'+t.id});
  for(const a of vivants('agents')){const q=quotaMoteur(a);if(a.actif&&q)L.push({niv:0,txt:a.nom+' : quota '+nomDe(MOTEURS,a.type)+' épuisé jusqu’au '+fD(q.jusqua),sous:q.note,open:'a:'+a.id})}
  return L.sort((x,y)=>y.niv-x.niv);
}
