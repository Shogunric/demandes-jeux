#!/usr/bin/env node
// Tests ciblés sans réseau sur les fonctions réelles de qualification et de recette.
const fs=require('node:fs');const path=require('node:path');
const lire=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const github=lire('src/12-github.js'),metier=lire('src/08-metier.js'),recette=lire('src/08b-studio.js'),log=console.log;

const bloc=(s,start,end)=>s.slice(s.indexOf(start),s.indexOf(end,s.indexOf(start)));
const setup=new Function('prodCourante','DB','S','egalCommit','court','COMP_VOUS','RECETTE_SIMPLE',
  bloc(github,'function classerLivraisonPR','const CHAMPS_FUSION=')+'\n'+
  bloc(metier,'function preuveBloquante(','/* clôture')+'\n'+
  bloc(recette,'const estTestVous=','function enregistrerRecette')+
  '\nreturn {classerLivraisonPR,natureRecette,pointsRecette,recetteValide};');
const SHA='a'.repeat(40),PR='https://github.com/Test/jeu/pull/2';
const t={id:'t',competence:'Game design'},p={id:'p',pr:PR,tentative:1,preuves:{commit:SHA,verif:{statut:'ok',pr:PR,commit:SHA,fichiers:1,attendus:1,natureLivraison:'document'}}};
const db={studio:{recette:['Unity ouvre','Play','Conforme','Non-régression']}};
let prod=p;
const {classerLivraisonPR:classer,natureRecette:nature,pointsRecette:points,recetteValide:valide}=setup(()=>prod,db,v=>v==null?'':String(v),(a,b)=>a===b,x=>x.slice(0,7),'Test en jeu (vous)','Relu');
const v=p.preuves.verif;
let n=0;
const eq=(nom,got,want)=>{if(JSON.stringify(got)!==JSON.stringify(want))throw Error(nom+' : '+JSON.stringify(got)+' != '+JSON.stringify(want));n++;log('PASS - '+nom)};
const docs=[{filename:'Docs/Gameplay-et-mecaniques.md'}];
const style=['Assets/Scripts.meta','Assets/Scripts/DirectionArtistique.meta','Assets/Scripts/DirectionArtistique/ChessConquest.DirectionArtistique.asmdef','Assets/Scripts/DirectionArtistique/ChessConquest.DirectionArtistique.asmdef.meta','Assets/Scripts/DirectionArtistique/Contraste.cs','Assets/Scripts/DirectionArtistique/Contraste.cs.meta','Assets/Scripts/DirectionArtistique/FichesStylePieces.cs','Assets/Scripts/DirectionArtistique/FichesStylePieces.cs.meta','Assets/Scripts/DirectionArtistique/PaletteChessConquest.cs','Assets/Scripts/DirectionArtistique/PaletteChessConquest.cs.meta','Assets/Tests/EditMode/ChessConquest.Tests.EditMode.asmdef','Assets/Tests/EditMode/DirectionArtistiqueTests.cs','Assets/Tests/EditMode/DirectionArtistiqueTests.cs.meta','Docs/DirectionArtistique.md'].map(filename=>({filename}));
eq('PR 2 réelle, documentation',classer(docs,true),'document');
eq('PR 3 réelle, technique',classer(style,true),'technique');
eq('Liste partielle',classer(docs,false),'');
eq('Liste vide',classer([],true),'');
eq('Donnée manquante',classer([{}],true),'');
eq('Renommage depuis une scène',classer([{filename:'Docs/A.md',previous_filename:'Assets/Scenes/A.unity',status:'renamed'}],true),'unity');
eq('Renommage incomplet',classer([{filename:'Docs/A.md',status:'renamed'}],true),'');
for(const f of ['Assets/Scenes/A.unity','Assets/Prefabs/A.prefab','Packages/manifest.json','ProjectSettings/ProjectSettings.asset','Assets/Scripts/Gfx.png','Assets/Scripts/../Docs/A.md','Docs/../Assets/A.md','Assets/Tests/PlayMode/T.cs','Assets/Models/mesh.fbx'])eq('Unity conservé : '+f,classer([...docs,{filename:f}],true),'unity');
const edit={filename:'Assets/Tests/EditMode/ReglesTests.cs'};
eq('Tests seuls avec documentation',classer([...docs,edit],true),'editmode');
eq('Tests avec runtime',classer([...style,edit],true),'technique');
v.natureLivraison='editmode';
eq('Aucune case Play pour les tests seuls',points(t),['J’ai vérifié les résultats des tests EditMode pour cette révision.']);
v.natureLivraison='document';
eq('Document vérifié',points(t),['Relu']);
v.natureLivraison='technique';eq('Technique de conception',nature(t),'technique');eq('Technique : quatre contrôles',points(t).length,4);
eq('Technique : attestation de recette applicable requise',points(t).some(x=>x.includes('fonctionnalité jouable')),true);
t.competence='Code';eq('Code : Unity conservé',nature(t),'unity');t.competence='Game design';
v.natureLivraison='document';t.competence='Test en jeu (vous)';eq('Test humain : Unity conservé',nature(t),'unity');t.competence='Game design';
v.statut='incomplet';eq('Preuve incomplète : pas de dérogation',nature(t),'unity');v.statut='ok';
v.commit='b'.repeat(40);eq('Preuve obsolète',nature(t),'unity');v.commit=SHA;
v.attendus=2;eq('Nombre de fichiers différent',nature(t),'unity');v.attendus=1;
v.natureLivraison='';eq('Ancienne preuve non qualifiée',nature(t),'unity');v.natureLivraison='document';
t.recette={date:1,mission:p.id,tentative:1,commit:SHA,points:points(t)};eq('Recette documentaire valide',valide(t),true);
p.tentative++;eq('Recette invalidée par nouvelle tentative',valide(t),false);p.tentative--;
v.natureLivraison='unity';eq('Recette documentaire ne couvre pas une livraison Unity',valide(t),false);
prod=null;eq('Résultat sans PR',points(t),['Relu']);
db.studio.recette=[];eq('Préférence existante de liste vide',points(t),[]);
log(n+'/'+n+' contrôles réussis');

async function testMigration(){
  const PR='https://github.com/Test/jeu/pull/2',SHA='a'.repeat(40);
  const p={id:'p',pr:PR,tentative:1,preuves:{commit:SHA,verif:{statut:'ok',pr:PR,commit:SHA,fichiers:1,attendus:1,natureLivraison:''}}};
  const t={id:'t',titre:'Gameplay',competence:'Game design',etape:'validation'};
  const db={studio:{recette:['Unity ouvre','Play','Conforme','Non-régression']}};
  let appels=0,dialogue=null,validation=0;
  let coches=[],terminees=0;
  const document={
    querySelector:s=>document.querySelectorAll(s)[0]||null,
    querySelectorAll:s=>{
      if(s!=='#mbody input[name=rc-p]:checked')throw Error('Sélecteur inattendu '+s);
      return coches.map(i=>({value:String(i)}));
    }
  };
  const selecteurs=new Function('document',bloc(lire('src/01-outils.js'),'const $=', 'const esc=')+'return {$,$$}')(document);
  const contexte={
    ...selecteurs,pl:n=>String(n),lot:()=>({garder(){}}),val:()=> ' Essai ',
    monNom:()=> 'Test',noter(){},marquer(){},rendre(){},majTiroir(){},
    changerEtapeTache:(c,e)=>{if(c!==t||e!=='termine')throw Error('Transition incorrecte');terminees++;return true},
    DB:db,S:v=>v==null?'':String(v),egalCommit:(a,b)=>a===b,court:x=>x.slice(0,7),
    COMP_VOUS:'Test en jeu (vous)',RECETTE_SIMPLE:'Relu',prodCourante:()=>p,vivant:()=>t,
    auditValide:()=>true,clotureBloquee:()=>'',esc:x=>x,modal:(titre,html,cb)=>{dialogue={titre,cb,html}},
    verifierPR:async()=>{appels++;p.preuves.verif.natureLivraison='document';return p.preuves.verif},
    toast:()=>{},validerTache:()=>{validation++;return true}
  };
  const valider=new Function(...Object.keys(contexte),bloc(metier,'function preuveBloquante(','/* clôture')+'\n'+bloc(recette,'const estTestVous=','/* ---------- cahier')+'\nreturn validerAvecRecette;')(...Object.values(contexte));
  valider(t);await Promise.resolve();await Promise.resolve();
  if(appels!==1||dialogue?.titre!=='Validation documentaire'||validation!==0)throw Error('Qualification automatique de l’ancienne preuve incorrecte');
  log('PASS - Ancienne preuve requalifiée une seule fois sans validation automatique');
  p.tentative++;
  if(!dialogue.cb().includes('changé'))throw Error('Une recette ouverte sur une tentative périmée serait enregistrée');
  log('PASS - Tentative changée pendant la validation : refus');
  p.tentative--;
  p.preuves.verif.natureLivraison='unity';
  t.competence='Code';
  valider(t);
  if(dialogue.html.includes('name="rc-p"')||t.recette||terminees)throw Error('Recette affichée avant disponibilité');
  p.tentative++;
  if(!dialogue.cb().includes('changé'))throw Error('Changement de version ignoré');
  p.tentative--;
  valider(t);
  if(dialogue.cb()!==false||!dialogue.html.includes('name="rc-p"'))throw Error('Recette Unity inaccessible');
  for(coches of [[],[0,2,3]]){
    if(!dialogue.cb().includes('Cochez')||t.recette||terminees)throw Error('Recette incomplète acceptée');
  }
  coches=[0,1,2,3];
  dialogue.cb();
  if(terminees!==1||t.recette.commit!==SHA||t.recette.note!=='Essai'||
      JSON.stringify(t.recette.points)!==JSON.stringify(db.studio.recette))throw Error('Recette complète incorrecte');
  log('PASS - Recette Unity avec 0, 3 et 4 cases cochées');
}

testMigration().catch(e=>{console.error(e);process.exitCode=1});
