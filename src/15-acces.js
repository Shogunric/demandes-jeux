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
