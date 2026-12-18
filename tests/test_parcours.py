#!/usr/bin/env python3
# Test de non-régression « de bout en bout » : on utilise l'appli comme une personne (clics, saisies),
# du premier lancement jusqu'au téléphone. Vérifie qu'aucune fonctionnalité de la 1.1.0 n'a disparu.
# Lancement : python3 tests/test_parcours.py   (voir tests/LISEZMOI.md)
import asyncio, json, os, sys, threading, functools, http.server, socketserver, time, traceback

ICI = os.path.dirname(os.path.abspath(__file__)); RACINE = os.path.dirname(ICI)
sys.path.insert(0, ICI)
from fakegh import FakeGH, CLE_ECRITURE, CLE_LECTURE
from playwright.async_api import async_playwright

RES = []
def note(desc, ok, detail=''): RES.append({'statut': 'PASS' if ok else 'FAIL', 'defaut': 'R', 'test': desc, 'detail': str(detail)[:300]})
def bloque(desc, raison): RES.append({'statut': 'BLOCKED', 'defaut': 'R', 'test': desc, 'detail': str(raison)[:300]})

def serveur():
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(H, directory=RACINE)); srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1]

async def main():
    srv, port = serveur(); U = 'http://localhost:%d/index.html' % port
    gh = FakeGH(); gh.protege = False; errs = []
    gh.pr(7, ['Assets/Scripts/Menu.cs', 'ProjectSettings/ProjectSettings.asset'], head='mission/abc-test', user='claude-bot', sha='c0ffee0000000000000000000000000000000001')
    def taches(): return {k: gh.get(k) for k in gh.files if k.startswith('taches/')}
    def missions(): return {k: gh.get(k) for k in gh.files if k.startswith('missions/')}
    def tache(titre): return next((v for v in taches().values() if v['titre'] == titre), None)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1800, 'height': 900})
        await ctx.route('https://api.github.com/**', gh.handle)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
        # les « 404 » attendus : contrôle que la clé de lecture NE voit PAS le dépôt des données (sonde volontaire)
        SONDE = 'https://api.github.com/repos/Shogunric/studio-pilotage'
        pg.on('console', lambda m: m.type == 'error' and 'Failed to load resource' not in m.text and errs.append('CONSOLE ' + m.text))
        pg.on('response', lambda r: r.status >= 400 and r.url != SONDE and errs.append('HTTP %d %s' % (r.status, r.url)))
        async def sync():
            await pg.evaluate("document.querySelector('.mtop [data-act=sync]').click()"); await pg.wait_for_timeout(1800)
        async def toast(): return await pg.text_content('#tmsg')
        async def fermer(): await pg.evaluate("(()=>{const b=document.querySelector('[data-act=tir-close]');if(b)b.click()})()")
        await pg.goto(U); await pg.fill('#g-pw', 'motdepasse1'); await pg.fill('#g-pw2', 'motdepasse1'); await pg.click('[data-act=g-creer]')
        await pg.wait_for_selector('#g-tok', timeout=20000); await pg.fill('#g-owner', 'Shogunric'); await pg.fill('#g-tok', CLE_ECRITURE); await pg.fill('#g-tokj', CLE_LECTURE); await pg.click('[data-act=g-connecter]')
        await pg.wait_for_selector('#app:not([hidden])', timeout=20000); await pg.wait_for_timeout(1500)
        note('protocole v4 écrit dans le dépôt (v3 jusqu’en 1.4.3)', 'protocole v4' in gh.files.get('LISEZMOI-AGENTS.md', b'').decode())
        await pg.click('.vide [data-act=agents-def]'); await pg.wait_for_timeout(300)
        await pg.click('.vide [data-act=jeu-new]'); await pg.fill('#f-nom', 'DriftLAND Test'); await pg.fill('#f-depot', 'Shogunric/jeu-test')
        note('modèle Standard proposé par défaut', await pg.input_value('#f-modele') == 'standard')
        await pg.click('[data-act=m-ok]'); await pg.wait_for_timeout(2500)
        T = taches(); note('modèle : 18 tâches créées (17 + « Test en jeu dans Unity (vous) » depuis 1.5.0)', len(T) == 18, len(T))
        integ = tache('Intégration des assets dans Unity'); note('dépendances du modèle reprises', integ and len(integ['dependDe']) == 4)
        jid = [k for k in gh.files if k.startswith('jeux/')][0][5:-5]
        await pg.goto(U + '#jeu-' + jid); await pg.wait_for_timeout(300)
        await pg.click('[data-act=tache-new]'); await pg.fill('#n-titre', 'Animation de course'); await pg.select_option('#n-comp', 'Animation'); await pg.click('[data-act=m-ok]'); await pg.wait_for_timeout(200)
        await pg.click('[data-act=auto-jeu]'); await pg.wait_for_timeout(2500)
        M = missions()
        anim = tache('Animation de course'); note('attribution : pas d’agent non compétent pour une tâche Animation', anim['mission'] == '' and 'Animation' in anim['attente'])
        vis = tache('Écrire la vision et les objectifs'); note('attribution : tâche racine attribuée', vis['mission'] != '')
        note('attribution : tâche dépendante non attribuée tant que sa dépendance n’est pas finie', tache('Établir la feuille de route')['mission'] == '')
        note('attribution : uniquement des missions de production, « À lancer »', all(m['type'] == 'production' and m['statut'] == 'a_faire' for m in M.values()))
        # saut d'étape refusé (glisser du backlog vers Validation)
        src = pg.locator('.board .col[data-col=backlog] .card').first; dst = pg.locator('.board .col[data-col=validation] .cards')
        await src.scroll_into_view_if_needed(); sb = await src.bounding_box(); db = await dst.bounding_box()
        await pg.mouse.move(sb['x'] + 20, sb['y'] + 15); await pg.mouse.down(); await pg.mouse.move(sb['x'] + 40, sb['y'] + 30, steps=3); await pg.mouse.move(db['x'] + 40, db['y'] + 15, steps=10); await pg.mouse.up(); await pg.wait_for_timeout(300)
        note('glisser-déposer : saut d’étape refusé', 'audit' in (await toast()), await toast())
        note('aucune tâche validée ou terminée sans travail', await pg.locator('.board .col[data-col=termine] .card').count() == 0 and await pg.locator('.board .col[data-col=validation] .card').count() == 0)
        # mission de la vision : rapport FAIL, correction, puis PASS
        mv = vis['mission']; await pg.evaluate("location.hash='missions'"); await pg.wait_for_timeout(200)
        await pg.click(f'[data-open="m:{mv}"]'); await pg.wait_for_selector('#drawer [data-act=m-rapport]')
        note('pas de bouton « valider » sur une mission', await pg.locator('#drawer [data-act=m-valider]').count() == 0)
        await pg.fill('#r-txt', 'Vision incomplète\nRÉSULTAT : FAIL'); await pg.click('[data-act=m-rapport]'); await pg.wait_for_timeout(2300)
        note('rapport FAIL : la tâche reste en production', tache('Écrire la vision et les objectifs')['etape'] == 'production')
        await pg.fill('#m-corr', 'Ajoute les objectifs chiffrés'); await pg.click('[data-act=mc-corriger]'); await pg.wait_for_timeout(300)
        await pg.fill('#r-txt', 'Vision complète, voir https://github.com/Shogunric/jeu-test/pull/7\nRÉSULTAT : PASS'); await pg.click('[data-act=m-rapport]'); await pg.wait_for_timeout(2500)
        t = tache('Écrire la vision et les objectifs'); M = missions()
        aud = [m for m in M.values() if m['type'] == 'audit' and m['tache'] == t['id']]
        note('rapport PASS : tâche en audit + un audit créé', t['etape'] == 'audit' and len(aud) == 1)
        prod = M['missions/' + mv + '.json']
        note('audit indépendant (autre agent que le producteur)', aud and aud[0]['agent'] != prod['agent'])
        note('tentative 2 après correction, et l’audit vise la tentative 2', prod['tentative'] == 2 and aud and aud[0]['cible']['tentative'] == 2)
        # vérification de la PR (dossiers limités, auteur)
        ag = prod['agent']; a = gh.get('agents/' + ag + '.json'); a['perimetre']['dossiers'] = ['Assets/Scripts/']; a['perimetre']['actions'] = sorted(set(a['perimetre']['actions']) | {'ecrire', 'branche', 'pr'}); a['compteGithub'] = 'codex-bot'; a['maj'] = a['maj'] + 1; gh.put('agents/' + ag + '.json', a)
        await sync(); await fermer()
        await pg.evaluate("location.hash='missions'"); await pg.wait_for_timeout(200); await pg.click('[data-fm=actives]')
        await pg.click(f'#page [data-open="m:{mv}"]'); await pg.wait_for_selector('#drawer [data-act=m-verif]'); await pg.click('[data-act=m-verif]'); await pg.wait_for_timeout(900)
        v = await pg.text_content('#drawer .box .callout'); note('contrôle de la PR : fichier hors périmètre et mauvais auteur détectés', 'Hors périmètre' in v and 'codex-bot' in v, v[:120])
        await pg.wait_for_timeout(2000)
        note('contrôle de la PR : le commit trouvé périme l’audit lancé sans commit', missions()['missions/' + aud[0]['id'] + '.json']['statut'] == 'obsolete')
        # 1.4.2 : une PR non conforme se corrige par une nouvelle tentative du producteur, qui livre un nouveau commit
        await pg.fill('#m-corr', 'Ne modifie que Assets/Scripts et signe avec le compte codex-bot'); await pg.click('[data-act=mc-corriger]'); await pg.wait_for_timeout(300)
        gh.pr(7, ['Assets/Scripts/Menu.cs'], head='mission/abc-test', user='codex-bot', sha='c0ffee0000000000000000000000000000000002')
        await pg.fill('#m-br', 'mission/abc-test'); await pg.press('#m-br', 'Tab'); await pg.wait_for_timeout(300)
        await pg.fill('#r-txt', 'PR corrigée https://github.com/Shogunric/jeu-test/pull/7 commit c0ffee0000000000000000000000000000000002\nRÉSULTAT : PASS'); await pg.click('[data-act=m-rapport]'); await pg.wait_for_timeout(400)
        await pg.click('[data-act=m-verif]'); await pg.wait_for_timeout(900)
        v = await pg.text_content('#drawer .box .callout'); note('contrôle de la PR corrigée : conforme', 'Contrôle réussi' in v, v[:160])
        await pg.wait_for_timeout(2000)
        M = missions(); aud2 = [m for m in M.values() if m['type'] == 'audit' and m['tache'] == t['id'] and m['statut'] != 'obsolete']
        note('nouveau rapport du producteur : un nouvel audit vise le nouveau commit', len(aud2) == 1 and aud2[0]['cible']['commit'].endswith('0002') and aud2[0]['cible']['tentative'] == 3, [(m['statut'], m['cible']) for m in aud2])
        await fermer(); await pg.click(f'#page [data-open="m:{aud2[0]["id"]}"]'); await pg.wait_for_selector('#drawer [data-act=m-rapport]')
        await pg.fill('#r-txt', 'Conforme au GDD\nRÉSULTAT : PASS'); await pg.click('[data-act=m-rapport]'); await pg.wait_for_timeout(300)
        await fermer()
        await pg.evaluate("location.hash='validations'"); await pg.wait_for_timeout(300)
        note('À décider : tâche prête à valider', await pg.locator('#page [data-act=val-ok]').count() == 1)
        # 1.5.0 : « Valider » ouvre d'abord la recette dans Unity ; tout doit être coché
        await pg.click('#page [data-act=val-ok]'); await pg.wait_for_selector('#mbody input[name=rc-p]')
        npts = await pg.locator('#mbody input[name=rc-p]').count()
        await pg.click('[data-act=m-ok]'); await pg.wait_for_timeout(300)
        ee = await pg.text_content('#m-err') or ''; ouvert = await pg.locator('#modal:not([hidden])').count()
        note('recette : refusée tant que tous les points ne sont pas cochés (%d points)' % npts, 'Cochez tous les points' in ee and ouvert == 1 and npts == 4, (ee, ouvert, npts))
        for i in range(npts): await pg.check('#mbody input[name=rc-p] >> nth=%d' % i)
        await pg.click('[data-act=m-ok]'); await pg.wait_for_timeout(2500)
        note('validation humaine → terminé', tache('Écrire la vision et les objectifs')['etape'] == 'termine')
        await pg.evaluate(f"location.hash='jeu-{jid}'"); await pg.wait_for_timeout(300); await pg.click('[data-act=auto-jeu]'); await pg.wait_for_timeout(2500)
        note('dépendance terminée → tâche suivante attribuée', tache('Établir la feuille de route')['mission'] != '')
        # modifications simultanées (fusion champ par champ)
        cible = tache('Équilibrage'); path = 'taches/' + cible['id'] + '.json'
        await pg.evaluate("document.querySelector('input[name=mode-t][value=liste]').click()"); await pg.wait_for_timeout(300)
        await pg.click(f'table.tl-t tr[data-id="{cible["id"]}"] td.nm'); await pg.wait_for_selector('#drawer textarea.ttl')
        await pg.fill('#drawer textarea.ttl', 'Équilibrage des armes')
        r = gh.get(path); r['priorite'] = 'urgente'; r['fil'].append({'id': 'agentx', 'date': r['maj'] + 5, 'qui': 'Codex', 'texte': 'Rapport : courbes prêtes', 'type': 'a'}); r['maj'] = r['maj'] + 5; gh.put(path, r)
        await pg.click('#drawer [data-act=tir-close]'); await pg.wait_for_timeout(3500)
        f = gh.get(path); note('fusion : titre local + priorité et note de l’agent gardés', f['titre'] == 'Équilibrage des armes' and f['priorite'] == 'urgente' and any(x['id'] == 'agentx' for x in f['fil']))
        await pg.wait_for_timeout(300)
        await pg.locator('table.tl-t [data-sel]').nth(0).check(); await pg.wait_for_timeout(100); await pg.locator('table.tl-t [data-sel]').nth(1).check(); await pg.wait_for_timeout(100)
        await pg.select_option('#b-pri', 'haute'); await pg.wait_for_timeout(200)
        await pg.select_option('#b-etape', 'termine'); await pg.wait_for_timeout(200); t2 = await toast(); note('actions groupées : passage à Terminé refusé', 'refusée' in t2, t2[:60])
        await pg.click('[data-act=b-aucun]')
        for ti, d0, d1 in [('Équilibrage des armes', '2026-12-14', '2026-12-20'), ('Décrire le gameplay et les mécaniques', '2026-12-10', '2026-12-18'), ('Style graphique et références', '2026-12-16', '2026-12-28')]:
            x = tache(ti)
            await pg.click(f'table.tl-t tr[data-id="{x["id"]}"] td.nm'); await pg.wait_for_selector('#t-deb'); await pg.fill('#t-deb', d0); await pg.dispatch_event('#t-deb', 'change'); await pg.fill('#t-ech', d1); await pg.dispatch_event('#t-ech', 'change'); await pg.click('#drawer [data-act=tir-close]'); await pg.wait_for_timeout(150)
        await pg.evaluate("document.querySelector('input[name=mode-t][value=gantt]').click()"); await pg.wait_for_timeout(300)
        note('Gantt : 3 barres', await pg.locator('.gb').count() == 3); note('Gantt : conflit de dépendance signalé', await pg.locator('.gb.conflit').count() >= 1)
        await pg.evaluate("document.querySelector('input[name=mode-t][value=calendrier]').click()"); await pg.wait_for_timeout(300)
        note('calendrier : échéances affichées', await pg.locator('.cal .ev').count() >= 3)
        await pg.evaluate("document.querySelector('input[name=mode-t][value=colonnes]').click()")
        await pg.click('[data-onglet=github]'); await pg.wait_for_timeout(800)
        gz = await pg.text_content('#gh-zone')
        note('onglet GitHub du jeu (lu avec la clé de lecture) : branche non protégée signalée, PR listée', "n’est pas protégée" in gz and '#7' in gz, gz[:100])
        await pg.click('[data-onglet=taches]')
        from PIL import Image; Image.new('RGB', (300, 200), (200, 120, 60)).save('/tmp/cap-test.png')
        await pg.evaluate("location.hash='biblio'"); await pg.wait_for_timeout(200); await pg.click('#page [data-act=asset-new]')
        await pg.fill('#as-nom', 'Garage japonais'); await pg.select_option('#as-cat', 'Bâtiments'); await pg.fill('#as-tri', '12500'); await pg.set_input_files('#as-file', '/tmp/cap-test.png'); await pg.wait_for_timeout(400)
        await pg.click('[data-act=m-ok]'); await pg.wait_for_timeout(3000)
        note('bibliothèque : asset + capture dans le dépôt', any(k.startswith('medias/') for k in gh.files) and any(k.startswith('assets/') for k in gh.files))
        note('bibliothèque : vignette affichée', await pg.locator('.vign.img').count() == 1)
        await pg.keyboard.press('Control+k'); await pg.fill('#rg-q', 'garage'); await pg.wait_for_timeout(400); note('recherche globale', 'Garage japonais' in await pg.text_content('#rg-res')); await pg.keyboard.press('Escape')
        mid = tache('Établir la feuille de route')['mission']; mp = 'missions/' + mid + '.json'; mo = gh.get(mp); mo['statut'] = 'en_cours'; mo['verrou'] = {'par': mo['agent'], 'run': 'run-42', 'jusqua': 9999999999999}; mo['executions'].append({'id': 'run-42', 'run': 'run-42', 'agent': mo['agent'], 'tentative': 1, 'debut': 1765800000000, 'statut': 'en_cours'}); mo['maj'] += 10; gh.put(mp, mo)
        await sync(); await pg.evaluate("location.hash='missions'"); await pg.wait_for_timeout(200); await pg.click(f'#page [data-open="m:{mid}"]'); await pg.wait_for_timeout(300)
        note('verrou et exécution de l’orchestrateur affichés', 'run-42' in await pg.text_content('#drawer')); await fermer()
        await pg.evaluate("location.hash='agents'"); await pg.wait_for_timeout(300)
        note('agents : tableau d’activité affiché', await pg.locator('table.tl-t tbody tr').count() >= 3)
        await pg.evaluate(f"location.hash='jeu-{jid}'"); await pg.wait_for_timeout(300); await pg.click('.col[data-col=backlog] .card >> nth=0'); await pg.click('[data-act=t-del]'); await pg.wait_for_timeout(2200)
        note('corbeille : suppression douce sur GitHub', len([v for v in taches().values() if v.get('supprime')]) == 1)
        await pg.evaluate("location.hash='reglages'"); await pg.wait_for_timeout(200); await pg.click('[data-act=corbeille]'); await pg.click('[data-act=cb-rest]'); await pg.wait_for_timeout(2200)
        note('corbeille : restauration', not any(v.get('supprime') for v in taches().values()))
        await pg.keyboard.press('Escape')
        raw = await pg.evaluate("localStorage.getItem('dj-data')"); note('copie locale chiffrée', '"enc"' in raw and 'DriftLAND' not in raw)
        await pg.evaluate("location.hash='accueil'"); await pg.wait_for_timeout(300)
        await pg.evaluate("document.querySelector('.side [data-act=lock]').click()"); await pg.wait_for_selector('#g-pw')
        await pg.evaluate("localStorage.setItem('dj-data',JSON.stringify({v:1,jeux:[{id:'ancien1',nom:'Ancien jeu',etape:'demande'}],meta:{}}))")
        await pg.fill('#g-pw', 'motdepasse1'); await pg.click('[data-act=g-ouvrir]'); await pg.wait_for_selector('#app:not([hidden])', timeout=15000); await pg.wait_for_timeout(500)
        raw = await pg.evaluate("localStorage.getItem('dj-data')"); note('ancienne copie en clair rechiffrée', '"enc"' in raw)
        m = await b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); await m.route('https://api.github.com/**', gh.handle)
        await pg.evaluate("location.hash='reglages'"); await pg.wait_for_timeout(200); await pg.click('[data-act=appareil]'); lien = (await pg.text_content('#mbody .secret')).strip()
        mp_ = await m.new_page(); mp_.on('pageerror', lambda e: errs.append('MPAGEERR ' + str(e)))
        await mp_.goto(lien); await mp_.fill('#g-pw', 'motdepasse1'); await mp_.click('[data-act=g-rejoindre]'); await mp_.wait_for_selector('#app:not([hidden])', timeout=20000); await mp_.wait_for_timeout(3000)
        await mp_.goto(lien.split('#')[0] + '#jeu-' + jid); await mp_.wait_for_timeout(500)
        await mp_.click('[data-onglet=github]'); await mp_.wait_for_timeout(900)
        note('téléphone ajouté par QR : la clé de lecture suit (onglet GitHub lisible)', '#7' in (await mp_.text_content('#gh-zone') or ''))
        await mp_.click('[data-onglet=taches]'); await mp_.evaluate("document.querySelector('input[name=mode-t][value=liste]').click()"); await mp_.wait_for_timeout(300)
        sw = await mp_.evaluate('document.documentElement.scrollWidth'); note('téléphone : pas de défilement horizontal', sw <= 390, sw)
        await mp_.goto(lien.split('#')[0] + '#missions'); await mp_.wait_for_timeout(400)
        sw = await mp_.evaluate('document.documentElement.scrollWidth'); note('téléphone : onglets des missions sans défilement horizontal de la page', sw <= 390, sw)
        note('aucune erreur JavaScript, console ou réseau inattendue', len(errs) == 0, errs[:3])
        await b.close()
    srv.shutdown()

if __name__ == '__main__':
    try: asyncio.run(main())
    except Exception: bloque('Exécution du parcours', traceback.format_exc()[-400:])
    nb = {k: sum(1 for r in RES if r['statut'] == k) for k in ('PASS', 'FAIL', 'BLOCKED')}
    with open(os.path.join(ICI, 'resultats-parcours.json'), 'w', encoding='utf-8') as f:
        json.dump({'version': '1.4.1', 'date': time.strftime('%Y-%m-%d %H:%M'), 'totaux': nb, 'tests': RES}, f, ensure_ascii=False, indent=1)
    for r in RES: print('%-7s %s%s' % (r['statut'], r['test'], ('  — ' + r['detail']) if r['statut'] != 'PASS' else ''))
    print('\nTOTAL : %d PASS · %d FAIL · %d BLOCKED' % (nb['PASS'], nb['FAIL'], nb['BLOCKED']))
    sys.exit(0 if nb['FAIL'] == 0 and nb['BLOCKED'] == 0 else 1)
