/* Demandes de jeux — pilotage de la production des jeux, sans serveur.
   Les données vivent dans un dépôt GitHub PRIVÉ, en fichiers JSON lisibles par les agents et le futur orchestrateur
   (voir LISEZMOI-AGENTS.md, écrit automatiquement dans ce dépôt). La clé GitHub est chiffrée sur l'appareil
   avec le mot de passe (AES-256-GCM, clé dérivée par PBKDF2-SHA-256). */
'use strict';
{
const APPV='1.0.1', LS_CFG='dj-cfg', LS_DATA='dj-data', LS_PREF='dj-pref', ITER=600000;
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
const MS=[{id:'a_faire',nom:'À envoyer',c:'ciel'},{id:'en_cours',nom:'En cours',c:'terracotta'},{id:'rapport',nom:'Rapport reçu',c:'lavande'},{id:'bloquee',nom:'Bloquée',c:'moutarde'},{id:'validee',nom:'Validée',c:'foret'},{id:'refusee',nom:'Annulée',c:'sable'}];
const PRI=[{id:'basse',nom:'Basse',c:'sauge'},{id:'normale',nom:'Normale',c:'ciel'},{id:'haute',nom:'Haute',c:'moutarde'},{id:'urgente',nom:'Urgente',c:'terracotta'}];
const PLATS=['Roblox','Unity PC','Téléphone','Navigateur web','Console','Autre'];
const GENRES=['Action','Aventure','Course','Plateforme','Puzzle','RPG','Simulation','Stratégie','Horreur','Sport','Bac à sable'];
const COMPS=['Coordination','Game design','Code','Graphismes 3D','Animation','Son','Interface','Tests','Écriture'];
const ACTIONS=[{id:'lire',nom:'Lire le code'},{id:'ecrire',nom:'Modifier le code'},{id:'branche',nom:'Créer des branches'},{id:'pr',nom:'Ouvrir des pull requests'},{id:'fusion',nom:'Fusionner dans la branche principale'},{id:'gdd',nom:'Modifier le cahier des charges'},{id:'build',nom:'Publier une build'}];
const TYPES=[{id:'claude',nom:'Claude'},{id:'codex',nom:'Codex'},{id:'chatgpt',nom:'ChatGPT'},{id:'humain',nom:'Humain'},{id:'autre',nom:'Autre IA'}];
const ROLES=['Game Director','Développeur','Concepteur','Graphiste 3D','Animateur','Testeur','Rédacteur'];
const QR=['PASS','FAIL','BLOCKED'];
const QRN={PASS:'Réussi',FAIL:'Échec',BLOCKED:'Bloqué'};
const CL_DEF={demande:[],etude:['Lire la demande et le pitch','Vérifier que le projet est faisable','Estimer le temps de travail'],validee:['Choisir le moteur (Roblox, Unity…)','Créer le dépôt GitHub du jeu','Fixer les jalons de la feuille de route'],conception:['Écrire le cahier des charges (GDD)','Dessiner les croquis et maquettes','Lister les graphismes, animations et sons'],dev:['Faire un prototype jouable','Intégrer les graphismes et les sons','Préparer une première build'],tests:['Tester sur PC','Tester sur téléphone','Corriger les bugs trouvés'],publie:['Publier le jeu','Annoncer la sortie']};
const byId=(l,id)=>l.find(x=>x.id===id);
const nomDe=(l,id)=>(byId(l,id)||l[0]).nom;
const chipDe=(l,id)=>{const e=byId(l,id)||l[0];return `<span class="chip" style="--c:${col(e.c)}">${esc(e.nom)}</span>`};
const chipQ=r=>QR.includes(r)?`<span class="chip q-${r}">${r}</span>`:'';
const ini=n=>S(n).trim().split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase()||'?';
const hc=n=>{let h=0;for(const ch of S(n))h=(h*31+ch.charCodeAt(0))>>>0;return AVC[h%AVC.length]};
const av=(n,cls)=>`<span class="av${cls?' '+cls:''}" style="--c:${hc(n)}" title="${esc(n)}">${esc(ini(n))}</span>`;
const ICO={cal:'<svg class="i" viewBox="0 0 24 24" aria-hidden="true" style="width:1rem;height:1rem"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',sub:'<svg class="i" viewBox="0 0 24 24" aria-hidden="true" style="width:1rem;height:1rem"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>',fus:'<svg class="i" viewBox="0 0 24 24" aria-hidden="true" style="width:1rem;height:1rem"><path d="M4 12 20 4l-5 16-3.5-6.5z"/></svg>',ok:'<svg class="i" viewBox="0 0 24 24" aria-hidden="true" style="width:1.1rem;height:1.1rem;color:var(--brand)"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',x:'<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'};

/* ================= normalisation (les fichiers peuvent venir des agents) ================= */
const nFil=a=>A(a).filter(o=>o&&typeof o==='object').map(o=>({id:S(o.id)||uid(),date:N(o.date),qui:S(o.qui),texte:S(o.texte),type:o.type==='c'?'c':'a'})).slice(-400);
const nPri=v=>PRI.some(p=>p.id===v)?v:'normale';
function nStudio(o){o=o||{};const cl={};EJ.forEach(e=>{cl[e.id]=Array.isArray(o.checklists&&o.checklists[e.id])?o.checklists[e.id].map(S).map(s=>s.trim()).filter(Boolean).slice(0,30):clone(CL_DEF[e.id])});return{v:1,checklists:cl,autoTaches:o.autoTaches!==false,gameDirector:S(o.gameDirector),maj:N(o.maj)}}
function nJeu(o,id){return{id,nom:S(o.nom).slice(0,120)||'Sans nom',depot:S(o.depot),couleur:COUL[o.couleur]?o.couleur:'sauge',etape:EJ.some(e=>e.id===o.etape)?o.etape:'demande',description:S(o.description),demandeur:S(o.demandeur),plateforme:S(o.plateforme),genre:S(o.genre),priorite:nPri(o.priorite),echeance:okd(o.echeance)?o.echeance:'',gdd:S(o.gdd),
  decisions:A(o.decisions).filter(Boolean).map(d=>({id:S(d.id)||uid(),texte:S(d.texte),date:okd(d.date)?d.date:'',par:S(d.par)})),
  jalons:A(o.jalons).filter(Boolean).map(j=>({id:S(j.id)||uid(),nom:S(j.nom),date:okd(j.date)?j.date:'',fait:!!j.fait,depend:S(j.depend)})),
  builds:A(o.builds).filter(Boolean).map(b=>({id:S(b.id)||uid(),version:S(b.version),date:okd(b.date)?b.date:'',lien:S(b.lien),resultat:QR.includes(b.resultat)?b.resultat:'',note:S(b.note)})),
  sections:A(o.sections).map(S).map(s=>s.trim()).filter(Boolean).slice(0,30),ordre:N(o.ordre),fil:nFil(o.fil),cree:N(o.cree,Date.now()),maj:N(o.maj)}}
function nTache(o,id){const q=o.qualite||{};return{id,jeu:S(o.jeu),section:S(o.section),titre:S(o.titre).slice(0,200)||'Sans titre',description:S(o.description),etape:ET.some(e=>e.id===o.etape)?o.etape:'backlog',priorite:nPri(o.priorite),competence:S(o.competence),echeance:okd(o.echeance)?o.echeance:'',responsable:S(o.responsable),
  sousTaches:A(o.sousTaches).filter(Boolean).map(s=>({id:S(s.id)||uid(),t:S(s.t),ok:!!s.ok})),qualite:{resultat:QR.includes(q.resultat)?q.resultat:'',note:S(q.note),date:N(q.date)},mission:S(o.mission),ordre:N(o.ordre),fil:nFil(o.fil),cree:N(o.cree,Date.now()),maj:N(o.maj)}}
function nAgent(o,id){const p=o.perimetre||{};return{id,nom:S(o.nom).slice(0,60)||'Agent',type:TYPES.some(t=>t.id===o.type)?o.type:'autre',role:S(o.role),competences:A(o.competences).map(S).filter(Boolean),actif:o.actif!==false,disponible:o.disponible!==false,quotaJusqua:okd(o.quotaJusqua)?o.quotaJusqua:'',quotaNote:S(o.quotaNote),
  perimetre:{jeux:Array.isArray(p.jeux)?p.jeux.map(S):['*'],dossiers:A(p.dossiers).map(S).map(s=>s.trim()).filter(Boolean),actions:A(p.actions).map(S).filter(a=>ACTIONS.some(x=>x.id===a))},consignes:S(o.consignes),fil:nFil(o.fil),cree:N(o.cree,Date.now()),maj:N(o.maj)}}
function nMission(o,id){return{id,tache:S(o.tache),jeu:S(o.jeu),agent:S(o.agent),titre:S(o.titre).slice(0,200)||'Mission',instructions:S(o.instructions),statut:MS.some(s=>s.id===o.statut)?o.statut:'a_faire',mode:o.mode==='auto'?'auto':'manuel',branche:S(o.branche),pr:S(o.pr),resultat:QR.includes(o.resultat)?o.resultat:'',
  messages:A(o.messages).filter(x=>x&&typeof x==='object').map(x=>({id:S(x.id)||uid(),de:S(x.de)||'moi',qui:S(x.qui),type:['instruction','reponse','rapport','question','a'].includes(x.type)?x.type:'reponse',texte:S(x.texte),date:N(x.date),resultat:QR.includes(x.resultat)?x.resultat:''})).slice(-400),cree:N(o.cree,Date.now()),maj:N(o.maj)}}
function nPc(o){o=o||{};return{date:N(o.date),machine:S(o.machine),outils:A(o.outils).filter(Boolean).map(t=>({nom:S(t.nom),ok:!!t.ok,detail:S(t.detail)})).slice(0,20)}}
const NORM={jeux:nJeu,taches:nTache,agents:nAgent,missions:nMission};
const COLS=['jeux','taches','agents','missions'];

/* ================= état ================= */
let CFG=null, KEY=null, TOKEN='';
const DB={studio:null,pc:null,jeux:new Map(),taches:new Map(),agents:new Map(),missions:new Map()};
const META={sha:{},dirty:new Set(),del:new Map(),ver:{}};
let REV=0, REV_VU=-1;
let PREF={};try{PREF=JSON.parse(lsGet(LS_PREF)||'{}')||{}}catch(e){PREF={}}
const sauverPref=()=>lsSet(LS_PREF,JSON.stringify(PREF));
const monNom=()=>S(PREF.nom).trim()||'Moi';
const chargerCfg=()=>{try{CFG=JSON.parse(lsGet(LS_CFG)||'null')}catch(e){CFG=null}};
const sauverCfg=()=>lsSet(LS_CFG,JSON.stringify(CFG));
const pathOf=(c,id)=>c==='studio'?'studio.json':c+'/'+id+'.json';
function parsePath(p){if(p==='studio.json')return{col:'studio'};if(p==='pc/etat.json')return{col:'pc'};const m=/^(jeux|taches|agents|missions)\/([A-Za-z0-9_-]{1,64})\.json$/.exec(p);return m?{col:m[1],id:m[2]}:null}
const objet=q=>q.col==='studio'?DB.studio:q.col==='pc'?null:DB[q.col].get(q.id);
function persisterNow(){const o={v:1,studio:DB.studio,pc:DB.pc,meta:{sha:META.sha,dirty:[...META.dirty],del:[...META.del]}};COLS.forEach(c=>o[c]=[...DB[c].values()]);lsSet(LS_DATA,JSON.stringify(o))}
let tPers=null;const persister=()=>{clearTimeout(tPers);tPers=setTimeout(persisterNow,250)};
function chargerData(){
  let o=null;try{o=JSON.parse(lsGet(LS_DATA)||'null')}catch(e){}
  DB.studio=nStudio(o&&o.studio);DB.pc=o&&o.pc?nPc(o.pc):null;
  COLS.forEach(c=>{DB[c].clear();A(o&&o[c]).forEach(x=>{if(x&&x.id){const n=NORM[c](x,S(x.id));DB[c].set(n.id,n)}})});
  const m=o&&o.meta||{};META.sha=m.sha&&typeof m.sha==='object'?m.sha:{};META.dirty=new Set(A(m.dirty));META.del=new Map(A(m.del));REV++;
}
/* une modification locale : à enregistrer puis à envoyer */
function marquer(c,id){const p=pathOf(c,id);const o=c==='studio'?DB.studio:DB[c].get(id);if(!o)return;o.maj=Date.now();META.dirty.add(p);META.ver[p]=(META.ver[p]||0)+1;REV++;persister();planSync()}
function retirer(c,id){const p=pathOf(c,id);DB[c].delete(id);META.dirty.delete(p);if(META.sha[p]){META.del.set(p,META.sha[p]);delete META.sha[p]}REV++;persister();planSync()}
function restaurer(c,o){const p=pathOf(c,o.id);DB[c].set(o.id,NORM[c](o,o.id));if(META.del.has(p)){META.sha[p]=META.del.get(p);META.del.delete(p)}marquer(c,o.id)}
const tPlan={};function planifier(c,id){const k=c+id;clearTimeout(tPlan[k]);tPlan[k]=setTimeout(()=>{delete tPlan[k];marquer(c,id)},700)}
function viderPlans(){for(const k of Object.keys(tPlan)){clearTimeout(tPlan[k]);delete tPlan[k];const c=COLS.find(x=>k.startsWith(x));if(c)marquer(c,k.slice(c.length))}}
function noter(o,texte,type){o.fil.push({id:uid(),date:Date.now(),qui:monNom(),texte,type:type==='c'?'c':'a'});if(o.fil.length>400)o.fil=o.fil.slice(-400)}
const byOrd=(a,b)=>a.ordre-b.ordre||a.cree-b.cree;
const ordreFin=(map,f)=>{const l=[...map.values()].filter(f);return l.length?Math.max(...l.map(x=>x.ordre))+1000:1000};
const tachesDe=jid=>[...DB.taches.values()].filter(t=>t.jeu===jid);
const agentNom=id=>id==='moi'?monNom():id==='orchestrateur'?'Orchestrateur':(DB.agents.get(id)||{}).nom||'';

/* ================= synchronisation GitHub ================= */
const SY={st:'off',msg:'',at:0,run:false,again:false,timer:null};
const R=()=>'/repos/'+encodeURIComponent(CFG.owner)+'/'+encodeURIComponent(CFG.repo);
const encP=p=>p.split('/').map(encodeURIComponent).join('/');
function erreur(code,st){const e=new Error(code);e.code=code;e.st=st;return e}
const MSG={net:'Pas de connexion à GitHub pour l’instant : la synchro reprendra toute seule.',auth:'Clé GitHub refusée ou expirée : Réglages → « Changer la clé ».',perm:'La clé n’a pas le droit d’écrire dans le dépôt : sur GitHub, donnez-lui « Contents : Read and write » sur studio-pilotage.',norepo:'Dépôt introuvable : vérifiez son nom et que la clé y a bien accès.',rate:'GitHub limite les demandes : nouvel essai dans quelques minutes.',http:'GitHub a répondu une erreur inattendue : nouvel essai bientôt.',public:'Ce dépôt est PUBLIC : tout le monde pourrait lire vos données. Sur GitHub, rendez-le privé (Settings → Danger Zone → Change visibility).'};
async function api(path,opt,tok){
  opt=opt||{};const sig=typeof AbortSignal!=='undefined'&&AbortSignal.timeout?AbortSignal.timeout(25000):undefined;let r;
  try{r=await fetch('https://api.github.com'+path,{method:opt.method||'GET',cache:'no-store',headers:Object.assign({'Authorization':'Bearer '+(tok||TOKEN),'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},opt.body?{'Content-Type':'application/json'}:{}),body:opt.body?JSON.stringify(opt.body):undefined,signal:sig})}catch(e){throw erreur('net')}
  let j=null;try{j=await r.json()}catch(e){}return{status:r.status,j};
}
function echec(r,ctx){if(r.status===401)throw erreur('auth');if(r.status===403||r.status===429)throw erreur(r.status===429||/rate limit/i.test(r.j&&r.j.message||'')?'rate':'perm');if(r.status===404)throw erreur(ctx==='repo'?'norepo':'perm');throw erreur('http',r.status)}
const decode=b=>JSON.parse(td.decode(b64u8(S(b).replace(/\s/g,''))));
const encode=o=>u8b64(te.encode(JSON.stringify(o,null,2)+'\n'));
async function branche(){if(CFG.branch)return CFG.branch;const r=await api(R());if(r.status!==200)echec(r,'repo');if(r.j&&r.j.private===false)throw erreur('public');CFG.branch=S(r.j&&r.j.default_branch)||'main';sauverCfg();return CFG.branch}
async function pool(list,n,fn){let i=0;await Promise.all(Array.from({length:Math.min(n,list.length)},async()=>{while(i<list.length){const k=i++;await fn(list[k])}}))}
function fusion(a,b){
  if(!a)return b;if(!b)return a;
  const base=(a.maj||0)>=(b.maj||0)?a:b,autre=base===a?b:a,r=clone(base);
  for(const k of ['fil','messages'])if(Array.isArray(base[k])||Array.isArray(autre[k])){const m=new Map();[...A(autre[k]),...A(base[k])].forEach(x=>m.set(x.id,x));r[k]=[...m.values()].sort((x,y)=>(x.date||0)-(y.date||0)).slice(-400)}
  return r;
}
function appliquer(p,o,sha){
  const q=parsePath(p);if(!q)return;
  if(!o||typeof o!=='object'||Array.isArray(o)){META.sha[p]=sha;return}
  if(q.col==='pc'){DB.pc=nPc(o)}
  else if(q.col==='studio'){const n=nStudio(o);DB.studio=META.dirty.has(p)?nStudio(fusion(DB.studio,n)):n}
  else{const n=NORM[q.col](o,q.id),loc=DB[q.col].get(q.id);DB[q.col].set(q.id,META.dirty.has(p)&&loc?NORM[q.col](fusion(loc,n),q.id):n)}
  META.sha[p]=sha;REV++;
}
async function tirer(){
  const br=await branche();
  const t=await api(R()+'/git/trees/'+encodeURIComponent(br)+'?recursive=1');
  let arbre=[];if(t.status===200)arbre=A(t.j&&t.j.tree);else if(t.status!==409)echec(t,'repo');
  const dist=new Map();let lisez=false;
  for(const e of arbre){if(e.type!=='blob')continue;if(e.path==='LISEZMOI-AGENTS.md')lisez=true;if(parsePath(e.path))dist.set(e.path,e.sha)}
  const aLire=[...dist].filter(([p,s])=>META.sha[p]!==s&&!META.del.has(p));
  await pool(aLire,6,async([p,s])=>{const b=await api(R()+'/git/blobs/'+s);if(b.status!==200)echec(b);let o=null;try{o=decode(b.j.content)}catch(e){o=null}appliquer(p,o,s)});
  for(const p of Object.keys(META.sha))if(!dist.has(p)&&!META.dirty.has(p)){const q=parsePath(p);if(q&&q.col==='pc')DB.pc=null;else if(q&&q.col!=='studio')DB[q.col].delete(q.id);delete META.sha[p];REV++}
  if(!dist.has('studio.json')&&!META.dirty.has('studio.json'))marquer('studio');
  return lisez;
}
const msgCommit=(p,o)=>{const q=parsePath(p);const n=o&&(o.nom||o.titre)?' « '+S(o.nom||o.titre).slice(0,60)+' »':'';return({jeux:'Jeu',taches:'Tâche',agents:'Agent',missions:'Mission',studio:'Réglages du studio'}[q.col]||p)+n+' — depuis '+appareil()};
async function ecrireFichier(p,o,sha,br){const body={message:msgCommit(p,o),content:encode(o),branch:br};if(sha)body.sha=sha;return api(R()+'/contents/'+encP(p),{method:'PUT',body})}
async function pousser(lisez){
  const br=await branche();
  for(const [p,sha] of [...META.del]){
    let r=await api(R()+'/contents/'+encP(p),{method:'DELETE',body:{message:'Suppression de '+p+' — depuis '+appareil(),sha,branch:br}});
    if(r.status===409||r.status===422){const g=await api(R()+'/contents/'+encP(p)+'?ref='+encodeURIComponent(br));if(g.status===404){META.del.delete(p);continue}if(g.status===200)r=await api(R()+'/contents/'+encP(p),{method:'DELETE',body:{message:'Suppression de '+p,sha:g.j.sha,branch:br}})}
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
    if((r.status===200||r.status===201)&&r.j&&r.j.content){META.sha[p]=r.j.content.sha;if((META.ver[p]||0)===v)META.dirty.delete(p)}else echec(r);
  }
  if(!lisez){const r=await api(R()+'/contents/LISEZMOI-AGENTS.md',{method:'PUT',body:{message:'Protocole pour les agents et l’orchestrateur',content:u8b64(te.encode(PROTOCOLE)),branch:br}});if(r.status===401)echec(r)}
}
function etatSync(st,msg){SY.st=st;SY.msg=msg||'';majSync()}
function majSync(){
  let t,c;
  if(!CFG||CFG.local){t='Enregistré sur cet appareil seulement';c=''}
  else if(SY.st==='run'){t='Synchronisation…';c='run'}
  else if(SY.st==='err'){t=SY.msg||MSG.http;c='err'}
  else if(SY.at){t='Synchronisé à '+hm(new Date(SY.at))+(META.dirty.size||META.del.size?' · envoi en attente':'');c='ok'}
  else{t='GitHub : '+CFG.owner+'/'+CFG.repo;c=''}
  $$('[data-sync]').forEach(e=>{e.textContent=t;e.className='syncst '+c});
}
async function sync(manuel){
  if(!CFG||CFG.local||!TOKEN)return;
  if(SY.run){SY.again=true;return}
  SY.run=true;etatSync('run');const r0=REV;
  try{const lisez=await tirer();await pousser(lisez);SY.at=Date.now();etatSync('ok');persisterNow();if(manuel)toast('Synchronisé avec GitHub.')}
  catch(e){const m=MSG[e&&e.code]||MSG.http;etatSync('err',m);if(manuel)toast(m)}
  SY.run=false;if(REV!==r0){rendre();majTiroir()}
  if(SY.again){SY.again=false;setTimeout(()=>sync(),300)}
}
function planSync(){clearTimeout(SY.timer);SY.timer=setTimeout(()=>sync(),1500)}

/* ================= protocole écrit dans le dépôt de données ================= */
const PROTOCOLE=`# Studio de jeux — protocole pour les agents et l'orchestrateur

Ce dépôt (privé) contient les données de l'appli « Demandes de jeux ».
Chaque élément est un fichier JSON. L'appli lit et écrit ces fichiers avec l'API GitHub ;
un orchestrateur ou un agent (Claude, Codex, ChatGPT…) peut faire de même.

## Fichiers

| Dossier / fichier | Contenu |
|---|---|
| \`studio.json\` | Réglages : listes de contrôle des étapes, Game Director (\`gameDirector\` = id d'agent) |
| \`jeux/<id>.json\` | Un jeu : \`nom\`, \`depot\` (« propriétaire/dépôt »), \`etape\`, \`gdd\` (cahier des charges en Markdown), \`decisions\`, \`jalons\`, \`builds\`, \`sections\` |
| \`taches/<id>.json\` | Une tâche : \`jeu\`, \`titre\`, \`description\`, \`etape\`, \`competence\`, \`responsable\` (id d'agent), \`sousTaches\`, \`qualite\`, \`mission\` |
| \`agents/<id>.json\` | Un agent : \`nom\`, \`type\`, \`role\`, \`competences\`, \`disponible\`, \`quotaJusqua\`, \`perimetre\` (\`jeux\`, \`dossiers\`, \`actions\`), \`consignes\` |
| \`missions/<id>.json\` | Une mission confiée à un agent : \`tache\`, \`jeu\`, \`agent\`, \`statut\`, \`branche\`, \`pr\`, \`instructions\`, \`messages\` |
| \`pc/etat.json\` | (écrit par l'orchestrateur) état de l'ordinateur de production |

Dates : \`maj\`, \`cree\` et \`date\` sont des millisecondes depuis 1970 ; \`echeance\` et les dates de jalons sont au format \`AAAA-MM-JJ\`.

## Valeurs possibles

- Étape d'un jeu (\`etape\`) : \`demande\`, \`etude\`, \`validee\`, \`conception\`, \`dev\`, \`tests\`, \`publie\`
- Étape d'une tâche (\`etape\`) : \`backlog\`, \`production\`, \`audit\`, \`validation\`, \`termine\`
- Statut d'une mission (\`statut\`) : \`a_faire\` (à envoyer), \`en_cours\`, \`rapport\` (rapport reçu), \`bloquee\`, \`validee\`, \`refusee\`
- Résultat de contrôle qualité : \`PASS\`, \`FAIL\`, \`BLOCKED\`
- Actions de périmètre : ${ACTIONS.map(a=>'`'+a.id+'` ('+a.nom.toLowerCase()+')').join(', ')}
- Type de message : \`instruction\`, \`reponse\`, \`question\`, \`rapport\`

## Règles pour un agent ou l'orchestrateur

1. Ne traiter que les missions dont \`agent\` est son propre id et dont \`statut\` vaut \`a_faire\` ou \`en_cours\`.
2. Respecter \`perimetre\` de son fichier agent : jeux autorisés (\`"*"\` = tous), dossiers autorisés, actions autorisées. Hors périmètre : ne rien faire et répondre par un message \`question\`.
3. Travailler dans la branche indiquée par \`branche\` du dépôt du jeu, jamais directement dans la branche principale sans l'action \`fusion\`.
4. En commençant : mettre \`statut\` à \`en_cours\`.
5. En finissant : ajouter à la fin de \`messages\` un objet
   \`{"id": "<unique>", "de": "<id agent>", "type": "rapport", "texte": "<ce qui a été fait, commits, PR>", "resultat": "PASS" | "FAIL" | "BLOCKED", "date": <ms>}\`,
   puis mettre \`statut\` à \`rapport\` (ou \`bloquee\` si BLOCKED), \`resultat\` au même résultat, \`pr\` au lien de la pull request s'il y en a une.
6. Toujours mettre \`maj\` à l'heure actuelle (ms) quand on modifie un fichier.
7. Ne jamais supprimer un fichier ni un champ inconnu ; ne jamais retirer un message existant.
8. Écrire avec le \`sha\` lu juste avant (API contents) ; en cas de conflit (409), relire le fichier et recommencer.
9. La validation finale (\`validee\`) et le passage d'une tâche à \`termine\` sont réservés à l'humain dans l'appli.

## État de l'ordinateur (\`pc/etat.json\`)

\`\`\`json
{"date": 1765800000000, "machine": "ForSure", "outils": [{"nom": "Unity", "ok": true, "detail": "6000.0"}, {"nom": "Blender", "ok": true}, {"nom": "MCP Unity", "ok": false}]}
\`\`\`
L'orchestrateur réécrit ce fichier régulièrement (toutes les 5 minutes par exemple). Sans signal depuis plus de 10 minutes, l'appli considère l'ordinateur comme éteint.
`;

/* ================= interface : petits outils ================= */
let tToast=null,undoFn=null;
function toast(msg,undo){$('#tmsg').textContent=msg;undoFn=undo||null;$('#tundo').hidden=!undo;$('#toast').hidden=false;clearTimeout(tToast);tToast=setTimeout(()=>{$('#toast').hidden=true;undoFn=null},7000)}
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
const jeuxTries=()=>[...DB.jeux.values()].sort((a,b)=>a.nom.localeCompare(b.nom,'fr'));
const agentsTries=()=>[...DB.agents.values()].sort((a,b)=>a.nom.localeCompare(b.nom,'fr'));
function md(s){
  const inl=x=>x.replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/\*(.+?)\*/g,'<i>$1</i>').replace(/`(.+?)`/g,'<code>$1</code>');
  let h='',ul=false;const fin=()=>{if(ul){h+='</ul>';ul=false}};
  for(const l of esc(s).split('\n')){let m;
    if((m=/^(#{1,3})\s+(.*)/.exec(l))){fin();const n=m[1].length+2;h+=`<h${n}>${inl(m[2])}</h${n}>`}
    else if((m=/^\s*[-*]\s+(.*)/.exec(l))){if(!ul){h+='<ul>';ul=true}h+='<li>'+inl(m[1])+'</li>'}
    else if(!l.trim())fin();else{fin();h+='<p>'+inl(l)+'</p>'}}
  fin();return h||'<p class="mu">Rien d’écrit pour l’instant.</p>';
}
const deviner=t=>/test|bug/i.test(t)?'Tests':/prototype|intégr|code|dépôt|build|git/i.test(t)?'Code':/cahier|design|croquis|maquette|graphisme|son/i.test(t)?'Game design':'Coordination';
const dispo=a=>a.actif&&a.disponible&&!(a.quotaJusqua&&a.quotaJusqua>=today());
const autorise=(a,jeu)=>a.perimetre.jeux.includes('*')||a.perimetre.jeux.includes(jeu);
const charge=aid=>[...DB.missions.values()].filter(m=>m.agent===aid&&['a_faire','en_cours','rapport','bloquee'].includes(m.statut)).length;

/* ================= actions métier ================= */
function creerJeu(o){
  const id=uid(),e=EJ.some(x=>x.id===o.etape)?o.etape:'demande';
  const j=nJeu({...o,id,etape:e,ordre:ordreFin(DB.jeux,x=>x.etape===e),cree:Date.now(),fil:[]},id);
  noter(j,'Demande de jeu créée');DB.jeux.set(id,j);marquer('jeux',id);
  const crees=tachesEtape(j,e);return{j,crees};
}
function tachesEtape(j,e){
  const crees=[];if(DB.studio.autoTaches===false)return crees;
  const ex=new Set(tachesDe(j.id).map(t=>t.titre.trim().toLowerCase()));
  for(const txt of A(DB.studio.checklists[e]))if(!ex.has(txt.toLowerCase())){ex.add(txt.toLowerCase());crees.push(creerTache({jeu:j.id,titre:txt,competence:deviner(txt)}).id)}
  return crees;
}
function creerTache(o){
  const id=uid(),e=ET.some(x=>x.id===o.etape)?o.etape:'backlog';
  const t=nTache({...o,id,etape:e,ordre:ordreFin(DB.taches,x=>x.etape===e),cree:Date.now(),fil:[]},id);
  noter(t,'Tâche créée');DB.taches.set(id,t);marquer('taches',id);return t;
}
function changerEtapeJeu(j,e,ordre){
  const avant=clone(j),anc=j.etape;if(ordre!=null)j.ordre=ordre;let crees=[];
  if(anc!==e){j.etape=e;noter(j,'Passé à l’étape « '+nomDe(EJ,e)+' »');crees=tachesEtape(j,e)}
  marquer('jeux',j.id);rendre();
  if(anc!==e)toast('« '+j.nom+' » → '+nomDe(EJ,e)+(crees.length?' · '+pl(crees.length,'tâche ajoutée','tâches ajoutées'):''),()=>{crees.forEach(id=>retirer('taches',id));restaurer('jeux',avant);rendre()});
}
function changerEtapeTache(t,e,ordre){
  const avant=clone(t),anc=t.etape;if(ordre!=null)t.ordre=ordre;
  if(anc!==e){t.etape=e;noter(t,'Déplacée vers « '+nomDe(ET,e)+' »');
    const m=DB.missions.get(t.mission);let mAvant=null;
    if(e==='termine'&&m&&['rapport','en_cours','a_faire'].includes(m.statut)){mAvant=clone(m);m.statut='validee';m.messages.push({id:uid(),de:'moi',qui:monNom(),type:'a',texte:'Mission validée (tâche terminée)',date:Date.now(),resultat:''});marquer('missions',m.id)}
    marquer('taches',t.id);rendre();majTiroir();
    toast('Déplacée vers « '+nomDe(ET,e)+' »',()=>{restaurer('taches',avant);if(mAvant)restaurer('missions',mAvant);rendre();majTiroir()});
  }else{marquer('taches',t.id);rendre()}
}
function choisirAgent(t){
  const all=[...DB.agents.values()].filter(a=>dispo(a)&&autorise(a,t.jeu));
  const gd=DB.agents.get(DB.studio.gameDirector);
  if(['audit','validation'].includes(t.etape)&&gd&&all.includes(gd))return gd;
  const comp=a=>!t.competence||a.competences.includes(t.competence),autres=all.filter(a=>a.id!==DB.studio.gameDirector);
  let c=autres.filter(comp);if(!c.length)c=all.filter(comp);if(!c.length)c=autres;if(!c.length)c=all;
  c.sort((a,b)=>charge(a.id)-charge(b.id)||TYPES.findIndex(x=>x.id===a.type)-TYPES.findIndex(x=>x.id===b.type));
  return c[0]||null;
}
function creerMission(t,a,mode){
  const id=uid(),j=DB.jeux.get(t.jeu);
  const m=nMission({id,tache:t.id,jeu:t.jeu,agent:a.id,titre:t.titre,statut:'a_faire',mode,branche:'mission/'+id+'-'+slug(t.titre),cree:Date.now(),messages:[{id:uid(),de:'moi',qui:monNom(),type:'a',texte:'Mission créée et confiée à '+a.nom+(mode==='auto'?' (attribution automatique)':''),date:Date.now()}]},id);
  DB.missions.set(id,m);marquer('missions',id);
  t.mission=id;t.responsable=a.id;if(t.etape==='backlog')t.etape='production';noter(t,'Confiée à '+a.nom+(mode==='auto'?' (automatique)':'')+(j?'':''));marquer('taches',t.id);
  return m;
}
function attribuer(t,aid,mode){
  const a=DB.agents.get(aid);if(!a)return 'Choisissez un agent.';
  if(!autorise(a,t.jeu))return 'Ce jeu n’est pas dans le périmètre de '+a.nom+' (page Agents → '+a.nom+' → Périmètre).';
  const avT=clone(t),m=creerMission(t,a,mode);rendre();majTiroir();
  toast('Mission créée pour '+a.nom,()=>{retirer('missions',m.id);restaurer('taches',avT);rendre();majTiroir()});
  return m;
}
function attributionAuto(liste){
  const lot=[];let sans=0;
  for(const t of liste){if(DB.missions.has(t.mission)&&!['validee','refusee'].includes(DB.missions.get(t.mission).statut))continue;const a=choisirAgent(t);if(!a){sans++;continue}lot.push({t:clone(t),m:creerMission(t,a,'auto').id})}
  rendre();majTiroir();
  if(!lot.length){toast(sans?'Aucun agent disponible et autorisé pour ces tâches.':'Rien à attribuer.');return}
  toast(pl(lot.length,'mission créée','missions créées')+(sans?' · '+sans+' sans agent disponible':''),()=>{lot.forEach(x=>{retirer('missions',x.m);restaurer('taches',x.t)});rendre();majTiroir()});
}
function consignes(m){
  const t=DB.taches.get(m.tache),j=DB.jeux.get(m.jeu),a=DB.agents.get(m.agent),acts=a?a.perimetre.actions:[];
  const L=['# Mission '+m.id+' — '+m.titre,''];
  L.push('Jeu : '+(j?j.nom:'?')+(j&&j.depot?' (dépôt GitHub : '+j.depot+')':''));
  if(m.branche)L.push('Branche de travail : '+m.branche+' (à créer à partir de la branche principale)');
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
  L.push('','## Rapport attendu','Termine ta réponse par ce rapport :','RÉSULTAT : PASS, FAIL ou BLOCKED','CE QUI A ÉTÉ FAIT : …','COMMITS / PULL REQUEST : …','PROBLÈMES OU QUESTIONS : …');
  return L.join('\n');
}
function msgMission(m,type,texte,de,res){m.messages.push({id:uid(),de:de||'moi',qui:(de||'moi')==='moi'?monNom():'',type,texte,date:Date.now(),resultat:res||''})}
function rapport(m,texte,res){
  const avM=clone(m),t=DB.taches.get(m.tache),avT=t?clone(t):null;
  msgMission(m,'rapport',texte,m.agent,res);m.resultat=res;m.statut=res==='BLOCKED'?'bloquee':'rapport';
  const mt=m.pr?'':(/(https:\/\/github\.com\/\S+\/pull\/\d+)/.exec(texte)||[])[1];if(mt)m.pr=mt;
  marquer('missions',m.id);
  if(t){t.qualite={resultat:res,note:'Rapport de '+agentNom(m.agent),date:Date.now()};if(res==='PASS'&&['backlog','production'].includes(t.etape))t.etape='audit';if(res==='FAIL')t.etape='production';noter(t,'Rapport de '+agentNom(m.agent)+' : '+res);marquer('taches',t.id)}
  rendre();majTiroir();toast('Rapport enregistré : '+QRN[res],()=>{restaurer('missions',avM);if(avT)restaurer('taches',avT);rendre();majTiroir()});
}
function statutMission(m,st,texte,tacheEtape){
  const avM=clone(m),t=DB.taches.get(m.tache),avT=t?clone(t):null;
  m.statut=st;if(texte)msgMission(m,st==='en_cours'&&avM.statut!=='a_faire'?'instruction':'a',texte);marquer('missions',m.id);
  if(t&&tacheEtape&&t.etape!==tacheEtape){t.etape=tacheEtape;noter(t,'Déplacée vers « '+nomDe(ET,tacheEtape)+' »');marquer('taches',t.id)}
  rendre();majTiroir();toast('Mission : '+nomDe(MS,st),()=>{restaurer('missions',avM);if(avT)restaurer('taches',avT);rendre();majTiroir()});
}
function aTraiter(){
  const L=[],auj=today();
  for(const m of DB.missions.values()){
    if(m.statut==='rapport')L.push({niv:2,txt:'Rapport à valider',sous:m.titre+' · '+agentNom(m.agent),open:'m:'+m.id,q:m.resultat});
    else if(m.statut==='bloquee')L.push({niv:3,txt:'Mission bloquée',sous:m.titre+' · '+agentNom(m.agent),open:'m:'+m.id,q:'BLOCKED'});
    else if(m.statut==='a_faire')L.push({niv:1,txt:'Consignes à envoyer à '+agentNom(m.agent),sous:m.titre,open:'m:'+m.id});
  }
  for(const t of DB.taches.values()){
    if(t.etape==='termine')continue;
    if(t.etape==='validation')L.push({niv:2,txt:'Tâche à valider',sous:t.titre,open:'t:'+t.id});
    else if(t.qualite.resultat==='FAIL'&&!(DB.missions.get(t.mission)&&['rapport','en_cours','a_faire'].includes(DB.missions.get(t.mission).statut)))L.push({niv:3,txt:'Test en échec',sous:t.titre,open:'t:'+t.id,q:'FAIL'});
    else if(t.qualite.resultat==='BLOCKED'&&!(DB.missions.get(t.mission)&&DB.missions.get(t.mission).statut==='bloquee'))L.push({niv:3,txt:'Tâche bloquée',sous:t.titre,open:'t:'+t.id,q:'BLOCKED'});
    if(t.echeance&&t.echeance<auj)L.push({niv:2,txt:'En retard de '+pl(ecart(t.echeance,auj),'jour','jours'),sous:t.titre,open:'t:'+t.id});
  }
  for(const a of DB.agents.values())if(a.actif&&a.quotaJusqua&&a.quotaJusqua>=auj)L.push({niv:0,txt:a.nom+' : quota épuisé jusqu’au '+fD(a.quotaJusqua),sous:a.quotaNote,open:'a:'+a.id});
  return L.sort((x,y)=>y.niv-x.niv);
}

/* ================= vues ================= */
let VUE='accueil',VID='',ONGLET='taches',FT={jeu:'',agent:'',pri:'',q:''},FM='actives',FH={jeu:'',type:'',q:''},GDDV='ecrire',enAttente=false;
const ghCache={};
const page=()=>$('#page');
function route(){
  const h=decodeURIComponent(location.hash.slice(1))||'accueil';
  if(h.startsWith('rejoindre='))return;
  let v=h,id='';if(h.startsWith('jeu-')){v='jeu';id=h.slice(4);if(!DB.jeux.has(id))v='jeux'}
  if(!['accueil','jeux','jeu','taches','missions','agents','historique','reglages'].includes(v))v='accueil';
  if(v!==VUE||id!==VID){if(id!==VID)FT.section='';VUE=v;VID=id;if(v==='jeu')ONGLET=PREF.onglet||'taches'}
  $('#more').hidden=true;rendre(true);window.scrollTo(0,0);
}
function majNav(){
  const n=aTraiter().filter(x=>x.niv>=2).length;
  $$('[data-badge]').forEach(b=>{b.textContent=n;b.hidden=!n});
  $$('[data-nav]').forEach(a=>{const on=a.dataset.nav===(VUE==='jeu'?'jeux':VUE);a.classList.toggle('on',on);if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  majSync();
  const pers=[...new Set([monNom(),...[...DB.jeux.values()].map(j=>j.demandeur),...[...DB.agents.values()].map(a=>a.nom)].map(s=>S(s).trim()).filter(Boolean))];
  setDl('l-pers',pers);setDl('l-genres',[...new Set([...GENRES,...[...DB.jeux.values()].map(j=>j.genre).filter(Boolean)])]);setDl('l-roles',ROLES);
}
function setDl(id,l){const h=l.map(v=>`<option value="${esc(v)}">`).join('');const e=document.getElementById(id);if(e&&e._h!==h){e.innerHTML=h;e._h=h}}
function rendre(force){
  if(!KEY)return;
  if(drag&&drag.on){aRendre=true;return}
  majNav();
  const ae=document.activeElement;
  if(!force&&ae&&page().contains(ae)&&ae.matches('input:not([type=checkbox]):not([type=radio]),textarea,select')){enAttente=true;return}
  if(!force&&REV===REV_VU)return;
  REV_VU=REV;enAttente=false;
  const sc=$$('.board',page()).map(b=>b.scrollLeft);
  page().innerHTML=({accueil:vAccueil,jeux:vJeux,jeu:vJeu,taches:vTaches,missions:vMissions,agents:vAgents,historique:vHistorique,reglages:vReglages}[VUE])();
  $$('.board',page()).forEach((b,i)=>{if(sc[i])b.scrollLeft=sc[i]});
  if(VUE==='jeu'&&ONGLET==='github')chargerGitHub();
  majSync();
}
const VIDE_SVG='<svg viewBox="0 0 220 160" aria-hidden="true"><ellipse cx="110" cy="149" rx="94" ry="7" fill="#2c382f" opacity=".12"/><rect x="10" y="18" width="60" height="112" rx="12" fill="#8fc1de"/><rect x="80" y="8" width="60" height="122" rx="12" fill="#e2b23c"/><rect x="150" y="26" width="60" height="104" rx="12" fill="#7f9f84"/><g fill="#fffcf6"><rect x="18" y="30" width="44" height="22" rx="6"/><rect x="18" y="58" width="44" height="22" rx="6"/><rect x="88" y="20" width="44" height="22" rx="6"/><rect x="88" y="48" width="44" height="22" rx="6"/><rect x="158" y="38" width="44" height="22" rx="6"/><rect x="158" y="66" width="44" height="22" rx="6"/></g><path d="M78 96h64a20 20 0 0 1 19.4 15.2l5.2 21a11 11 0 0 1-18.8 10.1L139 133H81l-8.8 9.3a11 11 0 0 1-18.8-10.1l5.2-21A20 20 0 0 1 78 96z" fill="#cf6a43"/><path d="M83 108v16M75 116h16" stroke="#fffcf6" stroke-width="5" stroke-linecap="round"/><circle cx="134" cy="111" r="4.6" fill="#fffcf6"/><circle cx="145" cy="120" r="4.6" fill="#e2b23c"/></svg>';
function carteJeuBord(j){
  const ts=tachesDe(j.id),n=ts.length,f=ts.filter(t=>t.etape==='termine').length,p=n?Math.round(f/n*100):0,e=Math.max(0,EJ.findIndex(x=>x.id===j.etape));
  const bl=ts.filter(t=>t.etape!=='termine'&&t.qualite.resultat==='BLOCKED').length,fa=ts.filter(t=>t.etape!=='termine'&&t.qualite.resultat==='FAIL').length;
  const jal=j.jalons.filter(x=>!x.fait&&x.date).sort((a,b)=>a.date<b.date?-1:1)[0];
  return `<button class="gc" type="button" style="--c:${col(j.couleur)}" data-go="jeu-${esc(j.id)}"><h3><span class="dot"></span>${esc(j.nom)}</h3><div class="pipe" aria-hidden="true">${EJ.map((x,i)=>`<i class="${i<=e?'on':''}"></i>`).join('')}</div><div class="row">${chipDe(EJ,j.etape)}<span class="mu">${n?f+'/'+n+' tâches · '+p+' %':'Aucune tâche'}</span></div><div class="bar"><i style="width:${p}%"></i></div>${bl||fa||jal?`<div class="row small">${bl?chipQ('BLOCKED')+' '+bl:''}${fa?chipQ('FAIL')+' '+fa:''}${jal?`<span class="mu">Prochain jalon : ${esc(jal.nom)}, ${fD(jal.date)}</span>`:''}</div>`:''}</button>`;
}
function vAccueil(){
  const jeux=[...DB.jeux.values()].sort(byOrd),todo=aTraiter(),ts=[...DB.taches.values()];
  const enProd=jeux.filter(j=>j.etape!=='publie').length,enCours=ts.filter(t=>['production','audit','validation'].includes(t.etape)).length,aVal=todo.filter(x=>x.niv===2).length,bloq=todo.filter(x=>x.niv===3).length;
  const titre=!jeux.length?'Prêt à démarrer':bloq?'Des points bloquent la production':aVal?'Des éléments attendent votre validation':'Tout avance normalement';
  let h=`<div class="hello"><p class="eyebrow">Tableau de bord</p><h1>${titre}</h1></div>`;
  if(!jeux.length)h+=`<div class="vide">${VIDE_SVG}<div><h2>Aucun jeu pour l’instant</h2><p>Déposez votre première demande de jeu. Elle avancera d’étape en étape jusqu’à « Publié », avec ses tâches, ses missions confiées aux agents et son cahier des charges.</p><div class="btns"><button class="btn" type="button" data-act="jeu-new">Déposer une demande de jeu</button>${DB.agents.size?'':'<button class="btn ghost" type="button" data-act="agents-def">Créer les agents proposés</button>'}</div></div></div>`;
  h+=`<div class="kpis${jeux.length?'':' sec'}"><div class="kpi t-brand"><b>${enProd}</b><span>${enProd>1?'jeux en production':'jeu en production'}</span></div><div class="kpi t-pos"><b>${enCours}</b><span>tâches en cours</span></div><div class="kpi t-acc"><b>${aVal}</b><span>à valider</span></div><div class="kpi${bloq?' t-neg':''}"><b>${bloq}</b><span>bloquées ou en échec</span></div></div>`;
  if(jeux.length)h+=`<div class="panel"><div class="ph"><h2>Avancement des jeux</h2><a class="btn sm ghost" href="#jeux">Tous les jeux</a></div><div class="gcards">${jeux.map(carteJeuBord).join('')}</div></div>`;
  const ag=agentsTries();
  h+=`<div class="grid2 sec"><div class="panel"><div class="ph"><h2>À traiter</h2></div>${todo.length?`<div class="rows">${todo.slice(0,12).map(x=>`<div class="rowi" data-open="${x.open}" tabindex="0"><div class="tl"><b>${esc(x.txt)}</b><small>${esc(x.sous)}</small></div>${chipQ(x.q)}</div>`).join('')}</div>`:'<p class="empty">Rien à traiter pour l’instant.</p>'}</div>
  <div class="panel"><div class="ph"><h2>Agents</h2><a class="btn sm ghost" href="#agents">Gérer</a></div>${ag.length?`<div class="rows">${ag.map(a=>`<div class="rowi" data-open="a:${esc(a.id)}" tabindex="0">${av(a.nom)}<div class="tl"><b>${esc(a.nom)}</b><small>${esc(a.role||nomDe(TYPES,a.type))} · ${pl(charge(a.id),'mission','missions')} en cours</small></div>${dispo(a)?'<span class="chip" style="--c:#2E9B6A">Disponible</span>':'<span class="chip pl">Indisponible</span>'}</div>`).join('')}</div>`:`<p class="empty">Aucun agent.</p><button class="btn sm ghost" type="button" data-act="agents-def">Créer les agents proposés</button>`}</div></div>`;
  if(DB.pc)h+=`<div class="panel sec">${blocPc()}</div>`;
  return h;
}
function blocPc(){
  const p=DB.pc;if(!p)return '<p class="mu">Aucun signal pour l’instant. L’orchestrateur, une fois installé sur votre ordinateur, écrira son état dans le fichier <b>pc/etat.json</b> du dépôt.</p>';
  const min=p.date?Math.round((Date.now()-p.date)/60000):null,eteint=min==null||min>10;
  return `<div class="ph"><h2>Ordinateur de production${p.machine?' : '+esc(p.machine):''}</h2>${eteint?'<span class="chip q-FAIL">Éteint ou hors ligne ?</span>':'<span class="chip q-PASS">En ligne</span>'}</div><p class="mu small">${min==null?'Jamais de signal.':'Dernier signal il y a '+pl(min,'minute','minutes')+'.'}</p><div class="tools">${p.outils.map(t=>`<span class="tool${t.ok?' ok':''}"><i></i>${esc(t.nom)}${t.detail?' <span class="mu">'+esc(t.detail)+'</span>':''}</span>`).join('')||'<span class="mu">Aucun outil signalé.</span>'}</div>`;
}
function carteJeu(j){
  const ts=tachesDe(j.id),n=ts.length,f=ts.filter(t=>t.etape==='termine').length,p=PRI.find(x=>x.id===j.priorite);
  const tags=(j.priorite!=='normale'?`<span class="chip" style="--c:${col(p.c)}">${p.nom}</span>`:'')+(j.plateforme?`<span class="chip pl">${esc(j.plateforme)}</span>`:'')+(j.genre?`<span class="chip pl">${esc(j.genre)}</span>`:'');
  return `<article class="card" data-id="${esc(j.id)}" tabindex="0" style="--c:${col(j.couleur)}"><div class="ct"><span class="dot" style="margin-top:.35rem"></span><span>${esc(j.nom)}</span></div>${tags?`<div class="tags">${tags}</div>`:''}${n?`<div class="bar"><i style="width:${Math.round(f/n*100)}%"></i></div>`:''}<div class="cf">${j.echeance?`<span class="${j.echeance<today()&&j.etape!=='publie'?'late':''}">${ICO.cal}${fD(j.echeance)}</span>`:''}<span>${ICO.sub}${f}/${n}</span><span class="sp" style="flex:1"></span>${j.demandeur?av(j.demandeur):''}</div></article>`;
}
function plateau(kind,etapes,items,carte,extra){
  return `<div class="board" data-kind="${kind}"${extra||''}>${etapes.map(e=>{const cs=items.filter(x=>x.etape===e.id).sort(byOrd);return `<div class="col" data-col="${e.id}" style="--c:${col(e.c)}"><h2 class="colh"><span class="dot"></span>${esc(e.nom)}<span class="n">${cs.length}</span></h2><div class="cards">${cs.map(carte).join('')}</div><form class="qadd" data-col="${e.id}"><input placeholder="+ Ajouter" aria-label="Ajouter dans ${esc(e.nom)}" autocomplete="off" maxlength="200"></form></div>`}).join('')}</div>`;
}
function vJeux(){
  return `<div class="ph"><h1>Jeux</h1><button class="btn" type="button" data-act="jeu-new">+ Nouvelle demande de jeu</button></div><p class="hint" style="margin:-.4rem 0 1rem">Faites glisser un jeu d’une étape à l’autre. À chaque étape, les tâches prévues dans Réglages sont ajoutées automatiquement. Touchez un jeu pour ouvrir sa page.</p>`+plateau('jeux',EJ,[...DB.jeux.values()],carteJeu);
}
function carteTache(t,avecJeu){
  const p=PRI.find(x=>x.id===t.priorite),j=DB.jeux.get(t.jeu),n=t.sousTaches.length,ok=t.sousTaches.filter(s=>s.ok).length,m=DB.missions.get(t.mission),resp=agentNom(t.responsable);
  const tags=(avecJeu&&j?`<span class="chip" style="--c:${col(j.couleur)}">${esc(j.nom)}</span>`:'')+(t.section?`<span class="chip pl">${esc(t.section)}</span>`:'')+(t.priorite!=='normale'?`<span class="chip" style="--c:${col(p.c)}">${p.nom}</span>`:'')+chipQ(t.qualite.resultat);
  return `<article class="card${t.etape==='termine'?' done':''}" data-id="${esc(t.id)}" tabindex="0"><div class="ct">${t.etape==='termine'?ICO.ok:''}<span>${esc(t.titre)}</span></div>${tags?`<div class="tags">${tags}</div>`:''}${n?`<div class="bar"><i style="width:${Math.round(ok/n*100)}%"></i></div>`:''}<div class="cf">${t.echeance?`<span class="${t.echeance<today()&&t.etape!=='termine'?'late':''}">${ICO.cal}${fD(t.echeance)}</span>`:''}${n?`<span>${ICO.sub}${ok}/${n}</span>`:''}${m?`<span title="Mission">${ICO.fus}${esc(nomDe(MS,m.statut))}</span>`:''}<span style="flex:1"></span>${resp?av(resp):''}</div></article>`;
}
function vJeu(){
  const j=DB.jeux.get(VID);if(!j)return vJeux();
  const ts=tachesDe(j.id),f=ts.filter(t=>t.etape==='termine').length;
  let h=`<a class="back" href="#jeux">← Jeux</a><div class="ph" style="--c:${col(j.couleur)}"><h1><span class="dot" style="width:1rem;height:1rem"></span>${esc(j.nom)}</h1><div class="btns"><select id="j-etape" aria-label="Étape du jeu" style="width:auto">${optsDe(EJ,j.etape)}</select><button class="btn sm ghost" type="button" data-act="jeu-edit">Modifier</button></div></div>`;
  h+=`<p class="mu" style="margin:0">${[j.plateforme,j.genre,j.depot?'GitHub : '+j.depot:'',j.demandeur?'Demandé par '+j.demandeur:'',ts.length?f+'/'+ts.length+' tâches terminées':''].filter(Boolean).map(esc).join(' · ')}</p>`;
  if(j.description.trim())h+=`<p style="max-width:70ch">${esc(j.description)}</p>`;
  const O=[['taches','Tâches'],['gdd','Cahier des charges'],['route','Feuille de route'],['github','GitHub'],['hist','Historique']];
  h+=`<div class="tabs2" role="tablist">${O.map(([k,n])=>`<button type="button" role="tab" data-onglet="${k}" aria-selected="${ONGLET===k}">${n}</button>`).join('')}</div>`;
  if(ONGLET==='taches'){
    h+=`<div class="filters"><button class="btn sm ghost" type="button" data-act="tache-new">+ Tâche</button><button class="btn sm ghost" type="button" data-act="auto-jeu">Attribuer le backlog automatiquement</button>${j.sections.length?`<select id="f-section" aria-label="Section"><option value="">Toutes les sections</option>${j.sections.map(s=>`<option${FT.section===s?' selected':''}>${esc(s)}</option>`).join('')}</select>`:''}</div>`;
    h+=plateau('taches',ET,ts.filter(t=>!FT.section||t.section===FT.section),t=>carteTache(t,false),` data-jeu="${esc(j.id)}"`);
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
  const ts=[...DB.taches.values()].filter(t=>(!FT.jeu||t.jeu===FT.jeu)&&(!FT.agent||t.responsable===FT.agent)&&(!FT.pri||t.priorite===FT.pri)&&(!FT.q||(t.titre+' '+t.description+' '+t.section).toLowerCase().includes(FT.q.toLowerCase())));
  return `<div class="ph"><h1>Tâches</h1><div class="btns"><button class="btn sm ghost" type="button" data-act="auto-tout">Attribuer le backlog automatiquement</button><button class="btn sm" type="button" data-act="tache-new">+ Tâche</button></div></div>
  <div class="filters"><input type="search" id="ft-q" placeholder="Rechercher" aria-label="Rechercher une tâche" value="${esc(FT.q)}"><select id="ft-jeu" aria-label="Jeu">${optsDe(jeuxTries(),FT.jeu,'Tous les jeux')}</select><select id="ft-agent" aria-label="Agent">${optsDe(agentsTries(),FT.agent,'Tous les agents')}</select><select id="ft-pri" aria-label="Priorité">${optsDe(PRI,FT.pri,'Toutes priorités')}</select></div>`+(DB.jeux.size?plateau('taches',ET,ts,t=>carteTache(t,!FT.jeu),FT.jeu?` data-jeu="${esc(FT.jeu)}"`:''):'<div class="panel"><p class="empty">Créez d’abord un jeu : les tâches appartiennent toujours à un jeu.</p><button class="btn" type="button" data-act="jeu-new">Déposer une demande de jeu</button></div>');
}
function vMissions(){
  const G={actives:['a_faire','en_cours','rapport','bloquee'],a_faire:['a_faire'],en_cours:['en_cours'],rapport:['rapport'],bloquee:['bloquee'],finies:['validee','refusee']};
  const ms=[...DB.missions.values()].filter(m=>G[FM].includes(m.statut)).sort((a,b)=>b.maj-a.maj);
  const tabs=[['actives','Actives'],['a_faire','À envoyer'],['en_cours','En cours'],['rapport','Rapports'],['bloquee','Bloquées'],['finies','Terminées']];
  return `<div class="ph"><h1>Missions</h1></div><p class="hint" style="margin:-.4rem 0 .6rem">Une mission confie une tâche à un agent. Tant que l’orchestrateur n’existe pas : copiez les consignes, collez-les dans Claude, Codex ou ChatGPT, puis collez son rapport ici.</p><div class="tabs2" role="tablist">${tabs.map(([k,n])=>{const c=[...DB.missions.values()].filter(m=>G[k].includes(m.statut)).length;return `<button type="button" role="tab" data-fm="${k}" aria-selected="${FM===k}">${n} <span class="mu">${c}</span></button>`}).join('')}</div>
  <div class="panel">${ms.length?`<div class="rows">${ms.map(m=>`<div class="rowi" data-open="m:${esc(m.id)}" tabindex="0">${av(agentNom(m.agent)||'?')}<div class="tl"><b>${esc(m.titre)}</b><small>${esc((DB.jeux.get(m.jeu)||{}).nom||'')} · ${esc(agentNom(m.agent))} · ${fAt(m.maj)}</small></div>${chipQ(m.resultat)}${chipDe(MS,m.statut)}</div>`).join('')}</div>`:'<p class="empty">Aucune mission ici. Ouvrez une tâche et touchez « Confier à un agent ».</p>'}</div>`;
}
function vAgents(){
  const ag=agentsTries(),gd=DB.studio.gameDirector;
  return `<div class="ph"><h1>Agents</h1><div class="btns">${ag.length?'':'<button class="btn ghost" type="button" data-act="agents-def">Créer les agents proposés</button>'}<button class="btn" type="button" data-act="agent-new">+ Agent</button></div></div><p class="hint" style="margin:-.4rem 0 1rem">Chaque agent a un périmètre : les jeux, dossiers et actions qu’il a le droit de toucher. L’attribution automatique choisit un agent disponible, autorisé sur le jeu, qui a la compétence demandée et le moins de missions en cours.</p>
  ${ag.length?`<div class="gcards">${ag.map(a=>{const ms=[...DB.missions.values()].filter(m=>m.agent===a.id),ok=ms.filter(m=>m.resultat==='PASS').length,ko=ms.filter(m=>m.resultat==='FAIL').length;return `<button class="gc acard" type="button" data-open="a:${esc(a.id)}" style="--c:${hc(a.nom)}"><div class="top">${av(a.nom,'lg')}<div><h3>${esc(a.nom)}${a.id===gd?' <span class="chip">Game Director</span>':''}</h3><span class="mu small">${esc(nomDe(TYPES,a.type))}${a.role?' · '+esc(a.role):''}</span></div></div><div class="tags" style="display:flex;flex-wrap:wrap;gap:.3rem">${dispo(a)?'<span class="chip" style="--c:#2E9B6A">Disponible</span>':`<span class="chip pl">${a.quotaJusqua&&a.quotaJusqua>=today()?'Quota épuisé jusqu’au '+fD(a.quotaJusqua):'Indisponible'}</span>`}${a.competences.slice(0,4).map(c=>`<span class="chip pl">${esc(c)}</span>`).join('')}</div><span class="small mu">${pl(charge(a.id),'mission','missions')} en cours · ${ok} PASS · ${ko} FAIL · ${a.perimetre.jeux.includes('*')?'tous les jeux':pl(a.perimetre.jeux.length,'jeu autorisé','jeux autorisés')}</span></button>`}).join('')}</div>`:'<div class="panel"><p class="empty">Aucun agent. « Créer les agents proposés » ajoute Game Director, Claude, Codex et ChatGPT avec des réglages de départ que vous pourrez modifier.</p></div>'}`;
}
function evenements(){
  const L=[];
  for(const j of DB.jeux.values())j.fil.forEach(f=>L.push({date:f.date,qui:f.qui,texte:f.texte,type:f.type==='c'?'c':'a',jeu:j.id,open:'j:'+j.id,titre:j.nom}));
  for(const t of DB.taches.values())t.fil.forEach(f=>L.push({date:f.date,qui:f.qui,texte:f.texte,type:f.type==='c'?'c':'a',jeu:t.jeu,open:'t:'+t.id,titre:t.titre}));
  for(const a of DB.agents.values())a.fil.forEach(f=>L.push({date:f.date,qui:f.qui,texte:f.texte,type:'a',jeu:'',open:'a:'+a.id,titre:a.nom}));
  for(const m of DB.missions.values())m.messages.forEach(x=>L.push({date:x.date,qui:x.de==='moi'?(x.qui||monNom()):agentNom(x.de)||x.de,texte:(x.type==='rapport'?'Rapport'+(x.resultat?' '+x.resultat:'')+' : ':x.type==='question'?'Question : ':x.type==='instruction'?'Instruction : ':x.type==='reponse'?'Réponse : ':'')+x.texte.slice(0,300),type:x.type==='a'?'a':'m',jeu:m.jeu,open:'m:'+m.id,titre:m.titre}));
  return L.sort((a,b)=>b.date-a.date);
}
const listeEvts=L=>L.length?`<ol class="tline">${L.map(e=>`<li data-open="${e.open}" tabindex="0"><time>${fAt(e.date)}</time><div><b>${esc(e.titre)}</b> · ${esc(e.texte)}${e.qui?` <span class="mu">— ${esc(e.qui)}</span>`:''}</div></li>`).join('')}</ol>`:'<p class="empty">Aucun événement.</p>';
function vHistorique(){
  const q=FH.q.toLowerCase(),L=evenements().filter(e=>(!FH.jeu||e.jeu===FH.jeu)&&(!FH.type||e.type===FH.type)&&(!q||(e.titre+' '+e.texte+' '+e.qui).toLowerCase().includes(q)));
  return `<div class="ph"><h1>Historique</h1></div><p class="hint" style="margin:-.4rem 0 1rem">Toutes les actions, de vous et des agents, avec leur date. Chaque modification est aussi gardée dans l’historique du dépôt GitHub.</p><div class="filters"><input type="search" id="fh-q" placeholder="Rechercher" aria-label="Rechercher dans l’historique" value="${esc(FH.q)}"><select id="fh-jeu" aria-label="Jeu">${optsDe(jeuxTries(),FH.jeu,'Tous les jeux')}</select><select id="fh-type" aria-label="Type">${optsDe([{id:'a',nom:'Actions'},{id:'c',nom:'Commentaires'},{id:'m',nom:'Messages des missions'}],FH.type,'Tout')}</select></div><div class="panel">${listeEvts(L.slice(0,300))}${L.length>300?'<p class="hint">Les 300 plus récents sont affichés.</p>':''}</div>`;
}
function vReglages(){
  const g=CFG&&!CFG.local,ui=window.UI?UI.get():{theme:'auto',size:'n'},gd=DB.studio.gameDirector;
  return `<div class="ph"><h1>Réglages</h1></div><div class="grid2">
  <div class="panel"><div class="ph"><h2>GitHub</h2></div>${g?`<dl class="kv"><dt>Dépôt des données</dt><dd>${esc(CFG.owner+'/'+CFG.repo)}</dd><dt>État</dt><dd><span data-sync class="syncst"></span></dd></dl><div class="btns" style="margin-top:.9rem"><button class="btn sm" type="button" data-act="sync">Synchroniser maintenant</button><button class="btn sm ghost" type="button" data-act="cle">Changer la clé</button><button class="btn sm ghost" type="button" data-act="appareil">Ajouter un appareil</button></div><p class="hint">La synchro se fait à l’ouverture, après chaque modification et toutes les minutes. Les agents lisent les mêmes fichiers (voir LISEZMOI-AGENTS.md dans le dépôt).</p>`:`<p>Vos données sont seulement sur cet appareil. Reliez GitHub pour les retrouver sur votre téléphone et les rendre lisibles par les agents.</p><button class="btn" type="button" data-act="relier">Relier GitHub</button>`}</div>
  <div class="panel"><div class="ph"><h2>Studio</h2></div><div class="frow"><label for="r-nom">Votre prénom (signe vos actions et commentaires)</label><input id="r-nom" value="${esc(PREF.nom||'')}" maxlength="40" autocomplete="off"></div><div class="frow" style="margin-top:.8rem"><label for="r-gd">Game Director (coordination, reçoit les audits)</label><select id="r-gd">${optsDe(agentsTries(),gd,'Aucun')}</select></div><label class="chk" style="margin-top:.6rem"><input type="checkbox" id="r-auto"${DB.studio.autoTaches!==false?' checked':''}>Créer automatiquement les tâches quand un jeu change d’étape</label><button class="btn sm ghost" type="button" data-act="cl-edit" style="margin-top:.4rem">Modifier les tâches de chaque étape</button></div>
  <div class="panel"><div class="ph"><h2>Ordinateur de production</h2></div>${blocPc()}</div>
  <div class="panel"><div class="ph"><h2>Apparence</h2></div><div class="seg" role="group" aria-label="Thème">${[['auto','Automatique'],['light','Clair'],['dark','Sombre']].map(([k,n])=>`<label><input type="radio" name="r-theme" value="${k}"${ui.theme===k?' checked':''}><span>${n}</span></label>`).join('')}</div><div class="seg" role="group" aria-label="Taille du texte" style="margin-top:.6rem">${[['n','Texte normal'],['l','Grand'],['xl','Très grand']].map(([k,n])=>`<label><input type="radio" name="r-size" value="${k}"${ui.size===k?' checked':''}><span>${n}</span></label>`).join('')}</div></div>
  <div class="panel"><div class="ph"><h2>Sécurité</h2></div><div class="btns"><button class="btn sm ghost" type="button" data-act="mdp">Changer le mot de passe</button><button class="btn sm ghost" type="button" data-act="lock">Verrouiller</button></div><p class="hint">Le mot de passe protège la clé GitHub rangée sur cet appareil. Les données du dépôt restent lisibles par vous et par les agents à qui vous donnez une clé.</p><button class="btn sm ghost danger" type="button" data-act="oublier" style="margin-top:.4rem">Oublier cet appareil</button></div>
  <div class="panel"><div class="ph"><h2>Sauvegarde</h2></div><button class="btn sm ghost" type="button" data-act="export">Télécharger une copie (JSON)</button><p class="hint">Version ${APPV}. Tout le code est sur github.com/${esc(ghOwnerGuess()||'…')}/demandes-jeux.</p></div></div>`;
}

/* ================= fiches (tâche, mission) ================= */
let TIR=null;
function ouvrirTiroir(type,id){viderPlans();TIR={type,id};$('#drawer').hidden=false;$('#veil').hidden=false;majTiroir(true);$('#drawer .dbody').scrollTop=0;const c=$('#drawer [data-act=tir-close]');if(c)c.focus()}
function fermerTiroir(){viderPlans();TIR=null;$('#drawer').hidden=true;$('#veil').hidden=true;$('#drawer').innerHTML='';if(enAttente)rendre(true)}
function majTiroir(force){
  if(!TIR)return;const d=$('#drawer');
  const o=TIR.type==='t'?DB.taches.get(TIR.id):DB.missions.get(TIR.id);if(!o){fermerTiroir();return}
  const ae=document.activeElement;
  if(!force&&ae&&d.contains(ae)&&ae.matches('input:not([type=checkbox]):not([type=radio]),textarea,select'))return;
  const st=$('.dbody',d)?$('.dbody',d).scrollTop:0;
  d.innerHTML=TIR.type==='t'?ficheTache(o):ficheMission(o);
  if(!force&&$('.dbody',d))$('.dbody',d).scrollTop=st;
  $$('textarea.ttl',d).forEach(t=>{t.style.height='auto';t.style.height=t.scrollHeight+'px'});
}
const tete=(extra)=>`<div class="dhead">${extra}<span style="flex:1"></span><button class="btn sm ghost icon" type="button" data-act="tir-close" aria-label="Fermer la fiche">${ICO.x}</button></div>`;
function ficheTache(t){
  const j=DB.jeux.get(t.jeu),m=DB.missions.get(t.mission),n=t.sousTaches.length,ok=t.sousTaches.filter(s=>s.ok).length;
  let h=tete(`${chipDe(ET,t.etape)}${chipQ(t.qualite.resultat)}<button class="btn sm ghost danger icon" type="button" data-act="t-del" aria-label="Supprimer la tâche" title="Supprimer"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg></button>`)+'<div class="dbody">';
  h+=`<textarea class="ttl" rows="1" data-f="titre" aria-label="Titre de la tâche" maxlength="200">${esc(t.titre)}</textarea>`;
  h+=`<div class="two"><div class="frow"><label for="t-jeu">Jeu</label><select id="t-jeu" data-f="jeu">${optsDe(jeuxTries(),t.jeu)}</select></div><div class="frow"><label for="t-etape">Étape</label><select id="t-etape" data-f="etape">${optsDe(ET,t.etape)}</select></div>
  <div class="frow"><label for="t-sec">Section</label><input id="t-sec" data-f="section" list="l-sec-t" value="${esc(t.section)}" autocomplete="off"><datalist id="l-sec-t">${(j?j.sections:[]).map(s=>`<option value="${esc(s)}">`).join('')}</datalist></div><div class="frow"><label for="t-comp">Compétence</label><select id="t-comp" data-f="competence">${optsTxt(COMPS,t.competence,'Non précisée')}</select></div>
  <div class="frow"><label for="t-pri">Priorité</label><select id="t-pri" data-f="priorite">${optsDe(PRI,t.priorite)}</select></div><div class="frow"><label for="t-ech">Échéance</label><input id="t-ech" type="date" data-f="echeance" value="${esc(t.echeance)}"></div></div>`;
  h+=`<div class="frow"><label for="t-desc">Description</label><textarea id="t-desc" data-f="description" rows="4" placeholder="Ce qu’il faut faire, le résultat attendu…">${esc(t.description)}</textarea></div>`;
  h+=`<h3>Sous-tâches <small>${n?ok+'/'+n:''}</small></h3>${n?`<div class="bar"><i style="width:${Math.round(ok/n*100)}%"></i></div>`:''}<ul class="subs">${t.sousTaches.map(s=>`<li class="${s.ok?'ok':''}" data-sid="${esc(s.id)}"><label class="cb"><input type="checkbox"${s.ok?' checked':''} aria-label="Sous-tâche faite"></label><input class="st" value="${esc(s.t)}" aria-label="Sous-tâche" maxlength="200"><button class="ib" type="button" data-act="st-del" aria-label="Supprimer la sous-tâche">${ICO.x}</button></li>`).join('')}</ul><form id="st-form"><input id="st-in" placeholder="+ Ajouter une sous-tâche" aria-label="Ajouter une sous-tâche" autocomplete="off" maxlength="200"></form>`;
  h+=`<h3>Mission</h3><div class="box">`;
  if(m&&!['validee','refusee'].includes(m.statut))h+=`<div class="rowi" data-open="m:${esc(m.id)}" tabindex="0" style="padding:0;border:0">${av(agentNom(m.agent)||'?')}<div class="tl"><b>Confiée à ${esc(agentNom(m.agent))}</b><small>${esc(nomDe(MS,m.statut))} · ${esc(m.branche)}</small></div><span class="btn sm ghost">Ouvrir</span></div>`;
  else{const ag=agentsTries();h+=(m?`<p class="mu small" style="margin:0">Dernière mission : ${esc(nomDe(MS,m.statut))} (${esc(agentNom(m.agent))}).</p>`:'')+(ag.length?`<div class="frow"><label for="t-agent">Confier à</label><select id="t-agent">${ag.map(a=>`<option value="${esc(a.id)}"${!autorise(a,t.jeu)?' disabled':''}>${esc(a.nom)}${!autorise(a,t.jeu)?' (hors périmètre)':!dispo(a)?' (indisponible)':''}</option>`).join('')}</select></div><div class="btns"><button class="btn sm" type="button" data-act="t-confier">Confier à cet agent</button><button class="btn sm ghost" type="button" data-act="t-auto">Attribution automatique</button></div>`:'<p class="mu" style="margin:0">Aucun agent : créez-les dans la page Agents.</p><a class="btn sm ghost" href="#agents">Agents</a>')}
  h+=`</div><h3>Contrôle qualité</h3><div class="box"><div class="seg" role="group" aria-label="Résultat du test">${QR.map(r=>`<label><input type="radio" name="t-q" value="${r}"${t.qualite.resultat===r?' checked':''}><span>${r}</span></label>`).join('')}</div><input id="t-qnote" placeholder="Note (ce qui a été testé, le problème…)" value="${esc(t.qualite.note)}" maxlength="300" aria-label="Note de test"><div class="btns"><button class="btn sm" type="button" data-act="t-qsave">Enregistrer le test</button>${t.etape==='validation'||t.etape==='audit'?'<button class="btn sm ghost" type="button" data-act="t-valider">Valider la tâche (terminée)</button>':''}</div><p class="hint m0">PASS en audit → la tâche passe en validation. FAIL → retour en production.</p></div>`;
  h+=`<h3>Commentaires et historique</h3><ul class="thread">${t.fil.map(f=>`<li class="msg ${f.type==='c'?'':'t-a'}"><div class="mh"><b>${esc(f.qui)}</b> · ${fAt(f.date)}</div><p>${esc(f.texte)}</p></li>`).join('')}</ul><form id="com-form" class="frow"><textarea id="com-in" rows="2" placeholder="Écrire un commentaire…" aria-label="Commentaire" style="min-height:4.5rem"></textarea><div><button class="btn sm" type="submit">Commenter</button></div></form><p class="hint">Créée le ${fAt(t.cree)} · modifiée le ${fAt(t.maj)} · fichier taches/${esc(t.id)}.json</p></div>`;
  return h;
}
function ficheMission(m){
  const t=DB.taches.get(m.tache),j=DB.jeux.get(m.jeu),a=DB.agents.get(m.agent);
  let h=tete(`${chipDe(MS,m.statut)}${chipQ(m.resultat)}<button class="btn sm ghost danger icon" type="button" data-act="m-del" aria-label="Supprimer la mission" title="Supprimer"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg></button>`)+'<div class="dbody">';
  h+=`<h2 style="font-size:1.4rem">${esc(m.titre)}</h2><p class="mu m0">${j?esc(j.nom):''}${t?` · <button class="lnk" type="button" data-open="t:${esc(t.id)}">voir la tâche</button>`:''}</p>`;
  h+=`<div class="two"><div class="frow"><label for="m-agent">Agent</label><select id="m-agent" data-mf="agent">${agentsTries().map(x=>`<option value="${esc(x.id)}"${x.id===m.agent?' selected':''}${!autorise(x,m.jeu)?' disabled':''}>${esc(x.nom)}${!autorise(x,m.jeu)?' (hors périmètre)':''}</option>`).join('')}</select></div><div class="frow"><label for="m-br">Branche</label><input id="m-br" data-mf="branche" value="${esc(m.branche)}" autocomplete="off" spellcheck="false"></div></div><div class="frow"><label for="m-pr">Pull request (lien)</label><input id="m-pr" data-mf="pr" value="${esc(m.pr)}" placeholder="https://github.com/…/pull/12" autocomplete="off"></div>${m.pr&&/^https:\/\//.test(m.pr)?`<a class="lnk" href="${esc(m.pr)}" target="_blank" rel="noopener">Ouvrir la pull request</a>`:''}`;
  h+=`<div class="frow"><label for="m-ins">Instructions particulières</label><textarea id="m-ins" data-mf="instructions" rows="3" placeholder="Précisions pour cette mission (optionnel)">${esc(m.instructions)}</textarea></div>`;
  if(a&&!autorise(a,m.jeu))h+=`<p class="callout warn">Ce jeu n’est plus dans le périmètre de ${esc(a.nom)}. Changez d’agent ou de périmètre.</p>`;
  h+=`<h3>1. Envoyer les consignes</h3><div class="box"><p class="m0 small">Tant que l’orchestrateur n’existe pas, copiez ces consignes et collez-les dans ${esc(a?nomDe(TYPES,a.type):'l’agent')}.</p><div class="btns"><button class="btn sm" type="button" data-act="m-copier">Copier les consignes</button>${m.statut==='a_faire'?'<button class="btn sm ghost" type="button" data-act="m-envoyee">C’est envoyé</button>':''}</div><details><summary class="small">Voir les consignes</summary><pre class="cons" id="m-cons">${esc(consignes(m))}</pre></details></div>`;
  if(['a_faire','en_cours','bloquee'].includes(m.statut))h+=`<h3>2. Enregistrer le rapport de l’agent</h3><div class="box"><textarea id="r-txt" rows="5" placeholder="Collez ici la réponse de l’agent (avec sa ligne « RÉSULTAT : … »)" aria-label="Rapport de l’agent"></textarea><div class="seg" role="group" aria-label="Résultat">${QR.map(r=>`<label><input type="radio" name="r-res" value="${r}"><span>${r}</span></label>`).join('')}</div><button class="btn sm" type="button" data-act="m-rapport">Enregistrer le rapport</button></div>`;
  if(m.statut==='rapport'||m.statut==='bloquee')h+=`<h3>3. Décider</h3><div class="box"><div class="btns">${m.statut==='rapport'?'<button class="btn sm" type="button" data-act="m-valider">Valider le travail</button>':''}</div><textarea id="m-corr" rows="2" placeholder="${m.statut==='bloquee'?'Ce qui débloque la situation…':'Ce qu’il faut corriger…'}" aria-label="Correction"></textarea><button class="btn sm ghost" type="button" data-act="m-corriger">${m.statut==='bloquee'?'Débloquer et renvoyer':'Demander une correction'}</button></div>`;
  if(['validee','refusee'].includes(m.statut))h+=`<p class="callout">Mission ${m.statut==='validee'?'validée':'annulée'}.</p>`;
  else h+=`<button class="lnk" type="button" data-act="m-annuler">Annuler cette mission</button>`;
  h+=`<h3>Échanges</h3><ul class="thread">${m.messages.map(x=>`<li class="msg t-${x.type}"><div class="mh"><b>${esc(x.de==='moi'?(x.qui||monNom()):agentNom(x.de)||x.de)}</b>${x.type!=='a'?' · '+({instruction:'instruction',reponse:'réponse',question:'question',rapport:'rapport'}[x.type]):''}${x.resultat?' '+chipQ(x.resultat):''} · ${fAt(x.date)}</div><p>${esc(x.texte)}</p></li>`).join('')}</ul>
  <form id="mm-form" class="box"><div class="two"><div class="frow"><label for="mm-de">De</label><select id="mm-de"><option value="moi">${esc(monNom())}</option>${a?`<option value="${esc(a.id)}">${esc(a.nom)}</option>`:''}</select></div><div class="frow"><label for="mm-type">Type</label><select id="mm-type"><option value="instruction">Instruction</option><option value="reponse">Réponse</option><option value="question">Question</option></select></div></div><textarea id="mm-txt" rows="2" placeholder="Message…" aria-label="Message" style="min-height:4.5rem"></textarea><div><button class="btn sm" type="submit">Ajouter le message</button></div></form><p class="hint">Mission créée le ${fAt(m.cree)} (${m.mode==='auto'?'attribution automatique':'attribution manuelle'}) · fichier missions/${esc(m.id)}.json</p></div>`;
  return h;
}

/* ================= formulaires ================= */
function formJeu(j,nouveau){
  j=j||{};
  return `${nouveau?'<p class="hint m0">Seul le nom est obligatoire. La demande arrive dans « Nouvelle demande ».</p>':''}<div class="frow"><label for="f-nom">Nom du jeu</label><input id="f-nom" value="${esc(j.nom||'')}" maxlength="120" autocomplete="off"></div>
  <div class="frow"><label for="f-desc">Pitch : l’idée en quelques phrases</label><textarea id="f-desc" rows="3">${esc(j.description||'')}</textarea></div>
  <div class="two"><div class="frow"><label for="f-dem">Demandé par</label><input id="f-dem" list="l-pers" value="${esc(j.demandeur!=null?j.demandeur:monNom())}" autocomplete="off"></div><div class="frow"><label for="f-genre">Genre</label><input id="f-genre" list="l-genres" value="${esc(j.genre||'')}" autocomplete="off"></div>
  <div class="frow"><label for="f-plat">Plateforme</label><select id="f-plat">${optsTxt(PLATS,j.plateforme||'','Pas encore choisie')}</select></div><div class="frow"><label for="f-pri">Priorité</label><select id="f-pri">${optsDe(PRI,j.priorite||'normale')}</select></div>
  <div class="frow"><label for="f-ech">Date souhaitée</label><input id="f-ech" type="date" value="${esc(j.echeance||'')}"></div><div class="frow"><label for="f-depot">Dépôt GitHub du jeu (optionnel)</label><input id="f-depot" value="${esc(j.depot||'')}" placeholder="${esc(ghOwnerGuess()||'Shogunric')}/nom-du-jeu" autocomplete="off" spellcheck="false"></div></div>
  <fieldset><legend class="small" style="font-weight:500">Couleur</legend><div class="seg">${Object.keys(COUL).map(k=>`<label><input type="radio" name="f-coul" value="${k}"${(j.couleur||'sauge')===k?' checked':''}><span><span class="dot" style="--c:${COUL[k]}"></span>${NCOUL[k]}</span></label>`).join('')}</div></fieldset>
  ${nouveau?'':`<div class="frow"><label for="f-sec">Sections (une par ligne, ex. Gameplay, Graphismes, Son)</label><textarea id="f-sec" rows="3" style="min-height:5rem">${esc(A(j.sections).join('\n'))}</textarea></div>`}`;
}
function lireJeu(){
  const nom=val('f-nom');if(!nom)return 'Indiquez le nom du jeu.';
  let dep=val('f-depot').replace(/^https?:\/\/github\.com\//i,'').replace(/\.git$/,'').replace(/\/+$/,'');
  if(dep&&!/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/.test(dep))return 'Dépôt GitHub : écrivez « propriétaire/nom-du-dépôt », par exemple Shogunric/DriftLAND.';
  const o={nom,description:val('f-desc'),demandeur:val('f-dem'),genre:val('f-genre'),plateforme:val('f-plat'),priorite:val('f-pri'),echeance:val('f-ech'),depot:dep,couleur:radio('f-coul')||'sauge'};
  if(document.getElementById('f-sec'))o.sections=val('f-sec').split('\n').map(s=>s.trim()).filter(Boolean);
  return o;
}
function nouveauJeu(etape){
  modal('Nouvelle demande de jeu',formJeu(null,true),()=>{const o=lireJeu();if(typeof o==='string')return o;const {j,crees}=creerJeu({...o,etape:etape||'demande'});rendre();toast('Demande ajoutée'+(crees.length?' · '+pl(crees.length,'tâche','tâches'):''),()=>{crees.forEach(id=>retirer('taches',id));retirer('jeux',j.id);rendre()})},'Envoyer la demande');
}
function modifierJeu(j){
  modal('Modifier « '+j.nom+' »',formJeu(j,false),()=>{const o=lireJeu();if(typeof o==='string')return o;const av=clone(j);Object.assign(j,o);noter(j,'Fiche du jeu modifiée');marquer('jeux',j.id);delete ghCache[av.depot];rendre(true);toast('Jeu modifié',()=>{restaurer('jeux',av);rendre(true)})});
  $('#mfoot').insertAdjacentHTML('afterbegin','<button class="btn ghost danger" type="button" data-act="jeu-del" style="margin-right:auto">Supprimer le jeu</button>');
}
function nouvelleTache(pre){
  pre=pre||{};const js=jeuxTries();if(!js.length){nouveauJeu();return}
  const jid=pre.jeu||FT.jeu||VID||js[0].id;
  modal('Nouvelle tâche',`<div class="frow"><label for="n-titre">Titre</label><input id="n-titre" maxlength="200" autocomplete="off"></div><div class="two"><div class="frow"><label for="n-jeu">Jeu</label><select id="n-jeu">${optsDe(js,jid)}</select></div><div class="frow"><label for="n-etape">Étape</label><select id="n-etape">${optsDe(ET,pre.etape||'backlog')}</select></div><div class="frow"><label for="n-comp">Compétence</label><select id="n-comp">${optsTxt(COMPS,'','Non précisée')}</select></div><div class="frow"><label for="n-pri">Priorité</label><select id="n-pri">${optsDe(PRI,'normale')}</select></div><div class="frow"><label for="n-sec">Section</label><input id="n-sec" autocomplete="off" list="l-sections"></div><div class="frow"><label for="n-ech">Échéance</label><input id="n-ech" type="date"></div></div><div class="frow"><label for="n-desc">Description</label><textarea id="n-desc" rows="3"></textarea></div>`,
  ()=>{const titre=val('n-titre');if(!titre)return 'Indiquez le titre de la tâche.';const t=creerTache({titre,jeu:val('n-jeu'),etape:val('n-etape'),competence:val('n-comp'),priorite:val('n-pri'),section:val('n-sec'),echeance:val('n-ech'),description:val('n-desc')});rendre();toast('Tâche ajoutée',()=>{retirer('taches',t.id);rendre()})},'Ajouter');
  const j=DB.jeux.get(jid);setDl('l-sections',j?j.sections:[]);
}
function formAgent(a){
  const js=jeuxTries(),tous=a.perimetre.jeux.includes('*');
  return `<div class="two"><div class="frow"><label for="a-nom">Nom</label><input id="a-nom" value="${esc(a.nom)}" maxlength="60" autocomplete="off"></div><div class="frow"><label for="a-type">Type</label><select id="a-type">${optsDe(TYPES,a.type)}</select></div></div>
  <div class="frow"><label for="a-role">Rôle</label><input id="a-role" list="l-roles" value="${esc(a.role)}" autocomplete="off"></div>
  <fieldset><legend class="small" style="font-weight:700">Compétences</legend><div class="checks">${COMPS.map(c=>`<label class="chk"><input type="checkbox" name="a-comp" value="${esc(c)}"${a.competences.includes(c)?' checked':''}>${esc(c)}</label>`).join('')}</div></fieldset>
  <label class="chk"><input type="checkbox" id="a-dispo"${a.disponible?' checked':''}>Disponible pour de nouvelles missions</label>
  <div class="two"><div class="frow"><label for="a-quota">Quota épuisé jusqu’au</label><input id="a-quota" type="date" value="${esc(a.quotaJusqua)}"></div><div class="frow"><label for="a-qnote">Note sur le quota</label><input id="a-qnote" value="${esc(a.quotaNote)}" placeholder="Ex. : limite hebdomadaire atteinte" autocomplete="off"></div></div>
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
    const id=a.id||uid(),av0=a.id?clone(a):null;
    const tous=$('#a-tous').checked,jeux=tous?['*']:$$('#mbody input[name=a-jeu]:checked').map(x=>x.value);
    const o=nAgent({...a,id,nom,type:val('a-type'),role:val('a-role'),competences:$$('#mbody input[name=a-comp]:checked').map(x=>x.value),disponible:$('#a-dispo').checked,quotaJusqua:val('a-quota'),quotaNote:val('a-qnote'),perimetre:{jeux,actions:$$('#mbody input[name=a-act]:checked').map(x=>x.value),dossiers:val('a-dos').split('\n')},consignes:val('a-cons'),cree:a.cree||Date.now(),fil:a.fil},id);
    noter(o,nouveau?'Agent créé':'Réglages de l’agent modifiés');DB.agents.set(id,o);marquer('agents',id);
    const gdAv=DB.studio.gameDirector;if($('#a-gd').checked&&gdAv!==id){DB.studio.gameDirector=id;marquer('studio')}else if(!$('#a-gd').checked&&gdAv===id){DB.studio.gameDirector='';marquer('studio')}
    rendre();toast(nouveau?'Agent ajouté':'Agent modifié',()=>{if(av0)restaurer('agents',av0);else retirer('agents',id);if(DB.studio.gameDirector!==gdAv){DB.studio.gameDirector=gdAv;marquer('studio')}rendre()});
  },nouveau?'Ajouter':'Enregistrer');
  if(!nouveau)$('#mfoot').insertAdjacentHTML('afterbegin',`<button class="btn ghost danger" type="button" data-act="agent-del" data-id="${esc(a.id)}" style="margin-right:auto">Supprimer</button>`);
}
function agentsProposes(){
  const P=[
    {nom:'Game Director',type:'claude',role:'Game Director',competences:['Coordination','Game design','Tests','Écriture'],perimetre:{jeux:['*'],actions:['lire','gdd'],dossiers:[]},consignes:'Tu coordonnes la production : tu découpes les demandes en tâches claires, tu vérifies les rapports des autres agents par rapport au cahier des charges et aux décisions validées, et tu signales les risques. Tu ne modifies pas le code.'},
    {nom:'Claude',type:'claude',role:'Développeur',competences:['Code','Interface','Tests','Écriture'],perimetre:{jeux:['*'],actions:['lire','ecrire','branche','pr'],dossiers:[]},consignes:'Travaille toujours dans la branche de la mission, fais des commits petits et bien nommés, et ouvre une pull request à la fin. Ne fusionne jamais toi-même.'},
    {nom:'Codex',type:'codex',role:'Développeur',competences:['Code','Tests'],perimetre:{jeux:['*'],actions:['lire','ecrire','branche','pr'],dossiers:[]},consignes:'Travaille toujours dans la branche de la mission, ajoute des tests quand c’est possible, et ouvre une pull request à la fin. Ne fusionne jamais toi-même.'},
    {nom:'ChatGPT',type:'chatgpt',role:'Concepteur',competences:['Game design','Écriture','Graphismes 3D'],perimetre:{jeux:['*'],actions:['lire','gdd'],dossiers:[]},consignes:'Tu proposes des idées de game design, des textes et des descriptions de graphismes. Tu ne modifies pas le code.'}
  ];
  const ids=[];for(const p of P){const id=uid();const a=nAgent({...p,id,cree:Date.now()},id);noter(a,'Agent créé');DB.agents.set(id,a);marquer('agents',id);ids.push(id)}
  if(!DB.studio.gameDirector){DB.studio.gameDirector=ids[0];marquer('studio')}
  rendre();toast('4 agents créés',()=>{ids.forEach(id=>retirer('agents',id));if(DB.studio.gameDirector===ids[0]){DB.studio.gameDirector='';marquer('studio')}rendre()});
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

/* ================= GitHub d'un jeu ================= */
async function chargerGitHub(force){
  const j=DB.jeux.get(VID);if(!j||!j.depot)return;const z=$('#gh-zone');if(!z)return;
  if(CFG.local||!TOKEN){z.innerHTML='<p class="mu">Reliez d’abord GitHub (Réglages) pour lire les branches, commits et pull requests.</p>';return}
  const c=ghCache[j.depot];
  if(!force&&c&&Date.now()-c.at<120000){z.innerHTML=c.html;return}
  const base='/repos/'+j.depot.split('/').map(encodeURIComponent).join('/');let html;
  try{
    const [b,cm,pr]=await Promise.all([api(base+'/branches?per_page=50'),api(base+'/commits?per_page=10'),api(base+'/pulls?state=open&per_page=20')]);
    if(b.status===404||cm.status===404)html=`<p class="callout warn">GitHub ne trouve pas ${esc(j.depot)} avec votre clé. Vérifiez le nom, puis sur GitHub ajoutez ce dépôt à la clé (Settings → Developer settings → Personal access tokens → votre clé → Repository access), avec les droits « Contents » et « Pull requests » en lecture.</p>`;
    else if(b.status===401)html=`<p class="callout warn">${MSG.auth}</p>`;
    else{
      const br=A(b.j),co=A(cm.j),pu=pr.status===200?A(pr.j):null,url='https://github.com/'+j.depot;
      const mis=new Set([...DB.missions.values()].filter(m=>m.jeu===j.id).map(m=>m.branche));
      html=`<div class="grid2"><div><h3 style="margin-bottom:.4rem">Pull requests ouvertes</h3>${pu===null?'<p class="mu small">La clé n’a pas le droit de lire les pull requests (« Pull requests : Read-only »).</p>':pu.length?`<div class="rows">${pu.map(p=>`<a class="rowi" style="color:inherit;text-decoration:none" href="${url}/pull/${N(p.number)}" target="_blank" rel="noopener"><div class="tl"><b>#${N(p.number)} ${esc(S(p.title))}</b><small>${esc(S(p.head&&p.head.ref))} → ${esc(S(p.base&&p.base.ref))} · ${esc(S(p.user&&p.user.login))}</small></div></a>`).join('')}</div>`:'<p class="empty">Aucune pull request ouverte.</p>'}
      <h3 style="margin:1rem 0 .4rem">Branches (${br.length})</h3><div class="tags" style="display:flex;flex-wrap:wrap;gap:.35rem">${br.map(x=>`<a class="chip${mis.has(S(x.name))?'':' pl'}" style="text-decoration:none" href="${url}/tree/${encodeURIComponent(S(x.name))}" target="_blank" rel="noopener">${esc(S(x.name))}</a>`).join('')||'<span class="mu">Aucune</span>'}</div><p class="hint">En couleur : les branches des missions.</p></div>
      <div><h3 style="margin-bottom:.4rem">Derniers commits</h3>${co.length?`<div class="rows">${co.map(x=>{const cmt=x.commit||{};return `<a class="rowi" style="color:inherit;text-decoration:none" href="${url}/commit/${esc(S(x.sha))}" target="_blank" rel="noopener"><div class="tl"><b>${esc(S(cmt.message).split('\n')[0])}</b><small>${esc(S(cmt.author&&cmt.author.name))} · ${fAt(Date.parse(cmt.author&&cmt.author.date)||0)} · ${esc(S(x.sha).slice(0,7))}</small></div></a>`}).join('')}</div>`:'<p class="empty">Aucun commit.</p>'}</div></div>`;
    }
  }catch(e){html=`<p class="callout warn">${esc(MSG[e.code]||MSG.http)}</p>`}
  ghCache[j.depot]={at:Date.now(),html};const z2=$('#gh-zone');if(z2&&VID===j.id)z2.innerHTML=html;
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
  const [k,id]=code.split(':');
  if(k==='t'&&DB.taches.has(id))ouvrirTiroir('t',id);
  else if(k==='m'&&DB.missions.has(id))ouvrirTiroir('m',id);
  else if(k==='j'&&DB.jeux.has(id)){fermerTiroir();location.hash='jeu-'+id}
  else if(k==='a'&&DB.agents.has(id))editerAgent(DB.agents.get(id),false);
}
document.addEventListener('click',async e=>{
  const t=e.target;
  if(t===$('#modal')){fermerModal();return}
  if(t===$('#more')){$('#more').hidden=true;return}
  const go=t.closest('[data-go]');if(go&&!justeGlisse){location.hash=go.dataset.go;return}
  const ac=t.closest('[data-act]');
  if(ac){await action(ac.dataset.act,ac,e);return}
  const on=t.closest('[data-onglet]');if(on){ONGLET=on.dataset.onglet;PREF.onglet=ONGLET;sauverPref();rendre(true);return}
  const fm=t.closest('[data-fm]');if(fm){FM=fm.dataset.fm;rendre(true);return}
  const op=t.closest('[data-open]');if(op&&!justeGlisse){ouvrir(op.dataset.open);return}
  if(justeGlisse)return;
  const card=t.closest('.board .card');if(card){const k=card.closest('.board').dataset.kind;if(k==='jeux')location.hash='jeu-'+card.dataset.id;else ouvrirTiroir('t',card.dataset.id)}
});
async function action(a,el,e){
  const j=DB.jeux.get(VID);
  const tir=TIR&&(TIR.type==='t'?DB.taches.get(TIR.id):DB.missions.get(TIR.id));
  switch(a){
    case 'm-close':fermerModal();break;
    case 'm-ok':modalOk();break;
    case 'tir-close':fermerTiroir();break;
    case 'plus':$('#more').hidden=false;break;
    case 'lock':verrouiller();break;
    case 'sync':if(CFG&&!CFG.local)sync(true);else toast('Reliez d’abord GitHub dans Réglages.');break;
    case 'nouveau':modal('Nouveau',`<div class="btns" style="display:grid;gap:.6rem"><button class="btn wide" type="button" data-act="jeu-new">Nouvelle demande de jeu</button><button class="btn wide ghost" type="button" data-act="tache-new">Nouvelle tâche</button><button class="btn wide ghost" type="button" data-act="agent-new">Nouvel agent</button></div>`);break;
    case 'jeu-new':fermerModal();nouveauJeu();break;
    case 'jeu-edit':if(j)modifierJeu(j);break;
    case 'jeu-del':if(j){fermerModal();const av0=clone(j),ts=tachesDe(j.id).map(clone),ms=[...DB.missions.values()].filter(m=>m.jeu===j.id).map(clone);ts.forEach(t=>retirer('taches',t.id));ms.forEach(m=>retirer('missions',m.id));retirer('jeux',j.id);location.hash='jeux';toast('« '+av0.nom+' » supprimé avec '+pl(ts.length,'tâche','tâches'),()=>{restaurer('jeux',av0);ts.forEach(t=>restaurer('taches',t));ms.forEach(m=>restaurer('missions',m));rendre(true)})}break;
    case 'tache-new':fermerModal();nouvelleTache();break;
    case 'agent-new':fermerModal();editerAgent(null,true);break;
    case 'agents-def':agentsProposes();break;
    case 'agent-del':{const ag=DB.agents.get(el.dataset.id);if(!ag)break;fermerModal();const av0=clone(ag),gd=DB.studio.gameDirector===ag.id;retirer('agents',ag.id);if(gd){DB.studio.gameDirector='';marquer('studio')}rendre();toast('Agent supprimé',()=>{restaurer('agents',av0);if(gd){DB.studio.gameDirector=av0.id;marquer('studio')}rendre()});break}
    case 'auto-tout':attributionAuto([...DB.taches.values()].filter(t=>t.etape==='backlog'&&(!FT.jeu||t.jeu===FT.jeu)));break;
    case 'auto-jeu':if(j)attributionAuto(tachesDe(j.id).filter(t=>t.etape==='backlog'));break;
    case 'dec-del':if(j){const av0=clone(j);j.decisions=j.decisions.filter(d=>d.id!==el.dataset.id);noter(j,'Décision retirée');marquer('jeux',j.id);rendre(true);toast('Décision retirée',()=>{restaurer('jeux',av0);rendre(true)})}break;
    case 'jalon-new':if(j)editerJalon(j);break;
    case 'jalon-edit':if(j)editerJalon(j,byId(j.jalons,el.dataset.id));break;
    case 'jalon-del':if(j){fermerModal();const av0=clone(j);j.jalons=j.jalons.filter(x=>x.id!==el.dataset.id);j.jalons.forEach(x=>{if(x.depend===el.dataset.id)x.depend=''});marquer('jeux',j.id);rendre(true);toast('Jalon supprimé',()=>{restaurer('jeux',av0);rendre(true)})}break;
    case 'build-new':if(j)editerBuild(j);break;
    case 'build-edit':if(j)editerBuild(j,byId(j.builds,el.dataset.id));break;
    case 'build-del':if(j){fermerModal();const av0=clone(j);j.builds=j.builds.filter(x=>x.id!==el.dataset.id);marquer('jeux',j.id);rendre(true);toast('Build supprimée',()=>{restaurer('jeux',av0);rendre(true)})}break;
    case 'gh-refresh':chargerGitHub(true);break;
    case 't-del':if(tir){const av0=clone(tir);fermerTiroir();retirer('taches',av0.id);rendre();toast('Tâche supprimée',()=>{restaurer('taches',av0);rendre()})}break;
    case 'st-del':if(tir){const sid=el.closest('li').dataset.sid;tir.sousTaches=tir.sousTaches.filter(s=>s.id!==sid);marquer('taches',tir.id);majTiroir(true);rendre()}break;
    case 't-confier':if(tir){const r=attribuer(tir,val('t-agent'),'manuel');if(typeof r==='string')toast(r)}break;
    case 't-auto':if(tir){const ag=choisirAgent(tir);if(!ag)toast('Aucun agent disponible et autorisé pour ce jeu.');else attribuer(tir,ag.id,'auto')}break;
    case 't-qsave':if(tir){const r=$('#drawer input[name=t-q]:checked');if(!r){toast('Choisissez PASS, FAIL ou BLOCKED.');break}const av0=clone(tir);tir.qualite={resultat:r.value,note:val('t-qnote'),date:Date.now()};
      if(r.value==='PASS'&&tir.etape==='audit')tir.etape='validation';if(r.value==='FAIL'&&['audit','validation'].includes(tir.etape))tir.etape='production';
      noter(tir,'Contrôle qualité : '+r.value+(tir.qualite.note?' — '+tir.qualite.note:''));marquer('taches',tir.id);rendre();majTiroir(true);toast('Test enregistré : '+r.value,()=>{restaurer('taches',av0);rendre();majTiroir(true)})}break;
    case 't-valider':if(tir)changerEtapeTache(tir,'termine');break;
    case 'm-del':if(tir){const av0=clone(tir),t=DB.taches.get(av0.tache),avT=t?clone(t):null;fermerTiroir();retirer('missions',av0.id);if(t&&t.mission===av0.id){t.mission='';marquer('taches',t.id)}rendre();toast('Mission supprimée',()=>{restaurer('missions',av0);if(avT)restaurer('taches',avT);rendre()})}break;
    case 'm-copier':if(tir){const txt=consignes(tir);try{await navigator.clipboard.writeText(txt);toast('Consignes copiées : collez-les dans '+(DB.agents.get(tir.agent)?nomDe(TYPES,DB.agents.get(tir.agent).type):'l’agent')+'.')}catch(x){const d=$('#drawer details');if(d){d.open=true;const r=document.createRange();r.selectNodeContents($('#m-cons'));const s=getSelection();s.removeAllRanges();s.addRange(r)}toast('Copie automatique refusée : le texte est sélectionné, copiez-le.')}}break;
    case 'm-envoyee':if(tir)statutMission(tir,'en_cours','Consignes envoyées à '+agentNom(tir.agent),null);break;
    case 'm-rapport':if(tir){const txt=val('r-txt');if(!txt){toast('Collez d’abord le rapport de l’agent.');break}let res=($('#drawer input[name=r-res]:checked')||{}).value;if(!res){const mm=/R[ÉE]SULTAT\s*:\s*(PASS|FAIL|BLOCKED)/i.exec(txt);res=mm&&mm[1].toUpperCase()}if(!res){toast('Choisissez le résultat : PASS, FAIL ou BLOCKED.');break}rapport(tir,txt,res)}break;
    case 'm-valider':if(tir)statutMission(tir,'validee','Travail validé',['audit','validation','production','backlog'].includes((DB.taches.get(tir.tache)||{}).etape)?'termine':null);break;
    case 'm-corriger':if(tir){const txt=val('m-corr');if(!txt){toast('Écrivez ce qu’il faut corriger.');break}statutMission(tir,'en_cours',txt,'production')}break;
    case 'm-annuler':if(tir)statutMission(tir,'refusee','Mission annulée',null);break;
    case 'relier':ecranGitHub(true);break;
    case 'cle':changerCle();break;
    case 'appareil':ajouterAppareil();break;
    case 'mdp':changerMdp();break;
    case 'oublier':modal('Oublier cet appareil ?','<p>La clé GitHub et la copie locale des données seront effacées de cet appareil. Vos données restent dans le dépôt GitHub : vous pourrez les retrouver en ajoutant cet appareil à nouveau.</p>'+(META.dirty.size||META.del.size?'<p class="callout warn">Attention : des modifications n’ont pas encore été envoyées sur GitHub. Elles seront perdues.</p>':''),()=>{lsDel(LS_CFG);lsDel(LS_DATA);location.hash='';location.reload()},'Oublier cet appareil',true);break;
    case 'export':{const o={app:'demandes-jeux',version:APPV,date:new Date().toISOString(),studio:DB.studio};COLS.forEach(c=>o[c]=[...DB[c].values()]);const b=new Blob([JSON.stringify(o,null,2)],{type:'application/json'});const u=URL.createObjectURL(b);const l=document.createElement('a');l.href=u;l.download='demandes-jeux-sauvegarde-'+today()+'.json';document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);break}
    case 'cl-edit':editerChecklists();break;
    case 'g-creer':creerMdp();break;
    case 'g-connecter':connecter();break;
    case 'g-local':CFG.local=true;sauverCfg();ouvrirApp();break;
    case 'g-ouvrir':deverrouiller();break;
    case 'g-oubli':modal('Mot de passe oublié',`<p>Le mot de passe ne peut pas être récupéré. Mais vos données sont en sécurité dans votre dépôt GitHub.</p><p>Vous pouvez réinitialiser cet appareil : choisir un nouveau mot de passe, puis recoller une clé GitHub (ou rescanner un QR code depuis un autre appareil).</p>`,()=>{lsDel(LS_CFG);CFG=null;ecranBienvenue()},'Réinitialiser cet appareil',true);break;
    case 'g-rejoindre':rejoindre();break;
    case 'g-annuler-rej':history.replaceState(null,'',location.pathname);demarrage();break;
  }
}
document.addEventListener('submit',e=>{
  e.preventDefault();const f=e.target;
  if(f.classList.contains('qadd')){
    const inp=$('input',f),t=inp.value.trim();if(!t)return;const b=f.closest('.board'),kind=b.dataset.kind,c=f.dataset.col;
    if(kind==='jeux'){const {j,crees}=creerJeu({nom:t,etape:c,demandeur:monNom()});inp.value='';rendre(true);toast('Jeu ajouté'+(crees.length?' · '+pl(crees.length,'tâche','tâches'):''),()=>{crees.forEach(id=>retirer('taches',id));retirer('jeux',j.id);rendre(true)})}
    else if(b.dataset.jeu){const tk=creerTache({titre:t,jeu:b.dataset.jeu,etape:c});inp.value='';rendre(true);toast('Tâche ajoutée',()=>{retirer('taches',tk.id);rendre(true)})}
    else nouvelleTache({etape:c});
    const ni=$(`.board form.qadd[data-col="${c}"] input`);if(ni&&kind!=='taches'||ni&&b.dataset.jeu)ni.focus();
    return;
  }
  const tir=TIR&&(TIR.type==='t'?DB.taches.get(TIR.id):DB.missions.get(TIR.id));
  if(f.id==='st-form'&&tir){const t=val('st-in');if(!t)return;tir.sousTaches.push({id:uid(),t,ok:false});marquer('taches',tir.id);majTiroir(true);rendre();$('#st-in').focus()}
  else if(f.id==='com-form'&&tir){const t=val('com-in');if(!t)return;noter(tir,t,'c');marquer('taches',tir.id);majTiroir(true);rendre()}
  else if(f.id==='mm-form'&&tir){const t=val('mm-txt');if(!t)return;msgMission(tir,val('mm-type'),t,val('mm-de'));marquer('missions',tir.id);majTiroir(true);rendre()}
  else if(f.id==='dec-form'){const j=DB.jeux.get(VID),t=val('dec-in');if(!j||!t)return;j.decisions.push({id:uid(),texte:t,date:today(),par:monNom()});noter(j,'Décision validée : '+t);marquer('jeux',j.id);rendre(true);$('#dec-in')&&$('#dec-in').focus()}
});
document.addEventListener('input',e=>{
  const t=e.target,tir=TIR&&(TIR.type==='t'?DB.taches.get(TIR.id):DB.missions.get(TIR.id));
  if(t.id==='j-gdd'){const j=DB.jeux.get(VID);if(j){j.gdd=t.value;planifier('jeux',j.id)}return}
  if(t.id==='ft-q'){clearTimeout(t._t);t._t=setTimeout(()=>{FT.q=t.value;rendre(true);const q=$('#ft-q');if(q){q.focus();q.setSelectionRange(q.value.length,q.value.length)}},250);return}
  if(t.id==='fh-q'){clearTimeout(t._t);t._t=setTimeout(()=>{FH.q=t.value;rendre(true);const q=$('#fh-q');if(q){q.focus();q.setSelectionRange(q.value.length,q.value.length)}},250);return}
  if(t.id==='r-nom'){PREF.nom=t.value.trim();sauverPref();return}
  if(!tir)return;
  if(TIR.type==='t'&&t.dataset.f&&['titre','section','description'].includes(t.dataset.f)){tir[t.dataset.f]=t.value;planifier('taches',tir.id);if(t.classList.contains('ttl')){t.style.height='auto';t.style.height=t.scrollHeight+'px'}}
  else if(TIR.type==='t'&&t.classList.contains('st')){const s=byId(tir.sousTaches,t.closest('li').dataset.sid);if(s){s.t=t.value;planifier('taches',tir.id)}}
  else if(TIR.type==='m'&&t.dataset.mf&&['branche','pr','instructions'].includes(t.dataset.mf)){tir[t.dataset.mf]=t.value.trim();planifier('missions',tir.id)}
  else if(t.id==='r-txt'){const mm=/R[ÉE]SULTAT\s*:\s*(PASS|FAIL|BLOCKED)/i.exec(t.value);if(mm){const r=$(`#drawer input[name=r-res][value=${mm[1].toUpperCase()}]`);if(r)r.checked=true}}
});
document.addEventListener('change',e=>{
  const t=e.target,tir=TIR&&(TIR.type==='t'?DB.taches.get(TIR.id):DB.missions.get(TIR.id));
  if(t.id==='j-etape'){const j=DB.jeux.get(VID);if(j)changerEtapeJeu(j,t.value);return}
  if(t.name==='gddv'){GDDV=t.value;rendre(true);return}
  if(t.id==='f-section'){FT.section=t.value;rendre(true);return}
  if(['ft-jeu','ft-agent','ft-pri'].includes(t.id)){FT[t.id.slice(3)]=t.value;rendre(true);return}
  if(['fh-jeu','fh-type'].includes(t.id)){FH[t.id.slice(3)]=t.value;rendre(true);return}
  if(t.name==='r-theme'&&window.UI){UI.set({theme:t.value});return}
  if(t.name==='r-size'&&window.UI){UI.set({size:t.value});return}
  if(t.id==='r-gd'){DB.studio.gameDirector=t.value;marquer('studio');rendre(true);return}
  if(t.id==='r-auto'){DB.studio.autoTaches=t.checked;marquer('studio');return}
  if(t.id==='n-jeu'){const j=DB.jeux.get(t.value);setDl('l-sections',j?j.sections:[]);return}
  if(!tir)return;
  if(TIR.type==='t'){
    if(t.type==='checkbox'&&t.closest('.subs')){const s=byId(tir.sousTaches,t.closest('li').dataset.sid);if(s){s.ok=t.checked;t.closest('li').classList.toggle('ok',s.ok);marquer('taches',tir.id);rendre()}return}
    const f=t.dataset.f;if(!f)return;
    if(f==='etape'){changerEtapeTache(tir,t.value);return}
    if(['jeu','priorite','competence','echeance'].includes(f)){const v=f==='echeance'&&!okd(t.value)?'':t.value;if(tir[f]===v)return;tir[f]=v;noter(tir,{jeu:'Déplacée vers le jeu « '+((DB.jeux.get(v)||{}).nom||'')+' »',priorite:'Priorité : '+nomDe(PRI,v),competence:'Compétence : '+(v||'non précisée'),echeance:v?'Échéance : '+fD(v):'Échéance retirée'}[f]);marquer('taches',tir.id);rendre();majTiroir(true);return}
    if(['titre','section','description'].includes(f)){viderPlans();rendre()}
  }else{
    if(t.dataset.mf==='agent'){const a=DB.agents.get(t.value);if(!a)return;if(!autorise(a,tir.jeu)){toast('Ce jeu n’est pas dans le périmètre de '+a.nom+'.');t.value=tir.agent;return}const av0=clone(tir);tir.agent=a.id;msgMission(tir,'a','Mission confiée à '+a.nom);const tk=DB.taches.get(tir.tache);if(tk){tk.responsable=a.id;marquer('taches',tk.id)}marquer('missions',tir.id);rendre();majTiroir(true);toast('Mission confiée à '+a.nom,()=>{restaurer('missions',av0);rendre();majTiroir(true)})}
    else if(t.dataset.mf){viderPlans();rendre()}
  }
});
document.addEventListener('focusout',()=>{setTimeout(()=>{if(enAttente){const ae=document.activeElement;if(!(ae&&page().contains(ae)&&ae.matches('input:not([type=checkbox]):not([type=radio]),textarea,select')))rendre(true)}},0)});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){if(!$('#modal').hidden){fermerModal();return}if(!$('#more').hidden){$('#more').hidden=true;return}if(TIR){fermerTiroir();return}}
  if(e.key==='Enter'&&!$('#modal').hidden&&e.target.matches('#mbody input:not([type=checkbox]):not([type=radio])')){e.preventDefault();modalOk();return}
  if(e.key==='Enter'&&e.target.matches('#gcard input')){e.preventDefault();const b=$('#gcard .btn[data-act^="g-"]');if(b)b.click();return}
  if(e.key==='Enter'&&e.target.matches('.subs .st')){e.preventDefault();const s=$('#st-in');if(s)s.focus();return}
  if(e.key==='Enter'&&e.target.matches('.ttl')){e.preventDefault();e.target.blur();return}
  if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-open]:not(button),[data-act]:not(button),.card')){e.preventDefault();e.target.click();return}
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
  ecranGitHub(false);
}
function guideCle(owner){
  const tok='https://github.com/settings/personal-access-tokens/new?name=Demandes+de+jeux&description=Appli+Demandes+de+jeux&expires_in=366&contents=write&pull_requests=read'+(owner?'&target_name='+encodeURIComponent(owner):'');
  const rep='https://github.com/new?name=studio-pilotage&visibility=private&description=Donn%C3%A9es+de+Demandes+de+jeux';
  return `<details><summary><b>Comment créer la clé GitHub ?</b></summary><ol class="steps" style="margin-top:.8rem"><li>Si ce n’est pas déjà fait, créez le dépôt privé : <a href="${rep}" target="_blank" rel="noopener">ouvrir GitHub : nouveau dépôt</a> (nom <b>studio-pilotage</b>, <b>Private</b>).</li><li><a href="${tok}" target="_blank" rel="noopener">Ouvrir GitHub : nouvelle clé</a>. Le nom, la durée (1 an) et les droits sont déjà remplis.</li><li>Dans <b>Repository access</b>, choisissez <b>Only select repositories</b>, puis cochez <b>studio-pilotage</b>. Ajoutez aussi les dépôts de vos jeux pour voir leurs branches, commits et pull requests.</li><li>Vérifiez dans <b>Permissions</b> : <b>Contents : Read and write</b> et <b>Pull requests : Read-only</b>.</li><li>Touchez <b>Generate token</b> et copiez la clé (elle commence par <b>github_pat_</b>, elle ne s’affiche qu’une fois). Collez-la ci-dessous.</li></ol></details>`;
}
function ecranGitHub(depuisApp){
  const o=CFG.owner||ghOwnerGuess();
  const html=LOGO+`<h1 class="gtitle">Relier GitHub</h1>${depuisApp?'':'<div class="steps-dots" aria-hidden="true"><i class="on"></i><i class="on"></i></div><p class="m0"><b>Étape 2 sur 2 :</b> indiquez où ranger les données.</p>'}<p class="hint m0">Les jeux, tâches, missions et rapports seront rangés dans votre dépôt privé, en fichiers que les agents pourront lire. Vous les retrouverez sur votre téléphone.</p>
  <div class="two"><div class="frow"><label for="g-owner">Votre nom GitHub</label><input id="g-owner" value="${esc(o)}" autocomplete="off" spellcheck="false"></div><div class="frow"><label for="g-repo">Dépôt des données</label><input id="g-repo" value="${esc(CFG.repo||'studio-pilotage')}" autocomplete="off" spellcheck="false"></div></div>
  <div class="frow"><label for="g-tok">Clé d’accès GitHub</label><input id="g-tok" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…"></div>${guideCle(o)}<p class="err" id="g-err"></p><button class="btn wide" type="button" data-act="g-connecter">Relier GitHub</button>${depuisApp?'<button class="btn wide line" type="button" data-act="g-local">Annuler</button>':'<button class="btn wide line" type="button" data-act="g-local">Plus tard : utiliser seulement sur cet appareil</button>'}`;
  gate(html);
}
async function connecter(){
  const owner=val('g-owner'),repo=val('g-repo'),tok=val('g-tok');
  if(!/^[A-Za-z0-9-]{1,39}$/.test(owner))return gerr('Nom GitHub invalide (lettres, chiffres et tirets).');
  if(!/^[A-Za-z0-9._-]{1,100}$/.test(repo))return gerr('Nom de dépôt invalide.');
  if(tok.length<20)return gerr('Collez la clé créée sur GitHub (elle commence par github_pat_).');
  busy(true,'Vérification auprès de GitHub…');
  let r;try{r=await api('/repos/'+encodeURIComponent(owner)+'/'+encodeURIComponent(repo),null,tok)}catch(e){busy(false);return gerr(MSG.net)}
  busy(false);
  if(r.status===401)return gerr('GitHub refuse cette clé : vérifiez que vous l’avez copiée en entier.');
  if(r.status===404)return gerr('Dépôt introuvable : vérifiez le nom, et que la clé a bien accès à ce dépôt (Repository access).');
  if(r.status!==200)return gerr(MSG.http);
  if(r.j&&r.j.private===false)return gerr(MSG.public);
  const autre=CFG.owner&&(CFG.owner!==owner||CFG.repo!==repo);
  CFG.owner=owner;CFG.repo=repo;CFG.branch=S(r.j&&r.j.default_branch)||'main';CFG.tok=await chiffrer(KEY,tok);CFG.local=false;sauverCfg();TOKEN=tok;
  if(autre){META.sha={};META.del.clear()}
  for(const c of COLS)for(const id of DB[c].keys())if(!META.sha[pathOf(c,id)]){META.dirty.add(pathOf(c,id))}
  persisterNow();ouvrirApp();sync(true);
}
function ecranVerrou(){
  gate(LOGO+`<h1 class="gtitle">Bon retour</h1><div class="frow"><label for="g-pw">Mot de passe</label><input id="g-pw" type="password" autocomplete="current-password"></div><p class="err" id="g-err"></p><button class="btn wide" type="button" data-act="g-ouvrir">Ouvrir</button><button class="lnk" type="button" data-act="g-oubli">Mot de passe oublié ?</button>`);
}
async function deverrouiller(){
  const pw=$('#g-pw').value;if(!pw)return gerr('Tapez votre mot de passe.');
  busy(true,'Ouverture…');
  try{const k=await kdf(pw,CFG.salt,CFG.iter||ITER);if(await dechiffrer(k,CFG.chk)!=='dj-ok')throw 0;KEY=k;TOKEN=CFG.tok?await dechiffrer(k,CFG.tok):''}catch(e){busy(false);KEY=null;return gerr('Mot de passe incorrect.')}
  ouvrirApp();sync();
}
function verrouiller(){viderPlans();persisterNow();KEY=null;TOKEN='';$('#more').hidden=true;fermerModal();ecranVerrou()}
async function changerCle(){
  modal('Changer la clé GitHub',`<p class="m0">Dépôt : <b>${esc(CFG.owner+'/'+CFG.repo)}</b></p><div class="frow"><label for="k-tok">Nouvelle clé d’accès</label><input id="k-tok" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…"></div>${guideCle(CFG.owner)}`,async()=>{
    const tok=val('k-tok');if(tok.length<20)return 'Collez la clé créée sur GitHub.';
    let r;try{r=await api(R(),null,tok)}catch(e){return MSG.net}
    if(r.status===401)return 'GitHub refuse cette clé.';if(r.status===404)return 'Cette clé n’a pas accès au dépôt '+CFG.owner+'/'+CFG.repo+'.';if(r.status!==200)return MSG.http;
    TOKEN=tok;CFG.tok=await chiffrer(KEY,tok);sauverCfg();sync(true);toast('Clé enregistrée');
  });
}
async function changerMdp(){
  modal('Changer le mot de passe',`<div class="frow"><label for="p-old">Mot de passe actuel</label><input id="p-old" type="password" autocomplete="current-password"></div><div class="frow"><label for="p-new">Nouveau mot de passe (8 caractères minimum)</label><input id="p-new" type="password" autocomplete="new-password"></div><div class="frow"><label for="p-new2">Le nouveau, une deuxième fois</label><input id="p-new2" type="password" autocomplete="new-password"></div>`,async()=>{
    const o=$('#p-old').value,a=$('#p-new').value,b=$('#p-new2').value;
    try{const k=await kdf(o,CFG.salt,CFG.iter||ITER);if(await dechiffrer(k,CFG.chk)!=='dj-ok')throw 0}catch(e){return 'Mot de passe actuel incorrect.'}
    if(a.length<8)return 'Le nouveau mot de passe doit faire au moins 8 caractères.';if(a!==b)return 'Les deux nouveaux mots de passe ne sont pas identiques.';
    const salt=u8b64(rand(16)),k=await kdf(a,salt,ITER);
    CFG.salt=salt;CFG.iter=ITER;CFG.chk=await chiffrer(k,'dj-ok');CFG.tok=TOKEN?await chiffrer(k,TOKEN):null;KEY=k;sauverCfg();toast('Mot de passe changé. Les QR codes créés avant ne marchent plus.');
  });
}
function qrSvg(text){try{const q=qrcode(0,'M');q.addData(text);q.make();return q.createSvgTag({cellSize:5,margin:2,scalable:true})}catch(e){return '<p class="err">QR code indisponible : utilisez le lien.</p>'}}
function ajouterAppareil(){
  const info={o:CFG.owner,r:CFG.repo,b:CFG.branch||'',s:CFG.salt,i:CFG.iter||ITER,t:CFG.tok};
  const lien=location.origin+location.pathname+'#rejoindre='+b64url(btoa(JSON.stringify(info)));
  modal('Ajouter un appareil',`<ol class="steps"><li>Sur l’autre appareil (votre téléphone), ouvrez l’appareil photo et visez ce QR code.</li><li>Touchez le lien qui apparaît : l’appli s’ouvre.</li><li>Tapez <b>le même mot de passe</b> qu’ici. C’est tout.</li></ol><div class="qr">${qrSvg(lien)}</div><p class="callout warn small">Ne montrez jamais ce QR code : avec lui et votre mot de passe, on peut ouvrir vos données. Sur l’autre appareil, ne continuez que si le dépôt affiché est bien <b>${esc(CFG.owner+'/'+CFG.repo)}</b>.</p><details><summary class="small">Pas d’appareil photo ? Copier le lien</summary><p class="secret small" style="font-weight:400;letter-spacing:0;text-align:left">${esc(lien)}</p></details>`);
}
function ecranRejoindre(info){
  gate(LOGO+`<h1 class="gtitle">Ajouter cet appareil</h1><p class="m0">Cet appareil va se relier au dépôt :</p><p class="secret">${esc(info.o+'/'+info.r)}</p><p class="hint m0">Ne continuez que si c’est bien votre dépôt et que le QR code vient de votre propre appareil.</p>${CFG?'<p class="callout warn small">Cet appareil était déjà configuré : il sera relié à ce dépôt à la place, avec le mot de passe de l’autre appareil.</p>':''}<div class="frow"><label for="g-pw">Mot de passe (le même que sur l’autre appareil)</label><input id="g-pw" type="password" autocomplete="current-password"></div><p class="err" id="g-err"></p><button class="btn wide" type="button" data-act="g-rejoindre">Ajouter cet appareil</button><button class="btn wide line" type="button" data-act="g-annuler-rej">Annuler</button>`);
}
let REJ=null;
async function rejoindre(){
  const pw=$('#g-pw').value;if(!pw)return gerr('Tapez le mot de passe.');busy(true,'Ouverture…');
  try{const k=await kdf(pw,REJ.s,REJ.i||ITER);const tok=await dechiffrer(k,REJ.t);
    const autre=CFG&&(CFG.owner!==REJ.o||CFG.repo!==REJ.r);
    CFG={v:1,salt:REJ.s,iter:REJ.i||ITER,chk:await chiffrer(k,'dj-ok'),tok:REJ.t,local:false,owner:REJ.o,repo:REJ.r,branch:REJ.b||''};sauverCfg();KEY=k;TOKEN=tok;
    if(autre){lsDel(LS_DATA);chargerData()}
  }catch(e){busy(false);return gerr('Mot de passe incorrect.')}
  history.replaceState(null,'',location.pathname);REJ=null;ouvrirApp();sync(true);
}
let intervalle=null,cache=0;
function ouvrirApp(){
  $('#gate').hidden=true;$('#app').hidden=false;
  if(!location.hash||location.hash.startsWith('#rejoindre='))history.replaceState(null,'',location.pathname+'#accueil');
  VUE='';route();
  if(!intervalle)intervalle=setInterval(()=>{if(KEY&&!document.hidden)sync()},60000);
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){cache=Date.now();viderPlans();persisterNow();return}
  if(KEY&&cache&&Date.now()-cache>15*60000&&CFG&&CFG.chk){verrouiller();return}
  if(KEY)sync();
});
window.addEventListener('online',()=>{if(KEY)sync()});
window.addEventListener('pagehide',()=>{viderPlans();persisterNow()});
function demarrage(){
  chargerCfg();chargerData();
  const h=location.hash;
  if(h.startsWith('#rejoindre=')){try{REJ=JSON.parse(atob(unb64url(h.slice(11))));if(!REJ||!REJ.o||!REJ.r||!REJ.s||!REJ.t)throw 0;ecranRejoindre(REJ);return}catch(e){history.replaceState(null,'',location.pathname)}}
  if(!CFG||!CFG.chk){ecranBienvenue();return}
  ecranVerrou();
}
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
demarrage();
}
