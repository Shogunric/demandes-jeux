#!/usr/bin/env python3
# Tests automatiques de la version 1.4.1 (consolidation après le 2e audit).
# Lancement : python3 tests/test_v141.py   (voir tests/LISEZMOI.md)
# Chaque contrôle donne PASS, FAIL ou BLOCKED (impossible à exécuter). Résultats : tests/resultats-1.4.1.json
import asyncio, json, os, sys, threading, functools, http.server, socketserver, base64, time, traceback

ICI = os.path.dirname(os.path.abspath(__file__)); RACINE = os.path.dirname(ICI)
sys.path.insert(0, ICI)
from fakegh import FakeGH, CLE_ECRITURE, CLE_LECTURE, DONNEES, JEU
from playwright.async_api import async_playwright
VERSION = '1.5.1'   # version attendue de l'appli testée (seul endroit à changer à chaque version)
PROTO = 4           # version attendue du protocole des agents

RES = []
def note(defaut, desc, ok, detail=''):
    RES.append({'statut': 'PASS' if ok else 'FAIL', 'defaut': defaut, 'test': desc, 'detail': str(detail)[:300]})
def bloque(defaut, desc, raison):
    RES.append({'statut': 'BLOCKED', 'defaut': defaut, 'test': desc, 'detail': str(raison)[:300]})

def serveur():
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(H, directory=RACINE)
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), h); srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1]

# --- préparation commune (agents, jeu) exécutée dans la page ---
PREP = r"""(async()=>{const D=DJT;
  D.DB.studio.autoTaches=false;D.DB.studio.autoAudit=true;D.DB.studio.recette=[];D.marquer('studio');  // 1.5.0 : recette désactivée pour les scénarios 1.4.x (testée dans test_v150.py)
  const ag=o=>{const id='ag-'+o.nom.toLowerCase();D.DB.agents.set(id,D.nAgent(o,id));D.marquer('agents',id);return id};
  const GD=ag({nom:'Directeur',type:'claude',competences:['Coordination','Tests'],perimetre:{jeux:['*'],actions:['lire','gdd'],dossiers:[]}});
  const DEV=ag({nom:'Codex',type:'codex',competences:['Code'],compteGithub:'codex-bot',perimetre:{jeux:['*'],actions:['lire','ecrire','branche','pr'],dossiers:['Assets/Scripts']}});
  const REL=ag({nom:'Relecteur',type:'chatgpt',competences:['Tests'],perimetre:{jeux:['*'],actions:['lire'],dossiers:[]}});
  D.DB.studio.gameDirector=GD;D.marquer('studio');
  const {j}=D.creerJeu({nom:'Jeu test',depot:'Shogunric/jeu-test',etape:'dev'});
  window.T_={GD,DEV,REL,J:j.id};await D.synchro();return window.T_})()"""

# petite bibliothèque JS réutilisée par les scénarios
LIB = r"""const D=DJT,{GD,DEV,REL,J}=window.T_;
const tache=(titre,o)=>D.creerTache(Object.assign({jeu:J,titre,competence:'Code'},o||{}));
const prod=(t)=>{const m=D.attribuer(t,DEV,'manuel','production');if(typeof m==='string')throw new Error(m);m.branche='mission/test';return m};
const actifs=t=>D.auditsDe(t).filter(a=>D.ACTIVES.includes(a.statut)&&D.correspond(a,D.prodCourante(t)));
"""
def js(corps): return "(async()=>{" + LIB + corps + "})()"

async def main():
    srv, port = serveur()
    U = 'http://localhost:%d/index.html?tests' % port
    gh = FakeGH(); erreurs_page = []
    async with async_playwright() as p:
        nav = await p.chromium.launch()
        ctx = await nav.new_context(viewport={'width': 1400, 'height': 900})
        await ctx.route('https://api.github.com/**', gh.handle)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: erreurs_page.append('PAGEERR ' + str(e)))
        async def ev(code):
            return await pg.evaluate(code)
        async def ui_err(): return (await pg.text_content('#g-err') or '').strip()

        # ================= mise en route + défaut 8 (écran de connexion) =================
        await pg.goto(U)
        await pg.fill('#g-pw', 'motdepasse1'); await pg.fill('#g-pw2', 'motdepasse1'); await pg.click('[data-act=g-creer]')
        await pg.wait_for_selector('#g-tokj', timeout=30000)
        await pg.fill('#g-owner', 'Shogunric')
        await pg.fill('#g-tok', CLE_ECRITURE); await pg.fill('#g-tokj', CLE_ECRITURE); await pg.click('[data-act=g-connecter]')
        note(8, 'Connexion : la même clé pour l’écriture et la lecture est refusée', 'deux clés différentes' in await ui_err(), await ui_err())
        gh.acces[CLE_LECTURE] = {JEU, DONNEES}
        await pg.fill('#g-tokj', CLE_LECTURE); await pg.click('[data-act=g-connecter]'); await pg.wait_for_timeout(600)
        note(8, 'Connexion : une clé de lecture qui voit aussi le dépôt des données est refusée', 'aussi accès au dépôt des données' in await ui_err(), await ui_err())
        gh.acces[CLE_LECTURE] = {JEU}
        await pg.click('[data-act=g-connecter]')
        await pg.wait_for_selector('#app:not([hidden])', timeout=30000)
        await ev("DJT.synchro()")
        proto = gh.files.get('LISEZMOI-AGENTS.md', b'').decode()
        note(9, 'Protocole v%d écrit dans le dépôt des données' % PROTO, ('protocole v%d' % PROTO) in proto and ('appli ' + VERSION) in proto, proto[:60])
        note(9, 'Numéro de version ' + VERSION, await ev("DJT.APPV") == VERSION)
        T = await ev(PREP)

        # ================= défaut 1 : audit lié à la tentative, à l'exécution et au commit =================
        r = await ev(js(r"""
          const t=tache('D1 menu principal'),P=prod(t);D.commande(P,'envoyee');const run1=P.executions[P.executions.length-1].run;
          D.rapport(P,'Menu fait, commit abc1234def0\nRÉSULTAT : PASS','PASS');
          const A1=D.auditActif(t);const o={run1,cible:A1&&A1.cible,agentA1:A1&&A1.agent,etape0:t.etape};
          D.rapport(A1,'Tout est bon\nRÉSULTAT : PASS','PASS');
          o.etape1=t.etape;o.valide1=D.auditValide(t);o.q=Object.assign({},t.qualite);o.A1id=A1.id;
          D.commande(P,'corriger','Ajouter le son du menu');
          o.A1statut=A1.statut;o.valide2=D.auditValide(t);o.etape2=t.etape;o.qres2=t.qualite.resultat;o.termine2=D.peutAller(t,'termine');o.valider2=D.validerTache(t);
          D.rapport(A1,'Rapport tardif\nRÉSULTAT : PASS','PASS');o.A1statut3=A1.statut;o.etape3=t.etape;
          D.commande(P,'envoyee');const run2=P.executions[P.executions.length-1].run;
          D.rapport(P,'Corrigé https://github.com/Shogunric/jeu-test/pull/7 commit beef5678cafe\nRÉSULTAT : PASS','PASS');
          const A2=D.auditActif(t);o.run2=run2;o.cible2=A2&&A2.cible;o.A2id=A2&&A2.id;
          D.rapport(A2,'OK\nRÉSULTAT : PASS','PASS');o.etape4=t.etape;o.valide4=D.auditValide(t);
          window.D1={t:t.id,P:P.id,A2:A2.id};return o"""))
        c = r['cible'] or {}
        note(1, 'L’audit vise la mission, la tentative, l’exécution et le commit produits', c.get('mission') and c.get('tentative') == 1 and c.get('run') == r['run1'] and c.get('commit') == 'abc1234def0', c)
        note(1, 'L’audit est confié à un autre agent que le producteur', r['agentA1'] == T['GD'])
        note(1, 'Audit PASS de la tentative 1 → contrôle qualité rattaché à l’audit, la tentative, l’exécution et le commit', r['etape1'] == 'validation' and r['valide1'] and r['q'].get('mission') == r['A1id'] and r['q'].get('tentative') == 1 and r['q'].get('commit') == 'abc1234def0' and r['q'].get('run') == r['run1'], r['q'])
        note(1, 'Après une correction, l’ancien audit devient « périmé »', r['A1statut'] == 'obsolete', r['A1statut'])
        note(1, 'Après une correction, l’ancien contrôle qualité est annulé et la tâche ne peut plus être terminée', (not r['valide2']) and r['etape2'] == 'production' and r['qres2'] == '' and r['termine2'] != '' and r['valider2'] is False, r['termine2'])
        note(1, 'Un rapport d’audit tardif sur une tentative périmée ne fait pas avancer la tâche', r['A1statut3'] == 'obsolete' and r['etape3'] == 'production')
        c2 = r['cible2'] or {}
        note(1, 'Le nouvel audit vise la tentative 2, sa nouvelle exécution et son nouveau commit', r['A2id'] != r['A1id'] and c2.get('tentative') == 2 and c2.get('run') == r['run2'] and c2.get('run') != r['run1'] and c2.get('commit') == 'beef5678cafe' and c2.get('pr', '').endswith('/pull/7'), c2)
        gh.pr(7, ['Assets/Scripts/F%03d.cs' % i for i in range(250)], sha='c0ffee0000000000000000000000000000000001')
        r = await ev(js(r"""const t=D.DB.taches.get(D1.t),P=D.DB.missions.get(D1.P),A2=D.DB.missions.get(D1.A2);
          const o={v0:D.auditValide(t)};const v=await D.verifierPR(P);
          o.verif=v&&v.statut;o.commit=P.preuves.commit;o.A2=A2.statut;o.valide=D.auditValide(t);o.etape=t.etape;o.termine0=D.peutAller(t,'termine');
          D.rapport(P,'Nouveau commit poussé : c0ffee0000000000000000000000000000000001\nRÉSULTAT : PASS','PASS');
          const A3=D.auditActif(t);o.cible3=A3&&A3.cible;const v2=await D.verifierPR(P);o.verif2=v2&&v2.statut;
          D.rapport(A3,'OK\nRÉSULTAT : PASS','PASS');o.termine=D.peutAller(t,'termine');o.ok=D.validerTache(t);o.fin=t.etape;return o"""))
        # 1.4.2 (règle 2) : un commit de PR non annoncé par le producteur n'est plus adopté, la preuve est refusée
        note(1, 'Un nouveau commit trouvé sur la pull request (non livré par le producteur) : preuve refusée, audit déjà PASS périmé, validation impossible', r['v0'] and r['verif'] == 'probleme' and r['commit'] == 'beef5678cafe' and r['A2'] == 'obsolete' and not r['valide'] and r['etape'] == 'audit' and r['termine0'] != '', r)
        note(1, 'Après un nouveau rapport du producteur avec ce commit, le nouvel audit vise ce commit et la preuve est acceptée', (r['cible3'] or {}).get('commit', '').startswith('c0ffee') and r['verif2'] == 'ok', r['cible3'])
        note(1, 'Avec un audit valable et une vérification complète, la validation humaine fonctionne', r['termine'] == '' and r['ok'] is True and r['fin'] == 'termine', r['termine'])

        # ================= défaut 2 : un seul audit actif par tentative =================
        r = await ev(js(r"""const t=tache('D2 sauvegarde'),P=prod(t);D.commande(P,'envoyee');D.rapport(P,'commit 12ab34cd56ef\nRÉSULTAT : PASS','PASS');
          const o={n0:actifs(t).length};o.manuel=D.attribuer(t,REL,'manuel','audit');o.auto=D.lancerAudit(t,'manuel');o.n1=actifs(t).length;
          D.attributionAuto([t]);o.n2=actifs(t).length;
          const A=D.auditActif(t);D.rapport(A,'Je ne peux pas compiler\nRÉSULTAT : BLOCKED','BLOCKED');o.bloque=D.attribuer(t,REL,'manuel','audit');o.n3=actifs(t).length;
          D.commande(A,'annuler','auditeur bloqué');const B=D.attribuer(t,REL,'manuel','audit');o.apres=typeof B==='string'?B:B.agent;o.n4=actifs(t).length;
          D.rapport(B,'OK\nRÉSULTAT : PASS','PASS');o.deja=D.attribuer(t,GD,'manuel','audit');o.n5=D.auditsDe(t).filter(a=>D.ACTIVES.includes(a.statut)&&!(a.statut==='rapport'&&a.resultat==='PASS')).length;
          window.D2={P:P.id};return o"""))
        note(2, 'Un audit est créé automatiquement après le rapport PASS (un seul)', r['n0'] == 1, r['n0'])
        note(2, 'Un deuxième audit à la main est refusé tant qu’un audit est actif', isinstance(r['manuel'], str) and 'un seul audit actif' in r['manuel'] and isinstance(r['auto'], str) and r['n1'] == 1, r['manuel'])
        note(2, 'L’attribution automatique ne crée pas de deuxième audit', r['n2'] == 1)
        note(2, 'Un audit BLOCKED reste l’audit actif : pas de deuxième audit en parallèle', isinstance(r['bloque'], str) and r['n3'] == 1, r['bloque'])
        note(2, 'Après annulation de l’audit bloqué, un nouvel audit peut être confié (toujours un seul actif)', r['apres'] == T['REL'] and r['n4'] == 1, r['apres'])
        note(2, 'Une tentative qui a déjà un audit PASS valable refuse un nouvel audit', isinstance(r['deja'], str) and 'déjà un audit PASS' in r['deja'] and r['n5'] == 0, r['deja'])
        # interface : pas de bouton « Demander un audit » quand un audit est actif
        r = await ev(js(r"""const t=tache('D2 interface'),P=prod(t);D.commande(P,'envoyee');D.rapport(P,'commit 99aa88bb77cc\nRÉSULTAT : PASS','PASS');window.D2b=P.id;return D.auditActif(t)?1:0"""))
        await ev("location.hash='missions'"); await pg.wait_for_timeout(300)
        await ev("document.querySelector('[data-fm=finies]')&&0"); await ev("(()=>{const b=document.querySelector('[data-fm=rapport]');if(b)b.click()})()"); await pg.wait_for_timeout(200)
        sel = '[data-open="m:%s"]' % (await ev("D2b"))
        if await pg.locator(sel).count():
            await pg.click(sel); await pg.wait_for_selector('#drawer [data-act=m-copier]', timeout=5000)
            note(2, 'Interface : le bouton « Demander un audit » est masqué quand un audit est déjà actif', await pg.locator('#drawer [data-act=mc-audit]').count() == 0)
            await ev("(()=>{const b=document.querySelector('#drawer [data-act=d-close],#drawer .dclose,[data-act=tir-fermer]');if(b)b.click()})()")
        else:
            bloque(2, 'Interface : bouton « Demander un audit » masqué', 'la mission n’apparaît pas dans l’onglet Rapports')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)

        # ================= défaut 3 : dépendances supprimées ou introuvables =================
        r = await ev(js(r"""const a=tache('D3 décor'),b=tache('D3 éclairage',{dependDe:[a.id]}),c=tache('D3 introuvable',{dependDe:['tache-qui-n-existe-pas']});
          const f=tache('D3 fini'),g=tache('D3 après le fini',{dependDe:[f.id]});f.etape='termine';D.marquer('taches',f.id);
          const o={avant:D.depsBloquantes(b).length};D.retirer('taches',a.id);D.retirer('taches',f.id);
          const db=D.depsBloquantes(b);o.raisonB=db.length&&db[0].raison;o.prodB=D.peutAller(b,'production');o.attB=D.attribuer(b,DEV,'manuel','production');
          D.attributionAuto([b,c]);o.missionsB=D.missionsDe(b.id).length;o.missionsC=D.missionsDe(c.id).length;
          const dc=D.depsBloquantes(c);o.raisonC=dc.length&&dc[0].raison;o.prodC=D.peutAller(c,'production');
          o.g=D.depsBloquantes(g).length;o.prodG=D.peutAller(g,'production');
          const G=D.validations();o.signalB=G.deps.some(x=>x.id===b.id);o.signalC=G.deps.some(x=>x.id===c.id);
          D.purger('taches',a.id);const dp=D.depsBloquantes(b);o.raisonPurge=dp.length&&dp[0].raison;
          D.DB.taches.delete(f.id);o.gPurge=D.depsBloquantes(g).length;
          window.D3={b:b.id};return o"""))
        note(3, 'Une dépendance non terminée mise à la corbeille bloque la tâche', r['avant'] == 1 and r['raisonB'] == 'supprimée' and r['prodB'] != '' and isinstance(r['attB'], str) and r['missionsB'] == 0, r['prodB'])
        note(3, 'Une dépendance introuvable bloque la tâche (manuel et automatique)', r['raisonC'] == 'introuvable' and r['prodC'] != '' and r['missionsC'] == 0, r['prodC'])
        note(3, 'Les dépendances cassées sont signalées dans « Mes validations »', r['signalB'] and r['signalC'])
        note(3, 'Une dépendance supprimée puis purgée de la corbeille reste bloquante (introuvable)', r['raisonPurge'] == 'introuvable')
        note(3, 'Une dépendance terminée puis supprimée ne bloque pas (pas de régression)', r['g'] == 0 and r['prodG'] == '')
        note(3, 'Une dépendance terminée puis introuvable (fichier effacé) bloque par prudence', r['gPurge'] == 1)
        await ev("location.hash='taches'"); await pg.wait_for_timeout(200)
        selt = '.card[data-id="%s"]' % (await ev("D3.b"))
        if await pg.locator(selt).count(): await pg.locator(selt).first.click(); await pg.wait_for_timeout(400)
        txt = await pg.text_content('#drawer') if await pg.locator('#drawer').count() else ''
        if txt and 'Dépend de' in txt and await pg.locator('#drawer').is_visible():
            note(3, 'Interface : la fiche de la tâche montre la dépendance cassée', 'Tâche introuvable' in txt or 'supprimée' in txt, txt[:120])
        else:
            bloque(3, 'Interface : fiche de la tâche', 'fiche non ouverte')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)

        # ================= défaut 4 : remise en file après un audit FAIL =================
        r = await ev(js(r"""const t=tache('D4 manuel'),P=prod(t);const o={s0:P.statut,l0:P.lancement};
          D.commande(P,'envoyee');o.s1=P.statut;o.l1=P.lancement;const run=P.executions[P.executions.length-1].run;
          D.rapport(P,'commit aa11bb22cc33\nRÉSULTAT : PASS','PASS');const A=D.auditActif(t);
          D.rapport(A,'Le menu plante\nRÉSULTAT : FAIL','FAIL');
          o.tentative=P.tentative;o.statut=P.statut;o.verrou=P.verrou;o.exEnCours=P.executions.filter(x=>x.statut==='en_cours').length;o.exRun=(P.executions.find(x=>x.run===run)||{}).statut;
          o.A=A.statut;o.etape=t.etape;o.commit=P.preuves.commit;o.consigne=D.consignes(P).includes('Le menu plante');
          o.aLancer=D.MS.find(x=>x.id==='a_faire').nom;o.enFile=D.MS.find(x=>x.id==='prete').nom;
          /* orchestrateur */
          const t2=tache('D4 orchestrateur'),Q=prod(t2);D.commande(Q,'lancer');o.q0=Q.statut;o.ql=Q.lancement;
          Q.verrou={par:DEV,run:'run-42',jusqua:Date.now()+600000};Q.statut='en_cours';Q.executions.push({id:'run-42',run:'run-42',agent:DEV,tentative:1,debut:Date.now(),fin:0,statut:'en_cours'});D.marquer('missions',Q.id);
          D.rapport(Q,'commit dd44ee55ff66\nRÉSULTAT : PASS','PASS');o.qex=(Q.executions.find(x=>x.run==='run-42')||{}).statut;o.qmsg=(Q.messages.filter(x=>x.type==='rapport').pop()||{}).run;
          const B=D.auditActif(t2);o.bcible=B&&B.cible.run;D.rapport(B,'Non conforme\nRÉSULTAT : FAIL','FAIL');
          o.q1=Q.statut;o.qt=Q.tentative;o.qv=Q.verrou;o.qenc=Q.executions.filter(x=>x.statut==='en_cours').length;
          /* une mission « en file » n'est pas comptée comme exécutée */
          o.qExecTent2=Q.executions.filter(x=>x.tentative===2).length;
          /* déverrouillage d'une exécution orchestrateur : retour en file */
          Q.verrou={par:DEV,run:'run-43',jusqua:Date.now()+600000};Q.statut='en_cours';Q.executions.push({id:'run-43',run:'run-43',agent:DEV,tentative:2,debut:Date.now(),fin:0,statut:'en_cours'});
          D.commande(Q,'deverrouiller');o.dev=Q.statut;o.devEx=(Q.executions.find(x=>x.run==='run-43')||{}).statut;
          /* pause / reprise selon le mode de lancement */
          D.commande(P,'envoyee');D.commande(P,'pause');D.commande(P,'reprendre');o.repriseManuel=P.statut;
          D.commande(Q,'pause');D.commande(Q,'reprendre');o.repriseOrch=Q.statut;
          return o"""))
        note(4, 'Une mission préparée est « À lancer » (pas « En cours ») tant qu’elle n’est pas lancée', r['s0'] == 'a_faire' and r['l0'] == '' and r['aLancer'] == 'À lancer' and r['enFile'] == 'En file', r)
        note(4, 'Envoyer les consignes à la main crée une vraie exécution « En cours »', r['s1'] == 'en_cours' and r['l1'] == 'manuel')
        note(4, 'Audit FAIL (lancement manuel) : tentative 2 « À lancer », jamais remise directement « En cours »', r['tentative'] == 2 and r['statut'] == 'a_faire' and r['verrou'] is None and r['exEnCours'] == 0, r['statut'])
        note(4, 'Audit FAIL : l’exécution précédente est close, l’audit est clos, la tâche revient en production', r['exRun'] == 'terminee' and r['A'] == 'validee' and r['etape'] == 'production' and r['commit'] == '', r)
        note(4, 'Audit FAIL : la correction demandée figure dans les nouvelles consignes', r['consigne'])
        note(4, 'Lancement pour l’orchestrateur : « En file » (prete) avec le mode de lancement noté', r['q0'] == 'prete' and r['ql'] == 'orchestrateur')
        note(4, 'Le rapport clôt l’exécution réelle de l’orchestrateur et l’audit vise ce run', r['qex'] == 'terminee' and r['qmsg'] == 'run-42' and r['bcible'] == 'run-42', r)
        note(4, 'Audit FAIL (orchestrateur) : tentative 2 remise « En file », verrou vidé, aucune exécution fictive', r['q1'] == 'prete' and r['qt'] == 2 and r['qv'] is None and r['qenc'] == 0 and r['qExecTent2'] == 0, r)
        note(4, 'Retirer le verrou d’une exécution orchestrateur la remet « En file » et close l’exécution', r['dev'] == 'prete' and r['devEx'] == 'interrompue', r)
        note(4, 'Reprise après pause selon le mode de lancement (manuel → En cours, orchestrateur → En file)', r['repriseManuel'] == 'en_cours' and r['repriseOrch'] == 'prete', r)

        # ================= défaut 5 : liste complète des fichiers d'une pull request =================
        gh.pr(20, ['Assets/Scripts/G%03d.cs' % i for i in range(100)], sha='c0ffee0000000000000000000000000000000020')
        gh.pr(21, ['Assets/Scripts/H%03d.cs' % i for i in range(100)], changed=120, sha='c0ffee21')
        gh.pr(22, ['Assets/Scripts/I%03d.cs' % i for i in range(250)], erreurs={2: 500}, sha='c0ffee0000000000000000000000000000000022')
        gh.pr(23, ['Assets/Scripts/J.cs'], erreurs={1: 403}, sha='c0ffee23')
        gh.pr(24, ['Assets/Scripts/K.cs'], sha='c0ffee24'); gh.coupure.add(24)
        gh.pr(25, ['Assets/Scripts/L%04d.cs' % i for i in range(3500)], sha='c0ffee25')
        async def verif(n):
            return await ev(js("const t=tache('D5 PR %d'),P=prod(t);P.pr='https://github.com/Shogunric/jeu-test/pull/%d';const v=await D.verifierPR(P);return v&&{statut:v.statut,fichiers:v.fichiers,attendus:v.attendus,problemes:v.problemes}" % (n, n)))
        appels = lambda: len([l for l in gh.log if l[1] == '/repos/Shogunric/jeu-test/pulls/7/files'])
        n0 = appels(); v = await verif(7); n1 = appels() - n0
        note(5, 'Pagination : 250 fichiers lus en 3 pages de 100 (PR 7)', n1 == 3, '%d appels' % n1)
        note(5, 'PR de 250 fichiers dans le périmètre : vérification « ok » avec 250/250 fichiers', v and v['statut'] == 'ok' and v['fichiers'] == 250 and v['attendus'] == 250, v)
        v = await verif(20); note(5, 'PR d’exactement 100 fichiers : la page suivante vide est bien lue, « ok »', v and v['statut'] == 'ok' and v['fichiers'] == 100, v)
        v = await verif(21); note(5, 'Liste plus courte que le nombre annoncé par GitHub → « incomplet »', v and v['statut'] == 'incomplet' and any('incomplète' in x for x in v['problemes']), v)
        v = await verif(22); note(5, 'Erreur GitHub 500 sur la page 2 → « incomplet »', v and v['statut'] == 'incomplet' and any('500' in x for x in v['problemes']), v)
        v = await verif(23); note(5, 'Erreur GitHub 403 sur la liste des fichiers → « incomplet »', v and v['statut'] == 'incomplet', v)
        v = await verif(24); note(5, 'Coupure réseau pendant la lecture des fichiers → « incomplet »', v and v['statut'] == 'incomplet', v)
        v = await verif(25); note(5, 'PR de plus de 3000 fichiers (limite GitHub) → « incomplet »', v and v['statut'] == 'incomplet' and any('3000' in x for x in v['problemes']), v)
        v = await verif(26); note(5, 'Pull request introuvable → « incomplet », pas de validation', v and v['statut'] == 'incomplet', v)
        r = await ev(js(r"""const t=tache('D5 validation'),P=prod(t);D.commande(P,'envoyee');
          D.rapport(P,'https://github.com/Shogunric/jeu-test/pull/22 commit c0ffee0000000000000000000000000000000022\nRÉSULTAT : PASS','PASS');
          const v=await D.verifierPR(P);const A=D.auditActif(t);D.rapport(A,'OK\nRÉSULTAT : PASS','PASS');
          const o={v:v.statut,etape:t.etape,valide:D.auditValide(t),termine:D.peutAller(t,'termine'),ok:D.validerTache(t),signal:D.validations().preuves.some(x=>x.id===P.id)};window.D5={t:t.id,P:P.id};return o"""))
        note(5, 'Vérification incomplète : la validation humaine de la tâche est refusée', r['v'] == 'incomplet' and r['etape'] == 'validation' and r['valide'] and r['termine'] != '' and r['ok'] is False, r['termine'])
        note(5, 'Vérification incomplète signalée dans « Mes validations »', r['signal'])
        gh.prs[22]['erreurs'] = {}
        r = await ev(js(r"""const t=D.DB.taches.get(D5.t),P=D.DB.missions.get(D5.P);const v=await D.verifierPR(P);return {v:v.statut,valide:D.auditValide(t),termine:D.peutAller(t,'termine'),ok:D.validerTache(t)}"""))
        note(5, 'Après une nouvelle vérification complète (même commit), la validation est possible', r['v'] == 'ok' and r['valide'] and r['termine'] == '' and r['ok'] is True, r)

        # ================= défaut 6 : périmètre des dossiers =================
        r = await ev(r"""(()=>{const d=DJT.dansDossiers,n=DJT.normDossier,ds=['Assets/Scripts'];return {
          ok:d('Assets/Scripts/Menu.cs',ds),sous:d('Assets/Scripts/UI/Bouton.cs',ds),voisin:d('Assets/ScriptsOld/Hack.cs',ds),fichier:d('Assets/Scripts.cs',ds),meme:d('Assets/Scripts',ds),
          slash:d('Assets/ScriptsOld/x.cs',['Assets/Scripts/']),point:d('Assets/Scripts/a.cs',['./Assets/Scripts']),abs:d('Assets/Scripts/a.cs',['/Assets/Scripts']),anti:d('Assets\\Scripts\\a.cs',['Assets\\Scripts']),
          remonte:d('Assets/Scripts/../../secret.txt',ds),casse:d('assets/scripts/a.cs',ds),vide:d('nimporte/ou.cs',[]),
          n1:n('Assets/Scripts'),n2:n('./Assets//Scripts/'),n3:n('  '),racine:d('README.md',['.'])}})()""")
        note(6, 'Un dossier autorisé couvre ses fichiers et sous-dossiers', r['ok'] and r['sous'])
        note(6, 'Un dossier voisin au nom proche (Assets/ScriptsOld) n’est PAS autorisé', r['voisin'] is False and r['slash'] is False, r)
        note(6, 'Un fichier au nom proche (Assets/Scripts.cs) ou le dossier lui-même ne sont pas autorisés', r['fichier'] is False and r['meme'] is False)
        note(6, 'Écritures du dossier normalisées (./, / initial, barres inverses, doubles /)', r['point'] and r['abs'] and r['anti'] and r['n1'] == 'Assets/Scripts/' and r['n2'] == 'Assets/Scripts/' and r['n3'] == '', r)
        note(6, 'Chemin avec « .. » toujours refusé ; la casse compte', r['remonte'] is False and r['casse'] is False)
        note(6, 'Sans dossier défini, tous les chemins restent autorisés (comportement inchangé)', r['vide'] is True)
        gh.pr(30, ['Assets/Scripts/Ok.cs', 'Assets/ScriptsOld/Hack.cs', {'filename': 'Assets/Scripts/Nouveau.cs', 'previous_filename': 'Docs/Ancien.cs'}], sha='c0ffee30')
        r = await ev(js(r"""const t=tache('D6 PR'),P=prod(t);P.pr='https://github.com/Shogunric/jeu-test/pull/30';const v=await D.verifierPR(P);return {statut:v.statut,hors:v.horsPerimetre,cons:D.consignes(P)}"""))
        note(6, 'Vérification de PR : le dossier voisin et l’ancien chemin d’un fichier renommé sont signalés', r['statut'] == 'probleme' and 'Assets/ScriptsOld/Hack.cs' in r['hors'] and 'Docs/Ancien.cs' in r['hors'] and 'Assets/Scripts/Ok.cs' not in r['hors'] and 'Assets/Scripts/Nouveau.cs' not in r['hors'], r['hors'])
        note(6, 'Les consignes de l’agent précisent « Assets/Scripts/ (et sous-dossiers uniquement) »', 'Assets/Scripts/' in r['cons'] and 'sous-dossiers uniquement' in r['cons'])

        # ================= défaut 7 : champs JSON inconnus conservés =================
        await ev("DJT.synchro()")
        st = gh.get('studio.json'); st['orchestrateur'] = {'version': '0.1', 'file': ['a']}; st['quotas']['claude']['orchNote'] = 'x'; gh.put('studio.json', st)
        mid = await ev("D2.P"); mp = 'missions/%s.json' % mid; m = gh.get(mp)
        m['orch'] = {'pid': 1234, 'machine': 'ForSure'}; m['executions'][0]['pid'] = 99; m['messages'][0]['jetons'] = 1500
        m['preuves']['orchHash'] = 'h1'; m['verrou'] = None
        gh.put(mp, m)
        tid = gh.get(mp)['tache']; tp = 'taches/%s.json' % tid; t = gh.get(tp); t['orchNote'] = 'priorité calculée'; t['qualite']['orchScore'] = 7; t['sousTaches'] = [{'t': 'étape', 'ok': False, 'orchId': 's1'}]; gh.put(tp, t)
        ap = 'agents/ag-codex.json'; a = gh.get(ap); a['perimetre']['orchProfil'] = 'unity'; a['orchModele'] = 'gpt-x'; gh.put(ap, a)
        await ev("DJT.synchro()")
        await ev(js("const m=D.DB.missions.get(D2.P);m.priorite='haute';D.marquer('missions',m.id);const t=D.DB.taches.get(m.tache);t.titre='D2 sauvegarde (modifiée)';D.marquer('taches',t.id);const a=D.DB.agents.get(DEV);a.consignes='Petits commits';D.marquer('agents',a.id);D.DB.studio.autoAudit=true;D.marquer('studio');return 1"))
        await ev("DJT.synchro()")
        m2 = gh.get(mp); t2 = gh.get(tp); a2 = gh.get(ap); st2 = gh.get('studio.json')
        note(7, 'Mission : champ inconnu au premier niveau conservé après modification', m2.get('orch') == {'pid': 1234, 'machine': 'ForSure'} and m2['priorite'] == 'haute', m2.get('orch'))
        note(7, 'Mission : champs inconnus dans executions[], messages[] et preuves conservés', m2['executions'][0].get('pid') == 99 and m2['messages'][0].get('jetons') == 1500 and m2['preuves'].get('orchHash') == 'h1')
        note(7, 'Tâche : champs inconnus (premier niveau, qualite, sous-tâches) conservés', t2.get('orchNote') == 'priorité calculée' and t2['qualite'].get('orchScore') == 7 and t2['sousTaches'][0].get('orchId') == 's1' and 'modifiée' in t2['titre'], t2.get('orchNote'))
        note(7, 'Agent et studio : champs inconnus imbriqués conservés', a2['perimetre'].get('orchProfil') == 'unity' and a2.get('orchModele') == 'gpt-x' and st2.get('orchestrateur', {}).get('version') == '0.1' and st2['quotas']['claude'].get('orchNote') == 'x', a2.get('perimetre'))
        # fusion à trois : l'orchestrateur ajoute un champ pendant que l'appli modifie la même mission
        m3 = gh.get(mp); m3['orch']['etape'] = 'build'; m3['orchNouveau'] = True; gh.put(mp, m3)
        await ev(js("const m=D.DB.missions.get(D2.P);m.instructions='Penser au mobile';D.marquer('missions',m.id);return 1"))
        await ev("DJT.synchro()")
        m4 = gh.get(mp)
        note(7, 'Fusion avec une modification de l’orchestrateur : ses nouveaux champs et ceux de l’appli coexistent', m4.get('orchNouveau') is True and m4['orch'].get('etape') == 'build' and m4['instructions'] == 'Penser au mobile', m4.get('orch'))
        r = await ev(r"""(()=>{const o=JSON.parse('{"titre":"x","__proto__":{"pollue":1},"constructor":{"prototype":{"pollue":2}},"ok":{"a":1}}');const t=DJT.nTache(o,'zz');return {pollue:({}).pollue===undefined,own:Object.prototype.hasOwnProperty.call(t,'__proto__'),ok:t.ok&&t.ok.a}})()""")
        note(7, 'Les noms dangereux (__proto__, constructor) sont ignorés sans pollution', r['pollue'] and not r['own'] and r['ok'] == 1, r)

        # ================= défaut 8 : permissions GitHub séparées =================
        jeu_ecr = [l for l in gh.log if l[1].startswith('/repos/' + JEU) and l[2] == CLE_ECRITURE]
        don_lec = [l for l in gh.log if l[1].startswith('/repos/' + DONNEES) and l[2] == CLE_LECTURE and not l[1] == '/repos/' + DONNEES]
        ecr_don = [l for l in gh.log if l[1].startswith('/repos/' + DONNEES) and l[0] in ('PUT', 'DELETE')]
        note(8, 'Aucun appel aux dépôts des jeux avec la clé d’écriture', len(jeu_ecr) == 0, jeu_ecr[:3])
        note(8, 'Toutes les écritures du dépôt des données utilisent la clé d’écriture', len(ecr_don) > 0 and all(l[2] == CLE_ECRITURE for l in ecr_don), len(ecr_don))
        note(8, 'La clé de lecture ne sert jamais à lire ou écrire les données (hors contrôle de séparation)', len(don_lec) == 0, don_lec[:3])
        r = await ev("DJT.verifierDroits().then(x=>x)")
        note(8, '« Vérifier la séparation des droits » : tout est conforme quand chaque clé ne voit que ses dépôts', r and all(x['ok'] for x in r) and len(r) == 4, r)
        await ev("DJT.fermerModal()")
        gh.acces[CLE_ECRITURE] = {DONNEES, JEU}
        r = await ev("DJT.verifierDroits()")
        note(8, '« Vérifier la séparation des droits » détecte une clé d’écriture qui voit un dépôt de jeu', r and any((not x['ok']) and 'Clé d’écriture' in x['t'] and JEU in x['t'] for x in r), [x['t'] for x in r if not x['ok']])
        await ev("DJT.fermerModal()"); gh.acces[CLE_ECRITURE] = {DONNEES}
        cfg = await ev("localStorage.getItem('dj-cfg')")
        note(8, 'Les deux clés sont stockées chiffrées sur l’appareil (jamais en clair)', CLE_LECTURE not in cfg and CLE_ECRITURE not in cfg and '"tokJ"' in cfg)
        # retirer la clé de lecture depuis les Réglages
        await ev("location.hash='reglages'"); await pg.wait_for_timeout(300)
        await pg.click('[data-act=cle-jeux]'); await pg.fill('#k-tokj', CLE_ECRITURE); await pg.click('[data-act=m-ok]'); await pg.wait_for_timeout(300)
        e = (await pg.text_content('#m-err') or '')
        note(8, 'Réglages : la clé d’écriture est refusée comme clé de lecture', 'clé d’écriture' in e, e)
        gh.acces[CLE_LECTURE] = {JEU, DONNEES}
        await pg.fill('#k-tokj', CLE_LECTURE); await pg.click('[data-act=m-ok]'); await pg.wait_for_timeout(500)
        e = (await pg.text_content('#m-err') or '')
        note(8, 'Réglages : une clé de lecture qui voit le dépôt des données est refusée', 'accès au dépôt des données' in e, e)
        gh.acces[CLE_LECTURE] = {JEU}
        await pg.check('#k-sup'); await pg.click('[data-act=m-ok]'); await pg.wait_for_timeout(300)
        n0 = len(gh.log)
        r = await ev(js("const t=tache('D8 sans clé'),P=prod(t);P.pr='https://github.com/Shogunric/jeu-test/pull/7';const v=await D.verifierPR(P);return {v:v,tj:D.TOKEN_JEUX}"))
        jeu_apres = [l for l in gh.log[n0:] if l[1].startswith('/repos/' + JEU)]
        note(8, 'Sans clé de lecture : aucune vérification de PR, et aucun repli sur la clé d’écriture', r['v'] is None and r['tj'] == '' and len(jeu_apres) == 0, jeu_apres[:2])
        await ev("location.hash='reglages'"); await pg.wait_for_timeout(200)
        await pg.click('[data-act=cle-jeux]'); await pg.fill('#k-tokj', CLE_LECTURE); await pg.click('[data-act=m-ok]'); await pg.wait_for_timeout(500)
        note(8, 'Réglages : la clé de lecture des jeux peut être ajoutée à nouveau', await ev("DJT.TOKEN_JEUX") == CLE_LECTURE)
        # verrouiller / déverrouiller : la clé de lecture revient
        await ev("(()=>{const b=document.querySelector('[data-act=lock]');if(b)b.click()})()"); await pg.wait_for_timeout(600)
        if await pg.locator('#g-pw').count():
            note(8, 'Verrouillage : les clés sont effacées de la mémoire', await ev("DJT.TOKEN") == '' and await ev("DJT.TOKEN_JEUX") == '')
            await pg.fill('#g-pw', 'motdepasse1'); await pg.click('[data-act=g-ouvrir]'); await pg.wait_for_selector('#app:not([hidden])', timeout=30000)
            note(8, 'Déverrouillage : la clé de lecture est déchiffrée avec le mot de passe', await ev("DJT.TOKEN_JEUX") == CLE_LECTURE and await ev("DJT.TOKEN") == CLE_ECRITURE)
        else:
            bloque(8, 'Verrouillage / déverrouillage', 'bouton de verrouillage introuvable')
        await ev("location.hash='reglages'"); await pg.wait_for_timeout(200)
        b = pg.locator('[data-act=appareil]')
        if await b.count():
            await b.first.click(); await pg.wait_for_timeout(300)
            lien = await pg.text_content('#mbody .secret')
            info = json.loads(base64.b64decode(lien.split('#rejoindre=')[1].replace('-', '+').replace('_', '/') + '==='))
            note(8, 'Ajout d’un appareil (QR) : la clé de lecture est transmise chiffrée', bool(info.get('tj')) and CLE_LECTURE not in lien)
            await ev("DJT.fermerModal()")
        else:
            bloque(8, 'QR code d’ajout d’appareil', 'bouton introuvable')

        # ================= compatibilité avec les données actuelles (v1.1) =================
        gh.put('taches/ancienne.json', {'id': 'ancienne', 'jeu': T['J'], 'titre': 'Ancienne tâche', 'etape': 'validation', 'competence': 'Code', 'missions': ['m-anc-p', 'm-anc-a'], 'mission': 'm-anc-a', 'qualite': {'resultat': 'PASS', 'source': 'audit', 'par': T['GD'], 'date': 1765000000000}, 'maj': 1765000000000})
        gh.put('missions/m-anc-p.json', {'id': 'm-anc-p', 'type': 'production', 'tache': 'ancienne', 'jeu': T['J'], 'agent': T['DEV'], 'statut': 'rapport', 'resultat': 'PASS', 'tentative': 1, 'messages': [{'id': 'x1', 'de': T['DEV'], 'type': 'rapport', 'texte': 'ok', 'resultat': 'PASS', 'date': 1765000000000}], 'maj': 1765000000000})
        gh.put('missions/m-anc-a.json', {'id': 'm-anc-a', 'type': 'audit', 'tache': 'ancienne', 'jeu': T['J'], 'agent': T['GD'], 'statut': 'rapport', 'resultat': 'PASS', 'tentative': 1, 'maj': 1765000000000, 'ancienChamp': 'gardé'})
        await ev("DJT.synchro()")
        r = await ev(r"""(()=>{const D=DJT,t=D.vivant('taches','ancienne');if(!t)return null;const a=D.DB.missions.get('m-anc-a');return {etape:t.etape,valide:D.auditValide(t),termine:D.peutAller(t,'termine'),aConfier:D.validations().audit.some(x=>x.id==='ancienne'),cible:a.cible,lancement:a.lancement}})()""")
        if r is None:
            bloque(9, 'Compatibilité : chargement des données v1.1', 'tâche ancienne non chargée')
        else:
            note(9, 'Compatibilité : les données de la v1.1 se chargent sans erreur, champs ajoutés avec des valeurs neutres', r['etape'] == 'validation' and r['cible'] is None and r['lancement'] == '', r)
            note(9, 'Compatibilité : un ancien audit sans cible ne permet pas de terminer ; la tâche est proposée pour un nouvel audit', (not r['valide']) and r['termine'] != '' and r['aConfier'], r['termine'])
        await ev(js("const t=D.vivant('taches','ancienne');t.priorite='haute';D.marquer('taches',t.id);return 1")); await ev("DJT.synchro()")
        note(9, 'Compatibilité : un ancien fichier modifié par l’appli garde ses champs (dont ceux inconnus)', gh.get('missions/m-anc-a.json').get('ancienChamp') == 'gardé' and gh.get('taches/ancienne.json')['priorite'] == 'haute')
        # interface : modifier le lien de PR d'une production périme l'audit en cours
        r = await ev(js(r"""const t=tache('D1 interface'),P=prod(t);D.commande(P,'envoyee');D.rapport(P,'https://github.com/Shogunric/jeu-test/pull/7 commit 77ab88cd99ef\nRÉSULTAT : PASS','PASS');window.D1i={P:P.id,A:D.auditActif(t).id};return 1"""))
        await ev("location.hash='missions'"); await pg.wait_for_timeout(300)
        await ev("(()=>{const b=document.querySelector('[data-fm=rapport]');if(b)b.click()})()"); await pg.wait_for_timeout(200)
        sel = '[data-open="m:%s"]' % (await ev("D1i.P"))
        if await pg.locator(sel).count():
            await pg.click(sel); await pg.wait_for_selector('#m-pr', timeout=5000)
            await pg.fill('#m-pr', 'https://github.com/Shogunric/jeu-test/pull/20'); await pg.press('#m-pr', 'Tab'); await pg.wait_for_timeout(400)
            st = await ev("DJT.DB.missions.get(D1i.A).statut")
            note(1, 'Interface : modifier le lien de la pull request de la production périme l’audit en cours', st == 'obsolete', st)
            await pg.keyboard.press('Escape')
        else:
            bloque(1, 'Interface : modification du lien de PR', 'mission introuvable dans l’onglet Rapports')

        note(9, 'Aucune erreur JavaScript pendant tous les tests', len(erreurs_page) == 0, erreurs_page[:3])
        await nav.close()
    srv.shutdown()

def rapport_final():
    nb = {k: sum(1 for r in RES if r['statut'] == k) for k in ('PASS', 'FAIL', 'BLOCKED')}
    with open(os.path.join(ICI, 'resultats-1.4.1.json'), 'w', encoding='utf-8') as f:
        json.dump({'version': '1.4.1', 'date': time.strftime('%Y-%m-%d %H:%M'), 'totaux': nb, 'tests': RES}, f, ensure_ascii=False, indent=1)
    for r in RES: print('%-7s D%s  %s%s' % (r['statut'], r['defaut'], r['test'], ('  — ' + r['detail']) if r['statut'] != 'PASS' else ''))
    print('\nTOTAL : %d PASS · %d FAIL · %d BLOCKED' % (nb['PASS'], nb['FAIL'], nb['BLOCKED']))
    return nb

if __name__ == '__main__':
    try: asyncio.run(main())
    except Exception as e:
        bloque(0, 'Exécution de la suite de tests', traceback.format_exc()[-300:])
    nb = rapport_final()
    sys.exit(0 if nb['FAIL'] == 0 and nb['BLOCKED'] == 0 else 1)
