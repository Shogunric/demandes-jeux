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
