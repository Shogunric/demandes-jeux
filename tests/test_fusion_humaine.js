#!/usr/bin/env node
// Tests ciblés sans réseau : le véritable vérificateur de l'application,
// avec un GitHub simulé et une confirmation utilisateur simulée.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const source=fs.readFileSync(path.join(root,'src/12-github.js'),'utf8');
const metier=fs.readFileSync(path.join(root,'src/08-metier.js'),'utf8');
const blocage=metier.slice(metier.indexOf('function preuveBloquante('),metier.indexOf('/* clôture d\'une tâche'));
const SHA='a'.repeat(40), MERGE='b'.repeat(40), autre='c'.repeat(40);
const url='https://github.com/Test/jeu/pull/2';
function fixture(){
  const p={id:'prod',type:'production',jeu:'jeu',tache:'t',agent:'dev',tentative:1,pr:url,branche:'mission/test',preuves:{commit:SHA,commits:[SHA],verif:null},titre:'Livraison'};
  const a={id:'dev',nom:'Agent développeur',compteGithub:'',perimetre:{dossiers:['Docs'],actions:['lire','ecrire','pr']}};
  const t={id:'t'},j={id:'jeu',depot:'Test/jeu'};
  const q={id:'audit',type:'audit',jeu:'jeu',tache:'t',agent:'qa',pr:url,cible:{commit:SHA},preuves:{commit:'',commits:[],verif:null}};
  const DB={missions:new Map([[p.id,p],[q.id,q]]),agents:new Map([[a.id,a]]),taches:new Map([[t.id,t]]),jeux:new Map([[j.id,j]])};
  const pr={merged:true,merged_by:{login:'Responsable'},merged_at:'2026-12-20T14:10:37Z',merge_commit_sha:MERGE,head:{ref:p.branche,sha:SHA},base:{ref:'main'},user:{login:'Auteur'},changed_files:1};
  const f={p,a,t,j,q,DB,pr,files:[{filename:'Docs/Test.md'}],status:200,modal:null,logs:[],calls:0};
  const S=v=>v==null?'':String(v), A=v=>Array.isArray(v)?v:[], N=(v,d=0)=>Number.isFinite(Number(v))?Number(v):d;
  const context={DB,CFG:{local:false},TOKEN_JEUX:'fake',MSG:{http:'Erreur GitHub'},S,A,N,
    X:(o,v)=>Object.assign({},o||{},v),uniq:x=>[...new Set(x)],pl:(n,s,p)=>n+' '+(n===1?s:p),court:x=>S(x).slice(0,7),
    egalCommit:(a,b)=>a===b,esc:x=>S(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),
    monNom:()=> 'Eric',vivant:(k,id)=>DB[k].get(id),vivants:k=>[...DB[k].values()],prodCourante:()=>p,
    api:async u=>{f.calls++;return u.includes('/files?')?{status:f.status,j:f.files}:{status:200,j:f.pr}},
    lot:()=>({garder(){},annuler(){}}),msgMission:(_m,_k,s)=>f.logs.push(s),marquer(){},invaliderAudits(){},perimerAudits(){},rendre(){},majTiroir(){},toast(){},
    modal:(titre,html,cb,label)=>{f.modal={titre,html,cb,label}}};
  vm.createContext(context);
  vm.runInContext(source+'\n'+blocage+'\nthis.verifier=verifierPR;this.bloque=preuveBloquante;',context);
  f.verifier=context.verifier;f.bloque=context.bloque;return f;
}
let count=0;
async function test(n,fn){await fn();count++;console.log('PASS - '+n)}
(async()=>{
  await test('PR ouverte : règles et validation existantes inchangées',async()=>{const f=fixture();f.pr.merged=false;assert.equal((await f.verifier(f.p)).statut,'ok');assert.equal(f.modal,null);assert.equal(f.bloque(f.p),'')});
  await test('PR fusionnée : aucun PASS avant attestation',async()=>{const f=fixture();assert.equal((await f.verifier(f.p)).statut,'probleme');assert.ok(f.modal);assert.match(f.modal.html,/Responsable/);assert.match(f.modal.html,new RegExp(MERGE));assert.ok(f.bloque(f.p));});
  await test('Confirmation : relit GitHub, conserve les SHA et débloque la preuve',async()=>{const f=fixture();await f.verifier(f.p);const calls=f.calls;assert.equal(await f.modal.cb(),undefined);assert.ok(f.calls>calls);let v=f.p.preuves.verif;assert.equal(v.statut,'ok');assert.equal(v.fusionHumaine.confirmePar,'Eric');assert.equal(v.fusionHumaine.shaFusion,MERGE);assert.equal(v.fusionHumaine.commit,SHA);assert.equal(v.fusionHumaine.mission,'prod');assert.equal(v.fusionHumaine.tentative,1);assert.equal(f.bloque(f.p),'');assert.ok(f.logs.some(s=>s.includes('fusion humaine confirmée')));assert.ok(!f.a.perimetre.actions.includes('fusion'));f.modal=null;await f.verifier(f.p);assert.equal(f.modal,null)});
  await test('Annulation : aucune preuve conforme',async()=>{const f=fixture();await f.verifier(f.p);assert.equal(f.p.preuves.verif.fusionHumaine,null);assert.ok(f.bloque(f.p))});
  await test('SHA de fusion modifié pendant le dialogue : confirmation refusée',async()=>{const f=fixture();await f.verifier(f.p);const cb=f.modal.cb;f.pr.merge_commit_sha=autre;assert.match(await cb(),/refusée/);assert.equal(f.p.preuves.verif.statut,'probleme');assert.equal(f.p.preuves.verif.fusionHumaine,null)});
  await test('Nouvelle tentative : ancienne attestation non réutilisée',async()=>{const f=fixture();await f.verifier(f.p);await f.modal.cb();f.modal=null;f.p.tentative=2;assert.equal((await f.verifier(f.p)).statut,'probleme');assert.ok(f.modal)});
  await test('Révision livrée différente : contrôle maintenu',async()=>{const f=fixture();f.pr.head.sha=autre;const v=await f.verifier(f.p);assert.equal(v.statut,'probleme');assert.ok(v.problemes.some(x=>x.includes('commit livré')));assert.equal(f.modal,null)});
  await test('Fichier hors périmètre : aucune attestation proposée',async()=>{const f=fixture();f.files=[{filename:'Assets/Test.cs'}];assert.equal((await f.verifier(f.p)).statut,'probleme');assert.equal(f.modal,null)});
  await test('Liste de fichiers incomplète : refus',async()=>{const f=fixture();f.pr.changed_files=2;assert.equal((await f.verifier(f.p)).statut,'incomplet');assert.equal(f.modal,null)});
  await test('Compte identifié comme agent sans droit de fusion : refus',async()=>{const f=fixture();f.a.compteGithub='Responsable';f.pr.user.login='Responsable';const v=await f.verifier(f.p);assert.equal(v.statut,'probleme');assert.ok(v.problemes.some(x=>x.includes('n’a pas le droit de fusionner')));assert.equal(f.modal,null)});
  await test('Un autre agent identifié sans droit de fusion : refus',async()=>{const f=fixture();f.DB.agents.set('x',{id:'x',nom:'Autre agent',compteGithub:'Responsable',perimetre:{actions:['lire']}});const v=await f.verifier(f.p);assert.equal(v.statut,'probleme');assert.equal(f.modal,null)});
  await test('Métadonnées de fusion manquantes : refus',async()=>{const f=fixture();delete f.pr.merged_by;assert.equal((await f.verifier(f.p)).statut,'incomplet');assert.equal(f.modal,null)});
  await test('Vérification depuis audit : même preuve sur la production et audit',async()=>{const f=fixture();await f.verifier(f.q);assert.ok(f.modal);await f.modal.cb();assert.equal(f.p.preuves.verif.statut,'ok');assert.equal(f.q.preuves.verif.statut,'ok');assert.equal(f.q.preuves.verif.fusionHumaine.mission,'prod')});
  await test('Audit périmé : pas de confirmation',async()=>{const f=fixture();f.q.cible.commit=autre;assert.equal((await f.verifier(f.q)).statut,'probleme');assert.equal(f.modal,null)});
  console.log(count+'/'+count+' contrôles réussis');
})().catch(e=>{console.error(e);process.exitCode=1});
