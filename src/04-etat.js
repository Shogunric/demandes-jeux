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
