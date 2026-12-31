/* Demandes de jeux — pilotage de la production des jeux, sans serveur.
   Les données vivent dans un dépôt GitHub PRIVÉ, en fichiers JSON lisibles par les agents et l'orchestrateur
   (voir LISEZMOI-AGENTS.md, écrit automatiquement dans ce dépôt). La clé GitHub et la copie locale des données
   sont chiffrées sur l'appareil avec le mot de passe (AES-256-GCM, clé dérivée par PBKDF2-SHA-256).
   Ce fichier est assemblé à partir du dossier src/ (voir fabriquer.sh). */
'use strict';
{
const APPV='1.5.5', LS_CFG='dj-cfg', LS_DATA='dj-data', LS_PREF='dj-pref', ITER=600000;
/* ================= outils ================= */
const $=(s,r)=>(r||document).querySelector(s), $$=(s,r)=>[...(r||document).querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=o=>JSON.parse(JSON.stringify(o));
const pad=n=>String(n).padStart(2,'0');
const dstr=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const today=()=>dstr(new Date());
const okd=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x);
const pD=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const ecart=(a,b)=>Math.round((pD(b)-pD(a))/864e5);
const fD=s=>okd(s)?pD(s).toLocaleDateString('fr-FR',{day:'numeric',month:'short'}):'';
const fAt=ms=>ms?new Date(ms).toLocaleString('fr-FR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';
const hm=d=>pad(d.getHours())+'h'+pad(d.getMinutes());
const uid=()=>{const b=crypto.getRandomValues(new Uint8Array(5));return Date.now().toString(36)+Array.from(b,x=>x.toString(36).padStart(2,'0')).join('').slice(0,7)};
const pl=(n,a,b)=>n+' '+(n>1?b:a);
const lsGet=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
const lsDel=k=>{try{localStorage.removeItem(k)}catch(e){}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const S=v=>typeof v==='string'?v:v==null?'':String(v);
const N=(v,d)=>Number.isFinite(+v)&&v!==null&&v!==''?+v:(d||0);
const A=v=>Array.isArray(v)?v:[];
const slug=s=>S(s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'tache';
const te=new TextEncoder(), td=new TextDecoder();
const u8b64=u=>{let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s)};
const b64u8=s=>{const b=atob(s);const u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u};
const rand=n=>crypto.getRandomValues(new Uint8Array(n));
const b64url=s=>s.replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64url=s=>{s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';return s};
async function kdf(pw,salt,iter){const base=await crypto.subtle.importKey('raw',te.encode(pw),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt:b64u8(salt),iterations:iter,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function chiffrer(key,str){const iv=rand(12);const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,te.encode(str)));return{iv:u8b64(iv),ct:u8b64(ct)}}
async function dechiffrer(key,o){return td.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b64u8(o.iv)},key,b64u8(o.ct)))}
const appareil=()=>window.matchMedia&&matchMedia('(pointer:coarse)').matches?'téléphone':'ordinateur';
const ghOwnerGuess=()=>/\.github\.io$/.test(location.hostname)?location.hostname.replace(/\.github\.io$/,''):'';

/* ================= référentiels ================= */
const COUL={ciel:'#8FC1DE',moutarde:'#E3A92B',sauge:'#7F9F84',rose:'#E39B9B',terracotta:'#D4704A',lavande:'#A99BD1',sable:'#C9B28A',foret:'#4F7A5A'};
const NCOUL={ciel:'bleu ciel',moutarde:'moutarde',sauge:'vert sauge',rose:'rose',terracotta:'terracotta',lavande:'lavande',sable:'sable',foret:'vert forêt'};
const AVC=['#8FC1DE','#E3A92B','#7F9F84','#E39B9B','#D4704A','#A99BD1','#C9B28A'];
const col=k=>COUL[k]||COUL.sable;
const EJ=[{id:'demande',nom:'Nouvelle demande',c:'ciel'},{id:'etude',nom:'En étude',c:'moutarde'},{id:'validee',nom:'Validée',c:'sauge'},{id:'conception',nom:'Conception',c:'rose'},{id:'dev',nom:'Développement',c:'terracotta'},{id:'tests',nom:'Tests',c:'lavande'},{id:'publie',nom:'Publié',c:'foret'}];
const ET=[{id:'backlog',nom:'Backlog',c:'sable'},{id:'production',nom:'Production',c:'terracotta'},{id:'audit',nom:'Audit',c:'lavande'},{id:'validation',nom:'Validation',c:'moutarde'},{id:'termine',nom:'Terminé',c:'foret'}];
const MS=[{id:'a_faire',nom:'À lancer',c:'ciel'},{id:'prete',nom:'En file',c:'sauge'},{id:'en_cours',nom:'En cours',c:'terracotta'},{id:'pause',nom:'En pause',c:'sable'},{id:'rapport',nom:'Rapport reçu',c:'lavande'},{id:'bloquee',nom:'Bloquée',c:'moutarde'},{id:'validee',nom:'Validée',c:'foret'},{id:'refusee',nom:'Annulée',c:'sable'},{id:'obsolete',nom:'Périmée',c:'sable'}];
const ACTIVES=['a_faire','prete','en_cours','pause','rapport','bloquee'];
const MTYPES=[{id:'production',nom:'Production',c:'terracotta'},{id:'audit',nom:'Audit',c:'lavande'}];
const CATS=['Personnages','Animations','Vêtements','Équipements','Véhicules','Bâtiments','Environnements','Composants Unity','Interface','Audio'];
const AST=[{id:'en_cours',nom:'En préparation',c:'ciel'},{id:'valide',nom:'Validé',c:'foret'},{id:'obsolete',nom:'Obsolète',c:'sable'}];
const MOTEURS=[{id:'claude',nom:'Claude'},{id:'codex',nom:'Codex'},{id:'chatgpt',nom:'ChatGPT'}];
const PRI=[{id:'basse',nom:'Basse',c:'sauge'},{id:'normale',nom:'Normale',c:'ciel'},{id:'haute',nom:'Haute',c:'moutarde'},{id:'urgente',nom:'Urgente',c:'terracotta'}];
const PLATS=['Roblox','Unity PC','Téléphone','Navigateur web','Console','Autre'];
const GENRES=['Action','Aventure','Course','Plateforme','Puzzle','RPG','Simulation','Stratégie','Horreur','Sport','Bac à sable'];
/* « Test en jeu (vous) » : tâche que vous faites vous-même dans Unity, jamais confiée à un agent */
const COMP_VOUS='Test en jeu (vous)';
const COMPS=['Coordination','Game design','Code','Intégration Unity','Graphismes 3D','Animation','Son','Interface','Tests','Écriture',COMP_VOUS];
const COMPS_AGENT=COMPS.filter(c=>c!==COMP_VOUS);
/* recette Unity : ce que vous vérifiez vous-même avant de valider une tâche qui a modifié le jeu */
const RECETTE_DEF=['Le projet s’ouvre dans Unity sans erreur dans la console','La scène se lance (Play) et la fonction marche comme décrit','Conforme au cahier des charges et aux décisions','Rien d’autre n’a été cassé'];
const RECETTE_SIMPLE='J’ai relu le résultat : il est conforme à la demande';
const ACTIONS=[{id:'lire',nom:'Lire le code'},{id:'ecrire',nom:'Modifier le code'},{id:'branche',nom:'Créer des branches'},{id:'pr',nom:'Ouvrir des pull requests'},{id:'fusion',nom:'Fusionner dans la branche principale'},{id:'gdd',nom:'Modifier le cahier des charges'},{id:'build',nom:'Publier une build'}];
const TYPES=[{id:'claude',nom:'Claude'},{id:'codex',nom:'Codex'},{id:'chatgpt',nom:'ChatGPT'},{id:'humain',nom:'Humain'},{id:'autre',nom:'Autre IA'}];
const ROLES=['Game Director','Développeur','Concepteur','Graphiste 3D','Animateur','Testeur','Rédacteur'];
const QR=['PASS','FAIL','BLOCKED'];
const QRN={PASS:'Réussi',FAIL:'À corriger',BLOCKED:'Bloqué'};
const CL_DEF={demande:[],etude:['Lire la demande et le pitch','Vérifier que le projet est faisable','Estimer le temps de travail'],validee:['Choisir le moteur (Roblox, Unity…)','Créer le dépôt GitHub du jeu','Fixer les jalons de la feuille de route'],conception:['Écrire le cahier des charges (GDD)','Dessiner les croquis et maquettes','Lister les graphismes, animations et sons'],dev:['Faire un prototype jouable','Intégrer les graphismes et les sons','Préparer une première build'],tests:['Tester sur PC','Tester sur téléphone','Corriger les bugs trouvés'],publie:['Publier le jeu','Annoncer la sortie']};
const byId=(l,id)=>l.find(x=>x.id===id);
const nomDe=(l,id)=>(byId(l,id)||l[0]).nom;
const chipDe=(l,id)=>{const e=byId(l,id)||l[0];return `<span class="chip" style="--c:${col(e.c)}">${esc(e.nom)}</span>`};
const chipQ=r=>QR.includes(r)?`<span class="chip q-${r}" title="${r}">${QRN[r]}</span>`:'';
const ini=n=>S(n).trim().split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase()||'?';
const hc=n=>{let h=0;for(const ch of S(n))h=(h*31+ch.charCodeAt(0))>>>0;return AVC[h%AVC.length]};
const av=(n,cls)=>`<span class="av${cls?' '+cls:''}" style="--c:${hc(n)}" title="${esc(n)}">${esc(ini(n))}</span>`;
const ICO={cal:'<svg class="i" viewBox="0 0 24 24" aria-hidden="true" style="width:1rem;height:1rem"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',sub:'<svg class="i" viewBox="0 0 24 24" aria-hidden="true" style="width:1rem;height:1rem"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>',fus:'<svg class="i" viewBox="0 0 24 24" aria-hidden="true" style="width:1rem;height:1rem"><path d="M4 12 20 4l-5 16-3.5-6.5z"/></svg>',ok:'<svg class="i" viewBox="0 0 24 24" aria-hidden="true" style="width:1.1rem;height:1.1rem;color:var(--brand)"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',x:'<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'};


const ICO2={dep:'<svg class="i" viewBox="0 0 24 24" aria-hidden="true" style="width:1rem;height:1rem"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',alerte:'<svg class="i" viewBox="0 0 24 24" aria-hidden="true" style="width:1rem;height:1rem"><path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.5h.01"/></svg>',verrou:'<svg class="i" viewBox="0 0 24 24" aria-hidden="true" style="width:1rem;height:1rem"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>'};
/* modèle de projet proposé par défaut (dépendances = numéros des tâches de ce modèle, à partir de 0) */
const MODELE_DEF={id:'standard',nom:'Standard StudioIA',sections:['Direction','Game Design','Technique','Direction artistique','Personnages','Environnement','Équipements','Développement','Audio','Interface','QA','Distribution'],taches:[
 {s:'Direction',t:'Écrire la vision et les objectifs',c:'Coordination',d:[]},
 {s:'Direction',t:'Établir la feuille de route',c:'Coordination',d:[0]},
 {s:'Game Design',t:'Décrire le gameplay et les mécaniques',c:'Game design',d:[0]},
 {s:'Game Design',t:'Équilibrage',c:'Game design',d:[2]},
 {s:'Technique',t:'Architecture Unity, packages et dépôt Git',c:'Code',d:[2]},
 {s:'Direction artistique',t:'Style graphique et références',c:'Game design',d:[0]},
 {s:'Personnages',t:'Modélisation des personnages',c:'Graphismes 3D',d:[5]},
 {s:'Personnages',t:'Vêtements des personnages',c:'Graphismes 3D',d:[6]},
 {s:'Personnages',t:'Rig et animations',c:'Animation',d:[7]},
 {s:'Environnement',t:'Cartes, bâtiments et végétation',c:'Graphismes 3D',d:[5]},
 {s:'Équipements',t:'Objets, véhicules et accessoires',c:'Graphismes 3D',d:[5]},
 {s:'Développement',t:'Programmation du gameplay',c:'Code',d:[2,4]},
 {s:'Développement',t:'Intégration des assets dans Unity',c:'Intégration Unity',d:[8,9,10,11]},
 {s:'Audio',t:'Musique et effets sonores',c:'Son',d:[2]},
 {s:'Interface',t:'HUD, menus et ergonomie',c:'Interface',d:[2,5]},
 {s:'QA',t:'Tests fonctionnels et performances',c:'Tests',d:[12,13,14]},
 {s:'QA',t:'Test en jeu dans Unity (vous)',c:COMP_VOUS,d:[15]},
 {s:'Distribution',t:'Builds et publication',c:'Coordination',d:[16]}
]};

/* ================= normalisation (les fichiers peuvent venir des agents) =================
   Les champs connus sont vérifiés ; les champs inconnus (ajoutés par l'orchestrateur ou un agent)
   sont conservés tels quels, à tous les niveaux, pour ne jamais effacer leurs informations. */
const objP=o=>o&&typeof o==='object'&&!Array.isArray(o);
const X=(o,n)=>{const r={};if(objP(o))for(const k of Object.keys(o))if(!(k in n)&&k!=='__proto__'&&k!=='constructor'&&k!=='prototype')r[k]=o[k];return Object.assign(r,n)};
const nFil=a=>A(a).filter(objP).map(o=>X(o,{id:S(o.id)||uid(),date:N(o.date),qui:S(o.qui),texte:S(o.texte),type:o.type==='c'?'c':'a',src:S(o.src),run:S(o.run)})).slice(-400);
const nPri=v=>PRI.some(p=>p.id===v)?v:'normale';
const nQ=q=>{q=objP(q)?q:{};return X(q,{resultat:QR.includes(q.resultat)?q.resultat:'',note:S(q.note),date:N(q.date),par:S(q.par),source:q.source==='audit'?'audit':q.source==='manuel'?'manuel':'',mission:S(q.mission),tentative:N(q.tentative),run:S(q.run),commit:S(q.commit)})};
const uniq=a=>[...new Set(A(a).map(S).filter(Boolean))];
function nModele(m){m=objP(m)?m:{};return X(m,{id:S(m.id)||uid(),nom:S(m.nom).slice(0,80)||'Modèle',sections:A(m.sections).map(S).map(s=>s.trim()).filter(Boolean).slice(0,40),
  taches:A(m.taches).filter(objP).slice(0,200).map(x=>X(x,{s:S(x.s),t:S(x.t).slice(0,200),c:S(x.c),d:A(x.d).map(Number).filter(n=>Number.isInteger(n)&&n>=0)})).filter(x=>x.t)})}
function nStudio(o){
  o=objP(o)?o:{};const cl={};EJ.forEach(e=>{cl[e.id]=Array.isArray(o.checklists&&o.checklists[e.id])?o.checklists[e.id].map(S).map(s=>s.trim()).filter(Boolean).slice(0,30):clone(CL_DEF[e.id])});
  const q={};MOTEURS.forEach(m=>{const x=objP(o.quotas)&&objP(o.quotas[m.id])?o.quotas[m.id]:{};q[m.id]=X(x,{jusqua:okd(x.jusqua)?x.jusqua:'',note:S(x.note)})});
  return X(o,{v:3,checklists:X(o.checklists,cl),autoTaches:o.autoTaches!==false,autoAudit:o.autoAudit!==false,gameDirector:S(o.gameDirector),modeles:Array.isArray(o.modeles)?o.modeles.map(nModele):[clone(MODELE_DEF)],quotas:X(o.quotas,q),dossierImages:S(o.dossierImages).trim().slice(0,260),recette:Array.isArray(o.recette)?o.recette.map(S).map(s=>s.trim()).filter(Boolean).slice(0,20):RECETTE_DEF.slice(),protocole:N(o.protocole),maj:N(o.maj)});
}
function nJeu(o,id){return X(o,{id,nom:S(o.nom).slice(0,120)||'Sans nom',depot:S(o.depot),couleur:COUL[o.couleur]?o.couleur:'sauge',etape:EJ.some(e=>e.id===o.etape)?o.etape:'demande',description:S(o.description),demandeur:S(o.demandeur),plateforme:S(o.plateforme),genre:S(o.genre),priorite:nPri(o.priorite),echeance:okd(o.echeance)?o.echeance:'',gdd:S(o.gdd),modele:S(o.modele),gddFichier:S(o.gddFichier).trim().replace(/\\/g,'/').replace(/^\/+/,'').slice(0,300),gddSource:objP(o.gddSource)?X(o.gddSource,{date:N(o.gddSource.date),sha:S(o.gddSource.sha),octets:N(o.gddSource.octets),chemin:S(o.gddSource.chemin)}):null,
  decisions:A(o.decisions).filter(objP).map(d=>X(d,{id:S(d.id)||uid(),texte:S(d.texte),date:okd(d.date)?d.date:'',par:S(d.par)})),
  jalons:A(o.jalons).filter(objP).map(j=>X(j,{id:S(j.id)||uid(),nom:S(j.nom),date:okd(j.date)?j.date:'',fait:!!j.fait,depend:S(j.depend)})),
  builds:A(o.builds).filter(objP).map(b=>X(b,{id:S(b.id)||uid(),version:S(b.version),date:okd(b.date)?b.date:'',lien:S(b.lien),resultat:QR.includes(b.resultat)?b.resultat:'',note:S(b.note)})),
  sections:A(o.sections).map(S).map(s=>s.trim()).filter(Boolean).slice(0,40),ordre:N(o.ordre),fil:nFil(o.fil),cree:N(o.cree,Date.now()),maj:N(o.maj),supprime:N(o.supprime)})}
function nTache(o,id){return X(o,{id,jeu:S(o.jeu),section:S(o.section),titre:S(o.titre).slice(0,200)||'Sans titre',description:S(o.description),etape:ET.some(e=>e.id===o.etape)?o.etape:'backlog',priorite:nPri(o.priorite),competence:S(o.competence),debut:okd(o.debut)?o.debut:'',echeance:okd(o.echeance)?o.echeance:'',responsable:S(o.responsable),
  dependDe:uniq(o.dependDe).filter(x=>x!==id),attente:S(o.attente),
  sousTaches:A(o.sousTaches).filter(objP).map(s=>X(s,{id:S(s.id)||uid(),t:S(s.t),ok:!!s.ok})),qualite:nQ(o.qualite),recette:objP(o.recette)?X(o.recette,{date:N(o.recette.date),par:S(o.recette.par),mission:S(o.recette.mission),tentative:N(o.recette.tentative),commit:S(o.recette.commit),points:A(o.recette.points).map(S).filter(Boolean).slice(0,20),note:S(o.recette.note)}):null,mission:S(o.mission),missions:uniq(o.missions),ordre:N(o.ordre),fil:nFil(o.fil),cree:N(o.cree,Date.now()),maj:N(o.maj),supprime:N(o.supprime)})}
function nAgent(o,id){const p=objP(o.perimetre)?o.perimetre:{};return X(o,{id,nom:S(o.nom).slice(0,60)||'Agent',type:TYPES.some(t=>t.id===o.type)?o.type:'autre',role:S(o.role),competences:A(o.competences).map(S).filter(Boolean),actif:o.actif!==false,disponible:o.disponible!==false,quotaJusqua:okd(o.quotaJusqua)?o.quotaJusqua:'',quotaNote:S(o.quotaNote),compteGithub:S(o.compteGithub).replace(/^@/,''),
  perimetre:X(p,{jeux:Array.isArray(p.jeux)?p.jeux.map(S):['*'],dossiers:A(p.dossiers).map(S).map(s=>s.trim()).filter(Boolean),actions:A(p.actions).map(S).filter(a=>ACTIONS.some(x=>x.id===a))}),consignes:S(o.consignes),fil:nFil(o.fil),cree:N(o.cree,Date.now()),maj:N(o.maj),supprime:N(o.supprime)})}
function nFusionHumaine(f){return objP(f)?X(f,{pr:S(f.pr),mission:S(f.mission),tentative:N(f.tentative),agent:S(f.agent),commit:S(f.commit),shaFusion:S(f.shaFusion),parGithub:S(f.parGithub),dateFusion:S(f.dateFusion),brancheCible:S(f.brancheCible),confirmePar:S(f.confirmePar),confirmeLe:N(f.confirmeLe)}):null}
function nMission(o,id){
  const v=objP(o.verrou)&&o.verrou.par?X(o.verrou,{par:S(o.verrou.par),run:S(o.verrou.run),jusqua:N(o.verrou.jusqua)}):null;
  const pr=objP(o.preuves)?o.preuves:{},vf=objP(pr.verif)?pr.verif:null,c=objP(o.cible)?o.cible:null;
  const st=vf?(['ok','probleme','incomplet'].includes(vf.statut)?vf.statut:vf.ok?'ok':'probleme'):'';
  return X(o,{id,type:o.type==='audit'?'audit':'production',tache:S(o.tache),jeu:S(o.jeu),agent:S(o.agent),titre:S(o.titre).slice(0,200)||'Mission',instructions:S(o.instructions),statut:MS.some(s=>s.id===o.statut)?o.statut:'a_faire',mode:o.mode==='auto'?'auto':'manuel',priorite:nPri(o.priorite),tentative:Math.max(1,N(o.tentative,1)),
  lancement:['orchestrateur','manuel'].includes(o.lancement)?o.lancement:'',
  cible:c?X(c,{mission:S(c.mission),tentative:N(c.tentative),run:S(c.run),commit:S(c.commit),pr:S(c.pr),branche:S(c.branche)}):null,
  branche:S(o.branche),pr:S(o.pr),resultat:QR.includes(o.resultat)?o.resultat:'',verrou:v,
  executions:A(o.executions).filter(objP).map(x=>X(x,{id:S(x.id||x.run)||uid(),run:S(x.run),agent:S(x.agent),tentative:N(x.tentative),debut:N(x.debut),fin:N(x.fin),statut:S(x.statut),note:S(x.note)})).slice(-50),
  preuves:X(pr,{commits:A(pr.commits).map(S).filter(Boolean).slice(0,50),commit:S(pr.commit),verif:vf?X(vf,{date:N(vf.date),ok:st==='ok',statut:st,pr:S(vf.pr),commit:S(vf.commit),base:S(vf.base),tete:S(vf.tete),auteur:S(vf.auteur),fichiers:N(vf.fichiers),attendus:N(vf.attendus),horsPerimetre:A(vf.horsPerimetre).map(S).slice(0,50),problemes:A(vf.problemes).map(S).slice(0,20),fusionHumaine:nFusionHumaine(vf.fusionHumaine),natureLivraison:['document','technique','editmode','unity'].includes(vf.natureLivraison)?vf.natureLivraison:''}):null}),
  messages:A(o.messages).filter(objP).map(x=>X(x,{id:S(x.id)||uid(),de:S(x.de)||'moi',qui:S(x.qui),type:['instruction','reponse','rapport','question','a'].includes(x.type)?x.type:'reponse',texte:S(x.texte),date:N(x.date),resultat:QR.includes(x.resultat)?x.resultat:'',run:S(x.run)})).slice(-400),cree:N(o.cree,Date.now()),maj:N(o.maj),supprime:N(o.supprime)});
}
function nAsset(o,id){const t=objP(o.test)?o.test:{};return X(o,{id,nom:S(o.nom).slice(0,120)||'Asset',categorie:CATS.includes(o.categorie)?o.categorie:CATS[0],version:S(o.version),auteur:S(o.auteur),licence:S(o.licence),source:S(o.source),lien:/^https:\/\//.test(S(o.lien))?S(o.lien):'',media:/^medias\/[A-Za-z0-9_-]{1,64}\.(jpg|png)$/.test(S(o.media))?S(o.media):'',
  triangles:Math.max(0,Math.round(N(o.triangles))),lods:S(o.lods),unity:S(o.unity),test:X(t,{resultat:QR.includes(t.resultat)?t.resultat:'',note:S(t.note),date:N(t.date)}),projets:uniq(o.projets),tags:uniq(o.tags),statut:AST.some(s=>s.id===o.statut)?o.statut:'en_cours',description:S(o.description),tache:S(o.tache),chemin:S(o.chemin).trim().replace(/\\/g,'/').replace(/^\/+|\/+$/g,'').slice(0,300),scan:N(o.scan),
  fichiers:A(o.fichiers).filter(objP).slice(0,300).map(f=>X(f,{nom:S(f.nom).slice(0,200),octets:Math.max(0,N(f.octets)),empreinte:/^[0-9a-f]{64}$/.test(S(f.empreinte))?S(f.empreinte):'',l:N(f.l),h:N(f.h),manquant:!!f.manquant})).filter(f=>f.nom),fil:nFil(o.fil),cree:N(o.cree,Date.now()),maj:N(o.maj),supprime:N(o.supprime)})}
function nPc(o){o=objP(o)?o:{};return X(o,{date:N(o.date),machine:S(o.machine),outils:A(o.outils).filter(objP).map(t=>X(t,{nom:S(t.nom),ok:!!t.ok,detail:S(t.detail)})).slice(0,20)})}
const NORM={jeux:nJeu,taches:nTache,agents:nAgent,missions:nMission,assets:nAsset};
const COLS=['jeux','taches','agents','missions','assets'];
const NOMCOL={jeux:'Jeu',taches:'Tâche',agents:'Agent',missions:'Mission',assets:'Asset',studio:'Réglages du studio'};
/* ================= état ================= */
let CFG=null, KEY=null, TOKEN='', TOKEN_JEUX='';
const DB={studio:nStudio(null),pc:null,jeux:new Map(),taches:new Map(),agents:new Map(),missions:new Map(),assets:new Map()};
/* sha : version connue sur GitHub ; base : dernière version commune (sert à fusionner champ par champ) */
const META={sha:{},base:{},dirty:new Set(),del:new Map(),ver:{}};
let REV=0, REV_VU=-1;
let PREF={};try{PREF=JSON.parse(lsGet(LS_PREF)||'{}')||{}}catch(e){PREF={}}
const sauverPref=()=>lsSet(LS_PREF,JSON.stringify(PREF));
const monNom=()=>S(PREF.nom).trim()||'Moi';
const chargerCfg=()=>{try{CFG=JSON.parse(lsGet(LS_CFG)||'null')}catch(e){CFG=null}};
const sauverCfg=()=>lsSet(LS_CFG,JSON.stringify(CFG));
const pathOf=(c,id)=>c==='studio'?'studio.json':c+'/'+id+'.json';
function parsePath(p){if(p==='studio.json')return{col:'studio'};if(p==='pc/etat.json')return{col:'pc'};const m=/^(jeux|taches|agents|missions|assets)\/([A-Za-z0-9_-]{1,64})\.json$/.exec(p);return m?{col:m[1],id:m[2]}:null}
const objet=q=>q.col==='studio'?DB.studio:q.col==='pc'?null:DB[q.col].get(q.id);
const vivants=c=>[...DB[c].values()].filter(x=>!x.supprime);
const vivant=(c,id)=>{const o=DB[c].get(id);return o&&!o.supprime?o:null};
/* copie locale chiffrée avec la clé du mot de passe (les autres applis de la même adresse ne peuvent pas la lire) */
let persistP=Promise.resolve();
function persisterNow(){
  if(!KEY)return persistP;
  const o={v:2,studio:DB.studio,pc:DB.pc,meta:{sha:META.sha,base:META.base,dirty:[...META.dirty],del:[...META.del]}};COLS.forEach(c=>o[c]=[...DB[c].values()]);
  const txt=JSON.stringify(o),k=KEY;
  persistP=persistP.then(async()=>{try{const e=await chiffrer(k,txt);lsSet(LS_DATA,JSON.stringify({v:2,enc:e}))}catch(x){}});
  return persistP;
}
let tPers=null;const persister=()=>{clearTimeout(tPers);tPers=setTimeout(persisterNow,250)};
function viderDB(){DB.studio=nStudio(null);DB.pc=null;COLS.forEach(c=>DB[c].clear());META.sha={};META.base={};META.dirty=new Set();META.del=new Map();META.ver={};REV++}
async function chargerData(){
  viderDB();let o=null,ancien=false;
  try{const raw=JSON.parse(lsGet(LS_DATA)||'null');if(raw&&raw.enc){o=JSON.parse(await dechiffrer(KEY,raw.enc))}else if(raw){o=raw;ancien=true}}catch(e){o=null}
  if(!o)return;
  DB.studio=nStudio(o.studio);DB.pc=o.pc?nPc(o.pc):null;
  COLS.forEach(c=>A(o[c]).forEach(x=>{if(x&&x.id){const n=NORM[c](x,S(x.id));DB[c].set(n.id,n)}}));
  const m=o.meta||{};META.sha=m.sha&&typeof m.sha==='object'?m.sha:{};META.base=m.base&&typeof m.base==='object'?m.base:{};META.dirty=new Set(A(m.dirty));META.del=new Map(A(m.del));REV++;
  if(ancien)await persisterNow();
}
/* une modification locale : à enregistrer puis à envoyer */
function marquer(c,id){const p=pathOf(c,id);const o=c==='studio'?DB.studio:DB[c].get(id);if(!o)return;o.maj=Date.now();META.dirty.add(p);META.ver[p]=(META.ver[p]||0)+1;REV++;persister();planSync()}
/* suppression douce : l'élément part à la corbeille (restaurable pendant 30 jours) */
function retirer(c,id){const o=DB[c].get(id);if(!o)return;o.supprime=Date.now();marquer(c,id)}
function purger(c,id){const p=pathOf(c,id);DB[c].delete(id);META.dirty.delete(p);delete META.base[p];if(META.sha[p]){META.del.set(p,META.sha[p]);delete META.sha[p]}REV++;persister();planSync()}
function restaurer(c,o){const p=pathOf(c,o.id);DB[c].set(o.id,NORM[c](o,o.id));if(META.del.has(p)){META.sha[p]=META.del.get(p);META.del.delete(p)}marquer(c,o.id)}
const tPlan={};function planifier(c,id){const k=c+':'+id;clearTimeout(tPlan[k]);tPlan[k]=setTimeout(()=>{delete tPlan[k];marquer(c,id)},700)}
function viderPlans(){for(const k of Object.keys(tPlan)){clearTimeout(tPlan[k]);delete tPlan[k];const [c,id]=k.split(':');if(COLS.includes(c))marquer(c,id)}}
function noter(o,texte,type){o.fil.push({id:uid(),date:Date.now(),qui:monNom(),texte,type:type==='c'?'c':'a',src:appareil(),run:''});if(o.fil.length>400)o.fil=o.fil.slice(-400)}
const byOrd=(a,b)=>a.ordre-b.ordre||a.cree-b.cree;
const ordreFin=(c,f)=>{const l=vivants(c).filter(f);return l.length?Math.max(...l.map(x=>x.ordre))+1000:1000};
const tachesDe=jid=>vivants('taches').filter(t=>t.jeu===jid);
const missionsDe=tid=>vivants('missions').filter(m=>m.tache===tid).sort((a,b)=>a.cree-b.cree);
const agentNom=id=>id==='moi'?monNom():id==='orchestrateur'?'Orchestrateur':(DB.agents.get(id)||{}).nom||'';
const jeuxTries=()=>vivants('jeux').sort((a,b)=>a.nom.localeCompare(b.nom,'fr'));
const agentsTries=()=>vivants('agents').sort((a,b)=>a.nom.localeCompare(b.nom,'fr'));
const quotaMoteur=a=>{const q=DB.studio.quotas[a.type];return q&&q.jusqua&&q.jusqua>=today()?q:null};
const dispo=a=>a.actif&&!a.supprime&&a.disponible&&!(a.quotaJusqua&&a.quotaJusqua>=today())&&!quotaMoteur(a);
const autorise=(a,jeu)=>a.perimetre.jeux.includes('*')||a.perimetre.jeux.includes(jeu);
const charge=aid=>vivants('missions').filter(m=>m.agent===aid&&['a_faire','prete','en_cours','pause'].includes(m.statut)).length;
/* ================= synchronisation GitHub ================= */
const SY={st:'off',msg:'',at:0,run:false,again:false,timer:null};
const R=()=>'/repos/'+encodeURIComponent(CFG.owner)+'/'+encodeURIComponent(CFG.repo);
const encP=p=>p.split('/').map(encodeURIComponent).join('/');
function erreur(code,st){const e=new Error(code);e.code=code;e.st=st;return e}
const MSG={net:'Pas de connexion à GitHub pour l’instant : la synchro reprendra toute seule.',auth:'Clé d’écriture GitHub refusée ou expirée : Réglages → GitHub → « Changer la clé d’écriture ».',perm:'La clé n’a pas le droit d’écrire dans le dépôt : sur GitHub, donnez-lui « Contents : Read and write » sur studio-pilotage.',norepo:'Dépôt introuvable : vérifiez son nom et que la clé y a bien accès.',rate:'GitHub limite les demandes : nouvel essai dans quelques minutes.',http:'GitHub a répondu une erreur inattendue : nouvel essai bientôt.',public:'Ce dépôt est PUBLIC : tout le monde pourrait lire vos données. Sur GitHub, rendez-le privé (Settings → Danger Zone → Change visibility).'};
/* appel à l'API GitHub ; respecte « Retry-After » une fois en cas de limitation */
async function api(path,opt,tok){
  opt=opt||{};
  for(let essai=0;essai<2;essai++){
    const sig=typeof AbortSignal!=='undefined'&&AbortSignal.timeout?AbortSignal.timeout(25000):undefined;let r;
    try{r=await fetch('https://api.github.com'+path,{method:opt.method||'GET',cache:'no-store',headers:Object.assign({'Authorization':'Bearer '+(tok||TOKEN),'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},opt.body?{'Content-Type':'application/json'}:{}),body:opt.body?JSON.stringify(opt.body):undefined,signal:sig})}catch(e){throw erreur('net')}
    let j=null;try{j=await r.json()}catch(e){}
    if((r.status===429||r.status===403&&/rate limit/i.test(j&&j.message||''))&&essai===0){const ra=Math.min(60,N(r.headers.get('retry-after'),20));await sleep(ra*1000);continue}
    return{status:r.status,j};
  }
}
function echec(r,ctx){if(r.status===401)throw erreur('auth');if(r.status===403||r.status===429)throw erreur(r.status===429||/rate limit/i.test(r.j&&r.j.message||'')?'rate':'perm');if(r.status===404)throw erreur(ctx==='repo'?'norepo':'perm');throw erreur('http',r.status)}
const decode=b=>JSON.parse(td.decode(b64u8(S(b).replace(/\s/g,''))));
const encode=o=>u8b64(te.encode(JSON.stringify(o,null,2)+'\n'));
async function branche(){if(CFG.branch)return CFG.branch;const r=await api(R());if(r.status!==200)echec(r,'repo');if(r.j&&r.j.private===false)throw erreur('public');CFG.branch=S(r.j&&r.j.default_branch)||'main';sauverCfg();return CFG.branch}
async function pool(list,n,fn){let i=0;await Promise.all(Array.from({length:Math.min(n,list.length)},async()=>{while(i<list.length){const k=i++;await fn(list[k])}}))}
/* fusion à trois voies : on garde chaque changement fait d'un côté ; si les deux côtés ont changé le même champ, le plus récent gagne */
const egal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const objPlat=x=>x&&typeof x==='object'&&!Array.isArray(x);
const listeIds=x=>Array.isArray(x)&&x.length>0&&x.every(e=>objPlat(e)&&typeof e.id==='string'&&e.id);
function merge3(base,loc,rem,locGagne){
  if(egal(loc,rem))return loc;
  if(base!==undefined&&egal(loc,base))return rem;
  if(base!==undefined&&egal(rem,base))return loc;
  if(objPlat(loc)&&objPlat(rem)){
    const b=objPlat(base)?base:undefined,out={};
    const has=(o,k)=>!!o&&Object.prototype.hasOwnProperty.call(o,k);
    for(const k of new Set([...Object.keys(rem),...Object.keys(loc)])){
      const hB=has(b,k),hL=has(loc,k),hR=has(rem,k);
      /* champ ajouté d'un seul côté (par exemple par l'orchestrateur) : toujours conservé */
      if(!hB&&!hL){out[k]=rem[k];continue}
      if(!hB&&!hR){out[k]=loc[k];continue}
      const v=merge3(hB?b[k]:undefined,loc[k],rem[k],locGagne);if(v!==undefined)out[k]=v}
    return out;
  }
  const lI=listeIds(loc)||Array.isArray(loc)&&!loc.length,rI=listeIds(rem)||Array.isArray(rem)&&!rem.length;
  if(Array.isArray(loc)&&Array.isArray(rem)&&lI&&rI&&(loc.length||rem.length)){
    const bM=new Map(A(base).filter(objPlat).map(e=>[e.id,e])),lM=new Map(loc.map(e=>[e.id,e])),rM=new Map(rem.map(e=>[e.id,e])),out=[];
    for(const id of new Set([...rM.keys(),...lM.keys()])){
      const b=bM.get(id),l=lM.get(id),r=rM.get(id);
      if(l&&r)out.push(merge3(b,l,r,locGagne));
      else if(l){if(!(b&&egal(b,l)))out.push(l)}
      else if(r){if(!(b&&egal(b,r)))out.push(r)}
    }
    if(out.length&&out.every(e=>typeof e.date==='number'))out.sort((x,y)=>x.date-y.date);
    return out;
  }
  if(Array.isArray(loc)&&Array.isArray(rem)&&loc.every(x=>typeof x!=='object')&&rem.every(x=>typeof x!=='object')){
    const b=new Set(A(base)),res=new Set(rem);loc.forEach(x=>res.add(x));for(const x of b){if(!loc.includes(x)||!rem.includes(x))res.delete(x)}return [...res];
  }
  return locGagne?loc:rem;
}
function fusionner(p,loc,rem){
  const q=parsePath(p),base=META.base[p];
  const m=merge3(base,loc,rem,(loc.maj||0)>=(rem.maj||0));m.maj=Math.max(N(loc.maj),N(rem.maj));
  return q.col==='studio'?nStudio(m):NORM[q.col](m,q.id);
}
function appliquer(p,o,sha){
  const q=parsePath(p);if(!q)return;
  if(!o||typeof o!=='object'||Array.isArray(o)){META.sha[p]=sha;return}
  if(q.col==='pc'){DB.pc=nPc(o);META.sha[p]=sha;REV++;return}
  const n=q.col==='studio'?nStudio(o):NORM[q.col](o,q.id),loc=objet(q);
  if(META.dirty.has(p)&&loc){const m=fusionner(p,loc,n);if(q.col==='studio')DB.studio=m;else DB[q.col].set(q.id,m)}
  else{if(q.col==='studio')DB.studio=n;else DB[q.col].set(q.id,n)}
  META.base[p]=clone(n);META.sha[p]=sha;REV++;
}
let LISEZ_SHA='';
async function tirer(){
  const br=await branche();
  const t=await api(R()+'/git/trees/'+encodeURIComponent(br)+'?recursive=1');
  let arbre=[];if(t.status===200)arbre=A(t.j&&t.j.tree);else if(t.status!==409)echec(t,'repo');
  const dist=new Map();LISEZ_SHA='';
  for(const e of arbre){if(e.type!=='blob')continue;if(e.path==='LISEZMOI-AGENTS.md')LISEZ_SHA=e.sha;if(parsePath(e.path))dist.set(e.path,e.sha)}
  const aLire=[...dist].filter(([p,s])=>META.sha[p]!==s&&!META.del.has(p));
  await pool(aLire,3,async([p,s])=>{const b=await api(R()+'/git/blobs/'+s);if(b.status!==200)echec(b);let o=null;try{o=decode(b.j.content)}catch(e){o=null}appliquer(p,o,s)});
  for(const p of Object.keys(META.sha))if(!dist.has(p)&&!META.dirty.has(p)){const q=parsePath(p);if(q&&q.col==='pc')DB.pc=null;else if(q&&q.col!=='studio')DB[q.col].delete(q.id);delete META.sha[p];delete META.base[p];REV++}
  if(!dist.has('studio.json')&&!META.dirty.has('studio.json'))marquer('studio');
  /* corbeille : suppression définitive après 30 jours */
  const lim=Date.now()-30*864e5;for(const c of COLS)for(const o of [...DB[c].values()])if(o.supprime&&o.supprime<lim)purger(c,o.id);
}
const msgCommit=(p,o)=>{const q=parsePath(p);const n=o&&(o.nom||o.titre)?' « '+S(o.nom||o.titre).slice(0,60)+' »':'';return (NOMCOL[q.col]||p)+n+(o&&o.supprime?' (corbeille)':'')+' — depuis '+appareil()};
async function ecrireFichier(p,o,sha,br){const body={message:msgCommit(p,o),content:encode(o),branch:br};if(sha)body.sha=sha;return api(R()+'/contents/'+encP(p),{method:'PUT',body})}
async function pousser(){
  const br=await branche();
  if(!LISEZ_SHA||N(DB.studio.protocole)<PROTO_V){
    const body={message:'Protocole v'+PROTO_V+' pour les agents et l’orchestrateur',content:u8b64(te.encode(PROTOCOLE)),branch:br};if(LISEZ_SHA)body.sha=LISEZ_SHA;
    const r=await api(R()+'/contents/LISEZMOI-AGENTS.md',{method:'PUT',body});if(r.status===401)echec(r);
    if((r.status===200||r.status===201)&&N(DB.studio.protocole)<PROTO_V){DB.studio.protocole=PROTO_V;marquer('studio')}
  }
  for(const [p,sha] of [...META.del]){
    let r=await api(R()+'/contents/'+encP(p),{method:'DELETE',body:{message:'Suppression définitive de '+p+' — depuis '+appareil(),sha,branch:br}});
    if(r.status===409||r.status===422){const g=await api(R()+'/contents/'+encP(p)+'?ref='+encodeURIComponent(br));if(g.status===404){META.del.delete(p);continue}if(g.status===200)r=await api(R()+'/contents/'+encP(p),{method:'DELETE',body:{message:'Suppression définitive de '+p,sha:g.j.sha,branch:br}})}
    if(r.status===200||r.status===404){META.del.delete(p);continue}
    echec(r);
  }
  for(const p of [...META.dirty]){
    const q=parsePath(p);if(!q||q.col==='pc'){META.dirty.delete(p);continue}
    const o=objet(q);if(!o){META.dirty.delete(p);continue}
    const v=META.ver[p]||0;
    let r=await ecrireFichier(p,o,META.sha[p],br);
    if(r.status===409||r.status===422){
      const g=await api(R()+'/contents/'+encP(p)+'?ref='+encodeURIComponent(br));
      if(g.status===200){let rem=null;try{rem=decode(g.j.content)}catch(e){}if(rem)appliquer(p,rem,g.j.sha);else META.sha[p]=g.j.sha;r=await ecrireFichier(p,objet(q),META.sha[p],br)}
      else if(g.status===404){delete META.sha[p];r=await ecrireFichier(p,objet(q),undefined,br)}
    }
    if((r.status===200||r.status===201)&&r.j&&r.j.content){META.sha[p]=r.j.content.sha;META.base[p]=clone(objet(q));if((META.ver[p]||0)===v)META.dirty.delete(p)}else echec(r);
  }
}
/* images de la bibliothèque : fichiers medias/<id>.jpg du dépôt privé */
const MEDIA={};
async function lireMedia(p){
  if(MEDIA[p])return MEDIA[p];if(!CFG||CFG.local||!TOKEN)return '';
  const r=await api(R()+'/contents/'+encP(p)+'?ref='+encodeURIComponent(await branche()));
  if(r.status!==200||!r.j)return '';
  let b=S(r.j.content).replace(/\s/g,'');if(!b&&r.j.sha){const bl=await api(R()+'/git/blobs/'+r.j.sha);b=bl.status===200?S(bl.j.content).replace(/\s/g,''):''}
  return MEDIA[p]=b?'data:image/'+(p.endsWith('.png')?'png':'jpeg')+';base64,'+b:'';
}
async function ecrireMedia(p,dataUrl,existe){
  const br=await branche(),b64=dataUrl.split(',')[1];
  const g=existe?await api(R()+'/contents/'+encP(p)+'?ref='+encodeURIComponent(br)):null;
  const body={message:'Capture '+p+' — depuis '+appareil(),content:b64,branch:br};if(g&&g.status===200&&g.j&&g.j.sha)body.sha=g.j.sha;
  const r=await api(R()+'/contents/'+encP(p),{method:'PUT',body});if(!(r.status===200||r.status===201))echec(r);
  MEDIA[p]=dataUrl;
}
function etatSync(st,msg){SY.st=st;SY.msg=msg||'';majSync()}
function majSync(){
  let t,c;
  if(!CFG||CFG.local){t='Enregistré sur cet appareil seulement';c=''}
  else if(SY.st==='run'){t='Synchronisation…';c='run'}
  else if(SY.st==='err'){t=SY.msg||MSG.http;c='err'}
  else if(SY.at){const d=Math.round((Date.now()-SY.at)/60000);t='Synchronisé · '+(d<1?'à l’instant':d<60?'il y a '+d+' min':'à '+hm(new Date(SY.at)))+(META.dirty.size||META.del.size?' · envoi en attente':'');c='ok'}
  else{t='GitHub : '+CFG.owner+'/'+CFG.repo;c=''}
  $$('[data-sync]').forEach(e=>{e.textContent=t;e.className='syncst '+c});
}
async function sync(manuel){
  if(!CFG||CFG.local||!TOKEN||!KEY)return;
  if(SY.run){SY.again=true;return}
  SY.run=true;etatSync('run');const r0=REV;
  try{await tirer();await pousser();SY.at=Date.now();etatSync('ok');persisterNow();if(manuel)toast('Synchronisé avec GitHub.')}
  catch(e){const m=MSG[e&&e.code]||MSG.http;etatSync('err',m);if(manuel)toast(m)}
  SY.run=false;if(REV!==r0){rendre();majTiroir()}
  if(SY.again){SY.again=false;setTimeout(()=>sync(),300)}
}
function planSync(){clearTimeout(SY.timer);SY.timer=setTimeout(()=>sync(),1500)}
/* ================= protocole écrit dans le dépôt de données (LISEZMOI-AGENTS.md) ================= */
const PROTO_V=4;
const PROTOCOLE=`# Studio de jeux — protocole v${PROTO_V} pour les agents et l'orchestrateur

Ce dépôt (privé) contient les données de l'appli « Demandes de jeux ». Chaque élément est un fichier JSON.
L'appli lit et écrit ces fichiers avec l'API GitHub ; l'orchestrateur et les agents (Claude, Codex, ChatGPT…) font de même,
en respectant les règles ci-dessous. Version du protocole : ${PROTO_V} (appli ${APPV}).

Nouveautés de la v4 (appli 1.5.0), toutes compatibles avec la v3 :
- **recette humaine** : une tâche n'est terminée qu'après la recette de l'humain dans Unity (\`taches/<id>.json\` → \`recette\`),
  liée à la tentative et au commit vus ; liste des points dans \`studio.json\` → \`recette\` (liste vide = pas de recette) ;
- **tâches « Test en jeu (vous) »** (\`competence\` = \`"Test en jeu (vous)"\`) : réservées à l'humain, jamais confiées à un agent ;
- **cahier des charges dans le dépôt du jeu** : \`jeux/<id>.json\` → \`gddFichier\` (chemin du fichier complet) ;
- **bibliothèque et images du PC** : \`studio.json\` → \`dossierImages\`, \`assets/<id>.json\` → \`chemin\`, \`fichiers\` (empreintes sha256), \`scan\` ;
  les images lourdes ne vont jamais dans Git ;
- **agent de secours** : quand un quota est épuisé, l'appli passe les missions \`a_faire\` et \`prete\` des agents touchés à un autre agent.

Nouveautés de la v3 : chaque audit vise une tentative, une exécution et un commit précis (\`cible\`) ; statut \`obsolete\` ;
champ \`lancement\` ; \`executions[].tentative\` ; vérification complète des pull requests (\`preuves.verif.statut\`) ;
dossiers de périmètre stricts ; deux clés GitHub séparées ; les champs inconnus sont conservés.

## Fichiers

| Fichier | Contenu |
|---|---|
| \`studio.json\` | Réglages : \`gameDirector\` (id d'agent), \`autoAudit\`, \`quotas\` par moteur (\`claude\`, \`codex\`, \`chatgpt\` : \`jusqua\` AAAA-MM-JJ), \`modeles\` de projet, \`dossierImages\` (dossier des images sur le PC de production), \`recette\` (points de la recette humaine) |
| \`jeux/<id>.json\` | Un jeu : \`nom\`, \`depot\` (« propriétaire/dépôt »), \`etape\`, \`gdd\` (Markdown), \`gddFichier\` (chemin du cahier des charges complet dans \`depot\`), \`decisions\`, \`jalons\`, \`builds\`, \`sections\` |
| \`taches/<id>.json\` | Une tâche : \`jeu\`, \`titre\`, \`description\`, \`section\`, \`etape\`, \`competence\`, \`dependDe\` (ids de tâches), \`debut\`, \`echeance\`, \`missions\` (ids, dans l'ordre), \`mission\` (dernière mission), \`qualite\`, \`recette\` (écrite par l'humain seulement) |
| \`agents/<id>.json\` | Un agent (rôle logique) : \`nom\`, \`type\` (moteur : claude, codex, chatgpt, humain, autre), \`role\`, \`competences\`, \`disponible\`, \`compteGithub\`, \`perimetre\` (\`jeux\`, \`dossiers\`, \`actions\`), \`consignes\` |
| \`missions/<id>.json\` | L'exécution d'une tâche par un agent : \`type\` (\`production\` ou \`audit\`), \`tache\`, \`jeu\`, \`agent\`, \`statut\`, \`lancement\`, \`priorite\`, \`tentative\`, \`branche\`, \`pr\`, \`cible\` (audit), \`instructions\`, \`verrou\`, \`executions\`, \`messages\`, \`preuves\` |
| \`assets/<id>.json\` | Un élément de la bibliothèque commune : \`categorie\`, \`version\`, \`auteur\`, \`licence\`, \`source\`, \`triangles\`, \`lods\`, \`unity\`, \`test\`, \`projets\`, \`media\`, \`chemin\` (dossier relatif à \`studio.dossierImages\`), \`fichiers\` (\`nom\`, \`octets\`, \`empreinte\` sha256, \`l\`, \`h\`, \`manquant\`), \`scan\` |
| \`medias/<id>.jpg\` | Capture ou miniature d'un asset (petite image ; les originaux restent sur le PC) |
| \`pc/etat.json\` | (écrit par l'orchestrateur) état de l'ordinateur de production |

Dates : \`maj\`, \`cree\`, \`date\`, \`debut\`/\`fin\` d'exécution et \`jusqua\` d'un verrou sont en millisecondes depuis 1970 ;
\`echeance\`, \`debut\` d'une tâche et les dates de jalons sont au format \`AAAA-MM-JJ\`.
Un élément avec \`supprime\` > 0 est dans la corbeille : l'ignorer.

**Champs inconnus** : l'appli conserve tous les champs qu'elle ne connaît pas, à tous les niveaux (fichier, \`verrou\`,
\`executions[]\`, \`messages[]\`, \`preuves\`, \`cible\`, \`qualite\`…). L'orchestrateur peut donc ajouter ses propres champs
(par exemple \`"orch": {...}\`) ; ils ne seront ni effacés ni modifiés. Éviter seulement les noms \`__proto__\`, \`constructor\`, \`prototype\`.

## Valeurs possibles

- Étape d'un jeu : \`demande\`, \`etude\`, \`validee\`, \`conception\`, \`dev\`, \`tests\`, \`publie\`
- Étape d'une tâche : \`backlog\`, \`production\`, \`audit\`, \`validation\`, \`termine\`
- Statut d'une mission :
  - \`a_faire\` : **à lancer**. Préparée, jamais exécutée, ou à relancer à la main. L'orchestrateur ne la prend PAS.
  - \`prete\` : **en file**. L'humain l'a lancée pour l'orchestrateur (\`lancement = "orchestrateur"\`) : à exécuter.
  - \`en_cours\` : une exécution a **réellement** commencé (verrou posé par l'orchestrateur, ou consignes envoyées à la main).
  - \`pause\`, \`rapport\` (rapport reçu), \`bloquee\`, \`validee\`, \`refusee\` (annulée), \`obsolete\` (audit périmé : le travail a changé).
- \`lancement\` : \`""\` (jamais lancée), \`"orchestrateur"\`, \`"manuel"\` (consignes copiées et envoyées par l'humain).
- Résultat : \`PASS\`, \`FAIL\`, \`BLOCKED\`
- Actions de périmètre : ${ACTIONS.map(a=>'`'+a.id+'` ('+a.nom.toLowerCase()+')').join(', ')}
- Type de message : \`instruction\`, \`reponse\`, \`question\`, \`rapport\`, \`a\` (journal de l'appli)

## Circuit imposé d'une tâche

1. **Production** : une mission \`production\` est confiée à un agent qui a la compétence demandée et le jeu dans son périmètre.
   Une tâche est **bloquée** tant qu'une de ses dépendances (\`dependDe\`) n'est pas \`termine\`, **y compris** si cette dépendance
   est dans la corbeille (\`supprime\` > 0) sans être terminée, ou si son fichier est introuvable. Ne pas l'exécuter.
2. **Rapport du producteur** : l'agent ajoute un message \`rapport\` avec \`resultat\` et \`run\`, et indique le commit livré
   (\`preuves.commit\` : sha du dernier commit de la pull request ; \`preuves.commits\` : tous les sha).
3. **Audit indépendant** : si le rapport est PASS, la tâche passe en \`audit\` et **une seule** mission \`audit\` active est confiée
   à un **autre** agent que le producteur. Elle porte \`cible\` = le travail audité :
   \`{"mission": "<id production>", "tentative": <n>, "run": "<run du rapport>", "commit": "<sha>", "pr": "<lien>", "branche": "<branche>"}\`.
   Si le commit de la pull request n'est plus \`cible.commit\`, l'auditeur s'arrête et répond BLOCKED.
4. **Contrôle qualité PASS** : si l'audit est PASS **et que sa \`cible\` correspond encore exactement** à la production actuelle
   (même mission, même tentative, même run, même commit, même pull request, même branche), la tâche passe en \`validation\` avec
   \`qualite\` = \`{"resultat": "PASS", "source": "audit", "mission": "<id audit>", "tentative", "run", "commit"}\`.
   Si l'audit est FAIL, la tâche revient en \`production\`, l'audit passe à \`validee\` et la production est relancée (voir plus bas).
5. **Recette et validation humaines** puis **Terminé** : réservées à l'humain, dans l'appli. Refusées si l'audit n'est plus valable,
   si la vérification de la pull request n'est pas \`ok\`, ou si la recette manque. La recette
   \`{"date", "par", "mission", "tentative", "commit", "points": [...], "note"}\` ne vaut que pour la mission, la tentative et le commit
   qu'elle a vus. Un agent ne met jamais une tâche à \`termine\` ni une mission à \`validee\`, et n'écrit jamais \`recette\`.

Une tâche dont \`competence\` vaut \`"Test en jeu (vous)"\` est faite par l'humain lui-même dans Unity : ne jamais lui créer de
mission ; elle se termine par la recette de l'humain dès que ses dépendances sont terminées.

### Cahier des charges et bibliothèque

- Si \`gddFichier\` est renseigné, le cahier des charges complet est ce fichier du dépôt du jeu : le lire avant de travailler. Les
  consignes n'en donnent que le sommaire et les parties utiles à la tâche.
- Avant de créer un élément (personnage, ville, véhicule, arme, animation, son, composant) : **réutiliser** ce qui existe dans
  \`assets/\`, sinon **adapter** un élément existant (en citant son nom et sa version), sinon seulement **créer**. Le rapport dit lequel.
- Les images, textures et modèles lourds restent sur le PC de production, dans \`studio.dossierImages\` + \`chemin\` de l'asset :
  ne jamais les ajouter à Git. Git garde le code, les fiches JSON, les chemins, les empreintes et de petites miniatures.

### Quota épuisé : agent de secours

Quand un quota de moteur (\`studio.quotas\`) ou d'agent (\`quotaJusqua\`) est déclaré épuisé, l'appli confie les missions
\`a_faire\` et \`prete\` des agents touchés à un autre agent disponible qui a la compétence (pour un audit : jamais le producteur).
Les missions \`en_cours\` ne sont pas touchées. L'orchestrateur relit donc \`agent\` juste avant de verrouiller une mission.

### Invalidation des audits

Dès que le travail audité change, tout audit actif dont la \`cible\` ne correspond plus passe en \`obsolete\` et le contrôle qualité
est annulé. Cela arrive quand : un nouveau rapport du producteur arrive, une correction est demandée, la tâche est renvoyée en
production, la mission de production est annulée, son lien de pull request ou sa branche est modifié, ou la vérification de la pull
request trouve un nouveau commit. Un rapport d'audit reçu pour une \`cible\` périmée est enregistré mais ne fait pas avancer la tâche.
Les audits créés avant la v3 n'ont pas de \`cible\` : ils ne peuvent plus servir à valider une tâche ; un nouvel audit est nécessaire.

### Remise en file après un audit FAIL (ou une correction)

La mission de production reçoit \`tentative\` + 1, \`resultat = ""\`, \`verrou = null\`, \`preuves.commit = ""\`, un message \`instruction\`
avec la correction, et son exécution en cours éventuelle est close (\`interrompue\`). Son statut devient :
- \`prete\` si \`lancement = "orchestrateur"\` : l'orchestrateur la reprend lui-même ;
- \`a_faire\` sinon : l'humain doit renvoyer les consignes. Elle n'est **jamais** remise directement \`en_cours\`.

## Exécuter une mission (orchestrateur)

1. Ne prendre que les missions \`statut = "prete"\` dont l'agent est disponible (\`disponible\`, pas de quota épuisé pour son moteur dans
   \`studio.json\`) et, pour une production, dont la tâche n'est pas bloquée par ses dépendances ; pour un audit, dont la \`cible\` correspond.
2. **Verrouiller** avant d'exécuter : lire le fichier (et son \`sha\`), vérifier que \`verrou\` est vide ou expiré, puis écrire
   \`"verrou": {"par": "<id agent>", "run": "<identifiant unique d'exécution>", "jusqua": <ms>}\`, \`"statut": "en_cours"\`
   et ajouter à \`executions\` \`{"id": "<run>", "run": "<run>", "agent": "<id agent>", "tentative": <tentative>, "debut": <ms>, "statut": "en_cours"}\`,
   en envoyant le \`sha\` lu. Si GitHub répond 409 ou 422, un autre exécutant a pris la mission : abandonner, ne rien exécuter.
3. Prolonger \`verrou.jusqua\` pendant l'exécution (toutes les 5 minutes par exemple). Un même \`run\` ne s'exécute qu'une fois.
4. Si le statut devient \`pause\`, \`refusee\` ou \`obsolete\` dans l'appli, ou si \`tentative\` a changé : arrêter, libérer le verrou,
   noter l'exécution \`interrompue\`.
5. En finissant : ajouter un message \`{"id": "<unique>", "de": "<id agent>", "type": "rapport", "texte": "...", "resultat": "PASS|FAIL|BLOCKED", "date": <ms>, "run": "<run>"}\`,
   mettre \`statut\` à \`rapport\` (\`bloquee\` si BLOCKED), \`resultat\`, \`pr\`, \`preuves.commit\` et \`preuves.commits\`,
   compléter l'exécution (\`fin\`, \`statut\` : \`terminee\`, \`bloquee\` ou \`erreur\`, \`note\`) et vider \`verrou\` (\`null\`).
6. Pour une question à l'humain : message \`type: "question"\` ; l'appli l'affiche dans « À décider ».

## Vérification d'une pull request (\`preuves.verif\`)

L'appli lit la pull request et **toutes** les pages de sa liste de fichiers (100 par page) et compare leur nombre à \`changed_files\`.
\`statut\` vaut \`ok\` (tout est conforme), \`probleme\` (fichier hors périmètre, mauvais auteur, mauvaise branche…) ou \`incomplet\`
(liste partielle, erreur ou limite de GitHub : au-delà de 3000 fichiers, GitHub ne donne pas la liste complète). La validation d'une
tâche est refusée tant que \`statut\` n'est pas \`ok\` pour le commit actuel. Autres champs : \`commit\`, \`fichiers\`, \`attendus\`,
\`horsPerimetre\`, \`problemes\`, \`tete\`, \`base\`, \`auteur\`, \`date\`.

## Périmètre des dossiers

Un dossier autorisé couvre ce dossier et ses sous-dossiers **uniquement** : \`Assets/Scripts\` autorise \`Assets/Scripts/Menu.cs\` et
\`Assets/Scripts/UI/Bouton.cs\`, mais **pas** \`Assets/ScriptsOld/x.cs\` ni \`Assets/Scripts.cs\`. Les chemins sont comparés après
normalisation (\`\\\` → \`/\`, sans \`./\` ni \`/\` au début, avec \`/\` final). Un chemin contenant \`..\` est toujours refusé.
Pour un fichier renommé, l'ancien chemin (\`previous_filename\`) doit aussi être dans le périmètre.

## Sécurité et clés GitHub

- L'appli utilise **deux clés séparées** : une **clé d'écriture** limitée au seul dépôt de données (\`Contents : Read and write\`),
  et une **clé de lecture des jeux** limitée aux dépôts des jeux (\`Contents\` et \`Pull requests\` en \`Read-only\`). Elle ne lit jamais
  un dépôt de jeu avec la clé d'écriture. « Réglages → Vérifier la séparation des droits » contrôle que chaque clé ne voit que ses dépôts.
- Chaque agent ou orchestrateur utilise **sa propre clé GitHub**, limitée aux dépôts nécessaires ; \`compteGithub\` de l'agent indique
  le compte qui signe ses commits et pull requests. L'appli compare l'auteur de la pull request à ce compte.
- Respecter \`perimetre\` : jeux autorisés (\`"*"\` = tous), dossiers autorisés (voir ci-dessus), actions autorisées.
- Ne jamais écrire directement dans la branche principale d'un jeu : travailler dans \`branche\` et ouvrir une pull request. Protéger la
  branche principale sur GitHub (Settings → Branches → « Require a pull request before merging »).
- Ne jamais supprimer de fichier, de champ inconnu ni de message existant. Toujours mettre \`maj\` à l'heure actuelle (ms).
- Toujours écrire avec le \`sha\` lu juste avant ; en cas de conflit, relire, refaire la modification sur la version à jour, puis réessayer.
- Limiter le débit : une seule écriture à la fois par fichier, 3 requêtes simultanées au plus, respecter l'en-tête \`Retry-After\` de GitHub.

## État de l'ordinateur (\`pc/etat.json\`)

\`\`\`json
{"date": 1765800000000, "machine": "ForSure", "outils": [{"nom": "Unity", "ok": true, "detail": "6000.0"}, {"nom": "Blender", "ok": true}, {"nom": "MCP Unity", "ok": false}]}
\`\`\`
À réécrire régulièrement (toutes les 5 minutes par exemple). Sans signal depuis plus de 10 minutes, l'appli considère l'ordinateur comme éteint.
`;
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
/* ================= 1.5.0 : recette Unity, tests en jeu, cahier des charges, bibliothèque, quotas, images du PC ================= */
const estTestVous=t=>!!t&&t.competence===COMP_VOUS;
const MSG_RECETTE='Il manque votre recette adaptée au résultat : ouvrez la tâche et touchez « Valider la tâche » pour cocher ce que vous avez vérifié.';
const RECETTE_TECHNIQUE=[
  'J’ai relu le résultat de conception : il est conforme à la demande',
  'J’ai consulté les preuves des tests et contrôles techniques adaptés à la livraison',
  'Aucune fonctionnalité jouable à tester n’est livrée, ou j’ai réalisé les tests en jeu applicables',
  'Les contrôles disponibles ne montrent pas de régression'
];
/* Les anciennes preuves non qualifiées restent sur la recette Unity jusqu’à une nouvelle vérification.
   Les modifications limitées aux tests EditMode ont leur propre contrôle. */
function natureRecette(t){
  if(estTestVous(t))return 'unity';
  const p=prodCourante(t);
  if(!p||!p.pr)return 'simple';
  const v=p.preuves&&p.preuves.verif;
  if(!v||preuveBloquante(p)||v.pr!==p.pr||!v.fichiers||v.fichiers!==v.attendus)return 'unity';
  if(v.natureLivraison==='editmode')return 'editmode';
  if(v.natureLivraison==='document')return 'document';
  if(v.natureLivraison==='technique'&&['Game design','Écriture','Coordination'].includes(t.competence))return 'technique';
  return 'unity';
}
function pointsRecette(t){
  const L=DB.studio.recette;if(!L.length)return [];
  const n=natureRecette(t);
  if(n==='editmode')return ['J’ai vérifié les résultats des tests EditMode pour cette révision.'];
  return n==='unity'?L.slice():n==='technique'?RECETTE_TECHNIQUE.slice():[RECETTE_SIMPLE];
}
const libRecette=t=>({editmode:'Résultats des tests EditMode',unity:'Recette dans Unity',technique:'Validation technique de conception',document:'Validation documentaire',simple:'Validation du résultat'})[natureRecette(t)];
/* une recette ne vaut que pour la tentative et le commit qu'elle a vus : un nouveau travail demande une nouvelle recette */
function recetteValide(t){
  const P=pointsRecette(t);if(!P.length)return true;
  const r=t.recette;if(!r||!r.date)return false;
  const p=prodCourante(t);
  if(S(r.mission)!==(p?p.id:'')||r.tentative!==(p?p.tentative:0))return false;
  if(p&&S(p.preuves.commit)&&!egalCommit(r.commit,p.preuves.commit))return false;
  return P.every(x=>r.points.includes(x));
}
function enregistrerRecette(t,points,note){
  const p=prodCourante(t);
  t.recette={date:Date.now(),par:monNom(),mission:p?p.id:'',tentative:p?p.tentative:0,commit:p?S(p.preuves.commit):'',points:points.slice(),note:S(note).trim()};
  noter(t,'Recette faite par '+monNom()+' : '+pl(points.length,'point vérifié','points vérifiés')+(t.recette.commit?' (commit '+t.recette.commit.slice(0,10)+')':'')+(t.recette.note?' · '+t.recette.note:''));
  marquer('taches',t.id);
}
/* « Valider » : la recette d'abord si elle manque, puis la validation (toutes les règles du circuit restent vérifiées) */
function validerAvecRecette(t){
  const P=pointsRecette(t);
  if(!P.length||recetteValide(t))return validerTache(t);
  const avant=peutAllerSansRecette(t);if(avant){toast(avant);return false}
  const p=prodCourante(t),vous=estTestVous(t)&&!p;
  const v=p&&p.preuves&&p.preuves.verif;
  if(!vous&&p&&p.pr&&v&&v.statut==='ok'&&!v.natureLivraison&&['Game design','Écriture','Coordination'].includes(t.competence)){
    // Migration des preuves déjà conformes : aucun rapport ni audit à refaire.
    verifierPR(p).then(r=>{const c=vivant('taches',t.id);if(!r||r.statut!=='ok')return;
      if(!r.natureLivraison||!c||prodCourante(c)!==p){toast('Livraison non qualifiée : vérifiez la pull request puis réessayez.');return}
      validerAvecRecette(c);
    }).catch(()=>toast('La qualification de la pull request a échoué. Vérifiez la preuve dans la mission.'));
    return true;
  }
  const sig=JSON.stringify([p&&p.id,p&&p.tentative,p&&p.preuves.commit,natureRecette(t),P]);
  const afficherPoints=()=>modal(vous?'Votre test dans le jeu':libRecette(t),`<p class="m0">${vous?'Lancez le jeu dans Unity, testez ce que décrit la tâche, puis cochez ce que vous avez vérifié.':'Avant de valider « '+esc(t.titre)+' », ouvrez le résultat'+(p&&p.pr?' (pull request <span class="mono">'+esc(p.pr.replace(/^https:\/\/github\.com\//,''))+'</span>'+(p.preuves.commit?', commit <span class="mono">'+esc(p.preuves.commit.slice(0,10))+'</span>':'')+')':'')+' et cochez ce que vous avez vérifié vous-même.'}</p><div class="checks" style="display:grid;gap:.35rem">${P.map((x,i)=>`<label class="chk"><input type="checkbox" name="rc-p" value="${i}">${esc(x)}</label>`).join('')}</div><div class="frow"><label for="rc-note">Remarque (optionnel)</label><input id="rc-note" maxlength="300" autocomplete="off" placeholder="${natureRecette(t)==='unity'?'Ex. : testé sur la scène Village':'Ex. : document relu / tests EditMode vérifiés'}"></div><p class="hint m0">Tout doit être coché pour valider. Si quelque chose ne va pas : Annuler, puis « Renvoyer en production » avec votre remarque.</p>`,()=>{
    const actuel=vivant('taches',t.id),pc=actuel&&prodCourante(actuel);
    if(!actuel||actuel!==t||sig!==JSON.stringify([pc&&pc.id,pc&&pc.tentative,pc&&pc.preuves.commit,natureRecette(actuel),pointsRecette(actuel)]))return 'Le travail ou la recette a changé pendant la validation : fermez puis rouvrez la tâche.';
    const blocage=peutAllerSansRecette(actuel);if(blocage)return blocage;
    const ok=$$('#mbody input[name=rc-p]:checked').map(x=>P[+x.value]);
    if(ok.length<P.length)return 'Cochez tous les points : '+pl(P.length-ok.length,'point n’est pas vérifié','points ne sont pas vérifiés')+'. Sinon, renvoyez la tâche en production.';
    const L=lot();L.garder('taches',t);enregistrerRecette(t,ok,val('rc-note'));
    if(!changerEtapeTache(t,'termine',null,true)){const r=peutAller(t,'termine');rendre(true);majTiroir(true);toast('Recette enregistrée, mais la tâche ne peut pas encore être terminée : '+r);return}
    rendre();majTiroir(true);toast(vous?'Test enregistré : tâche terminée':'Recette faite : tâche validée et terminée',()=>L.annuler());
  },vous?'J’ai testé : terminer':'Recette faite : valider');
  if(natureRecette(t)!=='unity'){afficherPoints();return true}
  const revision=p&&p.preuves.commit?' (commit '+esc(p.preuves.commit.slice(0,10))+')':'';
  modal('Test en jeu',`<p>Avez-vous pu tester « ${esc(t.titre)} » dans Unity${revision} ?</p>
    ${p&&p.pr?'<p class="mono">'+esc(p.pr)+'</p>':''}
    <p>Si Unity ou la version à tester est inaccessible, choisissez « Annuler ». La tâche restera en attente et vous pourrez reprendre plus tard.</p>`,()=>{
    const c=vivant('taches',t.id),pc=c&&prodCourante(c);
    if(!c||c!==t||sig!==JSON.stringify([pc&&pc.id,pc&&pc.tentative,pc&&pc.preuves.commit,natureRecette(c),pointsRecette(c)]))return 'La livraison a changé. Rouvrez la tâche.';
    afficherPoints();
    return false;
  },'J’ai pu tester dans Unity');
  return true;
}
/* les règles de fin de circuit, sans la recette : pour ne pas faire cocher une recette qui ne servirait à rien */
function peutAllerSansRecette(t){
  if(estTestVous(t)&&!prodCourante(t)){const d=depsBloquantes(t);return d.length?'Cette tâche attend : '+texteDeps(d)+'.':''}
  if(t.etape!=='validation')return 'Une tâche ne peut être terminée qu’après l’audit PASS, depuis « Validation », par votre validation.';
  if(!auditValide(t))return 'L’audit n’est plus valable : le travail a changé depuis. Un nouvel audit est nécessaire.';
  return clotureBloquee(t);
}

/* ---------- cahier des charges : sommaire + parties utiles à la tâche ---------- */
const GDD_MAX=12000,GDD_PART=4000;
const MOTS_VIDES=new Set('avec dans pour plus sans sous être fait faire tout tous toute toutes leur leurs cette ceux elle elles nous vous dont mais donc comme entre aussi très bien même chaque autre autres avant après depuis vers chez jeu jeux tâche tâches une des les aux sur par que qui quoi est sont ont the and for with'.split(' '));
function sectionsGdd(txt){
  const S0=[];let cur={titre:'',niv:0,lignes:[]};
  for(const l of S(txt).replace(/\r\n?/g,'\n').split('\n')){
    const m=/^(#{1,4})\s+(.+?)\s*#*\s*$/.exec(l);
    if(m){if(cur.titre||cur.lignes.some(x=>x.trim()))S0.push(cur);cur={titre:m[2].trim(),niv:m[1].length,lignes:[l]}}
    else cur.lignes.push(l);
  }
  if(cur.titre||cur.lignes.some(x=>x.trim()))S0.push(cur);
  return S0.map(s=>({titre:s.titre,niv:s.niv,texte:s.lignes.join('\n').trim()}));
}
const motsDe=t=>[...new Set(S(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').split(/[^a-z0-9]+/).filter(w=>w.length>3&&!MOTS_VIDES.has(w)))];
function partiesUtiles(sec,mots){
  return sec.map((s,i)=>{const ti=motsDe(s.titre),tx=S(s.texte).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');let sc=0;
    for(const w of mots){if(ti.includes(w))sc+=6;const n=tx.split(w).length-1;sc+=Math.min(n,8)}return{i,sc}}).filter(x=>x.sc>0).sort((a,b)=>b.sc-a.sc||a.i-b.i);
}
function blocGdd(j,t,m){
  const L=[],txt=S(j.gdd).trim(),dep=j.depot&&j.gddFichier;
  if(!txt&&!dep)return L;
  L.push('','## Cahier des charges (GDD)');
  if(dep)L.push('Le cahier des charges complet est le fichier `'+j.gddFichier+'` du dépôt '+j.depot+' (branche principale) : lis-le dans le dépôt avant de commencer. Ci-dessous : son sommaire et les parties utiles à ta tâche.');
  if(!txt)return L;
  if(txt.length<=GDD_MAX){L.push('',txt);return L}
  const sec=sectionsGdd(txt),som=sec.filter(s=>s.titre&&s.niv<=3).slice(0,80);
  if(som.length)L.push('','### Sommaire',...som.map(s=>'  '.repeat(Math.max(0,s.niv-1))+'- '+s.titre));
  const mots=motsDe([t&&t.titre,t&&t.description,t&&t.section,t&&t.competence,m&&m.instructions].filter(Boolean).join(' '));
  const pris=new Set();let reste=GDD_MAX;
  const ajouter=i=>{const s=sec[i];if(!s||pris.has(i))return;let x=s.texte;if(x.length>GDD_PART)x=x.slice(0,GDD_PART)+'\n[… suite dans le fichier complet]';if(x.length>reste&&pris.size)return;pris.add(i);reste-=x.length;L.push('',x)};
  L.push('','### Parties utiles à ta tâche');
  ajouter(0);
  for(const x of partiesUtiles(sec,mots)){if(reste<400)break;ajouter(x.i)}
  if(pris.size<sec.length)L.push('','[Extrait : '+pris.size+' parties sur '+sec.length+'. '+(dep?'Le reste est dans '+j.gddFichier+'.':'Le reste est dans la page du jeu, onglet « Cahier des charges ».')+']');
  return L;
}

/* ---------- bibliothèque dans les consignes : réutiliser > adapter > créer ---------- */
const CATS_COMP={'Graphismes 3D':['Personnages','Vêtements','Équipements','Véhicules','Bâtiments','Environnements'],'Animation':['Animations','Personnages'],'Son':['Audio'],'Interface':['Interface'],'Code':['Composants Unity'],'Intégration Unity':['Composants Unity','Personnages','Véhicules','Bâtiments','Environnements','Équipements','Animations','Audio']};
const cheminPc=s=>s.chemin?(DB.studio.dossierImages?DB.studio.dossierImages.replace(/[\\/]+$/,'')+'/'+s.chemin:s.chemin):'';
function assetsUtiles(t,j,max){
  const mots=motsDe([t&&t.titre,t&&t.description,t&&t.section].filter(Boolean).join(' ')),cats=(t&&CATS_COMP[t.competence])||null;
  return vivants('assets').filter(a=>a.statut!=='obsolete').map(a=>{
    const ta=motsDe([a.nom,a.tags.join(' '),a.description,a.categorie,a.chemin].join(' '));let sc=0;
    for(const w of mots)if(ta.includes(w))sc+=3;
    if(j&&a.projets.includes(j.id))sc+=4;if(cats&&cats.includes(a.categorie))sc+=2;if(a.statut==='valide')sc+=1;
    return{a,sc}}).filter(x=>x.sc>0||!cats).sort((x,y)=>y.sc-x.sc||x.a.nom.localeCompare(y.a.nom,'fr')).slice(0,max||15).map(x=>x.a);
}
function blocBiblio(t,j,m){
  const L=['','## Bibliothèque du studio : réutiliser, sinon adapter, sinon créer'];
  L.push('Avant de créer un personnage, un bâtiment, une ville, un véhicule, une arme, une animation, un son ou un composant, regarde ce qui existe déjà :');
  L.push('1. Réutiliser tel quel si un élément convient.','2. Sinon adapter un élément existant (en garder la référence : nom et version).','3. Sinon seulement, créer du neuf.');
  L.push('Dans ton rapport, indique ce que tu as réutilisé ou adapté (nom et version), ou pourquoi rien ne convenait.');
  L.push('Les images, textures et modèles lourds restent sur le PC de production'+(DB.studio.dossierImages?' dans '+DB.studio.dossierImages:'')+' : ne les ajoute jamais à Git. Dans Git : le code, les fiches, les références (chemins) et les petites miniatures.');
  const A0=m&&m.type==='audit'?[]:assetsUtiles(t,j,15);
  if(A0.length){L.push('','Éléments disponibles qui peuvent servir :');for(const a of A0){const c=cheminPc(a),nf=a.fichiers.filter(f=>!f.manquant).length;L.push('- ['+a.categorie+'] '+a.nom+(a.version?' v'+a.version:'')+' ('+nomDe(AST,a.statut).toLowerCase()+')'+(c?' — dossier : '+c+(nf?' ('+pl(nf,'fichier','fichiers')+')':''):'')+(a.source?' — source : '+a.source:'')+(a.unity?' — Unity '+a.unity:'')+(a.triangles?' — '+a.triangles+' triangles':'')+(a.description.trim()?' — '+a.description.trim().replace(/\s+/g,' ').slice(0,160):''))}}
  else if(!(m&&m.type==='audit'))L.push('','La bibliothèque ne contient encore rien d’utile pour cette tâche.');
  else L.push('Vérifie aussi que le producteur a bien réutilisé ou adapté ce qui existait, et qu’aucune image lourde n’a été ajoutée à Git.');
  return L;
}

/* ---------- quota épuisé : les missions qui n'ont pas commencé passent à un agent de secours ---------- */
function secoursQuota(touches,raison){
  const ids=new Set(touches.map(a=>a.id)),L=lot();let n=0;const sans=[],enCours=[];
  for(const m of vivants('missions')){
    if(!ids.has(m.agent))continue;
    if(['en_cours','pause'].includes(m.statut)||(m.verrou&&m.verrou.jusqua>Date.now())){if(ACTIVES.includes(m.statut))enCours.push(m);continue}
    if(!['a_faire','prete'].includes(m.statut))continue;
    const t=vivant('taches',m.tache);if(!t)continue;
    let a=null;
    if(m.type==='audit'){const p=prodCourante(t);a=choisirAgent(t,'audit',p?p.agent:'');if(a&&(a.id===m.agent||(p&&a.id===p.agent)))a=null}
    else{a=choisirAgent(t,'production',m.agent)}
    if(!a||ids.has(a.id)){sans.push(m);continue}
    const anc=agentNom(m.agent);L.garder('missions',m);L.garder('taches',t);
    m.agent=a.id;msgMission(m,'a','Mission passée de '+anc+' à '+a.nom+' : '+raison);marquer('missions',m.id);
    if(m.type==='production'&&t.responsable!==a.id){t.responsable=a.id;}
    noter(t,(m.type==='audit'?'Audit':'Mission')+' passé'+(m.type==='audit'?'':'e')+' à '+a.nom+' (agent de secours : '+raison+')');marquer('taches',t.id);n++;
  }
  return{n,sans,enCours,L};
}
function texteSecours(r){
  return [r.n?pl(r.n,'mission confiée à un agent de secours','missions confiées à un agent de secours'):'',r.sans.length?pl(r.sans.length,'mission sans agent de secours disponible','missions sans agent de secours disponible'):'',r.enCours.length?pl(r.enCours.length,'mission déjà en cours laissée telle quelle','missions déjà en cours laissées telles quelles'):''].filter(Boolean).join(' · ');
}

/* ---------- importer le cahier des charges depuis le dépôt du jeu (clé de lecture) ---------- */
async function importerGdd(j){
  if(!j.depot||!j.gddFichier){toast('Indiquez d’abord le dépôt et le fichier du cahier des charges (⋯ → Modifier le jeu).');return}
  if(!TOKEN_JEUX){toast(MSG_CLE_JEUX);return}
  const base='/repos/'+j.depot.split('/').map(encodeURIComponent).join('/');
  let r;try{r=await apiJeu(base+'/contents/'+encP(j.gddFichier))}catch(e){toast(MSG[e.code]||MSG.http);return}
  if(r.status===404){toast('Fichier introuvable : '+j.depot+'/'+j.gddFichier+'. Vérifiez le chemin (majuscules comprises) et que la clé de lecture a accès à ce dépôt.');return}
  if(r.status!==200||!r.j||Array.isArray(r.j)){toast(r.status===401?'La clé de lecture des jeux est refusée ou expirée.':'Lecture impossible (erreur '+r.status+').');return}
  let b=S(r.j.content).replace(/\s/g,'');
  if(!b&&r.j.sha){try{const bl=await apiJeu(base+'/git/blobs/'+r.j.sha);b=bl.status===200?S(bl.j.content).replace(/\s/g,''):''}catch(e){}}
  if(!b){toast('Le fichier est vide ou trop gros pour être lu.');return}
  let txt;try{txt=td.decode(b64u8(b))}catch(e){toast('Le fichier n’est pas un texte lisible.');return}
  if(txt.length>2e6){toast('Fichier trop gros (plus de 2 millions de caractères).');return}
  const faire=()=>{const av=clone(j);j.gdd=txt;j.gddSource={date:Date.now(),sha:S(r.j.sha),octets:N(r.j.size),chemin:j.gddFichier};noter(j,'Cahier des charges importé depuis '+j.depot+'/'+j.gddFichier+' ('+txt.length.toLocaleString('fr-FR')+' caractères)');marquer('jeux',j.id);rendre(true);toast('Cahier des charges importé : '+pl(sectionsGdd(txt).length,'partie','parties'),()=>{restaurer('jeux',av);rendre(true)})};
  if(S(j.gdd).trim()&&S(j.gdd).trim()!==txt.trim())modal('Remplacer le cahier des charges ?',`<p class="m0">Le texte actuel de l’onglet (${S(j.gdd).length.toLocaleString('fr-FR')} caractères) sera remplacé par le fichier <span class="mono">${esc(j.gddFichier)}</span> (${txt.length.toLocaleString('fr-FR')} caractères). Vous pourrez annuler juste après.</p>`,()=>{faire()},'Remplacer');
  else faire();
}

/* ---------- images du PC : scanner le dossier, une fiche par dossier, empreintes et miniatures ---------- */
const EXT_IMG=/\.(png|jpe?g|webp|gif|bmp|tga|psd|tif|tiff|exr|hdr)$/i,EXT_LISIBLE=/\.(png|jpe?g|webp|gif|bmp)$/i;
const DOSSIERS_IGNORES=/^(\.|node_modules$|Library$|Temp$|Logs$|obj$|Build$|Builds$)/;
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
async function empreinte(f){if(f.size>256*1024*1024||!crypto.subtle)return '';return hex(await crypto.subtle.digest('SHA-256',await f.arrayBuffer()))}
async function tailleImage(f){if(!EXT_LISIBLE.test(f.name)||f.size>40*1024*1024||typeof createImageBitmap!=='function')return[0,0];try{const b=await createImageBitmap(f);const r=[b.width,b.height];b.close&&b.close();return r}catch(e){return[0,0]}}
function devinerCategorie(ch){
  const c=ch.toLowerCase();
  return /anim/.test(c)?'Animations':/v[eé]hic|voiture|\bcars?\b|camion|bateau|navire/.test(c)?'Véhicules':/b[aâ]timent|building|ville|city|maison|chateau|château/.test(c)?'Bâtiments':/terrain|texture|decor|décor|environ|sol|ciel|sky|vegetation|végétation|arbre/.test(c)?'Environnements':/\bui\b|icon|interface|hud|menu|bouton/.test(c)?'Interface':/audio|\bsons?\b|sfx|music|musique/.test(c)?'Audio':/arme|weapon|[eé]quip|bouclier|epee|épée/.test(c)?'Équipements':/v[eê]tement|cloth|tenue|costume/.test(c)?'Vêtements':CATS[0];
}
async function lireDossier(h,chemin,G,lim){
  for await(const [nom,e] of h.entries()){
    if(lim.n>=lim.max)return;
    if(e.kind==='directory'){if(DOSSIERS_IGNORES.test(nom)||chemin.split('/').length>8)continue;await lireDossier(e,chemin?chemin+'/'+nom:nom,G,lim)}
    else if(EXT_IMG.test(nom)){if(!G.has(chemin))G.set(chemin,[]);G.get(chemin).push(e);lim.n++}
  }
}
async function scannerImages(){
  if(!('showDirectoryPicker' in window)){toast('Le scan du dossier se fait sur l’ordinateur, avec Chrome ou Edge.');return}
  let h;try{h=await window.showDirectoryPicker({id:'images-studio',mode:'read'})}catch(e){return}
  const G=new Map(),lim={n:0,max:3000};
  toast('Lecture du dossier « '+h.name+' »…');
  try{await lireDossier(h,'',G,lim)}catch(e){toast('Lecture du dossier impossible : '+(e&&e.message||e));return}
  if(!G.size){toast('Aucune image trouvée dans « '+h.name+' ».');return}
  const L=lot(),R={crees:0,maj:0,changes:0,nouveaux:0,manquants:0,miniatures:0,miniaturesRestantes:0,fichiers:0};
  const parChemin=new Map(vivants('assets').filter(a=>a.chemin).map(a=>[a.chemin.toLowerCase(),a]));
  const peutEcrire=CFG&&!CFG.local&&TOKEN;let miniMax=30,i=0;
  for(const [ch,fs] of [...G].sort((a,b)=>a[0].localeCompare(b[0],'fr'))){
    i++;if(i%5===0)toast('Scan : dossier '+i+' sur '+G.size+'…');
    fs.sort((a,b)=>a.name.localeCompare(b.name,'fr'));
    const F=[];
    for(const e of fs){const f=await e.getFile();const[l,hh]=await tailleImage(f);F.push({nom:e.name,octets:f.size,empreinte:await empreinte(f),l,h:hh,manquant:false,_f:f})}
    R.fichiers+=F.length;
    const cle=ch.toLowerCase();let a=parChemin.get(cle),neuf=false;
    if(!a){const seg=ch?ch.split('/'):[h.name],nid=uid();a=nAsset({nom:seg.slice(-2).join(' · ').slice(0,120),categorie:devinerCategorie(ch||h.name),chemin:ch,statut:'en_cours',tags:seg.slice(-4),description:'Fiche créée par le scan du dossier images.',fil:[]},nid);neuf=true}
    else L.garder('assets',a);
    const anc=new Map(a.fichiers.map(f=>[f.nom.toLowerCase(),f]));let ch_=0,nv=0;
    for(const f of F){const o=anc.get(f.nom.toLowerCase());if(!o)nv++;else if(o.empreinte&&f.empreinte&&o.empreinte!==f.empreinte||o.octets!==f.octets)ch_++;anc.delete(f.nom.toLowerCase())}
    const disparus=[...anc.values()].map(f=>({...f,manquant:true}));
    a.fichiers=[...F.map(({_f,...x})=>x),...disparus].slice(0,300);a.scan=Date.now();
    R.changes+=ch_;R.nouveaux+=neuf?0:nv;R.manquants+=disparus.length;
    /* miniature : la dernière image lisible du dossier, réduite, seulement si la fiche n'a pas encore d'image */
    const avMedia=a.media;
    if(!a.media){const im=[...F].reverse().find(f=>EXT_LISIBLE.test(f.nom)&&f.octets<40*1024*1024);
      if(im&&peutEcrire&&miniMax>0){try{const u=await reduireImage(im._f,320);const p='medias/'+a.id+'.jpg';await ecrireMedia(p,u,false);a.media=p;miniMax--;R.miniatures++}catch(e){}}
      else if(im)R.miniaturesRestantes++}
    if(neuf){noter(a,'Créée par le scan du dossier images ('+pl(F.length,'fichier','fichiers')+')');DB.assets.set(a.id,nAsset(a,a.id));L.neuf('assets',a.id);marquer('assets',a.id);R.crees++}
    else if(nv||ch_||disparus.length){noter(a,'Scan : '+[nv?pl(nv,'nouveau fichier','nouveaux fichiers'):'',ch_?pl(ch_,'fichier modifié','fichiers modifiés'):'',disparus.length?pl(disparus.length,'fichier introuvable','fichiers introuvables'):''].filter(Boolean).join(', '));DB.assets.set(a.id,nAsset(a,a.id));marquer('assets',a.id);R.maj++}
    else if(a.media!==avMedia){DB.assets.set(a.id,nAsset(a,a.id));marquer('assets',a.id)}
  }
  /* dossiers déjà connus qui n'existent plus dans le dossier scanné */
  let absents=0;
  for(const a of vivants('assets'))if(a.chemin&&!G.has(a.chemin)&&![...G.keys()].some(k=>k.toLowerCase()===a.chemin.toLowerCase())&&a.fichiers.some(f=>!f.manquant)){L.garder('assets',a);a.fichiers=a.fichiers.map(f=>({...f,manquant:true}));noter(a,'Scan : dossier introuvable dans « '+h.name+' »');marquer('assets',a.id);absents++}
  rendre(true);
  const nomReg=S(DB.studio.dossierImages).replace(/[\\/]+$/,'').split(/[\\/]/).pop();
  const rap=[pl(G.size,'dossier lu','dossiers lus')+' ('+pl(R.fichiers,'image','images')+')',R.crees?pl(R.crees,'fiche créée','fiches créées'):'',R.maj?pl(R.maj,'fiche mise à jour','fiches mises à jour'):'',R.changes?pl(R.changes,'fichier modifié','fichiers modifiés'):'',R.manquants||absents?pl(R.manquants+absents,'élément introuvable','éléments introuvables'):'',R.miniatures?pl(R.miniatures,'miniature ajoutée','miniatures ajoutées'):''].filter(Boolean);
  modal('Scan du dossier images',`<p class="m0">Dossier choisi : <b>${esc(h.name)}</b>${DB.studio.dossierImages?` · réglage : <span class="mono">${esc(DB.studio.dossierImages)}</span>`:''}</p>${nomReg&&nomReg.toLowerCase()!==h.name.toLowerCase()?`<p class="callout warn small m0">Le dossier choisi ne s’appelle pas comme celui des Réglages (« ${esc(nomReg)} ») : les chemins donnés aux agents seraient faux. Choisissez le même dossier, ou corrigez le réglage.</p>`:DB.studio.dossierImages?'':`<p class="callout warn small m0">Indiquez le chemin complet de ce dossier dans Réglages → Studio → « Dossier des images sur le PC » (ex. D:\\StudioIA\\${esc(h.name)}) : il sera donné aux agents.</p>`}<ul class="m0">${rap.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>${R.miniaturesRestantes?`<p class="hint m0">${pl(R.miniaturesRestantes,'miniature sera ajoutée','miniatures seront ajoutées')} au prochain scan${peutEcrire?' (30 au plus par scan, pour ménager GitHub)':' : reliez GitHub pour les enregistrer'}.</p>`:''}<p class="hint m0">Rien n’a été copié dans GitHub à part les fiches, les empreintes et les petites miniatures : vos images restent sur le PC.</p>`);
  toast('Scan terminé',()=>L.annuler());
}
/* ================= vues ================= */
let VUE='accueil',VID='',ONGLET='taches',FT={jeu:'',agent:'',pri:'',q:'',section:''},FM='actives',FH={jeu:'',type:'',q:''},FB={q:'',cat:'',statut:'',jeu:''},GDDV='ecrire',enAttente=false;
let TRI={k:'etape',d:1};const SEL=new Set();let CALM=(()=>{const d=new Date();return new Date(d.getFullYear(),d.getMonth(),1)})();
const ghCache={},viderGh=()=>{for(const k in ghCache)delete ghCache[k]};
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
const dateLongue=()=>{const t=new Date().toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});return t.charAt(0).toUpperCase()+t.slice(1)};
const ICO_CMD='<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
function carteJeuBord(j){
  const ts=tachesDe(j.id),n=ts.length,f=ts.filter(t=>t.etape==='termine').length,e=Math.max(0,EJ.findIndex(x=>x.id===j.etape));
  const dec=ts.filter(t=>t.etape==='validation'&&auditValide(t)).length,bl=ts.filter(t=>t.etape!=='termine'&&(t.qualite.resultat==='BLOCKED'||depsCassees(t).length)).length;
  const qu=vivants('missions').filter(m=>m.jeu===j.id&&ACTIVES.includes(m.statut)&&(m.messages[m.messages.length-1]||{}).type==='question').length;
  const jal=j.jalons.filter(x=>!x.fait&&x.date).sort((a,b)=>a.date<b.date?-1:1)[0];
  const etat=[dec?pl(dec,'décision en attente','décisions en attente'):'',qu?pl(qu,'question d’agent','questions d’agents'):'',bl?pl(bl,'blocage','blocages'):''].filter(Boolean).join(' · ')||(jal?'prochain jalon : '+jal.nom+', '+fD(jal.date):'rien à faire pour vous');
  return `<button class="gc" type="button" style="--c:${col(j.couleur)}" data-go="jeu-${esc(j.id)}"><h3>${esc(j.nom)}<span class="n" title="Tâches terminées">${f}/${n}</span></h3><div class="pipe" role="img" aria-label="Étape ${e+1} sur ${EJ.length} : ${esc(nomDe(EJ,j.etape))}">${EJ.map((x,i)=>`<i class="${i<=e?'on':''}"></i>`).join('')}</div><span class="small mu">${esc(nomDe(EJ,j.etape))} · ${esc(etat)}</span></button>`;
}
function etatPoste(x){
  const a=x.a,m=x.m,q=quotaMoteur(a);
  if(m&&(m.statut==='en_cours'||(m.verrou&&m.verrou.jusqua>Date.now())))return['travail','Au travail'];
  if(q)return['bloque','Quota épuisé'];
  if(m&&m.statut==='bloquee')return['bloque','Bloqué'];
  if(m)return['',nomDe(MS,m.statut)];
  return dispo(a)?['libre','Disponible']:['','Indisponible'];
}
function postes(act){
  return act.map(x=>{const[c,e]=etatPoste(x),q=quotaMoteur(x.a);
    const sous=q?`<span class="quota"></span>Quota épuisé jusqu’au ${fD(q.jusqua)}`:x.m?esc(((x.j||{}).nom?x.j.nom+' · ':'')+x.m.titre)+(x.n>1?' · +'+(x.n-1):''):esc(x.a.competences.slice(0,3).join(', ')||'Aucune mission');
    return `<div class="poste" data-open="${x.m?'m:'+esc(x.m.id):'a:'+esc(x.a.id)}" tabindex="0">${av(x.a.nom,'lg')}<div class="tl"><b>${esc(x.a.nom)}${x.a.role&&x.a.role!==x.a.nom?' <span class="mu" style="font-weight:500">· '+esc(x.a.role)+'</span>':''}</b><small>${sous}</small></div><span class="etat ${c}">${esc(e)}</span></div>`}).join('');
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
  const jeux=vivants('jeux').sort(byOrd),todo=aTraiter(),ts=vivants('taches').filter(t=>vivant('jeux',t.jeu)),G=validations(),act=activite();
  const n=e=>ts.filter(t=>t.etape===e).length,ms=vivants('missions');
  const pm=ms.filter(m=>m.type==='production'&&ACTIVES.includes(m.statut)),am=ms.filter(m=>m.type==='audit'&&['a_faire','prete','en_cours','pause'].includes(m.statut));
  const au=act.filter(x=>etatPoste(x)[0]==='travail').length,sem=Date.now()-7*864e5,fin=ts.filter(t=>t.etape==='termine'&&t.maj>=sem).length,att=ts.filter(t=>t.etape==='backlog'&&depsBloquantes(t).length).length;
  const det=[['a_faire','à lancer'],['prete','en file'],['en_cours','en cours']].map(([k,l])=>{const c=pm.filter(m=>m.statut===k).length;return c?c+' '+l:''}).filter(Boolean).join(' · ')||'aucune mission';
  const etat=!jeux.length?'Prêt à démarrer':[G.total?pl(G.total,'décision vous attend','décisions vous attendent'):'Rien à décider pour l’instant',au?pl(au,'agent au travail','agents au travail'):''].filter(Boolean).join(' · ');
  let h=`<div class="hello"><div><p class="eyebrow">${esc(dateLongue())}</p><h1>Salle de contrôle</h1><p class="mu m0">${esc(etat)}</p></div><button class="cmd" type="button" data-act="recherche">${ICO_CMD}<span>Que voulez-vous faire ? Chercher, ouvrir…</span><kbd>Ctrl K</kbd></button></div>`;
  if(!jeux.length)h+=`<div class="vide sec">${VIDE_SVG}<div><h2>Aucun jeu pour l’instant</h2><p>Déposez votre première demande de jeu. Avec le modèle « Standard StudioIA », ses départements et ses tâches sont créés d’un coup, avec leurs dépendances.</p><div class="btns"><button class="btn" type="button" data-act="jeu-new">Déposer une demande de jeu</button>${vivants('agents').length?'':'<button class="btn ghost" type="button" data-act="agents-def">Créer les agents proposés</button>'}</div></div></div>`;
  else h+=`<section class="panel sec" aria-label="Chaîne de production"><div class="ph"><h2>Chaîne de production <span class="mu" style="font-weight:500;font-size:.85rem">${pl(ts.filter(t=>t.etape!=='termine').length,'tâche en cours','tâches en cours')}</span></h2></div><div class="chain">
    <a class="st" href="#taches"><span class="sl">Backlog</span><b>${n('backlog')}</b><small>${att?pl(att,'attend une dépendance','attendent une dépendance'):'prêtes à confier'}</small></a>
    <a class="st prod" href="#missions"><span class="sl">Production</span><b>${n('production')}</b><small>${esc(det)}</small></a>
    <a class="st aud" href="#missions"><span class="sl">Audit</span><b>${n('audit')}</b><small>${am.length?pl(am.length,'audit en cours','audits en cours'):'aucun audit en cours'}</small></a>
    <a class="st val" href="#validations"><span class="sl"><span class="long">Votre validation</span><span class="court">À vous</span></span><b>${n('validation')}</b><small>${G.valider.length?'à vous de jouer':'rien à valider'}</small></a>
    <a class="st fin" href="#taches"><span class="sl">Terminé</span><b>${n('termine')}</b><small>${fin?fin+' cette semaine':'au total'}</small></a></div></section>`;
  h+=`<div class="grid2 sec"><div class="panel"><div class="ph"><h2>À décider${G.total?` <span class="chip q-BLOCKED">${G.total}</span>`:''}</h2><a class="btn sm ghost" href="#validations">Tout voir</a></div>${todo.length?`<div class="rows">${todo.slice(0,8).map(x=>x.txt==='Tâche à valider'?`<div class="rowi"><div class="tl" data-open="${x.open}" tabindex="0" style="cursor:pointer"><b>${esc(x.sous)}</b><small>Audit réussi : à vous de valider</small></div><div class="btns" style="flex-wrap:nowrap"><button class="btn sm" type="button" data-act="val-ok" data-id="${esc(x.open.slice(2))}">Valider</button><button class="btn sm ghost" type="button" data-act="val-non" data-id="${esc(x.open.slice(2))}">Renvoyer</button></div></div>`:`<div class="rowi" data-open="${x.open}" tabindex="0"><div class="tl"><b>${esc(x.txt)}</b><small>${esc(x.sous)}</small></div>${chipQ(x.q)}</div>`).join('')}</div>`:'<p class="empty">Rien à décider pour l’instant.</p>'}</div>
  <div class="panel"><div class="ph"><h2>Le plateau <span class="mu" style="font-weight:500;font-size:.85rem">qui travaille maintenant</span></h2><a class="btn sm ghost" href="#agents">Tous les agents</a></div>${act.length?postes(act):`<p class="empty">Aucun agent.</p><button class="btn sm ghost" type="button" data-act="agents-def">Créer les agents proposés</button>`}</div></div>`;
  if(jeux.length)h+=`<div class="panel sec"><div class="ph"><h2>Jeux <span class="mu" style="font-weight:500;font-size:.85rem">${pl(jeux.filter(j=>j.etape!=='publie').length,'en cours','en cours')}</span></h2><a class="btn sm ghost" href="#jeux">Tous les jeux</a></div><div class="gcards">${jeux.map(carteJeuBord).join('')}</div></div>`;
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
  let h=`<div class="hello"><p class="eyebrow">Ce qui a besoin de vous</p><h1>À décider</h1></div><p class="hint" style="margin:-.6rem 0 1rem">Le circuit est imposé : production, rapport du producteur, audit par un autre agent, contrôle qualité réussi, puis votre validation adaptée à la livraison (document, contrôle technique ou test en jeu).</p>`;
  h+=bloc('Tâches prêtes à valider','Elles ont passé l’audit indépendant. Validez-les ou renvoyez-les en production.',G.valider,t=>{const a=auditCourant(t),p=prodCourante(t);return `<div class="rowi"><div class="tl" data-open="t:${esc(t.id)}" tabindex="0" style="cursor:pointer"><b>${esc(t.titre)}</b><small>${esc((DB.jeux.get(t.jeu)||{}).nom||'')}${p?' · produite par '+esc(agentNom(p.agent)):''}${a?' · auditée par '+esc(agentNom(a.agent)):''}${p&&p.pr?' · PR liée':''}</small></div><div class="btns" style="flex-wrap:nowrap"><button class="btn sm" type="button" data-act="val-ok" data-id="${esc(t.id)}">Valider</button><button class="btn sm ghost" type="button" data-act="val-non" data-id="${esc(t.id)}">Renvoyer</button></div></div>`});
  h+=bloc('Audits à confier','Le producteur a rendu un rapport PASS : un autre agent doit vérifier.',G.audit,t=>`<div class="rowi"><div class="tl" data-open="t:${esc(t.id)}" tabindex="0" style="cursor:pointer"><b>${esc(t.titre)}</b><small>${t.attente==='audit'?'Aucun auditeur disponible : rendez un agent disponible ou élargissez un périmètre':'Pas encore d’auditeur'}</small></div><button class="btn sm ghost" type="button" data-act="val-audit" data-id="${esc(t.id)}">Confier l’audit</button></div>`);
  h+=bloc('Rapports en échec et blocages','',G.rapports,m=>`<div class="rowi" data-open="m:${esc(m.id)}" tabindex="0">${av(agentNom(m.agent)||'?')}<div class="tl"><b>${esc(m.titre)}</b><small>${esc(agentNom(m.agent))} · ${esc(nomDe(MS,m.statut))}</small></div>${chipQ(m.resultat||'BLOCKED')}</div>`);
  h+=bloc('Questions des agents','',G.questions,m=>{const q=m.messages[m.messages.length-1];return `<div class="rowi" data-open="m:${esc(m.id)}" tabindex="0">${av(agentNom(m.agent)||'?')}<div class="tl"><b>${esc(m.titre)}</b><small>${esc(q.texte.slice(0,160))}</small></div><span class="btn sm ghost">Répondre</span></div>`});
  h+=bloc('Dépendances supprimées ou introuvables','Ces tâches attendent une tâche mise à la corbeille sans être terminée, ou qui n’existe plus. Elles restent bloquées : restaurez la tâche attendue depuis la corbeille, ou retirez la dépendance dans la fiche.',G.deps,t=>`<div class="rowi" data-open="t:${esc(t.id)}" tabindex="0"><div class="tl"><b>${esc(t.titre)}</b><small>Attend : ${esc(depsCassees(t).map(x=>x.titre+(x.raison==='supprimée'?' (à la corbeille)':'')).join(', '))}</small></div>${chipQ('BLOCKED')}</div>`);
  h+=bloc('Preuves à vérifier','La pull request touche des fichiers hors du périmètre de l’agent, ne correspond pas à son compte GitHub, n’a pas pu être vérifiée en entier, n’a jamais été vérifiée, ou a changé de commit. La validation reste refusée tant qu’une vérification complète et conforme du commit actuel n’existe pas.',G.preuves,m=>`<div class="rowi" data-open="m:${esc(m.id)}" tabindex="0"><div class="tl"><b>${esc(m.titre)}</b><small>${esc(m.preuves.verif&&m.preuves.verif.problemes.length?m.preuves.verif.problemes.join(' · '):preuveBloquante(m))}</small></div>${ICO2.alerte}</div>`);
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
  return `<div class="board${kind==='jeux'?' etapes':''}" data-kind="${kind}"${extra||''}>${etapes.map(e=>{const cs=items.filter(x=>x.etape===e.id).sort(byOrd);return `<div class="col" data-col="${e.id}" style="--c:${col(e.c)}"><h2 class="colh"><span class="dot"></span>${esc(e.nom)}<span class="n">${cs.length}</span></h2><div class="cards">${cs.map(carte).join('')}</div><form class="qadd" data-col="${e.id}"><input placeholder="+ Ajouter" aria-label="Ajouter dans ${esc(e.nom)}" autocomplete="off" maxlength="200"></form></div>`}).join('')}</div>`;
}
function vJeux(){
  return `<div class="ph"><h1>Jeux</h1><button class="btn" type="button" data-act="jeu-new">+ Nouvelle demande de jeu</button></div><p class="hint" style="margin:-.4rem 0 1rem">Faites glisser un jeu d’une étape à l’autre : les tâches prévues pour chaque étape sont ajoutées automatiquement. Touchez un jeu pour ouvrir sa page.</p>`+plateau('jeux',EJ,vivants('jeux'),carteJeu);
}
/* fil du parcours : production, rapport, audit, contrôle qualité, votre validation */
function railTache(t){
  if(t.etape==='termine')return '<div class="rail" aria-hidden="true">'+'<i class="f"></i>'.repeat(5)+'</div>';
  const p=prodCourante(t),a=auditActif(t),ok=auditValide(t),pp=p&&p.resultat==='PASS'&&['rapport','validee'].includes(p.statut);
  const c=[pp?'p':p&&ACTIVES.includes(p.statut)?'p en':'',pp?'p':'',ok?'a':a?'a en':'',ok?'a':'',t.etape==='validation'?'v en':''];
  return `<div class="rail" aria-hidden="true">${c.map(x=>`<i class="${x}"></i>`).join('')}</div>`;
}
function carteTache(t,avecJeu){
  const p=PRI.find(x=>x.id===t.priorite),j=DB.jeux.get(t.jeu),n=t.sousTaches.length,ok=t.sousTaches.filter(s=>s.ok).length,m=vivant('missions',t.mission),resp=agentNom(t.responsable),dep=depsNonFinies(t);
  const tags=(avecJeu&&j?`<span class="chip" style="--c:${col(j.couleur)}">${esc(j.nom)}</span>`:'')+(t.section?`<span class="chip pl">${esc(t.section)}</span>`:'')+(t.priorite!=='normale'?`<span class="chip" style="--c:${col(p.c)}">${p.nom}</span>`:'')+chipQ(t.qualite.resultat)+(dep.length&&t.etape!=='termine'?`<span class="chip pl" title="Attend : ${esc(dep.map(x=>x.titre).join(', '))}">${ICO2.dep} attend ${dep.length}</span>`:'')+(t.attente&&t.attente!=='audit'&&!dep.length?`<span class="chip q-BLOCKED" title="${esc(t.attente)}">${ICO2.alerte} en attente</span>`:'');
  return `<article class="card${t.etape==='termine'?' done':''}" data-id="${esc(t.id)}" tabindex="0"><div class="ct">${t.etape==='termine'?ICO.ok:''}<span>${esc(t.titre)}</span></div>${tags?`<div class="tags">${tags}</div>`:''}${railTache(t)}<div class="cf">${resp?av(resp,'sm'):''}${m?`<span title="Mission">${m.verrou?ICO2.verrou:''}${esc(nomDe(MS,m.statut))}</span>`:t.competence===COMP_VOUS&&t.etape!=='termine'?'<span>À vous</span>':''}${n?`<span>${ICO.sub}${ok}/${n}</span>`:''}<span style="flex:1"></span>${t.echeance?`<span class="${t.echeance<today()&&t.etape!=='termine'?'late':''}">${fD(t.echeance)}</span>`:''}</div></article>`;
}
/* ---------- tâches : colonnes, liste, calendrier, Gantt ---------- */
const MODES=[['colonnes','Colonnes'],['liste','Liste'],['calendrier','Calendrier'],['gantt','Gantt']];
const modeT=()=>MODES.some(x=>x[0]===PREF.mode)?PREF.mode:'colonnes';
const ICOM={colonnes:'<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4" width="5" height="16" rx="1.5"/><rect x="10.5" y="4" width="5" height="11" rx="1.5"/><rect x="17.5" y="4" width="3" height="7" rx="1.2"/></svg>',liste:'<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/></svg>',calendrier:'<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',gantt:'<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h9M8 12h10M12 18h8"/></svg>'};
const segModes=()=>`<div class="seg modes" role="group" aria-label="Affichage">${MODES.map(([k,n])=>`<label title="${n}"><input type="radio" name="mode-t" value="${k}"${modeT()===k?' checked':''}><span>${ICOM[k]}<span class="lb">${n}</span></span></label>`).join('')}</div>`;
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
  return `<div class="gantt"><div class="gin" style="min-width:calc(12rem + ${W}px)"><div class="gr ghd"><div class="gl"></div><div class="gt">${marques.join('')}</div></div><i class="today" style="left:calc(12rem + (100% - 12rem) * ${(pct(a)/100).toFixed(4)})"></i>${jal.length?`<div class="gr"><div class="gl mu">Jalons</div><div class="gt">${jal.map(x=>`<span class="gj" style="left:${pct(x.date)}%" title="${esc(x.nom)} · ${fD(x.date)}">◆</span>`).join('')}</div></div>`:''}${[...groupes].map(([g,l])=>`<div class="gg">${esc(g)}</div>${l.map(ligne).join('')}`).join('')}</div></div><p class="hint">${sans?pl(sans,'tâche sans date n’est','tâches sans dates ne sont')+' pas affichée'+(sans>1?'s':'')+'. ':''}Une barre entourée de rouge commence avant la fin d’une tâche dont elle dépend. Touchez une barre pour ouvrir la tâche.</p><div class="gleg" aria-label="Légende">${ET.map(e=>`<span><i style="--c:${col(e.c)}"></i>${esc(e.nom)}</span>`).join('')}<span><i style="--c:var(--panel);box-shadow:0 0 0 2px var(--neg-fill)"></i>Commence trop tôt</span><span style="color:var(--acc)">◆ jalon · trait ambre : aujourd’hui</span></div>`;
}
function vJeu(){
  const j=vivant('jeux',VID);if(!j)return vJeux();
  const ts=tachesDe(j.id),f=ts.filter(t=>t.etape==='termine').length;
  let h=`<a class="back" href="#jeux">← Jeux</a><div class="ph jh" style="--c:${col(j.couleur)}"><h1><span class="dot" style="width:.85rem;height:.85rem;border-radius:3px"></span>${esc(j.nom)}</h1><div class="btns" style="flex-wrap:nowrap"><select id="j-etape" aria-label="Étape du jeu" style="width:auto">${optsDe(EJ,j.etape)}</select><details class="menu"><summary aria-label="Plus d’actions sur le jeu" title="Plus d’actions">⋯</summary><div class="mm"><button type="button" data-act="jeu-edit">Modifier le jeu</button><button type="button" data-act="jeu-modele">Modèle de projet</button>${j.depot?`<a href="https://github.com/${esc(j.depot)}" target="_blank" rel="noopener">Ouvrir le dépôt sur GitHub</a>`:''}</div></details></div></div>`;
  h+=`<p class="mu" style="margin:0">${[j.plateforme,j.genre,j.demandeur?'Demandé par '+j.demandeur:'',ts.length?f+'/'+ts.length+' tâches terminées':''].filter(Boolean).map(esc).join(' · ')}${j.depot?` · <span class="mono">${esc(j.depot)}</span>`:''}</p>`;
  if(j.description.trim())h+=`<p style="max-width:70ch">${esc(j.description)}</p>`;
  const O=[['taches','Chaîne'],['gdd','Cahier des charges'],['route','Feuille de route'],['github','GitHub'],['hist','Journal']];
  h+=`<div class="tabs2" role="tablist">${O.map(([k,n])=>`<button type="button" role="tab" data-onglet="${k}" aria-selected="${ONGLET===k}">${n}</button>`).join('')}</div>`;
  if(ONGLET==='taches'){
    h+=`<div class="filters">${segModes()}<button class="btn sm ghost" type="button" data-act="tache-new">+ Tâche</button><button class="btn sm ghost" type="button" data-act="auto-jeu">Attribuer le backlog</button>${j.sections.length?`<select id="f-section" aria-label="Section"><option value="">Toutes les sections</option>${j.sections.map(s=>`<option${FT.section===s?' selected':''}>${esc(s)}</option>`).join('')}</select>`:''}</div>`;
    h+=vueTaches(ts.filter(t=>!FT.section||t.section===FT.section),j.id);
  }else if(ONGLET==='gdd'){
    h+=`<div class="grid2"><div class="panel"><div class="ph"><h2>Cahier des charges (GDD)</h2><div class="seg" role="group" aria-label="Mode"><label><input type="radio" name="gddv" value="ecrire"${GDDV==='ecrire'?' checked':''}><span>Écrire</span></label><label><input type="radio" name="gddv" value="voir"${GDDV==='voir'?' checked':''}><span>Aperçu</span></label></div></div>${GDDV==='ecrire'?`<textarea id="j-gdd" class="gdd" aria-label="Cahier des charges" placeholder="# Concept&#10;Le jeu en une phrase…&#10;&#10;## Gameplay&#10;- …">${esc(j.gdd)}</textarea><p class="hint">Titres avec #, listes avec -, gras avec **mot**. Enregistré automatiquement. Les agents reçoivent le sommaire et les parties utiles à leur tâche${j.gddFichier?', avec le chemin du fichier complet dans le dépôt':''}.</p>`:`<div class="md">${md(j.gdd)}</div>`}${j.depot&&j.gddFichier?`<div class="box" style="margin-top:.8rem"><p class="m0 small">Fichier du dépôt : <span class="mono">${esc(j.depot)}/${esc(j.gddFichier)}</span>${j.gddSource&&j.gddSource.date?` · importé le ${fAt(j.gddSource.date)}`:''}</p><div><button class="btn sm ghost" type="button" data-act="gdd-import">Importer depuis le dépôt</button></div></div>`:`<p class="hint">Votre cahier des charges est déjà un fichier du dépôt du jeu ? Indiquez son chemin dans « ⋯ → Modifier le jeu » pour l’importer et le donner aux agents.</p>`}</div>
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
  return `<div class="ph"><h1>Chaîne de production</h1><div class="btns"><button class="btn sm ghost" type="button" data-act="auto-tout">Attribuer le backlog</button><button class="btn sm" type="button" data-act="tache-new">+ Tâche</button></div></div>
  <div class="filters">${segModes()}<input type="search" id="ft-q" placeholder="Filtrer" aria-label="Filtrer les tâches" value="${esc(FT.q)}"><select id="ft-jeu" aria-label="Jeu">${optsDe(jeuxTries(),FT.jeu,'Tous les jeux')}</select><select id="ft-agent" aria-label="Agent">${optsDe(agentsTries(),FT.agent,'Tous les agents')}</select><select id="ft-pri" aria-label="Priorité">${optsDe(PRI,FT.pri,'Toutes priorités')}</select></div>`+(vivants('jeux').length?vueTaches(ts,FT.jeu):'<div class="panel"><p class="empty">Créez d’abord un jeu : les tâches appartiennent toujours à un jeu.</p><button class="btn" type="button" data-act="jeu-new">Déposer une demande de jeu</button></div>');
}
function vMissions(){
  const G={actives:ACTIVES,a_faire:['a_faire'],prete:['prete'],en_cours:['en_cours','pause'],rapport:['rapport'],bloquee:['bloquee'],finies:['validee','refusee','obsolete']};
  const ms=vivants('missions').filter(m=>G[FM].includes(m.statut)).sort((a,b)=>b.maj-a.maj);
  const tabs=[['actives','Actives'],['a_faire','À lancer'],['prete','En file'],['en_cours','En cours'],['rapport','Rapports'],['bloquee','Bloquées'],['finies','Terminées']];
  return `<div class="ph"><h1>Missions</h1></div><p class="hint" style="margin:-.4rem 0 .6rem">Une mission est l’exécution d’une tâche par un agent : production, puis audit par un autre agent. Sans orchestrateur : copiez les consignes, collez-les dans Claude, Codex ou ChatGPT, puis collez son rapport ici.</p><div class="tabs2" role="tablist">${tabs.map(([k,n])=>{const c=vivants('missions').filter(m=>G[k].includes(m.statut)).length;return `<button type="button" role="tab" data-fm="${k}" aria-selected="${FM===k}">${n} <span class="mu">${c}</span></button>`}).join('')}</div>
  <div class="panel">${ms.length?`<div class="rows">${ms.map(m=>`<div class="rowi" data-open="m:${esc(m.id)}" tabindex="0">${av(agentNom(m.agent)||'?')}<div class="tl"><b>${m.verrou?ICO2.verrou+' ':''}${esc(m.titre)}</b><small>${esc(nomDe(MTYPES,m.type))} · ${esc((DB.jeux.get(m.jeu)||{}).nom||'')} · ${esc(agentNom(m.agent))}${m.tentative>1?' · tentative '+m.tentative:''} · ${fAt(m.maj)}</small></div>${m.priorite!=='normale'?chipDe(PRI,m.priorite):''}${chipQ(m.resultat)}${chipDe(MS,m.statut)}</div>`).join('')}</div>`:'<p class="empty">Aucune mission ici. Ouvrez une tâche et touchez « Confier à un agent ».</p>'}</div>`;
}
function vAgents(){
  const ag=agentsTries(),gd=DB.studio.gameDirector,act=activite();
  let h=`<div class="ph"><h1>Le plateau <span class="mu" style="font-weight:500;font-size:1rem">vos agents</span></h1><div class="btns">${ag.length?'':'<button class="btn ghost" type="button" data-act="agents-def">Créer les agents proposés</button>'}<button class="btn" type="button" data-act="agent-new">+ Agent</button></div></div>`;
  if(ag.length)h+=`<div class="panel"><div class="ph"><h2>Activité en direct</h2></div><div class="scroll"><table class="tl-t"><thead><tr><th>Agent</th><th>Rôle</th><th>Moteur</th><th>Projet</th><th>Mission</th><th>État</th><th>Dernière activité</th></tr></thead><tbody>${act.map(x=>`<tr data-open="${x.m?'m:'+esc(x.m.id):'a:'+esc(x.a.id)}" tabindex="0"><td class="nm">${esc(x.a.nom)}</td><td>${esc(x.a.role)}</td><td>${esc(nomDe(TYPES,x.a.type))}</td><td>${esc((x.j||{}).nom||'')}</td><td>${x.m?esc(x.m.titre)+(x.n>1?' <span class="mu">+'+(x.n-1)+'</span>':''):'<span class="mu">—</span>'}</td><td><span class="chip${x.m?'':' pl'}">${esc(x.etat)}</span>${x.err?' <span class="chip q-FAIL" title="Exécutions en erreur sur 7 jours">'+x.err+' erreur'+(x.err>1?'s':'')+'</span>':''}</td><td class="mu">${x.der?fAt(x.der):'—'}</td></tr>`).join('')}</tbody></table></div></div>`;
  h+=`<div class="panel sec"><div class="ph"><h2>Moteurs et quotas</h2></div><p class="hint" style="margin-top:-.4rem">Plusieurs agents (rôles) peuvent utiliser le même moteur : son quota est partagé. Quand un quota est épuisé, aucun de ses agents ne reçoit de mission.</p><div class="rows">${MOTEURS.map(mo=>{const q=DB.studio.quotas[mo.id],ep=q.jusqua&&q.jusqua>=today(),n=ag.filter(a=>a.type===mo.id).length;return `<div class="rowi"><div class="tl"><b>${mo.nom}</b><small>${pl(n,'agent','agents')}${q.note?' · '+esc(q.note):''}</small></div>${ep?`<span class="chip q-FAIL">Épuisé jusqu’au ${fD(q.jusqua)}</span>`:'<span class="chip" style="--c:#2E9B6A">Disponible</span>'}<button class="btn sm ghost" type="button" data-act="quota" data-id="${mo.id}">Modifier</button></div>`}).join('')}</div></div>`;
  h+=`<p class="hint sec">Chaque agent est un rôle logique avec son périmètre : jeux, dossiers et actions autorisés. L’attribution automatique exige la compétence demandée ; l’audit est toujours fait par un autre agent que le producteur.</p>`;
  h+=ag.length?`<div class="gcards">${ag.map(a=>{const ms=vivants('missions').filter(m=>m.agent===a.id),ok=ms.filter(m=>m.resultat==='PASS').length,ko=ms.filter(m=>m.resultat==='FAIL').length;return `<button class="gc acard" type="button" data-open="a:${esc(a.id)}" style="--c:${hc(a.nom)}"><div class="top">${av(a.nom,'lg')}<div><h3>${esc(a.nom)}${a.id===gd?' <span class="chip">Game Director</span>':''}</h3><span class="mu small">${esc(nomDe(TYPES,a.type))}${a.role?' · '+esc(a.role):''}${a.compteGithub?' · @'+esc(a.compteGithub):''}</span></div></div><div class="tags" style="display:flex;flex-wrap:wrap;gap:.3rem">${dispo(a)?'<span class="chip" style="--c:#2E9B6A">Disponible</span>':`<span class="chip pl">${quotaMoteur(a)?'Quota du moteur épuisé':a.quotaJusqua&&a.quotaJusqua>=today()?'Indisponible jusqu’au '+fD(a.quotaJusqua):'Indisponible'}</span>`}${a.competences.slice(0,4).map(c=>`<span class="chip pl">${esc(c)}</span>`).join('')}</div><span class="small mu">${pl(charge(a.id),'mission','missions')} en cours · ${ok} PASS · ${ko} FAIL · ${a.perimetre.jeux.includes('*')?'tous les jeux':pl(a.perimetre.jeux.length,'jeu autorisé','jeux autorisés')}</span></button>`}).join('')}</div>`:'<div class="panel"><p class="empty">Aucun agent. « Créer les agents proposés » ajoute Game Director, Claude, Codex et ChatGPT avec des réglages de départ que vous pourrez modifier.</p></div>';
  return h;
}
/* ---------- bibliothèque ---------- */
function vBiblio(){
  const q=FB.q.toLowerCase(),L=vivants('assets').filter(a=>(!FB.cat||a.categorie===FB.cat)&&(!FB.statut||a.statut===FB.statut)&&(!FB.jeu||a.projets.includes(FB.jeu))&&(!q||(a.nom+' '+a.tags.join(' ')+' '+a.description+' '+a.version).toLowerCase().includes(q))).sort((a,b)=>a.categorie.localeCompare(b.categorie,'fr')||a.nom.localeCompare(b.nom,'fr'));
  return `<div class="ph"><h1>Bibliothèque</h1><div class="btns">${'showDirectoryPicker' in window?'<button class="btn ghost" type="button" data-act="scan-images">Scanner le dossier images</button>':''}<button class="btn" type="button" data-act="asset-new">+ Asset</button></div></div><p class="hint" style="margin:-.4rem 0 .4rem">Les éléments réutilisables par tous les jeux : personnages, villes, véhicules, armes, composants Unity… Les agents la consultent avant de créer : réutiliser, sinon adapter, sinon créer.</p><p class="small m0" style="margin-bottom:1rem">Images rangées sur le PC : <span class="mono">${esc(DB.studio.dossierImages||'dossier non renseigné (Réglages → Studio)')}</span>${'showDirectoryPicker' in window?'':' · <span class="mu">le scan du dossier se fait depuis Chrome ou Edge sur l’ordinateur</span>'}</p>
  <div class="filters"><input type="search" id="fb-q" placeholder="Rechercher un asset" aria-label="Rechercher un asset" value="${esc(FB.q)}"><select id="fb-cat" aria-label="Catégorie">${optsTxt(CATS,FB.cat,'Toutes catégories')}</select><select id="fb-statut" aria-label="Statut">${optsDe(AST,FB.statut,'Tous statuts')}</select><select id="fb-jeu" aria-label="Projet">${optsDe(jeuxTries(),FB.jeu,'Tous les projets')}</select></div>
  ${L.length?`<div class="acards">${L.map(a=>`<button class="ac" type="button" data-open="s:${esc(a.id)}"><span class="vign" ${a.media?`data-media="${esc(a.media)}"`:''}><span>${esc(ini(a.categorie))}</span></span><span class="ab"><b>${esc(a.nom)}</b><span class="tags" style="display:flex;flex-wrap:wrap;gap:.3rem"><span class="chip pl">${esc(a.categorie)}</span>${a.version?`<span class="chip pl">v${esc(a.version)}</span>`:''}${chipDe(AST,a.statut)}${chipQ(a.test.resultat)}</span><small class="mu">${[a.triangles?a.triangles.toLocaleString('fr-FR')+' triangles':'',a.lods,a.unity?'Unity '+a.unity:'',a.projets.length?pl(a.projets.length,'projet','projets'):'',a.fichiers.length?pl(a.fichiers.filter(f=>!f.manquant).length,'image sur le PC','images sur le PC')+(a.fichiers.some(f=>f.manquant)?' · '+pl(a.fichiers.filter(f=>f.manquant).length,'introuvable','introuvables'):''):''].filter(Boolean).map(esc).join(' · ')}</small>${a.chemin?`<small class="mono mu" style="font-size:.75rem;overflow-wrap:anywhere">${esc(a.chemin)}</small>`:''}</span></button>`).join('')}</div>`:`<div class="panel"><p class="empty">${vivants('assets').length?'Aucun asset ne correspond.':'La bibliothèque est vide. Ajoutez un asset, ou depuis une tâche terminée, touchez « Ajouter à la bibliothèque ».'}</p></div>`}`;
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
  return `<div class="ph"><h1>Journal</h1></div><p class="hint" style="margin:-.4rem 0 1rem">Toutes les actions, de vous et des agents, avec leur date et leur identifiant d’exécution. Chaque modification est aussi gardée dans l’historique du dépôt GitHub.</p><div class="filters"><input type="search" id="fh-q" placeholder="Rechercher" aria-label="Rechercher dans l’historique" value="${esc(FH.q)}"><select id="fh-jeu" aria-label="Jeu">${optsDe(jeuxTries(),FH.jeu,'Tous les jeux')}</select><select id="fh-type" aria-label="Type">${optsDe([{id:'a',nom:'Actions'},{id:'c',nom:'Commentaires'},{id:'m',nom:'Messages des missions'}],FH.type,'Tout')}</select></div><div class="panel">${listeEvts(L.slice(0,300))}${L.length>300?'<p class="hint">Les 300 plus récents sont affichés.</p>':''}</div>`;
}
/* ---------- réglages ---------- */
function vReglages(){
  const g=CFG&&!CFG.local,ui=window.UI?UI.get():{theme:'auto',size:'n'},gd=DB.studio.gameDirector,corb=COLS.reduce((n,c)=>n+[...DB[c].values()].filter(x=>x.supprime).length,0);
  return `<div class="ph"><h1>Réglages</h1></div><div class="grid2">
  <div class="panel"><div class="ph"><h2>GitHub</h2></div>${g?`<dl class="kv"><dt>Dépôt des données</dt><dd>${esc(CFG.owner+'/'+CFG.repo)}</dd><dt>État</dt><dd><span data-sync class="syncst"></span></dd><dt>Clé d’écriture</dt><dd>dépôt des données seulement</dd><dt>Clé de lecture des jeux</dt><dd>${TOKEN_JEUX?'enregistrée (lecture seule)':'<span class="mu">aucune : branches et pull requests des jeux non lisibles</span>'}</dd></dl><div class="btns" style="margin-top:.9rem"><button class="btn sm" type="button" data-act="sync">Synchroniser maintenant</button><button class="btn sm ghost" type="button" data-act="cle">Changer la clé d’écriture</button><button class="btn sm ghost" type="button" data-act="cle-jeux">${TOKEN_JEUX?'Changer la clé de lecture des jeux':'Ajouter la clé de lecture des jeux'}</button><button class="btn sm ghost" type="button" data-act="droits">Vérifier la séparation des droits</button><button class="btn sm ghost" type="button" data-act="appareil">Ajouter un appareil</button></div><p class="hint">Quand le même élément est modifié à deux endroits (vous, un agent), chaque changement est gardé champ par champ ; si le même champ a changé des deux côtés, la modification la plus récente gagne.</p>`:`<p>Vos données sont seulement sur cet appareil. Reliez GitHub pour les retrouver sur votre téléphone et les rendre lisibles par les agents.</p><button class="btn" type="button" data-act="relier">Relier GitHub</button>`}</div>
  <div class="panel"><div class="ph"><h2>Studio</h2></div><div class="frow"><label for="r-nom">Votre prénom (signe vos actions et validations)</label><input id="r-nom" value="${esc(PREF.nom||'')}" maxlength="40" autocomplete="off"></div><div class="frow" style="margin-top:.8rem"><label for="r-gd">Game Director (coordination, audits)</label><select id="r-gd">${optsDe(agentsTries(),gd,'Aucun')}</select></div><label class="chk" style="margin-top:.6rem"><input type="checkbox" id="r-audit"${DB.studio.autoAudit?' checked':''}>Confier l’audit automatiquement après un rapport PASS</label><label class="chk"><input type="checkbox" id="r-auto"${DB.studio.autoTaches!==false?' checked':''}>Créer les tâches prévues quand un jeu change d’étape</label><button class="btn sm ghost" type="button" data-act="cl-edit" style="margin-top:.4rem">Modifier les tâches de chaque étape</button><div class="frow" style="margin-top:.9rem"><label for="r-dossier">Dossier des images sur le PC</label><input id="r-dossier" value="${esc(DB.studio.dossierImages)}" placeholder="Ex. : D:\StudioIA\Bibliotheque" autocomplete="off" spellcheck="false" class="mono"></div><p class="hint">Les images lourdes restent sur le PC (sauvegardé par OneDrive, Google Drive ou un disque externe) ; GitHub ne garde que les fiches, les miniatures et les empreintes.</p><div class="frow" style="margin-top:.6rem"><label for="r-recette">Recette Unity : points à cocher avant de valider (un par ligne, vide = pas de recette)</label><textarea id="r-recette" rows="4">${esc(DB.studio.recette.join('\n'))}</textarea></div></div>
  <div class="panel"><div class="ph"><h2>Modèles de projet</h2><button class="btn sm ghost" type="button" data-act="modele-new">+ Modèle</button></div>${DB.studio.modeles.length?`<div class="rows">${DB.studio.modeles.map(m=>`<div class="rowi" data-act="modele-edit" data-id="${esc(m.id)}" tabindex="0"><div class="tl"><b>${esc(m.nom)}</b><small>${pl(m.sections.length,'section','sections')} · ${pl(m.taches.length,'tâche','tâches')}</small></div><span class="btn sm ghost">Modifier</span></div>`).join('')}</div>`:'<p class="empty">Aucun modèle.</p>'}<p class="hint">Un modèle crée d’un coup les sections et les tâches d’un nouveau jeu, avec leurs dépendances. Depuis la page d’un jeu, « Modèle » permet aussi d’enregistrer ce jeu comme modèle.</p></div>
  <div class="panel"><div class="ph"><h2>Ordinateur de production</h2></div>${blocPc()}</div>
  <div class="panel"><div class="ph"><h2>Corbeille</h2></div><p class="m0">${corb?pl(corb,'élément supprimé','éléments supprimés')+'. Ils sont gardés 30 jours puis effacés.':'La corbeille est vide.'}</p>${corb?'<button class="btn sm ghost" type="button" data-act="corbeille" style="margin-top:.6rem">Ouvrir la corbeille</button>':''}</div>
  <div class="panel"><div class="ph"><h2>Sauvegarde</h2></div><div class="btns"><button class="btn sm ghost" type="button" data-act="export">Télécharger une sauvegarde</button><label class="btn sm ghost" for="r-import">Restaurer une sauvegarde</label><input type="file" id="r-import" accept="application/json,.json" class="vh"></div><p class="hint">La restauration ajoute les éléments de la sauvegarde qui manquent ou sont plus récents ; rien n’est effacé. L’historique du dépôt GitHub garde aussi toutes les versions.</p></div>
  <div class="panel"><div class="ph"><h2>Apparence</h2></div><div class="seg" role="group" aria-label="Thème">${[['auto','Automatique'],['light','Clair'],['dark','Sombre']].map(([k,n])=>`<label><input type="radio" name="r-theme" value="${k}"${ui.theme===k?' checked':''}><span>${n}</span></label>`).join('')}</div><div class="seg" role="group" aria-label="Taille du texte" style="margin-top:.6rem">${[['n','Texte normal'],['l','Grand'],['xl','Très grand']].map(([k,n])=>`<label><input type="radio" name="r-size" value="${k}"${ui.size===k?' checked':''}><span>${n}</span></label>`).join('')}</div></div>
  <div class="panel"><div class="ph"><h2>Sécurité</h2></div><div class="btns"><button class="btn sm ghost" type="button" data-act="mdp">Changer le mot de passe</button><button class="btn sm ghost" type="button" data-act="lock">Verrouiller</button></div><p class="hint">Le mot de passe chiffre la clé GitHub et la copie des données gardée sur cet appareil. Vos applis Mes comptes, Mes mots de passe et Demandes de jeux partagent la même adresse (shogunric.github.io) : ce chiffrement empêche l’une de lire les données de l’autre.</p><button class="btn sm ghost danger" type="button" data-act="oublier" style="margin-top:.4rem">Oublier cet appareil</button></div>
  <div class="panel"><div class="ph"><h2>À propos</h2></div><p class="m0">Demandes de jeux, version ${APPV}. Protocole des agents v${PROTO_V} (fichier LISEZMOI-AGENTS.md du dépôt des données).</p></div></div>`;
}
/* ================= fiches (tâche, mission) ================= */
let TIR=null;
const objTir=()=>TIR&&(TIR.type==='t'?vivant('taches',TIR.id):vivant('missions',TIR.id));
function ouvrirTiroir(type,id){viderPlans();TIR={type,id};$('#drawer').hidden=false;$('#veil').hidden=false;majTiroir(true);const b=$('#drawer .dbody');if(b)b.scrollTop=0;const c=$('#drawer [data-act=tir-close]');if(c)c.focus()}
function fermerTiroir(){viderPlans();TIR=null;$('#drawer').hidden=true;$('#veil').hidden=true;$('#drawer').innerHTML='';if(enAttente)rendre(true)}
function majTiroir(force){
  if(!TIR)return;const d=$('#drawer'),o=objTir();if(!o){fermerTiroir();return}
  const ae=document.activeElement;
  if(!force&&ae&&d.contains(ae)&&ae.matches('input:not([type=checkbox]):not([type=radio]),textarea,select'))return;
  const st=$('.dbody',d)?$('.dbody',d).scrollTop:0;
  d.innerHTML=TIR.type==='t'?ficheTache(o):ficheMission(o);
  if($('.dbody',d))$('.dbody',d).scrollTop=st;
  $$('textarea.ttl',d).forEach(t=>{t.style.height='auto';t.style.height=t.scrollHeight+'px'});
}
const tete=extra=>`<div class="dhead">${extra}<span style="flex:1"></span><button class="btn sm ghost icon" type="button" data-act="tir-close" aria-label="Fermer la fiche">${ICO.x}</button></div>`;
const POUB='<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>';
/* parcours de la tâche : qui a fait quoi, quand, sur quel commit */
function parcours(t){
  const p=prodCourante(t),a=auditCourant(t),q=t.qualite,fini=t.etape==='termine',r=t.recette,cm=c=>c?' · <span class="mono">'+esc(c.slice(0,7))+'</span>':'';
  if(estTestVous(t)&&!p){const E=[['Prêt à tester',depsNonFinies(t).length?'Attend : '+esc(depsNonFinies(t).map(x=>x.titre).join(', ')):'Toutes les tâches attendues sont terminées',!depsNonFinies(t).length],['Votre test dans le jeu',fini&&r?'Fait par '+esc(r.par)+' · '+fAt(r.date):'Vous lancez le jeu dans Unity et vous testez',fini]];let cur=E.findIndex(x=>!x[2]);if(cur<0)cur=E.length;return `<ol class="parc">${E.map((x,i)=>`<li class="${i<cur?'fait':i===cur?'ici':''}"><span class="pt">${i<cur?'✓':''}</span><div><b>${x[0]}</b><small>${x[1]}</small></div></li>`).join('')}</ol>`}
  const pp=p&&p.resultat==='PASS'&&['rapport','validee'].includes(p.statut),aok=auditValide(t)||fini&&q.resultat==='PASS';
  const E=[
    ['Production',p?esc(agentNom(p.agent))+' · '+esc(nomDe(MS,p.statut))+(p.tentative>1?' · tentative '+p.tentative:'')+' · '+fAt(p.cree):'Pas encore confiée à un agent',!!p&&(pp||!!p.resultat)],
    ['Rapport du producteur',p&&p.resultat?esc(QRN[p.resultat])+cm(p.preuves.commit)+(p.pr?' · PR liée':''):'En attente du rapport',pp],
    ['Audit indépendant',a?esc(agentNom(a.agent))+' · '+esc(a.resultat?QRN[a.resultat]:nomDe(MS,a.statut)):'Par un autre agent que le producteur',aok],
    ['Contrôle qualité',q.resultat?esc(QRN[q.resultat])+(q.par?' · '+esc(agentNom(q.par)||q.par):'')+cm(q.commit):'Réussi quand l’audit est réussi',aok],
    [pointsRecette(t).length?'Votre recette et validation':'Votre validation',fini?'Validée'+(r&&r.date?' par '+esc(r.par)+' · '+fAt(r.date):''):pointsRecette(t).length?libRecette(t)+' puis vous validez':'Vous validez',fini]];
  let cur=E.findIndex(x=>!x[2]);if(cur<0)cur=E.length;
  return `<ol class="parc">${E.map((x,i)=>`<li class="${i<cur?'fait':i===cur?'ici':''}"><span class="pt">${i<cur?'✓':''}</span><div><b>${x[0]}</b><small>${x[1]}</small></div></li>`).join('')}</ol>`;
}
function ficheTache(t){
  const j=DB.jeux.get(t.jeu),n=t.sousTaches.length,ok=t.sousTaches.filter(s=>s.ok).length,ms=missionsDe(t.id),p=prodCourante(t),a=auditCourant(t),dep=depsNonFinies(t);
  const ag=agentsTries(),vous=estTestVous(t)&&!p,nr=pointsRecette(t).length;
  let h=tete(`${chipDe(ET,t.etape)}${chipQ(t.qualite.resultat)}${estTestVous(t)?'<span class="chip q-BLOCKED">Pour vous</span>':''}`)+'<div class="dbody">';
  h+=`<textarea class="ttl" rows="1" data-f="titre" aria-label="Titre de la tâche" maxlength="200">${esc(t.titre)}</textarea>`;
  if(t.attente&&t.etape!=='termine')h+=`<p class="callout warn small m0">${ICO2.alerte} ${esc(t.attente==='audit'?'Aucun auditeur disponible : rendez un autre agent disponible ou élargissez un périmètre.':t.attente)}</p>`;
  /* prochaine étape : une seule chose à faire, mise en avant quand c'est à vous */
  const aVous=t.etape!=='termine'&&((t.etape==='validation'&&auditValide(t))||(vous&&!dep.length));
  h+=`<div class="next box${aVous?' avous':''}"><p class="nh">${t.etape==='termine'?'Terminée':aVous?'À vous de jouer':'Prochaine étape'}</p>`;
  if(t.etape==='termine')h+=`<p class="m0">Tâche terminée et validée${t.recette&&t.recette.date?' (recette du '+fAt(t.recette.date)+')':''}.</p><div class="btns"><button class="btn sm ghost" type="button" data-act="t-biblio">Ajouter à la bibliothèque</button></div>`;
  else if(vous)h+=dep.length?`<p class="m0 small">${ICO2.dep} Ce test attend : ${dep.map(x=>`<button class="lnk" type="button" data-open="t:${esc(x.id)}">${esc(x.titre)}</button>`).join(', ')}. Quand elles seront terminées, vous testerez le jeu dans Unity.</p>`:`<p class="m0 small">Ce test vous est réservé : aucun agent ne le reçoit. Ouvrez le projet dans Unity, lancez le jeu et vérifiez ce que décrit la tâche.</p><div class="btns"><button class="btn sm acc" type="button" data-act="val-ok" data-id="${esc(t.id)}">J’ai testé : terminer</button></div>`;
  else if(t.etape==='validation'&&auditValide(t))h+=`<p class="m0 small">L’audit de ${esc(agentNom(t.qualite.par))} est réussi pour la tentative ${t.qualite.tentative}${t.qualite.commit?' (commit <code>'+esc(t.qualite.commit.slice(0,10))+'</code>)':''}. ${nr?(recetteValide(t)?'Votre recette est faite.':libRecette(t)+' : la validation vous demandera de cocher '+pl(nr,'point','points')+'.'):'À vous de décider.'}</p>${preuveBloquante(p)?`<p class="callout warn small m0">${esc(preuveBloquante(p))}</p>`:''}<div class="btns"><button class="btn sm acc" type="button" data-act="val-ok" data-id="${esc(t.id)}">Valider la tâche</button><button class="btn sm ghost" type="button" data-act="val-non" data-id="${esc(t.id)}">Renvoyer en production</button></div>`;
  else if(t.etape==='audit'||(p&&p.resultat==='PASS'&&p.statut==='rapport')){
    if(a&&ACTIVES.includes(a.statut))h+=`<div class="rowi" data-open="m:${esc(a.id)}" tabindex="0" style="padding:0;border:0">${av(agentNom(a.agent)||'?')}<div class="tl"><b>Audit par ${esc(agentNom(a.agent))}</b><small>${esc(nomDe(MS,a.statut))}</small></div><span class="btn sm ghost">Ouvrir</span></div>`;
    else h+=`<p class="m0 small">Le producteur a rendu un rapport réussi. Un autre agent doit auditer.</p>${ag.length?`<div class="frow"><label for="t-agent">Auditeur</label><select id="t-agent">${ag.map(x=>`<option value="${esc(x.id)}"${!autorise(x,t.jeu)||p&&p.agent===x.id?' disabled':''}${x.id===DB.studio.gameDirector?' selected':''}>${esc(x.nom)}${p&&p.agent===x.id?' (producteur)':!autorise(x,t.jeu)?' (hors périmètre)':!dispo(x)?' (indisponible)':''}</option>`).join('')}</select></div>`:''}<div class="btns"><button class="btn sm" type="button" data-act="t-confier-audit">Confier l’audit</button><button class="btn sm ghost" type="button" data-act="val-audit" data-id="${esc(t.id)}">Audit automatique</button></div>`;
  }
  else if(p&&ACTIVES.includes(p.statut))h+=`<div class="rowi" data-open="m:${esc(p.id)}" tabindex="0" style="padding:0;border:0">${av(agentNom(p.agent)||'?')}<div class="tl"><b>Production par ${esc(agentNom(p.agent))}</b><small>${esc(nomDe(MS,p.statut))}${p.tentative>1?' · tentative '+p.tentative:''}${p.resultat?' · '+esc(QRN[p.resultat]):''}</small></div><span class="btn sm ghost">Ouvrir</span></div>`;
  else if(dep.length)h+=`<p class="m0 small">${ICO2.dep} Cette tâche attend : ${dep.map(x=>x.raison==='introuvable'?`<b>${esc(x.titre)}</b> (retirez cette dépendance)`:`<button class="lnk" type="button" data-open="t:${esc(x.id)}">${esc(x.titre)}</button>${x.raison==='supprimée'?' (supprimée sans être terminée : restaurez-la depuis la corbeille ou retirez la dépendance)':''}`).join(', ')}.</p>`;
  else h+=ag.length?`<div class="frow"><label for="t-agent">Confier à</label><select id="t-agent">${ag.map(x=>`<option value="${esc(x.id)}"${!autorise(x,t.jeu)?' disabled':''}>${esc(x.nom)}${!autorise(x,t.jeu)?' (hors périmètre)':t.competence&&!x.competences.includes(t.competence)?' (sans la compétence '+esc(t.competence)+')':!dispo(x)?' (indisponible)':''}</option>`).join('')}</select></div><div class="btns"><button class="btn sm" type="button" data-act="t-confier">Confier à cet agent</button><button class="btn sm ghost" type="button" data-act="t-auto">Attribution automatique</button></div>`:'<p class="mu m0">Aucun agent : créez-les dans la page « Le plateau ».</p><a class="btn sm ghost" href="#agents">Le plateau</a>';
  h+=`</div>`;
  h+=`<h3>Parcours</h3>${parcours(t)}`;
  h+=`<div class="props"><div class="frow"><label for="t-jeu">Jeu</label><select id="t-jeu" data-f="jeu">${optsDe(jeuxTries(),t.jeu)}</select></div><div class="frow"><label for="t-etape">Étape</label><select id="t-etape" data-f="etape">${optsDe(ET,t.etape)}</select></div>
  <div class="frow"><label for="t-sec">Section</label><input id="t-sec" data-f="section" list="l-sec-t" value="${esc(t.section)}" placeholder="Sans section" autocomplete="off"><datalist id="l-sec-t">${(j?j.sections:[]).map(s=>`<option value="${esc(s)}">`).join('')}</datalist></div><div class="frow"><label for="t-comp">Compétence</label><select id="t-comp" data-f="competence">${optsTxt(COMPS,t.competence,'Non précisée')}</select></div>
  <div class="frow"><label for="t-pri">Priorité</label><select id="t-pri" data-f="priorite">${optsDe(PRI,t.priorite)}</select></div><div class="frow"><label for="t-deb">Début</label><input id="t-deb" type="date" data-f="debut" value="${esc(t.debut)}"></div><div class="frow"><label for="t-ech">Échéance</label><input id="t-ech" type="date" data-f="echeance" value="${esc(t.echeance)}"></div></div>`;
  const autres=tachesDe(t.jeu).filter(x=>x.id!==t.id&&!t.dependDe.includes(x.id)&&!creeCycle(t,x.id)).sort((a,b)=>a.titre.localeCompare(b.titre,'fr'));
  h+=`<div class="frow"><span class="small" style="font-weight:500">Dépend de</span><div class="tags" style="display:flex;flex-wrap:wrap;gap:.35rem">${t.dependDe.map(id=>{const d=DB.taches.get(id);return `<span class="chip${!d?' q-FAIL':d.etape==='termine'?' q-PASS':d.supprime?' q-FAIL':' pl'}">${!d?'Tâche introuvable':(d.etape==='termine'?'✓ ':'')+esc(d.titre)+(d.supprime&&d.etape!=='termine'?' (supprimée)':'')}<button class="ib" type="button" data-act="dep-del" data-id="${esc(id)}" aria-label="Retirer la dépendance" style="min-width:1.6rem;height:1.6rem;padding:0">${ICO.x}</button></span>`}).join('')||'<span class="mu small">Aucune</span>'}</div>${autres.length?`<select id="t-dep" aria-label="Ajouter une dépendance"><option value="">+ Ajouter une tâche dont celle-ci dépend…</option>${autres.map(x=>`<option value="${esc(x.id)}">${esc(x.titre)}</option>`).join('')}</select>`:''}</div>`;
  h+=`<div class="frow"><label for="t-desc">Description</label><textarea id="t-desc" data-f="description" rows="4" placeholder="Ce qu’il faut faire, le résultat attendu…">${esc(t.description)}</textarea></div>`;
  h+=`<h3>Sous-tâches <small>${n?ok+'/'+n:''}</small></h3>${n?`<div class="bar"><i style="width:${Math.round(ok/n*100)}%"></i></div>`:''}<ul class="subs">${t.sousTaches.map(s=>`<li class="${s.ok?'ok':''}" data-sid="${esc(s.id)}"><label class="cb"><input type="checkbox"${s.ok?' checked':''} aria-label="Sous-tâche faite"></label><input class="st" value="${esc(s.t)}" aria-label="Sous-tâche" maxlength="200"><button class="ib" type="button" data-act="st-del" aria-label="Supprimer la sous-tâche">${ICO.x}</button></li>`).join('')}</ul><form id="st-form"><input id="st-in" placeholder="+ Ajouter une sous-tâche" aria-label="Ajouter une sous-tâche" autocomplete="off" maxlength="200"></form>`;
  h+=`<h3>Commentaires et journal</h3><ul class="thread">${t.fil.map(f=>`<li class="msg ${f.type==='c'?'':'t-a'}"><div class="mh"><b>${esc(f.qui)}</b> · ${fAt(f.date)}${f.src?' · '+esc(f.src):''}</div><p>${esc(f.texte)}</p></li>`).join('')}</ul><form id="com-form" class="frow"><textarea id="com-in" rows="2" placeholder="Écrire un commentaire…" aria-label="Commentaire" style="min-height:4.5rem"></textarea><div><button class="btn sm" type="submit">Commenter</button></div></form>`;
  h+=`<details class="tech"><summary>Détails techniques${ms.length?' · '+pl(ms.length,'mission','missions'):''}</summary><div class="tin">${ms.length?`<div class="rows">${ms.map(m=>`<div class="rowi" data-open="m:${esc(m.id)}" tabindex="0">${av(agentNom(m.agent)||'?')}<div class="tl"><b>${esc(nomDe(MTYPES,m.type))} · ${esc(agentNom(m.agent))}</b><small>${fAt(m.cree)}${m.tentative>1?' · tentative '+m.tentative:''}${m.preuves.commit?' · <span class="mono">'+esc(m.preuves.commit.slice(0,7))+'</span>':''}</small></div>${chipQ(m.resultat)}${chipDe(MS,m.statut)}</div>`).join('')}</div>`:'<p class="mu small m0">Aucune mission.</p>'}${t.recette&&t.recette.date?`<p class="small m0">Recette : ${esc(t.recette.par)} · ${fAt(t.recette.date)} · tentative ${t.recette.tentative}${t.recette.commit?' · <span class="mono">'+esc(t.recette.commit.slice(0,10))+'</span>':''}${recetteValide(t)?'':' · <span class="late">plus valable (le travail a changé)</span>'}</p>`:''}<p class="hint m0">Créée le ${fAt(t.cree)} · modifiée le ${fAt(t.maj)} · fichier <span class="mono">taches/${esc(t.id)}.json</span></p></div></details>`;
  h+=`<div class="btns" style="margin-top:.4rem"><button class="btn sm ghost danger" type="button" data-act="t-del">Supprimer la tâche</button></div></div>`;
  return h;
}
function ficheMission(m){
  const t=DB.taches.get(m.tache),j=DB.jeux.get(m.jeu),a=DB.agents.get(m.agent),p=t&&m.type==='audit'?prodCourante(t):null,fin=['validee','refusee','obsolete'].includes(m.statut);
  let h=tete(`${chipDe(MS,m.statut)}${chipDe(MTYPES,m.type)}${chipQ(m.resultat)}`)+'<div class="dbody">';
  h+=`<h2 style="font-size:1.4rem">${esc(m.titre)}</h2><p class="mu m0">${j?esc(j.nom):''}${t?` · <button class="lnk" type="button" data-open="t:${esc(t.id)}">voir la tâche</button>`:''}${m.tentative>1?' · tentative '+m.tentative:''}</p>`;
  if(m.type==='audit'){const c=m.cible;h+=c?`<div class="callout ${m.statut==='obsolete'||(!fin&&!correspond(m,p))?'warn':'info'} small m0"><b>Travail audité</b> : tentative ${c.tentative}${c.run?' · exécution <code>'+esc(c.run)+'</code>':''}${c.commit?' · commit <code>'+esc(c.commit.slice(0,12))+'</code>':' · commit non renseigné'}${c.pr?' · PR liée':''}.${m.statut==='obsolete'?'<br>Audit périmé : le travail a changé depuis.':!fin&&!correspond(m,p)?'<br>Ce travail a changé depuis la création de l’audit : son rapport ne fera pas avancer la tâche.':''}</div>`:`<p class="callout warn small m0">Audit créé avec une ancienne version de l’appli : il ne précise pas le travail audité. Il ne peut pas servir à valider la tâche ; confiez un nouvel audit.</p>`}
  else{const run=runCourant(m);h+=`<p class="small mu m0">Tentative ${m.tentative} · ${m.lancement==='orchestrateur'?'lancée pour l’orchestrateur':m.lancement==='manuel'?'envoyée à la main':'pas encore lancée'}${run?' · exécution <code>'+esc(run)+'</code>':''}${m.preuves.commit?' · commit <code>'+esc(m.preuves.commit.slice(0,12))+'</code>':''}</p>`}
  if(m.verrou){const vif=m.verrou.jusqua>Date.now();h+=`<div class="callout ${vif?'info':'warn'} small">${ICO2.verrou} ${vif?'Exécution en cours':'Verrou expiré'} par <b>${esc(agentNom(m.verrou.par)||m.verrou.par)}</b>${m.verrou.run?' (exécution '+esc(m.verrou.run)+')':''}${m.verrou.jusqua?' · jusqu’à '+hm(new Date(m.verrou.jusqua)):''}. ${vif?'Personne d’autre ne peut l’exécuter en même temps.':''} <button class="lnk" type="button" data-act="m-deverrou">Retirer le verrou</button></div>`}
  h+=`<div class="two"><div class="frow"><label for="m-agent">Agent</label><select id="m-agent" data-mf="agent"${fin?' disabled':''}>${agentsTries().map(x=>`<option value="${esc(x.id)}"${x.id===m.agent?' selected':''}${!autorise(x,m.jeu)||p&&p.agent===x.id?' disabled':''}>${esc(x.nom)}${!autorise(x,m.jeu)?' (hors périmètre)':p&&p.agent===x.id?' (producteur)':''}</option>`).join('')}</select></div><div class="frow"><label for="m-pri">Priorité</label><select id="m-pri" data-mf="priorite">${optsDe(PRI,m.priorite)}</select></div><div class="frow"><label for="m-br">Branche</label><input id="m-br" data-mf="branche" value="${esc(m.branche)}" autocomplete="off" spellcheck="false"></div><div class="frow"><label for="m-pr">Pull request (lien)</label><input id="m-pr" data-mf="pr" value="${esc(m.pr)}" placeholder="https://github.com/…/pull/12" autocomplete="off"></div></div>`;
  h+=`<div class="frow"><label for="m-ins">Instructions particulières</label><textarea id="m-ins" data-mf="instructions" rows="3" placeholder="Précisions pour cette mission (optionnel)">${esc(m.instructions)}</textarea></div>`;
  if(a&&!autorise(a,m.jeu))h+=`<p class="callout warn">Ce jeu n’est plus dans le périmètre de ${esc(a.nom)}. Changez d’agent ou de périmètre.</p>`;
  if(!fin){
    h+=`<h3>Commandes</h3><div class="box"><div class="btns">${m.statut==='a_faire'?'<button class="btn sm" type="button" data-act="mc-lancer">Lancer (orchestrateur)</button>':''}${['a_faire','prete'].includes(m.statut)?'<button class="btn sm ghost" type="button" data-act="mc-envoyee">Envoyée à la main</button>':''}${['prete','en_cours'].includes(m.statut)?'<button class="btn sm ghost" type="button" data-act="mc-pause">Mettre en pause</button>':''}${m.statut==='pause'?'<button class="btn sm" type="button" data-act="mc-reprendre">Reprendre</button>':''}${m.type==='production'&&m.resultat==='PASS'&&m.statut==='rapport'&&t&&!auditActif(t)&&!auditValide(t)?'<button class="btn sm" type="button" data-act="mc-audit">Demander un audit à un autre agent</button>':''}<button class="btn sm ghost danger" type="button" data-act="mc-annuler">Annuler la mission</button></div><div class="btns"><button class="btn sm ghost" type="button" data-act="m-copier">Copier les consignes</button></div><details><summary class="small">Voir les consignes</summary><pre class="cons" id="m-cons">${esc(consignes(m))}</pre></details><p class="hint m0">« Lancer » rend la mission disponible pour l’orchestrateur. Sans orchestrateur : copiez les consignes, collez-les dans ${esc(a?nomDe(TYPES,a.type):'l’agent')}, puis touchez « Envoyée à la main ».</p></div>`;
    if(m.statut==='pause')h+=`<p class="hint">Mission en pause : son exécution est interrompue. Reprenez-la pour enregistrer un rapport.</p>`;
    if(['a_faire','prete','en_cours','bloquee'].includes(m.statut)&&!(m.type==='audit'&&t&&rapportIrrecevable(m,t)))h+=`<h3>Rapport de l’agent</h3><div class="box"><textarea id="r-txt" rows="5" placeholder="Collez ici la réponse de l’agent (avec sa ligne « RÉSULTAT : … »)" aria-label="Rapport de l’agent"></textarea><div class="seg" role="group" aria-label="Résultat">${QR.map(r=>`<label title="${r}"><input type="radio" name="r-res" value="${r}"><span>${QRN[r]}</span></label>`).join('')}</div><button class="btn sm" type="button" data-act="m-rapport">Enregistrer le rapport</button></div>`;
    if(m.statut==='rapport'||m.statut==='bloquee')h+=`<h3>Relancer une correction</h3><div class="box"><textarea id="m-corr" rows="2" placeholder="${m.statut==='bloquee'?'Ce qui débloque la situation…':'Ce qu’il faut corriger…'}" aria-label="Correction"></textarea><button class="btn sm ghost" type="button" data-act="mc-corriger">${m.statut==='bloquee'?'Débloquer et relancer':'Demander une correction'}</button>${m.resultat==='PASS'&&m.type==='production'?'<p class="hint m0">Un rapport PASS ne se valide pas ici : la tâche passe par l’audit indépendant puis par votre validation.</p>':''}</div>`;
  }else h+=m.statut==='obsolete'?`<p class="callout warn">Audit périmé : le travail audité a changé depuis (nouvelle tentative, nouvelle exécution ou nouveau commit). Il ne compte plus. Un nouvel audit est demandé depuis la tâche ou la mission de production.</p>`:`<p class="callout">Mission ${m.statut==='validee'?'terminée et validée':'annulée'}.</p>`;
  const v=m.preuves.verif;
  h+=`<h3>Preuves</h3><div class="box">${m.pr&&/^https:\/\//.test(m.pr)?`<a class="lnk" href="${esc(m.pr)}" target="_blank" rel="noopener">Ouvrir la pull request</a>`:'<p class="mu small m0">Pas encore de pull request.</p>'}${m.preuves.commits.length?`<p class="small m0">Commits : ${m.preuves.commits.map(c=>`<code>${esc(c.slice(0,7))}</code>`).join(' ')}</p>`:''}${m.pr?(TOKEN_JEUX?`<button class="btn sm ghost" type="button" data-act="m-verif">Vérifier la pull request</button>`:`<p class="hint m0">${esc(MSG_CLE_JEUX)}</p>`):''}${v?`<div class="callout ${v.statut==='ok'?'':'warn'} small"><b>${v.statut==='ok'?'Contrôle réussi':v.statut==='incomplet'?'Vérification incomplète : validation refusée':'Problèmes détectés'}</b> (${fAt(v.date)}) : ${v.fichiers} fichier${v.fichiers>1?'s':''} vérifié${v.fichiers>1?'s':''}${v.attendus?' sur '+v.attendus:''}${v.commit?', commit <code>'+esc(v.commit.slice(0,12))+'</code>':''}, branche ${esc(v.tete)} → ${esc(v.base)}, auteur ${esc(v.auteur)}.${v.fusionHumaine?'<br>Fusion humaine confirmée par '+esc(v.fusionHumaine.confirmePar)+' (@'+esc(v.fusionHumaine.parGithub)+', commit <code>'+esc(v.fusionHumaine.shaFusion.slice(0,12))+'</code>).':''}${v.problemes.length?'<br>'+v.problemes.map(esc).join('<br>'):''}${v.horsPerimetre.length?'<br>Hors périmètre : '+v.horsPerimetre.slice(0,10).map(x=>'<code>'+esc(x)+'</code>').join(' '):''}</div>`:''}</div>`;
  const exe=m.executions.length?`<div class="rows">${m.executions.slice().reverse().map(x=>`<div class="rowi"><div class="tl"><b>${esc(x.run||x.id)}</b><small>${esc(agentNom(x.agent)||x.agent)} · ${fAt(x.debut)}${x.fin?' → '+fAt(x.fin):''}${x.note?' · '+esc(x.note):''}</small></div><span class="chip${x.statut==='erreur'?' q-FAIL':x.statut==='terminee'?' q-PASS':' pl'}">${esc(x.statut||'?')}</span></div>`).join('')}</div>`:'<p class="mu small m0">Aucune exécution enregistrée.</p>';
  h+=`<h3>Échanges</h3><ul class="thread">${m.messages.map(x=>`<li class="msg t-${x.type}"><div class="mh"><b>${esc(x.de==='moi'?(x.qui||monNom()):agentNom(x.de)||x.de)}</b>${x.type!=='a'?' · '+({instruction:'instruction',reponse:'réponse',question:'question',rapport:'rapport'}[x.type]):''}${x.resultat?' '+chipQ(x.resultat):''} · ${fAt(x.date)}${x.run?' · '+esc(x.run):''}</div><p>${esc(x.texte)}</p></li>`).join('')}</ul>
  <form id="mm-form" class="box"><div class="two"><div class="frow"><label for="mm-de">De</label><select id="mm-de"><option value="moi">${esc(monNom())}</option>${a?`<option value="${esc(a.id)}">${esc(a.nom)}</option>`:''}</select></div><div class="frow"><label for="mm-type">Type</label><select id="mm-type"><option value="instruction">Instruction</option><option value="reponse">Réponse</option><option value="question">Question</option></select></div></div><textarea id="mm-txt" rows="2" placeholder="Message…" aria-label="Message" style="min-height:4.5rem"></textarea><div><button class="btn sm" type="submit">Ajouter le message</button></div></form><details class="tech"><summary>Détails techniques · ${pl(m.executions.length,'exécution','exécutions')}</summary><div class="tin">${exe}<p class="hint m0">Mission créée le ${fAt(m.cree)} (${m.mode==='auto'?'attribution automatique':'attribution manuelle'}) · fichier <span class="mono">missions/${esc(m.id)}.json</span></p></div></details><div class="btns" style="margin-top:.4rem"><button class="btn sm ghost danger" type="button" data-act="m-del">Supprimer la mission</button></div></div>`;
  return h;
}
/* ================= formulaires ================= */
function formJeu(j,nouveau){
  j=j||{};
  return `${nouveau?'<p class="hint m0">Seul le nom est obligatoire. La demande arrive dans « Nouvelle demande ».</p>':''}<div class="frow"><label for="f-nom">Nom du jeu</label><input id="f-nom" value="${esc(j.nom||'')}" maxlength="120" autocomplete="off"></div>
  <div class="frow"><label for="f-desc">Pitch : l’idée en quelques phrases</label><textarea id="f-desc" rows="3">${esc(j.description||'')}</textarea></div>
  ${nouveau?`<div class="frow"><label for="f-modele">Modèle de projet</label><select id="f-modele">${optsDe(DB.studio.modeles,DB.studio.modeles[0]?DB.studio.modeles[0].id:'','Aucun (jeu vide)')}</select><p class="hint m0">Le modèle crée les sections (départements) et les tâches du jeu, avec leurs dépendances. Vous pourrez tout adapter ensuite.</p></div>`:''}
  <div class="two"><div class="frow"><label for="f-dem">Demandé par</label><input id="f-dem" list="l-pers" value="${esc(j.demandeur!=null?j.demandeur:monNom())}" autocomplete="off"></div><div class="frow"><label for="f-genre">Genre</label><input id="f-genre" list="l-genres" value="${esc(j.genre||'')}" autocomplete="off"></div>
  <div class="frow"><label for="f-plat">Plateforme</label><select id="f-plat">${optsTxt(PLATS,j.plateforme||'','Pas encore choisie')}</select></div><div class="frow"><label for="f-pri">Priorité</label><select id="f-pri">${optsDe(PRI,j.priorite||'normale')}</select></div>
  <div class="frow"><label for="f-ech">Date souhaitée</label><input id="f-ech" type="date" value="${esc(j.echeance||'')}"></div><div class="frow"><label for="f-depot">Dépôt GitHub du jeu (optionnel)</label><input id="f-depot" value="${esc(j.depot||'')}" placeholder="${esc(ghOwnerGuess()||'Shogunric')}/nom-du-jeu" autocomplete="off" spellcheck="false"></div></div>
  <div class="frow"><label for="f-gddf">Fichier du cahier des charges dans le dépôt (optionnel)</label><input id="f-gddf" value="${esc(j.gddFichier||'')}" placeholder="Ex. : ONSLAUGHT_GDD_v4_12_unifie.md ou Docs/GDD.md" autocomplete="off" spellcheck="false" class="mono"><p class="hint m0">Les agents liront ce fichier complet dans le dépôt ; l’onglet « Cahier des charges » peut l’importer pour en donner le sommaire et les parties utiles.</p></div>
  <fieldset><legend class="small" style="font-weight:500">Couleur</legend><div class="seg">${Object.keys(COUL).map(k=>`<label><input type="radio" name="f-coul" value="${k}"${(j.couleur||'sauge')===k?' checked':''}><span><span class="dot" style="--c:${COUL[k]}"></span>${NCOUL[k]}</span></label>`).join('')}</div></fieldset>
  ${nouveau?'':`<div class="frow"><label for="f-sec">Sections (une par ligne, ex. Gameplay, Graphismes, Son)</label><textarea id="f-sec" rows="3" style="min-height:5rem">${esc(A(j.sections).join('\n'))}</textarea></div>`}`;
}
function lireJeu(){
  const nom=val('f-nom');if(!nom)return 'Indiquez le nom du jeu.';
  let dep=val('f-depot').replace(/^https?:\/\/github\.com\//i,'').replace(/\.git$/,'').replace(/\/+$/,'');
  if(dep&&!/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/.test(dep))return 'Dépôt GitHub : écrivez « propriétaire/nom-du-dépôt », par exemple Shogunric/DriftLAND.';
  const gf=val('f-gddf').replace(/\\/g,'/').replace(/^\/+/,'');
  if(gf&&(/(^|\/)\.\.(\/|$)/.test(gf)||/^[a-z]+:/i.test(gf)))return 'Fichier du cahier des charges : indiquez un chemin dans le dépôt, par exemple Docs/GDD.md (pas une adresse web ni un chemin du PC).';
  if(gf&&!dep)return 'Pour utiliser un fichier de cahier des charges, indiquez aussi le dépôt GitHub du jeu.';
  const o={nom,description:val('f-desc'),demandeur:val('f-dem'),genre:val('f-genre'),plateforme:val('f-plat'),priorite:val('f-pri'),echeance:val('f-ech'),depot:dep,gddFichier:gf,couleur:radio('f-coul')||'sauge'};
  if(document.getElementById('f-sec'))o.sections=val('f-sec').split('\n').map(s=>s.trim()).filter(Boolean);
  if(document.getElementById('f-modele'))o.modele=val('f-modele');
  return o;
}
function nouveauJeu(etape){
  modal('Nouvelle demande de jeu',formJeu(null,true),()=>{const o=lireJeu();if(typeof o==='string')return o;const {j,crees}=creerJeu({...o,etape:etape||'demande'});rendre(true);toast('Demande ajoutée'+(crees.length?' · '+pl(crees.length,'tâche créée','tâches créées'):''),()=>{crees.forEach(id=>purger('taches',id));purger('jeux',j.id);rendre(true)})},'Envoyer la demande');
}
function modifierJeu(j){
  modal('Modifier « '+j.nom+' »',formJeu(j,false),()=>{const o=lireJeu();if(typeof o==='string')return o;const av=clone(j);Object.assign(j,o);noter(j,'Fiche du jeu modifiée');marquer('jeux',j.id);delete ghCache[av.depot];rendre(true);toast('Jeu modifié',()=>{restaurer('jeux',av);rendre(true)})});
  $('#mfoot').insertAdjacentHTML('afterbegin','<button class="btn ghost danger" type="button" data-act="jeu-del" style="margin-right:auto">Supprimer le jeu</button>');
}
function modeleJeu(j){
  modal('Modèle de projet',`<div class="frow"><label for="mj-m">Appliquer un modèle à « ${esc(j.nom)} »</label><select id="mj-m">${optsDe(DB.studio.modeles,'')}</select><p class="hint m0">Ajoute les sections et les tâches du modèle qui manquent encore (une tâche de même titre n’est pas recréée).</p></div><button class="btn ghost" type="button" data-act="mj-appliquer">Appliquer ce modèle</button><hr style="border:0;border-top:1px solid var(--line);width:100%"><div class="frow"><label for="mj-nom">Ou enregistrer ce jeu comme nouveau modèle</label><input id="mj-nom" value="${esc('Modèle '+j.nom)}" maxlength="80"></div><button class="btn ghost" type="button" data-act="mj-enregistrer">Enregistrer comme modèle</button>`);
}
function editerModele(m){
  const n=!m;m=m||nModele({id:uid(),nom:'Nouveau modèle',sections:[],taches:[]});
  const lignes=m.taches.map(x=>[x.s,x.t,x.c,x.d.map(d=>d+1).join(',')].join(' ; ')).join('\n');
  modal(n?'Nouveau modèle':'Modèle « '+m.nom+' »',`<div class="frow"><label for="mo-nom">Nom</label><input id="mo-nom" value="${esc(m.nom)}" maxlength="80"></div><div class="frow"><label for="mo-sec">Sections ou départements (un par ligne)</label><textarea id="mo-sec" rows="5">${esc(m.sections.join('\n'))}</textarea></div><div class="frow"><label for="mo-t">Tâches : une par ligne, sous la forme « Section ; Tâche ; Compétence ; dépend des lignes n° »</label><textarea id="mo-t" rows="10" style="font-size:.9rem" spellcheck="false">${esc(lignes)}</textarea><p class="hint m0">Exemple : « Personnages ; Rig et animations ; Animation ; 7 » = cette tâche attend la fin de la tâche de la ligne 7. Compétences possibles : ${esc(COMPS.join(', '))}.</p></div>`,()=>{
    const nom=val('mo-nom');if(!nom)return 'Indiquez le nom du modèle.';
    const tl=val('mo-t').split('\n').map(l=>l.trim()).filter(Boolean);const taches=[];
    for(let i=0;i<tl.length;i++){const c=tl[i].split(';').map(x=>x.trim());if(!c[1])return 'Ligne '+(i+1)+' : il manque le titre de la tâche (« Section ; Tâche ; Compétence ; dépendances »).';const d=S(c[3]).split(/[ ,]+/).filter(Boolean).map(x=>parseInt(x,10)-1);if(d.some(x=>!(x>=0&&x<tl.length&&x!==i)))return 'Ligne '+(i+1)+' : numéro de dépendance invalide.';taches.push({s:c[0],t:c[1],c:c[2]||'',d})}
    const o=nModele({id:m.id,nom,sections:val('mo-sec').split('\n'),taches});const av0=clone(DB.studio);
    const k=DB.studio.modeles.findIndex(x=>x.id===o.id);if(k>=0)DB.studio.modeles[k]=o;else DB.studio.modeles.push(o);marquer('studio');rendre(true);toast('Modèle enregistré',()=>{DB.studio=nStudio(av0);marquer('studio');rendre(true)});
  },n?'Créer':'Enregistrer');
  if(!n)$('#mfoot').insertAdjacentHTML('afterbegin',`<button class="btn ghost danger" type="button" data-act="modele-del" data-id="${esc(m.id)}" style="margin-right:auto">Supprimer</button>`);
}
function nouvelleTache(pre){
  pre=pre||{};const js=jeuxTries();if(!js.length){nouveauJeu();return}
  const jid=pre.jeu||FT.jeu||(VUE==='jeu'?VID:'')||js[0].id;
  modal('Nouvelle tâche',`<div class="frow"><label for="n-titre">Titre</label><input id="n-titre" maxlength="200" autocomplete="off"></div><div class="two"><div class="frow"><label for="n-jeu">Jeu</label><select id="n-jeu">${optsDe(js,jid)}</select></div><div class="frow"><label for="n-etape">Étape</label><select id="n-etape">${optsDe(ET.slice(0,2),pre.etape==='production'?'production':'backlog')}</select></div><div class="frow"><label for="n-comp">Compétence demandée</label><select id="n-comp">${optsTxt(COMPS,'','Non précisée')}</select></div><div class="frow"><label for="n-pri">Priorité</label><select id="n-pri">${optsDe(PRI,'normale')}</select></div><div class="frow"><label for="n-sec">Section</label><input id="n-sec" autocomplete="off" list="l-sections"></div><div class="frow"><label for="n-deb">Début</label><input id="n-deb" type="date" value="${esc(pre.debut||'')}"></div><div class="frow"><label for="n-ech">Échéance</label><input id="n-ech" type="date" value="${esc(pre.echeance||'')}"></div></div><div class="frow"><label for="n-desc">Description</label><textarea id="n-desc" rows="3"></textarea></div>`,
  ()=>{const titre=val('n-titre');if(!titre)return 'Indiquez le titre de la tâche.';const t=creerTache({titre,jeu:val('n-jeu'),etape:val('n-etape'),competence:val('n-comp'),priorite:val('n-pri'),section:val('n-sec'),debut:val('n-deb'),echeance:val('n-ech'),description:val('n-desc')});rendre(true);toast('Tâche ajoutée',()=>{purger('taches',t.id);rendre(true)})},'Ajouter');
  const j=DB.jeux.get(jid);setDl('l-sections',j?j.sections:[]);
}
function formAgent(a){
  const js=jeuxTries(),tous=a.perimetre.jeux.includes('*');
  return `<div class="two"><div class="frow"><label for="a-nom">Nom</label><input id="a-nom" value="${esc(a.nom)}" maxlength="60" autocomplete="off"></div><div class="frow"><label for="a-type">Moteur</label><select id="a-type">${optsDe(TYPES,a.type)}</select></div>
  <div class="frow"><label for="a-role">Rôle</label><input id="a-role" list="l-roles" value="${esc(a.role)}" autocomplete="off"></div><div class="frow"><label for="a-gh">Compte GitHub de l’agent</label><input id="a-gh" value="${esc(a.compteGithub)}" placeholder="ex. mon-bot-codex" autocomplete="off" spellcheck="false"></div></div>
  <fieldset><legend class="small" style="font-weight:700">Compétences</legend><div class="checks">${COMPS_AGENT.map(c=>`<label class="chk"><input type="checkbox" name="a-comp" value="${esc(c)}"${a.competences.includes(c)?' checked':''}>${esc(c)}</label>`).join('')}</div></fieldset>
  <label class="chk"><input type="checkbox" id="a-dispo"${a.disponible?' checked':''}>Disponible pour de nouvelles missions</label>
  <div class="two"><div class="frow"><label for="a-quota">Indisponible jusqu’au</label><input id="a-quota" type="date" value="${esc(a.quotaJusqua)}"></div><div class="frow"><label for="a-qnote">Raison</label><input id="a-qnote" value="${esc(a.quotaNote)}" placeholder="Ex. : en pause" autocomplete="off"></div></div>
  <fieldset><legend class="small" style="font-weight:700">Périmètre : jeux autorisés</legend><label class="chk"><input type="checkbox" id="a-tous"${tous?' checked':''}>Tous les jeux, y compris les futurs</label><div class="checks">${js.map(j=>`<label class="chk"><input type="checkbox" name="a-jeu" value="${esc(j.id)}"${!tous&&a.perimetre.jeux.includes(j.id)?' checked':''}>${esc(j.nom)}</label>`).join('')}</div></fieldset>
  <fieldset><legend class="small" style="font-weight:700">Périmètre : actions autorisées</legend><div class="checks">${ACTIONS.map(x=>`<label class="chk"><input type="checkbox" name="a-act" value="${x.id}"${a.perimetre.actions.includes(x.id)?' checked':''}>${esc(x.nom)}</label>`).join('')}</div></fieldset>
  <div class="frow"><label for="a-dos">Périmètre : dossiers autorisés (un par ligne, vide = tous)</label><textarea id="a-dos" rows="2" style="min-height:4.5rem" placeholder="Assets/Scripts/&#10;Docs/">${esc(a.perimetre.dossiers.join('\n'))}</textarea></div>
  <div class="frow"><label for="a-cons">Consignes permanentes (ajoutées à chaque mission)</label><textarea id="a-cons" rows="3">${esc(a.consignes)}</textarea></div>
  <label class="chk"><input type="checkbox" id="a-gd"${DB.studio.gameDirector===a.id&&a.id?' checked':''}>C’est le Game Director du studio</label>`;
}
function editerAgent(a,nouveau){
  a=a||nAgent({perimetre:{jeux:['*'],actions:['lire']}},'');
  modal(nouveau?'Nouvel agent':a.nom,formAgent(a),()=>{
    const nom=val('a-nom');if(!nom)return 'Indiquez un nom.';
    const id=a.id||uid(),av0=a.id?clone(a):null,st0=clone(DB.studio);
    const tous=$('#a-tous').checked,jeux=tous?['*']:$$('#mbody input[name=a-jeu]:checked').map(x=>x.value);
    const o=nAgent({...a,id,nom,type:val('a-type'),role:val('a-role'),compteGithub:val('a-gh'),competences:$$('#mbody input[name=a-comp]:checked').map(x=>x.value),disponible:$('#a-dispo').checked,quotaJusqua:val('a-quota'),quotaNote:val('a-qnote'),perimetre:{jeux,actions:$$('#mbody input[name=a-act]:checked').map(x=>x.value),dossiers:val('a-dos').split('\n')},consignes:val('a-cons'),cree:a.cree||Date.now(),fil:a.fil},id);
    noter(o,nouveau?'Agent créé':'Réglages de l’agent modifiés');DB.agents.set(id,o);marquer('agents',id);
    const sec=av0&&dispo(av0)&&!dispo(o)?secoursQuota([o],o.quotaJusqua&&o.quotaJusqua>=today()?'quota de '+o.nom+' épuisé jusqu’au '+fD(o.quotaJusqua):o.nom+' indisponible'):null;
    const gdAv=DB.studio.gameDirector;if($('#a-gd').checked&&gdAv!==id){DB.studio.gameDirector=id;marquer('studio')}else if(!$('#a-gd').checked&&gdAv===id){DB.studio.gameDirector='';marquer('studio')}
    rendre(true);toast((nouveau?'Agent ajouté':'Agent modifié')+(sec&&texteSecours(sec)?' · '+texteSecours(sec):''),()=>{if(sec)sec.L.annuler();if(av0)restaurer('agents',av0);else purger('agents',id);DB.studio=nStudio(st0);marquer('studio');rendre(true)});
  },nouveau?'Ajouter':'Enregistrer');
  if(!nouveau)$('#mfoot').insertAdjacentHTML('afterbegin',`<button class="btn ghost danger" type="button" data-act="agent-del" data-id="${esc(a.id)}" style="margin-right:auto">Supprimer</button>`);
}
function agentsProposes(){
  const P=[
    {nom:'Game Director',type:'claude',role:'Game Director',competences:['Coordination','Game design','Tests','Écriture'],perimetre:{jeux:['*'],actions:['lire','gdd'],dossiers:[]},consignes:'Tu coordonnes la production : tu découpes les demandes en tâches claires, tu audites le travail des autres agents par rapport au cahier des charges et aux décisions validées, et tu signales les risques. Tu ne modifies pas le code.'},
    {nom:'Claude',type:'claude',role:'Développeur',competences:['Code','Intégration Unity','Interface','Tests','Écriture'],perimetre:{jeux:['*'],actions:['lire','ecrire','branche','pr'],dossiers:[]},consignes:'Travaille toujours dans la branche de la mission, fais des commits petits et bien nommés, et ouvre une pull request à la fin. Ne fusionne jamais toi-même.'},
    {nom:'Codex',type:'codex',role:'Développeur',competences:['Code','Intégration Unity','Tests'],perimetre:{jeux:['*'],actions:['lire','ecrire','branche','pr'],dossiers:[]},consignes:'Travaille toujours dans la branche de la mission, ajoute des tests quand c’est possible, et ouvre une pull request à la fin. Ne fusionne jamais toi-même.'},
    {nom:'ChatGPT',type:'chatgpt',role:'Concepteur',competences:['Game design','Écriture'],perimetre:{jeux:['*'],actions:['lire','gdd'],dossiers:[]},consignes:'Tu proposes des idées de game design, des textes et des descriptions. Tu ne modifies pas le code.'}
  ];
  const ids=[],st0=clone(DB.studio);for(const p of P){const id=uid();const a=nAgent({...p,id,cree:Date.now()},id);noter(a,'Agent créé');DB.agents.set(id,a);marquer('agents',id);ids.push(id)}
  if(!DB.studio.gameDirector){DB.studio.gameDirector=ids[0];marquer('studio')}
  rendre(true);toast('4 agents créés',()=>{ids.forEach(id=>purger('agents',id));DB.studio=nStudio(st0);marquer('studio');rendre(true)});
}
function editerQuota(mid){
  const q=DB.studio.quotas[mid],nom=nomDe(MOTEURS,mid);
  modal('Quota de '+nom,`<p class="hint m0">Tous les agents qui utilisent ${esc(nom)} seront indisponibles jusqu’à cette date (incluse).</p><div class="frow"><label for="q-d">Quota épuisé jusqu’au</label><input id="q-d" type="date" value="${esc(q.jusqua)}"></div><div class="frow"><label for="q-n">Note</label><input id="q-n" value="${esc(q.note)}" placeholder="Ex. : limite hebdomadaire atteinte" autocomplete="off"></div><button class="btn sm ghost" type="button" data-act="q-vider">Le quota est de nouveau disponible</button>`,()=>{const avant=!!(q.jusqua&&q.jusqua>=today()),st0=clone(DB.studio);q.jusqua=okd(val('q-d'))?val('q-d'):'';q.note=val('q-n');marquer('studio');
    const ep=!!(q.jusqua&&q.jusqua>=today());let r=null;
    if(ep&&!avant)r=secoursQuota(vivants('agents').filter(a=>a.type===mid),'quota '+nom+' épuisé jusqu’au '+fD(q.jusqua));
    rendre(true);majTiroir(true);
    toast('Quota de '+nom+' enregistré'+(r&&texteSecours(r)?' · '+texteSecours(r):''),()=>{if(r)r.L.annuler();DB.studio=nStudio(st0);marquer('studio');rendre(true)});
  });
}
function editerJalon(j,x){
  const n=!x;x=x||{id:uid(),nom:'',date:'',fait:false,depend:''};
  modal(n?'Nouveau jalon':'Jalon',`<div class="frow"><label for="jl-nom">Nom</label><input id="jl-nom" value="${esc(x.nom)}" placeholder="Ex. : Prototype jouable, Version alpha" maxlength="120"></div><div class="two"><div class="frow"><label for="jl-date">Date prévue</label><input id="jl-date" type="date" value="${esc(x.date)}"></div><div class="frow"><label for="jl-dep">Dépend de</label><select id="jl-dep">${optsDe(j.jalons.filter(y=>y.id!==x.id).map(y=>({id:y.id,nom:y.nom})),x.depend,'Aucun')}</select></div></div><label class="chk"><input type="checkbox" id="jl-fait"${x.fait?' checked':''}>Jalon atteint</label>`,()=>{
    const nom=val('jl-nom');if(!nom)return 'Indiquez le nom du jalon.';const av0=clone(j);
    const o={id:x.id,nom,date:val('jl-date'),depend:val('jl-dep'),fait:$('#jl-fait').checked};
    if(n)j.jalons.push(o);else Object.assign(byId(j.jalons,x.id),o);
    noter(j,(n?'Jalon ajouté : ':'Jalon modifié : ')+nom+(o.fait?' (atteint)':''));marquer('jeux',j.id);rendre(true);toast(n?'Jalon ajouté':'Jalon modifié',()=>{restaurer('jeux',av0);rendre(true)});
  },n?'Ajouter':'Enregistrer');
  if(!n)$('#mfoot').insertAdjacentHTML('afterbegin',`<button class="btn ghost danger" type="button" data-act="jalon-del" data-id="${esc(x.id)}" style="margin-right:auto">Supprimer</button>`);
}
function editerBuild(j,b){
  const n=!b;b=b||{id:uid(),version:'',date:today(),lien:'',resultat:'',note:''};
  modal(n?'Nouvelle build':'Build '+b.version,`<div class="two"><div class="frow"><label for="b-v">Version</label><input id="b-v" value="${esc(b.version)}" placeholder="0.1.0" maxlength="40"></div><div class="frow"><label for="b-d">Date</label><input id="b-d" type="date" value="${esc(b.date)}"></div></div><div class="frow"><label for="b-l">Lien (téléchargement ou page de test)</label><input id="b-l" value="${esc(b.lien)}" placeholder="https://…" autocomplete="off"></div><fieldset><legend class="small" style="font-weight:700">Résultat des tests</legend><div class="seg">${['',...QR].map(r=>`<label><input type="radio" name="b-r" value="${r}"${b.resultat===r?' checked':''}><span>${r||'Pas testée'}</span></label>`).join('')}</div></fieldset><div class="frow"><label for="b-n">Rapport</label><textarea id="b-n" rows="3">${esc(b.note)}</textarea></div>${!n&&/^https:\/\//.test(b.lien)?`<a class="lnk" href="${esc(b.lien)}" target="_blank" rel="noopener">Ouvrir le lien</a>`:''}`,()=>{
    const v=val('b-v');if(!v)return 'Indiquez la version.';const l=val('b-l');if(l&&!/^https:\/\//.test(l))return 'Le lien doit commencer par https://';const av0=clone(j);
    const o={id:b.id,version:v,date:val('b-d'),lien:l,resultat:radio('b-r'),note:val('b-n')};
    if(n)j.builds.push(o);else Object.assign(byId(j.builds,b.id),o);
    noter(j,'Build '+v+(o.resultat?' : '+o.resultat:'')+(n?' ajoutée':' modifiée'));marquer('jeux',j.id);rendre(true);toast('Build enregistrée',()=>{restaurer('jeux',av0);rendre(true)});
  },n?'Ajouter':'Enregistrer');
  if(!n)$('#mfoot').insertAdjacentHTML('afterbegin',`<button class="btn ghost danger" type="button" data-act="build-del" data-id="${esc(b.id)}" style="margin-right:auto">Supprimer</button>`);
}
function editerChecklists(){
  modal('Tâches créées à chaque étape',`<p class="hint m0">Quand un jeu arrive dans une étape, ces tâches sont ajoutées dans son Backlog (une par ligne).</p>${EJ.map(e=>`<div class="frow"><label for="cl-${e.id}">${esc(e.nom)}</label><textarea id="cl-${e.id}" rows="3" style="min-height:5rem">${esc(A(DB.studio.checklists[e.id]).join('\n'))}</textarea></div>`).join('')}`,()=>{
    EJ.forEach(e=>{DB.studio.checklists[e.id]=val('cl-'+e.id).split('\n').map(s=>s.trim()).filter(Boolean)});marquer('studio');toast('Tâches des étapes enregistrées');
  });
}
/* ---------- bibliothèque : fiche d'un asset ---------- */
let MEDIA_NEUF='';
function editerAsset(s,pre){
  const n=!s;s=s||nAsset({id:uid(),...(pre||{})},'');if(n&&pre)s.id=uid();if(!s.id)s.id=uid();MEDIA_NEUF='';
  const js=jeuxTries();
  modal(n?'Nouvel asset':s.nom,`<div class="apercu" id="as-img"${s.media?` data-media="${esc(s.media)}"`:''}><span>${s.media?'Chargement de la capture…':'Pas encore de capture'}</span></div><div class="btns"><label class="btn sm ghost" for="as-file">${s.media?'Changer la capture':'Ajouter une capture'}</label><input type="file" id="as-file" accept="image/*" class="vh"></div>
  <div class="two"><div class="frow"><label for="as-nom">Nom</label><input id="as-nom" value="${esc(s.nom==='Asset'&&n&&!pre?'':s.nom)}" maxlength="120" autocomplete="off"></div><div class="frow"><label for="as-cat">Catégorie</label><select id="as-cat">${optsTxt(CATS,s.categorie)}</select></div>
  <div class="frow"><label for="as-v">Version</label><input id="as-v" value="${esc(s.version)}" placeholder="1.0" maxlength="30"></div><div class="frow"><label for="as-st">Statut</label><select id="as-st">${optsDe(AST,s.statut)}</select></div>
  <div class="frow"><label for="as-aut">Auteur ou agent responsable</label><input id="as-aut" list="l-pers" value="${esc(s.auteur)}" autocomplete="off"></div><div class="frow"><label for="as-lic">Licence d’utilisation</label><input id="as-lic" value="${esc(s.licence)}" placeholder="Ex. : interne, CC0, achat Asset Store" autocomplete="off"></div>
  <div class="frow"><label for="as-src">Emplacement du fichier source</label><input id="as-src" value="${esc(s.source)}" placeholder="Ex. : Shogunric/assets-studio/Personnages/homme.blend" autocomplete="off" spellcheck="false"></div><div class="frow"><label for="as-lien">Lien (optionnel)</label><input id="as-lien" value="${esc(s.lien)}" placeholder="https://…" autocomplete="off"></div>
  <div class="frow"><label for="as-tri">Nombre de triangles</label><input id="as-tri" type="number" min="0" step="1" value="${s.triangles||''}"></div><div class="frow"><label for="as-lod">LOD disponibles</label><input id="as-lod" value="${esc(s.lods)}" placeholder="Ex. : LOD0 à LOD2" autocomplete="off"></div>
  <div class="frow"><label for="as-u">Compatibilité Unity</label><input id="as-u" value="${esc(s.unity)}" placeholder="Ex. : 6000.0, URP" autocomplete="off"></div><div class="frow"><label for="as-tags">Mots-clés (séparés par des virgules)</label><input id="as-tags" value="${esc(s.tags.join(', '))}" autocomplete="off"></div></div>
  <fieldset><legend class="small" style="font-weight:700">Résultat des tests</legend><div class="seg">${['',...QR].map(r=>`<label><input type="radio" name="as-r" value="${r}"${s.test.resultat===r?' checked':''}><span>${r||'Pas testé'}</span></label>`).join('')}</div></fieldset><input id="as-tn" value="${esc(s.test.note)}" placeholder="Ce qui a été testé (Humanoid, LOD, performances…)" aria-label="Note de test" autocomplete="off">
  <fieldset><legend class="small" style="font-weight:700">Projets qui l’utilisent</legend><div class="checks">${js.map(j=>`<label class="chk"><input type="checkbox" name="as-p" value="${esc(j.id)}"${s.projets.includes(j.id)?' checked':''}>${esc(j.nom)}</label>`).join('')||'<span class="mu small">Aucun jeu.</span>'}</div></fieldset>
  <div class="frow"><label for="as-desc">Description</label><textarea id="as-desc" rows="3">${esc(s.description)}</textarea></div>`,async()=>{
    const nom=val('as-nom');if(!nom)return 'Indiquez le nom de l’asset.';const l=val('as-lien');if(l&&!/^https:\/\//.test(l))return 'Le lien doit commencer par https://';
    let media=s.media;
    if(MEDIA_NEUF){if(!CFG||CFG.local||!TOKEN)return 'Reliez d’abord GitHub (Réglages) pour enregistrer les captures.';const p='medias/'+s.id+'.jpg';try{await ecrireMedia(p,MEDIA_NEUF,!!s.media);media=p}catch(e){return MSG[e.code]||MSG.http}}
    const av0=DB.assets.get(s.id)?clone(DB.assets.get(s.id)):null;
    const o=nAsset({...s,nom,categorie:val('as-cat'),version:val('as-v'),statut:val('as-st'),auteur:val('as-aut'),licence:val('as-lic'),source:val('as-src'),lien:l,triangles:val('as-tri'),lods:val('as-lod'),unity:val('as-u'),tags:val('as-tags').split(',').map(x=>x.trim()),test:{resultat:radio('as-r'),note:val('as-tn'),date:Date.now()},projets:$$('#mbody input[name=as-p]:checked').map(x=>x.value),description:val('as-desc'),media,cree:s.cree||Date.now(),fil:s.fil},s.id);
    noter(o,av0?'Fiche modifiée':'Ajouté à la bibliothèque');DB.assets.set(o.id,o);marquer('assets',o.id);MEDIA_NEUF='';rendre(true);
    toast(av0?'Asset modifié':'Asset ajouté à la bibliothèque',()=>{if(av0)restaurer('assets',av0);else purger('assets',o.id);rendre(true)});
  },n?'Ajouter':'Enregistrer');
  if(!n)$('#mfoot').insertAdjacentHTML('afterbegin',`<button class="btn ghost danger" type="button" data-act="asset-del" data-id="${esc(s.id)}" style="margin-right:auto">Supprimer</button>`);
  if(s.media)lireMedia(s.media).then(u=>{const z=$('#as-img');if(z&&u&&z.dataset.media===s.media){z.style.backgroundImage='url("'+u+'")';z.classList.add('img');z.innerHTML=''}else if(z&&!u)z.innerHTML='<span>Capture indisponible hors connexion</span>'}).catch(()=>{});
}
function reduireImage(file,max){max=max||1024;return new Promise((ok,ko)=>{const u=URL.createObjectURL(file),im=new Image();im.onload=()=>{const k=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);ok(c.toDataURL('image/jpeg',.82))};im.onerror=()=>{URL.revokeObjectURL(u);ko()};im.src=u})}
/* ---------- corbeille, sauvegarde, recherche ---------- */
function corbeille(){
  const L=[];for(const c of COLS)for(const o of DB[c].values())if(o.supprime)L.push({c,o});L.sort((a,b)=>b.o.supprime-a.o.supprime);
  modal('Corbeille',L.length?`<p class="hint m0">Les éléments supprimés sont gardés 30 jours, puis effacés définitivement.</p><div class="rows">${L.map(x=>`<div class="rowi"><div class="tl"><b>${esc(x.o.nom||x.o.titre)}</b><small>${esc(NOMCOL[x.c])} · supprimé le ${fAt(x.o.supprime)}</small></div><button class="btn sm ghost" type="button" data-act="cb-rest" data-c="${x.c}" data-id="${esc(x.o.id)}">Restaurer</button><button class="ib" type="button" data-act="cb-purge" data-c="${x.c}" data-id="${esc(x.o.id)}" aria-label="Supprimer définitivement">${ICO.x}</button></div>`).join('')}</div>`:'<p class="empty">La corbeille est vide.</p>');
}
async function restaurerSauvegarde(file){
  let o;try{o=JSON.parse(await file.text())}catch(e){toast('Ce fichier n’est pas une sauvegarde lisible.');return}
  if(!o||o.app!=='demandes-jeux'){toast('Ce fichier n’est pas une sauvegarde de Demandes de jeux.');return}
  let n=0;
  for(const c of COLS)for(const x of A(o[c])){if(!x||!x.id)continue;const id=S(x.id),loc=DB[c].get(id),v=NORM[c](x,id);if(!loc||N(v.maj)>N(loc.maj)){DB[c].set(id,v);marquer(c,id);n++}}
  if(o.studio&&N(o.studio.maj)>N(DB.studio.maj)){DB.studio=nStudio(o.studio);marquer('studio');n++}
  rendre(true);toast(n?pl(n,'élément restauré','éléments restaurés'):'Rien à restaurer : tout est déjà à jour.');
}
function recherche(){
  modal('Rechercher',`<input type="search" id="rg-q" placeholder="Jeu, tâche, mission, décision, asset…" aria-label="Rechercher partout" autocomplete="off"><div id="rg-res"><p class="hint m0">Tapez au moins 2 lettres. Raccourci : Ctrl + K.</p></div>`);
}
function resultatsRecherche(q){
  q=q.trim().toLowerCase();const z=$('#rg-res');if(!z)return;
  if(q.length<2){z.innerHTML='<p class="hint m0">Tapez au moins 2 lettres. Raccourci : Ctrl + K.</p>';return}
  const has=(...s)=>s.join(' ').toLowerCase().includes(q),G=[];
  const ext=(txt)=>{const i=txt.toLowerCase().indexOf(q);return i<0?'':(i>40?'…':'')+txt.slice(Math.max(0,i-40),i+80)};
  G.push(['Jeux',vivants('jeux').filter(j=>has(j.nom,j.description,j.gdd,j.genre)).map(j=>({o:'j:'+j.id,t:j.nom,s:ext(j.description+' '+j.gdd)||nomDe(EJ,j.etape)}))]);
  G.push(['Tâches',vivants('taches').filter(t=>has(t.titre,t.description,t.section)).map(t=>({o:'t:'+t.id,t:t.titre,s:((DB.jeux.get(t.jeu)||{}).nom||'')+' · '+nomDe(ET,t.etape)}))]);
  G.push(['Missions',vivants('missions').filter(m=>has(m.titre,m.instructions,...m.messages.map(x=>x.texte))).map(m=>({o:'m:'+m.id,t:m.titre,s:agentNom(m.agent)+' · '+nomDe(MS,m.statut)}))]);
  G.push(['Décisions',vivants('jeux').flatMap(j=>j.decisions.filter(d=>has(d.texte)).map(d=>({o:'j:'+j.id,t:d.texte,s:j.nom+' · '+fD(d.date)})))]);
  G.push(['Bibliothèque',vivants('assets').filter(a=>has(a.nom,a.description,a.tags.join(' '),a.categorie)).map(a=>({o:'s:'+a.id,t:a.nom,s:a.categorie+(a.version?' · v'+a.version:'')}))]);
  G.push(['Agents',vivants('agents').filter(a=>has(a.nom,a.role,a.competences.join(' '))).map(a=>({o:'a:'+a.id,t:a.nom,s:a.role}))]);
  const html=G.filter(g=>g[1].length).map(([n,l])=>`<h3 class="small" style="margin:.6rem 0 .2rem">${n} <span class="mu">${l.length}</span></h3><div class="rows">${l.slice(0,8).map(x=>`<div class="rowi" data-open="${esc(x.o)}" tabindex="0"><div class="tl"><b>${esc(x.t)}</b><small>${esc(x.s)}</small></div></div>`).join('')}</div>`).join('');
  z.innerHTML=html||'<p class="empty">Aucun résultat.</p>';
}
/* ================= GitHub d'un jeu =================
   Les dépôts des jeux sont lus avec la CLÉ DE LECTURE (TOKEN_JEUX : lecture seule, dépôts des jeux).
   La clé d'écriture (TOKEN) ne sert qu'au dépôt de données studio-pilotage. */
const MSG_CLE_JEUX='Ajoutez une clé de lecture des jeux (Réglages → GitHub) pour lire les branches, commits et pull requests. La clé d’écriture ne sert qu’au dépôt des données.';
MSG.nocle=MSG_CLE_JEUX;
/* jamais de repli sur la clé d'écriture : sans clé de lecture, aucun appel aux dépôts des jeux */
const apiJeu=(path)=>TOKEN_JEUX?api(path,null,TOKEN_JEUX):Promise.reject(erreur('nocle'));
async function chargerGitHub(force){
  const j=vivant('jeux',VID);if(!j||!j.depot)return;const z=$('#gh-zone');if(!z)return;
  if(!CFG||CFG.local){z.innerHTML='<p class="mu">Reliez d’abord GitHub (Réglages).</p>';return}
  if(!TOKEN_JEUX){z.innerHTML=`<p class="callout warn small m0">${MSG_CLE_JEUX}</p>`;return}
  const c=ghCache[j.depot];
  if(!force&&c&&Date.now()-c.at<120000){z.innerHTML=c.html;return}
  const base='/repos/'+j.depot.split('/').map(encodeURIComponent).join('/');let html;
  try{
    const [info,b,cm,pr]=await Promise.all([apiJeu(base),apiJeu(base+'/branches?per_page=100'),apiJeu(base+'/commits?per_page=10'),apiJeu(base+'/pulls?state=open&per_page=30')]);
    if(b.status===404||cm.status===404)html=`<p class="callout warn">La clé de lecture n’a pas accès à ${esc(j.depot)}. Sur GitHub : Settings → Developer settings → Personal access tokens → votre clé de lecture → Repository access, ajoutez ce dépôt (droits « Contents » et « Pull requests » en lecture seule).</p>`;
    else if(b.status===401)html=`<p class="callout warn">La clé de lecture des jeux est refusée ou expirée : Réglages → GitHub → « Clé de lecture des jeux ».</p>`;
    else{
      const br=A(b.j),co=A(cm.j),pu=pr.status===200?A(pr.j):null,url='https://github.com/'+j.depot,princ=S(info.j&&info.j.default_branch)||'main',bp=br.find(x=>S(x.name)===princ);
      const mis=new Set(vivants('missions').filter(m=>m.jeu===j.id).map(m=>m.branche));
      html=(bp?(bp.protected?`<p class="callout small m0">✓ La branche principale <b>${esc(princ)}</b> est protégée : personne ne peut y écrire sans passer par une pull request (selon vos règles GitHub).</p>`:`<p class="callout warn small m0">${ICO2.alerte} La branche principale <b>${esc(princ)}</b> n’est pas protégée : un agent pourrait y écrire directement. <a href="${url}/settings/branches" target="_blank" rel="noopener">La protéger sur GitHub</a> (règle « Require a pull request before merging »).</p>`):'')+
      `<div class="grid2" style="margin-top:1rem"><div><h3 style="margin-bottom:.4rem">Pull requests ouvertes</h3>${pu===null?'<p class="mu small">La clé de lecture n’a pas le droit de lire les pull requests (« Pull requests : Read-only »).</p>':pu.length?`<div class="rows">${pu.map(p=>`<a class="rowi" style="color:inherit;text-decoration:none" href="${url}/pull/${N(p.number)}" target="_blank" rel="noopener"><div class="tl"><b>#${N(p.number)} ${esc(S(p.title))}</b><small>${esc(S(p.head&&p.head.ref))} → ${esc(S(p.base&&p.base.ref))} · ${esc(S(p.user&&p.user.login))}</small></div></a>`).join('')}</div>`:'<p class="empty">Aucune pull request ouverte.</p>'}
      <h3 style="margin:1rem 0 .4rem">Branches (${br.length})</h3><div class="tags" style="display:flex;flex-wrap:wrap;gap:.35rem">${br.map(x=>`<a class="chip${mis.has(S(x.name))?'':' pl'}" style="text-decoration:none" href="${url}/tree/${encodeURIComponent(S(x.name))}" target="_blank" rel="noopener">${x.protected?ICO2.verrou+' ':''}${esc(S(x.name))}</a>`).join('')||'<span class="mu">Aucune</span>'}</div><p class="hint">En couleur : les branches des missions.</p></div>
      <div><h3 style="margin-bottom:.4rem">Derniers commits</h3>${co.length?`<div class="rows">${co.map(x=>{const cmt=x.commit||{};return `<a class="rowi" style="color:inherit;text-decoration:none" href="${url}/commit/${esc(S(x.sha))}" target="_blank" rel="noopener"><div class="tl"><b>${esc(S(cmt.message).split('\n')[0])}</b><small>${esc(S(cmt.author&&cmt.author.name))} · ${fAt(Date.parse(cmt.author&&cmt.author.date)||0)} · ${esc(S(x.sha).slice(0,7))}</small></div></a>`}).join('')}</div>`:'<p class="empty">Aucun commit.</p>'}</div></div>`;
    }
  }catch(e){html=`<p class="callout warn">${esc(MSG[e.code]||MSG.http)}</p>`}
  ghCache[j.depot]={at:Date.now(),html};const z2=$('#gh-zone');if(z2&&VID===j.id)z2.innerHTML=html;
}
/* périmètre de dossiers : « Assets/Scripts » autorise Assets/Scripts/… mais PAS Assets/ScriptsOld/… */
const normDossier=d=>{let x=S(d).trim().replace(/\\/g,'/').replace(/^(\.\/)+/,'').replace(/^\/+/,'').replace(/\/{2,}/g,'/');if(!x||x==='.')return '';if(!x.endsWith('/'))x+='/';return x};
function dansDossiers(f,ds){
  const n=S(f).replace(/\\/g,'/').replace(/^\/+/,'');
  if(!n||n.split('/').some(s=>s==='..'||s==='.'))return false;
  const L=A(ds).map(normDossier).filter(Boolean);
  if(!L.length)return true;
  return L.some(d=>n.startsWith(d)&&n.length>d.length);
}
/* liste COMPLÈTE des fichiers d'une pull request : pages de 100, comparée au nombre annoncé par GitHub */
async function fichiersPR(base,attendus){
  const L=[];
  for(let page=1;page<=31;page++){
    const r=await apiJeu(base+'/files?per_page=100&page='+page);
    if(r.status!==200)return{complet:false,L,erreur:'GitHub a répondu '+r.status+' sur la page '+page+' des fichiers'+(r.j&&r.j.message?' ('+S(r.j.message).slice(0,80)+')':'')};
    if(!Array.isArray(r.j))return{complet:false,L,erreur:'réponse illisible de GitHub (page '+page+')'};
    L.push(...r.j);if(r.j.length<100)break;
  }
  if(!Number.isFinite(attendus))return{complet:false,L,erreur:'GitHub n’a pas indiqué le nombre de fichiers modifiés'};
  if(L.length!==attendus)return{complet:false,L,erreur:'liste incomplète : '+L.length+' fichiers reçus sur '+attendus+(attendus>3000?' (GitHub ne liste pas plus de 3000 fichiers)':'')};
  return{complet:true,L,erreur:''};
}
/* contrôle réel d'une pull request. La PR appartient à la mission de production : ses attentes (agent, dossiers, compte GitHub,
   branche, commit livré) servent aussi quand on vérifie depuis l'audit. Le résultat est enregistré sur la production
   (sa preuve) et, si l'on vérifie depuis un audit, aussi sur l'audit, avec le contrôle du commit audité. */
/* Une PR fusionnée n'a pas nécessairement été fusionnée par son auteur.
   L'attestation humaine est liée à la mission, à la tentative et aux SHA exacts,
   jamais à une permission accordée à l'agent. */
/* Qualifier seulement une liste GitHub complète, avec les anciens chemins des renommages.
   Toute scène, prefab, package, configuration, binaire ou chemin inconnu garde la recette Unity. */
function classerLivraisonPR(fichiers,complet){
  if(!complet||!fichiers.length||fichiers.some(f=>!S(f.filename)||f.status==='renamed'&&!S(f.previous_filename)))return '';
  const noms=fichiers.flatMap(f=>[S(f.filename),S(f.previous_filename)].filter(Boolean));
  if(noms.some(n=>n.includes('\\')||n.split('/').some(x=>!x||x==='.'||x==='..')))return 'unity';
  const doc=n=>/^(?:Docs\/.+\.(?:md|txt|rst|adoc)|(?:README|CHANGELOG|CONTRIBUTING|LICENSE)(?:\.(?:md|txt|rst|adoc))?)$/i.test(n);
  if(noms.every(doc))return 'document';
  const code=n=>/^Assets\/(?:Scripts|Tests\/EditMode)(?:\/.+\.(?:cs|asmdef|asmref)(?:\.meta)?|(?:\/[^.]+(?:\/[^.]+)*)?\.meta)$/i.test(n);
  if(noms.every(n=>doc(n)||(code(n)&&n.startsWith('Assets/Tests/EditMode/')))&&
     noms.some(n=>n.startsWith('Assets/Tests/EditMode/')&&n.endsWith('.cs')))return 'editmode';
  if(noms.every(n=>doc(n)||code(n))&&noms.some(n=>code(n)&&/\.(?:cs|asmdef|asmref)$/i.test(n)))return 'technique';
  return 'unity';
}
const CHAMPS_FUSION=['pr','mission','tentative','agent','commit','shaFusion','parGithub','dateFusion','brancheCible'];
function memeFusion(a,b){return !!a&&!!b&&CHAMPS_FUSION.every(k=>a[k]===b[k])}
async function verifierPR(m,confirmation=null){
  const x=/^https:\/\/github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)\/pull\/(\d+)/.exec(m.pr);
  if(!x){toast('Le lien de la pull request n’est pas reconnu (https://github.com/propriétaire/dépôt/pull/numéro).');return null}
  if(!CFG||CFG.local){toast('Reliez d’abord GitHub dans Réglages.');return null}
  if(!TOKEN_JEUX){toast(MSG_CLE_JEUX);return null}
  toast('Vérification de la pull request…');
  const t=vivant('taches',m.tache)||DB.taches.get(m.tache),pc=t?prodCourante(t):null;
  const p=m.type==='production'?m:(pc&&S(pc.pr)===S(m.pr)?pc:null),ref=p||m;
  const a=DB.agents.get(ref.agent),j=DB.jeux.get(m.jeu),dos=a?a.perimetre.dossiers:[],acts=a?a.perimetre.actions:[];
  const base='/repos/'+encodeURIComponent(x[1])+'/'+encodeURIComponent(x[2])+'/pulls/'+x[3];
  const pb=[];let statut='ok',tete='',baseRef='',auteur='',commit='',fichiers=[],attendus=0,hors=[],fusion=null,fusionHumaine=null,natureLivraison='';
  try{
    const r=await apiJeu(base);
    if(r.status!==200){statut='incomplet';pb.push(r.status===404?'pull request introuvable : la clé de lecture a-t-elle accès à '+x[1]+'/'+x[2]+' ?':r.status===401?'clé de lecture refusée ou expirée':'GitHub a répondu '+r.status)}
    else{
      tete=S(r.j.head&&r.j.head.ref);baseRef=S(r.j.base&&r.j.base.ref);auteur=S(r.j.user&&r.j.user.login);commit=S(r.j.head&&r.j.head.sha);attendus=N(r.j.changed_files,NaN);
      const f=await fichiersPR(base,attendus);fichiers=f.L;natureLivraison=classerLivraisonPR(fichiers,f.complet);
      if(!f.complet){statut='incomplet';pb.push('liste des fichiers non récupérée en entier : '+f.erreur+'. Validation refusée.')}
      if(!commit){statut='incomplet';pb.push('GitHub n’a pas donné le commit de la pull request. Validation refusée.')}
      const noms=fichiers.flatMap(o=>[S(o.filename),S(o.previous_filename)]).filter(Boolean);
      hors=dos.length?[...new Set(noms.filter(n=>!dansDossiers(n,dos)))]:[];
      if(hors.length)pb.push(pl(hors.length,'fichier hors des dossiers autorisés','fichiers hors des dossiers autorisés'));
      if(fichiers.length&&a&&!acts.includes('ecrire'))pb.push(a.nom+' n’a pas le droit de modifier le code');
      if(a&&!acts.includes('pr'))pb.push(a.nom+' n’a pas le droit d’ouvrir des pull requests');
      if(a&&a.compteGithub&&auteur.toLowerCase()!==a.compteGithub.toLowerCase())pb.push('auteur @'+auteur+' au lieu de @'+a.compteGithub);
      if(ref.branche&&tete!==ref.branche)pb.push('branche « '+tete+' » au lieu de « '+ref.branche+' »');
      if(j&&j.depot&&(x[1]+'/'+x[2]).toLowerCase()!==j.depot.toLowerCase())pb.push('dépôt '+x[1]+'/'+x[2]+' au lieu de '+j.depot);
      if(r.j.merged&&a&&!acts.includes('fusion')){
        const parGithub=S(r.j.merged_by&&r.j.merged_by.login),shaFusion=S(r.j.merge_commit_sha),dateFusion=S(r.j.merged_at);
        const agentFusion=vivants('agents').find(ag=>S(ag.compteGithub)&&S(ag.compteGithub).toLowerCase()===parGithub.toLowerCase()&&!A(ag.perimetre&&ag.perimetre.actions).includes('fusion'));
        if(!parGithub||!/^[0-9a-f]{40}$/i.test(shaFusion)||!/^[0-9a-f]{40}$/i.test(commit)||!Number.isFinite(Date.parse(dateFusion))||!baseRef){
          statut='incomplet';pb.push('GitHub ne fournit pas toutes les preuves de la fusion (compte, date, SHA ou branche cible). Validation refusée.');
        }else if(agentFusion){
          pb.push('Fusion attribuée au compte GitHub de '+agentFusion.nom+', qui n’a pas le droit de fusionner. Validation refusée.');
        }else{
          fusion={pr:S(m.pr),mission:ref.id,tentative:ref.tentative,agent:ref.agent,commit,shaFusion,parGithub,dateFusion,brancheCible:baseRef};
        }
      }
    }
  }catch(e){statut='incomplet';pb.push((MSG[e&&e.code]||MSG.http)+' Validation refusée.')}
  /* commit : la preuve doit porter sur le commit livré par la production. S'il n'était pas encore connu, celui de la PR le fixe. */
  const attendu=p?S(p.preuves.commit):'';let adopte=false;
  if(commit&&p){if(!attendu)adopte=true;else if(!egalCommit(commit,attendu))pb.push('le commit de la pull request ('+court(commit)+') n’est pas le commit livré par la production ('+court(attendu)+') : preuve refusée. Il faut un nouveau rapport du producteur avec ce commit, ou remettre la pull request sur le commit livré.')}
  /* vérification depuis un audit : la PR doit être restée sur le commit audité */
  const pbA=[];
  if(m.type==='audit'&&commit){const c=S(m.cible&&m.cible.commit);if(!egalCommit(commit,c))pbA.push('le commit de la pull request a changé pendant l’audit ('+court(c)+' → '+court(commit)+') : audit périmé, validation refusée')}
  /* Aucun dialogue d'attestation si un autre contrôle est en erreur. La
     confirmation relance la vérification GitHub, sans changer les permissions. */
  let demanderFusion=false;
  if(fusion&&statut==='ok'&&!pb.length&&!pbA.length){
    const ancienne=ref.preuves.verif&&ref.preuves.verif.fusionHumaine;
    if(memeFusion(ancienne,fusion)&&S(ancienne.confirmePar)&&N(ancienne.confirmeLe)>0)fusionHumaine=ancienne;
    else if(memeFusion(confirmation,fusion))fusionHumaine={...fusion,confirmePar:monNom(),confirmeLe:Date.now()};
    else{
      pb.push('PR déjà fusionnée : confirmez que la fusion a été réalisée par une personne habilitée.');
      demanderFusion=!confirmation;
    }
  }
  if(statut==='ok'&&pb.length)statut='probleme';
  const L=lot();L.garder('missions',m);if(p&&p!==m)L.garder('missions',p);if(t)L.garder('taches',t);
  const fiche=(ancien,probs,st)=>X(ancien,{date:Date.now(),ok:st==='ok',statut:st,pr:S(m.pr),commit,base:baseRef,tete,auteur,fichiers:fichiers.length,attendus:Number.isFinite(attendus)?attendus:0,horsPerimetre:hors.slice(0,50),problemes:probs,fusionHumaine,natureLivraison:st==='ok'?natureLivraison:''});
  const texte=(st,probs)=>'Contrôle de la pull request : '+(st==='ok'?'conforme ('+fichiers.length+' fichiers vérifiés, commit '+court(commit)+')'+(fusionHumaine?' ; fusion humaine confirmée par '+fusionHumaine.confirmePar+' (@'+fusionHumaine.parGithub+', '+court(fusionHumaine.shaFusion)+')':''):(st==='incomplet'?'INCOMPLET — ':'NON CONFORME — ')+probs.join(' ; '));
  if(p){p.preuves.verif=fiche(p.preuves.verif,pb.slice(),statut);if(adopte){p.preuves.commit=commit;p.preuves.commits=uniq([...p.preuves.commits,commit])}msgMission(p,'a',texte(statut,pb));marquer('missions',p.id)}
  const stM=statut==='ok'&&pbA.length?'probleme':statut;
  if(m!==p){m.preuves.verif=fiche(m.preuves.verif,[...pb,...pbA],stM);msgMission(m,'a',texte(stM,[...pb,...pbA]));marquer('missions',m.id)}
  if(t&&commit&&p&&p===pc){
    if(adopte)invaliderAudits(t,'commit de la pull request fixé ('+court(commit)+')',L);
    perimerAudits(t,commit,'la pull request est maintenant sur le commit '+court(commit)+', différent du commit audité',L);
  }
  rendre();majTiroir(true);
  toast(stM==='ok'?'Pull request conforme':stM==='incomplet'?'Vérification incomplète : validation refusée':'Non conforme : voir les preuves',()=>L.annuler());
  if(demanderFusion){
    modal('Confirmer la fusion humaine',
      '<p class="m0">Cette pull request est déjà fusionnée. GitHub indique le compte <b>@'+esc(fusion.parGithub)+'</b>, le '+esc(fusion.dateFusion)+' vers <b>'+esc(fusion.brancheCible)+'</b>.</p>'+
      '<p class="small"><a href="'+esc(fusion.pr)+'" target="_blank" rel="noopener">Ouvrir la pull request</a><br>Commit livré : <code>'+esc(fusion.commit)+'</code><br>Commit de fusion : <code>'+esc(fusion.shaFusion)+'</code></p>'+
      '<p class="callout warn small">Confirmez uniquement si une personne habilitée a réalisé cette fusion. Le compte GitHub ne prouve pas à lui seul qui a agi. Les IA ne gagnent aucun droit de fusion.</p>',
      async()=>{const courante=vivant('missions',m.id);if(!courante)return 'Mission introuvable.';
        const v=await verifierPR(courante,fusion);
        if(!v||v.statut!=='ok'||!memeFusion(v.fusionHumaine,fusion))return 'Vérification ou confirmation refusée : consultez les preuves de la mission.';
      },'Confirmer la fusion humaine');
  }
  return m.preuves.verif;
}
/* séparation des droits : la clé d'écriture ne doit voir que studio-pilotage ; la clé de lecture, les jeux */
async function verifierDroits(){
  if(!CFG||CFG.local){toast('Reliez d’abord GitHub.');return null}
  modal('Vérifier les droits des clés','<p class="busy">Vérification auprès de GitHub…</p>');
  const res=[],ok=(t)=>res.push({ok:true,t}),ko=(t)=>res.push({ok:false,t});
  const jeux=vivants('jeux').filter(j=>j.depot),chemin=d=>'/repos/'+d.split('/').map(encodeURIComponent).join('/');
  try{
    const r=await api(R());r.status===200?ok('Clé d’écriture : accès au dépôt des données '+CFG.owner+'/'+CFG.repo+'.'):ko('Clé d’écriture : pas d’accès au dépôt des données (code '+r.status+').');
    for(const j of jeux){const x=await api(chemin(j.depot));x.status===200?ko('Clé d’écriture : elle a aussi accès à '+j.depot+'. Retirez ce dépôt de la clé d’écriture (Repository access).'):ok('Clé d’écriture : pas d’accès à '+j.depot+' (normal).')}
    if(!TOKEN_JEUX)ko('Aucune clé de lecture des jeux : la lecture des dépôts des jeux est désactivée.');
    else{
      for(const j of jeux){const x=await api(chemin(j.depot),null,TOKEN_JEUX);x.status===200?ok('Clé de lecture : accès à '+j.depot+'.'):ko('Clé de lecture : pas d’accès à '+j.depot+' (code '+x.status+').')}
      const y=await api(R(),null,TOKEN_JEUX);y.status===200?ko('Clé de lecture : elle a aussi accès au dépôt des données. Retirez-le de la clé de lecture.'):ok('Clé de lecture : pas d’accès au dépôt des données (normal).');
    }
  }catch(e){ko(MSG[e&&e.code]||MSG.http)}
  if($('#modal').hidden)return res;
  $('#mbody').innerHTML=`<div class="rows">${res.map(x=>`<div class="rowi"><span class="chip ${x.ok?'q-PASS':'q-FAIL'}">${x.ok?'OK':'À corriger'}</span><div class="tl"><small style="color:var(--ink);font-size:.95rem;white-space:normal">${esc(x.t)}</small></div></div>`).join('')}</div><p class="hint">Limite : GitHub ne permet pas à l’appli de lire les permissions exactes d’une clé. Vérifiez sur GitHub que la clé de lecture n’a que des droits « Read-only ».</p><p class="err" id="m-err"></p>`;
  return res;
}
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
/* ================= accès : mot de passe, GitHub, appareils ================= */
const LOGO='<div class="glogo"><img src="icons/icon-192.png" width="40" height="40" alt="">Demandes de jeux</div>';
function gate(html){$('#app').hidden=true;$('#gate').hidden=false;fermerTiroir();$('#modal').hidden=true;$('#gcard').innerHTML=html;const f=$('#gcard input');if(f)f.focus()}
const gerr=m=>{const e=$('#g-err');if(e)e.textContent=m};
const busy=(on,txt)=>{$$('#gcard .btn').forEach(b=>b.disabled=on);const e=$('#g-err');if(e){e.className=on?'busy':'err';e.textContent=on?txt:''}};
function ecranBienvenue(){
  gate(LOGO+`<h1 class="gtitle">Bienvenue</h1><p class="m0">Cette appli pilote la production de vos jeux : demandes, tâches, missions confiées aux agents (Claude, Codex, ChatGPT), cahiers des charges et contrôle qualité.</p><div class="steps-dots" aria-hidden="true"><i class="on"></i><i></i></div><p class="m0"><b>Étape 1 sur 2 :</b> choisissez un mot de passe pour cet appareil. Il protège votre clé GitHub.</p><div class="frow"><label for="g-pw">Mot de passe (8 caractères minimum)</label><input id="g-pw" type="password" autocomplete="new-password"></div><div class="frow"><label for="g-pw2">Le même, une deuxième fois</label><input id="g-pw2" type="password" autocomplete="new-password"></div><p class="err" id="g-err"></p><button class="btn wide" type="button" data-act="g-creer">Continuer</button><p class="hint m0">Vous avez déjà l’appli sur un autre appareil ? Là-bas, ouvrez Réglages → « Ajouter un appareil » et scannez le QR code avec celui-ci.</p>`);
}
async function creerMdp(){
  const a=$('#g-pw').value,b=$('#g-pw2').value;
  if(a.length<8)return gerr('Le mot de passe doit faire au moins 8 caractères.');if(a!==b)return gerr('Les deux mots de passe ne sont pas identiques.');
  busy(true,'Préparation du coffre…');
  const salt=u8b64(rand(16));KEY=await kdf(a,salt,ITER);
  CFG={v:1,salt,iter:ITER,chk:await chiffrer(KEY,'dj-ok'),tok:null,local:true,owner:'',repo:''};sauverCfg();
  await chargerData();await persisterNow();
  ecranGitHub(false);
}
function guideCle(owner){
  const tok='https://github.com/settings/personal-access-tokens/new?name=Demandes+de+jeux+-+donnees&description=Ecriture+sur+studio-pilotage+uniquement&expires_in=366&contents=write'+(owner?'&target_name='+encodeURIComponent(owner):'');
  const rep='https://github.com/new?name=studio-pilotage&visibility=private&description=Donn%C3%A9es+de+Demandes+de+jeux';
  return `<details><summary><b>Comment créer la clé d’écriture (dépôt des données) ?</b></summary><ol class="steps" style="margin-top:.8rem"><li>Si ce n’est pas déjà fait, créez le dépôt privé : <a href="${rep}" target="_blank" rel="noopener">ouvrir GitHub : nouveau dépôt</a> (nom <b>studio-pilotage</b>, <b>Private</b>).</li><li><a href="${tok}" target="_blank" rel="noopener">Ouvrir GitHub : nouvelle clé</a>. Le nom, la durée (1 an) et le droit sont déjà remplis.</li><li>Dans <b>Repository access</b>, choisissez <b>Only select repositories</b>, puis cochez <b>uniquement studio-pilotage</b>. Ne cochez <b>aucun</b> dépôt de jeu.</li><li>Vérifiez dans <b>Permissions</b> : <b>Contents : Read and write</b>, et rien d’autre.</li><li>Touchez <b>Generate token</b> et copiez la clé (elle commence par <b>github_pat_</b>, elle ne s’affiche qu’une fois). Collez-la ci-dessus.</li></ol></details>`;
}
function guideCleJeux(owner){
  const tok='https://github.com/settings/personal-access-tokens/new?name=Demandes+de+jeux+-+lecture+des+jeux&description=Lecture+seule+des+depots+des+jeux&expires_in=366&contents=read&pull_requests=read'+(owner?'&target_name='+encodeURIComponent(owner):'');
  return `<details><summary><b>Comment créer la clé de lecture des jeux ?</b></summary><ol class="steps" style="margin-top:.8rem"><li><a href="${tok}" target="_blank" rel="noopener">Ouvrir GitHub : nouvelle clé</a>. Le nom, la durée et les droits en lecture sont déjà remplis.</li><li>Dans <b>Repository access</b>, choisissez <b>Only select repositories</b>, puis cochez <b>les dépôts de vos jeux</b>. Ne cochez <b>pas</b> studio-pilotage.</li><li>Vérifiez dans <b>Permissions</b> : <b>Contents : Read-only</b> et <b>Pull requests : Read-only</b>. Aucun droit « Read and write ».</li><li>Touchez <b>Generate token</b>, copiez la clé et collez-la ci-dessus.</li></ol><p class="hint">Cette clé est facultative : sans elle, l’appli fonctionne mais ne peut ni afficher les branches et pull requests des jeux, ni vérifier une pull request.</p></details>`;
}
function ecranGitHub(depuisApp){
  const o=CFG.owner||ghOwnerGuess();
  const html=LOGO+`<h1 class="gtitle">Relier GitHub</h1>${depuisApp?'':'<div class="steps-dots" aria-hidden="true"><i class="on"></i><i class="on"></i></div><p class="m0"><b>Étape 2 sur 2 :</b> indiquez où ranger les données.</p>'}<p class="hint m0">Les jeux, tâches, missions et rapports seront rangés dans votre dépôt privé, en fichiers que les agents pourront lire. Vous les retrouverez sur votre téléphone.</p>
  <div class="two"><div class="frow"><label for="g-owner">Votre nom GitHub</label><input id="g-owner" value="${esc(o)}" autocomplete="off" spellcheck="false"></div><div class="frow"><label for="g-repo">Dépôt des données</label><input id="g-repo" value="${esc(CFG.repo||'studio-pilotage')}" autocomplete="off" spellcheck="false"></div></div>
  <div class="frow"><label for="g-tok">Clé d’écriture (dépôt des données uniquement)</label><input id="g-tok" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…"></div>${guideCle(o)}<div class="frow"><label for="g-tokj">Clé de lecture des jeux (facultative)</label><input id="g-tokj" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…"></div>${guideCleJeux(o)}<p class="err" id="g-err"></p><button class="btn wide" type="button" data-act="g-connecter">Relier GitHub</button>${depuisApp?'<button class="btn wide line" type="button" data-act="g-local">Annuler</button>':'<button class="btn wide line" type="button" data-act="g-local">Plus tard : utiliser seulement sur cet appareil</button>'}`;
  gate(html);
}
async function connecter(){
  const owner=val('g-owner'),repo=val('g-repo'),tok=val('g-tok'),tokj=val('g-tokj');
  if(!/^[A-Za-z0-9-]{1,39}$/.test(owner))return gerr('Nom GitHub invalide (lettres, chiffres et tirets).');
  if(!/^[A-Za-z0-9._-]{1,100}$/.test(repo))return gerr('Nom de dépôt invalide.');
  if(tok.length<20)return gerr('Collez la clé créée sur GitHub (elle commence par github_pat_).');
  if(tokj&&tokj.length<20)return gerr('La clé de lecture des jeux semble incomplète.');
  if(tokj&&tokj===tok)return gerr('Utilisez deux clés différentes : l’une écrit dans les données, l’autre lit seulement les jeux.');
  busy(true,'Vérification auprès de GitHub…');
  let r;try{r=await api('/repos/'+encodeURIComponent(owner)+'/'+encodeURIComponent(repo),null,tok)}catch(e){busy(false);return gerr(MSG.net)}
  busy(false);
  if(r.status===401)return gerr('GitHub refuse cette clé : vérifiez que vous l’avez copiée en entier.');
  if(r.status===404)return gerr('Dépôt introuvable : vérifiez le nom, et que la clé a bien accès à ce dépôt (Repository access).');
  if(r.status!==200)return gerr(MSG.http);
  if(r.j&&r.j.private===false)return gerr(MSG.public);
  if(tokj){busy(true,'Vérification de la clé de lecture…');let q;try{q=await api('/repos/'+encodeURIComponent(owner)+'/'+encodeURIComponent(repo),null,tokj)}catch(e){busy(false);return gerr(MSG.net)}busy(false);
    if(q.status===401)return gerr('GitHub refuse la clé de lecture des jeux.');
    if(q.status===200)return gerr('La clé de lecture des jeux a aussi accès au dépôt des données. Créez-la avec seulement les dépôts des jeux (Only select repositories).')}
  const autre=CFG.owner&&(CFG.owner!==owner||CFG.repo!==repo);
  CFG.owner=owner;CFG.repo=repo;CFG.branch=S(r.j&&r.j.default_branch)||'main';CFG.tok=await chiffrer(KEY,tok);CFG.tokJ=tokj?await chiffrer(KEY,tokj):null;CFG.local=false;sauverCfg();TOKEN=tok;TOKEN_JEUX=tokj;
  if(autre){META.sha={};META.base={};META.del.clear()}
  for(const c of COLS)for(const id of DB[c].keys())if(!META.sha[pathOf(c,id)]){META.dirty.add(pathOf(c,id))}
  persisterNow();ouvrirApp();sync(true);
}
function ecranVerrou(){
  gate(LOGO+`<h1 class="gtitle">Bon retour</h1><div class="frow"><label for="g-pw">Mot de passe</label><input id="g-pw" type="password" autocomplete="current-password"></div><p class="err" id="g-err"></p><button class="btn wide" type="button" data-act="g-ouvrir">Ouvrir</button><button class="lnk" type="button" data-act="g-oubli">Mot de passe oublié ?</button>`);
}
async function deverrouiller(){
  const pw=$('#g-pw').value;if(!pw)return gerr('Tapez votre mot de passe.');
  busy(true,'Ouverture…');
  try{const k=await kdf(pw,CFG.salt,CFG.iter||ITER);if(await dechiffrer(k,CFG.chk)!=='dj-ok')throw 0;KEY=k;TOKEN=CFG.tok?await dechiffrer(k,CFG.tok):'';TOKEN_JEUX=CFG.tokJ?await dechiffrer(k,CFG.tokJ):''}catch(e){busy(false);KEY=null;return gerr('Mot de passe incorrect.')}
  await chargerData();ouvrirApp();sync();
}
async function verrouiller(){viderPlans();fermerTiroir();await persisterNow();KEY=null;TOKEN='';TOKEN_JEUX='';viderDB();$('#more').hidden=true;fermerModal();ecranVerrou()}
async function changerCle(){
  modal('Changer la clé d’écriture',`<p class="m0">Dépôt des données : <b>${esc(CFG.owner+'/'+CFG.repo)}</b></p><div class="frow"><label for="k-tok">Nouvelle clé d’écriture</label><input id="k-tok" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…"></div>${guideCle(CFG.owner)}`,async()=>{
    const tok=val('k-tok');if(tok.length<20)return 'Collez la clé créée sur GitHub.';
    let r;try{r=await api(R(),null,tok)}catch(e){return MSG.net}
    if(r.status===401)return 'GitHub refuse cette clé.';if(r.status===404)return 'Cette clé n’a pas accès au dépôt '+CFG.owner+'/'+CFG.repo+'.';if(r.status!==200)return MSG.http;
    if(tok===TOKEN_JEUX)return 'Cette clé est déjà votre clé de lecture des jeux : utilisez deux clés différentes.';
    TOKEN=tok;CFG.tok=await chiffrer(KEY,tok);sauverCfg();sync(true);toast('Clé d’écriture enregistrée');
  });
}
async function changerCleJeux(){
  modal('Clé de lecture des jeux',`<p class="m0">Cette clé sert seulement à <b>lire</b> les dépôts des jeux (branches, commits, pull requests). Elle ne doit avoir que des droits « Read-only ».</p><div class="frow"><label for="k-tokj">Clé de lecture des jeux</label><input id="k-tokj" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…"></div>${guideCleJeux(CFG.owner)}${TOKEN_JEUX?'<label class="chk"><input type="checkbox" id="k-sup"> Retirer la clé de lecture de cet appareil</label>':''}`,async()=>{
    if($('#k-sup')&&$('#k-sup').checked){TOKEN_JEUX='';CFG.tokJ=null;sauverCfg();viderGh();rendre(true);toast('Clé de lecture retirée');return}
    const tok=val('k-tokj');if(tok.length<20)return 'Collez la clé créée sur GitHub.';
    if(tok===TOKEN)return 'Cette clé est votre clé d’écriture : créez une clé à part, en lecture seule.';
    let r;try{r=await api(R(),null,tok)}catch(e){return MSG.net}
    if(r.status===401)return 'GitHub refuse cette clé.';
    if(r.status===200)return 'Cette clé a accès au dépôt des données '+CFG.owner+'/'+CFG.repo+' : retirez-le de la clé (Repository access) pour qu’elle ne serve qu’à lire les jeux.';
    TOKEN_JEUX=tok;CFG.tokJ=await chiffrer(KEY,tok);sauverCfg();viderGh();rendre(true);toast('Clé de lecture des jeux enregistrée');
  });
}
async function changerMdp(){
  modal('Changer le mot de passe',`<div class="frow"><label for="p-old">Mot de passe actuel</label><input id="p-old" type="password" autocomplete="current-password"></div><div class="frow"><label for="p-new">Nouveau mot de passe (8 caractères minimum)</label><input id="p-new" type="password" autocomplete="new-password"></div><div class="frow"><label for="p-new2">Le nouveau, une deuxième fois</label><input id="p-new2" type="password" autocomplete="new-password"></div>`,async()=>{
    const o=$('#p-old').value,a=$('#p-new').value,b=$('#p-new2').value;
    try{const k=await kdf(o,CFG.salt,CFG.iter||ITER);if(await dechiffrer(k,CFG.chk)!=='dj-ok')throw 0}catch(e){return 'Mot de passe actuel incorrect.'}
    if(a.length<8)return 'Le nouveau mot de passe doit faire au moins 8 caractères.';if(a!==b)return 'Les deux nouveaux mots de passe ne sont pas identiques.';
    const salt=u8b64(rand(16)),k=await kdf(a,salt,ITER);
    CFG.salt=salt;CFG.iter=ITER;CFG.chk=await chiffrer(k,'dj-ok');CFG.tok=TOKEN?await chiffrer(k,TOKEN):null;CFG.tokJ=TOKEN_JEUX?await chiffrer(k,TOKEN_JEUX):null;KEY=k;sauverCfg();await persisterNow();toast('Mot de passe changé. Les QR codes créés avant ne marchent plus.');
  });
}
function qrSvg(text){try{const q=qrcode(0,'M');q.addData(text);q.make();return q.createSvgTag({cellSize:5,margin:2,scalable:true})}catch(e){return '<p class="err">QR code indisponible : utilisez le lien.</p>'}}
function ajouterAppareil(){
  const info={o:CFG.owner,r:CFG.repo,b:CFG.branch||'',s:CFG.salt,i:CFG.iter||ITER,t:CFG.tok,tj:CFG.tokJ||null};
  const lien=location.origin+location.pathname+'#rejoindre='+b64url(btoa(JSON.stringify(info)));
  modal('Ajouter un appareil',`<ol class="steps"><li>Sur l’autre appareil (votre téléphone), ouvrez l’appareil photo et visez ce QR code.</li><li>Touchez le lien qui apparaît : l’appli s’ouvre.</li><li>Tapez <b>le même mot de passe</b> qu’ici. C’est tout.</li></ol><div class="qr">${qrSvg(lien)}</div><p class="callout warn small">Ne montrez jamais ce QR code : avec lui et votre mot de passe, on peut ouvrir vos données. Sur l’autre appareil, ne continuez que si le dépôt affiché est bien <b>${esc(CFG.owner+'/'+CFG.repo)}</b>.</p><details><summary class="small">Pas d’appareil photo ? Copier le lien</summary><p class="secret small" style="font-weight:400;letter-spacing:0;text-align:left">${esc(lien)}</p></details>`);
}
function ecranRejoindre(info){
  gate(LOGO+`<h1 class="gtitle">Ajouter cet appareil</h1><p class="m0">Cet appareil va se relier au dépôt :</p><p class="secret">${esc(info.o+'/'+info.r)}</p><p class="hint m0">Ne continuez que si c’est bien votre dépôt et que le QR code vient de votre propre appareil.</p>${CFG?'<p class="callout warn small">Cet appareil était déjà configuré : il sera relié à ce dépôt à la place, avec le mot de passe de l’autre appareil.</p>':''}<div class="frow"><label for="g-pw">Mot de passe (le même que sur l’autre appareil)</label><input id="g-pw" type="password" autocomplete="current-password"></div><p class="err" id="g-err"></p><button class="btn wide" type="button" data-act="g-rejoindre">Ajouter cet appareil</button><button class="btn wide line" type="button" data-act="g-annuler-rej">Annuler</button>`);
}
let REJ=null;
async function rejoindre(){
  const pw=$('#g-pw').value;if(!pw)return gerr('Tapez le mot de passe.');busy(true,'Ouverture…');
  try{const k=await kdf(pw,REJ.s,REJ.i||ITER);const tok=await dechiffrer(k,REJ.t),tokj=REJ.tj?await dechiffrer(k,REJ.tj):'';
    const autre=CFG&&(CFG.owner!==REJ.o||CFG.repo!==REJ.r);
    CFG={v:1,salt:REJ.s,iter:REJ.i||ITER,chk:await chiffrer(k,'dj-ok'),tok:REJ.t,tokJ:REJ.tj||null,local:false,owner:REJ.o,repo:REJ.r,branch:REJ.b||''};sauverCfg();KEY=k;TOKEN=tok;TOKEN_JEUX=tokj;
    if(autre)lsDel(LS_DATA);
    await chargerData();
  }catch(e){busy(false);return gerr('Mot de passe incorrect.')}
  history.replaceState(null,'',location.pathname);REJ=null;ouvrirApp();sync(true);
}
let intervalle=null,cache=0;
function ouvrirApp(){
  $('#gate').hidden=true;$('#app').hidden=false;
  if(!location.hash||location.hash.startsWith('#rejoindre='))history.replaceState(null,'',location.pathname+'#accueil');
  VUE='';route();
  if(!intervalle){intervalle=setInterval(()=>{if(KEY&&!document.hidden)sync()},60000);setInterval(()=>{if(!document.hidden)majSync()},30000)}
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){cache=Date.now();viderPlans();persisterNow();return}
  if(KEY&&cache&&Date.now()-cache>15*60000&&CFG&&CFG.chk){verrouiller();return}
  if(KEY)sync();
});
window.addEventListener('online',()=>{if(KEY)sync()});
window.addEventListener('pagehide',()=>{viderPlans();persisterNow()});
/* bandeau « Mettre à jour » (ui.js) : tout enregistrer sur l'appareil avant de recharger */
window.addEventListener('ui-avant-maj',()=>{viderPlans();persisterNow()});
function demarrage(){
  chargerCfg();
  const h=location.hash;
  if(h.startsWith('#rejoindre=')){try{REJ=JSON.parse(atob(unb64url(h.slice(11))));if(!REJ||!REJ.o||!REJ.r||!REJ.s||!REJ.t)throw 0;ecranRejoindre(REJ);return}catch(e){history.replaceState(null,'',location.pathname)}}
  if(!CFG||!CFG.chk){ecranBienvenue();return}
  ecranVerrou();
}
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
demarrage();
/* ================= accès pour les tests automatiques =================
   Uniquement sur cet ordinateur (localhost) avec « ?tests » dans l'adresse : jamais sur le site publié. */
if(/^(localhost|127\.0\.0\.1)$/.test(location.hostname)&&/[?&]tests(=|&|$)/.test(location.search)){
  window.DJT={DB,META,APPV,PROTO_V,PROTOCOLE,MS,ACTIVES,
    get CFG(){return CFG},get TOKEN(){return TOKEN},get TOKEN_JEUX(){return TOKEN_JEUX},
    nJeu,nTache,nMission,nAgent,nStudio,nQ,X,
    creerJeu,creerTache,marquer,retirer,restaurer,purger,vivant,vivants,missionsDe,prodCourante,auditsDe,auditActif,auditValide,auditCourant,correspond,cibleDe,runCourant,
    egalCommit,clotureBloquee,perimerAudits,rapportIrrecevable,depsBloquantes,depsCassees,peutAller,changerEtapeTache,attribuer,attributionAuto,lancerAudit,rapport,commande,relancer,invaliderAudits,validerTache,renvoyerProduction,validations,preuveBloquante,consignes,
    normDossier,dansDossiers,fichiersPR,verifierPR,verifierDroits,nAsset,COMP_VOUS,RECETTE_DEF,RECETTE_SIMPLE,estTestVous,pointsRecette,recetteValide,enregistrerRecette,validerAvecRecette,sectionsGdd,blocGdd,blocBiblio,assetsUtiles,secoursQuota,importerGdd,scannerImages,choisirAgent,deviner,dispo,quotaMoteur,editerQuota,modalOk,
    get TOKEN_JEUX_(){return TOKEN_JEUX},
    fusionner,merge3,sync,persisterNow,rendre,fermerModal,
    /* synchronise et attend la fin (plus rien à envoyer) */
    async synchro(){for(let i=0;i<120;i++){clearTimeout(SY.timer);if(!SY.run&&!SY.again){await sync();if(!SY.run&&!SY.again&&!META.dirty.size&&!META.del.size)return true}await sleep(100)}return false}};
}
}
