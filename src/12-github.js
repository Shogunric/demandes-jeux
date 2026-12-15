/* ================= GitHub d'un jeu ================= */
async function chargerGitHub(force){
  const j=vivant('jeux',VID);if(!j||!j.depot)return;const z=$('#gh-zone');if(!z)return;
  if(CFG.local||!TOKEN){z.innerHTML='<p class="mu">Reliez d’abord GitHub (Réglages) pour lire les branches, commits et pull requests.</p>';return}
  const c=ghCache[j.depot];
  if(!force&&c&&Date.now()-c.at<120000){z.innerHTML=c.html;return}
  const base='/repos/'+j.depot.split('/').map(encodeURIComponent).join('/');let html;
  try{
    const [info,b,cm,pr]=await Promise.all([api(base),api(base+'/branches?per_page=100'),api(base+'/commits?per_page=10'),api(base+'/pulls?state=open&per_page=30')]);
    if(b.status===404||cm.status===404)html=`<p class="callout warn">GitHub ne trouve pas ${esc(j.depot)} avec votre clé. Vérifiez le nom, puis sur GitHub ajoutez ce dépôt à la clé (Settings → Developer settings → Personal access tokens → votre clé → Repository access), avec les droits « Contents » et « Pull requests » en lecture.</p>`;
    else if(b.status===401)html=`<p class="callout warn">${MSG.auth}</p>`;
    else{
      const br=A(b.j),co=A(cm.j),pu=pr.status===200?A(pr.j):null,url='https://github.com/'+j.depot,princ=S(info.j&&info.j.default_branch)||'main',bp=br.find(x=>S(x.name)===princ);
      const mis=new Set(vivants('missions').filter(m=>m.jeu===j.id).map(m=>m.branche));
      html=(bp?(bp.protected?`<p class="callout small m0">✓ La branche principale <b>${esc(princ)}</b> est protégée : personne ne peut y écrire sans passer par une pull request (selon vos règles GitHub).</p>`:`<p class="callout warn small m0">${ICO2.alerte} La branche principale <b>${esc(princ)}</b> n’est pas protégée : un agent pourrait y écrire directement. <a href="${url}/settings/branches" target="_blank" rel="noopener">La protéger sur GitHub</a> (règle « Require a pull request before merging »).</p>`):'')+
      `<div class="grid2" style="margin-top:1rem"><div><h3 style="margin-bottom:.4rem">Pull requests ouvertes</h3>${pu===null?'<p class="mu small">La clé n’a pas le droit de lire les pull requests (« Pull requests : Read-only »).</p>':pu.length?`<div class="rows">${pu.map(p=>`<a class="rowi" style="color:inherit;text-decoration:none" href="${url}/pull/${N(p.number)}" target="_blank" rel="noopener"><div class="tl"><b>#${N(p.number)} ${esc(S(p.title))}</b><small>${esc(S(p.head&&p.head.ref))} → ${esc(S(p.base&&p.base.ref))} · ${esc(S(p.user&&p.user.login))}</small></div></a>`).join('')}</div>`:'<p class="empty">Aucune pull request ouverte.</p>'}
      <h3 style="margin:1rem 0 .4rem">Branches (${br.length})</h3><div class="tags" style="display:flex;flex-wrap:wrap;gap:.35rem">${br.map(x=>`<a class="chip${mis.has(S(x.name))?'':' pl'}" style="text-decoration:none" href="${url}/tree/${encodeURIComponent(S(x.name))}" target="_blank" rel="noopener">${x.protected?ICO2.verrou+' ':''}${esc(S(x.name))}</a>`).join('')||'<span class="mu">Aucune</span>'}</div><p class="hint">En couleur : les branches des missions.</p></div>
      <div><h3 style="margin-bottom:.4rem">Derniers commits</h3>${co.length?`<div class="rows">${co.map(x=>{const cmt=x.commit||{};return `<a class="rowi" style="color:inherit;text-decoration:none" href="${url}/commit/${esc(S(x.sha))}" target="_blank" rel="noopener"><div class="tl"><b>${esc(S(cmt.message).split('\n')[0])}</b><small>${esc(S(cmt.author&&cmt.author.name))} · ${fAt(Date.parse(cmt.author&&cmt.author.date)||0)} · ${esc(S(x.sha).slice(0,7))}</small></div></a>`}).join('')}</div>`:'<p class="empty">Aucun commit.</p>'}</div></div>`;
    }
  }catch(e){html=`<p class="callout warn">${esc(MSG[e.code]||MSG.http)}</p>`}
  ghCache[j.depot]={at:Date.now(),html};const z2=$('#gh-zone');if(z2&&VID===j.id)z2.innerHTML=html;
}
/* contrôle réel d'une pull request : fichiers modifiés dans le périmètre, compte de l'agent, branche */
async function verifierPR(m){
  const x=/^https:\/\/github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)\/pull\/(\d+)/.exec(m.pr);
  if(!x){toast('Le lien de la pull request n’est pas reconnu (https://github.com/propriétaire/dépôt/pull/numéro).');return}
  if(!CFG||CFG.local||!TOKEN){toast('Reliez d’abord GitHub dans Réglages.');return}
  toast('Vérification de la pull request…');
  const base='/repos/'+encodeURIComponent(x[1])+'/'+encodeURIComponent(x[2])+'/pulls/'+x[3];
  let p,f;try{[p,f]=await Promise.all([api(base),api(base+'/files?per_page=100')])}catch(e){toast(MSG[e.code]||MSG.http);return}
  if(p.status!==200){toast(p.status===404?'Pull request introuvable : la clé a-t-elle accès à ce dépôt ?':MSG.http);return}
  const a=DB.agents.get(m.agent),j=DB.jeux.get(m.jeu),fichiers=A(f.j).map(o=>S(o.filename)),dos=a?a.perimetre.dossiers:[],acts=a?a.perimetre.actions:[];
  const hors=dos.length?fichiers.filter(n=>!dos.some(d=>n.startsWith(d.replace(/^\.?\//,'')))):[];
  const pb=[];const tete=S(p.j.head&&p.j.head.ref),baseRef=S(p.j.base&&p.j.base.ref),auteur=S(p.j.user&&p.j.user.login);
  if(hors.length)pb.push(pl(hors.length,'fichier hors des dossiers autorisés','fichiers hors des dossiers autorisés'));
  if(fichiers.length&&a&&!acts.includes('ecrire'))pb.push(a.nom+' n’a pas le droit de modifier le code');
  if(a&&!acts.includes('pr'))pb.push(a.nom+' n’a pas le droit d’ouvrir des pull requests');
  if(a&&a.compteGithub&&auteur.toLowerCase()!==a.compteGithub.toLowerCase())pb.push('auteur @'+auteur+' au lieu de @'+a.compteGithub);
  if(m.branche&&tete!==m.branche)pb.push('branche « '+tete+' » au lieu de « '+m.branche+' »');
  if(j&&j.depot&&(x[1]+'/'+x[2]).toLowerCase()!==j.depot.toLowerCase())pb.push('dépôt '+x[1]+'/'+x[2]+' au lieu de '+j.depot);
  if(p.j.merged&&a&&!acts.includes('fusion'))pb.push('déjà fusionnée alors que '+a.nom+' n’a pas le droit de fusionner');
  const L=lot();L.garder('missions',m);
  m.preuves.verif={date:Date.now(),ok:!pb.length,base:baseRef,tete,auteur,fichiers:fichiers.length,horsPerimetre:hors.slice(0,50),problemes:pb};
  msgMission(m,'a','Contrôle de la pull request : '+(pb.length?pb.join(' ; '):'conforme au périmètre'));marquer('missions',m.id);rendre();majTiroir(true);
  toast(pb.length?'Problèmes détectés : voir les preuves':'Pull request conforme au périmètre',()=>L.annuler());
}
