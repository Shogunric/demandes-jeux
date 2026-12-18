#!/usr/bin/env python3
# Tests de non-régression de la version 1.4.2 (stabilisation après l'audit indépendant Codex de la 1.4.1).
# R1 clôture avec PR · R2 commit de la preuve · R3 rapports tardifs · R4 commit changé pendant l'audit
# R5 missions sans PR · R7 données et protocole v3 · UI
# Lancement : python3 tests/test_v142.py   (voir tests/LISEZMOI.md) — résultats : tests/resultats-1.4.2.json
import asyncio, json, os, sys, time, traceback

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
from fakegh import FakeGH, CLE_ECRITURE, CLE_LECTURE
from test_v141 import serveur, PREP, LIB, VERSION, PROTO
from playwright.async_api import async_playwright

RES = []
def note(defaut, desc, ok, detail=''): RES.append({'statut': 'PASS' if ok else 'FAIL', 'defaut': defaut, 'test': desc, 'detail': str(detail)[:300]})
def bloque(defaut, desc, raison): RES.append({'statut': 'BLOCKED', 'defaut': defaut, 'test': desc, 'detail': str(raison)[:300]})

LIB2 = LIB + r"""
const pr=n=>'https://github.com/Shogunric/jeu-test/pull/'+n;
const livrer=(t,n,commit)=>{const P=prod(t);D.commande(P,'envoyee');D.rapport(P,'Travail fait '+(n?pr(n)+' ':'')+(commit?'commit '+commit:'')+'\nRÉSULTAT : PASS','PASS');return P};
const passer=t=>{const A=D.auditActif(t);D.rapport(A,'Conforme\nRÉSULTAT : PASS','PASS');return A};
const dernier=m=>(m.messages[m.messages.length-1]||{}).texte||'';
"""
def js(corps): return "(async()=>{" + LIB2 + corps + "})()"
def sha(c): return (c * 40)[:40]
X1, X2, X3, X4, X5, X6, Y6, X7, Y7, X8, X9, Y9, XA = [sha(s) for s in ('a1', 'b2', 'c3', 'd4', 'e5', 'f6', '6f', 'a7', '7a', 'b8', 'c9', '9c', 'da')]

async def main():
    srv, port = serveur(); U = 'http://localhost:%d/index.html?tests' % port
    gh = FakeGH(); erreurs = []
    async with async_playwright() as p:
        nav = await p.chromium.launch()
        ctx = await nav.new_context(viewport={'width': 1400, 'height': 900})
        await ctx.route('https://api.github.com/**', gh.handle)
        pg = await ctx.new_page(); pg.on('pageerror', lambda e: erreurs.append(str(e)))
        ev = pg.evaluate
        await pg.goto(U)
        await pg.fill('#g-pw', 'motdepasse1'); await pg.fill('#g-pw2', 'motdepasse1'); await pg.click('[data-act=g-creer]')
        await pg.wait_for_selector('#g-tokj', timeout=30000)
        await pg.fill('#g-owner', 'Shogunric'); await pg.fill('#g-tok', CLE_ECRITURE); await pg.fill('#g-tokj', CLE_LECTURE); await pg.click('[data-act=g-connecter]')
        await pg.wait_for_selector('#app:not([hidden])', timeout=30000)
        await ev("DJT.synchro()"); T = await ev(PREP)
        note(7, 'Version ' + VERSION + ', protocole v%d (v3 en 1.4.2 ; v4 en 1.5.0, compatible)' % PROTO, await ev("DJT.APPV") == VERSION and await ev("DJT.PROTO_V") == PROTO and ('protocole v%d' % PROTO) in gh.files.get('LISEZMOI-AGENTS.md', b'').decode())

        # ============ R1 : clôture d'une mission qui a une PR sans vérification complète ============
        gh.pr(40, ['Assets/Scripts/A.cs'], sha=X1)
        r = await ev(js(r"""const t=tache('R1 menu'),P=livrer(t,40,'%s');passer(t);const G=D.validations();
          const o={etape:t.etape,valide:D.auditValide(t),motif:D.peutAller(t,'termine'),ok:D.validerTache(t),pstat:P.statut,pret:G.valider.some(x=>x.id===t.id),signal:G.preuves.some(x=>x.id===P.id)};
          const v=await D.verifierPR(P);o.v=v.statut;o.motif2=D.peutAller(t,'termine');o.ok2=D.validerTache(t);o.pstat2=P.statut;o.fin=t.etape;return o""" % X1))
        note(1, 'PR jamais vérifiée : la clôture (validation → terminé) est refusée', r['etape'] == 'validation' and r['valide'] and 'jamais été vérifiée' in r['motif'] and r['ok'] is False and r['pstat'] == 'rapport', r['motif'])
        note(1, 'PR jamais vérifiée : la tâche n’est pas « prête à valider » et la PR est signalée dans « Mes validations »', (not r['pret']) and r['signal'])
        note(1, 'Après une vérification complète et conforme, la clôture fonctionne et la mission est close', r['v'] == 'ok' and r['motif2'] == '' and r['ok2'] is True and r['pstat2'] == 'validee' and r['fin'] == 'termine', r)
        gh.pr(41, ['Assets/ScriptsOld/Hack.cs'], sha=X2); gh.pr(42, ['Assets/Scripts/B.cs'], sha=X3, erreurs={1: 500})
        r = await ev(js(r"""const t=tache('R1 hors périmètre'),P=livrer(t,41,'%s');passer(t);const v=await D.verifierPR(P);
          const t2=tache('R1 incomplète'),P2=livrer(t2,42,'%s');passer(t2);const v2=await D.verifierPR(P2);
          return {v:v.statut,m:D.peutAller(t,'termine'),ok:D.validerTache(t),v2:v2.statut,m2:D.peutAller(t2,'termine'),ok2:D.validerTache(t2),p:P.statut,p2:P2.statut}""" % (X2, X3)))
        note(1, 'Vérification non conforme : clôture refusée, mission non close', r['v'] == 'probleme' and r['m'] != '' and r['ok'] is False and r['p'] == 'rapport', r['m'])
        note(1, 'Vérification incomplète : clôture refusée, mission non close', r['v2'] == 'incomplet' and r['m2'] != '' and r['ok2'] is False and r['p2'] == 'rapport', r['m2'])
        r = await ev(js(r"""const t=tache('R1 deux productions'),P=livrer(t,null,null);passer(t);const avant=D.peutAller(t,'termine');
          const id='vieille-prod-r1';D.DB.missions.set(id,D.nMission({id,type:'production',tache:t.id,jeu:J,agent:DEV,statut:'rapport',resultat:'PASS',pr:pr(40),cree:1},id));t.missions.unshift(id);
          const o={avant,apres:D.peutAller(t,'termine'),ok:D.validerTache(t),vieille:D.DB.missions.get(id).statut};D.DB.missions.delete(id);return o"""))
        note(1, 'Toute mission de production qui serait close avec la tâche doit avoir sa preuve (pas seulement la dernière)', r['avant'] == '' and r['apres'] != '' and r['ok'] is False and r['vieille'] == 'rapport', r['apres'])
        r = await ev(js(r"""const mk=(v)=>D.nMission({id:'x',type:'production',pr:pr(40),preuves:{commit:'%s',verif:v}},'x');
          return {autre:D.preuveBloquante(mk({statut:'ok',ok:true,commit:'%s',pr:pr(41)})),ancien:D.preuveBloquante(mk({statut:'ok',ok:true,commit:'%s'})),ancienOk:D.preuveBloquante(mk({ok:true,commit:'%s'}))}""" % (X1, X1, X1, X1)))
        note(1, 'Une vérification faite pour une autre pull request ne compte pas', 'autre pull request' in r['autre'], r['autre'])
        note(7, 'Compatibilité : une vérification 1.4.1 (sans lien de PR enregistré) ou 1.1.0 (sans statut) reste acceptée si elle est conforme et sur le bon commit', r['ancien'] == '' and r['ancienOk'] == '', r)

        # ============ R2 : la preuve doit porter sur le commit actuel de la production ============
        gh.pr(43, ['Assets/Scripts/C.cs'], sha=X5)
        gh.pr(44, ['Assets/Scripts/D.cs'], sha=X4)
        gh.pr(46, ['Assets/Scripts/F.cs'], sha=XA)
        r = await ev(js(r"""const t=tache('R2 autre commit'),P=livrer(t,43,'%s');const v=await D.verifierPR(P);
          const o={v:v.statut,commit:P.preuves.commit,pb:v.problemes.join(' | ')};
          const t2=tache('R2 abrégé'),P2=livrer(t2,44,'%s');const v2=await D.verifierPR(P2);o.v2=v2.statut;o.b2=D.preuveBloquante(P2);o.c2=P2.preuves.commit;
          const t3=tache('R2 sans commit'),P3=livrer(t3,46,'');const v3=await D.verifierPR(P3);o.v3=v3.statut;o.c3=P3.preuves.commit;o.b3=D.preuveBloquante(P3);
          return o""" % (X4, X4[:12])))
        note(2, 'PR sur un autre commit que celui livré par la production : preuve refusée (non conforme), commit de la production inchangé', r['v'] == 'probleme' and r['commit'] == X4 and 'preuve refusée' in r['pb'], r['pb'][:200])
        note(2, 'Commit abrégé dans le rapport (12 caractères) : reconnu comme le même commit, preuve acceptée', r['v2'] == 'ok' and r['b2'] == '' and r['c2'] == X4[:12], r)
        note(2, 'Production sans commit annoncé : la vérification fixe le commit de la PR, preuve acceptée', r['v3'] == 'ok' and r['c3'] == XA and r['b3'] == '', r)
        gh.pr(45, ['Assets/Scripts/E.cs'], sha=X6)
        r = await ev(js(r"""const t=tache('R2 preuve périmée'),P=livrer(t,45,'%s');const v=await D.verifierPR(P);const b0=D.preuveBloquante(P);
          D.rapport(P,'Encore un commit %s\nRÉSULTAT : PASS','PASS');const b1=D.preuveBloquante(P);passer(t);
          const o={v:v.statut,b0,b1,etape:t.etape,m:D.peutAller(t,'termine'),ok:D.validerTache(t)};
          const Q=D.nMission({id:'q',type:'production',pr:pr(45),preuves:{commit:'%s',verif:{statut:'ok',ok:true,commit:'%s',pr:pr(45)}}},'q');o.orch=D.preuveBloquante(Q);return o""" % (X6, X7, X8, X9)))
        note(2, 'Nouveau commit livré après la vérification : l’ancienne preuve est refusée et la clôture aussi', r['v'] == 'ok' and r['b0'] == '' and 'pas sur le commit actuel' in r['b1'] and r['etape'] == 'validation' and r['m'] != '' and r['ok'] is False, r['b1'])
        note(2, 'Preuve écrite par un tiers (orchestrateur) avec un commit différent : refusée', 'pas sur le commit actuel' in r['orch'], r['orch'])

        # ============ R3 : rapports tardifs d'audits annulés, interrompus ou remplacés ============
        r = await ev(js(r"""const o={};
          {const t=tache('R3 annulé'),P=livrer(t,null,null),A=D.auditActif(t);D.commande(A,'annuler');const e=t.etape,q=JSON.stringify(t.qualite);
           o.a=D.rapport(A,'Finalement OK\nRÉSULTAT : PASS','PASS');o.aEtape=t.etape===e;o.aQ=JSON.stringify(t.qualite)===q;o.aStat=A.statut;o.aMsg=dernier(A).includes('ignoré')}
          {const t=tache('R3 pause'),P=livrer(t,null,null),A=D.auditActif(t);D.commande(A,'envoyee');D.commande(A,'pause');
           o.b=D.rapport(A,'OK\nRÉSULTAT : PASS','PASS');o.bEtape=t.etape;o.bQ=t.qualite.resultat;D.commande(A,'reprendre');o.b2=D.rapport(A,'OK\nRÉSULTAT : PASS','PASS');o.bFin=t.etape}
          {const t=tache('R3 remplacé'),P=livrer(t,null,null),A=D.auditActif(t);const id='audit-r3-b';
           D.DB.missions.set(id,D.nMission({id,type:'audit',tache:t.id,jeu:J,agent:REL,statut:'a_faire',cible:D.cibleDe(P),cree:Date.now()+5000},id));t.missions.push(id);
           o.c=D.rapport(A,'OK\nRÉSULTAT : PASS','PASS');o.cEtape=t.etape;o.cMsg=dernier(A);o.c2=D.rapport(D.DB.missions.get(id),'OK\nRÉSULTAT : PASS','PASS');o.cFin=t.etape;o.cQ=t.qualite.mission===id}
          {const t=tache('R3 exécution interrompue'),P=livrer(t,null,null),A=D.auditActif(t);
           A.verrou={par:GD,run:'run-r3',jusqua:Date.now()+600000};A.statut='en_cours';A.lancement='orchestrateur';A.executions.push({id:'run-r3',run:'run-r3',agent:GD,tentative:A.tentative,debut:Date.now(),fin:0,statut:'en_cours'});
           D.commande(A,'deverrouiller');o.d=D.rapport(A,'OK\nRÉSULTAT : PASS','PASS','run-r3');o.dEtape=t.etape;o.dQ=t.qualite.resultat;o.dStat=A.statut;
           o.d2=D.rapport(A,'Relu à la main\nRÉSULTAT : PASS','PASS');o.dFin=t.etape}
          {const t=tache('R3 déjà rendu'),P=livrer(t,null,null),A=passer(t);o.e=D.rapport(A,'Je change d’avis\nRÉSULTAT : FAIL','FAIL');o.eEtape=t.etape;o.eQ=t.qualite.resultat;o.eP=P.tentative}
          {const t=tache('R3 audit clos après FAIL'),P=livrer(t,null,null),A=D.auditActif(t);D.rapport(A,'Non\nRÉSULTAT : FAIL','FAIL');
           o.f=D.rapport(A,'En fait oui\nRÉSULTAT : PASS','PASS');o.fEtape=t.etape;o.fQ=t.qualite.resultat;o.fP=P.statut+'/'+P.tentative}
          {const t=tache('R3 production annulée'),P=prod(t);D.commande(P,'annuler');const e=t.etape;
           o.g=D.rapport(P,'Fini\nRÉSULTAT : PASS','PASS');o.gEtape=t.etape===e;o.gAudits=D.auditsDe(t).length}
          {const t=tache('R3 anciennes exécutions'),P=prod(t);D.commande(P,'lancer');P.verrou={par:DEV,run:'run-p1',jusqua:Date.now()+600000};P.statut='en_cours';P.executions.push({id:'run-p1',run:'run-p1',agent:DEV,tentative:1,debut:Date.now(),fin:0,statut:'en_cours'});
           D.commande(P,'corriger','Refaire');o.h=D.rapport(P,'Fini\nRÉSULTAT : PASS','PASS','run-p1');o.hMsg=dernier(P);
           P.executions.push({id:'run-old',run:'run-old',agent:DEV,tentative:1,debut:Date.now(),fin:0,statut:'en_cours'});o.h2=D.rapport(P,'Fini\nRÉSULTAT : PASS','PASS','run-old');o.h2Msg=dernier(P);
           o.hEtape=t.etape;o.hStat=P.statut}
          return o"""))
        note(3, 'Audit annulé : son rapport tardif est ignoré (tâche, contrôle qualité et statut inchangés, rapport tracé)', r['a'] is False and r['aEtape'] and r['aQ'] and r['aStat'] == 'refusee' and r['aMsg'], r)
        note(3, 'Audit en pause (exécution interrompue) : rapport ignoré ; après reprise, le rapport est accepté', r['b'] is False and r['bEtape'] == 'audit' and r['bQ'] == '' and r['b2'] is True and r['bFin'] == 'validation', r)
        note(3, 'Audit remplacé par un audit plus récent : son rapport est ignoré, celui du nouvel audit compte', r['c'] is False and r['cEtape'] == 'audit' and 'plus récent' in r['cMsg'] and r['c2'] is True and r['cFin'] == 'validation' and r['cQ'], r['cMsg'][:120])
        note(3, 'Rapport d’une exécution interrompue (run retiré) : ignoré ; un nouveau rapport saisi à la main reste possible', r['d'] is False and r['dEtape'] == 'audit' and r['dQ'] == '' and r['dStat'] == 'prete' and r['d2'] is True and r['dFin'] == 'validation', r)
        note(3, 'Audit qui a déjà rendu PASS : un second rapport (FAIL) ne modifie ni la tâche ni le contrôle qualité', r['e'] is False and r['eEtape'] == 'validation' and r['eQ'] == 'PASS' and r['eP'] == 1, r)
        note(3, 'Audit clos après un FAIL : un rapport PASS tardif est ignoré, la production reste relancée', r['f'] is False and r['fEtape'] == 'production' and r['fQ'] == 'FAIL' and r['fP'] == 'a_faire/2', r)
        note(3, 'Production annulée : son rapport tardif est ignoré (pas d’audit créé)', r['g'] is False and r['gEtape'] and r['gAudits'] == 0, r)
        note(3, 'Rapport d’une exécution d’une ancienne tentative ou interrompue : ignoré', r['h'] is False and 'interrompue' in r['hMsg'] and r['h2'] is False and 'tentative 1' in r['h2Msg'] and r['hStat'] == 'prete', (r['hMsg'][:90], r['h2Msg'][:90]))

        # ============ R4 : commit changé pendant l'audit ============
        gh.pr(50, ['Assets/Scripts/G.cs'], sha=X6)
        r = await ev(js(r"""const t=tache('R4 depuis l’audit'),P=livrer(t,50,'%s');await D.verifierPR(P);const A=D.auditActif(t);window.R4={t:t.id,P:P.id,A:A.id};return {a:A.statut,c:A.cible.commit}""" % X6))
        gh.prs[50]['sha'] = Y6
        r = await ev(js(r"""const t=D.DB.taches.get(R4.t),P=D.DB.missions.get(R4.P),A=D.DB.missions.get(R4.A);const v=await D.verifierPR(A);
          const o={v:v.statut,pb:v.problemes.join(' | '),a:A.statut,pv:P.preuves.verif.statut,pc:P.preuves.commit,q:t.qualite.resultat,m:D.peutAller(t,'validation')};
          o.late=D.rapport(A,'OK\nRÉSULTAT : PASS','PASS');o.etape=t.etape;return o"""))
        note(4, 'Vérification depuis l’audit après un changement de commit : résultat non conforme, audit périmé', r['v'] == 'probleme' and 'pendant l’audit' in r['pb'] and r['a'] == 'obsolete', r['pb'][:200])
        note(4, '… la preuve de la production devient non conforme et la validation est impossible (même avec un rapport tardif)', r['pv'] == 'probleme' and r['pc'] == X6 and r['q'] == '' and r['m'] != '' and r['late'] is False and r['etape'] == 'audit', r)
        gh.pr(51, ['Assets/Scripts/H.cs'], sha=X7)
        r = await ev(js(r"""const t=tache('R4 depuis la production'),P=livrer(t,51,'%s');await D.verifierPR(P);const A=passer(t);window.R4b={t:t.id,P:P.id,A:A.id};return {e:t.etape,ok:D.peutAller(t,'termine')}""" % X7))
        gh.prs[51]['sha'] = Y7
        r2 = await ev(js(r"""const t=D.DB.taches.get(R4b.t),P=D.DB.missions.get(R4b.P),A=D.DB.missions.get(R4b.A);const v=await D.verifierPR(P);
          return {v:v.statut,a:A.statut,e:t.etape,q:t.qualite.resultat,m:D.peutAller(t,'termine'),ok:D.validerTache(t)}"""))
        note(4, 'Audit déjà PASS puis commit changé, vérifié depuis la production : non conforme, audit périmé, retour en Audit, validation refusée', r['e'] == 'validation' and r['ok'] == '' and r2['v'] == 'probleme' and r2['a'] == 'obsolete' and r2['e'] == 'audit' and r2['q'] == '' and r2['m'] != '' and r2['ok'] is False, (r, r2))
        gh.pr(52, ['Assets/Scripts/I.cs'], sha=X8)
        r = await ev(js(r"""const t=tache('R4 sans changement'),P=livrer(t,52,'%s');await D.verifierPR(P);const A=D.auditActif(t);const v=await D.verifierPR(A);
          return {v:v.statut,pb:v.problemes.join(' | '),a:A.statut,pv:P.preuves.verif.statut}""" % X8))
        note(4, 'Sans changement de commit, la vérification depuis l’audit est conforme et l’audit continue (attentes du producteur, pas de l’auditeur)', r['v'] == 'ok' and r['a'] == 'a_faire' and r['pv'] == 'ok' and 'droit' not in r['pb'], r)
        gh.pr(53, ['Assets/Scripts/J.cs'], sha=X9)
        r = await ev(js(r"""const t=tache('R4 incomplet'),P=livrer(t,53,'%s');await D.verifierPR(P);const A=D.auditActif(t);window.R4d={t:t.id,A:A.id};return 1""" % X9))
        gh.prs[53]['sha'] = Y9; gh.prs[53]['erreurs'] = {1: 500}
        r = await ev(js(r"""const t=D.DB.taches.get(R4d.t),A=D.DB.missions.get(R4d.A);const v=await D.verifierPR(A);return {v:v.statut,a:A.statut,m:D.peutAller(t,'validation')}"""))
        note(4, 'Commit changé ET liste de fichiers en erreur : vérification incomplète, audit tout de même périmé', r['v'] == 'incomplet' and r['a'] == 'obsolete' and r['m'] != '', r)

        # ============ R5 : pas de PR imposée aux missions sans modification Git ============
        r = await ev(js(r"""const t=tache('R5 rédaction du GDD',{competence:'Code'}),P=livrer(t,null,null);
          D.rapport(P,'Vision rédigée (réf. document 01a24bbf-50da)\nRÉSULTAT : PASS','PASS');passer(t);
          const o={b:D.preuveBloquante(P),signal:D.validations().preuves.some(x=>x.id===P.id),pret:D.validations().valider.some(x=>x.id===t.id),m:D.peutAller(t,'termine')};
          o.ok=D.validerTache(t);o.p=P.statut;o.e=t.etape;o.pr=P.pr;o.branche=P.branche;return o"""))
        note(5, 'Mission sans pull request (aucune modification Git) : aucune vérification exigée, tâche prête à valider', r['b'] == '' and not r['signal'] and r['pret'] and r['m'] == '' and r['pr'] == '', r)
        note(5, 'Mission sans pull request : la clôture fonctionne (même avec une branche prévue et un texte qui ressemble à un sha)', r['ok'] is True and r['p'] == 'validee' and r['e'] == 'termine' and r['branche'] != '', r)

        # ============ R7 : données existantes et protocole v3 préservés ============
        gh.pr(60, ['Assets/Scripts/K.cs'], sha=XA)
        r = await ev(js(r"""const t=tache('R7 champs inconnus'),P=livrer(t,60,'%s');await D.verifierPR(P);P.preuves.verif.orchSignature='sig-1';P.preuves.orchTrace=[1,2];D.marquer('missions',P.id);
          await D.verifierPR(P);window.R7=P.id;return {s:P.preuves.verif.orchSignature,tr:P.preuves.orchTrace,v:P.preuves.verif.statut}""" % XA))
        await ev("DJT.synchro()")
        mp = gh.get('missions/%s.json' % (await ev("R7")))
        note(7, 'Une nouvelle vérification conserve les champs inconnus de la preuve (localement et dans le dépôt)', r['s'] == 'sig-1' and r['tr'] == [1, 2] and mp['preuves']['verif'].get('orchSignature') == 'sig-1' and mp['preuves'].get('orchTrace') == [1, 2] and mp['preuves']['verif'].get('pr', '').endswith('/pull/60'), r)
        ms = await ev("DJT.MS.map(x=>x.id)")
        note(7, 'Aucun nouveau statut de mission : liste identique au protocole v3', ms == ['a_faire', 'prete', 'en_cours', 'pause', 'rapport', 'bloquee', 'validee', 'refusee', 'obsolete'], ms)
        statuts = {gh.get(k).get('statut') for k in gh.files if k.startswith('missions/')}
        note(7, 'Toutes les missions écrites dans le dépôt ont un statut du protocole v3', statuts <= set(ms), statuts)
        proto = await ev("DJT.PROTOCOLE")
        note(7, 'Le protocole garde les règles de la v3 (vérification des PR, cible des audits)', proto.count('protocole v%d' % PROTO) == 1 and 'preuves.verif' in proto and '`cible`' in proto and 'Nouveautés de la v3' in proto)

        # ============ interface ============
        r = await ev(js(r"""const t=tache('UI pause'),P=prod(t);D.commande(P,'envoyee');D.commande(P,'pause');window.UI1=P.id;
          const t2=tache('UI annulé'),P2=livrer(t2,null,null),A=D.auditActif(t2);D.commande(A,'annuler');window.UI2=A.id;
          const t3=tache('UI jamais vérifiée'),P3=livrer(t3,40,'%s');return 1""" % X1))
        async def tiroir(mid, onglet):
            await ev("location.hash='missions'"); await pg.wait_for_timeout(250)
            await ev("(()=>{const b=document.querySelector('[data-fm=%s]');if(b)b.click()})()" % onglet); await pg.wait_for_timeout(200)
            sel = '[data-open="m:%s"]' % mid
            if not await pg.locator(sel).count(): return None
            await pg.click(sel); await pg.wait_for_timeout(350)
            return await pg.text_content('#drawer')
        txt = await tiroir(await ev("UI1"), 'en_cours')
        if txt is None: bloque('UI', 'Mission en pause : fiche', 'mission introuvable')
        else: note('UI', 'Mission en pause : pas de zone de rapport, une explication à la place', await pg.locator('#drawer #r-txt').count() == 0 and 'Reprenez-la pour enregistrer un rapport' in txt)
        await ev("(()=>{const b=document.querySelector('[data-act=tir-close]');if(b)b.click()})()")
        txt = await tiroir(await ev("UI2"), 'finies')
        if txt is None: bloque('UI', 'Audit annulé : fiche', 'mission introuvable')
        else: note('UI', 'Audit annulé : pas de zone de rapport', await pg.locator('#drawer #r-txt').count() == 0)
        await ev("(()=>{const b=document.querySelector('[data-act=tir-close]');if(b)b.click()})()")
        await ev("location.hash='validations'"); await pg.wait_for_timeout(300)
        txt = await pg.text_content('#page')
        note('UI', '« Mes validations » explique qu’une PR n’a jamais été vérifiée', 'jamais été vérifiée' in txt)
        note('UI', 'Aucune erreur JavaScript', not erreurs, erreurs[:3])
        await nav.close()
    srv.shutdown()

if __name__ == '__main__':
    try: asyncio.run(main())
    except Exception: bloque(0, 'Exécution de la suite', traceback.format_exc()[-400:])
    nb = {k: sum(1 for r in RES if r['statut'] == k) for k in ('PASS', 'FAIL', 'BLOCKED')}
    with open(os.path.join(ICI, 'resultats-1.4.2.json'), 'w', encoding='utf-8') as f:
        json.dump({'version': '1.4.2', 'date': time.strftime('%Y-%m-%d %H:%M'), 'totaux': nb, 'tests': RES}, f, ensure_ascii=False, indent=1)
    for r in RES: print('%-7s R%s  %s%s' % (r['statut'], r['defaut'], r['test'], ('  — ' + r['detail']) if r['statut'] != 'PASS' else ''))
    print('\nTOTAL : %d PASS · %d FAIL · %d BLOCKED' % (nb['PASS'], nb['FAIL'], nb['BLOCKED']))
    sys.exit(0 if nb['FAIL'] == 0 and nb['BLOCKED'] == 0 else 1)
