# Faux GitHub pour les tests automatiques de « Demandes de jeux ».
# Aucune vraie clé : les deux clés ci-dessous n'existent que dans ces tests.
import json, base64, hashlib, re
from urllib.parse import urlparse, unquote, parse_qs

CLE_ECRITURE = 'test-cle-ecriture-0123456789abcdef'   # doit voir seulement studio-pilotage
CLE_LECTURE = 'test-cle-lecture-0123456789abcdef'     # doit voir seulement les dépôts des jeux
DONNEES = 'Shogunric/studio-pilotage'
JEU = 'Shogunric/jeu-test'


class FakeGH:
    def __init__(s):
        s.files = {'README.md': b'# studio-pilotage\n'}
        s.puts = 0
        s.log = []          # (méthode, chemin, clé utilisée)
        # droits : quelle clé voit quel dépôt (modifiable pendant les tests)
        s.acces = {CLE_ECRITURE: {DONNEES}, CLE_LECTURE: {JEU}}
        s.prs = {}          # numéro -> dict(head, user, sha, files, changed_files, erreurs, merged)
        s.coupure = set()   # numéros de PR dont la liste de fichiers coupe la connexion
        s.protege = True    # branche principale du jeu protégée ?
        s.jeufichiers = {}  # fichiers du dépôt du jeu (chemin -> octets), lus avec la clé de lecture (1.5.0 : cahier des charges)

    def sha(s, b): return hashlib.sha1(b).hexdigest()
    def put(s, path, obj): s.files[path] = json.dumps(obj, ensure_ascii=False, indent=2).encode()
    def get(s, path): return json.loads(s.files[path])
    def cles(s, depot): return [k for k, v in s.acces.items() if depot in v]

    def pr(s, n, files, head='mission/test', user='codex-bot', sha='c0ffee0000000000000000000000000000000001', changed=None, erreurs=None, merged=False):
        """files : liste de noms, ou de dict {filename, previous_filename}. erreurs : {page: statut}."""
        L = [f if isinstance(f, dict) else {'filename': f} for f in files]
        s.prs[n] = dict(head=head, user=user, sha=sha, files=L, changed=len(L) if changed is None else changed, erreurs=erreurs or {}, merged=merged)

    async def handle(s, route):
        req = route.request; u = urlparse(req.url); path = unquote(u.path); q = parse_qs(u.query); m = req.method
        def resp(st, j): return route.fulfill(status=st, content_type='application/json', body=json.dumps(j), headers={'Access-Control-Allow-Origin': '*'})
        if m == 'OPTIONS':
            return await route.fulfill(status=204, headers={'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*'})
        auth = req.headers.get('authorization', '')
        cle = auth[7:] if auth.startswith('Bearer ') else ''
        s.log.append((m, path, cle))
        if cle not in s.acces: return await resp(401, {'message': 'Bad credentials'})
        g = re.match(r'^/repos/([^/]+)/([^/]+)(/.*)?$', path)
        if not g: return await resp(404, {'message': 'Not Found'})
        depot = g.group(1) + '/' + g.group(2); reste = g.group(3) or ''
        if depot not in s.acces[cle]: return await resp(404, {'message': 'Not Found'})   # GitHub cache les dépôts non autorisés
        if depot == JEU: return await s.jeu(route, resp, reste, q)
        if depot == DONNEES: return await s.donnees(route, resp, req, reste, m)
        return await resp(404, {'message': 'Not Found'})

    async def jeu(s, route, resp, reste, q):
        if reste == '': return await resp(200, {'default_branch': 'main', 'private': True})
        if reste == '/branches': return await resp(200, [{'name': 'main', 'protected': s.protege}, {'name': 'mission/test', 'protected': False}])
        if reste == '/commits': return await resp(200, [{'sha': 'a1b2c3d4e5', 'commit': {'message': 'Ajout du menu', 'author': {'name': 'Codex', 'date': '2026-12-15T10:00:00Z'}}}])
        if reste.startswith('/contents/'):
            p = reste[len('/contents/'):]
            if p not in s.jeufichiers: return await resp(404, {'message': 'Not Found'})
            b = s.jeufichiers[p]   # comme GitHub : au-delà de 1 Mo, « content » est vide et il faut lire le blob
            return await resp(200, {'sha': s.sha(b), 'size': len(b), 'content': '' if len(b) > 1000000 else base64.b64encode(b).decode(), 'encoding': 'none' if len(b) > 1000000 else 'base64'})
        if reste.startswith('/git/blobs/'):
            sh = reste.rsplit('/', 1)[1]
            for b in s.jeufichiers.values():
                if s.sha(b) == sh: return await resp(200, {'sha': sh, 'content': base64.b64encode(b).decode(), 'encoding': 'base64'})
            return await resp(404, {'message': 'Not Found'})
        if reste == '/pulls': return await resp(200, [{'number': n, 'title': 'PR %d' % n, 'head': {'ref': p['head']}, 'base': {'ref': 'main'}, 'user': {'login': p['user']}} for n, p in s.prs.items()])
        g = re.match(r'^/pulls/(\d+)(/files)?$', reste)
        if g and int(g.group(1)) in s.prs:
            n = int(g.group(1)); p = s.prs[n]
            if not g.group(2):
                return await resp(200, {'number': n, 'head': {'ref': p['head'], 'sha': p['sha']}, 'base': {'ref': 'main'}, 'user': {'login': p['user']}, 'merged': p['merged'], 'state': 'open', 'changed_files': p['changed']})
            if n in s.coupure: return await route.abort('connectionreset')
            par = min(100, int((q.get('per_page') or ['30'])[0])); page = int((q.get('page') or ['1'])[0])
            if page in p['erreurs']: return await resp(p['erreurs'][page], {'message': 'Erreur simulée'})
            debut = (page - 1) * par
            if debut >= 3000: return await resp(200, [])          # GitHub ne liste pas plus de 3000 fichiers
            fin = min(debut + par, 3000)
            return await resp(200, p['files'][debut:fin])
        return await resp(404, {'message': 'Not Found'})

    async def donnees(s, route, resp, req, reste, m):
        if reste == '': return await resp(200, {'default_branch': 'main', 'private': True})
        if reste.startswith('/git/trees/'):
            return await resp(200, {'tree': [{'path': p, 'type': 'blob', 'sha': s.sha(b)} for p, b in s.files.items()], 'truncated': False})
        if reste.startswith('/git/blobs/'):
            sh = reste.rsplit('/', 1)[1]
            for p, b in s.files.items():
                if s.sha(b) == sh: return await resp(200, {'sha': sh, 'content': base64.b64encode(b).decode(), 'encoding': 'base64'})
            return await resp(404, {'message': 'Not Found'})
        if reste.startswith('/contents/'):
            p = reste[len('/contents/'):]
            if m == 'GET':
                if p not in s.files: return await resp(404, {'message': 'Not Found'})
                b = s.files[p]; return await resp(200, {'sha': s.sha(b), 'content': base64.b64encode(b).decode(), 'encoding': 'base64'})
            body = json.loads(req.post_data or '{}')
            if m == 'PUT':
                if p in s.files and body.get('sha') != s.sha(s.files[p]):
                    return await resp(409 if body.get('sha') else 422, {'message': 'sha mismatch'})
                b = base64.b64decode(body['content']); s.files[p] = b; s.puts += 1
                return await resp(200 if 'sha' in body else 201, {'content': {'path': p, 'sha': s.sha(b)}})
            if m == 'DELETE':
                if p not in s.files: return await resp(404, {'message': 'Not Found'})
                if body.get('sha') != s.sha(s.files[p]): return await resp(409, {'message': 'sha mismatch'})
                del s.files[p]; return await resp(200, {})
        return await resp(404, {'message': 'Not Found'})
