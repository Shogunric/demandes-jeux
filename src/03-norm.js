/* ================= normalisation (les fichiers peuvent venir des agents) ================= */
const nFil=a=>A(a).filter(o=>o&&typeof o==='object').map(o=>({id:S(o.id)||uid(),date:N(o.date),qui:S(o.qui),texte:S(o.texte),type:o.type==='c'?'c':'a',src:S(o.src),run:S(o.run)})).slice(-400);
const nPri=v=>PRI.some(p=>p.id===v)?v:'normale';
const nQ=q=>{q=q||{};return{resultat:QR.includes(q.resultat)?q.resultat:'',note:S(q.note),date:N(q.date),par:S(q.par),source:q.source==='audit'?'audit':q.source==='manuel'?'manuel':''}};
const uniq=a=>[...new Set(A(a).map(S).filter(Boolean))];
function nModele(m){m=m||{};return{id:S(m.id)||uid(),nom:S(m.nom).slice(0,80)||'Modèle',sections:A(m.sections).map(S).map(s=>s.trim()).filter(Boolean).slice(0,40),
  taches:A(m.taches).filter(x=>x&&typeof x==='object').slice(0,200).map(x=>({s:S(x.s),t:S(x.t).slice(0,200),c:S(x.c),d:A(x.d).map(Number).filter(n=>Number.isInteger(n)&&n>=0)})).filter(x=>x.t)}}
function nStudio(o){
  o=o||{};const cl={};EJ.forEach(e=>{cl[e.id]=Array.isArray(o.checklists&&o.checklists[e.id])?o.checklists[e.id].map(S).map(s=>s.trim()).filter(Boolean).slice(0,30):clone(CL_DEF[e.id])});
  const q={};MOTEURS.forEach(m=>{const x=o.quotas&&o.quotas[m.id]||{};q[m.id]={jusqua:okd(x.jusqua)?x.jusqua:'',note:S(x.note)}});
  return{v:2,checklists:cl,autoTaches:o.autoTaches!==false,autoAudit:o.autoAudit!==false,gameDirector:S(o.gameDirector),modeles:Array.isArray(o.modeles)?o.modeles.map(nModele):[clone(MODELE_DEF)],quotas:q,protocole:N(o.protocole),maj:N(o.maj)};
}
function nJeu(o,id){return{id,nom:S(o.nom).slice(0,120)||'Sans nom',depot:S(o.depot),couleur:COUL[o.couleur]?o.couleur:'sauge',etape:EJ.some(e=>e.id===o.etape)?o.etape:'demande',description:S(o.description),demandeur:S(o.demandeur),plateforme:S(o.plateforme),genre:S(o.genre),priorite:nPri(o.priorite),echeance:okd(o.echeance)?o.echeance:'',gdd:S(o.gdd),modele:S(o.modele),
  decisions:A(o.decisions).filter(Boolean).map(d=>({id:S(d.id)||uid(),texte:S(d.texte),date:okd(d.date)?d.date:'',par:S(d.par)})),
  jalons:A(o.jalons).filter(Boolean).map(j=>({id:S(j.id)||uid(),nom:S(j.nom),date:okd(j.date)?j.date:'',fait:!!j.fait,depend:S(j.depend)})),
  builds:A(o.builds).filter(Boolean).map(b=>({id:S(b.id)||uid(),version:S(b.version),date:okd(b.date)?b.date:'',lien:S(b.lien),resultat:QR.includes(b.resultat)?b.resultat:'',note:S(b.note)})),
  sections:A(o.sections).map(S).map(s=>s.trim()).filter(Boolean).slice(0,40),ordre:N(o.ordre),fil:nFil(o.fil),cree:N(o.cree,Date.now()),maj:N(o.maj),supprime:N(o.supprime)}}
function nTache(o,id){return{id,jeu:S(o.jeu),section:S(o.section),titre:S(o.titre).slice(0,200)||'Sans titre',description:S(o.description),etape:ET.some(e=>e.id===o.etape)?o.etape:'backlog',priorite:nPri(o.priorite),competence:S(o.competence),debut:okd(o.debut)?o.debut:'',echeance:okd(o.echeance)?o.echeance:'',responsable:S(o.responsable),
  dependDe:uniq(o.dependDe).filter(x=>x!==id),attente:S(o.attente),
  sousTaches:A(o.sousTaches).filter(Boolean).map(s=>({id:S(s.id)||uid(),t:S(s.t),ok:!!s.ok})),qualite:nQ(o.qualite),mission:S(o.mission),missions:uniq(o.missions),ordre:N(o.ordre),fil:nFil(o.fil),cree:N(o.cree,Date.now()),maj:N(o.maj),supprime:N(o.supprime)}}
function nAgent(o,id){const p=o.perimetre||{};return{id,nom:S(o.nom).slice(0,60)||'Agent',type:TYPES.some(t=>t.id===o.type)?o.type:'autre',role:S(o.role),competences:A(o.competences).map(S).filter(Boolean),actif:o.actif!==false,disponible:o.disponible!==false,quotaJusqua:okd(o.quotaJusqua)?o.quotaJusqua:'',quotaNote:S(o.quotaNote),compteGithub:S(o.compteGithub).replace(/^@/,''),
  perimetre:{jeux:Array.isArray(p.jeux)?p.jeux.map(S):['*'],dossiers:A(p.dossiers).map(S).map(s=>s.trim()).filter(Boolean),actions:A(p.actions).map(S).filter(a=>ACTIONS.some(x=>x.id===a))},consignes:S(o.consignes),fil:nFil(o.fil),cree:N(o.cree,Date.now()),maj:N(o.maj),supprime:N(o.supprime)}}
function nMission(o,id){
  const v=o.verrou&&typeof o.verrou==='object'&&o.verrou.par?{par:S(o.verrou.par),run:S(o.verrou.run),jusqua:N(o.verrou.jusqua)}:null;
  const pr=o.preuves&&typeof o.preuves==='object'?o.preuves:{},vf=pr.verif&&typeof pr.verif==='object'?pr.verif:null;
  return{id,type:o.type==='audit'?'audit':'production',tache:S(o.tache),jeu:S(o.jeu),agent:S(o.agent),titre:S(o.titre).slice(0,200)||'Mission',instructions:S(o.instructions),statut:MS.some(s=>s.id===o.statut)?o.statut:'a_faire',mode:o.mode==='auto'?'auto':'manuel',priorite:nPri(o.priorite),tentative:Math.max(1,N(o.tentative,1)),
  branche:S(o.branche),pr:S(o.pr),resultat:QR.includes(o.resultat)?o.resultat:'',verrou:v,
  executions:A(o.executions).filter(x=>x&&typeof x==='object').map(x=>({id:S(x.id||x.run)||uid(),run:S(x.run),agent:S(x.agent),debut:N(x.debut),fin:N(x.fin),statut:S(x.statut),note:S(x.note)})).slice(-50),
  preuves:{commits:A(pr.commits).map(S).filter(Boolean).slice(0,50),verif:vf?{date:N(vf.date),ok:!!vf.ok,base:S(vf.base),tete:S(vf.tete),auteur:S(vf.auteur),fichiers:N(vf.fichiers),horsPerimetre:A(vf.horsPerimetre).map(S).slice(0,50),problemes:A(vf.problemes).map(S).slice(0,20)}:null},
  messages:A(o.messages).filter(x=>x&&typeof x==='object').map(x=>({id:S(x.id)||uid(),de:S(x.de)||'moi',qui:S(x.qui),type:['instruction','reponse','rapport','question','a'].includes(x.type)?x.type:'reponse',texte:S(x.texte),date:N(x.date),resultat:QR.includes(x.resultat)?x.resultat:'',run:S(x.run)})).slice(-400),cree:N(o.cree,Date.now()),maj:N(o.maj),supprime:N(o.supprime)};
}
function nAsset(o,id){const t=o.test||{};return{id,nom:S(o.nom).slice(0,120)||'Asset',categorie:CATS.includes(o.categorie)?o.categorie:CATS[0],version:S(o.version),auteur:S(o.auteur),licence:S(o.licence),source:S(o.source),lien:/^https:\/\//.test(S(o.lien))?S(o.lien):'',media:/^medias\/[A-Za-z0-9_-]{1,64}\.(jpg|png)$/.test(S(o.media))?S(o.media):'',
  triangles:Math.max(0,Math.round(N(o.triangles))),lods:S(o.lods),unity:S(o.unity),test:{resultat:QR.includes(t.resultat)?t.resultat:'',note:S(t.note),date:N(t.date)},projets:uniq(o.projets),tags:uniq(o.tags),statut:AST.some(s=>s.id===o.statut)?o.statut:'en_cours',description:S(o.description),tache:S(o.tache),fil:nFil(o.fil),cree:N(o.cree,Date.now()),maj:N(o.maj),supprime:N(o.supprime)}}
function nPc(o){o=o||{};return{date:N(o.date),machine:S(o.machine),outils:A(o.outils).filter(Boolean).map(t=>({nom:S(t.nom),ok:!!t.ok,detail:S(t.detail)})).slice(0,20)}}
const NORM={jeux:nJeu,taches:nTache,agents:nAgent,missions:nMission,assets:nAsset};
const COLS=['jeux','taches','agents','missions','assets'];
const NOMCOL={jeux:'Jeu',taches:'Tâche',agents:'Agent',missions:'Mission',assets:'Asset',studio:'Réglages du studio'};
