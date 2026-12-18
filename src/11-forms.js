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
