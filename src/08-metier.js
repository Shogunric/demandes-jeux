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
/* dépendances : une dépendance non terminée bloque, y compris si elle a été supprimée ou est introuvable */
function depsBloquantes(t){return t.dependDe.map(id=>{const d=DB.taches.get(id);if(!d)return{id,titre:'tâche introuvable ('+id+')',raison:'introuvable'};if(d.etape==='termine')return null;return{id,titre:d.titre,raison:d.supprime?'supprimée':''}}).filter(Boolean)}
const depsNonFinies=depsBloquantes;
const depsCassees=t=>depsBloquantes(t).filter(x=>x.raison);
const texteDeps=d=>d.map(x=>'« '+x.titre+' »'+(x.raison==='supprimée'?' (supprimée sans être terminée : restaurez-la ou retirez la dépendance)':x.raison==='introuvable'?' (retirez cette dépendance)':'')).join(', ');
function creeCycle(t,depId){const vus=new Set(),pile=[depId];while(pile.length){const x=pile.pop();if(x===t.id)return true;if(vus.has(x))continue;vus.add(x);const d=DB.taches.get(x);if(d)pile.push(...d.dependDe)}return false}
/* production et audits : chaque audit vise une tentative, une exécution et un commit précis */
/* deux sha désignent le même commit : identiques, ou l'un est l'abréviation (7 caractères ou plus) de l'autre ; deux valeurs vides sont égales */
function egalCommit(a,b){a=S(a).trim().toLowerCase();b=S(b).trim().toLowerCase();if(a===b)return true;if(a.length<7||b.length<7)return false;return a.startsWith(b)||b.startsWith(a)}
const court=c=>S(c)?S(c).slice(0,10):'non renseigné';
const prodCourante=t=>missionsDe(t.id).filter(m=>m.type==='production'&&!['refusee','obsolete'].includes(m.statut)).pop()||null;
const auditsDe=t=>missionsDe(t.id).filter(m=>m.type==='audit');
function runCourant(p){if(!p)return '';const ex=[...p.executions].reverse().find(x=>x.run&&(!x.tentative||x.tentative===p.tentative));if(ex)return ex.run;const r=[...p.messages].reverse().find(x=>x.type==='rapport'&&x.run);return r?r.run:''}
const cibleDe=p=>({mission:p.id,tentative:p.tentative,run:runCourant(p),commit:p.preuves.commit,pr:p.pr,branche:p.branche});
function correspond(a,p){const c=a&&a.cible;if(!c||!p)return false;return c.mission===p.id&&c.tentative===p.tentative&&S(c.run)===S(runCourant(p))&&egalCommit(c.commit,p.preuves.commit)&&S(c.pr)===S(p.pr)&&S(c.branche)===S(p.branche)}
const auditActif=t=>{const p=prodCourante(t);return auditsDe(t).find(a=>ACTIVES.includes(a.statut)&&!(a.statut==='rapport'&&a.resultat==='PASS')&&correspond(a,p))||null};
const auditCourant=t=>{const p=prodCourante(t);return auditsDe(t).filter(a=>!['obsolete','refusee'].includes(a.statut)&&correspond(a,p)).pop()||null};
/* audit valable : un audit de CETTE tâche, qui a rendu PASS et n'a été ni annulé, ni périmé, ni rouvert (relancé, en pause…) */
const AUDIT_RENDU=['rapport','validee'];
function auditValide(t){
  const p=prodCourante(t),q=t.qualite;if(!p||q.resultat!=='PASS'||q.source!=='audit'||!q.mission)return false;
  const a=DB.missions.get(q.mission);if(!a||a.supprime||a.type!=='audit'||a.tache!==t.id||!AUDIT_RENDU.includes(a.statut)||a.agent===p.agent||a.resultat!=='PASS')return false;
  return correspond(a,p)&&q.tentative===p.tentative&&egalCommit(q.commit,p.preuves.commit)&&S(q.run)===S(runCourant(p));
}
/* preuve de pull request : exigée seulement si la mission a une PR (une mission sans modification Git n'en a pas besoin) ;
   elle doit être complète, conforme, porter sur cette PR et sur le commit actuel de la production */
function preuveBloquante(p){
  if(!p||!S(p.pr).trim())return '';
  const v=p.preuves.verif;
  if(!v)return 'La pull request de « '+p.titre+' » n’a jamais été vérifiée : touchez « Vérifier la pull request » dans la mission. Une vérification complète est obligatoire avant la clôture.';
  if(v.pr&&S(v.pr)!==S(p.pr))return 'La vérification porte sur une autre pull request que celle de la mission : relancez « Vérifier la pull request ».';
  if(v.statut==='incomplet')return 'La vérification de la pull request est incomplète (fichiers non récupérés en entier ou erreur GitHub) : relancez « Vérifier la pull request ».';
  if(v.statut!=='ok')return 'La vérification de la pull request n’est pas conforme : voir les preuves de la mission.';
  if(!S(v.commit)||!S(p.preuves.commit)||!egalCommit(v.commit,p.preuves.commit))return 'La vérification porte sur le commit '+court(v.commit)+', pas sur le commit actuel de la production ('+court(p.preuves.commit)+') : preuve refusée, relancez « Vérifier la pull request ».';
  return '';
}
/* clôture d'une tâche : toutes les missions de production qui seraient closes doivent avoir une preuve valable */
const FERMABLES=['rapport','en_cours','prete','a_faire','pause'];
function clotureBloquee(t){
  const p=prodCourante(t);let r=preuveBloquante(p);if(r)return r;
  for(const m of missionsDe(t.id))if(m!==p&&m.type==='production'&&FERMABLES.includes(m.statut)){r=preuveBloquante(m);if(r)return r}
  return '';
}
/* le commit de la pull request a changé : tout audit qui visait un autre commit est périmé, et son contrôle qualité annulé */
function perimerAudits(t,commit,raison,L){
  let n=0;const p=prodCourante(t);
  for(const a of auditsDe(t))if(ACTIVES.includes(a.statut)&&!egalCommit(a.cible&&a.cible.commit,commit)){if(L)L.garder('missions',a);a.statut='obsolete';a.verrou=null;const ex=a.executions.find(x=>x.statut==='en_cours');if(ex){ex.fin=Date.now();ex.statut='interrompue'}msgMission(a,'a','Audit périmé : '+raison);marquer('missions',a.id);n++}
  if(t.qualite.source==='audit'&&t.qualite.resultat&&t.etape!=='termine'&&!egalCommit(t.qualite.commit,commit)){if(L)L.garder('taches',t);t.qualite=nQ(null);if(t.etape==='validation')t.etape=p&&p.resultat==='PASS'&&p.statut==='rapport'?'audit':'production';noter(t,'Contrôle qualité annulé : '+raison);marquer('taches',t.id);n++}
  return n;
}
/* tout audit qui ne vise plus la tentative actuelle devient périmé ; un contrôle qualité qui n'est plus valable est annulé */
function invaliderAudits(t,raison,L){
  const p=prodCourante(t);let n=0;
  for(const a of auditsDe(t))if(ACTIVES.includes(a.statut)&&!correspond(a,p)){if(L)L.garder('missions',a);a.statut='obsolete';a.verrou=null;msgMission(a,'a','Audit périmé : '+raison);marquer('missions',a.id);n++}
  if(t.qualite.source==='audit'&&t.qualite.resultat&&!auditValide(t)&&t.etape!=='termine'){if(L)L.garder('taches',t);t.qualite=nQ(null);if(t.etape==='validation')t.etape=p&&p.resultat==='PASS'&&p.statut==='rapport'?'audit':'production';noter(t,'Contrôle qualité annulé : '+raison);marquer('taches',t.id);n++}
  return n;
}
/* remise en file d'une mission : elle n'est PAS « en cours » tant qu'une exécution n'a pas réellement commencé */
function relancer(m,texte,L){
  if(L)L.garder('missions',m);
  const ex=m.executions.find(x=>x.statut==='en_cours');if(ex){ex.fin=Date.now();ex.statut='interrompue'}
  m.tentative++;m.resultat='';m.verrou=null;if(m.type==='production')m.preuves.commit='';
  m.statut=m.lancement==='orchestrateur'?'prete':'a_faire';
  msgMission(m,'instruction',texte);msgMission(m,'a','Tentative '+m.tentative+' : '+(m.statut==='prete'?'remise en file pour l’orchestrateur':'à relancer (consignes à renvoyer)'));
  marquer('missions',m.id);
}
/* circuit imposé : production → rapport du producteur → audit indépendant → contrôle qualité PASS → validation humaine → terminé */
function peutAller(t,e){
  if(e===t.etape)return '';
  if(e==='backlog')return '';
  if(e==='production'){const d=depsBloquantes(t);return d.length?'Cette tâche attend : '+texteDeps(d)+'.':''}
  if(e==='audit'){const p=prodCourante(t);return p&&p.resultat==='PASS'&&['rapport','validee'].includes(p.statut)?'':'Il manque le rapport PASS du producteur : confiez d’abord la tâche à un agent et enregistrez son rapport.'}
  if(e==='validation')return auditValide(t)?'':'Il manque un audit indépendant PASS de la tentative actuelle (même exécution, même commit, par un autre agent que le producteur).';
  if(e==='termine'){
    /* une tâche « Test en jeu (vous) » sans mission : c'est vous qui testez, votre recette suffit */
    if(estTestVous(t)&&!prodCourante(t)){const d=depsBloquantes(t);if(d.length)return 'Cette tâche attend : '+texteDeps(d)+'.';return recetteValide(t)?'':MSG_RECETTE}
    if(t.etape!=='validation')return 'Une tâche ne peut être terminée qu’après l’audit PASS, depuis « Validation », par votre validation.';
    if(!auditValide(t))return 'L’audit n’est plus valable : le travail a changé depuis. Un nouvel audit est nécessaire.';
    const c=clotureBloquee(t);if(c)return c;
    return recetteValide(t)?'':MSG_RECETTE;
  }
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
  if(e==='backlog'||e==='production'){if(t.qualite.resultat){t.qualite=nQ(null)}t.recette=null}
  if(e==='termine'){noter(t,'Validée et terminée par '+monNom());for(const m of missionsDe(t.id))if(FERMABLES.includes(m.statut)){L.garder('missions',m);m.statut='validee';m.verrou=null;msgMission(m,'a','Mission validée (tâche terminée)');marquer('missions',m.id)}}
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
    if(estTestVous(t))return null;
    c=all.filter(a=>t.competence?a.competences.includes(t.competence):a.id!==gd);
    if(!t.competence&&!c.length)c=all;
  }
  c.sort((a,b)=>charge(a.id)-charge(b.id)||TYPES.findIndex(x=>x.id===a.type)-TYPES.findIndex(x=>x.id===b.type));
  return c[0]||null;
}
function creerMission(t,a,mode,type){
  const id=uid(),p=type==='audit'?prodCourante(t):null;
  const m=nMission({id,type,tache:t.id,jeu:t.jeu,agent:a.id,titre:(type==='audit'?'Audit'+(p?' (tentative '+p.tentative+')':'')+' : ':'')+t.titre,statut:'a_faire',mode,priorite:t.priorite,cible:p?cibleDe(p):null,branche:type==='audit'?(p?p.branche:''):'mission/'+id+'-'+slug(t.titre),pr:type==='audit'&&p?p.pr:'',cree:Date.now(),messages:[]},id);
  msgMission(m,'a',(type==='audit'?'Audit confié à ':'Mission confiée à ')+a.nom+(mode==='auto'?' (attribution automatique)':'')+(p?' · vise la tentative '+p.tentative+(m.cible.run?', exécution '+m.cible.run:'')+(m.cible.commit?', commit '+m.cible.commit.slice(0,10):''):''));
  DB.missions.set(id,m);marquer('missions',id);
  t.missions=uniq([...t.missions,id]);t.mission=id;t.attente='';
  if(type!=='audit'){t.responsable=a.id;if(t.etape==='backlog')t.etape='production'}
  noter(t,(type==='audit'?'Audit confié à ':'Confiée à ')+a.nom+(mode==='auto'?' (automatique)':''));marquer('taches',t.id);
  return m;
}
function attribuer(t,aid,mode,type,L){
  const a=vivant('agents',aid);if(!a)return 'Choisissez un agent.';
  if(!autorise(a,t.jeu))return 'Ce jeu n’est pas dans le périmètre de '+a.nom+' (page Le plateau → '+a.nom+' → Périmètre).';
  if(type==='audit'){
    const p=prodCourante(t);
    if(t.etape!=='audit'&&peutAller(t,'audit'))return peutAller(t,'audit');
    if(!p||p.resultat!=='PASS')return 'Il faut d’abord un rapport PASS du producteur.';
    if(p.agent===a.id)return 'L’audit doit être fait par un autre agent que le producteur ('+a.nom+').';
    const act=auditActif(t);if(act)return 'Un audit est déjà en cours pour la tentative '+p.tentative+' ('+agentNom(act.agent)+') : un seul audit actif par tentative.';
    if(auditValide(t))return 'Cette tentative a déjà un audit PASS valable.';
  }else{const d=depsBloquantes(t);if(d.length)return 'Cette tâche attend : '+texteDeps(d)+'.';const p=prodCourante(t);if(p&&ACTIVES.includes(p.statut))return 'Une mission de production est déjà en cours pour cette tâche.'}
  const own=!L;L=L||lot();L.garder('taches',t);const m=creerMission(t,a,mode,type);L.neuf('missions',m.id);
  if(own){rendre();majTiroir(true);toast((type==='audit'?'Audit confié à ':'Mission créée pour ')+a.nom+(t.competence&&!a.competences.includes(t.competence)&&type!=='audit'?' (attention : compétence « '+t.competence+' » absente)':''),()=>L.annuler())}
  return m;
}
function lancerAudit(t,mode,L){
  const p=prodCourante(t);if(auditActif(t))return 'Un audit est déjà en cours pour cette tentative.';if(auditValide(t))return 'Cette tentative a déjà un audit PASS valable.';
  const a=choisirAgent(t,'audit',p?p.agent:'');
  if(!a){if(t.attente!=='audit'){t.attente='audit';noter(t,'Audit impossible : aucun autre agent disponible et autorisé');marquer('taches',t.id)}return null}
  return attribuer(t,a.id,mode,'audit',L);
}
function attributionAuto(liste){
  const L=lot();let n=0,att=0,dep=0,vous=0;
  for(const t of liste){
    const p=prodCourante(t);if(p&&ACTIVES.includes(p.statut))continue;
    if(estTestVous(t)){vous++;continue}
    L.garder('taches',t);
    if(depsBloquantes(t).length){if(t.attente&&t.attente!=='audit'){t.attente='';marquer('taches',t.id)}dep++;continue}
    const a=choisirAgent(t,'production');
    if(!a){const msg='Aucun agent disponible avec la compétence « '+(t.competence||'demandée')+' »';if(t.attente!==msg){t.attente=msg;noter(t,msg+' : signalé au Game Director');marquer('taches',t.id)}att++;continue}
    const m=attribuer(t,a.id,'auto','production',L);if(typeof m!=='string')n++;
  }
  rendre(true);majTiroir(true);
  if(!n&&!att&&!dep){toast(vous?pl(vous,'test en jeu vous est réservé','tests en jeu vous sont réservés')+' : rien à confier aux agents.':'Rien à attribuer.');return}
  toast((n?pl(n,'mission créée','missions créées'):'Aucune mission créée')+(dep?' · '+dep+' attend'+(dep>1?'ent':'')+' d’autres tâches':'')+(att?' · '+att+' sans agent compétent (voir À décider)':'')+(vous?' · '+pl(vous,'test en jeu pour vous','tests en jeu pour vous'):''),n?()=>L.annuler():null);
}
function consignes(m){
  const t=vivant('taches',m.tache)||DB.taches.get(m.tache),j=DB.jeux.get(m.jeu),a=DB.agents.get(m.agent),acts=a?a.perimetre.actions:[];
  const L=['# '+(m.type==='audit'?'Audit':'Mission')+' '+m.id+(m.tentative>1?' (tentative '+m.tentative+')':'')+' — '+m.titre,''];
  L.push('Jeu : '+(j?j.nom:'?')+(j&&j.depot?' (dépôt GitHub : '+j.depot+')':''));
  if(m.type==='audit'){const p=t&&prodCourante(t),c=m.cible||{};L.push('Tu es l’auditeur indépendant : tu vérifies le travail de '+(p?agentNom(p.agent):'un autre agent')+', tu ne le refais pas.');L.push('Travail audité : mission '+(c.mission||'?')+', tentative '+(c.tentative||'?')+(c.run?', exécution '+c.run:'')+(c.commit?', commit '+c.commit:'')+'.');if(c.pr)L.push('Pull request à vérifier : '+c.pr);if(m.branche)L.push('Branche à vérifier : '+m.branche);L.push('Si le commit de la pull request n’est plus '+(c.commit||'celui indiqué')+', arrête-toi et réponds BLOCKED : le travail a changé.');const rp=p&&[...p.messages].reverse().find(x=>x.type==='rapport');if(rp)L.push('','## Rapport du producteur ('+rp.resultat+')',rp.texte)}
  else if(m.branche)L.push('Branche de travail : '+m.branche+' (à créer à partir de la branche principale ; ne jamais écrire directement dans la branche principale)');
  if(a)L.push('Ton rôle : '+(a.role||a.nom));
  if(a&&a.consignes.trim())L.push('','## Consignes permanentes',a.consignes.trim());
  L.push('','## Périmètre autorisé','Actions permises : '+(ACTIONS.filter(x=>acts.includes(x.id)).map(x=>x.nom.toLowerCase()).join(', ')||'aucune'));
  const interdit=ACTIONS.filter(x=>!acts.includes(x.id));if(interdit.length)L.push('Interdit : '+interdit.map(x=>x.nom.toLowerCase()).join(', '));
  if(a&&a.perimetre.dossiers.length)L.push('Dossiers où tu peux travailler (et leurs sous-dossiers uniquement) : '+a.perimetre.dossiers.map(normDossier).join(', ')+'. Ne modifie rien en dehors.');
  if(t){L.push('','## Tâche',t.titre);if(t.description.trim())L.push(t.description.trim());if(t.sousTaches.length){L.push('','Étapes :');t.sousTaches.forEach(s=>L.push('- ['+(s.ok?'x':' ')+'] '+s.t))}}
  if(m.instructions.trim())L.push('','## Instructions',m.instructions.trim());
  const corr=m.messages.filter(x=>x.de==='moi'&&x.type==='instruction');if(corr.length)L.push('','## Corrections et précisions demandées',...corr.map(x=>'- '+x.texte));
  if(j&&j.decisions.length)L.push('','## Décisions validées (à respecter)',...j.decisions.map(d=>'- '+d.texte));
  if(j)L.push(...blocGdd(j,t,m));
  L.push(...blocBiblio(t,j,m));
  L.push('','## Rapport attendu','Termine ta réponse par ce rapport :','RÉSULTAT : PASS, FAIL ou BLOCKED',m.type==='audit'?'CE QUI A ÉTÉ VÉRIFIÉ : …':'CE QUI A ÉTÉ FAIT : …','COMMITS / PULL REQUEST : …','PROBLÈMES OU QUESTIONS : …');
  return L.join('\n');
}
function msgMission(m,type,texte,de,res,run){m.messages.push({id:uid(),de:de||'moi',qui:(de||'moi')==='moi'?monNom():'',type,texte,date:Date.now(),resultat:res||'',run:run||''})}
/* exécution réelle : celle de l'orchestrateur (verrou) ou un envoi à la main ; sinon on en crée une pour tracer le rapport */
function executionPour(m,run){
  let ex=run?m.executions.find(x=>x.run===run):null;if(!ex)ex=[...m.executions].reverse().find(x=>x.statut==='en_cours'&&(!x.tentative||x.tentative===m.tentative)&&(!m.verrou||!m.verrou.run||x.run===m.verrou.run));
  if(!ex&&m.verrou&&m.verrou.run)ex=[...m.executions].reverse().find(x=>x.run===m.verrou.run);
  if(!ex){const run='manuel-'+uid();ex={id:run,run,agent:m.agent,tentative:m.tentative,debut:Date.now(),fin:0,statut:'en_cours',note:'rapport enregistré à la main'};m.executions.push(ex)}
  if(!ex.tentative)ex.tentative=m.tentative;
  return ex;
}
/* rapport d'un agent : fait avancer la tâche selon le circuit */
/* un rapport n'est recevable que de la mission en cours : pas d'une mission annulée, périmée, close, en pause (exécution interrompue),
   remplacée par une autre, ni d'une exécution interrompue, terminée ou d'une ancienne tentative */
function rapportIrrecevable(m,t,run){
  const aud=m.type==='audit';
  if(m.statut==='refusee')return (aud?'l’audit':'la mission')+' a été annulé'+(aud?'':'e');
  if(m.statut==='obsolete')return 'l’audit est périmé (le travail audité a changé)';
  if(m.statut==='validee')return (aud?'l’audit':'la mission')+' est déjà clos'+(aud?'':'e');
  if(m.statut==='pause')return (aud?'l’audit':'la mission')+' est en pause, son exécution est interrompue : reprenez-l'+(aud?'e':'a')+' avant d’enregistrer un rapport';
  if(aud&&m.statut==='rapport')return 'cet audit a déjà rendu son rapport : pour un nouvel avis, confiez un nouvel audit';
  if(run){
    const ex=m.executions.find(x=>x.run===run);
    if(!ex)return 'exécution « '+run+' » inconnue';
    if(ex.statut==='interrompue')return 'l’exécution « '+run+' » a été interrompue';
    if(ex.statut!=='en_cours')return 'l’exécution « '+run+' » est déjà terminée';
    if(ex.tentative&&ex.tentative!==m.tentative)return 'l’exécution « '+run+' » appartient à la tentative '+ex.tentative+' (tentative actuelle : '+m.tentative+')';
    if(m.verrou&&m.verrou.run&&m.verrou.run!==run)return 'l’exécution « '+run+' » a été remplacée par « '+m.verrou.run+' »';
  }
  if(!t)return '';
  if(aud){
    const idx=t.missions.indexOf(m.id),suiv=auditsDe(t).find(a=>a.id!==m.id&&a.statut!=='refusee'&&(idx<0?a.cree>m.cree:t.missions.indexOf(a.id)>idx));
    if(suiv)return 'un audit plus récent ('+agentNom(suiv.agent)+') l’a remplacé';
    if(!correspond(m,prodCourante(t)))return 'le travail audité a changé depuis (autre tentative, exécution, commit, pull request ou branche)';
  }else{const p=prodCourante(t);if(p&&p.id!==m.id)return 'une autre mission de production l’a remplacée'}
  return '';
}
/* rapport d'un agent : fait avancer la tâche selon le circuit */
function rapport(m,texte,res,run){
  const L=lot(),t=vivant('taches',m.tache);L.garder('missions',m);if(t)L.garder('taches',t);
  const motif=rapportIrrecevable(m,t,run);
  if(motif){
    if(m.type==='audit'&&ACTIVES.includes(m.statut)&&m.statut!=='rapport'&&t&&!correspond(m,prodCourante(t))){m.statut='obsolete';m.verrou=null}
    msgMission(m,'a','Rapport '+(res||'')+' reçu et ignoré : '+motif+'. La tâche et son contrôle qualité ne changent pas.\n---\n'+S(texte).slice(0,3000),'moi','',run||'');
    marquer('missions',m.id);rendre();majTiroir(true);toast('Rapport ignoré : '+motif+'.',()=>L.annuler());return false;
  }
  const ex=executionPour(m,run);ex.fin=Date.now();ex.statut=res==='BLOCKED'?'bloquee':'terminee';
  msgMission(m,'rapport',texte,m.agent,res,ex.run);m.resultat=res;m.statut=res==='BLOCKED'?'bloquee':'rapport';m.verrou=null;
  const pr=(/(https:\/\/github\.com\/[^\s)]+\/pull\/\d+)/.exec(texte)||[])[1];if(pr&&!m.pr)m.pr=pr;
  const cm=(texte.match(/\b[0-9a-f]{7,40}\b/g)||[]).filter(x=>/[a-f]/.test(x)&&/\d/.test(x));if(cm.length){m.preuves.commits=uniq([...m.preuves.commits,...cm]);if(m.type==='production')m.preuves.commit=cm[cm.length-1]}
  marquer('missions',m.id);let suite='';
  if(t&&m.type==='audit'){
    const p=prodCourante(t),c=m.cible;
    t.qualite=nQ({resultat:res,note:'Audit de '+agentNom(m.agent),date:Date.now(),par:m.agent,source:'audit',mission:m.id,tentative:c.tentative,run:c.run,commit:c.commit});
    noter(t,'Audit de '+agentNom(m.agent)+' (tentative '+c.tentative+') : '+res);
    if(res==='PASS'){t.etape='validation';suite=' · la tâche attend votre validation'}
    else if(res==='FAIL'){t.etape='production';m.statut='validee';msgMission(m,'a','Audit pris en compte : correction relancée');if(p){relancer(p,'Correction demandée après l’audit de '+agentNom(m.agent)+' : '+texte.slice(0,1500),L);suite=' · '+agentNom(p.agent)+' : tentative '+p.tentative+(p.statut==='prete'?' remise en file':' à relancer')}}
    marquer('missions',m.id);marquer('taches',t.id);
  }else if(t){
    noter(t,'Rapport de '+agentNom(m.agent)+' (tentative '+m.tentative+') : '+res);
    invaliderAudits(t,'nouveau rapport du producteur',L);
    if(res==='PASS'){if(['backlog','production'].includes(t.etape))t.etape='audit';t.qualite=nQ(null);
      if(DB.studio.autoAudit&&!auditActif(t)){const a=lancerAudit(t,'auto',L);suite=a&&typeof a!=='string'?' · audit confié à '+agentNom(a.agent):' · aucun auditeur disponible'}}
    else if(res==='FAIL')t.etape='production';
    marquer('taches',t.id);
  }
  rendre();majTiroir(true);toast('Rapport enregistré : '+res+suite,()=>L.annuler());return true;
}
/* commandes d'une mission */
/* commandes d'une mission. Une mission close (validée, annulée, périmée) ne se rouvre jamais ; chaque commande n'est
   possible que depuis les statuts où elle a un sens. Renvoie true si la commande est appliquée, false sinon. */
const CLOSES=['validee','refusee','obsolete'];
const DEPUIS={lancer:['a_faire'],envoyee:['a_faire','prete'],pause:['prete','en_cours'],reprendre:['pause'],annuler:null,corriger:null,deverrouiller:null};
function commande(m,act,texte){
  if(!(act in DEPUIS)){toast('Commande inconnue.');return false}
  if(CLOSES.includes(m.statut)){toast('Mission '+nomDe(MS,m.statut).toLowerCase()+' : elle est close, aucune commande n’est possible. Créez une nouvelle mission si besoin.');return false}
  if(DEPUIS[act]&&!DEPUIS[act].includes(m.statut)){toast('Commande impossible : la mission est « '+nomDe(MS,m.statut)+' ».');return false}
  const L=lot(),t=vivant('taches',m.tache);L.garder('missions',m);if(t)L.garder('taches',t);let msg='';
  if(act==='lancer'){m.statut='prete';m.lancement='orchestrateur';msgMission(m,'a','Mission lancée : en file pour l’orchestrateur');msg='Mission en file pour l’orchestrateur'}
  else if(act==='envoyee'){m.statut='en_cours';m.lancement='manuel';const run='manuel-'+uid();m.executions.push({id:run,run,agent:m.agent,tentative:m.tentative,debut:Date.now(),fin:0,statut:'en_cours',note:'consignes envoyées à la main'});msgMission(m,'a','Consignes envoyées à la main à '+agentNom(m.agent)+' (exécution '+run+')','moi','',run);msg='Mission en cours (envoyée à la main)'}
  else if(act==='pause'){m.statut='pause';msgMission(m,'a','Mission mise en pause');msg='Mission en pause'}
  else if(act==='reprendre'){m.statut=m.lancement==='manuel'?'en_cours':m.lancement==='orchestrateur'?'prete':'a_faire';msgMission(m,'a','Mission reprise');msg='Mission reprise'}
  else if(act==='annuler'){
    m.statut='refusee';m.verrou=null;const ex=m.executions.find(x=>x.statut==='en_cours');if(ex){ex.fin=Date.now();ex.statut='interrompue'}
    msgMission(m,'a','Mission annulée'+(texte?' : '+texte:''));
    if(t){
      if(t.mission===m.id)t.mission='';
      /* annuler un audit ou une production retire aussi le contrôle qualité qui en dépendait */
      invaliderAudits(t,(m.type==='audit'?'audit':'mission de production')+' annulé'+(m.type==='audit'?'':'e'),L);
      if(m.type==='production'&&!prodCourante(t)&&['production','audit','validation'].includes(t.etape)){t.etape='backlog';t.qualite=nQ(null);noter(t,'Plus de mission de production : retour au backlog')}
      marquer('taches',t.id);
    }
    msg='Mission annulée'}
  else if(act==='corriger'){
    relancer(m,texte,L);
    if(t&&m.type==='production'){if(t.etape!=='production'){t.etape='production';noter(t,'Correction demandée à '+agentNom(m.agent))}t.qualite=nQ(null);marquer('taches',t.id)}
    if(t)invaliderAudits(t,m.type==='audit'?'audit relancé (nouvel avis demandé)':'correction demandée',L);
    msg='Correction demandée : tentative '+m.tentative+(m.statut==='prete'?' remise en file':' à relancer')}
  else if(act==='deverrouiller'){m.verrou=null;const ex=m.executions.find(x=>x.statut==='en_cours');if(ex){ex.fin=Date.now();ex.statut='interrompue'}msgMission(m,'a','Verrou retiré à la main par '+monNom());if(m.statut==='en_cours'&&m.lancement==='orchestrateur')m.statut='prete';msg='Verrou retiré'}
  marquer('missions',m.id);rendre();majTiroir(true);toast(msg,()=>L.annuler());return true;
}
function validerTache(t){return changerEtapeTache(t,'termine')}
function renvoyerProduction(t,texte){
  const L=lot();L.garder('taches',t);const p=prodCourante(t);
  t.etape='production';t.qualite=nQ(null);noter(t,'Renvoyée en production par '+monNom()+(texte?' : '+texte:''));marquer('taches',t.id);
  if(p)relancer(p,texte||'Reprendre le travail : voir les remarques de validation.',L);
  invaliderAudits(t,'renvoyée en production',L);
  rendre();majTiroir(true);toast('Renvoyée en production'+(p?' · '+agentNom(p.agent)+' : tentative '+p.tentative+(p.statut==='prete'?' remise en file':' à relancer'):''),()=>L.annuler());
}
/* ce qui demande votre intervention */
function validations(){
  const G={valider:[],rapports:[],questions:[],attente:[],preuves:[],audit:[],deps:[]};
  for(const t of vivants('taches')){
    if(t.etape==='termine')continue;
    if(t.etape==='validation'&&auditValide(t)&&!clotureBloquee(t))G.valider.push(t);
    if(depsCassees(t).length)G.deps.push(t);
    if(t.attente&&t.attente!=='audit')G.attente.push(t);
    const p=prodCourante(t);
    if(['audit','validation'].includes(t.etape)&&p&&p.resultat==='PASS'&&!auditActif(t)&&!auditValide(t))G.audit.push(t);
  }
  for(const m of vivants('missions')){
    if((m.statut==='rapport'&&m.resultat!=='PASS')||m.statut==='bloquee')G.rapports.push(m);
    const der=m.messages[m.messages.length-1];if(der&&der.type==='question'&&ACTIVES.includes(m.statut))G.questions.push(m);
    if(ACTIVES.includes(m.statut)&&((m.preuves.verif&&m.preuves.verif.statut!=='ok')||(m.type==='production'&&m.resultat==='PASS'&&preuveBloquante(m))))G.preuves.push(m);
  }
  G.total=G.valider.length+G.rapports.length+G.questions.length+G.attente.length+G.preuves.length+G.audit.length+G.deps.length;
  return G;
}
function aTraiter(){
  const L=[],auj=today(),G=validations();
  G.valider.forEach(t=>L.push({niv:2,txt:'Tâche à valider',sous:t.titre,open:'t:'+t.id,q:'PASS'}));
  G.rapports.forEach(m=>L.push({niv:3,txt:m.statut==='bloquee'?'Mission bloquée':'Rapport en échec',sous:m.titre+' · '+agentNom(m.agent),open:'m:'+m.id,q:m.resultat||'BLOCKED'}));
  G.questions.forEach(m=>L.push({niv:2,txt:'Question de '+agentNom(m.agent),sous:m.titre,open:'m:'+m.id}));
  G.preuves.forEach(m=>{const v=m.preuves.verif,st=v?v.statut:'';L.push({niv:3,txt:!v?'Pull request jamais vérifiée':st==='incomplet'?'Pull request non vérifiée en entier':st==='ok'?'Preuve de pull request à refaire':'Pull request non conforme',sous:m.titre,open:'m:'+m.id,q:st==='probleme'?'FAIL':'BLOCKED'})});
  G.deps.forEach(t=>L.push({niv:3,txt:'Dépendance supprimée ou introuvable',sous:t.titre,open:'t:'+t.id,q:'BLOCKED'}));
  G.attente.forEach(t=>L.push({niv:1,txt:'En attente',sous:t.titre+' · '+t.attente,open:'t:'+t.id}));
  G.audit.forEach(t=>L.push({niv:2,txt:'Audit à confier',sous:t.titre,open:'t:'+t.id}));
  for(const m of vivants('missions'))if(m.statut==='a_faire')L.push({niv:1,txt:'Mission à lancer ou à envoyer à '+agentNom(m.agent),sous:m.titre,open:'m:'+m.id});
  for(const t of vivants('taches'))if(t.etape!=='termine'&&t.echeance&&t.echeance<auj)L.push({niv:2,txt:'En retard de '+pl(ecart(t.echeance,auj),'jour','jours'),sous:t.titre,open:'t:'+t.id});
  for(const a of vivants('agents')){const q=quotaMoteur(a);if(a.actif&&q)L.push({niv:0,txt:a.nom+' : quota '+nomDe(MOTEURS,a.type)+' épuisé jusqu’au '+fD(q.jusqua),sous:q.note,open:'a:'+a.id})}
  return L.sort((x,y)=>y.niv-x.niv);
}
