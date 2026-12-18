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
