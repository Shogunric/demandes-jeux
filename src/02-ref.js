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

