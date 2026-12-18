#!/usr/bin/env python3
# Test du bandeau « Mettre à jour » (ui.js, commun aux 4 applis) avec un VRAI service worker dans Chromium.
# Lancement : python3 tests/test_maj.py [DOSSIER_DE_L_APPLI]   (par défaut : cette appli)
# L'appli est copiée dans un dossier temporaire ; on y publie deux fausses nouvelles versions en modifiant sw.js.
import asyncio, os, re, sys, shutil, tempfile, threading, functools, http.server, socketserver, json, time, traceback
from playwright.async_api import async_playwright

ICI = os.path.dirname(os.path.abspath(__file__))
SOURCE = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.dirname(ICI)
RES = []
def note(desc, ok, detail=''): RES.append({'statut': 'PASS' if ok else 'FAIL', 'test': desc, 'detail': str(detail)[:300]})

PAGE = '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Essai</title><script src="ui.js"></script></head><body><h1>Essai mise à jour</h1><script src="maj-essai.js"></script></body></html>'
SCRIPT = "window.addEventListener('ui-avant-maj',()=>sessionStorage.setItem('avantMaj',String(Date.now())));navigator.serviceWorker.register('sw.js');"

def serveur(rac):
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
        def end_headers(self):
            self.send_header('Cache-Control', 'no-cache'); super().end_headers()
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(H, directory=rac)); srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start(); return srv

def publier(rac, ver):
    p = os.path.join(rac, 'sw.js'); s = open(p).read()
    s2 = re.sub(r"const CACHE='([a-z-]+)-[\d.]+';", lambda m: "const CACHE='%s-%s';" % (m.group(1), ver), s, count=1)
    assert s2 != s; open(p, 'w').write(s2)
    return re.search(r"const CACHE='([^']+)'", s2).group(1)

async def main():
    rac = tempfile.mkdtemp(prefix='maj-'); dst = os.path.join(rac, 'app')
    shutil.copytree(SOURCE, dst, ignore=shutil.ignore_patterns('.git', 'tests', 'fabrication', 'src'))
    open(os.path.join(dst, 'essai.html'), 'w').write(PAGE); open(os.path.join(dst, 'maj-essai.js'), 'w').write(SCRIPT)
    srv = serveur(dst); U = 'http://localhost:%d/essai.html' % srv.server_address[1]; erreurs = []
    nom = re.search(r"const CACHE='([a-z-]+)-", open(os.path.join(dst, 'sw.js')).read()).group(1)
    async with async_playwright() as p:
        nav = await p.chromium.launch(); ctx = await nav.new_context(); pg = await ctx.new_page()
        pg.on('pageerror', lambda e: erreurs.append(str(e)))
        await pg.goto(U)
        await pg.wait_for_function("!!navigator.serviceWorker.controller", timeout=20000)
        await pg.wait_for_timeout(500)
        note('%s : première installation, pas de bandeau' % nom, await pg.locator('#ui-maj').count() == 0)
        v1 = publier(dst, '9.9.9')
        await pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))")   # comme un retour sur l'appli
        try: await pg.wait_for_selector('#ui-maj', timeout=20000); vu = True
        except Exception: vu = False
        txt = await pg.text_content('#ui-maj') if vu else ''
        note('%s : nouvelle version publiée → au retour sur l’appli, bandeau « Mettre à jour »' % nom, vu and 'Nouvelle version' in txt and 'Mettre à jour' in txt, txt)
        async with pg.expect_navigation(timeout=15000):
            await pg.click('#ui-maj .ui-maj-ok')
        await pg.wait_for_function("!!navigator.serviceWorker.controller", timeout=20000)
        etat = await pg.evaluate("(async()=>({avant:sessionStorage.getItem('avantMaj'),caches:(await caches.keys()).filter(k=>k.startsWith('%s-')),bandeau:!!document.getElementById('ui-maj')}))()" % nom)
        note('%s : « Mettre à jour » fait enregistrer les données, recharge, et la nouvelle version est seule en place' % nom, etat['avant'] and etat['caches'] == [v1] and not etat['bandeau'], etat)
        v2 = publier(dst, '9.9.10')
        await pg.evaluate("window.MARQUE=1;UI_MAJ.verifier()")
        try: await pg.wait_for_selector('#ui-maj', timeout=20000); vu = True
        except Exception: vu = False
        if vu: await pg.click('#ui-maj .ui-maj-x'); await pg.wait_for_timeout(300)
        reste = await pg.evaluate("({m:window.MARQUE,b:!!document.getElementById('ui-maj')})")
        note('%s : « × » (plus tard) ferme le bandeau sans recharger' % nom, vu and reste == {'m': 1, 'b': False}, (vu, reste))
        await pg.goto(U); await pg.wait_for_timeout(800)
        k = await pg.evaluate("(async()=>(await caches.keys()).filter(k=>k.startsWith('%s-')))()" % nom)
        note('%s : à la réouverture suivante, la nouvelle version est utilisée' % nom, k == [v2], k)
        note('%s : aucune erreur JavaScript' % nom, not erreurs, erreurs[:3])
        await nav.close()
    srv.shutdown(); shutil.rmtree(rac, ignore_errors=True)

if __name__ == '__main__':
    try: asyncio.run(main())
    except Exception: RES.append({'statut': 'BLOCKED', 'test': 'Exécution', 'detail': traceback.format_exc()[-600:]})
    nb = {k: sum(1 for r in RES if r['statut'] == k) for k in ('PASS', 'FAIL', 'BLOCKED')}
    for r in RES: print('%-7s %s%s' % (r['statut'], r['test'], ('  — ' + r['detail']) if r['statut'] != 'PASS' else ''))
    print('\nTOTAL : %d PASS · %d FAIL · %d BLOCKED' % (nb['PASS'], nb['FAIL'], nb['BLOCKED']))
    sys.exit(0 if nb['FAIL'] == 0 and nb['BLOCKED'] == 0 else 1)
