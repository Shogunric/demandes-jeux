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
