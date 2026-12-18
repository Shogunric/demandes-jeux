#!/usr/bin/env python3
# Tests de la version 1.5.0 (nouvelle identité + 5 fonctions).
# N1 noms et identité · N2 cahier des charges (GDD) · N3 bibliothèque dans les consignes · N4 agent de secours (quota)
# N5 recette Unity · N6 tâches « Test en jeu (vous) » · N7 images du PC (scan) · N8 données et protocole v4
# Lancement : python3 tests/test_v150.py   (voir tests/LISEZMOI.md) — résultats : tests/resultats-1.5.0.json
import asyncio, json, os, sys, time, traceback, hashlib

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
from fakegh import FakeGH, CLE_ECRITURE, CLE_LECTURE, JEU
from test_v141 import serveur, PREP, LIB, VERSION, PROTO
from playwright.async_api import async_playwright

RES = []
def note(defaut, desc, ok, detail=''): RES.append({'statut': 'PASS' if ok else 'FAIL', 'defaut': defaut, 'test': desc, 'detail': str(detail)[:400]})
def bloque(defaut, desc, raison): RES.append({'statut': 'BLOCKED', 'defaut': defaut, 'test': desc, 'detail': str(raison)[:3000]})

LIB5 = LIB + r"""
const livrer=(t,agent)=>{const P=D.attribuer(t,agent||DEV,'manuel','production');if(typeof P==='string')throw new Error(P);P.branche='mission/test';D.commande(P,'envoyee');D.rapport(P,'Travail fait\nRÉSULTAT : PASS','PASS');return P};
const passer=t=>{const A=D.auditActif(t);D.rapport(A,'Conforme\nRÉSULTAT : PASS','PASS');return A};
const attendre=ms=>new Promise(r=>setTimeout(r,ms));
"""
def js(corps): return "(async()=>{" + LIB5 + corps + "})()"

# ---------- un long cahier des charges : 6 parties de 3000 caractères, chacune avec son repère ----------
def partie(titre, mot, repere):
    return '## ' + titre + '\n' + repere + ' ' + (('Texte sur ' + mot + ' et ses règles. ') * 110) + '\n'
GDD_LONG = '# Onslaught\nIntroduction du jeu de stratégie. REPERE_INTRO\n\n' + ''.join([
    partie('Économie', 'les ressources, le bois et la pierre', 'REPERE_ECO'),
    partie('Troupes', 'les archers et l’infanterie', 'REPERE_TROUPES'),
    partie('Diplomatie', 'les alliances entre nations', 'REPERE_DIPLO'),
    partie('Cartes', 'les régions et les reliefs', 'REPERE_CARTES'),
    partie('Interface', 'les menus et le HUD', 'REPERE_UI'),
    partie('Sons', 'la musique et les bruitages', 'REPERE_SONS')])

N2 = r"""const o={},j=D.vivant('jeux',J);
j.gdd='# Concept\nUn jeu de course arcade. REPERE_COURT';j.gddFichier='';
const t=tache('Modéliser la voiture',{competence:'Code'});const m=D.attribuer(t,DEV,'manuel','production');
o.court=D.consignes(m);
j.gdd=window.GDD_LONG;const t2=tache('Équilibrer les archers de l’infanterie',{competence:'Code',description:'Dégâts des archers contre l’infanterie'});const m2=D.attribuer(t2,DEV,'manuel','production');
const c=D.consignes(m2),i=c.indexOf('## Cahier des charges (GDD)'),k=c.indexOf('## Bibliothèque');
o.long=c;o.partGdd=c.slice(i,k);o.sections=D.sectionsGdd(window.GDD_LONG).map(s=>s.titre);
j.gddFichier='Docs/GDD.md';o.avecFichier=D.consignes(m2);
return o"""

N3 = r"""const o={};D.DB.studio.dossierImages='D:\\StudioIA\\Bibliotheque';D.marquer('studio');
const mk=(id,x)=>{D.DB.assets.set(id,D.nAsset(Object.assign({version:'1.0',projets:[J]},x),id));D.marquer('assets',id)};
mk('as-archer',{nom:'Archer franc',categorie:'Personnages',chemin:'Personnages/Archer',statut:'valide',tags:['archer','troupe'],fichiers:[{nom:'T1.png',octets:2400000,empreinte:'b'.repeat(64)}]});
mk('as-char',{nom:'Vieux char',categorie:'Véhicules',statut:'obsolete',tags:['archer']});
mk('as-son',{nom:'Cri de guerre',categorie:'Audio',statut:'valide',tags:['cri']});
const t=tache('Modéliser les archers francs',{competence:'Graphismes 3D'});const A=D.vivants('agents').find(a=>a.id===GD);
const m=D.attribuer(t,DEV,'manuel','production');o.c=D.consignes(m);
const t2=tache('Revoir les archers',{competence:'Code'});const P=livrer(t2);const au=D.auditActif(t2);o.audit=au?D.consignes(au):'';
return o"""

N4 = r"""const o={};
const ag=x=>{const id='ag-'+x.nom.toLowerCase();D.DB.agents.set(id,D.nAgent(x,id));D.marquer('agents',id);return id};
/* production pas commencée chez Codex (moteur codex), production en cours chez Codex, audit pas commencé chez le Relecteur (chatgpt) d'un travail produit par le Directeur */
const t1=tache('Q à faire');const m1=D.attribuer(t1,DEV,'manuel','production');
const t2=tache('Q en cours');const m2=D.attribuer(t2,DEV,'manuel','production');D.commande(m2,'envoyee');
const t3=tache('Q audit',{competence:'Coordination'});const P3=livrer(t3,GD);const a3=D.auditActif(t3);
const SEC=ag({nom:'Secours',type:'claude',competences:['Code','Tests'],perimetre:{jeux:['*'],actions:['lire','ecrire','branche','pr'],dossiers:['Assets/Scripts']}});
o.avant={m1:m1.agent,m2:m2.agent,a3:a3&&a3.agent,p3:P3.agent};window.Q_={m1:m1.id,m2:m2.id,a3:a3&&a3.id,SEC,t1:t1.id};
await D.synchro();return o"""

N5 = r"""const o={};D.DB.studio.recette=D.RECETTE_DEF.slice();D.marquer('studio');
/* sans pull request : une seule case ; avec pull request : la liste complète des Réglages */
const t=tache('R sans PR');const P=livrer(t);passer(t);
o.points=D.pointsRecette(t);o.refus=D.peutAller(t,'termine');o.valider=D.validerTache(t);o.etape=t.etape;
const u=tache('R avec PR');const PU=livrer(u);PU.pr='https://github.com/Shogunric/jeu-test/pull/7';o.pointsPR=D.pointsRecette(u).length;
/* recette enregistrée puis travail changé : elle ne vaut plus */
const v=tache('R périmée');const PV=livrer(v);passer(v);D.enregistrerRecette(v,D.pointsRecette(v),'ok');o.vAvant=D.recetteValide(v);
D.commande(PV,'corriger','encore');o.vApres=D.recetteValide(v);o.vTentative=PV.tentative;
/* recette incomplète : refusée */
const w=tache('R incomplète');livrer(w);passer(w);D.DB.studio.recette=['Point A','Point B'];D.marquer('studio');
const PW=D.prodCourante(w);PW.pr='https://github.com/Shogunric/jeu-test/pull/8';
D.enregistrerRecette(w,['Point A'],'');o.wIncomplete=D.recetteValide(w);D.enregistrerRecette(w,['Point A','Point B'],'');o.wComplete=D.recetteValide(w);
/* liste vide : pas de recette */
D.DB.studio.recette=[];o.videOk=D.recetteValide(t)&&D.peutAller(t,'termine')==='';
D.DB.studio.recette=D.RECETTE_DEF.slice();D.marquer('studio');
window.R_={t:t.id};await D.synchro();return o"""

N6 = r"""const o={};D.DB.studio.recette=D.RECETTE_DEF.slice();
o.deviner=[D.deviner('Tester sur PC'),D.deviner('Tester sur téléphone'),D.deviner('Corriger les bugs trouvés'),D.deviner('Faire un prototype jouable')];
const avant=tache('T6 avant');const t=tache('Test en jeu du menu',{competence:D.COMP_VOUS});t.dependDe=[avant.id];D.marquer('taches',t.id);
o.choisir=D.choisirAgent(t,'production');
const nb0=D.missionsDe(t.id).length;D.attributionAuto([t]);o.missions=D.missionsDe(t.id).length-nb0;o.attente=t.attente;
o.refusDep=D.peutAller(t,'termine');
avant.etape='termine';D.marquer('taches',avant.id);
o.refusRecette=D.peutAller(t,'termine');o.points=D.pointsRecette(t).length;
const mod=D.nStudio({}).modeles[0];o.modele=mod.taches.length;const ti=mod.taches.findIndex(x=>x.c===D.COMP_VOUS);o.modeleTest=ti>=0?mod.taches[ti].t:'';o.distribDep=mod.taches.find(x=>x.t==='Builds et publication').d.includes(ti);
o.agentForm=null;window.T6={t:t.id};await D.synchro();return o"""

# ---------- faux dossier du PC pour le scan (showDirectoryPicker simulé) ----------
SCAN_PREP = r"""(async()=>{
  const png=c=>new Promise(r=>{const cv=document.createElement('canvas');cv.width=64;cv.height=96;const x=cv.getContext('2d');x.fillStyle=c;x.fillRect(0,0,64,96);cv.toBlob(b=>r(b),'image/png')});
  const F=async(nom,c)=>new File([await png(c)],nom,{type:'image/png'});
  const fic=f=>({kind:'file',name:f.name,getFile:async()=>f});
  const dir=(name,E)=>({kind:'directory',name,async *entries(){for(const k of Object.keys(E))yield [k,E[k]]}});
  const hex=async f=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('');
  window.FS={F,fic,dir,hex,png};
  const a1=await F('T1.png','#a33'),a2=await F('T2.png','#3a3'),i1=await F('T1.png','#33a'),s1=await F('Muraille.png','#999');
  window.SCAN1={a1:await hex(a1),a2:await hex(a2),i1:await hex(i1)};
  window.ROOT1=dir('Bibliotheque',{Img:dir('Img',{Francs:dir('Francs',{ARCH:dir('ARCH',{CARDS:dir('CARDS',{'T1.png':fic(a1),'T2.png':fic(a2)}),ICONS:dir('ICONS',{'T1.png':fic(i1)})})})}),
    Batiments:dir('Batiments',{'Muraille.png':fic(s1),'notes.txt':fic(new File(['texte'],'notes.txt'))}),'.git':dir('.git',{'x.png':fic(a1)})});
  const b1=await F('T1.png','#fa0'),b3=await F('T3.png','#0af');window.SCAN2={b1:await hex(b1)};
  window.ROOT2=dir('Bibliotheque',{Img:dir('Img',{Francs:dir('Francs',{ARCH:dir('ARCH',{CARDS:dir('CARDS',{'T1.png':fic(b1),'T3.png':fic(b3)}),ICONS:dir('ICONS',{'T1.png':fic(i1)})})})})});
  window.showDirectoryPicker=async()=>window.ROOT_ACTUEL;return true})()"""

async def main():
    srv, port = serveur(); U = 'http://localhost:%d/index.html?tests' % port
    gh = FakeGH(); erreurs = []
    async with async_playwright() as p:
        nav = await p.chromium.launch()
        ctx = await nav.new_context(viewport={'width': 1400, 'height': 900})
        await ctx.route('https://api.github.com/**', gh.handle)
        pg = await ctx.new_page(); pg.on('pageerror', lambda e: erreurs.append(str(e)))
        ev = pg.evaluate
        async def fermer_tout():
            await ev("(()=>{DJT.fermerModal();const b=document.querySelector('[data-act=tir-close]');if(b)b.click()})()")
        await pg.goto(U)
        await pg.fill('#g-pw', 'motdepasse1'); await pg.fill('#g-pw2', 'motdepasse1'); await pg.click('[data-act=g-creer]')
        await pg.wait_for_selector('#g-tokj', timeout=30000)
        await pg.fill('#g-owner', 'Shogunric'); await pg.fill('#g-tok', CLE_ECRITURE); await pg.fill('#g-tokj', CLE_LECTURE); await pg.click('[data-act=g-connecter]')
        await pg.wait_for_selector('#app:not([hidden])', timeout=30000)
        await ev("DJT.synchro()")

        # ============ N8 (début) : nouvelles valeurs par défaut, avant toute préparation ============
        st = await ev("({r:DJT.DB.studio.recette,d:DJT.DB.studio.dossierImages,vide:DJT.nStudio({recette:[]}).recette,ancien:DJT.nStudio({v:3}).recette.length})")
        note('N8', 'Recette Unity proposée par défaut (4 points) ; une liste vidée exprès reste vide ; une ancienne config v3 reçoit la liste par défaut', len(st['r']) == 4 and st['d'] == '' and st['vide'] == [] and st['ancien'] == 4, st)
        T = await ev(PREP); J = T['J']

        # ============ N1 : noms, identité, version ============
        await ev("location.hash='jeux'"); await pg.wait_for_timeout(200); await ev("location.hash='accueil'"); await pg.wait_for_timeout(400)
        nav_txt = await pg.text_content('#app nav') if await pg.locator('#app nav').count() else await pg.text_content('#app')
        h1 = (await pg.text_content('#page h1') or '').strip()
        noms = ['Salle de contrôle', 'À décider', 'Chaîne de production', 'Le plateau', 'Journal']
        note('N1', 'Version ' + VERSION + ' ; menus renommés : ' + ', '.join(noms), await ev("DJT.APPV") == VERSION and all(n in nav_txt for n in noms) and h1.startswith('Salle de contrôle'), (h1, [n for n in noms if n not in nav_txt]))
        chaine = await pg.locator('#page .chain .st').count()
        note('N1', 'Salle de contrôle : chaîne de production en 5 étapes, « À décider » et « Le plateau » sur la même page', chaine == 5 and await pg.locator('#page .poste').count() >= 3, chaine)
        r = await ev(js("const t=tache('Puce');livrer(t);passer(t);D.rendre(true);return t.id"))
        await ev("location.hash='taches'"); await pg.wait_for_timeout(300)
        puce = await ev("(()=>{const c=document.querySelector('#page .chip.q-PASS');return c?[c.textContent,c.title]:null})()")
        note('N1', 'Résultats affichés « Réussi / À corriger / Bloqué » (valeurs PASS/FAIL/BLOCKED inchangées dans les données)', puce == ['Réussi', 'PASS'] and await ev("JSON.stringify(DJT.QR||null)") in ('null', '["PASS","FAIL","BLOCKED"]'), puce)
        await pg.click('#page .card >> nth=0'); await pg.wait_for_selector('#drawer .next')
        fiche = await ev("(()=>({next:!!document.querySelector('#drawer .next'),parc:document.querySelectorAll('#drawer .parc li').length,tech:!!document.querySelector('#drawer details.tech'),suppr:(document.querySelector('#drawer [data-act=t-del]')||{}).textContent||'',enTete:!!document.querySelector('#drawer .dhead [data-act=t-del]')}))()")
        note('N1', 'Fiche de tâche : « Prochaine étape », parcours en 5 étapes, détails techniques repliés, « Supprimer la tâche » en bas (plus dans l’en-tête)', fiche['next'] and fiche['parc'] == 5 and fiche['tech'] and 'Supprimer la tâche' in fiche['suppr'] and not fiche['enTete'], fiche)
        await fermer_tout()

        # ============ N2 : cahier des charges ============
        await ev("window.GDD_LONG=%s" % json.dumps(GDD_LONG))
        r = await ev(js(N2))
        note('N2', 'Cahier des charges court : donné en entier dans les consignes', 'REPERE_COURT' in r['court'] and '## Cahier des charges (GDD)' in r['court'])
        pg_ = r['partGdd']
        ok = ('### Sommaire' in pg_ and all(('- ' + s) in pg_ for s in ['Économie', 'Troupes', 'Diplomatie', 'Cartes', 'Interface', 'Sons'])
              and 'REPERE_INTRO' in pg_ and 'REPERE_TROUPES' in pg_ and 'REPERE_DIPLO' not in pg_ and 'REPERE_SONS' not in pg_ and len(pg_) < 14500)
        note('N2', 'Long cahier des charges (%d caractères) : sommaire complet + introduction + la partie utile à la tâche (Troupes), sans les parties sans rapport (Diplomatie, Sons), %d caractères au total' % (len(GDD_LONG), len(pg_)), ok, pg_[:300])
        note('N2', 'Fichier du cahier des charges indiqué : les agents reçoivent son chemin dans le dépôt du jeu', 'Docs/GDD.md' in r['avecFichier'] and 'Shogunric/jeu-test' in r['avecFichier'] and 'lis-le dans le dépôt' in r['avecFichier'])
        # formulaire du jeu : chemin refusé puis accepté
        await ev("location.hash='jeu-%s'" % J); await pg.wait_for_timeout(300)
        await pg.click('#page details.menu summary'); await pg.click('#page details.menu [data-act=jeu-edit]'); await pg.wait_for_selector('#f-gddf')
        await pg.fill('#f-gddf', '../secret.md'); await pg.click('[data-act=m-ok]'); await pg.wait_for_timeout(200)
        e1 = await pg.text_content('#m-err')
        await pg.fill('#f-gddf', 'Docs/GDD.md'); await pg.click('[data-act=m-ok]'); await pg.wait_for_timeout(300)
        note('N2', 'Fiche du jeu : un chemin qui sort du dépôt est refusé, « Docs/GDD.md » est enregistré', 'chemin dans le dépôt' in (e1 or '') and await ev("DJT.vivant('jeux','%s').gddFichier" % J) == 'Docs/GDD.md', e1)
        # import depuis le dépôt du jeu : fichier de plus de 1 Mo (lu par le blob, comme sur GitHub), clé de lecture seulement
        gros = ('# Onslaught GDD\n' + GDD_LONG * 32).encode()
        gh.jeufichiers['Docs/GDD.md'] = gros; n0 = len(gh.log)
        await pg.click('[data-onglet=gdd]'); await pg.wait_for_timeout(200)
        await pg.click('[data-act=gdd-import]')
        try: await pg.wait_for_selector('#modal:not([hidden]) [data-act=m-ok]', timeout=8000)
        except Exception: raise Exception('import : pas de confirmation ; message : %s ; erreurs : %s' % (await pg.text_content('#tmsg'), erreurs[:2]))
        titre = await pg.text_content('#mtitle'); await pg.click('[data-act=m-ok]'); await pg.wait_for_timeout(800)
        imp = await ev("(()=>{const j=DJT.vivant('jeux','%s');return {n:j.gdd.length,src:j.gddSource,debut:j.gdd.slice(0,15)}})()" % J)
        appels = [(m, pth, c) for (m, pth, c) in gh.log[n0:] if JEU in pth]
        note('N2', 'Import du cahier des charges depuis le dépôt du jeu (%d Ko, lu par le blob) : confirmation avant de remplacer le texte, contenu identique' % (len(gros) // 1024),
             titre and 'Remplacer' in titre and imp['n'] == len(gros.decode()) and imp['debut'] == '# Onslaught GDD' and imp['src'] and imp['src']['sha'] == gh.sha(gros), (titre, imp['n'], len(gros)))
        note('N2', 'L’import n’utilise que la clé de lecture des jeux (jamais la clé d’écriture)', appels and all(c == CLE_LECTURE for (_, _, c) in appels) and any('/git/blobs/' in pth for (_, pth, _) in appels), appels[:4])
        r = await ev(js("const m=D.vivants('missions').find(x=>x.titre.includes('archers'));return D.consignes(m).length"))
        note('N2', 'Même avec un cahier des charges de %d caractères, les consignes restent courtes (%d caractères)' % (len(gros), r), r < 20000, r)

        # ============ N3 : bibliothèque dans les consignes ============
        r = await ev(js(N3))
        c = r['c']
        note('N3', 'Consignes : règle « réutiliser, sinon adapter, sinon créer » et compte rendu de ce qui a été réutilisé', 'réutiliser, sinon adapter, sinon créer' in c and 'Réutiliser tel quel' in c and 'Dans ton rapport, indique ce que tu as réutilisé ou adapté' in c)
        note('N3', 'Consignes : l’asset utile (Archer franc) avec son dossier sur le PC ; l’asset obsolète est exclu', 'Archer franc' in c and 'D:\\StudioIA\\Bibliotheque/Personnages/Archer' in c and 'Vieux char' not in c, c[c.find('## Bibliothèque'):][:500])
        note('N3', 'Consignes : les images lourdes ne vont jamais dans Git', 'ne les ajoute jamais à Git' in c and 'ne les ajoute jamais à Git' in r['audit'] and 'aucune image lourde n’a été ajoutée à Git' in r['audit'])

        # ============ N4 : agent de secours quand un quota est épuisé ============
        r = await ev(js(N4))
        await ev("location.hash='agents'"); await pg.wait_for_timeout(300)
        await pg.click('[data-act=quota][data-id=codex]'); await pg.wait_for_selector('#q-d')
        await pg.fill('#q-d', '2099-01-01'); await pg.click('[data-act=m-ok]'); await pg.wait_for_timeout(300)
        msg = await pg.text_content('#tmsg')
        apres = await ev("(()=>{const q=window.Q_,g=id=>DJT.vivant('missions',id);return {m1:g(q.m1).agent,m2:g(q.m2).agent,a3:q.a3&&g(q.a3).agent,resp:DJT.vivant('taches',q.t1).responsable,SEC:q.SEC}})()")
        note('N4', 'Quota Codex épuisé : la mission pas encore commencée passe à un agent de secours compétent ; la mission en cours n’est pas touchée', apres['m1'] == apres['SEC'] and apres['resp'] == apres['SEC'] and apres['m2'] == r['avant']['m2'] and 'agent de secours' in (msg or ''), (apres, msg))
        await pg.click('#tundo'); await pg.wait_for_timeout(300)
        und = await ev("(()=>{const q=window.Q_;return {m1:DJT.vivant('missions',q.m1).agent,quota:DJT.DB.studio.quotas.codex.jusqua}})()")
        note('N4', '« Annuler » remet la mission à son agent et le quota comme avant', und['m1'] == r['avant']['m1'] and und['quota'] == '', und)
        await pg.click('[data-act=quota][data-id=chatgpt]'); await pg.wait_for_selector('#q-d')
        await pg.fill('#q-d', '2099-01-01'); await pg.click('[data-act=m-ok]'); await pg.wait_for_timeout(300)
        a3 = await ev("DJT.vivant('missions',window.Q_.a3).agent")
        note('N4', 'Quota ChatGPT épuisé : l’audit passe à un autre agent, jamais au producteur', r['avant']['a3'] and a3 not in (r['avant']['a3'], r['avant']['p3']) and a3 == apres['SEC'], (r['avant'], a3))
        await ev("DJT.DB.studio.quotas.chatgpt.jusqua='';DJT.marquer('studio')")

        # ============ N5 : recette Unity ============
        r = await ev(js(N5))
        note('N5', 'Sans recette, la validation est refusée (message clair) et la tâche reste en Validation', r['valider'] is False and 'recette' in r['refus'] and r['etape'] == 'validation', r)
        note('N5', 'Points demandés : une seule case pour un travail sans pull request, la liste des Réglages (4 points) avec une pull request', r['points'] == ['J’ai relu le résultat : il est conforme à la demande'] and r['pointsPR'] == 4, r)
        note('N5', 'Une recette ne vaut que pour le travail vu : après une correction (tentative 2), elle n’est plus valable ; une recette incomplète ne compte pas ; liste vide = pas de recette', r['vAvant'] and not r['vApres'] and r['vTentative'] == 2 and not r['wIncomplete'] and r['wComplete'] and r['videOk'], r)
        await ev("location.hash='validations'"); await pg.wait_for_timeout(300)
        tid = await ev("window.R_.t")
        await pg.click('#page [data-act=val-ok][data-id="%s"]' % tid); await pg.wait_for_selector('#mbody input[name=rc-p]')
        n = await pg.locator('#mbody input[name=rc-p]').count()
        await pg.click('[data-act=m-ok]'); await pg.wait_for_timeout(200); err = await pg.text_content('#m-err')
        await pg.check('#mbody input[name=rc-p]'); await pg.fill('#rc-note', 'Testé sur la scène Village'); await pg.click('[data-act=m-ok]'); await pg.wait_for_timeout(300)
        rc = await ev("(()=>{const t=DJT.vivant('taches','%s');return {e:t.etape,r:t.recette}})()" % tid)
        note('N5', 'Interface : « Valider » ouvre la recette ; sans case cochée c’est refusé ; cochée, la tâche est terminée et la recette est gardée (qui, quand, tentative, remarque)',
             n == 1 and 'Cochez tous les points' in (err or '') and rc['e'] == 'termine' and rc['r'] and rc['r']['tentative'] == 1 and rc['r']['note'] == 'Testé sur la scène Village' and rc['r']['par'], rc)
        await ev("DJT.synchro()")
        fic = json.loads(gh.files.get('taches/%s.json' % tid, b'{}'))
        note('N5', 'La recette est écrite dans le fichier de la tâche sur GitHub', (fic.get('recette') or {}).get('points') == ['J’ai relu le résultat : il est conforme à la demande'], fic.get('recette'))
        # Réglages : modifier la liste
        await ev("location.hash='reglages'"); await pg.wait_for_timeout(300)
        await pg.fill('#r-recette', 'Ouvre sans erreur\n\nLa fonction marche\n'); await pg.dispatch_event('#r-recette', 'change')
        await pg.fill('#r-dossier', 'D:\\StudioIA\\Images'); await pg.dispatch_event('#r-dossier', 'change')
        reg = await ev("({r:DJT.DB.studio.recette,d:DJT.DB.studio.dossierImages})")
        note('N5', 'Réglages : la liste de la recette (lignes vides ignorées) et le dossier des images sont enregistrés', reg == {'r': ['Ouvre sans erreur', 'La fonction marche'], 'd': 'D:\\StudioIA\\Images'}, reg)
        await ev("document.activeElement&&document.activeElement.blur()"); await pg.wait_for_timeout(100)
        await ev("DJT.DB.studio.recette=DJT.RECETTE_DEF.slice();DJT.DB.studio.dossierImages='D:\\\\StudioIA\\\\Bibliotheque';DJT.marquer('studio')")

        # ============ N6 : tâches « Test en jeu (vous) » ============
        r = await ev(js(N6))
        note('N6', '« Tester sur PC / téléphone » sont des tests en jeu pour vous ; « Corriger les bugs » reste aux agents', r['deviner'][:2] == ['Test en jeu (vous)'] * 2 and r['deviner'][2] == 'Tests' and r['deviner'][3] == 'Code', r['deviner'])
        note('N6', 'Un test en jeu n’est jamais confié à un agent, même par l’attribution automatique', r['choisir'] is None and r['missions'] == 0 and r['attente'] == '', r)
        note('N6', 'Il attend ses dépendances, puis se termine par votre recette (liste complète)', 'attend' in r['refusDep'] and 'recette' in r['refusRecette'] and r['points'] == 4, r)
        note('N6', 'Modèle « Standard StudioIA » : 18 tâches dont « Test en jeu dans Unity (vous) », avant « Builds et publication »', r['modele'] == 18 and r['modeleTest'] == 'Test en jeu dans Unity (vous)' and r['distribDep'], r)
        t6 = await ev("window.T6.t")
        await ev("location.hash='taches'"); await pg.wait_for_timeout(300)
        await ev("document.querySelector('input[name=mode-t][value=liste]').click()"); await pg.wait_for_timeout(300)
        await pg.click('table.tl-t tr[data-id="%s"] td.nm' % t6); await pg.wait_for_selector('#drawer .next.avous')
        btn = await pg.text_content('#drawer .next [data-act=val-ok]')
        await pg.click('#drawer .next [data-act=val-ok]'); await pg.wait_for_selector('#mbody input[name=rc-p]')
        for i in range(await pg.locator('#mbody input[name=rc-p]').count()): await pg.check('#mbody input[name=rc-p] >> nth=%d' % i)
        await pg.click('[data-act=m-ok]'); await pg.wait_for_timeout(300)
        e6 = await ev("DJT.vivant('taches','%s').etape" % t6)
        note('N6', 'Interface : la fiche dit « À vous de jouer », « J’ai testé : terminer » ouvre la recette puis termine la tâche', 'J’ai testé' in (btn or '') and e6 == 'termine', (btn, e6))
        await fermer_tout()
        comps = await ev("(()=>{DJT.fermerModal();location.hash='agents';return 1})()"); await pg.wait_for_timeout(300)
        await pg.click('[data-act=agent-new]'); await pg.wait_for_selector('#mbody input[name=a-comp]')
        vals = await ev("[...document.querySelectorAll('#mbody input[name=a-comp]')].map(x=>x.value)")
        note('N6', 'La compétence « Test en jeu (vous) » n’est pas proposée pour les agents', 'Test en jeu (vous)' not in vals and 'Code' in vals, vals)
        await fermer_tout()

        # ============ N7 : images du PC (scan du dossier, simulé) ============
        await ev(SCAN_PREP); await ev("window.ROOT_ACTUEL=window.ROOT1")
        CH = ['Img/Francs/ARCH/CARDS', 'Img/Francs/ARCH/ICONS', 'Batiments']
        medias = lambda k0: [pth for (m, pth, c) in gh.log[k0:] if m == 'PUT' and '/contents/medias/' in pth]
        k0 = len(gh.log)
        await ev("location.hash='biblio'"); await pg.wait_for_timeout(300)
        bouton = await pg.locator('[data-act=scan-images]').count()
        await pg.click('[data-act=scan-images]'); await pg.wait_for_selector('#modal:not([hidden]) #mbody ul', timeout=20000)
        rap1 = await pg.text_content('#mbody')
        s1 = await ev("""(()=>{const L=DJT.vivants('assets').filter(a=>%s.includes(a.chemin));""" % json.dumps(CH) + """return L.map(a=>({c:a.chemin,n:a.nom,cat:a.categorie,f:a.fichiers.map(x=>[x.nom,x.empreinte,x.l,x.h,x.manquant]),media:a.media}))})()""")
        par = {a['c']: a for a in s1}; h = await ev("window.SCAN1")
        cards = par.get('Img/Francs/ARCH/CARDS')
        ok = (bouton == 1 and set(par) >= {'Img/Francs/ARCH/CARDS', 'Img/Francs/ARCH/ICONS', 'Batiments'} and '.git' not in ''.join(par)
              and cards and [f[0] for f in cards['f']] == ['T1.png', 'T2.png'] and cards['f'][0][1] == h['a1'] and cards['f'][1][1] == h['a2'] and cards['f'][0][2:4] == [64, 96]
              and par['Batiments']['cat'] == 'Bâtiments' and [f[0] for f in par['Batiments']['f']] == ['Muraille.png'])
        note('N7', 'Scan : une fiche par dossier d’images (dossier .git ignoré, fichiers texte ignorés), empreinte sha256 exacte, dimensions lues', ok, s1)
        med = [a['media'] for a in s1]
        note('N7', 'Scan : une petite miniature par fiche dans medias/ ; les images d’origine ne sont pas envoyées', len(med) == 3 and all(med) and all(m in gh.files and len(gh.files[m]) < 60000 for m in med) and len(medias(k0)) == 3, (med, medias(k0)))
        note('N7', 'Scan : compte rendu (dossiers lus, fiches créées) et rappel que les images restent sur le PC', '3 dossiers lus' in rap1 and '3 fiches créées' in rap1 and 'restent sur le PC' in rap1, rap1[:300])
        await ev("DJT.fermerModal()"); await ev("DJT.synchro()")
        # deuxième scan : T1 modifié, T2 supprimé, T3 ajouté, dossier Batiments disparu
        await ev("window.ROOT_ACTUEL=window.ROOT2"); k1 = len(gh.log)
        await pg.click('[data-act=scan-images]'); await pg.wait_for_selector('#modal:not([hidden]) #mbody ul', timeout=20000)
        rap2 = await pg.text_content('#mbody')
        s2 = await ev("""(()=>{const g=c=>DJT.vivants('assets').find(a=>a.chemin===c);return {cards:g('Img/Francs/ARCH/CARDS').fichiers.map(x=>[x.nom,x.empreinte,x.manquant]),bat:g('Batiments').fichiers.map(x=>x.manquant),n:DJT.vivants('assets').filter(a=>%s.includes(a.chemin)).length}})()""" % json.dumps(CH))
        h2 = await ev("window.SCAN2")
        c2 = {f[0]: f for f in s2['cards']}
        ok = (s2['n'] == 3 and c2['T1.png'][1] == h2['b1'] and not c2['T1.png'][2] and c2['T2.png'][2] is True and 'T3.png' in c2 and not c2['T3.png'][2] and s2['bat'] == [True]
              and '1 fichier modifié' in rap2 and 'introuvable' in rap2 and not medias(k1))
        note('N7', 'Deuxième scan : fichier modifié repéré (nouvelle empreinte), fichier ou dossier disparu marqué « introuvable », fichier ajouté ; aucune fiche en double ni nouvelle miniature', ok, (s2, rap2[:200]))
        await ev("DJT.fermerModal()")
        await pg.click('#tundo'); await pg.wait_for_timeout(300)
        und = await ev("DJT.vivants('assets').find(a=>a.chemin==='Img/Francs/ARCH/CARDS').fichiers.map(x=>x.nom+':'+x.manquant)")
        note('N7', '« Annuler » juste après un scan remet les fiches comme avant ce scan', und == ['T1.png:false', 'T2.png:false'], und)
        await ev("location.hash='biblio'"); await pg.wait_for_timeout(300)
        carte = await pg.text_content('#page .acards')
        note('N7', 'Bibliothèque : le dossier du PC et le nombre d’images apparaissent sur les fiches', 'Img/Francs/ARCH/CARDS' in carte and 'images sur le PC' in carte and 'D:\\StudioIA\\Bibliotheque' in await pg.text_content('#page'), (await ev("DJT.DB.studio.dossierImages"), carte[:600]))
        r = await ev(js("const t=tache('Animer les archers francs',{competence:'Graphismes 3D'});const m=D.attribuer(t,DEV,'manuel','production');return D.consignes(m)"))
        note('N7', 'Les consignes donnent le chemin complet des images sur le PC (réglage + dossier de la fiche)', 'D:\\StudioIA\\Bibliotheque/Img/Francs/ARCH/CARDS' in r, r[r.find('## Bibliothèque'):][:900])
        await ev("delete window.showDirectoryPicker")

        # ============ N8 : données et protocole v4 ============
        await ev("DJT.synchro()")
        proto = gh.files.get('LISEZMOI-AGENTS.md', b'').decode()
        note('N8', 'Protocole v%d écrit dans le dépôt : recette, « Test en jeu (vous) », gddFichier, images hors de Git, agent de secours' % PROTO,
             ('protocole v%d' % PROTO) in proto and '`recette`' in proto and 'Test en jeu (vous)' in proto and '`gddFichier`' in proto and 'ne jamais les ajouter à Git' in proto and 'agent de secours' in proto and 'Nouveautés de la v3' in proto, proto[:120])
        r = await ev("""(()=>{const D=DJT;const t=D.nTache({titre:'x',recette:{date:5,par:'Moi',tentative:2,points:['a'],inconnu:1},champLibre:7},'t1');
          const a=D.nAsset({nom:'y',chemin:'\\\\Img\\\\A\\\\',fichiers:[{nom:'a.png',octets:3,empreinte:'zz'},{nom:'',octets:1},{nom:'b.png',empreinte:'c'.repeat(64),extra:1}]},'a1');
          const j=D.nJeu({nom:'z',gddFichier:'\\\\Docs\\\\GDD.md'},'j1');
          return {r:t.recette,libre:t.champLibre,ch:a.chemin,f:a.fichiers,g:j.gddFichier,vieux:D.nTache({titre:'v'},'t2').recette}})()""")
        note('N8', 'Données : les nouveaux champs sont vérifiés (empreinte invalide vidée, chemins Windows convertis) et les champs inconnus conservés ; anciens fichiers sans ces champs acceptés',
             r['r']['par'] == 'Moi' and r['r']['inconnu'] == 1 and r['libre'] == 7 and r['ch'] == 'Img/A' and [f['nom'] for f in r['f']] == ['a.png', 'b.png'] and r['f'][0]['empreinte'] == '' and r['f'][1]['extra'] == 1 and r['g'] == 'Docs/GDD.md' and r['vieux'] is None, r)
        note('N8', 'Aucune erreur JavaScript pendant tous les tests', not erreurs, erreurs[:3])
        await nav.close()
    srv.shutdown()

if __name__ == '__main__':
    try: asyncio.run(main())
    except Exception: bloque(0, 'Exécution de la suite', traceback.format_exc()[-2500:])
    nb = {k: sum(1 for r in RES if r['statut'] == k) for k in ('PASS', 'FAIL', 'BLOCKED')}
    with open(os.path.join(ICI, 'resultats-1.5.0.json'), 'w', encoding='utf-8') as f:
        json.dump({'version': VERSION, 'date': time.strftime('%Y-%m-%d %H:%M'), 'totaux': nb, 'tests': RES}, f, ensure_ascii=False, indent=1)
    for r in RES: print('%-7s %s  %s%s' % (r['statut'], r['defaut'], r['test'], ('  — ' + r['detail']) if r['statut'] != 'PASS' else ''))
    print('\nTOTAL : %d PASS · %d FAIL · %d BLOCKED' % (nb['PASS'], nb['FAIL'], nb['BLOCKED']))
    sys.exit(0 if nb['FAIL'] == 0 and nb['BLOCKED'] == 0 else 1)
