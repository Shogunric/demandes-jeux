#!/usr/bin/env python3
# Tests de non-régression de la version 1.4.3 (dernier correctif : auditValide() et commande()).
# T1 auditValide : seul un audit de la tâche, rendu PASS et ni annulé, ni périmé, ni rouvert, permet la validation.
# T2 commande    : une mission close ne se rouvre pas ; annuler ou relancer un audit retire le contrôle qualité qui en dépendait.
# Lancement : python3 tests/test_v143.py   (voir tests/LISEZMOI.md) — résultats : tests/resultats-1.4.3.json
import asyncio, json, os, sys, time, traceback

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
from fakegh import FakeGH, CLE_ECRITURE, CLE_LECTURE
from test_v141 import serveur, PREP, LIB, VERSION
from playwright.async_api import async_playwright

RES = []
def note(defaut, desc, ok, detail=''): RES.append({'statut': 'PASS' if ok else 'FAIL', 'defaut': defaut, 'test': desc, 'detail': str(detail)[:400]})
def bloque(defaut, desc, raison): RES.append({'statut': 'BLOCKED', 'defaut': defaut, 'test': desc, 'detail': str(raison)[:400]})

LIB3 = LIB + r"""
const livrer=t=>{const P=prod(t);D.commande(P,'envoyee');D.rapport(P,'Travail fait\nRÉSULTAT : PASS','PASS');return P};
const passer=t=>{const A=D.auditActif(t);D.rapport(A,'Conforme\nRÉSULTAT : PASS','PASS');return A};
"""
def js(corps): return "(async()=>{" + LIB3 + corps + "})()"

# T1 — auditValide() : chaque cas part d'une tâche en Validation avec un audit PASS valable, puis modifie l'audit
#      comme pourraient le faire des données synchronisées (orchestrateur, autre appareil) ou une ancienne version.
T1 = r"""const o={};const cas=(nom,change)=>{const t=tache('T1 '+nom),P=livrer(t),A=passer(t);const avant=D.auditValide(t);change(A,P,t);
  o[nom]={avant,apres:D.auditValide(t),termine:D.peutAller(t,'termine')};return {t,A}};
cas('rendu',()=>{});
cas('annule',A=>{A.statut='refusee'});
cas('perime',A=>{A.statut='obsolete'});
cas('rouvert',A=>{A.statut='a_faire'});
cas('enFile',A=>{A.statut='prete'});
cas('enCours',A=>{A.statut='en_cours'});
cas('pause',A=>{A.statut='pause'});
cas('bloque',A=>{A.statut='bloquee'});
cas('clos',A=>{A.statut='validee'});
cas('pasUnAudit',(A,P,t)=>{t.qualite.mission=P.id});
cas('autreTache',(A,P,t)=>{const u=tache('T1 autre');A.tache=u.id});
cas('supprime',A=>{A.supprime=Date.now()});
return o"""

# T2 — commande()
T2 = r"""const o={};
{/* annuler un audit déjà PASS : contrôle qualité retiré, tâche ramenée en Audit, validation refusée, nouvel audit possible */
 const t=tache('T2 annuler audit'),P=livrer(t),A=passer(t);o.a0=[t.etape,D.auditValide(t)];
 o.aRet=D.commande(A,'annuler','auditeur pas fiable');o.a1={etape:t.etape,q:t.qualite.resultat,valide:D.auditValide(t),ok:D.validerTache(t),A:A.statut,pret:D.validations().valider.some(x=>x.id===t.id),aConfier:D.validations().audit.some(x=>x.id===t.id)};
 const B=D.lancerAudit(t,'manuel');o.aNouveau=B&&typeof B!=='string'&&B.id!==A.id;}
{/* une mission close ne se rouvre pas */
 const t=tache('T2 closes'),P=livrer(t),A=D.auditActif(t);D.commande(A,'annuler');const avant=JSON.stringify([A.statut,A.lancement,A.tentative,A.executions.length]);
 o.c={reprendre:D.commande(A,'reprendre'),lancer:D.commande(A,'lancer'),envoyee:D.commande(A,'envoyee'),corriger:D.commande(A,'corriger','encore'),pause:D.commande(A,'pause'),annuler:D.commande(A,'annuler')};
 o.cInchange=JSON.stringify([A.statut,A.lancement,A.tentative,A.executions.length])===avant;
 const t2=tache('T2 périmé'),P2=livrer(t2),A2=D.auditActif(t2);D.commande(P2,'corriger','refaire');o.c2=[A2.statut,D.commande(A2,'lancer'),A2.statut];
 const t3=tache('T2 terminée'),P3=livrer(t3);passer(t3);D.validerTache(t3);o.c3=[P3.statut,D.commande(P3,'corriger','rouvrir ?'),P3.statut,P3.tentative,t3.etape];}
{/* commandes hors de leur statut de départ */
 const t=tache('T2 statuts'),P=prod(t);o.s={reprendreSansPause:D.commande(P,'reprendre'),pauseAvantLancement:D.commande(P,'pause'),statut:P.statut};
 D.commande(P,'envoyee');o.s.lancerEnCours=D.commande(P,'lancer');o.s.envoyeeEnCours=D.commande(P,'envoyee');o.s.execs=P.executions.length;o.s.fin=P.statut;}
{/* relancer un audit PASS (« Demander une correction ») : le contrôle qualité qui en dépendait est retiré */
 const t=tache('T2 relancer audit'),P=livrer(t),A=passer(t);o.r0=t.etape;o.rRet=D.commande(A,'corriger','Revois les tests');
 o.r1={etape:t.etape,q:t.qualite.resultat,valide:D.auditValide(t),A:A.statut+'/'+A.tentative,ok:D.validerTache(t)};
 D.rapport(A,'Revu, conforme\nRÉSULTAT : PASS','PASS');o.r2={etape:t.etape,valide:D.auditValide(t)};}
{/* annuler la production alors que la tâche est en Audit : retour au backlog, audit périmé */
 const t=tache('T2 annuler production'),P=livrer(t),A=D.auditActif(t);o.p0=t.etape;D.commande(P,'annuler');
 o.p1={etape:t.etape,A:A.statut,q:t.qualite.resultat,prod:!!D.prodCourante(t)};}
return o"""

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
        await ev("DJT.synchro()"); await ev(PREP)

        r = await ev(js(T1))
        attendus_faux = ['annule', 'perime', 'rouvert', 'enFile', 'enCours', 'pause', 'bloque', 'pasUnAudit', 'autreTache', 'supprime']
        ok = (r['rendu']['avant'] and r['rendu']['apres'] and r['rendu']['termine'] == ''
              and r['clos']['apres'] is True
              and all(r[k]['avant'] and r[k]['apres'] is False and r[k]['termine'] != '' for k in attendus_faux))
        mauvais = {k: v for k, v in r.items() if (k in attendus_faux and (v['apres'] or v['termine'] == '')) or (k in ('rendu', 'clos') and not v['apres'])}
        note('T1', 'auditValide() : seul un audit de la tâche, rendu PASS (statut « rapport » ou clos « validée »), compte ; annulé, périmé, rouvert, en file, en cours, en pause, bloqué, supprimé, d’une autre tâche ou qui n’est pas un audit : refusé et clôture impossible (12 cas)', ok, mauvais or r)

        r = await ev(js(T2))
        a1, c, s, r1, r2, p1 = r['a1'], r['c'], r['s'], r['r1'], r['r2'], r['p1']
        verifs = {
            'annuler un audit PASS retire le contrôle qualité et ramène la tâche en Audit': r['a0'] == ['validation', True] and r['aRet'] is True and a1['etape'] == 'audit' and a1['q'] == '' and not a1['valide'] and a1['ok'] is False and a1['A'] == 'refusee' and not a1['pret'] and a1['aConfier'],
            'un nouvel audit peut ensuite être confié': r['aNouveau'],
            'aucune commande ne rouvre une mission annulée': all(v is False for v in c.values()) and r['cInchange'],
            'un audit périmé ne peut pas être relancé': r['c2'] == ['obsolete', False, 'obsolete'],
            'une mission close avec sa tâche terminée ne se rouvre pas': r['c3'] == ['validee', False, 'validee', 1, 'termine'],
            'reprendre sans pause, pause avant lancement, relancer ou renvoyer une mission en cours : refusés': s['reprendreSansPause'] is False and s['pauseAvantLancement'] is False and s['statut'] == 'a_faire' and s['lancerEnCours'] is False and s['envoyeeEnCours'] is False and s['execs'] == 1 and s['fin'] == 'en_cours',
            'relancer un audit PASS retire le contrôle qualité, puis son nouveau rapport compte': r['r0'] == 'validation' and r['rRet'] is True and r1['etape'] == 'audit' and r1['q'] == '' and not r1['valide'] and r1['A'] == 'a_faire/2' and r1['ok'] is False and r2['etape'] == 'validation' and r2['valide'],
            'annuler la production d’une tâche en Audit la ramène au backlog et périme l’audit': r['p0'] == 'audit' and p1['etape'] == 'backlog' and p1['A'] == 'obsolete' and p1['q'] == '' and not p1['prod'],
        }
        verifs['aucune erreur JavaScript pendant les deux tests'] = not erreurs
        rates = [k for k, v in verifs.items() if not v]
        note('T2', 'commande() : une mission close ne se rouvre jamais, chaque commande respecte son statut de départ, et annuler ou relancer un audit (ou annuler la production) retire le contrôle qualité qui en dépendait (8 vérifications + aucune erreur JavaScript)', not rates, {'échecs': rates, 'erreurs': erreurs[:3], 'données': r} if rates else '')
        await nav.close()
    srv.shutdown()

if __name__ == '__main__':
    try: asyncio.run(main())
    except Exception: bloque(0, 'Exécution de la suite', traceback.format_exc()[-400:])
    nb = {k: sum(1 for r in RES if r['statut'] == k) for k in ('PASS', 'FAIL', 'BLOCKED')}
    with open(os.path.join(ICI, 'resultats-1.4.3.json'), 'w', encoding='utf-8') as f:
        json.dump({'version': VERSION, 'date': time.strftime('%Y-%m-%d %H:%M'), 'totaux': nb, 'tests': RES}, f, ensure_ascii=False, indent=1)
    for r in RES: print('%-7s %s  %s%s' % (r['statut'], r['defaut'], r['test'], ('  — ' + r['detail']) if r['statut'] != 'PASS' else ''))
    print('\nTOTAL : %d PASS · %d FAIL · %d BLOCKED' % (nb['PASS'], nb['FAIL'], nb['BLOCKED']))
    sys.exit(0 if nb['FAIL'] == 0 and nb['BLOCKED'] == 0 else 1)
